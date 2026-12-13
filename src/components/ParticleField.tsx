import { useEffect, useRef } from 'react';
import '../styles/graphics.css';

export type ParticleVariant = 'sphere' | 'torus' | 'ribbon' | 'helix';
type ParticleFieldProps = { variant?: ParticleVariant; tone?: 'light' | 'dark'; className?: string };
type Position = { x: number; y: number; z: number };
type Point = Position & { accent: boolean; size: number };
type Guide = { points: Position[]; accent: boolean };
const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const FRAME_INTERVAL = 1000 / 30;

function surfacePoint(variant: ParticleVariant, u: number, v: number): Position {
  if (variant === 'torus') {
    const ring = .69 + .28 * Math.cos(v);
    return { x: ring * Math.cos(u), y: ring * Math.sin(u), z: .28 * Math.sin(v) };
  }
  if (variant === 'ribbon') {
    const ribbonWidth = v * .29;
    const ring = .7 + ribbonWidth * Math.cos(u / 2);
    return { x: ring * Math.cos(u), y: ring * Math.sin(u), z: ribbonWidth * Math.sin(u / 2) };
  }
  if (variant === 'helix') {
    return { x: Math.cos(u * Math.PI * 5.5 + v) * .43, y: (u - .5) * 1.88, z: Math.sin(u * Math.PI * 5.5 + v) * .43 };
  }
  const ring = Math.sqrt(Math.max(0, 1 - v * v));
  return { x: ring * Math.cos(u), y: v, z: ring * Math.sin(u) };
}

function createPoints(variant: ParticleVariant, count: number): Point[] {
  return Array.from({ length: count }, (_, index) => {
    const fraction = index / (count - 1);
    let position: Position;
    let accent = index % 6 === 0;
    if (variant === 'sphere') {
      position = surfacePoint(variant, index * GOLDEN_ANGLE, 1 - fraction * 2);
      accent ||= Math.abs(position.y - .27) < .035;
    } else if (variant === 'helix') {
      if (index % 5 === 4) {
        // Point-built rungs preserve the double helix from either side.
        const rung = Math.floor(fraction * 20) / 20;
        const angle = rung * Math.PI * 5.5;
        const distance = (((index * .61803398875) % 1) * 2 - 1) * .43;
        position = { x: Math.cos(angle) * distance, y: (rung - .5) * 1.88, z: Math.sin(angle) * distance };
        accent = false;
      } else {
        position = surfacePoint(variant, fraction, index % 2 ? Math.PI : 0);
        accent = index % 2 === 0;
      }
    } else {
      const u = (index * GOLDEN_ANGLE) % TAU;
      const secondCoordinate = (index * .41421356237) % 1;
      position = surfacePoint(variant, u, variant === 'ribbon' ? secondCoordinate * 2 - 1 : secondCoordinate * TAU);
      accent ||= variant === 'ribbon' && Math.abs(secondCoordinate - .5) > .42;
    }
    return { ...position, accent, size: index % 11 === 0 ? 1.35 : .95 };
  });
}

function createGuides(variant: ParticleVariant): Guide[] {
  const curve = (map: (fraction: number) => Position, accent = false): Guide => ({
    points: Array.from({ length: 97 }, (_, i) => map(i / 96)), accent,
  });
  if (variant === 'sphere') {
    return [
      ...[-.53, .27, .65].map(y => curve(t => surfacePoint(variant, t * TAU, y), y === .27)),
      curve(t => ({ x: Math.cos(t * TAU), y: Math.sin(t * TAU), z: 0 })),
    ];
  }
  if (variant === 'torus') {
    return [
      ...[0, Math.PI * .5, Math.PI, Math.PI * 1.5].map(v => curve(t => surfacePoint(variant, t * TAU, v), v === 0)),
      curve(t => surfacePoint(variant, Math.PI * .25, t * TAU), true),
    ];
  }
  if (variant === 'ribbon') return [-1, 0, 1].map(v => curve(t => surfacePoint(variant, t * TAU, v), v !== 0));
  const guides = [0, Math.PI].map(v => curve(t => surfacePoint(variant, t, v), v === 0));
  for (let rung = 0; rung <= 20; rung += 1) {
    guides.push({ points: [surfacePoint(variant, rung / 20, 0), surfacePoint(variant, rung / 20, Math.PI)], accent: false });
  }
  return guides;
}

