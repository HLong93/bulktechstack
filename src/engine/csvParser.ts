import Papa from 'papaparse';
import type { BatchRow, DomainScanResult, ParsedSheet } from './types';
import { isValidDomain, normalizeDomain } from './domainSignals';

export const UNSUPPORTED_FILE_ERROR =
  'Unsupported file. Use a CSV with headers and consistent columns.';

const DOMAIN_HEADER_PATTERNS: readonly RegExp[] = [
  /^domain$/i,
  /^website$/i,
  /^company\s*domain$/i,
  /^url$/i,
  /^site$/i,
  /^host(?:name)?$/i,
  /^web\s*address$/i,
  /domain|website|url|host/i,
];

export function hasBinaryOrPdfSignature(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  // %PDF-
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return true;
  }
  // ZIP / XLSX / DOCX (PK\x03\x04)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return true;
  }
  // PNG (\x89PNG)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return true;
  }
  // JPEG (\xFF\xD8\xFF)
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return true;
  }
  // GIF8
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return true;
  }
  // Check for NUL bytes or excessive control characters in first 512 bytes
  const sampleLen = Math.min(bytes.length, 512);
  let controlCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 0x09 || (b > 0x0d && b < 0x20)) controlCount += 1;
  }
  return controlCount > Math.max(4, sampleLen * 0.05);
}

export function detectDomainColumn(
  headers: string[],
  sampleRows: Record<string, string>[]
): string {
  for (const pattern of DOMAIN_HEADER_PATTERNS) {
    const hit = headers.find((header) => pattern.test(header.trim()));
    if (hit) return hit;
  }
  // Fallback: pick column with highest valid-domain density in sample rows
  let bestHeader = headers[0] ?? 'Domain';
  let bestScore = -1;
  for (const header of headers) {
    let score = 0;
    for (const row of sampleRows.slice(0, 20)) {
      const normalized = normalizeDomain(row[header] ?? '');
      if (isValidDomain(normalized)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestHeader = header;
    }
  }
  return bestHeader;
}

export function parseCsvText(
  csvText: string,
  sourceName = 'upload.csv',
  preferredDomainColumn?: string
): ParsedSheet {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  if (!cleanText.trim()) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }
  if (/^%PDF-/i.test(cleanText.trimStart()) || cleanText.includes('\0')) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const parsed = Papa.parse<string[]>(cleanText, {
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });

  if (parsed.errors.some((err) => err.type === 'Quotes' || err.type === 'Delimiter')) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const matrix = parsed.data.filter((row) =>
    Array.isArray(row) && row.some((cell) => (cell ?? '').trim().length > 0)
  );
  if (matrix.length < 2) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const rawHeaders = matrix[0].map((h) => (h ?? '').trim());
  if (rawHeaders.length === 0 || rawHeaders.every((h) => !h)) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }
  const expectedCols = rawHeaders.length;
  const dataRows = matrix.slice(1);

  // Enforce consistent column counts across data rows
  const inconsistent = dataRows.some((r) => r.length !== expectedCols);
  if (inconsistent) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const recordRows: Record<string, string>[] = dataRows.map((cells) => {
    const record: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      record[header] = (cells[idx] ?? '').trim();
    });
    return record;
  });

  const domainColumn =
    preferredDomainColumn && rawHeaders.includes(preferredDomainColumn)
      ? preferredDomainColumn
      : detectDomainColumn(rawHeaders, recordRows);

  return buildParsedSheetFromRecords(sourceName, rawHeaders, domainColumn, recordRows);
}

