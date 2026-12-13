import { useEffect, useRef } from 'react';
import '../styles/graphics.css';

type Point = { x: number; y: number; z: number };
type Face = { points: Point[]; depth: number; side: boolean };

export default function ScientificBackdrop({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ctx = context;
    const hero = document.querySelector<HTMLElement>('.hero');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 767px)');
    const darkReliefHidden = matchMedia('(max-width: 767px), (max-width: 1023px) and (pointer: coarse)');
    const darkSections = Array.from(document.querySelectorAll<HTMLElement>('.approach-section,.site-footer'));
    let width = 0, height = 0, x = 0, y = 0, targetX = 0, targetY = 0;
    let scroll = window.scrollY, targetScroll = scroll, frame = 0, clipFrame = 0, last = 0, disposed = false;

    function updateBackdropClip() {
      const top = hero ? Math.max(0, Math.min(height, hero.getBoundingClientRect().bottom)) : 0;
      // The foreground relief can look like unfilled gutters on a small dark screen.
      // Clip only its overlap; each section keeps its opaque background and waves.
      const dark = darkReliefHidden.matches ? darkSections.map(section => section.getBoundingClientRect())
        .filter(rect => rect.bottom > top && rect.top < height).sort((a, b) => a.top - b.top) : [];
      if (!dark.length) { canvas!.style.clipPath = `inset(${top}px 0 0)`; return; }
      const paths: string[] = [];
      let start = top;
      for (const rect of dark) {
        const end = Math.max(top, Math.min(height, rect.top));
        if (end > start) paths.push(`M0 ${start} H${width} V${end} H0 Z`);
        start = Math.max(start, Math.min(height, rect.bottom));
      }
      if (start < height) paths.push(`M0 ${start} H${width} V${height} H0 Z`);
      canvas!.style.clipPath = paths.length ? `path("${paths.join(' ')}")` : 'inset(100% 0 0)';
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      const calm = reduced.matches || mobile.matches;
      const yaw = .6 + (calm ? 0 : x * .65), pitch = .5 + (calm ? 0 : y * .28), phase = scroll * .0007;
      const scale = Math.min(width * .26, 460), faces: Face[] = [];
      function project(p: Point, side: number): Point {
        const xx = p.x * Math.cos(yaw) + p.z * Math.sin(yaw), zz = p.z * Math.cos(yaw) - p.x * Math.sin(yaw);
        const yy = p.y * Math.cos(pitch) - zz * Math.sin(pitch), depth = zz * Math.cos(pitch) + p.y * Math.sin(pitch);
        // Keep vertical extent independent of the viewport's aspect ratio.
        const perspective = 4.8 / (4.8 - zz * Math.cos(pitch));
        return {
          x: (side ? width * .985 : width * .015) + (side ? -1 : 1) * xx * scale * perspective + (calm ? 0 : x * 74),
          y: height * .5 + yy * scale * perspective + (calm ? 0 : y * 45),
          z: depth,
        };
      }
      const verticalSpan = height / (scale * .60) + 4;
      const rows = Math.ceil(verticalSpan / .22);
      for (let side = 0; side < 2; side++) for (let band = 0; band < 8; band++) for (let row = 0; row < rows; row++) {
        const u = (band - 3.5) * .21, v = -verticalSpan / 2 + row * .22;
        const z = (a: number, b: number) => Math.cos(b * 1.1 + phase + side) * .3 + Math.sin(a * 2 + phase) * .18;
        const points = [project({ x: u, y: v, z: z(u, v) }, side), project({ x: u + .16, y: v, z: z(u + .16, v) }, side), project({ x: u + .16, y: v + .22, z: z(u + .16, v + .22) }, side), project({ x: u, y: v + .22, z: z(u, v + .22) }, side)];
        if (points.every(p => p.y < -30) || points.every(p => p.y > height + 30)) continue;
        faces.push({ points, depth: points.reduce((a, p) => a + p.z, 0) / 4, side: false });
        if (band % 2 === 0) {
          const edge = [points[1], project({ x: u + .16, y: v, z: z(u + .16, v) - .09 }, side), project({ x: u + .16, y: v + .22, z: z(u + .16, v + .22) - .09 }, side), points[2]];
          faces.push({ points: edge, depth: edge.reduce((a, p) => a + p.z, 0) / 4, side: true });
        }
      }
      faces.sort((a, b) => a.depth - b.depth);
      for (const face of faces) {
        ctx.globalAlpha = mobile.matches ? .6 : 1;
        ctx.beginPath();
        face.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.closePath(); ctx.fillStyle = face.side ? 'rgba(117,157,221,.06)' : 'rgba(151,178,221,.018)'; ctx.fill();
        ctx.strokeStyle = face.side ? 'rgba(133,171,231,.28)' : 'rgba(133,165,216,.16)'; ctx.lineWidth = .75; ctx.stroke();
        if (face.side) {
          const a = face.points[0], b = face.points[3];
          ctx.globalAlpha = .13;
          ctx.beginPath(); ctx.moveTo(a.x - .6, a.y); ctx.lineTo(b.x - .6, b.y); ctx.strokeStyle = '#55c8df'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(a.x + .6, a.y); ctx.lineTo(b.x + .6, b.y); ctx.strokeStyle = '#c6a0d5'; ctx.stroke();
        }
      }
      // Transparent blue faces preserve the opaque section beneath the relief.
      ctx.globalAlpha = 1;
      const clean = ctx.createLinearGradient(0, 0, width, 0);
      clean.addColorStop(0, 'rgba(0,0,0,0)');
      clean.addColorStop(.35, 'rgba(0,0,0,.93)');
      clean.addColorStop(.44, 'rgba(0,0,0,1)');
      clean.addColorStop(.6, 'rgba(0,0,0,1)');
      clean.addColorStop(.9, 'rgba(0,0,0,0)');
      clean.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = clean; ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      canvas!.dataset.ready = 'true';
    }
    function tick(time: number) {
      frame = 0;
      if (disposed || document.hidden || reduced.matches || mobile.matches) return;
      if (time - last < 1000 / 30) { frame = requestAnimationFrame(tick); return; }
      last = time;
      x += (targetX - x) * .13; y += (targetY - y) * .13; scroll += (targetScroll - scroll) * .18;
      draw();
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > .002 || Math.abs(targetScroll - scroll) > .2) frame = requestAnimationFrame(tick);
    }
    function kick() {
      if (!frame && !reduced.matches && !mobile.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function resize() {
      const rect = canvas!.getBoundingClientRect(); width = rect.width; height = rect.height;
      const dpr = Math.min(devicePixelRatio || 1, mobile.matches ? 1 : 1.5);
      canvas!.width = Math.round(width * dpr); canvas!.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); updateBackdropClip();
    }
    function pointer(event: PointerEvent) { targetX = event.clientX / width * 2 - 1; targetY = event.clientY / height * 2 - 1; kick(); }
    function leave() { targetX = targetY = 0; kick(); }
    function onScroll() {
      targetScroll = window.scrollY;
      if (!clipFrame) clipFrame = requestAnimationFrame(() => { clipFrame = 0; updateBackdropClip(); });
      kick();
    }
    function sync() {
      cancelAnimationFrame(frame); frame = 0;
      if (!document.hidden) { x = y = targetX = targetY = 0; scroll = targetScroll = window.scrollY; resize(); }
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas);
    const layoutObserver = new ResizeObserver(updateBackdropClip); layoutObserver.observe(document.body);
    window.addEventListener('pointermove', pointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync); mobile.addEventListener('change', sync);
    darkReliefHidden.addEventListener('change', updateBackdropClip);
    resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); cancelAnimationFrame(clipFrame); observer.disconnect(); layoutObserver.disconnect();
      window.removeEventListener('pointermove', pointer); window.removeEventListener('scroll', onScroll);
      document.documentElement.removeEventListener('pointerleave', leave); document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync); mobile.removeEventListener('change', sync);
      darkReliefHidden.removeEventListener('change', updateBackdropClip);
    };
  }, []);
  return <canvas ref={ref} className={'scientific-backdrop ' + className} aria-hidden="true" />;
}

