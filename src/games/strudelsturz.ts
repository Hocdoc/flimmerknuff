import { t } from "../i18n";
import { duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop, smoke } from "../finale";
import { disc, drawNumber, FineBackdrop, Particles, pill, rect, TEAM } from "../gfx";
import { at, fade, INK, line, pose, shape, type G } from "../vector";

export const COLS = 8;
export const ROWS = 14;
/** So viele gewonnene Bleche entscheiden die Partie. */
export const GOAL = 3;
const CELL = 14;
const TOP = 28;
const LEFT = [12, W - 12 - COLS * CELL] as const;
/** Verbrannte Kruste vom Gegner, sie hat nur eine Lücke. */
export const CRUST = 5;
const BOMB = 6;
const CLEAR = 20;
const PAUSE = 120;
/** Nach dieser Zeit wird der Ofen zu heiß: Dann wächst bei beiden regelmäßig Kruste nach. */
const HOT = 60 * 75;
const HOT_EVERY = 60 * 7;
/** So viele gleiche Füllungen machen eine Reihe sortenrein, das schickt eine Kruste mehr. */
const PURE = 5;

type Cell = readonly [number, number];
/** Gebäckstücke aus zwei bis fünf Teilen und wie oft sie kommen. */
const SHAPES: readonly { cells: readonly Cell[]; often: number }[] = [
  { cells: [[0, 0], [1, 0]], often: 2 },
  { cells: [[-1, 0], [0, 0], [1, 0]], often: 3 },
  { cells: [[0, 0], [1, 0], [0, 1]], often: 3 },
  { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], often: 2 },
  { cells: [[-1, 0], [0, 0], [1, 0], [1, 1]], often: 2 },
  { cells: [[-1, 0], [0, 0], [1, 0], [-1, 1]], often: 2 },
  { cells: [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0]], often: 1 },
];
/** Füllungen: Apfel, Kirsche, Mohn, Topfen. */
const FILLS = ["", "#e8a23c", "#c92a48", "#5a4a78", "#fff6dc"] as const;
/** Computer je Schwierigkeit: Schritte zwischen zwei Griffen, Fehlgriffe beim Planen, ob er fallen lässt. */
const BOTS = [
  { rest: 24, noise: 5, drop: false },
  { rest: 14, noise: 2.2, drop: false },
  { rest: 7, noise: 0.5, drop: true },
] as const;

interface Piece { cells: readonly Cell[]; fill: number }
interface Tray {
  cells: number[];
  piece: Piece | null;
  next: Piece;
  x: number;
  y: number;
  fall: number;
  rest: number;
  /** Seit wann dieselbe Richtung gehalten wird. */
  dir: number;
  held: number;
  fired: boolean;
  upped: boolean;
  /** Kruste, die noch kommt. */
  due: number;
  rows: number[];
  clear: number;
  lost: boolean;
  plan: { x: number; turns: number; wait: number } | null;
}

export const turn = (cells: readonly Cell[]): Cell[] => cells.map(([x, y]) => [-y, x]);

