import { t } from "../i18n";
import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite } from "../gfx";

const COLS = 11;
const ROWS = 5;
const GAP_X = 22;
const GAP_Y = 17;
const PLAYER_Y = 223;
/** Erreicht eine Motte diese Höhe, ist der Kleiderschrank verloren. */
export const LOSE_Y = 212;
/** Pro Bild rückt nur eine Motte weiter: je weniger übrig sind, desto schneller der Schwarm. */
const STEP = 3;
const DROP = 8;
/** Je Schwierigkeit: Staubflocken zugleich, ihre Häufigkeit, ihr Tempo und wie viele Stufen tiefer der Schwarm beginnt. */
const LEVELS = [
  { dust: 2, rate: 0.002, fall: 1, lower: 0 },
  { dust: 3, rate: 0.01, fall: 1.3, lower: 0 },
  { dust: 5, rate: 0.025, fall: 1.9, lower: 2 },
] as const;
/** So viele Mottenkugeln darf jeder zugleich in der Luft haben. */
export const MAX_SHOTS = 3;
const START_LIVES = 3;
const BONUS_LIFE = 1500;
/** Mindestabstand der Marschtöne in Schritten, sonst rattern die letzten Motten. */
const MARCH_GAP = 8;
const MARCH = ["march1", "march2", "march3", "march4"] as const;
const LAMP_POINTS = [50, 100, 150, 300];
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
/** Kleine Werfer auf der Holzleiste: ein Bild je Leben, verlorene dunkel. */
const LIFE_ROWS = mirror(["....s", "...rr", "..rrr", ".rrrr", "rrsrr", "rrrrr"]);
const LIFE = [
  { r: "#ff5a3c", s: "#ffd9b8" },
  { r: "#5e97ff", s: "#d4e4ff" },
].map((c) => new Sprite(LIFE_ROWS, c));
const LIFE_LOST = new Sprite(LIFE_ROWS, { r: "#6b4229", s: "#6b4229" });
const PULLI = mirror(["...www.....", ".wwwwwww...", "wwwwwwwwwww", "wwwwwwwwwww", "sssssssssss", "wwwwwwwwwww", "ww.wwwwwwww", "ss.ssssssss", "ww.wwwwwwww", "...wwwwwwww", "...sssssssss".slice(0, 11), "...wwwwwwww", "...wwwwwwww"]);
const PULLI_COLORS = [
  { w: "#e8563a", s: "#ffd27a" },
  { w: "#3f9d8f", s: "#f7ecc0" },
  { w: "#e0a52c", s: "#7a2f4c" },
  { w: "#6b8fd6", s: "#f2e2ff" },
];

interface Moth { col: number; row: number; kind: number; x: number; y: number; flap: number }
interface Shot { x: number; y: number; owner: PlayerIndex }

