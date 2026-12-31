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
 * Raketen lenken zum Gegner, eine Mine bleibt liegen, wo die Kiste war, Frost hält den Gegner fest. */
export const EXTRAS = ["schild", "turbo", "faecher", "gummi", "rakete", "mine", "frost"] as const;
type Extra = (typeof EXTRAS)[number];
const SPECIAL_SHOTS = 3;
const TURBO_TIME = 600;
const FROST_TIME = 130;
const CRATE_LIFE = 780;
/** Lenkraketen kreisen sonst ewig. */
const ROCKET_LIFE = 280;
const NOTHING = { shield: false, turbo: 0, fan: 0, rubber: 0, rocket: 0, frost: 0 };

const HOF = ["################", "#..............#", "#..............#", "#...##....##...#", "#...#......#...#", "#......##......#"];
const GASSEN = ["################", "#......##......#", "#......##......#", "#..#........#..#", "#..#..####..#..#", "#..#........#..#"];
const WINKEL = ["################", "#....#.........#", "#....#....##...#", "#..........#...#", "#..###.....#...#", "#......##......#"];
/** Zeichen: # Mauer, x Ziegel (zerbricht beim ersten Treffer), ~ Wasser (nur Granaten kommen darüber), b Busch (verdeckt Panzer). */
const FLUSS = ["################", "#......~~......#", "#..#...~~...#..#", "#..#........#..#", "#......~~......#", "#...x..~~..x...#"];
const ZIEGELEI = ["################", "#..x...xx...x..#", "#..x.#....#.x..#", "#....#.xx.#....#", "#.xx...##...xx.#", "#...x..xx..x...#"];
const HEIDE = ["################", "#....bb..bb....#", "#..#.bb..bb.#..#", "#..#........#..#", "#....##bb##....#", "#......bb......#"];
const SEE = ["################", "#..............#", "#..~~~....~~~..#", "#..~..xx....~..#", "#..~..##..#.~..#", "#......##......#"];
const KASERNE = ["################", "#...#......#...#", "#...#.####.#...#", "#..............#", "#.##.x.bb.x.##.#", "#....x....x....#"];
const SCHLEUSE = ["################", "#.....#..#.....#", "#.~~..x..x..~~.#", "#.~~..#..#..~~.#", "#.....#~~#.....#", "#..#........#..#"];
const KREISEL = ["################", "#..............#", "#..##.xxxx.##..#", "#..#........#..#", "#..x..#bb#..x..#", "#.....#bb#.....#"];
/** Untere Hälfte = obere um 180 Grad gedreht, damit beide Seiten gleich gute Karten haben. */
const turn = (top: string[]) => [...top, ...[...top].reverse().map((r) => [...r].reverse().join(""))];
export const MAPS = [
  { name: t("Hof", "Yard"), rows: turn(HOF) },
  { name: t("Gassen", "Alleys"), rows: turn(GASSEN) },
  { name: t("Winkel", "Corners"), rows: turn(WINKEL) },
  { name: t("Fluss", "River"), rows: turn(FLUSS) },
  { name: t("Ziegelei", "Brickworks"), rows: turn(ZIEGELEI) },
  { name: t("Heide", "Heath"), rows: turn(HEIDE) },
  { name: t("Seenplatte", "Lakes"), rows: turn(SEE) },
  { name: t("Kaserne", "Barracks"), rows: turn(KASERNE) },
  { name: t("Schleuse", "Lock"), rows: turn(SCHLEUSE) },
  { name: t("Kreisel", "Roundabout"), rows: turn(KREISEL) },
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
  frost: new Sprite(["....b....", ".b..b..b.", "..b.b.b..", "bbbbbbbbb", "..b.b.b..", ".b..b..b.", "....b...."], { b: "#3f9fd0" }),
};