export default function ParticleField({ variant = 'sphere', tone = 'light', className = '' }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = window.matchMedia('(max-width: 767px)');
    const interactionTarget = canvas.closest('section') || canvas.parentElement;
    let width = 0, height = 0, frame = 0, lastRender = 0, elapsed = 0;
    let visible = false, disposed = false;
    let pointerX = 0, pointerY = 0, targetX = 0, targetY = 0;
    let points = createPoints(variant, mobile.matches ? 350 : 1100);
    let projected = points.map(point => ({ point, x: 0, y: 0, z: 0, perspective: 1 }));
    const guides = createGuides(variant);

    function draw() {
      if (width < 1 || height < 1) return;
      context!.clearRect(0, 0, width, height);
      pointerX += (targetX - pointerX) * .09;
      pointerY += (targetY - pointerY) * .09;
      const phase = motion.matches ? .48 : elapsed * .23 + .48;
      const rotationY = phase + pointerX * .65;
      const rotationX = (variant === 'torus' || variant === 'ribbon' ? .63 : -.18) + pointerY * .48 + Math.sin(phase * .6) * .08;
      const rotationZ = variant === 'helix' ? -.19 : -.12;
      const cosY = Math.cos(rotationY), sinY = Math.sin(rotationY);
      const cosX = Math.cos(rotationX), sinX = Math.sin(rotationX);
      const cosZ = Math.cos(rotationZ), sinZ = Math.sin(rotationZ);
      const radius = Math.min(width, height) * .405;
      const centerX = width * .5 + pointerX * 9;
      const centerY = height * .5 + pointerY * 9;

      function transform(point: Position) {
        const x1 = point.x * cosY + point.z * sinY;
        const z1 = point.z * cosY - point.x * sinY;
        const y2 = point.y * cosX - z1 * sinX;
        const z2 = point.y * sinX + z1 * cosX;
        const x3 = x1 * cosZ - y2 * sinZ;
        const y3 = x1 * sinZ + y2 * cosZ;
        const perspective = 3.6 / (3.6 - z2);
        return { x: centerX + x3 * radius * perspective, y: centerY + y3 * radius * perspective, z: z2, perspective };
      }

      context!.lineWidth = .65;
      for (const guide of guides) {
        context!.strokeStyle = guide.accent
          ? tone === 'dark' ? 'rgba(114,162,255,.35)' : 'rgba(36,94,240,.29)'
          : tone === 'dark' ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.12)';
        context!.beginPath();
        guide.points.forEach((point, index) => {
          const position = transform(point);
          if (index === 0) context!.moveTo(position.x, position.y);
          else context!.lineTo(position.x, position.y);
        });
        context!.stroke();
      }
      for (const position of projected) Object.assign(position, transform(position.point));
      projected.sort((a, b) => a.z - b.z);
      for (const position of projected) {
        const depth = Math.max(0, Math.min(1, (position.z + 1) * .5));
        const alpha = position.point.accent ? .5 + depth * .35 : .25 + depth * .25;
        const color = position.point.accent ? tone === 'dark' ? '114,162,255' : '36,94,240' : tone === 'dark' ? '255,255,255' : '0,0,0';
        context!.fillStyle = 'rgba(' + color + ',' + alpha + ')';
        const pointRadius = Math.max(.9, Math.min(2, position.point.size * position.perspective + depth * .22));
        context!.beginPath();
        context!.arc(position.x, position.y, pointRadius, 0, TAU);
        context!.fill();
      }
    }

    function tick(time: number) {
      frame = 0;
      if (disposed || !visible || document.hidden || motion.matches) return;
      const delta = time - lastRender;
      if (delta >= FRAME_INTERVAL) {
        elapsed += lastRender ? Math.min(delta / 1000, .1) : 0;
        lastRender = time;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0; lastRender = 0;
      if (disposed || !visible || document.hidden) return;
      if (motion.matches) { pointerX = pointerY = targetX = targetY = 0; draw(); }
      else frame = requestAnimationFrame(tick);
    }
    function resize() {
      const rect = canvas!.getBoundingClientRect();
      width = rect.width; height = rect.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas!.width = Math.round(width * ratio); canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      draw(); sync();
    }
    function onMove(event: Event) {
      if (motion.matches || !visible || !interactionTarget) return;
      const pointer = event as PointerEvent;
      const rect = interactionTarget.getBoundingClientRect();
      targetX = Math.max(-.5, Math.min(.5, (pointer.clientX - rect.left) / Math.max(1, rect.width) - .5));
      targetY = Math.max(-.5, Math.min(.5, (pointer.clientY - rect.top) / Math.max(1, rect.height) - .5));
    }
    function onLeave() { targetX = targetY = 0; }
    function onBreakpoint() {
      points = createPoints(variant, mobile.matches ? 350 : 1100);
      projected = points.map(point => ({ point, x: 0, y: 0, z: 0, perspective: 1 }));
      resize();
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(canvas);
    const resizer = new ResizeObserver(resize); resizer.observe(canvas);
    interactionTarget?.addEventListener('pointermove', onMove, { passive: true });
    interactionTarget?.addEventListener('pointerleave', onLeave, { passive: true });
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    mobile.addEventListener('change', onBreakpoint);
    window.addEventListener('resize', resize, { passive: true });
    resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame);
      observer.disconnect(); resizer.disconnect();
      interactionTarget?.removeEventListener('pointermove', onMove);
      interactionTarget?.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      mobile.removeEventListener('change', onBreakpoint);
      window.removeEventListener('resize', resize);
    };
  }, [variant, tone]);
  return <canvas ref={canvasRef} className={['particle-canvas', 'particle-scene', 'particle-scene--' + variant, 'particle-scene--' + tone, className].filter(Boolean).join(' ')} data-particle-variant={variant} aria-hidden="true" />;
}
