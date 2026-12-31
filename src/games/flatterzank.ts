import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Tempo der Krähen, wie gut sie Höhe suchen, Zeit bis ein Ei schlüpft und bis der Uhu kommt. */
const LEVELS = [
  { speed: 0.8, skill: 0.3, hatch: 780, owl: 3000 },
  { speed: 1.05, skill: 0.55, hatch: 600, owl: 2400 },
  { speed: 1.35, skill: 0.8, hatch: 430, owl: 1800 },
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
/** Drei Sorten Krähen und die diebische Elster. */
const POINTS = [250, 400, 700, 300] as const;
const MAGPIE = 3;
const OWL_POINTS = 1000;
/** Mais macht golden und unschlagbar, der Reifen rettet einmal aus dem Teich, der Korb holt alle Eier, beim Wecker erstarren die Krähen. */
export const EXTRAS = ["mais", "reifen", "korb", "wecker"] as const;
export type Extra = (typeof EXTRAS)[number];
const DROP_RATE = 0.12;
const GOLD = 540;
const BASKET = 600;
const FROZEN = 270;
/** Morsche Bretter halten so lange, dann fehlen sie eine Weile. */
const CREAK = 70;
const GONE = 260;

/** sway: schwebt so weit hin und her. Eis ist glatt, morsche Bretter brechen. */
interface Ledge { x: number; y: number; w: number; sway?: number; kind?: "eis" | "morsch" }
interface Stall { name: string; ledges: readonly Ledge[]; perches: readonly (readonly [number, number])[]; drafts?: readonly { x: number; w: number }[] }
/** Jede Nacht ein anderer Ort. Ganz unten liegt überall noch ein Steg, der mit der Zeit kürzer wird. */
export const STALLS: readonly Stall[] = [
  { name: "stall", ledges: [{ x: 0, y: 70, w: 62 }, { x: 258, y: 70, w: 62 }, { x: 112, y: 88, w: 96 }, { x: 34, y: 138, w: 74 }, { x: 212, y: 138, w: 74 }, { x: 128, y: 168, w: 64 }], perches: [[30, 60], [290, 60], [160, 78], [70, 128], [250, 128]] },
  { name: "heuboden", ledges: [{ x: 66, y: 74, w: 66 }, { x: 188, y: 74, w: 66 }, { x: 0, y: 112, w: 48 }, { x: 272, y: 112, w: 48 }, { x: 116, y: 126, w: 88 }, { x: 36, y: 170, w: 58 }, { x: 226, y: 170, w: 58 }], perches: [[98, 64], [222, 64], [20, 102], [300, 102], [160, 116]] },
  { name: "weide", ledges: [{ x: 0, y: 62, w: 76 }, { x: 176, y: 72, w: 64 }, { x: 88, y: 108, w: 58 }, { x: 254, y: 112, w: 66 }, { x: 0, y: 146, w: 66 }, { x: 178, y: 166, w: 56 }], perches: [[36, 52], [208, 62], [116, 98], [290, 102], [30, 136]] },
  { name: "muehle", ledges: [{ x: 128, y: 62, w: 64 }, { x: 58, y: 98, w: 52, sway: 38 }, { x: 210, y: 98, w: 52, sway: -38 }, { x: 0, y: 144, w: 54 }, { x: 266, y: 144, w: 54 }, { x: 132, y: 168, w: 56, sway: 56 }], perches: [[160, 52], [26, 134], [294, 134], [84, 70], [236, 70]] },
  { name: "winter", ledges: [{ x: 108, y: 64, w: 104, kind: "eis" }, { x: 0, y: 90, w: 72, kind: "eis" }, { x: 248, y: 90, w: 72, kind: "eis" }, { x: 72, y: 132, w: 62, kind: "eis" }, { x: 186, y: 132, w: 62, kind: "eis" }, { x: 130, y: 172, w: 60 }], perches: [[160, 54], [34, 80], [286, 80], [100, 122], [220, 122]] },
  { name: "ruine", ledges: [{ x: 26, y: 72, w: 64, kind: "morsch" }, { x: 130, y: 66, w: 60 }, { x: 230, y: 72, w: 64, kind: "morsch" }, { x: 0, y: 122, w: 54 }, { x: 266, y: 122, w: 54 }, { x: 88, y: 128, w: 52, kind: "morsch" }, { x: 180, y: 128, w: 52, kind: "morsch" }, { x: 130, y: 172, w: 60 }], perches: [[58, 62], [160, 56], [262, 62], [26, 112], [294, 112]] },
  { name: "gewaechshaus", ledges: [{ x: 118, y: 60, w: 84 }, { x: 24, y: 104, w: 56 }, { x: 240, y: 104, w: 56 }, { x: 122, y: 122, w: 76 }, { x: 0, y: 160, w: 54 }, { x: 266, y: 160, w: 54 }], perches: [[160, 50], [52, 94], [268, 94], [160, 112], [26, 150]], drafts: [{ x: 86, w: 28 }, { x: 206, w: 28 }] },
  { name: "hafen", ledges: [{ x: 44, y: 70, w: 62, sway: 18 }, { x: 214, y: 70, w: 62, sway: 18 }, { x: 128, y: 104, w: 64, sway: -24 }, { x: 14, y: 146, w: 60, kind: "morsch" }, { x: 246, y: 146, w: 60, kind: "morsch" }, { x: 130, y: 170, w: 60, sway: 14 }], perches: [[76, 44], [244, 44], [160, 78], [40, 136], [280, 136]] },
];
const STARTS = [100, 220] as const;

const HEN = (c: string) => ({ w: "#fffdf0", s: "#d9d2c2", r: "#e0342a", y: "#ffb03c", k: "#2a1420", t: c });
const HEN_UP = ["...ww....rr...", "..wwww..rrr...", ".wwwww..wwww..", ".wwwwww.wwkwyy", "s.wwwwwwwwwwy.", "ss.wwwwttttrr.", "sssswwwwwwww..", ".ssswwwwwwww..", "...wwwwwwww...", "....yy..yy...."];
const HEN_DOWN = ["..........rr..", ".........rrr..", ".........wwww.", "s........wkwyy", "ss..wwwwwwwwy.", "ssswwwwttttrr.", ".sswwwwwwwww..", "..wwwwwwwwww..", ".wwwwwwwwww...", ".www.yy.yy....", ".ww..........."];
const HENS = TEAM.map((c) => [new Sprite(HEN_DOWN, HEN(c)), new Sprite(HEN_UP, HEN(c))] as const);
const CROW_LOOKS = [{ w: "#6c6582", s: "#453f56", t: "#a8a0bc" }, { w: "#5a3a78", s: "#38204e", t: "#ffb03c" }, { w: "#8a2a3a", s: "#5a1424", t: "#ffe27a" }, { w: "#262c42", s: "#5e8fe0", t: "#ffffff" }];
const CROWS = CROW_LOOKS.map((c) => {
  const colors = { ...c, r: c.w, y: "#ffb03c", k: "#ffffff" };
  return [new Sprite(HEN_DOWN, colors), new Sprite(HEN_UP, colors)] as const;
});

const GOLDEN = TEAM.map((c) => [HEN_DOWN, HEN_UP].map((f) => new Sprite(f, { ...HEN(c), w: "#ffd23c", s: "#e0902c" })));
const OWL = [
  ["........b.", "........bb", "bb......bb", "bbb.....by", "bdbb...byy", "bdbdbb.byk", ".bdbdbbbyy", ".bbdbdbbbb", "..bbdbdbww", "...bbdbbwd", "....bbbbww", "......bbwd", ".......bww", "........yy"],
  ["........b.", "........bb", "........bb", "........by", ".......byy", "....bbbbyk", "..bbbdbbyy", ".bbdbdbbbb", "bbdbdbbbww", "bdbdbb.bwd", "bdbb...bww", "bbb....bwd", "bb.....bww", "........yy"],
].map((f) => new Sprite(mirror(f.map((l) => `${l}${l.at(-1) === "k" ? "b" : l.at(-1)}`)), { b: "#a8703c", d: "#6b4226", y: "#ffc24b", k: "#2a1420", w: "#f0dcb0" }));
const ICONS: Record<Extra, Sprite> = {
  mais: new Sprite(["...yyy...", "..yYyYy..", "..YyYyY..", "g.yYyYy.g", "g.YyYyY.g", "gg.YyY.gg", "ggg.y.ggg", ".gggGggg.", "..ggGgg..", "...gGg..."], { y: "#ffd23c", Y: "#f0a828", g: "#5a9a48", G: "#3a7030" }),
  reifen: new Sprite(["..rrwwrr..", ".rrrwwrrr.", "rrr....rrr", "rr......rr", "ww......ww", "ww......ww", "rr......rr", "rrr....rrr", ".rrrwwrrr.", "..rrwwrr.."], { r: "#e0342a", w: "#fffdf0" }),
  korb: new Sprite(["...bbbb...", "..b....b..", ".b.wwww.b.", ".bwwwwwwb.", "bBbBbBbBbB", "BbBbBbBbBb", ".bBbBbBbB.", ".BbBbBbBb.", "..bBbBbB.."], { b: "#a8683c", B: "#d99a5c", w: "#fffdf0" }),
  wecker: new Sprite([".rr...rr.", "rr.rrr.rr", "..rwwwr..", ".rwwkwwr.", ".rwwkwwr.", ".rwwkkwr.", ".rwwwwwr.", "..rwwwr..", ".r.rrr.r."], { r: "#8a2be2", w: "#fffdf0", k: "#2a1420" }),
};

export interface Bird { x: number; y: number; vx: number; vy: number; face: 1 | -1; flap: number; safe: number; out: number; stun: number; fired: boolean; gold: number; ring: boolean; basket: number }
export interface Crow extends Bird { kind: 0 | 1 | 2 | 3; goal: number; think: number }
export interface Egg { x: number; y: number; vx: number; vy: number; kind: 0 | 1 | 2; age: number }

interface Treat { x: number; y: number; vx: number; vy: number; kind: Extra; age: number }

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
  extra: Treat | null = null;
  /** Kommt, wenn eine Nacht zu lange dauert. */
  owl: { x: number; y: number; vx: number; vy: number; shy: number } | null = null;
  private owlIn = 0;
  /** Was die Elster gestohlen hat, und wie lange sie noch bleibt. */
  private loot: Extra = "mais";
  private magpie = 0;
  /** So lange sind die Krähen noch starr. */
  frozen = 0;
  /** Zustand morscher Bretter: über 0 knarrt es, unter 0 fehlt es. */
  private rot: number[] = [];
  ledges: readonly (Ledge & { index: number; dx: number })[] = [];
  private backdrop = new Backdrop();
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
    this.level = (o.start ?? 1) - 1;
    this.startLevel();
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Nacht", "Night")} ${this.level}` };
  }

  private hen(i: number): Bird {
    return { x: this.o.players === 1 ? W / 2 : STARTS[i]!, y: 155, vx: 0, vy: 0, face: i ? -1 : 1, flap: 0, safe: SAFE, out: 0, stun: 0, fired: true, gold: 0, ring: false, basket: 0 };
  }

  get stall(): Stall {
    return STALLS[(this.level - 1) % STALLS.length]!;
  }

  /** Wo die Bretter in diesem Schritt liegen. Der Boden schrumpft jede Nacht ein Stück. */
  private layLedges(): void {
    const w = Math.max(140, 260 - this.level * 25);
    const offset = (l: Ledge, tick: number) => (l.sway ?? 0) * Math.sin(tick / 95);
    this.ledges = [...this.stall.ledges, { x: (W - w) / 2, y: 208, w }].flatMap((l: Ledge, index) => ((this.rot[index] ?? 0) < 0 ? [] : [{ ...l, x: l.x + offset(l, this.tick), dx: offset(l, this.tick) - offset(l, this.tick - 1), index }]));
  }

  private startLevel(): void {
    this.level++;
    const count = Math.min(2 + this.level, 8);
    this.queue = Array.from({ length: count }, (_, k) => (this.level > 4 && k % 3 === 0 ? 2 : this.level > 1 && k % 2 === 0 ? 1 : 0));
    this.queueIn = 60;
    this.chain = [0, 0];
    this.eggs = [];
    this.crows = [];
    this.extra = null;
    this.owl = null;
    this.owlIn = LEVELS[this.o.skill].owl;
    this.magpie = -400 - this.o.random() * 300;
    this.rot = this.stall.ledges.map(() => 0);
    this.layLedges();
    // Wer gerade flattert, soll nicht in einem neuen Brett stecken.
    this.hens.forEach((h, i) => !h.out && Object.assign(h, { x: this.hen(i).x, y: this.hen(i).y, vx: 0, vy: 0, safe: Math.max(h.safe, 90) }));
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.pike > 0) this.pike--;
    if (this.result) return;
    this.updateLedges();
    if (this.queue.length && --this.queueIn <= 0) {
      this.queueIn = 70;
      const [x, y] = this.freePerch();
      this.crows.push({ ...this.hen(0), x, y, kind: this.queue.pop()!, goal: 60 + this.o.random() * 100, think: 0, safe: 50, vx: this.o.random() < 0.5 ? 0.6 : -0.6 });
      this.fx.burst(x, y, ["#8a839c", "#4a4358"], 14, 1.5);
    }
    this.hens.forEach((h, i) => this.updateHen(h, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.frozen > 0) this.frozen--;
    else for (const c of this.crows) this.updateCrow(c);
    this.updateMagpie();
    this.fight();
    this.updateOwl();
    this.updateExtra();
    this.eggs = this.eggs.filter((e) => this.updateEgg(e));
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Ausgeflattert!", "Feathers everywhere!"), this.score, this.o.players, t(`bis Nacht ${this.level}`, `reached night ${this.level}`));
      return;
    }
    if (!this.queue.length && this.crows.every((c) => c.kind === MAGPIE) && !this.eggs.length && ++this.pause > 70) {
      this.pause = 0;
      this.o.sound("level");
      this.startLevel();
    }
  }

  /** Krähen erscheinen möglichst weit weg von den Hühnern. */
  private freePerch(): readonly [number, number] {
    const room = ([x, y]: readonly [number, number]) => Math.min(...this.hens.filter((h) => !h.out).map((h) => Math.hypot(across(x, h.x), y - h.y)), 200) + this.o.random() * 60;
    return this.stall.perches.map((p) => ({ p, d: room(p) })).sort((a, b) => b.d - a.d)[0]!.p;
  }

  /** Bretter schweben, und morsche brechen unter jedem, der zu lange darauf sitzt. */
  private updateLedges(): void {
    this.stall.ledges.forEach((l, i) => {
      if (l.kind !== "morsch") return;
      const now = this.rot[i]!;
      if (now < 0) return void this.rot[i]!++;
      const loaded = this.hens.some((h) => !h.out && this.standing(h)?.index === i);
      this.rot[i] = loaded ? now + 1 : Math.max(0, now - 1);
      if (loaded && now === 20) this.o.sound("tick");
      if (this.rot[i]! < CREAK) return;
      this.rot[i] = -GONE;
      for (let x = l.x + 6; x < l.x + l.w; x += 12) this.fx.burst(x, l.y + 3, ["#8a5a3a", "#b07a50"], 5, 1.3, 0.09);
      this.o.sound("crunch");
    });
    this.layLedges();
  }

  /** Einmal pro Nacht kommt die Elster mit Diebesgut vorbei. Sie tut niemandem etwas, ist aber flink. */
  private updateMagpie(): void {
    if (++this.magpie === 0) {
      const left = this.o.random() < 0.5;
      this.loot = EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!;
      this.crows.push({ ...this.hen(0), x: left ? 2 : W - 2, y: 40 + this.o.random() * 60, face: left ? 1 : -1, kind: MAGPIE, goal: 60 + this.o.random() * 80, think: 90, safe: 0 });
      this.o.sound("whistle");
    }
    if (this.magpie > 1100) this.crows = this.crows.filter((c) => c.kind !== MAGPIE || (c.x > 6 && c.x < W - 6));
  }

  /** Der Uhu sucht sich das nächste Huhn; nur ein Tritt von weit oben vertreibt ihn. */
  private updateOwl(): void {
    const o = this.owl;
    if (!o) {
      if (--this.owlIn > 0 || !(this.crows.length || this.queue.length || this.eggs.length)) return;
      this.owl = { x: this.o.random() < 0.5 ? 0 : W - 1, y: 40, vx: 0, vy: 0, shy: 60 };
      this.o.sound("warn");
      return;
    }
    const prey = this.hens.filter((h) => !h.out).sort((a, b) => Math.abs(across(o.x, a.x)) - Math.abs(across(o.x, b.x)))[0];
    if (o.shy > 0) o.shy--;
    const away = o.shy > 0 || !prey;
    const speed = 1 + this.o.skill * 0.15;
    o.vx = clamp(o.vx + (away ? Math.sign(o.vx || 1) : Math.sign(across(o.x, prey.x))) * 0.035, -speed, speed);
    o.vy = clamp(o.vy + Math.sign((away ? 36 : prey.y - 8) - o.y) * 0.03, -0.8, 0.8);
    o.x = wrap(o.x + o.vx);
    o.y = clamp(o.y + o.vy, 16, WATER - 20);
    for (const [i, h] of this.hens.entries()) {
      if (h.out || Math.abs(across(h.x, o.x)) > 16 || Math.abs(h.y - o.y) > 14) continue;
      if (h.gold > 0 || o.y - h.y > EDGE * 2) {
        this.earn(i as PlayerIndex, OWL_POINTS);
        this.fx.points(o.x, o.y - 8, OWL_POINTS);
        this.fx.burst(o.x, o.y, ["#a8703c", "#f0dcb0", "#6b4226"], 44, 2.8, 0.02);
        this.o.sound("boom");
        h.vy = -1.8;
        this.owl = null;
        this.owlIn = LEVELS[this.o.skill].owl;
        return;
      }
      if (h.safe > 0 || o.shy > 0) continue;
      this.lose(h, i as PlayerIndex, false);
      o.shy = 200;
    }
  }

  private updateExtra(): void {
    const e = this.extra;
    if (!e) return;
    const i = this.hens.findIndex((h) => !h.out && Math.abs(across(h.x, e.x)) < 15 && Math.abs(h.y - e.y) < 14 && e.age > 12);
    if (i >= 0) this.take(e.kind, i as PlayerIndex);
    if (i >= 0 || e.age > 800 || !this.settle(e, 0.7)) this.extra = null;
  }

  take(kind: Extra, i: PlayerIndex): void {
    const h = this.hens[i]!;
    if (kind === "mais") h.gold = GOLD;
    else if (kind === "reifen") h.ring = true;
    else if (kind === "wecker") this.frozen = FROZEN;
    else {
      h.basket = BASKET;
      for (const e of this.eggs) this.collect(e, i);
      this.eggs = [];
    }
    this.fx.burst(h.x, h.y, ["#ffe27a", "#ffffff"], 20, 2);
    this.o.sound(kind === "wecker" ? "freeze" : "power");
  }

  private updateHen(h: Bird, i: PlayerIndex, input: PlayerInput): void {
    if (h.out > 0) {
      if (this.lives[i] > 0 && --h.out === 0) Object.assign(h, this.hen(i));
      return;
    }
    if (h.safe > 0) h.safe--;
    if (h.stun > 0) h.stun--;
    if (h.gold > 0) h.gold--;
    if (h.basket > 0) h.basket--;
    if (h.gold > 0 && this.tick % 4 === 0) this.fx.puff(h.x - h.face * 7, h.y, "#ffe27a", 2, 0, 0.2, 20);
    const press = input.fire && !h.fired && h.stun === 0;
    h.fired = input.fire;
    this.fly(h, h.stun > 0 ? 0 : input.x, press, FASTEST);
    if (press) {
      this.o.sound("flap");
      if (this.tick % 3 === 0) this.fx.puff(h.x - h.face * 5, h.y + 4, "#fffdf0", 2, -h.vx * 0.3, 0.5, 26);
    }
    if (h.y <= WATER) return;
    if (!h.ring) return this.lose(h, i, true);
    h.ring = false;
    Object.assign(h, { y: WATER - 2, vy: RISE * 1.25, safe: Math.max(h.safe, 60) });
    this.fx.burst(h.x, WATER, ["#8fd0e0", "#ffffff", "#e0342a"], 26, 2.4);
    this.o.sound("splash");
  }

  private fly(b: Bird, x: number, flap: boolean, fastest: number): void {
    const floor = this.standing(b);
    const grounded = floor !== undefined;
    if (floor) b.x = wrap(b.x + floor.dx);
    if (Math.abs(x) > 0.25) {
      b.face = x > 0 ? 1 : -1;
      b.vx = clamp(b.vx + clamp(x, -1, 1) * SIDE, -fastest, fastest);
    } else b.vx *= !floor || floor.kind === "eis" ? 0.99 : 0.85;
    if (b.flap > 0) b.flap--;
    if (flap) {
      b.vy = Math.max(RISE, b.vy - FLAP);
      b.flap = 9;
    }
    b.vy = grounded && b.vy >= 0 ? 0 : Math.min(FALL, b.vy + GRAVITY);
    // Warme Luft trägt nach oben.
    if (this.stall.drafts?.some((d) => b.x > d.x && b.x < d.x + d.w) && b.vy > -1.3) b.vy -= GRAVITY * 1.8;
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

  private standing(b: { x: number; y: number }) {
    return this.ledges.find((l) => b.x >= l.x - 4 && b.x <= l.x + l.w + 4 && Math.abs(b.y + HALF - l.y) < 0.5);
  }

  private updateCrow(c: Crow): void {
    const level = LEVELS[this.o.skill];
    if (c.safe > 0) c.safe--;
    if (--c.think <= 0) {
      c.think = 40 + this.o.random() * 60;
      const prey = this.hens.filter((h) => !h.out).sort((a, b) => Math.abs(across(c.x, a.x)) - Math.abs(across(c.x, b.x)))[0];
      if (c.kind === MAGPIE) {
        c.goal = 30 + this.o.random() * 130;
        return;
      }
      const hunts = prey && this.o.random() < level.skill * (0.6 + c.kind * 0.3);
      c.goal = hunts ? clamp(prey.y - 14, 24, 190) : 30 + this.o.random() * 160;
      if (hunts && c.kind > 0) c.face = across(c.x, prey.x) > 0 ? 1 : -1;
      else if (this.o.random() < 0.2) c.face = -c.face as 1 | -1;
    }
    const low = c.y > c.goal || c.y > WATER - 26;
    this.fly(c, c.face, low && c.vy > -0.5 && this.o.random() < 0.16, level.speed * (1 + c.kind * 0.22) * (c.kind === MAGPIE ? 0.85 : 1));
    if (c.y > WATER - 4) c.vy = RISE;
  }

  private fight(): void {
    for (const [i, h] of this.hens.entries()) {
      if (h.out) continue;
      for (const c of this.crows) {
        if (c.safe > 0 || Math.abs(across(h.x, c.x)) > 13 || Math.abs(h.y - c.y) > 12) continue;
        const lead = c.y - h.y;
        if (lead > EDGE || h.gold > 0) this.pluck(c, i as PlayerIndex, h);
        else if (lead < -EDGE && h.safe === 0 && c.kind !== MAGPIE) {
          this.lose(h, i as PlayerIndex, false);
          c.vy = -1;
          break;
        } else if (h.safe === 0) this.part(h, c);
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
    this.earn(top, 50);
    this.fx.points(this.hens[top]!.x, this.hens[top]!.y - 8, 50);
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
    this.earn(i, POINTS[c.kind]);
    this.fx.points(c.x, c.y - 8, POINTS[c.kind]);
    if (c.kind === MAGPIE) this.extra = { x: c.x, y: c.y, vx: 0, vy: 0, kind: this.loot, age: 0 };
    else {
      const egg: Egg = { x: c.x, y: c.y, vx: c.vx * 0.6, vy: -0.6, kind: c.kind, age: 0 };
      if (h.basket > 0) this.collect(egg, i);
      else this.eggs.push(egg);
      if (!this.extra && this.o.random() < DROP_RATE) this.extra = { x: c.x, y: c.y - 6, vx: -c.vx * 0.4, vy: -1, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, age: 0 };
    }
    h.vy = -1.2;
    this.fx.burst(c.x, c.y, [CROW_LOOKS[c.kind]!.w, "#2a2433", "#ffffff"], 26, 2.2, 0.02);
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

  /** Fällt, hüpft und bleibt auf Brettern liegen; false = versunken. */
  private settle(e: { x: number; y: number; vx: number; vy: number; age: number }, fall: number): boolean {
    e.age++;
    e.x = wrap(e.x + e.vx);
    e.vy = Math.min(fall, e.vy + GRAVITY);
    const before = e.y;
    e.y += e.vy;
    for (const l of this.ledges) if (e.x > l.x - 3 && e.x < l.x + l.w + 3 && before + 4 <= l.y + 0.01 && e.y + 4 >= l.y) {
      e.x = wrap(e.x + l.dx);
      e.y = l.y - 4;
      e.vy = e.vy > 0.6 ? -e.vy * 0.4 : 0;
      e.vx *= 0.8;
    }
    if (e.y <= WATER) return true;
    this.fx.burst(e.x, WATER, ["#8fd0e0", "#ffffff"], 10, 1.2);
    return false;
  }

  /** Mehrere Eier in einer Nacht bringen immer mehr. */
  private collect(e: Egg, i: PlayerIndex): void {
    this.chain[i] = Math.min(this.chain[i]! + 1, 4);
    const points = 250 * this.chain[i]!;
    this.earn(i, points);
    this.fx.points(e.x, e.y - 6, points);
    this.fx.burst(e.x, e.y, ["#ffe27a", "#ffffff"], 10, 1.4);
    this.o.sound("coin");
  }

  /** false = eingesammelt, versunken oder geschlüpft. */
  private updateEgg(e: Egg): boolean {
    if (!this.settle(e, FALL)) return false;
    const i = this.hens.findIndex((h) => !h.out && Math.abs(across(h.x, e.x)) < 12 && Math.abs(h.y - e.y) < 11 && e.age > 12);
    if (i >= 0) {
      this.collect(e, i as PlayerIndex);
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
    const owl = this.owl && this.owl.y < me.y + EDGE * 3 && near(this.owl) < 74 ? [this.owl] : [];
    const threat = me.gold > 60 ? undefined : [...owl, ...this.crows.filter((c) => c.kind !== MAGPIE && c.y < me.y + EDGE && near(c) < 52)].sort((a, b) => near(a) - near(b))[0];
    const goals = [...(this.extra ? [{ x: this.extra.x, y: this.extra.y - 2, d: near(this.extra) * 0.6 }] : []), ...this.eggs.map((e) => ({ x: e.x, y: e.y - 2, d: near(e) * 0.8 })), ...this.crows.map((c) => ({ x: c.x + (this.frozen ? 0 : c.vx * 12), y: c.y - 15, d: near(c) }))];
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
    this.drawPlace(g, time);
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

  private drawPlace(g: CanvasRenderingContext2D, time: number): void {
    const { name, drafts } = this.stall;
    this.backdrop.draw(g, name, (b) => paintPlace(b, name));
    if (name === "muehle") {
      for (let k = 0; k < 4; k++) {
        const a = time / 70 + (k * Math.PI) / 2;
        for (let r = 6; r < 62; r += 3) {
          rect(g, "#4a3a5c", 160 + Math.cos(a) * r - 1, 96 + Math.sin(a) * r - 1, 3, 3);
          if (r > 16) for (const n of [4, 8]) rect(g, "#5c4a70", 160 + Math.cos(a) * r - Math.sin(a) * n - 1, 96 + Math.sin(a) * r + Math.cos(a) * n - 1, 3, 3);
        }
      }
    } else if (name === "winter") for (let i = 0; i < 44; i++) rect(g, i % 3 ? "#a8bce0" : "#ffffff", wrap(i * 71 + Math.sin(time / 40 + i) * 12), (i * 43 + time * (0.3 + (i % 4) * 0.12)) % WATER, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    else if (name === "hafen") {
      if (time % 200 < 100) for (let k = 0; k < 40; k++) rect(g, "#ffe9a018", 268 - k * 7, 42 - k * 0.5, 7, 4 + k);
    } else if (name === "weide") for (let i = 0; i < 9; i++) {
      if (Math.sin(time / 22 + i * 2) > 0) rect(g, "#d8f07a", wrap(i * 61 + Math.sin(time / 50 + i) * 20), 120 + ((i * 29) % 76) + Math.sin(time / 34 + i * 3) * 8, 2, 2);
    } else for (let i = 0; i < 26; i++) rect(g, "#ffffff1c", (i * 71) % W, (i * 43 + Math.floor(time / 9)) % WATER, 2, 1);
    for (const d of drafts ?? []) for (let i = 0; i < 14; i++) {
      const y = WATER - ((i * 47 + time * 1.3) % WATER);
      rect(g, "#e8fff050", d.x + 3 + ((i * 11) % (d.w - 6)) + Math.sin(y / 14 + i) * 3, y, 2, 7);
    }
  }

  private drawLedge(g: CanvasRenderingContext2D, l: Ledge & { index: number }): void {
    const creak = l.kind === "morsch" && this.rot[l.index]! > 15 ? (this.tick % 4 < 2 ? 1 : -1) : 0;
    const x = Math.round(l.x) + creak;
    rect(g, "#00000040", x + 2, l.y + 6, l.w, 2);
    if (l.kind === "eis") {
      rect(g, "#5a9ac8", x, l.y, l.w, 6);
      rect(g, "#d8f4ff", x, l.y, l.w, 2);
      for (let k = 4; k < l.w - 3; k += 11) {
        rect(g, "#8fd0e8", x + k, l.y + 6, 3, 2 + ((k * 7) % 5));
        rect(g, "#ffffff", x + k + 3, l.y + 3, 3, 1);
      }
      return;
    }
    const [dark, light, straw] = l.kind === "morsch" ? ["#54463c", "#8a7860", "#3a2f28"] : this.stall.name === "weide" ? ["#4a3524", "#5f9a48", "#8cc466"] : l.sway ? ["#4a4a68", "#8a93b8", "#5d6488"] : ["#6b4226", "#b07a50", "#f4d06a"];
    rect(g, dark, x, l.y, l.w, 6);
    rect(g, light, x, l.y, l.w, 2);
    if (l.kind === "morsch") for (let k = 7; k < l.w - 4; k += 13) rect(g, straw, x + k, l.y + 1 + (k % 2), 2, 5);
    else for (let k = 5; k < l.w - 3; k += 14) rect(g, straw, x + k, l.y - (l.sway ? -3 : 1), 5, 2);
    // Schwebende Bretter hängen an Seilen.
    if (l.sway) for (const k of [3, l.w - 5]) for (let y = l.y - 3; y > l.y - 24; y -= 3) rect(g, "#8a93b870", x + k + (l.w / 2 - k) * ((l.y - y) / 24), y, 1, 2);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.drawPlace(g, this.tick);
    for (const l of this.ledges) this.drawLedge(g, l);
    rect(g, "#2f7f9c", 0, WATER, W, H - WATER);
    for (let x = 0; x < W; x += 16) rect(g, "#8fd0e0", x + Math.sin(this.tick / 20 + x) * 3, WATER, 9, 1);
    // Lauernder Hecht; schnappt zu, wenn jemand hineinfällt
    const fx = this.pike > 0 ? this.pikeX : wrap(this.tick * 0.5);
    const up = this.pike > 0 ? Math.sin((this.pike / 40) * Math.PI) * 14 : 0;
    rect(g, "#4a7a3a", fx - 10, WATER + 5 - up, 20, 6);
    rect(g, "#6fa84e", fx - 8, WATER + 3 - up, 17, 4);
    rect(g, "#4a7a3a", fx - 13, WATER + 3 - up, 4, 8);
    rect(g, "#8a5a3a", fx - 4, WATER + 1 - up, 6, 2);
    rect(g, "#ffffff", fx + 5, WATER + 4 - up, 2, 2);
    if (up > 2) for (let k = 0; k < 3; k++) rect(g, "#ffffff", fx + 4 + k * 2, WATER + 8 - up, 1, 2);
    for (const e of this.eggs) {
      const shake = e.age > LEVELS[this.o.skill].hatch - 120 && this.tick % 8 < 4 ? 1 : 0;
      rect(g, ["#e8e4d0", "#c8a8e8", "#f0a0a0"][e.kind]!, e.x - 3 + shake, e.y - 3, 6, 7);
      rect(g, ["#e8e4d0", "#c8a8e8", "#f0a0a0"][e.kind]!, e.x - 2 + shake, e.y - 4, 4, 9);
      rect(g, "#ffffff", e.x - 1 + shake, e.y - 3, 2, 2);
    }
    if (this.extra && (this.extra.age < 680 || this.extra.age % 16 > 6)) {
      const { x, y, vy, kind } = this.extra;
      if (vy > 0.3) for (let k = 0; k < 3; k++) rect(g, k % 2 ? "#ffffff" : "#ff9a4c", x - 9 + k * 2, y - 18 - k * 2, 18 - k * 4, 2);
      this.drawIcon(g, kind, x, y - 5);
    }
    const both = (b: Bird, s: Sprite) => {
      const under = this.ledges.filter((l) => l.y >= b.y && l.y < b.y + 60 && b.x > l.x && b.x < l.x + l.w).sort((a, c) => a.y - c.y)[0];
      if (under) rect(g, "#00000050", b.x - 5, under.y, 10, 1);
      for (const dx of [0, b.x < 10 ? W : b.x > W - 10 ? -W : 0]) s.draw(g, b.x + dx, b.y - 1, { flip: b.face < 0 });
    };
    for (const c of this.crows) {
      if (c.safe % 10 >= 6) continue;
      if (c.kind === MAGPIE) this.drawIcon(g, this.loot, c.x, c.y + 13);
      both(c, CROWS[c.kind]![c.flap > 4 ? 0 : this.standing(c) ? 0 : 1]!);
      if (this.frozen && (this.frozen > 60 || this.frozen % 10 > 4)) for (let k = 0; k < 3; k++) rect(g, "#b8f0ff", c.x - 6 + k * 5, c.y - 11 - ((this.tick >> 4) + k) % 3, 3, 2);
    }
    if (this.owl) {
      const { x, y } = this.owl;
      for (const dx of [0, x < 14 ? W : x > W - 14 ? -W : 0]) OWL[(this.tick >> 4) % 2]!.draw(g, x + dx, y);
    }
    this.hens.forEach((h, i) => {
      if (h.out || h.safe % 12 > 6) return;
      if (h.ring) for (const [k, dx] of [-9, -4, 1, 6].entries()) rect(g, k % 2 ? "#fffdf0" : "#e0342a", h.x + dx, h.y + 3, 5, 4);
      if (h.basket > 0 && (h.basket > 90 || h.basket % 12 > 4)) ICONS.korb.draw(g, h.x - h.face * 11, h.y + 3);
      both(h, (h.gold > 0 && (h.gold > 90 || h.gold % 12 > 4) ? GOLDEN : HENS)[i]![h.flap > 4 ? 0 : this.standing(h) ? 0 : 1]!);
      if (h.stun > 0) for (let k = 0; k < 3; k++) rect(g, "#ffe27a", h.x + Math.cos(this.tick / 5 + k * 2.1) * 9 - 1, h.y - 12 + Math.sin(this.tick / 5 + k * 2.1) * 3, 3, 3);
    });
    this.fx.draw(g);
  }

  private drawIcon(g: CanvasRenderingContext2D, kind: Extra, x: number, y: number): void {
    rect(g, "#5a3015", x - 8, y - 8, 16, 16);
    rect(g, "#fff3c4", x - 7, y - 7, 14, 14);
    ICONS[kind].draw(g, x, y);
  }
}

/** Kreisscheibe aus Zeilen. */
function disc(g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  for (let dy = -r; dy < r; dy++) {
    const half = Math.sqrt(r * r - (dy + 0.5) ** 2);
    rect(g, color, x - half, y + dy, half * 2, 1);
  }
}

/** Nachthimmel aus Farbstreifen mit Sternen und Mond. */
function night(g: CanvasRenderingContext2D, bands: readonly string[], moon: readonly [number, number, number], shade: string): void {
  bands.forEach((c, i) => rect(g, c, 0, (i * WATER) / bands.length, W, WATER / bands.length + 1));
  for (let i = 0; i < 60; i++) rect(g, i % 4 ? "#7a80b0" : "#fffdf0", (i * 83) % W, (i * 47) % 130, 1, 1);
  const [x, y, r] = moon;
  disc(g, "#fff3c418", x, y, r + 9);
  disc(g, "#fff3c4", x, y, r);
  for (const [dx, dy, s] of [[-6, -4, 5], [3, 4, 4], [2, -8, 3]] as const) disc(g, shade, x + dx, y + dy, s);
}

function hills(g: CanvasRenderingContext2D, color: string, base: number, height: number, wave: number, phase: number): void {
  for (let x = 0; x < W; x += 2) {
    const y = base - (Math.sin(x / wave + phase) + Math.sin(x / (wave * 0.37) + phase * 2) * 0.3) * height;
    rect(g, color, x, y, 2, WATER - y);
  }
}

/** Die acht Orte, gedeckt gehalten, damit Vögel und Eier hervorstechen. */
function paintPlace(g: CanvasRenderingContext2D, name: string): void {
  const planks = (dark: string, light: string, seam: string) => {
    rect(g, dark, 0, 0, W, H);
    for (let x = 0; x < W; x += 32) {
      rect(g, light, x, 0, 16, H);
      for (let y = (x * 7) % 60; y < WATER; y += 60) rect(g, seam, x + 3, y, 10, 1);
      rect(g, seam, x, 0, 1, H);
    }
  };
  if (name === "stall") {
    planks("#2c2548", "#332b54", "#3e3563");
    rect(g, "#5a3a2a", 136, 14, 48, 44);
    rect(g, "#46548a", 140, 18, 40, 36);
    disc(g, "#fff3c4", 158, 35, 11);
    disc(g, "#46548a", 163, 32, 9);
    rect(g, "#5a3a2a", 158, 18, 3, 36);
    rect(g, "#6b4a34", 134, 56, 52, 4);
    // Legenester und Laterne
    for (const x of [16, 52, 232, 268]) {
      rect(g, "#46305a", x, 176, 34, 24);
      rect(g, "#221b3a", x + 3, 179, 28, 18);
      for (let k = 0; k < 6; k++) rect(g, "#7a6440", x + 4 + k * 4, 192 + (k % 2) * 2, 6, 3);
    }
    for (const r of [26, 18, 11]) disc(g, "#ffb84c14", 78, 26, r);
    rect(g, "#5a4a70", 77, 0, 2, 18);
    rect(g, "#ffd27a", 74, 20, 8, 10);
    rect(g, "#5a4a70", 73, 18, 10, 2);
    rect(g, "#5a4a70", 73, 30, 10, 2);
  } else if (name === "heuboden") {
    planks("#33221c", "#3d2a22", "#4a342a");
    disc(g, "#5a3e2e", 160, 36, 24);
    disc(g, "#3c4a80", 160, 36, 20);
    disc(g, "#fff3c4", 166, 32, 8);
    rect(g, "#5a3e2e", 158, 16, 3, 40);
    rect(g, "#5a3e2e", 140, 35, 40, 3);
    for (let n = 0; n < 80; n++) for (const x of [n * 1.6, W - 8 - n * 1.6]) rect(g, "#523a2c", x, 80 - n, 8, 2);
    for (const [cx, top] of [[24, 168], [100, 184], [226, 180], [300, 164]] as const) for (let y = top; y < WATER; y += 2) {
      const half = Math.sqrt((y - top) * 26) + 4;
      rect(g, "#6b5228", cx - half, y, half * 2, 2);
      for (let k = 0; k < 5; k++) rect(g, k % 2 ? "#866a34" : "#584220", cx - half + ((k * 31 + y * 7) % (half * 2)), y, 5, 1);
    }
    rect(g, "#6a5648", 152, 140, 2, 66);
    for (const x of [147, 152, 157]) rect(g, "#7a7488", x, 132, 2, 12);
    rect(g, "#7a7488", 147, 142, 12, 2);
  } else if (name === "weide") {
    night(g, ["#141a40", "#1a2350", "#222e60", "#2c3a6c", "#38486e"], [256, 38, 19], "#e8d8a0");
    hills(g, "#20304c", 168, 14, 46, 1);
    hills(g, "#1c3a3c", 192, 9, 34, 4);
    for (const [x, w] of [[0, 14], [306, 14]] as const) {
      rect(g, "#30241f", x, 0, w, WATER);
      for (let y = 6; y < WATER; y += 18) rect(g, "#40302a", x + 3 + (y % 5), y, 2, 10);
    }
    for (const [x, y, r] of [[10, 20, 26], [44, 12, 20], [312, 66, 26], [286, 80, 14], [6, 108, 16]] as const) {
      disc(g, "#1f3f34", x, y, r);
      disc(g, "#28503c", x - 3, y - 4, r - 6);
    }
    for (let x = 60; x < 270; x += 26) rect(g, "#4a4050", x, 186, 4, 38);
    for (const y of [192, 204]) rect(g, "#4a4050", 54, y, 216, 3);
  } else if (name === "muehle") {
    night(g, ["#241a44", "#36224e", "#4c2c54", "#683a56", "#844c54"], [48, 36, 14], "#f0d090");
    hills(g, "#34244a", 188, 12, 52, 2);
    for (let y = 84; y < WATER; y++) rect(g, y % 14 < 2 ? "#33284a" : "#3b2e54", 160 - 20 - (y - 84) / 7, y, 40 + (y - 84) / 3.5, 1);
    for (let y = 0; y < 16; y++) rect(g, "#2c2040", 142 + y / 2, 84 - y, 36 - y, 1);
    for (const y of [116, 152]) {
      rect(g, "#ffc86a", 155, y, 10, 12);
      rect(g, "#3b2e54", 159, y, 2, 12);
    }
    hills(g, "#281c3a", 214, 5, 28, 0);
  } else if (name === "winter") {
    night(g, ["#0f1c3e", "#16284e", "#20365e", "#2c466e", "#3c5880"], [268, 34, 15], "#e0e0c0");
    for (let x = 0; x < W; x += 2) for (const [k, c] of ["#2c7a7a30", "#4aa88a28"].entries()) rect(g, c, x, 30 + k * 12 + Math.sin(x / 26 + k) * 10, 2, 24 + Math.sin(x / 11) * 8);
    hills(g, "#4a648c", 176, 14, 50, 3);
    for (const x of [22, 62, 118, 206, 262, 300]) for (let k = 0; k < 4; k++) for (let n = 0; n < 10; n++) rect(g, n < 3 ? "#8aa4c8" : "#24465a", x - n - k * 1.5, 140 + k * 10 + n + (x % 13), n * 2 + k * 3 + 2, 1);
    hills(g, "#7a94bc", 206, 7, 38, 1);
  } else if (name === "ruine") {
    rect(g, "#1c2430", 0, 0, W, H);
    for (let y = 0; y < WATER; y += 12) for (let x = ((y / 12) % 2) * 12 - 12; x < W; x += 24) {
      rect(g, (x * 7 + y * 3) % 5 ? "#242e3c" : "#2b3746", x, y, 23, 11);
    }
    for (const x of [48, 212]) {
      disc(g, "#364356", x + 30, 118, 34);
      rect(g, "#364356", x - 4, 118, 68, 78);
      disc(g, "#2a3a68", x + 30, 118, 28);
      rect(g, "#2a3a68", x + 2, 118, 56, 74);
      for (let i = 0; i < 9; i++) rect(g, "#a8b0d8", x + 8 + ((i * 17) % 46), 98 + ((i * 23) % 70), 1, 1);
      rect(g, "#364356", x + 28, 90, 4, 102);
    }
    // Glocke
    rect(g, "#4a3a34", 124, 0, 72, 6);
    for (let y = 0; y < 26; y++) rect(g, y > 21 ? "#a07a3c" : "#7a5c30", 160 - 7 - (y * y) / 60, 8 + y, 14 + (y * y) / 30, 1);
    rect(g, "#c89a4c", 158, 34, 5, 5);
    for (let k = 0; k < 26; k++) rect(g, k % 2 ? "#2e5a40" : "#3a6e4a", (k * 53) % W, ((k * 31) % 120) / 4, 3, 8 + ((k * 17) % 26));
  } else if (name === "gewaechshaus") {
    night(g, ["#10283c", "#143244", "#1a3e4a", "#204a50"], [226, 30, 13], "#e8d8a0");
    for (let x = 0; x < W; x += 40) rect(g, "#3a6468", x, 0, 2, WATER);
    for (let y = 26; y < WATER; y += 44) rect(g, "#3a6468", 0, y, W, 2);
    for (let x = 6; x < W; x += 40) for (let n = 0; n < 12; n++) rect(g, "#ffffff14", x + n, 22 - n, 2, 2);
    for (let k = 0; k < 15; k++) {
      const x = 8 + k * 22;
      const h = 22 + ((k * 13) % 26);
      rect(g, "#2c5c3c", x, WATER - h, 2, h);
      for (let y = 4; y < h; y += 7) {
        rect(g, "#3a7848", x - 6, WATER - y - 2, 6, 3);
        rect(g, "#326a42", x + 2, WATER - y - 5, 6, 3);
      }
      disc(g, k % 3 ? "#a8483c" : "#c08a3c", x + 1, WATER - h, 4);
    }
    for (const x of [86, 206]) rect(g, "#5a6a70", x, WATER - 5, 28, 5);
  } else {
    night(g, ["#1a1a44", "#2a2456", "#403060", "#5c3e66", "#7a5068"], [70, 32, 13], "#f0d8a0");
    hills(g, "#30284c", 196, 8, 60, 2);
    // Leuchtturm und Masten
    for (let y = 40; y < WATER; y++) rect(g, Math.floor((y - 40) / 18) % 2 ? "#6a4a5c" : "#8a6a74", 262 - (y - 40) / 26, y, 14 + (y - 40) / 13, 1);
    rect(g, "#ffe9a0", 263, 32, 12, 9);
    rect(g, "#4a3448", 260, 28, 18, 4);
    for (const [x, top] of [[34, 40], [120, 60], [196, 48]] as const) {
      rect(g, "#4a3a58", x, top, 3, WATER - top);
      rect(g, "#4a3a58", x - 18, top + 16, 39, 2);
      for (let n = 0; n < 40; n += 2) for (const d of [-1, 1]) rect(g, "#3e3150", x + 1 + (d * n) / 1.6, top + n * 2.4, 1, 3);
      rect(g, "#8a4a58", x + 3, top, 9, 5);
      for (let n = 0; n < 14; n++) rect(g, "#3a2c44", x - 34 + n, 206 + n, 72 - n * 2, 1);
    }
  }
}
