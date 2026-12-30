import { t } from "../i18n";
import { angleTo, clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow } from "../finale";
import { Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Tempo des Schrotts, zusätzliche Brocken, Pause des Piraten zwischen Schüssen. */
const LEVELS = [
  { speed: 0.45, more: 0, pirate: 150 },
  { speed: 0.62, more: 1, pirate: 105 },
  { speed: 0.82, more: 2, pirate: 70 },
] as const;
const TURN = 0.075;
const THRUST = 0.055;
const DRAG = 0.988;
const FASTEST = 2.8;
const LASER = 4.4;
const LASER_LIFE = 48;
export const MAX_LASERS = 4;
const SAFE = 150;
/** Halber Durchmesser und Punkte je Größe: Krümel, Teil, Brocken. */
const RADIUS = [5, 9, 15] as const;
const POINTS = [100, 50, 20] as const;
const EXTRA_LIFE = 5000;
/** Aus Schrott fallen Extras: Schild, Fächerschuss, Magnetbombe räumt alles Kleine ab. */
export const EXTRAS = ["schild", "faecher", "bombe"] as const;
type Extra = (typeof EXTRAS)[number];

/** Müllwagen von oben, Nase nach rechts. */
const SHIPS = TEAM.map((c, i) => new Sprite(["ooooooo.....", "oggggott....", "ogkkgotttt..", "ogkkgottwwt.", "ogkkgottwwt.", "ogkkgotttt..", "oggggott....", "ooooooo....."], { o: "#ff9f1c", g: "#8a8794", k: "#4a4358", t: c, w: i ? "#cfe6ff" : "#ffe9b8" }));
const JUNK = [
  // Krümel: Dose, Schraube, Apfelbutzen
  [
    new Sprite([".rrrrr.", "rrwwwrr", "rwwwwwr", "rrrrrrr", "rrwwwrr", ".rrrrr."], { r: "#c8453a", w: "#f4f1fa" }),
    new Sprite(["..ggg..", ".ggkgg.", "gkkkkkg", ".ggkgg.", "..ggg.."], { g: "#a8b0c4", k: "#5d6a80" }),
    new Sprite(["..b....", ".www...", "..ww...", "..wk...", "..ww...", ".wwww.."], { b: "#6b4a2a", w: "#f0e2b0", k: "#6b4a2a" }),
  ],
  // Teile: Fernseher, Reifen
  [
    new Sprite(["...k...k......", "....k.k.......", "bbbbbbbbbbbbbb", "bggggggggbbbbb", "bgwgggggGbyybb", "bggggggggbbbbb", "bggggggggbkkbb", "bggggggggbbbbb", "bggggggggbkkbb", "bbbbbbbbbbbbbb", ".bb........bb."], { b: "#b8692c", g: "#5ab0a0", w: "#d6f4ec", G: "#3f8a7c", y: "#ffd23c", k: "#4a2a18" }),
    new Sprite(["....kkkkkk....", "..kkkkkkkkkk..", ".kkkkggggkkkk.", ".kkggggggggkk.", "kkkgg....ggkkk", "kkgg......ggkk", "kkgg......ggkk", "kkkgg....ggkkk", ".kkggggggggkk.", ".kkkkggggkkkk.", "..kkkkkkkkkk..", "....kkkkkk...."], { k: "#4a4358", g: "#8a8794" }),
  ],
  // Brocken: Satellit, Kühlschrank
  [
    new Sprite(["bbbbbbb..............bbbbbbb", "bcbcbcb....gggggg....bcbcbcb", "bbbbbbb...gggggggg...bbbbbbb", "bcbcbcb..ggwwwwwwgg..bcbcbcb", "bbbbbbbkkggwggggwggkkbbbbbbb", "bcbcbcbkkggwgyygwggkkbcbcbcb", "bbbbbbbkkggwgyygwggkkbbbbbbb", "bcbcbcbkkggwggggwggkkbcbcbcb", "bbbbbbb..ggwwwwwwgg..bbbbbbb", "bcbcbcb...gggggggg...bcbcbcb", "bbbbbbb....gggggg....bbbbbbb", "............kkkk............", "..........kkkkkkkk..........", "...........wwwwww..........."], { b: "#3f6fc8", c: "#7fa8f0", g: "#c9c3d6", w: "#f4f1fa", y: "#ff9f1c", k: "#8a839c" }),
    new Sprite(["wwwwwwwwwwwwwwww", "wccccccccccccccw", "wccccccccccckccw", "wcrrcccccccckccw", "wccccccccccckccw", "wccccccccccccccw", "wwwwwwwwwwwwwwww", "wccccccccccccccw", "wccccccccccckccw", "wcccccyyccckkccw", "wccccccccccckccw", "wccccccccccckccw", "wcggccccccccccwc", "wccccccccccccccw", "wccccccccccccccw", "wccccccccccccccw", "wccccccccccccccw", "wwwwwwwwwwwwwwww", ".kk..........kk."], { w: "#e8e4f0", c: "#b8d8d0", k: "#5d6a80", r: "#d4301c", y: "#ffd23c", g: "#5a9a48" }),
  ],
];
const PIRATE = new Sprite([".......kkkk.......", ".....kkwwwwkk.....", "....kwwkwwkwwk....", "....kwwwkkwwwk....", ".gggggggggggggggg.", "gyggyggyggyggyggyg", "gggggggggggggggggg", "..gggggggggggggg..", ".....gggggggg....."], { k: "#2a1420", w: "#d6f4c8", g: "#8a5a96", y: "#ffe27a" });
const ICONS: Record<Extra, Sprite> = {
  schild: new Sprite(["bbbbbbbbb", "bwwwbwwwb", "bwwwbwwwb", "bbbbbbbbb", ".bwwbwwb.", "..bwbwb..", "...bbb..."], { b: "#2350b8", w: "#a9c8ff" }),
  faecher: new Sprite([".......rr", "....r..rr", "..r......", "rr..r..rr", "..r......", "....r..rr", ".......rr"], { r: "#8a2be2" }),
  bombe: new Sprite([".rr...rr.", ".rr...rr.", ".rr...rr.", ".rr...rr.", ".rrr.rrr.", "..rrrrr..", "...rrr..."], { r: "#d4301c" }),
};

interface Ship { x: number; y: number; vx: number; vy: number; a: number; safe: number; out: number; cooldown: number; shield: boolean; fan: number; burn: boolean }
export interface Junk { x: number; y: number; vx: number; vy: number; size: 0 | 1 | 2; look: number; spin: number; turn: number }
interface Laser { x: number; y: number; vx: number; vy: number; life: number; owner: PlayerIndex | null }

const wrap = (v: number, max: number) => ((v % max) + max) % max;
/** Kürzester Weg auch über den Bildrand. */
const across = (from: number, to: number, max: number) => wrap(to - from + max / 2, max) - max / 2;
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(across(a.x, b.x, W), across(a.y, b.y, H));

export class Weltraumschrott implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  ships: Ship[] = [];
  junk: Junk[] = [];
  lasers: Laser[] = [];
  extra: { x: number; y: number; kind: Extra; life: number } | null = null;
  pirate: { x: number; y: number; vx: number; shoot: number } | null = null;
  private pirateIn = 900;
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private pause = 0;
  private tick = 0;
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.ships = Array.from({ length: o.players }, (_, i) => this.ship(i));
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Ladung", "Load")} ${this.level}` };
  }

  private ship(i: number): Ship {
    return { x: this.o.players === 1 ? W / 2 : i ? W / 2 + 40 : W / 2 - 40, y: H / 2, vx: 0, vy: 0, a: i ? 0 : this.o.players === 1 ? -Math.PI / 2 : Math.PI, safe: SAFE, out: 0, cooldown: 0, shield: false, fan: 0, burn: false };
  }

  private startLevel(): void {
    this.level++;
    const { speed, more } = LEVELS[this.o.skill];
    const count = Math.min(2 + more + this.level, 9);
    this.junk = Array.from({ length: count }, (_, k) => {
      // Neuer Schrott kommt vom Rand, nie direkt auf die Schiffe.
      const edge = k % 2;
      const at = { x: edge ? this.o.random() * W : 0, y: edge ? 0 : this.o.random() * H };
      return this.piece(at, 2, speed * (1 + this.level * 0.05));
    });
    for (const s of this.ships) s.safe = Math.max(s.safe, 90);
  }

  private piece(at: { x: number; y: number }, size: 0 | 1 | 2, speed: number): Junk {
    const a = this.o.random() * 2 * Math.PI;
    const v = speed * (0.7 + this.o.random() * 0.6) * [1.7, 1.3, 1][size]!;
    return { x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, look: Math.floor(this.o.random() * JUNK[size]!.length), spin: this.o.random() * 32, turn: (this.o.random() - 0.5) * 0.3 };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.ships.forEach((s, i) => this.fly(s, i as PlayerIndex, inputs[i as PlayerIndex]));
    for (const j of this.junk) {
      j.x = wrap(j.x + j.vx, W);
      j.y = wrap(j.y + j.vy, H);
      j.spin += j.turn;
    }
    this.updatePirate();
    this.updateLasers();
    this.updateExtra();
    this.ships.forEach((s, i) => {
      if (s.out || s.safe > 0) return;
      const hit = this.junk.find((j) => near(s, j) < RADIUS[j.size] + 4);
      const rammed = this.pirate && near(s, this.pirate) < 14;
      if (!hit && !rammed) return;
      if (hit) this.split(hit, i as PlayerIndex);
      this.crash(s, i as PlayerIndex);
    });
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Schrottreif!", "Scrapped!"), this.score, this.o.players, t(`bis Ladung ${this.level}`, `reached load ${this.level}`));
      return;
    }
    if (!this.junk.length && !this.pirate && ++this.pause > 70) {
      this.pause = 0;
      this.o.sound("win");
      this.startLevel();
    }
  }

  private fly(s: Ship, i: PlayerIndex, input: PlayerInput): void {
    if (s.out > 0) {
      if (this.lives[i] > 0 && --s.out === 0) Object.assign(s, this.ship(i));
      return;
    }
    if (s.safe > 0) s.safe--;
    if (s.cooldown > 0) s.cooldown--;
    s.burn = false;
    if (input.analog) {
      const power = Math.hypot(input.x, input.y);
      if (power > 0.2) {
        const diff = angleTo(s.a, Math.atan2(input.y, input.x));
        s.a += clamp(diff, -TURN * 1.3, TURN * 1.3);
        s.burn = power > 0.6 && Math.abs(diff) < 0.7;
      }
    } else {
      s.a += input.x * TURN;
      s.burn = input.y < 0;
      if (input.y > 0) {
        s.vx *= 0.95;
        s.vy *= 0.95;
      }
    }
    if (s.burn) {
      s.vx += Math.cos(s.a) * THRUST;
      s.vy += Math.sin(s.a) * THRUST;
      if (this.tick % 7 === 0) this.o.sound("burn");
    }
    const v = Math.hypot(s.vx, s.vy);
    const brake = v > FASTEST ? FASTEST / v : DRAG;
    s.vx *= brake;
    s.vy *= brake;
    s.x = wrap(s.x + s.vx, W);
    s.y = wrap(s.y + s.vy, H);
    if (!input.fire || s.cooldown > 0 || this.lasers.filter((l) => l.owner === i).length >= MAX_LASERS) return;
    for (const d of s.fan > 0 ? [-0.22, 0, 0.22] : [0]) this.lasers.push({ x: s.x + Math.cos(s.a) * 8, y: s.y + Math.sin(s.a) * 8, vx: Math.cos(s.a + d) * LASER + s.vx * 0.4, vy: Math.sin(s.a + d) * LASER + s.vy * 0.4, life: LASER_LIFE, owner: i });
    if (s.fan > 0) s.fan--;
    s.cooldown = 13;
    this.o.sound("zap");
  }

  private updateLasers(): void {
    this.lasers = this.lasers.filter((l) => {
      l.x = wrap(l.x + l.vx, W);
      l.y = wrap(l.y + l.vy, H);
      if (--l.life <= 0) return false;
      if (l.owner === null) {
        const i = this.ships.findIndex((s) => !s.out && s.safe === 0 && near(s, l) < 7);
        if (i < 0) return true;
        this.crash(this.ships[i]!, i as PlayerIndex);
        return false;
      }
      if (this.pirate && near(this.pirate, l) < 11) {
        this.fx.burst(this.pirate.x, this.pirate.y, ["#ffe27a", "#8a5a96", "#ffffff"], 40, 2.8);
        this.earn(l.owner, 500);
        this.o.sound("boom");
        this.pirate = null;
        this.pirateIn = 1000 + this.o.random() * 600;
        return false;
      }
      const hit = this.junk.find((j) => near(j, l) < RADIUS[j.size] + 2);
      if (!hit) return true;
      this.earn(l.owner, POINTS[hit.size]);
      this.split(hit, l.owner);
      return false;
    });
  }

  private earn(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    if (this.score[i] < this.bonus[i]!) return;
    this.bonus[i]! += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  /** Brocken zerfallen in zwei Teile, Teile in zwei Krümel. */
  private split(j: Junk, by: PlayerIndex | null): void {
    this.junk = this.junk.filter((n) => n !== j);
    this.fx.burst(j.x, j.y, ["#c9c3d6", "#ff9f1c", "#8a839c"], 8 + j.size * 8, 1.4 + j.size * 0.5);
    this.o.sound(j.size === 2 ? "boom" : j.size === 1 ? "hit" : "clink");
    if (j.size > 0) for (let k = 0; k < 2; k++) this.junk.push(this.piece(j, (j.size - 1) as 0 | 1, LEVELS[this.o.skill].speed * (1 + this.level * 0.05)));
    if (by !== null && !this.extra && this.o.random() < 0.07) this.extra = { x: j.x, y: j.y, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, life: 600 };
  }

  private crash(s: Ship, i: PlayerIndex): void {
    if (s.shield) {
      s.shield = false;
      s.safe = 60;
      this.fx.burst(s.x, s.y, ["#a9c8ff", "#ffffff"], 20, 2.2);
      return this.o.sound("clink");
    }
    this.lives[i]--;
    s.out = 100;
    this.fx.burst(s.x, s.y, ["#ff9f1c", TEAM[i], "#fff3c4"], 44, 3);
    this.o.sound("dusted");
  }

  private updateExtra(): void {
    if (!this.extra) return;
    const i = this.ships.findIndex((s) => !s.out && near(s, this.extra!) < 13);
    if (i >= 0) this.take(this.extra.kind, i as PlayerIndex);
    if (i >= 0 || --this.extra.life <= 0) this.extra = null;
  }

  take(kind: Extra, i: PlayerIndex): void {
    const s = this.ships[i]!;
    if (kind === "schild") s.shield = true;
    else if (kind === "faecher") s.fan = 14;
    else for (const j of this.junk.filter((n) => n.size === 0)) {
      this.earn(i, POINTS[0]);
      this.split(j, null);
    }
    this.fx.burst(s.x, s.y, ["#ffe27a", "#ffffff"], 18, 1.8);
    this.o.sound("pick");
  }

  /** Ab der zweiten Ladung kreuzt ein Schrottpirat und schießt. */
  private updatePirate(): void {
    const p = this.pirate;
    if (!p) {
      if (this.level < 2 || !this.junk.length || --this.pirateIn > 0) return;
      const left = this.o.random() < 0.5;
      this.pirate = { x: left ? 0 : W - 1, y: 30 + this.o.random() * 180, vx: left ? 0.9 : -0.9, shoot: 80 };
      this.o.sound("whistle");
      return;
    }
    p.x += p.vx;
    p.y = clamp(p.y + Math.sin(this.tick / 26) * 0.7, 14, H - 14);
    if (p.x < 0 || p.x > W) {
      this.pirate = null;
      this.pirateIn = 900 + this.o.random() * 600;
      return;
    }
    if (--p.shoot > 0) return;
    p.shoot = LEVELS[this.o.skill].pirate;
    const target = this.ships.filter((s) => !s.out).sort((a, b) => near(a, p) - near(b, p))[0];
    if (!target) return;
    const a = Math.atan2(across(p.y, target.y, H), across(p.x, target.x, W)) + (this.o.random() - 0.5) * 0.5;
    this.lasers.push({ x: p.x, y: p.y, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2, life: 90, owner: null });
    this.o.sound("shoot");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.ships[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!me || me.out) return out;
    const go = (a: number, power: number, fire = false): PlayerInput => ({ x: Math.cos(a) * power, y: Math.sin(a) * power, fire, analog: true });
    // Was kommt in der nächsten Sekunde zu nah?
    let danger: Junk | null = null;
    let soonest = 42;
    for (const j of this.junk) {
      const dx = across(me.x, j.x, W);
      const dy = across(me.y, j.y, H);
      const vx = j.vx - me.vx;
      const vy = j.vy - me.vy;
      const when = clamp(-(dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, 60);
      if (when < soonest && Math.hypot(dx + vx * when, dy + vy * when) < RADIUS[j.size] + 11) {
        soonest = when;
        danger = j;
      }
    }
    const targets = [...this.junk, ...(this.pirate ? [{ ...this.pirate, vy: 0, size: 1 as const }] : [])];
    const target = danger ?? targets.sort((a, b) => near(me, a) - near(me, b))[0];
    if (!target) return out;
    const lead = near(me, target) / LASER;
    const a = Math.atan2(across(me.y, target.y + (target.vy - me.vy) * lead, H), across(me.x, target.x + (target.vx - me.vx) * lead, W));
    const aligned = Math.abs(angleTo(me.a, a)) < 0.16;
    if (danger && soonest < 16 && !aligned) return go(Math.atan2(-across(me.y, danger.y, H), -across(me.x, danger.x, W)), 1);
    // Zielen ohne Schub, nur bei weitem Weg näher heran.
    return go(a, !danger && near(me, target) > 120 && Math.hypot(me.vx, me.vy) < 0.8 ? 1 : 0.4, aligned && this.tick % 16 < 8);
  }

  /** Rekord: der Müllwagen zieht eine lange Kette Schrott zur Presse. Sonst treibt er selbst als Schrott davon. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    this.drawSpace(g, time);
    const n = this.o.players;
    for (let i = 0; i < n; i++) {
      const y = n === 2 ? 84 + i * 84 : 124;
      if (happy) {
        const lead = 60 + grow(time, 220) * 210;
        for (let k = 1; k < 7; k++) {
          const x = lead - k * 44;
          const wave = y + Math.sin(time / 18 + k) * 8;
          rect(g, "#ffe27a", x + 10, wave, 34, 1);
          big(g, JUNK[k % 3 === 0 ? 2 : 1]![(k + i) % 2]!, x, wave + 14, k % 3 ? 2 : 1.4, { steps: Math.round(Math.sin(time / 20 + k) * 3) });
        }
        if (time % 6 < 4) rect(g, "#ffe27a", lead - 32, y - 4, 10, 8);
        big(g, SHIPS[i]!, lead, y + 20, 5);
        continue;
      }
      big(g, SHIPS[i]!, W / 2 + Math.sin(time / 60 + i) * 30, y + 26, 6, { steps: Math.floor(time / 7) * (i ? -1 : 1) });
    }
    if (!happy) for (let k = 0; k < 9; k++) {
      const a = time / 130 + (k / 9) * 2 * Math.PI;
      big(g, JUNK[k % 3]![k % 2]!, W / 2 + Math.cos(a) * 130, 130 + Math.sin(a) * 88, 2, { steps: Math.floor(time / 8 + k * 5) });
    }
  }

  private drawSpace(g: CanvasRenderingContext2D, time: number): void {
    rect(g, "#141a38", 0, 0, W, H);
    for (let i = 0; i < 90; i++) rect(g, i % 5 ? "#5a6498" : "#fffdf0", wrap(((i * 0.618034) % 1) * W - time * (i % 3) * 0.06, W), ((i * 0.7548777 + (i % 7) * 0.13) % 1) * H, i % 11 ? 1 : 2, i % 11 ? 1 : 2);
    // Ringplanet
    for (let dy = -20; dy < 20; dy += 2) {
      const half = Math.sqrt(400 - dy * dy);
      rect(g, dy % 12 < 4 ? "#c8703a" : "#e09a58", 254 - half, 54 + dy, half * 2, 2);
    }
    for (let k = -34; k <= 34; k += 2) if (Math.abs(k) > 18 || k % 4 === 0) rect(g, "#f0d8a0", 254 + k, 56 - k * 0.24, 3, 2);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.drawSpace(g, this.tick);
    if (this.extra && (this.extra.life > 120 || this.extra.life % 16 > 6)) {
      rect(g, "#5a3015", this.extra.x - 8, this.extra.y - 8, 16, 16);
      rect(g, "#fff3c4", this.extra.x - 7, this.extra.y - 7, 14, 14);
      ICONS[this.extra.kind].draw(g, this.extra.x, this.extra.y);
    }
    // Was über den Rand ragt, erscheint gegenüber noch einmal.
    const around = (x: number, y: number, r: number, paint: (x: number, y: number) => void) => {
      for (const dx of [0, x < r ? W : x > W - r ? -W : 0]) for (const dy of [0, y < r ? H : y > H - r ? -H : 0]) paint(x + dx, y + dy);
    };
    for (const j of this.junk) around(j.x, j.y, 18, (x, y) => JUNK[j.size]![j.look]!.draw(g, x, y, { steps: Math.floor(j.spin) }));
    if (this.pirate) PIRATE.draw(g, this.pirate.x, this.pirate.y);
    this.ships.forEach((s, i) => {
      if (s.out || s.safe % 12 > 6) return;
      around(s.x, s.y, 12, (x, y) => {
        if (s.burn && this.tick % 4 < 3) for (let k = 0; k < 3; k++) rect(g, k ? "#ff9f1c" : "#ffe27a", x - Math.cos(s.a) * (8 + k * 3) - 2 + k / 2, y - Math.sin(s.a) * (8 + k * 3) - 2 + k / 2, 4 - k, 4 - k);
        SHIPS[i]!.draw(g, x, y, { steps: Math.round((s.a / (2 * Math.PI)) * 32) });
        if (s.shield) for (let k = 0; k < 12; k++) rect(g, k % 2 ? "#ffffff" : "#5e97ff", x + Math.cos(k * 0.524 + this.tick / 20) * 13 - 1, y + Math.sin(k * 0.524 + this.tick / 20) * 13 - 1, 2, 2);
      });
    });
    for (const l of this.lasers) {
      const c = l.owner === null ? "#b8f07a" : ["#ff8a6a", "#7fb0ff"][l.owner]!;
      for (let k = 0; k < 3; k++) rect(g, k ? c : "#ffffff", l.x - l.vx * k * 0.6 - 1, l.y - l.vy * k * 0.6 - 1, 2, 2);
    }
    this.fx.draw(g);
  }
}
