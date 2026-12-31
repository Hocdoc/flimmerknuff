import { t } from "../i18n";
import { type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, smoke } from "../finale";
import { Backdrop, drawNumber, mirror, Particles, rect, Sprite } from "../gfx";

const CELL = 16;
export const COLS = 19;
export const ROWS = 15;
const OX = 8;
const HOLE = { x: 9, y: 7 };
/** Je Schwierigkeit: Zahl und Tempo der Maulwürfe, wie zielstrebig sie jagen, wie lange sie wasserscheu sind. */
const LEVELS = [
  { moles: 3, speed: 0.52, hunt: 0.2, fright: 540 },
  { moles: 4, speed: 0.68, hunt: 0.4, fright: 420 },
  { moles: 4, speed: 0.86, hunt: 0.6, fright: 300 },
] as const;
const CORNERS = [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]] as const;

/** Ein Gartenthema: Bauplan der Hecken und Farben. */
interface Garden {
  /** Zusätzliche Durchgänge je Hälfte. */
  gaps: number;
  /** Diese Wege führen links hinaus und rechts wieder herein. */
  exits: readonly number[];
  /** Freie Wiese um das Maulwurfsloch: halbe Breite und Höhe. */
  lawn: readonly [number, number];
  hedge: readonly [string, string, string];
  bloom: readonly string[];
  /** Jede wievielte Hecke blüht. */
  every: number;
  path: readonly [string, string];
  blade: readonly [string, string];
  /** Was durch die Luft weht: Laub, Blüten, Schnee oder Glühwürmchen. */
  drift: { colors: readonly string[]; count: number; glow?: boolean } | null;
  snow?: boolean;
}
export const GARDENS: readonly Garden[] = [
  // Heckengarten
  { gaps: 0, exits: [7], lawn: [0, 0], hedge: ["#24552f", "#3b7f48", "#1a4024"], bloom: ["#f29ab0", "#fffdf0"], every: 9, path: ["#c3dc7c", "#cfe58c"], blade: ["#5c9c3f", "#7cb858"], drift: null },
  // Rosengarten
  { gaps: 3, exits: [7], lawn: [2, 0], hedge: ["#2b5a3c", "#478a56", "#1c4029"], bloom: ["#d4301c", "#f29ab0", "#ffd0dc"], every: 2, path: ["#e6d3a0", "#f0dfb0"], blade: ["#6fa23e", "#93c054"], drift: { colors: ["#f29ab0", "#ffd0dc"], count: 9 } },
  // Herbstgarten
  { gaps: 1, exits: [3, 11], lawn: [0, 0], hedge: ["#8a3f1c", "#c4682a", "#64290f"], bloom: ["#ffc23c", "#e2371f"], every: 3, path: ["#dcc27a", "#e8d08c"], blade: ["#a0822c", "#c4a23c"], drift: { colors: ["#e2371f", "#ffb03c", "#a8501c"], count: 14 } },
  // Steingarten mit geharktem Sand
  { gaps: 2, exits: [7], lawn: [4, 2], hedge: ["#4f6a66", "#7c9a92", "#364b49"], bloom: ["#f7c6d4", "#fff2f4"], every: 5, path: ["#dcd3bd", "#e8e0cc"], blade: ["#5f9160", "#84b47c"], drift: { colors: ["#fbd3de", "#ffffff"], count: 12 } },
  // Kürbisacker
  { gaps: 5, exits: [5, 9], lawn: [0, 0], hedge: ["#355426", "#56793a", "#243b1a"], bloom: ["#f08a24"], every: 3, path: ["#b98a58", "#c69a66"], blade: ["#5f7f2c", "#86a63c"], drift: null },
  // Wintergarten: hier wird Schnee gefräst
  { gaps: 2, exits: [3, 11], lawn: [2, 2], hedge: ["#2f5f60", "#f2f8fc", "#234a4c"], bloom: ["#e2371f"], every: 5, path: ["#a9c4d8", "#b6cfe0"], blade: ["#ffffff", "#dcebf6"], drift: { colors: ["#ffffff"], count: 40 }, snow: true },
  // Garten bei Nacht
  { gaps: 4, exits: [1, 7, 13], lawn: [0, 0], hedge: ["#1c2f56", "#2f4a7c", "#13203e"], bloom: ["#c9a8ff", "#8fd8ff"], every: 4, path: ["#8298bc", "#8fa5c8"], blade: ["#3a6d78", "#55909a"], drift: { colors: ["#fff3a0"], count: 14, glow: true } },
];
const wrap = (x: number) => (x + COLS) % COLS;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const NONE: Dir = [0, 0];

