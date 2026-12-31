import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, smoke } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 3;
export const LAPS = 4;
/** Halbe Breite der gemähten Bahn. */
const ROAD = 17;
const TOP_SPEED = 1.75;
/** Im hohen Gras geht es zäh voran. */
const GRASS_SPEED = 0.8;
const POWER = 0.045;
const STEER = 0.062;
const TURBO_TIME = 50;
const TURBO_SPEED = 2.7;
const TURBOS = 3;
const SPIN_TIME = 45;
/** Kisten auf der Bahn: Bananenschale zum Fallenlassen oder Monsterreifen, mit denen man durchs hohe Gras pflügt. */
export const EXTRAS = ["banane", "reifen"] as const;
export type Extra = (typeof EXTRAS)[number];
const BIG_TIME = 420;
const BIG_PUSH = 2.2;
const CRATE_REST = 420;
/** Über die Schanze fliegt man so lange und mindestens so schnell. */
const AIR_TIME = 30;
const AIR_SPEED = 2.3;
/** Der Maulwurf wühlt erst, dann steht der Hügel, dann ist er weg. */
const MOLE_WARN = 70;
const MOLE_TIME = 700;
const MOLE_EVERY = 460;
/** Stützpunkte der Mittellinie nach der Glättung. */
export const SAMPLES = 160;
const READY = 150;
/** Vollgas-Anteil und Schlenker des Computers. */
const BOTS = [
  { gas: 0.8, sway: 9, turbo: 0.002 },
  { gas: 0.9, sway: 6, turbo: 0.006 },
  { gas: 1, sway: 3, turbo: 0.012 },
] as const;

const FLOWER = (c: string) => new Sprite([".cc.", "cyyc", "cyyc", ".cc.", ".g..", ".gg."], { c, y: "#ffe27a", g: "#2f6a2c" });
const BUSH = (dark: string, mid: string, light: string, dot = mid) => new Sprite(["...mmmm...", ".mmllmmmm.", "mmllllmomm", "mllmmmmmmm", "mmmmommmmm", "mmommmmddm", ".mmmmmddd.", "..dddddd.."], { d: dark, m: mid, l: light, o: dot });
const GNOME = new Sprite(["...r...", "..rrr..", ".rrrrr.", ".fffff.", ".wwwww.", ".bwwwb.", ".bbwbb.", ".bbbbb.", ".kk.kk."], { r: "#d4301c", f: "#f0b98a", w: "#fffdf0", b: "#2350b8", k: "#2a1420" });
const LEAVES = { o: "#d4622c", y: "#f0b040", r: "#a83a20" };

