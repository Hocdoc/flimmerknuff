import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { mirror, Particles, rect, Sprite } from "../gfx";

const COLS = 9;
const ROWS = 5;
const GAP_X = 24;
const GAP_Y = 17;
const PLAYER_Y = 223;
/** Erreicht eine Motte diese Höhe, ist der Kleiderschrank verloren. */
export const LOSE_Y = 212;
const LAMP_TICKS = 200;
const PULLI_Y = 184;

const FOLDED = mirror(["ww..a...", "www..a.b", "wwww..eb", ".wdww.bb", ".wwwwwbb", "..wdwwbb", "...wwwbb", "....w.bb", ".......b", ".......b"]);
const SPREAD = mirror(["....a...", ".....a.b", "www...eb", "wwwww.bb", "wdwwwwbb", "wwwdwwbb", ".wwwwwbb", "..www.bb", ".ww....b", ".......b"]);
const FAT_UP = mirror([".a......", "..a.bbbb", ".w.bbebb", "www.bbbb", "wdww.bbb", "wwww.dbd", ".www.bbb", "..w..dbd", ".....bbb", "......bb"]);
const FAT_DOWN = mirror(["...a....", "...abbbb", "...bbebb", "....bbbb", "wwww.bbb", "wdwwwdbd", "wwwwwbbb", "wwww.dbd", ".ww..bbb", "......bb"]);
const KINDS = [
  { frames: [FAT_UP, FAT_DOWN], colors: { a: "#f7dfa0", b: "#ef6a4c", e: "#2b1238", w: "#ffc24b", d: "#a4301f" }, points: 30 },
  { frames: [FOLDED, SPREAD], colors: { a: "#d9c6ea", b: "#8d62b5", e: "#fff3c4", w: "#dcb4f0", d: "#6f3f98" }, points: 20 },
  { frames: [FOLDED, SPREAD], colors: { a: "#cfe8c9", b: "#4f9a74", e: "#fff3c4", w: "#a9dcb0", d: "#2f6e55" }, points: 10 },
].map((k) => ({ ...k, sprites: k.frames.map((f) => new Sprite(f, k.colors)) }));

const LAMP = new Sprite(mirror(["..yyy", ".yyyy", "yywyy", "yyywy", "yyyyy", ".yyoy", "..yyo", "...gg", "...gg", "....g"]), { y: "#ffe27a", w: "#ffffff", o: "#e08a1e", g: "#b9b3c4" });
const CANNON = [
  { r: "#ff5a3c", s: "#ffd9b8" },
  { r: "#5e97ff", s: "#d4e4ff" },
].map((c) => new Sprite(mirror([".......ss", ".......ss", "......rrr", "......rrr", "...rrrrrr", "..rrrrrrr", ".rrrrrrrr", "rrrssrrrr", "rrrrrrrrr", ".ss...ss."]), c));
const PULLI = mirror(["...www.....", ".wwwwwww...", "wwwwwwwwwww", "wwwwwwwwwww", "sssssssssss", "wwwwwwwwwww", "ww.wwwwwwww", "ss.ssssssss", "ww.wwwwwwww", "...wwwwwwww", "...sssssssss".slice(0, 11), "...wwwwwwww", "...wwwwwwww"]);
const PULLI_COLORS = [
  { w: "#e8563a", s: "#ffd27a" },
  { w: "#3f9d8f", s: "#f7ecc0" },
  { w: "#e0a52c", s: "#7a2f4c" },
  { w: "#6b8fd6", s: "#f2e2ff" },
];

interface Moth { col: number; row: number; kind: number }
interface Shot { x: number; y: number; owner: PlayerIndex }

