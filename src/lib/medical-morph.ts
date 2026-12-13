/** Four sketched instruments, in world space: x/y on the floor, z vertical. */
export type Vec3 = [number, number, number];
type Stroke = { points: Vec3[]; accent: boolean };
export type Particle = { position: Vec3; accent: number };
export type MedicalModel = { id: string; label: string; strokes: Stroke[]; particles: Particle[] };
const TAU = Math.PI * 2;
export const MODEL_SECONDS = 8;
export const HOLD_SECONDS = 5.6;
export const PARTICLE_COUNT = 1440;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3) => mul(a, 1 / (Math.hypot(...a) || 1));
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Sketch {
  strokes: Stroke[] = [];
  line(points: Vec3[], accent = false) { this.strokes.push({ points, accent }); }
  curve(fn: (t: number) => Vec3, accent = false) { this.line(Array.from({ length: 41 }, (_, i) => fn(i / 40)), accent); }
  ring(c: Vec3, normal: Vec3, r: number, accent = false) {
    const n = unit(normal), u = unit(cross(n, Math.abs(n[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), v = cross(n, u);
    this.curve(t => add(c, add(mul(u, Math.cos(t * TAU) * r), mul(v, Math.sin(t * TAU) * r))), accent);
  }
  cylinder(a: Vec3, b: Vec3, r: number, accent = false) {
    const n = unit(mix3(a, b, 1).map((v, i) => v - a[i]) as Vec3);
    const u = unit(cross(n, Math.abs(n[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), v = cross(n, u);
    this.ring(a, n, r, accent); this.ring(b, n, r, accent);
    for (let i = 0; i < 6; i++) {
      const offset = add(mul(u, Math.cos(i * TAU / 6) * r), mul(v, Math.sin(i * TAU / 6) * r));
      this.line([add(a, offset), add(b, offset)], accent);
    }
  }
  box(c: Vec3, w: number, d: number, h: number, accent = false) {
    this.beam([c[0], c[1], c[2] - h / 2], [c[0], c[1], c[2] + h / 2], w, d, accent);
  }
  beam(a: Vec3, b: Vec3, w: number, d: number, accent = false) {
    const n = unit(b.map((v, i) => v - a[i]) as Vec3);
    const u = unit(cross(n, Math.abs(n[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), v = cross(n, u);
    const corners = (p: Vec3) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => add(p, add(mul(u, x * w / 2), mul(v, y * d / 2))));
    const aa = corners(a), bb = corners(b);
    this.line([...aa, aa[0]], accent); this.line([...bb, bb[0]], accent);
    for (let i = 0; i < 4; i++) this.line([aa[i], bb[i]], accent);
  }
  rollingBase() {
    this.cylinder([0, 0, 5], [0, 0, 12], 9);
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5, end: Vec3 = [Math.cos(a) * 31, Math.sin(a) * 31, 5];
      this.beam([0, 0, 8], end, 4, 3);
      this.cylinder([end[0] - 2, end[1], 3], [end[0] + 2, end[1], 3], 3.1);
    }
  }
}

function chair() {
  const s = new Sketch();
  s.box([-3, 0, 4], 51, 39, 8); s.box([-3, 0, 8.5], 42, 30, 1);
  s.cylinder([-7, 0, 9], [-7, 0, 29], 8); s.ring([-7, 0, 19], [0, 0, 1], 10);
  s.box([-3, 0, 34], 34, 30, 9, true);
  s.beam([-20, 0, 37], [-42, 0, 74], 30, 7, true);
  s.beam([-43, 0, 75], [-48, 0, 82], 7, 4);
  s.box([-49, 0, 85], 15, 21, 7, true);
  s.beam([13, 0, 33], [36, 0, 20], 29, 7, true); s.box([42, 0, 19], 13, 26, 5, true);
  for (const side of [-1, 1]) {
    s.beam([-12, side * 14, 35], [-12, side * 21, 46], 3, 3);
    s.beam([-15, side * 21, 47], [10, side * 21, 47], 6, 4, true);
  }
  s.cylinder([-25, 26, 6], [-25, 26, 97], 2);
  s.beam([-25, 26, 97], [3, 26, 103], 4, 4); s.ring([3, 26, 103], [0, 1, 0], 4);
  s.beam([3, 26, 103], [20, 9, 92], 3, 3);
  s.cylinder([20, 9, 90], [20, 9, 95], 11, true);
  for (const x of [15, 25]) s.ring([x, 9, 90], [0, 0, 1], 3, true);
  s.beam([0, -12, 15], [6, -34, 27], 3, 3); s.cylinder([6, -34, 27], [6, -34, 57], 2);
  s.box([10, -34, 59], 23, 15, 4, true);
  for (let i = 0; i < 3; i++) s.curve(t => [5 + i * 5 + Math.sin(t * Math.PI) * 3, -40, 57 - t * 24]);
  return s;
}

function microscope() {
  const s = new Sketch(); s.rollingBase();
  s.cylinder([0, 0, 12], [0, 0, 79], 4); s.cylinder([0, 0, 48], [0, 0, 56], 6);
  s.cylinder([-4, 0, 81], [4, 0, 81], 7);
  s.beam([0, 0, 82], [27, 0, 101], 7, 7); s.cylinder([24, -4, 101], [24, 4, 101], 6);
  s.beam([27, 0, 101], [46, 0, 85], 6, 6);
  s.cylinder([39, 0, 83], [51, 0, 76], 10, true);
  s.cylinder([46, 0, 75], [46, 0, 62], 5, true); s.ring([46, 0, 62], [0, 0, 1], 7, true);
  for (const y of [-6, 6]) {
    s.cylinder([49, y, 83], [59, y, 91], 3.5, true);
    s.ring([59, y, 91], [1, 0, 1], 4.8, true);
    s.cylinder([43, y * 1.7, 79], [43, y * 2.3, 79], 3.5);
    s.line([[46, y * 1.5, 77], [55, y * 2.4, 73], [53, y * 2.4, 67]], true);
  }
  s.curve(t => [46 - 46 * t, 9 + Math.sin(t * Math.PI) * 7, 87 + Math.sin(t * Math.PI) * 21 - 29 * t]);
  s.box([-8, 0, 40], 7, 13, 16); s.ring([-12, 0, 40], [1, 0, 0], 3);
  return s;
}

function ultrasound() {
  const s = new Sketch();
  s.box([0, 0, 10], 43, 37, 6);
  for (const x of [-17, 17]) for (const y of [-14, 14]) s.cylinder([x - 2, y, 4], [x + 2, y, 4], 4);
  s.box([0, 5, 31], 28, 25, 34); s.box([0, 5, 51], 18, 21, 9);
  s.box([0, -2, 61], 44, 35, 5, true);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) s.box([-15 + i * 4.5, -10 + row * 4, 64], 2.3, 2, .7);
  s.ring([0, -15, 64], [0, 0, 1], 3, true);
  for (const x of [-16, 16]) s.cylinder([x, 8, 64], [x, 8, 66], 2.5, true);
  s.box([0, 9, 71], 7, 7, 15); s.box([0, 9, 93], 44, 7, 32, true);
  s.line([[-19, 5, 80], [19, 5, 80], [19, 5, 106], [-19, 5, 106], [-19, 5, 80]], true);
  for (let i = 0; i < 6; i++) s.curve(t => [Math.sin((t - .5) * 1.25) * (10 + i * 2), 4.8, 102 - Math.cos((t - .5) * 1.25) * (6 + i * 3)], i % 2 === 0);
  for (let i = 0; i < 4; i++) s.line([[-9, -7.6, 25 + i * 4], [9, -7.6, 25 + i * 4]]);
  s.ring([27, -4, 61], [0, 0, 1], 5); s.cylinder([27, -4, 49], [27, -4, 65], 2.7, true);
  s.box([27, -4, 68], 8, 5, 5, true);
  s.curve(t => [27 + Math.sin(t * Math.PI) * 9, -4 + t * 14, 49 - Math.sin(t * Math.PI) * 24]);
  return s;
}

function lamp() {
  const s = new Sketch(); s.rollingBase();
  s.cylinder([0, 0, 12], [0, 0, 86], 3.2); s.cylinder([0, 0, 53], [0, 0, 62], 5.5);
  s.ring([0, 0, 84], [0, 0, 1], 5);
  s.beam([0, 0, 87], [27, 0, 106], 5, 5); s.cylinder([24, -4, 106], [24, 4, 106], 5);
  s.beam([27, 0, 106], [47, 0, 94], 4, 4);
  const c: Vec3 = [44, -1, 78], n: Vec3 = [0, -.8, .6], u: Vec3 = [1, 0, 0], v: Vec3 = [0, .6, .8];
  s.line([[47, 0, 94], [56, 0, 97], [65, 0, 85]], true);
  s.cylinder(add(c, mul(n, -3)), add(c, mul(n, 3)), 24, true);
  s.ring(add(c, mul(n, 3.2)), n, 21, true);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, center = add(add(c, mul(n, 3.4)), add(mul(u, Math.cos(a) * 13), mul(v, Math.sin(a) * 13)));
    s.ring(center, n, 5.2, true); s.ring(center, n, 2.5);
  }
  s.cylinder(add(c, mul(n, 3)), add(c, mul(n, 14)), 2.5, true);
  s.ring(add(c, mul(n, 14)), n, 4, true);
  return s;
}

function model(id: string, label: string, sketch: Sketch): MedicalModel {
  const all = sketch.strokes.flatMap(s => s.points);
  const min = [0, 1, 2].map(i => Math.min(...all.map(p => p[i])));
  const max = [0, 1, 2].map(i => Math.max(...all.map(p => p[i])));
  const scale = 1.7 / Math.max(...max.map((v, i) => v - min[i]));
  const normalize = (p: Vec3): Vec3 => p.map((v, i) => (v - (max[i] + min[i]) / 2) * scale) as Vec3;
  const strokes = sketch.strokes.map(s => ({ ...s, points: s.points.map(normalize) }));
  const segments = strokes.flatMap(s => s.points.slice(1).map((p, i) => ({ a: s.points[i], b: p, length: Math.hypot(...p.map((v, k) => v - s.points[i][k])), accent: Number(s.accent) })));
  const total = segments.reduce((sum, s) => sum + s.length, 0);
  const particles: Particle[] = []; let index = 0, before = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const distance = (i + .5) / PARTICLE_COUNT * total;
    while (index < segments.length - 1 && before + segments[index].length < distance) before += segments[index++].length;
    const s = segments[index]; particles.push({ position: mix3(s.a, s.b, (distance - before) / (s.length || 1)), accent: s.accent });
  }
  // Match vertical bands and angular order: parts rebuild without a random explosion.
  const order = (p: Vec3) => Math.floor((p[2] + 1) * 18) * 20 + Math.atan2(p[1], p[0]) + Math.hypot(p[0], p[1]) * .2;
  particles.sort((a, b) => order(a.position) - order(b.position));
  return { id, label, strokes, particles };
}

export const MEDICAL_MODELS = [
  model('chair', 'Медицинское кресло', chair()),
  model('microscope', 'Медицинский микроскоп', microscope()),
  model('ultrasound', 'УЗИ-аппарат', ultrasound()),
  model('lamp', 'Хирургический светильник', lamp()),
];

export function morphState(seconds: number) {
  const cycle = ((seconds % (MODEL_SECONDS * 4)) + MODEL_SECONDS * 4) % (MODEL_SECONDS * 4);
  const index = Math.floor(cycle / MODEL_SECONDS), within = cycle % MODEL_SECONDS;
  const linear = Math.max(0, (within - HOLD_SECONDS) / (MODEL_SECONDS - HOLD_SECONDS));
  return { index, next: (index + 1) % 4, blend: linear * linear * (3 - 2 * linear) };
}

export function projectMedical(p: Vec3, angle: number) {
  const x = p[0] * Math.cos(angle) - p[1] * Math.sin(angle);
  const y = p[0] * Math.sin(angle) + p[1] * Math.cos(angle);
  return { x, y: -p[2] * Math.cos(.4) + y * Math.sin(.4), depth: y * Math.cos(.4) + p[2] * Math.sin(.4) };
}
