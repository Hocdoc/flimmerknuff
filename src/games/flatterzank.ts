import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop } from "../finale";
import { Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Tempo der Krähen, wie gut sie Höhe suchen, Zeit bis ein Ei schlüpft. */
const LEVELS = [
  { speed: 0.8, skill: 0.3, hatch: 780 },
  { speed: 1.05, skill: 0.55, hatch: 600 },
  { speed: 1.35, skill: 0.8, hatch: 430 },
] as const;
const GRAVITY = 0.062;
const FLAP = 1.35;
const RISE = -2.3;
const FALL = 2.4;
const SIDE = 0.07;
const FASTEST = 1.9;
const HALF = 7;
/** Der Teich mit dem Hecht. */
export const WATER = H - 16;
/** So viel höher muss man sein, um zu gewinnen. */
const EDGE = 3;
const SAFE = 150;
const EXTRA_LIFE = 5000;
const POINTS = [250, 400, 700] as const;

interface Ledge { x: number; y: number; w: number }
/** Stangen im Hühnerstall; die unterste wird mit der Zeit kürzer. */
const LEDGES: readonly Ledge[] = [
  { x: 0, y: 70, w: 62 },
  { x: 258, y: 70, w: 62 },
  { x: 112, y: 88, w: 96 },
  { x: 34, y: 138, w: 74 },
  { x: 212, y: 138, w: 74 },
  { x: 128, y: 168, w: 64 },
];
const STARTS = [100, 220] as const;
const PERCHES = [[30, 60], [290, 60], [160, 78], [70, 128], [250, 128]] as const;

const HEN = (c: string) => ({ w: "#fffdf0", s: "#d9d2c2", r: "#e0342a", y: "#ffb03c", k: "#2a1420", t: c });
const HEN_UP = ["...ww....rr...", "..wwww..rrr...", ".wwwww..wwww..", ".wwwwww.wwkwyy", "s.wwwwwwwwwwy.", "ss.wwwwttttrr.", "sssswwwwwwww..", ".ssswwwwwwww..", "...wwwwwwww...", "....yy..yy...."];
const HEN_DOWN = ["..........rr..", ".........rrr..", ".........wwww.", "s........wkwyy", "ss..wwwwwwwwy.", "ssswwwwttttrr.", ".sswwwwwwwww..", "..wwwwwwwwww..", ".wwwwwwwwww...", ".www.yy.yy....", ".ww..........."];
const HENS = TEAM.map((c) => [new Sprite(HEN_DOWN, HEN(c)), new Sprite(HEN_UP, HEN(c))] as const);
const CROW_LOOKS = [{ w: "#4a4358", s: "#2a2433", t: "#8a839c" }, { w: "#5a3a78", s: "#38204e", t: "#ffb03c" }, { w: "#8a2a3a", s: "#5a1424", t: "#ffe27a" }];
const CROWS = CROW_LOOKS.map((c) => {
  const colors = { ...c, r: c.w, y: "#ffb03c", k: "#ffffff" };
  return [new Sprite(HEN_DOWN, colors), new Sprite(HEN_UP, colors)] as const;
});

export interface Bird { x: number; y: number; vx: number; vy: number; face: 1 | -1; flap: number; safe: number; out: number; stun: number; fired: boolean }
export interface Crow extends Bird { kind: 0 | 1 | 2; goal: number; think: number }
export interface Egg { x: number; y: number; vx: number; vy: number; kind: 0 | 1 | 2; age: number }

const wrap = (v: number) => ((v % W) + W) % W;
const across = (from: number, to: number) => wrap(to - from + W / 2) - W / 2;

export class Flatterzank implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  hens: Bird[];
  crows: Crow[] = [];
  eggs: Egg[] = [];
  private queue: (0 | 1 | 2)[] = [];
  private queueIn = 0;
  private pause = 0;
  private chain = [0, 0];
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private pike = 0;
  private pikeX = 0;
  private tick = 0;
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.hens = Array.from({ length: o.players }, (_, i) => this.hen(i));
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Nacht", "Night")} ${this.level}` };
  }

  private hen(i: number): Bird {
    return { x: this.o.players === 1 ? W / 2 : STARTS[i]!, y: 155, vx: 0, vy: 0, face: i ? -1 : 1, flap: 0, safe: SAFE, out: 0, stun: 0, fired: true };
  }

  /** Der Boden schrumpft jede Nacht, zuletzt bleiben zwei Stege. */
  get ledges(): readonly Ledge[] {
    const w = Math.max(90, 260 - this.level * 25);
    return [...LEDGES, { x: (W - w) / 2, y: 208, w }];
  }

  private startLevel(): void {
    this.level++;
    const count = Math.min(2 + this.level, 8);
    this.queue = Array.from({ length: count }, (_, k) => (this.level > 4 && k % 3 === 0 ? 2 : this.level > 1 && k % 2 === 0 ? 1 : 0));
    this.queueIn = 60;
    this.chain = [0, 0];
    this.eggs = [];
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.queue.length && --this.queueIn <= 0) {
      this.queueIn = 70;
      const [x, y] = this.freePerch();
      this.crows.push({ ...this.hen(0), x, y, kind: this.queue.pop()!, goal: 60 + this.o.random() * 100, think: 0, safe: 50, vx: this.o.random() < 0.5 ? 0.6 : -0.6 });
      this.fx.burst(x, y, ["#8a839c", "#4a4358"], 14, 1.5);
    }
    this.hens.forEach((h, i) => this.updateHen(h, i as PlayerIndex, inputs[i as PlayerIndex]));
    for (const c of this.crows) this.updateCrow(c);
    this.fight();
    this.eggs = this.eggs.filter((e) => this.updateEgg(e));
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Ausgeflattert!", "Feathers everywhere!"), this.score, this.o.players, t(`bis Nacht ${this.level}`, `reached night ${this.level}`));
      return;
    }
    if (!this.queue.length && !this.crows.length && !this.eggs.length && ++this.pause > 70) {
      this.pause = 0;
      this.o.sound("win");
      this.startLevel();
    }
  }

  /** Krähen erscheinen möglichst weit weg von den Hühnern. */
  private freePerch(): readonly [number, number] {
    const room = ([x, y]: readonly [number, number]) => Math.min(...this.hens.filter((h) => !h.out).map((h) => Math.hypot(across(x, h.x), y - h.y)), 200) + this.o.random() * 60;
    return PERCHES.map((p) => ({ p, d: room(p) })).sort((a, b) => b.d - a.d)[0]!.p;
  }

  private updateHen(h: Bird, i: PlayerIndex, input: PlayerInput): void {
    if (h.out > 0) {
      if (this.lives[i] > 0 && --h.out === 0) Object.assign(h, this.hen(i));
      return;
    }
    if (h.safe > 0) h.safe--;
    if (h.stun > 0) h.stun--;
    const press = input.fire && !h.fired && h.stun === 0;
    h.fired = input.fire;
    this.fly(h, h.stun > 0 ? 0 : input.x, press, FASTEST);
    if (press) this.o.sound("flap");
    if (h.y > WATER) this.lose(h, i, true);
  }

  private fly(b: Bird, x: number, flap: boolean, fastest: number): void {
    const grounded = this.standing(b);
    if (Math.abs(x) > 0.25) {
      b.face = x > 0 ? 1 : -1;
      b.vx = clamp(b.vx + clamp(x, -1, 1) * SIDE, -fastest, fastest);
    } else b.vx *= grounded ? 0.85 : 0.99;
    if (b.flap > 0) b.flap--;
    if (flap) {
      b.vy = Math.max(RISE, b.vy - FLAP);
      b.flap = 9;
    }
    b.vy = grounded && b.vy >= 0 ? 0 : Math.min(FALL, b.vy + GRAVITY);
    b.x = wrap(b.x + b.vx);
    const before = b.y;
    b.y += b.vy;
    if (b.y < HALF + 2) {
      b.y = HALF + 2;
      b.vy = Math.abs(b.vy) * 0.5;
    }
    for (const l of this.ledges) {
      if (b.x < l.x - 4 || b.x > l.x + l.w + 4) continue;
      if (b.vy >= 0 && before + HALF <= l.y + 0.01 && b.y + HALF >= l.y) {
        b.y = l.y - HALF;
        b.vy = 0;
      } else if (b.vy < 0 && before - HALF >= l.y + 6 && b.y - HALF < l.y + 6) {
        b.y = l.y + 6 + HALF;
        b.vy = Math.abs(b.vy) * 0.6;
      }
    }
  }

  private standing(b: { x: number; y: number }): boolean {
    return this.ledges.some((l) => b.x >= l.x - 4 && b.x <= l.x + l.w + 4 && Math.abs(b.y + HALF - l.y) < 0.5);
  }

  private updateCrow(c: Crow): void {
    const level = LEVELS[this.o.skill];
    if (c.safe > 0) c.safe--;
    if (--c.think <= 0) {
      c.think = 40 + this.o.random() * 60;
      const prey = this.hens.filter((h) => !h.out).sort((a, b) => Math.abs(across(c.x, a.x)) - Math.abs(across(c.x, b.x)))[0];
      const hunts = prey && this.o.random() < level.skill * (0.6 + c.kind * 0.3);
      c.goal = hunts ? clamp(prey.y - 14, 24, 190) : 30 + this.o.random() * 160;
      if (hunts && c.kind > 0) c.face = across(c.x, prey.x) > 0 ? 1 : -1;
      else if (this.o.random() < 0.2) c.face = -c.face as 1 | -1;
    }
    const low = c.y > c.goal || c.y > WATER - 26;
    this.fly(c, c.face, low && c.vy > -0.5 && this.o.random() < 0.16, level.speed * (1 + c.kind * 0.22));
    if (c.y > WATER - 4) c.vy = RISE;
  }

  private fight(): void {
    for (const [i, h] of this.hens.entries()) {
      if (h.out) continue;
      for (const c of this.crows) {
        if (c.safe > 0 || Math.abs(across(h.x, c.x)) > 13 || Math.abs(h.y - c.y) > 12) continue;
        const lead = c.y - h.y;
        if (lead > EDGE) this.pluck(c, i as PlayerIndex, h);
        else if (lead < -EDGE && h.safe === 0) {
          this.lose(h, i as PlayerIndex, false);
          c.vy = -1;
          break;
        } else this.part(h, c);
      }
    }
    // Zwei Hühner: Das untere sieht kurz Sterne, mehr nicht.
    const [a, b] = this.hens;
    if (!a || !b || a.out || b.out || a.stun || b.stun || Math.abs(across(a.x, b.x)) > 12 || Math.abs(a.y - b.y) > 11) return;
    const lead = b.y - a.y;
    this.part(a, b);
    if (Math.abs(lead) <= EDGE) return;
    const top = lead > 0 ? 0 : 1;
    this.hens[1 - top]!.stun = 45;
    this.score[top] += 50;
    this.fx.burst(this.hens[1 - top]!.x, this.hens[1 - top]!.y, ["#ffffff", "#ffe27a"], 16, 1.8);
  }

  /** Gleich hoch: Beide prallen auseinander. */
  private part(a: Bird, b: Bird): void {
    const dir = across(a.x, b.x) > 0 ? 1 : -1;
    a.vx = -dir * 1.4;
    b.vx = dir * 1.4;
    b.face = dir;
    a.x = wrap(a.x - dir * 2);
    b.x = wrap(b.x + dir * 2);
    this.o.sound("bounce");
  }

  private pluck(c: Crow, i: PlayerIndex, h: Bird): void {
    this.crows = this.crows.filter((n) => n !== c);
    this.eggs.push({ x: c.x, y: c.y, vx: c.vx * 0.6, vy: -0.6, kind: c.kind, age: 0 });
    this.earn(i, POINTS[c.kind]);
    h.vy = -1.2;
    this.fx.burst(c.x, c.y, [CROW_LOOKS[c.kind]!.w, "#2a2433", "#ffffff"], 26, 2.2);
    this.o.sound("hit");
  }

  private earn(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    if (this.score[i] < this.bonus[i]!) return;
    this.bonus[i]! += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  private lose(h: Bird, i: PlayerIndex, wet: boolean): void {
    this.lives[i]--;
    h.out = 90;
    if (wet) {
      this.pike = 40;
      this.pikeX = h.x;
    }
    this.fx.burst(h.x, Math.min(h.y, WATER), wet ? ["#8fd0e0", "#ffffff"] : ["#ffffff", "#fffdf0", TEAM[i]], 34, 2.4);
    this.o.sound(wet ? "splash" : "dusted");
  }

  /** false = eingesammelt, versunken oder geschlüpft. */
  private updateEgg(e: Egg): boolean {
    e.age++;
    e.x = wrap(e.x + e.vx);
    e.vy = Math.min(FALL, e.vy + GRAVITY);
    const before = e.y;
    e.y += e.vy;
    for (const l of this.ledges) if (e.x > l.x - 3 && e.x < l.x + l.w + 3 && before + 4 <= l.y + 0.01 && e.y + 4 >= l.y) {
      e.y = l.y - 4;
      e.vy = e.vy > 0.6 ? -e.vy * 0.4 : 0;
      e.vx *= 0.8;
    }
    if (e.y > WATER) {
      this.fx.burst(e.x, WATER, ["#8fd0e0", "#ffffff"], 10, 1.2);
      return false;
    }
    const i = this.hens.findIndex((h) => !h.out && Math.abs(across(h.x, e.x)) < 12 && Math.abs(h.y - e.y) < 11 && e.age > 12);
    if (i >= 0) {
      // Mehrere Eier in einer Nacht bringen immer mehr.
      this.chain[i] = Math.min(this.chain[i]! + 1, 4);
      this.earn(i as PlayerIndex, 250 * this.chain[i]!);
      this.fx.burst(e.x, e.y, ["#ffe27a", "#ffffff"], 10, 1.4);
      this.o.sound("pick");
      return false;
    }
    if (e.age < LEVELS[this.o.skill].hatch) return true;
    const kind = Math.min(e.kind + 1, 2) as 0 | 1 | 2;
    this.crows.push({ ...this.hen(0), x: e.x, y: e.y - 6, vy: -1.5, kind, goal: 80, think: 60, safe: 40 });
    this.o.sound("plop");
    return false;
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.hens[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!me || me.out) return out;
    const near = (b: { x: number; y: number }) => Math.hypot(across(me.x, b.x), me.y - b.y);
    const threat = this.crows.filter((c) => c.y < me.y + EDGE && near(c) < 52).sort((a, b) => near(a) - near(b))[0];
    const goals = [...this.eggs.map((e) => ({ x: e.x, y: e.y - 2, d: near(e) * 0.8 })), ...this.crows.map((c) => ({ x: c.x + c.vx * 12, y: c.y - 15, d: near(c) }))];
    const goal = goals.sort((a, b) => a.d - b.d)[0] ?? { x: W / 2, y: 120 };
    let x = clamp(across(me.x, goal.x) / 20, -1, 1);
    let y = goal.y;
    if (threat) {
      // Wer höher ist, dem ausweichen und selbst steigen.
      x = across(me.x, threat.x) > 0 ? -1 : 1;
      y = threat.y - 24;
    }
    y = clamp(y, 18, WATER - 24);
    // Unter einer Stange kommt man nicht hoch: seitlich heraus.
    const roof = this.ledges.find((l) => l.y < me.y - 4 && l.y > y && me.y - l.y < 26 && me.x > l.x - 8 && me.x < l.x + l.w + 8);
    if (roof) x = me.x < roof.x + roof.w / 2 ? -1 : 1;
    const flap = me.y > y && me.vy > -0.9;
    return { x, y: 0, fire: flap && this.tick % 8 < 4, analog: true };
  }

  /** Rekord: Hühnerparty auf der Stange. Sonst feiern die Krähen, und das Huhn sitzt gerupft da. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    this.drawBarn(g, time);
    rect(g, "#8a5a3a", 0, 196, W, 10);
    rect(g, "#b07a50", 0, 196, W, 3);
    const n = this.o.players;
    if (happy) {
      for (let k = 0; k < 7; k++) big(g, HENS[k % 2]![Math.floor(time / 8 + k) % 2]!, 26 + k * 45, 198 - hop(time, 12, k), 1.6, { flip: k > 3 });
      for (let i = 0; i < n; i++) big(g, HENS[i]![Math.floor(time / 9) % 2]!, n === 2 ? 100 + i * 120 : W / 2, 150 - hop(time, 26, i), 6, { flip: i === 1 });
      return;
    }
    for (let k = 0; k < 6; k++) big(g, CROWS[k % 3]![Math.floor(time / 8 + k) % 2]!, 30 + k * 52, 90 + Math.sin(time / 20 + k) * 22, 2.4, { flip: k % 2 === 0 });
    for (let i = 0; i < n; i++) {
      const x = n === 2 ? 100 + i * 120 : W / 2;
      big(g, HENS[i]![0], x, 198, 5, { flip: i === 1 });
      for (let k = 0; k < 6; k++) rect(g, "#fffdf0", x - 40 + ((k * 37) % 80) + Math.sin(time / 14 + k) * 8, 90 + ((time * 0.6 + k * 40) % 106), 5, 2);
    }
  }

  private drawBarn(g: CanvasRenderingContext2D, time: number): void {
    rect(g, "#2c2548", 0, 0, W, H);
    for (let x = 0; x < W; x += 32) rect(g, "#332b54", x, 0, 16, H);
    // Mond im Fenster
    rect(g, "#5a3a2a", 136, 14, 48, 44);
    rect(g, "#46548a", 140, 18, 40, 36);
    rect(g, "#fff3c4", 150, 26, 16, 16);
    rect(g, "#fff3c4", 152, 24, 12, 20);
    rect(g, "#46548a", 160, 24, 8, 12);
    rect(g, "#5a3a2a", 158, 18, 3, 36);
    for (let i = 0; i < 26; i++) rect(g, "#4a3f70", (i * 71) % W, (i * 43 + Math.floor(time / 9)) % H, 2, 1);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.drawBarn(g, this.tick);
    for (const l of this.ledges) {
      rect(g, "#6b4226", l.x, l.y, l.w, 6);
      rect(g, "#b07a50", l.x, l.y, l.w, 2);
      for (let x = l.x + 5; x < l.x + l.w - 3; x += 14) rect(g, "#f4d06a", x, l.y - 1, 5, 2);
    }
    rect(g, "#2f7f9c", 0, WATER, W, H - WATER);
    for (let x = 0; x < W; x += 16) rect(g, "#8fd0e0", x + Math.sin(this.tick / 20 + x) * 3, WATER, 9, 1);
    // Lauernder Hecht; schnappt zu, wenn jemand hineinfällt
    if (this.pike > 0) this.pike--;
    const fx = this.pike > 0 ? this.pikeX : wrap(this.tick * 0.5);
    const up = this.pike > 0 ? Math.sin((this.pike / 40) * Math.PI) * 14 : 0;
    rect(g, "#4a7a3a", fx - 10, WATER + 5 - up, 20, 6);
    rect(g, "#6fa84e", fx - 8, WATER + 3 - up, 17, 4);
    rect(g, "#ffffff", fx + 5, WATER + 4 - up, 2, 2);
    for (const e of this.eggs) {
      const shake = e.age > LEVELS[this.o.skill].hatch - 120 && this.tick % 8 < 4 ? 1 : 0;
      rect(g, ["#e8e4d0", "#c8a8e8", "#f0a0a0"][e.kind]!, e.x - 3 + shake, e.y - 3, 6, 7);
      rect(g, ["#e8e4d0", "#c8a8e8", "#f0a0a0"][e.kind]!, e.x - 2 + shake, e.y - 4, 4, 9);
      rect(g, "#ffffff", e.x - 1 + shake, e.y - 3, 2, 2);
    }
    const both = (b: Bird, s: Sprite) => {
      for (const dx of [0, b.x < 10 ? W : b.x > W - 10 ? -W : 0]) s.draw(g, b.x + dx, b.y - 1, { flip: b.face < 0 });
    };
    for (const c of this.crows) if (c.safe % 10 < 6) both(c, CROWS[c.kind]![c.flap > 4 ? 0 : this.standing(c) ? 0 : 1]!);
    this.hens.forEach((h, i) => {
      if (h.out || h.safe % 12 > 6) return;
      both(h, HENS[i]![h.flap > 4 ? 0 : this.standing(h) ? 0 : 1]!);
      if (h.stun > 0) for (let k = 0; k < 3; k++) rect(g, "#ffe27a", h.x + Math.cos(this.tick / 5 + k * 2.1) * 9 - 1, h.y - 12 + Math.sin(this.tick / 5 + k * 2.1) * 3, 3, 3);
    });
    this.fx.draw(g);
  }
}
