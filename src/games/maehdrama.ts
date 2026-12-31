import { t } from "../i18n";
import { type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, smoke } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite } from "../gfx";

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
/** Der Weg in dieser Zeile führt links hinaus und rechts wieder herein. */
const TUNNEL = 7;
const wrap = (x: number) => (x + COLS) % COLS;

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
  open(0, TUNNEL);
  return wall;
}

interface Walker { x: number; y: number; dir: Dir; t: number }
interface Mower extends Walker { want: Dir; alt: Dir; face: number; safe: number }
interface Mole extends Walker { state: "walk" | "dig" | "home"; timer: number; scared: boolean; from: [number, number]; to: [number, number] }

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
  /** So lange sind die Maulwürfe noch wasserscheu. */
  private fright = 0;
  private caught = 0;
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.fright > 0 ? t("Jetzt fangen!", "Catch them!") : `${t("Garten", "Garden")} ${this.level}` };
  }

  private free(x: number, y: number): boolean {
    return this.wall[y]?.[wrap(x)] === false;
  }

  private startLevel(): void {
    this.level++;
    this.wall = makeGarden(this.o.random);
    this.grass = this.wall.map((r) => r.map((w) => !w));
    this.mowers = Array.from({ length: this.o.players }, (_, i) => this.newMower(i as PlayerIndex));
    this.moles = Array.from({ length: LEVELS[this.o.skill].moles }, (_, i) => this.newMole(60 + i * 100));
    this.cans = CORNERS.map(([x, y]) => ({ x, y }));
    this.fright = 0;
    this.mowers.forEach((m) => (this.grass[m.y]![m.x] = false));
  }

  private newMower(i: PlayerIndex): Mower {
    const x = this.o.players === 1 ? HOLE.x : i ? HOLE.x + 2 : HOLE.x - 2;
    return { x, y: ROWS - 2, dir: NONE, want: NONE, alt: NONE, t: 0, face: i ? 16 : 0, safe: 120 };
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
    this.mowers.forEach((m, i) => {
      if (this.active(i)) this.updateMower(m, i as PlayerIndex, inputs[i as PlayerIndex]);
    });
    if (this.fright > 0 && --this.fright === 0) for (const m of this.moles) m.scared = false;
    this.moles.forEach((m) => this.updateMole(m));
    this.mowers.forEach((m, i) => this.checkBite(m, i as PlayerIndex));
    if (this.lives[0] + this.lives[1] <= 0) return this.end();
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
    w.x = wrap(w.x + w.dir[0]);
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
      m.x = wrap(m.x + m.dir[0]);
      m.y += m.dir[1];
      m.dir = m.want;
      m.t = CELL - m.t;
    }
    this.walk(m, 1.25, () => {
      const options = [m.want, m.alt, m.dir];
      return options.find((d) => !same(d, NONE) && this.free(m.x + d[0], m.y + d[1])) ?? NONE;
    });
    if (!same(m.dir, NONE)) m.face = m.dir[0] ? (m.dir[0] > 0 ? 0 : 16) : m.dir[1] > 0 ? 8 : 24;
    const cx = wrap(m.t > CELL / 2 ? m.x + m.dir[0] : m.x);
    const cy = m.t > CELL / 2 ? m.y + m.dir[1] : m.y;
    if (this.grass[cy]?.[cx]) {
      this.grass[cy]![cx] = false;
      this.score[i] += 10;
      this.fx.burst(px(m), py(m), ["#4f9440", "#7cc05a"], 4, 1);
      this.o.sound("mow");
    }
    const can = this.cans.findIndex((c) => c.x === cx && c.y === cy);
    if (can >= 0) {
      this.cans.splice(can, 1);
      this.score[i] += 50;
      this.fright = Math.max(LEVELS[this.o.skill].fright - this.level * 40, 150);
      this.caught = 0;
      for (const mole of this.moles) mole.scared = mole.state !== "home";
      this.fx.burst(px(m), py(m), ["#a8ecec", "#25a3ae"], 24, 2.6);
      this.o.sound("water");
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
        m.timer = 900 + this.o.random() * 700;
      }
      return;
    }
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
      this.score[i] += 200 * 2 ** this.caught++;
      this.fx.burst(px(mole), py(mole), ["#a8ecec", "#4b3557"], 16, 2);
      Object.assign(mole, this.newMole(200));
      this.o.sound("hit");
    }
    if (m.safe > 0 || !near.some((n) => n.state === "walk" && !n.scared)) return;
    this.lives[i]--;
    this.fx.burst(px(m), py(m), ["#ffe27a", "#e2371f", "#2a1420"], 24, 2.2);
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
    const threats = this.moles.filter((m) => (m.state === "walk" && (!m.scared || this.fright < 50)) || (m.state === "dig" && m.timer < 40)).map((m) => (m.state === "dig" ? { x: m.to[0], y: m.to[1] } : { x: m.x + m.dir[0], y: m.y + m.dir[1] }));
    const prey = this.fright > 90 ? this.moles.filter((m) => m.scared && m.state === "walk") : [];
    const risky = (x: number, y: number) => threats.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) <= 2);
    const seen = new Set([sy * COLS + sx]);
    const queue: { x: number; y: number; first: Dir | null }[] = [{ x: sx, y: sy, first: null }];
    let flee: Dir | null = null;
    for (const c of queue) {
      if (c.first && (this.grass[c.y]![c.x] || prey.some((k) => k.x === c.x && k.y === c.y))) return { ...out, x: c.first[0], y: c.first[1] };
      if (c.first) flee = c.first;
      for (const d of DIRS) {
        const x = wrap(c.x + d[0]);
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
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, this.grass.join(), (b) => this.paintBackdrop(b));
    this.mound(g, OX + (HOLE.x + 0.5) * CELL, (HOLE.y + 0.5) * CELL, true);
    for (const c of this.cans) CAN.draw(g, OX + (c.x + 0.5) * CELL, (c.y + 0.5) * CELL);
    for (const m of this.moles) {
      if (m.state === "walk") (m.scared && (this.fright > 90 || this.fright % 16 < 8) ? WET : MOLE)[Math.floor(this.tick / 9) % 2]!.draw(g, px(m), py(m));
      else if (m.state === "dig") {
        const f = Math.min(1, (110 - m.timer) / 75);
        const jitter = this.tick % 8 < 4 ? 0 : 1;
        this.mound(g, OX + (m.from[0] + (m.to[0] - m.from[0]) * f + 0.5) * CELL + jitter, (m.from[1] + (m.to[1] - m.from[1]) * f + 0.5) * CELL, f === 1);
      }
    }
    this.mowers.forEach((m, i) => {
      if (this.active(i) && !(m.safe % 12 > 6)) MOWERS[i]!.draw(g, px(m), py(m), { steps: m.face });
    });
    this.fx.draw(g);
  }

  private mound(g: CanvasRenderingContext2D, x: number, y: number, hole: boolean): void {
    rect(g, "#7a4a2a", x - 6, y - 1, 12, 5);
    rect(g, "#7a4a2a", x - 4, y - 3, 8, 7);
    rect(g, "#a56c40", x - 3, y - 3, 4, 2);
    if (hole) rect(g, "#2a1420", x - 3, y - 1, 6, 2);
  }
}
