import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, smoke } from "../finale";
import { drawShot, Particles, rect, Sprite, TEAM } from "../gfx";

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

const HOF = ["################", "#..............#", "#..............#", "#...##....##...#", "#...#......#...#", "#......##......#"];
const GASSEN = ["################", "#......##......#", "#......##......#", "#..#........#..#", "#..#..####..#..#", "#..#........#..#"];
const WINKEL = ["################", "#....#.........#", "#....#....##...#", "#..........#...#", "#..###.....#...#", "#......##......#"];
/** Untere Hälfte = obere um 180 Grad gedreht, damit beide Seiten gleich gute Karten haben. */
const turn = (top: string[]) => [...top, ...[...top].reverse().map((r) => [...r].reverse().join(""))];
export const MAPS = [
  { name: t("Hof", "Yard"), rows: turn(HOF) },
  { name: t("Gassen", "Alleys"), rows: turn(GASSEN) },
  { name: t("Winkel", "Corners"), rows: turn(WINKEL) },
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

interface Tank { x: number; y: number; a: number; cooldown: number; spin: number; safe: number; push: [number, number] }
export interface Shell { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number }

export class Kettenknall implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  tanks: [Tank, Tank] = [this.spawn(0), this.spawn(1)];
  shells: Shell[] = [];
  private map: number;
  private left = MATCH;
  private freeze = 0;
  private tick = 0;
  private fx = new Particles();
  private brain = [{ wait: 50, misses: 0 }, { wait: 50, misses: 0 }];

  constructor(private o: GameOptions) {
    this.map = Math.floor(o.random() * MAPS.length);
  }

  get hud(): Hud {
    const s = Math.ceil(this.left / 60);
    return { scores: [this.score[0], this.score[1]], lives: null, middle: MAPS[this.map]!.name, clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
  }

  private spawn(i: PlayerIndex): Tank {
    return { x: i ? W - 42 : 42, y: H / 2, a: i ? Math.PI : 0, cooldown: 30, spin: 0, safe: 0, push: [0, 0] };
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
    this.tanks.forEach((t, i) => this.control(t, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.shells = this.shells.filter((s) => {
      const before = s.bounces;
      const alive = this.step(s);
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
    this.move(t, i, Math.cos(t.a) * drive * 1.05, Math.sin(t.a) * drive * 1.05);
    if (t.safe > 0) t.safe--;
    if (t.cooldown > 0) t.cooldown--;
    if (input.fire && t.cooldown === 0 && this.shells.filter((s) => s.owner === i).length < MAX_SHELLS) {
      this.shells.push(this.aimShell(t, i));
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

  /** Eigene Granaten sind harmlos, auch nach dem Abprallen. */
  private victim(s: Shell): PlayerIndex | null {
    const i = (1 - s.owner) as PlayerIndex;
    const t = this.tanks[i];
    return t.safe === 0 && Math.hypot(s.x - t.x, s.y - t.y) < R + 1 ? i : null;
  }

  private explode(i: PlayerIndex, s: Shell): void {
    const t = this.tanks[i];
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
    this.tanks.forEach((t, i) => {
      if (this.freeze > 0 || !(t.safe % 12 > 6)) TANKS[i]!.draw(g, t.x, t.y, { steps: Math.round((t.a / (2 * Math.PI)) * 32) });
    });
    for (const s of this.shells) drawShot(g, s);
    this.fx.draw(g);
  }
}