/** Hecken als wall[y][x]. Links ausgewürfelt, rechts gespiegelt, danach alle Sackgassen geöffnet. */
export function makeGarden(random: () => number, { gaps, exits, lawn }: Pick<Garden, "gaps" | "exits" | "lawn"> = GARDENS[0]!): boolean[][] {
  const wall = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(true));
  const open = (x: number, y: number) => {
    wall[y]![x] = false;
    wall[y]![COLS - 1 - x] = false;
  };
  const half = (COLS - 1) / 2;
  const shuffled = () => DIRS.map((d) => ({ d, r: random() })).sort((a, b) => a.r - b.r).map((e) => e.d);
  const stack: [number, number][] = [[1, 1]];
  open(1, 1);
  while (stack.length) {
    const [x, y] = stack[stack.length - 1]!;
    const d = shuffled().find(([dx, dy]) => {
      const nx = x + dx * 2;
      const ny = y + dy * 2;
      return nx > 0 && nx <= half && ny > 0 && ny < ROWS && wall[ny]![nx];
    });
    if (!d) {
      stack.pop();
      continue;
    }
    open(x + d[0], y + d[1]);
    open(x + d[0] * 2, y + d[1] * 2);
    stack.push([x + d[0] * 2, y + d[1] * 2]);
  }
  for (let y = 1; y < ROWS; y += 2)
    for (let x = 1; x <= half; x += 2) {
      const closed = shuffled().filter(([dx, dy]) => wall[y + dy]![x + dx]);
      if (closed.length < 3) continue;
      const d = closed.find(([dx, dy]) => x + dx > 0 && x + dx < COLS - 1 && y + dy > 0 && y + dy < ROWS - 1);
      if (d) open(x + d[0], y + d[1]);
    }
  for (let n = 0; n < gaps; n++) {
    // Zwischen zwei Wegen liegt eine gerade Spalte bei ungerader Zeile oder umgekehrt.
    const y = 1 + Math.floor(random() * (ROWS - 2));
    const x = 1 + Math.floor(random() * (half / 2)) * 2 + (y % 2);
    if (x < half) open(x, y);
  }
  for (let y = -lawn[1]; y <= lawn[1]; y++) for (let x = 0; x <= lawn[0]; x++) if (lawn[0]) open(HOLE.x - x, HOLE.y + y);
  for (const y of exits) open(0, y);
  return wall;
}

interface Walker { x: number; y: number; dir: Dir; t: number }
interface Mower extends Walker { want: Dir; alt: Dir; face: number; safe: number; turbo: number; manure: number }
interface Mole extends Walker { state: "walk" | "dig" | "home"; timer: number; scared: boolean; from: [number, number]; to: [number, number] }

/** Extras: Benzin macht schnell, Dünger verdoppelt das Gras, Baldrian schläfert die Maulwürfe ein. */
export const EXTRAS = ["benzin", "duenger", "baldrian"] as const;
export type Extra = (typeof EXTRAS)[number];
const EFFECT = 480;
const NAP = 300;
/** Wildschwein: angekündigt trampelt es quer durch alle Hecken. */
interface Boar { row: number; dir: 1 | -1; x: number; warn: number }
const BOAR_FROM = 3;
const BOAR_WARN = 130;
const BOAR_SPEED = 3;

const px = (w: Walker) => OX + (w.x + 0.5) * CELL + w.dir[0] * w.t;
const py = (w: Walker) => (w.y + 0.5) * CELL + w.dir[1] * w.t;
const same = (a: Dir, b: Dir) => a[0] === b[0] && a[1] === b[1];

const MOWER_ROWS = ["...kkk...kkk.", "...kkk...kkk.", "h..ccccccccc.", "hhhcccccccccc", "h..cckkkccccc", "h..ckdddkccll", "h..ckdddkccll", "h..ckdddkccll", "h..cckkkccccc", "hhhcccccccccc", "h..ccccccccc.", "...kkk...kkk.", "...kkk...kkk."];
const MOWERS = [
  new Sprite(MOWER_ROWS, { k: "#2a1420", h: "#efe3c8", c: "#e2371f", d: "#ff9a7d", l: "#ffe27a" }),
  new Sprite(MOWER_ROWS, { k: "#2a1420", h: "#efe3c8", c: "#2a58c8", d: "#9dbcff", l: "#ffe27a" }),
];
const MOLE_ROWS = [
  mirror(["...bbb", ".bbbbb", ".bwbbb", ".bbbbp", "bbbbpp", "bbbbbb", "ppbbll", "ppblll", ".bblll", ".bbbll", "..bbbb", ".pp..."]),
  mirror(["......", "...bbb", ".bbbbb", ".bwbbb", ".bbbbp", "bbbbpp", "ppbbbb", "ppbbll", ".bblll", ".bblll", "..bbbb", "..pp.."]),
];
const MOLE = MOLE_ROWS.map((r) => new Sprite(r, { b: "#4b3557", w: "#fff3c4", p: "#f2a0a0", l: "#79608a" }));
/** Wasserscheu: tropfnass und zu fangen. */
const WET = MOLE_ROWS.map((r) => new Sprite(r, { b: "#1f8fa0", w: "#ffffff", p: "#d8f6f6", l: "#a8ecec" }));
const CAN = new Sprite(["....hhh....", "...h...h...", "w..bbbbbbh.", "ww.bbbbbb.h", ".wbbllbbb.h", "..bbllbbbh.", "...bbbbbb..", "...bbbbbb.."], { h: "#0f6f7c", b: "#25a3ae", l: "#a8ecec", w: "#0f6f7c" });
const GNOME_ROWS = ["....rr...", "...rrr...", "..rrrrr..", "..rrrrr..", "..fkfkf..", "..wfffw..", "..wwwww..", ".bbwwwbb.", ".bbbwbbb.", "..bbbbb..", "..kk.kk.."];
const GNOMES = [GNOME_ROWS, [...GNOME_ROWS.slice(0, 10), ".kk...kk."]].map((r) => new Sprite(r, { r: "#e2371f", f: "#ffc79a", k: "#2a1420", w: "#fffdf0", b: "#2a58c8" }));
const BOAR_ROWS = ["....k.k.k.k.......", "...bbbbbbbbbb.kk..", "..bbbbbbbbbbbbbb..", ".kbbbbbbbbbbbbbbb.", "k.bbbbbbbbbbbbwbb.", "..bbbbbbbbbbbbbbpp", "..bddbbbbbbbbbbbpp", "..bddddddddddbbw..", "...dddddddddd..w.."];
const BOARS = [["...kk..kk.kk.kk...", "..kk....k.k..kk..."], ["....kkkk...kkkk...", ".....kk.....kk...."]].map((legs) => new Sprite([...BOAR_ROWS, ...legs], { b: "#6b4630", d: "#4c2f20", k: "#2a1a14", w: "#fffdf0", p: "#e59a94" }));
const EXTRA_SPRITES: Record<Extra, Sprite> = {
  benzin: new Sprite([".kkk..kk.", ".k.k.kk..", "rrrrrrr..", "rwrrrwrr.", "rrwrwrrr.", "rrrwrrrr.", "rrwrwrrr.", "rwrrrwrr.", "rrrrrrrr.", "dddddddd."], { r: "#e2371f", w: "#ffe27a", d: "#8f1a0d", k: "#2a1420" }),
  duenger: new Sprite(["..k...k..", "..bbbbb..", ".bbbbbbb.", ".bwwgwwb.", ".bwgggwb.", ".bwwgwwb.", ".bwwgwwb.", ".bbbbbbb.", ".bbbbbbb.", ".ddddddd."], { b: "#c99a5a", d: "#8a5f30", w: "#fff3d0", g: "#3f8a3a", k: "#8a5f30" }),
  baldrian: new Sprite(["...kkk...", "...www...", "...ppp...", "..ppppp..", ".pppppppp", ".pwwwwwpp", ".pwkkkwpp", ".pwwkwwpp", ".pwkkkwpp", ".pppppppp"], { k: "#4a2c78", w: "#fffdf0", p: "#9a6ad8" }),
};

