import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Grid3x3,
  ImageDown,
  Layers,
  LayoutList,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  BatchRow,
  Category,
  DomainScanResult,
  GroupedSignal,
  ParsedSheet,
  RawSignal,
  SignalConfidence,
  ViewMode,
} from '../engine/types';
import { CATEGORY_META, CATEGORY_ORDER } from '../engine/vendorCatalog';
import { getDetectedVendors } from '../engine/domainSignals';
import { formatHumanUtcDate, generateOutreachDossier } from '../engine/outreachTemplates';
import { buildExportCsv, triggerCsvDownload } from '../engine/csvParser';

export interface IntelligenceWorkbenchProps {
  rows: BatchRow[];
  results: Record<string, DomainScanResult>;
  sheet: ParsedSheet;
  isSample: boolean;
  onOpenBrief: (target?: DomainScanResult) => void;
  onRunSample?: () => void;
  onExportCsv?: (filteredRows: BatchRow[]) => void;
}

type CategoryFilter = 'all' | Category;
type PacketTab = 'ALL' | 'TXT' | 'MX' | 'NS' | 'CNAME' | '_dmarc TXT';

const PACKET_TABS: ReadonlyArray<{ id: PacketTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'TXT', label: 'TXT' },
  { id: 'MX', label: 'MX' },
  { id: 'NS', label: 'NS' },
  { id: 'CNAME', label: 'CNAME' },
  { id: '_dmarc TXT', label: '_dmarc' },
];

const WORKBENCH_SCOPED_CSS = `
.wb-root {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 18px;
  scroll-margin-top: calc(var(--bts-header-h) + 20px);
}

.wb-section-idle {
  padding: 20px 0 28px;
}

.wb-idle-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
  padding: 16px 20px;
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-sm);
}

.wb-idle-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1 1 320px;
  min-width: 0;
}

.wb-idle-title {
  margin: 0;
  font-family: var(--bts-font-display);
  font-size: 1rem;
  font-weight: 600;
  color: var(--bts-ink-primary);
}

.wb-idle-sub {
  margin: 0;
  font-size: 0.84375rem;
  color: var(--bts-ink-muted);
}

.wb-idle-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  min-width: 0;
}

.wb-header-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 20px;
}

.wb-title {
  margin: 0;
  font-family: var(--bts-font-serif);
  font-size: clamp(1.75rem, 2.6vw, 2.35rem);
  font-weight: 400;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: var(--bts-ink-primary);
}

.wb-subtitle {
  margin: 4px 0 0;
  font-size: 0.875rem;
  color: var(--bts-ink-muted);
}

.wb-meta-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

/* 6-column continuous hairline telemetry strip */
.wb-kpi-strip {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-elevated);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-sm);
  overflow: hidden;
}

.wb-kpi-cell {
  padding: 13px 16px;
  border-right: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.wb-kpi-cell:last-child {
  border-right: 0;
}

.wb-kpi-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--bts-ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wb-kpi-value {
  font-family: var(--bts-font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--bts-ink-primary);
  line-height: 1.15;
  font-variant-numeric: tabular-nums lining-nums;
}

.wb-kpi-sub {
  font-size: 0.71875rem;
  color: var(--bts-ink-subtle);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Canonical Category Lens Bar */
.wb-lens-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 10px 14px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-base);
}

.wb-lens-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.wb-lens-count {
  font-family: var(--bts-font-mono);
  font-size: 0.71875rem;
  opacity: 0.82;
}

.wb-lens-summary {
  font-size: 0.8125rem;
  color: var(--bts-ink-muted);
  font-variant-numeric: tabular-nums lining-nums;
}

/* Toolbar */
.wb-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 10px 14px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  box-shadow: var(--bts-specular-top);
}

.wb-search-wrap {
  position: relative;
  flex: 1 1 240px;
  max-width: 360px;
  min-width: 180px;
}

.wb-search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: var(--bts-radius-xs);
  background: transparent;
  color: var(--bts-ink-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.wb-search-clear:hover {
  background: var(--bts-bg-hover);
  color: var(--bts-ink-primary);
}

.wb-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Table refinements */
.wb-desktop-table-wrap {
  display: block;
}

.wb-mobile-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}

.wb-row-host-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.wb-row-num {
  font-family: var(--bts-font-mono);
  font-size: 0.75rem;
  color: var(--bts-ink-subtle);
  min-width: 24px;
}

.wb-row-extra {
  margin-top: 3px;
  padding-left: 32px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 0.75rem;
  color: var(--bts-ink-muted);
}

.wb-status-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}

.wb-auth-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.wb-auth-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  font-family: var(--bts-font-mono);
  font-size: 0.6875rem;
  font-weight: 500;
  color: var(--bts-ink-secondary);
}

.wb-auth-pill.is-strict {
  color: var(--bts-status-ok-fg);
  background: var(--bts-status-ok-bg);
  border-color: var(--bts-status-ok-border);
}

.wb-auth-pill.is-warn {
  color: var(--bts-status-warn-fg);
  background: var(--bts-status-warn-bg);
  border-color: var(--bts-status-warn-border);
}

.wb-telemetry-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  white-space: nowrap;
}

.wb-telemetry-date {
  font-size: 0.78125rem;
  color: var(--bts-ink-secondary);
}

.wb-telemetry-sub {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--bts-font-mono);
  font-size: 0.71875rem;
  color: var(--bts-ink-subtle);
}

.wb-resolver-tag {
  padding: 1px 6px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  color: var(--bts-ink-muted);
}

.wb-inspect-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid transparent;
  background: transparent;
  color: var(--bts-ink-secondary);
  font-size: 0.8125rem;
  font-weight: 500;
  white-space: nowrap;
  transition:
    color var(--bts-dur-fast) var(--bts-ease-snappy),
    background-color var(--bts-dur-fast) var(--bts-ease-snappy),
    border-color var(--bts-dur-fast) var(--bts-ease-snappy);
}

.wb-inspect-toggle:hover {
  color: var(--bts-ink-primary);
  background: var(--bts-bg-elevated);
  border-color: var(--bts-border-default);
}

.wb-inspect-toggle.is-open {
  color: var(--bts-emerald-bright);
  background: var(--bts-emerald-dim);
  border-color: var(--bts-emerald-border);
}

.wb-self-verify {
  opacity: 0.74;
  border-style: dashed;
}

.wb-other-pill {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 2px 8px;
  border-radius: var(--bts-radius-xs);
  border: 1px dashed var(--bts-border-default);
  background: transparent;
  color: var(--bts-ink-muted);
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
}

.wb-other-pill:hover {
  color: var(--bts-ink-primary);
  border-color: var(--bts-border-strong);
  background: var(--bts-bg-hover);
}

/* Inline Full-Width Forensic Drawer */
.wb-drawer-tr > td {
  padding: 0 !important;
  background: var(--bts-bg-void) !important;
  border-bottom: 1px solid var(--bts-border-default);
}

.wb-forensic-panel {
  background: var(--bts-bg-base);
  border-top: 1px solid var(--bts-border-default);
  border-bottom: 1px solid var(--bts-border-default);
  box-shadow: var(--bts-specular-top);
}

.wb-forensic-standalone {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  overflow: hidden;
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
}

.wb-forensic-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 12px 18px;
  background: var(--bts-bg-elevated);
  border-bottom: 1px solid var(--bts-border-subtle);
}

.wb-forensic-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.wb-forensic-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.95fr);
}

.wb-forensic-left {
  padding: 16px 18px;
  border-right: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.wb-forensic-right {
  padding: 16px 18px;
  background: var(--bts-bg-void);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.wb-packet-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.wb-packet-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--bts-border-subtle);
  border-radius: var(--bts-radius-sm);
  overflow: hidden;
  max-height: 360px;
  overflow-y: auto;
}

.wb-packet-item {
  padding: 10px 12px;
  border-bottom: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-base);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wb-packet-item:last-child {
  border-bottom: 0;
}

.wb-packet-item.is-highlighted {
  background: var(--bts-bg-active);
}

.wb-packet-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wb-packet-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.wb-wire-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.wb-wire-excerpt {
  flex: 1 1 auto;
  min-width: 0;
  padding: 7px 10px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-void);
  font-family: var(--bts-font-mono);
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--bts-ink-secondary);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 68px;
  overflow-y: auto;
}

.wb-conf-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--bts-radius-xs);
  font-family: var(--bts-font-mono);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.03em;
}

.wb-conf-high {
  color: var(--bts-status-ok-fg);
  background: var(--bts-status-ok-bg);
  border: 1px solid var(--bts-status-ok-border);
}

.wb-conf-medium {
  color: var(--bts-status-warn-fg);
  background: var(--bts-status-warn-bg);
  border: 1px solid var(--bts-status-warn-border);
}

.wb-conf-low {
  color: var(--bts-status-neutral-fg);
  background: var(--bts-status-neutral-bg);
  border: 1px solid var(--bts-status-neutral-border);
}

.wb-persona-bar {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.wb-persona-box {
  padding: 10px 12px;
  border-radius: var(--bts-radius-sm);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.wb-persona-k {
  font-size: 0.71875rem;
  color: var(--bts-ink-subtle);
}

.wb-persona-v {
  font-size: 0.84375rem;
  font-weight: 600;
  color: var(--bts-ink-primary);
}

.wb-dossier-block {
  padding: 12px 14px;
  border-radius: var(--bts-radius-sm);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.wb-dossier-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wb-dossier-label {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--bts-ink-muted);
}

.wb-crm-note {
  margin: 0;
  font-family: var(--bts-font-mono);
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--bts-ink-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

.wb-email-subject {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--bts-ink-primary);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--bts-border-subtle);
}

.wb-email-body {
  margin: 0;
  font-size: 0.84375rem;
  line-height: 1.58;
  color: var(--bts-ink-secondary);
  white-space: pre-wrap;
}

.wb-dossier-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: auto;
}

/* Heatmap View */
.wb-heatmap-inspector {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 10px 14px;
  border-radius: var(--bts-radius-sm);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  font-size: 0.8125rem;
  min-height: 44px;
}

.wb-heatmap-th-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.wb-heatmap-th-cat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  color: var(--bts-ink-primary);
}

.wb-heatmap-th-cov {
  font-family: var(--bts-font-mono);
  font-size: 0.6875rem;
  color: var(--bts-ink-subtle);
}

.wb-heatmap-btn {
  width: 100%;
  height: 100%;
  min-height: 36px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 6px;
}

.wb-heatmap-cell-active {
  outline: 2px solid var(--bts-emerald);
  outline-offset: -2px;
}

.wb-heat-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-default);
  font-family: var(--bts-font-mono);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.03em;
}

.wb-heat-swatch[data-level='1'] {
  background: var(--bts-heat-1);
  color: var(--bts-ink-primary);
}

.wb-heat-swatch[data-level='2'] {
  background: var(--bts-heat-2);
  color: var(--bts-ink-primary);
}

.wb-heat-swatch[data-level='3'] {
  background: var(--bts-heat-3);
  color: var(--bts-heat-3-ink);
  border-color: var(--bts-emerald-border);
}

/* CRM Rejoin Diff View */
.wb-rejoin-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.wb-rejoin-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 18px;
  padding: 12px 16px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  box-shadow: var(--bts-specular-top);
}

.wb-rejoin-board {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 170px minmax(0, 1.15fr);
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-base);
  overflow: hidden;
  box-shadow: var(--bts-specular-top), var(--bts-shadow-sm);
}

.wb-rejoin-col-head {
  padding: 10px 14px;
  background: var(--bts-bg-elevated);
  border-bottom: 1px solid var(--bts-border-default);
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--bts-ink-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wb-rejoin-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.wb-rejoin-col-left {
  border-right: 1px solid var(--bts-border-subtle);
}

.wb-rejoin-col-right {
  border-left: 1px solid var(--bts-border-subtle);
}

.wb-rejoin-row {
  min-height: 76px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: background-color var(--bts-dur-fast) var(--bts-ease-snappy);
}

.wb-rejoin-row:last-child {
  border-bottom: 0;
}

.wb-rejoin-row:hover {
  background: var(--bts-bg-hover);
}

.wb-rejoin-row.is-linked {
  background: var(--bts-bg-active);
}

.wb-rejoin-bridge {
  position: relative;
  background: var(--bts-bg-void);
  display: flex;
  flex-direction: column;
}

.wb-rejoin-svg-wrap {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
}

.wb-rejoin-hub-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-emerald-border);
  background: var(--bts-emerald-dim);
  color: var(--bts-emerald-bright);
  font-family: var(--bts-font-mono);
  font-size: 0.6875rem;
  font-weight: 600;
}

/* Mobile Card Styling */
.wb-mobile-card {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top);
  overflow: hidden;
}

.wb-mobile-card-body {
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-mobile-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.wb-mobile-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 9px;
  border-top: 1px solid var(--bts-border-subtle);
}

@media (max-width: 1199px) {
  .wb-kpi-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .wb-kpi-cell {
    border-bottom: 1px solid var(--bts-border-subtle);
  }
  .wb-forensic-grid {
    grid-template-columns: 1fr;
  }
  .wb-forensic-left {
    border-right: 0;
    border-bottom: 1px solid var(--bts-border-subtle);
  }
}

@media (max-width: 900px) {
  .wb-rejoin-board {
    grid-template-columns: 1fr;
  }
  .wb-rejoin-bridge {
    display: none;
  }
  .wb-rejoin-col-left {
    border-right: 0;
    border-bottom: 1px solid var(--bts-border-default);
  }
  .wb-rejoin-col-right {
    border-left: 0;
  }
}

@media (max-width: 768px) {
  .wb-kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .wb-persona-bar {
    grid-template-columns: 1fr;
  }
  .wb-search-wrap {
    max-width: none;
    flex: 1 1 100%;
  }
}

@media (max-width: 680px) {
  .wb-idle-strip {
    padding: 14px 16px;
  }
  .wb-idle-actions {
    width: 100%;
  }
  .wb-desktop-table-wrap {
    display: none;
  }
  .wb-mobile-list {
    display: flex;
  }
}

@media (max-width: 440px) {
  .wb-kpi-strip {
    grid-template-columns: 1fr;
  }
  .wb-kpi-cell {
    border-right: 0;
  }
}
`;