interface Look {
  /** Hohes Gras und seine zwei Halmfarben. */
  wild: readonly [string, string, string];
  /** Rand, Bahn, Mähstreifen, Bremsspur. */
  road: readonly [string, string, string, string];
  /** Was neben der Bahn steht; das Erste am seltensten. */
  things: readonly Sprite[];
  /** Teich oder Eis innerhalb der Runde: Fläche und Glanz. */
  middle?: readonly [string, string];
  /** Seitenhalt der Reifen, sonst 0.87; mehr rutscht mehr. */
  slip?: number;
  weather?: readonly [string, number];
  night?: boolean;
}
const LOOKS = {
  sommer: { wild: ["#4f8a3a", "#6aa84a", "#3f7530"], road: ["#fffdf0", "#a4cf6c", "#b6dc80", "#86b052"], things: [GNOME, BUSH("#2f6a2c", "#4a9a44", "#6cb85c"), FLOWER("#ff7a9a"), FLOWER("#ffffff"), FLOWER("#ffb040")] },
  beet: { wild: ["#6a4a30", "#7e5a3a", "#573a24"], road: ["#e8d8b0", "#9cc468", "#aed47a", "#7ea24c"], things: [
    new Sprite(["..kkk..", ".kyyyk.", "kkkkkkk", "..fff..", "b.rrr.b", "bbrrrbb", "..rrr..", "...b...", "...b..."], { k: "#8a4a1c", y: "#ffe27a", f: "#f0c890", r: "#d4301c", b: "#5a3015" }),
    new Sprite(["...gg.....", ".gglggglg.", "gglglglggg", "glgllllglg", "gglllllglg", "glglllglgg", ".gglgglgg.", "...gggg..."], { g: "#4a8a4a", l: "#8cc87a" }),
    new Sprite(["..g..", ".gbg.", ".bg..", ".gbg.", "ggb..", ".bgg.", ".gb..", "..bg."], { g: "#66b04a", b: "#c89a58" }),
    new Sprite(["g.g.g", ".ggg.", ".ooo.", ".ooo.", "..o.."], { g: "#66b04a", o: "#f0802c" }),
  ] },
  herbst: { wild: ["#a87434", "#c48c44", "#8c5c28"], road: ["#fff3d6", "#c4c062", "#d2ce78", "#a09c48"], things: [GNOME, BUSH("#8a3a1c", "#d4622c", "#f0a030", "#ffd05a"), new Sprite(["...gg...", "..gg....", ".oolooo.", "oloolooo", "oloolooo", "oloolooo", ".oolooo."], { g: "#4a7a34", o: "#e8762c", l: "#ffa04c" }), new Sprite([".o.y.", "oyror", ".royo", "y.o.r"], LEAVES), new Sprite(["y.o..", ".ory.", "o.yoo"], LEAVES)], weather: ["#e8862c", 0.5] },
  teich: { wild: ["#3f8a5a", "#58a870", "#31744a"], road: ["#fffdf0", "#94d084", "#a8dc98", "#74b066"], middle: ["#3a8cb4", "#7cc4dc"], things: [GNOME, BUSH("#1f5a3c", "#3a8a5a", "#5cb07a"), new Sprite([".b..b.", ".b..b.", ".bg.b.", ".gg.g.", ".g.gg.", ".g.g.."], { b: "#6b3a1c", g: "#8cc466" }), FLOWER("#c88aff")] },
  winter: { wild: ["#c4d8e8", "#e4eff6", "#a9c2d8"], road: ["#5c7ea6", "#eef6fa", "#ffffff", "#b4cce0"], middle: ["#8cc0d8", "#e4f4fa"], slip: 0.945, things: [
    new Sprite(["...kkk...", "...kkk...", "..kkkkk..", "...www...", "..wkwkw..", "..wwoow..", "..rrrrr..", ".wwwwwww.", ".wwwkwwl.", ".wwwwwll.", "..wwlll.."], { k: "#2a2433", w: "#ffffff", o: "#f08a30", r: "#d4301c", l: "#a9c2d8" }),
    new Sprite(["....w....", "...www...", "...ggg...", "..wwwgg..", "..ggggg..", ".wwwwggg.", ".ggggggg.", "wwwggggww", "....b...."], { w: "#ffffff", g: "#2f6a5c", b: "#5a3015" }),
    new Sprite([".www.", "wwwll", "llll."], { w: "#ffffff", l: "#9ab6d0" }),
  ], weather: ["#ffffff", 0.7] },
  sand: { wild: ["#e4bc74", "#f0d090", "#cc9e58"], road: ["#d4622c", "#c8ce74", "#d6dc88", "#a4aa54"], things: [
    new Sprite(["y.....y.....y", "kk..kkkkk..kk", "sssssssssssss", "slsssslssssls", "ssskssssskkss", "sssksslsskkss", "sssssssssskss"], { y: "#d4301c", k: "#a87438", s: "#d8a454", l: "#f0c880" }),
    new Sprite(["....rrww....", "..rrrwwwrr..", ".wrrrwwrrrw.", "wwwrrwwrrwww", "wwwwrkkrwwww", "rrrrwkkwrrrr", ".rrwwrrwwrr.", "..wwwrrrww..", "....wrrr...."], { r: "#2f8f9c", w: "#fffdf0", k: "#5a3015" }),
    new Sprite(["..o..", "ooooo", ".ooo.", ".o.o."], { o: "#e8604c" }),
    new Sprite([".ppp.", "pwpwp", "pwpwp", ".ppp."], { p: "#f0a8a0", w: "#fff3e8" }),
  ] },
  nacht: { wild: ["#1c3448", "#28465a", "#152838"], road: ["#8a9ac4", "#3e6a68", "#487874", "#2e5454"], things: [
    new Sprite(["..k..", ".kkk.", "kyyyk", "kywyk", "kyyyk", ".kkk.", "..k..", "..k..", "..k.."], { k: "#0d1420", y: "#ffc04a", w: "#fffbe0" }),
    BUSH("#0f2030", "#1d3c48", "#2c5660", "#b8f07a"),
    new Sprite([".rrr.", "rwrrw", "rrrwr", "..f..", "..f.."], { r: "#c4487a", w: "#ffd8e8", f: "#d8d0e8" }),
    new Sprite(["l...", "..l.", ".l.."], { l: "#b8f07a" }),
  ], night: true },
  golf: { wild: ["#2f7a44", "#3f9254", "#256838"], road: ["#d8f0a0", "#7cc85c", "#8cd46c", "#5ca044"], things: [
    new Sprite(["krrr...", "krrrrr.", "krrrrrr", "krrr...", "k......", "k......", "k......", "k......", "kk....."], { k: "#fffdf0", r: "#d4301c" }),
    new Sprite(["....ssssss....", "..ssslllssss..", ".sslllllllsss.", "sslllllllllsss", "ssslllllllssss", ".ssssllssssss.", "...sssssss...."], { s: "#d8b468", l: "#f4dc98" }),
    new Sprite(["ww", "ww"], { w: "#ffffff" }),
    BUSH("#1c5230", "#2f7a3c", "#5ca858"),
  ] },
} satisfies Record<string, Look>;

/** Ecken der Strecken im Uhrzeigersinn, gestartet wird beim ersten Punkt in Richtung des zweiten. */
export const TRACKS: { name: string; look: keyof typeof LOOKS; points: [number, number][] }[] = [
  { name: t("Vorgarten", "Front Yard"), look: "sommer", points: [[130, 30], [230, 30], [288, 60], [288, 180], [230, 210], [90, 210], [32, 180], [32, 60], [70, 32]] },
  { name: t("Bohnenbeet", "Bean Patch"), look: "beet", points: [[90, 30], [240, 30], [290, 60], [270, 110], [190, 118], [190, 150], [280, 170], [270, 210], [80, 210], [32, 170], [32, 60]] },
  { name: t("Schneckenhaus", "Snail Shell"), look: "sommer", points: [[120, 28], [250, 30], [292, 80], [280, 190], [210, 212], [160, 190], [165, 130], [215, 110], [190, 78], [110, 84], [100, 150], [90, 208], [40, 200], [28, 110], [50, 40]] },
  { name: t("Gartenzwergkurs", "Gnome Run"), look: "herbst", points: [[60, 30], [130, 34], [160, 80], [200, 34], [270, 34], [292, 90], [240, 130], [290, 180], [250, 212], [170, 190], [90, 212], [32, 180], [70, 126], [28, 80]] },
  { name: t("Teichrunde", "Pond Loop"), look: "teich", points: [[150, 30], [270, 40], [290, 110], [230, 140], [240, 205], [150, 210], [110, 160], [40, 200], [28, 120], [80, 90], [70, 36]] },
  { name: t("Kürbisfeld", "Pumpkin Field"), look: "herbst", points: [[110, 30], [210, 30], [282, 50], [290, 125], [232, 150], [205, 205], [115, 205], [88, 150], [32, 125], [38, 50]] },
  { name: t("Wintergarten", "Winter Garden"), look: "winter", points: [[92, 32], [160, 62], [222, 30], [285, 50], [290, 115], [248, 158], [282, 202], [205, 212], [150, 172], [100, 212], [38, 200], [30, 115], [42, 48]] },
  { name: t("Sandkasten", "Sandbox"), look: "sand", points: [[80, 30], [265, 30], [291, 62], [250, 95], [155, 95], [128, 122], [160, 148], [262, 150], [290, 182], [250, 212], [60, 212], [30, 180], [30, 60]] },
  { name: t("Mondwiese", "Moon Meadow"), look: "nacht", points: [[160, 28], [245, 42], [291, 105], [282, 180], [232, 212], [186, 194], [216, 152], [214, 104], [166, 80], [116, 104], [104, 152], [130, 194], [84, 212], [36, 180], [28, 105], [75, 42]] },
  { name: t("Golfplatz", "Golf Course"), look: "golf", points: [[130, 30], [195, 52], [255, 30], [291, 75], [250, 120], [290, 165], [255, 210], [130, 210], [88, 182], [42, 206], [30, 155], [74, 112], [30, 72], [66, 32]] },
];

