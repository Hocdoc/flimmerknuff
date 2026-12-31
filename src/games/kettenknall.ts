import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, smoke } from "../finale";
import { Backdrop, drawShot, Particles, rect, Sprite, TEAM } from "../gfx";

/** Spielzeit in Schritten: 2 Minuten 16 Sekunden. */
export const MATCH = 136 * 60;
const CELL = 20;
const R = 7;
const SHELL_SPEED = 2.5;
const BOUNCES = 3;
/** So viele Granaten darf jeder zugleich in der Luft haben. */
export const MAX_SHELLS = 2;
const FREEZE = 70;
/** Mindestpause des Computers zwischen zwei Schüssen, je Schwierigkeit. */
const BOT_WAIT = [130, 90, 45] as const;
/** Wie gern der Computer Kisten holt. */
const BOT_GREED = [0.3, 0.55, 0.8] as const;
/** So viele Schauplätze sieht man je Partie. */
export const STAGES = 3;
/** Extras aus der Kiste: Schild fängt einen Treffer ab, Turbo macht schnell, Fächer schießt dreifach, Gummi prallt öfter ab,
 * Raketen lenken zum Gegner, eine Mine bleibt liegen, wo die Kiste war, Frost hält den Gegner fest.
 * Abrissgranaten schlagen Löcher in Mauern, der Wirrwarr verdreht dem Gegner die Lenkung. */
export const EXTRAS = ["schild", "turbo", "faecher", "gummi", "rakete", "mine", "frost", "abriss", "wirr"] as const;
type Extra = (typeof EXTRAS)[number];
const SPECIAL_SHOTS = 3;
const TURBO_TIME = 600;
const FROST_TIME = 130;
const DIZZY_TIME = 240;
/** So weit reicht die Druckwelle eines Pulverfasses. */
const BLAST = 36;
const CRATE_LIFE = 780;
/** Lenkraketen kreisen sonst ewig. */
const ROCKET_LIFE = 280;
const NOTHING = { shield: false, turbo: 0, fan: 0, rubber: 0, rocket: 0, frost: 0, breaker: 0, dizzy: 0 };

const HOF = ["################", "#..............#", "#..............#", "#...##....##...#", "#...#......#...#", "#......##......#"];
const GASSEN = ["################", "#......##......#", "#......##......#", "#..#........#..#", "#..#..####..#..#", "#..#........#..#"];
const WINKEL = ["################", "#....#.........#", "#....#....##...#", "#..........#...#", "#..###.....#...#", "#......##......#"];
/** Zeichen: # Mauer, x Ziegel (zerbricht beim ersten Treffer), ~ Wasser (nur Granaten kommen darüber), b Busch (verdeckt Panzer),
 * m Morast (bremst), e Eis (rutschig), f Pulverfass (explodiert beim ersten Treffer). */
const FLUSS = ["################", "#......~~......#", "#..#...~~...#..#", "#..#........#..#", "#......~~......#", "#...x..~~..x...#"];
const ZIEGELEI = ["################", "#..x...xx...x..#", "#..x.#....#.x..#", "#....#.xx.#....#", "#.xx...##...xx.#", "#...x..xx..x...#"];
const HEIDE = ["################", "#....bb..bb....#", "#..#.bb..bb.#..#", "#..#........#..#", "#....##bb##....#", "#......bb......#"];
const SEE = ["################", "#..............#", "#..~~~....~~~..#", "#..~..xx....~..#", "#..~..##..#.~..#", "#......##......#"];
const KASERNE = ["################", "#...#......#...#", "#...#.####.#...#", "#..............#", "#.##.x.bb.x.##.#", "#....x....x....#"];
const SCHLEUSE = ["################", "#.....#..#.....#", "#.~~..x..x..~~.#", "#.~~..#..#..~~.#", "#.....#~~#.....#", "#..#........#..#"];
const KREISEL = ["################", "#..............#", "#..##.xxxx.##..#", "#..#........#..#", "#..x..#bb#..x..#", "#.....#bb#.....#"];
const EISBAHN = ["################", "#..............#", "#..#.eeeeee.#..#", "#....eeeeee....#", "#..x.ee##ee.x..#", "#....e#..#e....#"];
const HAFEN = ["################", "#..~~......~~..#", "#..~~.#..#.~~..#", "#.....#ee#.....#", "#..#..eeee..#..#", "#..#..eeee..#..#"];
const MOOR = ["################", "#....mm..mm....#", "#..#.mm..mm.#..#", "#..#........#..#", "#..mm.bbbb.mm..#", "#..mm.#bb#.mm..#"];
const LAGER = ["################", "#...f......f...#", "#..##..xx..##..#", "#......ff......#", "#..f........f..#", "#..x..#..#..x..#"];
const FORT = ["################", "#..............#", "#..###x..x###..#", "#..#........#..#", "#..x..~~~~..x..#", "#.....~ff~.....#"];
const WACHE = ["################", "#..b...##...b..#", "#..#........#..#", "#..#.mm..mm.#..#", "#....x#..#x....#", "#..b...ff...b..#"];
/** Farben je Landschaft: Boden, Flecken, Glanz, Schatten, Mauerfugen, Steine, Steinkante. */
const LOOKS = {
  gras: ["#a9c9ad", "#98bb9d", "#bbd8bd", "#7fa386", "#7c4a5c", "#a06a78", "#bd8792"],
  schnee: ["#dde7ee", "#c9d7e2", "#f8fcff", "#a3b7c8", "#5a6a86", "#8497b2", "#eef5fb"],
  sand: ["#e3c48a", "#d4b276", "#f0d7a4", "#b8945a", "#8a5a34", "#b98452", "#d6a570"],
  nacht: ["#77809e", "#69718f", "#8890ae", "#505873", "#3f3357", "#65557f", "#8372a0"],
  moor: ["#b3b87c", "#a0a668", "#c5ca90", "#7d844c", "#5f5240", "#8c7b60", "#a8967a"],
} as const;
type Look = keyof typeof LOOKS;
/** Untere Hälfte = obere um 180 Grad gedreht, damit beide Seiten gleich gute Karten haben. */
const turn = (top: string[]) => [...top, ...[...top].reverse().map((r) => [...r].reverse().join(""))];
export const MAPS: { name: string; rows: string[]; look?: Look }[] = [
  { name: t("Hof", "Yard"), rows: turn(HOF) },
  { name: t("Gassen", "Alleys"), rows: turn(GASSEN), look: "nacht" },
  { name: t("Winkel", "Corners"), rows: turn(WINKEL) },
  { name: t("Fluss", "River"), rows: turn(FLUSS) },
  { name: t("Ziegelei", "Brickworks"), rows: turn(ZIEGELEI), look: "sand" },
  { name: t("Heide", "Heath"), rows: turn(HEIDE), look: "moor" },
  { name: t("Seenplatte", "Lakes"), rows: turn(SEE) },
  { name: t("Kaserne", "Barracks"), rows: turn(KASERNE), look: "sand" },
  { name: t("Schleuse", "Lock"), rows: turn(SCHLEUSE) },
  { name: t("Kreisel", "Roundabout"), rows: turn(KREISEL), look: "nacht" },
  { name: t("Eisbahn", "Ice Rink"), rows: turn(EISBAHN), look: "schnee" },
  { name: t("Winterhafen", "Winter Harbor"), rows: turn(HAFEN), look: "schnee" },
  { name: t("Moor", "Bog"), rows: turn(MOOR), look: "moor" },
  { name: t("Pulverlager", "Powder Depot"), rows: turn(LAGER), look: "sand" },
  { name: t("Wüstenfort", "Desert Fort"), rows: turn(FORT), look: "sand" },
  { name: t("Nachtwache", "Night Watch"), rows: turn(WACHE), look: "nacht" },
];

