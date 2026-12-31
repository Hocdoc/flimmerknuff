import { t } from "../i18n";
import { duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { grow } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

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

/** So lange kündigen sich die Mauern des nächsten Felds an, und so nah am Kopf wachsen sie nicht. */
const COMING = 200;
const ROOM = 5;

/** Farben eines Felds: Grund, Karo, Tinte, Mauer mit Licht und Schatten. */
interface Look { lcd: string; check: string; ink: string; wall: readonly [string, string, string] }
/**
 * Ein Feld: obere Hälfte und Mittelzeile, unten steht dasselbe um 180 Grad gedreht. So ist es für beide gleich.
 * # Mauer, O und Q Tunnel; das andere Ende liegt gegenüber.
 */
interface Board { rows: readonly string[]; look: Look }
export const BOARDS: readonly Board[] = [
  // Freies Feld
  { rows: [], look: { lcd: "#b7c884", check: "#a9ba76", ink: "#28331c", wall: ["#6f7a4a", "#8d9862", "#4b542f"] } },
  // Säulen
  { rows: ["", "", "", ".....##...........##.....", ".....##...........##....."], look: { lcd: "#e2c680", check: "#d6b870", ink: "#3a2a14", wall: ["#a0683a", "#c48a54", "#6b4020"] } },
  // Balken
  { rows: ["", "", "", ".....###############.....", "", "", "", "", "....#...............#...."], look: { lcd: "#a9d2c0", check: "#9ac5b2", ink: "#17362e", wall: ["#4a8272", "#6ea896", "#2d5a4e"] } },
  // Zwei Tunnel
  { rows: ["", "............#............", "............#.......Q....", "...O........#............", "............#............"], look: { lcd: "#e6bcb2", check: "#daaca2", ink: "#40201e", wall: ["#a45a56", "#c87e76", "#743834"] } },
  // Windmühle
  { rows: ["", "", "........#.....#######....", "........#................", "........#................", "........#................", "........#................"], look: { lcd: "#acc8e0", check: "#9dbbd6", ink: "#182c44", wall: ["#5878a0", "#7c9cc2", "#385474"] } },
  // Vier Zimmer
  { rows: ["............#............", "............#............", "..O.........#.........Q..", "............#............", "", "", "", "", "..#######.......#######.."], look: { lcd: "#c9bae0", check: "#bcacd6", ink: "#2c2044", wall: ["#7a62a4", "#9c86c4", "#543f7a"] } },
  // Treppen
  { rows: ["", "", ".....##.........##.......", "......##.........##......", ".......##.........##.....", "........##...............", ".........##.............."], look: { lcd: "#dfd3ac", check: "#d2c59a", ink: "#38301a", wall: ["#8f8456", "#b0a676", "#625a36"] } },
  // Schneckenhaus
  { rows: ["", "", "....########.............", "....#..............###...", "....#....................", "....#..Q.................", "....#....................", "....#...................."], look: { lcd: "#efc096", check: "#e4b286", ink: "#44220e", wall: ["#b4683a", "#d68c5a", "#7c4220"] } },
];

/** Extras: Schere halbiert, Schnecke bremst, Apfel gibt Punkte (und dem anderen Speck), Geist geht durch Nattern hindurch. */
export const EXTRAS = ["schere", "schnecke", "apfel", "geist"] as const;
export type Extra = (typeof EXTRAS)[number];
const EXTRA_SPRITES: Record<Extra, Sprite> = {
  schere: new Sprite(["k.......k", "kk.....kk", ".kk...kk.", "..kk.kk..", "...kkk...", "..rrkrr..", ".r..r..r.", ".r..r..r.", "..rr.rr.."], { k: "#5a6470", r: "#d4301c" }),
  schnecke: new Sprite([".........", "..bbb..k.", ".bdddb.k.", ".bdbdb.gg", ".bdbbb.gg", ".bdddd.gg", "..bbb.ggg", "ggggggggg", ".gggggggg"], { b: "#c4682a", d: "#f0b070", g: "#7a9a4a", k: "#28331c" }),
  apfel: new Sprite(["....k.gg.", "....kgg..", ".rrr.rrr.", "rrwrrrrrr", "rwrrrrrrr", "rrrrrrrrr", "rrrrrrrrd", ".rrrrrdd.", "..rr.rd.."], { r: "#e2371f", w: "#ffd0c0", d: "#a01c10", g: "#4f9440", k: "#5a3015" }),
  geist: new Sprite(["..wwwww..", ".wwwwwww.", "wwkkwkkww", "wwkkwkkww", "wwwwwwwww", "wwwwkwwww", "wwwwwwwww", "wwwwwwwww", "w.ww.ww.w"], { w: "#fffdf0", k: "#3a3060" }),
};
const SLOW = 480;
const GHOST = 420;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
interface Cell { x: number; y: number }
interface Snake { body: Cell[]; dir: Dir; turns: Dir[]; grow: number; dead: boolean; ghost: number; /** Dicke Stellen: so weit ist das Gefressene schon gerutscht. */ lumps: number[] }

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const id = (c: Cell) => c.y * COLS + c.x;
const turned = (c: Cell): Cell => ({ x: COLS - 1 - c.x, y: ROWS - 1 - c.y });

/** Mauern und Tunnel eines Felds; jeder Tunnel kennt sein anderes Ende. */
export function layout(n: number): { walls: Cell[]; tunnels: [Cell, Cell][] } {
  const walls = new Map<number, Cell>();
  const tunnels: [Cell, Cell][] = [];
  BOARDS[n]!.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = { x, y };
      if (ch === "#") for (const w of [c, turned(c)]) walls.set(id(w), w);
      else if (ch !== ".") tunnels.push([c, turned(c)]);
    }),
  );
  return { walls: [...walls.values()], tunnels };
}

