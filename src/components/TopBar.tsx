import { useEffect, useState } from 'react';
import { Menu, Moon, Play, Sun, Volume2, VolumeX, X } from 'lucide-react';
import type { ThemeMode } from '../engine/types';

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
  /** Launches the 5 AI-Native Giants preset scan immediately. */
  onRunQuickScan: () => void;
  /** Optional busy scan state reflected in the DoH Live status pill. */
  isScanning?: boolean;
  /** Optional custom resolver status text (defaults to 'DoH Live'). */
  resolverLabel?: string;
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
    matchPaths: ['/csv-tech-stack-checker', '/csv-tech-stack-checker/'],
  },
  { label: '68 Signals', href: '/#signals', matchPaths: ['/#signals', '/vendors', '/vendors/'] },
  { label: 'Pricing', href: '/pricing/', matchPaths: ['/pricing', '/pricing/'] },
  {
    label: 'Methodology',
    href: '/about/',
    matchPaths: ['/about', '/about/', '/methodology', '/methodology/'],
  },
];

function normalizePath(path: string): string {
  if (!path) return '/';
  if (path.includes('#')) return path;
  const trimmed = path.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function OrbitalEmblem({ theme }: { theme: ThemeMode }) {
  const isDaylight = theme === 'daylight';
  const chassis = isDaylight ? '#0B1220' : '#04070D';
  const emerald = isDaylight ? '#10B981' : '#10B981';

  return (
    <svg
      className="bts-brand-mark"
      viewBox="0 0 36 36"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
    >
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" fill={chassis} />
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="8.25"
        stroke="#94A3B8"
        strokeOpacity="0.3"
        strokeWidth="1"
      />
      <line x1="18" y1="5" x2="18" y2="31" stroke="#94A3B8" strokeOpacity="0.16" strokeWidth="0.85" />
      <line x1="5" y1="18" x2="31" y2="18" stroke="#94A3B8" strokeOpacity="0.16" strokeWidth="0.85" />
      <circle
        cx="18"
        cy="18"
        r="12"
        stroke="#94A3B8"
        strokeOpacity="0.24"
        strokeWidth="0.9"
        strokeDasharray="2.5 2.5"
      />
      <circle cx="18" cy="18" r="8" stroke={emerald} strokeWidth="1.6" />
      <circle cx="18" cy="18" r="4.5" stroke="#94A3B8" strokeOpacity="0.3" strokeWidth="0.8" />
      <line
        x1="18"
        y1="18"
        x2="26.2"
        y2="9.8"
        stroke={emerald}
        strokeOpacity="0.78"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="9.6" cy="26.4" r="2.7" fill={chassis} />
      <circle cx="9.6" cy="26.4" r="1.8" fill="#38BDF8" />
      <circle cx="23.8" cy="12.2" r="2.7" fill={chassis} />
      <circle cx="23.8" cy="12.2" r="1.8" fill="#818CF8" />
      <circle cx="18" cy="18" r="2.7" fill={chassis} />
      <path
        d="M18 15.4V20.6M15.4 18H20.6"
        stroke="#F1F5F9"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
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
  isScanning = false,
  resolverLabel = 'DoH Live',
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const normalizedCurrent = normalizePath(currentPath);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  // Close mobile drawer when route changes
  useEffect(() => {
    setMenuOpen(false);
  }, [currentPath]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMenuOpen(false);
    onNavigate(href);
  };

  const isItemActive = (item: NavItem) => {
    if (item.href === '/#signals') {
      return currentPath === '/#signals' || normalizedCurrent === '/vendors';
    }
    return item.matchPaths.some((p) => normalizePath(p) === normalizedCurrent);
  };

  return (
    <header className="bts-header">
      <style>{`
        .bts-topbar-nav {
          display: flex;
          align-items: center;
          gap: 2px;
          height: 100%;
        }
        .bts-topbar-link {
          position: relative;
          display: inline-flex;
          align-items: center;
          height: 100%;
          padding: 0 12px;
          font-size: 0.855rem;
          font-weight: 500;
          color: var(--bts-ink-muted);
          text-decoration: none;
          white-space: nowrap;
          transition: color var(--bts-dur-fast) var(--bts-ease-snappy);
        }
        .bts-topbar-link:hover {
          color: var(--bts-ink-primary);
        }
        .bts-topbar-link.is-active {
          color: var(--bts-ink-primary);
        }
        .bts-topbar-link.is-active::after {
          content: '';
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 0;
          height: 2px;
          background: var(--bts-emerald);
          border-radius: 2px 2px 0 0;
        }
        .bts-topbar-quick-btn {
          display: inline-flex;
        }
        .bts-header .bts-btn.bts-mobile-toggle {
          display: none;
        }
        .bts-topbar-mobile-drawer {
          position: fixed;
          top: var(--bts-header-h);
          left: 0;
          right: 0;
          z-index: calc(var(--bts-z-header) + 1);
          border-bottom: 1px solid var(--bts-border-default);
          background: var(--bts-bg-glass-strong);
          backdrop-filter: blur(20px) saturate(145%);
          -webkit-backdrop-filter: blur(20px) saturate(145%);
          box-shadow: var(--bts-shadow-lg);
          padding: 14px 16px 18px;
          animation: bts-popover-in var(--bts-dur-fast) var(--bts-ease-out);
        }
        @media (max-width: 960px) {
          .bts-topbar-link {
            padding: 0 9px;
            font-size: 0.82rem;
          }
        }
        @media (max-width: 768px) {
          .bts-topbar-nav,
          .bts-topbar-quick-btn {
            display: none !important;
          }
          .bts-header .bts-btn.bts-mobile-toggle {
            display: inline-flex;
          }
        }
      `}</style>

      <div className="bts-container-wide bts-header-inner">
        {/* Left: Bespoke Orbital Emblem + Wordmark */}
        <a
          href="/"
          className="bts-brand"
          onClick={(e) => handleLinkClick(e, '/')}
          aria-label="BulkTechStack Observatory Home"
        >
          <OrbitalEmblem theme={theme} />
          <span className="bts-brand-name">BulkTechStack</span>
        </a>

        {/* Center: Clean Precision Navigation with Active Bottom Line */}
        <nav className="bts-topbar-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item);
            return (
              <a
                key={item.href}
                href={item.href}
                className={`bts-topbar-link${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.href)}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right: Quiet Resolver Pill + Audio Toggle + Theme Toggle + Quick Run 5 Giants */}
        <div className="bts-header-actions">
          <div
            className="bts-resolver-pill"
            title="Direct browser-local DNS-over-HTTPS via dns.google with cloudflare-dns.com failover"
          >
            <span
              className={`bts-status-dot${isScanning ? ' is-warn' : ''}`}
              aria-hidden="true"
            />
            <span>{isScanning ? 'Scanning…' : resolverLabel}</span>
          </div>

          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-icon"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? 'Mute DNS audio telemetry' : 'Enable subtle DNS audio telemetry'}
            title={audioEnabled ? 'Audio telemetry on (click to mute)' : 'Audio telemetry muted (click to enable)'}
          >
            {audioEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-icon bts-theme-toggle"
            onClick={onToggleTheme}
            aria-label={theme === 'obsidian' ? 'Switch to Daylight blueprint theme' : 'Switch to Obsidian dark theme'}
            title={theme === 'obsidian' ? 'Switch to Daylight theme' : 'Switch to Obsidian theme'}
          >
            {theme === 'obsidian' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="bts-btn bts-btn-secondary bts-btn-sm bts-topbar-quick-btn"
            onClick={onRunQuickScan}
            disabled={isScanning}
          >
            <Play size={12} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
            <span>Run 5 Giants</span>
          </button>

          <button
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

      {/* Responsive Hamburger Drawer on <= 768px */}
      {menuOpen && (
        <div
          id="bts-mobile-drawer"
          className="bts-topbar-mobile-drawer"
          role="region"
          aria-label="Mobile navigation"
        >
          <div className="bts-mobile-menu-list">
            {NAV_ITEMS.map((item) => {
              const active = isItemActive(item);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`bts-nav-link${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, item.href)}
                  style={{ height: '42px', padding: '0 14px', justifyContent: 'space-between' }}
                >
                  <span>{item.label}</span>
                  {active && <span className="bts-status-dot" aria-hidden="true" />}
                </a>
              );
            })}

            <hr className="bts-divider" style={{ margin: '8px 0' }} />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '4px 2px',
              }}
            >
              <span
                className="bts-mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '0.78rem',
                  color: 'var(--bts-ink-secondary)',
                }}
              >
                <span className={`bts-status-dot${isScanning ? ' is-warn' : ''}`} aria-hidden="true" />
                {isScanning ? 'DoH Scanning…' : resolverLabel}
              </span>
              <span className="bts-mono" style={{ fontSize: '0.74rem', color: 'var(--bts-ink-subtle)' }}>
                {theme === 'obsidian' ? 'Obsidian' : 'Daylight'} · {audioEnabled ? 'Audio On' : 'Muted'}
              </span>
            </div>

            <button
              type="button"
              className="bts-btn bts-btn-primary"
              disabled={isScanning}
              onClick={() => {
                setMenuOpen(false);
                onRunQuickScan();
              }}
              style={{ width: '100%', marginTop: '6px' }}
            >
              <Play size={14} aria-hidden="true" />
              <span>Run 5 Giants</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default TopBar;
