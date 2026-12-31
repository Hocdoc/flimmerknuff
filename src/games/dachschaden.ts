import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Pause zwischen zwei Tonnen und ihr Tempo. */
const LEVELS = [
  { every: 190, speed: 0.95 },
  { every: 150, speed: 1.15 },
  { every: 112, speed: 1.4 },
] as const;
const WALK = 1.15;
const CAT_SPEED = 0.45;
const CLIMB = 0.85;
const JUMP = 1.95;
const GRAVITY = 0.115;
/** So hoch muss man über einer Tonne sein. */
const CLEAR = 8;
const SAFE = 100;
const BROOM_TIME = 420;
const TIME_BONUS = 2000;
const EXTRA_LIFE = 8000;
/** Oberstes Dach mit dem Loch; darunter wohnt der Marder. */
export const TOP = 5;
/** Höhe der Dächer in der Bildmitte, von unten nach oben. */
const BASE = [222, 186, 150, 114, 78, 38] as const;

type Style = "ziegel" | "stroh" | "traeger" | "pagode" | "schnee" | "stein" | "keks";
export interface House {
  style: Style;
  /** Linkes und rechtes Ende der Dächer. Am unteren Ende ist ein Dach kürzer, dort fallen Tonnen eins tiefer. */
  from: readonly number[];
  to: readonly number[];
  /** Gefälle: +1 rollt nach rechts. */
  dir: readonly number[];
  /** Lücke im Dach: Tonnen fallen durch, man selbst springt hinüber oder landet eins tiefer. */
  gaps: readonly (readonly [number, number] | null)[];
  marten: number;
  /** Hochgezogene Dachkanten. */
  curve: number;
  /** Auf Schnee rutscht man, im Sturm trägt der Wind beim Springen ab. */
  weather: "schnee" | "sturm" | null;
  cats: number;
  /** Dachfarben: Fläche, Schatten, Licht, Fuge. */
  roof: readonly [string, string, string, string];
  /** Himmel von oben nach unten, Häuser dahinter, Fassade, Fensterlicht. */
  sky: readonly string[];
  city: string;
  front: string;
  lamp: string;
}
const plain = { from: [0, 26, 0, 26, 0, 100], to: [W, W, W - 26, W, W - 26, 220], dir: [0, -1, 1, -1, 1, 0], gaps: [null, null, null, null, null, null], marten: 30, curve: 0, weather: null, cats: 0 } as const;
const narrow = { ...plain, from: [0, 26, 14, 44, 24, 100], to: [W, 312, 282, 296, 266, 220], marten: 42, curve: 7 } as const;
/** Dasselbe Haus von der anderen Seite. */
const mirrored = (h: House): House => ({ ...h, from: h.to.map((x) => W - x), to: h.from.map((x) => W - x), dir: h.dir.map((d) => -d), gaps: h.gaps.map((g) => g && [W - g[1], W - g[0]]), marten: W - h.marten });

export const HOUSES: readonly House[] = [
  // Altbau am Abend
  { ...plain, style: "ziegel", roof: ["#d4603c", "#b8452a", "#f08a5c", "#8f3320"], sky: ["#3a4a80", "#46568c", "#546498", "#6474a4", "#7686b0", "#8a98bc"], city: "#2c3866", front: "#5a4a78", lamp: "#ffd88a" },
  // Bauernhof am Morgen, von rechts
  mirrored({ ...plain, style: "stroh", cats: 1, roof: ["#dcb04c", "#b8862c", "#f8dc88", "#8a5f1c"], sky: ["#7ac0dc", "#94d0e0", "#b0dce0", "#cce6d8", "#e6ecc8", "#f8eeb8"], city: "#7aa860", front: "#a8705a", lamp: "#6a4038" }),
  // Baustelle bei Sonnenuntergang, mit Lücken
  { ...plain, style: "traeger", cats: 1, gaps: [null, [148, 170], null, [176, 198], null, null], roof: ["#e8a02c", "#b87414", "#ffd070", "#7a4a10"], sky: ["#5a3a74", "#8a4a7c", "#c0607a", "#e47e6a", "#f8a464", "#ffc878"], city: "#5a3458", front: "#7a4a68", lamp: "#ffe27a" },
  // Pagode in der Morgenröte: nach oben schmaler, Dachkanten geschwungen
  { ...narrow, style: "pagode", cats: 2, roof: ["#2f8a7a", "#1f665e", "#6cc4ac", "#14443f"], sky: ["#c87a9a", "#dc92a4", "#ecaab0", "#f8c4bc", "#fcd8c8", "#fde8d8"], city: "#b0708c", front: "#c04a3a", lamp: "#ffe9a8" },
  // Almhütte im Schnee, von rechts
  mirrored({ ...plain, style: "schnee", weather: "schnee", cats: 1, gaps: [null, null, [150, 170], null, null, null], roof: ["#9a6a48", "#74492e", "#ffffff", "#4e2f1c"], sky: ["#4a6a94", "#5e80a8", "#7698bc", "#90b0ce", "#aac6dc", "#c6dcea"], city: "#7e9cba", front: "#8a5a3c", lamp: "#ffd88a" }),
  // Burg im Sturm
  { ...plain, style: "stein", weather: "sturm", cats: 2, gaps: [null, [196, 218], [120, 142], [196, 218], null, null], roof: ["#8c8a9c", "#64627a", "#bcbacc", "#403e54"], sky: ["#1c1c34", "#24243e", "#2e2e4a", "#383858", "#444466", "#505074"], city: "#16162a", front: "#3a3850", lamp: "#ffb84a" },
  // Knusperhaus, von rechts
  mirrored({ ...narrow, style: "keks", cats: 2, gaps: [null, null, [140, 162], null, null, null], roof: ["#b8743c", "#8c5226", "#fff4f0", "#643814"], sky: ["#b89ae0", "#c8a8e4", "#d8b8e8", "#e8c8ec", "#f4d8ec", "#fce6f0"], city: "#a884cc", front: "#f0b8cc", lamp: "#fff3a0" }),
];