const MOWERS = TEAM.map((c, i) => new Sprite(["..kk....kk...", "..kk....kk...", "ggggtttttt...", "gggttttttttt.", "ggffttttwwtt.", "ghhhfkttwwttt", "ghhhfkttwwttt", "ggffttttwwtt.", "gggttttttttt.", "ggggtttttt...", "..kk....kk...", "..kk....kk..."], { k: "#2a1420", g: "#4a4358", t: c, f: "#f0b98a", h: i ? "#ffe27a" : "#8a4a1c", w: i ? "#9dbcff" : "#ff9a7d" }));
/** Von der Seite, für die Schlussszene. */
const SIDE = TEAM.map((c) => new Sprite(["....hhhh........", "...hhhhhh.......", "....ffff........", "....fkfk........", "....ffff..k.....", "...tttt..k......", "...ttttfkk......", "gg.tttt..tttttt.", "gggppppptttttttt", "ggtttttttttttwwt", ".tkkkttttttkkktt", "..kwk......kwk..", "..kkk......kkk.."], { h: "#e0b040", f: "#f0b98a", k: "#2a1420", t: c, p: "#3b3450", g: "#4a4358", w: "#ffe27a" }));
const PEEL = new Sprite(["....k....", "...yyk...", "...yyy...", "..yywyy..", ".yywwwyy.", "yyy.w.yyy", "yy..y..yy"], { y: "#ffd23c", w: "#fff6d0", k: "#6b3a1c" });
const TYRE = new Sprite(["..kkkkk..", ".kkgkgkk.", "kkgkkkgkk", "kgkwwwkgk", "kkkwrwkkk", "kgkwwwkgk", "kkgkkkgkk", ".kkgkgkk.", "..kkkkk.."], { k: "#2a1420", g: "#5a5068", w: "#d9d2c2", r: "#d4301c" });
const ICONS: Record<Extra, Sprite> = { banane: PEEL, reifen: TYRE };
const MOLE = new Sprite(["...kkkkk...", "..kkkkkkk..", "..kwkkkwk..", "..kkkpkkk..", ".pkkwwwkkp.", ".pkkkkkkkp.", "..kkkkkkk.."], { k: "#3b3040", w: "#fffdf0", p: "#f0a0a0" });

/** item: was Feuer als Nächstes fallen lässt; big: Restzeit der Monsterreifen; air: Restflug über die Schanze. */
interface Mower { x: number; y: number; vx: number; vy: number; a: number; at: number; lap: number; turbo: number; turbos: number; spin: number; fired: boolean; item: boolean; big: number; air: number }
interface Spot { x: number; y: number }

/** Glatte geschlossene Linie durch die Ecken, in gleichen Abständen abgetastet. */
export function smooth(points: readonly [number, number][]): Spot[] {
  const fine: Spot[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((d) => points[(i + d + n) % n]!) as [[number, number], [number, number], [number, number], [number, number]];
    for (let k = 0; k < 24; k++) {
      const u = k / 24;
      const at = (c: 0 | 1) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u);
      fine.push({ x: at(0), y: at(1) });
    }
  }
  const length = [0];
  fine.forEach((p, i) => length.push(length[i]! + Math.hypot(fine[(i + 1) % fine.length]!.x - p.x, fine[(i + 1) % fine.length]!.y - p.y)));
  let k = 0;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const want = (length.at(-1)! * i) / SAMPLES;
    while (length[k + 1]! < want) k++;
    return fine[k]!;
  });
}

