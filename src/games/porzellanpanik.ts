import { t } from "../i18n";
import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop } from "../finale";
import { mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const COLS = 13;
const BW = 22;
const BH = 11;
const LEFT = (W - COLS * BW) / 2;
const TOP = 26;
/** Innenkanten des Geschirrschranks. */
const EDGE = 10;
const LID = 14;
const TRAY_Y = 222;
const R = 3;
/** Je Schwierigkeit: Tempo des Flummis, halbe Breite des Tabletts, wie oft aus Geschirr etwas herausfällt. */
const LEVELS = [
  { speed: 1.9, half: 24, drop: 0.24 },
  { speed: 2.3, half: 20, drop: 0.18 },
  { speed: 2.8, half: 16, drop: 0.14 },
] as const;
const MAX_SPEED = 4.2;
/** So lange klebt der Flummi höchstens am Tablett. */
const HOLD = 240;
export const MAX_BALLS = 6;
/** Prallt ein Flummi so lange nur an Wänden und Pfannen ab, bekommt er einen Schubs. */
const BORED = 600;
const LONG = 900;

/** Geschirr: Teller, Tassen und Schüsseln in Farben; die Suppenschüssel springt erst, die Pfanne hält alles aus. */
const WARE = {
  w: { color: "#fffdf0", dark: "#c9c3d6", accent: "#5e97ff", points: 10, hits: 1 },
  b: { color: "#8fb8f0", dark: "#4a78c0", accent: "#fffdf0", points: 20, hits: 1 },
  g: { color: "#8fd6a4", dark: "#4a9a68", accent: "#fffdf0", points: 30, hits: 1 },
  r: { color: "#f08a78", dark: "#b8443a", accent: "#ffe27a", points: 40, hits: 1 },
  y: { color: "#ffd86a", dark: "#c9922a", accent: "#d4301c", points: 50, hits: 1 },
  s: { color: "#d8a0d8", dark: "#8a5a96", accent: "#fffdf0", points: 80, hits: 2 },
  p: { color: "#4a4358", dark: "#2a2433", accent: "#8a839c", points: 0, hits: Infinity },
} as const;
type Ware = keyof typeof WARE;

export const SHELVES: { name: string; rows: readonly string[] }[] = [
  { name: t("Sonntagsgeschirr", "Sunday Best"), rows: ["yyyyyyyyyyyyy", "rrrrrrrrrrrrr", "ggggggggggggg", "bbbbbbbbbbbbb", "wwwwwwwwwwwww"] },
  { name: t("Tassenturm", "Cup Tower"), rows: ["......y......", ".....rrr.....", "....ggggg....", "...bbbbbbb...", "..wwwwwwwww..", ".bbbbbbbbbbb.", "sssssssssssss"] },
  { name: t("Schachbrett", "Checkerboard"), rows: ["r.r.r.r.r.r.r", ".y.y.y.y.y.y.", "g.g.g.g.g.g.g", ".b.b.b.b.b.b.", "r.r.r.r.r.r.r", ".y.y.y.y.y.y.", "w.w.w.w.w.w.w"] },
  { name: t("Teekanne", "Teapot"), rows: ["......y......", "....sssss....", "gg.ggggggg.gg", ".ggggggggggg.", "..ggrrrrrgg.g", "..ggrrrrrgggg", "...ggggggg...", "....wwwww...."] },
  { name: t("Pfannenregal", "Pan Rack"), rows: ["bbbbbbbbbbbbb", "wwwwwwwwwwwww", "pp..rrrrr..pp", "....yyyyy....", "gggg.....gggg", "..pp.....pp..", "wwwwwwwwwwwww"] },
  { name: t("Zwei Schränke", "Two Cabinets"), rows: ["sssss...sssss", "ybbby...ybbby", "ybrby...ybrby", "ybbby...ybbby", "yyyyy...yyyyy", "......p......", "wwwww...wwwww"] },
  { name: t("Fischplatte", "Fish Platter"), rows: ["....bbbbb....", "g..bbbbbbbb..", "gg.bbbbbbybb.", ".ggbbbbbbbbbb", "gg.bbbbbbbrr.", "g..bbbbbbbb..", "....sssss...."] },
  { name: t("Polterabend", "Wedding Eve"), rows: [".rr.......rr.", "rrrr.....rrrr", "rrrrr...rrrrr", "prrrrrrrrrrrp", "..rrrrrrrrr..", "...sssssss...", "....rrrrr....", "......r......"] },
];

/** breit: großes Tablett. honig: Flummi bleibt kleben. drei: drei Flummis. ruhe: langsamer. erbsen: mit Feuer schießen. herz: ein Leben. */
export const EXTRAS = ["breit", "honig", "drei", "ruhe", "erbsen", "herz"] as const;
type Extra = (typeof EXTRAS)[number];
const LUCK: readonly Extra[] = ["breit", "breit", "honig", "honig", "drei", "drei", "drei", "ruhe", "ruhe", "erbsen", "erbsen", "herz"];

const ICONS: Record<Extra, Sprite> = {
  breit: new Sprite([".........", "..t...t..", ".tt...tt.", "ttttttttt", ".tt...tt.", "..t...t.."], { t: "#2350b8" }),
  honig: new Sprite(["..kkkkk..", ".yyyyyyy.", ".yywwyyy.", ".ywyyyyy.", ".yyyyyyy.", "..yyyyy.."], { k: "#7a4219", y: "#e0951c", w: "#fff0c2" }),
  drei: new Sprite(["...rr....", "...rr....", ".........", "gg.....bb", "gg.....bb"], { r: "#d4301c", g: "#2f8f5a", b: "#2350b8" }),
  ruhe: new Sprite(["...kkk...", "..kkskk..", "..kskkk.f", ".ffkkkfff", "fffffffff"], { k: "#a8602a", s: "#f0b98a", f: "#5a9a48" }),
  erbsen: new Sprite(["....g....", "...ggg...", "....g....", "g...g...g", "gg.....gg", "g.......g"], { g: "#3f8a3a" }),
  herz: new Sprite([".rr..rr.", "rwrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rrrr..", "...rr..."], { r: "#d4301c", w: "#ffb3a0" }),
};
const FANT = new Sprite(
  ["......gggggggg..........", "....gggggggggggg.gggg...", "...ggggggggggggggggggg..", "..gggggggggggddddggggggg", "..ggggggggggddddddggeggg", ".gggggggggggddddddggeggg", ".gggggggggggdddddddggggg", "gggggggggggggdddddgggggg", "g.gggggggggggddddgwwgggg", "g.ggggggggggggggggwwwggg", "..gggggggggggggg....wggg", "..ggggggggggggg......ggg", "..gggggggggggg.......ggg", "..gggg...ggggg......ggg.", "..gggg...gggg....g.ggg..", "..gggg...gggg....gggg...", "..kkkk...kkkk..........."],
  { g: "#9a94a8", d: "#7a7490", e: "#2a1420", w: "#fffdf0", k: "#5d5568" },
);
const CUP = new Sprite(mirror(["wwwwwwww", ".wbwbwbw", ".wwwwwww", "..wwwwww", "...wwwww", "dddddddd", ".ddddddd"]), { w: "#fffdf0", b: "#5e97ff", d: "#c9c3d6" });

export interface Brick { x: number; y: number; ware: Ware; hits: number }
export interface Ball { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; held: number; at: number; dull: number }
interface Tray { x: number; half: number; long: number; honey: number; peas: number; reload: number; fired: boolean }

export class Porzellanpanik implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  bricks: Brick[] = [];
  balls: Ball[] = [];
  trays: Tray[] = [];
  drops: { x: number; y: number; extra: Extra }[] = [];
  private peas: { x: number; y: number; owner: PlayerIndex }[] = [];
  private pause = 0;
  /** Wo der letzte Flummi heruntergefallen ist. */
  private lastX = 0;
  private tick = 0;
  private fx = new Particles();
  private mind = [0, 1].map(() => ({ aim: 0, ball: null as Ball | null, up: false }));

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.startLevel(0);
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Schrank", "Cabinet")} ${this.level}` };
  }

  private get speed(): number {
    // Jeder Schrank ist etwas schneller als der vorige.
    return Math.min(LEVELS[this.o.skill].speed + (this.level - 1) * 0.08, 3.4);
  }

  private active(i: number): boolean {
    return this.lives[i as PlayerIndex] > 0;
  }

  private startLevel(server: PlayerIndex): void {
    const { rows } = SHELVES[(this.level - 1) % SHELVES.length]!;
    this.bricks = rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === "." ? [] : [{ x: LEFT + x * BW, y: TOP + y * BH, ware: c as Ware, hits: WARE[c as Ware].hits }])));
    this.trays = Array.from({ length: this.o.players }, (_, i) => this.newTray(i));
    this.peas = [];
    this.drops = [];
    this.serve(server);
  }

  private newTray(i: number): Tray {
    return { x: this.o.players === 1 ? W / 2 : i ? W * 0.72 : W * 0.28, half: LEVELS[this.o.skill].half, long: 0, honey: 0, peas: 0, reload: 0, fired: true };
  }

  private serve(i: PlayerIndex): void {
    this.balls = [{ x: this.trays[i]!.x, y: TRAY_Y - R, vx: 0, vy: 0, owner: i, held: HOLD, at: 6, dull: 0 }];
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    if (this.result) return;
    this.tick++;
    this.trays.forEach((p, i) => this.active(i) && this.moveTray(p, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.pause > 0) {
      if (--this.pause === 0) {
        this.level++;
        this.startLevel(this.active(0) ? 0 : 1);
      }
      return;
    }
    this.balls = this.balls.filter((b) => this.moveBall(b));
    this.movePeas();
    this.moveDrops();
    if (!this.bricks.some((b) => b.ware !== "p")) {
      this.pause = 80;
      this.balls = [];
      this.drops = [];
      this.peas = [];
      this.o.sound("win");
    } else if (!this.balls.length) this.lose(this.nearest(this.lastX));
  }

  private moveTray(p: Tray, i: PlayerIndex, input: PlayerInput): void {
    const base = LEVELS[this.o.skill].half;
    if (p.long > 0) p.long--;
    if (p.honey > 0) p.honey--;
    if (p.peas > 0) p.peas--;
    if (p.reload > 0) p.reload--;
    p.half += clamp((p.long > 0 ? base * 1.55 : base) - p.half, -1, 1);
    // Zwei Tabletts schieben sich nicht aneinander vorbei.
    const other = this.trays[1 - i];
    const both = other && this.active(1 - i);
    const min = both && i === 1 ? other.x + other.half + p.half + 1 : EDGE + p.half;
    const max = both && i === 0 ? other.x - other.half - p.half - 1 : W - EDGE - p.half;
    p.x = clamp(p.x + clamp(input.x * 1.3, -1, 1) * 4.2, Math.min(min, W - EDGE - p.half), Math.max(max, EDGE + p.half));
    const press = input.fire && !p.fired;
    p.fired = input.fire;
    for (const b of this.balls) {
      if (b.held <= 0 || b.owner !== i) continue;
      b.x = clamp(p.x + b.at, EDGE + R, W - EDGE - R);
      if (press || --b.held <= 0) this.launch(b, p);
    }
    if (input.fire && p.peas > 0 && p.reload === 0) {
      for (const side of [-1, 1]) this.peas.push({ x: p.x + side * (p.half - 4), y: TRAY_Y - 4, owner: i });
      p.reload = 16;
      this.o.sound("shoot");
    }
  }

  private launch(b: Ball, p: Tray): void {
    b.held = 0;
    this.bounceOff(b, p, this.speed);
  }

  /** Außen am Tablett fliegt der Flummi flacher weg, in der Mitte steil. */
  private bounceOff(b: Ball, p: Tray, speed: number): void {
    const angle = clamp((b.x - p.x) / (p.half + R), -1, 1) * 1.08;
    b.vx = Math.sin(angle) * speed;
    b.vy = -Math.cos(angle) * speed;
    b.y = TRAY_Y - R;
    b.dull = 0;
    this.o.sound("bounce");
  }

  /** false = heruntergefallen. */
  private moveBall(b: Ball): boolean {
    if (b.held > 0) return true;
    // In kleinen Schritten, damit auch ein schneller Flummi nichts überspringt.
    const steps = Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) / 1.5);
    for (let n = 0; n < steps; n++) {
      b.x += b.vx / steps;
      if (b.x < EDGE + R || b.x > W - EDGE - R) {
        b.x = clamp(b.x, EDGE + R, W - EDGE - R);
        b.vx *= -1;
      }
      const side = this.brickAt(b);
      if (side) {
        b.x -= b.vx / steps;
        b.vx *= -1;
        this.hit(side, b.owner, b);
      }
      b.y += b.vy / steps;
      if (b.y < LID + R) {
        b.y = LID + R;
        b.vy = Math.abs(b.vy);
      }
      const flat = this.brickAt(b);
      if (flat) {
        b.y -= b.vy / steps;
        b.vy *= -1;
        this.hit(flat, b.owner, b);
      }
      if (b.vy > 0 && b.y > TRAY_Y - R && b.y < TRAY_Y + 5) {
        const i = this.trays.findIndex((p, k) => this.active(k) && Math.abs(b.x - p.x) < p.half + R);
        if (i >= 0) {
          const p = this.trays[i]!;
          b.owner = i as PlayerIndex;
          this.bounceOff(b, p, Math.min(Math.hypot(b.vx, b.vy) * 1.012, MAX_SPEED));
          if (p.honey > 0) Object.assign(b, { held: HOLD, at: b.x - p.x, vx: 0, vy: 0 });
          return true;
        }
      }
    }
    if (++b.dull > BORED) this.nudge(b);
    if (b.y < H + 6) return true;
    this.lastX = b.x;
    return false;
  }

  /** Immer dieselbe Bahn zwischen Pfannen und Wand: ein Schubs in eine andere Richtung. */
  private nudge(b: Ball): void {
    const speed = Math.hypot(b.vx, b.vy);
    const angle = 0.35 + this.o.random() * 0.7;
    b.vx = Math.sin(angle) * speed * (this.o.random() < 0.5 ? -1 : 1);
    b.vy = Math.cos(angle) * speed * (Math.sign(b.vy) || 1);
    b.dull = 0;
  }

  private brickAt(b: { x: number; y: number }): Brick | undefined {
    return this.bricks.find((k) => b.x + R > k.x && b.x - R < k.x + BW && b.y + R > k.y && b.y - R < k.y + BH);
  }

  private hit(k: Brick, owner: PlayerIndex, ball?: Ball): void {
    const ware = WARE[k.ware];
    if (k.ware === "p") return this.o.sound("tick");
    if (ball) ball.dull = 0;
    if (--k.hits > 0) return this.o.sound("clink");
    this.bricks = this.bricks.filter((n) => n !== k);
    this.score[owner] += ware.points;
    this.fx.burst(k.x + BW / 2, k.y + BH / 2, [ware.color, ware.dark, "#ffffff"], 11, 1.9);
    this.o.sound("shatter");
    if (this.drops.length < 3 && this.o.random() < LEVELS[this.o.skill].drop) this.drops.push({ x: k.x + BW / 2, y: k.y + BH / 2, extra: LUCK[Math.floor(this.o.random() * LUCK.length)]! });
  }

  private nearest(x: number): PlayerIndex {
    if (!this.active(1)) return 0;
    if (!this.active(0)) return 1;
    return Math.abs(x - this.trays[0]!.x) <= Math.abs(x - this.trays[1]!.x) ? 0 : 1;
  }

  /** Zu zweit verliert ein Leben, wer dem letzten Flummi näher war. */
  private lose(i: PlayerIndex): void {
    this.lives[i]--;
    this.o.sound("boom");
    this.fx.burst(this.trays[i]!.x, TRAY_Y, ["#ffe27a", TEAM[i]], 24, 2);
    if (this.lives[0] + this.lives[1] <= 0) return this.end();
    this.drops = [];
    this.peas = [];
    this.trays = this.trays.map((p, k) => ({ ...this.newTray(k), x: p.x }));
    const next = this.active(i) ? i : ((1 - i) as PlayerIndex);
    this.serve(next);
  }

  private movePeas(): void {
    this.peas = this.peas.filter((p) => {
      p.y -= 5;
      if (p.y < LID) return false;
      const k = this.bricks.find((n) => p.x > n.x && p.x < n.x + BW && p.y > n.y && p.y < n.y + BH);
      if (!k) return true;
      this.hit(k, p.owner);
      return false;
    });
  }

  private moveDrops(): void {
    this.drops = this.drops.filter((d) => {
      d.y += 1.1;
      const i = this.trays.findIndex((p, k) => this.active(k) && Math.abs(d.x - p.x) < p.half + 7 && Math.abs(d.y - TRAY_Y) < 8);
      if (i >= 0) this.take(d.extra, i as PlayerIndex);
      return i < 0 && d.y < H + 8;
    });
  }

  take(extra: Extra, i: PlayerIndex): void {
    const p = this.trays[i]!;
    this.score[i] += 100;
    this.fx.burst(p.x, TRAY_Y - 4, ["#ffe27a", "#ffffff"], 16, 1.6);
    this.o.sound(extra === "herz" ? "life" : "pick");
    if (extra === "breit") p.long = LONG;
    else if (extra === "honig") p.honey = LONG;
    else if (extra === "erbsen") p.peas = LONG / 2;
    else if (extra === "herz") this.lives[i]++;
    else if (extra === "ruhe")
      for (const b of this.balls) {
        const f = (this.speed * 0.75) / (Math.hypot(b.vx, b.vy) || 1);
        b.vx *= f;
        b.vy *= f;
      }
    else {
      const b = this.balls.find((n) => n.held <= 0);
      if (!b) return;
      for (const turn of [-0.5, 0.5])
        if (this.balls.length < MAX_BALLS) this.balls.push({ ...b, vx: b.vx * Math.cos(turn) - b.vy * Math.sin(turn), vy: b.vx * Math.sin(turn) + b.vy * Math.cos(turn) });
    }
  }

  private end(): void {
    const [a, b] = this.score;
    const total = a + b;
    const text = this.o.players === 2 ? t(`Rot ${a}, Blau ${b}: zusammen ${total} Punkte`, `Red ${a}, Blue ${b}: ${total} points together`) : t(`${total} Punkte bis Schrank ${this.level}`, `${total} points, reached cabinet ${this.level}`);
    this.result = { title: t("Scherbenhaufen!", "Smashed to bits!"), text, record: total };
  }

  /** Wo der Flummi auf Höhe des Tabletts ankommt, Geschirr nicht mitgerechnet. */
  private landing(b: Ball): number {
    const span = W - 2 * (EDGE + R);
    const raw = b.x - EDGE - R + (b.vx / b.vy) * (TRAY_Y - R - b.y);
    const m = ((raw % (2 * span)) + 2 * span) % (2 * span);
    return EDGE + R + (m > span ? 2 * span - m : m);
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.trays[player];
    const mind = this.mind[player]!;
    if (!me || !this.active(player)) return { x: 0, y: 0, fire: false, analog: true };
    const partner = this.trays.length === 2 && this.active(1 - player) ? this.trays[1 - player]! : null;
    const falling = this.balls.filter((b) => b.held <= 0 && b.vy > 0).sort((a, b) => (TRAY_Y - a.y) / a.vy - (TRAY_Y - b.y) / b.vy);
    const ball = falling.find((b) => !partner || Math.abs(this.landing(b) - me.x) <= Math.abs(this.landing(b) - partner.x));
    // Je Anflug neu entscheiden, mit welcher Stelle er trifft, damit die Bahnen abwechseln.
    if (ball && (mind.ball !== ball || mind.up)) mind.aim = (this.o.random() - 0.5) * 1.75;
    mind.ball = ball ?? mind.ball;
    mind.up = !ball;
    const drop = this.drops.find((d) => d.y > 120 && (!ball || (TRAY_Y - ball.y) / ball.vy > 70));
    const goal = drop ? drop.x : ball ? this.landing(ball) - mind.aim * me.half : partner ? (player ? W * 0.72 : W * 0.28) : W / 2;
    const held = this.balls.some((b) => b.held > 0 && b.held < HOLD - 40 && b.owner === player);
    return { x: clamp((goal - me.x) / 9, -0.77, 0.77), y: 0, fire: (held || me.peas > 0) && this.tick % 20 < 10, analog: true };
  }

  /** Rekord: ein wackliger Tassenturm auf dem Tablett. Sonst steht der Elefant im Porzellanladen. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    rect(g, "#4f7f8a", 0, 0, W, H);
    for (let x = 0; x < W; x += 32) rect(g, "#578a95", x, 0, 16, H);
    rect(g, "#7a4a2a", 0, 196, W, H);
    rect(g, "#a9764c", 0, 196, W, 4);
    if (happy) {
      const count = 7;
      const sway = Math.sin(time / 24);
      for (let k = count - 1; k >= 0; k--) {
        const fall = Math.min(1, Math.max(0, (time - 10 - k * 14) / 18));
        if (fall > 0) big(g, CUP, W / 2 + sway * k * k * 0.75, 196 - k * 20 - (1 - fall) * 220, 3);
      }
      rect(g, "#c9c3d6", W / 2 - 62, 196, 124, 6);
      rect(g, "#fffdf0", W / 2 - 62, 196, 124, 2);
      const ball = hop(time, 40);
      for (const [i, x] of [40, 280].entries()) {
        rect(g, "#5f381f", x - 12, 214, 24, 3);
        rect(g, TEAM[i as PlayerIndex], x - 9, 199 - ball, 18, 12);
        rect(g, TEAM[i as PlayerIndex], x - 6, 196 - ball, 12, 18);
        rect(g, "#ffffff", x - 5, 199 - ball, 5, 5);
      }
      return;
    }
    // Regale mit den letzten heilen Tassen
    for (const y of [54, 100]) {
      rect(g, "#5a3015", 14, y, W - 28, 5);
      for (const [n, x] of [34, 286].entries()) {
        const fall = Math.max(0, time - 60 - n * 60 - y);
        big(g, CUP, x + fall * (n ? -0.3 : 0.3), Math.min(204, y + (fall * fall) / 26), 1.6, { steps: Math.min(4, fall / 5) * (n ? -1 : 1) });
      }
    }
    const walk = 2 + 4.5 * grow(time, 60);
    big(g, FANT, W / 2 + Math.sin(time / 40) * 10, 214 - Math.abs(Math.sin(time / 12)) * 5, walk, { flip: Math.cos(time / 40) < 0 });
    for (let i = 0; i < 70; i++) {
      const x = (i * 47) % W;
      const y = 206 + ((i * 29) % 30);
      const jolt = Math.abs(Math.sin(time / 12)) < 0.2 ? 2 : 0;
      rect(g, ["#fffdf0", "#8fb8f0", "#f08a78", "#c9c3d6"][i % 4]!, x, y - jolt, 3 + (i % 4), 2 + (i % 3));
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, "#24454f", 0, 0, W, H);
    for (let y = 30; y < H; y += 24) rect(g, "#2a4f5a", EDGE, y, W - EDGE * 2, 12);
    for (const x of [0, W - EDGE]) {
      rect(g, "#7a4a2a", x, 0, EDGE, H);
      rect(g, "#a9764c", x + 2, 0, 3, H);
    }
    rect(g, "#7a4a2a", 0, 0, W, LID);
    rect(g, "#a9764c", 0, 3, W, 4);
    rect(g, "#5a3015", EDGE, LID - 2, W - EDGE * 2, 2);
    for (const k of this.bricks) this.drawBrick(g, k);
    for (const d of this.drops) {
      rect(g, "#5a3015", d.x - 8, d.y - 7, 16, 13);
      rect(g, "#fff3c4", d.x - 7, d.y - 6, 14, 11);
      ICONS[d.extra].draw(g, d.x, d.y - 1);
    }
    for (const p of this.peas) {
      rect(g, "#8fd65a", p.x - 2, p.y - 2, 4, 4);
      rect(g, "#dff5b0", p.x - 1, p.y - 2, 1, 1);
    }
    this.trays.forEach((p, i) => {
      if (!this.active(i)) return;
      const left = p.x - p.half;
      const w = p.half * 2;
      rect(g, "#18323a", left + 2, TRAY_Y + 7, w - 4, 2);
      rect(g, TEAM[i as PlayerIndex], left, TRAY_Y, w, 6);
      rect(g, p.honey > 0 ? "#ffc24b" : "#fffdf0", left + 1, TRAY_Y, w - 2, 2);
      // Weiße Handschuhe an den Griffen
      for (const x of [left - 1, left + w - 6]) {
        rect(g, "#fffdf0", x, TRAY_Y + 1, 7, 6);
        rect(g, "#c9c3d6", x + 2, TRAY_Y + 5, 3, 2);
      }
      if (p.peas > 0) for (const x of [left + 3, left + w - 6]) rect(g, "#66b765", x, TRAY_Y - 4, 3, 5);
    });
    for (const b of this.balls) {
      const c = this.o.players === 2 ? ["#ff8a6a", "#7fb0ff"][b.owner]! : "#ffc24b";
      rect(g, c, b.x - 3, b.y - 2, 6, 4);
      rect(g, c, b.x - 2, b.y - 3, 4, 6);
      rect(g, "#ffffff", b.x - 1, b.y - 2, 2, 2);
    }
    this.fx.draw(g);
  }

  private drawBrick(g: CanvasRenderingContext2D, k: Brick): void {
    const { color, dark, accent } = WARE[k.ware];
    const { x, y } = k;
    if (k.ware === "p") {
      rect(g, dark, x + 1, y + 1, BW - 7, BH - 2);
      rect(g, color, x + 2, y + 2, BW - 9, BH - 5);
      rect(g, accent, x + 4, y + 3, 6, 1);
      rect(g, "#a8602a", x + BW - 6, y + 4, 5, 3);
      return;
    }
    // Teller von vorn: heller Rand, Muster in der Mitte
    rect(g, dark, x + 2, y + 1, BW - 4, BH - 2);
    rect(g, dark, x + 1, y + 2, BW - 2, BH - 4);
    rect(g, color, x + 2, y + 1, BW - 4, BH - 4);
    rect(g, color, x + 1, y + 2, BW - 2, BH - 6);
    rect(g, accent, x + 6, y + 3, 2, 2);
    rect(g, accent, x + 10, y + 4, 2, 2);
    rect(g, accent, x + 14, y + 3, 2, 2);
    if (k.ware === "s") {
      rect(g, dark, x + 4, y, BW - 8, 1);
      if (k.hits === 1) {
        // Sprung in der Schüssel
        rect(g, "#2a1420", x + 9, y + 1, 1, 3);
        rect(g, "#2a1420", x + 10, y + 4, 2, 1);
        rect(g, "#2a1420", x + 12, y + 5, 1, 4);
      }
    }
  }
}