export function roofY(floor: number, x: number, house: House = HOUSES[0]!): number {
  const mid = (house.from[floor]! + house.to[floor]!) / 2;
  const edge = floor && floor < TOP ? Math.abs(x - mid) / (house.to[floor]! - mid) : 0;
  return BASE[floor]! + house.dir[floor]! * ((x - W / 2) / W) * 12 - house.curve * Math.min(1, edge) ** 6;
}

/** Extras: Helm fängt einen Treffer ab, Semmel macht flink, Wurst lenkt den Marder ab, Goldziegel gibt Punkte. */
export const EXTRAS = ["helm", "semmel", "wurst", "goldziegel"] as const;
export type Extra = (typeof EXTRAS)[number];
const EXTRA_SPRITES: Record<Extra, Sprite> = {
  helm: new Sprite(["...ww....", "..yywyy..", ".yyywyyy.", ".yywyyyy.", "yyyyyyyyy", "ddddddddd"], { y: "#ffd23c", w: "#fff8d0", d: "#c98a1a" }),
  semmel: new Sprite(["..bbbbb..", ".bbwbwbb.", "bbbbbbbbb", "gggggggg.", "ppppppppp", ".bbbbbbb.", "..bbbbb.."], { b: "#d8923c", w: "#fff0c8", g: "#6cb04a", p: "#e08a80" }),
  wurst: new Sprite(["........k", "......rr.", ".....rwrr", "....rwrr.", "...rwrr..", "..rwrr...", ".rrrr....", "k.rr....."], { r: "#c43c28", w: "#f09a80", k: "#5a1a10" }),
  goldziegel: new Sprite([".yyyyyyy.", "ywwyyyyyd", "ywyyyyyyd", "yyyyyyydd", "yyyyyyydd", "dddddddd."], { y: "#ffd23c", w: "#fffdf0", d: "#c98a1a" }),
};
const SNACK = 480;
const FED = 420;
const ITEM_LIFE = 1100;
/** Goldene Tonnen sind schneller und mehr wert. */
const GOLD_FROM = 2;

const ROOFER = (c: string, d: string) => ({ h: "#ffd23c", f: "#f0b98a", k: "#2a1420", t: c, d, p: "#4a5a80", b: "#4a2416" });
const STAND_ROWS = ["...hhhh...", "..hhhhhh..", "...ffkf...", "...ffff...", "..tttt....", ".tttttt...", ".tdtttff..", ".fdtttt...", "...pppp...", "...pppp...", "...pp.pp..", "...pp.pp..", "...bb.bbb."];
const STEP_ROWS = [...STAND_ROWS.slice(0, 9), "..ppppp...", ".ppp..pp..", ".pp....pp.", ".bbb...bbb"];
const CLIMB_ROWS = ["...hhhh...", "..hhhhhh..", "...kkkk...", ".f.ffff...", ".t.tttt.f.", ".ttttttttt", "..tttttt.t", "...tttt...", "...pppp...", "..ppppp...", "..pp.ppp..", ".bbb..pp..", "......bbb."];
const [RED, BLUE] = [ROOFER(TEAM[0], "#8f1a0d"), ROOFER(TEAM[1], "#14307a")];
const STAND = [RED, BLUE].map((c) => new Sprite(STAND_ROWS, c));
const STEP = [RED, BLUE].map((c) => new Sprite(STEP_ROWS, c));
const CLIMBING = [RED, BLUE].map((c) => new Sprite(CLIMB_ROWS, c));
const BARREL = new Sprite(["...bbbb...", ".bbggggbb.", ".bggwwggb.", "bggwggggcb", "bgggggcggb", "bggcgggggb", "bcgggggggb", ".bggggggb.", ".bbggggbb.", "...bbbb..."], { b: "#1f5a6a", g: "#3f9ab0", w: "#a8ecec", c: "#1f5a6a" });
const GOLD_BARREL = new Sprite(["...bbbb...", ".bbggggbb.", ".bggwwggb.", "bggwggggcb", "bgggggcggb", "bggcgggggb", "bcgggggggb", ".bggggggb.", ".bbggggbb.", "...bbbb..."], { b: "#8a5a10", g: "#ffc83c", w: "#fffdf0", c: "#c98a1a" });
const CAT_ROWS = ["..........k.k.", "k.........kkk.", "k........kykyk", "kk.......kkkkk", ".kkkkkkkkkkpk.", "..kkkkkkkkkk..", "..kkkkkkkkk..."];
const CATS = [["..kk.....kk...", "..k.......k..."], ["...kk...kk....", "...k.....k...."]].map((legs) => new Sprite([...CAT_ROWS, ...legs], { k: "#241a2c", y: "#ffe27a", p: "#f2a0a0" }));
const MARTEN = [
  new Sprite(["..b.....b.......", ".bbbbbbbbb......", ".bkbbbbkbb......", ".bbbbbbbbb......", "..wwkkwwb.......", "..wwwwwwb.....bb", "...wwwwbbb...bbb", "..bwwwwbbbb.bbbb", ".bbwwwwbbbbbbbb.", ".bbbwwbbbbbbbb..", "..bbbbbbbbbbb...", "..bb.bb.bbbb....", "..kk.kk.kkkk...."], { b: "#8a4a1c", w: "#fff3d8", k: "#2a1420" }),
  new Sprite(["b.b.....b.b.....", "bbbbbbbbbbb.....", "bbkbbbbkbbb.....", ".bbbbbbbbb......", ".bwwkkwwb.......", "..wkkkkwb.....bb", "...wwwwbbb...bbb", "...wwwwbbbb.bbbb", "...wwwwbbbbbbbb.", "...bwwbbbbbbbb..", "..bbbbbbbbbbb...", "..bb.bb.bbbb....", "..kk.kk.kkkk...."], { b: "#8a4a1c", w: "#fff3d8", k: "#2a1420" }),
];

