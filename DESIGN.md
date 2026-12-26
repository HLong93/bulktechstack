# BulkTechStack v2 — Visual World Bible & Design System Specification

**Product**: BulkTechStack — *DNS Signal Observatory*  
**Visual World**: **Carbon Oscilloscope × Swiss Telecom Cartography**  
**Themes**: **Carbon Observatory** (`[data-theme="obsidian"]`, Default) & **Archival Drafting Lab** (`[data-theme="daylight"]`)  
**Source of Truth**: [src/index.css](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/src/index.css)

---

## 1. Visual Philosophy & Architectural Rules

1. **Machined Monochrome Chrome + Pure Spectral Data**:
   - Primary actions use tactile monochrome keycaps: **Machined Chalk** (`#F3F2EE` / `#090A0C` ink) in Carbon Observatory, **Machined Carbon Ink** (`#111317` / `#F7F7F5` ink) in Archival Drafting Lab.
   - Color is reserved strictly for live DNS telemetry: Calibrated Oscilloscope Cyan (`#2EC4D6` / `#096574`) for focus, active trace, and live wire beams, plus 5 spectral vendor category wavelengths (`ai`, `crm`, `security`, `cloud`, `workspace`).
2. **0px Hairline Architecture (Zero Rounded-Card Soup)**:
   - `0px`: Full-bleed cockpit panes, KPI strata, workbench control bars, continuous tables, Atlas directory, CSV Studio split, Pricing tariff ledger, Methodology sections.
   - `2px–3px`: Machined keycaps, inputs, badges, spectral vendor ticks, matrix cells.
   - `6px`: Floating overlays ONLY (`GlassSelect` `.bts-popover-menu`, `⌘K` `.cmd-dialog`, `.brief-modal`, `.obs-hud-pill`, `.bts-toast`).
   - Neutral elevation shadows (`--bts-shadow-overlay`, `--bts-shadow-hud`) appear exclusively on floating overlays. **Zero colored blur box-shadow halos, zero side-tab borders.**
3. **Bounded Stage Canvas**:
   - The 60fps interactive Signal Topology Graph lives strictly inside `.obs-stage-canvas` (`position: relative; overflow: hidden`) on `/` — NEVER `position: fixed` across subpages.
4. **Zero Inline `<style>` Tags in JSX**:
   - All layout, component, state, responsive, and print rules live centrally in [src/index.css](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/src/index.css).

---

## 2. WCAG-Verified Token Reference (`>= 4.5:1` Both Themes)

| Token | Carbon Observatory (`obsidian`) | Archival Drafting Lab (`daylight`) | Role |
| --- | --- | --- | --- |
| `--bts-bg-void` | `#090A0C` | `#EFEFED` | Ground plane, canvas stage, drafting floor |
| `--bts-bg-base` | `#0F1115` | `#F7F7F5` | Command rail, workbench strata, inspector rail |
| `--bts-bg-elevated` | `#161920` | `#FFFFFF` | Control bars, sticky headers, Specimen Plate |
| `--bts-bg-hover` | `#1D212A` | `#E7E7E3` | Row / control hover |
| `--bts-bg-active` | `#232936` | `#DFDFDA` | Selected row, active segmented state |
| `--bts-bg-input` / `--bts-bg-wire` | `#07080A` | `#FFFFFF` / `#F0F0EC` | Inputs & recessed wire packet wells |
| `--bts-bg-glass` | `rgba(11, 13, 17, 0.86)` | `rgba(247, 247, 245, 0.90)` | 52px header, floating stage HUDs |
| `--bts-bg-glass-strong` | `rgba(15, 17, 21, 0.96)` | `rgba(255, 255, 255, 0.97)` | Smoked-glass `GlassSelect`, `⌘K` palette |
| `--bts-border-subtle` | `rgba(243, 242, 238, 0.08)` | `rgba(17, 19, 23, 0.10)` | Ledger row dividers |
| `--bts-border-default` | `rgba(243, 242, 238, 0.16)` | `rgba(17, 19, 23, 0.18)` | Pane hairlines, inputs, buttons |
| `--bts-border-strong` | `rgba(243, 242, 238, 0.30)` | `rgba(17, 19, 23, 0.34)` | Hover borders, active frames |
| `--bts-ink-primary` | `#F3F2EE` | `#111317` | Headlines, hostnames, KPI values |
| `--bts-ink-secondary` | `#C9C8C2` | `#2E323A` | Body prose, wire excerpts, outreach copy |
| `--bts-ink-muted` | `#A5A49D` | `#4F545D` | Table headers, labels |
| `--bts-ink-subtle` | `#94938C` | `#595E68` | Timestamps, resolver tags, placeholders |
| `--bts-action-bg` / `-hover` / `-ink` | `#F3F2EE` / `#FFFFFF` / `#090A0C` | `#111317` / `#242830` / `#F7F7F5` | Primary keycap CTA |
| `--bts-signal` / `-bright` / `-ink` | `#2EC4D6` / `#67DCEB` / `#051317` | `#096574` / `#064C57` / `#FFFFFF` | Focus ring, active trace, level-3 matrix |
| `--bts-status-ok` (`-dot`) | `#5EE2A6` (`#34C785`) | `#0A6847` (`#0F8A5F`) | Match, `p=reject`, cache hit |
| `--bts-status-warn` (`-dot`) | `#F0C065` (`#E5A93C`) | `#8A4B04` (`#C4730A`) | Partial, retry, `p=quarantine`, dup |
| `--bts-status-err` (`-dot`) | `#FDA4AF` (`#F43F5E`) | `#B81437` (`#DC1C46`) | Timeout, `Inconclusive`, invalid |

