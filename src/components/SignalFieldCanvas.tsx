import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../engine/types';

export interface SignalFieldCanvasProps {
  /** Active visual theme ('obsidian' | 'daylight'). */
  theme: ThemeMode;
  /** Increment to launch an expanding emerald radar shockwave pulse (scan start or host resolve). */
  pulseKey?: number;
  /** When true, subtly increases DNS packet routing cadence across resolver arcs. */
  isScanning?: boolean;
}

interface TelemetryMote {
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  depth: number; // 0.35 | 0.65 | 1.0
  radius: number;
  tone: 'slate' | 'emerald' | 'indigo' | 'sky';
  phase: number;
}

interface RoutePacket {
  routeIndex: number; // 0: LOCAL->dns.google, 1: LOCAL->cf, 2: dns.google->LOCAL, 3: dns.google->cf
  t: number;
  speed: number;
  tone: 'emerald' | 'sky' | 'indigo';
}

interface RadarPulse {
  radius: number;
  maxRadius: number;
  speed: number;
  alpha: number;
}

interface AnchorNode {
  id: string;
  label: string;
  nx: number;
  ny: number;
}

const ANCHORS: readonly AnchorNode[] = [
  { id: 'local', label: 'LOCAL', nx: 0.045, ny: 0.945 },
  { id: 'google', label: 'dns.google', nx: 0.46, ny: 0.11 },
  { id: 'cloudflare', label: 'cloudflare-dns.com', nx: 0.955, ny: 0.945 },
];

const ROUTES: readonly [number, number, number][] = [
  [0, 1, -0.14], // LOCAL -> dns.google (curved upper arc)
  [0, 2, 0.12],  // LOCAL -> cloudflare-dns.com (curved lower arc)
  [1, 0, -0.05], // dns.google -> LOCAL (return path)
  [1, 2, 0.09],  // dns.google -> cloudflare-dns.com (fallback seam)
];

function createMotes(count: number): TelemetryMote[] {
  const tones: TelemetryMote['tone'][] = ['slate', 'slate', 'slate', 'emerald', 'sky', 'indigo'];
  const depths = [0.35, 0.65, 1.0];
  const motes: TelemetryMote[] = [];

  for (let i = 0; i < count; i += 1) {
    // Deterministic pseudo-random distribution so mount is balanced across viewport
    const seedA = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    const seedB = Math.sin(i * 93.989 + 41.123) * 24634.6345;
    const seedC = Math.sin(i * 39.346 + 11.739) * 19283.4712;
    const rx = seedA - Math.floor(seedA);
    const ry = seedB - Math.floor(seedB);
    const rz = seedC - Math.floor(seedC);
    const depth = depths[i % depths.length];
    const angle = rz * Math.PI * 2;
    const baseSpeed = (0.000018 + (i % 7) * 0.000004) * depth;

    motes.push({
      nx: rx,
      ny: ry,
      vx: Math.cos(angle) * baseSpeed,
      vy: Math.sin(angle) * baseSpeed,
      depth,
      radius: depth === 1 ? 1.55 : depth === 0.65 ? 1.15 : 0.85,
      tone: tones[i % tones.length],
      phase: rz * Math.PI * 2,
    });
  }
  return motes;
}

function createInitialPackets(): RoutePacket[] {
  return [
    { routeIndex: 0, t: 0.12, speed: 0.0028, tone: 'emerald' },
    { routeIndex: 0, t: 0.64, speed: 0.0024, tone: 'emerald' },
    { routeIndex: 1, t: 0.38, speed: 0.0021, tone: 'sky' },
    { routeIndex: 2, t: 0.78, speed: 0.0025, tone: 'indigo' },
    { routeIndex: 3, t: 0.25, speed: 0.0018, tone: 'sky' },
  ];
}

function evalQuadratic(
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p1x: number,
  p1y: number,
  t: number
): [number, number] {
  const inv = 1 - t;
  const x = inv * inv * p0x + 2 * inv * t * cx + t * t * p1x;
  const y = inv * inv * p0y + 2 * inv * t * cy + t * t * p1y;
  return [x, y];
}