export class Strudelsturz implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  trays: [Tray, Tray];
  private time = 0;
  private tick = 0;
  private over = 0;
  private back = new FineBackdrop();
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.trays = [this.tray(), this.tray()];
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: this.time > HOT ? t("Der Ofen glüht!", "The oven is glowing!") : t(`Blech ${this.score[0] + this.score[1] + 1}, bis ${GOAL}`, `Tray ${this.score[0] + this.score[1] + 1}, first to ${GOAL}`) };
  }

  private tray(): Tray {
    const s: Tray = { cells: Array(COLS * ROWS).fill(0), piece: null, next: this.bake(), x: 0, y: 0, fall: 0, rest: 0, dir: 0, held: 0, fired: true, upped: true, due: 0, rows: [], clear: 0, lost: false, plan: null };
    this.spawn(s);
    return s;
  }

  private bake(): Piece {
    const { random } = this.o;
    if (random() < 0.06) return { cells: [[0, 0]], fill: BOMB };
    let n = random() * SHAPES.reduce((a, b) => a + b.often, 0);
    const form = SHAPES.find((f) => (n -= f.often) < 0) ?? SHAPES[0]!;
    return { cells: form.cells, fill: 1 + Math.floor(random() * 4) };
  }

  private spawn(s: Tray): void {
    Object.assign(s, { piece: s.next, next: this.bake(), x: 3, y: 0, fall: 0, rest: 0, plan: null });
    if (!this.fits(s, s.piece!.cells, s.x, s.y)) s.lost = true;
  }

  fits(s: Tray, cells: readonly Cell[], x: number, y: number): boolean {
    return cells.every(([cx, cy]) => x + cx >= 0 && x + cx < COLS && y + cy < ROWS && (y + cy < 0 || !s.cells[(y + cy) * COLS + x + cx]));
  }

  /** Schritte je Reihe, wird immer schneller. */
  private get pace(): number {
    return Math.max(7, 44 - this.time / 170);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    if (this.over > 0) {
      if (--this.over > 0) return;
      if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
      else {
        this.trays = [this.tray(), this.tray()];
        this.time = 0;
      }
      return;
    }
    this.time++;
    if (this.time > HOT && (this.time - HOT) % HOT_EVERY === 1) {
      for (const s of this.trays) s.due++;
      this.o.sound("warn");
    }
    this.trays.forEach((s, i) => this.step(s, i as PlayerIndex, inputs[i as PlayerIndex]));
    const [a, b] = this.trays;
    if (!a.lost && !b.lost) return;
    // Laufen beide zugleich über, zählt das Blech nicht.
    if (a.lost !== b.lost) this.score[a.lost ? 1 : 0]++;
    this.over = PAUSE;
    this.trays.forEach((s, i) => s.lost && this.fx.burst(LEFT[i as PlayerIndex] + 56, 60, ["#e8a23c", "#fff6dc", "#5b3a2a"], 40, 3, 0.06));
    this.o.sound("shatter");
  }

  private step(s: Tray, i: PlayerIndex, input: PlayerInput): void {
    if (s.clear > 0) {
      if (--s.clear === 0) {
        for (const row of s.rows) {
          s.cells.splice(row * COLS, COLS);
          s.cells.unshift(...Array(COLS).fill(0));
        }
        s.rows = [];
        this.spawn(s);
      }
      return;
    }
    const p = s.piece;
    if (!p) return;
    const dir = input.x > 0.5 ? 1 : input.x < -0.5 ? -1 : 0;
    s.held = dir === s.dir ? s.held + 1 : 0;
    s.dir = dir;
    if (dir && (s.held === 0 || (s.held > 11 && s.held % 3 === 0)) && this.fits(s, p.cells, s.x + dir, s.y)) {
      s.x += dir;
      this.o.sound("tick");
    }
    if (input.fire && !s.fired) this.rotate(s, p);
    s.fired = input.fire;
    const up = input.y < -0.7;
    const drop = up && !s.upped;
    s.upped = up;
    if (drop) {
      while (this.fits(s, s.piece!.cells, s.x, s.y + 1)) s.y++;
      return this.land(s, i);
    }
    if (this.fits(s, s.piece!.cells, s.x, s.y + 1)) {
      s.rest = 0;
      s.fall += input.y > 0.5 ? Math.max(1, this.pace / 3) : 1;
      if (s.fall >= this.pace) {
        s.fall = 0;
        s.y++;
      }
    } else if (++s.rest > (input.y > 0.5 ? 6 : 26)) this.land(s, i);
  }

  private rotate(s: Tray, p: Piece): void {
    const cells = turn(p.cells);
    // Am Rand rückt das Stück zur Seite, am Boden eine Reihe hoch.
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0]] as const)
      if (this.fits(s, cells, s.x + dx, s.y + dy)) {
        s.x += dx;
        s.y += dy;
        s.piece = { ...p, cells };
        this.o.sound("turn");
        return;
      }
  }

  private land(s: Tray, i: PlayerIndex): void {
    const { cells, fill } = s.piece!;
    s.piece = null;
    const px = (x: number) => LEFT[i] + (x + 0.5) * CELL;
    const py = (y: number) => TOP + (y + 0.5) * CELL;
    if (fill === BOMB) {
      for (let y = s.y - 1; y <= s.y + 1; y++) for (let x = s.x - 1; x <= s.x + 1; x++) if (x >= 0 && x < COLS && y >= 0 && y < ROWS) s.cells[y * COLS + x] = 0;
      this.fx.burst(px(s.x), py(s.y), ["#ff9f1c", "#ffe27a", "#fff6dc"], 40, 3);
      this.o.sound("boom");
    } else {
      for (const [x, y] of cells) {
        if (s.y + y >= 0) s.cells[(s.y + y) * COLS + s.x + x] = fill;
        else s.lost = true;
      }
      for (const [x, y] of cells) this.fx.puff(px(s.x + x), py(s.y + y) + 7, "#fff6dc", 2, (x - 0.5) * 0.4, 0.1, 14);
      this.o.sound("plop");
    }
    s.rows = Array.from({ length: ROWS }, (_, y) => y).filter((y) => s.cells.slice(y * COLS, (y + 1) * COLS).every(Boolean));
    if (s.rows.length) {
      const pure = s.rows.filter((y) => [1, 2, 3, 4].some((f) => s.cells.slice(y * COLS, (y + 1) * COLS).filter((c) => c === f).length >= PURE)).length;
      this.send(s, this.trays[1 - i]!, s.rows.length + pure);
      if (pure) this.fx.points(px(3.5), py(s.rows[0]!) - 6, s.rows.length + pure);
      for (const y of s.rows) for (let x = 0; x < COLS; x++) this.fx.burst(px(x), py(y), ["#ffe27a", "#fff6dc", "#e8a23c"], 4, 1.8);
      s.clear = CLEAR;
      this.o.sound(s.rows.length > 1 || pure ? "level" : "pick");
      return;
    }
    if (s.due) {
      this.crust(s);
      this.o.sound("crunch");
    }
    if (!s.lost) this.spawn(s);
  }

  /** Eigene Reihen löschen zuerst die Kruste, die schon zu einem selbst unterwegs ist. */
  private send(from: Tray, to: Tray, n: number): void {
    const own = Math.min(from.due, n);
    from.due -= own;
    to.due = Math.min(8, to.due + n - own);
  }

  private crust(s: Tray): void {
    const n = Math.min(3, s.due);
    s.due -= n;
    const gap = Math.floor(this.o.random() * COLS);
    for (let k = 0; k < n; k++) {
      if (s.cells.slice(0, COLS).some(Boolean)) s.lost = true;
      s.cells.splice(0, COLS);
      s.cells.push(...Array.from({ length: COLS }, (_, x) => (x === gap ? 0 : CRUST)));
    }
  }

  bot(player: PlayerIndex): PlayerInput {
    const s = this.trays[player];
    const level = BOTS[this.o.skill];
    const still = { x: 0, y: 0, fire: false, analog: true };
    if (!s.piece || this.over) return still;
    s.plan ??= this.think(s, s.piece, level.noise);
    if (s.plan.wait-- > 0) return still;
    s.plan.wait = level.rest;
    if (s.plan.turns > 0) {
      s.plan.turns--;
      return { ...still, fire: true };
    }
    if (s.x !== s.plan.x) {
      const before = s.x;
      const dir = Math.sign(s.plan.x - before);
      // Steckt das Stück fest, bleibt es, wo es ist.
      if (!this.fits(s, s.piece.cells, before + dir, s.y)) s.plan.x = before;
      return { ...still, x: dir };
    }
    s.plan.wait = 0;
    return { ...still, y: level.drop ? -1 : this.time > 600 || this.o.skill ? 1 : 0 };
  }

  private think(s: Tray, p: Piece, noise: number): { x: number; turns: number; wait: number } {
    let best = { x: s.x, turns: 0, value: -Infinity };
    let cells = p.cells;
    for (let turns = 0; turns < 4; turns++) {
      for (let x = 0; x < COLS; x++) {
        if (!this.fits(s, cells, x, 1) && !this.fits(s, cells, x, 0)) continue;
        let y = this.fits(s, cells, x, 0) ? 0 : 1;
        while (this.fits(s, cells, x, y + 1)) y++;
        const after = [...s.cells];
        for (const [cx, cy] of cells) if (y + cy >= 0) after[(y + cy) * COLS + x + cx] = 1;
        const value = (p.fill === BOMB ? y : rate(after)) + (this.o.random() - 0.5) * noise;
        if (value > best.value) best = { x, turns, value };
      }
      cells = turn(cells);
    }
    return { x: best.x, turns: best.turns, wait: BOTS[this.o.skill].rest };
  }

  /** Der Sieger beißt in den Strudel, der andere steht im Qualm. */
  ending(g: G, time: number): void {
    const winner = this.score[0] >= this.score[1] ? 0 : 1;
    this.back.draw(g, "ende", paintKitchen);
    rect(g, "#6b3f2a", 0, 186, W, 54);
    rect(g, "#8f5a3a", 0, 186, W, 5);
    const side = winner ? 1 : -1;
    drawCook(g, W / 2 + side * 62, 218 - hop(time, 12), 2.6, winner, true, time);
    drawCook(g, W / 2 - side * 96, 220, 1.9, (1 - winner) as PlayerIndex, false, time);
    smoke(g, W / 2 - side * 62, 190, time, "#6a5a60");
    for (let k = 0; k < 5; k++) drawCell(g, W / 2 - 42 + k * 15 + side * 2, 192 - (k % 2), 1 + (k % 4), 1.15);
  }

  draw(g: G): void {
    this.back.draw(g, "spiel", (b) => {
      paintKitchen(b);
      for (const i of [0, 1] as const) paintTray(b, LEFT[i], i);
    });
    this.trays.forEach((s, i) => this.drawTray(g, s, i as PlayerIndex));
    for (const i of [0, 1] as const) {
      const s = this.trays[i];
      const x = W / 2 + (i ? 17 : -17);
      pill(g, "#fff6dc", x - 15, 30, 30, 36, 5);
      pill(g, TEAM[i], x - 15, 30, 30, 6, [5, 5, 0, 0]);
      const c = s.next.cells;
      const mx = (Math.min(...c.map(([a]) => a)) + Math.max(...c.map(([a]) => a))) / 2;
      const my = (Math.min(...c.map(([, b]) => b)) + Math.max(...c.map(([, b]) => b))) / 2;
      for (const [cx, cy] of c) drawCell(g, x + (cx - mx) * 9 - 4.5, 51 + (cy - my) * 9 - 4.5, s.next.fill, 9 / CELL);
      drawNumber(g, this.score[i], x + 0.7, 81.7, 3, "#2a1420");
      drawNumber(g, this.score[i], x, 81, 3, TEAM[i]);
      drawCook(g, x, 222, 0.82, i, !s.lost, this.tick + i * 30);
    }
    this.fx.draw(g);
  }

  private drawTray(g: G, s: Tray, i: PlayerIndex): void {
    const x0 = LEFT[i];
    at(g, x0, TOP, () => {
      const shake = s.lost ? Math.sin(this.tick * 1.3) * 1.5 : 0;
      for (let y = 0; y < ROWS; y++) {
        const gone = s.rows.includes(y);
        for (let x = 0; x < COLS; x++) {
          const c = s.cells[y * COLS + x]!;
          if (!c) continue;
          if (gone) g.globalAlpha = s.clear / CLEAR;
          drawCell(g, x * CELL + shake, y * CELL, s.lost ? CRUST : c);
          g.globalAlpha = 1;
        }
        if (gone) {
          g.globalAlpha = 0.5 * (s.clear / CLEAR);
          rect(g, "#ffffff", 0, y * CELL, COLS * CELL, CELL);
          g.globalAlpha = 1;
        }
      }
      if (!s.piece || s.lost) return;
      let low = s.y;
      while (this.fits(s, s.piece.cells, s.x, low + 1)) low++;
      // Umriss zeigt, wo das Stück landet.
      g.strokeStyle = TEAM[i];
      g.lineWidth = 1;
      g.globalAlpha = 0.55;
      for (const [cx, cy] of s.piece.cells) {
        g.beginPath();
        g.roundRect((s.x + cx) * CELL + 1.5, (low + cy) * CELL + 1.5, CELL - 3, CELL - 3, 3.5);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.save();
      g.beginPath();
      g.rect(0, 0, COLS * CELL, ROWS * CELL);
      g.clip();
      const sink = this.fits(s, s.piece.cells, s.x, s.y + 1) ? Math.min(1, s.fall / this.pace) * CELL : 0;
      for (const [cx, cy] of s.piece.cells) drawCell(g, (s.x + cx) * CELL, (s.y + cy) * CELL + sink, s.piece.fill);
      g.restore();
    });
    // Glut am Rand: So viel Kruste ist unterwegs.
    const edge = i ? x0 - 6 : x0 + COLS * CELL + 2;
    for (let k = 0; k < s.due; k++) pill(g, (this.tick + k * 5) % 30 < 15 ? "#ff7a2c" : "#d4301c", edge, TOP + ROWS * CELL - (k + 1) * 10, 4, 8, 2);
  }
}