### 5 Calibrated Spectral Category Wavelengths (`data-cat="..."`)

| Category | Key | Obsidian (`--bts-cat-*` / `-fg`) | Daylight (`--bts-cat-*` / `-fg`) |
| --- | --- | --- | --- |
| AI & LLMs | `ai` | `#B095FF` / `#C4B0FF` | `#5B3FD1` / `#4C30BA` |
| CRM & GTM | `crm` | `#E5A93C` / `#F0C065` | `#B4690E` / `#8A4B04` |
| Security & Auth | `security` | `#2EC4D6` / `#67DCEB` | `#096574` / `#075460` |
| Cloud & Dev | `cloud` | `#5AA9FF` / `#8AC4FF` | `#1366C2` / `#0D509B` |
| Workspace & Mail | `workspace` | `#A8A7A0` / `#CBCAC3` | `#525760` / `#383C44` |

---

## 3. Unified IBM Plex Typography

| Role | Token | Face & Weights | Discipline |
| --- | --- | --- | --- |
| Mastheads & Titles | `--bts-font-display` | `IBM Plex Sans Condensed` (`500`, `600`) | Pure single-voice sentence case. Zero italic accent words, zero `→` arrows. |
| UI, Tables & Prose | `--bts-font-sans` | `IBM Plex Sans` (`400`, `500`, `600`) | Body prose capped at `68ch`. |
| Wire Telemetry & Numerals | `--bts-font-mono` | `IBM Plex Mono` (`400`, `500`, `600`) | Strict `tabular-nums lining-nums` on DNS payloads, hostnames, latencies, `⌘K`. |

---

## 4. Exact Wave B CSS Class Map (1:1 Verified Against `src/index.css`)

