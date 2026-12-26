import type {
  BriefFormat,
  Category,
  DomainScanResult,
  IcpPlaybook,
  StackComparison,
  ThemeMode,
} from './types';
import { getDetectedVendors, getVendorExtensionStats } from './domainSignals';
import { CATEGORY_META, CATEGORY_ORDER } from './vendorCatalog';
import { formatHumanUtcDate, generateOutreachDossier } from './outreachTemplates';
import { computeMaturityScorecard } from './maturityScoring';
import { auditSpfRecord } from './spfAudit';
import {
  BUILTIN_ICP_PLAYBOOKS,
  evaluateAccountIcp,
  formatUsdFloorRange,
} from './icpPlaybooks';

interface PlatePalette {
  ground: string;
  panel: string;
  cell: string;
  grid: string;
  ruleSubtle: string;
  ruleStrong: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  inkSubtle: string;
  signal: string;
  statusOk: string;
  statusWarn: string;
  statusErr: string;
  barTrack: string;
}

const OBSIDIAN_PALETTE: PlatePalette = {
  ground: '#090A0C',
  panel: '#0F1115',
  cell: '#161920',
  grid: 'rgba(243, 242, 238, 0.035)',
  ruleSubtle: 'rgba(243, 242, 238, 0.12)',
  ruleStrong: 'rgba(243, 242, 238, 0.28)',
  inkPrimary: '#F3F2EE',
  inkSecondary: '#C9C8C2',
  inkMuted: '#A5A49D',
  inkSubtle: '#94938C',
  signal: '#2EC4D6',
  statusOk: '#5EE2A6',
  statusWarn: '#F0C065',
  statusErr: '#FDA4AF',
  barTrack: 'rgba(243, 242, 238, 0.10)',
};

const DAYLIGHT_PALETTE: PlatePalette = {
  ground: '#EFEFED',
  panel: '#F7F7F5',
  cell: '#FFFFFF',
  grid: 'rgba(17, 19, 23, 0.045)',
  ruleSubtle: 'rgba(17, 19, 23, 0.14)',
  ruleStrong: 'rgba(17, 19, 23, 0.34)',
  inkPrimary: '#111317',
  inkSecondary: '#2E323A',
  inkMuted: '#4F545D',
  inkSubtle: '#595E68',
  signal: '#096574',
  statusOk: '#0A6847',
  statusWarn: '#8A4B04',
  statusErr: '#B81437',
  barTrack: 'rgba(17, 19, 23, 0.10)',
};

const FONT_DISPLAY = '"IBM Plex Sans Condensed", "IBM Plex Sans", system-ui, sans-serif';
const FONT_SANS = '"IBM Plex Sans", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

function getPalette(theme: ThemeMode): PlatePalette {
  return theme === 'daylight' ? DAYLIGHT_PALETTE : OBSIDIAN_PALETTE;
}

function getCategoryColor(category: Category, theme: ThemeMode): string {
  return theme === 'daylight'
    ? CATEGORY_META[category].colorDaylight
    : CATEGORY_META[category].colorObsidian;
}

const DANGLING_END_WORDS = new Set<string>([
  'and',
  'or',
  'but',
  'without',
  'with',
  'for',
  'to',
  'of',
  'in',
  'on',
  'at',
  'by',
  'from',
  'the',
  'a',
  'an',
  'that',
  'as',
]);

/**
 * Wraps text into at most `maxLines` lines fitting `maxWidth`.
 * If text exceeds `maxLines`, packs the final line up to `maxWidth - measureText('…')`,
 * trims dangling trailing conjunctions/prepositions, and appends `…` cleanly.
 */