function shortResolverLabel(resolver: DomainScanResult['resolverUsed']): string {
  if (resolver === 'cloudflare-dns.com') return 'cf';
  if (resolver === 'dns.google') return 'dns.google';
  if (resolver === 'mixed') return 'google + cf';
  return '—';
}

function statusBadgeClass(status: DomainScanResult['status'] | 'Invalid' | 'Pending'): string {
  if (status === 'Match') return 'bts-badge bts-badge-ok';
  if (status === 'Partial match') return 'bts-badge bts-badge-warn';
  if (status === 'Invalid' || status === 'Domain not found') return 'bts-badge bts-badge-err';
  return 'bts-badge bts-badge-neutral';
}

function confidenceLabel(conf: SignalConfidence): string {
  if (conf === 'high') return 'HIGH';
  if (conf === 'medium') return 'MED';
  return 'LOW';
}

function confidenceHeatLevel(conf: SignalConfidence): 1 | 2 | 3 {
  if (conf === 'high') return 3;
  if (conf === 'medium') return 2;
  return 1;
}

function getVendorSignals(result?: DomainScanResult): GroupedSignal[] {
  if (!result) return [];
  return getDetectedVendors(result);
}

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.top = '0';
    el.style.left = '-9999px';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

interface ForensicDrawerProps {
  result: DomainScanResult;
  row?: BatchRow;
  initialTab?: PacketTab;
  highlightVendor?: string | null;
  standalone?: boolean;
  onClose: () => void;
  onOpenBrief: (target?: DomainScanResult) => void;
}

