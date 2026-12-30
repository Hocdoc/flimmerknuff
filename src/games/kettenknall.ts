import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 7;
const CELL = 20;
const R = 7;
const SHELL_SPEED = 2.5;
const BOUNCES = 3;

const HOF = ["################", "#..............#", "#..............#", "#...##....##...#", "#...#......#...#", "#......##......#"];
const GASSEN = ["################", "#......##......#", "#......##......#", "#..#........#..#", "#..#..####..#..#", "#..#........#..#"];
const WINKEL = ["################", "#....#.........#", "#....#....##...#", "#..........#...#", "#..###.....#...#", "#......##......#"];
/** Untere Hälfte = obere um 180 Grad gedreht, damit beide Seiten gleich gute Karten haben. */
const turn = (top: string[]) => [...top, ...[...top].reverse().map((r) => [...r].reverse().join(""))];
export const MAPS = [
  { name: "Hof", rows: turn(HOF) },
  { name: "Gassen", rows: turn(GASSEN) },
  { name: "Winkel", rows: turn(WINKEL) },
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

interface Tank { x: number; y: number; a: number; cooldown: number; spin: number }
export interface Shell { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number }

export class Kettenknall implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  tanks: [Tank, Tank] = [this.spawn(0), this.spawn(1)];
  shells: Shell[] = [];
  private map = 0;
  private freeze = 0;
  private tick = 0;
  private fx = new Particles();
  private brain = [{ wait: 50 }, { wait: 50 }];

  constructor(private o: GameOptions) {}

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${MAPS[this.map]!.name}, bis ${GOAL}` };
  }

  private spawn(i: PlayerIndex): Tank {
    return { x: i ? W - 42 : 42, y: H / 2, a: i ? Math.PI : 0, cooldown: 30, spin: 0 };
  }

  wall(x: number, y: number): boolean {
    return MAPS[this.map]!.rows[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] !== ".";
  }

  private blocked(x: number, y: number): boolean {
    const r = R - 0.5;
    return this.wall(x - r, y - r) || this.wall(x + r, y - r) || this.wall(x - r, y + r) || this.wall(x + r, y + r);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.freeze > 0) {
      for (const t of this.tanks) if (t.spin) t.a += t.spin * (this.freeze / 80);
      if (--this.freeze === 0) this.nextRound();
      return;
    }
    this.tanks.forEach((t, i) => this.control(t, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.shells = this.shells.filter((s) => {
      const before = s.bounces;
      const alive = this.step(s);
      if (!alive) this.fx.burst(s.x, s.y, ["#fff3c4", "#6a5560"], 6, 1);
      else if (s.bounces !== before) this.o.sound("bounce");
      if (alive && this.freeze === 0) {
        const hit = this.victim(s);
        if (hit !== null) {
          this.explode(hit);
          return false;
        }
      }
      return alive;
    });
    if (this.freeze > 0) this.shells = [];
  }

  private nextRound(): void {
    if (Math.max(...this.score) >= GOAL) {
      this.result = duelResult(this.score, this.o.players);
      this.o.sound(this.o.players === 1 && this.score[1] > this.score[0] ? "lose" : "win");
      return;
    }
    if ((this.score[0] + this.score[1]) % 2 === 0) this.map = (this.map + 1) % MAPS.length;
    this.tanks = [this.spawn(0), this.spawn(1)];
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
    const other = this.tanks[1 - i]!;
    const free = (x: number, y: number) => !this.blocked(x, y) && (Math.hypot(x - other.x, y - other.y) > R * 2 || Math.hypot(x - other.x, y - other.y) > Math.hypot(t.x - other.x, t.y - other.y));
    const nx = t.x + Math.cos(t.a) * drive * 1.05;
    if (free(nx, t.y)) t.x = nx;
    const ny = t.y + Math.sin(t.a) * drive * 1.05;
    if (free(t.x, ny)) t.y = ny;
    if (t.cooldown > 0) t.cooldown--;
    if (input.fire && t.cooldown === 0 && this.shells.filter((s) => s.owner === i).length < 2) {
      this.shells.push(this.aimShell(t, i));
      t.cooldown = 32;
      this.o.sound("shoot");
    }
  }

  private aimShell(t: Tank, owner: PlayerIndex): Shell {
    // Start in der Panzermitte: das Rohr kann so nie durch eine Mauer schießen.
    return { x: t.x, y: t.y, vx: Math.cos(t.a) * SHELL_SPEED, vy: Math.sin(t.a) * SHELL_SPEED, owner, bounces: 0 };
  }

  private step(s: Shell): boolean {
    s.x += s.vx;
    if (this.wall(s.x, s.y)) {
      s.x -= s.vx;
      s.vx *= -1;
      s.bounces++;
    }
    s.y += s.vy;
    if (this.wall(s.x, s.y)) {
      s.y -= s.vy;
      s.vy *= -1;
      s.bounces++;
    }
    return s.bounces <= BOUNCES;
  }

  /** Nach einem Abpraller trifft eine Kugel auch den eigenen Panzer. */
  private victim(s: Shell): PlayerIndex | null {
    for (const i of [0, 1] as const) {
      if (i === s.owner && s.bounces === 0) continue;
      if (Math.hypot(s.x - this.tanks[i].x, s.y - this.tanks[i].y) < R + 1) return i;
    }
    return null;
  }

  private explode(i: PlayerIndex): void {
    const t = this.tanks[i];
    this.score[(1 - i) as PlayerIndex]++;
    t.spin = 0.4;
    this.freeze = 80;
    this.fx.burst(t.x, t.y, ["#fff3c4", "#f0a030", TEAM[i]], 30, 2.6);
    this.o.sound("boom");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.tanks[player];
    const foe = this.tanks[1 - player]!;
    const mind = this.brain[player]!;
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (this.freeze > 0) {
      mind.wait = 40;
      return out;
    }
    mind.wait--;
    if (mind.wait <= 0 && me.cooldown === 0) {
      const s = this.aimShell(me, player);
      for (let t = 0; t < 130 && this.step(s); t++) {
        const hit = this.victim(s);
        if (hit === null) continue;
        out.fire = hit !== player;
        break;
      }
      mind.wait = out.fire ? 30 + this.o.random() * 50 : 6;
    }
    const direct = Math.atan2(foe.y - me.y, foe.x - me.x);
    if (this.clearLine(me, foe)) {
      const far = Math.hypot(foe.x - me.x, foe.y - me.y) > 90;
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
    for (let i = 1; i < n; i++) if (this.wall(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
    return true;
  }

  /** Breitensuche vom Ziel aus; liefert die Mitte des nächsten Feldes. */
  private pathStep(from: Tank, to: Tank): { x: number; y: number } | null {
    const cols = W / CELL;
    const id = (t: { x: number; y: number }) => Math.floor(t.y / CELL) * cols + Math.floor(t.x / CELL);
    const start = id(from);
    const seen = new Set([id(to)]);
    const queue = [...seen];
    for (const c of queue) {
      for (const d of [1, -1, cols, -cols]) {
        const n = c + d;
        if (seen.has(n) || MAPS[this.map]!.rows[Math.floor(n / cols)]?.[n % cols] !== ".") continue;
        if (n === start) return { x: (c % cols) * CELL + CELL / 2, y: Math.floor(c / cols) * CELL + CELL / 2 };
        seen.add(n);
        queue.push(n);
      }
    }
    return null;
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, "#a9c9ad", 0, 0, W, H);
    for (let i = 0; i < 50; i++) rect(g, "#98bb9d", (i * 71) % W, (i * 53) % H, 6, 2);
    MAPS[this.map]!.rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c === ".") return;
        const px = x * CELL;
        const py = y * CELL;
        rect(g, "#7c4a5c", px, py, CELL, CELL);
        rect(g, "#a06a78", px, py, 9, 8);
        rect(g, "#a06a78", px + 11, py, 9, 8);
        rect(g, "#a06a78", px, py + 10, 4, 8);
        rect(g, "#a06a78", px + 6, py + 10, 9, 8);
        rect(g, "#a06a78", px + 17, py + 10, 3, 8);
      }),
    );
    this.tanks.forEach((t, i) => TANKS[i]!.draw(g, t.x, t.y, { steps: Math.round((t.a / (2 * Math.PI)) * 32) }));
    for (const s of this.shells) {
      rect(g, "#2a1420", s.x - 2, s.y - 2, 4, 4);
      rect(g, "#fff3c4", s.x - 1, s.y - 1, 2, 2);
    }
    this.fx.draw(g);
  }
}
