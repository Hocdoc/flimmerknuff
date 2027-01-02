import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop, sky } from "../finale";
import { cloud, disc, Particles, pill, rect, ridge, TEAM } from "../gfx";
import { at, fade, INK, line, pose, shape, type G } from "../vector";

/** Je Schwierigkeit: Tempo der Drohnen, Abstand der Gruppen, wie oft geschossen wird. */
const LEVELS = [
  { speed: 0.85, gap: 125, fire: 0.5 },
  { speed: 1, gap: 100, fire: 0.8 },
  { speed: 1.2, gap: 78, fire: 1.2 },
] as const;
const SPEED = 2.1;
const SAFE = 150;
const EXTRA_LIFE = 40000;
/** So lange dauert der Flug bis zum Reisebus. */
const STAGE = 60 * 32;
const COOL = 10;
export const MILK = 3;
/** Milchkanne verstärkt den Strahl, das Heu fängt einen Treffer ab, die Kuhglocke fegt den Himmel leer. */
export const EXTRAS = ["milch", "heu", "glocke"] as const;
export type Extra = (typeof EXTRAS)[number];

export const STAGES = [
  { name: t("Hochalm", "High Pasture"), sky: ["#4c9cd8", "#a4d4f0", "#ecf6ec"], far: "#a4bcd0", mid: "#6c9c6c", near: "#5cac44", deco: "tanne" },
  { name: t("Herbstwald", "Autumn Forest"), sky: ["#e49458", "#f4c088", "#fce8c4"], far: "#c89c84", mid: "#b46c34", near: "#8c8c34", deco: "laub" },
  { name: t("Gletscher", "Glacier"), sky: ["#5c84c0", "#a4c4e8", "#f0f6fc"], far: "#b4c8e0", mid: "#94b0d0", near: "#f0f8ff", deco: "schnee" },
  { name: t("Bergdorf", "Mountain Village"), sky: ["#6c5ca0", "#d48c98", "#fcd09c"], far: "#9c7c9c", mid: "#6c5c78", near: "#548c48", deco: "haus" },
  { name: t("Nachtflug", "Night Flight"), sky: ["#0c1434", "#24346c", "#5c5484"], far: "#2c3864", mid: "#1c284c", near: "#1c3c34", deco: "tanne" },
  { name: t("Almfest", "Alpine Fair"), sky: ["#3cacac", "#9cdccc", "#fcf0bc"], far: "#84b8a8", mid: "#5c9c6c", near: "#74b444", deco: "fest" },
] as const;
/** Filmer fliegen in Wellen, Selfiestangen stürzen, Ballone sind zäh, Blitzer knipsen zurück. */
const KINDS = [
  { hp: 1, points: 50, r: 9 },
  { hp: 2, points: 100, r: 10 },
  { hp: 6, points: 250, r: 15 },
  { hp: 3, points: 150, r: 10 },
] as const;

interface Cow { x: number; y: number; vx: number; vy: number; out: number; safe: number; cool: number; milk: number; hay: boolean; chain: number; last: number }
interface Foe { x: number; y: number; kind: number; hp: number; phase: number; home: number; cool: number; hurt: number; vx: number; vy: number; carry: boolean }
interface Shot { x: number; y: number; vx: number; vy: number; owner: PlayerIndex }
interface Flash { x: number; y: number; vx: number; vy: number }
export interface Bus { x: number; y: number; hp: number; full: number; time: number; hurt: number }