export function parseDomainListText(
  rawText: string,
  sourceName = 'manual-list'
): ParsedSheet {
  const tokens = rawText
    .split(/[\r\n,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const records = tokens.map((token) => ({ Domain: token }));
  return buildParsedSheetFromRecords(sourceName, ['Domain'], 'Domain', records);
}

function buildParsedSheetFromRecords(
  sourceName: string,
  headers: string[],
  domainColumn: string,
  records: Record<string, string>[]
): ParsedSheet {
  const hostCounts = new Map<string, number>();
  const normalizedList = records.map((rec) => normalizeDomain(rec[domainColumn] ?? ''));
  for (const host of normalizedList) {
    if (isValidDomain(host)) {
      hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
    }
  }

  const seen = new Set<string>();
  const uniqueHosts: string[] = [];
  let duplicateRows = 0;
  let invalidRows = 0;

  const rows: BatchRow[] = records.map((rec, index) => {
    const rawDomain = (rec[domainColumn] ?? '').trim();
    const host = normalizedList[index];
    const valid = isValidDomain(host);
    let isDuplicate = false;

    if (!valid) {
      invalidRows += 1;
    } else if (seen.has(host)) {
      isDuplicate = true;
      duplicateRows += 1;
    } else {
      seen.add(host);
      uniqueHosts.push(host);
    }

    const extraColumns: Record<string, string> = {};
    for (const header of headers) {
      if (header !== domainColumn) {
        extraColumns[header] = rec[header] ?? '';
      }
    }

    return {
      rowNumber: index + 1,
      rawDomain,
      host: valid ? host : '',
      isInvalid: !valid,
      isDuplicate,
      duplicateCount: valid ? hostCounts.get(host) ?? 1 : 0,
      extraColumns,
    };
  });

  return {
    sourceName,
    headers,
    domainColumn,
    rows,
    uniqueHosts,
    duplicateRows,
    invalidRows,
    totalRows: rows.length,
    error: null,
  };
}

function emptyErrorSheet(sourceName: string, error: string): ParsedSheet {
  return {
    sourceName,
    headers: [],
    domainColumn: '',
    rows: [],
    uniqueHosts: [],
    duplicateRows: 0,
    invalidRows: 0,
    totalRows: 0,
    error,
  };
}

export async function parseUploadedFile(file: File): Promise<ParsedSheet> {
  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (hasBinaryOrPdfSignature(bytes)) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }
    const lowerName = file.name.toLowerCase();
    if (/\.(pdf|png|jpe?g|gif|webp|xlsx|xls|docx|doc|zip|pptx|exe|bin)$/.test(lowerName)) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return parseCsvText(text, file.name);
  } catch {
    return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
  }
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function buildExportCsv(
  sheet: ParsedSheet,
  results: Map<string, DomainScanResult>,
  options: { includeBom?: boolean } = {}
): string {
  const extraHeaders = sheet.headers.filter((h) => h !== sheet.domainColumn);
  const headers = [
    'Row',
    'Domain',
    'Normalized Host',
    'Duplicate',
    ...extraHeaders,
    'Status',
    'Latency (ms)',
    'Resolver',
    'DMARC Policy',
    'SPF Present',
    'Detected Vendors',
    'AI Signals',
    'CRM & GTM Signals',
    'Security & Auth Signals',
    'Cloud & Dev Signals',
    'Workspace & Mail Signals',
    'Checked (UTC)',
    'Evidence Excerpts',
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const row of sheet.rows) {
    const res = row.host ? results.get(row.host) : undefined;
    const vendorSignals = res?.groupedSignals.filter((s) => !s.isPolicy) ?? [];
    const byCat = (cat: string) =>
      vendorSignals
        .filter((s) => s.category === cat)
        .map((s) => s.name)
        .join('; ');

    const evidence = (res?.groupedSignals ?? [])
      .map((s) => `${s.name} · ${s.recordTypes.join('/')}: ${s.bestExcerpt} (${s.highestConfidence})`)
      .join(' | ');

    const cells = [
      String(row.rowNumber),
      row.rawDomain,
      row.host || '',
      row.isDuplicate ? 'Yes' : 'No',
      ...extraHeaders.map((h) => row.extraColumns[h] ?? ''),
      row.isInvalid ? 'Invalid' : (res?.status ?? 'Pending'),
      res ? String(res.latencyMs) : '',
      res?.resolverUsed ?? '',
      res?.dmarcPolicy ?? '',
      res ? (res.hasSpf ? 'Yes' : 'No') : '',
      vendorSignals.map((s) => s.name).join('; '),
      byCat('ai'),
      byCat('crm'),
      byCat('security'),
      byCat('cloud'),
      byCat('workspace'),
      res?.checkedUtc ?? '',
      evidence,
    ];

    lines.push(cells.map(escapeCsvCell).join(','));
  }

  const body = lines.join('\r\n');
  return options.includeBom === false ? body : `\uFEFF${body}`;
}

export function triggerCsvDownload(csvContent: string, filename = 'bulktechstack-export.csv'): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sampleAccountsCsv(): string {
  return [
    'Account ID,Company,Domain,Owner,ARR',
    'A21,Stripe Inc.,stripe.com,Maya Lin,$420k',
    'B09,Linear Orbit,linear.app,Daniel Cho,$180k',
    'C14,Figma Inc.,figma.com,Hannah Patel,$640k',
    'D48,Stripe Billing (Dup),stripe.com,Maya Lin,$420k',
  ].join('\n');
}