- **Shell, Header & Footer**: `.bts-skip-link`, `.bts-shell`, `.bts-main`, `.bts-container`, `.bts-container-wide`, `.bts-container-narrow`, `.bts-section`, `.bts-section-rule`, `.bts-divider`, `.bts-page-head`, `.bts-page-title`, `.bts-page-lead`, `.bts-header` (`52px`), `.bts-header-inner`, `.bts-brand`, `.bts-brand-mark`, `.bts-brand-name`, `.bts-nav`, `.bts-nav-link` (`.is-active`), `.bts-nav-count`, `.bts-header-actions`, `.bts-cmd-trigger`, `.bts-resolver-pill`, `.bts-status-dot` (`.is-ok`, `.is-warn`, `.is-err`, `.is-neutral`), `.bts-btn.bts-mobile-toggle`, `.bts-drawer-backdrop`, `.bts-mobile-drawer`, `.bts-mobile-drawer-head`, `.bts-mobile-drawer-nav`, `.bts-mobile-drawer-link`, `.bts-mobile-drawer-footer`, `.bts-footer`, `.bts-footer-inner`, `.bts-footer-grid`, `.bts-footer-col`, `.bts-footer-col-title`, `.bts-footer-colophon`, `.bts-footer-badges`, `.bts-footer-bottom`, `.bts-notfound`
- **Atomic Controls & `GlassSelect`**: `.bts-btn` (`.bts-btn-primary`, `.bts-btn-signal`, `.bts-btn-secondary`, `.bts-btn-ghost`, `.bts-btn-danger`, `.bts-btn-sm`, `.bts-btn-lg`, `.bts-btn-icon`, `.is-copied`), `.bts-input-wrap`, `.bts-input-icon` (centered), `.bts-input` (`.has-icon`, `.has-clear`), `.bts-input-clear`, `.bts-textarea`, `.bts-popover-wrap` (`.is-full`), `.bts-popover-trigger`, `.bts-popover-chevron`, `.bts-popover-menu` (`.is-right`, `.is-up`), `.bts-popover-header`, `.bts-popover-divider`, `.bts-popover-item` (`.is-selected`, `.is-focused`, descendant `small` for metadata), `.bts-segmented`, `.bts-segmented-btn`, `.bts-tabs`, `.bts-tab`, `.bts-badge` (`.bts-badge-ok`, `.bts-badge-warn`, `.bts-badge-err`, `.bts-badge-neutral`, `.bts-badge-signal`, `[data-cat]`), `.bts-chip`, `.bts-cat-dot`, `.bts-alert` (`.bts-alert-signal`, `.bts-alert-ok`, `.bts-alert-warn`, `.bts-alert-error`), `.bts-progress-wrap`, `.bts-progress-meta`, `.bts-progress-track`, `.bts-progress-fill` (`--progress`), `.bts-empty`, `.bts-skeleton`, `.bts-toast-stack`, `.bts-toast`, `.bts-kbd`, `.bts-display`, `.bts-mono`, `.bts-num`, `.bts-muted`, `.bts-subtle`, `.bts-truncate`, `.bts-sr-only`
- **Cockpit Hero & Live Packet Waterfall**: `.obs-cockpit` (`340px | 1fr`, `min-height: calc(100dvh - 52px)`), `.obs-rail`, `.obs-rail-head`, `.obs-headline`, `.obs-subhead`, `.obs-rail-body`, `.obs-field-head`, `.obs-domain-textarea`, `.obs-drop-strip`, `.obs-preset-grid`, `.obs-preset-cell` (`.is-active`, descendant `small`), `.obs-rail-actions`, `.obs-rail-foot`, `.obs-stage`, `.obs-stage-canvas` (`position: relative; overflow: hidden`), `.obs-hud-top`, `.obs-hud-bottom`, `.obs-hud-group`, `.obs-hud-pill`, `.obs-hud-tooltip`, `.obs-hud-zoom`, `.obs-node-strip`, `.obs-waterfall`, `.obs-waterfall-head`, `.obs-waterfall-summary`, `.obs-waterfall-excerpt`, `.obs-waterfall-body`, `.obs-waterfall-row`, `.obs-waterfall-track`, `.obs-waterfall-bar` (`.is-primary`, `.is-secondary`, `.is-loser`, `.is-cache`, `.is-err`, CSS vars `--wf-offset` + `--wf-scale`), `.obs-waterfall-hedge-tick` (`--wf-hedge-x`), `.obs-waterfall-ms`, `.obs-waterfall-status` (`.is-ok`, `.is-hedged`, `.is-err`)
- **`⌘K` Command Palette**: `.cmd-backdrop`, `.cmd-dialog`, `.cmd-input-row`, `.cmd-input`, `.cmd-list`, `.cmd-group-label`, `.cmd-item` (`.is-active`, descendant `small`), `.cmd-empty`, `.cmd-footer`
- **RevOps Workbench & Docked Inspector**: `.wb-root`, `.wb-kpi-strip` (6-col desktop -> 3-col `<=1024px` -> compact 2×3 `<=680px`), `.wb-kpi-cell` (descendant `small`), `.wb-kpi-label`, `.wb-kpi-value`, `.wb-kpi-bar`, `.wb-kpi-bar-fill` (`--fill`), `.wb-controls`, `.wb-controls-left`, `.wb-controls-right`, `.wb-search-wrap`, `.wb-cat-filters`, `.wb-failure-strip`, `.wb-diff-badge` (`.is-added`, `.is-removed`, `.is-changed`), `.wb-body` (`.has-inspector`), `.wb-main-pane`, `.wb-table-wrap`, `.wb-table`, `.wb-row` (`.is-selected`), `.wb-host-btn`, `.wb-stack-list`, `.wb-vendor-tick` (`[data-cat]` renders `2px` spectral tick via `::before`), `.wb-auth-pill` (`.is-reject`, `.is-quarantine`, `.is-none`), `.wb-maturity-bar`, `.wb-maturity-fill` (`--score`, `[data-cat]`), `.wb-inspect-btn`, `.wb-mobile-list`, `.wb-mobile-card`, `.wb-inspector-backdrop`, `.wb-inspector-rail` (`500px` sticky -> slide-over `<=1100px`), `.wb-inspector-head`, `.wb-inspector-scores` (3 `> div` cells), `.wb-inspector-body`, `.wb-packet-tabs`, `.wb-packet-list`, `.wb-packet-item` (`.is-highlighted`), `.wb-wire-code`, `.wb-conf-badge` (`.wb-conf-high`, `.wb-conf-medium`, `.wb-conf-low`), `.wb-persona-grid` (2 `> div` cells), `.wb-dossier-block` (`.wb-dossier-head` + `p`), `.wb-inspector-foot`, `.wb-matrix-bar`, `.wb-matrix-legend`, `.wb-matrix-pager`, `.wb-matrix-wrap`, `.wb-matrix-table`, `.wb-matrix-th-btn`, `.wb-matrix-sticky`, `.wb-matrix-btn`, `.wb-matrix-glyph` (`data-level="0|1|2|3|err"`), `.wb-compare-bar`, `.wb-compare-delta` (4 `> div` cells), `.wb-compare-grid`, `.wb-compare-col`, `.wb-compare-col-head`, `.wb-compare-col-body`, `.wb-rejoin-head`, `.wb-rejoin-grid`, `.wb-rejoin-col`, `.wb-rejoin-bridge`, `.wb-rejoin-row` (`.is-active`, `.is-dup`, `.is-err`), `.wb-rejoin-mobile-pair`
- **68+2 Signals Atlas**: `.atlas-root`, `.atlas-bar`, `.atlas-title`, `.atlas-controls`, `.atlas-layout`, `.atlas-directory`, `.atlas-group`, `.atlas-group-head`, `.atlas-item` (`.is-active`), `.atlas-plate` (sticky `top: 68px`), `.atlas-plate-head` (`h3`), `.atlas-dissector`, `.atlas-dissector-wire`, `.atlas-dissector-seg` (`.is-active`), `.atlas-dissector-tabs`
- **CSV Studio**: `.csv-root`, `.csv-header`, `.csv-header-actions`, `.csv-workspace` (`400px | 1fr`), `.csv-ingest-rail`, `.csv-file-pill`, `.csv-col-map`, `.csv-dropzone`, `.csv-textarea`, `.csv-cta-primary` (`max-width: 368px`), `.csv-preview-pane`, `.csv-preview-head`, `.csv-preview-table-wrap`, `.csv-preview-table`, `.csv-dup-reuse`, `.csv-preview-cards`, `.csv-preview-card`, `.csv-preview-kv-grid`
- **Pricing Tariff Ledger**: `.pricing-root`, `.pricing-head-row`, `.pricing-notice`, `.pricing-ledger`, `.pricing-live-plate`, `.pricing-upcoming-shell`, `.pricing-band-label` (`.is-live`), `.pricing-tiers-3`, `.pricing-tier-col` (`h3`), `.pricing-price`, `.pricing-features` (`li`), `.pricing-waitlist-bar`, `.pricing-waitlist-form`, `.pricing-matrix-wrap`, `.pricing-matrix`, `.pricing-dot-yes`, `.pricing-dot-no`, `.pricing-faq`, `.pricing-faq-item` (`h3`, `p`)
- **Methodology Monograph**: `.meth-root`, `.meth-masthead`, `.meth-spec-ledger`, `.meth-spec-row`, `.meth-bus-rail`, `.meth-bus-track`, `.meth-bus-progress` (`--bus-progress`), `.meth-bus-nodes`, `.meth-bus-node` (`.is-active`, `.is-passed`), `.meth-bus-pin`, `.meth-bus-deck`, `.meth-bus-contract`, `.meth-bus-wire`, `.meth-wire-block`, `.meth-rubric-wrap`, `.meth-rubric-table`, `.meth-transport-grid`, `.meth-transport-col`, `.meth-blindspot-grid`, `.meth-blindspot-item` (`h3`, `p`)
- **Brief Modal, Support & Legal**: `.brief-backdrop`, `.brief-modal`, `.brief-head`, `.brief-controls`, `.brief-stage`, `.brief-foot`, `.support-grid`, `.support-form-pane`, `.support-info-pane`, `.support-channel-row`, `.legal-shell`, `.legal-nav`, `.legal-body`, `.legal-prose`

