import { mix } from "../../stage/paint";
import type { CityPlan, Kit, Stone } from "./kit";

/** Eko, the lagoon city: its water came up with it. Glass towers, the long bridge on its stays, yellow shuttles. */

/** Under the water the city goes on: towers hanging down, like its own reflection. */
function hull(k: Kit): void {
  const { ctx, pal } = k;
  const steel = k.stone("hull");
  const glass = k.stone("glass");
  const night: Stone = [mix(glass[0], pal.space1!, 0.4), mix(glass[0], glass[1], 0.55), mix(glass[1], glass[2], 0.35)];
  for (const [x, w, drop] of [[-112, 20, 40], [-84, 22, 56], [82, 22, 58], [112, 19, 38], [-56, 24, 74], [54, 24, 78], [-28, 24, 92], [27, 24, 96], [0, 28, 106]] as const) {
    k.tower(x, 14, w, -drop, night, w * 0.62);
    k.poly([[x - w * 0.31, 14 + drop], [x, 22 + drop], [x + w * 0.31, 14 + drop]], mix(glass[1], glass[2], 0.5));
    const rows = Math.round(drop / 6.4);
    k.grid(x - w * 0.29, 20, w * 0.58, drop - 8, 3, rows, { gaps: 0.2, tone: x === 0 || Math.abs(x) === 56 ? 1 : 0 });
  }
  // The rim that holds the water.
  const p = new Path2D();
  p.moveTo(-172, -4);
  p.quadraticCurveTo(-150, 26, -84, 34);
  p.quadraticCurveTo(0, 42, 84, 34);
  p.quadraticCurveTo(150, 26, 172, -4);
  p.closePath();
  k.solid(p, k.across(-172, 172, [mix(steel[0], pal.space1!, 0.3), steel[1], steel[2]]));
  ctx.save();
  ctx.clip(p);
  for (const [y, rx] of [[4, 164], [17, 142]] as const) {
    ctx.strokeStyle = `${pal.space1!}77`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, y - 6, rx, 23, 0, 0, Math.PI);
    ctx.stroke();
  }
  for (let i = -12; i <= 12; i++) k.line([[i * 14, -4], [i * 9.4, 42]], 0.7, `${pal.space1!}50`);
  ctx.restore();
  k.ring(0, -4, 152, 19, 46, 4.6, 4.8, 0);
  k.ring(0, 11, 126, 20.5, 34, 3.8, 3, 1);
}

function lagoon(k: Kit): void {
  const { ctx, pal } = k;
  const [rx, ry] = [164, 24];
  k.disc(0, -4, rx + 8, ry + 2, k.across(-172, 172, k.stone("hull")));
  const g = ctx.createLinearGradient(-rx, 0, rx, 0);
  g.addColorStop(0, mix(pal.lagoon!, pal.space1!, 0.72));
  g.addColorStop(0.6, mix(pal.lagoon!, pal.space2!, 0.3));
  g.addColorStop(1, mix(pal.lagoon!, pal.glass1!, 0.5));
  k.disc(0, -5, rx, ry, g);
  for (let i = 0; i < 26; i++) {
    const y = -5 + (k.rng() - 0.3) * ry * 1.2;
    const x = (k.rng() - 0.5) * 2 * (rx - 24) * Math.sqrt(Math.max(0, 1 - ((y + 5) / ry) ** 2));
    k.line([[x - 5 - k.rng() * 7, y], [x + 5 + k.rng() * 7, y]], 0.8, `${pal.glass1!}${x > 30 ? "aa" : "55"}`);
  }
}

