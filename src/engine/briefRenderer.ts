import type { BriefFormat, Category, DomainScanResult } from './types';
import { getDetectedVendors } from './domainSignals';
import { CATEGORY_META } from './vendorCatalog';
import { formatHumanUtcDate, generateOutreachDossier } from './outreachTemplates';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        current = word;
        break;
      }
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && ctx.measureText(lines[lastIdx]).width > maxWidth) {
    let trimmed = lines[lastIdx];
    while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lastIdx] = `${trimmed}…`;
  }
  return lines;
}

function drawGridBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = '#04070D';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createRadialGradient(
    width * 0.78,
    height * 0.14,
    40,
    width * 0.78,
    height * 0.14,
    Math.max(width, height) * 0.72
  );
  grad.addColorStop(0, 'rgba(16, 185, 129, 0.12)');
  grad.addColorStop(0.42, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(4, 7, 13, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (height > width) {
    const lowerGrad = ctx.createRadialGradient(
      width * 0.22,
      height * 0.84,
      40,
      width * 0.22,
      height * 0.84,
      width * 0.9
    );
    lowerGrad.addColorStop(0, 'rgba(129, 140, 248, 0.08)');
    lowerGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.08)');
    lowerGrad.addColorStop(1, 'rgba(4, 7, 13, 0)');
    ctx.fillStyle = lowerGrad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 18);
  ctx.stroke();
}