const TANK_ROWS = [
  "kakakakakakaka...",
  "akakakakakakak...",
  "kakakakakakaka...",
  ".tttttttttttt....",
  ".tttddddddttt....",
  ".ttdddddddddt....",
  ".ttddlldddbbbbbbb",
  ".ttddlldddbbbbbbb",
  ".ttdddddddddt....",
  ".tttddddddttt....",
  ".tttttttttttt....",
  "kakakakakakaka...",
  "akakakakakakak...",
  "kakakakakakaka...",
];
const TANKS = [
  new Sprite(TANK_ROWS, { k: "#2a1420", a: "#6a5560", t: TEAM[0], d: "#8f1a0d", l: "#ff9a7d", b: "#5e1410" }),
  new Sprite(TANK_ROWS, { k: "#2a1420", a: "#6a5560", t: TEAM[1], d: "#14307a", l: "#9dbcff", b: "#0e2258" }),
];

const ICONS: Record<Extra, Sprite> = {
  schild: new Sprite(["bbbbbbbbb", "bwwwbwwwb", "bwwwbwwwb", "bbbbbbbbb", ".bwwbwwb.", "..bwbwb..", "...bbb..."], { b: "#2350b8", w: "#a9c8ff" }),
  turbo: new Sprite(["r...r....", "rr..rr...", ".rr..rr..", "..rr..rr.", ".rr..rr..", "rr..rr...", "r...r...."], { r: "#e0701c" }),
  faecher: new Sprite([".......rr", "....r..rr", "..r......", "rr..r..rr", "..r......", "....r..rr", ".......rr"], { r: "#8a2be2" }),
  gummi: new Sprite(["....g....", "...ggg...", "..gg.gg..", ".gg...gg.", "gg.....gg", "g.......g", "kkkkkkkkk"], { g: "#2f8f5a", k: "#2a1420" }),
  rakete: new Sprite(["......rrr", ".....rrrr", "...kkkrr.", "..kkkkk..", "y.kkkk...", "yykkk....", ".yy......"], { r: "#d4301c", k: "#5d6a80", y: "#ff8a3c" }),
  mine: new Sprite(["....r....", ".k.kkk.k.", "..kkkkk..", ".kkwkkkk.", "..kkkkk..", ".k.kkk.k.", "....k...."], { r: "#ff3b1f", k: "#2a2433", w: "#b4b1bd" }),
  abriss: new Sprite(["......k..", ".....k...", "....k....", "..kkk....", ".kkwkk...", ".kwkkk.g.", ".kkkkkgg.", "..kkk.ggg"], { k: "#2a2433", w: "#b4b1bd", g: "#a06a78" }),
  wirr: new Sprite(["..ppppp..", ".p.....p.", "p..ppp..p", "p.p...p.p", "p.p.p.p.p", "p.p..pp.p", "p..p....p", ".p..pppp."], { p: "#8a2be2" }),
  frost: new Sprite(["....b....", ".b..b..b.", "..b.b.b..", "bbbbbbbbb", "..b.b.b..", ".b..b..b.", "....b...."], { b: "#3f9fd0" }),
};

interface Tank { x: number; y: number; a: number; cooldown: number; spin: number; safe: number; push: [number, number]; shield: boolean; turbo: number; fan: number; rubber: number; rocket: number; frost: number; breaker: number; dizzy: number; drift: [number, number] }
export interface Shell { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number; max: number; life: number; breaker: boolean }