/** Je höher, löchriger und holpriger das Blech, desto schlechter. */
function rate(cells: readonly number[]): number {
  let rows = 0;
  for (let y = 0; y < ROWS; y++) if (cells.slice(y * COLS, (y + 1) * COLS).every(Boolean)) rows++;
  let holes = 0;
  const heights = Array.from({ length: COLS }, (_, x) => {
    let top = 0;
    for (let y = 0; y < ROWS; y++) {
      if (cells[y * COLS + x]) top ||= ROWS - y;
      else if (top) holes++;
    }
    return top;
  });
  const bumps = heights.slice(1).reduce((a, h, k) => a + Math.abs(h - heights[k]!), 0);
  return rows * 2.4 - holes * 2.1 - heights.reduce((a, b) => a + b, 0) * 0.42 - bumps * 0.35 - Math.max(...heights) * 0.3;
}

/** Ein Stück Strudel, 14 × 14: goldener Blätterteig, in der Mitte die Füllung. */
function drawCell(g: G, x: number, y: number, fill: number, size = 1): void {
  pose(g, x, y, { size }, () => {
    if (fill === BOMB) {
      disc(g, "#b8541c", 7, 7.6, 6.2);
      disc(g, "#ff9f2c", 7, 7, 5.9);
      disc(g, "#ffd07a", 5.2, 5, 2);
      line(g, "#4a7a2c", 1.4, [7, 2], [8.5, -1]);
      disc(g, "#ffe27a", 9, -1.5, 1.6);
      return;
    }
    const burnt = fill === CRUST;
    pill(g, burnt ? "#2e1c1c" : "#a85f24", 0.4, 0.4, 13.2, 13.2, 3.6);
    pill(g, burnt ? "#54383a" : "#e9ae55", 0.9, 0.7, 12.2, 11.6, 3.2);
    pill(g, burnt ? "#6a4a48" : "#f8d48a", 1.8, 1.2, 10.4, 3, 1.5);
    if (burnt) {
      line(g, "#2e1c1c", 0.9, [3, 9], [6, 6.5], [8, 9.5], [11, 7]);
      return;
    }
    disc(g, "#a85f24", 7, 7.4, 4.3, 3.9);
    disc(g, FILLS[fill]!, 7, 7.2, 3.7, 3.3);
    // Jede Füllung hat auch ein eigenes Muster.
    if (fill === 1) line(g, "#fff0b0", 1, [5, 7.8], [6.4, 6], [8, 7.8], [9, 6.4]);
    if (fill === 2) for (const [cx, cy] of [[5.6, 6.6], [8.4, 6.8], [7, 8.8]] as const) disc(g, "#ff8a98", cx, cy, 0.9);
    if (fill === 3) for (let k = 0; k < 6; k++) disc(g, "#1e1630", 5 + (k % 3) * 2, 6 + Math.floor(k / 3) * 2.4, 0.6);
    if (fill === 4) line(g, "#d8a860", 1, [5, 6.2], [9, 6.2]), line(g, "#d8a860", 1, [5.4, 8.4], [8.6, 8.4]);
  });
}

