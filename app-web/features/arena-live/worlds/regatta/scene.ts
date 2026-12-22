import { MARKS, RIVER_M, SUNSET_MS, type RegattaGame } from "@/lib/domain/arena-live/worlds/regatta";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import { Effects } from "@/features/arena/scene/effects";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../meta";
import { clamp, ease, fade, teamColour } from "../../stage/paint";
import type { Ctx, Frame, SceneSetup, StageScene } from "../../stage/types";
import { drawCanoe, HULL, SEATS } from "./canoe";
import { farShore, nearShore, reeds, type Strip } from "./shore";
import { drawSky, drawWater, lightAt } from "./water";

interface Boat {
  m: number;
  to: number;
  /** Metres a second, for the wake and the crew's effort. */
  v: number;
  phase: number;
  effort: number;
  beat: number;
  pitch: number;
  crew: number;
  mine: number;
}

interface Ring {
  team: number;
  life: number;
}

/** How far the banks slide for each metre paddled. */
const SLIDE = 3;

/** A river at sunset: every canoe in its own lane, the town out on the banks, and the sun going down ahead of them. */
export class RegattaScene implements StageScene {
  private f!: Frame;
  private far!: Strip;
  private near!: Strip;
  private front!: Strip;
  private boats: Boat[] = [];
  private fx = new Effects();
  private rings: Ring[] = [];
  private t = 0;
  private dusk = 0.04;
  private centre = 0;
  private spread = 0;
  private over = false;
  private endsAt?: number;
  private party = 0;
  /** Lanes from the far side to the near: the player's own canoe is always the nearest. */
  private lanes: number[] = [];

  constructor(private setup: SceneSetup) {
    this.take(setup.view);
    for (const b of this.boats) b.m = b.to;
  }

  private take(view: LiveView): void {
    const game = view.game as RegattaGame | null;
    this.boats = Array.from({ length: view.teamCount }, (_, team) => {
      const crew = view.players.filter((p) => p.team === team && !p.away);
      const was = this.boats[team] ?? { m: 0, to: 0, v: 0, phase: team * 0.27, effort: 0.2, beat: 0, pitch: 0, crew: 1, mine: -1 };
      const seat = crew.findIndex((p) => p.id === view.me);
      return { ...was, to: game?.canoes[team]?.m ?? 0, crew: crew.length, mine: seat === -1 ? -1 : Math.min(SEATS - 1, seat) };
    });
    this.lanes = [...this.boats.keys()].sort((a, b) => Number(a === view.myTeam) - Number(b === view.myTeam));
    this.endsAt = view.endsAt;
    this.over = view.status === "over";
    if (view.status === "lobby") this.dusk = 0.04;
  }

  resize(frame: Frame): void {
    this.f = frame;
    const { w, scale } = frame;
    const tall = frame.focus.h;
    const { palette } = this.setup;
    this.far = farShore(Math.max(900, w * 1.4), tall * 0.17, Math.min(scale, 1), palette);
    this.near = nearShore(Math.max(1_400, w * 2), tall * 0.34, scale, palette);
    this.front = reeds(Math.max(1_400, w * 1.6), tall * 0.24, Math.min(scale, 1), palette);
  }

  update(view: LiveView): void {
    this.take(view);
  }

  event(e: LiveEvent): void {
    const boat = e.team === undefined ? undefined : this.boats[e.team];
    if (e.kind === "over" && this.boats.some((b) => b.to >= RIVER_M)) this.party = 8;
    if (!boat || e.team === undefined || this.setup.still) return;
    if (e.kind === "stroke") {
      const { x, y, s } = this.place(e.team);
      const power = e.spot?.includes("power");
      boat.effort = 1;
      boat.pitch = power ? 0.075 : 0.035;
      this.fx.burst(x + HULL * 0.46 * s, y + 6 * s, power ? 34 : 14, power ? 190 : 110, [this.setup.palette.foam!], power ? 2.4 : 1.7);
      if (e.spot?.includes("drum")) {
        boat.beat = 1;
        this.rings.push({ team: e.team, life: 1 });
      }
    } else if (e.kind === "miss") boat.effort = Math.min(boat.effort, 0.1);
    else if (e.kind === "mark" || e.kind === "home") {
      const { x, y, s } = this.place(e.team);
      this.fx.burst(x, y - 90 * s, 46, 170, [teamColour(this.setup.palette, e.team), this.setup.palette.sun!], 2);
    }
  }

