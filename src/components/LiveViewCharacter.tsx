import { useEffect, useRef, useState } from 'react';
import { drawDentalChair } from '../lib/live-view-chair';

type XY = [number, number];
type Key = { points: XY[]; center: XY; row: number; column: number };
const TAU = Math.PI * 2;
const DURATION = 12;
const LABELS = ['Снимаем', 'Кадр уже на экране', 'Корректируем вместе'];
const basePoint = (u: number, t: number): XY => [48 - t * 30 + (224 + t * 60) * u, 158 + t * 62];
const keys: Key[] = Array.from({ length: 33 }, (_, i) => {
  const row = Math.floor(i / 11), column = i % 11, u = .075 + column * .078, t = .15 + row * .16;
  return { row, column, center: basePoint(u + .027, t + .045), points: [basePoint(u, t), basePoint(u + .055, t), basePoint(u + .055, t + .1), basePoint(u, t + .1), basePoint(u, t)] };
});
const rect = (x: number, y: number, w: number, h: number): XY[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const curve = (map: (t: number) => XY, count = 40): XY[] => Array.from({ length: count + 1 }, (_, i) => map(i / count));
const circle = (x: number, y: number, rx: number, ry = rx) => curve(t => [x + Math.cos(t * TAU) * rx, y + Math.sin(t * TAU) * ry]);

export default function LiveViewCharacter() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionQuery = useRef<MediaQueryList | null>(null);
  const [status, setStatus] = useState({ scene: 0, reduced: false });

  useEffect(() => {
    const canvas = canvasRef.current, context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ctx = context, region = canvas.closest('section');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.current = motion;
    let width = 0, height = 0, scale = 1, offsetX = 0, offsetY = 0;
    let frame = 0, last = 0, elapsed = 0, scene = -1, visible = false, disposed = false;
    let pointerX = 0, pointerY = 0, targetX = 0, targetY = 0, hoverKey = -1, pressedAt = -10;

    function dotted(points: XY[], accent: boolean | number = false, alpha = .75, radius = .85, spacing = 3.1) {
      const tint = typeof accent === 'number' ? accent : accent ? 1 : 0;
      const color = `${Math.round(225 - tint * 111)},${Math.round(235 - tint * 73)},255`;
      ctx.strokeStyle = `rgba(${color},${alpha * (.13 + tint * .08)})`;
      ctx.lineWidth = .55; ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      ctx.fillStyle = `rgba(${color},${alpha})`;
      ctx.beginPath();
      // Carry spacing across segments, so curves and long edges use the same dots.
      let carry = 0;
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1], dx = points[i][0] - x, dy = points[i][1] - y, length = Math.hypot(dx, dy);
        if (!length) continue;
        for (let distance = carry; distance < length; distance += spacing) {
          const px = x + dx * distance / length, py = y + dy * distance / length;
          ctx.moveTo(px + radius, py); ctx.arc(px, py, radius, 0, TAU);
        }
        carry = (carry - length % spacing + spacing) % spacing;
      }
      ctx.fill();
    }
    function face(time: number, alpha: number) {
      const wink = motion.matches ? 0 : Math.exp(-Math.pow((time - .78) / .2, 4));
      const smile = .45 + wink * .55;
      for (const [i, x] of [132, 188].entries()) {
        const openness = i === 1 ? 1 - wink * .96 : 1;
        if (openness < .3) dotted(curve(t => [x - 11 + t * 22, 72 + Math.sin(t * Math.PI) * 3]), true, alpha, 1.1);
        else {
          dotted(circle(x, 72, 11, 15 * openness), true, alpha, 1.1);
          dotted(circle(x + pointerX * 3, 73 + pointerY * 2, 3.2, 5 * openness), false, alpha, 1);
        }
        dotted(curve(t => [x - 10 + t * 20, 49 - Math.sin(t * Math.PI) * (2 + wink * (i ? 3 : 0))]), false, alpha * .5);
      }
      dotted(curve(t => [133 + t * 54, 101 + Math.sin(t * Math.PI) * (8 + smile * 9)]), false, alpha, 1);
      dotted(curve(t => [133 + t * 54, 101 + Math.sin(t * Math.PI) * 3]), false, alpha * .7);
      if (wink > .1) for (const x of [116, 204]) dotted(circle(x, 94, 3.5, 1.5), true, alpha * wink * .6);
    }
    function camera(time: number, alpha: number) {
      dotted([[117, 61], [137, 61], [143, 52], [177, 52], [183, 61], [203, 61], [203, 113], [117, 113], [117, 61]], false, alpha);
      dotted(circle(160, 86, 19), true, alpha, 1);
      const flash = Math.max(0, 1 - Math.abs(time - 2.65) / .35);
      dotted(circle(160, 86, 11 - flash * 7), false, alpha, .95);
      for (let i = 0; i < 6; i++) {
        const angle = i * TAU / 6 + flash * .3;
        dotted([[160 + Math.cos(angle) * (5 - flash * 3), 86 + Math.sin(angle) * (5 - flash * 3)], [160 + Math.cos(angle + .35) * 17, 86 + Math.sin(angle + .35) * 17]], true, alpha * .45);
      }
      dotted(rect(187, 40, 18, 11), false, alpha * .75);
      dotted([[196, 51], [196, 61]], false, alpha * .6);
      if (flash > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(59, 25, 202, 122); ctx.clip();
        const glow = ctx.createRadialGradient(196, 45, 2, 196, 45, 34);
        glow.addColorStop(0, `rgba(240,247,255,${flash * .9})`); glow.addColorStop(.25, `rgba(162,196,255,${flash * .5})`); glow.addColorStop(1, 'rgba(114,162,255,0)');
        ctx.fillStyle = glow; ctx.fillRect(160, 25, 72, 56);
        ctx.fillStyle = `rgba(245,249,255,${flash})`; ctx.fillRect(188, 41, 16, 9);
        for (let i = 0; i < 8; i++) {
          const angle = i * TAU / 8;
          dotted([[196 + Math.cos(angle) * 16, 45 + Math.sin(angle) * 16], [196 + Math.cos(angle) * 29, 45 + Math.sin(angle) * 29]], false, flash, 1.15);
        }
        ctx.fillStyle = `rgba(155,190,255,${flash * .18})`; ctx.fillRect(59, 25, 202, 122); ctx.restore();
      }
    }
    function chairScene(saturation: number, time: number) {
      const opacity = .42 + saturation * .53;
      const ink = (alpha: number) => `rgba(${Math.round(225 - saturation * 111)},${Math.round(235 - saturation * 73)},255,${alpha * opacity})`;
      ctx.save(); ctx.translate(79, 54); ctx.scale(114 / 200, 76 / 132);
      drawDentalChair({
        p: (points, alpha = 1, radius = 1.25) => dotted(points, saturation, alpha * opacity, radius * 1.15, 5.4),
        c: (x, y, rx, ry = rx, alpha = 1, radius = 1.25) => dotted(circle(x, y, rx, ry), saturation, alpha * opacity, radius * 1.15, 5.4),
        q: curve,
        fill: (points, alpha = .25, gap = 5) => {
          ctx.save(); ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
          const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
          ctx.fillStyle = ink(alpha); ctx.beginPath();
          for (let y = Math.min(...ys); y <= Math.max(...ys); y += gap) for (let x = Math.min(...xs); x <= Math.max(...xs); x += gap) {
            ctx.moveTo(x + 1.1, y); ctx.arc(x, y, 1.1, 0, TAU);
          }
          ctx.fill(); ctx.restore();
        },
      }, time, { reduced: motion.matches, pointer: { x: pointerX, y: pointerY } });
      ctx.restore();
    }
    function editor(time: number, editing: boolean) {
      const reveal = motion.matches || editing ? 1 : Math.min(1, time / .65);
      ctx.save(); ctx.beginPath(); ctx.rect(65, 31, 190, 110 * reveal); ctx.clip();
      dotted(rect(71, 33, 178, 106), true, .8);
      dotted([[71, 47], [249, 47]], false, .4);
      for (const x of [79, 86, 93]) dotted(circle(x, 40, 1), x === 79, .6, .65);
      dotted(rect(78, 53, 116, 78), false, .4);
      if (editing) {
        const split = motion.matches ? .65 : .48 + Math.sin(time * 1.4) * .24;
        ctx.save(); ctx.beginPath(); ctx.rect(79, 54, 114 * split, 76); ctx.clip(); chairScene(0, 4 + time); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(79 + 114 * split, 54, 114 * (1 - split), 76); ctx.clip(); chairScene(1, 4 + time); ctx.restore();
        dotted([[79 + 114 * split, 55], [79 + 114 * split, 129]], true, .8, .65);
        dotted(circle(79 + 114 * split, 91, 2.5), true, .9, .85);
      } else chairScene(0, time);
      for (let i = 0; i < 9; i++) {
        const x = 203 + i * 4.4, height = 4 + Math.sin(i * .7) ** 2 * 20;
        dotted([[x, 85], [x, 85 - height]], i > 3, .55, .65);
      }
      for (let i = 0; i < 3; i++) {
        const y = 97 + i * 13, progress = !editing || motion.matches ? .55 : .5 + Math.sin(time * 1.4 + i * 1.2) * .28;
        dotted([[204, y], [240, y]], false, .55);
        dotted(circle(204 + progress * 36, y, 2.4), true, .95, .85);
      }
      if (editing && (time > 2.5 || motion.matches)) dotted([[223, 132], [227, 136], [236, 128]], true, .95, .9);
      ctx.restore();
    }
    function draw() {
      if (width < 1 || height < 1) return;
      const time = motion.matches ? 7 : elapsed % DURATION, current = Math.floor(time / 4), within = time % 4;
      if (scene !== current) {
        scene = current; canvas!.dataset.scene = String(current);
        if (region) region.dataset.storyStep = String(current + 1);
        setStatus({ scene: current, reduced: motion.matches });
      }
      pointerX += (targetX - pointerX) * .12; pointerY += (targetY - pointerY) * .12;
      ctx.clearRect(0, 0, width, height);
      ctx.save(); ctx.translate(offsetX, offsetY); ctx.scale(scale, scale);
      // All chassis edges are fixed and symmetric: the character never tilts.
      dotted(rect(48, 14, 224, 144), false, .7);
      dotted(rect(58, 24, 204, 124), true, .8);
      dotted([[48, 158], [18, 220], [302, 220], [272, 158]], true, .85);
      dotted([[18, 220], [18, 225], [302, 225], [302, 220]], false, .6);
      dotted(circle(160, 19, 1), true, .9);

      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const wave = current === 2 && !motion.matches ? Math.max(0, Math.sin(within * 5 - key.column * .75 - key.row * .8) - .65) / .35 : 0;
        const capture = current === 0 && key.column === 10 && Math.abs(within - 2.65) < .18;
        const reaction = !motion.matches && hoverKey === i ? Math.max(.6, 1 - (elapsed - pressedAt) * 2) : 0;
        const strength = Math.max(wave, capture ? 1 : 0, reaction);
        const points: XY[] = key.points.map(([x, y]) => [x, y + strength * 1.7]);
        if (strength > .1) {
          ctx.fillStyle = `rgba(114,162,255,${strength * .11})`; ctx.beginPath();
          points.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill();
        }
        dotted(points, strength > .1, .4 + strength * .6, strength > .3 ? 1 : .7);
      }
      dotted([basePoint(.37, .72), basePoint(.63, .72), basePoint(.63, .94), basePoint(.37, .94), basePoint(.37, .72)], false, .6);
      if (current === 0) {
        const change = Math.min(1, Math.max(0, (within - 1.45) / .4));
        if (change < 1) face(within, 1 - change);
        if (change > 0) camera(within, change);
      } else editor(within, current === 2);
      ctx.restore();
      canvas!.dataset.ready = 'true'; canvas!.dataset.subject = 'dental-chair';
    }
    function tick(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      if (motion.matches) { sync(); return; }
      if (!last || now - last >= 1000 / 24) {
        elapsed += last ? Math.min((now - last) / 1000, .1) : 0;
        last = now; draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame); frame = 0; last = 0;
      if (disposed) return;
      if (motion.matches) { hoverKey = -1; pointerX = pointerY = targetX = targetY = 0; }
      canvas!.dataset.playing = String(visible && !document.hidden && !motion.matches);
      setStatus({ scene: motion.matches ? 1 : Math.max(0, scene), reduced: motion.matches });
      if (visible && !document.hidden) { draw(); if (!motion.matches) frame = requestAnimationFrame(tick); }
    }
    function resize() {
      const box = canvas!.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
      width = box.width; height = box.height; canvas!.width = Math.round(width * dpr); canvas!.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scale = Math.min(width / 320, height / 240); offsetX = (width - 320 * scale) / 2; offsetY = (height - 240 * scale) / 2;
      draw();
    }
    function move(event: PointerEvent) {
      if (motion.matches) return;
      const box = canvas!.getBoundingClientRect(), x = (event.clientX - box.left - offsetX) / scale, y = (event.clientY - box.top - offsetY) / scale;
      targetX = Math.max(-1, Math.min(1, (x - 160) / 120)); targetY = Math.max(-1, Math.min(1, (y - 80) / 90));
      hoverKey = keys.findIndex(key => Math.abs(key.center[0] - x) < 8 && Math.abs(key.center[1] - y) < 6);
      canvas!.dataset.activeKey = String(hoverKey);
    }
    function leave() { targetX = targetY = 0; hoverKey = -1; canvas!.dataset.activeKey = '-1'; }
    function press(event: PointerEvent) { move(event); pressedAt = elapsed; }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }); observer.observe(canvas);
    const resizer = new ResizeObserver(resize); resizer.observe(canvas);
    canvas.addEventListener('pointermove', move, { passive: true }); canvas.addEventListener('pointerdown', press, { passive: true }); canvas.addEventListener('pointerleave', leave);
    motion.addEventListener('change', sync); document.addEventListener('visibilitychange', sync); resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resizer.disconnect(); motionQuery.current = null;
      canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointerleave', leave);
      motion.removeEventListener('change', sync); document.removeEventListener('visibilitychange', sync); if (region) delete region.dataset.storyStep;
    };
  }, []);

  return <figure className="live-view-character">
    <div className="live-story-viewport">
      <canvas ref={canvasRef} className="live-story-canvas" aria-hidden="true" />

    </div>
    <figcaption>{status.reduced ? 'Кадр виден сразу' : LABELS[status.scene]}</figcaption>
  </figure>;
}
