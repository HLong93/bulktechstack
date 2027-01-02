import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InputDock } from '../src/components/InputDock';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const clarityConsentJs = readFileSync(resolve(process.cwd(), 'public/clarity-consent.js'), 'utf8');

function extractBlock(source: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\r?\\n)\\s*${escaped}\\s*\\{`).exec(source);
  expect(match, `Missing CSS block for ${selector}`).not.toBeNull();
  const open = source.indexOf('{', match!.index);
  expect(open, `Missing opening brace for ${selector}`).toBeGreaterThanOrEqual(match!.index);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`Unclosed CSS block for ${selector}`);
}

function parseTokens(block: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const match of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '').trim();
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    throw new Error(`Expected 6-digit hex color, received: ${hex}`);
  }
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('HLO-1064 / HLO-1219: Dual-theme CTA & sibling button contrast hardening', () => {
  const themes = [
    { name: 'obsidian', selector: "[data-theme='obsidian']" },
    { name: 'daylight', selector: "[data-theme='daylight']" },
  ] as const;

  for (const theme of themes) {
    it(`maintains WCAG AAA (>=7:1) primary/secondary and AA (>=4.5:1) sibling/disabled CTA tokens in ${theme.name}`, () => {
      const tokens = parseTokens(extractBlock(css, theme.selector));
      const get = (name: string) => {
        const value = tokens.get(name);
        expect(value, `Missing ${name} in ${theme.name}`).toBeDefined();
        return value!;
      };

      // Primary CTA normal, hover/focus, and disabled states
      expect(contrastRatio(get('--bts-action-ink'), get('--bts-action-bg'))).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(get('--bts-action-ink'), get('--bts-action-hover'))).toBeGreaterThanOrEqual(7.0);
      expect(
        contrastRatio(get('--bts-action-disabled-ink'), get('--bts-action-disabled-bg'))
      ).toBeGreaterThanOrEqual(7.0);

      // Signal, secondary, ghost, and danger sibling buttons (enabled + disabled)
      expect(contrastRatio(get('--bts-signal-ink'), get('--bts-signal'))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(get('--bts-ink-primary'), get('--bts-bg-elevated'))).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(get('--bts-ink-primary'), get('--bts-bg-hover'))).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(get('--bts-ink-secondary'), get('--bts-bg-base'))).toBeGreaterThanOrEqual(7.0);
      expect(
        contrastRatio(get('--bts-btn-disabled-ink'), get('--bts-btn-disabled-bg'))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(get('--bts-btn-disabled-ink'), get('--bts-bg-base'))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(get('--bts-btn-disabled-ink'), get('--bts-bg-elevated'))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(get('--bts-signal-disabled-ink'), get('--bts-signal-disabled-bg'))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(get('--bts-danger-disabled-ink'), get('--bts-danger-disabled-bg'))
      ).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('uses light ink on dark-native obsidian primary CTA so dark surfaces (incl. #172029) never collapse to 1.20:1', () => {
    const obsidianTokens = parseTokens(extractBlock(css, "[data-theme='obsidian']"));
    const actionInk = obsidianTokens.get('--bts-action-ink')!;
    const actionDisabledInk = obsidianTokens.get('--bts-action-disabled-ink')!;
    const actionBorder = obsidianTokens.get('--bts-action-border')!;
    const bgBase = obsidianTokens.get('--bts-bg-base')!;

    for (const darkSurface of ['#090a0c', '#0f1115', '#161920', '#172029']) {
      expect(contrastRatio(actionInk, darkSurface)).toBeGreaterThanOrEqual(7.0);
      expect(contrastRatio(actionDisabledInk, darkSurface)).toBeGreaterThanOrEqual(7.0);
    }
    // Non-text precision border clearly separates the primary CTA from the dark rail surface
    expect(contrastRatio(actionBorder, bgBase)).toBeGreaterThanOrEqual(3.0);
  });

  it('removes hardcoded #172029 from clarity-consent.js and inherits theme surface/ink tokens', () => {
    expect(clarityConsentJs).not.toMatch(/#172029/i);
    expect(clarityConsentJs).toContain('var(--bts-bg-elevated');
    expect(clarityConsentJs).toContain('var(--bts-ink-primary');
    expect(clarityConsentJs).toContain('var(--bts-border-strong');
  });

  it('prevents opacity-based disabled contrast decay, locks button/link/visited/focus/disabled states, and avoids gradients', () => {
    const baseDisabled = extractBlock(css, '.bts-btn:disabled');
    expect(baseDisabled).toContain('opacity: 1;');
    expect(baseDisabled).toContain('background-color: var(--bts-btn-disabled-bg);');
    expect(baseDisabled).toContain('color: var(--bts-btn-disabled-ink);');

    const primarySelector =
      '.bts-btn-primary, button.bts-btn.bts-btn-primary, a.bts-btn.bts-btn-primary, a.bts-btn-primary:visited';
    const primaryBlock = extractBlock(css, primarySelector);
    expect(primaryBlock).toContain('transition-property: transform;');
    expect(primaryBlock).toContain('background-image: none;');
    expect(primaryBlock).toContain('background-color: var(--bts-action-bg);');
    expect(primaryBlock).toContain('border-color: var(--bts-action-border);');
    expect(primaryBlock).toContain('color: var(--bts-action-ink);');
    expect(primaryBlock).not.toMatch(/linear-gradient|radial-gradient/i);

    const focusBlock = extractBlock(
      css,
      '.bts-btn-primary:focus-visible, a.bts-btn.bts-btn-primary:focus-visible'
    );
    expect(focusBlock).toContain('outline: 2px solid var(--bts-signal);');

    const disabledBlock = extractBlock(
      css,
      '.bts-btn-primary:disabled, button.bts-btn.bts-btn-primary:disabled'
    );
    expect(disabledBlock).toContain('opacity: 1;');
    expect(disabledBlock).toContain('background-color: var(--bts-action-disabled-bg);');
    expect(disabledBlock).toContain('color: var(--bts-action-disabled-ink);');

    for (const selector of [
      '.bts-btn-signal:disabled, button.bts-btn.bts-btn-signal:disabled',
      '.bts-btn-secondary:disabled, button.bts-btn.bts-btn-secondary:disabled',
      '.bts-btn-ghost:disabled, button.bts-btn.bts-btn-ghost:disabled',
      '.bts-btn-danger:disabled, button.bts-btn.bts-btn-danger:disabled',
    ]) {
      expect(extractBlock(css, selector)).toContain('opacity: 1;');
    }
  });

  it('locks .obs-rail-actions primary CTA and hardens mobile <=768px tap target & sibling ghost surface contrast', () => {
    const railPrimary = extractBlock(css, '.obs-rail-actions > .bts-btn.bts-btn-primary');
    expect(railPrimary).toContain('background-color: var(--bts-action-bg);');
    expect(railPrimary).toContain('border-color: var(--bts-action-border);');
    expect(railPrimary).toContain('color: var(--bts-action-ink);');

    const railDisabled = extractBlock(css, '.obs-rail-actions > .bts-btn.bts-btn-primary:disabled');
    expect(railDisabled).toContain('opacity: 1;');
    expect(railDisabled).toContain('background-color: var(--bts-action-disabled-bg);');

    const mobileMedia = extractBlock(css, '@media (max-width: 768px)');
    const mobileLg = extractBlock(mobileMedia, '.obs-rail-actions .bts-btn-lg');
    expect(mobileLg).toContain('min-height: 44px;');
    expect(mobileLg).toContain('white-space: normal;');

    const mobileGhost = extractBlock(mobileMedia, '.obs-rail-actions .bts-btn-ghost');
    expect(mobileGhost).toContain('background-color: var(--bts-bg-elevated);');
    expect(mobileGhost).toContain('color: var(--bts-ink-primary);');

    const mobileGhostDisabled = extractBlock(mobileMedia, '.obs-rail-actions .bts-btn-ghost:disabled');
    expect(mobileGhostDisabled).toContain('opacity: 1;');
    expect(mobileGhostDisabled).toContain('color: var(--bts-btn-disabled-ink);');
  });

  it('renders the homepage primary CTA button inside .obs-rail-actions with expected classes', () => {
    const html = renderToStaticMarkup(
      createElement(InputDock, {
        domainsText: 'stripe.com\nlinear.app\nvercel.com\ncloudflare.com\nnotion.so',
        onDomainsTextChange: () => {},
        sheet: null,
        onFileUpload: () => {},
        onClearFile: () => {},
        selectedColumn: '',
        onSelectColumn: () => {},
        onLoadPreset: () => {},
        onRunScan: () => {},
        onSample: () => {},
        onViewPack: () => {},
        busy: false,
        progress: null,
        error: null,
        notice: null,
      })
    );

    expect(html).toContain('class="obs-rail-actions"');
    expect(html).toMatch(
      /<div class="obs-rail-actions">[\s\S]*?<button[^>]*class="bts-btn bts-btn-primary bts-btn-lg csv-cta-primary"[^>]*>Resolve 5 domains<\/button>/
    );
  });
});
