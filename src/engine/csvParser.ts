import type { BatchRow, DomainScanResult, IcpPlaybook, ParsedSheet } from './types';
import {
  getDetectedVendors,
  getVendorExtensionStats,
  isValidDomain,
  normalizeDomain,
} from './domainSignals';
import { formatHumanUtcDateTime } from './outreachTemplates';
import { auditSpfRecord } from './spfAudit';
import {
  BUILTIN_ICP_PLAYBOOKS,
  evaluateAccountIcp,
  formatUsdFloorRange,
} from './icpPlaybooks';

export const MAX_CSV_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const UNSUPPORTED_FILE_ERROR =
  'Unsupported file. Use a CSV with headers and consistent columns.';

export const FILE_TOO_LARGE_ERROR =
  'File exceeds the 10 MB browser limit. Split your CSV into smaller chunks and retry.';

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

/**
 * Lean, zero-dependency RFC 4180 CSV parser so initial `/` bundle does not eagerly
 * ship `papaparse`. Supports quoted fields, escaped `""`, embedded newlines, and
 * auto-detection of `,` / `;` / `\t` delimiters.
 */
function parseCsvMatrixLean(text: string): { rows: string[][]; error: boolean } {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const candidates = [',', '\t', ';'] as const;
  let delimiter = ',';
  let bestCount = 0;
  for (const cand of candidates) {
    let count = 0;
    let inQ = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === cand) count += 1;
    }
    if (count > bestCount) {
      bestCount = count;
      delimiter = cand;
    }
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (cell.length === 0) {
        inQuotes = true;
      } else {
        // Malformed stray quote inside unquoted field
        return { rows: [], error: true };
      }
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
      if (text[i + 1] === '\n') i += 1;
    } else if (ch === '\n') {
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return { rows: [], error: true };
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return { rows, error: false };
}

export interface DuplicateHeaderConflict {
  name: string;
  columns: number[];
}

export function findDuplicateCsvHeaders(headers: readonly string[]): DuplicateHeaderConflict[] {
  const byName = new Map<string, number[]>();
  headers.forEach((raw, idx) => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return;
    const cols = byName.get(trimmed);
    if (cols) {
      cols.push(idx + 1);
    } else {
      byName.set(trimmed, [idx + 1]);
    }
  });
  const conflicts: DuplicateHeaderConflict[] = [];
  for (const [name, columns] of byName.entries()) {
    if (columns.length >= 2) {
      conflicts.push({ name, columns });
    }
  }
  return conflicts;
}

function formatColumnNumbers(columns: readonly number[]): string {
  if (columns.length === 2) {
    return `columns ${columns[0]} and ${columns[1]}`;
  }
  const head = columns.slice(0, -1).join(', ');
  return `columns ${head}, and ${columns[columns.length - 1]}`;
}

export function formatDuplicateHeaderError(conflicts: readonly DuplicateHeaderConflict[]): string {
  if (conflicts.length === 1) {
    const [conflict] = conflicts;
    return `Duplicate CSV column header "${conflict.name}" in ${formatColumnNumbers(conflict.columns)}. Rename the duplicate column in your CSV (for example, to a unique name like "Parent ID") and re-select the file so no Account IDs or values are overwritten.`;
  }
  const summary = conflicts
    .map((conflict) => `"${conflict.name}" (${formatColumnNumbers(conflict.columns)})`)
    .join(', ');
  return `Duplicate CSV column headers found: ${summary}. Rename each duplicate column in your CSV to a unique header name and re-select the file so no Account IDs or values are overwritten.`;
}

function finalizeParsedMatrix(
  rawMatrix: string[][],
  sourceName: string,
  preferredDomainColumn?: string
): ParsedSheet {
  const matrix = rawMatrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => (cell ?? '').trim().length > 0)
  );
  if (matrix.length < 2) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const rawHeaders = matrix[0].map((h) => (h ?? '').trim());
  // Tolerate trailing empty header cells (e.g. trailing comma at end of header row)
  while (rawHeaders.length > 0 && rawHeaders[rawHeaders.length - 1] === '') {
    rawHeaders.pop();
  }
  if (rawHeaders.length === 0 || rawHeaders.every((h) => !h)) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  const duplicateHeaders = findDuplicateCsvHeaders(rawHeaders);
  if (duplicateHeaders.length > 0) {
    return emptyErrorSheet(sourceName, formatDuplicateHeaderError(duplicateHeaders));
  }

  const expectedCols = rawHeaders.length;
  const dataRows = matrix.slice(1);
  const normalizedDataRows: string[][] = [];

  for (const row of dataRows) {
    const trimmed = row.map((c) => (c ?? '').trim());
    // Cleanly tolerate trailing empty cells (extra trailing commas) while still
    // rejecting extra populated columns or structurally inconsistent rows.
    while (trimmed.length > expectedCols && trimmed[trimmed.length - 1] === '') {
      trimmed.pop();
    }
    if (trimmed.length !== expectedCols) {
      return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
    }
    normalizedDataRows.push(trimmed);
  }

  const recordRows: Record<string, string>[] = normalizedDataRows.map((cells) => {
    const record: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      record[header] = cells[idx] ?? '';
    });
    return record;
  });

  const domainColumn =
    preferredDomainColumn && rawHeaders.includes(preferredDomainColumn)
      ? preferredDomainColumn
      : detectDomainColumn(rawHeaders, recordRows);

  return buildParsedSheetFromRecords(sourceName, rawHeaders, domainColumn, recordRows);
}

/** Synchronous, zero-dependency CSV text parser (keeps initial bundle lean). */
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

  const parsed = parseCsvMatrixLean(cleanText);
  if (parsed.error) {
    return emptyErrorSheet(sourceName, UNSUPPORTED_FILE_ERROR);
  }

  return finalizeParsedMatrix(parsed.rows, sourceName, preferredDomainColumn);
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

