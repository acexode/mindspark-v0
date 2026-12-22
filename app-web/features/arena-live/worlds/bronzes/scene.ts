import { worthOf, type BronzesGame, type PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { clamp, fade, glow, teamColour } from "../../stage/paint";
import type { Ctx, Frame, SceneSetup, StageScene } from "../../stage/types";
import { Beams } from "./beam";
import { drawBoat } from "./boat";
import { Bubbles } from "./bubbles";
import { Crew, smooth } from "./crew";
import { Divers, LAMP } from "./diver";
import { Guardian } from "./guardian";
import { layoutOf, lineX, type Camera, type Layout } from "./layout";
import { Life } from "./life";
import { drawNet, glint, tag } from "./net";
import { drawPrize } from "./prize";
import { Relics, sizeOf } from "./relics";
import { drawFinds, drawLamp, type Look } from "./shelves";
import { moonAt, paintBackdrop, type Backdrop } from "./sea";

/** Where the others in a crew float, from the lead diver, in units of the layout's size. */
const MATES: ReadonlyArray<[number, number]> = [[-52, -30], [-92, -22], [-74, -58], [-112, -52]];

/** The sea from the moon down to where the guardian sleeps, with every crew at its own depth. */
export class BronzesScene implements StageScene {
  private f!: Frame;
  private l!: Layout;
  private back!: Backdrop;
  private relics!: Relics;
  private divers!: Divers;
  private beams!: Beams;
  private life: Life;
  private guardian: Guardian;
  private bubbles: Bubbles;
  private crews: Crew[] = [];
  private hoard: PieceId[] = [];
  private winners: number[] = [];
  private camera: Camera = "deck";
  private built = "";
  /** 1 as the camera moves, falling to 0: the picture comes up out of the dark. */
  private cut = 0;
  private troubled = false;
  private t = 7;

  constructor(private setup: SceneSetup) {
    const { palette } = setup;
    this.life = new Life(palette);
    this.guardian = new Guardian(palette);
    this.bubbles = new Bubbles(palette);
    this.take(setup.view);
    for (const c of this.crews) c.settle();
  }

  private take(view: LiveView): void {
    this.camera = view.status === "over" || !view.begun ? "deck" : "sea";
    if (this.setup.poster) this.camera = "sea";
    if (this.crews.length !== view.teamCount) this.crews = Array.from({ length: view.teamCount }, (_, team) => new Crew(team));
    for (const c of this.crews) c.take(view);
    const game = view.game as BronzesGame | null;
    this.hoard = game?.hoard ?? [];
    this.troubled = view.round?.phase === "reveal" && Boolean(game?.dives.some((d) => d.last && !d.last.ok));
    this.winners = view.winners ?? [];
  }

  resize(frame: Frame): void {
    this.f = frame;
    this.build();
  }

  /** Paints what does not move. Done again when the size, the number of crews or the camera changes. */
  private build(): void {
    const { f, setup } = this;
    const l = layoutOf(f, this.crews.length, this.camera, setup.poster);
    this.l = l;
    this.built = `${this.camera}:${this.crews.length}`;
    this.back = paintBackdrop(f, l, setup.palette);
    this.relics = new Relics(setup.palette, clamp(f.scale * (l.camera === "deck" ? l.boat : l.s) * 1.05, 0.6, 2));
    this.divers = new Divers(setup.palette, clamp(f.scale * l.s, 0.5, 1.6));
    this.beams = new Beams(setup.palette, Math.round(clamp(l.step * 1.75, 60, 250)));
    this.life.resize(f, l);
    this.guardian.resize(f, l);
  }

  update(view: LiveView): void {
    this.take(view);
    if (this.f && this.built !== `${this.camera}:${this.crews.length}`) {
      this.build();
      this.cut = this.setup.still ? 0 : 1;
    }
  }

  event(e: LiveEvent): void {
    if (e.team === undefined || this.setup.still) return;
    this.crews[e.team]?.event(e);
  }

  private woken(): { full: number; stir: number; towards: number | null } {
    const hit = this.crews.filter((c) => c.part("taken") > 0 && c.part("taken") < 0.92);
    const near = this.crews.some((c) => c.part("stirs") > 0 && c.part("stirs") < 0.85);
    return { full: hit.length ? 1 : 0, stir: near ? 0.62 : 0, towards: hit[0] ? this.l.lanes[hit[0].team]! : null };
  }

  step(dt: number): void {
    this.t += dt;
    this.cut = Math.max(0, this.cut - dt * 1.3);
    const { l } = this;
    const { palette: pal } = this.setup;
    for (const c of this.crews) {
      const done = c.step(dt);
      const net = c.netPos(l, this.t, this.guardian.den(l.lanes[c.team]));
      if (done === "home") {
        const x = lineX(l, c.team) + 26 * l.boat;
        this.bubbles.burst(x, l.surface - 20 * l.boat, 40, 130 * l.boat, pal.bronze2!);
        this.bubbles.burst(x, l.surface, 22, 90 * l.boat, pal.foam!);
      } else if (done === "lift") this.bubbles.burst(net.x, net.y, 22, 70 * l.s, pal.bronze2!);
      if (c.part("home") > 0.05) this.bubbles.trail(net.x, net.y + 14 * l.s, dt, 60, l.s);
      if (c.part("taken") > 0.4 && c.part("taken") < 0.6) this.bubbles.trail(net.x, net.y, dt, 90, l.s * 1.3);
      const at = c.at(l, this.t);
      if (this.camera === "sea") this.bubbles.trail(at.x - 14 * l.s, at.y - 40 * l.s, dt, 3 + c.effort * 14, l.s * 0.9);
    }
    const w = this.woken();
    this.guardian.step(dt, w.full, w.stir, w.towards);
    this.bubbles.step(dt, l.surface);
  }

  settle(): void {
    for (const c of this.crews) c.settle();
    this.guardian.settle(this.troubled ? 1 : 0, 0);
  }

  draw(ctx: Ctx): void {
    const { f, l, t, guardian } = this;
    // Whatever the question covers is not worth painting.
    const seen = this.setup.poster ? { w: f.w, h: f.h } : { w: Math.min(f.w, l.right + 4), h: Math.min(f.h, f.focus.y + f.focus.h + 6) };
    ctx.save();
    if (seen.w < f.w || seen.h < f.h) {
      ctx.fillStyle = this.setup.palette.sea4!;
      ctx.fillRect(0, 0, f.w, f.h);
      ctx.beginPath();
      ctx.rect(0, 0, seen.w, seen.h);
      ctx.clip();
    }
    ctx.drawImage(this.back.dark, 0, 0, f.w, f.h);
    this.life.behind(ctx, t);
    const look: Look = { l, t, pal: this.setup.palette, relics: this.relics };
    for (const c of this.crews) drawFinds(ctx, look, c);
    if (guardian.awake > 0.02) {
      // The whole sea holds its breath.
      ctx.fillStyle = fade(this.setup.palette.sea4!, 0.42 * guardian.awake);
      ctx.fillRect(0, l.surface, f.w, f.h - l.surface);
    }
    guardian.draw(ctx, t);
    this.kept(ctx);
    if (this.camera === "sea") {
      for (const c of this.crews) drawLamp(ctx, look, c, this.beams, this.back);
      for (const c of this.crews) this.diving(ctx, c);
    }
    this.bubbles.draw(ctx);
    for (const c of this.crews) this.boat(ctx, c);
    this.life.surface(ctx, t, moonAt(f, l).x);
    this.life.snow(ctx, t);
    if (this.cut > 0) {
      ctx.fillStyle = fade(this.setup.palette.sea4!, this.cut);
      ctx.fillRect(0, 0, f.w, f.h);
    }
    ctx.restore();
  }

  /** What she has taken, lying about her in the sand. */
  private kept(ctx: Ctx): void {
    this.hoard.slice(-10).forEach((id, i) => {
      const side = i % 2 ? 1 : -1;
      const den = this.guardian.den(side * 1e6);
      const x = den.x + side * (Math.floor(i / 2) * 0.13 - 0.06) * den.wide;
      this.relics.draw(ctx, id, x, den.low + (i % 3) * 4 * this.l.s, sizeOf(id) * this.l.s * 0.62, "dark", side * (0.2 + (i % 3) * 0.24));
    });
  }

  private diving(ctx: Ctx, c: Crew): void {
    const { l, t, guardian } = this;
    const { palette: pal, poster } = this.setup;
    const at = c.at(l, t);
    const top = { x: lineX(l, c.team), y: l.surface + 6 };
    const net = c.netPos(l, t, guardian.den(l.lanes[c.team]));
    // The air line up to the boat, slack in the current, and the weighted line beside it.
    ctx.lineCap = "round";
    ctx.strokeStyle = fade(teamColour(pal, c.team), 0.85);
    ctx.lineWidth = Math.max(1.4, 2.4 * l.s);
    ctx.beginPath();
    ctx.moveTo(top.x - 8 * l.s, top.y);
    ctx.bezierCurveTo(top.x - 26 * l.s, (top.y + at.y) / 2, at.x - 34 * l.s + Math.sin(t * 0.7) * 8 * l.s, at.y - 74 * l.s, at.x - 7 * l.s, at.y - 34 * l.s);
    ctx.stroke();
    ctx.strokeStyle = fade(pal.foam!, 0.34);
    ctx.lineWidth = 1;
    if (c.part("taken") < 0.46) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(net.x, net.y - 40 * l.s);
      ctx.stroke();
    }

    const s = l.s * 0.86;
    MATES.slice(0, Math.min(MATES.length, c.people - 1)).forEach(([mx, my], i) => {
      const [x, y] = [at.x + mx * l.s + Math.sin(t * 0.7 + i * 1.9) * 4 * l.s, at.y + my * l.s + Math.cos(t * 0.8 + i) * 4 * l.s];
      glow(ctx, x + LAMP.x * s * 0.56, y, 22 * l.s, pal.lamp!, 0.5);
      this.divers.draw(ctx, c.team, i + 1, x, y, s * 0.54, t + i, c.effort);
    });
    const rising = Math.sin(clamp(c.part("home") * 1.05) * Math.PI);
    if (rising > 0) {
      // A net on its way home carries its own light.
      glow(ctx, net.x, net.y, 120 * l.s, pal.bronze2!, 0.62 * rising);
      glow(ctx, net.x, net.y + 60 * l.s, 80 * l.s, pal.foam!, 0.2 * rising);
      for (let i = 0; i < 4; i++) glint(ctx, net.x + Math.sin(t * 2.2 + i * 2.6) * 34 * l.s, net.y - 8 * l.s + Math.cos(t * 2.7 + i * 1.7) * 26 * l.s, 15 * l.s, pal.lamp!, rising * (0.4 + 0.6 * Math.sin(t * 5 + i * 2) ** 2));
    }
    drawNet(ctx, pal, this.relics, c.net, net.x, net.y, l.s, t);
    this.divers.draw(ctx, c.team, 0, at.x, at.y, s, t, c.effort, c.part("taken") > 0 ? -0.25 : 0.08);
    const fly = c.flying(l, net);
    if (fly) {
      const size = sizeOf(fly.id) * l.s * (1 - fly.k * 0.42);
      glow(ctx, fly.x, fly.y - 42 * size, 86 * l.s, pal.bronze2!, 0.6 * Math.sin(clamp(c.part("lift") * 1.1) * Math.PI));
      if (fly.k > 0) this.relics.draw(ctx, fly.id, fly.x, fly.y, size, "lit", Math.sin(fly.k * Math.PI * 2) * 0.16);
      glint(ctx, fly.x - 10 * size, fly.y - 70 * size, 34 * l.s, pal.lamp!, Math.sin(c.part("lift") * Math.PI));
    }
    this.arms(ctx, c, net);
    if (poster) return;
    const worth = worthOf(c.net);
    if (worth && c.part("home") < 0.8 && c.part("taken") < 0.8) tag(ctx, pal, `Net ${worth}`, net.x, net.y + (36 + Math.min(6, c.net.length) * 3) * l.s + 8, Math.max(12 * this.f.type, 13 * l.s));
    if (c.mine >= 0) this.you(ctx, at.x + 3 * l.s, at.y - 56 * l.s);
  }

  private arms(ctx: Ctx, c: Crew, net: { x: number; y: number }): void {
    const k = c.part("taken");
    if (k > 0.12) this.guardian.reach(ctx, net, smooth((k - 0.12) / 0.32), this.t);
    const s = c.part("stirs");
    if (s > 0.1) this.guardian.reach(ctx, net, smooth(Math.sin(s * Math.PI)) * 0.72, this.t);
  }

  private you(ctx: Ctx, x: number, y: number): void {
    const { palette: pal } = this.setup;
    const by = y + Math.sin(this.t * 3) * 2;
    ctx.fillStyle = pal.paper!;
    ctx.beginPath();
    ctx.moveTo(x - 6.5, by - 8);
    ctx.lineTo(x + 6.5, by - 8);
    ctx.lineTo(x, by + 1);
    ctx.fill();
  }

  private boat(ctx: Ctx, c: Crew): void {
    const { l, t } = this;
    const { palette: pal } = this.setup;
    const deck = this.camera === "deck";
    const won = this.winners.includes(c.team);
    const x = deck ? l.lanes[c.team]! : lineX(l, c.team);
    const y = l.surface + Math.sin(t * 1.1 + c.team * 1.6) * 2.6 * l.boat;
    // Its lamp, lying on the water and going down into it.
    glow(ctx, x - 50 * l.boat, l.surface + 22 * l.boat, (90 + c.flare * 60) * l.boat, pal.lamp!, 0.3 + c.flare * 0.4);
    const home = [...c.home].sort((a, b) => b.worth - a.worth).map((b) => b.id);
    if (won && home[0]) drawPrize(ctx, pal, this.relics, home[0], x, y - 128 * l.boat, l.boat, t);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 0.9 + c.team) * 0.018);
    ctx.scale(l.boat, l.boat);
    drawBoat(ctx, { team: c.team, aboard: deck ? Math.min(20, c.people) : 1, mine: deck ? c.mine : -1, home: won ? home.slice(1) : home, flare: c.flare + (won ? 0.6 : 0), cheer: won, t: t + c.team }, pal, this.relics);
    ctx.restore();
  }
}
