// All joints below are real tangent contacts, split sleeves or annular clamps.
// The geometry recorder sees exactly the surfaces sent to the SVG renderer.
import { chair } from './secondary.mjs';

const octagon = (w, h = w) => [[-w * .72, -h], [w * .72, -h], [w, -h * .72], [w, h * .72], [w * .72, h], [-w * .72, h], [-w, h * .72], [-w, -h * .72]];
const lerp = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

function tripod(s, name, x, y, height, spread = 22) {
  const hub = [x, y, 15], hubR = 3.4, footR = 2;
  s.ball(name + '-hub', hub, hubR, 'metal');
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3 + .2;
    const foot = [x + Math.cos(angle) * spread, y + Math.sin(angle) * spread, footR];
    const distance = Math.hypot(...foot.map((n, axis) => n - hub[axis]));
    const a = lerp(hub, foot, hubR / distance), b = lerp(hub, foot, 1 - footR / distance);
    const lockA = lerp(a, b, .54), lockB = lerp(a, b, .67);
    s.rod(name + '-upper-leg-' + i, a, lockA, 1.5, 'metal');
    s.rod(name + '-leg-lock-' + i, lockA, lockB, 2.05, 'ink');
    s.rod(name + '-lower-leg-' + i, lockB, b, 1.2, 'metal');
    s.ball(name + '-foot-' + i, foot, footR, 'ink');
  }
  s.cyl(name + '-lower-column', x, y, 2.2, 18.4, height - 26.4, 'metal');
  s.cyl(name + '-height-lock', x, y, 3.1, height - 8, 4, 'ink');
  s.cyl(name + '-upper-column', x, y, 1.6, height - 4, 4, 'metal');
  s.cyl(name + '-head-pedestal', x, y, 4, height, 2, 'metal');
  s.ball(name + '-ball-head', [x, y, height + 6], 4, 'metal');
  s.slab(name + '-quick-release', { x: x - 8, y: y - 6, w: 16, d: 12, r: 1.2 }, height + 10, 2, 'ink');
  s.rod(name + '-height-lock-screw', [x + 3.1, y, height - 6], [x + 6, y, height - 6], 1.2, 'blue');
}

function camera(s, x, y, z) {
  s.slab('camera-magnesium-body', { x: x - 15, y: y - 9, w: 30, d: 18, r: 1.5 }, z, 20, 'ink');
  s.slab('camera-hand-grip', { x: x + 15, y: y - 7, w: 5, d: 16, r: 1.5 }, z + 1, 18, 'ink');
  s.slab('camera-top-deck', { x: x - 15, y: y - 8, w: 30, d: 16, r: 1 }, z + 20, 2, 'metal');
  s.slab('camera-viewfinder-prism', { x: x - 6, y: y - 5, w: 12, d: 10, r: 1 }, z + 22, 5, 'ink');
  s.slab('camera-hotshoe-rails', { x: x - 4, y: y - 3, w: 8, d: 7, r: .5 }, z + 27, .8, 'metal');
  s.slab('camera-lcd-frame', { x: x - 12, y: y - 10.2, w: 21, d: 1.2, r: .5 }, z + 3, 13, 'metal');
  s.slab('camera-lcd-glass', { x: x - 11, y: y - 10.7, w: 19, d: .5, r: .5 }, z + 4, 11, 'glass');
  s.cyl('camera-shutter-button', x + 12, y + 3, 2, z + 22, 1.2, 'blue');
  s.cyl('camera-mode-dial', x - 10, y, 4, z + 22, 2.3, 'ink');
  s.knurl('camera-mode-dial-grip', [x - 10, y, z + 22], [x - 10, y, z + 24.3], 4, 18);
  s.cyl('camera-exposure-dial', x + 9, y - 4, 2.7, z + 22, 2, 'metal');
  for (const [dx, dz] of [[-12, 3], [12, 3], [-12, 17], [12, 17]]) s.rod('camera-front-screw-' + dx + '-' + dz, [x + dx, y + 9, z + dz], [x + dx, y + 9.6, z + dz], .75, 'metal');
  s.rod('camera-lens-mount', [x, y + 9, z + 10], [x, y + 12, z + 10], 9.8, 'metal');
  s.rod('camera-lens-barrel', [x, y + 12, z + 10], [x, y + 18, z + 10], 8.5, 'ink');
  s.slide('camera-focus-collar', [x, y + 18, z + 10], [x, y + 23, z + 10], 8.5, 'metal', 'optics');
  s.rod('camera-front-optical-rim', [x, y + 23, z + 10], [x, y + 26, z + 10], 9.2, 'ink', 'optics');
  s.rod('camera-front-optical-glass', [x, y + 26, z + 10], [x, y + 26.4, z + 10], 7.5, 'blue', 'optics');
  s.rod('camera-lens-coating', [x, y + 26.4, z + 10], [x, y + 26.6, z + 10], 4.3, 'glass', 'optics');
  s.knurl('camera-barrel-focus-grip', [x, y + 13, z + 10], [x, y + 17, z + 10], 8.5, 24);
  s.rod('camera-strap-lug-left', [x - 15, y, z + 16], [x - 18, y, z + 16], 1.3, 'metal');
  s.rod('camera-strap-lug-right', [x + 20, y, z + 16], [x + 23, y, z + 16], 1.3, 'metal');
}

