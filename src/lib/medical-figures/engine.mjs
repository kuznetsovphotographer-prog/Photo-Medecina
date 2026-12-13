// Build-time geometry only. The browser receives finished SVG paths, not the kit.
import * as k from './kit/iso-kit.mjs';
import * as G from './kit/lathe.mjs';
import * as A from './kit/audit.mjs';

export function createScene(label, { azimuth = 43, elevation = 28 } = {}) {
  const operations = [];
  const extremes = [];
  const vectors = { focus: [0, 0, 7], optics: [0, 5, 0], objective: [0, 0, -6], lift: [0, 0, 7] };
  const clipPrefix = 'mf-' + Array.from(label).reduce((sum, character) => sum + character.codePointAt(0), 0) + '-';
  const include = (from, to) => {
    for (const x of [from[0], to[0]]) for (const y of [from[1], to[1]]) for (const z of [from[2], to[2]]) extremes.push([x, y, z]);
  };
  const put = (name, center, paths, shape, material, motion = '') => operations.push({ name, center, paths, shape, material, motion });
  const scene = {
    slab(name, plan, z, height, material = 'paper', motion = '') {
      extremes.push(...k.boxCorners(plan, z, z + height));
      put(name, [plan.x + plan.w / 2, plan.y + plan.d / 2, z + height / 2], P => k.slabOf(plan, z, height, P, 3, Math.min(.65, height * .18)), A.slab(plan, z, height, { name }, 3), material, motion);
    },
    cyl(name, x, y, radius, z, height, material = 'paper', motion = '') {
      include([x - radius, y - radius, z], [x + radius, y + radius, z + height]);
      put(name, [x, y, z + height / 2], P => k.cylinder(x, y, radius, z, height, P, radius > 10 ? 40 : 24, Math.min(.45, height * .15)), A.cylinder(x, y, radius, z, height, { name }), material, motion);
    },
    rod(name, from, to, radius, material = 'metal', motion = '') {
      const F = G.frameAlong(from, G.sub3(to, from));
      const length = G.len3(G.sub3(to, from));
      include(from.map((n, i) => Math.min(n, to[i]) - radius), from.map((n, i) => Math.max(n, to[i]) + radius));
      put(name, G.lerp3(from, to, .5), P => G.disc(0, length, radius, F, P, { steps: radius > 9 ? 40 : 24 }), A.disc(F, 0, length, radius, { name }), material, motion);
    },
    slide(name, from, to, radius, material = 'metal', motion = 'focus') {
      const F = G.frameAlong(from, G.sub3(to, from));
      const length = G.len3(G.sub3(to, from));
      const stroke = G.len3(vectors[motion]);
      include(from.map((n, i) => Math.min(n, to[i]) - radius), from.map((n, i) => Math.max(n, to[i]) + radius + stroke));
      const id = clipPrefix + name;
      const operation = { name, center: G.lerp3(from, to, .5), shape: A.slide(F, 0, length, radius, { name }), material, motion };
      operation.svg = P => {
        const rod = G.rodOut(F, 0, length, radius, P, { stroke });
        return '<clipPath id="' + id + '"><path data-hold="" d="' + rod.clip + '"/></clipPath><g clip-path="url(#' + id + ')">' + k.solidSvg(rod.paths, { tone: 'mid', crease: 'faint', className: 'mf-material--' + material }) + '</g>';
      };
      operations.push(operation);
    },
    ring(name, from, to, innerRadius, outerRadius, material = 'metal', motion = '') {
      const F = G.frameAlong(from, G.sub3(to, from));
      const length = G.len3(G.sub3(to, from));
      include(from.map((n, i) => Math.min(n, to[i]) - outerRadius), from.map((n, i) => Math.max(n, to[i]) + outerRadius));
      put(name, G.lerp3(from, to, .5), P => G.ringBand(0, length, innerRadius, outerRadius, F, P, { steps: 32 }), A.ring(F, 0, length, innerRadius, outerRadius, { name }), material, motion);
    },
    ball(name, center, radius, material = 'paper', motion = '') {
      include(center.map(n => n - radius), center.map(n => n + radius));
      put(name, center, P => G.sphereOf(center, radius, P, { steps: 40 }), A.ball(center, radius, { name }), material, motion);
    },
    prism(name, from, to, polygon, material = 'paper', motion = '') {
      const F = G.frameAlong(from, G.sub3(to, from));
      const length = G.len3(G.sub3(to, from));
      const radius = Math.max(...polygon.map(p => Math.hypot(...p)));
      include(from.map((n, i) => Math.min(n, to[i]) - radius), from.map((n, i) => Math.max(n, to[i]) + radius));
      put(name, G.lerp3(from, to, .5), P => G.prismOf(F, polygon, 0, length, P), A.prism(F, polygon, 0, length, { name }), material, motion);
    },
    seam(name, plan, z) {
      operations.push({ name, center: [plan.x + plan.w / 2, plan.y + plan.d / 2, z], detail: P => k.lineSvg(k.planOutline(plan, z, P, 3), { tone: 'faint' }) });
    },
    detail(name, points, closed = true, material = 'ink') {
      operations.push({ name, center: points.reduce((acc, point) => acc.map((n, i) => n + point[i] / points.length), [0, 0, 0]), detail: P => k.lineSvg(k.pathOf(points.map(p => k.iso(p, P)), closed), { tone: material === 'blue' ? 'blue' : 'lo' }) });
    },
    knurl(name, from, to, radius, count = 16) {
      const F = G.frameAlong(from, G.sub3(to, from));
      const length = G.len3(G.sub3(to, from));
      operations.push({ name, center: G.lerp3(from, to, .5), detail: P => k.fadedSvg(G.ribsOf(F, 0, length, radius, count, P, { fade: [.04, .4], seams: true }), { tone: 'lo' }) });
    },
    finish({ audit = false } = {}) {
      const P = k.fitProjection(extremes, 320, 260, { pad: 13, azimuth, elevation });
      /** @type {any} */
      const R = A.recorder(P, { ground: shape => A.boundsOf(shape).min[2] <= .15 });
      const details = [];
      for (const operation of operations) {
        if (operation.detail) { details.push(operation); continue; }
        const shape = R.solid(operation.shape);
        const svg = operation.svg ? operation.svg(P) : k.solidSvg(operation.paths(P), { tone: operation.material === 'ink' ? 'hi' : 'mid', crease: 'faint', className: 'mf-material--' + operation.material });
        R.put({ name: operation.name, at: operation.center, piece: operation.motion || 'fixed', move: vectors[operation.motion] || [0, 0, 0], svg, motion: operation.motion, shapes: [shape] });
      }
      // Solve the actual overlaps from the exact shapes used to draw each part.
      const frames = Array.from({ length: 11 }, (_, index) => ({ label: 'stroke ' + index * 10 + '%', shares: Object.fromEntries(Object.keys(vectors).map(name => [name, index / 10])) }));
      A.settle(R, P, { states: frames });
      if (audit) A.auditOrExit(R, P, { argv: ['--audit'], frames, apart: true });
      const items = [...R.items];
      // Closed face trim follows its supporting solid in painter order.
      for (const detail of details) items.push({ name: detail.name, key: k.depthOf(detail.center, P) + .025, svg: detail.detail(P), motion: '' });
      items.sort((a, b) => a.key - b.key);
      const body = items.map(item => '<g data-part="' + item.name + '"' + (item.motion ? ' data-motion="' + item.motion + '"' : '') + '>' + item.svg + '</g>').join('');
      const origin = k.iso([0, 0, 0], P);
      const motion = Object.fromEntries(Object.entries(vectors).map(([name, vector]) => {
        const projected = k.iso(vector, P);
        return [name, [projected[0] - origin[0], projected[1] - origin[1]]];
      }));
      return { label, width: 320, height: 260, parts: R.solids.length, body, motion };
    },
  };
  return scene;
}
