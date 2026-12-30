import {AccountNav} from './AccountNav'
import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Moon, Play, Search, Sun, Volume2, VolumeX, X } from 'lucide-react';
import type { ThemeMode } from '../engine/types';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface TopBarProps {
  /** Current normalized SPA pathname (e.g. '/', '/csv-tech-stack-checker/', '/pricing/', '/about/'). */
  currentPath: string;
  /** SPA navigation handler supporting both route paths and '/#signals'. */
  onNavigate: (path: string) => void;
  /** Active visual theme ('obsidian' | 'daylight'). */
  theme: ThemeMode;
  /** Toggles between 'obsidian' and 'daylight' themes. */
  onToggleTheme: () => void;
  /** Whether subtle Web Audio telemetry cues are enabled (muted by default). */
  audioEnabled: boolean;
  /** Toggles Web Audio telemetry cues on/off. */
  onToggleAudio: () => void;
  /** Launches the 5-Account Sweep preset scan immediately. */
  onRunQuickScan: () => void;
  /** Opens the ⌘K Command Palette modal. */
  onOpenCommandPalette?: () => void;
  /** Optional busy scan state reflected in the live DoH resolver pill. */
  isScanning?: boolean;
  /** Optional custom resolver status text (defaults to 'dns.google · DoH'). */
  resolverLabel?: string;
  /** Optional status tone for the live resolver dot. */
  resolverStatus?: 'ok' | 'warn' | 'err' | 'neutral';
}