---

## 5. Craft-Floor & Security Guarantees

- **Zero native `<select>`**: Shared `<GlassSelect>` built on `.bts-popover-*` with full ARIA listbox keyboard navigation (`ArrowUp/Down`, `Home/End`, `Enter`, `Escape`).
- **Zero raw textarea resize grips**: `textarea { resize: none; }`.
- **Zero colored blur halos / zero side-tab borders**: Neutral black/charcoal elevation on floating overlays only; `impeccable detect` returns `[]` (exit `0`).
- **Zero layout transitions**: Timing, progress, maturity, and protocol-bus bars animate strictly via `transform: scaleX(...)`.
- **Zero CSS grid gradients**: Coordinate grid rendered inside bounded `.obs-stage-canvas` offscreen cache only.
- **Mobile & Touch Targets**: `>= 44×44px` on `<= 768px` and `@media (pointer: coarse)`; `min-height: 152px` mobile textareas; `font-size: 1rem` inputs at `<= 480px`; compact 2×3 KPI strip on `<= 680px`; mobile card views for Workbench & CSV schema preview.
- **Browser Security Boundary**: [public/_headers](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/public/_headers) enforces DoH-only `connect-src 'self' https://dns.google https://cloudflare-dns.com`, HSTS, COOP, `Permissions-Policy`, and `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