export class Rasenrowdys implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  line: Spot[] = [];
  mowers: [Mower, Mower];
  puddles: Spot[] = [];
  cans: (Spot & { gone: number })[] = [];
  crates: (Spot & { gone: number; kind: Extra })[] = [];
  /** age zählt hoch, damit niemand über die eben gelegte Schale rutscht. */
  peels: (Spot & { age: number })[] = [];
  moles: (Spot & { age: number })[] = [];
  /** Schanze mit Fahrtrichtung. */
  ramp: Spot & { a: number } = { x: 0, y: 0, a: 0 };
  private moleIn = MOLE_EVERY;
  /** Wer außen startet, wechselt mit jedem Rennen. */
  private races = 0;
  private track = -1;
  private unseen: number[] = [];
  private ready = READY;
  private over = 0;
  private tick = 0;
  private marks: Spot[] = [];
  private fx = new Particles();
  private backdrop = new Backdrop();
  private sway = [0, 0];

  constructor(private o: GameOptions) {
    this.mowers = [this.mower(0), this.mower(1)];
    this.startRace();
  }

  get hud(): Hud {
    const lap = clamp(Math.max(this.mowers[0].lap, this.mowers[1].lap) + 1, 1, LAPS);
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${TRACKS[this.track]!.name}, ${t("Runde", "lap")} ${lap}/${LAPS}` };
  }

  private mower(i: number): Mower {
    const [p, q] = [this.line[0] ?? { x: 0, y: 0 }, this.line[1] ?? { x: 1, y: 0 }];
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    const side = (i + this.races) % 2 ? 8 : -8;
    return { x: p.x - Math.sin(a) * side, y: p.y + Math.cos(a) * side, vx: 0, vy: 0, a, at: 0, lap: 0, turbo: 0, turbos: TURBOS, spin: 0, fired: true, item: false, big: 0, air: 0 };
  }

  private get look(): Look {
    return LOOKS[TRACKS[this.track]!.look];
  }

  /** Stelle auf der Bahn, from als Anteil der Runde. */
  private spot(from: number, wide = 18): Spot {
    const p = this.line[Math.floor((from + this.o.random() * 0.12) * SAMPLES) % SAMPLES]!;
    return { x: p.x + (this.o.random() - 0.5) * wide, y: p.y + (this.o.random() - 0.5) * wide };
  }

  private anyExtra(): Extra {
    return EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!;
  }

  private startRace(): void {
    if (!this.unseen.length) this.unseen = TRACKS.map((_, i) => i).filter((i) => i !== this.track);
    this.track = this.unseen.splice(this.track < 0 ? 0 : Math.floor(this.o.random() * this.unseen.length), 1)[0]!;
    this.line = smooth(TRACKS[this.track]!.points);
    this.marks = [];
    this.mowers = [this.mower(0), this.mower(1)];
    this.races++;
    this.puddles = [this.spot(0.22), this.spot(0.52), this.spot(0.8)];
    this.cans = [this.spot(0.36), this.spot(0.66)].map((s) => ({ ...s, gone: 0 }));
    this.crates = [0.08, 0.46, 0.74].map((from) => {
      // Ein paar Versuche, damit nichts übereinander liegt
      let s = this.spot(from);
      for (let n = 0; n < 8 && [...this.puddles, ...this.cans].some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 22); n++) s = this.spot(from);
      return { ...s, gone: 0, kind: this.anyExtra() };
    });
    this.peels = [];
    this.moles = [];
    this.moleIn = MOLE_EVERY;
    this.ramp = this.straightest();
    this.ready = READY;
    this.over = 0;
  }

  /** Die Schanze steht am Anfang des geradesten Stücks, weit genug vom Start. */
  private straightest(): Spot & { a: number } {
    const dir = (i: number) => {
      const [p, q] = [this.line[i % SAMPLES]!, this.line[(i + 2) % SAMPLES]!];
      return Math.atan2(q.y - p.y, q.x - p.x);
    };
    let best = 0;
    let least = Infinity;
    for (let i = 16; i < SAMPLES - 26; i++) {
      let bend = 0;
      for (let k = -4; k <= 16; k += 4) bend += Math.abs(angleTo(dir(i), dir(i + k)));
      // Pfützen gern dahinter, aber keine genau davor
      if (this.puddles.some((o) => Math.hypot(o.x - this.line[i]!.x, o.y - this.line[i]!.y) < 26)) bend += 1;
      if (bend < least) {
        least = bend;
        best = i;
      }
    }
    return { ...this.line[best]!, a: dir(best) };
  }

  /** Nächster Punkt der Mittellinie und Abstand dorthin. */
  private nearest(x: number, y: number): { at: number; d: number } {
    let at = 0;
    let least = Infinity;
    this.line.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < least) {
        least = d;
        at = i;
      }
    });
    return { at, d: Math.sqrt(least) };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.ready > 0) {
      if (this.ready % 50 === 0) this.o.sound("tick");
      if (--this.ready === 0) this.o.sound("whistle");
      this.mowers.forEach((m, i) => (m.fired = inputs[i as PlayerIndex].fire));
      return;
    }
    if (this.over > 0) {
      if (--this.over > 0) return;
      if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
      else this.startRace();
      return;
    }
    this.updateMoles();
    for (const c of [...this.cans, ...this.crates]) if (c.gone > 0) c.gone--;
    for (const p of this.peels) p.age++;
    this.mowers.forEach((m, i) => this.drive(m, inputs[i as PlayerIndex], i as PlayerIndex));
    this.bump();
    if (this.tick % 9 === 0) this.o.sound("mow");
    const done = this.mowers.map((m) => m.lap >= LAPS);
    if (!done[0] && !done[1]) return;
    // Beide im selben Schritt: Wer weiter ist, war schneller.
    const winner = done[0] && (!done[1] || this.mowers[0].at >= this.mowers[1].at) ? 0 : 1;
    this.score[winner]++;
    this.over = 110;
    const m = this.mowers[winner];
    this.fx.burst(m.x, m.y, ["#ffe27a", "#ffffff", TEAM[winner]], 50, 3);
    this.o.sound("power");
  }

  private updateMoles(): void {
    if (--this.moleIn <= 0) {
      this.moleIn = MOLE_EVERY;
      // Nicht direkt vor jemandem auftauchen
      const s = this.spot(this.o.random(), 14);
      if (this.mowers.every((m) => Math.hypot(m.x - s.x, m.y - s.y) > 50) && Math.hypot(this.ramp.x - s.x, this.ramp.y - s.y) > 30) {
        this.moles.push({ ...s, age: 0 });
        this.o.sound("warn");
      }
    }
    for (const h of this.moles) {
      h.age++;
      if (h.age < MOLE_WARN && h.age % 6 === 0) this.fx.burst(h.x, h.y, ["#7a5030", "#9a6a40"], 3, 1.2, 0.06);
      if (h.age === MOLE_WARN) this.o.sound("plop");
    }
    this.moles = this.moles.filter((h) => h.age < MOLE_TIME);
  }

  private spinOut(m: Mower): void {
    m.spin = SPIN_TIME;
    this.o.sound("slide");
    this.fx.burst(m.x, m.y, ["#ffffff", "#ffe27a"], 8, 1.4);
  }

  take(m: Mower, kind: Extra): void {
    if (kind === "banane") m.item = true;
    else m.big = BIG_TIME;
    this.fx.burst(m.x, m.y, ["#ffe27a", "#ffffff", "#f08a30"], 18, 1.8);
    this.o.sound("power");
  }

  /** Alles, was auf der Bahn liegt und bremst oder dreht. */
  private hazards(m: Mower): Spot[] {
    if (m.big > 40) return this.peels;
    return [...this.puddles, ...this.peels, ...this.moles];
  }

  private drive(m: Mower, input: PlayerInput, i: PlayerIndex): void {
    if (m.big > 0) m.big--;
    let gas = 0;
    if (m.air > 0) return this.soar(m, input);
    if (m.spin > 0) m.spin--;
    else if (input.analog) {
      const power = Math.min(1, Math.hypot(input.x, input.y));
      if (power > 0.2) {
        const diff = angleTo(m.a, Math.atan2(input.y, input.x));
        m.a += clamp(diff, -STEER * 1.2, STEER * 1.2);
        gas = Math.abs(diff) > 1.8 ? 0.3 : power;
      }
    } else {
      m.a += input.x * STEER;
      gas = input.y < 0 ? 1 : input.y > 0 ? -0.5 : 0;
    }
    if (input.fire && !m.fired && m.item) {
      // Die Schale fällt hinten herunter.
      m.item = false;
      this.peels.push({ x: clamp(m.x - Math.cos(m.a) * 15, 6, W - 6), y: clamp(m.y - Math.sin(m.a) * 15, 6, H - 6), age: 0 });
      this.o.sound("throw");
    } else if (input.fire && !m.fired && m.turbos > 0 && m.turbo === 0 && m.spin === 0) {
      m.turbo = TURBO_TIME;
      m.turbos--;
      this.o.sound("burn");
    }
    m.fired = input.fire;
    if (m.turbo > 0) {
      m.turbo--;
      gas = 1;
    }
    const { at, d } = this.nearest(m.x, m.y);
    const most = (m.turbo > 0 ? TURBO_SPEED : TOP_SPEED) * (d > ROAD + 2 && m.turbo === 0 && m.big === 0 ? GRASS_SPEED / TOP_SPEED : 1);
    m.vx += Math.cos(m.a) * gas * POWER * (m.turbo > 0 ? 2 : 1);
    m.vy += Math.sin(m.a) * gas * POWER * (m.turbo > 0 ? 2 : 1);
    // Seitwärts bremsen die Räder stärker als vorwärts: so rutscht er durch Kurven.
    const along = m.vx * Math.cos(m.a) + m.vy * Math.sin(m.a);
    const across = -m.vx * Math.sin(m.a) + m.vy * Math.cos(m.a);
    const grip = m.spin > 0 ? 0.985 : m.big > 0 ? 0.84 : (this.look.slip ?? 0.87);
    const roll = along > most ? 0.94 : gas ? 1 : 0.975;
    m.vx = Math.cos(m.a) * along * roll - Math.sin(m.a) * across * grip;
    m.vy = Math.sin(m.a) * along * roll + Math.cos(m.a) * across * grip;
    m.x += m.vx;
    m.y += m.vy;
    if (m.x < 9 || m.x > W - 9) {
      m.x = clamp(m.x, 9, W - 9);
      m.vx *= -0.4;
    }
    if (m.y < 9 || m.y > H - 9) {
      m.y = clamp(m.y, 9, H - 9);
      m.vy *= -0.4;
    }
    if (Math.abs(across) > 0.45 && this.tick % 3 === 0) {
      this.marks.push({ x: m.x, y: m.y });
      if (this.marks.length > 260) this.marks.shift();
    }
    if (d > ROAD && Math.hypot(m.vx, m.vy) > 0.4 && this.tick % 5 === 0) this.fx.burst(m.x, m.y, this.look.wild.slice(1), 3, 1.2, 0.04);
    else if (gas > 0 && this.tick % 12 === 0) this.fx.puff(m.x - Math.cos(m.a) * 8, m.y - Math.sin(m.a) * 8, "#d9d2c2", 2, 0, -0.3, 14);
    this.progress(m, at, i);
    const fast = Math.hypot(m.vx, m.vy) > 0.7;
    const on = (s: Spot, r: number) => Math.hypot(s.x - m.x, s.y - m.y) < r;
    if (m.spin === 0 && m.turbo === 0 && m.big === 0 && fast && this.puddles.some((p) => on(p, 8))) this.spinOut(m);
    const peel = this.peels.find((p) => p.age > 12 && on(p, 9));
    if (peel) {
      this.peels = this.peels.filter((p) => p !== peel);
      this.spinOut(m);
    }
    const hill = this.moles.find((h) => h.age > MOLE_WARN && on(h, 11));
    if (hill) {
      // Mit Monsterreifen fährt man ihn einfach platt.
      if (m.big === 0) {
        m.vx *= 0.25;
        m.vy *= 0.25;
        m.turbo = 0;
      }
      this.moles = this.moles.filter((h) => h !== hill);
      this.fx.burst(hill.x, hill.y, ["#7a5030", "#9a6a40", "#5c3a22"], 26, 2.2, 0.07);
      this.o.sound("crunch");
    }
    if (m.spin > 0) m.a += 0.28 * (m.spin / SPIN_TIME);
    for (const c of this.cans) {
      if (c.gone > 0 || !on(c, 13)) continue;
      c.gone = 700;
      m.turbos++;
      this.fx.burst(c.x, c.y, ["#ffe27a", "#ffffff"], 14, 1.6);
      this.o.sound("coin");
    }
    for (const c of this.crates) {
      if (c.gone > 0 || !on(c, 13)) continue;
      this.take(m, c.kind);
      c.gone = CRATE_REST;
      c.kind = this.anyExtra();
    }
    const { ramp } = this;
    const [cos, sin] = [Math.cos(ramp.a), Math.sin(ramp.a)];
    const ahead = (m.x - ramp.x) * cos + (m.y - ramp.y) * sin;
    const beside = -(m.x - ramp.x) * sin + (m.y - ramp.y) * cos;
    if (Math.abs(ahead) < 4 && Math.abs(beside) < 11 && m.spin === 0 && m.vx * cos + m.vy * sin > 0.8) {
      const speed = Math.max(AIR_SPEED, Math.hypot(m.vx, m.vy));
      Object.assign(m, { air: AIR_TIME, vx: cos * speed, vy: sin * speed });
      this.o.sound("bounce");
    }
  }

  /** In der Luft lässt sich nicht lenken, dafür liegt auch nichts im Weg. */
  private soar(m: Mower, input: PlayerInput): void {
    m.air--;
    m.fired = input.fire;
    m.x = clamp(m.x + m.vx, 9, W - 9);
    m.y = clamp(m.y + m.vy, 9, H - 9);
    this.progress(m, this.nearest(m.x, m.y).at, this.mowers.indexOf(m) as PlayerIndex);
    if (m.air > 0) return;
    this.fx.burst(m.x, m.y + 4, [this.look.road[2], "#ffffff"], 14, 1.6);
    this.o.sound("hit");
  }

  private progress(m: Mower, at: number, i: PlayerIndex): void {
    // Fortschritt nur in kleinen Stücken, sonst zählte Querfeldein oder Rückwärtsfahren.
    const step = ((at - m.at + SAMPLES * 1.5) % SAMPLES) - SAMPLES / 2;
    if (Math.abs(step) < SAMPLES * 0.22) {
      if (m.at + step >= SAMPLES) {
        m.lap++;
        if (m.lap > 0 && m.lap < LAPS) {
          this.fx.points(m.x, m.y - 10, m.lap, "#ffffff");
          // Letzte Runde
          if (m.lap === LAPS - 1 && this.mowers[1 - i]!.lap < m.lap) this.o.sound("level");
        }
      }
      if (m.at + step < 0) m.lap--;
      m.at = at;
    }
  }

  private bump(): void {
    const [a, b] = this.mowers;
    if (a.air > 0 || b.air > 0) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= 13) return;
    const nx = dx / d;
    const ny = dy / d;
    const gap = (13 - d) / 2;
    a.x -= nx * gap;
    a.y -= ny * gap;
    b.x += nx * gap;
    b.y += ny * gap;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    // Monsterreifen schieben stärker und werden weniger geschoben.
    const heavy = (m: Mower) => (m.big > 0 ? BIG_PUSH : 1);
    const toA = (closing * 0.9 * heavy(b)) / heavy(a);
    const toB = (closing * 0.9 * heavy(a)) / heavy(b);
    a.vx -= toA * nx;
    a.vy -= toA * ny;
    b.vx += toB * nx;
    b.vy += toB * ny;
    if (closing <= 0.4) return;
    this.fx.burst(a.x + nx * 6, a.y + ny * 6, ["#ffe27a", "#ffffff"], 10, 1.8);
    this.o.sound("clang");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.mowers[player];
    const level = BOTS[this.o.skill];
    const { random } = this.o;
    if (this.tick % 40 === 0) this.sway[player] = (random() - 0.5) * 2 * level.sway;
    const ahead = (n: number) => this.line[(me.at + n) % SAMPLES]!;
    const far = 7 + Math.round(Math.hypot(me.vx, me.vy) * 3);
    const p = ahead(far);
    const q = ahead(far + 2);
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    let side = this.sway[player]!;
    const beside = (o: Spot) => (o.x - p.x) * -Math.sin(a) + (o.y - p.y) * Math.cos(a);
    const near = (o: Spot) => Math.hypot(o.x - p.x, o.y - p.y) < 20;
    const treat = [...this.crates, ...this.cans].find((c) => c.gone === 0 && near(c));
    if (treat) side = clamp(beside(treat), -13, 13);
    // Pfützen, Schalen und Hügel auf der weiteren Seite umfahren.
    const oil = this.hazards(me).find(near);
    if (oil && random() < 0.97) side = -(Math.sign(beside(oil)) || 1) * 12;
    const goal = Math.atan2(p.y + Math.cos(a) * side - me.y, p.x - Math.sin(a) * side - me.x);
    const turn = Math.abs(angleTo(me.a, goal));
    const gas = level.gas * (turn > 0.7 ? 0.75 : 1);
    const straight = Math.abs(angleTo(a, Math.atan2(ahead(far + 14).y - q.y, ahead(far + 14).x - q.x))) < 0.25;
    // Die Schale fällt, wenn der andere knapp dahinter fährt; ewig aufheben bringt nichts.
    const foe = this.mowers[1 - player]!;
    const behind = (me.at - foe.at + SAMPLES) % SAMPLES;
    const drop = random() < (behind > 3 && behind < 26 ? 0.12 : 0.004);
    const boost = straight && turn < 0.2 && random() < level.turbo * 4;
    return { x: Math.cos(goal) * gas, y: Math.sin(goal) * gas, fire: me.item ? drop : boost, analog: true };
  }

  /** Siegerehrung zwischen Gartenzwergen, der Verlierer schiebt seinen qualmenden Mäher. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    rect(g, "#8fd0e8", 0, 0, W, 130);
    for (let i = 0; i < 9; i++) {
      rect(g, "#fffdf0", i * 38 - 4, 92, 26, 50);
      rect(g, "#fffdf0", i * 38 + 2, 86, 14, 6);
      rect(g, "#d9d2c2", i * 38 + 18, 92, 4, 50);
    }
    rect(g, "#fffdf0", 0, 106, W, 6);
    for (let k = 0; k < 6; k++) rect(g, k % 2 ? "#6fa84e" : "#85bd60", 0, 130 + k * 19, W, 19);
    rect(g, "#a8602a", W / 2 - 60, 176, 120, 34);
    rect(g, "#c98044", W / 2 - 60, 176, 120, 5);
    drawNumber(g, 1, W / 2, 195, 4, "#fffdf0");
    big(g, SIDE[winner]!, W / 2, 178 - hop(time, 16), 5, { flip: winner === 1 });
    for (let i = 0; i < 6; i++) big(g, GNOME, 24 + i * 54 + (i > 2 ? 12 : -8), 232 - hop(time, 9, i), 2.4);
    const x = ((time * 0.7) % (W + 100)) - 50;
    big(g, SIDE[1 - winner]!, x, 158, 2, { steps: 1 });
    smoke(g, x + 8, 132, time);
  }

  /** Rasen und Bahn ändern sich im Rennen nicht: einmal malen, dann nur kopieren. */
  private paintLawn(g: CanvasRenderingContext2D): void {
    const { wild, road, things, middle } = this.look;
    rect(g, wild[0], 0, 0, W, H);
    for (let i = 0; i < 900; i++) rect(g, wild[1 + (i % 2)]!, (i * 83) % W, (i * 47 + Math.floor(i / 7)) % H, 1, 2 + (i % 3));
    if (middle) this.paintMiddle(g, middle);
    const band = (color: string, r: number) => this.line.forEach((p) => {
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.sqrt(r * r - dy * dy);
        rect(g, color, p.x - half, p.y + dy, half * 2, 1);
      }
    });
    band(wild[2], ROAD + 4);
    band(road[0], ROAD + 2);
    band(road[1], ROAD);
    // Mähstreifen quer zur Fahrt
    this.line.forEach((p, i) => {
      if (i % 8 > 3) return;
      const q = this.line[(i + 1) % SAMPLES]!;
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      for (let d = -ROAD + 2; d < ROAD - 1; d += 1) rect(g, road[2], p.x - Math.sin(a) * d - 2, p.y + Math.cos(a) * d - 2, 4, 4);
    });
    const [p, q] = [this.line[0]!, this.line[1]!];
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    for (let d = -ROAD; d < ROAD; d += 4) for (const row of [0, 1]) rect(g, (d / 4 + row) & 1 ? "#2a1420" : "#fffdf0", p.x - Math.sin(a) * (d + 2) + Math.cos(a) * (row * 4 + 8) - 2, p.y + Math.cos(a) * (d + 2) + Math.sin(a) * (row * 4 + 8) - 2, 4, 4);
    // Schmuck nur dort, wo keine Bahn ist und nichts im Teich steht
    const placed: Spot[] = [];
    for (let i = 0; i < 150; i++) {
      const x = 8 + ((i * 0.618034) % 1) * (W - 16);
      const y = 8 + ((i * 0.7548777) % 1) * (H - 16);
      const thing = things[i % 9 === 0 ? 0 : i % 4 === 0 ? 1 : 2 + (i % Math.max(1, things.length - 2))] ?? things[0]!;
      const size = Math.max(thing.w, thing.h) / 2;
      if (this.nearest(x, y).d < ROAD + 5 + size || placed.some((s) => Math.hypot(s.x - x, s.y - y) < size + 6) || (middle && this.inside(x, y))) continue;
      placed.push({ x, y });
      g.globalAlpha = 0.25;
      rect(g, "#1b0a16", x - thing.w / 2 + 1, y + thing.h / 2 - 1, thing.w, 2);
      g.globalAlpha = 1;
      thing.draw(g, x, y);
    }
  }

  /** Liegt die Stelle innerhalb der Runde? */
  private inside(x: number, y: number): boolean {
    let odd = false;
    this.line.forEach((p, i) => {
      const q = this.line[(i + 1) % SAMPLES]!;
      if (p.y > y !== q.y > y && x < p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x)) odd = !odd;
    });
    return odd;
  }

  /** Teich oder gefrorener See in der Mitte, mit Ufer. */
  private paintMiddle(g: CanvasRenderingContext2D, [water, shine]: readonly [string, string]): void {
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const { d } = this.nearest(x, y);
      if (d < ROAD + 8 || !this.inside(x, y)) continue;
      rect(g, d < ROAD + 10 ? shine : water, x, y, 2, 2);
      if (((x * 73) ^ (y * 151)) % 97 < 2 && d > ROAD + 12) rect(g, shine, x, y, 5, 1);
    }
  }

  private drawRamp(g: CanvasRenderingContext2D): void {
    const { x, y, a } = this.ramp;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    for (let k = -5; k <= 5; k++) for (let d = -11; d <= 11; d++) {
      const color = k === 5 ? "#6b3a1c" : k > 3 ? "#ffe27a" : (k + 5) % 3 === 2 ? "#a8602a" : Math.abs(d) < 5 - Math.abs(k + 1) ? "#fffdf0" : "#d0924c";
      rect(g, color, x + cos * k - sin * d - 0.5, y + sin * k + cos * d - 0.5, 2, 2);
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    const { look } = this;
    this.backdrop.draw(g, this.track, (b) => this.paintLawn(b));
    for (const m of this.marks) rect(g, look.road[3], m.x - 1, m.y - 1, 3, 3);
    this.drawRamp(g);
    for (const p of this.puddles) {
      rect(g, "#2a2433", p.x - 7, p.y - 3, 14, 7);
      rect(g, "#2a2433", p.x - 5, p.y - 5, 9, 11);
      rect(g, "#6a5a9a", p.x - 3, p.y - 2, 4, 2);
      rect(g, "#4a9a9a", p.x + 1, p.y + 1, 3, 2);
      if (Math.floor(this.tick / 20) % 3 === 0) rect(g, "#c9c3e6", p.x - 4, p.y - 3, 2, 1);
    }
    for (const p of this.peels) PEEL.draw(g, p.x, p.y);
    for (const h of this.moles) {
      const up = h.age > MOLE_WARN ? 1 : h.age / MOLE_WARN / 2;
      rect(g, "#5c3a22", h.x - 10 * up, h.y + 2, 20 * up, 5);
      rect(g, "#7a5030", h.x - 8 * up, h.y - 2 * up, 16 * up, 6);
      rect(g, "#9a6a40", h.x - 5 * up, h.y - 4 * up, 10 * up, 4);
      if (up === 1) MOLE.draw(g, h.x, h.y - 5 + (Math.floor(this.tick / 25) % 2));
    }
    for (const c of this.crates) {
      if (c.gone > 0) continue;
      const bob = Math.floor(this.tick / 12) % 2;
      rect(g, "#5a3015", c.x - 8, c.y - 8 + bob, 16, 16);
      rect(g, "#fff3c4", c.x - 7, c.y - 7 + bob, 14, 14);
      ICONS[c.kind].draw(g, c.x, c.y + bob);
    }
    for (const c of this.cans) {
      if (c.gone > 0) continue;
      const bob = Math.floor(this.tick / 14) % 2;
      rect(g, "#8a1f10", c.x - 5, c.y - 5 + bob, 10, 11);
      rect(g, "#e84a2c", c.x - 5, c.y - 5 + bob, 9, 10);
      rect(g, "#ffe27a", c.x - 3, c.y - 2 + bob, 5, 4);
      rect(g, "#2a1420", c.x - 3, c.y - 7 + bob, 4, 2);
    }
    this.mowers.forEach((m, i) => {
      const steps = Math.round((m.a / (2 * Math.PI)) * 32);
      const high = m.air > 0 ? Math.sin((m.air / AIR_TIME) * Math.PI) * 13 : 0;
      g.globalAlpha = 0.3;
      rect(g, "#1b0a16", m.x - 6, m.y - 2 + high / 3, 14, 9);
      rect(g, "#1b0a16", m.x - 4, m.y - 4 + high / 3, 10, 13);
      if (look.night) for (let k = 2; k < 9; k++) rect(g, "#ffe9a0", m.x + Math.cos(m.a) * k * 6 - k * 1.3, m.y + Math.sin(m.a) * k * 6 - k * 1.3, k * 2.6, k * 2.6);
      g.globalAlpha = 1;
      if (m.turbo > 0) for (let k = 0; k < 3; k++) rect(g, k % 2 ? "#ffe27a" : "#ff7a2c", m.x - Math.cos(m.a) * (8 + k * 3) - 2, m.y - Math.sin(m.a) * (8 + k * 3) - 2, 5 - k, 5 - k);
      // Monsterreifen: vier dicke Räder, kurz vor dem Ende flackern sie.
      if (m.big > 80 || m.big % 16 > 7) for (const [along, across] of [[-5, -7], [-5, 7], [5, -7], [5, 7]] as const) {
        const x = m.x + Math.cos(m.a) * along - Math.sin(m.a) * across;
        const y = m.y + Math.sin(m.a) * along + Math.cos(m.a) * across - high;
        rect(g, "#1b0a16", x - 3, y - 3, 7, 7);
        rect(g, (this.tick >> 2) % 2 ? "#5a5068" : "#8a849c", x - 1, y - 1, 3, 3);
      }
      MOWERS[i]!.draw(g, m.x, m.y - high, { steps });
      if (m.item) PEEL.draw(g, i ? W - 10 : 9, H - 18);
      // Turbo-Vorrat am unteren Rand
      for (let k = 0; k < Math.min(m.turbos, 6); k++) {
        const x = i ? W - 8 - k * 7 : 4 + k * 7;
        rect(g, "#fffdf0", x - 1, H - 10, 6, 8);
        rect(g, TEAM[i]!, x, H - 9, 4, 6);
      }
    });
    this.fx.draw(g);
    if (look.weather) {
      const [color, fall] = look.weather;
      for (let i = 0; i < 26; i++) rect(g, color, (i * 67 + Math.sin(this.tick / 40 + i) * 12 + this.tick * 0.2 + W) % W, (i * 43 + this.tick * fall * (0.7 + (i % 4) * 0.2)) % H, 2, i % 3 ? 2 : 1);
    }
    if (this.ready > 0) {
      const n = Math.ceil(this.ready / 50);
      drawNumber(g, n, W / 2 + 3, H / 2 + 3, 12, "#2a1420");
      drawNumber(g, n, W / 2, H / 2, 12, "#fffdf0");
    } else if (this.over > 0 || this.result) for (const [i, x] of [[0, W / 2 - 50], [1, W / 2 + 50]] as const) {
      for (const d of [-3, 3]) drawNumber(g, this.score[i], x + d, H / 2, 11, "#fffdf0");
      drawNumber(g, this.score[i], x, H / 2, 11, TEAM[i]);
    }
  }
}
