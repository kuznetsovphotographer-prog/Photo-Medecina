import { useEffect, useRef } from 'react';
type Props = { tone?: 'dark' | 'light' };
export default function ExposureField({ tone = 'dark' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Keep the preference query reachable while the light gradient's frame loop is idle.
  const motionQuery = useRef<MediaQueryList | null>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const region = canvas.closest<HTMLElement>('section,footer');
    if (!region) return;
    const section = region, ctx = context, light = tone === 'light';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.current = reduced;
    let w = 0, h = 0, frame = 0, last = 0, clock = 0;
    let x = .72, y = .42, tx = x, ty = y, visible = false, disposed = false, burst = 0;

    function draw() {
      ctx.clearRect(0, 0, w, h);
      if (light) {
        // A clear reading area with a pale blue falloff toward every edge.
        ctx.save();
        ctx.translate(w * (.5 + (x - .5) * .06), h * (.5 + (y - .5) * .06));
        ctx.scale(Math.max(1, w * .65), Math.max(1, h * .85));
        const edgeGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        edgeGlow.addColorStop(0, 'rgba(36,94,240,0)');
        edgeGlow.addColorStop(.38, 'rgba(36,94,240,0)');
        edgeGlow.addColorStop(.68, 'rgba(36,94,240,.025)');
        edgeGlow.addColorStop(1, 'rgba(36,94,240,.075)');
        ctx.fillStyle = edgeGlow; ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
        canvas!.dataset.ready = 'true';
        return;
      }
      // Keep the footer glow and rings together, between the caption and contacts.
      const wideFooter = section.matches('footer') && w >= 768;
      const wideApproach = section.matches('.approach-section') && w >= 768;
      const centerX = wideFooter ? .55 : wideApproach ? .79 : .7;
      const centerY = wideFooter ? .5 : wideApproach ? .36 : .4;
      const cx = w * ((light ? .54 : centerX) + (x - .5) * .22);
      const cy = h * (centerY + (y - .5) * .19), r = Math.min(w * .3, h * .65);
      const color = light ? '36,94,240,' : '114,162,255,';
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
      glow.addColorStop(0, 'rgba(44,99,242,' + (light ? .075 : .21) + ')');
      glow.addColorStop(.5, 'rgba(36,94,240,' + (light ? .025 : .08) + ')');
      glow.addColorStop(1, 'rgba(36,94,240,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 13; i++) {
        const z = (i / 13 + clock * .028) % 1, scale = .15 + z * 1.3;
        const alpha = (1 - z) * (light ? .13 : .19) + burst * .05;
        ctx.strokeStyle = 'rgba(' + color + alpha + ')';
        ctx.lineWidth = i % 3 === 0 ? 1.2 : .65;
        ctx.beginPath();
        ctx.ellipse(cx + (z - .5) * 90, cy, r * scale, r * .42 * scale, -.35 + (x - .5) * .45, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let j = 0; j < 7; j++) {
        ctx.beginPath();
        const base = h * (j / 6);
        for (let i = 0; i <= 48; i++) {
          const xx = w * i / 48;
          const yy = base + Math.sin(i * .14 + clock * .45 + j) * 24 + (i / 48 - .5) * -60 + (y - .5) * 35;
          i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
        }
        ctx.strokeStyle = 'rgba(' + color + (j === 2 ? (light ? .15 : .22) : (light ? .055 : .08)) + ')';
        ctx.lineWidth = .7; ctx.stroke();
      }
      const scan = ((clock * .085) % 1) * w;
      const shine = ctx.createLinearGradient(scan - 90, 0, scan + 90, 0);
      shine.addColorStop(0, 'rgba(' + color + '0)');
      shine.addColorStop(.5, 'rgba(' + color + (light ? .25 : .3) + ')');
      shine.addColorStop(1, 'rgba(' + color + '0)');
      ctx.strokeStyle = shine; ctx.beginPath();
      ctx.moveTo(scan - 100, h * .78); ctx.lineTo(scan + 100, h * .21); ctx.stroke();
      canvas!.dataset.ready = 'true';
    }
    function tick(time: number) {
      frame = 0;
      if (disposed || !visible || document.hidden || reduced.matches) return;
      if (!last || time - last >= 1000 / 24) {
        const dt = last ? Math.min((time - last) / 1000, .08) : 0;
        clock += dt; last = time; x += (tx - x) * .12; y += (ty - y) * .12;
        burst *= Math.exp(-dt * 3); draw();
      }
      if (!light || Math.abs(tx - x) + Math.abs(ty - y) > .001) frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame); frame = 0; last = 0;
      section.toggleAttribute('data-graphics-live', visible && !document.hidden && !reduced.matches);
      if (visible && !document.hidden) {
        if (reduced.matches) draw();
        else frame = requestAnimationFrame(tick);
      }
    }
    function resize() {
      const box = canvas!.getBoundingClientRect(); w = box.width; h = box.height;
      const dpr = Math.min(devicePixelRatio || 1, innerWidth < 768 ? 1 : 1.5);
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    function pointer(event: PointerEvent) {
      if (reduced.matches) return;
      const b = section.getBoundingClientRect();
      tx = (event.clientX - b.left) / b.width; ty = (event.clientY - b.top) / b.height;
      if (light && visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
    }
    function press(event: PointerEvent) { pointer(event); if (!reduced.matches) burst = 1; }
    const observer = new IntersectionObserver(entries => { visible = entries[entries.length - 1].isIntersecting; sync(); });
    observer.observe(section);
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
    section.addEventListener('pointermove', pointer, { passive: true });
    section.addEventListener('pointerdown', press, { passive: true });
    document.addEventListener('visibilitychange', sync); reduced.addEventListener('change', sync); resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resizeObserver.disconnect();
      section.removeAttribute('data-graphics-live');
      section.removeEventListener('pointermove', pointer); section.removeEventListener('pointerdown', press);
      document.removeEventListener('visibilitychange', sync); reduced.removeEventListener('change', sync);
      motionQuery.current = null;
    };
  }, [tone]);
  return <canvas ref={ref} className={'exposure-field' + (tone === 'light' ? ' exposure-field-light' : '')} aria-hidden="true" />;
}