  step(dt: number, now: number): void {
    this.t += dt;
    if (this.endsAt !== undefined && !this.over) this.dusk = ease(this.dusk, this.duskAt(now), dt, 1);
    for (const b of this.boats) {
      const m = ease(b.m, b.to, dt, 0.62);
      b.v = ease(b.v, dt > 0 ? (m - b.m) / dt : 0, dt, 4);
      b.m = m;
      b.effort = ease(b.effort, clamp(0.16 + b.v / 26), dt, 1.1);
      b.phase = (b.phase + dt * (0.42 + b.effort * 0.75)) % 1;
      const drum = Math.max(0, Math.cos(b.phase * Math.PI * 4)) ** 6 * 0.35;
      b.beat = Math.max(drum, b.beat - dt * 1.4);
      b.pitch = ease(b.pitch, 0, dt, 1.6);
    }
    this.aim(dt);
    this.rings = this.rings.filter((r) => (r.life -= dt * 0.9) > 0);
    this.fx.step(dt);
    if (this.party > 0) {
      this.party -= dt;
      if (Math.random() < dt * 3) {
        const { palette: p } = this.setup;
        const best = this.boats.reduce((a, b, i) => (b.to > this.boats[a]!.to ? i : a), 0);
        this.fx.burst(this.f.w * (0.15 + Math.random() * 0.7), this.f.focus.y + this.f.focus.h * (0.08 + Math.random() * 0.25), 54, 190, [teamColour(p, best), p.sun!], 2);
      }
    }
  }

  private duskAt(now: number): number {
    return clamp(1 - (this.endsAt! - now) / SUNSET_MS, 0.04, 1);
  }

  /** Keeps every canoe on screen: the view widens as they spread out. */
  private aim(dt: number): void {
    const ms = this.boats.map((b) => b.m);
    const [lo, hi] = [Math.min(...ms), Math.max(...ms)];
    const k = dt === Infinity ? 1 : 1 - Math.exp(-dt * 2.2);
    this.centre += ((lo + hi) / 2 - this.centre) * k;
    this.spread += (hi - lo - this.spread) * k;
  }

  settle(now: number): void {
    for (const b of this.boats) {
      b.m = b.to;
      b.effort = 0.5;
    }
    if (this.endsAt !== undefined) this.dusk = this.duskAt(now);
    this.aim(Infinity);
  }

  private get horizon(): number {
    return this.f.focus.y + this.f.focus.h * (this.setup.poster ? 0.42 : 0.44);
  }

  private get perMetre(): number {
    const room = this.f.focus.w - this.size(1) * HULL * 1.5;
    return Math.min(2.6, Math.max(120, room) / (this.spread + 60));
  }

  /** 0 for the far lane, 1 for the near one. */
  private lane(team: number): number {
    return Math.max(0, this.lanes.indexOf(team)) / Math.max(1, this.lanes.length - 1);
  }

  private size(lane: number): number {
    const { w, h } = this.f.focus;
    const fit = Math.min(1.25 * this.f.type, h / 400, w / 620);
    return fit * (0.72 + lane * 0.4);
  }

  /** Where a canoe sits: further lanes are higher and smaller. */
  private place(team: number): { x: number; y: number; s: number } {
    const { x, w, y, h } = this.f.focus;
    const lane = this.lane(team);
    const top = this.horizon + h * 0.19;
    const bottom = y + h * 0.9;
    return { x: x + w * 0.5 + (this.boats[team]!.m - this.centre) * this.perMetre, y: top + (bottom - top) * lane ** 1.1, s: this.size(lane) };
  }

  private at(m: number): number {
    return this.f.focus.x + this.f.focus.w * 0.5 + (m - this.centre) * this.perMetre;
  }

