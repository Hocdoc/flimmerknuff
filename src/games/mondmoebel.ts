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
/** Ein Umzugsziel: Schwerkraft und Wind ändern das Fliegen, der Rest das Aussehen. */
interface Planet {
  gravity: number;
  wind: number;
  /** Form der Berge zwischen den Stellplätzen. */
  shape: "zacken" | "huegel" | "stufen";
  /** Zwischen zwei Plätzen spuckt ein Vulkan. */
  lava?: boolean;
  cheese?: boolean;
  sky: readonly [string, string, string];
  /** Boden: Fläche, Kante, Tiefe, Flecken, helle Flecken. */
  soil: readonly [string, string, string, string, string];
  /** Farben, die der Wind mitträgt. */
  dust: readonly string[];
}
export const PLANETS: readonly Planet[] = [
  // Mond
  { gravity: 1, wind: 0, shape: "zacken", sky: ["#1b1836", "#1b1836", "#242046"], soil: ["#a7a0b8", "#dcd6e6", "#8a839c", "#736c86", "#c4bdd2"], dust: [] },
  // Mars mit Sandsturm
  { gravity: 1.12, wind: 0.005, shape: "stufen", sky: ["#4a2038", "#7a3440", "#b0553f"], soil: ["#c4623a", "#f0a060", "#9a4428", "#7c341e", "#dc8450"], dust: ["#f0b070", "#d88850"] },
  // Eisplanet mit Schneetreiben
  { gravity: 0.88, wind: 0.0035, shape: "huegel", sky: ["#14304e", "#1d4a6c", "#2f7088"], soil: ["#a8d4e6", "#ffffff", "#78aeca", "#5c94b4", "#d4f0f8"], dust: ["#ffffff", "#c8e8f4"] },
  // Käsemond: federleicht und löchrig
  { gravity: 0.72, wind: 0, shape: "huegel", cheese: true, sky: ["#2a1840", "#3a2050", "#52305c"], soil: ["#f0c040", "#ffe890", "#d89c28", "#b87a18", "#ffe070"], dust: [] },
  // Vulkanmond
  { gravity: 1.05, wind: 0, shape: "zacken", lava: true, sky: ["#1c0f1c", "#38141c", "#64201c"], soil: ["#5a4650", "#a07a78", "#40303c", "#2c1f2a", "#8a5a50"], dust: [] },
  // Ringplanet: schwer und stürmisch
  { gravity: 1.2, wind: 0.0045, shape: "stufen", sky: ["#0f2a34", "#17424a", "#2a6a62"], soil: ["#6a8a5c", "#b4d08a", "#4c6a48", "#38503a", "#8cac70"], dust: ["#b4d08a", "#e0f0b0"] },
];
/** Extras am Ballon: Sprit, Schild gegen einen Absturz, Fallschirm für diese Lieferung, Trinkgeld. */
export const EXTRAS = ["sprit", "schild", "schirm", "trinkgeld"] as const;
export type Extra = (typeof EXTRAS)[number];
const EXTRA_SPRITES: Record<Extra, Sprite> = {
  sprit: new Sprite([".kkk..k.", ".k.k.k..", "rrrrrrr.", "rwrrrwrr", "rrwrwrrr", "rrrwrrrr", "rrwrwrrr", "rwrrrwrr", "dddddddd"], { k: "#1b1836", r: "#e2371f", w: "#ffe27a", d: "#8f1a0d" }),
  schild: new Sprite(["bbbbbbbb", "bwwllllb", "bwllllbb", "bwllllbb", "bllllldb", ".bllldb.", ".blldb..", "..bbb...", "...b...."], { b: "#14507a", w: "#ffffff", l: "#6cc4e8", d: "#3f86c6" }),
  schirm: new Sprite(["..rrrr..", ".rwrrwr.", "rrwrrwrr", "rrwrrwrr", "k.k..k.k", ".k.kk.k.", "..k..k..", "...bb...", "...bb..."], { r: "#e85a8a", w: "#fffdf0", k: "#6a5a7a", b: "#8a4f2a" }),
  trinkgeld: new Sprite(["..kkkk..", ".kyyyyk.", "kywyyyyk", "kwyddyyk", "kyydyydk", "kyyddydk", "kyyyyydk", ".kyyddk.", "..kkkk.."], { k: "#8a5a10", y: "#ffd23c", w: "#fffdf0", d: "#c98a1a" }),
};
const UFO_FROM = 4;
const UFO_Y = 40;
const UFO = new Sprite([".......ggggg.......", ".....gglwwwgg......", ".....gwwgggggg.....", "...sssssssssssss...", ".ssslsssssssssssss.", "sysssyssssysssysssy", ".ddddddddddddddddd.", "....ddddddddddd...."], { g: "#7ae0a0", w: "#e8fff0", l: "#e8fff0", s: "#9a94b4", d: "#5a5478", y: "#ffe27a" });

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
  // Fernseher
  new Sprite([".....k....k.....", "......k..k......", "..bbbbbbbbbbbb..", "..bggggggggbyb..", "..bgwgggggggbb..", "..bggggggggbyb..", "..bbbbbbbbbbbb..", "...k........k..."], { b: "#8a4f2a", g: "#4aa0a8", w: "#d8f6f6", y: "#ffd23c", k: "#c9c3d6" }),
  // Aquarium
  new Sprite(["wwwwwwwwwwwwww", "wllllllllllllw", "wloolllllgllgw", "wooollolllggllw", "wloolllllgllgw", "wyyyyyyyyyyyyw", "kkkkkkkkkkkkkk"], { w: "#e8f6fa", l: "#5ab8dc", o: "#f08a24", g: "#3f9a63", y: "#e8c878", k: "#5a3a22" }),
  // Herd
  new Sprite(["kk..kkk..kkk..kk", "wwwwwwwwwwwwwwww", "wrwrwrwwwwwwwwww", "wwwwwwwwwkkkkkww", "wkkkkkkwwkooookw", "wkoookkwwkkkkkww", "wwwwwwwwwwwwwwww", ".k............k."], { w: "#f4f1fa", k: "#3a3444", r: "#e2371f", o: "#f0a030" }),
  // Kaktus im Topf, quer verpackt
  new Sprite(["....gg..gg......", ".rr..g..g..g....", "rrrggggggggggp..", "rrrgyggyggyggpp.", "rrrggggggggggp..", ".rr...g...g.....", "......gg..gg...."], { r: "#c4623a", g: "#4f9a4a", y: "#c8f0a0", p: "#f27ab0" }),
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
  shield: boolean;
  chute: boolean;
}
/** Meteorit; Lavabrocken fallen im Bogen zurück. */
interface Rock { x: number; y: number; vx: number; vy: number; lava?: boolean }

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
  gift: { x: number; y: number; kind: Extra; timer: number } | null = null;
  private giftIn = 0;
  /** Fliegt quer und hebt mit seinem Strahl alles an, was darunter gerät. */
  ufo: { x: number; dir: 1 | -1 } | null = null;
  private ufoIn = 0;
  /** Krater des Vulkans in der Bildspalte crater; bei 0 bricht er aus. */
  private crater = 0;
  private lavaIn = 0;
  private age = 0;
  /** Zurückgelegter Weg des Windes, für Staub und Schnee. */
  private blown = 0;
  private done = 0;
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = (o.start ?? 1) - 1;
    this.startLevel();
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Umzug", "Move")} ${this.level}` };
  }

  get soft(): number {
    return LEVELS[this.o.skill].soft;
  }
  private get gravity(): number {
    return (LEVELS[this.o.skill].gravity + (this.level - 1) * 0.0005) * this.planet.gravity;
  }
  get planet(): Planet {
    return PLANETS[(this.level - 1) % PLANETS.length]!;
  }
  /** Der Wind schwillt an und dreht langsam. */
  private get wind(): number {
    return this.planet.wind * Math.sin(this.age / 190);
  }
  private get tank(): number {
    return Math.max(LEVELS[this.o.skill].fuel - (this.level - 1) * 4, 170);
  }

  private startLevel(): void {
    this.level++;
    this.rocks = [];
    this.rockIn = 200;
    this.done = 0;
    this.gift = null;
    this.giftIn = 260;
    this.ufo = null;
    this.ufoIn = 500;
    this.lavaIn = 320;
    this.age = 0;
    this.buildMoon();
    this.taxis = Array.from({ length: this.o.players }, (_, i) => (this.lives[i as PlayerIndex] > 0 ? this.newTaxi(i) : { ...this.newTaxi(i), state: "out" as const }));
  }

  private newTaxi(i: number): Taxi {
    const x = this.o.players === 1 ? W / 2 : i ? W / 2 + 50 : W / 2 - 50;
    return { x, y: START_Y, vx: 0, vy: 0, fuel: this.tank, kind: Math.floor(this.o.random() * FURNITURE.length), state: "ready", timer: READY, jets: [false, false, 0], shield: false, chute: false };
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
      const f = (x - x0) / (x1 - x0);
      const { shape } = this.planet;
      return Math.round(y0 + (y1 - y0) * (shape === "huegel" ? (1 - Math.cos(f * Math.PI)) / 2 : shape === "stufen" ? Math.round(f * 4) / 4 : f));
    });
    // Der höchste Gipfel zwischen zwei Plätzen raucht.
    this.crater = points.slice(1, -1).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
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
    this.age++;
    this.blown += this.wind * 500;
    this.taxis.forEach((x, i) => this.updateTaxi(x, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.bump();
    this.updateRocks();
    if (this.planet.lava) this.updateVolcano();
    this.updateUfo();
    this.updateGift();
    if (this.taxis.every((x) => x.state === "out")) return this.end();
    if (this.pads.every((p) => p.full) && ++this.done > REST) {
      this.o.sound("level");
      this.startLevel();
    }
  }

  private updateTaxi(x: Taxi, i: PlayerIndex, input: PlayerInput): void {
    if (x.state === "out") return;
    if (x.state !== "fly") {
      if (--x.timer > 0) return;
      if (x.state === "ready") x.state = "fly";
      else if (this.lives[i] <= 0) x.state = "out";
      else if (this.pads.some((p) => !p.full)) Object.assign(x, { ...this.newTaxi(i), shield: x.shield });
      return;
    }
    const side = Math.abs(input.x) > 0.2 && x.fuel > 0 ? clamp(input.x, -1, 1) : 0;
    const up = input.y < -0.2 && x.fuel > 0 ? clamp(-input.y * 1.3, 0, 1) : 0;
    const brake = input.fire && x.fuel > 0;
    x.jets = [side > 0, side < 0, brake ? 2 : up ? 1 : 0];
    x.vx += side * SIDE + this.wind;
    x.vy += this.gravity - (brake ? BRAKE : up * THRUST);
    if (x.chute) x.vy = Math.min(x.vy, this.soft * 0.85);
    const before = x.fuel;
    x.fuel = Math.max(0, x.fuel - (brake ? BRAKE_FUEL : up) - Math.abs(side) * 0.3);
    if (x.fuel === 0 && before > 0) this.o.sound("lose");
    if ((brake || up) && this.tick % 6 === 0) this.o.sound("burn");
    x.x += x.vx;
    x.y += x.vy;
    // Der Strahl wirbelt über dem Boden Staub auf.
    const floor = this.ground[clamp(Math.round(x.x), 0, W - 1)]!;
    if ((brake || up) && this.tick % 3 === 0 && floor - x.y < 46) for (const d of [-1, 1]) this.fx.puff(x.x + d * 10, floor - 2, this.planet.soil[1], 2, d * (0.5 + Math.random() * 0.8), -0.2);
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
    const points = pad.stars * (gentle ? 200 : 100) + Math.round((x.fuel / this.tank) * 10) * 10;
    this.score[i] += points;
    this.fx.points(x.x, pad.y - 26, points, gentle ? "#ffe27a" : "#fffdf0");
    Object.assign(x, { state: "landed", timer: REST, y: pad.y - BOTTOM, vx: 0, vy: 0, jets: [false, false, 0], chute: false });
    this.fx.burst(x.x, pad.y, gentle ? ["#ffe27a", "#ffffff"] : ["#c9c3d6", "#8f889e"], gentle ? 26 : 12, 1.6);
    this.o.sound(gentle ? "coin" : "pick");
  }

  /** Am Boden oder am Stein; mit Schild federt es nur zurück. */
  private crash(x: Taxi, i: PlayerIndex): void {
    if (x.shield) {
      x.shield = false;
      x.y = Math.min(x.y, this.peak(x.x - HALF, x.x + HALF) - BOTTOM - 1);
      x.vy = -0.9;
      x.vx *= -0.5;
      this.fx.burst(x.x, x.y, ["#6cc4e8", "#ffffff"], 30, 2.4);
      this.o.sound("clang");
      return;
    }
    this.lives[i]--;
    Object.assign(x, { state: "wreck", timer: WRECK, vx: 0, vy: 0, jets: [false, false, 0] });
    this.fx.burst(x.x, x.y, ["#fff3c4", "#f0a030", TEAM[i], "#b8692c"], 40, 2.6, 0.06);
    this.o.sound("boom");
    this.o.sound("crunch");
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
    if (this.rocks.filter((r) => !r.lava).length < Math.min(this.level - 2, 4) && --this.rockIn <= 0) {
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.rocks.push({ x: dir > 0 ? -8 : W + 8, y: 50 + this.o.random() * 70, vx: dir * (0.5 + this.o.random() * 0.5), vy: 0.05 + this.o.random() * 0.1 });
      this.rockIn = 150 + this.o.random() * 200;
    }
    this.rocks = this.rocks.filter((r) => {
      r.x += r.vx;
      r.y += r.vy;
      if (r.lava) r.vy += 0.018;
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

  /** Der Vulkan grollt erst, dann fliegen drei Brocken. */
  private updateVolcano(): void {
    this.lavaIn--;
    const y = this.ground[Math.round(this.crater)]!;
    if (this.lavaIn === 70) this.o.sound("warn");
    if (this.lavaIn < 70 && this.tick % 4 === 0) this.fx.puff(this.crater, y - 4, this.tick % 8 ? "#7a5a5a" : "#f08a24", 3, (Math.random() - 0.5) * 0.6, -0.9, 30);
    if (this.lavaIn > 0) return;
    const { random } = this.o;
    for (const lean of [-1, 0, 1]) this.rocks.push({ x: this.crater, y: y - 6, vx: lean * 0.45 + (random() - 0.5) * 0.3, vy: -1.3 - random() * 0.5, lava: true });
    this.lavaIn = 330 + random() * 160;
    this.fx.burst(this.crater, y - 5, ["#ffe27a", "#f08a24", "#d4301c"], 26, 2.4, 0.06);
    this.o.sound("boom");
  }

  private updateUfo(): void {
    if (this.level < UFO_FROM) return;
    if (!this.ufo) {
      if (--this.ufoIn > 0) return;
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.ufo = { x: dir > 0 ? -12 : W + 12, dir };
      this.ufoIn = 700 + this.o.random() * 400;
      this.o.sound("zap");
      return;
    }
    const u = this.ufo;
    u.x += u.dir * 0.7;
    if (u.x < -14 || u.x > W + 14) this.ufo = null;
    for (const x of this.taxis)
      if (x.state === "fly" && Math.abs(x.x - u.x) < 13 && x.y > UFO_Y) {
        x.vy = Math.max(x.vy - this.gravity * 1.8, -0.7);
        if (this.tick % 10 === 0) this.o.sound("turn");
      }
  }

  private updateGift(): void {
    if (!this.gift) {
      if (--this.giftIn > 0) return;
      const { random } = this.o;
      // Zu zweit schwebt es in der Mitte zwischen beiden Startplätzen.
      const x = this.o.players === 2 ? W / 2 + (random() - 0.5) * 24 : 40 + random() * (W - 80);
      this.gift = { x, y: Math.min(60 + random() * 60, this.peak(x - 14, x + 14) - 36), kind: EXTRAS[Math.floor(random() * EXTRAS.length)]!, timer: 1000 };
      this.giftIn = 600 + random() * 500;
      this.o.sound("plop");
      return;
    }
    const { x, y, kind } = this.gift;
    if (--this.gift.timer <= 0) this.gift = null;
    const i = this.taxis.findIndex((c) => c.state === "fly" && Math.abs(c.x - x) < HALF + 8 && Math.abs(c.y - y) < BOTTOM + 6);
    if (i < 0) return;
    const taxi = this.taxis[i]!;
    this.gift = null;
    const points = kind === "trinkgeld" ? 300 : 50;
    this.score[i as PlayerIndex] += points;
    this.fx.points(x, y - 12, points);
    this.fx.burst(x, y, ["#ffe27a", "#ffffff"], 20, 2);
    this.o.sound(kind === "trinkgeld" ? "coin" : "power");
    if (kind === "sprit") taxi.fuel = Math.min(this.tank, taxi.fuel + this.tank / 2);
    else if (kind === "schild") taxi.shield = true;
    else if (kind === "schirm") taxi.chute = true;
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
    /** So schnell darf er sinken, ohne auf dem Weg nach to an einem Gipfel anzustoßen. */
    const cruise = (to: number) => clamp((this.peak(Math.min(me.x, to) - HALF, Math.max(me.x, to) + HALF) - 34 - me.y) * 0.03, -0.6, 0.9);
    let vy = over ? clamp(height * 0.022, this.soft * 0.42, 1.2) : cruise(mid(pad));
    const { gift } = this;
    if (gift && me.fuel > this.tank * 0.5 && me.y < gift.y + 10 && Math.abs(gift.x - me.x) < 130) {
      vx = clamp((gift.x - me.x) * 0.03, -0.9, 0.9);
      vy = Math.min(cruise(gift.x), clamp((gift.y - me.y) * 0.04, -0.4, 0.8));
    }
    const rock = this.rocks.find((r) => Math.abs(r.x + r.vx * 25 - me.x) < 34 && Math.abs(r.y - me.y) < 32);
    if (rock) {
      vy = rock.y > me.y || height < 30 ? -0.7 : 1;
      vx = Math.sign(rock.vx) * 0.6;
    }
    out.x = clamp((vx - me.vx) * 8 - this.wind / SIDE, -1, 1);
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

  /** Himmel, Gestirne und Boden ändern sich nur mit dem Level. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { sky, soil, cheese, lava } = this.planet;
    const [body, edge, deep, spot, light] = soil;
    sky.forEach((c, i) => rect(g, c, 0, i * 70, W, H));
    // Weicher Übergang zwischen den Himmelsstreifen
    sky.slice(1).forEach((c, i) => {
      for (let x = 0; x < W; x += 4) rect(g, c, x + (i % 2) * 2, (i + 1) * 70 - 4, 2, 2);
      for (let x = 0; x < W; x += 2) rect(g, c, x, (i + 1) * 70 - 2, 1, 2);
    });
    for (let i = 0; i < 70; i++) rect(g, i % 4 ? "#8d87ba" : "#fffdf0", (i * 83 + 11) % W, (i * 59) % 150, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
    this.drawSkyBody(g);
    // Ferne Berge
    g.globalAlpha = 0.35;
    for (let x = 0; x < W; x += 2) {
      const y = 150 + Math.sin(x / 23 + this.level) * 14 + Math.sin(x / 7.3) * 5;
      rect(g, deep, x, y, 2, H);
    }
    g.globalAlpha = 1;
    this.ground.forEach((y, x) => {
      rect(g, body, x, y, 1, H - y);
      rect(g, edge, x, y, 1, 2);
      rect(g, light, x, y + 2, 1, 1 + ((x * 5) % 3));
      rect(g, deep, x, y + 16 + ((x * 7) % 5), 1, H);
      rect(g, spot, x, y + 40 + ((x * 11) % 7), 1, H);
    });
    for (let i = 0; i < 22; i++) {
      const w = cheese ? 6 + ((i * 5) % 8) : 9;
      const x = (i * 67 + 20) % (W - 14);
      const y = Math.max(...this.ground.slice(x, x + w + 1)) + 7 + ((i * 13) % 34);
      if (cheese) {
        const h = Math.round(w * 0.7);
        rect(g, spot, x + 1, y, w - 2, h);
        rect(g, spot, x, y + 1, w, h - 2);
        rect(g, light, x + 1, y + h, w - 2, 1);
      } else {
        rect(g, spot, x, y, 9, 2);
        rect(g, light, x + 1, y + 2, 7, 1);
      }
    }
    if (lava) {
      const x = this.crater;
      const y = this.ground[Math.round(x)]!;
      rect(g, "#2c1f2a", x - 7, y - 3, 14, 6);
      rect(g, "#f08a24", x - 4, y - 3, 8, 2);
      rect(g, "#ffe27a", x - 2, y - 3, 4, 1);
      for (const [dx, len] of [[-3, 16], [1, 26], [4, 11]] as const) for (let k = 0; k < len; k++) rect(g, k % 5 ? "#d4501c" : "#ffb03c", x + dx + Math.sin(k / 3) * 1.5, y + k, 2, 1);
    }
  }

  /** Am Himmel: vom Mond aus die Erde, sonst Monde, Ringe und Sonnen. */
  private drawSkyBody(g: CanvasRenderingContext2D): void {
    const n = (this.level - 1) % PLANETS.length;
    const ball = (cx: number, cy: number, r: number, color: string, night: string) => {
      for (let y = -r; y < r; y++) {
        const half = Math.round(Math.sqrt(r * r - (y + 0.5) ** 2));
        rect(g, color, cx - half, cy + y, half * 2, 1);
        rect(g, night, cx + half - Math.round(half * 0.5), cy + y, Math.round(half * 0.5), 1);
      }
    };
    if (n === 0 || n === 3) this.drawEarth(g, 268, 52);
    if (n === 1) {
      ball(262, 46, 9, "#e8c8a0", "#a87858");
      ball(228, 66, 4, "#d8b090", "#8a5a48");
    }
    if (n === 2) {
      ball(258, 50, 13, "#e8f4fc", "#8ab4cc");
      // Polarlicht
      for (let x = 0; x < W; x += 3) rect(g, x % 2 ? "#4fb89a" : "#3f9a9a", x, 88 + Math.sin(x / 26) * 9, 2, 8 + ((x * 7) % 9));
    }
    if (n === 4) ball(262, 50, 17, "#e85a2c", "#9a2c1c");
    if (n === 5) {
      ball(256, 54, 16, "#e8b878", "#a87048");
      for (const [y, c] of [[-6, "#d8a060"], [4, "#f4d8a0"]] as const) rect(g, c, 243, 54 + y, 20, 2);
      for (let k = 0; k < 60; k++) {
        const a = (k / 60) * Math.PI * 2;
        const [x, y] = [256 + Math.cos(a) * 29, 54 + Math.sin(a) * 6 - Math.cos(a) * 5];
        if (Math.sin(a) > -0.2 || Math.abs(Math.cos(a)) > 0.62) rect(g, k % 2 ? "#f4e0b8" : "#c8a888", x - 2, y, 4, 2);
      }
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, this.ground, (b) => this.paintBackdrop(b));
    this.drawWeather(g);
    if (this.planet.cheese) this.drawMouse(g);
    for (const p of this.pads) this.drawPad(g, p);
    if (this.ufo) this.drawUfo(g, this.ufo.x);
    if (this.gift) this.drawGift(g, this.gift);
    for (const r of this.rocks) {
      if (r.lava) {
        for (let n = 1; n < 4; n++) rect(g, n < 2 ? "#f08a24" : "#a2301c", r.x - r.vx * n * 4 - 2, r.y - r.vy * n * 4 - 2, 4, 4);
        rect(g, "#d4301c", r.x - 4, r.y - 3, 8, 6);
        rect(g, "#d4301c", r.x - 3, r.y - 4, 6, 8);
        rect(g, "#ffe27a", r.x - 2, r.y - 2, 4, 4);
        continue;
      }
      for (let n = 1; n < 5; n++) rect(g, n < 3 ? "#f0a030" : "#a2502c", r.x - r.vx * n * 6 - 1, r.y - r.vy * n * 6 - 1, 3, 3);
      rect(g, "#5d5568", r.x - 4, r.y - 3, 8, 6);
      rect(g, "#5d5568", r.x - 3, r.y - 4, 6, 8);
      rect(g, "#a59cb4", r.x - 2, r.y - 3, 3, 2);
    }
    this.taxis.forEach((x, i) => this.drawTaxi(g, x, i as PlayerIndex));
    this.fx.draw(g);
    this.taxis.forEach((x, i) => this.drawTank(g, x, i as PlayerIndex));
  }

  /** Staub und Schnee ziehen mit dem Wind; der Windsack zeigt seine Stärke. */
  private drawWeather(g: CanvasRenderingContext2D): void {
    const { dust, wind } = this.planet;
    if (!wind) return;
    const force = this.wind / 0.005;
    const wrap = (v: number, n: number) => ((v % n) + n) % n;
    for (let i = 0; i < 44; i++) {
      const x = wrap(i * 71 + this.blown * (0.7 + (i % 4) * 0.2), W + 20) - 10;
      const y = wrap(i * 53 + this.age * (0.15 + (i % 3) * 0.12), 200);
      rect(g, dust[i % dust.length]!, x, y, 2 + Math.abs(force) * 7, 1 + (i % 5 ? 0 : 1));
    }
    // Nicht im Weg des Taxis, das allein in der Mitte startet
    const px = this.o.players === 2 ? W / 2 : W - 30;
    rect(g, "#c9c3d6", px, 4, 1, 16);
    for (let k = 0; k < 5; k++) rect(g, k % 2 ? "#fffdf0" : "#e2371f", px + (force < 0 ? -3 - k * 3 : 1 + k * 3), 4 + (1 - Math.min(1, Math.abs(force))) * k * 2, 3, 5 - k * 0.6);
  }

  /** Eine Mondmaus läuft über den Käse. */
  private drawMouse(g: CanvasRenderingContext2D): void {
    const lap = this.age % (W * 4);
    const dir = lap < W * 2 ? 1 : -1;
    const x = dir > 0 ? lap / 2 : W * 2 - lap / 2;
    const y = this.ground[clamp(Math.round(x), 0, W - 1)]! - (this.age % 16 < 8 ? 0 : 1);
    rect(g, "#8a839c", x - 4, y - 4, 7, 4);
    rect(g, "#c4bdd2", x + (dir > 0 ? 1 : -4), y - 6, 3, 3);
    rect(g, "#f2a0a0", x + dir * 4 - 1, y - 3, 2, 1);
    rect(g, "#f2a0a0", x - dir * 7 - 1, y - 2, 4, 1);
  }

  private drawUfo(g: CanvasRenderingContext2D, x: number): void {
    const floor = this.ground[clamp(Math.round(x), 0, W - 1)]!;
    g.globalAlpha = this.tick % 8 < 4 ? 0.22 : 0.3;
    rect(g, "#b8ffcc", x - 7, UFO_Y, 14, floor - UFO_Y);
    rect(g, "#b8ffcc", x - 12, UFO_Y + 14, 24, floor - UFO_Y - 14);
    g.globalAlpha = 1;
    for (let k = 0; k < 6; k++) {
      const y = floor - ((this.tick * 1.5 + k * 34) % (floor - UFO_Y));
      rect(g, "#e8fff0", x - 9, y, 18, 1);
    }
    UFO.draw(g, x, UFO_Y - 4 + Math.sin(this.tick / 12) * 1.5);
    rect(g, this.tick % 20 < 10 ? "#d4301c" : "#ffe27a", x - 1, UFO_Y + 1, 2, 2);
  }

  private drawGift(g: CanvasRenderingContext2D, { x, y, kind, timer }: { x: number; y: number; kind: Extra; timer: number }): void {
    if (timer < 150 && timer % 16 > 9) return;
    const top = y + Math.sin(this.tick / 20) * 2;
    rect(g, "#fffdf0", x, top - 12, 1, 6);
    rect(g, "#e85a8a", x - 5, top - 24, 10, 12);
    rect(g, "#e85a8a", x - 6, top - 22, 12, 8);
    rect(g, "#ffc0d8", x - 3, top - 22, 2, 4);
    rect(g, "#ffe27a", x - 7, top - 7, 14, 14);
    rect(g, "#f4f1fa", x - 6, top - 6, 12, 12);
    EXTRA_SPRITES[kind].draw(g, x, top);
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
    // Fähnchen: geliefert
    const x = p.x + p.w - 3;
    rect(g, "#fffdf0", x, p.y - 14, 1, 14);
    rect(g, TEAM[p.full.owner], x - 7 + (this.tick % 30 < 15 ? 1 : 0), p.y - 14, 7, 5);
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
    if (x.chute) {
      for (const d of [-1, 1]) for (let k = 0; k < 6; k++) rect(g, "#c9c3d6", x.x + d * (5 + k * 1.5), x.y - 11 - k * 2, 1, 2);
      rect(g, "#e85a8a", x.x - 15, x.y - 26, 30, 4);
      rect(g, "#e85a8a", x.x - 12, x.y - 30, 24, 4);
      for (const d of [-9, 0, 9]) rect(g, "#fffdf0", x.x + d - 1, x.y - 30, 3, 8);
    }
    TAXIS[i]!.draw(g, x.x, x.y - 5);
    if (x.shield)
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2 + this.tick / 40;
        rect(g, k % 3 ? "#6cc4e8" : "#ffffff", x.x + Math.cos(a) * 17 - 1, x.y + Math.sin(a) * 16 - 1, 2, 2);
      }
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
