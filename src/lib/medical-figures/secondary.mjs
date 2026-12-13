/*
 * Three compact Anatomy Figures. These are physical miniature scenes rather
 * than rotated flat icons. Coordinates are shared with the scene recorder:
 * x/y on the floor, z up; every surface detail belongs to a solid underneath.
 *
 * Parts, before geometry:
 * team: plinth; three waist-up uniform mannequins, sleeves/cuffs/hands,
 *       necks/heads, collars, button plackets, pockets and badge hardware;
 *       a portrait camera with a telescopic height carriage.
 * interior: cutaway room; drawer cabinet, counter, sink and faucet; lift chair,
 *       back/head/leg pads and armrests; monitor; wheeled instrument trolley.
 * studio: paper sweep and roll; two backdrop supports; octagonal softboxes,
 *       yokes, telescopic stands and tripod feet; a standing portrait subject
 *       with simple clothing, shoes and collar; a tripod-mounted camera.
 */

const rectangle = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
const octagon = (radius) => Array.from({ length: 8 }, (_, i) => {
  const a = Math.PI / 8 + i * Math.PI / 4;
  return [Math.cos(a) * radius, Math.sin(a) * radius];
});

// A front-facing part, drawn in its actual x/z plane and extruded toward +y.
// The engine's +y frame has radial axes -x,+z.
function frontPart(s, name, x, y, z, outline, thickness, material = 'paper', motion = '') {
  s.prism(name, [x, y, z], [x, y + thickness, z], outline.map(([u, v]) => [-u, v]), material, motion);
}

function uniformBust(s, name, x, y, z, material) {
  s.cyl(`${name}-display-post`, x, y, 3.2, 4, z - 4, 'metal');
  s.slab(`${name}-waist`, { x: x - 11, y: y - 6.5, w: 22, d: 13, r: 3 }, z, 4, material);
  s.slab(`${name}-scrub-body`, { x: x - 14, y: y - 7, w: 28, d: 14, r: 3 }, z + 4, 29, material);

  s.cyl(`${name}-neck`, x, y, 3.2, z + 33, 6, 'paper');
  s.ball(`${name}-head`, [x, y, z + 47.2], 8.2, 'paper');

  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'left' : 'right';
    const armX = x + side * 18.5;
    s.cyl(`${name}-${sideName}-sleeve`, armX, y, 4.5, z + 16, 16, material);
    s.cyl(`${name}-${sideName}-cuff`, armX, y, 4.65, z + 13, 3, 'paper');
    s.ball(`${name}-${sideName}-hand`, [armX, y, z + 9.9], 3.1, 'paper');
  }

  // Real raised collar leaves and a narrow stitched placket.
  frontPart(s, `${name}-collar-left`, x, y + 7, z + 29,
    [[-8, 3], [-3, 4], [0, -2], [-3, -5]], 0.7, 'paper');
  frontPart(s, `${name}-collar-right`, x, y + 7, z + 29,
    [[3, 4], [8, 3], [3, -5], [0, -2]], 0.7, 'paper');
  s.slab(`${name}-placket`, { x: x - 0.8, y: y + 7, w: 1.6, d: 0.7, r: 0.2 }, z + 8, 16, material);
  for (const dz of [11, 17, 23]) {
    s.rod(`${name}-button-${dz}`, [x, y + 7.7, z + dz], [x, y + 8.15, z + dz], 0.65, 'metal');
  }
  for (const dx of [-8, 4]) {
    s.slab(`${name}-pocket-${dx}`, { x: x + dx, y: y + 7, w: 5.5, d: 0.7, r: 0.5 }, z + 8, 5.5, material);
    s.detail(`${name}-pocket-trim-${dx}`, [
      [x + dx + 0.7, y + 7.72, z + 12.8],
      [x + dx + 4.8, y + 7.72, z + 12.8],
      [x + dx + 4.8, y + 7.72, z + 9],
      [x + dx + 0.7, y + 7.72, z + 9],
    ], true, 'metal');
  }
  s.slab(`${name}-badge-clip`, { x: x + 5, y: y + 7, w: 1.5, d: 0.9, r: 0.3 }, z + 25.5, 2.5, 'metal');
  s.slab(`${name}-badge`, { x: x + 3.4, y: y + 7.9, w: 5.2, d: 0.45, r: 0.5 }, z + 22, 4.5, 'paper');
}