export interface Climber { x: number; floor: number; h: number; vh: number; ladder: number | null; y: number; face: 1 | -1; step: number; broom: number; safe: number; out: number; fired: boolean; hopped: object[]; vx: number; helmet: boolean; snack: number }
export interface Barrel { x: number; floor: number; h: number; vh: number; ladder: number | null; speed: number; spin: number; gold?: boolean }
/** Schwarze Katze auf Streife. */
export interface Cat { x: number; floor: number; dir: 1 | -1; from: number; to: number }
/** Leiter vom Dach floor zum Dach darüber. */
interface Ladder { x: number; floor: number }

export class Dachschaden implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  climbers: Climber[] = [];
  barrels: Barrel[] = [];
  ladders: Ladder[] = [];
  broom: { x: number; floor: number } | null = null;
  items: { x: number; floor: number; kind: Extra; timer: number }[] = [];
  cats: Cat[] = [];
  holeX = 0;
  /** So lange frisst der Marder seine Wurst. */
  fed = 0;
  private itemIn = 0;
  private age = 0;
  private throwIn = 0;
  private time = 0;
  private pause = 0;
  private winner: PlayerIndex | null = null;
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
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
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Haus", "House")} ${this.level}` };
  }

  get house(): House {
    return HOUSES[(this.level - 1) % HOUSES.length]!;
  }
  private y(floor: number, x: number): number {
    return roofY(floor, x, this.house);
  }
  /** Rollrichtung; auf dem Boden weiter wie auf dem Dach darüber. */
  private dir(floor: number): number {
    return this.house.dir[floor] || this.house.dir[1]!;
  }
  private inGap(floor: number, x: number, margin = 0): boolean {
    const gap = this.house.gaps[floor];
    return !!gap && x > gap[0] - margin && x < gap[1] + margin;
  }
  /** Wind im Sturm, wechselt langsam die Richtung. */
  private get wind(): number {
    return this.house.weather === "sturm" ? Math.sin(this.age / 160) : 0;
  }

  /** Die Handwerker starten auf der Seite, zu der die Tonnen zuletzt rollen. */
  private climber(i: number): Climber {
    const x = i ? 50 : 24;
    const right = this.dir(0) > 0;
    return { x: right ? W - x : x, floor: 0, h: 0, vh: 0, ladder: null, y: BASE[0], face: right ? -1 : 1, step: 0, broom: 0, safe: SAFE, out: 0, fired: true, hopped: [], vx: 0, helmet: false, snack: 0 };
  }

  /** Freie Stelle auf einem der mittleren Dächer. */
  private spot(): { x: number; floor: number } {
    const { random } = this.o;
    const floor = 1 + Math.floor(random() * 3);
    let x = 60 + random() * 200;
    while (this.inGap(floor, x, 10)) x = 60 + random() * 200;
    return { x, floor };
  }

  private startLevel(): void {
    this.level++;
    const { random } = this.o;
    this.ladders = [0, 1, 2, 3].flatMap((floor) => {
      // Eine Leiter weit weg von der vorigen Seite, eine irgendwo in der Mitte
      const far = floor % 2 ? 48 + random() * 30 : 242 + random() * 30;
      const mid = floor % 2 ? 150 + random() * 90 : 80 + random() * 90;
      return [far, mid].map((at) => {
        // Von der anderen Seite gebaute Häuser spiegeln auch die Leitern; Lücken und Marder brauchen Abstand.
        let x = Math.round(this.dir(0) > 0 ? W - at : at);
        const toMid = x < W / 2 ? 1 : -1;
        while ([floor, floor + 1].some((f) => this.inGap(f, x, 14)) || (floor === 3 && Math.abs(x - this.house.marten) < 18)) x += toMid;
        return { x, floor };
      });
    });
    const left = random() < 0.5;
    this.ladders.push({ x: left ? 114 : 206, floor: 4 });
    this.holeX = left ? 194 : 126;
    this.climbers = Array.from({ length: this.o.players }, (_, i) => ({ ...this.climber(i), out: this.lives[i as PlayerIndex] > 0 ? 0 : 1 }));
    this.barrels = [];
    this.broom = this.spot();
    this.items = [];
    this.itemIn = 160;
    this.fed = 0;
    this.age = 0;
    // Jede Katze hat ihr eigenes Dach und streift nur auf einer Seite der Lücke.
    const { cats, from, to, gaps } = this.house;
    const first = 1 + Math.floor(random() * 3);
    // Sind alle Häuser durch, kommt in jedem Durchgang eine dazu.
    const pack = Math.min(3, cats + Math.floor((this.level - 1) / HOUSES.length));
    this.cats = Array.from({ length: pack }, (_, k) => {
      const floor = 1 + ((first - 1 + k) % 3);
      const gap = gaps[floor];
      const left = random() < 0.5;
      const [a, b] = gap ? (left ? [from[floor]! + 14, gap[0] - 8] : [gap[1] + 8, to[floor]! - 14]) : left ? [70, 190] : [130, 250];
      return { x: (a + b) / 2, floor, dir: left ? 1 : -1, from: a, to: b };
    });
    this.throwIn = 70;
    this.time = TIME_BONUS;
    this.winner = null;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.pause > 0) {
      if (--this.pause === 0) {
        this.startLevel();
        this.o.sound("level");
      }
      return;
    }
    if (this.time > 0) this.time--;
    this.age++;
    this.updateMarten();
    this.updateItems();
    for (const c of this.cats) {
      c.x += c.dir * CAT_SPEED;
      if (c.x < c.from || c.x > c.to) c.dir = c.x < c.from ? 1 : -1;
    }
    this.barrels = this.barrels.filter((b) => this.roll(b));
    this.climbers.forEach((c, i) => this.updateClimber(c, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.lives[0] + this.lives[1] <= 0) this.result = pointsResult(t("Vom Dach gefegt!", "Swept off the roof!"), this.score, this.o.players, t(`bis Haus ${this.level}`, `reached house ${this.level}`));
  }

  private updateItems(): void {
    this.items = this.items.filter((n) => --n.timer > 0);
    if (--this.itemIn > 0) return;
    this.itemIn = 620 + this.o.random() * 400;
    this.items.push({ ...this.spot(), kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, timer: ITEM_LIFE });
    this.o.sound("plop");
  }

  private updateMarten(): void {
    if (this.fed > 0) {
      this.fed--;
      return;
    }
    if (--this.throwIn > 0) return;
    const { every, speed } = LEVELS[this.o.skill];
    this.throwIn = Math.max(every - this.level * 6, 70) * (0.75 + this.o.random() * 0.5);
    const gold = this.level >= GOLD_FROM && this.o.random() < 0.15;
    this.barrels.push({ x: this.house.marten + this.dir(4) * 14, floor: 4, h: 6, vh: 0, ladder: null, speed: speed * Math.min(1 + this.level * 0.04, 1.5) * (gold ? 1.3 : 1), spin: 0, gold });
    this.o.sound(gold ? "warn" : "throw");
  }

  /** false = unten hinausgerollt. */
  private roll(b: Barrel): boolean {
    b.spin += 0.5;
    if (b.ladder !== null) {
      b.h -= 1.1;
      if (b.h <= 0) Object.assign(b, { h: 0, vh: 0, ladder: null });
      return true;
    }
    if (b.h > 0) {
      b.vh -= 0.13;
      b.h += b.vh;
      if (b.h <= 0) {
        // Kleiner Hüpfer beim Aufprall
        b.h = 0;
        b.vh = 0;
        for (const d of [-1, 1]) this.fx.puff(b.x + d * 4, this.y(b.floor, b.x) - 1, this.house.roof[2], 2, d * 0.7, -0.3);
        this.o.sound("tick");
      }
      return true;
    }
    const before = b.x;
    // Ganz unten rollt sie weiter, wohin sie zuletzt gefallen ist.
    b.x += this.dir(b.floor) * b.speed;
    if (b.floor === 0) return b.x > -8 && b.x < W + 8;
    const down = this.ladders.find((l) => l.floor === b.floor - 1 && (before - l.x) * (b.x - l.x) <= 0);
    if (down && this.o.random() < 0.22) return this.drop(b, down.x, true);
    if (b.x < this.house.from[b.floor]! - 3 || b.x > this.house.to[b.floor]! + 3 || this.inGap(b.floor, b.x, -4)) return this.drop(b, b.x, false);
    return true;
  }

  private drop(b: Barrel, x: number, ladder: boolean): true {
    const y = this.y(b.floor, x);
    b.floor--;
    Object.assign(b, { x, h: this.y(b.floor, x) - y, vh: 0, ladder: ladder ? x : null });
    return true;
  }

  private updateClimber(c: Climber, i: PlayerIndex, input: PlayerInput): void {
    if (c.out > 0) {
      if (this.lives[i] > 0 && --c.out === 0) Object.assign(c, this.climber(i));
      return;
    }
    if (c.safe > 0) c.safe--;
    if (c.broom > 0) c.broom--;
    if (c.snack > 0) c.snack--;
    const quick = c.snack > 0 ? 1.4 : 1;
    const press = input.fire && !c.fired;
    c.fired = input.fire;
    const x = Math.abs(input.x) > 0.3 ? clamp(input.x * 1.3, -1, 1) : 0;
    const y = Math.abs(input.y) > 0.45 ? Math.sign(input.y) : 0;
    // Auf Schnee kommt man langsam in Fahrt und rutscht nach.
    c.vx += (x * WALK * quick - c.vx) * (this.house.weather === "schnee" ? 0.1 : 1);
    if (c.ladder !== null) {
      const low = this.y(c.floor, c.x);
      const high = this.y(c.floor + 1, c.x);
      c.vx = 0;
      c.y = clamp(c.y + y * CLIMB * quick, high, low);
      if (y) c.step++;
      if (c.y <= high) c.floor++;
      if (c.y <= high || (c.y >= low && y >= 0)) c.ladder = null;
    } else if (c.h > 0 || c.vh > 0) {
      c.vh -= GRAVITY;
      c.h += c.vh;
      c.x += c.vx + this.wind * 0.3;
      if (c.h <= 0 && !this.inGap(c.floor, c.x)) {
        c.h = c.vh = 0;
        c.hopped = [];
        for (const d of [-1, 1]) this.fx.puff(c.x + d * 3, this.y(c.floor, c.x) - 1, this.house.roof[2], 2, d * 0.5, -0.2, 10);
      }
    } else {
      const reach = (l: Ladder, floor: number) => l.floor === floor && Math.abs(l.x - c.x) < 7;
      const up = y < 0 && Math.abs(input.y) > Math.abs(input.x) * 0.8 ? this.ladders.find((l) => reach(l, c.floor)) : undefined;
      const down = y > 0 && Math.abs(input.y) > Math.abs(input.x) * 0.8 ? this.ladders.find((l) => reach(l, c.floor - 1)) : undefined;
      const ladder = up ?? down;
      if (ladder) {
        c.y = this.y(c.floor, ladder.x);
        c.x = ladder.x;
        c.ladder = ladder.x;
        if (down) c.floor--;
      } else {
        c.x += c.vx;
        if (x) {
          c.face = x > 0 ? 1 : -1;
          c.step++;
        }
        if (press) {
          c.vh = JUMP;
          c.h = 0.01;
          this.o.sound("bounce");
        }
      }
    }
    c.x = clamp(c.x, this.house.from[c.floor]! + 5, this.house.to[c.floor]! - 5);
    // Durch die Lücke geht es ein Dach tiefer, weh tut das nicht.
    if (c.ladder === null && c.h <= 0 && this.inGap(c.floor, c.x)) {
      c.h = Math.max(0.01, this.y(c.floor - 1, c.x) - this.y(c.floor, c.x) + c.h);
      c.floor--;
    }
    if (c.ladder === null) c.y = this.y(c.floor, c.x) - c.h;
    if (this.broom && this.broom.floor === c.floor && c.ladder === null && Math.abs(this.broom.x - c.x) < 10) {
      this.broom = null;
      c.broom = BROOM_TIME;
      this.earn(i, 200);
      this.o.sound("power");
    }
    const item = this.items.find((n) => n.floor === c.floor && c.ladder === null && Math.abs(n.x - c.x) < 10);
    if (item) this.take(c, i, item.kind);
    this.meet(c, i);
    if (c.out === 0 && c.floor === TOP && c.ladder === null && Math.abs(c.x - this.holeX) < 9) this.repair(c, i);
  }

  private take(c: Climber, i: PlayerIndex, kind: Extra): void {
    this.items = this.items.filter((n) => n.kind !== kind || n.floor !== c.floor || Math.abs(n.x - c.x) >= 10);
    this.earn(i, kind === "goldziegel" ? 500 : 100);
    this.fx.burst(c.x, c.y - 8, ["#ffe27a", "#ffffff"], 18, 1.8);
    this.o.sound(kind === "goldziegel" ? "coin" : "power");
    if (kind === "helm") c.helmet = true;
    else if (kind === "semmel") c.snack = SNACK;
    else if (kind === "wurst") this.fed = FED;
  }

  private meet(c: Climber, i: PlayerIndex): void {
    const { marten } = this.house;
    if (c.floor === 4 && c.ladder === null && (c.x - marten) * this.dir(4) < 12 && c.safe === 0) return this.fall(c, i);
    for (const b of this.barrels) {
      const at = this.y(b.floor, b.x) - b.h;
      const dx = Math.abs(b.x - c.x);
      const touch = this.pass(c, i, b, dx, at - c.y, b.floor === c.floor && b.h === 0, b.gold ? 300 : 100);
      if (touch === "clear") continue;
      this.barrels = this.barrels.filter((n) => n !== b);
      this.fx.burst(b.x, at - 5, b.gold ? ["#ffc83c", "#fffdf0", "#c98a1a"] : ["#3f9ab0", "#a8ecec", "#ffffff"], 24, 2.2, 0.05);
      if (touch === "hit") return this.fall(c, i);
      this.earn(i, b.gold ? 600 : 300);
      this.o.sound("splash");
    }
    for (const cat of this.cats) {
      const at = this.y(cat.floor, cat.x);
      const touch = this.pass(c, i, cat, Math.abs(cat.x - c.x), at - c.y, cat.floor === c.floor, 100);
      if (touch === "clear") continue;
      if (touch === "hit") return this.fall(c, i);
      this.cats = this.cats.filter((n) => n !== cat);
      this.fx.burst(cat.x, at - 5, ["#241a2c", "#5a4a68", "#ffe27a"], 20, 2, 0.04);
      this.earn(i, 300);
      this.o.sound("puff");
    }
  }

  /** Begegnung mit Tonne oder Katze: weggefegt, getroffen oder vorbei; ein Sprung darüber gibt Punkte. */
  private pass(c: Climber, i: PlayerIndex, thing: object, dx: number, dy: number, level: boolean, points: number): "swept" | "hit" | "clear" {
    if (c.broom > 0 && dx < 15 && Math.abs(dy) < 12) return "swept";
    if (c.h > CLEAR && dx < 5 && level && !c.hopped.includes(thing)) {
      c.hopped.push(thing);
      this.earn(i, points);
      this.o.sound("plop");
    }
    return c.safe === 0 && dx < 8 && Math.abs(dy) < CLEAR ? "hit" : "clear";
  }

  private earn(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    const c = this.climbers[i]!;
    this.fx.points(c.x, c.y - 20, points);
    if (this.score[i] < this.bonus[i]!) return;
    this.bonus[i]! += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  private fall(c: Climber, i: PlayerIndex): void {
    if (c.helmet) {
      c.helmet = false;
      c.safe = 90;
      this.fx.burst(c.x, c.y - 14, ["#ffd23c", "#fff8d0"], 16, 2.2, 0.08);
      this.o.sound("clang");
      // Dem Marder auf den Pelz gerückt: ein Satz zurück
      if (c.floor === 4 && c.ladder === null) c.x = Math.abs(c.x - this.house.marten) < 14 ? this.house.marten + this.dir(4) * 26 : c.x;
      return;
    }
    this.lives[i]--;
    c.out = 80;
    this.fx.burst(c.x, c.y - 7, [TEAM[i], "#ffd23c", "#fff3c4"], 34, 2.4, 0.05);
    this.o.sound("dusted");
  }

  private repair(c: Climber, i: PlayerIndex): void {
    this.winner = i;
    this.earn(i, 1000 + Math.round(this.time / 50) * 50);
    this.pause = 110;
    this.barrels.forEach((b) => this.fx.burst(b.x, this.y(b.floor, b.x) - 5, ["#3f9ab0", "#a8ecec"], 12, 1.6));
    this.barrels = [];
    this.fx.burst(c.x, c.y, ["#ffe27a", "#ffffff"], 40, 2.6);
    this.o.sound("win");
  }

  bot(player: PlayerIndex): PlayerInput {
    const c = this.climbers[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!c || c.out || this.pause) return out;
    // Tonnen und Katzen, je mit ihrer Laufrichtung
    const dangers = [...this.barrels.map((b) => ({ ...b, dir: this.dir(b.floor) })), ...this.cats.map((k) => ({ ...k, h: 0, ladder: null, speed: CAT_SPEED }))];
    if (c.ladder !== null) {
      // Oben kommt gerade etwas vorbei: kurz warten.
      const high = this.y(c.floor + 1, c.x);
      const wait = c.y - high < 24 && c.y - high > 13 && dangers.some((b) => b.floor === c.floor + 1 && Math.abs(b.x - c.x) < 34);
      const above = dangers.some((b) => b.ladder === c.x && b.floor === c.floor);
      return { ...out, y: above ? 1 : wait ? 0 : -1 };
    }
    const ladders = this.ladders.filter((l) => l.floor === c.floor);
    const near = ladders.sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    // Extras auf demselben Dach nimmt er mit, wenn keine Lücke dazwischen liegt.
    const gap = this.house.gaps[c.floor];
    const loot = [...this.items, ...(this.broom ? [this.broom] : [])].find((n) => n.floor === c.floor && Math.abs(n.x - c.x) < 90 && !(gap && (n.x - gap[0]) * (c.x - gap[0]) < 0));
    const goal = c.floor === TOP ? this.holeX : (loot?.x ?? near?.x ?? c.x);
    const dir = Math.sign(goal - c.x);
    if (c.h > 0) return { ...out, x: dir };
    const close = dangers.find((b) => b.floor === c.floor && b.h < 14 && Math.abs(b.x - c.x) < 40 && (b.x - c.x) * b.dir < 6);
    if (close && c.broom === 0) {
      const away = Math.abs(close.x - c.x);
      // Je schneller die Tonne, desto früher abspringen.
      const meet = (close.speed + (Math.sign(close.x - c.x) === dir ? WALK : 0)) * 13;
      if (away < meet + 5) return { ...out, x: dir, fire: !c.fired };
    }
    // Vor der Lücke abspringen
    if (gap && dir) {
      const edge = dir > 0 ? gap[0] - c.x : c.x - gap[1];
      if (edge > -1 && edge < 6 && (goal - gap[0]) * dir > 0) return { ...out, x: dir, fire: !c.fired };
    }
    if (!loot && near && Math.abs(goal - c.x) < 4) {
      const busy = dangers.some((b) => b.ladder === near.x || (b.floor === c.floor + 1 && b.h === 0 && Math.abs(b.x - near.x) < 26));
      return busy && !close ? out : { ...out, y: -1 };
    }
    return { ...out, x: clamp((goal - c.x) / (this.house.weather === "schnee" ? 14 : 4), -1, 1) || dir };
  }

  /** Rekord: Richtfest auf dem First, sogar der Marder tanzt mit. Sonst regnet es durchs Loch in die Stube. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    if (happy) {
      rect(g, "#ffb87a", 0, 0, W, 90);
      rect(g, "#ffd29a", 0, 90, W, 110);
      rect(g, "#8a6a9a", 0, 200, W, 40);
      for (let i = 0; i < 9; i++) rect(g, "#6a5084", i * 38 - 6, 176 + ((i * 17) % 22), 26, 64);
      for (let k = 0; k < 90; k += 6) {
        rect(g, k % 12 ? "#b8402a" : "#d4603c", W / 2 - 70 - k * 1.6, 150 + k, 140 + k * 3.2, 6);
      }
      rect(g, "#7a4a2a", 252, 116, 22, 70);
      rect(g, "#5a3015", 248, 112, 30, 7);
      // Richtbaum mit Bändern
      rect(g, "#6b4226", 62, 92, 4, 66);
      for (let k = 0; k < 5; k++) rect(g, "#3f8a3a", 64 - 6 - k * 4, 74 + k * 9, 12 + k * 8, 8);
      for (let k = 0; k < 4; k++) rect(g, ["#d4301c", "#ffe27a", "#2350b8", "#ffffff"][k]!, 48 + k * 9, 112 + Math.sin(time / 12 + k) * 4, 4, 18);
      big(g, MARTEN[Math.floor(time / 14) % 2]!, 250, 114 - hop(time, 10, 1), 2.6);
      for (let i = 0; i < n; i++) big(g, (Math.floor(time / 10) % 2 ? STAND : STEP)[i]!, n === 2 ? 128 + i * 60 : W / 2, 152 - hop(time, 22, i), 5, { flip: i === 1 });
      return;
    }
    rect(g, "#e4c89a", 0, 0, W, 190);
    for (let x = 0; x < W; x += 24) rect(g, "#d8b880", x, 0, 10, 190);
    rect(g, "#8a5a3a", 0, 190, W, 50);
    rect(g, "#6b4226", 0, 0, W, 14);
    rect(g, "#46548a", W / 2 - 26, 0, 52, 14);
    for (let k = 0; k < 26; k++) rect(g, "#5ab0c8", W / 2 - 22 + ((k * 13) % 44), 10 + ((k * 37 + time * 4) % 178), 2, 8);
    // Wasser steigt in der Stube
    const flood = Math.min(34, time / 8);
    big(g, MARTEN[Math.floor(time / 16) % 2]!, 262, 60, 3);
    rect(g, "#5a3015", 226, 58, 74, 6);
    for (let i = 0; i < n; i++) big(g, STAND[i]!, n === 2 ? 90 + i * 70 : 110, 226, 5, { flip: i === 1 });
    rect(g, "#3f8fb0", 0, 236 - flood, W, H);
    for (let x = 0; x < W; x += 20) rect(g, "#a8ecec", x + Math.sin(time / 15 + x) * 4, 236 - flood, 11, 2);
    big(g, BARREL, 200 + Math.sin(time / 30) * 30, 240 - flood, 3, { steps: Math.floor(time / 12) });
  }

  /** Himmel, Stadt, Fassade, Leitern und Dächer, das oberste mit oder ohne Loch. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { sky, city, front, lamp, style, from, to } = this.house;
    sky.forEach((c, k) => {
      rect(g, c, 0, k * 40, W, 40);
      if (k) for (let x = (k % 2) * 2; x < W; x += 4) rect(g, c, x, k * 40 - 2, 2, 2);
    });
    this.paintSky(g);
    for (let i = 0; i < 9; i++) {
      const h = 30 + ((i * 37) % 50);
      if (style === "stroh" || style === "schnee") {
        // Hügel und Berge statt Stadt
        for (let k = 0; k < 40; k++) rect(g, style === "schnee" && k < 9 ? "#f2f8fc" : city, i * 40 - k * 1.1 + 6, H - h - 30 + k * (style === "schnee" ? 3 : 2), 6 + k * 2.2, 90);
        continue;
      }
      rect(g, city, i * 38 - 6, H - h, 34, h);
      if (style === "pagode" || style === "keks") for (let k = 0; k < 4; k++) rect(g, city, i * 38 - 6 + k * 4, H - h - k * 4, 34 - k * 8, 4);
      if (style === "stein") for (let k = 0; k < 4; k++) rect(g, city, i * 38 - 6 + k * 10, H - h - 5, 5, 5);
      for (let k = 0; k < 3; k++) if ((i + k) % 2) rect(g, lamp, i * 38 + k * 9, H - h + 9 + k * 8, 4, 5);
    }
    // Fassade zwischen den Dächern, mit Fenstern
    for (let f = 0; f < TOP; f++) {
      const a = Math.max(from[f]!, from[f + 1]!) + 10;
      const b = Math.min(to[f]!, to[f + 1]!) - 10;
      g.globalAlpha = 0.6;
      for (let x = a; x < b; x += 4) rect(g, front, x, this.y(f + 1, x) + 6, 4, this.y(f, x) - this.y(f + 1, x) - 6);
      for (let x = a + 12 + (f % 2) * 14; x < b - 16; x += 44) {
        if (this.ladders.some((l) => l.floor === f && Math.abs(l.x - x - 5) < 14)) continue;
        const y = this.y(f + 1, x) + 13;
        g.globalAlpha = 0.5;
        rect(g, city, x - 1, y - 1, 12, 13);
        g.globalAlpha = (x + f * 3) % 5 < 3 ? 0.75 : 0.25;
        rect(g, lamp, x, y, 10, 11);
        g.globalAlpha = 0.5;
        rect(g, city, x + 4, y, 1, 11);
        rect(g, city, x, y + 5, 10, 1);
      }
      g.globalAlpha = 1;
    }
    for (const l of this.ladders) {
      const top = this.y(l.floor + 1, l.x);
      const bottom = this.y(l.floor, l.x);
      for (const dx of [-5, 4]) {
        rect(g, "#7a4a20", l.x + dx + 1, top, 2, bottom - top);
        rect(g, "#e0b070", l.x + dx, top, 2, bottom - top);
      }
      for (let y = top + 3; y < bottom; y += 5) {
        rect(g, "#f0c88a", l.x - 4, y, 8, 1);
        rect(g, "#a8702c", l.x - 4, y + 1, 8, 1);
      }
    }
    for (let f = 0; f <= TOP; f++) for (let x = from[f]!; x < to[f]!; x += 10) this.paintTile(g, f, x, Math.min(10, to[f]! - x));
  }

  /** Sterne, Sonne, Mond, Wolken je nach Haus. */
  private paintSky(g: CanvasRenderingContext2D): void {
    const { style } = this.house;
    const disc = (cx: number, cy: number, r: number, color: string) => {
      for (let y = -r; y < r; y++) {
        const half = Math.round(Math.sqrt(r * r - (y + 0.5) ** 2));
        rect(g, color, cx - half, cy + y, half * 2, 1);
      }
    };
    if (style === "ziegel" || style === "stein") for (let i = 0; i < 30; i++) rect(g, style === "stein" ? "#6a6a94" : "#a8b4d8", (i * 71) % W, (i * 29) % 110, 1, 1);
    if (style === "ziegel") {
      disc(62, 24, 11, "#f4ecd0");
      disc(67, 21, 9, "#3a4a80");
    }
    if (style === "stroh") disc(60, 30, 14, "#fff3a8");
    if (style === "traeger") {
      disc(250, 180, 30, "#ffe9a0");
      // Kran
      rect(g, "#7a3f60", 34, 14, 5, 200);
      rect(g, "#7a3f60", 4, 14, 92, 4);
      rect(g, "#7a3f60", 84, 18, 1, 22);
    }
    if (style === "pagode") disc(258, 40, 20, "#fff0e0");
    if (style === "keks") for (const [x, y, c] of [[40, 40, "#f27ab0"], [276, 60, "#7ad0c8"], [60, 100, "#ffd070"]] as const) {
      disc(x, y, 9, c);
      disc(x, y, 5, "#fffdf0");
      disc(x, y, 2, c);
    }
    if (style !== "ziegel")
      for (const [x, y, w] of [[96, 18, 40], [226, 14, 34], [20, 66, 30], [270, 92, 40]] as const) {
        g.globalAlpha = style === "stein" ? 0.5 : 0.55;
        const c = style === "stein" ? "#5c5c80" : style === "traeger" ? "#ffb48a" : "#ffffff";
        rect(g, c, x, y, w, 6);
        rect(g, c, x + 6, y - 4, w - 16, 4);
        rect(g, c, x - 5, y + 3, w + 10, 4);
        g.globalAlpha = 1;
      }
  }

  private paintTile(g: CanvasRenderingContext2D, f: number, x: number, w: number): void {
    const { roof, style } = this.house;
    const [main, shade, light, joint] = roof;
    if (this.inGap(f, x + w / 2)) return;
    const y = this.y(f, x + 5);
    const broken = f === TOP && Math.abs(x + 5 - this.holeX) < 9;
    if (broken && this.winner === null) {
      rect(g, "#1c1030", x, y, 10, 8);
      rect(g, joint, x + 2, y, 3, 2);
      rect(g, joint, x + 7, y + 6, 2, 2);
      return;
    }
    rect(g, joint, x, y, w, 8);
    if (style === "traeger") {
      rect(g, main, x, y, w, 2);
      rect(g, light, x, y, w, 1);
      rect(g, shade, x, y + 6, w, 2);
      for (let k = 0; k < 4 && k < w; k++) {
        rect(g, main, x + k, y + 2 + k, 1, 1);
        rect(g, main, x + 8 - k, y + 2 + k, 1, 1);
      }
    } else if (style === "stroh") {
      rect(g, main, x, y, w, 6);
      for (let k = 0; k < w; k += 2) rect(g, k % 4 ? shade : light, x + k, y + (k % 3), 1, 6 + (k % 4));
    } else if (style === "stein") {
      rect(g, main, x, y, w - 1, 4);
      rect(g, shade, x - 4, y + 4, w - 1, 4);
      rect(g, light, x, y, w - 1, 1);
    } else if (style === "keks") {
      rect(g, main, x, y, w, 7);
      rect(g, light, x, y, w, 2);
      rect(g, light, x + (x % 3), y + 2, 3, 2);
      rect(g, ["#e2371f", "#3f9a63", "#ffd23c", "#6a8ae0"][Math.floor(x / 10) % 4]!, x + 4, y + 4, 2, 2);
    } else {
      rect(g, main, x, y, w - 1, 4);
      rect(g, shade, x + 1, y + 4, w - 3, 3);
      rect(g, light, x, y, w - 1, style === "schnee" ? 3 : 1);
      if (style === "schnee") rect(g, "#c6dcea", x + (x % 4), y + 3, 4, 1 + (x % 3));
    }
    // Frisch geflickt
    if (broken) {
      rect(g, "#ffe27a", x, y, 9, 4);
      rect(g, "#c98a1a", x + 1, y + 4, 7, 3);
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    const { weather } = this.house;
    this.backdrop.draw(g, `${this.level} ${this.winner === null}`, (b) => this.paintBackdrop(b));
    // Wetterleuchten
    if (weather === "sturm" && this.age % 420 > 408 && this.age % 4 < 2) {
      g.globalAlpha = 0.35;
      rect(g, "#e8e8ff", 0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (this.winner === null && this.tick % 40 < 26) for (let k = 0; k < 4; k++) rect(g, "#ffe27a", this.holeX - 4 + k, 21 + k, 8 - k * 2, 1);
    this.drawMarten(g);
    if (this.broom) this.drawBroom(g, this.broom.x, this.y(this.broom.floor, this.broom.x) - 12, false);
    for (const n of this.items) {
      if (n.timer < 150 && n.timer % 16 > 9) continue;
      const y = this.y(n.floor, n.x) - 9 + Math.sin(this.tick / 14) * 1.5;
      rect(g, this.tick % 30 < 15 ? "#ffe27a" : "#fffdf0", n.x - 7, y - 7, 14, 14);
      rect(g, "#4a3a68", n.x - 6, y - 6, 12, 12);
      EXTRA_SPRITES[n.kind].draw(g, n.x, y);
    }
    for (const c of this.cats) CATS[Math.floor(this.tick / 9) % 2]!.draw(g, c.x, this.y(c.floor, c.x) - 4, { flip: c.dir < 0 });
    for (const b of this.barrels) {
      this.shadow(g, b.x, this.y(b.floor, b.x), 9);
      (b.gold ? GOLD_BARREL : BARREL).draw(g, b.x, this.y(b.floor, b.x) - b.h - 5, { steps: Math.floor(b.spin) * this.dir(b.floor) });
    }
    this.climbers.forEach((c, i) => this.drawClimber(g, c, i));
    this.drawWeather(g);
    // Zeitbonus oben rechts
    drawNumber(g, Math.round(this.time / 50) * 50, W - 29, 13, 2, "#1c1030");
    drawNumber(g, Math.round(this.time / 50) * 50, W - 30, 12, 2, this.time > 500 || this.tick % 30 < 18 ? "#ffe27a" : "#ff7a52");
    this.fx.draw(g);
  }

  private drawMarten(g: CanvasRenderingContext2D): void {
    const { marten } = this.house;
    const dir = this.dir(4);
    const x = marten - dir * 6;
    const y = this.y(4, marten) - 6;
    MARTEN[this.fed > 0 ? Math.floor(this.tick / 8) % 2 : this.throwIn < 24 ? 1 : 0]!.draw(g, x, y, { flip: dir > 0 });
    if (this.fed > 0) EXTRA_SPRITES.wurst.draw(g, x + dir * 9, y + 1);
    // Die nächste Tonne liegt schon bereit.
    else if (this.throwIn < 24) BARREL.draw(g, x + dir * 12, y + 1);
  }

  private drawClimber(g: CanvasRenderingContext2D, c: Climber, i: number): void {
    if (c.out || c.safe % 12 > 6) return;
    if (c.ladder === null) this.shadow(g, c.x, this.y(c.floor, c.x), 9);
    if (c.snack > 0 && c.ladder === null && c.vx) for (let k = 1; k < 4; k++) rect(g, "#fff3c4", c.x - c.face * (6 + k * 3), c.y - 3 - k * 2, 3, 1);
    const sprite = c.ladder !== null ? CLIMBING[i]! : c.h > 0 || Math.floor(c.step / 6) % 2 ? STEP[i]! : STAND[i]!;
    sprite.draw(g, c.x, c.y - 6, { flip: c.ladder !== null ? Math.floor(c.step / 8) % 2 === 1 : c.face < 0 });
    if (c.helmet) EXTRA_SPRITES.helm.draw(g, c.x, c.y - 14);
    if (c.broom > 0 && (c.broom > 90 || c.broom % 12 > 5)) this.drawBroom(g, c.x + c.face * (this.tick % 16 < 8 ? 10 : 6), c.y - (this.tick % 16 < 8 ? 6 : 17), this.tick % 16 < 8);
  }

  private drawWeather(g: CanvasRenderingContext2D): void {
    const { weather } = this.house;
    if (weather === "schnee") for (let i = 0; i < 50; i++) rect(g, "#ffffff", ((i * i * 29 + Math.sin(this.tick / 40 + i) * 12) % W + W) % W, (i * 53 + this.tick * (0.4 + (i % 3) * 0.2)) % H, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
    if (weather === "sturm")
      for (let i = 0; i < 46; i++) {
        const y = (i * 53 + this.tick * 5) % H;
        const x = (((i * i * 29 + (y * this.wind) / 3) % W) + W) % W;
        for (let k = 0; k < 3; k++) rect(g, "#8a92c0", x + k * this.wind, y + k * 3, 1, 3);
      }
  }

  private shadow(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    g.globalAlpha = 0.3;
    rect(g, "#1b0a16", x - w / 2, y, w, 2);
    g.globalAlpha = 1;
  }

  private drawBroom(g: CanvasRenderingContext2D, x: number, y: number, low: boolean): void {
    rect(g, "#a8602a", x - 1, y - (low ? 4 : 0), 2, 12);
    rect(g, "#f4d06a", x - 4, y + (low ? 4 : -4), 9, 5);
    rect(g, "#c9922a", x - 4, y + (low ? 7 : -4), 9, 1);
  }
}
