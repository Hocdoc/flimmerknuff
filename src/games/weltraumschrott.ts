import { t } from "../i18n";
import { angleTo, clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow } from "../finale";
import { Backdrop, Particles, rect, Sprite, TEAM } from "../gfx";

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
/** Aus Schrott fallen Extras: Schild, Fächerschuss, Magnet räumt alles Kleine ab, Uhr bremst den Schrott, Abrissbirne kreist ums Schiff, Zielsucher lenken selbst. */
export const EXTRAS = ["schild", "faecher", "bombe", "uhr", "birne", "sucher"] as const;
export type Extra = (typeof EXTRAS)[number];
const DROP_RATE = 0.09;
const SLOW = 420;
const BALL = 720;
const BALL_REACH = 23;
/** Jede Ladung liegt in einem anderen Sektor: Ringplanet, Mond, Nebel mit Giftfässern, Schwarzes Loch, Sonnenwind, Kometen, Schrottplatz des Piratenkapitäns, Milchstraße. */
export const SECTORS = ["ring", "mond", "nebel", "loch", "sonne", "eis", "schrottplatz", "milch"] as const;
export type Sector = (typeof SECTORS)[number];
/** Giftfässer gibt es ab dem Nebel; sie reißen alles in der Nähe mit, auch Schiffe. */
const BARREL = 2;
const BLAST = 46;
const BLAST_SHIP = 34;
const HOLE = { x: 160, y: 120, reach: 115, core: 9 } as const;
/** Der Sonnenwind weht am Ende jeder Runde dieser Länge, vorher warnt er. */
const WIND = { every: 660, warn: 170, blow: 120 } as const;
const COMET_POINTS = 300;
const COW_POINTS = 500;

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
    new Sprite(["....kkkkkk....", "..kkkkkkkkkk..", ".kkkkggggkkkk.", ".kkggggggggkk.", "kkkgg....ggkkk", "kkgg......ggkk", "kkgg......ggkk", "kkkgg....ggkkk", ".kkggggggggkk.", ".kkkkggggkkkk.", "..kkkkkkkkkk..", "....kkkkkk...."], { k: "#5a5268", g: "#9a97a4" }),
    // Giftfass
    new Sprite(["..kkkkkkkk..", ".gggggggggg.", ".gGGGGGGGGg.", "kkkkkkkkkkkk", ".gyyyyyyyyg.", ".gykkyykkyg.", ".gykkyykkyg.", ".gyyykkyyyg.", ".gyykyykyyg.", ".gyyyyyyyyg.", "kkkkkkkkkkkk", ".gGGGGGGGGg.", ".gggggggggg.", "..kkkkkkkk.."], { k: "#2a3a1c", g: "#6fc040", G: "#9ae860", y: "#ffe27a" }),
  ],
  // Brocken: Satellit, Kühlschrank
  [
    new Sprite(["bbbbbbb..............bbbbbbb", "bcbcbcb....gggggg....bcbcbcb", "bbbbbbb...gggggggg...bbbbbbb", "bcbcbcb..ggwwwwwwgg..bcbcbcb", "bbbbbbbkkggwggggwggkkbbbbbbb", "bcbcbcbkkggwgyygwggkkbcbcbcb", "bbbbbbbkkggwgyygwggkkbbbbbbb", "bcbcbcbkkggwggggwggkkbcbcbcb", "bbbbbbb..ggwwwwwwgg..bbbbbbb", "bcbcbcb...gggggggg...bcbcbcb", "bbbbbbb....gggggg....bbbbbbb", "............kkkk............", "..........kkkkkkkk..........", "...........wwwwww..........."], { b: "#3f6fc8", c: "#7fa8f0", g: "#c9c3d6", w: "#f4f1fa", y: "#ff9f1c", k: "#8a839c" }),
    new Sprite(["wwwwwwwwwwwwwwww", "wccccccccccccccw", "wccccccccccckccw", "wcrrcccccccckccw", "wccccccccccckccw", "wccccccccccccccw", "wwwwwwwwwwwwwwww", "wccccccccccccccw", "wccccccccccckccw", "wcccccyyccckkccw", "wccccccccccckccw", "wccccccccccckccw", "wcggccccccccccwc", "wccccccccccccccw", "wccccccccccccccw", "wccccccccccccccw", "wccccccccccccccw", "wwwwwwwwwwwwwwww", ".kk..........kk."], { w: "#e8e4f0", c: "#b8d8d0", k: "#5d6a80", r: "#d4301c", y: "#ffd23c", g: "#5a9a48" }),
  ],
];
const PIRATE = new Sprite([".......kkkk.......", ".....kkwwwwkk.....", "....kwwkwwkwwk....", "....kwwwkkwwwk....", ".gggggggggggggggg.", "gyggyggyggyggyggyg", "gggggggggggggggggg", "..gggggggggggggg..", ".....gggggggg....."], { k: "#2a1420", w: "#d6f4c8", g: "#8a5a96", y: "#ffe27a" });
const CAPTAIN = new Sprite(["............kkkkkk............", "..........kkkkkkkkkk..........", ".......kkkkkkwwkkkkkkkk.......", "......rrrrrrrrrrrrrrrrrr......", ".......wwwwwwwwwwwwwwww.......", ".......wwkkkkwwwwkkwwww.......", ".......wwkkkkwwwwkkwwww.......", ".......wwwkkwwkkwwwwwww.......", "........wwwwwwwwwwwwww........", ".........wkwkwkwkwkwk.........", "...gggggggggggggggggggggggg...", ".gggggggggggggggggggggggggggg.", "gyyggyyggyyggyyggyyggyyggyyggg", "gyyggyyggyyggyyggyyggyyggyyggg", "GGGGGGGGGGGGGGGGGGGGGGGGGGGGGG", ".GGGGGGGGGGGGGGGGGGGGGGGGGGGG.", "...GGGGGGGGGGGGGGGGGGGGGGGG...", "......kkkk....kkkk....kkkk....", ".......oo......oo......oo....."], { k: "#2a1420", w: "#e8f4d0", r: "#d4301c", g: "#a8683c", G: "#74432a", y: "#ffe27a", o: "#ff9f1c" });
const COW = new Sprite(["h....h..........", "wwwwww..........", "wkwwkwwwwkkkww.w", "wwwwwwwwkkkkwww.", "ppppwwwwwkkwwww.", "pkpkwwkkwwwwwkw.", "ppppwwkkkwwwkkw.", "....wwwkwwwwwkw.", ".....wwwwwpppw..", ".....ww.ww.pww..", ".....kk.kk..kk.."], { h: "#d9b98a", w: "#fffdf0", k: "#3a2a34", p: "#ff9ac0" });
const ICONS: Record<Extra, Sprite> = {
  schild: new Sprite(["bbbbbbbbb", "bwwwbwwwb", "bwwwbwwwb", "bbbbbbbbb", ".bwwbwwb.", "..bwbwb..", "...bbb..."], { b: "#2350b8", w: "#a9c8ff" }),
  faecher: new Sprite([".......rr", "....r..rr", "..r......", "rr..r..rr", "..r......", "....r..rr", ".......rr"], { r: "#8a2be2" }),
  bombe: new Sprite([".rr...rr.", ".rr...rr.", ".rr...rr.", ".rr...rr.", ".rrr.rrr.", "..rrrrr..", "...rrr..."], { r: "#d4301c" }),
  uhr: new Sprite(["bbbbbbbbb", ".bwwwwwb.", ".byyyyyb.", "..byyyb..", "...byb...", "..bwywb..", ".bwwywwb.", ".byyyyyb.", "bbbbbbbbb"], { b: "#8a5a3a", w: "#ffffff", y: "#e0902c" }),
  birne: new Sprite(["gg.......", ".gg......", "..gg.....", "...kkkk..", "..kkwkkk.", "..kwkkkk.", "..kkkkkk.", "..kkkkkk.", "...kkkk.."], { g: "#8a8794", k: "#3a3448", w: "#c9c3d6" }),
  sucher: new Sprite(["...rrr...", ".rr.r.rr.", ".r..r..r.", "r.......r", "rrr.k.rrr", "r.......r", ".r..r..r.", ".rr.r.rr.", "...rrr..."], { r: "#d4301c", k: "#2a1420" }),
};

