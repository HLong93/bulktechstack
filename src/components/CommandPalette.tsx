import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Braces,
  Crosshair,
  Download,
  FileImage,
  GitCompareArrows,
  Globe,
  Layers,
  Link2,
  MessageSquareCode,
  Moon,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Category, DomainScanResult, IcpPlaybook, ThemeMode, ViewMode } from '../engine/types';
import { getDetectedVendors, isValidDomain, normalizeDomain } from '../engine/domainSignals';
import {
  CATEGORY_META,
  EMAIL_AUTH_POLICIES,
  TOTAL_VENDOR_COUNT,
  VENDOR_CATALOG,
} from '../engine/vendorCatalog';
import { BUILTIN_ICP_PLAYBOOKS } from '../engine/icpPlaybooks';
import { buildClayJsonPayload, buildZeroHallucinationPrompt } from '../engine/aiBridge';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  results: DomainScanResult[];
  theme: ThemeMode;
  audioEnabled?: boolean;
  activeViewMode?: ViewMode;
  activeHost?: string | null;
  activePlaybook?: IcpPlaybook | null;
  activePlaybookId?: string | null;
  onSelectPlaybook?: (playbookId: string | null) => void;
  deepSubdomains?: boolean;
  deepSubdomainScan?: boolean;
  onToggleDeepSubdomains?: () => void;
  onToggleDeepSubdomainScan?: (enabled: boolean) => void;
  onCopyShareUrl?: () => void;
  onCopyClayJson?: () => void;
  onCopyLlmPrompt?: () => void;
  watchlistCount?: number;
  onProbeDomain: (domain: string) => void;
  onSelectAccount: (host: string) => void;
  onSelectVendor: (vendorName: string) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  onToggleTheme: () => void;
  onToggleAudio?: () => void;
  onExportCsv?: () => void;
  onOpenBriefModal?: () => void;
  onLiveRescan?: () => void;
  onNavigate?: (path: string) => void;
}

type CommandGroup =
  | 'Probe'
  | 'Accounts'
  | 'Playbooks'
  | 'Workbench Modes'
  | 'Vendors & Auth'
  | 'Actions';

