import { t } from "../i18n";
import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite } from "../gfx";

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
/** Schwärme der Reihe nach. o fette, v violette, g grüne, p Pelzmotte (hält zwei Treffer aus), s Sturzmotte (fliegt Angriffe). */
export const SWARMS: readonly { boss?: true; rows: readonly string[] }[] = [
  { rows: ["ooooooooooo", "vvvvvvvvvvv", "vvvvvvvvvvv", "ggggggggggg", "ggggggggggg"] },
  { rows: ["....ooo....", "..vvvvvvv..", ".svvvvvvvs.", "ggggggggggg", "ggg.....ggg"] },
  { rows: ["p.o.p.o.p.o", ".v.v.v.v.v.", "v.v.v.v.v.v", ".g.g.g.g.g.", "g.g.g.g.g.g"] },
  { rows: ["ooooo.ooooo", "vsvsv.vsvsv", "vvvvv.vvvvv", "ggggg.ggggg", ".ppp...ppp."] },
  { boss: true, rows: ["...........", "...........", "...........", "v.v.v.v.v.v", ".g.g.g.g.g."] },
  { rows: [".ooo...ooo.", "vvvvs.svvvv", "vvvvvvvvvvv", "..ppppppp..", "....ggg...."] },
  { rows: ["ooooooooooo", "sv.......vs", "v.vvvvvvv.v", "g.g.g.g.g.g", "p.p.p.p.p.p"] },
  { rows: ["o..s..o..s.", ".v..v..v..v", "g..g..g..g.", ".v..v..v..v", "p..g..p..g."] },
  { rows: ["..ooooooo..", ".vs.....sv.", "vv..ppp..vv", ".gg.....gg.", "..ggggggg.."] },
  { boss: true, rows: ["...........", "...........", "...........", "s.p.s.p.s.p", "v.v.v.v.v.v"] },
];
/** So lange dauert ein Sturzflug hin und zurück. */
const DIVE = 170;
const BOSS_POINTS = 500;
/** Aus Motten fällt manchmal etwas: Fächerwurf, Riesenkugeln, Schirm gegen Staub, Nähzeug, Lavendel macht die Motten starr. */
export const EXTRAS = ["faecher", "riese", "schirm", "naehzeug", "lavendel"] as const;
export type Extra = (typeof EXTRAS)[number];
const DROP_RATE = 0.07;
const COLD = 270;
const PULLI_Y = 184;

const FOLDED = mirror(["ww..a...", "www..a.b", "wwww..eb", ".wdww.bb", ".wwwwwbb", "..wdwwbb", "...wwwbb", "....w.bb", ".......b", ".......b"]);
const SPREAD = mirror(["....a...", ".....a.b", "www...eb", "wwwww.bb", "wdwwwwbb", "wwwdwwbb", ".wwwwwbb", "..www.bb", ".ww....b", ".......b"]);
const FAT_UP = mirror([".a......", "..a.bbbb", ".w.bbebb", "www.bbbb", "wdww.bbb", "wwww.dbd", ".www.bbb", "..w..dbd", ".....bbb", "......bb"]);
const FAT_DOWN = mirror(["...a....", "...abbbb", "...bbebb", "....bbbb", "wwww.bbb", "wdwwwdbd", "wwwwwbbb", "wwww.dbd", ".ww..bbb", "......bb"]);
const KINDS = [
  { frames: [FAT_UP, FAT_DOWN], colors: { a: "#f7dfa0", b: "#ef6a4c", e: "#2b1238", w: "#ffc24b", d: "#a4301f" }, points: 30 },
  { frames: [FOLDED, SPREAD], colors: { a: "#d9c6ea", b: "#8d62b5", e: "#fff3c4", w: "#dcb4f0", d: "#6f3f98" }, points: 20 },
  { frames: [FOLDED, SPREAD], colors: { a: "#cfe8c9", b: "#4f9a74", e: "#fff3c4", w: "#a9dcb0", d: "#2f6e55" }, points: 10 },
  { frames: [FAT_UP, FAT_DOWN], colors: { a: "#8fd0e0", b: "#b9c4d6", e: "#2b1238", w: "#f4f1fa", d: "#7a86a0" }, points: 50 },
  { frames: [FOLDED, SPREAD], colors: { a: "#ffe27a", b: "#c8283c", e: "#ffffff", w: "#ff7a6a", d: "#ffe27a" }, points: 40 },
].map((k) => ({ ...k, sprites: k.frames.map((f) => new Sprite(f, k.colors)) }));

