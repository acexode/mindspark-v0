import { Effects } from "@/features/arena/scene/effects";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import { ROUNDS, type Report, type SkyGame } from "@/lib/domain/arena-live/worlds/sky-cities";
import { clamp, ease, fade, glow, teamColour } from "../../stage/paint";
import type { Ctx, Frame, SceneSetup, StageScene } from "../../stage/types";
import { drawBattle, heartOf } from "./battle";
import { City, lightOf } from "./city";
import { drawCraft, drawFerries, moveCraft, muster, type Berth, type Craft } from "./craft";
import { placeOf, planFor, unitOf } from "./layout";
import { edgeOf, shieldSprite, type Point } from "./light";
import { drawNames } from "./names";
import { DEMO, DEMO_MS, DEMO_SHOWN } from "./poster";
import { Stars, paintSky } from "./space";
import { drawNewSun, drawSun, SUN_R } from "./sun";
import { actsOf, endOf, FIRE, shineAt, type Act } from "./timeline";

interface Home extends Berth {
  city: City;
  level: number;
  flash: number;
  /** A ring running outwards: it has just gone dark, or come back. */
  pulse: number;
  lost: boolean;
}

/** Where the moon stands against the sun in each round, in sun widths. It swings across for the two eclipses. */
const MOON = [5.4, 2.7, 0, -2.7, -2.5, 0, 2.7, 5.4];
/** The horizon, as a share of the free height. */
const EARTH = 0.8;

/** Four cities round a failing sun. What a round did is played from the clock, so it looks the same on every screen. */
export class SkyScene implements StageScene {
  private f!: Frame;
  private sky!: HTMLCanvasElement;
  private stars!: Stars;
  private homes: Home[] = [];
  private shields: HTMLCanvasElement[] = [];
  private craft: Craft[] = [];
  private fx = new Effects();
  private sun = { x: 0, y: 0, r: SUN_R };
  private unit = 1;
  private t = 0;
  private now = 0;
  private age = 0;
  private moon = MOON[0]!;
  private dark = 0;
  private dawn = 0;
  private shake = 0;
  private view: LiveView;
  private report: Report | null = null;
  private acts: Act[] = [];

  constructor(private setup: SceneSetup) {
    this.view = setup.view;
    this.now = setup.view.now;
    this.take(setup.view);
  }

  private get order(): number[] {
    return Array.from({ length: this.view.teamCount }, (_, i) => i);
  }

  private take(view: LiveView): void {
    this.view = view;
    const last = this.setup.poster ? DEMO : ((view.game as SkyGame | null)?.last ?? null);
    if (last?.at !== this.report?.at || last?.round !== this.report?.round) {
      this.report = last;
      this.acts = last ? actsOf(last) : [];
    }
    this.crew();
  }

  private get since(): number {
    if (!this.report) return Infinity;
    if (this.setup.poster) return this.setup.still ? DEMO_SHOWN : (this.t * 1000) % DEMO_MS;
    return this.now - this.report.at;
  }

  private get playing(): boolean {
    return this.since < endOf(this.acts);
  }

  private crew(): void {
    if (this.setup.poster) return;
    this.craft = muster(this.view, this.playing ? this.report : null, this.craft);
  }

  resize(frame: Frame): void {
    this.f = frame;
    const { focus, scale } = frame;
    const { palette: pal } = this.setup;
    const teams = this.view.teamCount;
    const plan = planFor(focus.w, focus.h, teams);
    this.unit = unitOf(focus.w, focus.h);
    this.sun = { x: focus.x + focus.w * plan.sun.x, y: focus.y + focus.h * plan.sun.y, r: SUN_R * plan.sun.s * this.unit };
    this.sky = paintSky(frame, this.sun, focus.y + focus.h * (this.setup.poster ? EARTH - 0.08 : EARTH), pal);
    this.stars = new Stars(frame.w, focus.y + focus.h * (this.setup.poster ? EARTH - 0.08 : EARTH), pal);
    const were = this.homes;
    this.homes = this.order.map((team) => {
      const spot = plan.cities[placeOf(team, this.view.myTeam, teams)]!;
      const [x, y, s] = [focus.x + focus.w * spot.x, focus.y + focus.h * spot.y, spot.s * this.unit];
      const city = new City(team, s, spot.x > plan.sun.x, scale, pal);
      const old = were[team];
      return { x, y, s, city, mast: { x: x + city.mast[0] * s, y: y + city.mast[1] * s }, level: old?.level ?? lightOf(this.shine(team)), flash: 0, pulse: 0, lost: old?.lost ?? false };
    });
    this.shields = this.homes.map((h) => shieldSprite(h.s, scale, pal));
    moveCraft(this.craft, this.homes, Infinity, this.t);
  }