export function buildTeam(s) {
  s.slab('team-display-plinth', { x: -62, y: -26, w: 124, d: 90, r: 6 }, 0, 4, 'paper');
  s.seam('team-plinth-inset', { x: -59, y: -23, w: 118, d: 84, r: 4 }, 4);
  uniformBust(s, 'team-left', -37, -5, 15, 'metal');
  uniformBust(s, 'team-centre', 0, 5, 20, 'blue');
  uniformBust(s, 'team-right', 37, -5, 15, 'paper');

  // A compact portrait camera on a genuine sliding height collar. Its mast
  // stays fixed; the sleeve and every camera part share the same live offset.
  const cx = 0, cy = 48;
  s.cyl('team-camera-foot', cx, cy, 5.5, 4, 2, 'ink');
  s.cyl('team-camera-mast', cx, cy, 2.25, 6, 17, 'metal');
  s.slide('team-camera-height-sleeve', [cx, cy, 23], [cx, cy, 30], 1.35, 'metal', 'focus');
  s.slab('team-camera-shoe', { x: cx - 4, y: cy - 3, w: 8, d: 6, r: 1 }, 30, 2, 'ink', 'focus');
  s.slab('team-camera-body', { x: cx - 6, y: cy - 3.5, w: 12, d: 7, r: 1.5 }, 32, 8, 'ink', 'focus');
  s.rod('team-camera-lens', [cx, cy - 3.5, 36], [cx, cy - 8, 36], 3.1, 'metal', 'focus');
  s.rod('team-camera-optic', [cx, cy - 8, 36], [cx, cy - 8.6, 36], 2.65, 'glass', 'focus');
  s.slab('team-camera-finder', { x: cx - 2, y: cy - 1.5, w: 4, d: 3, r: 0.5 }, 40, 2.2, 'ink', 'focus');
}

export function chair(s) {
  s.slab('chair-floor-pedestal', { x: 0, y: 0, w: 28, d: 28, r: 7 }, 3, 4, 'metal');
  s.cyl('chair-lift-body', 14, 14, 6.5, 7, 12, 'paper');
  s.slide('chair-lift-ram', [14, 14, 19], [14, 14, 24], 3.8, 'metal', 'focus');
  s.slab('chair-seat-carriage', { x: 0, y: 1, w: 28, d: 27, r: 3 }, 24, 3, 'metal', 'focus');
  s.slab('chair-seat-pad', { x: -1, y: 1, w: 30, d: 28, r: 5 }, 27, 5, 'blue', 'focus');
  const length = Math.hypot(14, 26), ay = -14 / length, az = 26 / length;
  const vy = 26 / length, vz = 14 / length;
  const low = [14, -2, 35], high = [14, -16, 61];
  s.slab('chair-back-bracket', { x: 4, y: -2 - 2 * vy, w: 20, d: 3 + 2 * vy, r: 0 }, 24, 11 - 2 * vz, 'metal', 'focus');
  s.prism('chair-back-shell', low, high, rectangle(29, 4), 'metal', 'focus');
  s.prism('chair-back-pad', [14, low[1] + 4 * vy, low[2] + 4 * vz],
    [14, high[1] + 4 * vy, high[2] + 4 * vz], rectangle(28, 4), 'blue', 'focus');
  const headStart = [14, high[1] + ay * 6, high[2] + az * 6];
  const headEnd = [14, high[1] + ay * 11, high[2] + az * 11];
  s.rod('chair-headrest-stem', high, headStart, 1.5, 'metal', 'focus');
  s.prism('chair-headrest-pad', headStart, headEnd, rectangle(18, 8), 'blue', 'focus');
  s.slab('chair-legrest-shell', { x: 1, y: 29, w: 26, d: 19, r: 3 }, 25, 3, 'metal', 'focus');
  s.slab('chair-legrest-pad', { x: 0, y: 29, w: 28, d: 18, r: 4 }, 28, 4, 'blue', 'focus');
  for (const x of [-3, 31]) {
    const side = x < 0 ? 0 : 28;
    s.rod(`chair-arm-bracket-${x}`, [side, 18, 26], [x, 18, 26], 1, 'metal', 'focus');
    s.cyl(`chair-arm-post-${x}`, x, 18, 1.5, 27, 9, 'metal', 'focus');
    s.slab(`chair-arm-pad-${x}`, { x: x - 3, y: 10, w: 6, d: 18, r: 2 }, 36, 3, 'paper', 'focus');
  }
}