export function buildPortrait(s) {
  tripod(s, 'portrait-tripod', 17, 14, 40, 24);
  camera(s, 17, 14, 52);
  tripod(s, 'portrait-key-light-stand', -43, -20, 68, 17);
  s.rod('portrait-light-neck', [-43, -20, 80], [-43, -20, 84], 2.5, 'metal');
  s.rod('portrait-light-tilt', [-43, -22.5, 86.5], [-43, -17.5, 86.5], 2.5, 'ink');
  s.rod('portrait-light-rear-spigot', [-43, -17.5, 86.5], [-43, -14, 86.5], 1.4, 'metal');
  s.prism('portrait-softbox-shell', [-43, -14, 99], [-43, -8, 99], octagon(20, 23), 'ink');
  s.prism('portrait-softbox-lip', [-43, -8, 99], [-43, -6.5, 99], octagon(20, 23), 'metal');
  s.prism('portrait-softbox-diffuser', [-43, -6.5, 99], [-43, -6, 99], octagon(18, 21), 'paper');
}

function joinedArm(s, name, a, b, radius = 2.3, joint = 4) {
  const d = Math.hypot(...b.map((n, i) => n - a[i]));
  s.rod(name, lerp(a, b, joint / d), lerp(a, b, 1 - joint / d), radius, 'paper');
}

export function buildAdvertising(s) {
  s.slab('dental-scene-floor', { x: -50, y: -52, w: 111, d: 111, r: 6 }, 0, 3, 'paper');
  chair(s);
  s.cyl('light-floor-base', -30, -30, 9, 3, 3, 'metal');
  s.cyl('light-column-lower', -30, -30, 2.1, 6, 68, 'paper');
  s.cyl('light-column-collar', -30, -30, 3.4, 74, 4, 'metal');
  s.cyl('light-column-upper', -30, -30, 2.1, 78, 12, 'paper');
  const joints = [[-30, -30, 94], [-30, 0, 94], [15, 10, 101]];
  for (let i = 0; i < joints.length; i++) {
    s.ball('light-articulated-joint-' + i, joints[i], 4, 'metal');
    if (i) joinedArm(s, 'light-balanced-arm-' + i, joints[i - 1], joints[i]);
  }
  s.cyl('light-head-neck', 15, 10, 2.1, 96, 1, 'metal');
  s.slab('dental-light-housing', { x: 3, y: 1, w: 24, d: 18, r: 4 }, 91, 5, 'paper');
  s.slab('dental-light-reflector', { x: 5, y: 3, w: 20, d: 14, r: 3 }, 90.5, .5, 'glass');
  for (const x of [8, 15, 22]) s.cyl('dental-light-optic-' + x, x, 10, 2, 90.2, .3, 'paper');
  for (const x of [0, 30]) {
    const edge = x === 0 ? 3 : 27;
    s.rod('dental-light-handle-mount-' + x, [edge, 6, 93.5], [x + (x === 0 ? 1.5 : -1.5), 6, 93.5], 1, 'metal');
    s.cyl('dental-light-handle-elbow-' + x, x, 6, 1.5, 92, 3, 'metal');
    s.rod('dental-light-handgrip-' + x, [x, 7.5, 93.5], [x, 17, 93.5], 1.2, 'ink');
  }
  s.slab('chair-instrument-tray-arm', { x: 28, y: 4, w: 15, d: 4, r: 0 }, 24, 3, 'metal', 'focus');
  s.slab('chair-instrument-tray-support', { x: 40, y: 4, w: 3, d: 4, r: 0 }, 27, 13, 'metal', 'focus');
  s.slab('chair-instrument-tray', { x: 33, y: -3, w: 23, d: 21, r: 3 }, 40, 3, 'paper', 'focus');
  s.slab('chair-instrument-tray-mat', { x: 36, y: 0, w: 17, d: 15, r: 1 }, 43, .5, 'blue', 'focus');
  for (let i = 0; i < 4; i++) s.rod('chair-tray-tool-' + i, [38 + i * 4, 2, 44.1], [38 + i * 4, 12, 44.1], .6, 'metal', 'focus');
}