export class Kettenknall implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  tanks: [Tank, Tank] = [this.spawn(0), this.spawn(1)];
  shells: Shell[] = [];
  /** Kisten, immer zwei gleiche an gespiegelten Stellen, damit beide gleich weit haben. */
  crates: { x: number; y: number; extra: Extra; life: number }[] = [];
  mines: { x: number; y: number; owner: PlayerIndex }[] = [];
  private map = -1;
  grid: string[][] = [];
  private nextCrate = 0;
  private left = MATCH;
  private freeze = 0;
  private tick = 0;
  private fx = new Particles();
  private walls = new Backdrop();
  private bushes = new Backdrop();
  /** Kettenspuren und Krater, nur Zierde. */
  private marks: { x: number; y: number; size: number }[] = [];
  private brain = [0, 1].map(() => ({ wait: 50, misses: 0, seen: null as Extra | null, greedy: false }));

  constructor(private o: GameOptions) {
    this.enter();
  }

  /** Nächster Schauplatz: beide zurück auf Anfang, die Punkte bleiben. */
  private enter(map = Math.floor(this.o.random() * (this.map < 0 ? MAPS.length : MAPS.length - 1))): void {
    // Nie zweimal derselbe hintereinander
    this.map = this.map >= 0 && map >= this.map ? map + 1 : map;
    this.grid = MAPS[this.map]!.rows.map((r) => [...r]);
    this.tanks = [this.spawn(0), this.spawn(1)];
    this.shells = [];
    this.mines = [];
    this.crates = [];
    this.marks = [];
    this.nextCrate = 200;
  }

  get hud(): Hud {
    const s = Math.ceil(this.left / 60);
    return { scores: [this.score[0], this.score[1]], lives: null, middle: MAPS[this.map]!.name, clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
  }

  private spawn(i: PlayerIndex): Tank {
    return { x: i ? W - 42 : 42, y: H / 2, a: i ? Math.PI : 0, cooldown: 30, spin: 0, safe: 0, push: [0, 0], drift: [0, 0], ...NOTHING };
  }

  wall(x: number, y: number): boolean {
    return "#xf".includes(this.tile(x, y));
  }
  private tile(x: number, y: number): string {
    return this.grid[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] ?? "#";
  }
  /** Für Panzer kein Durchkommen: Mauern, Ziegel, Fässer und Wasser. */
  private closed(x: number, y: number): boolean {
    return "#x~f".includes(this.tile(x, y));
  }

  private blocked(x: number, y: number): boolean {
    const r = R - 0.5;
    return this.closed(x - r, y - r) || this.closed(x + r, y - r) || this.closed(x - r, y + r) || this.closed(x + r, y + r);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.freeze > 0) {
      this.tanks.forEach((t, i) => {
        if (!t.spin) return;
        const power = this.freeze / FREEZE;
        t.a += t.spin * power;
        this.move(t, i as PlayerIndex, t.push[0] * power, t.push[1] * power);
        if (this.freeze % 4 === 0) this.fx.puff(t.x, t.y, this.freeze % 8 ? "#5b4a50" : "#8a8794", 4, 0.2, -0.7, 26);
      });
      if (--this.freeze === 0) for (const t of this.tanks) t.spin = 0;
      return;
    }
    if (--this.left <= 0) return this.end();
    if (this.left % (MATCH / STAGES) === 0) {
      this.enter();
      this.o.sound("level");
    }
    this.updateCrates();
    for (const m of this.mines) {
      const i = (1 - m.owner) as PlayerIndex;
      const t = this.tanks[i];
      if (t.safe > 0 || Math.hypot(t.x - m.x, t.y - m.y) > R + 4) continue;
      this.mines = this.mines.filter((n) => n !== m);
      this.explode(i, { vx: -Math.cos(t.a) * SHELL_SPEED, vy: -Math.sin(t.a) * SHELL_SPEED });
      if (this.freeze > 0) {
        this.shells = [];
        return;
      }
    }
    this.tanks.forEach((t, i) => this.control(t, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.shells = this.shells.filter((s) => {
      const before = s.bounces;
      const alive = this.step(s, true);
      if (!alive) this.fx.burst(s.x, s.y, ["#fff3c4", "#6a5560"], 6, 1);
      else if (s.bounces !== before) this.o.sound("bounce");
      if (alive && this.freeze === 0) {
        const hit = this.victim(s);
        if (hit !== null) {
          this.explode(hit, s);
          return false;
        }
      }
      return alive;
    });
    if (this.freeze > 0) this.shells = [];
  }

  /** Felder, die der Panzer von (x, y) aus erreicht. */
  private reachable(from: { x: number; y: number }): Set<number> {
    const cols = W / CELL;
    const seen = new Set([Math.floor(from.y / CELL) * cols + Math.floor(from.x / CELL)]);
    for (const c of seen) for (const n of [c + 1, c - 1, c + cols, c - cols]) if (this.open(n)) seen.add(n);
    return seen;
  }
  private open(cell: number): boolean {
    const cols = W / CELL;
    return ".bme".includes(this.grid[Math.floor(cell / cols)]?.[cell % cols] ?? "#");
  }

  private updateCrates(): void {
    this.crates = this.crates.filter((c) => {
      const i = this.tanks.findIndex((t) => Math.hypot(t.x - c.x, t.y - c.y) < R + 8);
      if (i >= 0) this.take(c.extra, i as PlayerIndex, c);
      return i < 0 && --c.life > 0;
    });
    if (this.crates.length || --this.nextCrate > 0) return;
    this.nextCrate = 240 + this.o.random() * 180;
    const cols = W / CELL;
    const spots = [...this.reachable(this.tanks[0])]
      .map((c) => ({ x: (c % cols) * CELL + CELL / 2, y: Math.floor(c / cols) * CELL + CELL / 2 }))
      .filter((s) => [s, { x: W - s.x, y: H - s.y }].every((p) => !this.closed(p.x, p.y) && this.tanks.every((t) => Math.hypot(t.x - p.x, t.y - p.y) > 45)));
    const spot = spots[Math.floor(this.o.random() * spots.length)];
    if (!spot) return;
    const extra = EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!;
    this.crates = [spot, { x: W - spot.x, y: H - spot.y }].map((p) => ({ ...p, extra, life: CRATE_LIFE }));
  }

  take(extra: Extra, i: PlayerIndex, at: { x: number; y: number }): void {
    const t = this.tanks[i];
    if (extra === "schild") t.shield = true;
    else if (extra === "turbo") t.turbo = TURBO_TIME;
    else if (extra === "faecher") t.fan = SPECIAL_SHOTS;
    else if (extra === "gummi") t.rubber = SPECIAL_SHOTS;
    else if (extra === "rakete") t.rocket = SPECIAL_SHOTS;
    else if (extra === "mine") this.mines.push({ x: at.x, y: at.y, owner: i });
    else if (extra === "abriss") t.breaker = SPECIAL_SHOTS;
    else if (extra === "wirr") this.tanks[1 - i]!.dizzy = DIZZY_TIME;
    else this.tanks[1 - i]!.frost = FROST_TIME;
    this.fx.burst(at.x, at.y, ["#ffe27a", "#ffffff"], 14, 1.6);
    this.o.sound(extra === "frost" ? "freeze" : extra === "wirr" ? "zap" : "power");
  }

  private end(): void {
    this.shells = [];
    this.result = duelResult(this.score, this.o.players);
  }

  private control(t: Tank, i: PlayerIndex, given: PlayerInput): void {
    let drive = 0;
    const input = t.dizzy > 0 ? { ...given, x: -given.x, y: -given.y } : given;
    if (input.analog) {
      // Stick: Panzer dreht sich in Stickrichtung; wenig Ausschlag dreht nur.
      const power = Math.hypot(input.x, input.y);
      if (power > 0.2) {
        const diff = angleTo(t.a, Math.atan2(input.y, input.x));
        t.a += clamp(diff, -0.075, 0.075);
        if (power > 0.55 && Math.abs(diff) < 0.9) drive = 1;
      }
    } else {
      t.a += input.x * 0.055;
      drive = input.y < 0 ? 1 : input.y > 0 ? -0.6 : 0;
    }
    const ground = this.tile(t.x, t.y);
    const speed = (t.frost > 0 ? 0 : t.turbo > 0 ? 1.8 : 1.05) * (ground === "m" ? 0.55 : 1);
    // Auf Eis gewöhnt sich der Panzer nur langsam an eine neue Richtung.
    const grip = ground === "e" ? 0.045 : 1;
    const want = [Math.cos(t.a) * drive * speed, Math.sin(t.a) * drive * speed] as const;
    t.drift = [t.drift[0] + (want[0] - t.drift[0]) * grip, t.drift[1] + (want[1] - t.drift[1]) * grip];
    const from = [t.x, t.y] as const;
    this.move(t, i, ...t.drift);
    if (t.x === from[0]) t.drift[0] = 0;
    if (t.y === from[1]) t.drift[1] = 0;
    if (drive && this.tick % 5 === i) {
      for (const s of [-5, 5]) this.marks.push({ x: t.x - Math.sin(t.a) * s, y: t.y + Math.cos(t.a) * s, size: 2 });
      if (this.marks.length > 260) this.marks.splice(0, 2);
      if (ground === "m") this.fx.puff(t.x - Math.cos(t.a) * 8, t.y - Math.sin(t.a) * 8, "#6b5330", 3, 0, -0.4, 12);
      else if (this.tick % 15 === i) this.fx.puff(t.x - Math.cos(t.a) * 9, t.y - Math.sin(t.a) * 9, "#f0ead8", 2, -Math.cos(t.a) * 0.4, -0.3, 14);
    }
    if (t.dizzy > 0) t.dizzy--;
    if (t.turbo > 0) t.turbo--;
    if (t.frost > 0) t.frost--;
    if (t.safe > 0) t.safe--;
    if (t.cooldown > 0) t.cooldown--;
    if (input.fire && t.cooldown === 0 && this.shells.filter((s) => s.owner === i).length < MAX_SHELLS) {
      for (const turn of t.fan > 0 ? [-0.28, 0, 0.28] : [0]) this.shells.push(this.aimShell(t, i, turn));
      if (t.fan > 0) t.fan--;
      if (t.rubber > 0) t.rubber--;
      if (t.rocket > 0) t.rocket--;
      if (t.breaker > 0) t.breaker--;
      for (let n = 0; n < 5; n++) this.fx.puff(t.x + Math.cos(t.a) * 11, t.y + Math.sin(t.a) * 11, n % 2 ? "#ffe27a" : "#f7ecd9", 3, Math.cos(t.a) * (0.5 + n * 0.25), Math.sin(t.a) * (0.5 + n * 0.25) - 0.1 * n, 8 + n * 2);
      t.cooldown = 32;
      this.o.sound("shoot");
    }
  }

  private move(t: Tank, i: PlayerIndex, dx: number, dy: number): void {
    const other = this.tanks[1 - i]!;
    const free = (x: number, y: number) => !this.blocked(x, y) && (Math.hypot(x - other.x, y - other.y) > R * 2 || Math.hypot(x - other.x, y - other.y) > Math.hypot(t.x - other.x, t.y - other.y));
    if (free(t.x + dx, t.y)) t.x += dx;
    if (free(t.x, t.y + dy)) t.y += dy;
  }

  private aimShell(t: Tank, owner: PlayerIndex, turn = 0): Shell {
    // Start in der Panzermitte: das Rohr kann so nie durch eine Mauer schießen.
    return { x: t.x, y: t.y, vx: Math.cos(t.a + turn) * SHELL_SPEED, vy: Math.sin(t.a + turn) * SHELL_SPEED, owner, bounces: 0, max: t.rubber > 0 ? BOUNCES * 3 : BOUNCES, life: t.rocket > 0 ? ROCKET_LIFE : Infinity, breaker: t.breaker > 0 };
  }

  /** false = verschwunden. real=false simuliert nur (Computerspieler). */
  private step(s: Shell, real = false): boolean {
    if (s.life < Infinity) {
      // Rakete: dreht sich langsam zum Gegner
      if (--s.life <= 0) return false;
      const foe = this.tanks[1 - s.owner]!;
      const a = Math.atan2(s.vy, s.vx);
      const next = a + clamp(angleTo(a, Math.atan2(foe.y - s.y, foe.x - s.x)), -0.03, 0.03);
      s.vx = Math.cos(next) * SHELL_SPEED;
      s.vy = Math.sin(next) * SHELL_SPEED;
    }
    s.x += s.vx;
    if (this.crumble(s, real)) return false;
    if (this.wall(s.x, s.y)) {
      s.x -= s.vx;
      s.vx *= -1;
      s.bounces++;
    }
    s.y += s.vy;
    if (this.crumble(s, real)) return false;
    if (this.wall(s.x, s.y)) {
      s.y -= s.vy;
      s.vy *= -1;
      s.bounces++;
    }
    return s.bounces <= s.max;
  }

  /** Ziegel und Fässer gehen beim Treffer kaputt und schlucken die Granate, bei Abrissgranaten auch Mauern im Feld. */
  private crumble(s: Shell, real: boolean): boolean {
    const x = Math.floor(s.x / CELL);
    const y = Math.floor(s.y / CELL);
    const tile = this.tile(s.x, s.y);
    const breaks = tile === "#" && s.breaker && x > 0 && x < W / CELL - 1 && y > 0 && y < H / CELL - 1;
    if (tile !== "x" && tile !== "f" && !breaks) return false;
    if (!real) return true;
    if (tile === "f") this.blast(x, y);
    else {
      this.clear(x, y);
      this.o.sound("crunch");
    }
    return true;
  }

  private clear(x: number, y: number): void {
    const colors = this.grid[y]![x] === "#" ? MAPS[this.map]!.look ?? "gras" : null;
    this.grid[y]![x] = ".";
    this.fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, colors ? LOOKS[colors].slice(4) : ["#d98a52", "#a8562a", "#f0b98a"], 20, 1.8, 0.05);
  }

  /** Pulverfass: zündet Fässer daneben, reißt Ziegel ein und erwischt jeden Panzer in der Nähe. */
  private blast(x: number, y: number): void {
    const queue = [[x, y] as const];
    const hit = new Set<PlayerIndex>();
    this.grid[y]![x] = ".";
    for (const [bx, by] of queue) {
      const at = { x: (bx + 0.5) * CELL, y: (by + 0.5) * CELL };
      this.marks.push({ ...at, size: 16 });
      this.fx.burst(at.x, at.y, ["#ffe27a", "#ff8a3c", "#d4301c", "#5b4a50"], 40, 3.6);
      for (let ny = by - 1; ny <= by + 1; ny++)
        for (let nx = bx - 1; nx <= bx + 1; nx++) {
          const tile = this.grid[ny]?.[nx];
          if (tile === "x") this.clear(nx, ny);
          if (tile !== "f") continue;
          this.grid[ny]![nx] = ".";
          queue.push([nx, ny]);
        }
      this.tanks.forEach((t, i) => t.safe === 0 && Math.hypot(t.x - at.x, t.y - at.y) < BLAST && hit.add(i as PlayerIndex));
    }
    this.o.sound("boom");
    for (const i of hit) {
      const t = this.tanks[i];
      const a = Math.atan2(t.y - (y + 0.5) * CELL, t.x - (x + 0.5) * CELL);
      this.explode(i, { vx: Math.cos(a) * SHELL_SPEED, vy: Math.sin(a) * SHELL_SPEED });
    }
  }

  /** Eigene Granaten sind harmlos, auch nach dem Abprallen. */
  private victim(s: Shell): PlayerIndex | null {
    const i = (1 - s.owner) as PlayerIndex;
    const t = this.tanks[i];
    return t.safe === 0 && Math.hypot(s.x - t.x, s.y - t.y) < R + 1 ? i : null;
  }

  private explode(i: PlayerIndex, s: { vx: number; vy: number }): void {
    const t = this.tanks[i];
    if (t.shield) {
      t.shield = false;
      t.safe = 45;
      this.fx.burst(t.x, t.y, ["#a9c8ff", "#ffffff"], 20, 2.2);
      return this.o.sound("clink");
    }
    this.score[(1 - i) as PlayerIndex]++;
    this.fx.points(this.tanks[1 - i]!.x, this.tanks[1 - i]!.y - 12, 1);
    this.marks.push({ x: t.x, y: t.y, size: 11 });
    t.spin = 0.4;
    // Der Treffer schleudert den Panzer weg, danach geht es an Ort und Stelle weiter.
    t.push = [s.vx * 0.6, s.vy * 0.6];
    t.safe = 120;
    this.freeze = FREEZE;
    this.fx.burst(t.x, t.y, ["#fff3c4", "#f0a030", TEAM[i]], 30, 2.6);
    this.o.sound("boom");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.tanks[player];
    const foe = this.tanks[1 - player]!;
    const mind = this.brain[player]!;
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (this.freeze > 0) {
      mind.wait = BOT_WAIT[this.o.skill] + this.o.random() * 90;
      return out;
    }
    mind.wait--;
    if (mind.wait <= 0 && me.cooldown === 0) {
      const s = this.aimShell(me, player);
      for (let t = 0; t < 130 && !out.fire && this.step(s); t++) out.fire = this.victim(s) !== null;
      // Auch ein Pulverfass neben dem Gegner taugt als Ziel, solange er selbst weit genug weg ist.
      const keg = { x: (Math.floor(s.x / CELL) + 0.5) * CELL, y: (Math.floor(s.y / CELL) + 0.5) * CELL };
      const far = (t: Tank) => Math.hypot(t.x - keg.x, t.y - keg.y) > BLAST;
      if (this.tile(s.x, s.y) === "f" && far(me) && !far(foe)) out.fire = true;
      // Abrissgranaten schlagen den geraden Weg zum Gegner frei.
      if (me.breaker > 0 && !this.clearLine(me, foe) && Math.abs(angleTo(me.a, Math.atan2(foe.y - me.y, foe.x - me.x))) < 0.3) out.fire = true;
      mind.wait = out.fire ? BOT_WAIT[this.o.skill] + this.o.random() * 90 : 6;
      mind.misses = out.fire ? 0 : mind.misses + 1;
    }
    const near = (c: { x: number; y: number }) => Math.hypot(c.x - me.x, c.y - me.y);
    const crate = [...this.crates].sort((a, b) => near(a) - near(b))[0];
    if (crate && !mind.seen) mind.greedy = this.o.random() < BOT_GREED[this.o.skill];
    mind.seen = crate?.extra ?? null;
    if (crate && mind.greedy) {
      const next = near(crate) < CELL ? crate : this.pathStep(me, crate);
      if (next) {
        const a = Math.atan2(next.y - me.y, next.x - me.x);
        return { ...out, x: Math.cos(a), y: Math.sin(a) };
      }
    }
    const direct = Math.atan2(foe.y - me.y, foe.x - me.x);
    if (this.clearLine(me, foe)) {
      const far = Math.hypot(foe.x - me.x, foe.y - me.y) > 90 || mind.misses > 8;
      out.x = Math.cos(direct) * (far ? 1 : 0.4);
      out.y = Math.sin(direct) * (far ? 1 : 0.4);
      return out;
    }
    const next = this.pathStep(me, foe);
    if (next) {
      const a = Math.atan2(next.y - me.y, next.x - me.x);
      out.x = Math.cos(a);
      out.y = Math.sin(a);
    }
    return out;
  }

  private clearLine(a: Tank, b: Tank): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    for (let i = 1; i < n; i++) if (this.closed(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
    return true;
  }

  /** Breitensuche vom Ziel aus; liefert die Mitte des nächsten Feldes. */
  private pathStep(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } | null {
    const cols = W / CELL;
    const id = (t: { x: number; y: number }) => Math.floor(t.y / CELL) * cols + Math.floor(t.x / CELL);
    const start = id(from);
    const seen = new Set([id(to)]);
    const queue = [...seen];
    for (const c of queue) {
      for (const d of [1, -1, cols, -cols]) {
        const n = c + d;
        if (seen.has(n) || !this.open(n)) continue;
        if (n === start) return { x: (c % cols) * CELL + CELL / 2, y: Math.floor(c / cols) * CELL + CELL / 2 };
        seen.add(n);
        queue.push(n);
      }
    }
    return null;
  }

  /** Der Sieger dreht Ehrenrunden und schießt Salut, der Verlierer qualmt. Unentschieden: weiße Fahnen. */
  ending(g: CanvasRenderingContext2D, t: number): void {
    rect(g, "#a9c9ad", 0, 0, W, H);
    for (let i = 0; i < 70; i++) rect(g, "#98bb9d", (i * 71) % W, (i * 53) % H, 6, 2);
    for (let x = 0; x < W; x += 20) for (const y of [0, H - 14]) {
      rect(g, "#7c4a5c", x, y, 20, 14);
      rect(g, "#a06a78", x, y, 9, 6);
      rect(g, "#a06a78", x + 11, y, 8, 6);
      rect(g, "#a06a78", x + 4, y + 8, 12, 5);
    }
    const [a, b] = this.score;
    if (a === b) {
      for (const i of [0, 1] as const) {
        const x = W / 2 + (i ? 1 : -1) * (150 - grow(t, 70) * 70);
        big(g, TANKS[i]!, x, 156, 5, { steps: i * 16 });
        const wave = Math.round(Math.sin(t / 8 + i) * 3);
        rect(g, "#5a3015", x - 1, 48, 3, 62);
        rect(g, "#ffffff", x + 2, 48 + wave, 14, 18);
        rect(g, "#ffffff", x + 16, 48 - wave, 14, 18);
      }
      return;
    }
    const winner = a > b ? 0 : 1;
    // Kettenspuren der Ehrenrunde
    for (let i = 0; i < 90; i++) {
      const at = (i / 90) * 2 * Math.PI;
      if (at < t / 45) for (const r of [0.86, 1.14]) rect(g, "#7fa386", W / 2 + Math.cos(at) * 92 * r - 2, 120 + Math.sin(at) * 62 * r - 2, 5, 4);
    }
    big(g, TANKS[1 - winner]!, W / 2, 141, 3, { steps: 5 });
    smoke(g, W / 2, 116, t);
    const way = t / 45;
    const x = W / 2 + Math.cos(way) * 92;
    const y = 120 + Math.sin(way) * 62;
    const heading = Math.atan2(Math.cos(way) * 62, -Math.sin(way) * 92);
    const dx = Math.cos(heading);
    const dy = Math.sin(heading);
    const shot = t % 50;
    if (t > 50) for (const s of [0, 1]) drawShot(g, { x: x + dx * (38 + shot * 5) - dy * s * 6, y: y + dy * (38 + shot * 5) + dx * s * 6, vx: dx * 3, vy: dy * 3, owner: winner });
    big(g, TANKS[winner]!, x, y + 28, 4, { steps: Math.round((heading / (2 * Math.PI)) * 32) });
  }

  /** Boden und Mauern; neu gemalt, wenn eine Mauer bricht. */
  private paintWalls(g: CanvasRenderingContext2D): void {
    const look = MAPS[this.map]!.look ?? "gras";
    const [ground, spot, light, shadow, joint, stone, edge] = LOOKS[look];
    rect(g, ground, 0, 0, W, H);
    for (let i = 0; i < 12; i++) {
      const [x, y, w] = [(i * 127 + 30) % W, 26 + ((i * 71) % (H - 50)), 28 + ((i * 17) % 34)];
      rect(g, spot, x - w / 2, y, w, 8);
      rect(g, spot, x - w / 2 + 5, y - 3, w - 10, 14);
    }
    for (let i = 0; i < 90; i++) rect(g, i % 3 ? spot : light, (i * 71) % W, (i * 53) % H, i % 3 ? 5 : 3, i % 3 ? 2 : 1);
    if (look === "gras" || look === "moor")
      for (let i = 0; i < 26; i++) for (const [dx, h] of [[0, 3], [2, 5], [4, 2]] as const) rect(g, shadow, ((i * 89) % W) + dx, 24 + ((i * 43) % (H - 44)) - h, 1, h);
    const solid = (x: number, y: number) => "#x".includes(this.grid[y]?.[x] ?? "#");
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        const px = x * CELL;
        const py = y * CELL;
        if (c === "~") {
          rect(g, "#3f8fb0", px, py, CELL, CELL);
          // Ufer zum Land hin
          if (this.grid[y - 1]?.[x] !== "~") rect(g, shadow, px, py, CELL, 4);
          if (this.grid[y + 1]?.[x] !== "~") rect(g, light, px, py + CELL - 2, CELL, 2);
          if (row[x - 1] !== "~") rect(g, shadow, px, py, 2, CELL);
          if (row[x + 1] !== "~") rect(g, light, px + CELL - 2, py, 2, CELL);
          return;
        }
        if (c === "m") {
          rect(g, "#8a6b40", px, py, CELL, CELL);
          for (let i = 0; i < 5; i++) rect(g, i % 2 ? "#6b5330" : "#a3834f", px + ((i * 7 + x * 3) % 13), py + 2 + ((i * 5 + y * 7) % 15), 7, 2);
        } else if (c === "e") {
          rect(g, "#b5dcec", px, py, CELL, CELL);
          rect(g, "#cfeaf5", px + 1, py + 1, CELL - 2, CELL - 2);
          for (let i = 0; i < 6; i++) rect(g, "#ffffff", px + 4 + i, py + 12 - i, 2, 1);
          rect(g, "#ffffff", px + 13, py + 14, 3, 1);
        }
        if (solid(x, y)) return;
        // Mauern werfen Schatten nach rechts unten.
        if (solid(x, y - 1)) rect(g, shadow, px, py, CELL, 5);
        if (solid(x - 1, y)) rect(g, shadow, px, py, 3, CELL);
      }),
    );
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        const px = x * CELL;
        const py = y * CELL;
        if (c === "x") {
          rect(g, "#a8562a", px, py, CELL, CELL);
          for (let i = 0; i < 4; i++) for (const bx of i % 2 ? [0, 6, 16] : [0, 11]) rect(g, "#d98a52", px + bx, py + i * 5, i % 2 ? (bx === 6 ? 9 : bx ? 4 : 5) : bx ? 9 : 10, 4);
          rect(g, "#f0b07a", px, py, CELL, 1);
        }
        if (c !== "#") return;
        rect(g, joint, px, py, CELL, CELL);
        for (const [bx, by, w] of [[0, 0, 9], [11, 0, 9], [0, 10, 4], [6, 10, 9], [17, 10, 3]] as const) {
          rect(g, stone, px + bx, py + by, w, 8);
          rect(g, edge, px + bx, py + by, w, 1);
        }
        if (!solid(x, y + 1)) rect(g, joint, px, py + CELL - 4, CELL, 4);
        if (look === "schnee" && !solid(x, y - 1)) rect(g, "#ffffff", px, py, CELL, 4 + ((x * 3) % 2));
      }),
    );
  }

  /** Büsche liegen über den Panzern, brauchen also ein eigenes Bild. */
  private paintBushes(g: CanvasRenderingContext2D): void {
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== "b") return;
        const px = x * CELL;
        const py = y * CELL;
        rect(g, "#2f7d4a", px + 1, py, CELL - 2, CELL);
        rect(g, "#2f7d4a", px, py + 2, CELL, CELL - 4);
        for (let i = 0; i < 6; i++) rect(g, i % 2 ? "#66b765" : "#4a9a58", px + 2 + ((i * 7) % 14), py + 2 + ((i * 5) % 14), 4, 3);
      }),
    );
  }

  draw(g: CanvasRenderingContext2D): void {
    this.walls.draw(g, `${this.map}${this.grid.join()}`, (b) => this.paintWalls(b));
    const [, , , shadow] = LOOKS[MAPS[this.map]!.look ?? "gras"];
    for (const m of this.marks) {
      rect(g, shadow, m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
      if (m.size < 4) continue;
      rect(g, shadow, m.x - m.size / 2 - 2, m.y - m.size / 2 + 3, m.size + 4, m.size - 6);
      rect(g, "#5b4a50", m.x - m.size / 4, m.y - m.size / 4, m.size / 2, m.size / 2);
    }
    // Wellen bewegen sich ständig, Lunten glimmen.
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === "~") for (let i = 0; i < 2; i++) rect(g, "#8fd0e0", x * CELL + ((i * 11 + x * 5 + Math.floor(this.tick / 14)) % 14), y * CELL + 4 + i * 9, 6, 1);
        if (c === "f") this.drawKeg(g, x * CELL, y * CELL);
      }),
    );
    for (const m of this.mines) {
      rect(g, "#2a2433", m.x - 5, m.y - 4, 10, 8);
      rect(g, TEAM[m.owner], m.x - 3, m.y - 2, 6, 4);
      if (this.tick % 30 < 15) rect(g, "#ff3b1f", m.x - 1, m.y - 1, 2, 2);
    }
    for (const c of this.crates) {
      if (c.life < 120 && c.life % 16 < 7) continue;
      const y = c.y - (this.tick % 50 < 25 ? 1 : 0);
      rect(g, shadow, c.x - 8, c.y + 7, 17, 3);
      rect(g, "#5a3015", c.x - 8, y - 8, 16, 16);
      rect(g, "#fff3c4", c.x - 7, y - 7, 14, 14);
      ICONS[c.extra].draw(g, c.x, y);
    }
    this.tanks.forEach((t, i) => {
      rect(g, shadow, t.x - 7, t.y + 3, 17, 7);
      if (t.turbo > 0) for (let n = 1; n < 4; n++) if ((this.tick + n) % 4 < 2) rect(g, "#ff8a3c", t.x - Math.cos(t.a) * (8 + n * 4) - 1, t.y - Math.sin(t.a) * (8 + n * 4) - 1, 4 - n, 4 - n);
      if (this.freeze > 0 || !(t.safe % 12 > 6)) TANKS[i]!.draw(g, t.x, t.y, { steps: Math.round((t.a / (2 * Math.PI)) * 32) });
      if (t.shield) for (let n = 0; n < 10; n++) rect(g, n % 2 ? "#ffffff" : "#5e97ff", t.x + Math.cos(n * 0.628 + this.tick / 20) * 13 - 1, t.y + Math.sin(n * 0.628 + this.tick / 20) * 13 - 1, 3, 3);
      if (t.frost > 0) for (let n = 0; n < 8; n++) rect(g, n % 2 ? "#e4fbff" : "#7fd4ea", t.x - 9 + ((n * 7) % 17), t.y - 8 + ((n * 5) % 15), 3, 3);
      // Verdrehte Lenkung: Sternchen kreisen über dem Turm.
      if (t.dizzy > 0) for (let n = 0; n < 4; n++) rect(g, n % 2 ? "#ffe27a" : "#c98aff", t.x + Math.cos(n * 1.57 + this.tick / 8) * 11 - 1, t.y - 9 + Math.sin(n * 1.57 + this.tick / 8) * 4 - 1, 3, 3);
      const shots = { faecher: t.fan, gummi: t.rubber, rakete: t.rocket, abriss: t.breaker };
      const own = (["faecher", "gummi", "rakete", "abriss"] as const).filter((e) => shots[e] > 0);
      own.forEach((e, n) => ICONS[e].draw(g, t.x + (n - (own.length - 1) / 2) * 11, t.y - 17));
    });
    for (const s of this.shells) {
      if (s.life < Infinity) rect(g, this.tick % 4 < 2 ? "#ffe27a" : "#ff8a3c", s.x - s.vx * 2.5 - 2, s.y - s.vy * 2.5 - 2, 4, 4);
      rect(g, shadow, s.x - 2, s.y + 7, 5, 2);
      if (s.breaker) rect(g, "#2a2433", s.x - 5, s.y - 5, 10, 10);
      drawShot(g, s);
    }
    // Büsche zuletzt: Sie verdecken, wer darin steht.
    this.bushes.draw(g, `${this.map}${this.grid.join()}`, (b) => this.paintBushes(b));
    this.fx.draw(g);
    if (MAPS[this.map]!.look === "schnee") for (let i = 0; i < 30; i++) rect(g, "#ffffff", (i * 57 + Math.sin(this.tick / 40 + i) * 9) % W, (i * 41 + this.tick * (0.4 + (i % 3) * 0.2)) % H, 2, 2);
  }

  private drawKeg(g: CanvasRenderingContext2D, x: number, y: number): void {
    rect(g, "#5b4a50", x + 4, y + 16, 15, 3);
    rect(g, "#8f1a0d", x + 3, y + 3, 14, 14);
    rect(g, "#c22a18", x + 4, y + 2, 12, 15);
    rect(g, "#ff7a52", x + 6, y + 2, 2, 15);
    for (const dy of [5, 13]) rect(g, "#d9d2c2", x + 3, y + dy, 14, 1);
    rect(g, "#ffe27a", x + 7, y + 7, 5, 5);
    rect(g, "#2a1420", x + 8, y + 8, 3, 3);
    rect(g, this.tick % 16 < 8 ? "#ffe27a" : "#ff8a3c", x + 9, y - 1, 2, 3);
  }
}