function cabinet(s) {
  s.slab('cabinet-toe', { x: -51, y: -40, w: 46, d: 22, r: 1 }, 3, 4, 'ink');
  s.slab('cabinet-body', { x: -51, y: -40, w: 46, d: 22, r: 1.2 }, 7, 26, 'paper');
  s.slab('cabinet-counter', { x: -53, y: -42, w: 50, d: 26, r: 2 }, 33, 2.5, 'metal');
  for (const z of [8, 16, 24]) {
    s.slab(`cabinet-drawer-${z}`, { x: -49.8, y: -18, w: 43.6, d: 0.9, r: 0.6 }, z, 7, 'paper');
    for (const x of [-34, -23]) {
      s.rod(`drawer-pull-mount-${z}-${x}`, [x, -17.1, z + 4.8], [x, -16.05, z + 4.8], 0.65, 'metal');
    }
    s.rod(`drawer-pull-${z}`, [-34, -15.3, z + 4.8], [-23, -15.3, z + 4.8], 0.75, 'metal');
  }
  // Basin rim closes round a dark, shallow recess in the counter.
  s.slab('sink-well', { x: -46, y: -35, w: 19, d: 12, r: 3 }, 35.5, 0.5, 'ink');
  s.slab('sink-rim-back', { x: -46, y: -36.2, w: 19, d: 1.2, r: 0.6 }, 35.5, 0.8, 'paper');
  s.slab('sink-rim-front', { x: -46, y: -23, w: 19, d: 1.2, r: 0.6 }, 35.5, 0.8, 'paper');
  s.slab('sink-rim-left', { x: -47.2, y: -36.2, w: 1.2, d: 14.4, r: 0.5 }, 35.5, 0.8, 'paper');
  s.slab('sink-rim-right', { x: -27, y: -36.2, w: 1.2, d: 14.4, r: 0.5 }, 35.5, 0.8, 'paper');
  s.cyl('tap-seat', -35.5, -39, 1.8, 35.5, 1.5, 'metal');
  s.cyl('tap-upright', -35.5, -39, 0.85, 37, 7.8, 'metal');
  s.ball('tap-upper-elbow', [-35.5, -39, 46], 1.2, 'metal');
  s.rod('tap-spout', [-35.5, -37.8, 46], [-35.5, -32.2, 46], 0.85, 'metal');
  s.ball('tap-outlet-elbow', [-35.5, -31, 46], 1.2, 'metal');
  s.rod('tap-outlet', [-35.5, -31, 44.8], [-35.5, -31, 43.5], 0.85, 'metal');
}

function trolley(s) {
  for (const [x, y] of [[-45, 10], [-27, 10], [-45, 28], [-27, 28]]) {
    s.rod(`trolley-castor-${x}-${y}`, [x - 1.3, y, 5], [x + 1.3, y, 5], 2, 'ink');
    s.cyl(`trolley-lower-leg-${x}-${y}`, x, y, 1, 7, 6, 'metal');
    s.cyl(`trolley-upper-leg-${x}-${y}`, x, y, 1, 15, 20, 'metal');
  }
  s.slab('trolley-lower-tray', { x: -47, y: 8, w: 22, d: 22, r: 2 }, 13, 2, 'metal');
  s.slab('trolley-top-tray', { x: -48, y: 7, w: 24, d: 24, r: 2.5 }, 35, 2.5, 'paper');
  s.seam('trolley-top-lip', { x: -46.5, y: 8.5, w: 21, d: 21, r: 1.5 }, 37.5);
  s.slab('trolley-instrument-mat', { x: -44, y: 11, w: 16, d: 14, r: 1 }, 37.5, 0.5, 'blue');
  for (const x of [-40, -35, -30]) {
    s.rod(`trolley-instrument-${x}`, [x, 13, 38.6], [x, 22, 38.6], 0.6, 'metal');
  }
}

