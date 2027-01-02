import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop } from "../finale";
import { disc, FineBackdrop, Particles, pill, rect, TEAM } from "../gfx";
import { at, fade, INK, line, pose, shape, type G } from "../vector";

/** Je Schwierigkeit: Tempo der Geister, Geister zu Beginn, Zeit bis zum Hausgeist. */
const LEVELS = [
  { speed: 0.42, ghosts: 4, boss: 60 * 60 },
  { speed: 0.58, ghosts: 5, boss: 60 * 48 },
  { speed: 0.78, ghosts: 6, boss: 60 * 36 },
] as const;
const GRAVITY = 0.14;
const JUMP = -3.75;
const WALK = 1.35;
const FLOOR = 222;
const WALL = 10;
/** So weit und so breit zieht der Staubsauger. */
const REACH = 74;
export const BAG = 4;
const SAFE = 150;
const EXTRA_LIFE = 10000;
const EXTRA_TIME = 60 * 14;
/** Turbodüse saugt weiter, Gummistiefel machen schnell, der Wecker lässt alle Geister einschlafen. */
export const EXTRAS = ["duese", "stiefel", "wecker"] as const;
export type Extra = (typeof EXTRAS)[number];
/** Schlurfer, Flitzer und Poltergeist, der mit Tellern wirft. */
const POINTS = [100, 150, 200] as const;

type Shelf = readonly [x: number, y: number, w: number];
interface Cellar { name: string; shelves: readonly Shelf[]; wall: readonly [string, string]; wood: string; deco: "fass" | "kohle" | "glas" | "waesche" }
/** Bretter liegen höchstens 46 auseinander, so hoch springt man gerade noch. */
export const CELLARS: readonly Cellar[] = [
  { name: t("Weinkeller", "Wine Cellar"), shelves: [[WALL, 178, 84], [226, 178, 84], [84, 136, 152], [WALL, 94, 84], [226, 94, 84], [84, 54, 152]], wall: ["#5a4258", "#3c2a42"], wood: "#a8683c", deco: "fass" },
  { name: t("Kohlenkeller", "Coal Cellar"), shelves: [[70, 178, 180], [WALL, 136, 76], [234, 136, 76], [80, 94, 160], [WALL, 54, 90], [220, 54, 90]], wall: ["#4c4a5a", "#2e2c3a"], wood: "#8a8090", deco: "kohle" },
  { name: t("Vorratskammer", "Pantry"), shelves: [[WALL, 178, 60], [110, 180, 100], [250, 178, 60], [60, 136, 80], [180, 136, 80], [WALL, 94, 70], [125, 94, 70], [240, 94, 70], [70, 54, 180]], wall: ["#5c5a3c", "#3c3c28"], wood: "#c08a4c", deco: "glas" },
  { name: t("Waschküche", "Laundry Room"), shelves: [[40, 178, 100], [180, 178, 100], [WALL, 136, 70], [125, 136, 70], [240, 136, 70], [60, 94, 90], [170, 94, 90], [110, 54, 100]], wall: ["#3c6470", "#26424e"], wood: "#8ab0b8", deco: "waesche" },
  { name: t("Gewölbe", "The Vault"), shelves: [[100, 180, 120], [WALL, 140, 110], [200, 140, 110], [90, 100, 140], [WALL, 60, 100], [210, 60, 100]], wall: ["#6a3c3c", "#40242c"], wood: "#b85c3c", deco: "fass" },
  { name: t("Eiskeller", "Ice Cellar"), shelves: [[WALL, 178, 130], [180, 178, 130], [110, 136, 100], [WALL, 96, 110], [200, 96, 110], [30, 54, 80], [210, 54, 80]], wall: ["#4a648c", "#2c3c60"], wood: "#a8d4ec", deco: "glas" },
];

interface Hunter { x: number; y: number; vx: number; vy: number; dir: 1 | -1; ground: boolean; suck: boolean; fired: boolean; upped: boolean; down: number; bag: number[]; out: number; safe: number; nozzle: number; boots: number; walk: number }
export interface Ghost { x: number; y: number; vx: number; vy: number; kind: number; think: number; pull: number; sleep: number; phase: number }
interface Ball { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; ghosts: number[]; bounces: number; chain: number; life: number }
interface Plate { x: number; y: number; vx: number; vy: number }
interface Drop { x: number; y: number; vy: number; kind: Extra | "glas"; life: number }