interface Ship { x: number; y: number; vx: number; vy: number; a: number; safe: number; out: number; cooldown: number; shield: boolean; fan: number; seek: number; ball: number; burn: boolean }
export interface Junk { x: number; y: number; vx: number; vy: number; size: 0 | 1 | 2; look: number; spin: number; turn: number }
interface Laser { x: number; y: number; vx: number; vy: number; life: number; owner: PlayerIndex | null; seek?: boolean }
interface Comet { x: number; y: number; vx: number; vy: number; wait: number }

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
  pirate: { x: number; y: number; vx: number; shoot: number; hp: number; captain: boolean } | null = null;
  comet: Comet | null = null;
  cow: { x: number; y: number; vx: number } | null = null;
  /** So lange kriecht der Schrott noch. */
  slow = 0;
  private cometIn = 300;
  private cowIn = 700;
  private wind = 0;
  private backdrop = new Backdrop();
  private pirateIn = 900;
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private pause = 0;
  private tick = 0;
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.ships = Array.from({ length: o.players }, (_, i) => this.ship(i));
    this.level = (o.start ?? 1) - 1;
    this.startLevel();
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Ladung", "Load")} ${this.level}` };
  }

  get sector(): Sector {
    return SECTORS[(this.level - 1) % SECTORS.length]!;
  }

  private ship(i: number): Ship {
    // Am Schwarzen Loch geht es weiter außen los.
    const off = this.level > 0 && this.sector === "loch" ? 110 : 40;
    return { x: this.o.players === 1 ? W / 2 - (off > 40 ? off : 0) : i ? W / 2 + off : W / 2 - off, y: H / 2, vx: 0, vy: 0, a: i ? 0 : this.o.players === 1 ? -Math.PI / 2 : Math.PI, safe: SAFE, out: 0, cooldown: 0, shield: false, fan: 0, seek: 0, ball: 0, burn: false };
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
    for (const [i, s] of this.ships.entries()) {
      s.safe = Math.max(s.safe, 90);
      if (this.sector === "loch" && !s.out) Object.assign(s, { x: this.ship(i).x, y: H / 2, vx: 0, vy: 0 });
    }
    this.wind = 0;
    this.comet = null;
    this.cometIn = 240;
    this.pirate = null;
    if (this.sector === "schrottplatz") {
      this.pirate = { x: 0, y: 50, vx: 0.6, shoot: 150, hp: 5 + this.o.players * 2, captain: true };
      this.o.sound("warn");
    }
  }

  private piece(at: { x: number; y: number }, size: 0 | 1 | 2, speed: number): Junk {
    const a = this.o.random() * 2 * Math.PI;
    const v = speed * (0.7 + this.o.random() * 0.6) * [1.7, 1.3, 1][size]!;
    return { x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, look: size === 1 ? (this.level > 2 && this.o.random() < 0.22 ? BARREL : Math.floor(this.o.random() * 2)) : Math.floor(this.o.random() * JUNK[size]!.length), spin: this.o.random() * 32, turn: (this.o.random() - 0.5) * 0.3 };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.ships.forEach((s, i) => this.fly(s, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.slow > 0) this.slow--;
    const pace = this.slow ? 0.4 : 1;
    for (const j of this.junk) {
      j.x = wrap(j.x + j.vx * pace, W);
      j.y = wrap(j.y + j.vy * pace, H);
      j.spin += j.turn * pace;
    }
    if (this.sector === "loch") this.updateHole();
    if (this.sector === "sonne") this.updateWind();
    this.updateBalls();
    this.updateComet();
    this.updateCow();
    this.updatePirate();
    this.updateLasers();
    this.updateExtra();
    this.ships.forEach((s, i) => {
      if (s.out || s.safe > 0) return;
      const hit = this.junk.find((j) => near(s, j) < RADIUS[j.size] + 4);
      const rammed = (this.pirate && near(s, this.pirate) < (this.pirate.captain ? 18 : 14)) || (this.comet && !this.comet.wait && near(s, this.comet) < 12);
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
      this.o.sound("level");
      this.startLevel();
    }
  }

  /** Das Loch zieht alles an, verschluckt es und spuckt es am Rand wieder aus. */
  private updateHole(): void {
    const pull = (b: { x: number; y: number; vx: number; vy: number }, force: number) => {
      const d = Math.hypot(HOLE.x - b.x, HOLE.y - b.y);
      if (d > HOLE.reach) return false;
      const f = (force * (1.15 - d / HOLE.reach)) / (d || 1);
      b.vx += (HOLE.x - b.x) * f;
      b.vy += (HOLE.y - b.y) * f;
      return d < HOLE.core;
    };
    const out = () => {
      for (let n = 0; ; n++) {
        const a = this.o.random() * 2 * Math.PI;
        const at = { x: W / 2 + Math.cos(a) * 150, y: H / 2 + Math.sin(a) * 110 };
        if (n > 8 || this.ships.every((s) => s.out || near(s, at) > 60)) return at;
      }
    };
    this.junk = this.junk.map((j) => {
      if (pull(j, 0.012)) {
        this.fx.burst(HOLE.x, HOLE.y, ["#c8a0ff", "#ffffff"], 10, 1.6);
        return { ...this.piece(out(), j.size, LEVELS[this.o.skill].speed), look: j.look };
      }
      const v = Math.hypot(j.vx, j.vy);
      if (v > 1.5) Object.assign(j, { vx: (j.vx / v) * 1.5, vy: (j.vy / v) * 1.5 });
      return j;
    });
    for (const [i, s] of this.ships.entries()) {
      if (s.out || !pull(s, 0.028)) continue;
      Object.assign(s, out(), { vx: 0, vy: 0, safe: Math.max(s.safe, 70) });
      this.fx.burst(HOLE.x, HOLE.y, ["#c8a0ff", TEAM[i]!, "#ffffff"], 24, 2.4);
      this.fx.burst(s.x, s.y, ["#c8a0ff", "#ffffff"], 24, 2);
      this.o.sound("plop");
    }
    this.lasers = this.lasers.filter((l) => !pull(l, 0.16));
  }

  /** Wie stark der Sonnenwind gerade weht, mit Vorzeichen; er wechselt jedes Mal die Seite. */
  private get gust(): number {
    const t = this.wind % WIND.every;
    return t < WIND.every - WIND.blow ? 0 : Math.floor(this.wind / WIND.every) % 2 ? -1 : 1;
  }

  private updateWind(): void {
    this.wind++;
    const t = this.wind % WIND.every;
    if (t === WIND.every - WIND.warn) this.o.sound("warn");
    if (t === WIND.every - WIND.blow) this.o.sound("water");
    for (const j of this.junk) j.x = wrap(j.x + this.gust * 0.7, W);
    for (const s of this.ships) if (!s.out) s.vx += this.gust * 0.022;
  }

  private ballAt(s: Ship): { x: number; y: number } {
    return { x: wrap(s.x + Math.cos(this.tick / 9) * BALL_REACH, W), y: wrap(s.y + Math.sin(this.tick / 9) * BALL_REACH, H) };
  }

  private updateBalls(): void {
    for (const [i, s] of this.ships.entries()) {
      if (s.out || s.ball <= 0) continue;
      s.ball--;
      const ball = this.ballAt(s);
      const hit = this.junk.find((j) => j.look !== BARREL && near(j, ball) < RADIUS[j.size] + 5) ?? this.junk.find((j) => near(j, ball) < RADIUS[j.size] + 5 && near(j, s) > BLAST_SHIP);
      if (hit) this.smash(hit, i as PlayerIndex);
      if (this.pirate && s.ball % 15 === 0 && near(this.pirate, ball) < 16) this.hitPirate(i as PlayerIndex);
    }
  }

  /** Bei Eis und in der Milchstraße, später überall: ein Komet, vom Rand her angekündigt. */
  private updateComet(): void {
    const c = this.comet;
    if (!c) {
      if ((this.sector !== "eis" && this.sector !== "milch" && this.level <= SECTORS.length) || !this.junk.length || --this.cometIn > 0) return;
      const left = this.o.random() < 0.5;
      const y = 40 + this.o.random() * 160;
      this.comet = { x: left ? 0 : W, y, vx: left ? 3 : -3, vy: (H / 2 - y) * 0.012, wait: 70 };
      this.o.sound("warn");
      return;
    }
    if (c.wait > 0) {
      if (--c.wait === 0) this.o.sound("slide");
      return;
    }
    c.x += c.vx;
    c.y += c.vy;
    this.fx.puff(c.x, c.y, this.tick % 2 ? "#b8f0ff" : "#ffffff", 3, -c.vx * 0.1, (this.tick % 5) * 0.1 - 0.2, 26);
    if (c.x >= 0 && c.x <= W) return;
    this.comet = null;
    this.cometIn = 420 + this.o.random() * 300;
  }

  /** Ab und zu treibt eine Kuh vorbei. Wer sie einlädt, bekommt Finderlohn. */
  private updateCow(): void {
    const c = this.cow;
    if (!c) {
      if (this.level < 3 || --this.cowIn > 0) return;
      this.cowIn = this.sector === "milch" ? 500 : 1500 + this.o.random() * 900;
      const left = this.o.random() < 0.5;
      this.cow = { x: left ? -10 : W + 10, y: 30 + this.o.random() * 180, vx: left ? 0.45 : -0.45 };
      this.o.sound("moo");
      return;
    }
    c.x += c.vx;
    const i = this.ships.findIndex((s) => !s.out && Math.hypot(s.x - c.x, s.y - c.y) < 15);
    if (i >= 0) {
      this.earn(i as PlayerIndex, COW_POINTS);
      this.fx.points(c.x, c.y - 8, COW_POINTS);
      this.fx.burst(c.x, c.y, ["#fffdf0", "#ff9ac0"], 24, 1.8);
      this.o.sound("coin");
      this.o.sound("moo");
    }
    if (i >= 0 || c.x < -12 || c.x > W + 12) this.cow = null;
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
      if (this.tick % 3 === 0) this.fx.puff(s.x - Math.cos(s.a) * 10, s.y - Math.sin(s.a) * 10, this.tick % 2 ? "#ff9f1c" : "#8a839c", 2, -Math.cos(s.a) * 0.8, -Math.sin(s.a) * 0.8, 18);
    }
    const v = Math.hypot(s.vx, s.vy);
    const brake = v > FASTEST ? FASTEST / v : DRAG;
    s.vx *= brake;
    s.vy *= brake;
    s.x = wrap(s.x + s.vx, W);
    s.y = wrap(s.y + s.vy, H);
    if (!input.fire || s.cooldown > 0 || this.lasers.filter((l) => l.owner === i).length >= MAX_LASERS) return;
    for (const d of s.fan > 0 ? [-0.22, 0, 0.22] : [0]) this.lasers.push({ x: s.x + Math.cos(s.a) * 8, y: s.y + Math.sin(s.a) * 8, vx: Math.cos(s.a + d) * LASER + s.vx * 0.4, vy: Math.sin(s.a + d) * LASER + s.vy * 0.4, life: LASER_LIFE, owner: i, seek: s.seek > 0 });
    if (s.fan > 0) s.fan--;
    if (s.seek > 0) s.seek--;
    s.cooldown = 13;
    this.o.sound("zap");
  }

  private updateLasers(): void {
    this.lasers = this.lasers.filter((l) => {
      if (l.seek) this.steer(l);
      l.x = wrap(l.x + l.vx, W);
      l.y = wrap(l.y + l.vy, H);
      if (--l.life <= 0) return false;
      if (l.owner === null) {
        const i = this.ships.findIndex((s) => !s.out && s.safe === 0 && near(s, l) < 7);
        if (i < 0) return true;
        this.crash(this.ships[i]!, i as PlayerIndex);
        return false;
      }
      if (this.pirate && near(this.pirate, l) < (this.pirate.captain ? 16 : 11)) {
        this.hitPirate(l.owner);
        return false;
      }
      if (this.comet && !this.comet.wait && near(this.comet, l) < 12) {
        const { x, y } = this.comet;
        this.earn(l.owner, COMET_POINTS);
        this.fx.points(x, y - 6, COMET_POINTS);
        this.fx.burst(x, y, ["#b8f0ff", "#ffffff", "#5ab0e0"], 40, 3);
        this.o.sound("shatter");
        this.comet = null;
        this.cometIn = 420 + this.o.random() * 300;
        this.drop({ x: wrap(x, W), y: wrap(y, H) });
        return false;
      }
      const hit = this.junk.find((j) => near(j, l) < RADIUS[j.size] + 2);
      if (!hit) return true;
      this.smash(hit, l.owner);
      return false;
    });
  }

  /** Zielsucher biegen zum nächsten Stück Schrott ab. */
  private steer(l: Laser): void {
    const goals = [...this.junk, ...(this.pirate ? [this.pirate] : [])];
    const goal = goals.reduce<{ x: number; y: number } | null>((a, b) => (a && near(a, l) <= near(b, l) ? a : b), null);
    if (!goal) return;
    const v = Math.hypot(l.vx, l.vy);
    const now = Math.atan2(l.vy, l.vx);
    const a = now + clamp(angleTo(now, Math.atan2(across(l.y, goal.y, H), across(l.x, goal.x, W))), -0.13, 0.13);
    l.vx = Math.cos(a) * v;
    l.vy = Math.sin(a) * v;
  }

  private smash(j: Junk, by: PlayerIndex): void {
    this.earn(by, POINTS[j.size]);
    if (j.size === 0) this.fx.points(j.x, j.y - 4, POINTS[0]);
    this.split(j, by);
  }

  private hitPirate(by: PlayerIndex): void {
    const p = this.pirate!;
    if (--p.hp > 0) {
      this.fx.burst(p.x, p.y, ["#ffe27a", "#a8683c"], 12, 1.8);
      return this.o.sound("clang");
    }
    const points = p.captain ? 1500 : 500;
    this.fx.burst(p.x, p.y, ["#ffe27a", "#8a5a96", "#ffffff"], p.captain ? 80 : 40, p.captain ? 3.8 : 2.8);
    this.fx.points(p.x, p.y - 8, points);
    this.earn(by, points);
    this.o.sound("boom");
    this.pirate = null;
    this.pirateIn = 1000 + this.o.random() * 600;
    if (p.captain) this.drop(p);
  }

  private drop(at: { x: number; y: number }): void {
    this.extra ??= { x: at.x, y: at.y, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, life: 600 };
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
    if (j.size === 1 && j.look === BARREL) return this.explode(j, by);
    this.fx.burst(j.x, j.y, ["#c9c3d6", "#ff9f1c", "#8a839c"], 8 + j.size * 8, 1.4 + j.size * 0.5);
    this.o.sound(j.size === 2 ? "boom" : j.size === 1 ? "hit" : "clink");
    if (j.size > 0) for (let k = 0; k < 2; k++) this.junk.push(this.piece(j, (j.size - 1) as 0 | 1, LEVELS[this.o.skill].speed * (1 + this.level * 0.05)));
    if (by !== null && this.o.random() < DROP_RATE) this.drop(j);
  }

  /** Ein Giftfass bleibt nicht allein: Alles in der Nähe zerfällt mit, Schiffe auch. */
  private explode(b: Junk, by: PlayerIndex | null): void {
    this.fx.burst(b.x, b.y, ["#9ae860", "#ffe27a", "#ffffff"], 50, 4);
    this.o.sound("boom");
    for (const j of this.junk.filter((n) => near(n, b) < BLAST + RADIUS[n.size] / 2)) {
      if (!this.junk.includes(j)) continue; // schon von einem anderen Fass erwischt
      if (by !== null) this.smash(j, by);
      else this.split(j, by);
    }
    this.ships.forEach((s, i) => near(s, b) < BLAST_SHIP && this.crash(s, i as PlayerIndex));
  }

  private crash(s: Ship, i: PlayerIndex): void {
    if (s.out || s.safe > 0) return;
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
    else if (kind === "sucher") s.seek = 16;
    else if (kind === "birne") s.ball = BALL;
    else if (kind === "uhr") this.slow = SLOW;
    else for (const j of this.junk.filter((n) => n.size === 0)) {
      this.earn(i, POINTS[0]);
      this.split(j, null);
    }
    this.fx.burst(s.x, s.y, ["#ffe27a", "#ffffff"], 18, 1.8);
    this.o.sound(kind === "uhr" ? "freeze" : "power");
  }

  /** Ab der zweiten Ladung kreuzt ein Schrottpirat und schießt. */
  private updatePirate(): void {
    const p = this.pirate;
    if (!p) {
      if (this.level < 2 || !this.junk.length || --this.pirateIn > 0) return;
      const left = this.o.random() < 0.5;
      this.pirate = { x: left ? 0 : W - 1, y: 30 + this.o.random() * 180, vx: left ? 0.9 : -0.9, shoot: 80, hp: 1, captain: false };
      this.o.sound("whistle");
      return;
    }
    p.x += p.vx * (this.slow ? 0.4 : 1);
    if (p.captain) p.x = wrap(p.x, W);
    p.y = clamp(p.y + Math.sin(this.tick / 26) * 0.7, 14, H - 14);
    if (p.x < 0 || p.x > W) {
      this.pirate = null;
      this.pirateIn = 900 + this.o.random() * 600;
      return;
    }
    if (--p.shoot > 0) return;
    p.shoot = LEVELS[this.o.skill].pirate * (p.captain ? 1.2 : 1);
    const target = this.ships.filter((s) => !s.out).sort((a, b) => near(a, p) - near(b, p))[0];
    if (!target) return;
    const a = Math.atan2(across(p.y, target.y, H), across(p.x, target.x, W)) + (this.o.random() - 0.5) * 0.5;
    for (const d of p.captain ? [-0.3, 0, 0.3] : [0]) this.lasers.push({ x: p.x, y: p.y, vx: Math.cos(a + d) * 2.2, vy: Math.sin(a + d) * 2.2, life: 90, owner: null });
    this.o.sound("shoot");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.ships[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!me || me.out) return out;
    const go = (a: number, power: number, fire = false): PlayerInput => ({ x: Math.cos(a) * power, y: Math.sin(a) * power, fire, analog: true });
    // Was kommt in der nächsten Sekunde zu nah?
    interface Thing { x: number; y: number; vx: number; vy: number; size: 0 | 1 | 2; look?: number }
    let danger: Thing | null = null;
    let soonest = 42;
    const comets: Thing[] = this.comet && !this.comet.wait ? [{ ...this.comet, size: 1 }] : [];
    for (const j of [...this.junk, ...comets]) {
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
    // Vor Giftfässern erst Abstand halten, dann schießen.
    const barrel = this.junk.find((j) => j.size === 1 && j.look === BARREL && near(me, j) < BLAST_SHIP + 14);
    if (barrel) return go(Math.atan2(-across(me.y, barrel.y, H), -across(me.x, barrel.x, W)), 1);
    const treat = [this.extra, this.cow].filter((e) => e !== null).find((e) => near(me, e) < 100);
    if (!danger && treat) return go(Math.atan2(across(me.y, treat.y, H), across(me.x, treat.x, W)), 1, this.tick % 16 < 8);
    const targets: Thing[] = [...this.junk, ...(this.pirate ? [{ ...this.pirate, vy: 0, size: 1 as const }] : [])];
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
    this.backdrop.draw(g, this.sector, (b) => paintSector(b, this.sector));
    for (let i = 0; i < 26; i++) if ((time + i * 23) % 150 > 12) rect(g, i % 3 ? "#a9b6e0" : "#fffdf0", wrap(((i * 0.618034) % 1) * W - time * (1 + (i % 3)) * 0.05, W), ((i * 0.7548777 + 0.31) % 1) * H, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
    if (this.sector === "loch") {
      for (let k = 0; k < 70; k++) {
        const p = (k / 70 + time / 420) % 1;
        const far = HOLE.core + (1 - p) * (1 - p) * 78;
        const a = (k % 3) * 2.09 + p * 9 + (k % 4) * 0.12;
        rect(g, p > 0.75 ? "#ffe9b8" : p > 0.4 ? "#c8a0ff" : "#5d4a9c", HOLE.x + Math.cos(a) * far, HOLE.y + Math.sin(a) * far * 0.8, p > 0.5 ? 2 : 1, p > 0.5 ? 2 : 1);
      }
      disc(g, HOLE.x, HOLE.y, HOLE.core + 3, () => "#ffb86a");
      disc(g, HOLE.x, HOLE.y, HOLE.core + 1, () => "#05040c");
    }
    if (this.sector !== "sonne") return;
    const t = this.wind % WIND.every;
    const side = Math.floor(this.wind / WIND.every) % 2 ? -1 : 1;
    if (this.gust) for (let k = 0; k < 34; k++) rect(g, k % 3 ? "#ff9f1c" : "#ffe27a", wrap(k * 53 + time * side * (5 + (k % 3)), W), (k * 37) % H, 18 + (k % 4) * 4, 1);
    else if (t > WIND.every - WIND.warn && time % 14 < 8) for (let k = 0; k < 6; k++) for (let n = 0; n < 5; n++) rect(g, "#ffe27a", (side > 0 ? 8 + n * 2 : W - 10 - n * 2), 24 + k * 38 + n * 2, 2, 18 - n * 4 > 0 ? 18 - n * 4 : 2);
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
    if (this.pirate) {
      const { x, y, hp, captain } = this.pirate;
      around(x, y, 18, (x, y) => (captain ? CAPTAIN : PIRATE).draw(g, x, y));
      for (let k = 0; k < 4; k++) if (!captain) rect(g, (this.tick >> 3) % 4 === k ? "#ffffff" : "#ff9f1c", x - 6 + k * 4, y + 5, 2, 1);
      if (captain) for (let k = 0; k < hp; k++) rect(g, "#ff5a3c", x - hp * 2 + k * 4, y - 15, 3, 3);
    }
    if (this.comet) this.drawComet(g, this.comet);
    if (this.cow) COW.draw(g, this.cow.x, this.cow.y, { steps: Math.floor(this.tick / 9), flip: this.cow.vx > 0 });
    this.ships.forEach((s, i) => {
      if (s.out) return;
      if (s.ball > 0 && (s.ball > 90 || s.ball % 12 > 4)) {
        const a = this.tick / 9;
        for (let k = 2; k < 5; k++) rect(g, "#c9c3d6", s.x + Math.cos(a) * k * 5 - 1, s.y + Math.sin(a) * k * 5 - 1, 2, 2);
        const { x, y } = this.ballAt(s);
        disc(g, x, y, 5, (dx, dy) => (dx + dy < -3 ? "#c9c3d6" : "#5a5268"));
      }
      if (s.safe % 12 > 6) return;
      around(s.x, s.y, 12, (x, y) => {
        if (s.burn && this.tick % 4 < 3) for (let k = 0; k < 3; k++) rect(g, k ? "#ff9f1c" : "#ffe27a", x - Math.cos(s.a) * (8 + k * 3) - 2 + k / 2, y - Math.sin(s.a) * (8 + k * 3) - 2 + k / 2, 4 - k, 4 - k);
        SHIPS[i]!.draw(g, x, y, { steps: Math.round((s.a / (2 * Math.PI)) * 32) });
        if (s.shield) for (let k = 0; k < 12; k++) rect(g, k % 2 ? "#ffffff" : "#5e97ff", x + Math.cos(k * 0.524 + this.tick / 20) * 13 - 1, y + Math.sin(k * 0.524 + this.tick / 20) * 13 - 1, 2, 2);
      });
    });
    for (const l of this.lasers) {
      const c = l.owner === null ? "#b8f07a" : l.seek ? "#ffe27a" : ["#ff8a6a", "#7fb0ff"][l.owner]!;
      for (let k = 0; k < 3; k++) rect(g, k ? c : "#ffffff", l.x - l.vx * k * 0.6 - 1, l.y - l.vy * k * 0.6 - 1, 2, 2);
    }
    this.fx.draw(g);
  }

  private drawComet(g: CanvasRenderingContext2D, c: Comet): void {
    const dir = Math.sign(c.vx);
    if (c.wait > 0) {
      // Blinkender Pfeil am Rand
      if (c.wait % 16 > 6) for (let k = 0; k < 6; k++) rect(g, "#b8f0ff", (dir > 0 ? 4 : W - 6) + dir * k * 2, c.y - 6 + k, 2, 12 - k * 2);
      return;
    }
    for (let k = 1; k < 9; k++) rect(g, k % 2 ? "#5ab0e0" : "#b8f0ff", c.x - c.vx * k * 1.6, c.y - c.vy * k * 1.6 - 4 + k / 2, 5, 9 - k);
    disc(g, c.x, c.y, 7, (dx, dy) => (dx + dy < -3 ? "#ffffff" : dx + dy < 4 ? "#b8f0ff" : "#5ab0e0"));
  }
}

/** Scheibe aus Klötzchen; paint bestimmt die Farbe nach dem Abstand zur Mitte. */
function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, paint: (dx: number, dy: number) => string): void {
  for (let dy = -r; dy < r; dy++) for (let dx = -r; dx < r; dx++) if ((dx + 0.5) ** 2 + (dy + 0.5) ** 2 < r * r) rect(g, paint(dx, dy), x + dx, y + dy, 1, 1);
}

/** Kugel mit Licht von links oben, die Farben von hell nach dunkel mit weichen Übergängen. */
function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number, colors: readonly string[], stripes = 0): void {
  disc(g, x, y, r, (dx, dy) => {
    const shade = ((dx + dy) / r + 1.1) / 2.3 + (stripes ? Math.max(0, Math.sin(dy / stripes)) * 0.12 : 0);
    const at = clamp(shade * colors.length - 0.5, 0, colors.length - 1);
    const k = Math.min(Math.floor(at), colors.length - 2);
    const part = (n: number) => Math.round(parseInt(colors[k]!.slice(n, n + 2), 16) * (k + 1 - at) + parseInt(colors[k + 1]!.slice(n, n + 2), 16) * (at - k));
    return `rgb(${part(1)} ${part(3)} ${part(5)})`;
  });
}