interface CommandItem {
  id: string;
  group: CommandGroup;
  title: string;
  subtitle: string;
  keywords: string;
  category?: Category;
  badge?: string;
  shortcut?: string;
  run: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

const GROUP_ORDER: readonly CommandGroup[] = [
  'Probe',
  'Accounts',
  'Playbooks',
  'Workbench Modes',
  'Vendors & Auth',
  'Actions',
];

const PLAYBOOK_CMD_TITLES: Record<string, string> = {
  'ai-governance-devsecops': 'Sell alongside: AI Governance',
  'legacy-support-crm-ripout': 'Sell against: Legacy Support/CRM',
  'email-security-dmarc-hardening': 'Sell against: Email Security / DMARC',
  'enterprise-zerotrust-expansion': 'Sell alongside: Enterprise Zero-Trust',
};

function fuzzyScore(haystack: string, needle: string): number {
  const q = needle.trim().toLowerCase();
  if (!q) return 1;
  const h = haystack.toLowerCase();
  if (h === q) return 1000;
  if (h.startsWith(q)) return 700;
  const idx = h.indexOf(q);
  if (idx >= 0) return 500 - Math.min(idx, 200);

  // Ordered subsequence match
  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let hi = 0; hi < h.length && qi < q.length; hi++) {
    if (h[hi] === q[qi]) {
      qi += 1;
      streak += 1;
      score += 12 + streak * 4;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

export function CommandPalette({
  open,
  onClose,
  results,
  theme,
  audioEnabled = false,
  activeViewMode,
  activeHost = null,
  activePlaybook = null,
  activePlaybookId,
  onSelectPlaybook,
  deepSubdomains,
  deepSubdomainScan,
  onToggleDeepSubdomains,
  onToggleDeepSubdomainScan,
  onCopyShareUrl,
  onCopyClayJson,
  onCopyLlmPrompt,
  watchlistCount,
  onProbeDomain,
  onSelectAccount,
  onSelectVendor,
  onSelectViewMode,
  onToggleTheme,
  onToggleAudio,
  onExportCsv,
  onOpenBriefModal,
  onLiveRescan,
  onNavigate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const priorFocusRef = useRef<HTMLElement | null>(null);

  const closeAndRestore = useCallback(
    (restoreFocus: boolean) => {
      onClose();
      if (restoreFocus && priorFocusRef.current) {
        const el = priorFocusRef.current;
        window.requestAnimationFrame(() => {
          if (document.contains(el)) el.focus();
        });
      }
    },
    [onClose]
  );

  // Capture focus before open, focus input on open, lock scroll, trap Tab
  useEffect(() => {
    if (!open) return;
    priorFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActiveIndex(0);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAndRestore(true);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialogRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeAndRestore]);

  // Count how many currently scanned accounts match each vendor
  const vendorHits = useMemo(() => {
    const counts = new Map<string, number>();
    for (const res of results) {
      for (const sig of getDetectedVendors(res)) {
        counts.set(sig.name, (counts.get(sig.name) ?? 0) + 1);
      }
      if (res.hasSpf) counts.set('SPF', (counts.get('SPF') ?? 0) + 1);
      if (res.dmarcPolicy) counts.set('DMARC', (counts.get('DMARC') ?? 0) + 1);
    }
    return counts;
  }, [results]);

  const effectivePlaybookId = activePlaybookId ?? activePlaybook?.id ?? null;
  const effectivePlaybook = useMemo<IcpPlaybook | null>(() => {
    if (activePlaybook) return activePlaybook;
    if (effectivePlaybookId) {
      return BUILTIN_ICP_PLAYBOOKS.find((p) => p.id === effectivePlaybookId) ?? null;
    }
    return null;
  }, [activePlaybook, effectivePlaybookId]);

  const isDeepEnabled =
    deepSubdomains !== undefined
      ? deepSubdomains
      : deepSubdomainScan !== undefined
        ? deepSubdomainScan
        : false;

  const primaryAccount = useMemo<DomainScanResult | null>(() => {
    if (activeHost) {
      const hit = results.find((r) => (r.normalizedHost || r.host) === activeHost);
      if (hit) return hit;
    }
    return results[0] ?? null;
  }, [activeHost, results]);

  const copyFallbackText = useCallback((text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {
        // ignore clipboard denial
      });
    }
  }, []);

  const items = useMemo(() => {
    const trimmed = query.trim();
    const list: Array<{ item: CommandItem; score: number }> = [];

    // 1. Live single-domain probe whenever user types a valid domain/URL/email
    if (trimmed.length >= 3) {
      const normalized = normalizeDomain(trimmed);
      if (isValidDomain(normalized)) {
        list.push({
          score: 5000,
          item: {
            id: `probe:${normalized}`,
            group: 'Probe',
            title: `Probe live DNS for ${normalized}`,
            subtitle: 'Run browser-local DoH scan and inspect records immediately',
            keywords: normalized,
            badge: 'Live DoH',
            shortcut: 'Enter',
            run: () => {
              closeAndRestore(false);
              onProbeDomain(normalized);
            },
          },
        });
      }
    }

    // 2. Scanned accounts
    for (const res of results) {
      const host = res.normalizedHost || res.host;
      const vendors = getDetectedVendors(res);
      const hay = `${host} ${res.status} ${res.dmarcPolicy ?? ''} ${vendors
        .map((v) => v.name)
        .join(' ')}`;
      const score = trimmed ? fuzzyScore(hay, trimmed) : 320;
      if (score > 0) {
        list.push({
          score: score + 220,
          item: {
            id: `acc:${host}`,
            group: 'Accounts',
            title: host,
            subtitle: `${res.status} · ${vendors.length} vendors · ${res.dmarcPolicy ?? 'No DMARC'}`,
            keywords: hay,
            badge: res.status,
            run: () => {
              closeAndRestore(false);
              onSelectAccount(host);
            },
          },
        });
      }
    }

    // 3. ICP Playbook quick-switch (4 built-in RevOps playbooks)
    if (onSelectPlaybook) {
      for (const pb of BUILTIN_ICP_PLAYBOOKS) {
        const title = PLAYBOOK_CMD_TITLES[pb.id] ?? pb.name;
        const hay = `${title} ${pb.name} ${pb.description} ${pb.mode} ${pb.targetVendors.join(' ')} icp playbook`;
        const score = trimmed ? fuzzyScore(hay, trimmed) : 230;
        if (score > 0) {
          list.push({
            score: score + 150,
            item: {
              id: `pb:${pb.id}`,
              group: 'Playbooks',
              title,
              subtitle: pb.description,
              keywords: hay,
              badge: effectivePlaybookId === pb.id ? 'Active' : pb.mode === 'sell-against' ? 'Sell against' : 'Sell alongside',
              run: () => {
                closeAndRestore(false);
                onSelectPlaybook(pb.id);
              },
            },
          });
        }
      }
    }

    // 4. Workbench modes (1-5)
    const modeEntries: Array<{ mode: ViewMode; key: string; title: string; subtitle: string; badge?: string }> = [
      { mode: 'table', key: '1', title: 'Ledger Table', subtitle: 'Full-bleed account stack ledger, ICP fit & spend floor' },
      { mode: 'heatmap', key: '2', title: 'Confidence Matrix', subtitle: 'Geometric cross-account vendor matrix' },
      { mode: 'compare', key: '3', title: 'Compare A vs B', subtitle: 'Side-by-side competitive stack diff' },
      { mode: 'diff', key: '4', title: 'CSV Rejoin Diff', subtitle: 'Verify Account ID and duplicate row preservation' },
      {
        mode: 'watchlist',
        key: '5',
        title: 'Open Watchlist',
        subtitle:
          typeof watchlistCount === 'number' && watchlistCount > 0
            ? `${watchlistCount} tracked accounts with 2-absence anti-flake drift timeline`
            : 'Track accounts for verified DNS stack drift and auth shifts',
        badge: typeof watchlistCount === 'number' && watchlistCount > 0 ? `${watchlistCount} tracked` : undefined,
      },
    ];
    for (const m of modeEntries) {
      const hay = `${m.title} ${m.subtitle} workbench mode ${m.key} watchlist drift`;
      const score = trimmed ? fuzzyScore(hay, trimmed) : 260;
      if (score > 0) {
        list.push({
          score: score + 140,
          item: {
            id: `mode:${m.mode}`,
            group: 'Workbench Modes',
            title: m.title,
            subtitle: m.subtitle,
            keywords: hay,
            badge: activeViewMode === m.mode ? 'Active' : m.badge,
            shortcut: m.key,
            run: () => {
              closeAndRestore(false);
              onSelectViewMode(m.mode);
            },
          },
        });
      }
    }

    // 5. All 134 vendors + 2 email auth policies
    const maxVendorsWhenEmpty = 10;
    const vendorMatches: Array<{ item: CommandItem; score: number }> = [];
    for (const v of VENDOR_CATALOG) {
      const hits = vendorHits.get(v.name) ?? 0;
      const hay = `${v.name} ${v.aliases} ${v.buyerPersona} ${CATEGORY_META[v.category].label} ${v.signatureExample}`;
      const score = trimmed ? fuzzyScore(hay, trimmed) : hits > 0 ? 200 + hits * 15 : 80;
      if (score > 0) {
        vendorMatches.push({
          score: score + (hits > 0 ? 90 : 0),
          item: {
            id: `ven:${v.name}`,
            group: 'Vendors & Auth',
            title: v.name,
            subtitle: `${CATEGORY_META[v.category].shortLabel} · ${v.recordTypes.join('/')} · ${v.buyerPersona}`,
            keywords: hay,
            category: v.category,
            badge: hits > 0 ? `${hits}/${Math.max(1, results.length)} matched` : v.confidenceTypical.toUpperCase(),
            run: () => {
              closeAndRestore(false);
              onSelectVendor(v.name);
            },
          },
        });
      }
    }

    for (const policy of EMAIL_AUTH_POLICIES) {
      const hits = vendorHits.get(policy.name) ?? 0;
      const hay = `${policy.name} ${policy.recordTypes.join(' ')} ${policy.description} ${policy.buyerPersona} email auth`;
      const score = trimmed ? fuzzyScore(hay, trimmed) : 170;
      if (score > 0) {
        vendorMatches.push({
          score: score + 60,
          item: {
            id: `pol:${policy.id}`,
            group: 'Vendors & Auth',
            title: `${policy.name} Email Auth Policy`,
            subtitle: `${policy.recordTypes.join('/')} · ${policy.buyerPersona}`,
            keywords: hay,
            badge: hits > 0 ? `${hits}/${Math.max(1, results.length)} present` : 'Policy',
            run: () => {
              closeAndRestore(false);
              onSelectVendor(policy.name);
            },
          },
        });
      }
    }

    vendorMatches.sort((a, b) => b.score - a.score);
    const slicedVendors = trimmed ? vendorMatches.slice(0, 18) : vendorMatches.slice(0, maxVendorsWhenEmpty);
    list.push(...slicedVendors);

    // 6. Actions & Route Jumps
    const hasDeepToggle = Boolean(onToggleDeepSubdomains || onToggleDeepSubdomainScan);
    const actions: CommandItem[] = [
      ...(onLiveRescan
        ? [
            {
              id: 'act:rescan',
              group: 'Actions' as const,
              title: 'Live Re-Scan Active Batch',
              subtitle: 'Query live public DoH resolvers for all active domains',
              keywords: 'rescan refresh live doh scan batch',
              shortcut: 'R',
              run: () => {
                closeAndRestore(false);
                onLiveRescan();
              },
            },
          ]
        : []),
      ...(hasDeepToggle
        ? [
            {
              id: 'act:deep',
              group: 'Actions' as const,
              title: 'Toggle Deep Subdomain Probe',
              subtitle: isDeepEnabled
                ? 'Currently enabled: help., status., docs., careers. (+4 DoH lookups/host)'
                : 'Enable CNAME probes on help., status., docs., and careers.',
              keywords: 'deep subdomain probe help status docs careers cname doh',
              badge: isDeepEnabled ? 'On' : 'Off',
              run: () => {
                if (onToggleDeepSubdomains) {
                  onToggleDeepSubdomains();
                } else if (onToggleDeepSubdomainScan) {
                  onToggleDeepSubdomainScan(!isDeepEnabled);
                }
                closeAndRestore(true);
              },
            },
          ]
        : []),
      ...(onCopyShareUrl || results.length > 0
        ? [
            {
              id: 'act:share-url',
              group: 'Actions' as const,
              title: 'Copy Share Scan URL',
              subtitle: 'Copy shareable ?scan= link for current domains and deep probe setting',
              keywords: 'copy share scan url link permalink',
              run: () => {
                if (onCopyShareUrl) {
                  onCopyShareUrl();
                } else if (typeof window !== 'undefined' && results.length > 0) {
                  const hosts = results
                    .map((r) => r.normalizedHost || r.host)
                    .filter(Boolean)
                    .slice(0, 10);
                  const url = new URL(`${window.location.origin}/`);
                  url.searchParams.set('scan', hosts.join(','));
                  if (isDeepEnabled) url.searchParams.set('deep', '1');
                  if (effectivePlaybookId) url.searchParams.set('playbook', effectivePlaybookId);
                  copyFallbackText(url.toString());
                }
                closeAndRestore(true);
              },
            },
          ]
        : []),
      ...(onCopyClayJson || results.length > 0
        ? [
            {
              id: 'act:clay-json',
              group: 'Actions' as const,
              title: 'Copy Clay JSON',
              subtitle: primaryAccount
                ? `Copy structured Clay webhook JSON for ${results.length > 1 ? `${results.length} accounts` : primaryAccount.normalizedHost || primaryAccount.host}`
                : 'Copy structured Clay enrichment JSON',
              keywords: 'copy clay json webhook api enrichment export',
              run: () => {
                if (onCopyClayJson) {
                  onCopyClayJson();
                } else if (results.length > 0) {
                  const payload =
                    results.length === 1 && primaryAccount
                      ? buildClayJsonPayload(primaryAccount, { playbook: effectivePlaybook })
                      : buildClayJsonPayload(results, { playbook: effectivePlaybook });
                  copyFallbackText(payload);
                }
                closeAndRestore(true);
              },
            },
          ]
        : []),
      ...(onCopyLlmPrompt || primaryAccount
        ? [
            {
              id: 'act:llm-prompt',
              group: 'Actions' as const,
              title: 'Copy Claude / ChatGPT Prompt',
              subtitle: primaryAccount
                ? `Copy zero-hallucination DNS outreach prompt grounded in ${primaryAccount.normalizedHost || primaryAccount.host}`
                : 'Copy zero-hallucination LLM outreach prompt',
              keywords: 'copy claude chatgpt llm prompt ai bridge outreach',
              run: () => {
                if (onCopyLlmPrompt) {
                  onCopyLlmPrompt();
                } else if (primaryAccount) {
                  const built = buildZeroHallucinationPrompt(primaryAccount, {
                    persona: 'engineering',
                    channel: 'cold-email',
                    playbook: effectivePlaybook,
                    provider: 'claude',
                  });
                  copyFallbackText(built.promptText);
                }
                closeAndRestore(true);
              },
            },
          ]
        : []),
      {
        id: 'act:theme',
        group: 'Actions',
        title: theme === 'obsidian' ? 'Switch to Archival Drafting Lab (Daylight)' : 'Switch to Carbon Observatory (Dark)',
        subtitle: 'Toggle light / dark instrumentation theme',
        keywords: 'theme dark light obsidian daylight carbon drafting mode',
        shortcut: 'T',
        run: () => {
          onToggleTheme();
          closeAndRestore(true);
        },
      },
      ...(onExportCsv
        ? [
            {
              id: 'act:csv',
              group: 'Actions' as const,
              title: 'Download Enriched CSV',
              subtitle: 'Export UTF-8 BOM CSV with preserved Account IDs and DNS signals',
              keywords: 'export download csv spreadsheet bom',
              shortcut: 'E',
              run: () => {
                closeAndRestore(true);
                onExportCsv();
              },
            },
          ]
        : []),
      ...(onOpenBriefModal
        ? [
            {
              id: 'act:brief',
              group: 'Actions' as const,
              title: 'Export Intelligence Plate PNG',
              subtitle: 'Open 16:9 QBR slide and 9:16 share card exporter',
              keywords: 'export brief png slide image plate qbr clipboard',
              shortcut: 'B',
              run: () => {
                closeAndRestore(false);
                onOpenBriefModal();
              },
            },
          ]
        : []),
      ...(onToggleAudio
        ? [
            {
              id: 'act:audio',
              group: 'Actions' as const,
              title: audioEnabled ? 'Mute Audio Telemetry' : 'Enable Subtle Audio Telemetry',
              subtitle: 'Toggle Web Audio DoH lock and completion cues',
              keywords: 'audio sound mute telemetry tone',
              run: () => {
                onToggleAudio();
                closeAndRestore(true);
              },
            },
          ]
        : []),
      ...(onNavigate
        ? [
            {
              id: 'nav:compare',
              group: 'Actions' as const,
              title: 'Open Compare Arena (/compare/)',
              subtitle: 'DNS truth vs BuiltWith, Wappalyzer, and RunsOnWhat plus ROI calculator',
              keywords: 'navigate compare arena builtwith wappalyzer runsonwhat alternative roi',
              run: () => {
                closeAndRestore(false);
                onNavigate('/compare/');
              },
            },
            {
              id: 'nav:csv',
              group: 'Actions' as const,
              title: 'Open CSV Studio',
              subtitle: 'Batch CRM file column mapping and duplicate-row preservation',
              keywords: 'navigate csv studio upload crm',
              run: () => {
                closeAndRestore(false);
                onNavigate('/csv-tech-stack-checker/');
              },
            },
            {
              id: 'nav:signals',
              group: 'Actions' as const,
              title: `Jump to ${TOTAL_VENDOR_COUNT}+2 Signals Atlas`,
              subtitle: `Inspect all ${TOTAL_VENDOR_COUNT} vendor DNS fingerprints and packet anatomy`,
              keywords: 'navigate 134 signals atlas vendors catalog',
              run: () => {
                closeAndRestore(false);
                onNavigate('/#signals');
              },
            },
            {
              id: 'nav:pricing',
              group: 'Actions' as const,
              title: 'Open Pricing Ledger',
              subtitle: 'Browser-local Free tier and upcoming territory plans',
              keywords: 'navigate pricing plans tariff',
              run: () => {
                closeAndRestore(false);
                onNavigate('/pricing/');
              },
            },
            {
              id: 'nav:methodology',
              group: 'Actions' as const,
              title: 'Open Methodology Monograph',
              subtitle: 'RFC 8484 DoH pipeline, RFC 7208 SPF rubric, and honest blind spots',
              keywords: 'navigate methodology about docs doh confidence spf',
              run: () => {
                closeAndRestore(false);
                onNavigate('/methodology/');
              },
            },
          ]
        : []),
    ];

    for (const act of actions) {
      const hay = `${act.title} ${act.subtitle} ${act.keywords}`;
      const score = trimmed ? fuzzyScore(hay, trimmed) : 140;
      if (score > 0) {
        list.push({ score, item: act });
      }
    }

    // Group in canonical order while preserving score order within each group
    const grouped: CommandItem[] = [];
    for (const grp of GROUP_ORDER) {
      const grpItems = list
        .filter((entry) => entry.item.group === grp)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);
      grouped.push(...grpItems);
    }
    return grouped;
  }, [
    query,
    results,
    vendorHits,
    activeViewMode,
    effectivePlaybookId,
    effectivePlaybook,
    isDeepEnabled,
    primaryAccount,
    watchlistCount,
    theme,
    audioEnabled,
    closeAndRestore,
    copyFallbackText,
    onProbeDomain,
    onSelectAccount,
    onSelectVendor,
    onSelectViewMode,
    onSelectPlaybook,
    onToggleDeepSubdomains,
    onToggleDeepSubdomainScan,
    onCopyShareUrl,
    onCopyClayJson,
    onCopyLlmPrompt,
    onToggleTheme,
    onToggleAudio,
    onExportCsv,
    onOpenBriefModal,
    onLiveRescan,
    onNavigate,
  ]);

  // Keep activeIndex in bounds as query changes
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = itemRefs.current[activeIndex];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  if (!open) return null;

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (items.length === 0) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % items.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(items.length - 1);
        break;
      case 'Enter': {
        event.preventDefault();
        const chosen = items[activeIndex] ?? items[0];
        chosen?.run();
        break;
      }
      default:
        break;
    }
  };

  const renderIcon = (item: CommandItem) => {
    if (item.group === 'Probe') return <Zap size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.group === 'Accounts') return <Globe size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.group === 'Playbooks') return <Crosshair size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.group === 'Workbench Modes') {
      if (item.id === 'mode:watchlist') {
        return <Bookmark size={15} style={{ color: 'var(--bts-cat-crm-fg)', flexShrink: 0 }} aria-hidden="true" />;
      }
      return <Layers size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    }
    if (item.group === 'Vendors & Auth') {
      if (item.category) {
        return <span className="bts-cat-dot" data-cat={item.category} aria-hidden="true" />;
      }
      return <ShieldCheck size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    }
    if (item.id === 'act:rescan') return <RefreshCw size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:deep') return <Radar size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:share-url') return <Link2 size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:clay-json') return <Braces size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:llm-prompt') return <MessageSquareCode size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'nav:compare') return <GitCompareArrows size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:theme') {
      return theme === 'obsidian'
        ? <Sun size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />
        : <Moon size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    }
    if (item.id === 'act:csv') return <Download size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:brief') return <FileImage size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    if (item.id === 'act:audio') {
      return audioEnabled
        ? <VolumeX size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />
        : <Volume2 size={15} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
    }
    return <Search size={14} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />;
  };

  let lastGroup: CommandGroup | null = null;

  return (
    <div
      className="cmd-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAndRestore(true);
      }}
    >
      <div
        ref={dialogRef}
        className="cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="cmd-input-row">
          <Search size={16} style={{ color: 'var(--bts-ink-muted)', flexShrink: 0 }} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={`Probe a domain, or search ${TOTAL_VENDOR_COUNT} vendors, playbooks, actions...`}
            aria-label="Search commands, vendors, accounts, or type a domain to probe"
            aria-autocomplete="list"
            aria-controls="bts-cmd-listbox"
            aria-activedescendant={items[activeIndex] ? `cmd-opt-${activeIndex}` : undefined}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd className="bts-kbd">Esc</kbd>
        </div>

        <div id="bts-cmd-listbox" className="cmd-list" role="listbox" aria-label="Command results">
          {items.length === 0 ? (
            <div className="cmd-empty">
              No matching vendors, accounts, or actions. Enter any valid domain (such as{' '}
              <span className="bts-mono">datadoghq.com</span>) to probe live DNS.
            </div>
          ) : (
            items.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              const isActive = idx === activeIndex;
              return (
                <div key={item.id}>
                  {showGroup && <div className="cmd-group-label">{item.group}</div>}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    id={`cmd-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={`cmd-item${isActive ? ' is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => item.run()}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '10px',
                        minWidth: 0,
                        flex: '1 1 auto',
                      }}
                    >
                      {renderIcon(item)}
                      <span style={{ minWidth: 0 }}>
                        <span className="bts-truncate" style={{ display: 'block', fontWeight: 500 }}>
                          {item.title}
                        </span>
                        <small className="bts-truncate">{item.subtitle}</small>
                      </span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {item.badge && (
                        <span
                          className={`bts-badge${item.group === 'Probe' ? ' bts-badge-signal' : ''}`}
                          data-cat={item.category}
                        >
                          {item.badge}
                        </span>
                      )}
                      {item.shortcut && <kbd className="bts-kbd">{item.shortcut}</kbd>}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="cmd-footer">
          <span>
            <kbd className="bts-kbd">↑</kbd> <kbd className="bts-kbd">↓</kbd> Navigate ·{' '}
            <kbd className="bts-kbd">Enter</kbd> Run
          </span>
          <span>{TOTAL_VENDOR_COUNT} Vendors + SPF &amp; DMARC · Browser-Local DoH</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
