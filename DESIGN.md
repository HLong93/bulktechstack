# BulkTechStack v3 — Visual World Bible & Design System Specification

**Product**: BulkTechStack — *DNS Signal Observatory*  
**Visual World**: **Carbon Oscilloscope × Swiss Telecom Cartography**  
**Themes**: **Carbon Observatory** (`[data-theme="obsidian"]`, Default) & **Archival Drafting Lab** (`[data-theme="daylight"]`)  
**Source of Truth**: [src/index.css](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/src/index.css)

---

## 1. Visual Philosophy & Architectural Rules

1. **Machined Monochrome Chrome + Pure Spectral Data**:
   - Primary actions use tactile high-contrast keycaps with light ink in both themes: **Calibrated Oscilloscope Teal** (`#075462` fill / `#2EC4D6` rim / `#FFFFFF` ink) in Carbon Observatory, **Machined Carbon Ink** (`#111317` / `#F7F7F5` ink) in Archival Drafting Lab.
   - Color is reserved strictly for live DNS telemetry: Calibrated Oscilloscope Cyan (`#2EC4D6` / `#096574`) for focus, active trace, blind-spot proofs, and live wire beams, plus 5 spectral vendor category wavelengths (`ai`, `crm`, `security`, `cloud`, `workspace`).
2. **0px Hairline Architecture (Zero Rounded-Card Soup)**:
   - `0px`: Full-bleed cockpit panes, KPI strata, ICP playbook strip, workbench control bars, continuous tables, Watchlist split, 134+2 Atlas directory, CSV Studio split, Pricing tariff ledger, `/compare/` Arena ledger, ROI Calculator shell, Methodology sections.
   - `1px–3px`: Machined keycaps, inputs, badges, X-Ray pills, blind-spot meter, SPF 10-lookup segments, spectral vendor ticks, matrix cells.
   - `6px`: Floating smoked-glass overlays ONLY (`GlassSelect` `.bts-popover-menu`, `⌘K` `.cmd-dialog`, `.brief-modal`, `.obs-hud-pill`, `.obs-canvas-lens`, `.obs-hover-lens`, `.bts-toast`).
   - Neutral elevation shadows (`--bts-shadow-overlay`, `--bts-shadow-hud`) appear exclusively on floating overlays. **Zero colored blur box-shadow halos, zero side-tab borders (`border-left`/`border-right` > 1px — use `::before` 2px precision index bars).**
3. **Bounded Stage Canvas**:
   - The 60fps interactive Signal Topology Graph lives strictly inside `.obs-stage-canvas` (`position: relative; overflow: hidden`) on `/` — NEVER `position: fixed` across subpages. Floating `.obs-hover-lens` readouts clamp inside the canvas bounds via `max-width: min(268px, calc(100% - 24px))`.
4. **Zero Inline `<style>` Tags in JSX**:
   - All layout, component, state, responsive, and print rules live centrally in [src/index.css](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/src/index.css).

---

## 2. WCAG-Verified Token Reference (`>= 4.5:1` Both Themes)