const LETTERS = "ovgps";
const FUR = 3;
const DIVER = 4;
/** Eine Pelzmotte ohne Pelz ist nur noch eine kahle. */
const BALD = [FAT_UP, FAT_DOWN].map((f) => new Sprite(f, { a: "#8fd0e0", b: "#e8b8a0", e: "#2b1238", w: "#d9c6c0", d: "#c08a78" }));
const BOSS_ROWS = [
  ["a..............", ".a.........k.k.", "..a........kykb", "...a....bbbkkkb", ".ww.a..bbbbbbbb", "wwwww.bbbbbbbbb", "wwwwwwbbeebbbbb", "wddwwwbeerebbbb", "wdedwwbeerebbbb", "wddwwwwbeebbbbb", "wwwwwwwbbbbbkkk", ".wwwdwwwbbbbkfk", ".wwddwwwwbbbbkk", "..wwwwwwwdddddd", "..wwwwwwbbbbbbb", ".wwdwww.dddddd", ".wdedww.bbbbbbb", ".wwdww...dddddd", "..www....bbbbbb", "..........ddddd", "...........bbbb"],
  ["...a...........", "...a.......k.k.", "...a.......kykb", "....a...bbbkkkb", "....a..bbbbbbbb", "......bbbbbbbbb", "...wwwbbeebbbbb", "..wwwwbeerebbbb", ".wwddwbeerebbbb", ".wdedwwbeebbbbb", "wwddwwwbbbbbkkk", "wwwwwwwwbbbbkfk", "wwwwwwwwwbbbbkk", "wwwwdwwwwdddddd", "wwwddwwwbbbbbbb", "wwwwwwwwddddddd", ".wwwwww.bbbbbbb", "..wdww...dddddd", "...ww....bbbbbb", "..........ddddd", "...........bbbb"],
].map((r) => mirror(r.map((line) => line.padEnd(15, "b"))));
/** Die Obermotte mit Krone, blass direkt nach einem Treffer. */
const BOSS = BOSS_ROWS.map((r) => new Sprite(r, { a: "#d9c6ea", b: "#8a4a9c", d: "#5c2a72", e: "#fff3c4", r: "#d4301c", w: "#e8903a", k: "#ffd23c", y: "#d4301c", f: "#fffdf0" }));
const BOSS_HURT = BOSS_ROWS.map((r) => new Sprite(r, { a: "#ffffff", b: "#ffffff", d: "#ffd9b8", e: "#fff3c4", r: "#d4301c", w: "#ffffff", k: "#ffd23c", y: "#d4301c", f: "#d4301c" }));
const ICONS: Record<Extra, Sprite> = {
  faecher: new Sprite(["ww...ww...ww", "ww...ww...ww", ".k...kk...k.", "..k..kk..k..", "...k.kk.k...", "....kkkk...."], { w: "#8a5fb0", k: "#c9b8dd" }),
  riese: new Sprite(["..wwww..", ".wwwwww.", "wwsswwww", "wwswwwww", "wwwwwwww", "wwwwwwgw", ".wwwwgg.", "..wwww.."], { w: "#a9b6d6", s: "#ffffff", g: "#7a86a0" }),
  schirm: new Sprite(["....kk....", "..rrwwrr..", ".rrrwwrrr.", "rrrrwwrrrr", "r.r.kk.r.r", "....kk....", "....kk....", "..k.kk....", "..kkk....."], { r: "#d4301c", w: "#ffb39a", k: "#5a3015" }),
  naehzeug: new Sprite(["bbbbbb...k", ".gggg...k.", ".GGGG..k..", ".gggg.k...", ".GGGGk....", ".gggg.....", "bbbbbb...."], { b: "#8a5a3a", g: "#3f9d8f", G: "#2f7568", k: "#5d6a80" }),
  lavendel: new Sprite(["..l.l.l..", ".lLlLlLl.", "..l.l.l..", ".LlLlLlL.", "..l.l.l..", "..g.g.g..", "...ggg...", "...rrr...", "...ggg..."], { l: "#8a5fd0", L: "#b48af0", g: "#4f9a54", r: "#d4301c" }),
};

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
const UMBRELLA = ["#ff5a3c", "#5e97ff"] as const;
const LIFE_LOST = new Sprite(LIFE_ROWS, { r: "#6b4229", s: "#6b4229" });
const PULLI = mirror(["...www.....", ".wwwwwww...", "wwwwwwwwwww", "wwwwwwwwwww", "sssssssssss", "wwwwwwwwwww", "ww.wwwwwwww", "ss.ssssssss", "ww.wwwwwwww", "...wwwwwwww", "...sssssssss".slice(0, 11), "...wwwwwwww", "...wwwwwwww"]);
const PULLI_COLORS = [
  { w: "#e8563a", s: "#ffd27a" },
  { w: "#3f9d8f", s: "#f7ecc0" },
  { w: "#e0a52c", s: "#7a2f4c" },
  { w: "#6b8fd6", s: "#f2e2ff" },
];