function ForensicPacketDrawer({
  result,
  row,
  initialTab = 'ALL',
  highlightVendor = null,
  standalone = false,
  onClose,
  onOpenBrief,
}: ForensicDrawerProps) {
  const [activeTab, setActiveTab] = useState<PacketTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, result.normalizedHost]);

  const dossier = useMemo(() => generateOutreachDossier(result), [result]);

  const tabCounts = useMemo(() => {
    const counts: Record<PacketTab, number> = {
      ALL: result.rawSignals.length,
      TXT: 0,
      MX: 0,
      NS: 0,
      CNAME: 0,
      '_dmarc TXT': 0,
    };
    for (const raw of result.rawSignals) {
      if (raw.type in counts) {
        counts[raw.type as PacketTab] += 1;
      }
    }
    return counts;
  }, [result.rawSignals]);

  const visibleRecords: RawSignal[] = useMemo(() => {
    if (activeTab === 'ALL') return result.rawSignals;
    return result.rawSignals.filter((raw) => raw.type === activeTab);
  }, [activeTab, result.rawSignals]);

  const handleCopy = async (key: string, payload: string) => {
    const ok = await copyTextToClipboard(payload);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  };

  const fullEmailPayload = `Subject: ${dossier.emailSubject}\n\n${dossier.emailBody}`;

  return (
    <div
      className={`wb-forensic-panel${standalone ? ' wb-forensic-standalone' : ''}`}
      role="region"
      aria-label={`Forensic DNS inspection for ${result.normalizedHost || result.host}`}
    >
      <div className="wb-forensic-head">
        <div className="wb-forensic-title-group">
          <span className="bts-host-cell">{result.normalizedHost || result.host}</span>
          <span className={statusBadgeClass(result.status)}>{result.status}</span>
          {result.dmarcPolicy && (
            <span
              className={`wb-auth-pill${
                result.dmarcPolicy === 'p=reject'
                  ? ' is-strict'
                  : result.dmarcPolicy === 'p=quarantine'
                    ? ' is-warn'
                    : ''
              }`}
            >
              DMARC {result.dmarcPolicy}
            </span>
          )}
          {result.hasSpf && <span className="wb-auth-pill">SPF</span>}
          {row && row.duplicateCount > 1 && (
            <span className="wb-rejoin-hub-badge">
              Row #{row.rowNumber} ({row.duplicateCount}× in batch)
            </span>
          )}
          <span className="wb-telemetry-sub">
            <span>{formatHumanUtcDate(result.checkedUtc)}</span>
            <span>{result.latencyMs} ms</span>
            <span className="wb-resolver-tag">{shortResolverLabel(result.resolverUsed)}</span>
          </span>
        </div>
        <button
          type="button"
          className="bts-btn bts-btn-ghost bts-btn-sm"
          onClick={onClose}
          aria-label="Close forensic packet drawer"
        >
          <X size={14} aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>

      <div className="wb-forensic-grid">
        {/* Left Pane: Forensic DNS Wire Excerpts */}
        <div className="wb-forensic-left">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div className="wb-packet-tabs" role="tablist" aria-label="Filter DNS records by type">
              {PACKET_TABS.map((tab) => {
                const count = tabCounts[tab.id];
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`bts-chip${isSelected ? ' is-active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <span>{tab.label}</span>
                    <span className="wb-lens-count">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibleRecords.length === 0 ? (
            <div
              className="bts-alert"
              style={{ marginTop: '4px', fontSize: '0.8125rem' }}
            >
              <span>
                {result.status === 'Invalid'
                  ? result.note || 'Invalid hostname syntax — no DoH packet dispatched.'
                  : activeTab === 'ALL'
                    ? 'No matching vendor or policy records returned for this domain in public DNS.'
                    : `No ${activeTab === '_dmarc TXT' ? '_dmarc' : activeTab} signals matched for this host.`}
              </span>
            </div>
          ) : (
            <div className="wb-packet-list">
              {visibleRecords.map((raw, idx) => {
                const key = `rec-${idx}-${raw.type}-${raw.name}`;
                const isHighlighted =
                  Boolean(highlightVendor) &&
                  raw.name.toLowerCase() === highlightVendor?.toLowerCase();
                const isCopied = copiedKey === key;

                return (
                  <div
                    key={key}
                    className={`wb-packet-item${isHighlighted ? ' is-highlighted' : ''}`}
                  >
                    <div className="wb-packet-meta">
                      <div className="wb-packet-tags">
                        {raw.category !== 'auth' ? (
                          <span className="bts-badge" data-cat={raw.category}>
                            <span className="bts-cat-dot" data-cat={raw.category} />
                            <span>{raw.name}</span>
                          </span>
                        ) : (
                          <span className="bts-badge bts-badge-neutral">{raw.name}</span>
                        )}
                        <span className="wb-auth-pill">{raw.type}</span>
                        {raw.isSelfVerification && (
                          <span className="bts-badge bts-badge-neutral wb-self-verify">
                            Ownership token
                          </span>
                        )}
                      </div>
                      <span className={`wb-conf-badge wb-conf-${raw.confidence}`}>
                        {confidenceLabel(raw.confidence)}
                      </span>
                    </div>

                    <div className="wb-wire-row">
                      <code className="wb-wire-excerpt" title={raw.excerpt}>
                        {raw.excerpt}
                      </code>
                      <button
                        type="button"
                        className={`bts-btn bts-btn-secondary bts-btn-sm${
                          isCopied ? ' is-copied' : ''
                        }`}
                        onClick={() => handleCopy(key, raw.excerpt)}
                        aria-label={`Copy ${raw.type} record excerpt for ${raw.name}`}
                      >
                        {isCopied ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>{isCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {result.failedSources.length > 0 && (
            <div className="bts-alert bts-alert-warn" style={{ padding: '8px 12px', fontSize: '0.78125rem' }}>
              <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
              <span>
                Incomplete sources ({result.failedSources.join(', ')}) — resolver returned NXDOMAIN or
                timed out after fallback.
              </span>
            </div>
          )}
        </div>

        {/* Right Pane: Dynamic Buyer Routing & SDR Opener Panel */}
        <div className="wb-forensic-right">
          <div className="wb-persona-bar">
            <div className="wb-persona-box">
              <span className="wb-persona-k">Primary Buyer Persona</span>
              <span className="wb-persona-v">{dossier.primaryPersona}</span>
            </div>
            <div className="wb-persona-box">
              <span className="wb-persona-k">Secondary Stakeholder</span>
              <span className="wb-persona-v">{dossier.secondaryPersona}</span>
            </div>
          </div>

          <div className="wb-dossier-block">
            <div className="wb-dossier-head">
              <span className="wb-dossier-label">Internal CRM Research Note</span>
              <button
                type="button"
                className={`bts-btn bts-btn-ghost bts-btn-sm${
                  copiedKey === 'crm-note' ? ' is-copied' : ''
                }`}
                onClick={() => handleCopy('crm-note', dossier.crmNote)}
              >
                {copiedKey === 'crm-note' ? (
                  <Check size={13} aria-hidden="true" />
                ) : (
                  <Copy size={13} aria-hidden="true" />
                )}
                <span>{copiedKey === 'crm-note' ? 'Copied' : 'Copy Note'}</span>
              </button>
            </div>
            <p className="wb-crm-note">{dossier.crmNote}</p>
          </div>

          <div className="wb-dossier-block">
            <div className="wb-dossier-head">
              <span className="wb-dossier-label">Natural 2-Line SDR Cold Email</span>
              <span className="bts-subtle" style={{ fontSize: '0.71875rem' }}>
                Zero DNS token jargon
              </span>
            </div>
            <div className="wb-email-subject">Subject: {dossier.emailSubject}</div>
            <p className="wb-email-body">{dossier.emailBody}</p>
          </div>

          <div className="wb-dossier-actions">
            <button
              type="button"
              className={`bts-btn bts-btn-secondary bts-btn-sm${
                copiedKey === 'email' ? ' is-copied' : ''
              }`}
              onClick={() => handleCopy('email', fullEmailPayload)}
            >
              {copiedKey === 'email' ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <Copy size={13} aria-hidden="true" />
              )}
              <span>{copiedKey === 'email' ? 'Email Copied' : 'Copy Email'}</span>
            </button>

            <button
              type="button"
              className={`bts-btn bts-btn-secondary bts-btn-sm${
                copiedKey === 'md' ? ' is-copied' : ''
              }`}
              onClick={() => handleCopy('md', dossier.markdown)}
            >
              {copiedKey === 'md' ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <Copy size={13} aria-hidden="true" />
              )}
              <span>{copiedKey === 'md' ? 'Markdown Copied' : 'Copy Markdown Dossier'}</span>
            </button>

            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-sm"
              onClick={() => onOpenBrief(result)}
            >
              <ImageDown size={13} aria-hidden="true" />
              <span>Export Account Brief PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function IntelligenceWorkbench({
  rows,
  results,
  sheet,
  isSample,
  onOpenBrief,
  onRunSample,
  onExportCsv,
}: IntelligenceWorkbenchProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [expandedRowNum, setExpandedRowNum] = useState<number | null>(null);
  const [drawerHost, setDrawerHost] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<PacketTab>('ALL');
  const [drawerHighlightVendor, setDrawerHighlightVendor] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{
    host: string;
    vendor: string;
    category: Category;
    signal?: GroupedSignal;
  } | null>(null);
  const [activeDiffHost, setActiveDiffHost] = useState<string | null>(null);

  // Reset open drawers if rows change dramatically
  useEffect(() => {
    if (rows.length === 0) {
      setExpandedRowNum(null);
      setDrawerHost(null);
    }
  }, [rows.length]);

  const hasResults = rows.length > 0;

  // Live Telemetry KPI Calculations across full scanned batch
  const telemetry = useMemo(() => {
    const validUniqueHosts = Array.from(
      new Set(rows.filter((r) => !r.isInvalid && r.host).map((r) => r.host))
    );
    const scannedResults = validUniqueHosts
      .map((host) => results[host])
      .filter((r): r is DomainScanResult => Boolean(r));

    const matchedHosts = scannedResults.filter(
      (r) => r.status === 'Match' || r.status === 'Partial match'
    ).length;

    const uniqueVendors = new Set<string>();
    let aiHosts = 0;
    let dmarcEnforced = 0;
    let latencySum = 0;
    let latencyCount = 0;
    const resolvers = new Set<string>();

    for (const res of scannedResults) {
      const vendors = getVendorSignals(res);
      let hasAi = false;
      for (const v of vendors) {
        uniqueVendors.add(v.name);
        if (v.category === 'ai') hasAi = true;
      }
      if (hasAi) aiHosts += 1;
      if (res.dmarcPolicy === 'p=reject' || res.dmarcPolicy === 'p=quarantine') {
        dmarcEnforced += 1;
      }
      if (res.latencyMs > 0) {
        latencySum += res.latencyMs;
        latencyCount += 1;
      }
      if (res.resolverUsed !== 'none') {
        resolvers.add(shortResolverLabel(res.resolverUsed));
      }
    }

    const validCount = validUniqueHosts.length;
    const aiPct = validCount > 0 ? Math.round((aiHosts / validCount) * 100) : 0;
    const avgLatency = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;
    const lookupsSaved = rows.filter((r) => r.isDuplicate).length;

    return {
      matchedHosts,
      validCount,
      totalRows: rows.length,
      uniqueVendorCount: uniqueVendors.size,
      aiHosts,
      aiPct,
      dmarcEnforced,
      avgLatency,
      lookupsSaved,
      resolverSummary: Array.from(resolvers).join(', ') || 'DoH ready',
    };
  }, [rows, results]);

  // Search-filtered rows first (used to calculate accurate category lens counts)
  const searchMatchedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      const res = row.host ? results[row.host] : undefined;
      if (row.rawDomain.toLowerCase().includes(q)) return true;
      if (row.host.toLowerCase().includes(q)) return true;
      if (String(row.rowNumber) === q) return true;
      for (const val of Object.values(row.extraColumns)) {
        if (val.toLowerCase().includes(q)) return true;
      }
      if (res) {
        if (res.status.toLowerCase().includes(q)) return true;
        if (res.dmarcPolicy?.toLowerCase().includes(q)) return true;
        if (res.hasSpf && q === 'spf') return true;
        if (
          res.groupedSignals.some(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.recordTypes.some((rt) => rt.toLowerCase().includes(q))
          )
        ) {
          return true;
        }
      }
      return false;
    });
  }, [rows, results, searchQuery]);

  // Category counts based on search-matched rows (so counts reflect live search accurately)
  const categoryRowCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: searchMatchedRows.length,
      ai: 0,
      crm: 0,
      security: 0,
      cloud: 0,
      workspace: 0,
    };
    for (const row of searchMatchedRows) {
      const res = row.host ? results[row.host] : undefined;
      if (!res) continue;
      const vendors = getVendorSignals(res);
      for (const cat of CATEGORY_ORDER) {
        if (vendors.some((v) => v.category === cat)) {
          counts[cat] += 1;
        }
      }
    }
    return counts;
  }, [searchMatchedRows, results]);

  // Final filtered rows: hides 0-match rows whenever a specific category lens is active
  const filteredRows = useMemo(() => {
    if (activeCategory === 'all') return searchMatchedRows;
    return searchMatchedRows.filter((row) => {
      const res = row.host ? results[row.host] : undefined;
      if (!res) return false;
      return getVendorSignals(res).some((sig) => sig.category === activeCategory);
    });
  }, [searchMatchedRows, results, activeCategory]);

  // Unique hosts in filtered rows (for Heatmap and brief fallback)
  const filteredUniqueEntries = useMemo(() => {
    const seen = new Set<string>();
    const entries: Array<{ host: string; row: BatchRow; result: DomainScanResult; count: number }> =
      [];
    for (const row of filteredRows) {
      if (!row.host || seen.has(row.host)) continue;
      const res = results[row.host];
      if (!res) continue;
      seen.add(row.host);
      entries.push({
        host: row.host,
        row,
        result: res,
        count: row.duplicateCount || 1,
      });
    }
    return entries;
  }, [filteredRows, results]);

  // Heatmap columns: distinct vendors across filtered unique hosts, ranked by canonical category order + coverage
  const heatmapColumns = useMemo(() => {
    const map = new Map<
      string,
      { name: string; category: Category; coverage: number; isSelfVerification: boolean }
    >();
    for (const entry of filteredUniqueEntries) {
      const vendors = getVendorSignals(entry.result).filter((sig) =>
        activeCategory === 'all' ? true : sig.category === activeCategory
      );
      for (const sig of vendors) {
        if (sig.category === 'auth') continue;
        const existing = map.get(sig.name);
        if (existing) {
          existing.coverage += 1;
        } else {
          map.set(sig.name, {
            name: sig.name,
            category: sig.category,
            coverage: 1,
            isSelfVerification: sig.isSelfVerification,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isSelfVerification !== b.isSelfVerification) {
        return a.isSelfVerification ? 1 : -1;
      }
      const rankDiff = CATEGORY_META[a.category].rank - CATEGORY_META[b.category].rank;
      if (rankDiff !== 0) return rankDiff;
      if (b.coverage !== a.coverage) return b.coverage - a.coverage;
      return a.name.localeCompare(b.name);
    });
  }, [filteredUniqueEntries, activeCategory]);

  // Unique hosts for Rejoin Diff center hub mapping
  const diffHostOrder = useMemo(() => {
    const list: string[] = [];
    for (const row of filteredRows) {
      if (row.host && !list.includes(row.host)) {
        list.push(row.host);
      }
    }
    return list;
  }, [filteredRows]);

  const handleDownloadCsv = () => {
    if (onExportCsv) {
      onExportCsv(filteredRows);
      return;
    }
    const resultMap = new Map<string, DomainScanResult>(Object.entries(results));
    const filteredSheet: ParsedSheet = {
      ...sheet,
      rows: filteredRows,
      totalRows: filteredRows.length,
    };
    const csv = buildExportCsv(filteredSheet, resultMap);
    triggerCsvDownload(csv, 'bulktechstack-enriched.csv');
  };

  const handleToolbarBriefClick = () => {
    if (drawerHost && results[drawerHost]) {
      onOpenBrief(results[drawerHost]);
      return;
    }
    if (expandedRowNum !== null) {
      const row = filteredRows.find((r) => r.rowNumber === expandedRowNum);
      if (row?.host && results[row.host]) {
        onOpenBrief(results[row.host]);
        return;
      }
    }
    const firstMatched =
      filteredUniqueEntries.find((e) => e.result.status === 'Match') ?? filteredUniqueEntries[0];
    onOpenBrief(firstMatched?.result);
  };

  const toggleTableRowDrawer = (row: BatchRow) => {
    if (expandedRowNum === row.rowNumber) {
      setExpandedRowNum(null);
      setDrawerHighlightVendor(null);
      return;
    }
    setExpandedRowNum(row.rowNumber);
    setDrawerInitialTab('ALL');
    setDrawerHighlightVendor(null);
  };

  const openStandaloneDrawer = (
    host: string,
    tab: PacketTab = 'ALL',
    vendorName: string | null = null
  ) => {
    setDrawerHost(host);
    setDrawerInitialTab(tab);
    setDrawerHighlightVendor(vendorName);
  };

  const renderVendorCluster = (row: BatchRow, res?: DomainScanResult) => {
    if (row.isInvalid) {
      return (
        <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
          Invalid domain syntax
        </span>
      );
    }
    if (!res) {
      return (
        <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
          Awaiting DoH resolution
        </span>
      );
    }

    const allVendors = getVendorSignals(res);
    if (allVendors.length === 0) {
      return (
        <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
          {res.status === 'Domain not found'
            ? 'Domain did not resolve (NXDOMAIN)'
            : 'No public vendor fingerprints'}
        </span>
      );
    }

    const matchingVendors =
      activeCategory === 'all'
        ? allVendors
        : allVendors.filter((sig) => sig.category === activeCategory);
    const otherVendorCount =
      activeCategory === 'all' ? 0 : Math.max(0, allVendors.length - matchingVendors.length);

    const maxVisible = activeCategory === 'all' ? 5 : 6;
    const shown = matchingVendors.slice(0, maxVisible);
    const overflowCount = Math.max(0, matchingVendors.length - shown.length);

    return (
      <div className="bts-vendor-cluster">
        {shown.map((sig) => (
          <span
            key={sig.name}
            className={`bts-badge${sig.isSelfVerification ? ' wb-self-verify' : ''}`}
            data-cat={sig.category === 'auth' ? undefined : sig.category}
            title={`${sig.name} (${sig.recordTypes.join(', ')} — ${sig.highestConfidence} confidence)`}
            onClick={(e) => {
              e.stopPropagation();
              setExpandedRowNum(row.rowNumber);
              setDrawerHighlightVendor(sig.name);
              const firstType = sig.recordTypes[0];
              setDrawerInitialTab(
                firstType && PACKET_TABS.some((t) => t.id === firstType)
                  ? (firstType as PacketTab)
                  : 'ALL'
              );
            }}
            style={{ cursor: 'pointer' }}
          >
            {sig.category !== 'auth' && <span className="bts-cat-dot" data-cat={sig.category} />}
            <span>{sig.name}</span>
          </span>
        ))}
        {overflowCount > 0 && (
          <button
            type="button"
            className="wb-other-pill"
            onClick={(e) => {
              e.stopPropagation();
              toggleTableRowDrawer(row);
            }}
          >
            +{overflowCount} more
          </button>
        )}
        {otherVendorCount > 0 && (
          <button
            type="button"
            className="wb-other-pill"
            onClick={(e) => {
              e.stopPropagation();
              toggleTableRowDrawer(row);
            }}
            title="Detected in other stack categories — click to inspect full packet record"
          >
            +{otherVendorCount} other {otherVendorCount === 1 ? 'vendor' : 'vendors'}
          </button>
        )}
      </div>
    );
  };

  const activeStandaloneResult = drawerHost ? results[drawerHost] : undefined;
  const activeStandaloneRow = drawerHost
    ? filteredRows.find((r) => r.host === drawerHost)
    : undefined;

  return (
    <section
      id="workbench"
      className={hasResults ? 'bts-workbench' : 'wb-section-idle'}
      aria-label="RevOps DNS Intelligence Console"
    >
      <style>{WORKBENCH_SCOPED_CSS}</style>

      <div className="bts-container-wide wb-root">
        {/* Sleek single-row launch strip when idle (keeps Deduplication Simulator high in scroll rhythm) */}
        {!hasResults ? (
          <div className="wb-idle-strip">
            <div className="wb-idle-copy">
              <h2 className="wb-idle-title">RevOps Intelligence Console</h2>
              <p className="wb-idle-sub">
                Live DNS ledger, cross-account overlap heatmap, row-safe CRM rejoin diff, and SDR
                dossiers open here as soon as you run a lookup.
              </p>
            </div>
            <div className="wb-idle-actions">
              {onRunSample && (
                <button
                  type="button"
                  className="bts-btn bts-btn-primary bts-btn-sm"
                  onClick={onRunSample}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Run 5-Account Live Demo</span>
                </button>
              )}
              <a href="#signals" className="bts-btn bts-btn-secondary bts-btn-sm">
                <Layers size={14} aria-hidden="true" />
                <span>Browse 68+2 Signal Atlas</span>
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Console Header */}
            <div className="wb-header-bar">
              <div>
                <h2 className="wb-title">RevOps Intelligence Console</h2>
                <p className="wb-subtitle">
                  {activeCategory === 'all'
                    ? `Showing ${filteredRows.length} of ${rows.length} rows across ${filteredUniqueEntries.length} unique domains.`
                    : `Filtered to ${CATEGORY_META[activeCategory].label} — ${filteredRows.length} of ${rows.length} rows match (${rows.length - filteredRows.length} hidden).`}
                </p>
              </div>
              <div className="wb-meta-strip">
                {sheet.sourceName && (
                  <span className="bts-badge">
                    <FileSpreadsheet size={13} aria-hidden="true" />
                    <span className="bts-mono">{sheet.sourceName}</span>
                  </span>
                )}
                {isSample ? (
                  <span className="bts-badge bts-badge-warn">Live Sample Batch</span>
                ) : (
                  <span className="bts-badge bts-badge-ok">
                    <ShieldCheck size={13} aria-hidden="true" />
                    <span>Live DoH Verified</span>
                  </span>
                )}
              </div>
            </div>

            {/* 6-Metric Continuous Hairline Telemetry KPI Strip */}
            <div className="wb-kpi-strip" aria-label="Batch DNS telemetry summary">
              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">Accounts Matched</span>
                <span className="wb-kpi-value">
                  {`${telemetry.matchedHosts} / ${telemetry.validCount}`}
                </span>
                <span className="wb-kpi-sub">{`${telemetry.totalRows} total input rows`}</span>
              </div>

              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">Unique Vendors</span>
                <span className="wb-kpi-value">{telemetry.uniqueVendorCount}</span>
                <span className="wb-kpi-sub">of 68 B2B fingerprints</span>
              </div>

              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">AI Adoption %</span>
                <span className="wb-kpi-value">{`${telemetry.aiPct}%`}</span>
                <span className="wb-kpi-sub">
                  {`${telemetry.aiHosts} of ${telemetry.validCount} accounts`}
                </span>
              </div>

              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">DMARC Enforced</span>
                <span className="wb-kpi-value">{telemetry.dmarcEnforced}</span>
                <span className="wb-kpi-sub">p=reject or p=quarantine</span>
              </div>

              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">Avg Latency (ms)</span>
                <span className="wb-kpi-value">{`${telemetry.avgLatency} ms`}</span>
                <span className="wb-kpi-sub">{telemetry.resolverSummary}</span>
              </div>

              <div className="wb-kpi-cell">
                <span className="wb-kpi-label">Lookups Saved</span>
                <span className="wb-kpi-value">{telemetry.lookupsSaved}</span>
                <span className="wb-kpi-sub">Deduplicated 1× per host</span>
              </div>
            </div>
            {/* Canonical Category Lens Bar */}
            <div className="wb-lens-bar" role="region" aria-label="Category filter lens">
              <div className="wb-lens-pills">
                <button
                  type="button"
                  className={`bts-chip${activeCategory === 'all' ? ' is-active' : ''}`}
                  aria-pressed={activeCategory === 'all'}
                  onClick={() => setActiveCategory('all')}
                >
                  <span
                    className="bts-status-dot"
                    style={{
                      background:
                        activeCategory === 'all'
                          ? 'var(--bts-emerald)'
                          : 'var(--bts-ink-subtle)',
                    }}
                  />
                  <span>All</span>
                  <span className="wb-lens-count">{categoryRowCounts.all}</span>
                </button>

                {CATEGORY_ORDER.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-cat={cat}
                      className={`bts-chip${isActive ? ' is-active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => setActiveCategory(isActive ? 'all' : cat)}
                    >
                      <span className="bts-cat-dot" data-cat={cat} />
                      <span>{meta.label}</span>
                      <span className="wb-lens-count">{categoryRowCounts[cat]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="wb-lens-summary">
                {activeCategory === 'all' ? (
                  <span>
                    All 5 stack categories active ({filteredRows.length} rows)
                  </span>
                ) : (
                  <span>
                    Lens: <strong style={{ color: 'var(--bts-ink-primary)' }}>{CATEGORY_META[activeCategory].label}</strong> —{' '}
                    {filteredRows.length} matching {filteredRows.length === 1 ? 'row' : 'rows'}
                  </span>
                )}
              </div>
            </div>

            {/* Toolbar: Live Search + 3-Mode View Switcher + Brief PNG + Lone Emerald CSV CTA */}
            <div className="wb-toolbar">
              <div className="wb-search-wrap">
                <span className="bts-input-icon" aria-hidden="true">
                  <Search size={15} />
                </span>
                <input
                  type="text"
                  className="bts-input has-icon"
                  placeholder="Search domains, vendors, Account IDs, DMARC..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Filter scanned accounts and detected vendors"
                  style={{ paddingRight: searchQuery ? '34px' : '12px' }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="wb-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search query"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="wb-toolbar-actions">
                <div
                  className="bts-segmented"
                  role="tablist"
                  aria-label="Workbench view mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'table'}
                    className={`bts-segmented-btn${viewMode === 'table' ? ' is-active' : ''}`}
                    onClick={() => setViewMode('table')}
                  >
                    <LayoutList size={14} aria-hidden="true" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'heatmap'}
                    className={`bts-segmented-btn${viewMode === 'heatmap' ? ' is-active' : ''}`}
                    onClick={() => setViewMode('heatmap')}
                  >
                    <Grid3x3 size={14} aria-hidden="true" />
                    <span>Heatmap</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'diff'}
                    className={`bts-segmented-btn${viewMode === 'diff' ? ' is-active' : ''}`}
                    onClick={() => setViewMode('diff')}
                  >
                    <GitCompareArrows size={14} aria-hidden="true" />
                    <span>Rejoin Diff</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={handleToolbarBriefClick}
                  disabled={filteredUniqueEntries.length === 0}
                >
                  <ImageDown size={15} aria-hidden="true" />
                  <span>Export Brief PNG</span>
                </button>

                <button
                  type="button"
                  className="bts-btn bts-btn-primary"
                  onClick={handleDownloadCsv}
                  disabled={filteredRows.length === 0}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Download Enriched CSV</span>
                </button>
              </div>
            </div>

            {/* Empty filter match state */}
            {filteredRows.length === 0 ? (
              <div className="bts-empty">
                <strong style={{ color: 'var(--bts-ink-primary)', fontSize: '0.9375rem' }}>
                  No accounts match the active filter
                </strong>
                <span className="bts-muted" style={{ fontSize: '0.84375rem' }}>
                  {activeCategory !== 'all'
                    ? `0 scanned rows published ${CATEGORY_META[activeCategory].label} signals.`
                    : `No rows matched "${searchQuery}".`}
                </span>
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary bts-btn-sm"
                  onClick={() => {
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {/* =================================================================
                    VIEW 1: INTELLIGENCE TABLE (+ Responsive Mobile Cards <= 680px)
                    ================================================================= */}
                {viewMode === 'table' && (
                  <>
                    <div className="bts-table-wrap wb-desktop-table-wrap">
                      <table className="bts-table">
                        <thead>
                          <tr>
                            <th style={{ width: '22%' }}>Account / Domain</th>
                            <th style={{ width: '36%' }}>
                              {activeCategory === 'all'
                                ? 'Detected Stack (Ranked)'
                                : `${CATEGORY_META[activeCategory].label} Signals`}
                            </th>
                            <th style={{ width: '16%' }}>Status</th>
                            <th style={{ width: '15%' }}>Checked (UTC)</th>
                            <th style={{ width: '11%', textAlign: 'right' }}>Forensics</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRows.map((row) => {
                            const res = row.host ? results[row.host] : undefined;
                            const isOpen = expandedRowNum === row.rowNumber;
                            const recordCount = res?.rawSignals.length ?? 0;
                            const extraPairs = Object.entries(row.extraColumns).filter(
                              ([, v]) => v.trim().length > 0
                            );

                            return (
                              <React.Fragment key={`row-${row.rowNumber}`}>
                                <tr
                                  className={isOpen ? 'is-selected' : undefined}
                                  onClick={() => res && toggleTableRowDrawer(row)}
                                  style={{ cursor: res ? 'pointer' : 'default' }}
                                >
                                  <td>
                                    <div className="wb-row-host-line">
                                      <span className="wb-row-num">#{row.rowNumber}</span>
                                      <span className="bts-host-cell">
                                        {row.host || row.rawDomain || '—'}
                                      </span>
                                      {row.isDuplicate && (
                                        <span
                                          className="wb-rejoin-hub-badge"
                                          title={`Duplicate domain — reused 1× DoH lookup across ${row.duplicateCount} rows`}
                                        >
                                          Dup ×{row.duplicateCount}
                                        </span>
                                      )}
                                    </div>
                                    {extraPairs.length > 0 && (
                                      <div className="wb-row-extra">
                                        {extraPairs.slice(0, 3).map(([k, v]) => (
                                          <span key={k}>
                                            <span className="bts-subtle">{k}:</span> {v}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>

                                  <td>{renderVendorCluster(row, res)}</td>

                                  <td>
                                    <div className="wb-status-stack">
                                      <span
                                        className={statusBadgeClass(
                                          row.isInvalid ? 'Invalid' : (res?.status ?? 'Pending')
                                        )}
                                      >
                                        {row.isInvalid ? 'Invalid' : (res?.status ?? 'Pending')}
                                      </span>
                                      {res && (res.dmarcPolicy || res.hasSpf) && (
                                        <div className="wb-auth-row">
                                          {res.dmarcPolicy && (
                                            <span
                                              className={`wb-auth-pill${
                                                res.dmarcPolicy === 'p=reject'
                                                  ? ' is-strict'
                                                  : res.dmarcPolicy === 'p=quarantine'
                                                    ? ' is-warn'
                                                    : ''
                                              }`}
                                            >
                                              {res.dmarcPolicy}
                                            </span>
                                          )}
                                          {res.hasSpf && <span className="wb-auth-pill">SPF</span>}
                                        </div>
                                      )}
                                    </div>
                                  </td>

                                  <td>
                                    {res ? (
                                      <div className="wb-telemetry-cell">
                                        <span className="wb-telemetry-date">
                                          {formatHumanUtcDate(res.checkedUtc)}
                                        </span>
                                        <span className="wb-telemetry-sub">
                                          <span>{res.latencyMs} ms</span>
                                          <span className="wb-resolver-tag">
                                            {shortResolverLabel(res.resolverUsed)}
                                          </span>
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="bts-subtle">—</span>
                                    )}
                                  </td>

                                  <td style={{ textAlign: 'right' }}>
                                    {res ? (
                                      <button
                                        type="button"
                                        className={`wb-inspect-toggle${isOpen ? ' is-open' : ''}`}
                                        aria-expanded={isOpen}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleTableRowDrawer(row);
                                        }}
                                      >
                                        <span>
                                          {isOpen
                                            ? 'Hide'
                                            : `Inspect ${recordCount} ${
                                                recordCount === 1 ? 'record' : 'records'
                                              }`}
                                        </span>
                                        {isOpen ? (
                                          <ChevronUp size={14} aria-hidden="true" />
                                        ) : (
                                          <ChevronDown size={14} aria-hidden="true" />
                                        )}
                                      </button>
                                    ) : (
                                      <span className="bts-subtle">—</span>
                                    )}
                                  </td>
                                </tr>

                                {isOpen && res && (
                                  <tr className="wb-drawer-tr">
                                    <td colSpan={5}>
                                      <ForensicPacketDrawer
                                        result={res}
                                        row={row}
                                        initialTab={drawerInitialTab}
                                        highlightVendor={drawerHighlightVendor}
                                        onClose={() => setExpandedRowNum(null)}
                                        onOpenBrief={onOpenBrief}
                                      />
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Crisp Responsive Mobile Cards (<= 680px, zero horizontal clipping) */}
                    <div className="wb-mobile-list">
                      {filteredRows.map((row) => {
                        const res = row.host ? results[row.host] : undefined;
                        const isOpen = expandedRowNum === row.rowNumber;
                        const recordCount = res?.rawSignals.length ?? 0;
                        const extraPairs = Object.entries(row.extraColumns).filter(
                          ([, v]) => v.trim().length > 0
                        );

                        return (
                          <article key={`m-row-${row.rowNumber}`} className="wb-mobile-card">
                            <div className="wb-mobile-card-body">
                              <div className="wb-mobile-card-top">
                                <div style={{ minWidth: 0 }}>
                                  <div className="wb-row-host-line">
                                    <span className="wb-row-num">#{row.rowNumber}</span>
                                    <span
                                      className="bts-host-cell"
                                      style={{ wordBreak: 'break-all' }}
                                    >
                                      {row.host || row.rawDomain || '—'}
                                    </span>
                                    {row.isDuplicate && (
                                      <span className="wb-rejoin-hub-badge">
                                        Dup ×{row.duplicateCount}
                                      </span>
                                    )}
                                  </div>
                                  {extraPairs.length > 0 && (
                                    <div
                                      style={{
                                        marginTop: '4px',
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        gap: '4px 10px',
                                        fontSize: '0.75rem',
                                        color: 'var(--bts-ink-muted)',
                                      }}
                                    >
                                      {extraPairs.slice(0, 3).map(([k, v]) => (
                                        <span key={k}>
                                          {k}: {v}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <span
                                  className={statusBadgeClass(
                                    row.isInvalid ? 'Invalid' : (res?.status ?? 'Pending')
                                  )}
                                >
                                  {row.isInvalid ? 'Invalid' : (res?.status ?? 'Pending')}
                                </span>
                              </div>

                              <div>{renderVendorCluster(row, res)}</div>

                              {res && (res.dmarcPolicy || res.hasSpf) && (
                                <div className="wb-auth-row">
                                  {res.dmarcPolicy && (
                                    <span
                                      className={`wb-auth-pill${
                                        res.dmarcPolicy === 'p=reject'
                                          ? ' is-strict'
                                          : res.dmarcPolicy === 'p=quarantine'
                                            ? ' is-warn'
                                            : ''
                                      }`}
                                    >
                                      DMARC {res.dmarcPolicy}
                                    </span>
                                  )}
                                  {res.hasSpf && <span className="wb-auth-pill">SPF</span>}
                                </div>
                              )}

                              <div className="wb-mobile-card-foot">
                                {res ? (
                                  <div className="wb-telemetry-cell">
                                    <span className="wb-telemetry-date">
                                      {formatHumanUtcDate(res.checkedUtc)}
                                    </span>
                                    <span className="wb-telemetry-sub">
                                      <span>{res.latencyMs} ms</span>
                                      <span className="wb-resolver-tag">
                                        {shortResolverLabel(res.resolverUsed)}
                                      </span>
                                    </span>
                                  </div>
                                ) : (
                                  <span className="bts-subtle">—</span>
                                )}

                                {res && (
                                  <button
                                    type="button"
                                    className={`wb-inspect-toggle${isOpen ? ' is-open' : ''}`}
                                    aria-expanded={isOpen}
                                    onClick={() => toggleTableRowDrawer(row)}
                                  >
                                    <span>
                                      {isOpen
                                        ? 'Hide'
                                        : `Inspect ${recordCount} ${
                                            recordCount === 1 ? 'record' : 'records'
                                          }`}
                                    </span>
                                    {isOpen ? (
                                      <ChevronUp size={14} aria-hidden="true" />
                                    ) : (
                                      <ChevronDown size={14} aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            {isOpen && res && (
                              <ForensicPacketDrawer
                                result={res}
                                row={row}
                                initialTab={drawerInitialTab}
                                highlightVendor={drawerHighlightVendor}
                                onClose={() => setExpandedRowNum(null)}
                                onOpenBrief={onOpenBrief}
                              />
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* =================================================================
                    VIEW 2: CROSS-ACCOUNT STACK HEATMAP (Domain × Vendor Matrix)
                    ================================================================= */}
                {viewMode === 'heatmap' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {/* Live Hover Telemetry Bar (zero offscreen tooltip clipping) */}
                    <div className="wb-heatmap-inspector" aria-live="polite">
                      {hoveredCell ? (
                        hoveredCell.signal ? (
                          <>
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: '8px',
                              }}
                            >
                              <span className="bts-host-cell">{hoveredCell.host}</span>
                              <span className="bts-badge" data-cat={hoveredCell.category}>
                                <span className="bts-cat-dot" data-cat={hoveredCell.category} />
                                <span>{hoveredCell.vendor}</span>
                              </span>
                              <span className="wb-auth-pill">
                                {hoveredCell.signal.recordTypes.join(', ')}
                              </span>
                              <span
                                className={`wb-conf-badge wb-conf-${hoveredCell.signal.highestConfidence}`}
                              >
                                {confidenceLabel(hoveredCell.signal.highestConfidence)}
                              </span>
                            </div>
                            <code
                              className="bts-mono bts-truncate"
                              style={{
                                maxWidth: '460px',
                                fontSize: '0.75rem',
                                color: 'var(--bts-ink-muted)',
                              }}
                            >
                              {hoveredCell.signal.bestExcerpt}
                            </code>
                          </>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="bts-host-cell">{hoveredCell.host}</span>
                            <span className="bts-muted">
                              No public DNS signature for {hoveredCell.vendor}. Click to inspect full
                              domain records.
                            </span>
                          </div>
                        )
                      ) : (
                        <>
                          <span className="bts-muted">
                            Hover any cell for record type, confidence, and wire excerpt. Click any
                            cell or domain to open its Forensic Packet Drawer below.
                          </span>
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '8px',
                              fontSize: '0.75rem',
                              color: 'var(--bts-ink-subtle)',
                            }}
                          >
                            <span>Signal strength:</span>
                            <span className="wb-heat-swatch" data-level="1">
                              LOW
                            </span>
                            <span className="wb-heat-swatch" data-level="2">
                              MED
                            </span>
                            <span className="wb-heat-swatch" data-level="3">
                              HIGH
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {heatmapColumns.length === 0 ? (
                      <div className="bts-empty">
                        <strong style={{ color: 'var(--bts-ink-primary)' }}>
                          No vendor overlaps to plot
                        </strong>
                        <span className="bts-muted" style={{ fontSize: '0.84375rem' }}>
                          None of the visible accounts matched third-party vendor signatures under
                          the active filter.
                        </span>
                      </div>
                    ) : (
                      <div className="bts-heatmap-wrap">
                        <table className="bts-heatmap-table">
                          <thead>
                            <tr>
                              <th className="bts-heatmap-sticky">
                                Account ({filteredUniqueEntries.length})
                              </th>
                              {heatmapColumns.map((col) => (
                                <th key={col.name} scope="col">
                                  <div className="wb-heatmap-th-inner">
                                    <span className="wb-heatmap-th-cat">
                                      <span className="bts-cat-dot" data-cat={col.category} />
                                      <span>{col.name}</span>
                                    </span>
                                    <span className="wb-heatmap-th-cov">
                                      {col.coverage}/{filteredUniqueEntries.length}
                                    </span>
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {filteredUniqueEntries.map((entry) => {
                              const sigByVendor = new Map(
                                getVendorSignals(entry.result).map((s) => [s.name, s])
                              );
                              const isSelectedHost = drawerHost === entry.host;

                              return (
                                <tr key={entry.host}>
                                  <th
                                    scope="row"
                                    className="bts-heatmap-sticky"
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => openStandaloneDrawer(entry.host, 'ALL', null)}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                      }}
                                    >
                                      <span
                                        style={{
                                          color: isSelectedHost
                                            ? 'var(--bts-emerald-bright)'
                                            : 'var(--bts-ink-primary)',
                                        }}
                                      >
                                        {entry.host}
                                      </span>
                                      {entry.count > 1 && (
                                        <span className="wb-rejoin-hub-badge">×{entry.count}</span>
                                      )}
                                    </div>
                                  </th>

                                  {heatmapColumns.map((col) => {
                                    const sig = sigByVendor.get(col.name);
                                    const level = sig
                                      ? confidenceHeatLevel(sig.highestConfidence)
                                      : 0;
                                    const isCellFocused =
                                      drawerHost === entry.host &&
                                      drawerHighlightVendor === col.name;

                                    return (
                                      <td
                                        key={`${entry.host}-${col.name}`}
                                        className={`bts-heatmap-cell${
                                          isCellFocused ? ' wb-heatmap-cell-active' : ''
                                        }`}
                                        data-level={level}
                                        style={{ padding: 0 }}
                                      >
                                        <button
                                          type="button"
                                          className="wb-heatmap-btn"
                                          aria-label={
                                            sig
                                              ? `${entry.host} uses ${col.name} (${sig.recordTypes.join('/')}, ${sig.highestConfidence} confidence)`
                                              : `${entry.host}: no ${col.name} signal`
                                          }
                                          onMouseEnter={() =>
                                            setHoveredCell({
                                              host: entry.host,
                                              vendor: col.name,
                                              category: col.category,
                                              signal: sig,
                                            })
                                          }
                                          onFocus={() =>
                                            setHoveredCell({
                                              host: entry.host,
                                              vendor: col.name,
                                              category: col.category,
                                              signal: sig,
                                            })
                                          }
                                          onClick={() => {
                                            const firstType = sig?.recordTypes[0];
                                            const tab: PacketTab =
                                              firstType &&
                                              PACKET_TABS.some((t) => t.id === firstType)
                                                ? (firstType as PacketTab)
                                                : 'ALL';
                                            openStandaloneDrawer(
                                              entry.host,
                                              sig ? tab : 'ALL',
                                              sig ? col.name : null
                                            );
                                          }}
                                        >
                                          {sig ? sig.recordTypes[0].replace(' TXT', '') : '—'}
                                        </button>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Dedicated Full-Width Forensic Drawer below Heatmap */}
                    {activeStandaloneResult && (
                      <ForensicPacketDrawer
                        result={activeStandaloneResult}
                        row={activeStandaloneRow}
                        initialTab={drawerInitialTab}
                        highlightVendor={drawerHighlightVendor}
                        standalone
                        onClose={() => {
                          setDrawerHost(null);
                          setDrawerHighlightVendor(null);
                        }}
                        onOpenBrief={onOpenBrief}
                      />
                    )}
                  </div>
                )}

                {/* =================================================================
                    VIEW 3: CRM REJOIN DIFF (Input CSV -> Dedup Hub -> Enriched Output)
                    ================================================================= */}
                {viewMode === 'diff' && (
                  <div className="wb-rejoin-shell">
                    <div className="wb-rejoin-banner">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--bts-ink-primary)' }}>
                          Row-Safe CRM Rejoin Verification
                        </strong>
                        <span style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-muted)' }}>
                          Hover or click any row to trace its exact Account ID through single-pass
                          DoH deduplication back to its original row index with identical UTC check
                          timestamps.
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <span className="bts-badge">
                          <span className="bts-mono">{filteredRows.length}</span> Input Rows
                        </span>
                        <span className="bts-badge bts-badge-ok">
                          <span className="bts-mono">{diffHostOrder.length}</span> Unique Lookups
                        </span>
                        <span className="bts-badge">
                          <span className="bts-mono">{filteredRows.length}</span> Output Rows
                        </span>
                      </div>
                    </div>

                    <div className="wb-rejoin-board">
                      {/* Left Column: Input CSV Rows */}
                      <div className="wb-rejoin-col wb-rejoin-col-left">
                        <div className="wb-rejoin-col-head">
                          <span>Input CSV Rows (Original Order)</span>
                          <span className="bts-mono">{sheet.domainColumn || 'Domain'}</span>
                        </div>
                        {filteredRows.map((row) => {
                          const isLinked =
                            Boolean(activeDiffHost) && row.host === activeDiffHost;
                          const extras = Object.entries(row.extraColumns).filter(
                            ([, v]) => v.trim().length > 0
                          );
                          return (
                            <div
                              key={`diff-in-${row.rowNumber}`}
                              className={`wb-rejoin-row${isLinked ? ' is-linked' : ''}`}
                              onMouseEnter={() => row.host && setActiveDiffHost(row.host)}
                              onClick={() => {
                                if (row.host) {
                                  setActiveDiffHost(row.host);
                                  openStandaloneDrawer(row.host, 'ALL', null);
                                }
                              }}
                            >
                              <div className="wb-row-host-line">
                                <span className="wb-row-num">Row {row.rowNumber}</span>
                                <span className="bts-host-cell">
                                  {row.rawDomain || row.host}
                                </span>
                                {row.duplicateCount > 1 && (
                                  <span className="wb-rejoin-hub-badge">
                                    Dup → 1× lookup
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '4px 10px',
                                  fontSize: '0.75rem',
                                  color: 'var(--bts-ink-muted)',
                                }}
                              >
                                {extras.length > 0 ? (
                                  extras.slice(0, 3).map(([k, v]) => (
                                    <span key={k}>
                                      <span className="bts-subtle">{k}:</span> {v}
                                    </span>
                                  ))
                                ) : (
                                  <span className="bts-subtle">
                                    Manual domain entry (index preserved)
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Center Column: Illuminated Hairline SVG Dedup Connectors */}
                      <div className="wb-rejoin-bridge" aria-hidden="true">
                        <div className="wb-rejoin-col-head" style={{ justifyContent: 'center' }}>
                          <span>1× DoH Dedup</span>
                        </div>
                        <div className="wb-rejoin-svg-wrap">
                          <svg
                            viewBox={`0 0 170 ${Math.max(1, filteredRows.length) * 76}`}
                            preserveAspectRatio="none"
                            style={{ width: '100%', height: '100%', display: 'block' }}
                          >
                            {filteredRows.map((row, idx) => {
                              const rowY = idx * 76 + 38;
                              const hostIndex = row.host ? diffHostOrder.indexOf(row.host) : -1;
                              const firstOccIndex =
                                hostIndex >= 0
                                  ? filteredRows.findIndex((r) => r.host === row.host)
                                  : idx;
                              const hubY = firstOccIndex * 76 + 38;
                              const isHighlighted =
                                Boolean(activeDiffHost) && row.host === activeDiffHost;
                              const isDup = row.duplicateCount > 1;
                              const strokeColor = isHighlighted
                                ? 'var(--bts-emerald)'
                                : isDup
                                  ? 'var(--bts-cat-ai-stroke)'
                                  : 'var(--bts-border-strong)';

                              return (
                                <g key={`conn-${row.rowNumber}`}>
                                  {/* Input -> Dedup Hub */}
                                  <path
                                    d={`M 0 ${rowY} C 42 ${rowY}, 42 ${hubY}, 85 ${hubY}`}
                                    fill="none"
                                    stroke={strokeColor}
                                    strokeWidth={isHighlighted ? 2 : 1.25}
                                    strokeOpacity={isHighlighted ? 0.95 : isDup ? 0.65 : 0.45}
                                  />
                                  {/* Dedup Hub -> Output */}
                                  <path
                                    d={`M 85 ${hubY} C 128 ${hubY}, 128 ${rowY}, 170 ${rowY}`}
                                    fill="none"
                                    stroke={strokeColor}
                                    strokeWidth={isHighlighted ? 2 : 1.25}
                                    strokeOpacity={isHighlighted ? 0.95 : isDup ? 0.65 : 0.45}
                                  />
                                  {/* Hub Anchor Node (drawn once per unique host) */}
                                  {idx === firstOccIndex && (
                                    <circle
                                      cx={85}
                                      cy={hubY}
                                      r={isHighlighted ? 5.5 : 4}
                                      fill={
                                        isHighlighted
                                          ? 'var(--bts-emerald)'
                                          : 'var(--bts-bg-elevated)'
                                      }
                                      stroke={strokeColor}
                                      strokeWidth={1.5}
                                    />
                                  )}
                                  {/* Endpoint Ticks */}
                                  <circle cx={4} cy={rowY} r={2.2} fill={strokeColor} />
                                  <circle cx={166} cy={rowY} r={2.2} fill={strokeColor} />
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      </div>

                      {/* Right Column: Enriched Output Rows */}
                      <div className="wb-rejoin-col wb-rejoin-col-right">
                        <div className="wb-rejoin-col-head">
                          <span>Enriched Output Rows (Exact Parity)</span>
                          <span className="bts-mono">Row,1..{filteredRows.length}</span>
                        </div>
                        {filteredRows.map((row) => {
                          const res = row.host ? results[row.host] : undefined;
                          const isLinked =
                            Boolean(activeDiffHost) && row.host === activeDiffHost;
                          const vendors = getVendorSignals(res).filter((sig) =>
                            activeCategory === 'all' ? true : sig.category === activeCategory
                          );
                          const firstIdEntry = Object.entries(row.extraColumns).find(
                            ([, v]) => v.trim().length > 0
                          );

                          return (
                            <div
                              key={`diff-out-${row.rowNumber}`}
                              className={`wb-rejoin-row${isLinked ? ' is-linked' : ''}`}
                              onMouseEnter={() => row.host && setActiveDiffHost(row.host)}
                              onClick={() => {
                                if (row.host) {
                                  setActiveDiffHost(row.host);
                                  openStandaloneDrawer(row.host, 'ALL', null);
                                }
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div className="wb-row-host-line">
                                  <span className="wb-row-num">Row {row.rowNumber}</span>
                                  {firstIdEntry && (
                                    <span className="wb-auth-pill">{firstIdEntry[1]}</span>
                                  )}
                                  <span className="bts-host-cell">
                                    {row.host || row.rawDomain}
                                  </span>
                                </div>
                                {res && (
                                  <span className="wb-telemetry-sub">
                                    <span>{formatHumanUtcDate(res.checkedUtc)}</span>
                                    {row.duplicateCount > 1 && (
                                      <span className="wb-auth-pill is-strict">Same UTC</span>
                                    )}
                                  </span>
                                )}
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {vendors.slice(0, 4).map((sig) => (
                                    <span
                                      key={sig.name}
                                      className="bts-badge"
                                      data-cat={sig.category === 'auth' ? undefined : sig.category}
                                    >
                                      {sig.name}
                                    </span>
                                  ))}
                                  {vendors.length > 4 && (
                                    <span className="wb-other-pill">+{vendors.length - 4}</span>
                                  )}
                                  {vendors.length === 0 && (
                                    <span className="bts-subtle" style={{ fontSize: '0.75rem' }}>
                                      {row.isInvalid ? 'Invalid row preserved' : 'No signal'}
                                    </span>
                                  )}
                                </div>

                                {res && (
                                  <button
                                    type="button"
                                    className="wb-inspect-toggle"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openStandaloneDrawer(row.host, 'ALL', null);
                                    }}
                                  >
                                    <span>Inspect</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Dedicated Full-Width Forensic Drawer below Rejoin Diff */}
                    {activeStandaloneResult && (
                      <ForensicPacketDrawer
                        result={activeStandaloneResult}
                        row={activeStandaloneRow}
                        initialTab={drawerInitialTab}
                        highlightVendor={drawerHighlightVendor}
                        standalone
                        onClose={() => {
                          setDrawerHost(null);
                          setDrawerHighlightVendor(null);
                        }}
                        onOpenBrief={onOpenBrief}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default IntelligenceWorkbench;