export class Nummernnatter implements Game {
  result: GameResult | null = null;
  /** Summe der gefressenen Nummern. */
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number] = [LIVES, LIVES];
  snakes: Snake[] = [];
  /** Die nächste Nummer, 1 bis 9 der Reihe nach. */
  number = 1;
  target: Cell = { x: 0, y: 0 };
  /** Welches der Felder gerade dran ist: allein nach jeder 9 das nächste, zu zweit auch nach jeder Runde. */
  board = -1;
  walls = new Set<number>();
  tunnels: [Cell, Cell][] = [];
  /** Angekündigte Mauern, noch harmlos. */
  coming: Cell[] = [];
  private comingIn = 0;
  private nextTunnels: [Cell, Cell][] = [];
  extra: (Cell & { kind: Extra; timer: number }) | null = null;
  private extraIn = 0;
  /** So lange kriechen alle langsamer. */
  slow = 0;
  private lap = 0;
  private clock = 0;
  private freeze = 0;
  private plans: Dir[] = [[1, 0], [-1, 0]];
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    const { start = 1 } = o;
    this.board = start - 2;
    this.startRound();
    this.lap = start - 1;
    if (start > 1) this.extraIn = 420;
  }

  /** Allein zählt jede Runde von 1 bis 9 als Level. */
  get reached(): number {
    return this.o.players === 1 ? this.lap + 1 : 1;
  }

  get hud(): Hud {
    const two = this.o.players === 2;
    return { scores: [this.score[0], two ? this.score[1] : null], lives: two ? this.lives : null, middle: `${t("Nummer", "Number")} ${this.number}` };
  }

  private startRound(): void {
    const snake = (x: number, y: number, dir: Dir): Snake => ({ body: [0, 1, 2, 3].map((i) => ({ x: x - dir[0] * i, y })), dir, turns: [], grow: 0, dead: false, ghost: 0, lumps: [] });
    this.snakes = [snake(6, 11, [1, 0])];
    if (this.o.players === 2) this.snakes.push(snake(COLS - 7, ROWS - 12, [-1, 0]));
    this.plans = [[1, 0], [-1, 0]];
    this.number = 1;
    this.lap = 0;
    this.clock = 0;
    this.slow = 0;
    this.extra = null;
    this.extraIn = this.o.players === 2 ? 300 : Infinity;
    this.nextBoard();
    for (const c of this.coming) this.walls.add(id(c));
    this.coming = [];
    this.tunnels = this.nextTunnels;
    // Die erste Nummer liegt in der Mitte, für beide gleich weit weg.
    this.target = { x: (COLS - 1) / 2, y: (ROWS - 1) / 2 };
  }

  /** Alte Mauern verschwinden, die neuen kündigen sich an. */
  private nextBoard(): void {
    this.board = (this.board + 1) % BOARDS.length;
    const { walls, tunnels } = layout(this.board);
    this.walls = new Set();
    this.tunnels = [];
    this.coming = walls;
    this.nextTunnels = tunnels;
    this.comingIn = COMING;
  }

  /** Mauern wachsen nur, wo gerade niemand liegt und kein Kopf in der Nähe ist. */
  private raise(): void {
    if (this.comingIn > 0) {
      this.comingIn--;
      return;
    }
    const clear = (c: Cell) => !this.taken(c) && this.snakes.every((s) => Math.abs(s.body[0]!.x - c.x) + Math.abs(s.body[0]!.y - c.y) > ROOM);
    const before = this.coming.length;
    this.coming = this.coming.filter((c) => {
      if (!clear(c)) return true;
      this.walls.add(id(c));
      this.fx.burst(OX + (c.x + 0.5) * CELL, OY + (c.y + 0.5) * CELL, [this.look.wall[1], this.look.wall[0]], 4, 1);
      return false;
    });
    this.nextTunnels = this.nextTunnels.filter((p) => {
      if (!p.every(clear)) return true;
      this.tunnels.push(p);
      return false;
    });
    if (this.coming.length < before) this.o.sound("tick");
  }

  private get look(): Look {
    return BOARDS[this.board]!.look;
  }

  /** Mauer, Tunnel oder beides demnächst: hier liegt nichts zu fressen. */
  private built(c: Cell): boolean {
    return this.walls.has(id(c)) || this.coming.some((w) => same(w, c)) || [...this.tunnels, ...this.nextTunnels].some((p) => p.some((e) => same(e, c)));
  }

  private freeCells(): Cell[] {
    const free: Cell[] = [];
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const c = { x, y };
        if (!this.taken(c) && !this.built(c) && !same(c, this.target) && !(this.extra && same(c, this.extra))) free.push(c);
      }
    return free;
  }

  private taken(c: Cell): boolean {
    return this.snakes.some((s) => s.body.some((b) => same(b, c)));
  }

  /** Nächstes Feld, durch einen Tunnel hindurch an dessen anderem Ende; null heißt: in die Wand. */
  private ahead(c: Cell, d: Dir): Cell | null {
    let n = { x: c.x + d[0], y: c.y + d[1] };
    if (n.x < 0 || n.x >= COLS || n.y < 0 || n.y >= ROWS) {
      if (LEVELS[this.o.skill].walls) return null;
      n = { x: (n.x + COLS) % COLS, y: (n.y + ROWS) % ROWS };
    }
    if (this.walls.has(id(n))) return null;
    for (const [a, b] of this.tunnels) {
      if (same(n, a)) return b;
      if (same(n, b)) return a;
    }
    return n;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.freeze > 0) {
      if (--this.freeze === 0) this.afterCrash();
      return;
    }
    this.snakes.forEach((s, i) => {
      if (s.ghost > 0) s.ghost--;
      this.steer(s, inputs[i as PlayerIndex]);
    });
    this.updateExtra();
    this.raise();
    if (this.slow > 0) this.slow--;
    if (++this.clock < Math.max(4, LEVELS[this.o.skill].delay - this.lap) + (this.slow > 0 ? 4 : 0)) return;
    this.clock = 0;
    this.move();
  }

  private updateExtra(): void {
    if (this.extra) {
      if (--this.extra.timer <= 0) this.extra = null;
      return;
    }
    if (--this.extraIn > 0) return;
    const { random } = this.o;
    const free = this.freeCells();
    let best: Cell | null = null;
    let least = Infinity;
    // Zu zweit für beide möglichst gleich weit weg, und niemandem direkt vor der Nase
    for (let n = 0; n < 16 && free.length; n++) {
      const c = free[Math.floor(random() * free.length)]!;
      const far = this.snakes.map((s) => Math.abs(s.body[0]!.x - c.x) + Math.abs(s.body[0]!.y - c.y));
      const unfair = Math.max(...far) - Math.min(...far) + (Math.min(...far) < 4 ? 30 : 0);
      if (unfair < least) [best, least] = [c, unfair];
    }
    if (best) this.extra = { ...best, kind: EXTRAS[Math.floor(random() * EXTRAS.length)]!, timer: 720 };
    this.extraIn = 500 + random() * 400;
    this.o.sound("plop");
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
      s.dead = !head || (s.ghost === 0 && this.taken(head)) || heads.some((h, j) => j !== i && !!h && same(h, head));
    });
    this.snakes.forEach((s, i) => {
      const head = heads[i];
      if (head && !s.dead) s.body.unshift(head);
      s.lumps = s.lumps.map((n) => n + 1).filter((n) => n < s.body.length);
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
    const { extra } = this;
    const taker = extra ? this.snakes.findIndex((s) => same(s.body[0]!, extra)) : -1;
    if (extra && taker >= 0) this.take(taker as PlayerIndex, extra.kind);
  }

  private take(i: PlayerIndex, kind: Extra): void {
    const s = this.snakes[i]!;
    const head = s.body[0]!;
    const [x, y] = [OX + (head.x + 0.5) * CELL, OY + (head.y + 0.5) * CELL];
    this.extra = null;
    this.fx.burst(x, y, ["#ffe27a", "#fffdf0"], 18, 2);
    if (kind === "schere") {
      const keep = Math.max(4, Math.ceil(s.body.length / 2));
      for (const c of s.body.splice(keep)) this.fx.burst(OX + (c.x + 0.5) * CELL, OY + (c.y + 0.5) * CELL, [this.color(i), "#fffdf0"], 3, 1);
      s.grow = 0;
      this.o.sound("crunch");
    } else if (kind === "schnecke") {
      this.slow = SLOW;
      this.o.sound("freeze");
    } else if (kind === "apfel") {
      this.score[i] += 10;
      this.fx.points(x, y - 8, 10);
      s.lumps.push(0);
      const other = this.snakes[1 - i];
      if (other) other.grow += 5;
      this.o.sound("coin");
    } else {
      s.ghost = GHOST;
      this.o.sound("power");
    }
  }

  private eat(i: PlayerIndex): void {
    const s = this.snakes[i]!;
    s.grow += this.number;
    s.lumps.push(0);
    this.score[i] += this.number;
    const [x, y] = [OX + (this.target.x + 0.5) * CELL, OY + (this.target.y + 0.5) * CELL];
    this.fx.points(x, y - 8, this.number, "#fffdf0");
    this.fx.burst(x, y, ["#fffdf0", this.look.wall[0]], 8, 1.4);
    if (++this.number > 9) {
      this.number = 1;
      this.lap++;
      this.nextBoard();
      if (this.extra && this.built(this.extra)) this.extra = null;
      this.extraIn = Math.min(this.extraIn, 420);
      this.o.sound("level");
    } else this.o.sound("pick");
    const free = this.freeCells();
    const next = free[Math.floor(this.o.random() * free.length)];
    if (next) this.target = next;
    else this.end(t("Alles voll!", "Board full!"));
  }

  private afterCrash(): void {
    if (this.o.players === 1) return this.end(t("Verknotet!", "Tangled up!"));
    // Stoßen beide zugleich an, zählt die Runde für niemanden.
    const [a, b] = this.snakes;
    if (a!.dead !== b!.dead) this.lives[a!.dead ? 0 : 1]--;
    if (Math.min(...this.lives) <= 0) this.result = this.duel();
    else this.startRound();
  }

  /** Es siegt, wer länger überlebt; die Punkte stehen dabei. */
  private duel(): GameResult {
    const result = duelResult([LIVES - this.lives[1], LIVES - this.lives[0]], 2);
    const [a, b] = this.score;
    return { ...result, text: t(`${result.text} Runden, ${a} zu ${b} Punkte`, `${result.text} rounds, ${a} to ${b} points`) };
  }

  private end(title: string): void {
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
    // Auch angekündigte Mauern meidet er schon.
    const blocked = new Set([...this.snakes.flatMap((s) => s.body), ...this.coming].map(id));
    const rivals = this.snakes.filter((s) => s !== me).map((s) => s.body[0]!);
    const flood = (start: Cell): { size: number; found: number } => {
      const seen = new Set([id(start)]);
      const queue = [{ c: start, n: 0 }];
      let found = Infinity;
      for (const { c, n } of queue) {
        if (same(c, this.target) || (this.extra && same(c, this.extra))) found = Math.min(found, n);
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
    if (best) return best.d;
    // Eingesperrt: über ein angekündigtes Feld oder als Geist durch eine Natter
    const way = DIRS.find((d) => {
      const next = this.ahead(me.body[0]!, d);
      return next && (me.ghost > 10 || !this.taken(next));
    });
    return way ?? me.dir;
  }

  private color(i: number): string {
    return this.o.players === 2 ? TEAM[i as PlayerIndex] : this.look.ink;
  }

  /** Die Siegernatter kriecht gekrönt eine Acht um ihre Punkte; verknotet liegt sie sonst mit Sternchen da. */
  ending(g: CanvasRenderingContext2D, t: number, happy: boolean): void {
    const { lcd, check, ink, wall } = this.look;
    rect(g, lcd, 0, 0, W, H);
    for (let y = 0; y < H; y += 20) for (let x = (y / 20) % 2 ? 20 : 0; x < W; x += 40) rect(g, check, x, y, 20, 20);
    for (let i = 0; i < 14; i++) drawNumber(g, (i % 9) + 1, (i * 89 + 20) % W, ((i * 61 + t * (0.4 + (i % 3) * 0.2)) % (H + 30)) - 15, 3, wall[1]);
    const winner = this.o.players === 2 && this.lives[1] > this.lives[0] ? 1 : 0;
    const color = this.color(winner);
    const n = Math.min(34, 12 + this.score[winner]);
    const wide = happy ? 122 : 58;
    const tall = happy ? 62 : 34;
    const at = (k: number) => {
      const a = (happy ? t / 42 : 1 + Math.sin(t / 30) * 0.06) - k * (happy ? 0.13 : 0.36);
      return { x: W / 2 + Math.sin(a) * wide, y: 142 + Math.sin(a * 2) * tall };
    };
    for (let k = Math.floor(n * grow(t)); k > 0; k--) {
      const c = at(k);
      rect(g, lcd, c.x - 11, c.y - 11, 22, 22);
      rect(g, color, c.x - 9, c.y - 9, 18, 18);
      if (k % 2) rect(g, lcd, c.x - 2, c.y - 2, 4, 4);
    }
    const head = at(0);
    rect(g, lcd, head.x - 14, head.y - 14, 28, 28);
    rect(g, color, head.x - 12, head.y - 12, 24, 24);
    for (const dx of [-6, 6]) {
      rect(g, "#fffdf0", head.x + dx - 3, head.y - 5, 6, 6);
      if (happy) rect(g, ink, head.x + dx - 1, head.y - 3, 3, 3);
      else rect(g, ink, head.x + dx - 3, head.y - 3, 6, 2);
    }
    if (happy) {
      rect(g, "#e0a52c", head.x - 9, head.y - 18, 18, 6);
      for (const dx of [-9, -2, 5]) rect(g, "#e0a52c", head.x + dx, head.y - 23, 4, 6);
      if (t % 40 < 16) rect(g, "#d4301c", head.x - 1, head.y + 12, 3, 8);
    } else
      for (let i = 0; i < 4; i++) {
        const a = t / 14 + (i * Math.PI) / 2;
        const x = head.x + Math.cos(a) * 26;
        const y = head.y - 18 + Math.sin(a) * 7;
        rect(g, ink, x - 1, y - 4, 3, 9);
        rect(g, ink, x - 4, y - 1, 9, 3);
      }
    drawNumber(g, this.score[winner], W / 2, 34, 8, ink);
  }

  /** Karos, Rahmen, Mauern und Tunnel; neu gemalt, sobald etwas gewachsen ist. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { lcd, check, ink, wall } = this.look;
    rect(g, lcd, 0, 0, W, H);
    for (let y = 0; y < ROWS; y++) for (let x = y % 2; x < COLS; x += 2) rect(g, check, OX + x * CELL, OY + y * CELL, CELL, CELL);
    const w = COLS * CELL;
    const h = ROWS * CELL;
    // Geschlossener Rahmen: Wand. Gestrichelt: hier geht es auf der anderen Seite weiter.
    const dash = LEVELS[this.o.skill].walls ? CELL : CELL / 2;
    for (let x = 0; x < w; x += CELL) for (const y of [OY - 4, OY + h + 1]) rect(g, ink, OX + x, y, dash, 3);
    for (let y = 0; y < h; y += CELL) for (const x of [OX - 4, OX + w + 1]) rect(g, ink, x, OY + y, 3, dash);
    const at = (n: number) => [OX + (n % COLS) * CELL, OY + Math.floor(n / COLS) * CELL] as const;
    g.globalAlpha = 0.25;
    for (const n of this.walls) rect(g, ink, at(n)[0] + 2, at(n)[1] + 3, CELL, CELL);
    g.globalAlpha = 1;
    for (const n of this.walls) {
      const [x, y] = at(n);
      rect(g, wall[2], x, y, CELL, CELL);
      for (const [dx, dy, bw] of [[0, 0, 7], [8, 0, 4], [0, 6, 3], [4, 6, 8]] as const) {
        rect(g, wall[0], x + dx, y + dy, bw, 5);
        rect(g, wall[1], x + dx, y + dy, bw, 1);
      }
    }
    this.tunnels.forEach((pair, k) => {
      for (const c of pair) {
        const [x, y] = at(id(c));
        rect(g, wall[0], x - 1, y - 1, CELL + 2, CELL + 2);
        rect(g, wall[1], x - 1, y - 1, CELL + 2, 2);
        rect(g, k ? "#4fd0d8" : "#f07ac0", x + 1, y + 1, CELL - 2, CELL - 2);
        rect(g, "#140c18", x + 3, y + 3, CELL - 6, CELL - 6);
      }
    });
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, `${this.board} ${this.walls.size} ${this.tunnels.length}`, (b) => this.paintBackdrop(b));
    const { lcd, ink, wall } = this.look;
    if (this.tick % 24 < 15)
      for (const c of [...this.coming, ...this.nextTunnels.flat()]) {
        const [x, y] = [OX + c.x * CELL, OY + c.y * CELL];
        rect(g, wall[0], x + 1, y + 1, CELL - 2, 2);
        rect(g, wall[0], x + 1, y + CELL - 3, CELL - 2, 2);
        rect(g, wall[0], x + 1, y + 1, 2, CELL - 2);
        rect(g, wall[0], x + CELL - 3, y + 1, 2, CELL - 2);
      }

    const tx = OX + this.target.x * CELL;
    const ty = OY + this.target.y * CELL;
    const pulse = this.tick % 40 < 20 ? 1 : 2;
    rect(g, ink, tx - pulse + 1, ty - pulse + 2, CELL + pulse * 2, CELL + pulse * 2);
    rect(g, "#fffdf0", tx - pulse, ty - pulse, CELL + pulse * 2, CELL + pulse * 2);
    drawNumber(g, this.number, tx + 6, ty + 6, 2, ink);

    if (this.extra && (this.extra.timer > 150 || this.extra.timer % 16 < 10)) {
      const x = OX + (this.extra.x + 0.5) * CELL;
      const y = OY + (this.extra.y + 0.5) * CELL;
      rect(g, this.tick % 30 < 15 ? "#ffe27a" : "#fffdf0", x - 8, y - 8, 16, 16);
      rect(g, this.extra.kind === "geist" ? "#6a5a94" : "#f4ead0", x - 7, y - 7, 14, 14);
      EXTRA_SPRITES[this.extra.kind].draw(g, x, y);
    }
    this.snakes.forEach((s, i) => this.drawSnake(g, s, i, lcd));
    // Zeitlupe: die Schnecke wartet unten, bis sie abgelaufen ist.
    if (this.slow > 0) {
      EXTRA_SPRITES.schnecke.draw(g, W / 2 - 34, H - 7);
      rect(g, ink, W / 2 - 24, H - 9, 60, 4);
      rect(g, "#fffdf0", W / 2 - 23, H - 8, (58 * this.slow) / SLOW, 2);
    }
    this.fx.draw(g);
  }

  private drawSnake(g: CanvasRenderingContext2D, s: Snake, i: number, lcd: string): void {
    if (s.dead && this.freeze % 16 > 8) return;
    const color = this.color(i);
    const at = (c: Cell) => [OX + c.x * CELL, OY + c.y * CELL] as const;
    // Durchscheinend, solange sie ein Geist ist; kurz vor Schluss flackert es.
    const solid = s.ghost === 0 || (s.ghost < 90 && s.ghost % 16 < 8);
    if (solid) {
      g.globalAlpha = 0.18;
      for (const c of s.body) rect(g, "#1b0a16", at(c)[0] + 3, at(c)[1] + 4, CELL - 2, CELL - 2);
    }
    g.globalAlpha = solid ? 1 : 0.5;
    // Der Schwanz wird dünner, Gefressenes beult den Bauch aus.
    const thinning = (n: number) => (n > 0 ? Math.max(0, 3 - (s.body.length - n)) : 0);
    s.body.forEach((c, n) => {
      const [x, y] = at(c);
      const next = s.body[n + 1];
      const thin = thinning(n);
      const fat = s.lumps.includes(n) ? 1 : 0;
      const [from, size] = [1 + thin - fat, CELL - 2 - 2 * thin + 2 * fat];
      rect(g, color, x + from, y + from, size, size);
      // Glieder verbinden, außer über den Bildrand und durch Tunnel hinweg.
      if (next && Math.abs(next.x - c.x) + Math.abs(next.y - c.y) === 1) {
        const slim = thinning(n + 1);
        rect(g, color, x + 1 + slim + ((next.x - c.x) * CELL) / 2, y + 1 + slim + ((next.y - c.y) * CELL) / 2, CELL - 2 - 2 * slim, CELL - 2 - 2 * slim);
      }
      if (n % 2) {
        rect(g, lcd, x + 5, y + 4, 2, 4);
        rect(g, lcd, x + 4, y + 5, 4, 2);
      }
    });
    g.globalAlpha = 1;
    const [dx, dy] = s.dir;
    const [hx, hy] = at(s.body[0]!);
    const cx = hx + CELL / 2 + dx * 2;
    const cy = hy + CELL / 2 + dy * 2;
    if (this.tick % 70 < 14 && !s.dead) {
      rect(g, "#d4301c", cx + dx * 6 - 1, cy + dy * 6 - 1, 2 + Math.abs(dx) * 2, 2 + Math.abs(dy) * 2);
      for (const side of [-1, 1]) rect(g, "#d4301c", cx + dx * 9 + dy * side * 2 - 0.5, cy + dy * 9 + dx * side * 2 - 0.5, 1, 1);
    }
    for (const side of [-3, 3]) {
      rect(g, "#fffdf0", cx - 2 + dy * side, cy - 2 + dx * side, 4, 4);
      rect(g, "#1b0a16", cx - 1 + dy * side + dx, cy - 1 + dx * side + dy, 2, 2);
    }
  }
}