interface Tank { x: number; y: number; a: number; cooldown: number; spin: number; safe: number; push: [number, number]; shield: boolean; turbo: number; fan: number; rubber: number; rocket: number; frost: number }
export interface Shell { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number; max: number; life: number }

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
    this.nextCrate = 200;
  }

  get hud(): Hud {
    const s = Math.ceil(this.left / 60);
    return { scores: [this.score[0], this.score[1]], lives: null, middle: MAPS[this.map]!.name, clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
  }

  private spawn(i: PlayerIndex): Tank {
    return { x: i ? W - 42 : 42, y: H / 2, a: i ? Math.PI : 0, cooldown: 30, spin: 0, safe: 0, push: [0, 0], ...NOTHING };
  }

  wall(x: number, y: number): boolean {
    return "#x".includes(this.tile(x, y));
  }
  private tile(x: number, y: number): string {
    return this.grid[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] ?? "#";
  }
  /** Für Panzer kein Durchkommen: Mauern, Ziegel und Wasser. */
  private closed(x: number, y: number): boolean {
    return "#x~".includes(this.tile(x, y));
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
      });
      if (--this.freeze === 0) for (const t of this.tanks) t.spin = 0;
      return;
    }
    if (--this.left <= 0) return this.end();
    if (this.left % (MATCH / STAGES) === 0) {
      this.enter();
      this.o.sound("whistle");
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
    return ".b".includes(this.grid[Math.floor(cell / cols)]?.[cell % cols] ?? "#");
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
    else this.tanks[1 - i]!.frost = FROST_TIME;
    this.fx.burst(at.x, at.y, ["#ffe27a", "#ffffff"], 14, 1.6);
    this.o.sound("pick");
  }

  private end(): void {
    this.shells = [];
    this.result = duelResult(this.score, this.o.players);
  }

  private control(t: Tank, i: PlayerIndex, input: PlayerInput): void {
    let drive = 0;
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
    const speed = t.frost > 0 ? 0 : t.turbo > 0 ? 1.8 : 1.05;
    this.move(t, i, Math.cos(t.a) * drive * speed, Math.sin(t.a) * drive * speed);
    if (t.turbo > 0) t.turbo--;
    if (t.frost > 0) t.frost--;
    if (t.safe > 0) t.safe--;
    if (t.cooldown > 0) t.cooldown--;
    if (input.fire && t.cooldown === 0 && this.shells.filter((s) => s.owner === i).length < MAX_SHELLS) {
      for (const turn of t.fan > 0 ? [-0.28, 0, 0.28] : [0]) this.shells.push(this.aimShell(t, i, turn));
      if (t.fan > 0) t.fan--;
      if (t.rubber > 0) t.rubber--;
      if (t.rocket > 0) t.rocket--;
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
    return { x: t.x, y: t.y, vx: Math.cos(t.a + turn) * SHELL_SPEED, vy: Math.sin(t.a + turn) * SHELL_SPEED, owner, bounces: 0, max: t.rubber > 0 ? BOUNCES * 3 : BOUNCES, life: t.rocket > 0 ? ROCKET_LIFE : Infinity };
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

  /** Ein Ziegel zerbricht und schluckt die Granate. */
  private crumble(s: Shell, real: boolean): boolean {
    if (this.tile(s.x, s.y) !== "x") return false;
    if (real) {
      const x = Math.floor(s.x / CELL);
      const y = Math.floor(s.y / CELL);
      this.grid[y]![x] = ".";
      this.fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, ["#d98a52", "#a8562a", "#f0b98a"], 20, 1.8);
      this.o.sound("hit");
    }
    return true;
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
      for (let t = 0; t < 130 && this.step(s); t++) {
        const hit = this.victim(s);
        if (hit === null) continue;
        out.fire = true;
        break;
      }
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
    rect(g, "#a9c9ad", 0, 0, W, H);
    for (let i = 0; i < 50; i++) rect(g, "#98bb9d", (i * 71) % W, (i * 53) % H, 6, 2);
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === "." || c === "b") return;
        const px = x * CELL;
        const py = y * CELL;
        if (c === "~") return rect(g, "#3f8fb0", px, py, CELL, CELL);
        if (c === "x") {
          rect(g, "#a8562a", px, py, CELL, CELL);
          for (let i = 0; i < 4; i++) for (const bx of i % 2 ? [0, 6, 16] : [0, 11]) rect(g, "#d98a52", px + bx, py + i * 5, i % 2 ? (bx === 6 ? 9 : bx ? 4 : 5) : bx ? 9 : 10, 4);
          return;
        }
        rect(g, "#7c4a5c", px, py, CELL, CELL);
        rect(g, "#a06a78", px, py, 9, 8);
        rect(g, "#a06a78", px + 11, py, 9, 8);
        rect(g, "#a06a78", px, py + 10, 4, 8);
        rect(g, "#a06a78", px + 6, py + 10, 9, 8);
        rect(g, "#a06a78", px + 17, py + 10, 3, 8);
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
    this.walls.draw(g, this.grid.join(), (b) => this.paintWalls(b));
    // Wellen bewegen sich ständig.
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === "~") for (let i = 0; i < 2; i++) rect(g, "#8fd0e0", x * CELL + ((i * 11 + x * 5 + Math.floor(this.tick / 14)) % 14), y * CELL + 4 + i * 9, 6, 1);
      }),
    );
    for (const m of this.mines) {
      rect(g, "#2a2433", m.x - 5, m.y - 4, 10, 8);
      rect(g, TEAM[m.owner], m.x - 3, m.y - 2, 6, 4);
      if (this.tick % 30 < 15) rect(g, "#ff3b1f", m.x - 1, m.y - 1, 2, 2);
    }
    for (const c of this.crates) {
      if (c.life < 120 && c.life % 16 < 7) continue;
      rect(g, "#7fa386", c.x - 8, c.y + 7, 17, 3);
      rect(g, "#5a3015", c.x - 8, c.y - 8, 16, 16);
      rect(g, "#fff3c4", c.x - 7, c.y - 7, 14, 14);
      ICONS[c.extra].draw(g, c.x, c.y);
    }
    this.tanks.forEach((t, i) => {
      if (t.turbo > 0) for (let n = 1; n < 4; n++) if ((this.tick + n) % 4 < 2) rect(g, "#ff8a3c", t.x - Math.cos(t.a) * (8 + n * 4) - 1, t.y - Math.sin(t.a) * (8 + n * 4) - 1, 4 - n, 4 - n);
      if (this.freeze > 0 || !(t.safe % 12 > 6)) TANKS[i]!.draw(g, t.x, t.y, { steps: Math.round((t.a / (2 * Math.PI)) * 32) });
      if (t.shield) for (let n = 0; n < 10; n++) rect(g, n % 2 ? "#ffffff" : "#5e97ff", t.x + Math.cos(n * 0.628 + this.tick / 20) * 13 - 1, t.y + Math.sin(n * 0.628 + this.tick / 20) * 13 - 1, 3, 3);
      if (t.frost > 0) for (let n = 0; n < 8; n++) rect(g, n % 2 ? "#e4fbff" : "#7fd4ea", t.x - 9 + ((n * 7) % 17), t.y - 8 + ((n * 5) % 15), 3, 3);
      const own = (["faecher", "gummi", "rakete"] as const).filter((e) => (e === "faecher" ? t.fan : e === "gummi" ? t.rubber : t.rocket) > 0);
      own.forEach((e, n) => ICONS[e].draw(g, t.x + (n - (own.length - 1) / 2) * 11, t.y - 17));
    });
    for (const s of this.shells) {
      if (s.life < Infinity) rect(g, this.tick % 4 < 2 ? "#ffe27a" : "#ff8a3c", s.x - s.vx * 2.5 - 2, s.y - s.vy * 2.5 - 2, 4, 4);
      drawShot(g, s);
    }
    // Büsche zuletzt: Sie verdecken, wer darin steht.
    this.bushes.draw(g, this.grid.join(), (b) => this.paintBushes(b));
    this.fx.draw(g);
  }
}