  update(view: LiveView): void {
    const moved = view.teamCount !== this.view.teamCount || view.myTeam !== this.view.myTeam;
    this.take(view);
    if (moved && this.f) this.resize(this.f);
  }

  event(e: LiveEvent): void {
    const home = e.team === undefined ? undefined : this.homes[e.team];
    if (this.setup.still || !home || e.kind !== "joined") return;
    this.fx.burst(home.x, home.y + 60 * home.s, 16, 90, [teamColour(this.setup.palette, e.team!)], 1.6);
  }

  private shine(team: number): number {
    if (this.report && this.playing) return shineAt(this.report, this.acts, team, this.since);
    return (this.view.game as SkyGame | null)?.shine[team] ?? (this.setup.poster ? 170 : 100);
  }

  step(dt: number, now: number): void {
    const [before, was] = [this.since, this.playing];
    this.t += dt;
    this.now = now;
    if (was !== this.playing) this.crew();
    this.time(dt);
    this.homes.forEach((h, team) => this.live(h, team, dt));
    this.sparks(before, this.since);
    moveCraft(this.craft, this.homes, dt, this.t);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.fx.step(dt);
    if (this.view.status === "over" && Math.random() < dt * 2.4) this.party();
  }

  private live(h: Home, team: number, dt: number): void {
    const { palette: p } = this.setup;
    const shine = this.shine(team);
    h.level = ease(h.level, lightOf(shine), dt, 4);
    h.flash = Math.max(0, h.flash - dt * 1.8);
    h.pulse = Math.max(0, h.pulse - dt * 0.7);
    if (shine <= 0 === h.lost) return;
    h.lost = !h.lost;
    h.pulse = 1;
    this.fx.burst(h.x, h.y - 40 * h.s, 60, 190, h.lost ? [p.ember!, p.hull2!] : [p.window!, teamColour(p, team)], 2.2);
    if (h.lost) this.shake = 1;
  }

  /** The sun's age, the moon and the ending, all from the round. */
  private time(dt: number): void {
    const { round, status } = this.view;
    const over = status === "over";
    const index = round?.index ?? 0;
    // The dark lifts once the round it covered has been played out.
    const at = this.setup.poster || !round ? 0 : round.phase === "reveal" && !this.playing ? Math.min(ROUNDS - 1, index + 0.55) : index;
    const [a, b] = [MOON[Math.floor(at)]!, MOON[Math.min(ROUNDS - 1, Math.ceil(at))]!];
    this.moon = ease(this.moon, a + (b - a) * (at % 1), dt, 1.5);
    this.dark = clamp(1 - Math.abs(this.moon) / 0.9);
    this.age = ease(this.age, over ? 1 : this.setup.poster ? 0.3 : (index / ROUNDS) * 0.92, dt, 1.2);
    this.dawn = ease(this.dawn, over ? 1 : 0, dt, over ? 0.8 : 4);
  }

  /** Bursts at the moment a beam lands. */
  private sparks(before: number, after: number): void {
    const { report } = this;
    if (!report || after < before || after - before > 800) return;
    for (const act of this.acts) {
      const land = act.from + (act.until - act.from) * FIRE.land;
      if (act.kind !== "beams" || before >= land || after < land) continue;
      for (const b of report.beams) {
        const [from, to] = [this.homes[b.from], this.homes[b.to]];
        if (b.from !== act.team || !from || !to) continue;
        const { palette: p } = this.setup;
        const at: Point = b.held > 0 ? edgeOf(from.mast, to, to.s) : heartOf(to);
        this.fx.burst(at.x, at.y, 18 + b.power, 150 * this.unit + 40, b.held > b.took ? [p.shield!, p.spark!] : [teamColour(p, b.from), p.window!], 1.8);
        to.flash = 1;
        if (b.took > 0 && b.to === this.view.myTeam && !this.setup.poster) this.shake = 0.6;
      }
    }
  }

  private party(): void {
    const { palette: p } = this.setup;
    const { focus: f } = this.f;
    this.fx.burst(f.x + f.w * (0.08 + Math.random() * 0.84), f.y + f.h * (0.06 + Math.random() * 0.4), 50, 170, [teamColour(p, this.view.winners?.[0] ?? 0), p.sun!], 1.9);
  }