export class Almabtrieb implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level: number;
  cows: Cow[];
  foes: Foe[] = [];
  shots: Shot[] = [];
  flashes: Flash[] = [];
  extras: { x: number; y: number; kind: Extra; age: number }[] = [];
  bus: Bus | null = null;
  time = 0;
  private wave = 80;
  private tick = 0;
  private done = 0;
  private ring: { x: number; y: number; r: number } | null = null;
  private given = 0;
  private next: [number, number] = [EXTRA_LIFE, EXTRA_LIFE];
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = o.start ?? 1;
    this.cows = ([0, 1] as const).slice(0, o.players).map((i) => this.cow(i));
  }

  get reached(): number {
    return this.level;
  }
  private get stage() {
    return STAGES[(this.level - 1) % STAGES.length]!;
  }
  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.bus ? t("Der Reisebus!", "The tour bus!") : `${this.stage.name} ${this.level}` };
  }

  private cow(i: PlayerIndex): Cow {
    return { x: 40 + i * 34, y: this.o.players === 2 ? 98 + i * 27 : 115, vx: 0, vy: 0, out: 0, safe: SAFE, cool: 0, milk: 1, hay: false, chain: 0, last: 0 };
  }

  private add(i: PlayerIndex, n: number, x: number, y: number): void {
    this.score[i] += n;
    this.fx.points(x, y, n);
    if (this.score[i] < this.next[i]) return;
    this.next[i] += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    this.cows.forEach((c, i) => this.fly(c, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.shots = this.shots.filter((s) => {
      s.x += s.vx;
      s.y += s.vy;
      return s.x < W + 8 && s.y > -8 && s.y < H + 8 && !this.strike(s);
    });
    this.flashes = this.flashes.filter((f) => {
      f.x += f.vx;
      f.y += f.vy;
      return f.x > -10 && f.x < W + 10 && f.y > -10 && f.y < H + 10;
    });
    this.foes = this.foes.filter((f) => this.drift(f));
    this.extras = this.extras.filter((e) => this.float(e));
    if (this.ring && (this.ring.r += 7) > 340) this.ring = null;
    if (this.done > 0) {
      if (--this.done > 0) return;
      this.level++;
      this.time = 0;
      this.wave = 80;
      return;
    }
    this.time++;
    if (this.time < STAGE) {
      if (--this.wave <= 0) this.send();
    } else if (!this.bus && !this.foes.length) this.arrive();
    if (this.bus) this.drive(this.bus);
    this.cows.forEach((c, i) => this.danger(c, i as PlayerIndex));
    if (this.lives[0] + this.lives[1] <= 0) this.result = pointsResult(t("Notlandung!", "Emergency landing!"), this.score, this.o.players, t(`bis Etappe ${this.level}`, `reached stage ${this.level}`));
  }

  private fly(c: Cow, i: PlayerIndex, input: PlayerInput): void {
    if (this.lives[i] <= 0) return;
    if (c.out > 0) {
      if (--c.out === 0) Object.assign(c, this.cow(i));
      return;
    }
    if (c.safe > 0) c.safe--;
    if (c.cool > 0) c.cool--;
    if (this.tick - c.last > 90) c.chain = 0;
    const len = Math.max(1, Math.hypot(input.x, input.y));
    c.vx += ((input.x / len) * SPEED - c.vx) * 0.25;
    c.vy += ((input.y / len) * SPEED - c.vy) * 0.25;
    c.x = clamp(c.x + c.vx, 16, W - 30);
    c.y = clamp(c.y + c.vy, 22, H - 34);
    if (this.tick % 2 === 0) this.fx.puff(c.x - 15, c.y + 1, this.tick % 4 ? "#ffb52e" : "#ff6a2c", 3, -2.2 - Math.random(), (Math.random() - 0.5) * 0.5, 9);
    if (!input.fire || c.cool) return;
    c.cool = COOL;
    const ys = c.milk === 1 ? [0] : c.milk === 2 ? [-4, 4] : [-6, 0, 6];
    for (const y of ys) this.shots.push({ x: c.x + 16, y: c.y + 2 + y, vx: 5, vy: c.milk === 3 ? y * 0.09 : 0, owner: i });
    this.o.sound("throw");
  }

  /** Drohnen kommen in Gruppen, mit jeder Etappe gemischter. */
  private send(): void {
    const { random, skill } = this.o;
    this.wave = (LEVELS[skill].gap * (0.8 + random() * 0.5)) / (1 + Math.min(20, this.level) * 0.08);
    const kind = Math.min(3, Math.floor(random() * Math.min(4, 1.3 + this.level * 0.7)));
    const count = kind === 0 ? 4 + Math.min(3, Math.floor(this.level / 2)) : kind === 2 ? 1 : 2 + Number(this.level > 4);
    const y = 40 + random() * (H - 110);
    const phase = random() * 6;
    for (let k = 0; k < count; k++) this.foes.push(this.foe(kind, W + 14 + k * 24, kind === 0 ? y : clamp(y + (k - (count - 1) / 2) * 44, 30, H - 50), phase, k === count - 1 && random() < 0.55));
  }

  private foe(kind: number, x: number, y: number, phase: number, carry: boolean): Foe {
    return { x, y, kind, hp: KINDS[kind]!.hp, phase, home: y, cool: 40 + this.o.random() * 70, hurt: 0, vx: 0, vy: 0, carry };
  }

  private target(x: number, y: number): Cow | undefined {
    return this.cows.filter((c, i) => this.lives[i as PlayerIndex] > 0 && !c.out).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  }

  private drift(f: Foe): boolean {
    if (f.hp <= 0) return false;
    const pace = LEVELS[this.o.skill].speed * (1 + Math.min(20, this.level) * 0.05);
    f.phase += 0.045;
    if (f.hurt) f.hurt--;
    if (f.kind === 0) {
      f.x -= 1.5 * pace;
      f.y = clamp(f.home + Math.sin(f.phase + f.x / 40) * 30, 18, H - 34);
    } else if (f.kind === 1) {
      // Erst anfliegen, kurz zielen, dann mit der Stange voran losstürzen.
      if (f.cool > 0) {
        f.cool--;
        f.x -= f.x > W - 50 ? 1.6 * pace : 0.15;
        const c = this.target(f.x, f.y);
        if (c) f.y += clamp((c.y - f.y) * 0.02, -0.8, 0.8);
        if (f.cool < 1) f.vx = -3.1 * pace;
      } else f.x += f.vx;
    } else if (f.kind === 2) {
      f.x -= 0.5 * pace;
      f.y = f.home + Math.sin(f.phase * 0.7) * 12;
      if (--f.cool <= 0 && f.x < W) {
        f.cool = 110 / LEVELS[this.o.skill].fire;
        for (const a of [-0.4, 0, 0.4]) this.flash(f.x - 12, f.y + 8, Math.PI + a, 1.3);
      }
    } else {
      f.x -= (f.x > W - 70 ? 1.3 : 0.4) * pace;
      f.y = f.home + Math.sin(f.phase) * 22;
      if (--f.cool <= 0 && f.x < W - 10) {
        f.cool = 95 / LEVELS[this.o.skill].fire / (1 + Math.min(20, this.level) * 0.05);
        const c = this.target(f.x, f.y);
        if (c) this.flash(f.x - 8, f.y, Math.atan2(c.y - f.y, c.x - f.x), 1.7);
      }
    }
    return f.x > -24;
  }

  private flash(x: number, y: number, angle: number, speed: number): void {
    this.flashes.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
    this.o.sound("zap");
  }

  /** true = getroffen, die Milch ist weg. */
  private strike(s: Shot): boolean {
    const f = this.foes.find((q) => q.hp > 0 && Math.hypot(q.x - s.x, q.y - s.y) < KINDS[q.kind]!.r + 3);
    if (f) {
      f.hurt = 6;
      if (--f.hp > 0) this.o.sound("tick");
      else this.smash(f, s.owner);
      return true;
    }
    const b = this.bus;
    if (!b || Math.abs(s.x - b.x) > 40 || Math.abs(s.y - b.y) > 24) return false;
    b.hurt = 4;
    b.hp--;
    this.fx.burst(s.x, s.y, ["#ffffff"], 3, 1);
    if (b.hp > 0) return true;
    this.add(s.owner, 1500 + this.level * 250, b.x, b.y);
    for (let k = 0; k < 5; k++) this.fx.burst(b.x - 32 + k * 16, b.y + ((k * 13) % 30) - 15, ["#ffe27a", "#ff7a52", "#ffffff", "#d4301c"], 24, 3, 0.04);
    this.bus = null;
    this.flashes = [];
    this.done = 150;
    this.extras.push({ x: b.x, y: b.y, kind: "milch", age: 0 });
    this.o.sound("boom");
    this.o.sound("level");
    return true;
  }

  private smash(f: Foe, i: PlayerIndex): void {
    f.hp = 0;
    const c = this.cows[i]!;
    // Schnell hintereinander zählt mehr.
    c.chain = Math.min(8, c.chain + 1);
    c.last = this.tick;
    this.add(i, KINDS[f.kind]!.points * Math.max(1, Math.floor(c.chain / 2)), f.x, f.y - 8);
    this.fx.burst(f.x, f.y, ["#ffe27a", "#ff7a52", "#5a6478", "#ffffff"], f.kind === 2 ? 34 : 16, 2.4, 0.05);
    this.o.sound(f.kind === 2 ? "boom" : "splat");
    if (f.carry) this.extras.push({ x: f.x, y: f.y, kind: EXTRAS[[0, 1, 0, 2][this.given++ % 4]!]!, age: 0 });
  }

  private float(e: { x: number; y: number; kind: Extra; age: number }): boolean {
    e.age++;
    e.x -= 0.6;
    e.y = clamp(e.y + Math.sin(e.age / 18) * 0.5, 20, H - 36);
    const i = this.cows.findIndex((c, k) => this.lives[k as PlayerIndex] > 0 && !c.out && Math.hypot(c.x - e.x, c.y - e.y) < 20) as PlayerIndex;
    if ((i as number) < 0) return e.x > -12;
    const c = this.cows[i]!;
    if (e.kind === "milch") {
      if (c.milk === MILK) this.add(i, 300, e.x, e.y);
      c.milk = Math.min(MILK, c.milk + 1);
    } else if (e.kind === "heu") c.hay = true;
    else {
      this.ring = { x: c.x, y: c.y, r: 10 };
      this.flashes = [];
      for (const f of this.foes) if (f.x < W + 10) this.smash(f, i);
      if (this.bus) this.bus.hp = Math.max(1, this.bus.hp - 12);
    }
    this.o.sound(e.kind === "glocke" ? "clang" : "power");
    return false;
  }

  private arrive(): void {
    const full = Math.round((38 + this.level * 9) * (this.o.players === 2 ? 1.5 : 1) * [0.8, 1, 1.25][this.o.skill]!);
    this.bus = { x: W + 60, y: H / 2, hp: full, full, time: 0, hurt: 0 };
    this.o.sound("warn");
  }

  /** Der fliegende Reisebus: Blitzfächer, gezielte Blitze und Nachschub an Drohnen. */
  private drive(b: Bus): void {
    b.time++;
    if (b.hurt) b.hurt--;
    b.x += (W - 56 - b.x) * 0.02;
    b.y = H / 2 - 10 + Math.sin(b.time / 70) * 62;
    if (b.time < 120) return;
    const fire = LEVELS[this.o.skill].fire * (1 + Math.min(20, this.level) * 0.06);
    const angry = b.hp < b.full / 2 ? 1.35 : 1;
    if (b.time % Math.round(130 / fire / angry) === 0) for (let k = -2; k <= 2; k++) this.flash(b.x - 42, b.y, Math.PI + k * 0.3, 1.5);
    if (b.time % Math.round(85 / fire) === 40) {
      const c = this.target(b.x, b.y);
      if (c) this.flash(b.x - 42, b.y + 10, Math.atan2(c.y - b.y - 10, c.x - b.x + 42), 2);
    }
    if (b.time % 260 === 200) for (let k = 0; k < 2; k++) this.foes.push(this.foe(Math.min(1, this.level - 1), b.x - 20, b.y + (k ? 30 : -30), k, k === 1));
  }

  private danger(c: Cow, i: PlayerIndex): void {
    if (this.lives[i] <= 0 || c.out || c.safe) return;
    const near = (x: number, y: number, r: number) => Math.hypot(x - c.x, (y - c.y) * 1.2) < r;
    const flash = this.flashes.findIndex((f) => near(f.x, f.y, 10));
    const foe = this.foes.find((f) => f.hp > 0 && near(f.x, f.y, KINDS[f.kind]!.r + 7));
    const bus = this.bus && Math.abs(c.x - this.bus.x) < 50 && Math.abs(c.y - this.bus.y) < 30;
    if (flash < 0 && !foe && !bus) return;
    if (flash >= 0) this.flashes.splice(flash, 1);
    if (foe && foe.kind !== 2) this.smash(foe, i);
    if (c.hay) {
      c.hay = false;
      c.safe = 70;
      this.fx.burst(c.x, c.y, ["#ffe27a", "#d8b04c"], 30, 2.4, 0.05);
      this.o.sound("crunch");
      return;
    }
    this.lives[i]--;
    c.out = 90;
    this.fx.burst(c.x, c.y, ["#ffffff", TEAM[i], "#ffb52e", INK], 36, 2.8, 0.05);
    this.o.sound("moo");
    this.o.sound("hit");
  }

  bot(player: PlayerIndex): PlayerInput {
    const c = this.cows[player];
    if (!c || c.out) return { x: 0, y: 0, fire: false, analog: true };
    // Gefahren stoßen ab, Ziele und Extras ziehen an.
    let x = (52 + player * 14 - c.x) * 0.02;
    let y = 0;
    const shy = (ox: number, oy: number, r: number) => {
      const [dx, dy] = [c.x - ox, c.y - oy];
      const d = Math.hypot(dx, dy);
      if (d > r || d === 0) return;
      const force = (1 - d / r) * 3;
      x += (dx / d) * force;
      y += (dy / d + (Math.abs(dy) < 4 ? (c.y > H / 2 ? -0.8 : 0.8) : 0)) * force;
    };
    for (const f of this.flashes) shy(f.x + f.vx * 10, f.y + f.vy * 10, 38);
    for (const f of this.foes) shy(f.x - (f.kind === 1 ? 20 : 8), f.y, KINDS[f.kind]!.r + 34);
    const mate = this.cows[1 - player];
    if (mate && !mate.out) shy(mate.x, mate.y, 44);
    const gift = this.extras.find((e) => e.x < 200);
    const prey = this.foes.filter((f) => f.x > c.x + 30).sort((a, b) => a.x - b.x)[Math.min(player, this.foes.length - 1)];
    const goal = gift?.y ?? prey?.y ?? this.bus?.y ?? H / 2;
    y += clamp((goal - c.y) / 14, -0.9, 0.9);
    if (gift) x += clamp((gift.x - c.x) / 20, -0.8, 0.8);
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), fire: true, analog: true };
  }

  /** Mit Blumenkranz zurück im Tal. Ohne Rekord hängt die Kuh im Baum. */
  ending(g: G, time: number, happy: boolean): void {
    const s = STAGES[happy ? 0 : 1]!;
    sky(g, s.sky, 190);
    disc(g, "#fff8d8", 262, 46, 20);
    ridge(g, s.far, (x) => 140 - 40 * Math.abs(Math.sin(x / 50 + 1)), H);
    ridge(g, s.mid, (x) => 176 - 16 * Math.sin(x / 60), H);
    ridge(g, s.near, (x) => 206 + 4 * Math.sin(x / 40), H);
    if (!happy) {
      line(g, "#5c3c24", 13, [170, 230], [166, 120]);
      line(g, "#5c3c24", 7, [167, 150], [214, 112]);
      for (const [x, y, r] of [[150, 86, 34], [190, 74, 36], [224, 98, 26], [124, 108, 24]] as const) disc(g, "#c8742c", x, y, r);
      for (const [x, y, r] of [[146, 78, 20], [194, 64, 20]] as const) disc(g, "#e09844", x, y, r);
      this.cows.forEach((_, i) => pose(g, 176 + i * 46, 122 + Math.sin(time / 20 + i) * 3, { size: 1.9, turn: 2.7 }, () => drawCow(g, i as PlayerIndex, false, false, 0)));
      return;
    }
    pill(g, INK, 231, 149, 68, 60, 3);
    pill(g, "#b87844", 232, 150, 66, 58, 2);
    shape(g, "#8a4a2c", "M222 154L265 118L308 154z", INK, 1.2);
    pill(g, "#4a2818", 252, 176, 26, 32, [13, 13, 0, 0]);
    this.cows.forEach((_, i) => pose(g, Math.min(150 - i * 76, -40 - i * 60 + time * 1.6), 192 - hop(time, 10, i), { size: 2.5 }, () => drawCow(g, i as PlayerIndex, false, true, time)));
  }

  draw(g: G): void {
    this.drawLand(g);
    for (const e of this.extras) drawExtra(g, e.x, e.y, e.kind, this.tick);
    for (const f of this.foes) drawFoe(g, f, this.tick);
    if (this.bus) drawBus(g, this.bus, this.tick);
    for (const s of this.shots) {
      pill(g, INK, s.x - 5.7, s.y - 2.3, 11.4, 4.6, 2.3);
      pill(g, "#ffffff", s.x - 5, s.y - 1.6, 10, 3.2, 1.6);
      pill(g, s.owner ? "#a9c8ff" : "#ffb39a", s.x - 5, s.y - 1, 4, 2, 1);
    }
    this.cows.forEach((c, i) => {
      if (this.lives[i as PlayerIndex] <= 0 || c.out || c.safe % 10 >= 6) return;
      pose(g, c.x, c.y, { turn: c.vy * 0.08 }, () => drawCow(g, i as PlayerIndex, true, false, this.tick));
      if (!c.hay) return;
      g.strokeStyle = this.tick % 20 < 10 ? "#ffe27a" : "#e8b84c";
      g.lineWidth = 2;
      g.setLineDash([5, 3]);
      g.beginPath();
      g.ellipse(c.x, c.y, 22, 17, this.tick / 40, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    });
    for (const f of this.flashes) {
      const r = 4 + Math.sin(this.tick / 2 + f.x) * 0.8;
      g.globalAlpha = 0.35;
      disc(g, "#ffffff", f.x, f.y, r + 3);
      g.globalAlpha = 1;
      spark(g, f.x, f.y, r + 1.6, "#d4301c", this.tick / 9);
      spark(g, f.x, f.y, r, "#fff3a8", this.tick / 9);
    }
    if (this.ring) {
      g.strokeStyle = "#ffe27a";
      g.globalAlpha = Math.max(0, 1 - this.ring.r / 340);
      for (const r of [0, 10]) {
        g.lineWidth = 5 - r / 4;
        g.beginPath();
        g.arc(this.ring.x, this.ring.y, this.ring.r + r, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (this.bus) {
      pill(g, INK, 90, 8, 140, 7, 3.5);
      pill(g, "#d4301c", 91, 9, 138 * (this.bus.hp / this.bus.full), 5, 2.5);
    }
    this.fx.draw(g);
  }

  /** Landschaft in drei Ebenen, je näher, desto schneller. */
  private drawLand(g: G): void {
    const s = this.stage;
    const at0 = this.tick;
    const night = this.stage.name === STAGES[4].name;
    sky(g, s.sky, H);
    if (night) for (let k = 0; k < 40; k++) disc(g, "#ffffff", (((k * 89 - at0 * 0.05) % W) + W) % W, (k * 37) % 130, k % 5 ? 0.5 : 1);
    disc(g, night ? "#f4ecc8" : "#fff8d8", 250, 42, 17);
    for (let k = 0; k < 4; k++) {
      g.globalAlpha = night ? 0.15 : 0.9;
      cloud(g, ((((k * 113 - at0 * (0.25 + k * 0.05)) % 420) + 420) % 420) - 80, 40 + ((k * 29) % 62), 44 + k * 8, "#ffffff");
    }
    g.globalAlpha = 1;
    ridge(g, s.far, (x) => 178 - 58 * Math.abs(Math.sin((x + at0 * 0.2) / 71)) - 14 * Math.abs(Math.sin((x + at0 * 0.2) / 23)), H);
    ridge(g, s.mid, (x) => 200 - 18 * Math.sin((x + at0 * 0.5) / 47) - 7 * Math.sin((x + at0 * 0.5) / 19), H);
    const ground = (x: number) => 222 + 4 * Math.sin((x + at0 * 1.2) / 38);
    for (let k = 0; k < 9; k++) {
      const x = ((((k * 47 - at0 * 1.2) % 423) + 423) % 423) - 50;
      this.decorate(g, x, ground(x) + 2, k, night);
    }
    ridge(g, s.near, ground, H);
    g.globalAlpha = 0.25;
    ridge(g, "#1b2a1a", (x) => ground(x) + 9 + 2 * Math.sin((x + at0 * 1.2) / 13), H);
    g.globalAlpha = 1;
    for (let k = 0; k < 16 && s.deco !== "schnee"; k++) {
      const x = (((k * 29 - at0 * 1.2) % 464) + 464) % 464 - 60;
      disc(g, k % 3 ? "#ffffff" : "#ffd23c", x, ground(x) + 4 + (k % 3) * 2, 1.1);
    }
  }

  private decorate(g: G, x: number, y: number, k: number, night: boolean): void {
    const { deco } = this.stage;
    at(g, x, y, () => {
      if (deco === "haus" || deco === "fest") {
        if (k % 2) return;
        if (deco === "fest") {
          shape(g, k % 4 ? "#d4301c" : "#2350b8", "M-20 -16L0 -34L20 -16z", INK, 0.8);
          rect(g, "#fff3d8", -17, -16, 34, 16);
          for (let n = 0; n < 3; n++) rect(g, k % 4 ? "#d4301c" : "#2350b8", -13 + n * 11, -16, 5, 16);
          return;
        }
        rect(g, "#f4e0c0", -13, -18, 26, 18);
        shape(g, "#8a4a34", "M-18 -17L0 -32L18 -17z", INK, 0.8);
        for (const wx of [-8, 3]) rect(g, "#ffe27a", wx, -13, 5, 6);
        return;
      }
      const h = 22 + ((k * 7) % 14);
      line(g, "#5c3c24", 2.6, [0, 0], [0, -h * 0.5]);
      if (deco === "laub") {
        disc(g, k % 2 ? "#d8742c" : "#c89a2c", 0, -h * 0.8, h * 0.42);
        disc(g, k % 2 ? "#f0a04c" : "#e8c04c", -2, -h * 0.9, h * 0.22);
        return;
      }
      const c = deco === "schnee" ? "#7c9cb8" : night ? "#142c30" : "#2f6c3c";
      for (let n = 0; n < 3; n++) {
        const [w, top] = [h * (0.42 - n * 0.09), -h * (0.55 + n * 0.25)];
        fir(g, c, w, top, h * 0.4);
        if (deco === "schnee") fir(g, "#ffffff", w * 0.5, top - h * 0.2, h * 0.2);
      }
    });
  }
}

function fir(g: G, color: string, w: number, y: number, h: number): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-w, y + h * 0.5);
  g.lineTo(0, y - h * 0.5);
  g.lineTo(w, y + h * 0.5);
  g.fill();
}
/** Blitz als Stern. */
function spark(g: G, x: number, y: number, r: number, color: string, turn: number): void {
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k < 12; k++) {
    const q = k % 2 ? r * 0.55 : r;
    g.lineTo(x + Math.cos(turn + k * 0.5236) * q, y + Math.sin(turn + k * 0.5236) * q);
  }
  g.fill();
}