/** Schauplätze: Tapete, Muster, Muster hell, Boden, Bodenkante. */
const ROOMS = [
  { name: "schrank", wall: "#2f1a45", stripe: "#36204e", light: "#412a5c", floor: "#8a5a3a", edge: "#a9764c" },
  { name: "kinderzimmer", wall: "#1c2550", stripe: "#232e5e", light: "#33407a", floor: "#7a5a48", edge: "#a07c60" },
  { name: "dachboden", wall: "#33211c", stripe: "#3d2821", light: "#523629", floor: "#6b4a34", edge: "#946a48" },
  { name: "waschkeller", wall: "#143438", stripe: "#1a3e42", light: "#275258", floor: "#5d6a72", edge: "#8a99a2" },
  { name: "theater", wall: "#3c1222", stripe: "#481728", light: "#5e2034", floor: "#80512e", edge: "#b8823c" },
] as const;

/** dive zählt die Schritte eines Sturzflugs, 0 heißt im Schwarm; aim ist die angepeilte Stelle. */
export interface Moth { col: number; row: number; kind: number; x: number; y: number; flap: number; hp: number; dive: number; aim: number }
interface Shot { x: number; y: number; vx: number; owner: PlayerIndex; big: boolean }
interface Player { x: number; cooldown: number; safe: number; fan: number; big: number; umbrella: number }
interface Boss { x: number; y: number; dir: number; hp: number; full: number; hurt: number; spit: number }
const player = (x: number): Player => ({ x, cooldown: 0, safe: 0, fan: 0, big: 0, umbrella: 0 });

/** Wo die Motte gerade wirklich fliegt, im Sturzflug weit weg von ihrem Platz. */
function at(m: Moth): { x: number; y: number } {
  if (!m.dive) return m;
  const p = m.dive / DIVE;
  const far = Math.sin(p * Math.PI);
  return { x: clamp(m.x + far * (m.aim - m.x) + Math.sin(p * 4 * Math.PI) * 16, 8, W - 8), y: m.y + far * (PLAYER_Y - 2 - m.y) };
}

const whole = () => PULLI.map((r) => [...r].map((c) => c !== "."));