/**
 * Async CSV File parser with 10 MB size guard, binary/PDF magic-byte rejection,
 * and lazy dynamic `import('papaparse')` to keep initial JS bundle lean.
 */
export async function parseCsvFile(
  file: File,
  preferredDomainColumn?: string
): Promise<ParsedSheet> {
  try {
    if (typeof file.size === 'number' && file.size > MAX_CSV_FILE_BYTES) {
      return emptyErrorSheet(file.name, FILE_TOO_LARGE_ERROR);
    }

    const lowerName = file.name.toLowerCase();
    if (/\.(pdf|png|jpe?g|gif|webp|xlsx|xls|docx|doc|zip|pptx|exe|bin)$/.test(lowerName)) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }

    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > MAX_CSV_FILE_BYTES) {
      return emptyErrorSheet(file.name, FILE_TOO_LARGE_ERROR);
    }

    const bytes = new Uint8Array(buffer);
    if (hasBinaryOrPdfSignature(bytes)) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }

    const text = new TextDecoder('utf-8', { fatal: false })
      .decode(bytes)
      .replace(/^\uFEFF/, '');

    if (!text.trim() || /^%PDF-/i.test(text.trimStart()) || text.includes('\0')) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }

    const PapaModule = await import('papaparse');
    const Papa = PapaModule.default ?? PapaModule;
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });

    if (parsed.errors.some((err) => err.type === 'Quotes' || err.type === 'Delimiter')) {
      return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
    }

    return finalizeParsedMatrix(parsed.data, file.name, preferredDomainColumn);
  } catch {
    return emptyErrorSheet(file.name, UNSUPPORTED_FILE_ERROR);
  }
}

/** Backwards-compatible alias for `parseCsvFile`. */
export async function parseUploadedFile(
  file: File,
  preferredDomainColumn?: string
): Promise<ParsedSheet> {
  return parseCsvFile(file, preferredDomainColumn);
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
  options: {
    includeBom?: boolean;
    deferredLabel?: string;
    playbook?: IcpPlaybook | null;
  } = {}
): string {
  const extraHeaders = sheet.headers.filter((h) => h !== sheet.domainColumn);
  const activePlaybook = options.playbook ?? null;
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
    'SPF Lookups',
    'SPF Status',
    'CAA Issuers',
    'Extension Blind-Spot %',
    'Est. SaaS Floor (USD)',
    ...(activePlaybook ? ['ICP Fit Score', 'ICP Priority Tier', 'ICP Matched Hooks'] : []),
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
  const unscannedStatus = options.deferredLabel ?? (results.size > 0 ? 'Deferred' : 'Pending');

  for (const row of sheet.rows) {
    const res = row.host ? results.get(row.host) : undefined;
    const vendorSignals = res ? getDetectedVendors(res) : [];
    const extStats = res ? getVendorExtensionStats(res) : null;
    const spfAudit = res ? auditSpfRecord(res) : null;
    const assessment = res
      ? evaluateAccountIcp(res, activePlaybook ?? BUILTIN_ICP_PLAYBOOKS[0])
      : null;

    const byCat = (cat: string) =>
      vendorSignals
        .filter((s) => s.category === cat)
        .map((s) => s.name)
        .join('; ');

    const evidence = (res?.groupedSignals ?? [])
      .filter((s) => !s.isOwnBrand)
      .map((s) => `${s.name} · ${s.recordTypes.join('/')}: ${s.bestExcerpt} (${s.highestConfidence})`)
      .join(' | ');

    const cells = [
      String(row.rowNumber),
      row.rawDomain,
      row.host || '',
      row.isDuplicate ? 'Yes' : 'No',
      ...extraHeaders.map((h) => row.extraColumns[h] ?? ''),
      row.isInvalid ? 'Invalid' : (res?.status ?? unscannedStatus),
      res ? String(res.latencyMs) : '',
      res?.resolverUsed ?? '',
      res?.dmarcPolicy ?? '',
      res ? (res.hasSpf ? 'Yes' : 'No') : '',
      spfAudit ? `${spfAudit.lookupCount}/10` : '',
      spfAudit ? spfAudit.status : '',
      res?.caaIssuers && res.caaIssuers.length > 0 ? res.caaIssuers.join('; ') : '',
      extStats ? `${extStats.blindSpotPct}%` : '',
      assessment ? formatUsdFloorRange(assessment.estAnnualFootprintUsd) : '',
      ...(activePlaybook
        ? [
            assessment ? String(assessment.fitScore) : '',
            assessment ? assessment.priorityTier : '',
            assessment ? assessment.matchedHooks.map((h) => h.label).join('; ') : '',
          ]
        : []),
      vendorSignals.map((s) => s.name).join('; '),
      byCat('ai'),
      byCat('crm'),
      byCat('security'),
      byCat('cloud'),
      byCat('workspace'),
      res ? formatHumanUtcDateTime(res.checkedUtc) : '',
      evidence,
    ];

    lines.push(cells.map(escapeCsvCell).join(','));
  }

  const body = lines.join('\r\n');
  return options.includeBom === false ? body : `\uFEFF${body}`;
}

/** Clay-friendly normalized CSV export with ICP scoring and blind-spot columns enabled. */
export function buildClayExportCsv(
  sheet: ParsedSheet,
  results: Map<string, DomainScanResult>,
  playbook?: IcpPlaybook | null
): string {
  return buildExportCsv(sheet, results, {
    includeBom: true,
    playbook: playbook ?? BUILTIN_ICP_PLAYBOOKS[0],
  });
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
