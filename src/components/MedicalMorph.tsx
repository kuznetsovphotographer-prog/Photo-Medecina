import { useEffect, useRef, useState } from 'react';
import { MEDICAL_MODELS, mix3, morphState, projectMedical } from '../lib/medical-morph';
import type { Vec3 } from '../lib/medical-morph';

const CAPTIONS = ['Покажем заботу о пациентах', 'Подчеркнём точность работы', 'Снимем технологии в работе', 'Найдём ваш лучший ракурс'];

export default function MedicalMorph() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLElement>(null);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current, context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ctx = context, motion = matchMedia('(prefers-reduced-motion: reduce)');
    const slot = canvas.closest<HTMLElement>('.footer-medical-slot');
    const footerTop = slot?.closest<HTMLElement>('.footer-top');
    const heading = footerTop?.querySelector<HTMLElement>('h2');
    const description = heading?.parentElement?.querySelector<HTMLElement>(':scope > p');
    const captionSpans = Array.from(captionRef.current?.querySelectorAll('span') ?? []);
    // iPadOS can identify itself as a Mac; use the same touch-aware check as lead.ts.
    const compactOnIPad = /ipad/i.test(navigator.userAgent) || (/mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)
      || matchMedia('(hover: none) and (pointer: coarse)').matches;
    let width = 0, height = 0, elapsed = 0, frame = 0, last = 0, visible = false, disposed = false, labelIndex = -1;

    function draw() {
      if (!width || !height) return;
      const state = morphState(elapsed), from = MEDICAL_MODELS[state.index], to = MEDICAL_MODELS[state.next];
      const index = state.blend < .5 ? state.index : state.next;
      if (index !== labelIndex) { labelIndex = index; setScene(index); }
      // Use the object's full morph phase, rather than swapping text at its midpoint.
      if (!compactOnIPad) captionSpans.forEach((caption, i) => {
        const presence = motion.matches ? Number(i === index)
          : i === state.index ? 1 - state.blend : i === state.next ? state.blend : 0;
        const offset = motion.matches ? 0 : i === state.index ? -3 * state.blend : 3 * (1 - presence);
        caption.style.setProperty('--caption-presence', presence.toFixed(4));
        caption.style.setProperty('--caption-blur', `${((1 - presence) ** 2 * 5).toFixed(3)}px`);
        caption.style.setProperty('--caption-offset', `${offset.toFixed(3)}px`);
      });
      canvas!.dataset.object = MEDICAL_MODELS[index].id;
      canvas!.dataset.phase = state.blend > 0 ? 'morphing' : 'holding';
      ctx.clearRect(0, 0, width, height);
      const angle = .68 + (motion.matches ? 0 : elapsed * Math.PI * 2 / 14);
      const scale = Math.min(width, height) * .405;
      const screen = (p: Vec3) => { const v = projectMedical(p, angle); return { x: width * .5 + v.x * scale, y: height * .49 + v.y * scale, depth: v.depth }; };

      // Outlines clarify the resting instruments; the same particles carry the morph.
      const wireOpacity = state.blend === 0 ? .16 : .16 * (Math.max(0, 1 - state.blend * 4) + Math.max(0, (state.blend - .75) * 4));
      const wire = state.blend < .5 ? from : to;
      ctx.lineWidth = .5; ctx.strokeStyle = `rgba(168,196,242,${wireOpacity})`;
      ctx.beginPath();
      for (const stroke of wire.strokes) stroke.points.forEach((p, i) => { const v = screen(p); i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y); });
      ctx.stroke();
      const stride = width < 140 ? 2 : 1;
      const points = from.particles.flatMap((p, i) => {
        if (i % stride) return [];
        const q = to.particles[i];
        return [{ ...screen(mix3(p.position, q.position, state.blend)), accent: p.accent + (q.accent - p.accent) * state.blend }];
      }).sort((a, b) => a.depth - b.depth);
      for (const p of points) {
        const depth = Math.max(0, Math.min(1, (p.depth + 1.2) / 2.4));
        const alpha = .24 + depth * .63;
        ctx.fillStyle = `rgba(${Math.round(226 - p.accent * 86)},${Math.round(235 - p.accent * 57)},255,${alpha})`;
        const radius = Math.max(.42, Math.min(.85, width / 315)) * (.8 + depth * .35);
        ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fill();
      }
      canvas!.dataset.ready = 'true';
    }
    function tick(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden || motion.matches) return;
      if (!last || now - last >= 1000 / 24) { elapsed += last ? Math.min((now - last) / 1000, .12) : 0; last = now; draw(); }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame); frame = 0; last = 0;
      if (disposed) return;
      canvas!.dataset.playing = String(visible && !document.hidden && !motion.matches);
      if (visible && !document.hidden) { draw(); if (!motion.matches) frame = requestAnimationFrame(tick); }
    }
    function resize() {
      const box = canvas!.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
      width = box.width; height = box.height; canvas!.width = Math.round(width * dpr); canvas!.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    function fitToCopy() {
      const caption = captionRef.current;
      if (disposed || !slot || !footerTop || !heading || !description || !caption || getComputedStyle(slot).display === 'none') return;
      const box = heading.getBoundingClientRect(), copy = description.getBoundingClientRect(), parent = footerTop.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(heading);
      const inkRight = Math.max(...Array.from(range.getClientRects()).filter(r => r.width > 1).map(r => r.right));
      slot.dataset.medicalSizing = compactOnIPad ? 'heading' : 'heading-and-description';
      if (compactOnIPad) {
        // Restore the original iPad composition, without the new desktop captions.
        const size = Math.max(96, box.height * 1.30);
        slot.style.setProperty('--medical-left', `${inkRight - parent.left + 8}px`);
        slot.style.setProperty('--medical-top', `${box.top - parent.top + (box.height - size) / 2}px`);
        slot.style.setProperty('--medical-size', `${size}px`);
        slot.style.setProperty('--medical-total-height', `${size}px`);
        return;
      }
      range.selectNodeContents(description);
      const copyRight = Math.max(inkRight, ...Array.from(range.getClientRects()).filter(r => r.width > 1).map(r => r.right));
      const contactLeft = footerTop.querySelector<HTMLElement>('.footer-contacts')?.getBoundingClientRect().left ?? parent.right;
      const copyGap = 32, contactGap = 18;
      const captionWidth = Math.min(232, Math.max(90, contactLeft - copyRight - copyGap - contactGap));
      slot.style.setProperty('--medical-caption-width', `${captionWidth}px`);
      // Overlapping grid items reserve the tallest of all four captions, avoiding jumps.
      const captionHeight = caption.getBoundingClientRect().height;
      const anchor = description.querySelector<HTMLElement>('[data-medical-caption-anchor]');
      const anchorLine = anchor?.getClientRects()[0];
      const captionLineHeight = parseFloat(getComputedStyle(caption).lineHeight);
      const copyLineHeight = parseFloat(getComputedStyle(description).lineHeight);
      const captionTop = anchorLine ? anchorLine.top + (anchorLine.height - captionLineHeight) / 2
        : copy.top + (copyLineHeight - captionLineHeight) / 2;
      const span = Math.max(62, captionTop - box.top - 24);
      // The model fills about three quarters of its square while turning.
      const size = Math.max(80, span * 1.30);
      const top = box.top + (span - size) / 2;
      const half = Math.max(captionWidth / 2, size * .4);
      const minCenter = copyRight + copyGap + half, maxCenter = contactLeft - contactGap - half;
      const center = maxCenter >= minCenter ? Math.max(minCenter, Math.min(maxCenter, inkRight + 28 + size / 2)) : (copyRight + contactLeft) / 2;
      slot.style.setProperty('--medical-left', `${center - size / 2 - parent.left}px`);
      slot.style.setProperty('--medical-top', `${top - parent.top}px`);
      slot.style.setProperty('--medical-size', `${size}px`);
      slot.style.setProperty('--medical-caption-top', `${captionTop - top}px`);
      slot.style.setProperty('--medical-total-height', `${captionTop + captionHeight - top}px`);
    }
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }); visibility.observe(canvas);
    const resizer = new ResizeObserver(resize); resizer.observe(canvas);
    const layout = new ResizeObserver(fitToCopy);
    for (const element of [footerTop, heading, description, captionRef.current]) if (element) layout.observe(element);
    document.addEventListener('visibilitychange', sync); motion.addEventListener('change', sync);
    fitToCopy(); resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); visibility.disconnect(); resizer.disconnect(); layout.disconnect();
      document.removeEventListener('visibilitychange', sync); motion.removeEventListener('change', sync);
    };
  }, []);

  return <figure className="medical-morph" aria-label={MEDICAL_MODELS[scene].label}>
    <canvas ref={canvasRef} className="medical-morph-canvas" aria-hidden="true" />
    <figcaption ref={captionRef} className="medical-morph-caption">
      {CAPTIONS.map((text, index) => <span key={text} className={index === scene ? 'is-current' : undefined} aria-hidden={index !== scene}>{text}</span>)}
    </figcaption>
  </figure>;
}
