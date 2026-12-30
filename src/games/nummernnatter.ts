import { t } from "../i18n";
import { duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { Particles, rect, TEAM } from "../gfx";

const CELL = 12;
export const COLS = 25;
export const ROWS = 17;
const OX = (W - COLS * CELL) / 2;
const OY = (H - ROWS * CELL) / 2;
/** Zu zweit: so viele Leben hat jede Natter; jede verlorene Runde kostet eins. */
export const LIVES = 5;
/** Je Schwierigkeit: Bilder pro Schritt am Anfang, und ob der Rand tödlich ist oder auf die andere Seite führt. */
const LEVELS = [
  { delay: 11, walls: false },
  { delay: 9, walls: true },
  { delay: 7, walls: true },
] as const;
const FREEZE = 70;

const LCD = "#b7c884";
const LCD_DARK = "#a9ba76";
const INK = "#28331c";
const DIGITS = ["", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
interface Cell { x: number; y: number }
interface Snake { body: Cell[]; dir: Dir; turns: Dir[]; grow: number; dead: boolean }

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

export class Nummernnatter implements Game {
  result: GameResult | null = null;
  /** Summe der gefressenen Nummern. */
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number] = [LIVES, LIVES];
  snakes: Snake[] = [];
  /** Die nächste Nummer, 1 bis 9 der Reihe nach. */
  number = 1;
  target: Cell = { x: 0, y: 0 };
  private lap = 0;
  private clock = 0;
  private freeze = 0;
  private plans: Dir[] = [[1, 0], [-1, 0]];
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.startRound();
  }

  get hud(): Hud {
    const two = this.o.players === 2;
    return { scores: [this.score[0], two ? this.score[1] : null], lives: two ? this.lives : null, middle: `${t("Nummer", "Number")} ${this.number}` };
  }

  private startRound(): void {
    const snake = (x: number, y: number, dir: Dir): Snake => ({ body: [0, 1, 2, 3].map((i) => ({ x: x - dir[0] * i, y })), dir, turns: [], grow: 0, dead: false });
    this.snakes = [snake(6, 11, [1, 0])];
    if (this.o.players === 2) this.snakes.push(snake(COLS - 7, ROWS - 12, [-1, 0]));
    this.plans = [[1, 0], [-1, 0]];
    this.number = 1;
    this.lap = 0;
    this.clock = 0;
    // Die erste Nummer liegt in der Mitte, für beide gleich weit weg.
    this.target = { x: (COLS - 1) / 2, y: (ROWS - 1) / 2 };
  }

  private taken(c: Cell): boolean {
    return this.snakes.some((s) => s.body.some((b) => same(b, c)));
  }

  /** Nachbarfeld; null heißt: in die Wand. */
  private ahead(c: Cell, d: Dir): Cell | null {
    const n = { x: c.x + d[0], y: c.y + d[1] };
    if (n.x >= 0 && n.x < COLS && n.y >= 0 && n.y < ROWS) return n;
    return LEVELS[this.o.skill].walls ? null : { x: (n.x + COLS) % COLS, y: (n.y + ROWS) % ROWS };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    if (this.result) return;
    if (this.freeze > 0) {
      if (--this.freeze === 0) this.afterCrash();
      return;
    }
    this.snakes.forEach((s, i) => this.steer(s, inputs[i as PlayerIndex]));
    if (++this.clock < Math.max(4, LEVELS[this.o.skill].delay - this.lap)) return;
    this.clock = 0;
    this.move();
  }

  /** Merkt sich bis zu zwei Abbiegungen, damit schnelle Haken nicht verloren gehen. */
  private steer(s: Snake, input: PlayerInput): void {
    const last = s.turns.at(-1) ?? s.dir;
    const x = Math.abs(input.x) > 0.35 ? Math.sign(input.x) : 0;
    const y = Math.abs(input.y) > 0.35 ? Math.sign(input.y) : 0;
    // Nur quer zur Laufrichtung kann man abbiegen; bei schrägem Stick zählt die stärkere Achse.
    const across = last[0] ? y : x;
    if (!across || s.turns.length >= 2) return;
    if (input.analog && (last[0] ? Math.abs(input.x) > Math.abs(input.y) : Math.abs(input.y) > Math.abs(input.x))) return;
    s.turns.push(last[0] ? [0, across] : [across, 0]);
    this.o.sound("turn");
  }

  private move(): void {
    const heads = this.snakes.map((s) => {
      s.dir = s.turns.shift() ?? s.dir;
      return this.ahead(s.body[0]!, s.dir);
    });
    // Erst alle Schwanzenden nachziehen, dann prüfen: ins eben frei gewordene Feld darf man hinein.
    for (const s of this.snakes) {
      if (s.grow > 0) s.grow--;
      else s.body.pop();
    }
    this.snakes.forEach((s, i) => {
      const head = heads[i];
      s.dead = !head || this.taken(head) || heads.some((h, j) => j !== i && !!h && same(h, head));
    });
    this.snakes.forEach((s, i) => {
      const head = heads[i];
      if (head && !s.dead) s.body.unshift(head);
    });
    if (this.snakes.some((s) => s.dead)) {
      this.freeze = FREEZE;
      this.snakes.forEach((s, i) => {
        if (s.dead) this.fx.burst(OX + (s.body[0]!.x + 0.5) * CELL, OY + (s.body[0]!.y + 0.5) * CELL, [this.color(i), "#fffdf0"], 18, 2);
      });
      this.o.sound("boom");
      return;
    }
    const eater = this.snakes.findIndex((s) => same(s.body[0]!, this.target));
    if (eater >= 0) this.eat(eater as PlayerIndex);
  }

  private eat(i: PlayerIndex): void {
    this.snakes[i]!.grow += this.number;
    this.score[i] += this.number;
    this.o.sound("pick");
    if (++this.number > 9) {
      this.number = 1;
      this.lap++;
    }
    const free: Cell[] = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!this.taken({ x, y })) free.push({ x, y });
    const next = free[Math.floor(this.o.random() * free.length)];
    if (next) this.target = next;
    else this.end(t("Alles voll!", "Board full!"), "win");
  }

  private afterCrash(): void {
    if (this.o.players === 1) return this.end(t("Verknotet!", "Tangled up!"), "lose");
    // Stoßen beide zugleich an, zählt die Runde für niemanden.
    const [a, b] = this.snakes;
    if (a!.dead !== b!.dead) this.lives[a!.dead ? 0 : 1]--;
    if (Math.min(...this.lives) <= 0) {
      this.result = this.duel();
      this.o.sound("win");
    } else this.startRound();
  }

  /** Es siegt, wer länger überlebt; die Punkte stehen dabei. */
  private duel(): GameResult {
    const result = duelResult([LIVES - this.lives[1], LIVES - this.lives[0]], 2);
    const [a, b] = this.score;
    return { ...result, text: t(`${result.text} Runden, ${a} zu ${b} Punkte`, `${result.text} rounds, ${a} to ${b} points`) };
  }

  private end(title: string, sound: "win" | "lose"): void {
    this.o.sound(sound);
    if (this.o.players === 2) this.result = this.duel();
    else this.result = { title, text: `${this.score[0]} ${this.score[0] === 1 ? t("Punkt", "point") : t("Punkte", "points")}`, record: this.score[0] };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.snakes[player];
    if (!me) return { x: 0, y: 0, fire: false, analog: true };
    if (this.clock === 0) this.plans[player] = this.plan(me);
    const [x, y] = this.plans[player]!;
    return { x, y, fire: false, analog: true };
  }

  /** Kürzester freier Weg zur Nummer; ohne Weg dorthin, wo am meisten Platz ist. */
  private plan(me: Snake): Dir {
    const id = (c: Cell) => c.y * COLS + c.x;
    const blocked = new Set(this.snakes.flatMap((s) => s.body.map(id)));
    const rivals = this.snakes.filter((s) => s !== me).map((s) => s.body[0]!);
    const flood = (start: Cell): { size: number; found: number } => {
      const seen = new Set([id(start)]);
      const queue = [{ c: start, n: 0 }];
      let found = Infinity;
      for (const { c, n } of queue) {
        if (same(c, this.target)) found = Math.min(found, n);
        for (const d of DIRS) {
          const next = this.ahead(c, d);
          if (!next || seen.has(id(next)) || blocked.has(id(next))) continue;
          seen.add(id(next));
          queue.push({ c: next, n: n + 1 });
        }
      }
      return { size: seen.size, found };
    };
    let best: { d: Dir; cost: number } | null = null;
    for (const d of DIRS) {
      const next = this.ahead(me.body[0]!, d);
      if (!next || blocked.has(id(next))) continue;
      const { size, found } = flood(next);
      // Felder direkt vor dem Kopf der anderen meiden; etwas Zufall, damit zwei Computer sich nicht spiegeln.
      const risk = rivals.some((r) => Math.abs(r.x - next.x) + Math.abs(r.y - next.y) <= 1) ? 40 : 0;
      const cost = (size > me.body.length && found < Infinity ? found : 10000 - size) + risk + this.o.random() * 2.5;
      if (!best || cost < best.cost) best = { d, cost };
    }
    return best?.d ?? me.dir;
  }

  private color(i: number): string {
    return this.o.players === 2 ? TEAM[i as PlayerIndex] : INK;
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, LCD, 0, 0, W, H);
    for (let y = 0; y < ROWS; y++) for (let x = y % 2; x < COLS; x += 2) rect(g, LCD_DARK, OX + x * CELL, OY + y * CELL, CELL, CELL);
    const w = COLS * CELL;
    const h = ROWS * CELL;
    // Geschlossener Rahmen: Wand. Gestrichelt: hier geht es auf der anderen Seite weiter.
    const dash = LEVELS[this.o.skill].walls ? CELL : CELL / 2;
    for (let x = 0; x < w; x += CELL) for (const y of [OY - 4, OY + h + 1]) rect(g, INK, OX + x, y, dash, 3);
    for (let y = 0; y < h; y += CELL) for (const x of [OX - 4, OX + w + 1]) rect(g, INK, x, OY + y, 3, dash);

    const tx = OX + this.target.x * CELL;
    const ty = OY + this.target.y * CELL;
    rect(g, "#fffdf0", tx - 1, ty - 1, CELL + 2, CELL + 2);
    [...DIGITS[this.number]!].forEach((on, i) => {
      if (on === "1") rect(g, INK, tx + 3 + (i % 3) * 2, ty + 1 + Math.floor(i / 3) * 2, 2, 2);
    });

    this.snakes.forEach((s, i) => {
      if (s.dead && this.freeze % 16 > 8) return;
      const color = this.color(i);
      s.body.forEach((c, n) => {
        const x = OX + c.x * CELL;
        const y = OY + c.y * CELL;
        rect(g, color, x + 1, y + 1, CELL - 2, CELL - 2);
        const next = s.body[n + 1];
        // Glieder verbinden, außer über den Bildrand hinweg.
        if (next && Math.abs(next.x - c.x) + Math.abs(next.y - c.y) === 1) rect(g, color, x + 1 + (next.x - c.x) * 2, y + 1 + (next.y - c.y) * 2, CELL - 2, CELL - 2);
        if (n % 2) rect(g, LCD, x + 5, y + 5, 2, 2);
      });
      const head = s.body[0]!;
      const cx = OX + (head.x + 0.5) * CELL + s.dir[0] * 2;
      const cy = OY + (head.y + 0.5) * CELL + s.dir[1] * 2;
      for (const side of [-3, 3]) rect(g, "#fffdf0", cx - 1 + s.dir[1] * side, cy - 1 + s.dir[0] * side, 2, 2);
    });
    this.fx.draw(g);
  }
}