export function renderAccountBriefCanvas(
  result: DomainScanResult,
  format: BriefFormat = '16:9'
): HTMLCanvasElement {
  const isWide = format === '16:9';
  const width = isWide ? 1200 : 1080;
  const height = isWide ? 675 : 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  drawGridBackground(ctx, width, height);

  const padX = isWide ? 64 : 72;
  const contentW = width - padX * 2;
  const vendors = getDetectedVendors(result);
  const dateLabel = formatHumanUtcDate(result.checkedUtc);
  const host = result.normalizedHost || result.host;
  const dossier = generateOutreachDossier(result);

  // Top telemetry bar
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(padX + 6, isWide ? 66 : 86, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${isWide ? 14 : 18}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText('BULKTECHSTACK · DNS SIGNAL OBSERVATORY', padX + 24, isWide ? 71 : 92);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.fillText(`VERIFIED ${dateLabel.toUpperCase()}`, width - padX, isWide ? 71 : 92);
  ctx.textAlign = 'left';

  // Primary Domain Headline
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${isWide ? 60 : 76}px "Space Grotesk", system-ui, sans-serif`;
  ctx.fillText(host, padX, isWide ? 156 : 202, contentW);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `400 ${isWide ? 20 : 26}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(
    `Authoritative public DNS snapshot · ${result.status} · Resolver ${result.resolverUsed}`,
    padX,
    isWide ? 196 : 252,
    contentW
  );

  // KPI Strip (4 boxes in 16:9, 2×2 grid in 9:16)
  const kpis = [
    { label: 'DETECTED VENDORS', value: String(vendors.length), accent: '#F8FAFC' },
    {
      label: 'DMARC POSTURE',
      value: result.dmarcPolicy ?? 'None',
      accent:
        result.dmarcPolicy === 'p=reject'
          ? '#10B981'
          : result.dmarcPolicy === 'p=quarantine'
            ? '#F59E0B'
            : '#94A3B8',
    },
    {
      label: 'SPF RECORD',
      value: result.hasSpf ? 'Present' : 'Absent',
      accent: result.hasSpf ? '#38BDF8' : '#64748B',
    },
    { label: 'DNS LATENCY', value: `${result.latencyMs} ms`, accent: '#818CF8' },
  ];

  const kpiTop = isWide ? 236 : 310;
  const kpiGap = 18;
  const kpiCols = isWide ? 4 : 2;
  const kpiRows = isWide ? 1 : 2;
  const kpiW = (contentW - kpiGap * (kpiCols - 1)) / kpiCols;
  const kpiH = isWide ? 96 : 138;

  kpis.forEach((item, idx) => {
    const col = idx % kpiCols;
    const row = Math.floor(idx / kpiCols);
    const x = padX + col * (kpiW + kpiGap);
    const y = kpiTop + row * (kpiH + kpiGap);

    ctx.fillStyle = 'rgba(13, 21, 36, 0.92)';
    drawRoundedRect(ctx, x, y, kpiW, kpiH, 14);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `600 ${isWide ? 12 : 15}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(item.label, x + 22, y + (isWide ? 34 : 44));

    ctx.fillStyle = item.accent;
    ctx.font = `700 ${isWide ? 30 : 42}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText(item.value, x + 22, y + (isWide ? 74 : 102), kpiW - 44);
  });

  // Detected Vendors Pills section
  const pillSectionY = kpiTop + kpiRows * kpiH + (kpiRows - 1) * kpiGap + (isWide ? 46 : 60);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${isWide ? 13 : 16}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(`DETECTED VENDOR SIGNALS (${vendors.length})`, padX, pillSectionY);

  let cursorX = padX;
  let cursorY = pillSectionY + (isWide ? 24 : 28);
  const pillH = isWide ? 42 : 52;
  const pillGap = isWide ? 12 : 14;
  const maxPills = isWide ? 16 : 20;
  const pillMaxY = isWide ? height - 108 : 1030;

  ctx.font = `600 ${isWide ? 16 : 20}px "Plus Jakarta Sans", system-ui, sans-serif`;

  const displayList = vendors.slice(0, maxPills);
  let renderedCount = 0;
  if (displayList.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${isWide ? 18 : 24}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('No third-party vendor signatures detected in apex DNS records.', padX, cursorY + 30);
  } else {
    for (const sig of displayList) {
      const catColor =
        sig.category === 'auth'
          ? '#10B981'
          : CATEGORY_META[sig.category as Category].colorObsidian;
      const label = sig.name;
      const textW = ctx.measureText(label).width;
      const pillW = Math.ceil(textW + (isWide ? 48 : 58));

      if (cursorX + pillW > width - padX) {
        cursorX = padX;
        cursorY += pillH + pillGap;
      }
      if (cursorY + pillH > pillMaxY) break;

      ctx.fillStyle = 'rgba(13, 21, 36, 0.94)';
      drawRoundedRect(ctx, cursorX, cursorY, pillW, pillH, 10);
      ctx.fill();

      ctx.strokeStyle = sig.isSelfVerification
        ? 'rgba(148, 163, 184, 0.32)'
        : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      if (sig.isSelfVerification) ctx.setLineDash([4, 3]);
      ctx.stroke();
      if (sig.isSelfVerification) ctx.setLineDash([]);

      ctx.fillStyle = catColor;
      ctx.beginPath();
      ctx.arc(cursorX + (isWide ? 18 : 22), cursorY + pillH / 2, isWide ? 4.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = sig.isSelfVerification ? '#CBD5E1' : '#F1F5F9';
      ctx.fillText(label, cursorX + (isWide ? 32 : 38), cursorY + pillH / 2 + (isWide ? 6 : 7));

      cursorX += pillW + pillGap;
      renderedCount += 1;
    }

    const overflowCount = vendors.length - renderedCount;
    if (overflowCount > 0 && cursorY + pillH <= pillMaxY) {
      const moreLabel = `+${overflowCount} more`;
      const moreW = Math.ceil(ctx.measureText(moreLabel).width + 36);
      if (cursorX + moreW > width - padX) {
        cursorX = padX;
        cursorY += pillH + pillGap;
      }
      if (cursorY + pillH <= pillMaxY) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        drawRoundedRect(ctx, cursorX, cursorY, moreW, pillH, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.38)';
        ctx.stroke();
        ctx.fillStyle = '#34D399';
        ctx.fillText(moreLabel, cursorX + 18, cursorY + pillH / 2 + (isWide ? 6 : 7));
      }
    }
  }

  // ── 9:16 Lower Panel: Buyer Routing & Security Posture ───────────────────
  if (!isWide) {
    const panelTop = Math.max(cursorY + pillH + 56, 1020);
    const panelBottom = height - 152;
    const panelH = Math.max(540, panelBottom - panelTop);

    ctx.fillStyle = 'rgba(8, 14, 24, 0.92)';
    drawRoundedRect(ctx, padX, panelTop, contentW, panelH, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const innerX = padX + 40;
    const innerW = contentW - 80;
    let y = panelTop + 52;

    // Panel Heading
    ctx.fillStyle = '#10B981';
    ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('BUYER ROUTING & SECURITY POSTURE', innerX, y);
    y += 30;

    // Stakeholder row (2 cards side-by-side)
    const cardGap = 20;
    const cardW = (innerW - cardGap) / 2;
    const cardH = 112;
    const stakeholders = [
      { label: 'PRIMARY STAKEHOLDER', value: dossier.primaryPersona, dot: '#818CF8' },
      { label: 'SECONDARY STAKEHOLDER', value: dossier.secondaryPersona, dot: '#F59E0B' },
    ];
    stakeholders.forEach((s, idx) => {
      const sx = innerX + idx * (cardW + cardGap);
      ctx.fillStyle = 'rgba(13, 21, 36, 0.92)';
      drawRoundedRect(ctx, sx, y, cardW, cardH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = s.dot;
      ctx.beginPath();
      ctx.arc(sx + 24, y + 34, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#64748B';
      ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(s.label, sx + 38, y + 39);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 22px "Space Grotesk", system-ui, sans-serif';
      const lines = wrapTextLines(ctx, s.value, cardW - 44, 2);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, sx + 22, y + 72 + li * 26);
      });
    });
    y += cardH + 28;

    // Security Posture & Record Coverage row
    const dmarcDetail =
      result.dmarcPolicy === 'p=reject'
        ? 'DMARC p=reject · Strict spoofing enforcement'
        : result.dmarcPolicy === 'p=quarantine'
          ? 'DMARC p=quarantine · Partial enforcement'
          : result.dmarcPolicy === 'p=none'
            ? 'DMARC p=none · Monitoring mode only'
            : 'No DMARC policy published at _dmarc';

    const recordTypesSeen = Array.from(
      new Set(result.groupedSignals.flatMap((g) => g.recordTypes))
    );
    const postureH = 114;
    ctx.fillStyle = 'rgba(13, 21, 36, 0.85)';
    drawRoundedRect(ctx, innerX, y, innerW, postureH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('EMAIL AUTH & RECORD COVERAGE', innerX + 24, y + 34);

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(dmarcDetail, innerX + 24, y + 66, innerW - 48);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `SPF: ${result.hasSpf ? 'Present' : 'Absent'}  ·  Records: ${recordTypesSeen.length > 0 ? recordTypesSeen.join(' · ') : 'None'}  ·  ${result.resolverUsed}`,
      innerX + 24,
      y + 96,
      innerW - 48
    );
    y += postureH + 34;

    // Talking points
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('KEY ACCOUNT SIGNALS', innerX, y);
    y += 28;

    ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
    const maxTalkingPoints = 3;
    dossier.talkingPoints.slice(0, maxTalkingPoints).forEach((point) => {
      if (y > panelBottom - 180) return;
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(innerX + 8, y - 6, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#CBD5E1';
      const wrapped = wrapTextLines(ctx, point, innerW - 30, 2);
      wrapped.forEach((ln) => {
        ctx.fillText(ln, innerX + 26, y);
        y += 28;
      });
      y += 10;
    });

    // Suggested Outreach Angle Box
    const angleTop = Math.max(y + 14, panelBottom - 160);
    const angleH = panelBottom - angleTop - 28;
    if (angleH >= 110) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
      drawRoundedRect(ctx, innerX, angleTop, innerW, angleH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#34D399';
      ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('RECOMMENDED OUTREACH OPENER', innerX + 24, angleTop + 32);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 20px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(dossier.emailSubject, innerX + 24, angleTop + 64, innerW - 48);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 17px "Plus Jakarta Sans", system-ui, sans-serif';
      const bodyLines = wrapTextLines(
        ctx,
        dossier.emailBody.replace(/\n+/g, ' '),
        innerW - 48,
        2
      );
      bodyLines.forEach((ln, li) => {
        ctx.fillText(ln, innerX + 24, angleTop + 94 + li * 24);
      });
    }
  }

  // ── Footer (non-overlapping in BOTH 16:9 and 9:16) ───────────────────────
  if (isWide) {
    const footerY = height - 56;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 26);
    ctx.lineTo(width - padX, footerY - 26);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      'Zero server storage · Browser-local DNS-over-HTTPS · MX · CNAME · TXT · NS · _dmarc',
      padX,
      footerY,
      contentW - 220
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#10B981';
    ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('bulktechstack.com', width - padX, footerY);
    ctx.textAlign = 'left';
  } else {
    const ruleY = height - 122;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, ruleY);
    ctx.lineTo(width - padX, ruleY);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      'Zero server storage · Browser-local DoH · MX · CNAME · TXT · NS · _dmarc',
      padX,
      ruleY + 34,
      contentW
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`Public DNS Snapshot · ${dateLabel}`, padX, ruleY + 66);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#10B981';
    ctx.font = '600 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('bulktechstack.com', width - padX, ruleY + 66);
    ctx.textAlign = 'left';
  }

  return canvas;
}

export async function downloadAccountBriefPng(
  result: DomainScanResult,
  format: BriefFormat = '16:9'
): Promise<void> {
  const canvas = renderAccountBriefCanvas(result, format);
  const host = (result.normalizedHost || result.host).replace(/[^a-z0-9.-]/gi, '_');
  const suffix = format === '16:9' ? 'qbr-16x9' : 'card-9x16';
  const filename = `${host}-dns-brief-${suffix}.png`;

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve();
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png');
  });
}
