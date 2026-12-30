import { type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { mirror, Particles, rect, Sprite } from "../gfx";

const CELL = 16;
export const COLS = 19;
export const ROWS = 15;
const OX = 8;
const HOLE = { x: 9, y: 7 };
const MAX_WATER = 3;
const SPRAY_REACH = 4;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const NONE: Dir = [0, 0];

/** Hecken als wall[y][x]. Links ausgewürfelt, rechts gespiegelt, danach alle Sackgassen geöffnet. */
export function makeGarden(random: () => number): boolean[][] {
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
  return wall;
}

interface Walker { x: number; y: number; dir: Dir; t: number }
interface Mower extends Walker { want: Dir; alt: Dir; face: number; water: number; safe: number; held: boolean }
interface Mole extends Walker { state: "walk" | "dig" | "home"; timer: number; from: [number, number]; to: [number, number] }

const px = (w: Walker) => OX + (w.x + 0.5) * CELL + w.dir[0] * w.t;
const py = (w: Walker) => (w.y + 0.5) * CELL + w.dir[1] * w.t;
const same = (a: Dir, b: Dir) => a[0] === b[0] && a[1] === b[1];

const MOWER_ROWS = ["...kkk...kkk.", "...kkk...kkk.", "h..ccccccccc.", "hhhcccccccccc", "h..cckkkccccc", "h..ckdddkccll", "h..ckdddkccll", "h..ckdddkccll", "h..cckkkccccc", "hhhcccccccccc", "h..ccccccccc.", "...kkk...kkk.", "...kkk...kkk."];
const MOWERS = [
  new Sprite(MOWER_ROWS, { k: "#2a1420", h: "#efe3c8", c: "#e2371f", d: "#ff9a7d", l: "#ffe27a" }),
  new Sprite(MOWER_ROWS, { k: "#2a1420", h: "#efe3c8", c: "#2a58c8", d: "#9dbcff", l: "#ffe27a" }),
];
const MOLE = [
  mirror(["...bbb", ".bbbbb", ".bwbbb", ".bbbbp", "bbbbpp", "bbbbbb", "ppbbll", "ppblll", ".bblll", ".bbbll", "..bbbb", ".pp..."]),
  mirror(["......", "...bbb", ".bbbbb", ".bwbbb", ".bbbbp", "bbbbpp", "ppbbbb", "ppbbll", ".bblll", ".bblll", "..bbbb", "..pp.."]),
].map((r) => new Sprite(r, { b: "#4b3557", w: "#fff3c4", p: "#f2a0a0", l: "#79608a" }));
const CAN = new Sprite(["....hhh....", "...h...h...", "w..bbbbbbh.", "ww.bbbbbb.h", ".wbbllbbb.h", "..bbllbbbh.", "...bbbbbb..", "...bbbbbb.."], { h: "#0f6f7c", b: "#25a3ae", l: "#a8ecec", w: "#0f6f7c" });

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
  private drops: { x: number; y: number; life: number }[] = [];
  private tick = 0;
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.startLevel();
  }

  get hud(): Hud {
    const water = this.mowers.map((m) => m.water);
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.o.players === 2 ? `Garten ${this.level}, Wasser ${water[0]} : ${water[1]}` : `Garten ${this.level}, Wasser ${water[0]}` };
  }

  private free(x: number, y: number): boolean {
    return this.wall[y]?.[x] === false;
  }

  private startLevel(): void {
    this.level++;
    this.wall = makeGarden(this.o.random);
    this.grass = this.wall.map((r) => r.map((w) => !w));
    this.mowers = Array.from({ length: this.o.players }, (_, i) => this.newMower(i as PlayerIndex, 1));
    this.moles = Array.from({ length: Math.min(2 + this.level, 6) }, (_, i) => this.newMole(60 + i * 100));
    this.cans = [];
    this.drops = [];
    for (let i = 0; i < 3; i++) this.placeCan();
    this.mowers.forEach((m) => (this.grass[m.y]![m.x] = false));
  }

  private newMower(i: PlayerIndex, water: number): Mower {
    const x = i ? COLS - 2 : 1;
    return { x, y: ROWS - 2, dir: NONE, want: NONE, alt: NONE, t: 0, face: i ? 16 : 0, water, safe: 120, held: false };
  }

  private newMole(timer: number): Mole {
    return { ...HOLE, dir: NONE, t: 0, state: "home", timer, from: [HOLE.x, HOLE.y], to: [HOLE.x, HOLE.y] };
  }

  private randomCell(): [number, number] {
    for (;;) {
      const x = Math.floor(this.o.random() * COLS);
      const y = Math.floor(this.o.random() * ROWS);
      if (this.free(x, y)) return [x, y];
    }
  }

  private placeCan(): void {
    const [x, y] = this.randomCell();
    if (!this.cans.some((c) => c.x === x && c.y === y)) this.cans.push({ x, y });
  }

  private active(i: number): boolean {
    return this.lives[i as PlayerIndex] > 0;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.drops = this.drops.filter((d) => --d.life > 0);
    if (this.result) return;
    this.tick++;
    this.mowers.forEach((m, i) => {
      if (this.active(i)) this.updateMower(m, i as PlayerIndex, inputs[i as PlayerIndex]);
    });
    this.moles.forEach((m) => this.updateMole(m));
    this.mowers.forEach((m, i) => this.checkBite(m, i as PlayerIndex));
    if (this.lives[0] + this.lives[1] <= 0) return this.end();
    if (this.cans.length < 2 && this.o.random() < 0.002) this.placeCan();
    if (!this.grass.some((r) => r.includes(true))) {
      this.o.sound("win");
      this.startLevel();
    }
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
    w.x += w.dir[0];
    w.y += w.dir[1];
    w.dir = decide();
    if (same(w.dir, NONE)) w.t = 0;
  }

  private updateMower(m: Mower, i: PlayerIndex, input: PlayerInput): void {
    if (m.safe > 0) m.safe--;
    if (Math.hypot(input.x, input.y) > 0.35) {
      const h: Dir = [Math.sign(input.x), 0];
      const v: Dir = [0, Math.sign(input.y)];
      const horizontal = Math.abs(input.x) > Math.abs(input.y);
      m.want = horizontal ? h : v;
      m.alt = Math.abs(horizontal ? input.y : input.x) > 0.35 ? (horizontal ? v : h) : NONE;
    }
    // Umkehren geht jederzeit, nicht nur auf der Feldmitte.
    if (m.t > 0 && !same(m.want, NONE) && m.want[0] === -m.dir[0] && m.want[1] === -m.dir[1]) {
      m.x += m.dir[0];
      m.y += m.dir[1];
      m.dir = m.want;
      m.t = CELL - m.t;
    }
    this.walk(m, 1.25, () => {
      const options = [m.want, m.alt, m.dir];
      return options.find((d) => !same(d, NONE) && this.free(m.x + d[0], m.y + d[1])) ?? NONE;
    });
    if (!same(m.dir, NONE)) m.face = m.dir[0] ? (m.dir[0] > 0 ? 0 : 16) : m.dir[1] > 0 ? 8 : 24;
    const cx = m.t > CELL / 2 ? m.x + m.dir[0] : m.x;
    const cy = m.t > CELL / 2 ? m.y + m.dir[1] : m.y;
    if (this.grass[cy]?.[cx]) {
      this.grass[cy]![cx] = false;
      this.score[i] += 10;
      this.fx.burst(px(m), py(m), ["#4f9440", "#7cc05a"], 4, 1);
      this.o.sound("mow");
    }
    const can = this.cans.findIndex((c) => c.x === cx && c.y === cy);
    if (can >= 0 && m.water < MAX_WATER) {
      this.cans.splice(can, 1);
      m.water++;
      this.o.sound("pick");
    }
    if (input.fire && !m.held && m.water > 0) this.spray(m, i, cx, cy);
    m.held = input.fire;
  }

  private spray(m: Mower, i: PlayerIndex, x: number, y: number): void {
    m.water--;
    this.o.sound("water");
    const [dx, dy] = DIRS[m.face / 8]!;
    for (let n = 0; n <= SPRAY_REACH && this.free(x + dx * n, y + dy * n); n++) {
      const cx = OX + (x + dx * n + 0.5) * CELL;
      const cy = (y + dy * n + 0.5) * CELL;
      if (n) this.drops.push({ x: cx, y: cy, life: 16 + n * 4 });
      for (const mole of this.moles) {
        if (mole.state !== "walk" || Math.hypot(px(mole) - cx, py(mole) - cy) > 12) continue;
        this.fx.burst(px(mole), py(mole), ["#a8ecec", "#4b3557"], 16, 2);
        Object.assign(mole, this.newMole(260));
        this.score[i] += 100;
        this.o.sound("hit");
      }
    }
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
        m.timer = 420 + this.o.random() * 400;
      }
      return;
    }
    this.walk(m, Math.min(0.62 + this.level * 0.07, 1.1), () => this.moleChoice(m));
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
    if (targets.length && this.o.random() < Math.min(0.4 + this.level * 0.06, 0.8)) {
      const dist = (d: Dir) => Math.min(...targets.map((t) => Math.hypot(t.x - m.x - d[0], t.y - m.y - d[1])));
      return options.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    }
    return options[Math.floor(this.o.random() * options.length)] ?? NONE;
  }

  private checkBite(m: Mower, i: PlayerIndex): void {
    if (!this.active(i) || m.safe > 0) return;
    if (!this.moles.some((mole) => mole.state === "walk" && Math.hypot(px(mole) - px(m), py(mole) - py(m)) < 10)) return;
    this.lives[i]--;
    this.fx.burst(px(m), py(m), ["#ffe27a", "#e2371f", "#2a1420"], 24, 2.2);
    this.o.sound("boom");
    this.mowers[i] = this.newMower(i, Math.max(1, m.water));
  }

  private end(): void {
    this.o.sound("lose");
    const [a, b] = this.score;
    if (this.o.players === 1) this.result = { title: "Motorschaden!", text: `${a} Punkte bis Garten ${this.level}`, record: a };
    else this.result = { title: a === b ? "Unentschieden!" : a > b ? "Rot mäht besser!" : "Blau mäht besser!", text: `Rot ${a}, Blau ${b}`, record: Math.max(a, b) };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.mowers[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!me || !this.active(player)) return out;
    // Bei laufender Bewegung vom nächsten Feld aus planen.
    const sx = me.x + me.dir[0];
    const sy = me.y + me.dir[1];
    const threats = this.moles.filter((m) => m.state === "walk" || (m.state === "dig" && m.timer < 40)).map((m) => (m.state === "dig" ? { x: m.to[0], y: m.to[1] } : { x: m.x + m.dir[0], y: m.y + m.dir[1] }));
    const [fx, fy] = DIRS[me.face / 8]!;
    if (me.water > 0 && this.tick % 2) {
      for (let n = 1; n <= 3 && this.free(me.x + fx * n, me.y + fy * n); n++) if (this.moles.some((m) => m.state === "walk" && m.x === me.x + fx * n && m.y === me.y + fy * n)) out.fire = true;
    }
    const risky = (x: number, y: number) => threats.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) <= 2);
    const seen = new Set([sy * COLS + sx]);
    const queue: { x: number; y: number; first: Dir | null }[] = [{ x: sx, y: sy, first: null }];
    let flee: Dir | null = null;
    for (const c of queue) {
      if (c.first && (this.grass[c.y]![c.x] || (me.water < MAX_WATER && this.cans.some((k) => k.x === c.x && k.y === c.y)))) return { ...out, x: c.first[0], y: c.first[1] };
      if (c.first) flee = c.first;
      for (const d of DIRS) {
        const x = c.x + d[0];
        const y = c.y + d[1];
        if (!this.free(x, y) || seen.has(y * COLS + x) || risky(x, y)) continue;
        seen.add(y * COLS + x);
        queue.push({ x, y, first: c.first ?? d });
      }
    }
    const away = flee ?? DIRS.filter((d) => this.free(sx + d[0], sy + d[1])).sort((a, b) => this.gap(sx + b[0], sy + b[1], threats) - this.gap(sx + a[0], sy + a[1], threats))[0] ?? NONE;
    return { ...out, x: away[0], y: away[1] };
  }

  private gap(x: number, y: number, threats: { x: number; y: number }[]): number {
    return Math.min(99, ...threats.map((t) => Math.hypot(t.x - x, t.y - y)));
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, "#2f6b3c", 0, 0, 320, 240);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const X = OX + x * CELL;
        const Y = y * CELL;
        if (this.wall[y]![x]) {
          rect(g, "#24552f", X, Y, CELL, CELL);
          rect(g, "#3b7f48", X + 1, Y + 1, 6, 5);
          rect(g, "#3b7f48", X + 9, Y + 4, 6, 5);
          rect(g, "#3b7f48", X + 3, Y + 10, 6, 4);
          if ((x * 7 + y * 13) % 11 === 0) rect(g, "#f29ab0", X + 6, Y + 6, 3, 3);
        } else {
          rect(g, (x + y) % 2 ? "#cfe58c" : "#c3dc7c", X, Y, CELL, CELL);
          if (!this.grass[y]![x]) continue;
          for (let i = 0; i < 4; i++) {
            const bx = X + 2 + i * 4;
            const by = Y + 4 + ((i * 5 + x * 3 + y) % 4);
            rect(g, "#5c9c3f", bx, by, 1, 7);
            rect(g, "#5c9c3f", bx + 1, by + 3, 1, 4);
          }
        }
      }
    this.mound(g, OX + (HOLE.x + 0.5) * CELL, (HOLE.y + 0.5) * CELL, true);
    for (const c of this.cans) CAN.draw(g, OX + (c.x + 0.5) * CELL, (c.y + 0.5) * CELL);
    for (const m of this.moles) {
      if (m.state === "walk") MOLE[Math.floor(this.tick / 9) % 2]!.draw(g, px(m), py(m));
      else if (m.state === "dig") {
        const f = Math.min(1, (110 - m.timer) / 75);
        const jitter = this.tick % 8 < 4 ? 0 : 1;
        this.mound(g, OX + (m.from[0] + (m.to[0] - m.from[0]) * f + 0.5) * CELL + jitter, (m.from[1] + (m.to[1] - m.from[1]) * f + 0.5) * CELL, f === 1);
      }
    }
    this.mowers.forEach((m, i) => {
      if (this.active(i) && !(m.safe % 12 > 6)) MOWERS[i]!.draw(g, px(m), py(m), { steps: m.face });
    });
    for (const d of this.drops) {
      for (let i = 0; i < 5; i++) rect(g, i % 2 ? "#25a3ae" : "#a8ecec", d.x - 6 + ((i * 7 + d.life) % 12), d.y - 6 + ((i * 5 + d.life * 2) % 12), 2, 3);
    }
    this.fx.draw(g);
  }

  private mound(g: CanvasRenderingContext2D, x: number, y: number, hole: boolean): void {
    rect(g, "#7a4a2a", x - 6, y - 1, 12, 5);
    rect(g, "#7a4a2a", x - 4, y - 3, 8, 7);
    rect(g, "#a56c40", x - 3, y - 3, 4, 2);
    if (hole) rect(g, "#2a1420", x - 3, y - 1, 6, 2);
  }
}