export class Kellergeister implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level: number;
  hunters: Hunter[];
  ghosts: Ghost[] = [];
  balls: Ball[] = [];
  plates: Plate[] = [];
  drops: Drop[] = [];
  /** Der Hausgeist lässt sich nicht einsaugen, nur abhängen. */
  boss: { x: number; y: number } | null = null;
  private queue: number[] = [];
  private time = 0;
  private tick = 0;
  private done = 0;
  private caught = 0;
  private next: [number, number] = [EXTRA_LIFE, EXTRA_LIFE];
  private back = new FineBackdrop();
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = o.start ?? 1;
    this.hunters = ([0, 1] as const).slice(0, o.players).map((i) => this.hunter(i));
    this.fill();
  }

  get reached(): number {
    return this.level;
  }
  get cellar(): Cellar {
    return CELLARS[(this.level - 1) % CELLARS.length]!;
  }
  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${this.cellar.name} ${this.level}` };
  }

  private hunter(i: PlayerIndex): Hunter {
    return { x: i ? W - 60 : 60, y: FLOOR, vx: 0, vy: 0, dir: i ? -1 : 1, ground: true, suck: false, fired: true, upped: true, down: 0, bag: [], out: 0, safe: SAFE, nozzle: 0, boots: 0, walk: 0 };
  }

  private fill(): void {
    const { random, skill } = this.o;
    const count = Math.min(14, LEVELS[skill].ghosts + this.level + (this.o.players === 2 ? 2 : 0));
    const kinds = Array.from({ length: count }, (_, k) => (this.level > 2 && k % 4 === 3 ? 2 : this.level > 1 && k % 3 === 1 ? 1 : 0));
    // Nicht alle kommen gleichzeitig.
    this.queue = kinds.splice(6);
    this.ghosts = kinds.map((kind) => this.ghost(kind, 40 + random() * (W - 80), 30 + random() * 90));
    Object.assign(this, { balls: [], plates: [], drops: [], boss: null, time: 0, done: 0 });
  }

  private ghost(kind: number, x: number, y: number): Ghost {
    return { x, y, vx: this.o.random() < 0.5 ? -1 : 1, vy: 0, kind, think: 60 + this.o.random() * 120, pull: 0, sleep: 0, phase: this.o.random() * 6 };
  }

  private add(i: PlayerIndex, n: number, x?: number, y?: number): void {
    this.score[i] += n;
    if (x !== undefined && y !== undefined) this.fx.points(x, y, n);
    if (this.score[i] < this.next[i]) return;
    this.next[i] += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    if (this.done > 0) {
      this.hunters.forEach((h) => h.out === 0 && this.fall(h));
      if (--this.done > 0) return;
      this.level++;
      this.hunters.forEach((h, i) => {
        if (this.lives[i as PlayerIndex] > 0) Object.assign(h, this.hunter(i as PlayerIndex), { nozzle: h.nozzle, boots: h.boots });
      });
      this.fill();
      return;
    }
    this.time++;
    this.hunters.forEach((h, i) => this.play(h, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.haunt();
    this.balls = this.balls.filter((b) => this.roll(b));
    this.plates = this.plates.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.03;
      return p.x > WALL && p.x < W - WALL && p.y < FLOOR;
    });
    this.drops = this.drops.filter((d) => this.settle(d));
    this.hunters.forEach((h, i) => this.danger(h, i as PlayerIndex));
    if (this.queue.length && this.ghosts.length < 5 && this.time % 90 === 0) {
      this.ghosts.push(this.ghost(this.queue.shift()!, this.o.random() < 0.5 ? 24 : W - 24, 30));
      this.o.sound("puff");
    }
    if (this.time === LEVELS[this.o.skill].boss) {
      this.boss = { x: W / 2, y: -20 };
      this.o.sound("warn");
    }
    if (this.lives[0] + this.lives[1] <= 0) this.result = pointsResult(t("Ausgespukt!", "Spooked!"), this.score, this.o.players, t(`bis Keller ${this.level}`, `reached cellar ${this.level}`));
    else if (!this.ghosts.length && !this.queue.length && !this.balls.length && this.hunters.every((h) => !h.bag.length)) {
      this.done = 110;
      this.boss = null;
      const bonus = Math.max(0, 1000 - Math.floor(this.time / 60) * 15);
      this.hunters.forEach((h, i) => this.lives[i as PlayerIndex] > 0 && bonus && this.add(i as PlayerIndex, bonus, h.x, h.y - 30));
      this.o.sound("level");
    }
  }

  /** Fallen und auf Brettern landen; von unten springt man hindurch. */
  private fall(h: { x: number; y: number; vy: number; ground?: boolean; down?: number }): boolean {
    const before = h.y;
    h.vy = Math.min(4, h.vy + GRAVITY);
    h.y += h.vy;
    if (h.vy < 0) return false;
    const shelf = h.down ? undefined : this.cellar.shelves.find(([x, y, w]) => h.x > x - 4 && h.x < x + w + 4 && before <= y + 0.01 && h.y >= y);
    if (!shelf && h.y < FLOOR) return false;
    h.y = shelf ? shelf[1] : FLOOR;
    h.vy = 0;
    return true;
  }

  private play(h: Hunter, i: PlayerIndex, input: PlayerInput): void {
    if (this.lives[i] <= 0) return;
    if (h.out > 0) {
      if (--h.out === 0) Object.assign(h, this.hunter(i));
      return;
    }
    if (h.safe > 0) h.safe--;
    if (h.nozzle > 0) h.nozzle--;
    if (h.boots > 0) h.boots--;
    if (h.down > 0) h.down--;
    const dir = Math.abs(input.x) > 0.3 ? Math.sign(input.x) : 0;
    h.suck = input.fire && !h.fired;
    // Beim Saugen bleibt die Blickrichtung, und man kommt nur langsam voran.
    if (dir && !h.suck) h.dir = dir as 1 | -1;
    const goal = dir * WALK * (h.boots ? 1.35 : 1) * (h.suck ? 0.35 : 1);
    h.vx += (goal - h.vx) * (h.ground ? 0.35 : 0.12);
    h.x = clamp(h.x + h.vx, WALL + 7, W - WALL - 7);
    h.walk = dir ? h.walk + Math.abs(h.vx) : 0;
    const up = input.y < -0.5;
    if (up && !h.upped && h.ground) {
      h.vy = JUMP;
      h.ground = false;
      this.o.sound("flap");
    }
    h.upped = up;
    if (input.y > 0.6 && h.ground && h.y < FLOOR) h.down = 10;
    h.ground = this.fall(h);
    if (h.suck) this.pull(h, i);
    else if (h.bag.length && !input.fire) this.shoot(h, i);
    // Nach einem Treffer muss der Knopf erst losgelassen werden.
    if (!input.fire) h.fired = false;
  }

  private mouth(h: Hunter): [number, number] {
    return [h.x + h.dir * 15, h.y - 9];
  }

  private pull(h: Hunter, i: PlayerIndex): void {
    if (this.tick % 7 === 0) this.o.sound("mow");
    const [mx, my] = this.mouth(h);
    const reach = REACH * (h.nozzle ? 1.5 : 1);
    for (const q of this.ghosts) {
      const ahead = (q.x - mx) * h.dir;
      const side = q.y - my;
      if (h.bag.length >= BAG || ahead < -8 || ahead > reach || Math.abs(side) > 14 + ahead * 0.35) continue;
      q.pull = 4;
      const d = Math.hypot(q.x - mx, side) || 1;
      const force = 1.1 + (1 - d / reach) * 1.6;
      q.x -= ((q.x - mx) / d) * force;
      q.y -= (side / d) * force;
      if (d > 9) continue;
      q.pull = -1;
      h.bag.push(q.kind);
      this.add(i, 20);
      this.fx.burst(mx, my, ["#ffffff", "#c8e8ff"], 10, 1.4);
      this.o.sound("plop");
    }
    this.ghosts = this.ghosts.filter((q) => q.pull >= 0);
    for (const d of this.drops) {
      const ahead = (d.x - mx) * h.dir;
      if (ahead > 0 && ahead < reach && Math.abs(d.y - 6 - my) < 20) d.x -= h.dir * 1.6;
    }
    if (this.tick % 3) return;
    const far = reach * (0.5 + Math.random() * 0.5);
    this.fx.puff(mx + h.dir * far, my + (Math.random() - 0.5) * far * 0.6, "#d8ecff", 1.5, -h.dir * 3, 0, 12);
  }

  private shoot(h: Hunter, i: PlayerIndex): void {
    const [x, y] = this.mouth(h);
    this.balls.push({ x: clamp(x, WALL + 9, W - WALL - 9), y: y + 8, vx: h.dir * 3.6, vy: -0.6, owner: i, ghosts: h.bag, bounces: 0, chain: 0, life: 240 });
    h.bag = [];
    h.vx -= h.dir * 1.2;
    this.fx.burst(x, y, ["#ffffff", TEAM[i]], 16, 2);
    this.o.sound("throw");
  }

  /** false = zerplatzt; dann zählen auch die Geister darin. */
  private roll(b: Ball): boolean {
    b.x += b.vx;
    this.fall(b);
    if (this.tick % 3 === 0) this.fx.puff(b.x - b.vx, b.y - 6, "#c8e8ff", 2, 0, -0.3, 10);
    if (b.x < WALL + 8 || b.x > W - WALL - 8) {
      b.x = clamp(b.x, WALL + 8, W - WALL - 8);
      b.vx *= -1;
      b.bounces++;
      this.o.sound("bounce");
    }
    for (const q of this.ghosts) {
      if (Math.hypot(q.x - b.x, q.y - (b.y - 8)) > 17) continue;
      q.pull = -1;
      b.chain++;
      this.add(b.owner, POINTS[q.kind]! * 2 ** Math.min(4, b.chain), q.x, q.y - 10);
      this.fx.burst(q.x, q.y, ["#ffffff", "#c8e8ff", "#ffe27a"], 22, 2.4);
      this.o.sound("splat");
      this.spoil(q.x, q.y);
    }
    this.ghosts = this.ghosts.filter((q) => q.pull >= 0);
    if (--b.life > 0 && b.bounces < 3) return true;
    const sum = b.ghosts.reduce((a, k) => a + POINTS[k]!, 0) * b.ghosts.length;
    this.add(b.owner, sum, b.x, b.y - 16);
    this.fx.burst(b.x, b.y - 8, ["#ffffff", "#c8e8ff", TEAM[b.owner]], 30, 2.8);
    this.o.sound("firework");
    for (const _ of b.ghosts) this.spoil(b.x, b.y - 10);
    return false;
  }

  /** Erwischte Geister lassen Marmelade fallen, jeder fünfte ein Extra. */
  private spoil(x: number, y: number): void {
    this.caught++;
    const extra = this.caught % 5 === 0;
    this.drops.push({ x: clamp(x + (this.o.random() - 0.5) * 24, WALL + 8, W - WALL - 8), y, vy: -1.5, kind: extra ? EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]! : "glas", life: 480 });
  }

  private settle(d: Drop): boolean {
    this.fall(d);
    const i = this.hunters.findIndex((h, k) => this.lives[k as PlayerIndex] > 0 && !h.out && Math.abs(h.x - d.x) < 13 && Math.abs(h.y - d.y) < 16) as PlayerIndex;
    if ((i as number) >= 0) {
      const h = this.hunters[i]!;
      if (d.kind === "glas") this.add(i, 50, d.x, d.y - 12);
      else {
        this.add(i, 200, d.x, d.y - 12);
        if (d.kind === "duese") h.nozzle = EXTRA_TIME;
        else if (d.kind === "stiefel") h.boots = EXTRA_TIME;
        else for (const q of this.ghosts) q.sleep = 300;
      }
      this.o.sound(d.kind === "glas" ? "coin" : d.kind === "wecker" ? "freeze" : "power");
      return false;
    }
    return --d.life > 0;
  }

  private haunt(): void {
    const { random, skill } = this.o;
    const pace = LEVELS[skill].speed * (1 + Math.min(12, this.level) * 0.05);
    for (const q of this.ghosts) {
      q.phase += 0.05;
      if (q.sleep > 0) q.sleep--;
      if (q.pull > 0) q.pull--;
      if (q.pull > 0 || q.sleep > 0) continue;
      // Die letzten werden wild.
      const wild = this.ghosts.length + this.queue.length <= 2 ? 1.4 : 1;
      if (--q.think <= 0) {
        const prey = this.hunters.filter((h, i) => this.lives[i as PlayerIndex] > 0 && !h.out).sort((a, b) => Math.abs(a.x - q.x) - Math.abs(b.x - q.x))[0];
        q.think = 90 + random() * 120;
        if (prey && random() < 0.6) {
          q.vx = Math.sign(prey.x - q.x) || 1;
          q.vy = clamp((prey.y - 12 - q.y) / 60, -1, 1);
          if (q.kind === 2 && !prey.safe) {
            const d = Math.hypot(prey.x - q.x, prey.y - q.y) || 1;
            this.plates.push({ x: q.x, y: q.y, vx: ((prey.x - q.x) / d) * 1.7, vy: ((prey.y - 12 - q.y) / d) * 1.7 - 0.5 });
            this.o.sound("throw");
          }
        } else {
          q.vx = random() < 0.5 ? -1 : 1;
          q.vy = (random() - 0.5) * 1.4;
        }
      }
      const speed = pace * wild * (q.kind === 1 ? 1.5 : 1);
      q.x += q.vx * speed;
      q.y += q.vy * speed * 0.8 + Math.sin(q.phase) * 0.3;
      if (q.x < WALL + 10 || q.x > W - WALL - 10) q.vx = q.x < W / 2 ? 1 : -1;
      if (q.y < 20 || q.y > FLOOR - 10) q.vy = q.y < 100 ? Math.abs(q.vy) : -Math.abs(q.vy);
      q.x = clamp(q.x, WALL + 8, W - WALL - 8);
      q.y = clamp(q.y, 18, FLOOR - 9);
    }
    if (!this.boss) return;
    const b = this.boss;
    const prey = this.hunters.filter((h, i) => this.lives[i as PlayerIndex] > 0 && !h.out).sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
    if (!prey) return;
    const d = Math.hypot(prey.x - b.x, prey.y - 12 - b.y) || 1;
    const speed = Math.min(1.1, 0.5 + (this.time - LEVELS[skill].boss) / 4000);
    b.x += ((prey.x - b.x) / d) * speed;
    b.y += ((prey.y - 12 - b.y) / d) * speed;
  }

  private danger(h: Hunter, i: PlayerIndex): void {
    if (this.lives[i] <= 0 || h.out || h.safe) return;
    const near = (x: number, y: number, r: number) => Math.hypot(x - h.x, y - (h.y - 11)) < r;
    if (!this.ghosts.some((q) => q.pull === 0 && q.sleep === 0 && near(q.x, q.y, 13)) && !this.plates.some((p) => near(p.x, p.y, 10)) && !(this.boss && near(this.boss.x, this.boss.y, 20))) return;
    this.lives[i]--;
    h.out = 90;
    h.suck = false;
    // Der Beutel geht auf, und die Gefangenen sind wieder frei.
    for (const kind of h.bag) this.ghosts.push(this.ghost(kind, h.x, h.y - 30));
    h.bag = [];
    this.fx.burst(h.x, h.y - 12, [TEAM[i], "#ffffff", "#c9b088"], 30, 2.6, 0.04);
    this.o.sound("hit");
  }

  bot(player: PlayerIndex): PlayerInput {
    const h = this.hunters[player];
    const input = { x: 0, y: 0, fire: false, analog: true };
    if (!h || h.out || this.done) return input;
    const [mx, my] = this.mouth(h);
    const hittable = (q: Ghost, dir: number) => {
      const ahead = (q.x - h.x) * dir - 15;
      return ahead > -6 && ahead < REACH * 0.9 && Math.abs(q.y - my) < 12 + ahead * 0.3;
    };
    if (h.suck && this.ghosts.some((q) => hittable(q, h.dir)) && h.bag.length < BAG) return { ...input, fire: true };
    const close = [...this.ghosts].filter((q) => !q.sleep).sort((a, b) => Math.hypot(a.x - h.x, a.y - my) - Math.hypot(b.x - h.x, b.y - my));
    const near = close.find((q) => hittable(q, 1) || hittable(q, -1));
    if (near && !h.fired) {
      const side = Math.sign(near.x - mx) || 1;
      if (side !== h.dir && (near.x - h.x) * h.dir < 0) return { ...input, x: -h.dir };
      return { ...input, fire: true };
    }
    const flee = this.boss && Math.hypot(this.boss.x - h.x, this.boss.y - h.y) < 70 ? this.boss : null;
    const goal = this.drops.find((d) => Math.abs(d.y - h.y) < 10) ?? this.ghosts.slice().sort((a, b) => Math.hypot(a.x - h.x, (a.y - my) * 2) - Math.hypot(b.x - h.x, (b.y - my) * 2))[0];
    if (!goal) return input;
    const climb = goal.y < h.y - 34;
    let x = flee ? h.x + (h.x - flee.x) : goal.x;
    if (climb) {
      // Zum nächsten Brett, das genau eine Sprunghöhe darüber liegt
      const up = this.cellar.shelves.filter(([, y]) => h.y - y > 20 && h.y - y < 48).sort((a, b) => Math.abs(a[0] + a[2] / 2 - h.x) - Math.abs(b[0] + b[2] / 2 - h.x))[0];
      if (up) x = clamp(h.x, up[0] + 8, up[0] + up[2] - 8);
      if (up && Math.abs(x - h.x) < 6 && h.ground) return { ...input, y: h.upped ? 0 : -1 };
    }
    if (goal.y > h.y + 22 && h.ground && this.tick % 30 < 3) return { ...input, y: 1 };
    return { ...input, x: clamp((x - h.x) / 6, -1, 1), y: flee && h.ground && !h.upped ? -1 : 0 };
  }

  /** Die Geister sitzen im Einmachglas. Ohne Rekord tanzen sie um den Jäger. */
  ending(g: G, time: number, happy: boolean): void {
    this.back.draw(g, "ende", (b) => paintCellar(b, CELLARS[0]!, false));
    drawBarrel(g, 46, 222, 1.5);
    drawBarrel(g, 284, 222, 1.3);
    this.hunters.forEach((_, i) => drawHunter(g, (this.o.players === 2 ? 60 + i * 52 : 90), 222 - (happy ? hop(time, 14, i) : 0), 2.1, i as PlayerIndex, 1, happy ? 0 : Math.sin(time / 5), false));
    for (let k = 0; k < 4; k++) {
      const a = time / 40 + (k * Math.PI) / 2;
      if (happy) drawGhost(g, 214 + Math.cos(a) * 18, 168 + Math.sin(a * 1.6) * 22, k % 3, 1.1, time / 20 + k, Math.cos(a) > 0 ? 1 : -1, false);
      else drawGhost(g, 130 + Math.cos(a) * 92, 130 + Math.sin(a) * 40, k % 3, 1.6, time / 20 + k, Math.sin(a) > 0 ? -1 : 1, false);
    }
    if (!happy) return;
    at(g, 214, 166, () => {
      g.globalAlpha = 0.28;
      pill(g, "#c8f0ff", -40, -42, 80, 96, 14);
      g.globalAlpha = 1;
      shape(g, "transparent", "M-40 -28q0 -14 14 -14h52q14 0 14 14v68q0 14 -14 14h-52q-14 0 -14 -14z", "#e8faff", 2);
      pill(g, "#d4301c", -34, -56, 68, 15, 4);
      pill(g, "#fff6dc", -24, 22, 48, 18, 3);
      line(g, "#ffffff", 3, [-31, -24], [-31, 20]);
    });
  }

  draw(g: G): void {
    this.back.draw(g, this.level, (b) => paintCellar(b, this.cellar, true));
    for (const d of this.drops) if (d.life > 100 || d.life % 10 < 6) drawDrop(g, d.x, d.y, d.kind);
    this.hunters.forEach((h, i) => {
      if (this.lives[i as PlayerIndex] <= 0 || h.out) return;
      if (h.suck) {
        const [mx, my] = this.mouth(h);
        const reach = REACH * (h.nozzle ? 1.5 : 1);
        const beam = g.createLinearGradient(mx, 0, mx + h.dir * reach, 0);
        beam.addColorStop(0, "rgb(216 240 255 / 0.5)");
        beam.addColorStop(1, "rgb(216 240 255 / 0)");
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(mx, my - 4);
        g.lineTo(mx + h.dir * reach, my - 14 - reach * 0.3);
        g.lineTo(mx + h.dir * reach, my + 14 + reach * 0.3);
        g.lineTo(mx, my + 4);
        g.fill();
        for (let k = 0; k < 3; k++) {
          const f = 1 - ((this.tick / 18 + k / 3) % 1);
          g.globalAlpha = 0.5 * (1 - f);
          g.strokeStyle = "#ffffff";
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(mx + h.dir * reach * f, my, 2 + f * 3, 4 + reach * 0.32 * f, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (h.safe % 10 < 6) drawHunter(g, h.x, h.y, 1, i as PlayerIndex, h.dir, h.ground ? Math.sin(h.walk / 4) : 0.8, h.nozzle > 0, h.bag.length, h.boots > 0);
    });
    for (const q of this.ghosts) {
      g.globalAlpha = q.sleep ? 0.6 : 0.94;
      drawGhost(g, q.x + (q.pull ? Math.sin(this.tick) : 0), q.y, q.kind, q.pull ? 0.85 : 1, q.phase * 2, q.vx, q.sleep > 0);
      g.globalAlpha = 1;
    }
    for (const b of this.balls) {
      disc(g, INK, b.x, b.y - 8, 9);
      disc(g, TEAM[b.owner], b.x, b.y - 8, 8.2);
      disc(g, "#d8f0ff", b.x, b.y - 8, 6.4);
      for (let k = 0; k < 3; k++) disc(g, INK, b.x + Math.cos(b.x / 9 + k * 2.1) * 3.4, b.y - 8 + Math.sin(b.x / 9 + k * 2.1) * 3.4, 0.9);
    }
    for (const p of this.plates) {
      disc(g, "#8a94a8", p.x, p.y, 5.6, 2.8 + Math.abs(Math.sin(this.tick / 4)) * 2);
      disc(g, "#ffffff", p.x, p.y, 4.6, 2 + Math.abs(Math.sin(this.tick / 4)) * 2);
    }
    if (this.boss) drawGhost(g, this.boss.x, this.boss.y, 3, 2, this.tick / 12, this.hunters[0]!.x - this.boss.x, false);
    this.fx.draw(g);
  }
}

const SHEETS = [["#f4f8ff", "#b8c8e4"], ["#c8f4c0", "#7cc48c"], ["#ffd0dc", "#dc8aa8"], ["#8a6ab8", "#4a3078"]] as const;
/** Geist, mittig; kind 3 ist der Hausgeist. */
function drawGhost(g: G, x: number, y: number, kind: number, size: number, phase: number, look: number, asleep: boolean): void {
  pose(g, x, y, { size, flip: look < 0 }, () => {
    const [light, dark] = SHEETS[kind]!;
    const w = (k: number) => Math.sin(phase + k * 1.7) * 1.4;
    g.fillStyle = fade(g, 0, -10, 0, 11, light, dark);
    g.strokeStyle = INK;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(-8, 8 + w(0));
    g.bezierCurveTo(-9, -4, -8, -11, 0, -11);
    g.bezierCurveTo(8, -11, 9, -4, 8, 8 + w(1));
    g.quadraticCurveTo(6, 5 + w(2), 4, 9 + w(2));
    g.quadraticCurveTo(1.5, 5, 0, 9 + w(3));
    g.quadraticCurveTo(-2, 5, -4, 9 + w(4));
    g.quadraticCurveTo(-6, 5, -8, 8 + w(0));
    g.fill();
    g.stroke();
    if (asleep) {
      line(g, INK, 1.1, [-1, -3], [1.8, -3]);
      line(g, INK, 1.1, [4, -3], [6.4, -3]);
      return;
    }
    const big = kind === 3;
    for (const ex of [0.4, 5.2]) {
      disc(g, big ? "#ffe27a" : "#ffffff", ex, -3.6, 2.2, 2.8);
      disc(g, INK, ex + 0.7, -3.3, 1.1, 1.5);
    }
    if (kind === 2 || big) line(g, INK, 1.2, [-2, -7.6], [1.6, -6.2]), line(g, INK, 1.2, [7.6, -7.6], [4.2, -6.2]);
    if (kind === 1) line(g, INK, 1, [0.6, 1.4], [5, 1.4]);
    else disc(g, INK, 2.8, 1.8, kind === 2 || big ? 2.4 : 1.4, 1.8);
    if (kind === 1) shape(g, "#d4301c", "M-8 -5Q0 -9 8.3 -5L8 -8Q0 -12 -8 -8z", INK, 0.5);
    if (big) shape(g, "#ffd23c", "M-6 -10l-1 -6l4 3l3 -5l3 5l4 -3l-1 6z", INK, 0.6);
  });
}

/** Geisterjägerin mit Kopftuch und Staubsauger, Füße bei y. */
function drawHunter(g: G, x: number, y: number, size: number, i: PlayerIndex, dir: number, step: number, turbo: boolean, bag = 0, boots = false): void {
  pose(g, x, y, { size, flip: dir < 0 }, () => {
    const c = TEAM[i];
    // Staubbeutel am Rücken, er bläht sich mit jedem Geist
    disc(g, INK, -7, -13, 4.8 + bag, 6 + bag);
    disc(g, "#c8b48c", -7, -13, 4 + bag, 5.2 + bag);
    for (const [lx, s] of [[-2.4, step], [2.4, -step]] as const) {
      line(g, INK, 4, [lx, -6], [lx + s * 2.5, -1.8]);
      line(g, boots ? "#ffd23c" : "#2b2f4a", 2.8, [lx, -6], [lx + s * 2.5, -1.8]);
    }
    shape(g, c, "M-5 -16q5 -3 9 0l1 11h-11z", INK);
    shape(g, "#fff6dc", "M-1 -14h5.4l0.6 8h-6z", "", 0);
    disc(g, INK, 0.5, -20.5, 6);
    disc(g, "#f0b98a", 0.5, -20.5, 5.3);
    shape(g, c, "M-5.5 -19q-1 -8 6 -8t6 6q-6 -2 -12 2z", INK, 0.7);
    for (let k = 0; k < 3; k++) disc(g, "#ffffff", -2.5 + k * 3, -24.5 + (k % 2), 0.7);
    disc(g, INK, 2.8, -20.3, 0.9);
    disc(g, INK, 5.3, -20.3, 0.7);
    line(g, INK, 4.8, [1, -12], [8, -9], [13, -9]);
    line(g, turbo ? "#ffd23c" : "#8a94a8", 3.4, [1, -12], [8, -9], [13, -9]);
    shape(g, turbo ? "#ff9f1c" : "#5a6478", "M12 -12l4 -2v10l-4 -2z", INK, 0.7);
    disc(g, "#f0b98a", 6, -9.5, 1.9);
  });
}

function drawDrop(g: G, x: number, y: number, kind: Drop["kind"]): void {
  at(g, x, y, () => {
    if (kind === "glas") {
      pill(g, INK, -5.5, -11.5, 11, 12, 2.5);
      pill(g, "#d4304c", -4.8, -9, 9.6, 9, 2);
      pill(g, "#ff8a98", -4, -8, 2, 6, 1);
      pill(g, "#fff6dc", -5, -12, 10, 3.4, 1);
      return;
    }
    pill(g, "#5a3015", -8, -16.5, 16, 16.5, 3);
    pill(g, "#fff3c4", -7, -15.5, 14, 14.5, 2.4);
    if (kind === "duese") shape(g, "#ff9f1c", "M-5 -10l5 0l4 -3v9l-4 -3l-5 0z", INK, 0.8);
    else if (kind === "stiefel") shape(g, "#ffd23c", "M-3 -14h5v7q4 1 4 4h-9z", INK, 0.8);
    else {
      disc(g, INK, 0, -8, 5);
      disc(g, "#ffffff", 0, -8, 4);
      line(g, INK, 1, [0, -11], [0, -8], [2.2, -7]);
    }
  });
}

function drawBarrel(g: G, x: number, y: number, size: number): void {
  pose(g, x, y, { size }, () => {
    shape(g, "#9a5c30", "M-13 0Q-18 -17 -13 -34H13Q18 -17 13 0z", INK);
    for (const px of [-7, 0, 7]) line(g, "#7a4420", 0.8, [px, -33], [px * 1.2, -17], [px, -1]);
    for (const py of [-27, -8]) line(g, "#5a6478", 2.6, [-14.6, py], [14.6, py]);
    disc(g, "#e8c068", 0, -4, 1.8);
  });
}

function paintCellar(g: G, c: Cellar, shelves: boolean): void {
  g.fillStyle = fade(g, 0, 0, 0, H, ...c.wall);
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 15) for (let x = (y / 15) % 2 ? -14 : 0; x < W; x += 28) {
    g.globalAlpha = (x * 7 + y * 3) % 5 < 2 ? 0.1 : 0.05;
    pill(g, "#ffffff", x + 0.7, y + 0.7, 26.6, 13.6, 2.5);
  }
  // Gewölbebögen
  g.globalAlpha = 0.2;
  for (const x of [60, 160, 260]) shape(g, "#0c0614", `M${x - 36} 222V${150}Q${x - 36} 112 ${x} 112T${x + 36} 150V222z`);
  g.globalAlpha = 1;
  for (const x of [60, 260]) {
    const glow = g.createRadialGradient(x, 26, 2, x, 26, 70);
    glow.addColorStop(0, "rgb(255 220 130 / 0.5)");
    glow.addColorStop(1, "rgb(255 220 130 / 0)");
    g.fillStyle = glow;
    g.fillRect(x - 70, 0, 140, 100);
    line(g, INK, 1, [x, 0], [x, 20]);
    disc(g, "#fff3c4", x, 24, 4);
  }
  if (c.deco === "waesche" && shelves) {
    line(g, "#d8ecff", 0.8, [WALL, 24], [160, 32], [W - WALL, 24]);
    for (let k = 0; k < 7; k++) pill(g, ["#fff6dc", "#e88a70", "#9cc4f0"][k % 3]!, 92 + k * 22, 30, 12, 14 + (k % 3) * 3, [0, 0, 2, 2]);
  }
  const spots = [[30, 222], [290, 222], [160, 222]] as const;
  spots.forEach(([x, y], k) => {
    g.globalAlpha = 0.75;
    if (c.deco === "fass") drawBarrel(g, x, y, 0.8);
    else if (c.deco === "kohle") for (let n = 0; n < 12; n++) disc(g, n % 3 ? "#1b1822" : "#34303e", x - 20 + ((n * 11) % 40), y - ((n * 5) % 13), 5);
    else if (c.deco === "glas") for (let n = 0; n < 4; n++) drawDrop(g, x - 18 + n * 12, y, "glas");
    else {
      pill(g, INK, x - 15, y - 32, 30, 32, 4);
      pill(g, "#dfe8f0", x - 14, y - 31, 28, 31, 3);
      disc(g, INK, x, y - 14, 9);
      disc(g, k % 2 ? "#6ab0d8" : "#8ac8e8", x, y - 14, 7.5);
    }
    g.globalAlpha = 1;
  });
  rect(g, c.wall[1], 0, 0, WALL, H);
  rect(g, c.wall[1], W - WALL, 0, WALL, H);
  rect(g, "#1b1020", WALL - 1, 0, 1, H);
  rect(g, "#1b1020", W - WALL, 0, 1, H);
  g.fillStyle = fade(g, 0, FLOOR, 0, H, "#8a7a80", "#3c3040");
  g.fillRect(0, FLOOR, W, H - FLOOR);
  rect(g, "#b8a8a4", 0, FLOOR, W, 1.7);
  for (let x = 12; x < W; x += 34) rect(g, "#3c3040", x, FLOOR + 2, 0.7, 16);
  if (!shelves) return;
  for (const [x, y, w] of c.shelves) {
    g.globalAlpha = 0.3;
    pill(g, "#0c0614", x + 2, y + 5, w, 6, 2);
    g.globalAlpha = 1;
    pill(g, INK, x - 0.7, y - 0.7, w + 1.4, 8.4, 2);
    pill(g, c.wood, x, y, w, 7, 1.6);
    g.globalAlpha = 0.4;
    pill(g, "#ffffff", x + 1, y + 0.4, w - 2, 1.7, 0.8);
    g.globalAlpha = 1;
    for (let k = 8; k < w - 6; k += 17) line(g, INK, 0.4, [x + k, y + 4], [x + k + 9, y + 4]);
  }
}