| Token | Carbon Observatory (`obsidian`) | Archival Drafting Lab (`daylight`) | Role |
| --- | --- | --- | --- |
| `--bts-bg-void` | `#090A0C` | `#EFEFED` | Ground plane, canvas stage, drafting floor |
| `--bts-bg-base` | `#0F1115` | `#F7F7F5` | Command rail, playbook bar, workbench strata, inspector rail |
| `--bts-bg-elevated` | `#161920` | `#FFFFFF` | Control bars, sticky headers, Specimen Plate, AI Bridge |
| `--bts-bg-hover` | `#1D212A` | `#E7E7E3` | Row / control hover |
| `--bts-bg-active` | `#232936` | `#DFDFDA` | Selected row, active segmented state |
| `--bts-bg-input` / `--bts-bg-wire` | `#07080A` | `#FFFFFF` / `#F0F0EC` | Inputs, recessed wire packet & prompt wells |
| `--bts-bg-glass` | `rgba(11, 13, 17, 0.86)` | `rgba(247, 247, 245, 0.90)` | 52px header, floating stage HUDs & `.obs-canvas-lens` |
| `--bts-bg-glass-strong` | `rgba(15, 17, 21, 0.96)` | `rgba(255, 255, 255, 0.97)` | Smoked-glass `GlassSelect`, `⌘K` palette, `.obs-hover-lens` |
| `--bts-border-subtle` | `rgba(243, 242, 238, 0.08)` | `rgba(17, 19, 23, 0.10)` | Ledger row dividers, gauge tracks |
| `--bts-border-default` | `rgba(243, 242, 238, 0.16)` | `rgba(17, 19, 23, 0.18)` | Pane hairlines, inputs, buttons |
| `--bts-border-strong` | `rgba(243, 242, 238, 0.30)` | `rgba(17, 19, 23, 0.34)` | Hover borders, active frames |
| `--bts-ink-primary` | `#F3F2EE` | `#111317` | Headlines, hostnames, KPI & ROI values |
| `--bts-ink-secondary` | `#C9C8C2` | `#2E323A` | Body prose, wire excerpts, outreach copy |
| `--bts-ink-muted` | `#A5A49D` | `#4F545D` | Table headers, labels, disclosures |
| `--bts-ink-subtle` | `#94938C` | `#595E68` | Timestamps, resolver tags, placeholders |
| `--bts-action-bg` / `-hover` / `-ink` | `#075462` / `#0A6170` / `#FFFFFF` | `#111317` / `#242830` / `#F7F7F5` | Primary keycap CTA |
| `--bts-signal` / `-bright` / `-ink` | `#2EC4D6` / `#67DCEB` / `#051317` | `#096574` / `#064C57` / `#FFFFFF` | Focus ring, blind-spot meter, SPF active segs, ROI savings |
| `--bts-status-ok` (`-dot`) | `#5EE2A6` (`#34C785`) | `#0A6847` (`#0F8A5F`) | Match, `Hot` ICP fit, `Added` drift, SPF safe, `p=reject` |
| `--bts-status-warn` (`-dot`) | `#F0C065` (`#E5A93C`) | `#8A4B04` (`#C4730A`) | Partial, `Warm` ICP fit, `Pending 1/2` drift, SPF warn |
| `--bts-status-err` (`-dot`) | `#FDA4AF` (`#F43F5E`) | `#B81437` (`#DC1C46`) | Timeout, `Confirmed Removed`, SPF overflow (`>10`) |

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
| Wire Telemetry & Numerals | `--bts-font-mono` | `IBM Plex Mono` (`400`, `500`, `600`) | Strict `tabular-nums lining-nums` on DNS payloads, hostnames, latencies, blind-spot %, fit scores, SPF counts, ROI figures, `⌘K`. |

---

## 4. v3 New Instrumentation Surfaces

1. **Hero X-Ray & Extension Blind-Spot Meter**:
   - `.obs-xray-bar`, `.obs-xray-head`, `.obs-xray-pills`, `.obs-xray-pill` (`.is-active`): Compact hairline quick-try pill rail inside `.obs-rail` (`2px` radius, `IBM Plex Mono`).
   - `.obs-xray-deep-toggle` / `.obs-deep-toggle` (`.is-active`): Opt-in `help.` / `status.` / `docs.` / `careers.` subdomain CNAME probe toggle (`accent-color: var(--bts-signal)`).
   - `.obs-xray-strip`, `.obs-xray-metric`, `.obs-blindspot-meter`, `.obs-blindspot-track`, `.obs-blindspot-fill` (`.is-partial`), `.obs-blindspot-legend`, `.obs-blindspot-pct`, `.obs-blindspot-badge`: 6px compositor-only horizontal split meter (`transform: scaleX(var(--pct, 0))` — left-anchored cyan for DNS-only signals, right-anchored muted slate for `.is-partial`).
   - `.obs-canvas-lens`, `.obs-canvas-lens-btn` (`.is-active` / `[aria-pressed='true']`): Floating smoked-glass 3-state lens selector (`All signals` / `Blind-spot only` / `ICP matches`) inside `.obs-hud-top`.
   - `.obs-hover-lens`: Floating smoked-glass node telemetry readout clamped inside `.obs-stage-canvas` (`max-width: min(268px, calc(100% - 24px))`).