  settle(now: number): void {
    this.now = now;
    this.crew();
    this.time(Infinity);
    this.homes.forEach((h, team) => {
      const shine = this.setup.poster ? this.shine(team) : ((this.view.game as SkyGame | null)?.shine[team] ?? 100);
      h.level = lightOf(shine);
      h.lost = shine <= 0;
    });
    moveCraft(this.craft, this.homes, Infinity, this.t);
  }

  draw(ctx: Ctx): void {
    const { w, h } = this.f;
    const { palette: pal, poster } = this.setup;
    const shake = this.shake ** 2 * 5;
    ctx.save();
    if (shake > 0.1) ctx.translate(Math.sin(this.t * 71) * shake, Math.cos(this.t * 57) * shake);
    ctx.drawImage(this.sky, 0, 0, w, h);
    this.stars.draw(ctx, this.t);
    if (this.dark > 0.01) {
      ctx.fillStyle = fade(pal.space1!, this.dark * 0.62);
      ctx.fillRect(-6, -6, w + 12, h + 12);
    }
    drawSun(ctx, { ...this.sun, age: this.age, moon: this.moon, dark: this.dark, t: this.t }, pal);
    drawFerries(ctx, this.homes, this.t, this.unit, this.dark, pal);
    this.rise(ctx);
    this.cities(ctx);
    for (const c of this.craft) if (!this.behind(c)) drawCraft(ctx, c, this.homes[c.team]!.s, teamColour(pal, c.team), this.t, pal);
    this.fx.draw(ctx);
    if (!poster && this.view.game === null) drawNames(ctx, this.homes, this.view, pal, this.f.type);
    ctx.restore();
  }

  private behind(c: Craft): boolean {
    const home = this.homes[c.team]!;
    return !c.post && c.y < home.y + 30 * home.s;
  }

  private cities(ctx: Ctx): void {
    const still = this.setup.still && !this.setup.poster;
    const quiet = still ? this.view.round?.phase !== "reveal" || this.view.status === "over" : !this.playing;
    const town = (team: number) => this.town(ctx, team);
    if (!this.report || quiet) return this.order.sort((a, b) => this.homes[a]!.y - this.homes[b]!.y).forEach(town);
    drawBattle(ctx, { report: this.report, acts: this.acts, ms: this.since, homes: this.homes, shields: this.shields, unit: this.unit, t: this.t, still }, town, this.setup.palette);
  }

  /** The new sun, behind whoever won it. */
  private rise(ctx: Ctx): void {
    if (this.dawn < 0.01) return;
    const winners = this.view.winners ?? [];
    const only = winners.length === 1 ? this.homes[winners[0]!] : undefined;
    const at = only ? { x: only.x, y: only.y - 92 * only.s } : this.sun;
    drawNewSun(ctx, at.x, at.y + (1 - this.dawn) * 120 * this.unit, (only ? 92 * only.s : 60 * this.unit) * (0.5 + this.dawn * 0.5), this.dawn, this.t, this.setup.palette);
  }

  private town(ctx: Ctx, team: number): void {
    const h = this.homes[team]!;
    const { palette: pal } = this.setup;
    const colour = teamColour(pal, team);
    const bob = Math.sin(this.t * 0.6 + team * 1.7) * 2.4 * h.s;
    for (const c of this.craft) if (c.team === team && this.behind(c)) drawCraft(ctx, c, h.s * 0.85, colour, this.t, pal);
    const light = Math.max(0, 1 - this.age * 0.75) * (1 - this.dark * 0.95);
    const lift = this.view.winners?.includes(team) ? this.dawn : 0;
    h.city.draw(ctx, h.x, h.y + bob, Math.max(h.level, lift), light + lift, h.flash);
    if (h.lost) {
      // Dark, but not gone: one red lamp still blinking at the top of the mast.
      const blink = Math.max(0, Math.sin(this.t * 3.2)) ** 3;
      glow(ctx, h.mast.x, h.mast.y + bob, 22 * h.s, pal.ember!, 0.35 + blink * 0.65);
    }
    if (h.pulse <= 0) return;
    const k = 1 - h.pulse;
    ctx.strokeStyle = fade(h.lost ? pal.ember! : pal.window!, h.pulse * 0.85);
    ctx.lineWidth = 5 * h.s * h.pulse + 0.5;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y - 30 * h.s, (90 + k * 260) * h.s, (60 + k * 190) * h.s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