export class Maehdrama implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  wall: boolean[][] = [];
  grass: boolean[][] = [];
  mowers: Mower[] = [];
  moles: Mole[] = [];
  private cans: { x: number; y: number }[] = [];
  extra: { x: number; y: number; kind: Extra; timer: number } | null = null;
  private extraIn = 0;
  /** Der Gartenzwerg spaziert ab und zu herein; wer ihn einholt, bekommt Finderlohn. */
  gnome: (Walker & { timer: number }) | null = null;
  private gnomeIn = 0;
  boar: Boar | null = null;
  private boarIn = 0;
  /** So lange schlafen die Maulwürfe noch. */
  nap = 0;
  /** Schritte seit Beginn des Gartens. */
  private age = 0;
  /** So lange sind die Maulwürfe noch wasserscheu. */
  private fright = 0;
  private caught = 0;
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
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.fright > 0 ? t("Jetzt fangen!", "Catch them!") : `${t("Garten", "Garden")} ${this.level}` };
  }

  private get garden(): Garden {
    return GARDENS[(this.level - 1) % GARDENS.length]!;
  }

  private free(x: number, y: number): boolean {
    return this.wall[y]?.[wrap(x)] === false;
  }

  private startLevel(): void {
    this.level++;
    this.wall = makeGarden(this.o.random, this.garden);
    this.grass = this.wall.map((r) => r.map((w) => !w));
    this.mowers = Array.from({ length: this.o.players }, (_, i) => this.newMower(i as PlayerIndex));
    this.moles = Array.from({ length: LEVELS[this.o.skill].moles }, (_, i) => this.newMole(60 + i * 100));
    this.cans = CORNERS.map(([x, y]) => ({ x, y }));
    this.fright = 0;
    this.nap = 0;
    this.age = 0;
    this.extra = null;
    this.extraIn = 420;
    this.gnome = null;
    this.gnomeIn = 1000;
    this.boar = null;
    this.boarIn = 800;
    this.mowers.forEach((m) => (this.grass[m.y]![m.x] = false));
  }

  private newMower(i: PlayerIndex): Mower {
    const x = this.o.players === 1 ? HOLE.x : i ? HOLE.x + 2 : HOLE.x - 2;
    return { x, y: ROWS - 2, dir: NONE, want: NONE, alt: NONE, t: 0, face: i ? 16 : 0, safe: 120, turbo: 0, manure: 0 };
  }

  private newMole(timer: number): Mole {
    return { ...HOLE, dir: NONE, t: 0, state: "home", timer, scared: false, from: [HOLE.x, HOLE.y], to: [HOLE.x, HOLE.y] };
  }

  private randomCell(): [number, number] {
    for (;;) {
      const x = Math.floor(this.o.random() * COLS);
      const y = Math.floor(this.o.random() * ROWS);
      if (this.free(x, y)) return [x, y];
    }
  }

  private active(i: number): boolean {
    return this.lives[i as PlayerIndex] > 0;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    if (this.result) return;
    this.tick++;
    this.age++;
    this.mowers.forEach((m, i) => {
      if (this.active(i)) this.updateMower(m, i as PlayerIndex, inputs[i as PlayerIndex]);
    });
    if (this.fright > 0 && --this.fright === 0) for (const m of this.moles) m.scared = false;
    if (this.nap > 0) this.nap--;
    this.moles.forEach((m) => this.updateMole(m));
    this.updateExtra();
    this.updateGnome();
    this.updateBoar();
    this.mowers.forEach((m, i) => this.checkBite(m, i as PlayerIndex));
    if (this.lives[0] + this.lives[1] <= 0) return this.end();
    if (!this.grass.some((r) => r.includes(true))) {
      this.o.sound("level");
      this.startLevel();
    }
  }

  /** Feld, das von allen Mähern möglichst gleich weit weg ist. */
  private fairCell(): [number, number] {
    let best = this.randomCell();
    let least = Infinity;
    for (let n = 0; n < 24; n++) {
      const c = this.randomCell();
      const far = this.mowers.filter((_, i) => this.active(i)).map((m) => Math.abs(m.x - c[0]) + Math.abs(m.y - c[1]));
      const unfair = Math.max(...far) - Math.min(...far) + (Math.min(...far) < 4 ? 20 : 0);
      if (unfair < least) [best, least] = [c, unfair];
    }
    return best;
  }

  private updateExtra(): void {
    if (this.extra) {
      if (--this.extra.timer <= 0) this.extra = null;
      return;
    }
    if (--this.extraIn > 0) return;
    const [x, y] = this.fairCell();
    this.extra = { x, y, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, timer: 700 };
    this.extraIn = 700 + this.o.random() * 400;
    this.o.sound("plop");
  }

  private updateGnome(): void {
    const { random } = this.o;
    if (!this.gnome) {
      if (--this.gnomeIn > 0) return;
      const { exits } = this.garden;
      const left = random() < 0.5;
      this.gnome = { x: left ? 0 : COLS - 1, y: exits[Math.floor(random() * exits.length)]!, dir: NONE, t: 0, timer: 1100 };
      this.gnomeIn = 1500;
      this.o.sound("whistle");
      return;
    }
    const w = this.gnome;
    if (--w.timer <= 0) {
      this.fx.burst(px(w), py(w), ["#ffffff", "#e8e0cc"], 12, 1.2);
      this.gnome = null;
      return;
    }
    this.walk(w, 0.75, () => {
      const ways = DIRS.filter((d) => this.free(w.x + d[0], w.y + d[1]));
      const onward = ways.filter((d) => d[0] !== -w.dir[0] || d[1] !== -w.dir[1]);
      const options = onward.length ? onward : ways;
      return options[Math.floor(random() * options.length)] ?? NONE;
    });
  }

  /** Quer durch die Hecken; wer im Weg steht, fliegt, auch Maulwürfe. */
  private updateBoar(): void {
    if (this.level < BOAR_FROM) return;
    if (!this.boar) {
      if (--this.boarIn > 0) return;
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.boar = { row: 3 + Math.floor(this.o.random() * 5) * 2, dir, x: dir > 0 ? -14 : 334, warn: BOAR_WARN };
      this.boarIn = 900 + this.o.random() * 500;
      return;
    }
    const b = this.boar;
    if (b.warn > 0) {
      if (b.warn-- % 44 === 42) this.o.sound("warn");
      return;
    }
    b.x += b.dir * BOAR_SPEED;
    const y = (b.row + 0.5) * CELL;
    if (this.tick % 3 === 0) this.fx.puff(b.x - b.dir * 9, y + 5, this.garden.path[0], 3, -b.dir * 0.4, -0.3);
    if (this.tick % 9 === 0) this.o.sound("tick");
    for (const m of this.moles)
      if (m.state === "walk" && Math.abs(px(m) - b.x) < 11 && Math.abs(py(m) - y) < 9) {
        this.fx.burst(px(m), py(m), ["#4b3557", "#79608a"], 16, 2.4, 0.05);
        Object.assign(m, this.newMole(200));
        this.o.sound("hit");
      }
    this.mowers.forEach((m, i) => {
      if (this.active(i) && m.safe === 0 && Math.abs(px(m) - b.x) < 12 && Math.abs(py(m) - y) < 9) this.wreck(m, i as PlayerIndex);
    });
    if (b.x < -16 || b.x > 336) this.boar = null;
  }

  /** Bewegt eine Figur; decide liefert auf jeder Feldmitte die nächste Richtung. */
  private walk(w: Walker, speed: number, decide: () => Dir): void {
    if (same(w.dir, NONE)) {
      w.dir = decide();
      if (same(w.dir, NONE)) return;
    }
    w.t += speed;
    if (w.t < CELL) return;
    w.t -= CELL;
    w.x = wrap(w.x + w.dir[0]);
    w.y += w.dir[1];
    w.dir = decide();
    if (same(w.dir, NONE)) w.t = 0;
  }

  private updateMower(m: Mower, i: PlayerIndex, input: PlayerInput): void {
    if (m.safe > 0) m.safe--;
    if (m.manure > 0) m.manure--;
    if (m.turbo > 0) {
      m.turbo--;
      if (this.tick % 3 === 0) this.fx.puff(px(m) - m.dir[0] * 7, py(m) - m.dir[1] * 7, this.tick % 2 ? "#ffe27a" : "#f08a24", 3, 0, 0, 12);
    } else if (this.tick % 14 === 0) this.fx.puff(px(m) - m.dir[0] * 7, py(m) - m.dir[1] * 7, "#a8a090", 2, 0, -0.25);
    if (Math.hypot(input.x, input.y) > 0.35) {
      const h: Dir = [Math.sign(input.x), 0];
      const v: Dir = [0, Math.sign(input.y)];
      const horizontal = Math.abs(input.x) > Math.abs(input.y);
      m.want = horizontal ? h : v;
      m.alt = Math.abs(horizontal ? input.y : input.x) > 0.35 ? (horizontal ? v : h) : NONE;
    }
    // Umkehren geht jederzeit, nicht nur auf der Feldmitte.
    if (m.t > 0 && !same(m.want, NONE) && m.want[0] === -m.dir[0] && m.want[1] === -m.dir[1]) {
      m.x = wrap(m.x + m.dir[0]);
      m.y += m.dir[1];
      m.dir = m.want;
      m.t = CELL - m.t;
    }
    this.walk(m, m.turbo > 0 ? 1.8 : 1.25, () => {
      const options = [m.want, m.alt, m.dir];
      return options.find((d) => !same(d, NONE) && this.free(m.x + d[0], m.y + d[1])) ?? NONE;
    });
    if (!same(m.dir, NONE)) m.face = m.dir[0] ? (m.dir[0] > 0 ? 0 : 16) : m.dir[1] > 0 ? 8 : 24;
    const cx = wrap(m.t > CELL / 2 ? m.x + m.dir[0] : m.x);
    const cy = m.t > CELL / 2 ? m.y + m.dir[1] : m.y;
    if (this.grass[cy]?.[cx]) {
      this.grass[cy]![cx] = false;
      this.score[i] += m.manure > 0 ? 20 : 10;
      this.fx.burst(px(m), py(m), m.manure > 0 ? ["#ffe27a", ...this.garden.blade] : this.garden.blade, 6, 1.1, 0.04);
      this.o.sound("mow");
    }
    const can = this.cans.findIndex((c) => c.x === cx && c.y === cy);
    if (can >= 0) {
      this.cans.splice(can, 1);
      this.score[i] += 50;
      this.fx.points(px(m), py(m) - 8, 50, "#d8f6f6");
      this.fright = Math.max(LEVELS[this.o.skill].fright - this.level * 40, 150);
      this.caught = 0;
      for (const mole of this.moles) mole.scared = mole.state !== "home";
      this.fx.burst(px(m), py(m), ["#a8ecec", "#25a3ae"], 24, 2.6);
      this.o.sound("water");
    }
    if (this.extra && this.extra.x === cx && this.extra.y === cy) this.take(m, i, this.extra.kind);
    if (this.gnome && Math.hypot(px(this.gnome) - px(m), py(this.gnome) - py(m)) < 11) {
      this.score[i] += 500;
      this.fx.points(px(m), py(m) - 8, 500);
      this.fx.burst(px(m), py(m), ["#e2371f", "#ffe27a", "#2a58c8"], 24, 2.2);
      this.gnome = null;
      this.o.sound("coin");
    }
  }

  private take(m: Mower, i: PlayerIndex, kind: Extra): void {
    this.extra = null;
    this.score[i] += 100;
    this.fx.points(px(m), py(m) - 8, 100);
    this.fx.burst(px(m), py(m), ["#ffe27a", "#ffffff"], 20, 2);
    this.o.sound(kind === "baldrian" ? "freeze" : "power");
    if (kind === "benzin") m.turbo = EFFECT;
    else if (kind === "duenger") m.manure = EFFECT;
    else this.nap = NAP;
  }

  private updateMole(m: Mole): void {
    m.timer--;
    if (m.state === "home") {
      if (m.timer <= 0) this.dig(m, HOLE.x, HOLE.y);
      return;
    }
    if (m.state === "dig") {
      if (m.timer <= 0) {
        [m.x, m.y] = m.to;
        m.state = "walk";
        m.dir = NONE;
        m.t = 0;
        m.timer = 900 + this.o.random() * 700;
      }
      return;
    }
    if (this.nap > 0) return;
    this.walk(m, m.scared ? 0.45 : Math.min(LEVELS[this.o.skill].speed + this.level * 0.07, 1.15), () => this.moleChoice(m));
    if (m.timer <= 0 && m.t < 1) this.dig(m, m.x, m.y);
  }

  /** Unterirdisch quer unter den Hecken durch; auftauchen nie direkt neben einem Mäher. */
  private dig(m: Mole, x: number, y: number): void {
    let to = this.randomCell();
    for (let i = 0; i < 40; i++) {
      const near = Math.hypot(to[0] - x, to[1] - y) < 7;
      if (near && this.mowers.every((p) => Math.abs(p.x - to[0]) + Math.abs(p.y - to[1]) > 4)) break;
      to = this.randomCell();
    }
    m.state = "dig";
    m.from = [x, y];
    m.to = to;
    m.timer = 110;
  }

  private moleChoice(m: Mole): Dir {
    const ways = DIRS.filter((d) => this.free(m.x + d[0], m.y + d[1]));
    const onward = ways.filter((d) => !(d[0] === -m.dir[0] && d[1] === -m.dir[1]) || same(m.dir, NONE));
    const options = onward.length ? onward : ways;
    const targets = this.mowers.filter((_, i) => this.active(i));
    const dist = (d: Dir) => Math.min(...targets.map((t) => Math.hypot(t.x - m.x - d[0], t.y - m.y - d[1])));
    if (targets.length && m.scared) return options.reduce((a, b) => (dist(b) > dist(a) ? b : a));
    if (targets.length && this.o.random() < Math.min(LEVELS[this.o.skill].hunt + this.level * 0.06, 0.85)) {
      return options.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    }
    return options[Math.floor(this.o.random() * options.length)] ?? NONE;
  }

  private checkBite(m: Mower, i: PlayerIndex): void {
    if (!this.active(i)) return;
    const near = this.moles.filter((mole) => mole.state === "walk" && Math.hypot(px(mole) - px(m), py(mole) - py(m)) < 10);
    for (const mole of near.filter((n) => n.scared)) {
      const points = 200 * 2 ** this.caught++;
      this.score[i] += points;
      this.fx.points(px(mole), py(mole) - 8, points, "#d8f6f6");
      this.fx.burst(px(mole), py(mole), ["#a8ecec", "#4b3557"], 16, 2);
      Object.assign(mole, this.newMole(200));
      this.o.sound("hit");
    }
    if (m.safe > 0 || this.nap > 0 || !near.some((n) => n.state === "walk" && !n.scared)) return;
    this.wreck(m, i);
  }

  private wreck(m: Mower, i: PlayerIndex): void {
    this.lives[i]--;
    this.fx.burst(px(m), py(m), ["#ffe27a", "#e2371f", "#2a1420"], 30, 2.6, 0.05);
    this.o.sound("boom");
    this.mowers[i] = this.newMower(i);
  }

  private end(): void {
    const [a, b] = this.score;
    if (this.o.players === 1) this.result = { title: t("Motorschaden!", "Engine failure!"), text: t(`${a} Punkte bis Garten ${this.level}`, `${a} points, reached garden ${this.level}`), record: a };
    else this.result = { title: a === b ? t("Unentschieden!", "It's a draw!") : a > b ? t("Rot mäht besser!", "Red mows better!") : t("Blau mäht besser!", "Blue mows better!"), text: t(`Rot ${a}, Blau ${b}`, `Red ${a}, Blue ${b}`), record: Math.max(a, b) };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.mowers[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!me || !this.active(player)) return out;
    // Bei laufender Bewegung vom nächsten Feld aus planen.
    const sx = wrap(me.x + me.dir[0]);
    const sy = me.y + me.dir[1];
    const threats = this.nap > 60 ? [] : this.moles.filter((m) => (m.state === "walk" && (!m.scared || this.fright < 50)) || (m.state === "dig" && m.timer < 40)).map((m) => (m.state === "dig" ? { x: m.to[0], y: m.to[1] } : { x: m.x + m.dir[0], y: m.y + m.dir[1] }));
    const treats: { x: number; y: number }[] = this.fright > 90 ? this.moles.filter((m) => m.scared && m.state === "walk") : [];
    if (this.extra) treats.push(this.extra);
    if (this.gnome) treats.push(this.gnome);
    // Steht er in der Bahn des Wildschweins, sucht er zuerst den nächsten Ausweg.
    const lane = this.boar?.row;
    const caught = sy === lane;
    const risky = (x: number, y: number) => (!caught && y === lane) || threats.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) <= 2);
    const seen = new Set([sy * COLS + sx]);
    const queue: { x: number; y: number; first: Dir | null; n: number }[] = [{ x: sx, y: sy, first: null, n: 0 }];
    let flee: Dir | null = null;
    let lawn: Dir | null = null;
    for (const c of queue) {
      // Ein Extra darf ein paar Felder weiter weg sein als das nächste Gras.
      if (lawn && c.n > 7) break;
      if (c.first) {
        if (caught ? c.y !== lane : treats.some((k) => k.x === c.x && k.y === c.y)) return { ...out, x: c.first[0], y: c.first[1] };
        if (!lawn && !caught && this.grass[c.y]![c.x]) lawn = c.first;
        flee = c.first;
      }
      for (const d of DIRS) {
        const x = wrap(c.x + d[0]);
        const y = c.y + d[1];
        if (!this.free(x, y) || seen.has(y * COLS + x) || risky(x, y)) continue;
        seen.add(y * COLS + x);
        queue.push({ x, y, first: c.first ?? d, n: c.n + 1 });
      }
    }
    if (lawn) return { ...out, x: lawn[0], y: lawn[1] };
    const away = flee ?? DIRS.filter((d) => this.free(sx + d[0], sy + d[1])).sort((a, b) => this.gap(sx + b[0], sy + b[1], threats) - this.gap(sx + a[0], sy + a[1], threats))[0] ?? NONE;
    return { ...out, x: away[0], y: away[1] };
  }

  private gap(x: number, y: number, threats: { x: number; y: number }[]): number {
    return Math.min(99, ...threats.map((t) => Math.hypot(t.x - x, t.y - y)));
  }

  /** Gewonnen: Der Mäher zieht letzte Bahnen, die Maulwürfe winken. Sonst tanzen sie um den qualmenden Motor. */
  ending(g: CanvasRenderingContext2D, t: number, happy: boolean): void {
    rect(g, "#5c9c3f", 0, 0, 320, 240);
    for (let i = 0; i < 260; i++) rect(g, i % 2 ? "#4f8a36" : "#73b551", (i * 67) % 320, (i * 43) % 240, 1, 7);
    const [a, b] = this.score;
    const best = this.o.players === 2 && b > a ? 1 : 0;
    const mole = (x: number, y: number, scale: number, n: number) => {
      const up = Math.abs(Math.sin(t / 11 + n)) * 10;
      rect(g, "#7a4a2a", x - scale * 8, y - 5, scale * 16, 12);
      rect(g, "#2a1420", x - scale * 5, y - 3, scale * 10, 5);
      big(g, MOLE[Math.floor(t / 9 + n) % 2]!, x, y - up, scale);
    };
    if (happy) {
      const lane = 74;
      const pos = t * 2.6;
      const row = Math.floor(pos / 400);
      const along = (pos % 400) - 40;
      const x = row % 2 ? 320 - along : along;
      for (let r = 0; r <= row && r < 3; r++) {
        const from = r < row || row % 2 === 0 ? 0 : x;
        const to = r < row || row % 2 ? 320 : x;
        rect(g, r % 2 ? "#c3dc7c" : "#cfe58c", from, 12 + r * lane, to - from, 62);
      }
      for (const [i, mx] of [46, 126, 206, 286].entries()) mole(mx, 86 + (i % 2) * lane, 2, i);
      if (row < 3) {
        big(g, MOWERS[best]!, x, 12 + row * lane + 57, 4, { steps: row % 2 ? 16 : 0 });
        for (let i = 0; i < 8; i++) rect(g, i % 2 ? "#7cc05a" : "#4f9440", x + (row % 2 ? 1 : -1) * (24 + ((t * 3 + i * 9) % 34)), 20 + row * lane + ((i * 17 + t) % 50), 3, 3);
      }
      return;
    }
    rect(g, "#c3dc7c", 90, 66, 140, 108);
    for (let i = 0; i < 9; i++) {
      const at = t / 60 + (i / 9) * 2 * Math.PI;
      mole(160 + Math.cos(at) * 118, 134 + Math.sin(at) * 84, i % 3 ? 2 : 3, i);
    }
    const two = this.o.players === 2;
    for (let i = 0; i < this.o.players; i++) {
      const x = two ? 126 + i * 68 : 160;
      big(g, MOWERS[i]!, x + (t % 6 < 3 ? 0 : 1), two ? 142 : 152, two ? 3 : 5, { steps: i ? 17 : 1 });
      smoke(g, x, 112, t + i * 20);
    }
  }

  /** Hecken und Gras; neu gemalt, sobald ein Halm fällt. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { hedge, bloom, every, path, blade, snow } = this.garden;
    const [dark, light, edge] = hedge;
    rect(g, dark, 0, 0, 320, 240);
    for (let y = 0; y < ROWS; y++)
      for (let x = -1; x <= COLS; x++) {
        const X = OX + x * CELL;
        const Y = y * CELL;
        const wall = (cx: number, cy: number) => this.wall[cy]?.[wrap(cx)] !== false;
        if (wall(x, y)) {
          rect(g, dark, X, Y, CELL, CELL);
          rect(g, light, X + 1, Y + 1, 6, 5);
          rect(g, light, X + 9, Y + 4, 6, 5);
          rect(g, light, X + 3, Y + 10, 6, 4);
          if (snow) rect(g, "#c6dcea", X + 1, Y + 5, 6, 1);
          else for (let i = 0; i < 4; i++) rect(g, edge, X + ((i * 7 + x * 3 + 20) % 14), Y + ((i * 5 + y * 3) % 14), 2, 1);
          const k = x * 7 + y * 13 + 7;
          if (k % every === 0) {
            const bx = X + 4 + (k % 5);
            const by = Y + 3 + (k % 7);
            const color = bloom[k % bloom.length]!;
            rect(g, edge, bx, by + 1, 5, 4);
            rect(g, color, bx + 1, by, 3, 5);
            rect(g, color, bx, by + 1, 5, 3);
            rect(g, "#ffe9a8", bx + 2, by + 2, 1, 1);
          }
          if (!wall(x, y + 1)) rect(g, edge, X, Y + 13, CELL, 3);
          continue;
        }
        rect(g, path[(((x + y) % 2) + 2) % 2]!, X, Y, CELL, CELL);
        // Schatten der Hecken
        g.globalAlpha = 0.18;
        if (wall(x, y - 1)) rect(g, "#1b0a16", X, Y, CELL, 3);
        if (wall(x - 1, y)) rect(g, "#1b0a16", X, Y, 2, CELL);
        g.globalAlpha = 1;
        if (!this.grass[y]![wrap(x)]) continue;
        if (snow) {
          rect(g, blade[1], X + 2, Y + 4, 12, 9);
          rect(g, blade[0], X + 3, Y + 3, 6 + ((x * 5 + y + 5) % 4), 7);
          rect(g, "#8fb0c8", X + 3, Y + 13, 10, 1);
          continue;
        }
        for (let i = 0; i < 4; i++) {
          const bx = X + 2 + i * 4;
          const by = Y + 4 + ((i * 5 + (x + 1) * 3 + y) % 4);
          rect(g, blade[0], bx, by, 1, 7);
          rect(g, blade[0], bx + 1, by + 3, 1, 4);
          rect(g, blade[1], bx - 1, by + 2, 1, 5);
        }
      }
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, `${this.level} ${this.grass.join()}`, (b) => this.paintBackdrop(b));
    this.mound(g, OX + (HOLE.x + 0.5) * CELL, (HOLE.y + 0.5) * CELL, true);
    const bob = Math.sin(this.tick / 14) * 1.5;
    for (const c of this.cans) {
      this.shadow(g, OX + (c.x + 0.5) * CELL, (c.y + 0.5) * CELL + 6, 10);
      CAN.draw(g, OX + (c.x + 0.5) * CELL, (c.y + 0.5) * CELL + bob);
    }
    if (this.extra && (this.extra.timer > 120 || this.extra.timer % 16 < 10)) {
      const x = OX + (this.extra.x + 0.5) * CELL;
      const y = (this.extra.y + 0.5) * CELL;
      rect(g, this.tick % 30 < 15 ? "#ffe27a" : "#fffdf0", x - 7, y - 7, 14, 14);
      rect(g, "#5a3a7a", x - 6, y - 6, 12, 12);
      EXTRA_SPRITES[this.extra.kind].draw(g, x, y);
    }
    for (const m of this.moles) {
      if (m.state === "walk") {
        const wet = m.scared && (this.fright > 90 || this.fright % 16 < 8);
        this.shadow(g, px(m), py(m) + 6, 11);
        (wet ? WET : MOLE)[this.nap > 0 ? 0 : Math.floor(this.tick / 9) % 2]!.draw(g, px(m), py(m));
        if (this.nap > 0 && (this.nap > 60 || this.nap % 16 < 9)) this.snore(g, px(m) + 6, py(m) - 8);
      } else if (m.state === "dig") {
        const f = Math.min(1, (110 - m.timer) / 75);
        const jitter = this.tick % 8 < 4 ? 0 : 1;
        this.mound(g, OX + (m.from[0] + (m.to[0] - m.from[0]) * f + 0.5) * CELL + jitter, (m.from[1] + (m.to[1] - m.from[1]) * f + 0.5) * CELL, f === 1);
      }
    }
    if (this.gnome) {
      this.shadow(g, px(this.gnome), py(this.gnome) + 6, 8);
      GNOMES[Math.floor(this.tick / 8) % 2]!.draw(g, px(this.gnome), py(this.gnome), { flip: this.gnome.dir[0] < 0 });
    }
    this.mowers.forEach((m, i) => {
      if (!this.active(i) || m.safe % 12 > 6) return;
      this.shadow(g, px(m) + 1, py(m) + 6, 13);
      if (m.manure > 0 && (m.manure > 90 || m.manure % 16 < 8)) for (let k = 0; k < 4; k++) rect(g, "#ffe27a", px(m) + Math.cos(this.tick / 9 + k * 1.57) * 10 - 1, py(m) + Math.sin(this.tick / 9 + k * 1.57) * 10 - 1, 2, 2);
      MOWERS[i]!.draw(g, px(m), py(m), { steps: m.face });
    });
    if (this.boar) this.drawBoar(g, this.boar);
    this.drawDrift(g);
    this.fx.draw(g);
    if (this.level > 1 && this.age < 90) this.drawSign(g);
  }

  private drawBoar(g: CanvasRenderingContext2D, b: Boar): void {
    const y = (b.row + 0.5) * CELL;
    if (b.warn === 0) {
      this.shadow(g, b.x, y + 6, 18);
      BOARS[Math.floor(this.tick / 4) % 2]!.draw(g, b.x, y, { flip: b.dir < 0 });
      return;
    }
    // Pfeile zeigen, wo und in welche Richtung es gleich losgeht.
    if (b.warn % 22 < 8) return;
    for (let k = 0; k < 9; k++) {
      const x = 32 + k * 32;
      for (let n = 0; n < 4; n++) rect(g, "#d4301c", x + b.dir * n * 2 - 1, y - 4 + n, 3, 9 - n * 2);
    }
    const x = b.dir > 0 ? 8 : 312;
    rect(g, "#d4301c", x - 6, y - 8, 12, 16);
    rect(g, "#fffdf0", x - 1, y - 6, 3, 8);
    rect(g, "#fffdf0", x - 1, y + 4, 3, 3);
  }

  /** Laub, Blüten und Schnee fallen, Glühwürmchen kreisen. */
  private drawDrift(g: CanvasRenderingContext2D): void {
    const { drift } = this.garden;
    if (!drift) return;
    for (let i = 0; i < drift.count; i++) {
      const color = drift.colors[i % drift.colors.length]!;
      const at = this.tick / 60 + i * 2.4;
      if (drift.glow) {
        if (Math.sin(at * 3) > -0.3) rect(g, color, ((i * 83) % 300) + 10 + Math.sin(at) * 14, ((i * 47) % 220) + 10 + Math.cos(at * 1.3) * 10, 2, 2);
      } else rect(g, color, ((i * 83 + this.tick * 0.2) % 330) - 5 + Math.sin(at * 2) * 6, ((i * 61 + this.tick * (0.35 + (i % 3) * 0.12)) % 250) - 5, i % 2 ? 2 : 3, 2);
    }
  }

  /** Holzschild mit der Nummer des neuen Gartens. */
  private drawSign(g: CanvasRenderingContext2D): void {
    const y = 104 - Math.max(0, 12 - this.age) * 12 - Math.max(0, this.age - 78) * 12;
    rect(g, "#5a3015", 156, y + 18, 8, 24);
    rect(g, "#5a3015", 130, y - 20, 60, 40);
    rect(g, "#a8652f", 132, y - 18, 56, 36);
    for (const dy of [-6, 6]) rect(g, "#8f5224", 132, y + dy, 56, 1);
    drawNumber(g, this.level, 160.5, y + 0.5, 5, "#fff3d0");
  }

  private snore(g: CanvasRenderingContext2D, x: number, y: number): void {
    const up = Math.floor(this.tick / 12) % 4;
    for (const [dx, dy, w] of [[0, 0, 4], [2, 1, 1], [1, 2, 1], [0, 3, 4]] as const) rect(g, "#fffdf0", x + up + dx, y - up + dy, w, 1);
  }

  private shadow(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    g.globalAlpha = 0.25;
    rect(g, "#1b0a16", x - w / 2, y - 1, w, 3);
    g.globalAlpha = 1;
  }

  private mound(g: CanvasRenderingContext2D, x: number, y: number, hole: boolean): void {
    rect(g, "#5a3015", x - 7, y + 2, 14, 3);
    rect(g, "#7a4a2a", x - 6, y - 1, 12, 5);
    rect(g, "#7a4a2a", x - 4, y - 3, 8, 7);
    rect(g, "#a56c40", x - 3, y - 3, 4, 2);
    if (hole) rect(g, "#2a1420", x - 3, y - 1, 6, 2);
  }
}