  draw(ctx: Ctx): void {
    const { w, h, focus } = this.f;
    const { palette: pal } = this.setup;
    const light = lightAt(pal, this.dusk, w, this.horizon, focus.h);
    drawSky(ctx, light, w, this.t, pal);
    this.tile(ctx, this.far, this.horizon - this.far.h + 2, 0.12, false);
    drawWater(ctx, light, w, h, this.t, this.centre * SLIDE, pal);
    this.tile(ctx, this.near, this.horizon - this.near.h * 0.72, 0.5, true);
    this.marks(ctx);
    for (const team of this.lanes) this.boat(ctx, team);
    // Names go on last, so no flag or crew ever covers one.
    if (!this.setup.poster) for (const team of this.lanes) this.name(ctx, team);
    this.fx.draw(ctx);
    this.tile(ctx, this.front, focus.y + focus.h - this.front.h * 0.42, 2.1, false);
  }

  /** A bank, sliding. The near one stops where the river meets the sea. */
  private tile(ctx: Ctx, strip: Strip, y: number, speed: number, ends: boolean): void {
    const { w } = this.f;
    const slide = this.centre * SLIDE * speed;
    const stop = ends ? this.landsEnd(strip, speed) - slide : Infinity;
    ctx.save();
    if (stop < w + strip.h) {
      // The last of the land runs down to a sandy point.
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(stop - strip.h * 1.3, 0);
      ctx.lineTo(stop - strip.h * 1.3, y + strip.h * 0.76);
      ctx.quadraticCurveTo(stop - strip.h * 0.5, y + strip.h * 0.8, stop, y + strip.h * 0.97);
      ctx.lineTo(stop, y + strip.h + 2);
      ctx.lineTo(-1, y + strip.h + 2);
      ctx.clip();
    }
    for (let x = -(slide % strip.w); x < w; x += strip.w) {
      ctx.drawImage(strip.canvas, x, y, strip.w, strip.h);
      if (strip.lamps) {
        ctx.globalAlpha = clamp((this.dusk - 0.3) * 1.9);
        ctx.drawImage(strip.lamps, x, y, strip.w, strip.h);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  /** Where the near shore stops, along the strip: just before something, so no house or palm is cut in half. */
  private landsEnd(strip: Strip, speed: number): number {
    const tail = strip.h * 1.3;
    const want = this.f.w * 0.78 + (RIVER_M - 60) * SLIDE * speed - tail;
    const inStrip = want % strip.w;
    const gap = strip.gaps?.filter((g) => g <= inStrip).at(-1) ?? inStrip;
    return want - inStrip + gap + tail;
  }

  /** Flagged poles at each quarter, and the great gate where the sea begins. */
  private marks(ctx: Ctx): void {
    const { focus } = this.f;
    const { palette: pal } = this.setup;
    const top = this.horizon + focus.h * 0.1;
    const s = this.size(0);
    ctx.textAlign = "center";
    for (const m of MARKS) {
      const x = this.at(m);
      if (x < -60 || x > this.f.w + 60) continue;
      ctx.fillStyle = pal.wood!;
      ctx.fillRect(x - 2 * s, top - 74 * s, 4 * s, 80 * s);
      ctx.fillStyle = pal.paper!;
      ctx.beginPath();
      ctx.roundRect(x - 27 * s, top - 82 * s, 54 * s, 24 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = pal.ink!;
      ctx.font = `600 ${13 * s}px Lexend, sans-serif`;
      ctx.fillText(`${m} m`, x, top - 65 * s);
    }
    const x = this.at(RIVER_M) + HULL * 0.4 * s;
    if (x > this.f.w + 200) return;
    const bottom = focus.y + focus.h;
    for (let i = 0; i < 9; i++) {
      // Breakers, longer and heavier towards us, each fading out at its ends.
      const y = this.horizon + focus.h * 0.13 + ((bottom - this.horizon - focus.h * 0.13) * i) / 8;
      const roll = Math.sin(this.t * 0.9 + i * 1.7) * 14;
      ctx.lineCap = "butt";
      for (let k = 0; k < 16; k++) {
        const along = k / 15;
        ctx.strokeStyle = fade(pal.foam!, Math.sin(along * Math.PI) * 0.75);
        ctx.lineWidth = 1.5 + i * 0.7;
        ctx.beginPath();
        const wave = (n: number) => y + Math.sin(n * 0.8 + this.t * 2.2 + i * 2) * (2 + i * 0.7);
        ctx.moveTo(x + 8 + roll + k * (14 + i * 3), wave(k));
        ctx.lineTo(x + 8 + roll + (k + 1) * (14 + i * 3), wave(k + 1));
        ctx.stroke();
      }
    }
    ctx.fillStyle = pal.wood!;
    for (const [px, py, ps] of [[x, this.horizon + focus.h * 0.1, 0.8], [x + 26, bottom - 4, 1.35]] as const) {
      ctx.fillStyle = pal.wood!;
      ctx.fillRect(px - 5 * ps * s, py - 170 * ps * s, 10 * ps * s, 174 * ps * s);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = pal[`t${i % 4}`]!;
        ctx.fillRect(px - 5 * ps * s, py - (162 - i * 26) * ps * s, 10 * ps * s, 9 * ps * s);
      }
    }
  }

  private boat(ctx: Ctx, team: number): void {
    const b = this.boats[team]!;
    const { x, y, s } = this.place(team);
    const { palette: pal } = this.setup;
    const bob = Math.sin(this.t * 1.5 + team * 1.9) * 2.2 * s;
    const fast = clamp(b.v / 16);

    // Shadow, then the wake spreading behind.
    ctx.fillStyle = fade(pal.water3!, 0.5);
    ctx.beginPath();
    ctx.ellipse(x - 4 * s, y + 15 * s, HULL * 0.52 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const back = x - HULL * 0.42 * s - i * 22 * s;
      const sway = Math.sin(this.t * 3 + i) * 2;
      ctx.strokeStyle = fade(pal.foam!, (0.14 + fast * 0.5) * (1 - i / 7));
      ctx.lineWidth = (2.6 - i * 0.2) * s;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(back, y + 13 * s + side * i * 1.8 * s + sway);
        ctx.lineTo(back - (16 + fast * 22) * s, y + 13 * s + side * (i + 1) * 2.1 * s + sway);
        ctx.stroke();
      }
    }
    for (const r of this.rings) {
      if (r.team !== team) continue;
      ctx.strokeStyle = fade(teamColour(pal, team), r.life * 0.9);
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.ellipse(x - HULL * 0.29 * s, y + 6 * s, (1 - r.life) * 230 * s + 20 * s, (1 - r.life) * 46 * s + 6 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s, s);
    drawCanoe(ctx, { team, crew: b.crew, mine: b.mine, phase: b.phase, effort: b.effort, beat: b.beat, pitch: b.pitch + Math.sin(this.t * 1.2 + team) * 0.008, t: this.t }, pal);
    ctx.restore();

    ctx.strokeStyle = fade(pal.foam!, 0.35 + fast * 0.5);
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(x - HULL * 0.44 * s, y + 15 * s + bob);
    ctx.quadraticCurveTo(x, y + (19 + fast * 3) * s, x + HULL * 0.47 * s, y + (11 - fast * 4) * s);
    ctx.stroke();
  }

  private name(ctx: Ctx, team: number): void {
    const { x, y, s } = this.place(team);
    const { palette: pal } = this.setup;
    const size = Math.max(11 * this.f.type, 12.5 * s);
    ctx.font = `600 ${size}px Lexend, sans-serif`;
    ctx.textAlign = "left";
    const words = WORLDS.regatta.teams[team]!;
    const wide = ctx.measureText(words).width;
    // On a big screen the words are too large to stand over a crew without hiding the next one, so they trail behind.
    const behind = this.f.type > 1;
    const lx = behind ? Math.max(this.f.focus.x + size * 1.2, x - HULL * 0.62 * s - wide) : x - HULL * 0.5 * s;
    const ly = y - (behind ? 22 : 82) * s;
    ctx.fillStyle = teamColour(pal, team);
    ctx.beginPath();
    ctx.roundRect(lx - size * 0.65, ly - size * 1.05, wide + size * 1.3, size * 1.55, size * 0.77);
    ctx.fill();
    ctx.fillStyle = pal.ink!;
    ctx.fillText(words, lx, ly + size * 0.1);
  }
}