export function SignalFieldCanvas({
  theme,
  pulseKey = 0,
  isScanning = false,
}: SignalFieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const scanningRef = useRef<boolean>(isScanning);
  const pulsesRef = useRef<RadarPulse[]>([]);
  const lastPulseKeyRef = useRef<number>(pulseKey);

  themeRef.current = theme;
  scanningRef.current = isScanning;

  // Trigger an expanding radar shockwave pulse whenever pulseKey increments
  useEffect(() => {
    if (pulseKey === lastPulseKeyRef.current) return;
    lastPulseKeyRef.current = pulseKey;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) return;

    const maxR = Math.hypot(window.innerWidth, window.innerHeight) * 0.78;
    pulsesRef.current.push({
      radius: 28,
      maxRadius: Math.max(420, maxR),
      speed: 7.5,
      alpha: 0.52,
    });
    if (pulsesRef.current.length > 5) {
      pulsesRef.current.shift();
    }
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = createMotes(92);
    const packets = createInitialPackets();
    const mouse = { tx: 0, ty: 0, x: 0, y: 0 };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let tick = 0;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const getPalette = (mode: ThemeMode) => {
      if (mode === 'daylight') {
        return {
          gridLine: 'rgba(15, 23, 42, 0.044)',
          arcStroke: 'rgba(15, 23, 42, 0.055)',
          meridianStroke: 'rgba(15, 23, 42, 0.04)',
          routeStroke: 'rgba(15, 23, 42, 0.085)',
          anchorStroke: 'rgba(15, 23, 42, 0.2)',
          anchorLabel: 'rgba(51, 65, 85, 0.42)',
          moteSlate: 'rgba(51, 65, 85, 0.26)',
          moteEmerald: 'rgba(5, 122, 85, 0.36)',
          moteIndigo: 'rgba(79, 70, 229, 0.34)',
          moteSky: 'rgba(2, 132, 199, 0.34)',
          packetEmerald: [5, 122, 85] as const,
          packetSky: [2, 132, 199] as const,
          packetIndigo: [79, 70, 229] as const,
          pulseRgb: [5, 122, 85] as const,
        };
      }
      return {
        gridLine: 'rgba(148, 163, 184, 0.036)',
        arcStroke: 'rgba(148, 163, 184, 0.065)',
        meridianStroke: 'rgba(148, 163, 184, 0.042)',
        routeStroke: 'rgba(148, 163, 184, 0.11)',
        anchorStroke: 'rgba(148, 163, 184, 0.28)',
        anchorLabel: 'rgba(148, 163, 184, 0.36)',
        moteSlate: 'rgba(148, 163, 184, 0.28)',
        moteEmerald: 'rgba(16, 185, 129, 0.42)',
        moteIndigo: 'rgba(129, 140, 248, 0.4)',
        moteSky: 'rgba(56, 189, 248, 0.38)',
        packetEmerald: [16, 185, 129] as const,
        packetSky: [56, 189, 248] as const,
        packetIndigo: [129, 140, 248] as const,
        pulseRgb: [16, 185, 129] as const,
      };
    };

    const drawFrame = (animate: boolean) => {
      const palette = getPalette(themeRef.current);
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        tick += 1;
        mouse.x += (mouse.tx - mouse.x) * 0.055;
        mouse.y += (mouse.ty - mouse.y) * 0.055;
      }

      const parallaxX = mouse.x * 16;
      const parallaxY = mouse.y * 12;

      // Celestial observatory origin anchored behind right hero stage
      const originX = width * (width < 900 ? 0.5 : 0.72) + parallaxX * 0.45;
      const originY = height * 0.45 + parallaxY * 0.45;
      const maxDim = Math.max(width, height);

      // 0. Ultra-subtle architectural blueprint micro-grid (replaces CSS linear-gradient grid)
      ctx.save();
      ctx.strokeStyle = palette.gridLine;
      ctx.lineWidth = 1;
      const gridStep = 48;
      const startX = Math.floor(((width * 0.5) % gridStep));
      ctx.beginPath();
      for (let gx = startX; gx <= width; gx += gridStep) {
        const px = gx + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let gy = 0; gy <= height; gy += gridStep) {
        const py = gy + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();
      ctx.restore();

      // 1. Deep observatory coordinate arcs & meridians
      ctx.save();
      ctx.strokeStyle = palette.arcStroke;
      ctx.lineWidth = 1;
      const radii = [maxDim * 0.18, maxDim * 0.32, maxDim * 0.47, maxDim * 0.64, maxDim * 0.84];
      for (let i = 0; i < radii.length; i += 1) {
        ctx.beginPath();
        if (i % 2 === 1) {
          ctx.setLineDash([4, 8]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.arc(originX, originY, radii[i], 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Subtle meridian rays every 30 degrees
      ctx.strokeStyle = palette.meridianStroke;
      ctx.lineWidth = 0.75;
      for (let deg = 0; deg < 360; deg += 30) {
        const rad = (deg * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(originX + Math.cos(rad) * (maxDim * 0.12), originY + Math.sin(rad) * (maxDim * 0.12));
        ctx.lineTo(originX + Math.cos(rad) * (maxDim * 0.86), originY + Math.sin(rad) * (maxDim * 0.86));
        ctx.stroke();
      }
      ctx.restore();

      // 2. Resolver stations & curved DoH packet arcs (LOCAL <-> dns.google <-> cloudflare-dns.com)
      const showAnchors = width >= 640;
      const pts = ANCHORS.map((a) => ({
        ...a,
        x: a.nx * width + parallaxX * 0.25,
        y: a.ny * height + parallaxY * 0.25,
      }));

      ctx.save();
      ctx.strokeStyle = palette.routeStroke;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);

      const routeCurves = ROUTES.map(([fromIdx, toIdx, bend]) => {
        const p0 = pts[fromIdx];
        const p1 = pts[toIdx];
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const cx = mx - dy * bend;
        const cy = my + dx * bend;
        return { p0, p1, cx, cy };
      });

      for (const curve of routeCurves) {
        ctx.beginPath();
        ctx.moveTo(curve.p0.x, curve.p0.y);
        ctx.quadraticCurveTo(curve.cx, curve.cy, curve.p1.x, curve.p1.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      if (showAnchors) {
        ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.textBaseline = 'middle';
        for (const p of pts) {
          ctx.strokeStyle = palette.anchorStroke;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(p.x - 9, p.y);
          ctx.lineTo(p.x - 5.5, p.y);
          ctx.moveTo(p.x + 5.5, p.y);
          ctx.lineTo(p.x + 9, p.y);
          ctx.moveTo(p.x, p.y - 9);
          ctx.lineTo(p.x, p.y - 5.5);
          ctx.moveTo(p.x, p.y + 5.5);
          ctx.lineTo(p.x, p.y + 9);
          ctx.stroke();

          ctx.fillStyle = palette.anchorLabel;
          const alignRight = p.nx > 0.6;
          ctx.textAlign = alignRight ? 'right' : 'left';
          ctx.fillText(p.label, alignRight ? p.x - 13 : p.x + 13, p.y);
        }
      }

      // Traveling DNS query packets along Bezier curves
      const speedMult = scanningRef.current ? 2.1 : 1.0;
      for (const pkt of packets) {
        if (animate) {
          pkt.t += pkt.speed * speedMult;
          if (pkt.t > 1.12) {
            pkt.t = -0.06;
          }
        }
        if (pkt.t < 0 || pkt.t > 1) continue;
        const curve = routeCurves[pkt.routeIndex];
        const rgb =
          pkt.tone === 'emerald'
            ? palette.packetEmerald
            : pkt.tone === 'sky'
              ? palette.packetSky
              : palette.packetIndigo;

        const segments = 7;
        const trailSpan = 0.075;
        for (let s = 0; s < segments; s += 1) {
          const t0 = Math.max(0, pkt.t - (s / segments) * trailSpan);
          const t1 = Math.max(0, pkt.t - ((s + 1) / segments) * trailSpan);
          if (t0 === t1) continue;
          const [x0, y0] = evalQuadratic(
            curve.p0.x,
            curve.p0.y,
            curve.cx,
            curve.cy,
            curve.p1.x,
            curve.p1.y,
            t0
          );
          const [x1, y1] = evalQuadratic(
            curve.p0.x,
            curve.p0.y,
            curve.cx,
            curve.cy,
            curve.p1.x,
            curve.p1.y,
            t1
          );
          const segAlpha = (1 - s / segments) * (scanningRef.current ? 0.55 : 0.36);
          ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${segAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        const [hx, hy] = evalQuadratic(
          curve.p0.x,
          curve.p0.y,
          curve.cx,
          curve.cy,
          curve.p1.x,
          curve.p1.y,
          pkt.t
        );
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${scanningRef.current ? 0.9 : 0.72})`;
        ctx.beginPath();
        ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. ~92 Depth-layered drifting telemetry motes
      ctx.save();
      for (const m of motes) {
        if (animate) {
          m.nx += m.vx;
          m.ny += m.vy;
          if (m.nx < -0.02) m.nx = 1.02;
          if (m.nx > 1.02) m.nx = -0.02;
          if (m.ny < -0.02) m.ny = 1.02;
          if (m.ny > 1.02) m.ny = -0.02;
        }
        const mx = m.nx * width + parallaxX * m.depth;
        const my = m.ny * height + parallaxY * m.depth;
        const twinkle = animate ? 0.72 + 0.28 * Math.sin(tick * 0.018 + m.phase) : 0.85;

        ctx.globalAlpha = twinkle;
        ctx.fillStyle =
          m.tone === 'emerald'
            ? palette.moteEmerald
            : m.tone === 'indigo'
              ? palette.moteIndigo
              : m.tone === 'sky'
                ? palette.moteSky
                : palette.moteSlate;

        ctx.beginPath();
        ctx.arc(mx, my, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Live emerald radar shockwave pulses
      if (pulsesRef.current.length > 0) {
        ctx.save();
        const [pr, pg, pb] = palette.pulseRgb;
        for (let i = pulsesRef.current.length - 1; i >= 0; i -= 1) {
          const pulse = pulsesRef.current[i];
          if (animate) {
            pulse.radius += pulse.speed;
            pulse.speed = Math.max(2.6, pulse.speed * 0.988);
          }
          const progress = pulse.radius / pulse.maxRadius;
          if (progress >= 1) {
            pulsesRef.current.splice(i, 1);
            continue;
          }
          const fade = (1 - progress) * (1 - progress) * pulse.alpha;

          // Primary precision shockwave ring
          ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${fade.toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(originX, originY, pulse.radius, 0, Math.PI * 2);
          ctx.stroke();

          // Secondary inner echo hairline
          if (pulse.radius > 36) {
            ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${(fade * 0.42).toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.setLineDash([6, 10]);
            ctx.beginPath();
            ctx.arc(originX, originY, pulse.radius * 0.86, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        ctx.restore();
      }
    };

    const loop = () => {
      drawFrame(true);
      rafId = window.requestAnimationFrame(loop);
    };

    const startOrRenderStatic = () => {
      window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        pulsesRef.current = [];
        drawFrame(false);
      } else {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      mouse.tx = (e.clientX / Math.max(1, width) - 0.5) * 2;
      mouse.ty = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    const onResize = () => {
      resize();
      if (reducedMotion) {
        drawFrame(false);
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startOrRenderStatic();
    };

    resize();
    startOrRenderStatic();

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  // Re-draw immediately on theme change when reduced-motion is static
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    window.dispatchEvent(new Event('resize'));
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="obs-signal-field-canvas"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        width: '100%',
        height: '100%',
      }}
    />
  );
}

export default SignalFieldCanvas;