export function wrapTextLines(
  ctx: { measureText(text: string): { width: number } },
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];

  const lines: string[] = [];
  let idx = 0;

  while (idx < words.length && lines.length < maxLines - 1) {
    let line = words[idx++];
    while (idx < words.length) {
      const candidate = `${line} ${words[idx]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        idx += 1;
      } else {
        break;
      }
    }
    lines.push(line);
  }

  if (idx >= words.length) {
    return lines;
  }

  const remaining = words.slice(idx).join(' ');
  if (ctx.measureText(remaining).width <= maxWidth) {
    lines.push(remaining);
    return lines;
  }

  const ellipsis = '…';
  const ellipsisW = ctx.measureText(ellipsis).width;
  const budget = Math.max(0, maxWidth - ellipsisW);
  const lastWords: string[] = [];
  let current = '';

  for (let j = idx; j < words.length; j++) {
    const word = words[j];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= budget) {
      current = candidate;
      lastWords.push(word);
    } else {
      break;
    }
  }

  while (lastWords.length > 2) {
    const tailClean = lastWords[lastWords.length - 1]
      .toLowerCase()
      .replace(/[.,;:!?—-]+$/, '');
    if (DANGLING_END_WORDS.has(tailClean)) {
      lastWords.pop();
    } else {
      break;
    }
  }

  let finalLine = lastWords.join(' ').replace(/[,;:\s—-]+$/, '');
  if (!finalLine) {
    let token = words[idx];
    while (token.length > 1 && ctx.measureText(token).width > budget) {
      token = token.slice(0, -1);
    }
    finalLine = token;
  }

  lines.push(`${finalLine}${ellipsis}`);
  return lines;
}

/**
 * Draws the Swiss Technical Intelligence Plate ground:
 * solid Carbon (#090A0C) or Archival Drafting Paper (#EFEFED), hairline grid,
 * crisp 1px outer frame, and engraved corner registration ticks. Zero radial blur halos.
 */
function drawSwissPlateBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: PlatePalette
): void {
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, width, height);

  // Subtle millimeter/drafting grid
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
    ctx.stroke();
  }

  // Crisp 0px-radius outer plate frame
  const inset = 24;
  ctx.strokeStyle = palette.ruleSubtle;
  ctx.lineWidth = 1;
  ctx.strokeRect(inset + 0.5, inset + 0.5, width - inset * 2 - 1, height - inset * 2 - 1);

  // Engraved registration corner ticks (all 4 corners)
  const tickLen = 18;
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  const corners: Array<[number, number, number, number]> = [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tickLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tickLen, cy);
    ctx.stroke();
  }
}

function drawScoreBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pct: number,
  fill: string,
  track: string
): void {
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);
  const clamped = Math.max(0, Math.min(100, pct));
  if (clamped > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.round((w * clamped) / 100), h);
  }
}

/** Wait for loaded web fonts (IBM Plex) cleanly before canvas rendering. */
export async function waitForBriefFonts(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading errors
    }
  }
}

/**
 * Renders the v3 Swiss Technical Intelligence Plate (16:9 QBR Slide or 9:16 Share Card)
 * in either Carbon Plate (`obsidian`) or Archival Drafting Plate (`daylight`),
 * featuring Extension Blind-Spot %, RFC 7208 SPF/DMARC posture, Est. SaaS Floor, and ICP Fit.
 */
export function renderAccountBriefCanvas(
  result: DomainScanResult,
  format: BriefFormat = '16:9',
  theme: ThemeMode = 'obsidian',
  playbook?: IcpPlaybook | null
): HTMLCanvasElement {
  const isWide = format === '16:9';
  const width = isWide ? 1200 : 1080;
  const height = isWide ? 675 : 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getPalette(theme);
  drawSwissPlateBase(ctx, width, height, palette);

  const padX = isWide ? 56 : 64;
  const contentW = width - padX * 2;
  const vendors = getDetectedVendors(result);
  const thirdPartyCore = vendors.filter((v) => !v.isSelfVerification);
  const dateLabel = formatHumanUtcDate(result.checkedUtc);
  const host = result.normalizedHost || result.host;
  const activePlaybook = playbook ?? BUILTIN_ICP_PLAYBOOKS[0];
  const dossier = generateOutreachDossier(result, activePlaybook);
  const maturity = computeMaturityScorecard(result);
  const spfAudit = auditSpfRecord(result);
  const extStats = getVendorExtensionStats(result);
  const icp = evaluateAccountIcp(result, activePlaybook);
  const spendFloorLabel = formatUsdFloorRange(icp.estAnnualFootprintUsd);
  const spfBadgeText = `SPF ${spfAudit.lookupCount}/10 ${spfAudit.status.toUpperCase()}`;

  // ── 1. Top Plate Registration Bar ────────────────────────────────────────
  const topBarY = isWide ? 56 : 74;
  ctx.fillStyle = palette.signal;
  ctx.fillRect(padX, topBarY - 9, 8, 8);

  ctx.fillStyle = palette.inkMuted;
  ctx.font = `600 ${isWide ? 12 : 16}px ${FONT_MONO}`;
  ctx.fillText('BULKTECHSTACK // DNS INTELLIGENCE PLATE', padX + 18, topBarY);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.inkSubtle;
  const plateStamp = `${result.isSnapshot ? 'SNAPSHOT' : 'LIVE DOH'} · ${dateLabel.toUpperCase()} · ${format}`;
  ctx.fillText(plateStamp, width - padX, topBarY);
  ctx.textAlign = 'left';

  ctx.strokeStyle = palette.ruleSubtle;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, topBarY + (isWide ? 14 : 20));
  ctx.lineTo(width - padX, topBarY + (isWide ? 14 : 20));
  ctx.stroke();

  // ── 2. Domain Masthead + Status Tag ──────────────────────────────────────
  const titleY = isWide ? 122 : 166;
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = `600 ${isWide ? 52 : 70}px ${FONT_DISPLAY}`;
  ctx.fillText(host, padX, titleY, contentW - (isWide ? 240 : 0));

  if (isWide) {
    ctx.textAlign = 'right';
    ctx.fillStyle =
      result.status === 'Match'
        ? palette.statusOk
        : result.status === 'Partial match' || result.status === 'Inconclusive'
          ? palette.statusWarn
          : palette.inkMuted;
    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.fillText(
      `${result.status.toUpperCase()} · ${thirdPartyCore.length} THIRD-PARTY · ${result.latencyMs} MS`,
      width - padX,
      titleY - 12
    );
    ctx.fillStyle = palette.inkSubtle;
    ctx.font = `400 12px ${FONT_MONO}`;
    ctx.fillText(
      `RESOLVER ${result.resolverUsed.toUpperCase()} · ${result.dmarcPolicy ?? 'NO DMARC'} · ${spfBadgeText}`,
      width - padX,
      titleY + 10
    );
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillText(
      `${result.status} · ${thirdPartyCore.length} third-party vendors · ${spfBadgeText} · ${result.resolverUsed} (${result.latencyMs} ms)`,
      padX,
      titleY + 42,
      contentW
    );
  }

  // ── 3. Deterministic v3 Telemetry Strip (Blind-Spot, SPF/DMARC, Spend Floor, ICP Fit) ──
  const stripY = isWide ? 146 : 244;
  const stripH = isWide ? 88 : 132;
  const stripCols = isWide ? 4 : 2;
  const stripRows = isWide ? 1 : 2;
  const cellW = contentW / stripCols;

  ctx.fillStyle = palette.panel;
  ctx.fillRect(padX, stripY, contentW, stripH * stripRows);
  ctx.strokeStyle = palette.ruleSubtle;
  ctx.lineWidth = 1;
  ctx.strokeRect(padX + 0.5, stripY + 0.5, contentW - 1, stripH * stripRows - 1);

  const telemetryCells = [
    {
      label: 'EXTENSION BLIND-SPOT',
      value: `${extStats.blindSpotPct}%`,
      unit: ' DNS-ONLY',
      sub: `${extStats.blindSpotCount} of ${extStats.total} invisible to extensions`,
      pct: extStats.blindSpotPct,
      accent: palette.signal,
    },
    {
      label: 'SPF / DMARC (RFC 7208)',
      value: maturity.emailAuthGrade,
      unit: ` · ${spfAudit.lookupCount}/10`,
      sub: `${result.dmarcPolicy ?? 'No DMARC'} · SPF ${spfAudit.status}`,
      pct: maturity.emailAuthScore,
      accent:
        spfAudit.status === 'overflow'
          ? palette.statusErr
          : maturity.emailAuthScore >= 80 && spfAudit.status === 'safe'
            ? palette.statusOk
            : palette.statusWarn,
    },
    {
      label: 'EST. SAAS FLOOR',
      value: spendFloorLabel,
      unit: '',
      sub: `${icp.spendBreakdown.length} priced vendors (list floor)`,
      pct: Math.min(100, Math.round((icp.estAnnualFootprintUsd[0] / 300_000) * 100)),
      accent: getCategoryColor('crm', theme),
    },
    {
      label: `ICP FIT · ${icp.priorityTier.toUpperCase()}`,
      value: `${icp.fitScore}`,
      unit: '/100',
      sub: `${activePlaybook.shortLabel} · Maturity ${maturity.composite}`,
      pct: icp.fitScore,
      accent:
        icp.priorityTier === 'Hot'
          ? palette.statusOk
          : icp.priorityTier === 'Warm'
            ? palette.statusWarn
            : getCategoryColor('ai', theme),
    },
  ];

  telemetryCells.forEach((cell, idx) => {
    const col = idx % stripCols;
    const row = Math.floor(idx / stripCols);
    const cx = padX + col * cellW;
    const cy = stripY + row * stripH;

    if (col > 0) {
      ctx.strokeStyle = palette.ruleSubtle;
      ctx.beginPath();
      ctx.moveTo(cx + 0.5, cy);
      ctx.lineTo(cx + 0.5, cy + stripH);
      ctx.stroke();
    }
    if (row > 0) {
      ctx.strokeStyle = palette.ruleSubtle;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 0.5);
      ctx.lineTo(cx + cellW, cy + 0.5);
      ctx.stroke();
    }

    const innerPad = isWide ? 16 : 24;
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 ${isWide ? 10.5 : 13}px ${FONT_MONO}`;
    ctx.fillText(cell.label, cx + innerPad, cy + (isWide ? 22 : 30));

    ctx.fillStyle = palette.inkPrimary;
    ctx.font = `600 ${isWide ? 28 : 40}px ${FONT_DISPLAY}`;
    const valW = ctx.measureText(cell.value).width;
    ctx.fillText(cell.value, cx + innerPad, cy + (isWide ? 54 : 78));

    ctx.fillStyle = palette.inkSubtle;
    ctx.font = `500 ${isWide ? 13 : 18}px ${FONT_MONO}`;
    ctx.fillText(cell.unit, cx + innerPad + valW + 3, cy + (isWide ? 54 : 78));

    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `400 ${isWide ? 11.5 : 15}px ${FONT_SANS}`;
    ctx.fillText(cell.sub, cx + innerPad, cy + (isWide ? 72 : 104), cellW - innerPad * 2);

    drawScoreBar(
      ctx,
      cx + innerPad,
      cy + stripH - (isWide ? 8 : 12),
      cellW - innerPad * 2,
      isWide ? 3 : 4,
      cell.pct,
      cell.accent,
      palette.barTrack
    );
  });

  // ── 4. Categorized Vendor Table + Buyer Routing ──────────────────────────
  if (isWide) {
    const bodyTop = stripY + stripH + 22;
    const bodyBottom = height - 74;
    const bodyH = bodyBottom - bodyTop;
    const leftW = Math.round(contentW * 0.64);
    const rightX = padX + leftW + 20;
    const rightW = contentW - leftW - 20;

    // Left: 5-Category Hairline Vendor Table
    ctx.fillStyle = palette.panel;
    ctx.fillRect(padX, bodyTop, leftW, bodyH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.strokeRect(padX + 0.5, bodyTop + 0.5, leftW - 1, bodyH - 1);

    const headerH = 32;
    ctx.fillStyle = palette.cell;
    ctx.fillRect(padX + 1, bodyTop + 1, leftW - 2, headerH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(padX, bodyTop + headerH + 0.5);
    ctx.lineTo(padX + leftW, bodyTop + headerH + 0.5);
    ctx.stroke();

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillText(`DETECTED STACK BY CATEGORY (${thirdPartyCore.length})`, padX + 16, bodyTop + 20);
    ctx.textAlign = 'right';
    ctx.fillText('THIRD-PARTY PUBLIC DNS', padX + leftW - 16, bodyTop + 20);
    ctx.textAlign = 'left';

    const rowH = Math.floor((bodyH - headerH) / CATEGORY_ORDER.length);
    CATEGORY_ORDER.forEach((cat, idx) => {
      const ry = bodyTop + headerH + idx * rowH;
      if (idx > 0) {
        ctx.strokeStyle = palette.ruleSubtle;
        ctx.beginPath();
        ctx.moveTo(padX, ry + 0.5);
        ctx.lineTo(padX + leftW, ry + 0.5);
        ctx.stroke();
      }

      const catColor = getCategoryColor(cat, theme);
      const matches = thirdPartyCore.filter((v) => v.category === cat);

      // Category spectral bar & label
      ctx.fillStyle = catColor;
      ctx.fillRect(padX + 12, ry + 14, 3, rowH - 28);

      ctx.fillStyle = palette.inkPrimary;
      ctx.font = `600 12.5px ${FONT_SANS}`;
      ctx.fillText(CATEGORY_META[cat].shortLabel, padX + 24, ry + 26);

      ctx.fillStyle = palette.inkSubtle;
      ctx.font = `500 11px ${FONT_MONO}`;
      ctx.fillText(`${matches.length}`, padX + 24, ry + 44);

      const listX = padX + 112;
      const listW = leftW - 128;
      if (matches.length === 0) {
        ctx.fillStyle = palette.inkSubtle;
        ctx.font = `400 12.5px ${FONT_MONO}`;
        ctx.fillText('— No verified signals', listX, ry + Math.round(rowH / 2) + 4);
      } else {
        const names = matches.map((m) => m.name).join(' · ');
        ctx.fillStyle = palette.inkSecondary;
        ctx.font = `500 13px ${FONT_SANS}`;
        const lines = wrapTextLines(ctx, names, listW, 2);
        const startTextY = lines.length === 1 ? ry + Math.round(rowH / 2) + 4 : ry + 24;
        lines.forEach((ln, li) => {
          ctx.fillText(ln, listX, startTextY + li * 19);
        });
      }
    });

    // Right: Buyer Routing & Tailored Opener Plate
    ctx.fillStyle = palette.panel;
    ctx.fillRect(rightX, bodyTop, rightW, bodyH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.strokeRect(rightX + 0.5, bodyTop + 0.5, rightW - 1, bodyH - 1);

    ctx.fillStyle = palette.cell;
    ctx.fillRect(rightX + 1, bodyTop + 1, rightW - 2, headerH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(rightX, bodyTop + headerH + 0.5);
    ctx.lineTo(rightX + rightW, bodyTop + headerH + 0.5);
    ctx.stroke();

    ctx.fillStyle = palette.signal;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillText('BUYER ROUTING & OUTREACH', rightX + 16, bodyTop + 20);

    let ry = bodyTop + headerH + 20;
    const innerW = rightW - 32;

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillText('PRIMARY STAKEHOLDER', rightX + 16, ry);
    ry += 18;
    ctx.fillStyle = palette.inkPrimary;
    ctx.font = `600 16px ${FONT_DISPLAY}`;
    ctx.fillText(dossier.primaryPersona, rightX + 16, ry, innerW);

    ry += 22;
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillText('SECONDARY STAKEHOLDER', rightX + 16, ry);
    ry += 17;
    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillText(dossier.secondaryPersona, rightX + 16, ry, innerW);

    ry += 14;
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(rightX + 16, ry);
    ctx.lineTo(rightX + rightW - 16, ry);
    ctx.stroke();

    ry += 18;
    const activeVariant = dossier.variants[dossier.defaultPersona];
    ctx.fillStyle = palette.signal;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillText(`OPENER · ${activeVariant.label.toUpperCase()}`, rightX + 16, ry);
    ry += 18;

    ctx.fillStyle = palette.inkPrimary;
    ctx.font = `600 13px ${FONT_SANS}`;
    const subjLines = wrapTextLines(ctx, activeVariant.emailSubject, innerW, 2);
    subjLines.forEach((ln) => {
      ctx.fillText(ln, rightX + 16, ry);
      ry += 17;
    });

    ry += 4;
    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `400 12px ${FONT_SANS}`;
    const availableOpenerH = Math.max(48, bodyBottom - 12 - ry);
    const maxOpenerLines = Math.max(5, Math.min(8, Math.floor(availableOpenerH / 16.5)));
    const bodyLines = wrapTextLines(
      ctx,
      activeVariant.emailBody.replace(/\n+/g, ' '),
      innerW,
      maxOpenerLines
    );
    bodyLines.forEach((ln) => {
      if (ry <= bodyBottom - 10) {
        ctx.fillText(ln, rightX + 16, ry);
        ry += 16.5;
      }
    });
  } else {
    // ── 9:16 Vertical Technical Intelligence Card ──────────────────────────
    let curY = stripY + stripH * stripRows + 34;

    // Categorized Vendor Table
    const tableHeaderH = 44;
    const rowH = 112;
    const tableH = tableHeaderH + CATEGORY_ORDER.length * rowH;

    ctx.fillStyle = palette.panel;
    ctx.fillRect(padX, curY, contentW, tableH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.strokeRect(padX + 0.5, curY + 0.5, contentW - 1, tableH - 1);

    ctx.fillStyle = palette.cell;
    ctx.fillRect(padX + 1, curY + 1, contentW - 2, tableHeaderH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(padX, curY + tableHeaderH + 0.5);
    ctx.lineTo(padX + contentW, curY + tableHeaderH + 0.5);
    ctx.stroke();

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillText(`CATEGORIZED STACK LEDGER (${thirdPartyCore.length})`, padX + 24, curY + 28);

    CATEGORY_ORDER.forEach((cat, idx) => {
      const ry = curY + tableHeaderH + idx * rowH;
      if (idx > 0) {
        ctx.strokeStyle = palette.ruleSubtle;
        ctx.beginPath();
        ctx.moveTo(padX, ry + 0.5);
        ctx.lineTo(padX + contentW, ry + 0.5);
        ctx.stroke();
      }
      const catColor = getCategoryColor(cat, theme);
      const matches = thirdPartyCore.filter((v) => v.category === cat);

      ctx.fillStyle = catColor;
      ctx.fillRect(padX + 20, ry + 20, 4, rowH - 40);

      ctx.fillStyle = palette.inkPrimary;
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.fillText(CATEGORY_META[cat].label, padX + 38, ry + 42);

      ctx.fillStyle = palette.inkSubtle;
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillText(`${matches.length} matched`, padX + 38, ry + 68);

      const listX = padX + 250;
      const listW = contentW - 274;
      if (matches.length === 0) {
        ctx.fillStyle = palette.inkSubtle;
        ctx.font = `400 16px ${FONT_MONO}`;
        ctx.fillText('— No verified signals', listX, ry + 56);
      } else {
        ctx.fillStyle = palette.inkSecondary;
        ctx.font = `500 18px ${FONT_SANS}`;
        const lines = wrapTextLines(ctx, matches.map((m) => m.name).join(' · '), listW, 3);
        lines.forEach((ln, li) => {
          ctx.fillText(ln, listX, ry + 38 + li * 26);
        });
      }
    });

    curY += tableH + 34;

    // Buyer Routing & Outreach Panel
    const footerTop = height - 134;
    const routingH = Math.max(420, footerTop - curY - 26);
    ctx.fillStyle = palette.panel;
    ctx.fillRect(padX, curY, contentW, routingH);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.strokeRect(padX + 0.5, curY + 0.5, contentW - 1, routingH - 1);

    ctx.fillStyle = palette.cell;
    ctx.fillRect(padX + 1, curY + 1, contentW - 2, 44);
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(padX, curY + 45.5);
    ctx.lineTo(padX + contentW, curY + 45.5);
    ctx.stroke();

    ctx.fillStyle = palette.signal;
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillText('BUYER ROUTING & OUTREACH BRIEF', padX + 24, curY + 28);

    const innerX = padX + 28;
    const innerW = contentW - 56;
    let y = curY + 74;

    // Stakeholders 2-column split
    const halfW = (innerW - 24) / 2;
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText('PRIMARY STAKEHOLDER', innerX, y);
    ctx.fillText('SECONDARY STAKEHOLDER', innerX + halfW + 24, y);
    y += 28;

    ctx.fillStyle = palette.inkPrimary;
    ctx.font = `600 23px ${FONT_DISPLAY}`;
    ctx.fillText(dossier.primaryPersona, innerX, y, halfW);
    ctx.fillText(dossier.secondaryPersona, innerX + halfW + 24, y, halfW);
    y += 26;

    ctx.strokeStyle = palette.ruleSubtle;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();
    y += 28;

    // Key signals
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.fillText('KEY ACCOUNT PROOFS', innerX, y);
    y += 26;

    const openerReserve = 212;
    const proofCeilingY = curY + routingH - openerReserve;
    ctx.font = `400 17px ${FONT_SANS}`;
    for (const pt of dossier.talkingPoints.slice(0, 3)) {
      if (y + 24 > proofCeilingY) break;
      const lines = wrapTextLines(ctx, pt, innerW - 24, 3);
      if (y + lines.length * 23 > proofCeilingY + 8) {
        const fitted = wrapTextLines(ctx, pt, innerW - 24, 2);
        ctx.fillStyle = palette.signal;
        ctx.fillRect(innerX, y - 10, 6, 6);
        ctx.fillStyle = palette.inkSecondary;
        fitted.forEach((ln) => {
          ctx.fillText(ln, innerX + 20, y);
          y += 23;
        });
      } else {
        ctx.fillStyle = palette.signal;
        ctx.fillRect(innerX, y - 10, 6, 6);
        ctx.fillStyle = palette.inkSecondary;
        lines.forEach((ln) => {
          ctx.fillText(ln, innerX + 20, y);
          y += 23;
        });
      }
      y += 8;
    }

    // Recommended Opener
    const openerY = Math.max(y + 8, curY + routingH - openerReserve + 10);
    const openerH = curY + routingH - openerY - 20;
    if (openerH >= 120) {
      ctx.fillStyle = palette.cell;
      ctx.fillRect(innerX, openerY, innerW, openerH);
      ctx.strokeStyle = palette.ruleStrong;
      ctx.strokeRect(innerX + 0.5, openerY + 0.5, innerW - 1, openerH - 1);

      const variant = dossier.variants[dossier.defaultPersona];
      ctx.fillStyle = palette.signal;
      ctx.font = `600 12px ${FONT_MONO}`;
      ctx.fillText(`SUGGESTED OPENER · ${variant.label.toUpperCase()}`, innerX + 20, openerY + 26);

      ctx.fillStyle = palette.inkPrimary;
      ctx.font = `600 19px ${FONT_DISPLAY}`;
      ctx.fillText(variant.emailSubject, innerX + 20, openerY + 54, innerW - 40);

      ctx.fillStyle = palette.inkSecondary;
      ctx.font = `400 15.5px ${FONT_SANS}`;
      const bLines = wrapTextLines(ctx, variant.emailBody.replace(/\n+/g, ' '), innerW - 40, 5);
      bLines.forEach((ln, li) => {
        const ly = openerY + 82 + li * 21.5;
        if (ly <= openerY + openerH - 10) {
          ctx.fillText(ln, innerX + 20, ly);
        }
      });
    }
  }

  // ── 5. Clean Non-Overlapping Footer ──────────────────────────────────────
  if (isWide) {
    const ruleY = height - 62;
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, ruleY);
    ctx.lineTo(width - padX, ruleY);
    ctx.stroke();

    ctx.fillStyle = palette.inkSubtle;
    ctx.font = `500 11.5px ${FONT_MONO}`;
    ctx.fillText(
      'Zero server storage · Browser-local RFC 8484 DoH · MX · TXT · NS · CAA · _dmarc · List-price floor only',
      padX,
      height - 38,
      contentW - 210
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = palette.signal;
    ctx.font = `600 12.5px ${FONT_MONO}`;
    ctx.fillText('bulktechstack.com', width - padX, height - 38);
    ctx.textAlign = 'left';
  } else {
    const ruleY = height - 118;
    ctx.strokeStyle = palette.ruleSubtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, ruleY);
    ctx.lineTo(width - padX, ruleY);
    ctx.stroke();

    ctx.fillStyle = palette.inkSubtle;
    ctx.font = `500 14px ${FONT_MONO}`;
    ctx.fillText(
      'Zero server storage · Browser-local RFC 8484 DoH · MX · TXT · NS · CAA · _dmarc',
      padX,
      ruleY + 34,
      contentW
    );

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `500 14px ${FONT_MONO}`;
    ctx.fillText(`Public DNS Plate · ${dateLabel}`, padX, ruleY + 66);

    ctx.textAlign = 'right';
    ctx.fillStyle = palette.signal;
    ctx.font = `600 16px ${FONT_MONO}`;
    ctx.fillText('bulktechstack.com', width - padX, ruleY + 66);
    ctx.textAlign = 'left';
  }

  return canvas;
}

/** Font-ready async wrapper for `renderAccountBriefCanvas`. */
export async function renderAccountBriefCanvasAsync(
  result: DomainScanResult,
  format: BriefFormat = '16:9',
  theme: ThemeMode = 'obsidian',
  playbook?: IcpPlaybook | null
): Promise<HTMLCanvasElement> {
  await waitForBriefFonts();
  return renderAccountBriefCanvas(result, format, theme, playbook);
}

/**
 * Renders a 16:9 Head-to-Head Compare A vs B Swiss Technical Intelligence Plate.
 */
export function renderComparisonBriefCanvas(
  comparison: StackComparison,
  theme: ThemeMode = 'obsidian'
): HTMLCanvasElement {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getPalette(theme);
  drawSwissPlateBase(ctx, width, height, palette);

  const padX = 56;
  const contentW = width - padX * 2;
  const dateLabel = formatHumanUtcDate(comparison.resultA.checkedUtc || comparison.resultB.checkedUtc);

  // Header bar
  ctx.fillStyle = palette.signal;
  ctx.fillRect(padX, 47, 8, 8);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillText('BULKTECHSTACK // COMPETITIVE STACK DIFF PLATE', padX + 18, 56);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.inkSubtle;
  ctx.fillText(`${dateLabel.toUpperCase()} · 16:9`, width - padX, 56);
  ctx.textAlign = 'left';

  // Headline
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = `600 42px ${FONT_DISPLAY}`;
  ctx.fillText(`${comparison.hostA}  vs  ${comparison.hostB}`, padX, 114, contentW - 220);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.signal;
  ctx.font = `600 22px ${FONT_DISPLAY}`;
  ctx.fillText(`${comparison.jaccardPct}% OVERLAP`, width - padX, 108);
  ctx.fillStyle = palette.inkSubtle;
  ctx.font = `500 11.5px ${FONT_MONO}`;
  ctx.fillText(
    `${comparison.shared.length} SHARED · ${comparison.uniqueA.length} ONLY A · ${comparison.uniqueB.length} ONLY B`,
    width - padX,
    126
  );
  ctx.textAlign = 'left';

  // 3-Column Comparison Matrix
  const topY = 148;
  const colH = 342;
  const colW = contentW / 3;
  ctx.fillStyle = palette.panel;
  ctx.fillRect(padX, topY, contentW, colH);
  ctx.strokeStyle = palette.ruleSubtle;
  ctx.strokeRect(padX + 0.5, topY + 0.5, contentW - 1, colH - 1);

  const columns = [
    {
      title: `ONLY ON ${comparison.hostA.toUpperCase()} (${comparison.uniqueA.length})`,
      items: comparison.uniqueA.map((s) => s.name),
      accent: getCategoryColor('ai', theme),
    },
    {
      title: `SHARED STACK (${comparison.shared.length})`,
      items: comparison.shared.map((s) => s.name),
      accent: palette.signal,
    },
    {
      title: `ONLY ON ${comparison.hostB.toUpperCase()} (${comparison.uniqueB.length})`,
      items: comparison.uniqueB.map((s) => s.name),
      accent: getCategoryColor('crm', theme),
    },
  ];

  columns.forEach((col, idx) => {
    const cx = padX + idx * colW;
    if (idx > 0) {
      ctx.strokeStyle = palette.ruleSubtle;
      ctx.beginPath();
      ctx.moveTo(cx + 0.5, topY);
      ctx.lineTo(cx + 0.5, topY + colH);
      ctx.stroke();
    }
    ctx.fillStyle = palette.cell;
    ctx.fillRect(cx + 1, topY + 1, colW - 2, 34);
    ctx.fillStyle = col.accent;
    ctx.fillRect(cx + 1, topY + 1, colW - 2, 2);

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillText(col.title, cx + 14, topY + 22, colW - 28);

    let y = topY + 56;
    if (col.items.length === 0) {
      ctx.fillStyle = palette.inkSubtle;
      ctx.font = `400 13px ${FONT_MONO}`;
      ctx.fillText('— None', cx + 14, y);
    } else {
      ctx.fillStyle = palette.inkSecondary;
      ctx.font = `500 13.5px ${FONT_SANS}`;
      for (const name of col.items.slice(0, 11)) {
        ctx.fillText(`• ${name}`, cx + 14, y, colW - 28);
        y += 24;
      }
      if (col.items.length > 11) {
        ctx.fillStyle = palette.signal;
        ctx.font = `600 12px ${FONT_MONO}`;
        ctx.fillText(`+${col.items.length - 11} more`, cx + 14, y);
      }
    }
  });

  // Bottom Displacement Strip
  const dispY = topY + colH + 16;
  const dispH = 92;
  ctx.fillStyle = palette.panel;
  ctx.fillRect(padX, dispY, contentW, dispH);
  ctx.strokeStyle = palette.ruleSubtle;
  ctx.strokeRect(padX + 0.5, dispY + 0.5, contentW - 1, dispH - 1);

  const leadAngle = comparison.displacementAngles[0];
  ctx.fillStyle = palette.signal;
  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.fillText('LEAD DISPLACEMENT SIGNAL', padX + 16, dispY + 22);

  if (leadAngle) {
    ctx.fillStyle = palette.inkPrimary;
    ctx.font = `600 16px ${FONT_DISPLAY}`;
    ctx.fillText(leadAngle.headline, padX + 16, dispY + 46, contentW - 32);
    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `400 13px ${FONT_SANS}`;
    ctx.fillText(`${leadAngle.evidence} ${leadAngle.angle}`, padX + 16, dispY + 70, contentW - 32);
  }

  // Footer
  ctx.strokeStyle = palette.ruleSubtle;
  ctx.beginPath();
  ctx.moveTo(padX, height - 56);
  ctx.lineTo(width - padX, height - 56);
  ctx.stroke();
  ctx.fillStyle = palette.inkSubtle;
  ctx.font = `500 11.5px ${FONT_MONO}`;
  ctx.fillText(
    'Zero server storage · Browser-local RFC 8484 DoH comparison plate',
    padX,
    height - 34
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.signal;
  ctx.font = `600 12.5px ${FONT_MONO}`;
  ctx.fillText('bulktechstack.com', width - padX, height - 34);
  ctx.textAlign = 'left';

  return canvas;
}

export async function renderComparisonBriefCanvasAsync(
  comparison: StackComparison,
  theme: ThemeMode = 'obsidian'
): Promise<HTMLCanvasElement> {
  await waitForBriefFonts();
  return renderComparisonBriefCanvas(comparison, theme);
}

/** Async non-blocking HTMLCanvasElement -> PNG Blob helper for clipboard & downloads. */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = 'image/png'
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas.toBlob is unavailable in this environment.'));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode canvas to PNG blob.'));
        return;
      }
      resolve(blob);
    }, type);
  });
}

/** Copy rendered Brief Plate PNG directly to the system clipboard (for Slack / Notion / Slides). */
export async function copyBriefCanvasToClipboard(
  canvas: HTMLCanvasElement
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    const blob = await canvasToBlob(canvas, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export async function downloadAccountBriefPng(
  result: DomainScanResult,
  format: BriefFormat = '16:9',
  theme: ThemeMode = 'obsidian',
  playbook?: IcpPlaybook | null
): Promise<void> {
  const canvas = await renderAccountBriefCanvasAsync(result, format, theme, playbook);
  const host = (result.normalizedHost || result.host).replace(/[^a-z0-9.-]/gi, '_');
  const suffix = format === '16:9' ? 'qbr-16x9' : 'card-9x16';
  const filename = `${host}-dns-plate-${theme}-${suffix}.png`;

  try {
    const blob = await canvasToBlob(canvas, 'image/png');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // Graceful no-op in headless/unsupported environments
  }
}