export function buildInterior(s) {
  s.slab('room-floor', { x: -58, y: -48, w: 116, d: 102, r: 3 }, 0, 3, 'paper');
  s.slab('room-back-wall', { x: -58, y: -48, w: 116, d: 3, r: 0.5 }, 3, 47, 'paper');
  s.slab('room-left-wall', { x: -58, y: -45, w: 3, d: 66, r: 0.5 }, 3, 47, 'paper');
  s.slab('room-back-skirting', { x: -55, y: -45, w: 113, d: 0.7, r: 0.2 }, 3, 3, 'metal');
  cabinet(s);
  chair(s);
  trolley(s);

  s.slab('monitor-foot', { x: 29, y: -37, w: 17, d: 13, r: 2 }, 3, 2, 'metal');
  s.cyl('monitor-pole', 37.5, -36, 1.6, 5, 42, 'metal');
  s.slab('monitor-pole-clamp', { x: 34.5, y: -37.5, w: 6, d: 4.5, r: 1 }, 47, 5, 'metal');
  s.slab('monitor-body', { x: 24, y: -33, w: 27, d: 3, r: 2 }, 47, 19, 'ink');
  s.slab('monitor-screen', { x: 25.5, y: -30, w: 24, d: 0.6, r: 1 }, 49, 15, 'glass');
  s.rod('monitor-control', [48, -30, 48], [48, -29.5, 48], 0.6, 'metal');
}

function tripodFeet(s, name, x, y, bottom, hub, radius = 14) {
  const hubRadius = 3.2, footRadius = 1.7;
  s.ball(`${name}-tripod-hub`, [x, y, hub], hubRadius, 'metal');
  for (const a of [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6]) {
    const px = x + Math.cos(a) * radius, py = y + Math.sin(a) * radius;
    const from = [x, y, hub], to = [px, py, bottom + footRadius];
    const distance = Math.hypot(...to.map((n, i) => n - from[i]));
    const unit = to.map((n, i) => (n - from[i]) / distance);
    s.rod(`${name}-leg-${a}`, from.map((n, i) => n + unit[i] * hubRadius), to.map((n, i) => n - unit[i] * footRadius), 1.05, 'metal');
    s.ball(`${name}-foot-${a}`, to, footRadius, 'ink');
  }
}

function backdrop(s) {
  s.slab('studio-paper-floor', { x: -35, y: -17, w: 70, d: 60, r: 0 }, 3, 0.8, 'paper');
  // The bend is a closed six-piece annular strip, extruded across the paper's
  // full width. Butt joints are shared exactly, so there are no floating edges.
  const point = (r, angle) => [-17 - r * Math.sin(angle), 25 - r * Math.cos(angle)];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12;
    s.prism(`studio-paper-bend-${i}`, [-35, 0, 0], [35, 0, 0],
      [point(22, a), point(22, b), point(21.2, b), point(21.2, a)], 'paper');
  }
  s.slab('studio-paper-upright', { x: -35, y: -39, w: 70, d: 0.8, r: 0 }, 25, 70.5, 'paper');
  s.rod('studio-paper-roll', [-37.5, -38.6, 98], [37.5, -38.6, 98], 2.5, 'paper');
  s.rod('studio-backdrop-crossbar', [-40.1, -38.6, 101.7], [40.1, -38.6, 101.7], 1.2, 'metal');
  for (const x of [-42, 42]) {
    s.cyl(`backdrop-foot-${x}`, x, -38.6, 5.2, 3, 2, 'ink');
    s.cyl(`backdrop-lower-post-${x}`, x, -38.6, 1.6, 5, 53, 'metal');
    s.cyl(`backdrop-collar-${x}`, x, -38.6, 2.4, 58, 4, 'ink');
    s.cyl(`backdrop-upper-post-${x}`, x, -38.6, 1.15, 62, 38.5, 'metal');
    s.cyl(`backdrop-crossbar-socket-${x}`, x, -38.6, 1.9, 100.5, 2.4, 'metal');
  }
}