2. **ICP Playbook Command Strip, Fit Tiers & Honest Spend Floor**:
   - `.wb-playbook-bar`, `.wb-playbook-mode`, `.wb-playbook-presets`, `.wb-playbook-chip` (`.is-active` with 2px cyan `::before` bar), `.wb-playbook-custom`, `.wb-playbook-summary`, `.wb-playbook-disclosure`.
   - `.wb-fit-cell`, `.wb-fit-score`, `.wb-fit-tier` / `.wb-fit-badge` (`.is-hot` / `.is-warm` / `.is-monitor`), `.wb-fit-spend`, `.wb-spend-chip`, `.wb-blindspot-chip`, `.wb-fit-breakdown`, `.wb-fit-hook-list`.
3. **Watchlist Mode & Anti-Flake Drift Timeline**:
   - `.wb-watchlist-star` / `.wb-watch-star` (`.is-watched` amber-gold hairline square; expands to `44×44px` on mobile & coarse pointers).
   - `.wb-watchlist-panel`, `.wb-watchlist-head`, `.wb-watchlist-grid` (`1.15fr / 0.85fr` hairline split, collapses to `1fr` at `<= 1024px`), `.wb-watchlist-row`.
   - `.wb-watchlist-events` / `.wb-drift-timeline`, `.wb-drift-event` (`.is-added`, `.is-pending`, `.is-removed`, `.is-auth` via 2px semantic `::before` markers), `.wb-watchlist-badge` (`.is-added`, `.is-pending`, `.is-removed`, `.is-auth`).
4. **Forensic Inspector v3 Upgrades (RFC 7208 SPF Gauge, CAA & AI Bridge)**:
   - `.wb-spf-card`, `.wb-spf-head`, `.wb-spf-badge` (`.is-safe`, `.is-warn`, `.is-over`, `.is-missing`), `.wb-spf-gauge` (10-cell CSS Grid), `.wb-spf-seg` (`.is-filled`, `.is-warn`, `.is-over`), `.wb-spf-table`, `.wb-spf-finding` (`.is-ok`, `.is-warn`, `.is-err`), `.wb-spf-note`.
   - `.wb-caa-list`, `.wb-caa-chip`, `.wb-caa-row`: PKI issuer authority strip (`DigiCert`, `Let's Encrypt`, `Sectigo`, etc.).
   - `.wb-channel-tabs`, `.wb-channel-tab` (`.is-active` / `[aria-selected='true']`): 3-channel outreach switcher (`Cold Email`, `LinkedIn DM`, `Pre-Call Brief`).
   - `.wb-ai-bridge`, `.wb-ai-bridge-tabs`, `.wb-ai-bridge-channels`, `.wb-ai-bridge-pre`, `.wb-ai-bridge-actions`, `.wb-ai-bridge-guard`: Clay JSON & Zero-Hallucination Claude/ChatGPT prompt export console with verified grounded-fact count badge.
5. **`/compare/` Arena & Interactive ROI Calculator**:
   - `.cmp-root`, `.cmp-hero`, `.cmp-tabs`, `.cmp-tab` (`.is-active` / `[aria-current='page']`), `.cmp-matrix-wrap`, `.cmp-matrix` (`.is-bts` highlight column), `.cmp-cards`, `.cmp-card` (stacked mobile cards auto-swapped via `:has(+ .cmp-cards)` at `<= 768px`), `.cmp-proof-grid`, `.cmp-proof-col`, `.cmp-caveat-strip`, `.cmp-choose-band`, `.cmp-choose-grid`, `.cmp-choose-item` (honest `"When to choose them"` band).
   - `.roi-shell`, `.roi-grid`, `.roi-inputs`, `.roi-field`, `.roi-slider` (`accent-color: var(--bts-signal)`), `.roi-ledger` / `.roi-readout` (3-column annual savings readout), `.roi-stat`, `.roi-stat-val` (`.is-savings`), `.roi-footnote`.