function paintKitchen(g: G): void {
  g.fillStyle = fade(g, 0, 0, 0, H, "#4f8a8c", "#2f5f68");
  g.fillRect(0, 0, W, H);
  // Kacheln
  for (let y = 0; y < H; y += 16) for (let x = (y / 16) % 2 ? -10 : 0; x < W; x += 20) {
    g.globalAlpha = (x * 3 + y * 5) % 7 < 2 ? 0.16 : 0.07;
    pill(g, "#ffffff", x + 0.7, y + 0.7, 18.6, 14.6, 1.5);
  }
  g.globalAlpha = 1;
  // Bord mit Töpfen
  rect(g, "#6b3f2a", 0, 224, W, 16);
  rect(g, "#a06a40", 0, 224, W, 2.5);
  for (const [x, c] of [[146, "#d4301c"], [160, "#e8a23c"], [174, "#2350b8"]] as const) {
    pill(g, INK, x - 5.6, 108, 11.2, 14, 2.5);
    pill(g, c, x - 5, 108.6, 10, 12.8, 2);
    pill(g, "#fff6dc", x - 6, 106, 12, 4, 1.6);
    pill(g, "#fff6dc", x - 3.5, 113, 7, 5, 1);
  }
  rect(g, "#6b3f2a", 138, 122, 44, 3);
}

