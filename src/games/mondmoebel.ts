import { t } from "../i18n";
import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big } from "../finale";
import { Backdrop, Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Schwerkraft, Sprit und höchstes Tempo beim Aufsetzen. */
const LEVELS = [
  { gravity: 0.008, fuel: 340, soft: 0.8 },
  { gravity: 0.01, fuel: 270, soft: 0.62 },
  { gravity: 0.0125, fuel: 230, soft: 0.48 },
] as const;
const THRUST = 0.028;
const SIDE = 0.014;
/** Feuer ist die Notbremse: viel Schub, viel Durst. */
const BRAKE = 0.075;
const BRAKE_FUEL = 3.5;
/** Halbe Breite und Abstand von der Mitte bis zum Boden der Möbel. */
export const HALF = 8;
export const BOTTOM = 12;
const START_Y = 24;
const READY = 40;
const REST = 60;
const WRECK = 90;
/** Breite der Stellplätze; je schmaler, desto mehr Punkte. */
const PADS = [
  { w: 46, stars: 1 },
  { w: 34, stars: 2 },
  { w: 26, stars: 3 },
  { w: 34, stars: 2 },
] as const;

/** Möbeltaxi: Rot hat eine runde Kuppel, Blau ein eckiges Führerhaus. */
const HULL = ["..tttttttttttttt...", ".ttlttttttttttttt..", ".tttttttttttttttt..", ".dddddddddddddddd..", "..kkk........kkk...", "..k............k..."];
const CABINS = [
  [".......www.........", ".....wwwwwww.......", "....wwkkwwwww......"],
  ["....wwwwwwwww......", "....wwkkwwwww......", "....wwkkwwwww......"],
];
const TAXIS = CABINS.map(
  (cabin, i) => new Sprite([...cabin, ...HULL], [{ t: TEAM[0], d: "#8f1a0d", l: "#ffb39a", w: "#ffe9b8", k: "#c9c3d6" }, { t: TEAM[1], d: "#14307a", l: "#a9c8ff", w: "#cfe6ff", k: "#c9c3d6" }][i]!),
);
const FURNITURE = [
  // Sofa
  new Sprite(["..aaaaaaaaaaaa..", ".aaaaaaaaaaaaaa.", ".aabbbbbbbbbbaa.", "aaabbbbbbbbbbaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", ".k............k."], { a: "#3f9a63", b: "#6cc48c", k: "#5a3a22" }),
  // Klavier
  new Sprite(["bbbbbbbbbbbbbbbb", "bccccccccccccccb", "bbbbbbbbbbbbbbbb", "wkwkwwkwkwkwwkwk", "wwwwwwwwwwwwwwww", "bbbbbbbbbbbbbbbb", ".b............b."], { b: "#8a4f2a", c: "#b87443", w: "#fffdf0", k: "#1c1420" }),
  // Badewanne
  new Sprite(["............ss..", "............s...", "wwwwwwwwwwwwwwww", ".wwwwwwwwwwwwww.", ".wggggggggggggw.", "..wwwwwwwwwwww..", "..kk........kk.."], { w: "#f4f1fa", g: "#c4bfd4", s: "#e0b040", k: "#e0b040" }),
  // Kommode
  new Sprite(["aaaaaaaaaaaaaa", "abbbbbbbbbbbba", "abbbbbkkbbbbba", "aaaaaaaaaaaaaa", "abbbbbkkbbbbba", "aaaaaaaaaaaaaa", "k............k"], { a: "#b8692c", b: "#e39a4c", k: "#4a2a18" }),
  // Bett
  new Sprite(["aa..............", "aawww...........", "aawwwbbbbbbbbbaa", "aabbbbbbbbbbbbaa", "aabbbbbbbbbbbbaa", "aaaaaaaaaaaaaaaa", "a..............a"], { a: "#a8743c", w: "#fffdf0", b: "#d65a8a" }),
];

export interface Pad { x: number; y: number; w: number; stars: number; full: { kind: number; owner: PlayerIndex } | null }
export interface Taxi {
  x: number; y: number; vx: number; vy: number;
  fuel: number;
  kind: number;
  state: "ready" | "fly" | "landed" | "wreck" | "out";
  timer: number;
  /** Schub fürs Bild: links, rechts, unten (2 = Notbremse). */
  jets: [boolean, boolean, 0 | 1 | 2];
}
interface Rock { x: number; y: number; vx: number; vy: number }

export class Mondmoebel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  /** Bodenhöhe je Bildspalte. */
  ground: number[] = [];
  pads: Pad[] = [];
  taxis: Taxi[] = [];
  rocks: Rock[] = [];
  private rockIn = 200;
  private done = 0;
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Umzug", "Move")} ${this.level}` };
  }

  get soft(): number {
    return LEVELS[this.o.skill].soft;
  }
  private get gravity(): number {
    return LEVELS[this.o.skill].gravity + (this.level - 1) * 0.0006;
  }
  private get tank(): number {
    return Math.max(LEVELS[this.o.skill].fuel - (this.level - 1) * 4, 170);
  }

  private startLevel(): void {
    this.level++;
    this.rocks = [];
    this.rockIn = 200;
    this.done = 0;
    this.buildMoon();
    this.taxis = Array.from({ length: this.o.players }, (_, i) => (this.lives[i as PlayerIndex] > 0 ? this.newTaxi(i) : { ...this.newTaxi(i), state: "out" as const }));
  }

  private newTaxi(i: number): Taxi {
    const x = this.o.players === 1 ? W / 2 : i ? W / 2 + 50 : W / 2 - 50;
    return { x, y: START_Y, vx: 0, vy: 0, fuel: this.tank, kind: Math.floor(this.o.random() * FURNITURE.length), state: "ready", timer: READY, jets: [false, false, 0] };
  }

  /** Stellplätze gleichmäßig verteilt, dazwischen Gipfel. */
  private buildMoon(): void {
    const { random } = this.o;
    const plan = PADS.slice(0, this.o.players === 2 ? 4 : 3).map((p) => ({ p, order: random() })).sort((a, b) => a.order - b.order);
    const slot = W / plan.length;
    this.pads = plan.map(({ p }, i) => ({ x: Math.round(i * slot + 8 + random() * (slot - p.w - 16)), y: Math.round(170 + random() * 50), w: p.w, stars: p.stars, full: null }));
    const points: [number, number][] = [[0, 150 + random() * 50]];
    this.pads.forEach((p, i) => {
      points.push([p.x, p.y], [p.x + p.w, p.y]);
      const next = this.pads[i + 1];
      if (next) points.push([(p.x + p.w + next.x) / 2, Math.min(p.y, next.y) - 5 - random() * Math.min(20 + this.level * 6, 60)]);
    });
    points.push([W, 150 + random() * 50]);
    this.ground = Array.from({ length: W }, (_, x) => {
      const k = points.findIndex((q) => q[0] > x);
      const [x0, y0] = points[k - 1]!;
      const [x1, y1] = points[k]!;
      return Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    });
  }

  /** Höchster Punkt des Bodens in diesem Bereich; kleiner heißt höher. */
  private peak(from: number, to: number): number {
    let top = H;
    for (let x = Math.max(0, Math.floor(from)); x <= Math.min(W - 1, to); x++) top = Math.min(top, this.ground[x]!);
    for (const p of this.pads) if (p.full && p.x + p.w > from && p.x < to) top = Math.min(top, p.y - 9);
    return top;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.taxis.forEach((x, i) => this.updateTaxi(x, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.bump();
    this.updateRocks();
    if (this.taxis.every((x) => x.state === "out")) return this.end();
    if (this.pads.every((p) => p.full) && ++this.done > REST) {
      this.o.sound("win");
      this.startLevel();
    }
  }

  private updateTaxi(x: Taxi, i: PlayerIndex, input: PlayerInput): void {
    if (x.state === "out") return;
    if (x.state !== "fly") {
      if (--x.timer > 0) return;
      if (x.state === "ready") x.state = "fly";
      else if (this.lives[i] <= 0) x.state = "out";
      else if (this.pads.some((p) => !p.full)) Object.assign(x, this.newTaxi(i));
      return;
    }
    const side = Math.abs(input.x) > 0.2 && x.fuel > 0 ? clamp(input.x, -1, 1) : 0;
    const up = input.y < -0.2 && x.fuel > 0 ? clamp(-input.y * 1.3, 0, 1) : 0;
    const brake = input.fire && x.fuel > 0;
    x.jets = [side > 0, side < 0, brake ? 2 : up ? 1 : 0];
    x.vx += side * SIDE;
    x.vy += this.gravity - (brake ? BRAKE : up * THRUST);
    const before = x.fuel;
    x.fuel = Math.max(0, x.fuel - (brake ? BRAKE_FUEL : up) - Math.abs(side) * 0.3);
    if (x.fuel === 0 && before > 0) this.o.sound("lose");
    if ((brake || up) && this.tick % 6 === 0) this.o.sound("burn");
    x.x += x.vx;
    x.y += x.vy;
    if (x.x < HALF + 2 || x.x > W - HALF - 2) {
      x.x = clamp(x.x, HALF + 2, W - HALF - 2);
      x.vx *= -0.4;
    }
    if (x.y < 12) {
      x.y = 12;
      x.vy = Math.max(0, x.vy);
    }
    if (x.y + BOTTOM >= this.peak(x.x - HALF, x.x + HALF)) this.touch(x, i);
  }

  private touch(x: Taxi, i: PlayerIndex): void {
    const pad = this.pads.find((p) => !p.full && x.x - HALF >= p.x && x.x + HALF <= p.x + p.w);
    if (!pad || x.vy > this.soft || Math.abs(x.vx) > this.soft) return this.crash(x, i);
    pad.full = { kind: x.kind, owner: i };
    // Butterweich, also halb so schnell wie erlaubt, zählt doppelt.
    const gentle = x.vy <= this.soft / 2;
    this.score[i] += pad.stars * (gentle ? 200 : 100) + Math.round((x.fuel / this.tank) * 10) * 10;
    Object.assign(x, { state: "landed", timer: REST, y: pad.y - BOTTOM, vx: 0, vy: 0, jets: [false, false, 0] });
    this.fx.burst(x.x, pad.y, gentle ? ["#ffe27a", "#ffffff"] : ["#c9c3d6", "#8f889e"], gentle ? 26 : 12, 1.6);
    this.o.sound("pick");
  }

  private crash(x: Taxi, i: PlayerIndex): void {
    this.lives[i]--;
    Object.assign(x, { state: "wreck", timer: WRECK, vx: 0, vy: 0, jets: [false, false, 0] });
    this.fx.burst(x.x, x.y, ["#fff3c4", "#f0a030", TEAM[i], "#b8692c"], 40, 2.6);
    this.o.sound("boom");
  }

  /** Zwei Taxis stoßen sich ab, kaputt geht dabei nichts. */
  private bump(): void {
    const [a, b] = this.taxis;
    if (!a || !b || a.state !== "fly" || b.state !== "fly") return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= 20) return;
    const closing = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d;
    if (closing <= 0) return;
    const push = closing * 0.9;
    a.vx -= (push * dx) / d;
    a.vy -= (push * dy) / d;
    b.vx += (push * dx) / d;
    b.vy += (push * dy) / d;
    if (closing > 0.1) this.o.sound("bounce");
  }

  /** Ab dem dritten Umzug fliegen Meteoriten quer. */
  private updateRocks(): void {
    if (this.rocks.length < Math.min(this.level - 2, 4) && --this.rockIn <= 0) {
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.rocks.push({ x: dir > 0 ? -8 : W + 8, y: 50 + this.o.random() * 70, vx: dir * (0.5 + this.o.random() * 0.5), vy: 0.05 + this.o.random() * 0.1 });
      this.rockIn = 150 + this.o.random() * 200;
    }
    this.rocks = this.rocks.filter((r) => {
      r.x += r.vx;
      r.y += r.vy;
      if (r.x < -10 || r.x > W + 10) return false;
      if (r.y + 4 > this.peak(r.x - 3, r.x + 3)) {
        this.fx.burst(r.x, r.y, ["#f0a030", "#8f889e"], 10, 1.2);
        return false;
      }
      const hit = this.taxis.findIndex((x) => x.state === "fly" && Math.abs(x.x - r.x) < HALF + 4 && Math.abs(x.y - r.y) < BOTTOM + 2);
      if (hit < 0) return true;
      this.crash(this.taxis[hit]!, hit as PlayerIndex);
      return false;
    });
  }

  private end(): void {
    const total = this.score[0] + this.score[1];
    const text = this.o.players === 2 ? t(`Rot ${this.score[0]}, Blau ${this.score[1]}: zusammen ${total} Punkte`, `Red ${this.score[0]}, Blue ${this.score[1]}: ${total} points together`) : t(`${total} Punkte in Umzug ${this.level}`, `${total} points in move ${this.level}`);
    const [red, blue] = this.score;
    const winner = this.o.players === 1 || red === blue ? t("Alles zu Bruch!", "All in pieces!") : red > blue ? t("Rot gewinnt!", "Red wins!") : t("Blau gewinnt!", "Blue wins!");
    this.result = { title: winner, text, record: total };
  }

  bot(player: PlayerIndex): PlayerInput {
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    const me = this.taxis[player];
    if (!me || me.state !== "fly") return out;
    const other = this.taxis[1 - player];
    const free = this.pads.filter((p) => !p.full);
    if (!free.length) return { ...out, y: me.vy > 0 ? -1 : 0 };
    const mid = (p: Pad) => p.x + p.w / 2;
    // Zu zweit meidet er den Platz, über dem der andere schon schwebt.
    const cost = (p: Pad) => Math.abs(mid(p) - me.x) - p.stars * 12 + (other?.state === "fly" && free.length > 1 && Math.abs(mid(p) - other.x) < Math.abs(mid(p) - me.x) ? 200 : 0);
    const pad = free.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const dx = mid(pad) - me.x;
    const over = Math.abs(dx) < pad.w / 2 - HALF - 1;
    const height = pad.y - BOTTOM - me.y;
    let vx = clamp(dx * 0.03, -0.9, 0.9);
    let vy = over ? clamp(height * 0.022, this.soft * 0.42, 1.2) : clamp((this.peak(Math.min(me.x, mid(pad)) - HALF, Math.max(me.x, mid(pad)) + HALF) - 34 - me.y) * 0.03, -0.6, 0.9);
    const rock = this.rocks.find((r) => Math.abs(r.x + r.vx * 25 - me.x) < 34 && Math.abs(r.y - me.y) < 32);
    if (rock) {
      vy = rock.y > me.y || height < 30 ? -0.7 : 1;
      vx = Math.sign(rock.vx) * 0.6;
    }
    out.x = clamp((vx - me.vx) * 8, -1, 1);
    out.y = me.vy > vy ? -1 : 0;
    out.fire = me.vy > vy + 0.5 && height < 60;
    return out;
  }

  /** Gewonnen: Umzugsparade vor der Erde. Sonst trudeln Taxi und Möbel durchs All. */
  ending(g: CanvasRenderingContext2D, t: number, happy: boolean): void {
    rect(g, "#1b1836", 0, 0, W, H);
    for (let i = 0; i < 90; i++) rect(g, i % 4 ? "#6d679a" : "#fffdf0", (((i * 83 - t * (0.1 + (i % 3) * 0.1)) % W) + W) % W, (i * 59) % H, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
    g.save();
    g.translate(W / 2, 84);
    g.scale(4, 4);
    this.drawEarth(g, 0, 0);
    g.restore();
    for (let x = 0; x < W; x += 4) {
      const y = 206 + Math.sin(x / 31) * 7 + Math.sin(x / 11) * 3;
      rect(g, "#a7a0b8", x, y, 4, H);
      rect(g, "#dcd6e6", x, y, 4, 3);
    }
    for (const [x, y] of [[40, 226], [120, 222], [214, 228], [280, 224]] as const) rect(g, "#736c86", x, y, 24, 4);
    const n = this.o.players;
    for (let i = 0; i < n; i++) {
      if (happy) {
        const lead = ((t * 1.5 + i * 170) % 520) - 50;
        const wave = (dx: number) => (n === 2 ? 96 + i * 72 : 140) + Math.sin(t / 22 + dx / 40) * 9;
        for (let k = 3; k > 0; k--) {
          const x = lead - k * 46;
          for (let d = 0; d < 46; d += 6) rect(g, "#c9c3d6", x + d, wave(x + d) - 6, 3, 1);
          big(g, FURNITURE[(k + i * 2) % FURNITURE.length]!, x, wave(x) + 6, 2);
        }
        rect(g, "#ffe27a", lead - 32 - (t % 4 < 2 ? 5 : 0), wave(lead) - 2, 14, 4);
        big(g, TAXIS[i]!, lead, wave(lead) + 12, 2);
      } else big(g, TAXIS[i]!, (n === 2 ? 100 + i * 120 : W / 2) + Math.sin(t / 50 + i) * 16, 146 + Math.cos(t / 37 + i) * 10, n === 2 ? 3 : 4, { steps: Math.floor(t / 9) * (i ? -1 : 1) });
    }
    if (!happy)
      FURNITURE.forEach((f, k) => {
        const a = t / 110 + (k / FURNITURE.length) * 2 * Math.PI;
        big(g, f, W / 2 + Math.cos(a) * 126, 112 + Math.sin(a) * 74, 2, { steps: Math.floor(t / 7 + k * 5) * (k % 2 ? 1 : -1) });
      });
  }

  /** Himmel, Erde und Mondboden ändern sich nur mit dem Level. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    rect(g, "#1b1836", 0, 0, W, H);
    for (let i = 0; i < 70; i++) rect(g, i % 4 ? "#6d679a" : "#fffdf0", (i * 83 + 11) % W, (i * 59) % 170, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
    this.drawEarth(g, 268, 52);
    this.ground.forEach((y, x) => {
      rect(g, "#a7a0b8", x, y, 1, H - y);
      rect(g, "#dcd6e6", x, y, 1, 2);
      rect(g, "#8a839c", x, y + 16 + ((x * 7) % 5), 1, H);
    });
    for (let i = 0; i < 14; i++) {
      const x = (i * 67 + 20) % (W - 14);
      const y = Math.max(...this.ground.slice(x, x + 10)) + 8 + ((i * 13) % 20);
      rect(g, "#736c86", x, y, 9, 2);
      rect(g, "#c4bdd2", x + 1, y + 2, 7, 1);
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, this.ground, (b) => this.paintBackdrop(b));
    for (const p of this.pads) this.drawPad(g, p);
    for (const r of this.rocks) {
      for (let n = 1; n < 5; n++) rect(g, n < 3 ? "#f0a030" : "#a2502c", r.x - r.vx * n * 6 - 1, r.y - r.vy * n * 6 - 1, 3, 3);
      rect(g, "#5d5568", r.x - 4, r.y - 3, 8, 6);
      rect(g, "#5d5568", r.x - 3, r.y - 4, 6, 8);
      rect(g, "#a59cb4", r.x - 2, r.y - 3, 3, 2);
    }
    this.taxis.forEach((x, i) => this.drawTaxi(g, x, i as PlayerIndex));
    this.fx.draw(g);
    this.taxis.forEach((x, i) => this.drawTank(g, x, i as PlayerIndex));
  }

  private drawEarth(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    for (let y = -15; y < 15; y++) {
      const half = Math.round(Math.sqrt(15 * 15 - (y + 0.5) ** 2));
      rect(g, "#3f86c6", cx - half, cy + y, half * 2, 1);
      // Nachtseite
      rect(g, "#24457c", cx + half - Math.round(half * 0.5), cy + y, Math.round(half * 0.5), 1);
    }
    for (const [x, y, w, h] of [[-9, -8, 9, 5], [-7, -3, 5, 4], [-3, 4, 7, 5], [-11, 2, 3, 3]] as const) rect(g, "#6cc48c", cx + x, cy + y, w, h);
    rect(g, "#f4f1fa", cx - 4, cy - 14, 8, 2);
  }

  private drawPad(g: CanvasRenderingContext2D, p: Pad): void {
    rect(g, "#5a1f3d", p.x, p.y, p.w, 4);
    rect(g, p.full ? "#8a839c" : "#f3b93f", p.x, p.y, p.w, 2);
    if (!p.full) {
      // Blinklichter und Sterne für den Wert
      const on = this.tick % 40 < 20;
      for (const x of [p.x, p.x + p.w - 2]) rect(g, on ? "#fffdf0" : "#d4301c", x, p.y - 2, 2, 2);
      for (let n = 0; n < p.stars; n++) {
        const x = p.x + p.w / 2 + (n - (p.stars - 1) / 2) * 8;
        rect(g, "#fff0c2", x - 1, p.y + 6, 2, 6);
        rect(g, "#fff0c2", x - 3, p.y + 8, 6, 2);
      }
      return;
    }
    const s = FURNITURE[p.full.kind]!;
    s.draw(g, p.x + p.w / 2, p.y - s.h / 2);
    rect(g, TEAM[p.full.owner], p.x + p.w / 2 - 5, p.y + 6, 10, 3);
  }

  private drawTaxi(g: CanvasRenderingContext2D, x: Taxi, i: PlayerIndex): void {
    if (x.state === "wreck" || x.state === "out") return;
    const long = this.tick % 4 < 2 ? 2 : 0;
    const [right, left, down] = x.jets;
    if (left) rect(g, "#ffe27a", x.x + 9, x.y - 4, 4 + long, 2);
    if (right) rect(g, "#ffe27a", x.x - 13 - long, x.y - 4, 4 + long, 2);
    if (down) {
      for (const dx of [-11, 9]) {
        rect(g, "#f0a030", x.x + dx, x.y - 1, 3, (down === 2 ? 14 : 6) + long);
        rect(g, "#fffdf0", x.x + dx + 1, x.y - 1, 1, (down === 2 ? 9 : 3) + long);
      }
    }
    TAXIS[i]!.draw(g, x.x, x.y - 5);
    if (x.state !== "landed") {
      const s = FURNITURE[x.kind]!;
      s.draw(g, x.x, x.y + BOTTOM - s.h / 2);
      rect(g, "#c9c3d6", x.x - 6, x.y - 1, 1, 6);
      rect(g, "#c9c3d6", x.x + 5, x.y - 1, 1, 6);
    }
    // Ausrufezeichen: zu schnell zum Aufsetzen
    const fast = x.vy > this.soft || Math.abs(x.vx) > this.soft;
    if (x.state === "fly" && fast && this.peak(x.x - HALF, x.x + HALF) - x.y < 90) {
      rect(g, "#1b1836", x.x + 13, x.y - 14, 6, 14);
      rect(g, "#ffe27a", x.x + 15, x.y - 12, 2, 6);
      rect(g, "#ffe27a", x.x + 15, x.y - 4, 2, 2);
    }
  }

  /** Tankanzeige oben: Rot links, Blau rechts. */
  private drawTank(g: CanvasRenderingContext2D, x: Taxi, i: PlayerIndex): void {
    if (x.state === "out") return;
    const left = i ? W - 76 : 8;
    const share = x.fuel / this.tank;
    rect(g, "#fff0c2", left, 7, 68, 8);
    rect(g, "#1b1836", left + 1, 8, 66, 6);
    if (share > 0.25 || this.tick % 20 < 12) rect(g, TEAM[i], left + 2, 9, 64 * share, 4);
    // Zapfsäule
    const px = i ? left - 9 : left + 71;
    rect(g, "#fff0c2", px, 6, 5, 9);
    rect(g, "#1b1836", px + 1, 7, 3, 3);
    rect(g, "#fff0c2", px + 6, 8, 1, 6);
  }
}