---

## 5. Complete CSS Class Map (1:1 Verified Against `src/index.css`)

- **Shell, Header & Footer**: `.bts-skip-link`, `.bts-shell`, `.bts-main`, `.bts-container`, `.bts-container-wide`, `.bts-container-narrow`, `.bts-section`, `.bts-section-rule`, `.bts-divider`, `.bts-page-head`, `.bts-page-title`, `.bts-page-lead`, `.bts-header` (`52px`), `.bts-header-inner`, `.bts-brand`, `.bts-brand-mark`, `.bts-brand-name`, `.bts-nav`, `.bts-nav-link` (`.is-active`), `.bts-nav-count`, `.bts-header-actions`, `.bts-cmd-trigger`, `.bts-resolver-pill`, `.bts-status-dot` (`.is-ok`, `.is-warn`, `.is-err`, `.is-neutral`), `.bts-btn.bts-mobile-toggle`, `.bts-drawer-backdrop`, `.bts-mobile-drawer`, `.bts-mobile-drawer-head`, `.bts-mobile-drawer-nav`, `.bts-mobile-drawer-link`, `.bts-mobile-drawer-footer`, `.bts-footer`, `.bts-footer-inner`, `.bts-footer-grid`, `.bts-footer-col`, `.bts-footer-col-title`, `.bts-footer-colophon`, `.bts-footer-badges`, `.bts-footer-bottom`, `.bts-notfound`
- **Atomic Controls & `GlassSelect`**: `.bts-btn` (`.bts-btn-primary`, `.bts-btn-signal`, `.bts-btn-secondary`, `.bts-btn-ghost`, `.bts-btn-danger`, `.bts-btn-sm`, `.bts-btn-lg`, `.bts-btn-icon`, `.is-copied`), `.bts-input-wrap`, `.bts-input-icon`, `.bts-input` (`.has-icon`, `.has-clear`), `.bts-input-clear`, `.bts-textarea`, `.bts-popover-wrap` (`.is-full`), `.bts-popover-trigger`, `.bts-popover-chevron`, `.bts-popover-menu` (`.is-right`, `.is-up`), `.bts-popover-header`, `.bts-popover-divider`, `.bts-popover-item` (`.is-selected`, `.is-focused`), `.bts-segmented`, `.bts-segmented-btn`, `.bts-tabs`, `.bts-tab`, `.bts-badge` (`.bts-badge-ok`, `.bts-badge-warn`, `.bts-badge-err`, `.bts-badge-neutral`, `.bts-badge-signal`, `[data-cat]`), `.bts-chip`, `.bts-cat-dot`, `.bts-alert` (`.bts-alert-signal`, `.bts-alert-ok`, `.bts-alert-warn`, `.bts-alert-error`), `.bts-progress-wrap`, `.bts-progress-meta`, `.bts-progress-track`, `.bts-progress-fill` (`--progress`), `.bts-empty`, `.bts-skeleton`, `.bts-toast-stack`, `.bts-toast`, `.bts-kbd`, `.bts-display`, `.bts-mono`, `.bts-num`, `.bts-muted`, `.bts-subtle`, `.bts-truncate`, `.bts-sr-only`
- **Cockpit Hero, X-Ray, Blind-Spot Meter & Packet Waterfall**: `.obs-cockpit`, `.obs-rail`, `.obs-rail-head`, `.obs-headline`, `.obs-subhead`, `.obs-rail-body`, `.obs-field-head`, `.obs-domain-textarea`, `.obs-drop-strip`, `.obs-preset-grid`, `.obs-preset-cell`, `.obs-rail-actions`, `.obs-rail-foot`, `.obs-stage`, `.obs-stage-canvas`, `.obs-hud-top`, `.obs-hud-bottom`, `.obs-hud-group`, `.obs-hud-pill`, `.obs-hud-tooltip`, `.obs-hud-zoom`, `.obs-node-strip`, `.obs-waterfall`, `.obs-waterfall-head`, `.obs-waterfall-summary`, `.obs-waterfall-excerpt`, `.obs-waterfall-body`, `.obs-waterfall-row`, `.obs-waterfall-track`, `.obs-waterfall-bar`, `.obs-waterfall-hedge-tick`, `.obs-waterfall-ms`, `.obs-waterfall-status`, `.obs-xray-bar`, `.obs-xray-head`, `.obs-xray-pills`, `.obs-xray-pill` (`.is-active`), `.obs-xray-deep-toggle`, `.obs-deep-toggle` (`.is-active`), `.obs-xray-strip`, `.obs-xray-metric`, `.obs-blindspot-meter`, `.obs-blindspot-track`, `.obs-blindspot-fill` (`.is-partial`, `--pct`), `.obs-blindspot-legend`, `.obs-blindspot-pct`, `.obs-blindspot-badge`, `.obs-canvas-lens`, `.obs-canvas-lens-btn` (`.is-active`), `.obs-hover-lens`
- **`⌘K` Command Palette**: `.cmd-backdrop`, `.cmd-dialog`, `.cmd-input-row`, `.cmd-input`, `.cmd-list`, `.cmd-group-label`, `.cmd-item`, `.cmd-empty`, `.cmd-footer`
- **RevOps Workbench, ICP Playbooks, Watchlist & Inspector v3**: `.wb-root`, `.wb-kpi-strip`, `.wb-kpi-cell`, `.wb-kpi-label`, `.wb-kpi-value`, `.wb-kpi-bar`, `.wb-kpi-bar-fill`, `.wb-playbook-bar`, `.wb-playbook-mode`, `.wb-playbook-presets`, `.wb-playbook-chip` (`.is-active`), `.wb-playbook-custom`, `.wb-playbook-summary`, `.wb-playbook-disclosure`, `.wb-controls`, `.wb-controls-left`, `.wb-controls-right`, `.wb-search-wrap`, `.wb-cat-filters`, `.wb-failure-strip`, `.wb-diff-badge`, `.wb-fit-cell`, `.wb-fit-score`, `.wb-fit-tier`, `.wb-fit-badge` (`.is-hot`, `.is-warm`, `.is-monitor`), `.wb-fit-spend`, `.wb-spend-chip`, `.wb-blindspot-chip`, `.wb-fit-breakdown`, `.wb-fit-hook-list`, `.wb-body` (`.has-inspector`), `.wb-main-pane`, `.wb-table-wrap`, `.wb-table`, `.wb-row`, `.wb-host-btn`, `.wb-stack-list`, `.wb-vendor-tick`, `.wb-auth-pill`, `.wb-maturity-bar`, `.wb-maturity-fill`, `.wb-inspect-btn`, `.wb-mobile-list`, `.wb-mobile-card`, `.wb-inspector-backdrop`, `.wb-inspector-rail`, `.wb-inspector-head`, `.wb-inspector-scores`, `.wb-inspector-body`, `.wb-inspector-tabs-sticky`, `.wb-packet-tabs`, `.wb-packet-list`, `.wb-packet-item`, `.wb-wire-code`, `.wb-conf-badge`, `.wb-persona-grid`, `.wb-dossier-block`, `.wb-dossier-head`, `.wb-inspector-foot`, `.wb-spf-card`, `.wb-spf-head`, `.wb-spf-badge` (`.is-safe`, `.is-warn`, `.is-over`, `.is-missing`), `.wb-spf-gauge`, `.wb-spf-seg` (`.is-filled`, `.is-warn`, `.is-over`), `.wb-spf-table`, `.wb-spf-finding` (`.is-ok`, `.is-warn`, `.is-err`), `.wb-spf-note`, `.wb-caa-list`, `.wb-caa-chip`, `.wb-caa-row`, `.wb-channel-tabs`, `.wb-channel-tab` (`.is-active`), `.wb-ai-bridge`, `.wb-ai-bridge-tabs`, `.wb-ai-bridge-channels`, `.wb-ai-bridge-pre`, `.wb-ai-bridge-actions`, `.wb-ai-bridge-guard`, `.wb-watchlist-star`, `.wb-watch-star` (`.is-watched`), `.wb-watchlist-panel`, `.wb-watchlist-head`, `.wb-watchlist-grid`, `.wb-watchlist-row`, `.wb-watchlist-events`, `.wb-drift-timeline`, `.wb-drift-event` (`.is-added`, `.is-pending`, `.is-removed`, `.is-auth`), `.wb-watchlist-badge` (`.is-added`, `.is-pending`, `.is-removed`, `.is-auth`), `.wb-matrix-*`, `.wb-compare-*`, `.wb-rejoin-*`
- **134+2 Signals Atlas**: `.atlas-root`, `.atlas-bar`, `.atlas-title`, `.atlas-controls` (`.atlas-controls .wb-search-wrap` `270px` desktop / `100%` mobile), `.atlas-layout`, `.atlas-directory`, `.atlas-group`, `.atlas-group-head`, `.atlas-item`, `.atlas-plate`, `.atlas-plate-head`, `.atlas-dissector`, `.atlas-dissector-wire`, `.atlas-dissector-seg`, `.atlas-dissector-tabs`
- **Compare Arena & ROI Calculator**: `.cmp-root`, `.cmp-hero`, `.cmp-tabs`, `.cmp-tab` (`.is-active`), `.cmp-matrix-wrap`, `.cmp-matrix` (`.is-bts`), `.cmp-cards`, `.cmp-card`, `.cmp-proof-grid`, `.cmp-proof-col`, `.cmp-caveat-strip`, `.cmp-choose-band`, `.cmp-choose-grid`, `.cmp-choose-item`, `.roi-shell`, `.roi-grid`, `.roi-inputs`, `.roi-field`, `.roi-slider`, `.roi-ledger`, `.roi-readout`, `.roi-stat`, `.roi-stat-val` (`.is-savings`), `.roi-footnote`
- **CSV Studio, Pricing, Methodology, Modal, Support & Legal**: `.csv-*`, `.pricing-*`, `.meth-*`, `.brief-*`, `.support-*`, `.legal-*`

