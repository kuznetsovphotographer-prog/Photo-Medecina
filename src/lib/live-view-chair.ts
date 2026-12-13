/** Selected P2 sketch: a dental chair with a gently moving examination light. */
export type ChairPoint = [number, number];
export interface ChairPainter {
  p: (points: ChairPoint[], alpha?: number, radius?: number) => void;
  c: (x: number, y: number, rx: number, ry?: number, alpha?: number, radius?: number) => void;
  fill: (points: ChairPoint[], alpha?: number, gap?: number) => void;
  q: (fn: (u: number) => ChairPoint, count?: number) => ChairPoint[];
}
export interface ChairEnvironment { reduced: boolean; pointer: { x: number; y: number } }
const TAU = Math.PI * 2;

export function drawDentalChair(d: ChairPainter, t: number, env: ChairEnvironment): void {
  const time = env.reduced ? 0 : t;
  const pointer = env.pointer || { x: 0, y: 0 };
  const sweep = env.reduced ? 0 : Math.sin(time * TAU / 8) * 7 + pointer.x * 2;

  // The chair is shown in profile, keeping the headrest and footrest clear.
  d.p([[72, 117], [105, 112], [127, 120], [93, 126], [72, 117]], .85);
  d.p([[86, 116], [87, 103], [109, 101], [110, 116]], .9);
  d.p([[90, 106], [106, 105]], .4, .85);
  d.p([[86, 101], [91, 92], [113, 92], [117, 101], [86, 101]], .86);
  d.p([[73, 45], [84, 42], [111, 79], [106, 88], [94, 87], [73, 53], [73, 45]], 1);
  d.p([[77, 47], [98, 78], [105, 81]], .5, 1);
  d.fill([[78, 49], [83, 48], [106, 80], [99, 82]], .18, 5);
  d.p([[67, 31], [78, 28], [85, 38], [74, 43], [67, 38], [67, 31]], 1);
  d.p([[73, 43], [77, 47]], .7);
  d.p([[100, 82], [128, 80], [139, 86], [133, 93], [108, 94], [100, 89], [100, 82]], 1);
  d.fill([[108, 85], [128, 83], [133, 87], [127, 90], [111, 90]], .2, 5.2);
  d.p([[134, 87], [145, 88], [166, 103], [160, 110], [135, 96], [134, 87]], .95);
  d.p([[161, 104], [178, 102], [183, 107], [165, 113], [160, 110]], .95);
  d.p([[93, 78], [100, 69], [115, 71], [120, 79]], .88);
  d.p([[99, 71], [114, 73]], .42, .85);

  // A narrow unit and hanging hoses make this read as a dental station.
  d.p([[164, 65], [185, 63], [187, 72], [166, 75], [164, 65]], .88);
  d.p([[174, 75], [174, 94]], .72);
  for (let i = 0; i < 3; i++) {
    d.p([[169 + i * 6, 67], [170 + i * 6, 70]], .8, 1);
    d.p(d.q((u) => [168 + i * 6 + Math.sin(u * Math.PI) * 3,
      75 + u * (16 - i * 2)], 12), .48, .85);
  }

  // Fixed mast, articulated arm, small controlled movement in the lamp.
  d.p([[34, 114], [34, 29], [39, 26], [39, 111]], .86);
  d.p([[23, 117], [36, 111], [48, 117]], .62);
  d.c(36, 27, 5, 4, .9, 1.05);
  d.p([[39, 23], [91, 14], [94, 20], [41, 29]], .94);
  d.c(94, 17, 4.8, 4.8, .92);
  d.p([[98, 16], [142, 29 + sweep * .25], [140, 35 + sweep * .25], [96, 22]], .92);
  d.c(142, 32 + sweep * .25, 4, 4, .88);
  d.p([[143, 36 + sweep * .25], [149 + sweep * .25, 40]], .9);
  const lx = 149 + sweep * .35;
  const ly = 45 + sweep * .2;
  d.p([[lx - 14, ly - 2], [lx - 9, ly - 8], [lx + 9, ly - 8],
    [lx + 14, ly - 2], [lx + 9, ly + 5], [lx - 9, ly + 5], [lx - 14, ly - 2]], 1);
  d.c(lx - 5, ly - 1, 3.3, 3, .95, 1);
  d.c(lx + 5, ly - 1, 3.3, 3, .95, 1);
  d.p([[lx - 16, ly - 1], [lx - 18, ly + 4], [lx - 13, ly + 7]], .68, 1);
  d.p([[lx + 16, ly - 1], [lx + 18, ly + 4], [lx + 13, ly + 7]], .68, 1);

  // Sparse rays move with the light, without washing out the chair.
  const targetX = 95 + sweep * .8;
  d.p([[lx - 4, ly + 9], [targetX - 6, 68]], .22, .8);
  d.p([[lx + 4, ly + 9], [targetX + 10, 70]], .22, .8);
  d.c(targetX + 2, 69, 10, 3, .35, .9);
}