function paintTray(g: G, x: number, i: PlayerIndex): void {
  const w = COLS * CELL;
  const h = ROWS * CELL;
  g.globalAlpha = 0.3;
  pill(g, "#10202a", x - 5, TOP - 2, w + 14, h + 12, 6);
  g.globalAlpha = 1;
  pill(g, TEAM[i], x - 6, TOP - 6, w + 12, h + 12, 6);
  pill(g, fade(g, 0, TOP, 0, TOP + h, "#9aa4b4", "#5c6678"), x - 4, TOP - 4, w + 8, h + 8, 5);
  g.fillStyle = fade(g, x, 0, x + w, 0, "#2b2f3e", "#3a4054", "#2b2f3e");
  g.fillRect(x, TOP, w, h);
  for (let y = 0; y < ROWS; y++) for (let c = 0; c < COLS; c++) {
    g.globalAlpha = (c + y) % 2 ? 0.05 : 0.11;
    rect(g, "#ffffff", x + c * CELL, TOP + y * CELL, CELL, CELL);
  }
  g.globalAlpha = 1;
}

/** Konditor mit hoher Mütze, Füße bei y. */
function drawCook(g: G, x: number, y: number, size: number, i: PlayerIndex, glad: boolean, time: number): void {
  pose(g, x, y, { size, flip: i === 1 }, () => {
    const wave = glad ? Math.sin(time / 9) * 2 : 0;
    shape(g, "#2b2233", "M-8 -2h7v3h-8zM1 -2h7l1 3h-8z");
    shape(g, "#3b4a78", "M-7 -12h14v11h-6l-1 -6l-1 6h-6z", INK);
    shape(g, TEAM[i], "M-9 -28q9 -5 18 0l1 17h-20z", INK);
    shape(g, "#fff6dc", "M-5 -25h10l1.5 16h-13z", "#cdb894", 0.6);
    line(g, INK, 5.4, [9, -25], [14, -29 - wave]);
    line(g, TEAM[i], 4, [9, -25], [14, -29 - wave]);
    disc(g, "#f0b98a", 15, -31 - wave, 2.6);
    line(g, INK, 5.4, [-9, -25], [-12, -17]);
    line(g, TEAM[i], 4, [-9, -25], [-12, -17]);
    disc(g, INK, 0, -35, 8.4);
    disc(g, "#f0b98a", 0, -35, 7.6);
    shape(g, "#fffdf0", "M-7 -39q-5 -9 2 -10q5 -6 10 0q7 1 2 10z", INK);
    for (const ex of [-2.8, 2.8]) disc(g, INK, ex, -35.4, 0.9, glad ? 1.2 : 0.6);
    disc(g, "#e08a70", 0, -33, 1.5);
    line(g, "#5b3a2a", 1.8, [-3.6, -31], [0, -31.8], [3.6, -31]);
    if (!glad) line(g, INK, 0.9, [-4.4, -38], [-1.6, -37]), line(g, INK, 0.9, [4.4, -38], [1.6, -37]);
  });
}