export class Mottenkugel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  moths: Moth[] = [];
  private swarm = { dir: 1, next: 0, drop: false };
  shots: Shot[] = [];
  private dust: { x: number; y: number }[] = [];
  private pullis: { x: number; color: number; cells: boolean[][] }[] = [];
  private players: { x: number; cooldown: number; safe: number }[];
  private lamp: { x: number; dir: number } | null = null;
  private lampIn = 700;
  private bonus = [false, false];
  private beat = 0;
  private sinceBeat = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [START_LIVES, o.players === 2 ? START_LIVES : 0];
    this.players = o.players === 2 ? [W / 3, (W / 3) * 2].map((x) => ({ x, cooldown: 0, safe: 0 })) : [{ x: W / 2, cooldown: 0, safe: 0 }];
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Schwarm", "Swarm")} ${this.level}` };
  }

  private startLevel(): void {
    this.moths = [];
    const top = 32 + Math.min(this.level - 1 + LEVELS[this.o.skill].lower, 5) * DROP;
    for (let row = ROWS - 1; row >= 0; row--)
      for (let col = 0; col < COLS; col++) this.moths.push({ row, col, kind: row === 0 ? 0 : row < 3 ? 1 : 2, x: 30 + col * GAP_X, y: top + row * GAP_Y, flap: 0 });
    this.swarm = { dir: 1, next: 0, drop: false };
    this.shots = [];
    this.dust = [];
    this.pullis = PULLI_COLORS.map((_, i) => ({ x: 28 + i * 81, color: i, cells: PULLI.map((r) => [...r].map((c) => c !== ".")) }));
  }

  private award(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    if (this.bonus[i] || this.score[i] < BONUS_LIFE) return;
    this.bonus[i] = true;
    this.lives[i]++;
    this.o.sound("life");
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
      if (input.fire && p.cooldown === 0 && this.shots.filter((s) => s.owner === i).length < MAX_SHOTS) {
        this.shots.push({ x: p.x, y: PLAYER_Y - 6, owner: i as PlayerIndex });
        p.cooldown = 12;
        this.o.sound("throw");
      }
    });
  }

  private updateShots(): void {
    this.shots = this.shots.filter((s) => {
      s.y -= 4;
      if (s.y < 0) return false;
      if (this.bite(s.x, s.y, 1)) {
        this.o.sound("wool");
        return false;
      }
      if (this.lamp && Math.abs(s.x - this.lamp.x) < 9 && Math.abs(s.y - 14) < 9) {
        this.award(s.owner, LAMP_POINTS[Math.floor(this.o.random() * LAMP_POINTS.length)]!);
        this.fx.burst(this.lamp.x, 14, ["#ffe27a", "#ffffff"], 24, 2.4);
        this.lamp = null;
        this.o.sound("lamp");
        return false;
      }
      const speck = this.dust.findIndex((d) => Math.abs(d.x - s.x) < 4 && Math.abs(d.y - s.y) < 5);
      if (speck >= 0) {
        this.dust.splice(speck, 1);
        this.fx.burst(s.x, s.y, ["#ffd9b8", "#ffffff"], 6, 1);
        this.o.sound("puff");
        return false;
      }
      const i = this.moths.findIndex((m) => Math.abs(m.x - s.x) < 9 && Math.abs(m.y - s.y) < 7);
      if (i < 0) return true;
      const [moth] = this.moths.splice(i, 1);
      if (i < this.swarm.next) this.swarm.next--;
      const kind = KINDS[moth!.kind]!;
      this.award(s.owner, kind.points);
      this.fx.burst(s.x, s.y, [kind.colors.w, kind.colors.b]);
      this.o.sound("moth");
      return false;
    });
  }

  private updateSwarm(): void {
    if (this.moths.length === 0) return;
    this.sinceBeat++;
    if (this.swarm.next >= this.moths.length) this.nextPass();
    const m = this.moths[this.swarm.next]!;
    m.x += STEP * this.swarm.dir;
    if (this.swarm.drop) m.y += DROP;
    m.flap = 1 - m.flap;
    if (m.y > PULLI_Y - 6) for (let dx = -6; dx <= 6; dx += 3) this.bite(m.x + dx, m.y + 4, 3);
    if (m.y + 5 >= LOSE_Y) return this.end(t("Die Motten sind da!", "The moths got through!"));
    this.swarm.next++;
    if (this.dust.length < LEVELS[this.o.skill].dust + Math.floor(this.level / 4) && this.o.random() < LEVELS[this.o.skill].rate + this.level * 0.004) {
      const from = this.moths[Math.floor(this.o.random() * this.moths.length)]!;
      const lowest = this.moths.filter((m) => m.col === from.col).reduce((a, b) => (b.row > a.row ? b : a));
      this.dust.push({ x: lowest.x, y: lowest.y + 6 });
    }
  }

  /** Alle sind einmal gerückt: am Rand geht es im nächsten Durchgang tiefer und zurück. */
  private nextPass(): void {
    const { dir } = this.swarm;
    const edge = this.moths.some((m) => (dir > 0 ? m.x > W - 10 - STEP : m.x < 10 + STEP));
    this.swarm = { dir: edge ? -dir : dir, next: 0, drop: edge };
    if (this.sinceBeat < MARCH_GAP) return;
    this.sinceBeat = 0;
    this.o.sound(MARCH[this.beat++ % MARCH.length]!);
  }

  private updateDust(): void {
    this.dust = this.dust.filter((d) => {
      d.y += LEVELS[this.o.skill].fall + Math.min(this.level, 20) * 0.12;
      if (d.y > H || this.bite(d.x, d.y, 2)) return false;
      const hit = this.players.findIndex((p, i) => this.lives[i as PlayerIndex] > 0 && p.safe === 0 && Math.abs(p.x - d.x) < 8 && Math.abs(PLAYER_Y - d.y) < 5);
      if (hit < 0) return true;
      const p = this.players[hit]!;
      this.lives[hit as PlayerIndex]--;
      p.safe = 120;
      this.fx.burst(p.x, PLAYER_Y, ["#ffffff", "#ffb08a"], 20, 2);
      this.o.sound("dusted");
      return false;
    });
    if (this.lives[0] + this.lives[1] <= 0) this.end(t("Eingestaubt!", "Dusted!"));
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
    const text = this.o.players === 2 ? t(`Rot ${this.score[0]}, Blau ${this.score[1]}: zusammen ${total} Punkte`, `Red ${this.score[0]}, Blue ${this.score[1]}: ${total} points together`) : t(`${total} Punkte in Schwarm ${this.level}`, `${total} points in swarm ${this.level}`);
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
    const speed = (STEP * this.swarm.dir) / this.moths.length;
    const targets = this.moths.map((m) => ({ x: m.x + speed * flight(m.y), y: m.y }));
    const cost = (t: { x: number; y: number }) => Math.abs(t.x - me.x) - t.y * 0.8;
    const target = targets.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const dx = target.x - me.x;
    return { x: clamp(dx / 4, -1, 1), y: 0, fire: Math.abs(dx) < 5, analog: true };
  }

  /** Rekord: Die Motten umkreisen friedlich die Glühbirne. Sonst fressen sie den großen Pullover auf. */
  ending(g: CanvasRenderingContext2D, t: number, happy: boolean): void {
    rect(g, "#2f1a45", 0, 0, W, H);
    for (let x = 0; x < W; x += 40) rect(g, "#36204e", x, 0, 20, H);
    if (happy) for (let r = 5; r > 0; r--) rect(g, ["#8a6a58", "#6d4f58", "#573d56", "#472f53", "#3c2650"][r - 1]!, W / 2 - r * 24, 78 - r * 17, r * 48, r * 34);
    rect(g, "#8a5a3a", 0, 214, W, H);
    rect(g, "#a9764c", 0, 214, W, 3);
    const moth = (i: number, x: number, y: number, scale: number) => big(g, KINDS[i % 3]!.sprites[Math.floor(t / 7 + i) % 2]!, x, y, scale);
    if (happy) {
      rect(g, "#1c1030", W / 2 - 1, 0, 2, 44);
      big(g, LAMP, W / 2, 106, 6, { steps: 16 });
      for (let i = 0; i < 14; i++) {
        const a = t / (34 + (i % 3) * 8) + i * 0.9;
        moth(i, W / 2 + Math.cos(a) * (70 + (i % 4) * 18), 92 + Math.sin(a) * (40 + (i % 3) * 10), i % 2 ? 1 : 2);
      }
    } else {
      const { w, s } = PULLI_COLORS[(this.level - 1) % PULLI_COLORS.length]!;
      rect(g, "#c9b8dd", 0, 44, W, 2);
      PULLI.forEach((line, y) =>
        [...line].forEach((c, x) => {
          // Die Löcher fressen sich in wirrer Reihenfolge durch die Wolle.
          if (c !== "." && ((x * 37 + y * 61 + x * y * 7) % 100) / 100 > (t - 40) / 380) rect(g, c === "w" ? w : s, 76 + x * 8, 48 + y * 10, 8, 10);
        }),
      );
      for (let i = 0; i < 12; i++) moth(i, W / 2 + Math.sin(t / 40 + i * 1.7) * 92, 112 + Math.cos(t / 31 + i * 2.3) * 52, i % 3 ? 2 : 3);
    }
    const n = this.o.players;
    for (let i = 0; i < n; i++) big(g, CANNON[i]!, (W * (i + 1)) / (n + 1), 214 - (happy ? hop(t, 20, i) : 0), happy ? 1 + 3 * grow(t) : 2, happy ? {} : { steps: Math.sin(t / 25) > 0 ? 1 : -1 });
  }

  /** Schrank und Pullover; neu gemalt, wenn ein Loch dazukommt. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    rect(g, "#2f1a45", 0, 0, W, H);
    // Tapetenstreifen des Kleiderschranks
    for (let x = 0; x < W; x += 40) rect(g, "#36204e", x, 0, 20, H);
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
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, this.pullis.map((p) => p.cells.join()).join(), (b) => this.paintBackdrop(b));
    for (const m of this.moths) KINDS[m.kind]!.sprites[m.flap]!.draw(g, m.x, m.y);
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
    this.players.forEach((_, i) => this.drawLives(g, i as PlayerIndex));
    this.fx.draw(g);
  }

  /** Leben auf der Holzleiste: Rot links, Blau rechts, von außen nach innen. */
  private drawLives(g: CanvasRenderingContext2D, i: PlayerIndex): void {
    const slots = Math.max(START_LIVES, this.lives[i]);
    for (let n = 0; n < slots; n++) {
      const x = 9 + n * 12;
      (n < this.lives[i] ? LIFE[i]! : LIFE_LOST).draw(g, i === 0 ? x : W - x, 235);
    }
  }
}