interface NavItem {
  label: string;
  href: string;
  matchPaths: readonly string[];
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Observatory', href: '/', matchPaths: ['/', ''] },
  {
    label: 'CSV Studio',
    href: '/csv-tech-stack-checker/',
    matchPaths: ['/csv-tech-stack-checker', '/csv-tech-stack-checker/', '/csv-studio', '/csv-studio/'],
  },
  {
    label: `${TOTAL_VENDOR_COUNT} Signals`,
    href: '/#signals',
    matchPaths: ['/#signals', '#signals', '/vendors', '/vendors/'],
  },
  {
    label: 'Compare',
    href: '/compare/',
    matchPaths: [
      '/compare',
      '/compare/',
      '/alternatives',
      '/alternatives/',
      '/builtwith-alternative',
      '/builtwith-alternative/',
      '/vs-builtwith',
      '/vs-builtwith/',
      '/wappalyzer-alternative',
      '/wappalyzer-alternative/',
      '/vs-wappalyzer',
      '/vs-wappalyzer/',
      '/vs-runsonwhat',
      '/vs-runsonwhat/',
      '/runsonwhat-alternative',
      '/runsonwhat-alternative/',
    ],
  },
  { label: 'Pricing', href: '/pricing/', matchPaths: ['/pricing', '/pricing/'] },
  {
    label: 'Methodology',
    href: '/methodology/',
    matchPaths: ['/methodology', '/methodology/'],
  },
];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function normalizePath(path: string): string {
  if (!path) return '/';
  if (path.includes('#')) return path;
  const trimmed = path.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function useCompactViewport(maxWidth: number): boolean {
  const [compact, setCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(`(max-width: ${maxWidth}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const update = () => setCompact(mql.matches);
    update();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    mql.addListener(update);
    return () => mql.removeListener(update);
  }, [maxWidth]);

  return compact;
}

/** Machined Carbon / Oscilloscope Cyan reticle emblem matching public/favicon.svg (zero glow filters). */
function ReticleEmblem() {
  return (
    <svg
      className="bts-brand-mark"
      viewBox="0 0 64 64"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="62" height="62" rx="8" fill="#090A0C" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="7.5"
        stroke="#F3F2EE"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      <path
        d="M7 13V7H13M51 7H57V13M57 51V57H51M13 57H7V51"
        stroke="#F3F2EE"
        strokeOpacity="0.42"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <line x1="32" y1="8" x2="32" y2="56" stroke="#F3F2EE" strokeOpacity="0.14" strokeWidth="1" />
      <line x1="8" y1="32" x2="56" y2="32" stroke="#F3F2EE" strokeOpacity="0.14" strokeWidth="1" />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#F3F2EE"
        strokeOpacity="0.24"
        strokeWidth="1"
        strokeDasharray="2.5 3.5"
      />
      <circle cx="32" cy="32" r="14.5" stroke="#2EC4D6" strokeWidth="2" />
      <circle cx="32" cy="32" r="8" stroke="#F3F2EE" strokeOpacity="0.28" strokeWidth="1" />
      <line x1="32" y1="32" x2="43.5" y2="20.5" stroke="#2EC4D6" strokeOpacity="0.85" strokeWidth="1.4" />
      <line x1="32" y1="32" x2="17.5" y2="46.5" stroke="#5AA9FF" strokeOpacity="0.65" strokeWidth="1.2" />
      <circle cx="17.5" cy="46.5" r="4.5" fill="#090A0C" />
      <circle cx="17.5" cy="46.5" r="2.8" fill="#5AA9FF" />
      <circle cx="43.5" cy="20.5" r="4.5" fill="#090A0C" />
      <circle cx="43.5" cy="20.5" r="2.8" fill="#B095FF" />
      <circle cx="45.8" cy="36.6" r="3.6" fill="#090A0C" />
      <circle cx="45.8" cy="36.6" r="2.1" fill="#E5A93C" />
      <circle cx="32" cy="32" r="4.8" fill="#090A0C" stroke="#2EC4D6" strokeWidth="1" />
      <path d="M32 28.4V35.6M28.4 32H35.6" stroke="#F3F2EE" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function TopBar({
  currentPath,
  onNavigate,
  theme,
  onToggleTheme,
  audioEnabled,
  onToggleAudio,
  onRunQuickScan,
  onOpenCommandPalette,
  isScanning = false,
  resolverLabel = 'DoH Live',
  resolverStatus,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isCompactHeader = useCompactViewport(1370);
  const isTightNav = useCompactViewport(960);
  const isMobileViewport = useCompactViewport(1080);

  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);

  const normalizedCurrent = normalizePath(currentPath);

  const closeDrawer = useCallback((restoreFocus: boolean) => {
    setMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        toggleBtnRef.current?.focus();
      });
    }
  }, []);

  // Close mobile drawer when route changes or viewport widens past 1080px
  useEffect(() => {
    setMenuOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!isMobileViewport && menuOpen) {
      setMenuOpen(false);
    }
  }, [isMobileViewport, menuOpen]);

  // Focus trap, Escape dismissal, and scroll lock for mobile drawer
  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      drawerCloseRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer(true);
        return;
      }
      if (event.key === 'Tab' && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !drawerRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !drawerRef.current.contains(active)) {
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
  }, [menuOpen, closeDrawer]);

  const handleLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    setMenuOpen(false);
    onNavigate(href);
  };

  const isItemActive = (item: NavItem) => {
    if (item.href === '/#signals') {
      return (
        currentPath === '/#signals' ||
        currentPath === '#signals' ||
        normalizedCurrent === '/vendors'
      );
    }
    return item.matchPaths.some((p) => normalizePath(p) === normalizedCurrent);
  };

  const dotToneClass = isScanning
    ? 'is-warn'
    : resolverStatus === 'err'
      ? 'is-err'
      : resolverStatus === 'warn'
        ? 'is-warn'
        : resolverStatus === 'neutral'
          ? 'is-neutral'
          : 'is-ok';

  return (
    <>
      <header className="bts-header">
        <div className="bts-container-wide bts-header-inner">
          <a
            href="/"
            id="site-home"
            className="bts-brand"
            onClick={(e) => handleLinkClick(e, '/')}
            aria-label="BulkTechStack Observatory Home"
          >
            <ReticleEmblem />
            <span className="bts-brand-name">BulkTechStack</span>
          </a>

          <nav className="bts-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = isItemActive(item);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`bts-nav-link${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    whiteSpace: 'nowrap',
                    paddingInline: isTightNav ? '8px' : undefined,
                  }}
                  onClick={(e) => handleLinkClick(e, item.href)}
                >
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="bts-header-actions">
            {onOpenCommandPalette && (
              <button
                type="button"
                className={
                  isMobileViewport
                    ? 'bts-btn bts-btn-ghost bts-btn-icon bts-cmd-trigger'
                    : 'bts-cmd-trigger'
                }
                onClick={onOpenCommandPalette}
                aria-label="Open command palette"
                title="Command Palette (⌘K or Ctrl+K)"
              >
                <Search size={isMobileViewport ? 15 : 13} aria-hidden="true" />
                {!isCompactHeader && <span>Jump</span>}
                {!isMobileViewport && !isTightNav && <kbd className="bts-kbd">⌘K</kbd>}
              </button>
            )}

            <div
              className="bts-resolver-pill"
              title="Direct browser-local DNS-over-HTTPS via dns.google with cloudflare-dns.com failover"
            >
              <span className={`bts-status-dot ${dotToneClass}`} aria-hidden="true" />
              <span>{isScanning ? 'Scanning' : resolverLabel}</span>
            </div>

            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-icon bts-audio-toggle"
              onClick={onToggleAudio}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? 'Mute DNS audio telemetry' : 'Enable subtle DNS audio telemetry'}
              title={audioEnabled ? 'Audio telemetry on (click to mute)' : 'Audio telemetry muted (click to enable)'}
            >
              {audioEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-icon"
              onClick={onToggleTheme}
              aria-label={
                theme === 'obsidian'
                  ? 'Switch to Archival Drafting Lab daylight theme'
                  : 'Switch to Carbon Observatory dark theme'
              }
              title={
                theme === 'obsidian'
                  ? 'Switch to Daylight theme (T)'
                  : 'Switch to Carbon dark theme (T)'
              }
            >
              {theme === 'obsidian' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
            </button>

            {!isCompactHeader && (
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={onRunQuickScan}
                disabled={isScanning}
              >
                <Play size={12} aria-hidden="true" />
                <span>5-Account Sweep</span>
              </button>
            )}

            <AccountNav />
            <button
              ref={toggleBtnRef}
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-icon bts-mobile-toggle"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="bts-mobile-drawer"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          className="bts-drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer(true);
          }}
        >
          <div
            ref={drawerRef}
            id="bts-mobile-drawer"
            className="bts-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
          >
            <div className="bts-mobile-drawer-head">
              <span className="bts-brand">
                <ReticleEmblem />
                <span className="bts-brand-name">BulkTechStack</span>
              </span>
              <button
                ref={drawerCloseRef}
                type="button"
                className="bts-btn bts-btn-ghost bts-btn-icon"
                onClick={() => closeDrawer(true)}
                aria-label="Close navigation menu"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <nav className="bts-mobile-drawer-nav" aria-label="Mobile navigation links">
              {NAV_ITEMS.map((item) => {
                const active = isItemActive(item);
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`bts-mobile-drawer-link${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(e, item.href)}
                  >
                    <span>{item.label}</span>
                    {active && <span className="bts-status-dot" aria-hidden="true" />}
                  </a>
                );
              })}
            </nav>

            <div className="bts-mobile-drawer-footer">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '0.75rem',
                }}
              >
                <span
                  className="bts-mono"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <span className={`bts-status-dot ${dotToneClass}`} aria-hidden="true" />
                  <span>{isScanning ? 'DoH Scanning' : resolverLabel}</span>
                </span>
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary bts-btn-sm bts-mono"
                  onClick={onToggleAudio}
                  aria-pressed={audioEnabled}
                  aria-label={audioEnabled ? 'Mute DNS audio telemetry' : 'Enable subtle DNS audio telemetry'}
                  style={{ minHeight: '36px', paddingInline: '10px', fontSize: '0.75rem', flexShrink: 0 }}
                >
                  {audioEnabled ? (
                    <Volume2 size={13} style={{ flexShrink: 0 }} aria-hidden="true" />
                  ) : (
                    <VolumeX size={13} style={{ flexShrink: 0 }} aria-hidden="true" />
                  )}
                  <span>{audioEnabled ? 'Audio on' : 'Muted'}</span>
                </button>
              </div>

              {onOpenCommandPalette && (
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={() => {
                    closeDrawer(false);
                    onOpenCommandPalette();
                  }}
                >
                  <Search size={14} aria-hidden="true" />
                  <span>Command Palette</span>
                </button>
              )}

              <button
                type="button"
                className="bts-btn bts-btn-primary"
                disabled={isScanning}
                onClick={() => {
                  closeDrawer(false);
                  onRunQuickScan();
                }}
              >
                <Play size={14} aria-hidden="true" />
                <span>5-Account Sweep</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default TopBar;