function softbox(s, name, x, y, z, target, moving = false) {
  const motion = moving ? 'focus' : '';
  tripodFeet(s, name, x, y, 3, 14, 13);
  s.cyl(`${name}-lower-column`, x, y, 1.6, 17.2, 36.8, 'metal');
  s.cyl(`${name}-height-lock`, x, y, 2.4, 54, 4, 'ink');
  const standTop = z - 3;
  s.cyl(`${name}-upper-column`, x, y, 1.9, 58, standTop - 67, 'metal');
  // A sliding sleeve surrounds the fixed column and carries the entire head.
  if (moving) s.slide(`${name}-head-sleeve`, [x, y, standTop - 9], [x, y, standTop], 1.05, 'metal', motion);
  else s.cyl(`${name}-head-sleeve`, x, y, 1.05, standTop - 9, 9, 'metal');
  const pivot = [x, y, standTop + 2.5];
  const distance = Math.hypot(...target.map((value, index) => value - pivot[index]));
  const axis = target.map((value, index) => (value - pivot[index]) / distance);
  const along = offset => pivot.map((value, index) => value + axis[index] * offset);
  // The diffuser's outward normal is the actual ray toward the subject, not
  // a screen-space rotation. Both complete heads share this physical axis.
  s.ball(`${name}-tilt-mount`, pivot, 2.5, 'ink', motion);
  // This short offset arm clears the stand below a downward-tilted softbox.
  s.rod(`${name}-rear-spigot`, along(2.5), along(12), 1.2, 'metal', motion);
  s.prism(`${name}-rear-housing`, along(12), along(17), octagon(13.4), 'ink', motion);
  s.prism(`${name}-reflector-body`, along(17), along(24), octagon(18.3), 'metal', motion);
  s.prism(`${name}-front-rim`, along(24), along(25.3), octagon(18.7), 'ink', motion);
  s.prism(`${name}-diffuser`, along(25.3), along(25.7), octagon(17.4), 'paper', motion);
}

function studioCamera(s) {
  const x = -22, y = 59;
  const length = Math.hypot(-x, -7 - y);
  const axis = [-x / length, (-7 - y) / length, 0];
  const side = [-axis[1], axis[0], 0];
  const at = (distance, z = 55.5, across = 0) => [
    x + axis[0] * distance + side[0] * across,
    y + axis[1] * distance + side[1] * across,
    z,
  ];
  tripodFeet(s, 'studio-camera', x, y, 3, 26, 13);
  s.cyl('studio-camera-column', x, y, 1.4, 29.2, 14.8, 'metal');
  s.cyl('studio-camera-head', x, y, 3, 44, 4, 'ink');
  s.slab('studio-camera-quick-release', { x: x - 5, y: y - 4, w: 10, d: 8, r: 1 }, 48, 2, 'metal');
  s.prism('studio-camera-body', at(-4.5), at(4.5), rectangle(16, 11), 'ink');
  s.prism('studio-camera-grip', at(-5.5, 55, 10), at(5.5, 55, 10), rectangle(4, 10), 'ink');
  s.rod('studio-camera-lens-mount', at(4.5), at(7.5), 4.4, 'metal');
  s.rod('studio-camera-lens', at(7.5), at(14.5), 4, 'ink');
  s.knurl('studio-camera-focus-ring', at(8.5), at(13), 4.05, 16);
  s.rod('studio-camera-front-glass', at(14.5), at(15.1), 3.5, 'glass');
  s.prism('studio-camera-viewfinder', at(-2, 62.35), at(2, 62.35), rectangle(5.4, 2.7), 'ink');
  const shutter = at(2, 61, 6);
  s.cyl('studio-camera-shutter', shutter[0], shutter[1], 1, 61, 1.4, 'metal');
}

export function buildStudio(s) {
  s.slab('studio-floor', { x: -65, y: -47, w: 130, d: 125, r: 4 }, 0, 3, 'paper');
  backdrop(s);
  const portraitTarget = [0, -7, 55];
  softbox(s, 'studio-key-light', -49, 14, 80, portraitTarget, true);
  softbox(s, 'studio-fill-light', 49, 9, 74, portraitTarget);
  studioCamera(s);
}