export class Mottenkugel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  moths: Moth[] = [];
  private swarm = { dir: 1, next: 0, drop: false };
  shots: Shot[] = [];
  dust: { x: number; y: number; vx: number }[] = [];
  boss: Boss | null = null;
  extra: { x: number; y: number; kind: Extra } | null = null;
  /** So lange sind die Motten noch starr. */
  cold = 0;
  private tick = 0;
  private pullis: { x: number; color: number; cells: boolean[][] }[] = [];
  private players: Player[];
  /** Zählt Löcher und Flicken, damit der Hintergrund nur dann neu gemalt wird. */
  private holes = 0;
  private lamp: { x: number; dir: number } | null = null;
  private lampIn = 700;
  private bonus = [false, false];
  private beat = 0;
  private sinceBeat = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [START_LIVES, o.players === 2 ? START_LIVES : 0];
    this.players = o.players === 2 ? [W / 3, (W / 3) * 2].map(player) : [player(W / 2)];
    this.level = o.start ?? 1;
    this.startLevel();
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Schwarm", "Swarm")} ${this.level}` };
  }

  private startLevel(): void {
    this.moths = [];
    const top = 32 + Math.min(this.level - 1 + LEVELS[this.o.skill].lower, 5) * DROP;
    const swarm = SWARMS[(this.level - 1) % SWARMS.length]!;
    for (let row = swarm.rows.length - 1; row >= 0; row--)
      [...swarm.rows[row]!].forEach((c, col) => {
        const kind = LETTERS.indexOf(c);
        if (kind >= 0) this.moths.push({ row, col, kind, x: 30 + col * GAP_X, y: top + row * GAP_Y, flap: 0, hp: kind === FUR ? 2 : 1, dive: 0, aim: 0 });
      });
    this.boss = null;
    if (swarm.boss) {
      const hp = 14 + this.level * 2 + (this.o.players - 1) * 8;
      this.boss = { x: W / 2, y: 46, dir: this.o.random() < 0.5 ? -1 : 1, hp, full: hp, hurt: 0, spit: 120 };
      this.o.sound("warn");
    }
    this.swarm = { dir: 1, next: 0, drop: false };
    this.shots = [];
    this.dust = [];
    this.pullis = PULLI_COLORS.map((_, i) => ({ x: 28 + i * 81, color: i, cells: whole() }));
    this.holes++;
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
      this.holes++;
      return true;
    }
    return false;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.updatePlayers(inputs);
    this.updateShots();
    if (this.cold > 0) this.cold--;
    else {
      this.updateSwarm();
      this.updateDivers();
      this.updateBoss();
    }
    if (this.result) return;
    this.updateDust();
    this.updateLamp();
    this.updateExtra();
    if (this.moths.length === 0 && !this.boss) {
      this.level++;
      this.o.sound("level");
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
      if (input.fire && p.cooldown === 0 && this.shots.filter((s) => s.owner === i && s.vx === 0).length < MAX_SHOTS) {
        const big = p.big > 0;
        for (const vx of p.fan > 0 ? [-0.7, 0, 0.7] : [0]) this.shots.push({ x: p.x, y: PLAYER_Y - 6, vx, owner: i as PlayerIndex, big });
        if (p.fan > 0) p.fan--;
        if (big) p.big--;
        this.fx.puff(p.x, PLAYER_Y - 7, "#ffffff", 3, 0, -0.4, 8);
        p.cooldown = 12;
        this.o.sound("throw");
      }
    });
  }

  private updateShots(): void {
    this.shots = this.shots.filter((s) => {
      s.y -= 4;
      s.x += s.vx;
      if (s.y < 0 || s.x < 0 || s.x > W) return false;
      if (this.bite(s.x, s.y, 1)) {
        this.o.sound("wool");
        return false;
      }
      if (this.lamp && Math.abs(s.x - this.lamp.x) < 9 && Math.abs(s.y - 14) < 9) {
        const points = LAMP_POINTS[Math.floor(this.o.random() * LAMP_POINTS.length)]!;
        this.award(s.owner, points);
        this.fx.points(this.lamp.x, 18, points);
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
        return s.big;
      }
      if (this.boss && Math.abs(s.x - this.boss.x) < 16 && Math.abs(s.y - this.boss.y) < 12) {
        this.hitBoss(this.boss, s);
        return false;
      }
      const reach = s.big ? 12 : 9;
      const i = this.moths.findIndex((m) => Math.abs(at(m).x - s.x) < reach && Math.abs(at(m).y - s.y) < 7);
      if (i < 0) return true;
      const moth = this.moths[i]!;
      const kind = KINDS[moth.kind]!;
      const { x, y } = at(moth);
      if (!s.big && --moth.hp > 0) {
        this.fx.burst(x, y, ["#f4f1fa", "#b9c4d6"], 14, 1.2, 0.03);
        this.o.sound("wool");
        return false;
      }
      this.moths.splice(i, 1);
      if (i < this.swarm.next) this.swarm.next--;
      // Im Sturzflug erwischt zählt doppelt.
      const points = kind.points * (moth.dive ? 2 : 1);
      this.award(s.owner, points);
      this.fx.burst(x, y, [kind.colors.w, kind.colors.b], 14, 1.6, 0.03);
      if (points >= 30) this.fx.points(x, y - 4, points);
      this.o.sound("moth");
      if (!this.extra && this.o.random() < DROP_RATE) this.drop(x, y);
      return s.big;
    });
  }

  private hitBoss(b: Boss, s: Shot): void {
    b.hp -= s.big ? 3 : 1;
    b.hurt = 8;
    this.fx.burst(s.x, s.y, ["#e8903a", "#ffffff"], 8, 1.4);
    if (b.hp > 0) return this.o.sound("hit");
    this.boss = null;
    this.award(s.owner, BOSS_POINTS);
    this.fx.burst(b.x, b.y, ["#e8903a", "#ffd23c", "#8a4a9c", "#ffffff"], 70, 3.4, 0.04);
    this.fx.points(b.x, b.y, BOSS_POINTS);
    this.o.sound("boom");
    this.drop(b.x, b.y);
  }

  private drop(x: number, y: number): void {
    this.extra = { x: clamp(x, 14, W - 14), y, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]! };
  }

  private updateExtra(): void {
    const e = this.extra;
    if (!e) return;
    e.y += 0.9;
    const i = this.players.findIndex((p, i) => this.lives[i as PlayerIndex] > 0 && Math.abs(p.x - e.x) < 15 && Math.abs(PLAYER_Y - e.y) < 9);
    if (i >= 0) this.take(e.kind, i as PlayerIndex);
    if (i >= 0 || e.y > H) this.extra = null;
  }

  take(kind: Extra, i: PlayerIndex): void {
    const p = this.players[i]!;
    if (kind === "faecher") p.fan = 12;
    else if (kind === "riese") p.big = 10;
    else if (kind === "schirm") p.umbrella = 3;
    else if (kind === "lavendel") this.cold = COLD;
    else {
      for (const pulli of this.pullis) {
        pulli.cells = whole();
        this.fx.burst(pulli.x + 10, PULLI_Y + 6, [PULLI_COLORS[pulli.color]!.w, "#ffffff"], 12, 1.4);
      }
      this.holes++;
    }
    this.fx.burst(p.x, PLAYER_Y - 4, ["#ffe27a", "#ffffff"], 18, 1.8);
    this.o.sound(kind === "lavendel" ? "freeze" : "power");
  }

  /** Sturzmotten verlassen ab und zu den Schwarm und fliegen dicht über den Boden. */
  private updateDivers(): void {
    for (const m of this.moths) {
      if (m.dive && ++m.dive > DIVE) m.dive = 0;
      if (!m.dive) continue;
      if (this.tick % 6 === 0) m.flap = 1 - m.flap;
      const { x, y } = at(m);
      const i = this.players.findIndex((p, i) => this.lives[i as PlayerIndex] > 0 && p.safe === 0 && Math.abs(p.x - x) < 13 && Math.abs(PLAYER_Y - y) < 9);
      if (i >= 0) this.hurt(i as PlayerIndex);
    }
    const ready = this.moths.filter((m) => m.kind === DIVER && !m.dive);
    if (!ready.length || ready.length < this.moths.filter((m) => m.kind === DIVER).length - Math.floor(this.level / 6) || this.o.random() > 0.006) return;
    const m = ready[Math.floor(this.o.random() * ready.length)]!;
    const prey = this.players.filter((_, i) => this.lives[i as PlayerIndex] > 0);
    m.dive = 1;
    m.aim = clamp(prey[Math.floor(this.o.random() * prey.length)]!.x + (this.o.random() - 0.5) * 60, 14, W - 14);
    this.o.sound("flap");
  }

  /** Die Obermotte pendelt oben, wird mit jedem Treffer wütender und spuckt Staub im Fächer. */
  private updateBoss(): void {
    const b = this.boss;
    if (!b) return;
    if (b.hurt > 0) b.hurt--;
    const rage = 1 - b.hp / b.full;
    b.x += b.dir * (0.6 + rage * 0.8);
    if (b.x < 26 || b.x > W - 26) {
      b.x = clamp(b.x, 26, W - 26);
      b.dir = -b.dir;
      if (!this.moths.length) b.y += DROP * 2;
      if (b.y + 14 >= LOSE_Y) return this.end(t("Die Obermotte ist da!", "The boss moth got through!"));
    }
    if (--b.spit > 0) return;
    b.spit = 130 - rage * 50 - this.o.skill * 15;
    for (const vx of [-0.55, 0, 0.55]) this.dust.push({ x: b.x, y: b.y + 14, vx });
    this.o.sound("throw");
  }

  /** Staub oder Sturzmotte trifft: Der Schirm hält dreimal, sonst ist ein Leben weg. */
  private hurt(i: PlayerIndex): void {
    const p = this.players[i]!;
    p.safe = p.umbrella > 0 ? 40 : 120;
    if (p.umbrella > 0) {
      p.umbrella--;
      this.fx.burst(p.x, PLAYER_Y - 12, ["#d4301c", "#ffffff"], 10, 1.4);
      return this.o.sound("puff");
    }
    this.lives[i]--;
    this.fx.burst(p.x, PLAYER_Y, ["#ffffff", "#ffb08a"], 20, 2);
    this.o.sound("dusted");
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
    if (m.dive) return; // schaut gerade woanders hin
    if (this.dust.length < LEVELS[this.o.skill].dust + Math.floor(this.level / 4) && this.o.random() < LEVELS[this.o.skill].rate + this.level * 0.004) {
      const from = this.moths[Math.floor(this.o.random() * this.moths.length)]!;
      const lowest = this.moths.filter((m) => m.col === from.col).reduce((a, b) => (b.row > a.row ? b : a));
      this.dust.push({ x: lowest.x, y: lowest.y + 6, vx: 0 });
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
      d.x += d.vx;
      if (d.y > H || this.bite(d.x, d.y, 2)) return false;
      const hit = this.players.findIndex((p, i) => this.lives[i as PlayerIndex] > 0 && p.safe === 0 && Math.abs(p.x - d.x) < 8 && Math.abs(PLAYER_Y - d.y) < 5);
      if (hit < 0) return true;
      this.hurt(hit as PlayerIndex);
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
    if (!me || (this.moths.length === 0 && !this.boss)) return { x: 0, y: 0, fire: false, analog: true };
    const falling = this.dust.filter((d) => d.y > 160 && d.y < PLAYER_Y + 4 && Math.abs(d.x + d.vx * 10 - me.x) < 13);
    const diving = this.cold ? [] : this.moths.filter((m) => m.dive).map(at).filter((m) => m.y > 165 && Math.abs(m.x - me.x) < 24);
    const danger = falling[0] ?? diving[0];
    if (danger) {
      const away = me.x < 26 ? 1 : me.x > W - 26 ? -1 : me.x >= danger.x ? 1 : -1;
      return { x: away, y: 0, fire: false, analog: true };
    }
    const flight = (y: number) => (PLAYER_Y - y) / 4;
    const speed = this.cold ? 0 : (STEP * this.swarm.dir) / (this.moths.length || 1);
    const targets = this.moths.filter((m) => !m.dive).map((m) => ({ x: m.x + speed * flight(m.y), y: m.y }));
    if (this.boss) targets.push({ x: this.boss.x + (this.cold ? 0 : this.boss.dir * flight(this.boss.y)), y: this.boss.y + 60 });
    const cost = (t: { x: number; y: number }) => Math.abs(t.x - me.x) - t.y * 0.8;
    const target = targets.length ? targets.reduce((a, b) => (cost(b) < cost(a) ? b : a)) : { x: me.x, y: 0 };
    // Was herunterfällt, holt sich, wer näher dran ist.
    const mine = this.extra && this.extra.y > 100 && !this.players.some((p, i) => p !== me && this.lives[i as PlayerIndex] > 0 && Math.abs(p.x - this.extra!.x) < Math.abs(me.x - this.extra!.x));
    const dx = (mine ? this.extra! : target).x - me.x;
    return { x: clamp(dx / 4, -1, 1), y: 0, fire: Math.abs(target.x - me.x) < 5, analog: true };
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

  /** Zimmer und Pullover; neu gemalt, wenn ein Loch dazukommt. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const room = ROOMS[(this.level - 1) % ROOMS.length]!;
    paintRoom(g, room);
    rect(g, room.floor, 0, PLAYER_Y + 5, W, H);
    rect(g, room.edge, 0, PLAYER_Y + 5, W, 2);
    for (let x = 30; x < W; x += 52) rect(g, "#00000030", x, PLAYER_Y + 7, 1, H);
    rect(g, "#c9b8dd", 0, PULLI_Y - 1, W, 1);
    this.pullis.forEach((p) => {
      p.cells.forEach((line, y) => line.forEach((on, x) => on && rect(g, "#00000040", p.x + x + 2, PULLI_Y + y + 2, 1, 1)));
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
    this.backdrop.draw(g, this.holes, (b) => this.paintBackdrop(b));
    for (const m of this.moths) {
      const { x, y } = at(m);
      if (m.dive) rect(g, "#00000050", x - 6, PLAYER_Y + 5, 12, 2);
      (m.kind === FUR && m.hp === 1 ? BALD : KINDS[m.kind]!.sprites)[m.flap]!.draw(g, x, y);
      if (this.cold && (this.cold > 60 || this.cold % 10 > 4)) this.drawFrost(g, x, y, 7);
    }
    if (this.boss) this.drawBoss(g, this.boss);
    if (this.lamp) {
      for (const r of [15, 11]) rect(g, "#ffe27a22", this.lamp.x - r, 14 - r, r * 2, r * 2);
      LAMP.draw(g, this.lamp.x, 14);
    }
    for (const s of this.shots) {
      const r = s.big ? 4 : 2;
      if (!s.big) rect(g, "#b9a9d0", s.x - 1, s.y + 2, 2, 3);
      rect(g, "#ffffff", s.x - r, s.y - r / 2, r * 2, r);
      rect(g, "#ffffff", s.x - r / 2, s.y - r, r, r * 2);
      if (s.big) rect(g, "#ffffff", s.x - 3, s.y - 3, 6, 6);
    }
    for (const d of this.dust) {
      const z = Math.floor(d.y / 6) % 2 ? 1 : -1;
      rect(g, "#ffb08a", d.x - 1 + z, d.y - 3, 2, 2);
      rect(g, "#ffd9b8", d.x - 1 - z, d.y, 2, 2);
      rect(g, "#ffd9b880", d.x - 1 + z, d.y - 7, 1, 2);
    }
    if (this.extra) {
      const { x, y, kind } = this.extra;
      const sway = Math.sin(this.tick / 12) * 2;
      rect(g, "#5a3015", x - 8 + sway, y - 8, 16, 16);
      rect(g, "#fff3c4", x - 7 + sway, y - 7, 14, 14);
      ICONS[kind].draw(g, x + sway, y);
    }
    this.players.forEach((p, i) => {
      if (this.lives[i as PlayerIndex] <= 0) return;
      rect(g, "#00000040", p.x - 9, PLAYER_Y + 5, 18, 2);
      if (p.safe % 12 > 6) return;
      CANNON[i]!.draw(g, p.x, PLAYER_Y);
      if (p.big > 0) rect(g, "#ffffff", p.x - 2, PLAYER_Y - 9, 4, 4);
      if (p.fan > 0) for (const dx of [-5, 0, 5]) rect(g, "#ffffff", p.x + dx - 1, PLAYER_Y - 8 + Math.abs(dx) / 3, 2, 2);
      if (p.umbrella > 0) this.drawUmbrella(g, p, i);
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

  private drawFrost(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    rect(g, "#b8f0ff70", x - r, y - r + 2, r * 2, r * 2 - 4);
    for (const [dx, dy] of [[-r, -3], [r - 2, 1], [-1, -r + 1]] as const) rect(g, "#ffffff", x + dx, y + dy, 2, 2);
  }

  private drawBoss(g: CanvasRenderingContext2D, b: Boss): void {
    const flap = this.cold ? 0 : Math.floor(this.tick / 9) % 2;
    (b.hurt > 0 ? BOSS_HURT : BOSS)[flap]!.draw(g, b.x, b.y + Math.sin(this.tick / 15) * 2);
    if (this.cold) this.drawFrost(g, b.x, b.y, 14);
    rect(g, "#1b0a16", b.x - 17, b.y - 17, 34, 4);
    rect(g, b.hp / b.full > 0.35 ? "#ffb03c" : "#ff5a3c", b.x - 16, b.y - 16, (32 * b.hp) / b.full, 2);
  }

  /** Je Treffer, den er noch aushält, ein Farbfeld breiter. */
  private drawUmbrella(g: CanvasRenderingContext2D, p: Player, i: number): void {
    const half = 8 + p.umbrella * 2;
    rect(g, "#d9d2c2", p.x - 1, PLAYER_Y - 14, 1, 9);
    for (let k = 0; k < 4; k++) rect(g, k % 2 ? "#fffdf0" : UMBRELLA[i]!, p.x - half + k * 2, PLAYER_Y - 13 - k * 2, half * 2 - k * 4, 2);
  }
}

/** Umrisse im Dunkeln, damit Motten und Staub gut zu sehen bleiben. */
function paintRoom(g: CanvasRenderingContext2D, { name, wall, stripe, light }: (typeof ROOMS)[number]): void {
  rect(g, wall, 0, 0, W, H);
  const box = (x: number, y: number, w: number, h: number) => {
    rect(g, light, x, y, w, h);
    rect(g, stripe, x + 2, y + 2, w - 4, h - 4);
  };
  if (name === "schrank") {
    for (let x = 0; x < W; x += 40) rect(g, stripe, x, 0, 20, H);
    rect(g, light, 0, 24, W, 2);
    // Mäntel auf Bügeln
    [18, 82, 150, 214, 276].forEach((x, k) => {
      rect(g, light, x + 13, 20, 2, 10);
      for (let n = 0; n < 12; n++) rect(g, light, x + 12 - n, 30 + n, 4 + n * 2, 1);
      rect(g, light, x, 42, 28, 60 + (k % 3) * 18);
      rect(g, stripe, x + 13, 42, 1, 60 + (k % 3) * 18);
      for (let n = 0; n < 4; n++) rect(g, wall, x + 16, 52 + n * 13, 2, 2);
    });
    [[8, 40], [120, 52], [248, 44]].forEach(([x, w]) => box(x!, 208, w!, 20));
  } else if (name === "kinderzimmer") {
    for (let y = 8; y < 216; y += 26) for (let x = (y % 52) / 2; x < W; x += 34) {
      rect(g, stripe, x, y + 2, 6, 2);
      rect(g, stripe, x + 2, y, 2, 6);
    }
    rect(g, light, 236, 60, 56, 62);
    rect(g, "#3f5290", 240, 64, 48, 54);
    rect(g, "#c8c4a0", 262, 72, 14, 14);
    rect(g, "#3f5290", 260, 70, 10, 10);
    rect(g, light, 263, 64, 2, 54);
    // Teddy, Bauklötze, Kreisel
    for (const [x, y, w, h] of [[22, 200, 24, 28], [24, 180, 20, 20], [20, 176, 8, 8], [40, 176, 8, 8], [16, 204, 8, 12], [44, 204, 8, 12]] as const) rect(g, light, x, y, w, h);
    for (const x of [29, 37]) rect(g, wall, x, 187, 3, 3);
    rect(g, stripe, 30, 206, 8, 14);
    box(118, 212, 16, 16);
    box(136, 212, 16, 16);
    box(127, 196, 16, 16);
    for (let n = 0; n < 9; n++) rect(g, light, 206 + n, 210 + n * 2, 22 - n * 2, 2);
  } else if (name === "dachboden") {
    for (let y = 0; y < H; y += 18) rect(g, stripe, 0, y, W, 9);
    for (let n = 0; n < 60; n++) for (const x of [n * 3, W - 8 - n * 3]) rect(g, light, x, 120 - n * 2, 8, 2);
    rect(g, light, 0, 120, W, 6);
    rect(g, light, 146, 126, 8, 102);
    for (let r = 0; r < 14; r += 2) rect(g, "#6a5a68", 262 - Math.sqrt(196 - r * r), 62 + r, Math.sqrt(196 - r * r) * 2, 2);
    for (let r = 2; r < 14; r += 2) rect(g, "#6a5a68", 262 - Math.sqrt(196 - r * r), 62 - r, Math.sqrt(196 - r * r) * 2, 2);
    rect(g, light, 261, 49, 2, 27);
    // Spinnweben
    for (let n = 0; n < 34; n += 3) {
      rect(g, light, n, 34 - n, 1, 1);
      rect(g, light, n / 2, 20 - n / 2, 1, 1);
      rect(g, light, W - n, 34 - n, 1, 1);
    }
    box(20, 200, 58, 28);
    rect(g, light, 20, 210, 58, 2);
    box(196, 194, 34, 34);
    box(234, 208, 48, 20);
  } else if (name === "waschkeller") {
    for (let y = 0; y < H; y += 16) rect(g, stripe, 0, y, W, 1);
    for (let y = 0; y < H; y += 16) for (let x = (y % 32) / 2; x < W; x += 16) rect(g, stripe, x, y, 1, 16);
    rect(g, light, 0, 16, W, 4);
    rect(g, light, 200, 16, 5, 130);
    for (const x of [18, 70, 236]) {
      box(x, 182, 44, 46);
      for (let dy = -13; dy < 13; dy++) rect(g, light, x + 22 - Math.sqrt(169 - dy * dy), 208 + dy, Math.sqrt(169 - dy * dy) * 2, 1);
      for (let dy = -9; dy < 9; dy++) rect(g, dy > 1 ? "#3a7680" : wall, x + 22 - Math.sqrt(81 - dy * dy), 208 + dy, Math.sqrt(81 - dy * dy) * 2, 1);
      rect(g, light, x + 5, 186, 14, 3);
    }
    box(130, 206, 54, 22);
    for (let x = 134; x < 182; x += 6) rect(g, light, x, 209, 2, 16);
  } else {
    for (let x = 0; x < W; x += 16) {
      rect(g, stripe, x, 0, 9, H);
      rect(g, light, x + 3, 0, 2, H);
    }
    for (let x = 0; x < W; x += 32) for (let n = 0; n < 16; n++) rect(g, light, x + n, 0, 32 - n * 2, 20 - 8 + n / 2);
    // Scheinwerferkegel und Kulissen
    for (const x of [60, 250]) for (let y = 14; y < 226; y += 2) rect(g, "#ffe27a0c", x - y / 4, y, y / 2, 2);
    for (let n = 0; n < 26; n++) rect(g, light, 16 + n, 228 - n * 2, 60 - n * 2, 2);
    box(150, 186, 18, 42);
    for (let k = 0; k < 4; k++) box(148 + k * 6, 180, 4, 6);
    box(236, 200, 60, 28);
  }
}