/** Kuh mit Raketenrucksack, Mitte im Ursprung. */
function drawCow(g: G, i: PlayerIndex, rocket: boolean, wreath: boolean, time: number): void {
  const s = Math.sin(time / 6) * 1.2;
  for (const [x, q] of [[-7, s], [-4, -s], [5, -s], [8, s]] as const) {
    line(g, INK, 3.4, [x, 5], [x - (rocket ? 4 : 0) + q, 11]);
    line(g, "#fffaf0", 2, [x, 5], [x - (rocket ? 4 : 0) + q, 10]);
  }
  line(g, INK, 1.2, [-11, -3], [-15, -6 + s], [-16, -3 + s]);
  shape(g, "#fffaf0", "M-11 -2Q-11 -8 -3 -8H6Q11 -8 11 -1Q11 6 5 6.5H-5Q-11 6.5 -11 -2z", INK, 0.9);
  shape(g, "#4a3430", "M-8 -7Q-3 -9 -1 -6Q-1 -1 -5 -1Q-10 -1 -8 -7zM3 6Q2 1 6 1Q10 2 8 6z");
  disc(g, "#f4a8a0", -3, 7, 2.8, 1.8);
  if (rocket) {
    pill(g, INK, -15.7, -13.7, 17.4, 7.4, 3.7);
    pill(g, TEAM[i], -15, -13, 16, 6, 3);
    pill(g, "#ffffff", -12, -12.3, 10, 1.5, 0.7);
    shape(g, "#8a94a8", "M-15 -12.5l-3.5 -1.5v8l3.5 -1.5z", INK, 0.7);
    line(g, TEAM[i], 2, [-2, -8], [1, 5]);
  }
  shape(g, "#fffaf0", "M8 -9Q10 -13 15 -11.5L19 -6Q20 -1 15 -1Q9 -1 8 -9z", INK, 0.9);
  disc(g, "#f4b8b0", 17, -3.6, 3.3, 2.7);
  disc(g, INK, 16.3, -3.9, 0.5);
  disc(g, INK, 18.3, -3.9, 0.5);
  line(g, "#d8c090", 1.5, [9.5, -11.5], [8.5, -15]);
  line(g, "#d8c090", 1.5, [14, -12], [15, -15.5]);
  shape(g, "#4a3430", "M8 -10l-5 -1.5l3.5 4z", INK, 0.5);
  disc(g, "#ffffff", 13.3, -8, 1.9);
  disc(g, INK, 13.9, -7.9, 1);
  line(g, TEAM[i], 1.8, [8, -3], [11, 1]);
  disc(g, INK, 11, 3.2, 2.6);
  disc(g, "#ffd23c", 11, 3.2, 2);
  if (wreath) for (let k = 0; k < 5; k++) disc(g, ["#d4301c", "#ffe27a", "#ffffff", "#ff9cc4", "#2350b8"][k]!, 8 + k * 2, -13.5 - (k % 2), 1.9);
}