export class Mottenkugel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  moths: Moth[] = [];
  private swarm = { x: 0, y: 0, dir: 1 };
  private shots: Shot[] = [];
  private dust: { x: number; y: number }[] = [];
  private pullis: { x: number; color: number; cells: boolean[][] }[] = [];
  private players: { x: number; cooldown: number; safe: number }[];
  private lamp: { x: number; dir: number } | null = null;
  private lampIn = 700;
  /** Solange die Lampe leuchtet, flattern die Motten auf der Stelle. */
  private dazzled = 0;
  private tick = 0;
  private lastBeat = 0;
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.players = o.players === 2 ? [W / 3, (W / 3) * 2].map((x) => ({ x, cooldown: 0, safe: 0 })) : [{ x: W / 2, cooldown: 0, safe: 0 }];
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `Schwarm ${this.level}` };
  }

  private startLevel(): void {
    this.moths = [];
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) this.moths.push({ row, col, kind: row === 0 ? 0 : row < 3 ? 1 : 2 });
    this.swarm = { x: 40, y: 32 + Math.min(this.level - 1, 5) * 7, dir: 1 };
    this.shots = [];
    this.dust = [];
    this.dazzled = 0;
    this.pullis = PULLI_COLORS.map((_, i) => ({ x: 28 + i * 81, color: i, cells: PULLI.map((r) => [...r].map((c) => c !== ".")) }));
  }

  private pos(m: Moth): { x: number; y: number } {
    return {
      x: this.swarm.x + m.col * GAP_X,
      y: this.swarm.y + m.row * GAP_Y + Math.sin(this.tick / 14 + m.col * 0.7) * 2,
    };
  }

  private get speed(): number {
    const gone = 1 - this.moths.length / (COLS * ROWS);
    return (0.2 + this.level * 0.05) * (1 + gone * gone * 6);
  }

  /** Knabbert ein Loch in einen Pullover. true, wenn dort noch Wolle war. */
  private bite(x: number, y: number, r: number): boolean {
    for (const p of this.pullis) {
      const cx = Math.floor(x - p.x);
      const cy = Math.floor(y - PULLI_Y);
      if (!p.cells[cy]?.[cx]) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const line = p.cells[cy + dy];
          if (line && cx + dx >= 0 && cx + dx < line.length && Math.hypot(dx, dy) <= r + 0.3) line[cx + dx] = false;
        }
      return true;
    }
    return false;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    if (this.result) return;
    this.tick++;
    this.updatePlayers(inputs);
    this.updateShots();
    this.updateSwarm();
    if (this.result) return;
    this.updateDust();
    this.updateLamp();
    if (this.moths.length === 0) {
      this.level++;
      this.o.sound("win");
      this.startLevel();
    }
  }

  private updatePlayers(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.players.forEach((p, i) => {
      if (this.lives[i as PlayerIndex] <= 0) return;
      const input = inputs[i as PlayerIndex];
      p.x = clamp(p.x + clamp(input.x * 1.4, -1, 1) * 2, 10, W - 10);
      if (p.safe > 0) p.safe--;
      if (p.cooldown > 0) p.cooldown--;
      if (input.fire && p.cooldown === 0 && this.shots.filter((s) => s.owner === i).length < 2) {
        this.shots.push({ x: p.x, y: PLAYER_Y - 6, owner: i as PlayerIndex });
        p.cooldown = 20;
        this.o.sound("shoot");
      }
    });
  }

  private updateShots(): void {
    this.shots = this.shots.filter((s) => {
      s.y -= 4;
      if (s.y < 0 || this.bite(s.x, s.y, 1)) return false;
      if (this.lamp && Math.abs(s.x - this.lamp.x) < 9 && Math.abs(s.y - 14) < 9) {
        this.score[s.owner] += 100;
        this.fx.burst(this.lamp.x, 14, ["#ffe27a", "#ffffff"], 24, 2.4);
        this.lamp = null;
        this.dazzled = LAMP_TICKS;
        this.dust = [];
        this.o.sound("pick");
        return false;
      }
      const i = this.moths.findIndex((m) => {
        const p = this.pos(m);
        return Math.abs(p.x - s.x) < 9 && Math.abs(p.y - s.y) < 7;
      });
      if (i < 0) return true;
      const [moth] = this.moths.splice(i, 1);
      const kind = KINDS[moth!.kind]!;
      this.score[s.owner] += kind.points;
      this.fx.burst(s.x, s.y, [kind.colors.w, kind.colors.b]);
      this.o.sound("hit");
      return false;
    });
  }

  private updateSwarm(): void {
    if (this.dazzled > 0) {
      this.dazzled--;
      return;
    }
    if (this.moths.length === 0) return;
    this.swarm.x += this.speed * this.swarm.dir;
    const xs = this.moths.map((m) => this.pos(m).x);
    if ((this.swarm.dir > 0 && Math.max(...xs) > W - 10) || (this.swarm.dir < 0 && Math.min(...xs) < 10)) {
      this.swarm.dir *= -1;
      this.swarm.y += 7;
    }
    if (this.tick - this.lastBeat > 34 / (0.6 + this.speed)) {
      this.lastBeat = this.tick;
      this.o.sound("tick");
    }
    for (const m of this.moths) {
      const p = this.pos(m);
      if (p.y > PULLI_Y - 6) for (let dx = -6; dx <= 6; dx += 3) this.bite(p.x + dx, p.y + 4, 3);
      if (p.y + 5 >= LOSE_Y) return this.end("Die Motten sind da!");
    }
    if (this.dust.length < 2 + this.level && this.o.random() < 0.01 + this.level * 0.004) {
      const from = this.moths[Math.floor(this.o.random() * this.moths.length)]!;
      const lowest = this.moths.filter((m) => m.col === from.col).reduce((a, b) => (b.row > a.row ? b : a));
      const p = this.pos(lowest);
      this.dust.push({ x: p.x, y: p.y + 6 });
    }
  }

  private updateDust(): void {
    this.dust = this.dust.filter((d) => {
      d.y += 1.3 + Math.min(this.level, 6) * 0.1;
      if (d.y > H || this.bite(d.x, d.y, 2)) return false;
      const hit = this.players.findIndex((p, i) => this.lives[i as PlayerIndex] > 0 && p.safe === 0 && Math.abs(p.x - d.x) < 8 && Math.abs(PLAYER_Y - d.y) < 5);
      if (hit < 0) return true;
      const p = this.players[hit]!;
      this.lives[hit as PlayerIndex]--;
      p.safe = 120;
      this.fx.burst(p.x, PLAYER_Y, ["#ffffff", "#ffb08a"], 20, 2);
      this.o.sound("boom");
      return false;
    });
    if (this.lives[0] + this.lives[1] <= 0) this.end("Eingestaubt!");
  }

  private updateLamp(): void {
    if (this.lamp) {
      this.lamp.x += this.lamp.dir * 0.9;
      if (this.lamp.x < -12 || this.lamp.x > W + 12) this.lamp = null;
    } else if (--this.lampIn <= 0) {
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.lamp = { x: dir > 0 ? -10 : W + 10, dir };
      this.lampIn = 900 + this.o.random() * 600;
    }
  }

  private end(title: string): void {
    const total = this.score[0] + this.score[1];
    this.o.sound("lose");
    const text = this.o.players === 2 ? `Rot ${this.score[0]}, Blau ${this.score[1]}: zusammen ${total} Punkte` : `${total} Punkte in Schwarm ${this.level}`;
    this.result = { title, text, record: total };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.players[player];
    if (!me || this.moths.length === 0) return { x: 0, y: 0, fire: false, analog: true };
    const danger = this.dust.find((d) => d.y > 160 && d.y < PLAYER_Y + 4 && Math.abs(d.x - me.x) < 13);
    if (danger) {
      const away = me.x < 26 ? 1 : me.x > W - 26 ? -1 : me.x >= danger.x ? 1 : -1;
      return { x: away, y: 0, fire: false, analog: true };
    }
    const flight = (y: number) => (PLAYER_Y - y) / 4;
    const targets = this.moths.map((m) => {
      const p = this.pos(m);
      return { x: p.x + (this.dazzled ? 0 : this.speed * this.swarm.dir * flight(p.y)), y: p.y };
    });
    const cost = (t: { x: number; y: number }) => Math.abs(t.x - me.x) - t.y * 0.8;
    const target = targets.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const dx = target.x - me.x;
    return { x: clamp(dx / 4, -1, 1), y: 0, fire: Math.abs(dx) < 5, analog: true };
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, this.dazzled ? "#4a2f5e" : "#2f1a45", 0, 0, W, H);
    // Tapetenstreifen des Kleiderschranks
    for (let x = 0; x < W; x += 40) rect(g, this.dazzled ? "#523668" : "#36204e", x, 0, 20, H);
    rect(g, "#8a5a3a", 0, PLAYER_Y + 5, W, H);
    rect(g, "#a9764c", 0, PLAYER_Y + 5, W, 2);
    rect(g, "#c9b8dd", 0, PULLI_Y - 1, W, 1);
    this.pullis.forEach((p) => {
      const colors = PULLI_COLORS[p.color]!;
      p.cells.forEach((line, y) =>
        line.forEach((on, x) => {
          if (on) rect(g, colors[PULLI[y]![x] as "w" | "s"], p.x + x, PULLI_Y + y, 1, 1);
        }),
      );
      for (const dx of [5, 15]) if (p.cells[1]![dx]) rect(g, "#f3ead0", p.x + dx, PULLI_Y - 3, 1, 5);
    });
    const beat = Math.floor(this.tick / 12);
    for (const m of this.moths) {
      const p = this.pos(m);
      KINDS[m.kind]!.sprites[(beat + m.col) % 2]!.draw(g, p.x, p.y);
    }
    if (this.lamp) LAMP.draw(g, this.lamp.x, 14);
    for (const s of this.shots) {
      rect(g, "#ffffff", s.x - 2, s.y - 1, 4, 2);
      rect(g, "#ffffff", s.x - 1, s.y - 2, 2, 4);
    }
    for (const d of this.dust) {
      const z = Math.floor(d.y / 6) % 2 ? 1 : -1;
      rect(g, "#ffb08a", d.x - 1 + z, d.y - 3, 2, 2);
      rect(g, "#ffd9b8", d.x - 1 - z, d.y, 2, 2);
    }
    this.players.forEach((p, i) => {
      if (this.lives[i as PlayerIndex] > 0 && !(p.safe % 12 > 6)) CANNON[i]!.draw(g, p.x, PLAYER_Y);
    });
    this.fx.draw(g);
  }
}
