import type { GreenWallGame } from "@/lib/domain/arena-live/worlds/green-wall";
import { aims, landOf, lonely } from "@/lib/domain/arena-live/worlds/green-wall-aim";
import { middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { Effects } from "@/features/arena/scene/effects";
import { WORLDS } from "../meta";
import { clamp, ease, makeCanvas, teamColour } from "../../stage/paint";
import type { Ctx, Frame, SceneSetup, StageScene } from "../../stage/types";
import { Camera } from "./camera";
import { paintEarth, type Earth } from "./earth";
import { Ground, plantTrees, type Tree } from "./ground";
import { Land } from "./land";
import { drawBirds, drawWater } from "./life";
import { Marks } from "./marks";
import { Pace } from "./pace";
import { Birds, People } from "./people";
import { Relief } from "./relief";
import { paintSky, skyHeight, skySide, Skyline } from "./sky";
import { Standing, type Crowd, type Falling } from "./standing";
import { Weather } from "./storm";
import { growTrees, type Sprite } from "./trees";
import { buildVillages } from "./village";

const WARNING_MS = 10_000;

/** The desert on a bright afternoon, and the villages planting it back. */
export class GreenWallScene implements StageScene {
  private f!: Frame;
  private cam!: Camera;
  private relief!: Relief;
  private earth!: Earth;
  private ground!: Ground;
  private marks!: Marks;
  private sky!: HTMLCanvasElement;
  private sprites: Sprite[][] = [];
  private villages: Sprite[] = [];
  private weather!: Weather;
  private land = new Land();
  private people = new People();
  private birds = new Birds();
  private fx = new Effects();
  private trees: Tree[] = [];
  private falling: Falling[] = [];
  private forest: number[] = [];
  private lonely: HexId[] = [];
  private open: HexId[] = [];
  private aim: HexId | null = null;
  private hovered: HexId | null = null;
  private stormSeen = 0;
  private stormAt: number | null = null;
  private party: number | null = null;
  private t = 0;
  private view: LiveView;
  private made = "";
  private standing!: Standing;
  /** The sky, the ground and the forest in one picture, for machines that cannot draw every tree every time. */
  private picture!: { canvas: HTMLCanvasElement; ctx: Ctx };
  private skyline!: Skyline;
  private pace = new Pace();

  constructor(private setup: SceneSetup) {
    this.view = setup.view;
    this.stormSeen = (setup.view.game as GreenWallGame | null)?.last?.at ?? 0;
    this.take(setup.view);
    this.forest = this.teams.map((t) => this.land.score(t));
  }

  private get teams(): number[] {
    return Array.from({ length: this.view.teamCount }, (_, i) => i);
  }

  private take(view: LiveView): "same" | "patches" | "land" {
    this.view = view;
    const { still, poster } = this.setup;
    const game = view.game as GreenWallGame | null;
    const hit = game?.last && game.last.at > this.stormSeen ? game.last : null;
    if (game?.last) this.stormSeen = game.last.at;
    if (hit && !still && this.weather) this.weather.strike(hit.from);
    const storm = !still && Boolean(this.weather?.blowing);
    const what = this.land.take(view, { once: still, poster, storm });
    this.stormAt = game?.storm?.warned ? game.storm.at : null;
    if (this.weather && this.stormAt === null) this.weather.calm();
    this.party = view.status === "over" ? (view.winners?.[0] ?? null) : null;

    const land = landOf(this.land.tiles);
    const playing = !poster && view.status === "running" && Boolean(game);
    this.open = playing ? aims(land, view.myTeam).map((t) => t.id) : [];
    this.aim = playing && view.myChoice && this.open.includes(view.myChoice) ? view.myChoice : null;
    this.lonely = this.stormAt === null || !playing ? [] : this.land.tiles.filter((t) => lonely(land, t)).map((t) => t.id);
    this.people.update(view, this.land.homes, this.land.shown);
    return what;
  }

  resize(f: Frame): void {
    this.f = f;
    this.build();
  }

  /** Everything that depends on the size of the picture or the shape of the land. */
  private build(): void {
    const { f, setup } = this;
    const { palette: pal, poster } = setup;
    const { focus } = f;
    const over = this.view.status === "over";
    const lobby = this.view.status === "lobby" || !this.view.game;
    const key = [this.land.key, lobby ? 1 : 0, over ? 1 : 0, f.w, f.h, focus.x, focus.y, focus.w, focus.h].map((n) => (typeof n === "number" ? Math.round(n) : n)).join();
    if (key === this.made) return;
    this.made = key;
    const sky = poster ? focus.h * 0.16 : lobby ? Math.min(60, focus.h * 0.13) : skyHeight(over ? 0 : focus.h);
    const horizon = focus.y + sky;
    const under = poster || lobby ? sky * 0.4 : focus.h > 420 && !over ? sky * 0.92 : 38;
    const foot = poster ? 0.07 * focus.h : lobby ? 34 : focus.h > 420 && !over ? 62 : 30;
    this.cam = new Camera([...this.land.shown.keys()], { x: focus.x + 10, y: horizon + under, w: focus.w - 20, h: focus.h - sky - under - foot }, horizon);
    this.relief = new Relief(this.land.tiles);
    this.earth = paintEarth(f.w, f.h, this.cam, this.relief, pal);
    this.ground = new Ground(f.w, f.h, f.scale, this.cam, this.relief, this.earth, pal);
    this.sky = paintSky(f, horizon, Math.min(1, f.scale), pal);
    this.sprites = growTrees(pal, this.cam.unit * 1.05, f.scale);
    this.villages = buildVillages(pal, this.cam.unit, f.scale);
    this.marks = new Marks(this.cam, this.relief, pal, this.view.myTeam);
    this.standing = new Standing(this.cam, this.relief, this.sprites, this.villages, this.earth.bare, f, pal);
    this.picture = makeCanvas(f.w, f.h, f.scale);
    this.skyline = new Skyline(focus, sky, f.scale, poster ? focus.w * 0.1 : skySide(focus.w));
    const seen = { w: focus.x + focus.w, h: f.h };
    if (this.weather) this.weather.fit(seen);
    else this.weather = new Weather(pal, seen, seen.w < 700);
    this.replant();
  }

  private replant(): void {
    this.trees = plantTrees(this.land.shown, this.relief);
    this.ground.repaint(this.land.shown, this.trees, this.sprites, this.villages, this.view.myTeam);
    const { ctx, canvas } = this.picture;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.sky, 0, 0, this.f.w, this.cam.horizon + 26);
    ctx.drawImage(this.ground.canvas, 0, 0, this.f.w, this.f.h);
    if (!this.pace.lively) this.standing.still(ctx, this.crowd());
  }

  private crowd(): Crowd {
    return {
      shown: this.land.shown, homes: this.land.homes, trees: this.trees, falling: this.falling, people: this.people.all,
      gust: this.weather.gust, t: this.t, mine: this.view.myTeam, big: this.view.game || this.setup.poster ? 1 : 1.25,
    };
  }

  update(view: LiveView): void {
    const team = this.view.myTeam;
    const stage = this.view.status;
    const what = this.take(view);
    if (what === "land" || team !== view.myTeam || stage !== view.status) {
      if (what === "land") this.forest = this.teams.map((t) => this.land.score(t));
      this.made = "";
      this.build();
    } else if (what === "patches") this.replant();
  }

  event(e: LiveEvent): void {
    if (this.setup.still || !e.spot || !e.player || e.team === undefined) return;
    const shown = this.land.shown.get(e.spot);
    if (!shown) return;
    this.people.works(e.player, e.spot, shown.ground === "water");
    const p = this.place(e.spot);
    const { palette: pal } = this.setup;
    if (e.kind === "trample") this.fx.burst(p.x, p.y - p.s * 0.2, 22, 120, [pal.soil!, pal.sand3!], 2.6);
    else this.fx.burst(p.x, p.y - p.s * 0.3, e.team === this.view.myTeam ? 30 : 16, 130, [teamColour(pal, e.team), pal.leaf3!], 2.1);
  }

  private place(id: HexId): { x: number; y: number; s: number } {
    const m = middle(id);
    return this.cam.at(m.x, m.y, this.relief.height(m.x, m.y));
  }

  step(dt: number, now: number): void {
    this.t += dt;
    if (this.stormAt !== null && !this.weather.blowing) this.weather.warn((this.view.game as GreenWallGame).storm!.from, clamp(1 - (this.stormAt - now) / WARNING_MS));
    this.weather.step(dt);
    let dirty = this.pace.step(dt);
    dirty = this.land.grow(dt) || dirty;
    for (const id of [...this.land.doomed]) {
      if (!this.weather.passed(this.place(id).x)) continue;
      this.falling.push(...this.trees.filter((t) => t.id === id).map((tree) => ({ tree, life: 1 })));
      this.land.lose(id);
      dirty = true;
    }
    if (dirty) this.replant();
    this.falling = this.falling.filter((t) => (t.life -= dt * 0.8) > 0);
    this.teams.forEach((t) => (this.forest[t] = ease(this.forest[t] ?? 0, this.land.score(t), dt, 2.2)));
    this.people.step(dt, this.t, this.party);
    this.birds.step(dt);
    this.fx.step(dt);
    if (this.party !== null && Math.random() < dt * 2.4) {
      const { focus } = this.f;
      const pal = this.setup.palette;
      this.fx.burst(focus.x + focus.w * (0.15 + Math.random() * 0.7), focus.y + focus.h * (0.1 + Math.random() * 0.45), 40, 170, [teamColour(pal, this.party), pal.moringa!], 2.4);
    }
  }

  settle(now: number): void {
    const late = this.land.settle();
    this.falling = [];
    this.forest = this.teams.map((t) => this.land.score(t));
    this.people.settle(this.party);
    if (this.stormAt !== null) this.weather.warn((this.view.game as GreenWallGame).storm!.from, clamp(1 - (this.stormAt - now) / WARNING_MS));
    if (late) this.replant();
  }

  pick(x: number, y: number): string | null {
    let best: { id: HexId; d: number } | null = null;
    for (const id of this.open) {
      const p = this.place(id);
      const d = Math.hypot((x - p.x) / p.s, (y - p.y) / (p.s * 0.72));
      if (d < 1.15 && (!best || d < best.d)) best = { id, d };
    }
    return best?.id ?? null;
  }

  hover(spot: string | null): void {
    this.hovered = spot;
  }

  draw(ctx: Ctx): void {
    const { f, cam, setup } = this;
    const { palette: pal, poster } = setup;
    ctx.drawImage(this.picture.canvas, 0, 0, f.w, f.h);
    if (this.view.game || poster) this.skyline.draw(ctx, this.sprites, this.teams.map((t) => this.forest[t] ?? 0));
    for (const t of this.land.shown.values()) {
      if (t.grow < 1 && t.team !== undefined) this.ground.spread(ctx, t);
      if (t.ground === "water") drawWater(ctx, this.place(t.id), this.t, pal);
    }
    if (this.open.length > 0) this.marks.open(ctx, this.open.filter((id) => id !== this.aim), this.hovered);
    if (this.aim) this.marks.target(ctx, this.aim, this.t);
    const crowd = this.crowd();
    if (this.pace.lively) this.standing.all(ctx, crowd);
    else this.standing.live(ctx, crowd);
    if (this.open.length > 0) this.marks.over(ctx, this.open.filter((id) => id !== this.aim && this.land.shown.get(id)?.team !== undefined), this.aim);
    if (!poster) {
      for (const t of this.land.shown.values()) if (t.ground === "water" && t.team === undefined) this.marks.worth(ctx, t.id, "3");
      for (const [team, id] of this.land.homes) this.marks.name(ctx, id, team, team === this.view.myTeam ? `Your village` : WORLDS["green-wall"].teams[team]!, f.type);
    }
    if (this.lonely.length > 0 && !this.weather.blowing) this.marks.danger(ctx, this.lonely, this.t, (id) => this.land.shown.get(id)?.team === this.view.myTeam);
    drawBirds(ctx, this.birds.over(this.land.hearts(this.view.teamCount)), cam, this.relief, pal);
    this.fx.draw(ctx);
    this.weather.dust(ctx);
    this.weather.draw(ctx, cam.horizon);
    if (this.aim) this.marks.pin(ctx, this.aim, this.t);
  }
}