---

## 6. Craft-Floor & Security Guarantees

- **Zero native `<select>`**: Shared `<GlassSelect>` built on `.bts-popover-*` with full ARIA listbox keyboard navigation.
- **Zero raw textarea resize grips**: `textarea { resize: none; }`.
- **Zero colored blur halos / zero side-tab borders**: Neutral elevation on floating overlays only; `impeccable detect` returns `[]` (exit `0`).
- **Zero layout transitions**: Timing, progress, maturity, blind-spot split (`--pct`), and protocol-bus bars animate strictly via `transform: scaleX(...)`.
- **Zero CSS grid gradients**: Coordinate grid rendered inside bounded `.obs-stage-canvas` offscreen cache only.
- **Mobile & Touch Targets**: `>= 44×44px` on `<= 768px` and `@media (pointer: coarse)` across all interactive controls (including X-Ray pills, deep toggle, canvas lens, playbook chips, channel tabs, watchlist star, compare tabs, and ROI slider); `min-height: 152px` mobile textareas; `font-size: 1rem` inputs at `<= 480px`; `0px` horizontal overflow across `1440`/`1280`/`768`/`390`.
- **Print Styles**: Clean light-paper print mode hides navigation chrome, `.obs-xray-pills`, `.obs-canvas-lens`, `.obs-hover-lens`, `.wb-playbook-bar`, and `.wb-ai-bridge` action controls while keeping forensic tables, SPF gauges, and evidence legible.
- **Browser Security Boundary**: [public/_headers](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/public/_headers) enforces DoH-only `connect-src 'self' https://dns.google https://cloudflare-dns.com`, HSTS, COOP, `Permissions-Policy`, and immutable asset caching.