function towers(k: Kit): void {
  const { pal } = k;
  const glass = k.stone("glass");
  const foot = -10;
  // Far ones first, in shadow.
  for (const [x, w, tall] of [[-104, 20, 62], [-78, 17, 88], [-52, 22, 74], [16, 20, 112], [78, 20, 92], [122, 17, 58]] as const) {
    k.tower(x, foot, w, tall, glass, w, 0.35);
    k.grid(x - w / 2 + 1.5, foot - tall + 4, w - 3, tall - 10, 4, Math.round(tall / 6), { gaps: 0.3 });
  }
  // A slab with a sloping head.
  k.poly([[-40, foot], [-40, -132], [-10, -152], [-10, foot]], k.across(-40, -10, glass));
  k.grid(-38, -128, 26, 114, 6, 18);
  // The tallest, narrowing, with a mast.
  k.tower(38, foot, 37, 96, glass, 32);
  k.grid(22.5, -102, 30, 88, 6, 14);
  k.tower(38, foot - 96, 28, 54, glass, 21);
  k.grid(28, -156, 20, 48, 4, 8, { tone: 1 });
  k.tower(38, foot - 150, 15, 22, glass, 8);
  k.line([[38, -182], [38, -214]], 1.8, pal.hull1!);
  // A round one, in rings.
  k.tower(96, foot, 32, 68, glass, 32);
  k.disc(96, foot - 68, 16, 3.4, mix(pal.glass2!, pal.glass1!, 0.4));
  for (let i = 0; i < 9; i++) k.ring(96, -72 + i * 6.6, 14.5, 2, 7, 3.6, 3.4, i % 3 === 2 ? 1 : 0);
  // Twins, joined by a bridge high up.
  for (const x of [-92, -68]) {
    k.tower(x, foot, 15, x === -92 ? 78 : 96, glass, 12);
    k.grid(x - 5.5, foot - (x === -92 ? 74 : 92), 11, x === -92 ? 68 : 86, 3, 12);
  }
  k.poly([[-86, -66], [-86, -61], [-74, -61], [-74, -66]], pal.hull2!);
}

function danfo(k: Kit, x: number, y: number): void {
  const { ctx, pal } = k;
  ctx.fillStyle = pal.taxi!;
  ctx.beginPath();
  ctx.roundRect(x, y - 5.4, 12, 5.4, [1.6, 2.2, 0.6, 0.6]);
  ctx.fill();
  ctx.fillStyle = pal.ink!;
  ctx.fillRect(x, y - 2.4, 12, 0.9);
  k.win(x + 1.6, y - 4.7, 8.6, 1.6, 2);
}

/** The long bridge crosses the water in front, hung from one tall forked pylon. */
function bridge(k: Kit): void {
  const { pal } = k;
  const road = (x: number) => 4 - ((x + 150) / 230) * 2 - Math.sin(((x + 150) / 230) * Math.PI) * 9;
  const head: [number, number] = [-54, -84];
  for (let i = 0; i <= 9; i++) {
    for (const side of [-1, 1]) {
      const x = head[0] + side * (12 + i * 8.6);
      k.line([[head[0], head[1] + 4 + i * 2.4], [x, road(x)]], 0.75, `${pal.hull1!}${side > 0 ? "d0" : "80"}`);
    }
  }
  k.line([[-62, 14], [-54, -30], [-54, -88]], 3.4, pal.hull2!);
  k.line([[-46, 14], [-54, -30], [-54, -88]], 2.4, pal.hull1!);
  k.win(-55.4, -92, 2.8, 2.8, 2);
  const deck: Array<[number, number]> = Array.from({ length: 24 }, (_, i) => [-150 + i * 10, road(-150 + i * 10)]);
  k.line(deck.map(([x, y]) => [x, y + 3]), 3.6, pal.hull3!);
  k.line(deck, 1.8, pal.hull1!);
  for (const x of [-120, -90, 0, 30, 60]) k.line([[x, road(x) + 3], [x, road(x) + 12]], 2, pal.hull2!);
  for (let x = -146; x < 78; x += 9) k.win(x, road(x) - 1.2, 1.7, 1.7, 0);
  for (const x of [-128, -84, -20, 14, 52]) danfo(k, x, road(x + 6) - 1);
}

export const eko: CityPlan = {
  mast: [38, -216],
  paint(k) {
    hull(k);
    lagoon(k);
    towers(k);
    k.garden(122, 0, 27, 24);
    bridge(k);
  },
};