function paintSector(g: CanvasRenderingContext2D, sector: Sector): void {
  const sky = { ring: "#141a38", mond: "#10142a", nebel: "#1e1236", loch: "#0e0a20", sonne: "#2a1220", eis: "#0e2038", schrottplatz: "#1c1a2c", milch: "#12183c" }[sector];
  rect(g, sky, 0, 0, W, H);
  /** Wolken aus überlagerten Wellen; je Schwelle eine Farbe. */
  const clouds = (steps: readonly (readonly [number, string])[], shape: (x: number, y: number) => number) => {
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const v = shape(x, y) + (((x + y) / 2) & 1 ? 0.12 : 0);
      const c = steps.findLast(([from]) => v > from);
      if (c) rect(g, c[1], x, y, 2, 2);
    }
  };
  const waves = (x: number, y: number) => Math.sin(x / 37 + Math.sin(y / 29) * 1.4) + Math.sin(y / 31 + Math.sin(x / 23) * 1.2) * 0.8 + Math.sin((x + y) / 17) * 0.3;
  if (sector === "nebel") clouds([[0.3, "#2c1848"], [0.9, "#40205c"], [1.4, "#5a2a68"]], waves);
  if (sector === "loch") clouds([[0.9, "#17102e"], [1.4, "#20163c"]], waves);
  if (sector === "sonne") clouds([[0.6, "#341620"], [1.2, "#421c20"]], waves);
  if (sector === "milch") clouds([[-0.4, "#1c2450"], [0.2, "#2a3264"], [0.8, "#424a80"]], (x, y) => 1.1 - Math.abs(y - 190 + x * 0.45) / 34 + waves(x, y) * 0.35);
  for (let i = 0; i < 80; i++) rect(g, i % 5 ? "#5a6498" : "#c9d0f0", ((i * 0.618034) % 1) * W, ((i * 0.7548777 + (i % 7) * 0.13) % 1) * H, i % 11 ? 1 : 2, i % 11 ? 1 : 2);
  if (sector === "ring") {
    const ring = (front: boolean) => {
      for (let a = front ? 0 : Math.PI; a < (front ? Math.PI : 2 * Math.PI); a += 0.03) for (const [r, c] of [[34, "#f0d8a0"], [38, "#b89060"], [42, "#e0c088"]] as const) rect(g, c, 254 + Math.cos(a) * r, 54 + Math.sin(a) * r * 0.28 - Math.cos(a) * r * 0.22, 2, 1);
    };
    ring(false);
    ball(g, 254, 54, 24, ["#f0b070", "#e09a58", "#c8703a", "#9a4c2a", "#5c2c28"], 3);
    ring(true);
    ball(g, 46, 190, 8, ["#8a94b8", "#5d6890", "#38426a"]);
  } else if (sector === "mond") {
    disc(g, 160, 410, 210, (dx, dy) => (dx * dx + (dy + 4) ** 2 > 206 * 206 ? "#5a6078" : ((dx + dy) / 2) & 1 && dy > -190 ? "#2c3148" : "#343a54"));
    for (const [x, y, w] of [[70, 226, 26], [150, 214, 34], [226, 222, 20], [120, 232, 14], [262, 234, 24]] as const) {
      rect(g, "#23273c", x, y, w, 4);
      rect(g, "#5a6078", x + 2, y + 4, w - 4, 1);
    }
    ball(g, 60, 52, 18, ["#7fc0e8", "#4a90c8", "#2a64a0", "#1c3c70"]);
    for (const [x, y, w, h] of [[50, 44, 12, 4], [54, 48, 14, 6], [58, 58, 8, 6], [68, 44, 4, 4]] as const) rect(g, "#5a9a58", x, y, w, h);
    // Fahne der Müllabfuhr
    rect(g, "#8a839c", 186, 186, 1, 18);
    rect(g, "#a8602c", 187, 186, 12, 7);
  } else if (sector === "sonne") {
    for (const [r, c] of [[104, "#4a2020"], [94, "#6c2c1e"], [86, "#a8481c"]] as const) disc(g, -26, 124, r, (dx, dy) => ((dx * dx + dy * dy > (r - 6) ** 2) && ((dx + dy) / 2) & 1 ? sky : c));
    disc(g, -26, 124, 78, (dx, dy) => (Math.sin(dx / 7) + Math.sin(dy / 6 + dx / 13) > 1 ? "#ffc24b" : "#e8862c"));
  } else if (sector === "eis") {
    ball(g, 250, 178, 40, ["#a8d8e8", "#78b0d0", "#4a80ac", "#2c5480", "#1a3454"], 5);
    for (const [x, y] of [[40, 40], [66, 58], [92, 34], [30, 70]] as const) ball(g, x, y, 5, ["#6a90b0", "#406488", "#284460"]);
  } else if (sector === "schrottplatz") {
    // Berge aus Wracks am unteren Rand, darüber ein Kran
    for (let k = 0; k < 60; k++) {
      const x = (k * 47) % W;
      const h = 14 + ((k * 29) % 30) + Math.abs(x - 160) / 6;
      rect(g, ["#2a273e", "#322e48", "#24213a"][k % 3]!, x, H - h, 16 + (k % 4) * 6, h);
      rect(g, "#3e3a56", x, H - h, 16 + (k % 4) * 6, 1);
    }
    for (let y = 60; y < H; y += 8) for (let n = 0; n < 8; n++) rect(g, "#3e3a56", 266 + n, y + n, 1, 1);
    rect(g, "#3e3a56", 264, 56, 2, H);
    rect(g, "#3e3a56", 274, 56, 2, H);
    rect(g, "#3e3a56", 196, 56, 100, 3);
    rect(g, "#3e3a56", 208, 59, 1, 34);
    rect(g, "#5a5478", 200, 93, 17, 5);
  } else if (sector === "milch") {
    // Käsemond
    ball(g, 262, 46, 20, ["#f0d078", "#d8b058", "#a88040", "#6c5038"]);
    for (const [x, y, w] of [[252, 38, 6], [264, 50, 8], [262, 34, 4], [250, 52, 4]] as const) rect(g, "#a07838", x, y, w, w - 1);
  }
}