function drawFoe(g: G, f: Foe, time: number): void {
  const hot = f.hurt > 0;
  const body = (c: string) => (hot ? "#ffffff" : c);
  const rotor = (x: number, y: number) => {
    const w = 6 * Math.abs(Math.cos(time * 0.9));
    g.globalAlpha = 0.6;
    disc(g, "#e8f0f8", x, y, 6, 1);
    g.globalAlpha = 1;
    line(g, INK, 1, [x - w, y], [x + w, y]);
  };
  at(g, f.x, f.y, () => {
    if (f.kind === 2) {
      // Ballon mit Fernglasgästen
      g.fillStyle = hot ? "#ffffff" : fade(g, -14, 0, 14, 0, "#f4a83c", "#e8622c", "#b83c2c");
      g.beginPath();
      g.ellipse(0, -7, 14, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.9;
      g.stroke();
      for (const x of [-5, 5]) line(g, "#fff3d8", 1.6, [x, -19], [x * 1.7, -7], [x, 5]);
      line(g, INK, 0.7, [-7, 5], [-4, 11]);
      line(g, INK, 0.7, [7, 5], [4, 11]);
      pill(g, INK, -5.6, 10, 11.2, 7.6, 2);
      pill(g, "#b87844", -5, 10.6, 10, 6.4, 1.6);
      for (const x of [-2.5, 2.5]) disc(g, "#f0b98a", x, 8.6, 2), disc(g, INK, x - 1, 8.5, 0.8);
      return;
    }
    line(g, INK, 2, [-8, -4], [8, -4]);
    rotor(-8, -6.5);
    rotor(8, -6.5);
    pill(g, INK, -6.7, -5.7, 13.4, 9.4, 4);
    pill(g, body(["#7a8cac", "#c8508c", "", "#4a9a7c"][f.kind]!), -6, -5, 12, 8, 3.4);
    if (f.kind === 1) {
      // Selfiestange mit Handy
      const out = f.cool > 0 ? 9 : 16;
      line(g, INK, 1.6, [-5, 1], [-5 - out, 4]);
      pill(g, INK, -9 - out, -1, 4.6, 8.6, 1);
      pill(g, "#9cdcf4", -8.3 - out, 0, 3.2, 6, 0.6);
      disc(g, "#ffffff", -2, -1.2, 2.2);
      disc(g, INK, -2.7, -1.2, 1);
      return;
    }
    disc(g, INK, -3, 0.5, 3.6);
    disc(g, f.kind === 3 && f.cool < 20 ? "#ffffff" : "#9cdcf4", -3, 0.5, 2.6);
    disc(g, INK, -3.6, 0.5, 1.1);
    if (f.kind === 3) shape(g, f.cool < 20 ? "#fff3a8" : "#d8e0ec", "M1 -5h5v-4h-5z", INK, 0.7);
    disc(g, time % 30 < 15 ? "#ff3c2c" : "#5a2020", 4.5, -2, 1);
    if (f.carry) pill(g, INK, -3.5, 5, 7, 6, 1), pill(g, "#ffd23c", -2.8, 5.6, 5.6, 4.7, 0.7);
  });
}

function drawBus(g: G, b: Bus, time: number): void {
  const hot = b.hurt > 0;
  at(g, b.x, b.y, () => {
    for (const x of [-26, 0, 26]) {
      const w = 15 * Math.abs(Math.cos(time * 0.6 + x));
      line(g, INK, 2, [x, -20], [x, -28]);
      g.globalAlpha = 0.5;
      disc(g, "#e8f0f8", x, -28, 15, 1.6);
      g.globalAlpha = 1;
      line(g, INK, 1.6, [x - w, -28], [x + w, -28]);
    }
    pill(g, INK, -43, -21, 86, 42, 9);
    pill(g, hot ? "#ffffff" : fade(g, 0, -20, 0, 20, "#f4d04c", "#e08c2c"), -42, -20, 84, 40, 8);
    rect(g, hot ? "#ffffff" : "#d4301c", -42, 5, 84, 5);
    pill(g, INK, -40, -15, 12, 17, 3);
    pill(g, "#9cdcf4", -39, -14, 10, 15, 2.4);
    for (let k = 0; k < 5; k++) {
      pill(g, INK, -25 + k * 13, -14, 11, 13, 2);
      pill(g, "#bce8f8", -24.3 + k * 13, -13.3, 9.6, 11.6, 1.6);
      disc(g, "#f0b98a", -19.5 + k * 13, -4.5, 3.4);
      const snap = (time + k * 17) % 90 < 6;
      pill(g, INK, -22 + k * 13, -6, 5, 3.6, 0.7);
      if (snap) disc(g, "#ffffff", -20 + k * 13, -4.5, 4);
    }
    disc(g, "#fff3a8", -39, 13, 3);
    for (const x of [-25, 25]) {
      disc(g, INK, x, 20, 8);
      disc(g, "#8a94a8", x, 20, 4);
    }
    line(g, INK, 1, [-36, -9], [-31, -7]);
  });
}

function drawExtra(g: G, x: number, y: number, kind: Extra, time: number): void {
  at(g, x, y, () => {
    g.globalAlpha = 0.3;
    disc(g, "#ffffff", 0, 0, 13 + Math.sin(time / 8) * 1.5);
    g.globalAlpha = 1;
    disc(g, INK, 0, 0, 10.7);
    disc(g, "#fff3c4", 0, 0, 9.7);
    if (kind === "milch") {
      shape(g, "#b8c4d4", "M-4 7V-1L-2 -4V-6H2V-4L4 -1V7z", INK, 0.9);
      rect(g, "#ffffff", -2.5, 0, 1.5, 5);
      line(g, INK, 0.9, [-3, -7], [3, -7]);
    } else if (kind === "heu") {
      pill(g, INK, -6.7, -4.7, 13.4, 9.4, 2);
      pill(g, "#e8c04c", -6, -4, 12, 8, 1.6);
      for (const px of [-3, 3]) line(g, "#a8702c", 1, [px, -4], [px, 4]);
    } else {
      shape(g, "#ffb52e", "M-5 4Q-4 -5 0 -5T5 4z", INK, 0.9);
      disc(g, INK, 0, 5, 1.7);
      line(g, INK, 1.4, [-1.5, -6.5], [1.5, -6.5]);
    }
  });
}
