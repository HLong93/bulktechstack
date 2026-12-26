# BulkTechStack — Visual Architecture & Design System Specification

**Product**: BulkTechStack Flagship — *The DNS Signal Observatory & RevOps Intelligence Console*  
**Visual Soul**: *Palantir Foundry analytical rigor × Stripe Radar signal clarity × Linear machined hardware × Cloudflare Global Edge Network telemetry.*  
**Architecture**: Canvas-first dark-obsidian observatory opening directly into a live orbital DNS signal constellation, descending seamlessly into a 3-mode RevOps intelligence workbench (`Table` / `Heatmap` / `Diff`), slide-over Account Dossier, and 70-check Vendor Directory (`68 B2B vendors + SPF + DMARC`).

---

## 0. Downstream Builder Quick-Reference (Tokens & Class Map)

For `@observatory-ui`, `@workbench-ui`, and `@pages-builder` — build directly against these CSS custom properties and `.bts-*` / `.obs-*` primitives defined in [src/index.css](file:///c:/Users/86136/Desktop/IDE/Antigravity/AI编程出海/BulkTechStack/src/index.css).

### Core Surface, Ink & Border Tokens

| Token | Obsidian (Default) | Daylight (Swiss Blueprint) | Usage |
| --- | --- | --- | --- |
| `--bts-bg-void` | `#04070D` | `#F4F5F7` | Full-viewport floor, observatory canvas ground |
| `--bts-bg-base` | `#080E18` | `#FAFBFD` | Primary workbench wells, drawers, side panels |
| `--bts-bg-elevated` | `#0D1524` | `#FFFFFF` | Raised control decks, table headers, dossier cards |
| `--bts-bg-hover` | `#131E33` | `#EDF1F7` | Interactive row hover, ghost button hover |
| `--bts-bg-active` | `#182740` | `#E4ECF5` | Selected table row, active segmented item |
| `--bts-bg-glass` | `rgba(10, 17, 30, 0.84)` | `rgba(250, 251, 253, 0.88)` | Floating header, observatory HUD panels |
| `--bts-bg-glass-strong` | `rgba(10, 17, 30, 0.94)` | `rgba(255, 255, 255, 0.96)` | `.bts-popover-menu`, Command Dock, modals |
| `--bts-border-subtle` | `rgba(148, 163, 184, 0.14)` | `rgba(15, 23, 42, 0.10)` | Table row hairlines, KPI dividers, grid rules |
| `--bts-border-default` | `rgba(148, 163, 184, 0.22)` | `rgba(15, 23, 42, 0.17)` | Panels, inputs, secondary buttons, badges |
| `--bts-border-strong` | `rgba(148, 163, 184, 0.38)` | `rgba(15, 23, 42, 0.32)` | Hover borders, active frames, resize-free inputs |
| `--bts-specular-top` | `inset 0 1px 0 rgba(255,255,255,0.06)` | `inset 0 1px 0 rgba(255,255,255,0.92)` | Top-edge machined highlight on panels & glass |
| `--bts-ink-primary` | `#F1F5F9` | `#0B1220` | Headlines, hostnames, primary table values |
| `--bts-ink-secondary` | `#CBD5E1` | `#273449` | Body copy, descriptions, outreach drafts |
| `--bts-ink-muted` | `#94A3B8` | `#475569` | Table headers, secondary labels (`>= 6.9:1` AA) |
| `--bts-ink-subtle` | `#8696AD` | `#526075` | Timestamps, resolver metadata (`>= 5.0:1` AA) |
| `--bts-emerald` | `#10B981` | `#057A55` | Primary CTA fill, orbital radar ring, focus ring |
| `--bts-emerald-bright` | `#34D399` | `#046C4E` | Text links, hover links, live signal accents |
| `--bts-emerald-ink` | `#03140E` | `#FFFFFF` | Text inside filled `.bts-btn-primary` |

### Category Signal Tokens (`data-cat="ai | crm | security | cloud | workspace"`)

| Category | Key | Obsidian Stroke / Text | Daylight Stroke / Text | Orbit Ring |
| --- | --- | --- | --- | --- |
| AI & LLMs | `ai` | `#818CF8` / `#A5B4FC` | `#4F46E5` / `#4338CA` | Ring 1 (Innermost) |
| CRM & GTM | `crm` | `#F59E0B` / `#FBBF24` | `#D97706` / `#92400E` | Ring 2 |
| Security & Auth | `security` | `#10B981` / `#34D399` | `#057A55` / `#046C4E` | Ring 3 |
| Cloud & Dev | `cloud` | `#38BDF8` / `#7DD3FC` | `#0284C7` / `#0369A1` | Ring 4 |
| Workspace & Mail | `workspace` | `#94A3B8` / `#CBD5E1` | `#64748B` / `#334155` | Ring 5 (Outer Base) |

### Layout & Component Class Prefix Map

- **Shell & Chrome**: `.bts-shell` (transparent over fixed `z-index: 0` `SignalFieldCanvas`), `.bts-header`, `.bts-header-inner`, `.bts-brand`, `.bts-nav`, `.bts-nav-link`, `.bts-header-actions`, `.bts-theme-toggle`, `.bts-resolver-pill`, `.bts-mobile-menu`, `.bts-footer`, `.bts-footer-grid`, `.bts-footer-col`, `.bts-footer-bottom`
- **Containers & Surfaces**: `.bts-container`, `.bts-container-wide`, `.bts-container-narrow`, `.bts-panel`, `.bts-surface`, `.bts-glass`, `.bts-section`, `.bts-section-rule`
- **Observatory Hero (`.obs-*`)**: `.obs-hero`, `.obs-hero-grid` (left `InputDock` + right `StackConstellation`), `.obs-stage`, `.obs-canvas-wrap`, `.obs-constellation`, `.obs-ring`, `.obs-node`, `.obs-sweep-arm`, `.obs-wire-terminal`, `.obs-wire-line`, `.obs-wire-status`, `.obs-telemetry-bar`, `.obs-spotlight`, `.obs-command-dock`, `.obs-readout`
- **Workbench & Story Sections (`.bts-wb-*`)**: `.bts-workbench`, `.bts-kpi-strip`, `.bts-kpi-strip-6`, `.bts-kpi-cell`, `.bts-ingest-grid`, `.bts-dropzone`, `.bts-wb-toolbar`, `.bts-segmented`, `.bts-filter-bar`, `.bts-progress-track`, `.bts-table-wrap`, `.bts-table`, `.bts-table-desktop`, `.bts-mobile-cards`, `.bts-mobile-card`, `.bts-forensic-row`, `.bts-forensic-drawer`, `.bts-forensic-grid`, `.bts-heatmap-wrap`, `.bts-heatmap-table`, `.bts-heatmap-cell`, `.bts-rejoin-grid`, `.bts-rejoin-row`, `.bts-diff-grid`, `.bts-diff-column`, `.bts-atlas-columns`, `.bts-atlas-group`, `.bts-atlas-dossier`, `.bts-policy-bar`, `.bts-packet-bar`, `.bts-packet-seg`, `.bts-routing-grid`
- **Dossier Drawer & Modals**: `.bts-drawer-backdrop`, `.bts-drawer`, `.bts-drawer-header`, `.bts-drawer-body`, `.bts-signal-row`, `.bts-code-line`, `.bts-outreach-block`, `.bts-brief-stage`, `.bts-modal-backdrop`, `.bts-modal`
- **Controls (Zero Native `<select>`)**: `.bts-btn` (`-primary`, `-secondary`, `-ghost`, `-danger`, `-icon`, `-sm`, `-lg`), `.bts-input`, `.bts-textarea`, `.bts-popover-wrap`, `.bts-popover-trigger`, `.bts-popover-menu`, `.bts-popover-item`, `.bts-badge`, `.bts-chip`, `.bts-tabs`, `.bts-alert`, `.bts-toast-stack`, `.bts-empty`, `.bts-skeleton`
- **Secondary Pages**: `.bts-page-hero`, `.bts-catalog-grid`, `.bts-vendor-card`, `.bts-flow-grid`, `.bts-pipeline-grid`, `.bts-pricing-grid`, `.bts-pricing-card`, `.bts-faq-list`, `.bts-faq-item`, `.bts-support-grid`, `.bts-legal-card`, `.bts-prose`

---

## 1. Dual Theme Philosophy

1. **Obsidian (Default — `[data-theme="obsidian"]`)**: Deep midnight telemetry chamber (`#04070D` void floor, `#080E18` instrument well, `#0D1524` elevated decks). Depth is communicated strictly through surface value steps, `1px` engraved slate hairlines (`rgba(148, 163, 184, 0.14)`), top-edge specular catches (`inset 0 1px 0 rgba(255,255,255,0.06)`), and neutral elevation shadows — **never** neon glow blurs.
2. **Daylight (`[data-theme="daylight"]`)**: Swiss technical blueprint drafting table (`#F4F5F7` grid-etched sheet, `#FAFBFD` drafting deck, `#FFFFFF` crisp elevated planes, `#057A55` jewel emerald ink). Avoids the flat white-card-on-gray SaaS stereotype by keeping continuous hairline-ruled ledgers, architectural coordinate grids, crisp slate framing, and darkened high-contrast interactive hover inks (`#046C4E`).
3. **Persistence & Zero-FOUC Initialization**: `index.html` runs a synchronous inline script before paint reading `localStorage.bts_theme`, defaulting to `obsidian`, and synchronizing `data-theme`, `color-scheme`, and `<meta name="theme-color">`.

---

## 2. Typography & Tabular Discipline

| Role | Family | Weights | Treatment |
| --- | --- | --- | --- |
| Editorial Hero & Dossier Mastheads | `Instrument Serif` | 400 regular & italic | Optical negative tracking (`-0.02em`), tight leading (`1.04–1.12`), sentence case. Use deliberately for observatory statements and page titles. |
| Architectural Headings & KPI Figures | `Space Grotesk` | 400, 500, 600, 700 | Crisp geometric headings, wordmark, orbital sector tags, KPI figures (`tabular-nums`). |
| UI Controls, Tables & Outreach Prose | `Plus Jakarta Sans` | 400, 500, 600, 700 | Primary legibility workhorse across nav, drawers, buttons, SDR notes, and methodology (`max-width: 72ch` for long prose). |
| DNS Records, Hostnames & Telemetry | `JetBrains Mono` | 400, 500, 600 | Strict `tabular-nums`, used exclusively for real technical data: `TXT`/`MX`/`CNAME`/`NS`/`_dmarc` records, domain hosts, DoH latency (`ms`), confidence scores. |

**Typographic Restraint Rules**:
- Every numeric readout (counts, percentages, latencies, timestamps, row indices) uses `font-variant-numeric: tabular-nums lining-nums`.
- Do NOT decorate headings with random ALL-CAPS eyebrows above every section, decorative `01 / 02 / 03` numerals on non-sequential blocks, trailing `→` arrows on buttons, or single-word colored highlights inside headlines.
- Do NOT use middle dot chains (`·`) as a crutch — prefer tabular spacing, subtle borders, or clean flex gaps.

---

## 3. Spatial Architecture & Viewport Choreography

### Desktop Canvas-First Observatory + Continuous Workbench (`>= 1280px`)

```text
+---------------------------------------------------------------------------------------------------+
| [Logo] BulkTechStack      Observatory   Catalog (70)   Methodology   Briefs   [Audio][Theme][DoH] | 56px
+---------------------------------------------------------------------------------------------------+
|  ACT I — THE DNS SIGNAL OBSERVATORY (min-height: calc(100dvh - 56px))                             |
|                                                                                                   |
|  +----------------------------------------------------+  +-------------------------------------+  |
|  |  ORBITAL DNS CONSTELLATION STAGE                   |  |  LIVE SIGNAL SPOTLIGHT              |  |
|  |                                                    |  |  stripe.com      Match    38ms DoH  |  |
|  |          . - - - - - - - - - - - .                 |  |  DMARC: p=reject   SPF: Present     |  |
|  |       .'  [Workspace]   [Cloud]    '.              |  |  ---------------------------------  |  |
|  |      /      [Security]    [CRM]      \             |  |  AI & LLMs        OpenAI, Anthropic |  |
|  |     |         (  [+] CORE  ) [AI]     |            |  |  CRM & GTM        Salesforce, Marketo|  |
|  |      \         stripe.com            /             |  |  Security         Okta, Cloudflare  |  |
|  |       '.                           .'              |  |  Cloud & Dev      AWS, Datadog      |  |
|  |          ' - - - - - - - - - - - '                 |  |                                     |  |
|  |  [Ring Legend: AI | CRM | Sec | Cloud | Workspace] |  |  [Open Dossier]   [Export 16:9 PNG] |  |
|  +----------------------------------------------------+  +-------------------------------------+  |
|                                                                                                   |
|  +---------------------------------------------------------------------------------------------+  |
|  |  SMOKED-GLASS COMMAND DOCK: [ domain or paste list... ] [Presets v] [Upload CSV] [Inspect] |  |
|  +---------------------------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------------------------+
|  ACT II — REVOPS INTELLIGENCE WORKBENCH (Continuous Ledger, Zero Card Clutter)                    |
|  [Domains: 5] | [Signals: 42] | [AI Stack: 80%] | [DMARC Reject: 60%] | [Median DoH: 41ms]        |
|  +---------------------------------------------------------------------------------------------+  |
|  |  [Table | Heatmap | Diff]   [Search hosts/vendors...]   [AI][CRM][Sec][Cloud][Work]  [CSV]  |  |
|  +---------------------------------------------------------------------------------------------+  |
|  |  DOMAIN         STATUS    AI & LLMs   CRM & GTM    SECURITY    DMARC      LATENCY   ACTION  |  |
|  |  stripe.com     Match     OpenAI      Marketo      Okta        p=reject   38ms      Inspect |  |
|  |  linear.app     Match     Anthropic   HubSpot      Cloudflare  p=reject   31ms      Inspect |  |
|  +---------------------------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------------------------+
```

### Responsive Breakpoints (Zero Horizontal Overflow Guarantee)

| Breakpoint | Shell & Observatory Adaptation | Workbench Adaptation |
| --- | --- | --- |
| `1440px+` | Full 1360px wide observatory stage (`1.35fr 0.85fr`), floating Command Dock anchored cleanly above fold. | Full 5-column KPI strip, spacious horizontal Table/Heatmap, 2-column Diff comparator, `560px` slide-over Dossier. |
| `1280px` | Tightened observatory padding (`24px`), `1.25fr 0.85fr` hero grid. | Full toolbar on single row; compact horizontal cell padding. |
| `1024px` | Observatory stacks spotlight gracefully beside or directly beneath canvas; Command Dock wraps into 2 neat aligned rows. | KPI strip shifts to 3+2 hairline grid; Diff panels remain side-by-side; Drawer becomes `min(520px, 92vw)`. |
| `768px` | Top nav condenses into clean mobile drawer trigger + theme toggle; Observatory stage centers square orbital reticle (`max-width: 460px`). | KPI strip becomes 2-column ledger; Table & Heatmap scroll inside framed `.bts-table-wrap` without overflowing body; Diff stacks vertically. |
| `390px` | Compact `16px` gutters; single-column Command Dock; full-bleed `100vw` bottom/side Dossier Drawer; every button hits `>= 40px` tap target. | All inputs `font-size: 16px` (prevents iOS zoom); zero horizontal page overflow verified (`overflow-x: clip` on root). |

---

## 4. Orbital Constellation Anatomy (`.obs-*`)

The centerpiece spectacle is the **DNS Signal Observatory** — spend visual boldness here and keep surrounding panels disciplined and quiet:
1. **Coordinate Ground**: Subtle engraved `48px` architectural grid masked radially behind the constellation, plus four crisp corner registration ticks (`.obs-reticle-corner`).
2. **Five Concentric Category Orbits**: Arranged strictly in signal-value priority matching `@dns-engine`'s ranking order from center outward:
   - Core (`r = 0`): Active domain crosshair reticle (`#F1F5F9` / `#0B1220`) with live DNS query count.
   - Ring 1: **AI & LLMs** (`#818CF8` / `#4F46E5`)
   - Ring 2: **CRM & GTM** (`#F59E0B` / `#D97706`)
   - Ring 3: **Security & Auth** (`#10B981` / `#057A55`)
   - Ring 4: **Cloud & Dev** (`#38BDF8` / `#0284C7`)
   - Ring 5: **Workspace & Mail** (`#94A3B8` / `#64748B`)
3. **Interactive Vendor Nodes**: Crisp solid circles with dark-void cutout strokes (`2px`), subtle ring selection indicator on focus/hover, zero blurred glow shadows. Clicking or hovering a node highlights its corresponding signal row in the Spotlight and exposes exact DNS record type (`TXT`, `MX`, `CNAME`, `NS`).
4. **Radar Sweep Arm**: Only animates smoothly during an active DoH scan (`.obs-stage.is-scanning`), settling crisply once signals lock. Never spins mindlessly forever if reduced-motion is enabled.

---

## 5. Three-Mode RevOps Workbench Anatomy

1. **Table View (`.bts-table`)**: Continuous financial/intelligence ledger — 1px horizontal engraved hairlines, sticky column headers, monospace right-aligned latency & counts, category-coded vendor chips (strictly capped with `+N` overflow badge so rows stay scannable), DMARC posture badge, and single-click row inspection opening the Account Dossier.
2. **Heatmap View (`.bts-heatmap-table`)**: Accounts (rows, sticky left hostname column) × Vendors/Categories (columns). Cells render crisp architectural fills at 4 deterministic intensity levels (`0` empty dot, `1` low/partial, `2` medium, `3` high-confidence verified), revealing white-space account opportunities at a glance.
3. **Diff View (`.bts-diff-grid`)**: Two custom `.bts-popover` account selectors (`Account A` vs `Account B`) driving a 3-band comparison: **Exclusive to A**, **Shared Stack**, and **Exclusive to B**, paired with DMARC/SPF security posture comparison and competitive positioning cues.

---

## 6. Motion Physics & Reduced-Motion Safety

- **Easing Curve**: `--bts-ease-out: cubic-bezier(0.16, 1, 0.3, 1)` (crisp hardware deceleration); `--bts-ease-snappy: cubic-bezier(0.2, 0, 0, 1)` for micro-states (`120ms`–`180ms`).
- **Drawer & Popover Transitions**: Slide-over Dossier (`240ms var(--bts-ease-out)`), smoked-glass `.bts-popover-menu` (`140ms var(--bts-ease-out)` scale `0.98 -> 1` + `translateY(-4px -> 0)`).
- **Zero Ambient Clutter**: No idle card bouncing, no pulsing CTA buttons, no gratuitous scroll-fade gimmicks.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` immediately collapses animation durations to `0.01ms`, halts radar sweeps, and disables smooth scroll.

---

## 7. Craft-Floor Non-Negotiables (Audit Checklist)

- [x] **Zero native `<select>` elements**: All pickers (preset batches, status filters, CSV domain column, Diff Account A/B, Catalog category) use `.bts-popover` smoked-glass dropdowns with ARIA listbox semantics.
- [x] **Zero raw textarea resize grips**: Global `textarea { resize: none; }`.
- [x] **Zero blurry colored box-shadow halos (`dark-glow` clean)**: Elevation relies exclusively on neutral dark/slate shadows, 1px engraved borders, and `inset 0 1px 0` specular top highlights.
- [x] **WCAG AA `>= 4.5:1` contrast on both themes**: Verified across primary ink, secondary ink, muted/subtle metadata, category pills, status badges, and `:hover` links in both Obsidian and Daylight.
- [x] **Zero raw ISO `T..Z` timestamps** in UI copy and outreach notes; crisp human-readable UTC dates only.
- [x] **Strict keyboard focus**: High-contrast `2px solid var(--bts-emerald)` `:focus-visible` ring (`outline-offset: 2px`) across every interactive control.
- [x] **Print-clean styling**: `@media print` switches cleanly to crisp light-paper typography for Account Briefs and Methodology printouts.