export function buildEquipment(s) {
  const x = -29, y = -14;
  s.cyl('microscope-base-hub', x, y, 7, 5, 6, 'paper');
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const ux = Math.cos(angle), uy = Math.sin(angle), px = x + ux * 28, py = y + uy * 28;
    s.rod('microscope-base-spoke-' + i, [x + ux * 7, y + uy * 7, 8], [px, py, 8], 2, 'paper');
    s.cyl('microscope-castor-upright-' + i, px, py, 1.3, 4, 2, 'metal');
    s.slab('microscope-castor-yoke-' + i, { x: px - 3, y: py - 2, w: 6, d: 4, r: .5 }, 3, 1, 'metal');
    s.rod('microscope-castor-' + i, [px - 2, py, 1.5], [px + 2, py, 1.5], 1.5, 'ink');
  }
  s.cyl('microscope-column-foot-collar', x, y, 4.5, 11, 4, 'metal');
  s.cyl('microscope-column', x, y, 3.4, 15, 56, 'paper');
  s.cyl('microscope-column-height-lock', x, y, 5, 71, 5, 'metal');
  s.cyl('microscope-column-upper', x, y, 3.4, 76, 2, 'paper');
  s.rod('microscope-column-lock-knob', [x + 5, y, 73.5], [x + 9, y, 73.5], 2, 'blue');
  const a = [x, y, 84], b = [6, y, 84], c = [38, -22, 104];
  s.ball('microscope-pivot-base', a, 6, 'metal');
  s.ball('microscope-pivot-elbow', b, 6, 'metal');
  s.ball('microscope-pivot-head', c, 6, 'metal');
  joinedArm(s, 'microscope-lower-arm', a, b, 3.5, 6);
  joinedArm(s, 'microscope-upper-arm', b, c, 3.8, 6);
  s.rod('microscope-counterweight', [x - 6, y, 84], [x - 19, y, 84], 4.8, 'metal');
  s.rod('microscope-counterweight-cap', [x - 19, y, 84], [x - 21, y, 84], 4.8, 'ink');
  s.cyl('microscope-head-coupler', 38, -22, 3.4, 83.8, 14.2, 'paper');
  s.slab('microscope-head-casing', { x: 24, y: -29, w: 28, d: 29, r: 2 }, 65, 18, 'paper');
  s.slab('microscope-head-top-panel', { x: 25, y: -28, w: 26, d: 12, r: 1 }, 83, .8, 'metal');
  s.cyl('microscope-objective-mount', 38, -12, 8.5, 61, 4, 'metal');
  s.slide('microscope-focus-sleeve', [38, -12, 61], [38, -12, 51], 7, 'paper', 'objective');
  s.cyl('microscope-objective-rim', 38, -12, 7.8, 49, 2, 'ink', 'objective');
  s.cyl('microscope-objective-glass', 38, -12, 5.6, 48.6, .4, 'blue', 'objective');
  for (const xx of [31, 45]) {
    // A short horizontal port clears the casing before the upward optical tube.
    const elbow = [xx, 5, 76], q = [xx, 19, 83], r = [xx, 22, 84.5], end = [xx, 26, 86.5];
    const distance = Math.hypot(...q.map((n, i) => n - elbow[i]));
    const p = lerp(elbow, q, 4 / distance);
    s.rod('microscope-binocular-port-' + xx, [xx, 0, 76], [xx, 1, 76], 4, 'metal');
    s.ball('microscope-binocular-elbow-' + xx, elbow, 4, 'paper');
    s.rod('microscope-binocular-tube-' + xx, p, q, 4, 'paper');
    s.rod('microscope-eyepiece-collar-' + xx, q, r, 4.6, 'metal');
    s.rod('microscope-rubber-eyecup-' + xx, r, end, 5, 'ink');
    s.rod('microscope-eyepiece-glass-' + xx, end, [xx, 26.4, 86.7], 3, 'glass');
  }
  for (const xx of [20, 56]) {
    s.rod('microscope-handle-mount-' + xx, [xx === 20 ? 24 : 52, -12, 70], [xx + (xx === 20 ? 2 : -2), -12, 70], 2, 'metal');
    s.ball('microscope-handle-elbow-' + xx, [xx, -12, 70], 2, 'metal');
    s.rod('microscope-handgrip-' + xx, [xx, -10, 70], [xx, 5, 70], 1.7, 'ink');
  }
  s.rod('microscope-focus-adjuster', [52, -23, 73], [56, -23, 73], 3.3, 'metal');
  s.rod('microscope-focus-knob', [56, -23, 73], [59, -23, 73], 4.4, 'blue');
  s.knurl('microscope-focus-knurl', [56, -23, 73], [59, -23, 73], 4.4, 18);
  s.cyl('microscope-camera-adapter', 38, -8, 4, 83, 5, 'ink');
  s.slab('microscope-recording-camera', { x: 32, y: -14, w: 12, d: 12, r: 1 }, 88, 9, 'ink');
  s.cyl('microscope-camera-setting-dial', 38, -8, 2, 97, 1.5, 'metal');
}
