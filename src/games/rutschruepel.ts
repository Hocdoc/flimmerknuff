import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky } from "../finale";
import { disc, drawNumber, FineBackdrop, Particles, pill, rect, Sprite, TEAM } from "../gfx";

/** Gewonnene Runden bis zum Sieg. */
export const GOAL = 5;
const TILE = 8;
const COLS = W / TILE;
const ROWS = H / TILE;
const R = 8;
const ACCEL = 0.05;
const FRICTION = 0.975;
/** Schritte bis zum vollen Anlauf. */
const CHARGE = 40;
const SLIDE = 26;
const COOLDOWN = 34;
/** Auf dem Bauch rempelt es sich wuchtiger. */
const SLIDE_MASS = 2.5;
const BOUNCE = 0.9;
/** Die Scholle schmilzt vom Rand her: erste und letzte Kachel, in Schritten. */
const MELT_START = 5 * 60;
const MELT_END = 30 * 60;
const MELT_JITTER = 70;
/** So lange vorher bekommt eine Kachel Risse. */
const WARN = 100;
const PAUSE = 100;
const READY = 45;
/** Extras liegen immer paarweise gegenüber, damit beide gleich weit haben. */
export const EXTRAS = ["fisch", "spikes", "schneeball"] as const;
export type Extra = (typeof EXTRAS)[number];
const EXTRA_FIRST = 150;
const EXTRA_EVERY = 420;
const EXTRA_TIME = 480;
/** Mit vollem Bauch rempelt es sich schwerer, mit Steigeisen lenkt und bremst es sich besser. */
const FISH_MASS = 2.2;
const SPIKE_GRIP = 2.2;
const BALL_SPEED = 3.6;
const BALL_PUSH = 2.3;
/** Die Orcas kommen frühestens in der dritten Runde und brechen zwei gegenüberliegende Löcher ins Eis. */
const ORCA_ROUND = 2;
const ORCA_R = 19;
const ORCA_JUMP = 70;
/** Halbmesser der Schneemänner, an denen man abprallt. */
const POST = 7;

/** Computer je Schwierigkeit: Schritte zwischen zwei Entscheidungen, Zielfehler, Angriffslust. */
const BOT_THINK = [24, 12, 5] as const;
const BOT_NOISE = [0.5, 0.22, 0.05] as const;
const BOT_ATTACK = [0.2, 0.4, 0.7] as const;

interface Floe {
  name: string;
  ice: (x: number, y: number) => boolean;
  light: keyof typeof LIGHTS;
  /** Schneemänner in Pixeln ab der Mitte. */
  posts?: readonly (readonly [number, number])[];
  /** Startabstand von der Mitte in Pixeln, sonst 68. */
  start?: number;
}
/** Tageszeiten: Wasser, zwei Wellenfarben, Eis, dessen Muster, obere und untere Kante. */
const LIGHTS = {
  tag: ["#1f7394", "#2c86a8", "#4fa3c0", "#eaf6fa", "#cfe7f0", "#8cc4da", "#5fa6c2"],
  abend: ["#6b3a63", "#8a4a6a", "#e08a5a", "#ffeadb", "#f6cdb8", "#d99a98", "#a8688a"],
  nacht: ["#152450", "#1d3468", "#2f8f7c", "#c6d8f2", "#a9bfe4", "#6f8cc4", "#46619c"],
  sturm: ["#3c5a66", "#4a6c78", "#7d9ca4", "#e3ecec", "#c8d6d8", "#93abb0", "#66828a"],
} as const;

/** Formen in Kacheln ab der Mitte; punktsymmetrisch, damit beide gleich gut stehen. */
export const FLOES: readonly Floe[] = [
  { name: t("Scholle", "Floe"), light: "tag", ice: (x, y) => (x / 15) ** 2 + (y / 11.5) ** 2 < 1 },
  { name: t("Eisloch", "Ice hole"), light: "abend", ice: (x, y) => (x / 16) ** 2 + (y / 12.5) ** 2 < 1 && x * x + y * y > 10 },
  { name: t("Brücke", "Bridge"), light: "nacht", ice: (x, y) => (Math.abs(x) - 8.5) ** 2 + y * y < 72 || Math.abs(y) < 5 && Math.abs(x) < 9 },
  { name: t("Schneemänner", "Snowmen"), light: "tag", ice: (x, y) => (x / 16.5) ** 2 + (y / 12.5) ** 2 < 1, posts: [[0, 0], [0, 48], [0, -48]] },
  { name: t("Kreuzung", "Crossing"), light: "sturm", ice: (x, y) => Math.abs(x) < 16 && Math.abs(y) < 5.5 || Math.abs(x) < 6 && Math.abs(y) < 13 },
  { name: t("Eisdiamant", "Ice diamond"), light: "nacht", ice: (x, y) => Math.abs(x) / 18 + Math.abs(y) / 14 < 1, posts: [[24, -36], [-24, 36]] },
  { name: t("Eisblume", "Frost flower"), light: "abend", ice: (x, y) => Math.hypot(x / 1.25, y) < 10.5 + 2.4 * Math.cos(6 * Math.atan2(y, x / 1.25)) },
  { name: t("Sanduhr", "Hourglass"), light: "tag", ice: (x, y) => Math.abs(x) < 16 && Math.abs(y) < 4 + Math.abs(x) * 0.55 },
  { name: t("Eiskringel", "Ice ring"), light: "nacht", ice: (x, y) => (x / 18) ** 2 + (y / 14) ** 2 < 1 && (x / 6.5) ** 2 + (y / 4) ** 2 > 1, start: 92 },
  { name: t("Mantelknopf", "Coat button"), light: "sturm", ice: (x, y) => (x / 16.5) ** 2 + (y / 13) ** 2 < 1 && x * x + (Math.abs(y) - 5.5) ** 2 > 6 },
  { name: t("Schlangenlinie", "Squiggle"), light: "abend", ice: (x, y) => Math.abs(y - 4.5 * Math.sin(x / 4.2)) < 7 && Math.abs(x) < 17 },
];

/** Je Form der Abstand jeder Kachel zum Wasser, 0 = Wasser. */
const DEPTHS = FLOES.map(({ ice }) => {
  const solid = Array.from({ length: COLS * ROWS }, (_, i) => ice((i % COLS) + 0.5 - COLS / 2, Math.floor(i / COLS) + 0.5 - ROWS / 2));
  const far = (a: number, b: number) => Math.hypot((a % COLS) - (b % COLS), Math.floor(a / COLS) - Math.floor(b / COLS));
  // Nur Wasser direkt am Eis zählt, das spart viel Rechnen.
  const shore = solid.flatMap((s, i) => (!s && [1, -1, COLS, -COLS].some((d) => solid[i + d]) ? [i] : []));
  return solid.map((s, i) => (s ? Math.min(...shore.map((w) => far(w, i))) : 0));
});

const STAND_BODY = [
  "...tttwwwtt....",
  "...tttwkwwooo..",
  "...tttwwwwoo...",
  "...dddddddd....",
  "..tttdwwwwt....",
  ".tttttwwwwwt...",
  ".tdtttwwwwwt...",
  ".tddttwwwwwt...",
  ".tddttwwwwwt...",
  "..tdttwwwwwt...",
  "...tttwwwwt....",
  "...tttttttt....",
  "....oo..oo.....",
  "....ooo.ooo....",
];
/** Rot trägt eine runde Bommelmütze, Blau einen eckigen Zylinder: so hilft auch die Form beim Unterscheiden. */
const HATS = [
  ["......ll.......", ".....llll......", "....dddddd.....", "...dddddddd...."],
  ["....dddddd.....", "....dddddd.....", "....llllll.....", "..dddddddddd..."],
];
/** Auf dem Bauch, von oben, Schnabel nach rechts. */
const slideRows = (hat: readonly string[]) => [
  "......tttt...........",
  "....ttttttt..........",
  "ooo.tddddtttt........",
  "oottttttttttd" + hat[0],
  "..tttttttttdd" + hat[1],
  "..tttttttttdd" + hat[2],
  "..tttttttttdd" + hat[1],
  "oottttttttttd" + hat[0],
  "ooo.tddddtttt........",
  "....ttttttt..........",
  "......tttt...........",
];
const SLIDE_HATS = [["ddd.....", "lldddoo.", "lllddooo"], ["dddddd..", "ddllddoo", "ddllddoo"]];
const COLORS = [
  { t: TEAM[0], d: "#8f1a0d", l: "#ffb39a", w: "#fff3d6", k: "#2a1420", o: "#f0a030" },
  { t: TEAM[1], d: "#14307a", l: "#a9c8ff", w: "#fff3d6", k: "#2a1420", o: "#f0a030" },
];
const STANDING = HATS.map((hat, i) => new Sprite([...hat, ...STAND_BODY], COLORS[i]!));
const SLIDING = SLIDE_HATS.map((hat, i) => new Sprite(slideRows(hat), COLORS[i]!));
/** Nach dem Fisch: dieselben Bilder, um den Bauch herum breiter. */
const wide = (r: string) => r.slice(0, 5) + r[4]!.repeat(2) + r.slice(5, 9) + r[8]!.repeat(2) + r.slice(9);
const FAT = HATS.map((hat, i) => new Sprite([...hat, ...STAND_BODY].map(wide), COLORS[i]!));
const FAT_SLIDING = SLIDE_HATS.map((hat, i) => new Sprite(slideRows(hat).flatMap((r, k) => (k === 4 || k === 6 ? [r, r] : [r])), COLORS[i]!));
const ICONS: Record<Extra, Sprite> = {
  fisch: new Sprite(["....kkkkk....", "kk.kooooykk..", "kokooyoooowk.", "koooyoyoookwk", "kokooyooooook", "kk.kooooookk.", "....kkkkk...."], { k: "#6b2a10", o: "#f08a30", y: "#ffd27a", w: "#fffdf0" }),
  spikes: new Sprite([".kkkkkkkkkkk.", "krrrrrrrrrrrk", "kryrrryrrryrk", ".kkkkkkkkkkk.", ".sk.sk.sk.sk.", ".sk.sk.sk.sk.", "..k..k..k..k."], { k: "#2a2433", r: "#a8602a", y: "#ffe27a", s: "#8f9cb4" }),
  schneeball: new Sprite(["...kkkkk...", "..kwwwwwk..", ".kwwwwwwwk.", "kwwwwwwwllk", "kwwwwwwlllk", ".kwwwwlllk.", "..kwllllk..", "...kkkkk..."], { k: "#3a6a94", w: "#ffffff", l: "#a9cfe6" }),
};
const SNOWMAN = new Sprite(["....kkkkk....", "....kkkkk....", "....krrrk....", "..kkkkkkkkk..", "....wwwww....", "...wkwwkww...", "...wwwoooo...", "...wwwwwwl...", "...rrrrrrr...", "..wwwwwwrll..", ".wwwwkwwrlll.", ".wwwwwwwwlll.", ".wwwwkwwwlll.", "..wwwwwwlll..", "...sssssss..."], { k: "#2a2433", r: "#d4301c", w: "#ffffff", l: "#bcd6e6", o: "#f08a30", s: "#8fb4cc" });
const ORCA = new Sprite(["......kkkk......", ".....kkkkkk.....", "....kkkkkkkk....", "...kkkkkkkkkk...", "...kwwkkkkwwk...", "...kwwkkkkwwk...", "...kkkkkkkkkk...", "...krrrrrrrrk...", "...kwrwrrwrwk...", "...kwwwwwwwwk...", "...kwwwwwwwwk...", "..kkwwwwwwwwkk..", ".kkkwwwwwwwwkkk.", "kkkkwwwwwwwwkkkk", "kkk.wwwwwwww.kkk", "kk..kwwwwwwk..kk", "....kwwwwwwk....", "....kkwwwwkk....", "....kkwwwwkk....", ".....kkwwkk.....", ".....kkwwkk....."], { k: "#1b2036", w: "#f4f8fb", r: "#c4483c" });
/** Im Wasser schaut nur der Kopf heraus. */
const SWIMMING = HATS.map((hat, i) => new Sprite([...hat, ...STAND_BODY.slice(0, 4)], COLORS[i]!));

interface Body { x: number; y: number; vx: number; vy: number }
export interface Penguin extends Body {
  /** Blickrichtung als Winkel; dorthin geht der Anlauf. */
  a: number;
  charge: number;
  slide: number;
  cooldown: number;
  dizzy: number;
  wet: boolean;
  /** Restzeit von Fisch und Steigeisen. */
  heavy: number;
  spikes: number;
  /** Der nächste Anlauf wirft den Schneeball, statt zu rutschen. */
  ball: boolean;
}
interface Spot { x: number; y: number }

export class Rutschruepel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  penguins: [Penguin, Penguin];
  extras: (Spot & { kind: Extra })[] = [];
  balls: (Body & { owner: PlayerIndex })[] = [];
  posts: Spot[] = [];
  /** Kommende oder springende Orcas; at zählt bis zum Durchbruch herunter und danach ins Negative. */
  orcas: (Spot & { at: number })[] = [];
  private extraIn = EXTRA_FIRST;
  private orcaIn = Infinity;
  private round = 0;
  /** Schritt, in dem die Kachel schmilzt; 0 = Wasser von Anfang an. */
  private melt: number[] = [];
  private floe = 0;
  private time = 0;
  private ready = READY;
  private pause = 0;
  private tick = 0;
  private fx = new Particles();
  private ice = new FineBackdrop();
  private brain = [this.freshMind(), this.freshMind()];

  constructor(private o: GameOptions) {
    this.floe = Math.floor(o.random() * FLOES.length);
    this.freeze();
    this.penguins = [this.spawn(0), this.spawn(1)];
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${FLOES[this.floe]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  private freshMind() {
    return { wait: 0, hold: 0, out: { x: 0, y: 0, fire: false, analog: true } as PlayerInput };
  }

  private spawn(i: PlayerIndex): Penguin {
    const start = FLOES[this.floe]!.start ?? 68;
    return { x: W / 2 + (i ? start : -start), y: H / 2, vx: 0, vy: 0, a: i ? Math.PI : 0, charge: 0, slide: 0, cooldown: 0, dizzy: 0, wet: false, heavy: 0, spikes: 0, ball: false };
  }

  /** Baut die Scholle: Je weiter eine Kachel vom Wasser weg ist, desto später schmilzt sie. */
  private freeze(): void {
    const depth = DEPTHS[this.floe]!;
    const deepest = Math.max(...depth);
    this.melt = depth.map(() => 0);
    this.posts = (FLOES[this.floe]!.posts ?? []).map(([x, y]) => ({ x: W / 2 + x, y: H / 2 + y }));
    for (let i = 0; i < depth.length / 2; i++) {
      if (!depth[i]) continue;
      const fromMiddle = Math.hypot((i % COLS) + 0.5 - COLS / 2, Math.floor(i / COLS) + 0.5 - ROWS / 2) / 17;
      const late = clamp((0.7 * (depth[i]! - 1 + this.o.random() * 1.2)) / deepest + 0.3 * (1 - fromMiddle), 0, 1);
      // Gegenüberliegende Kacheln schmelzen fast gleichzeitig; ganz gleichzeitig fielen am Ende oft beide ins Wasser.
      for (const k of [i, depth.length - 1 - i]) this.melt[k] = Math.round(MELT_START + late * (MELT_END - MELT_START) + this.o.random() * MELT_JITTER);
    }
  }

  /** Verbleibende Schritte der Kachel an dieser Stelle, 0 = Wasser. */
  iceLeft(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    return Math.max(0, this.melt[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)]! - this.time);
  }

  /** Mit einem Fuß auf dem Eis fällt man noch nicht. */
  private stands(x: number, y: number, later = 0): boolean {
    return [-3, 3].some((d) => this.iceLeft(x + d, y) > later || this.iceLeft(x, y + d) > later);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.ready > 0) {
      this.ready--;
      return;
    }
    if (this.pause > 0) {
      if (--this.pause === 0) this.nextRound();
      return;
    }
    this.time++;
    this.updateOrcas();
    this.updateExtras();
    this.penguins.forEach((p, i) => this.control(p, inputs[i as PlayerIndex], i as PlayerIndex));
    this.collide();
    this.balls = this.balls.filter((b) => this.fly(b));
    for (const p of this.penguins) p.wet = !this.stands(p.x, p.y);
    const [red, blue] = this.penguins;
    if (red.wet || blue.wet) this.splash(red.wet, blue.wet);
  }

  /** Zwei gegenüberliegende Stellen auf festem Eis, null wenn sich nichts findet. */
  private pair(wide: number, high: number, later: number): [Spot, Spot] | null {
    for (let n = 0; n < 12; n++) {
      const x = (this.o.random() - 0.5) * wide;
      const y = (this.o.random() - 0.5) * high;
      const spots: [Spot, Spot] = [{ x: W / 2 + x, y: H / 2 + y }, { x: W / 2 - x, y: H / 2 - y }];
      if (Math.hypot(x, y) > 14 && spots.every((s) => this.iceLeft(s.x, s.y) > later && this.posts.every((p) => Math.hypot(p.x - s.x, p.y - s.y) > 16))) return spots;
    }
    return null;
  }

  private updateOrcas(): void {
    if (--this.orcaIn === 0) {
      const spots = this.pair(110, 130, 2 * WARN);
      if (spots) {
        this.orcas = spots.map((s) => ({ ...s, at: WARN }));
        // Über den Orcas bekommt das Eis Risse wie beim Schmelzen; so weicht auch der Computer aus.
        this.melt.forEach((m, i) => {
          const x = ((i % COLS) + 0.5) * TILE;
          const y = (Math.floor(i / COLS) + 0.5) * TILE;
          if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < ORCA_R)) this.melt[i] = Math.min(m, this.time + WARN);
        });
        this.o.sound("warn");
      }
    }
    for (const w of this.orcas) {
      if (--w.at !== 0) continue;
      this.fx.burst(w.x, w.y, ["#eaf6fa", "#8cc4da", "#ffffff"], 30, 3, 0.06);
      this.o.sound("crunch");
      this.o.sound("splash");
    }
    this.orcas = this.orcas.filter((w) => w.at > -ORCA_JUMP);
  }

  private updateExtras(): void {
    // Was auf geschmolzenem Eis steht, geht unter.
    const sinks = (s: Spot) => {
      if (this.iceLeft(s.x, s.y) > 0) return false;
      this.fx.burst(s.x, s.y, ["#ffffff", "#8fd0e4"], 10, 1.4);
      this.o.sound("plop");
      return true;
    };
    this.posts = this.posts.filter((s) => !sinks(s));
    this.extras = this.extras.filter((s) => !sinks(s));
    if (--this.extraIn <= 0) {
      this.extraIn = EXTRA_EVERY;
      const kind = EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!;
      this.extras = (this.pair(190, 160, 300) ?? []).map((s) => ({ ...s, kind }));
    }
    const near = (s: Spot) => this.penguins.map((p) => Math.hypot(p.x - s.x, p.y - s.y));
    this.extras = this.extras.filter((s) => {
      const [red, blue] = near(s) as [number, number];
      if (Math.min(red, blue) > 13) return true;
      this.take(this.penguins[red < blue ? 0 : 1], s.kind);
      return false;
    });
  }

  take(p: Penguin, kind: Extra): void {
    if (kind === "fisch") p.heavy = EXTRA_TIME;
    else if (kind === "spikes") p.spikes = EXTRA_TIME;
    else p.ball = true;
    this.fx.burst(p.x, p.y, ["#ffe27a", "#ffffff", "#f08a30"], 16, 1.8);
    this.o.sound("power");
  }

  /** false = Schneeball zerplatzt oder aus dem Bild. */
  private fly(b: Body & { owner: PlayerIndex }): boolean {
    b.x += b.vx;
    b.y += b.vy;
    if (this.tick % 2) this.fx.puff(b.x, b.y, "#ffffff", 2, 0, 0, 9);
    const foe = this.penguins[1 - b.owner]!;
    const hit = Math.hypot(foe.x - b.x, foe.y - b.y) < R + 4;
    if (hit) {
      const push = BALL_PUSH / (Math.hypot(b.vx, b.vy) * (foe.heavy > 0 ? FISH_MASS : 1));
      foe.vx += b.vx * push;
      foe.vy += b.vy * push;
      Object.assign(foe, { dizzy: 16, charge: 0, slide: 0 });
      this.o.sound("hit");
    }
    if (hit || this.posts.some((s) => Math.hypot(s.x - b.x, s.y - b.y) < POST + 3)) {
      this.fx.burst(b.x, b.y, ["#ffffff", "#c3e3ee"], 18, 2);
      return false;
    }
    return b.x > -8 && b.x < W + 8 && b.y > -8 && b.y < H + 8;
  }

  private splash(red: boolean, blue: boolean): void {
    // Fallen beide im selben Schritt, bekommt niemand den Punkt.
    if (!red) this.score[0]++;
    if (!blue) this.score[1]++;
    this.pause = PAUSE;
    this.balls = [];
    for (const p of this.penguins) {
      p.charge = p.slide = p.dizzy = 0;
      if (p.wet) this.fx.burst(p.x, p.y, ["#ffffff", "#8fd0e4", "#4fa3c0"], 34, 2.4, 0.05);
      else this.fx.points(p.x, p.y - 20, 1);
    }
    this.o.sound("splash");
    if (Math.max(...this.score) < GOAL) return;
    this.result = duelResult(this.score, this.o.players);
  }

  private nextRound(): void {
    this.floe = (this.floe + 1 + Math.floor(this.o.random() * (FLOES.length - 1))) % FLOES.length;
    this.time = 0;
    this.round++;
    this.extras = [];
    this.orcas = [];
    this.extraIn = EXTRA_FIRST;
    this.orcaIn = this.round >= ORCA_ROUND && this.o.random() < 0.65 ? Math.round(420 + this.o.random() * 360) : Infinity;
    this.freeze();
    this.penguins = [this.spawn(0), this.spawn(1)];
    this.brain = [this.freshMind(), this.freshMind()];
    this.ready = READY;
    this.o.sound("level");
  }

  private control(p: Penguin, input: PlayerInput, i: PlayerIndex): void {
    if (p.heavy > 0) p.heavy--;
    if (p.spikes > 0) p.spikes--;
    if (p.cooldown > 0) p.cooldown--;
    if (p.slide > 0) p.slide--;
    else if (p.dizzy > 0) p.dizzy--;
    else {
      const len = Math.hypot(input.x, input.y);
      if (len > 0.2) p.a = Math.atan2(input.y, input.x);
      if (input.fire && p.cooldown === 0) p.charge = Math.min(CHARGE, p.charge + 1);
      else if (p.charge > 0) this.launch(p, i);
      // Beim Anlaufnehmen bleibt nur wenig Kraft zum Lenken.
      const power = (len > 0.2 ? this.accel(p) / Math.max(1, len) : 0) * (p.charge > 0 ? 0.3 : 1);
      p.vx += input.x * power;
      p.vy += input.y * power;
    }
    if (p.slide > 0 && this.tick % 2) this.fx.puff(p.x - Math.cos(p.a) * 9, p.y - Math.sin(p.a) * 9 + 3, "#ffffff", 2, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 14);
    if (this.glide(p, 0, p.spikes > 0 && p.slide === 0)) this.o.sound("bounce");
  }

  private accel(p: Penguin): number {
    return ACCEL * (p.spikes > 0 ? SPIKE_GRIP : p.heavy > 0 ? 0.85 : 1);
  }

  private launch(p: Penguin, i: PlayerIndex): void {
    if (p.ball) {
      const [x, y] = [Math.cos(p.a), Math.sin(p.a)];
      this.balls.push({ x: p.x + x * 12, y: p.y + y * 12, vx: x * BALL_SPEED, vy: y * BALL_SPEED, owner: i });
      p.ball = false;
      p.charge = 0;
      p.cooldown = COOLDOWN;
      this.o.sound("throw");
      return;
    }
    const speed = 1.4 + (2 * p.charge) / CHARGE;
    p.vx = p.vx * 0.3 + Math.cos(p.a) * speed;
    p.vy = p.vy * 0.3 + Math.sin(p.a) * speed;
    p.charge = 0;
    p.slide = SLIDE;
    p.cooldown = SLIDE + COOLDOWN;
    this.o.sound("slide");
  }

  /** Ein Schritt übers Eis; true, wenn man an einem Schneemann abgeprallt ist. */
  private glide(b: Body, later = 0, spikes = false): boolean {
    b.x += b.vx;
    b.y += b.vy;
    b.vx *= spikes ? FRICTION - 0.025 : FRICTION;
    b.vy *= spikes ? FRICTION - 0.025 : FRICTION;
    let bounced = false;
    for (const s of this.posts) {
      const d = Math.hypot(b.x - s.x, b.y - s.y);
      if (d >= R + POST || this.iceLeft(s.x, s.y) <= later) continue;
      const nx = d ? (b.x - s.x) / d : 1;
      const ny = d ? (b.y - s.y) / d : 0;
      b.x = s.x + nx * (R + POST);
      b.y = s.y + ny * (R + POST);
      const closing = b.vx * nx + b.vy * ny;
      if (closing >= 0) continue;
      b.vx -= 1.8 * closing * nx;
      b.vy -= 1.8 * closing * ny;
      bounced ||= closing < -0.5;
    }
    return bounced;
  }

  private collide(): void {
    const [p, q] = this.penguins;
    const dist = Math.hypot(q.x - p.x, q.y - p.y);
    if (dist >= 2 * R) return;
    const nx = dist ? (q.x - p.x) / dist : 1;
    const ny = dist ? (q.y - p.y) / dist : 0;
    const overlap = (2 * R - dist) / 2;
    p.x -= nx * overlap;
    p.y -= ny * overlap;
    q.x += nx * overlap;
    q.y += ny * overlap;
    const closing = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
    if (closing <= 0) return;
    const mass = (x: Penguin) => (x.slide > 0 ? SLIDE_MASS : 1) * (x.heavy > 0 ? FISH_MASS : 1);
    const mp = mass(p);
    const mq = mass(q);
    const push = ((1 + BOUNCE) * closing) / (mp + mq);
    p.vx -= push * mq * nx;
    p.vy -= push * mq * ny;
    q.vx += push * mp * nx;
    q.vy += push * mp * ny;
    const hard = p.slide > 0 || q.slide > 0;
    if (hard) {
      // Wer steht und auf dem Bauch gerammt wird, taumelt kurz und verliert den Anlauf.
      for (const x of this.penguins) if (x.slide === 0) Object.assign(x, { dizzy: 16, charge: 0 });
      p.slide = q.slide = 0;
      this.fx.burst(p.x + nx * R, p.y + ny * R, ["#fff3c4", "#f0a030"], 14, 1.8);
    }
    if (hard || closing > 0.4) this.o.sound(hard ? "hit" : "bounce");
  }

  /** Rechnet voraus: Wie viele Schritte bleibt man trocken, und wo landet man? */
  private foresee(p: Penguin, x: number, y: number, ticks: number, dash = 0): { dry: number; x: number; y: number } {
    const b: Body = { x: p.x, y: p.y, vx: p.vx, vy: p.vy };
    if (dash) {
      b.vx = b.vx * 0.3 + x * dash;
      b.vy = b.vy * 0.3 + y * dash;
    }
    for (let n = 0; n < ticks; n++) {
      if (!dash && n >= p.slide + p.dizzy) {
        b.vx += x * this.accel(p);
        b.vy += y * this.accel(p);
      }
      this.glide(b, n, p.spikes > n && !dash);
      if (!this.stands(b.x, b.y, n)) return { dry: n, x: b.x, y: b.y };
    }
    return { dry: ticks, x: b.x, y: b.y };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.penguins[player];
    const foe = this.penguins[1 - player]!;
    const mind = this.brain[player]!;
    if (this.ready > 0 || this.pause > 0 || this.result) return { x: 0, y: 0, fire: false, analog: true };
    if (mind.hold > 0) mind.hold--;
    if (--mind.wait > 0) return { ...mind.out, fire: mind.hold > 0 };
    const { skill, random } = this.o;
    mind.wait = BOT_THINK[skill];
    const dist = Math.hypot(foe.x - me.x, foe.y - me.y);
    const aim = Math.atan2(foe.y - me.y + foe.vy * 12, foe.x - me.x + foe.vx * 12) + (random() - 0.5) * 2 * BOT_NOISE[skill];
    const x = Math.cos(aim);
    const y = Math.sin(aim);

    if (me.charge > 0 || mind.hold > 0) {
      // Droht das Wasser, wird der Anlauf zur Flucht.
      if (this.foresee(me, 0, 0, 24).dry === 24) mind.out = { x, y, fire: true, analog: true };
      else {
        mind.hold = 0;
        mind.out = this.flee(me, foe, 0);
      }
      return { ...mind.out, fire: mind.hold > 0 };
    }
    if (me.ball && me.cooldown === 0 && dist < 150 && random() < BOT_ATTACK[skill]) {
      mind.hold = 4;
      mind.out = { x, y, fire: true, analog: true };
      return mind.out;
    }
    if (me.cooldown === 0 && dist < 100 && random() < BOT_ATTACK[skill]) {
      const power = clamp(dist / 80, 0.35, 1);
      // Nur anlaufen, wenn man bis zum Gegner und ein Stück weiter trocken bleibt.
      const reach = this.foresee(me, x, y, 30, 1.4 + 2 * power);
      if (reach.dry === 30 || Math.hypot(reach.x - me.x, reach.y - me.y) > dist + 12) {
        mind.hold = Math.round(power * CHARGE);
        mind.out = { x, y, fire: true, analog: true };
        return mind.out;
      }
    }
    mind.out = this.flee(me, foe, 0.25);
    return mind.out;
  }

  /** Beste Richtung: trocken bleiben, dickes Eis suchen und, je nach hunt, zum Gegner. */
  private flee(me: Penguin, foe: Penguin, hunt: number): PlayerInput {
    let best: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    let top = -Infinity;
    const away = (s: Spot) => Math.hypot(s.x - me.x, s.y - me.y);
    const treat = this.extras.filter((s) => away(s) < 120 && this.iceLeft(s.x, s.y) > 120).sort((a, b) => away(a) - away(b))[0];
    for (let i = 0; i <= 16; i++) {
      const x = i < 16 ? Math.cos((i / 8) * Math.PI) : 0;
      const y = i < 16 ? Math.sin((i / 8) * Math.PI) : 0;
      const end = this.foresee(me, x, y, 40);
      const value = (end.dry < 40 ? end.dry * 10 - 1000 : 0) + Math.min(this.iceLeft(end.x, end.y), 900) * 0.06 - Math.hypot(end.x - foe.x, end.y - foe.y) * hunt - (treat ? Math.hypot(end.x - treat.x, end.y - treat.y) * 0.6 : 0);
      if (value > top) {
        top = value;
        best = { x, y, fire: false, analog: true };
      }
    }
    return best;
  }

  /** Polarlicht: Der Sieger hüpft auf dem Eisblock, der Verlierer treibt vorbei, Fische springen. */
  ending(g: CanvasRenderingContext2D, t: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    sky(g, ["#131a3c", "#182449", "#1d3057", "#244066"], 150);
    for (let i = 0; i < 40; i++) rect(g, "#dff2f8", (i * 83) % W, (i * 37) % 120, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
    const light = (x: number) => 34 + Math.sin(x / 34 + t / 40) * 14 + Math.sin(x / 13 - t / 60) * 5;
    for (const [color, top, tall] of [["#2f8f7c50", -6, 52], ["#2f8f7c", 0, 38], ["#58c79a", 6, 18], ["#a8efc0", 12, 4]] as const) {
      g.fillStyle = color;
      g.beginPath();
      for (let x = 0; x <= W; x += 4) g.lineTo(x, light(x) + top);
      for (let x = W; x >= 0; x -= 4) g.lineTo(x, light(x) + top + tall);
      g.fill();
    }
    for (const [x, w, h] of [[0, 60, 34], [44, 40, 20], [232, 52, 26], [272, 60, 44]] as const) {
      rect(g, "#8cc4da", x, 150 - h, w, h);
      rect(g, "#c3e3ee", x + 4, 150 - h, w - 14, h - 6);
    }
    rect(g, "#1f7394", 0, 150, W, H);
    for (let i = 0; i < 40; i++) rect(g, i % 3 ? "#2c86a8" : "#4fa3c0", ((i * 71 + t * 0.3) % (W + 14)) - 14, 154 + ((i * 47) % 84), 14, 1);
    // Springende Fische im Bogen
    for (let i = 0; i < 3; i++) {
      const f = ((t + i * 47) % 140) / 70;
      if (f > 1) continue;
      const x = 34 + i * 108 + f * 44;
      const y = 178 - Math.sin(f * Math.PI) * 52;
      rect(g, "#f0a030", x - 6, y - 3, 12, 6);
      rect(g, "#f0a030", x - 10, y - 5, 4, 10);
      rect(g, "#2a1420", x + 3, y - 2, 2, 2);
    }
    rect(g, "#5fa6c2", 96, 218, 128, 14);
    rect(g, "#8cc4da", 96, 206, 128, 14);
    rect(g, "#eaf6fa", 96, 196, 128, 12);
    const jump = hop(t, 18);
    rect(g, "#b4d6e3", W / 2 - 34 + jump, 198, 68 - jump * 2, 5);
    big(g, STANDING[winner]!, W / 2, 202 - jump, 1 + 5 * grow(t), { flip: Math.floor(t / 80) % 2 === 1, steps: jump > 2 ? (Math.floor(t / 7) % 2 ? 1 : -1) : 0 });
    const x = 300 - t * 0.65;
    const bob = Math.sin(t / 9) * 2;
    big(g, SWIMMING[1 - winner]!, x, 226 + bob, 2, { flip: true });
    rect(g, "#8fd0e4", x - 20, 224 + bob, 40, 2);
    rect(g, "#1f7394", x - 18, 226 + bob, 36, 3);
  }

  draw(g: CanvasRenderingContext2D): void {
    const light = FLOES[this.floe]!.light;
    const [water, wave, crest] = LIGHTS[light];
    rect(g, water, 0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      const drift = Math.round(Math.sin(this.tick / 50 + i) * 3);
      const x = ((i * 71) % W) + drift;
      const y = (i * 47) % H;
      rect(g, i % 3 ? wave : crest, x, y, 10, 1);
      if (i % 3 === 0) rect(g, wave, x + 3, y + 2, 6, 1);
    }
    // Eisbrocken treiben im Wasser und schaukeln.
    for (const [x, y, w] of [[5, 26, 16], [298, 14, 18], [6, 216, 18], [300, 218, 14]] as const) {
      const bob = Math.round(Math.sin(this.tick / 34 + x) * 1.5);
      rect(g, LIGHTS[light][5], x, y + bob, w, 9);
      rect(g, LIGHTS[light][3], x + 1, y + bob, w - 3, 6);
      rect(g, wave, x - 2, y + 9 + bob, w + 4, 1);
    }
    // Nur neu malen, wenn ein Feld dünner wird oder schmilzt.
    const state = this.melt.map((m) => (m <= this.time ? 0 : m - this.time < WARN / 3 ? 1 : m - this.time < WARN ? 2 : 3)).join("");
    this.ice.draw(g, `${this.floe} ${state}`, (f) => this.drawFloe(f));
    for (const w of this.orcas) if (w.at > 0) this.drawShadow(g, w);
    for (const s of this.extras) {
      rect(g, "#a8c8d8", s.x - 6, s.y + 6, 12, 2);
      const glint = Math.floor(this.tick / 8) % 6;
      ICONS[s.kind].draw(g, s.x, s.y - 1 + Math.round(Math.sin(this.tick / 12) * 1.5));
      if (glint < 2) rect(g, "#ffe27a", s.x + (glint ? 7 : -9), s.y - 7, 2, 2);
    }
    // Wer weiter unten steht, verdeckt den anderen.
    const scene = [
      ...this.penguins.map((p, i) => ({ y: p.y, draw: () => this.drawPenguin(g, p, i as PlayerIndex) })),
      ...this.posts.map((s) => ({ y: s.y, draw: () => SNOWMAN.draw(g, s.x, s.y - 3) })),
      ...this.orcas.filter((w) => w.at <= 0).map((w) => ({ y: w.y, draw: () => this.drawOrca(g, w) })),
    ];
    for (const s of scene.toSorted((a, b) => a.y - b.y)) s.draw();
    for (const b of this.balls) {
      rect(g, "#a8c8d8", b.x - 3, b.y + 6, 7, 2);
      disc(g, "#3a6a94", b.x, b.y, 4.2);
      disc(g, "#a9cfe6", b.x, b.y, 3.4);
      disc(g, "#ffffff", b.x - 0.6, b.y - 0.6, 2.7);
    }
    this.fx.draw(g);
    // Nachts und im Sturm schneit es, reine Zierde.
    if (light === "nacht" || light === "sturm") {
      const wind = light === "sturm" ? 1.6 : 0.3;
      for (let i = 0; i < 44; i++) rect(g, "#ffffff", (i * 61 + this.tick * wind * (1 + (i % 3) * 0.3)) % W, (i * 37 + this.tick * (0.5 + (i % 4) * 0.2)) % H, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    }
    if (this.pause > 0 || this.result) for (const [i, x] of [[0, W / 2 - 50], [1, W / 2 + 50]] as const) {
      for (const d of [-2, 2]) drawNumber(g, this.score[i], x + d, 40, 9, "#fffdf0");
      drawNumber(g, this.score[i], x, 40, 9, TEAM[i]);
    }
  }

  /** Unter dem Eis kreist schon etwas Großes. */
  private drawShadow(g: CanvasRenderingContext2D, w: Spot & { at: number }): void {
    const size = Math.round((1 - w.at / WARN) * 12) + 4;
    g.globalAlpha = 0.35;
    disc(g, "#1b2036", w.x, w.y, size, size * 0.7);
    g.globalAlpha = 1;
  }

  private drawOrca(g: CanvasRenderingContext2D, w: Spot & { at: number }): void {
    const up = Math.sin((-w.at / ORCA_JUMP) * Math.PI) * 24;
    g.save();
    g.beginPath();
    g.rect(w.x - 20, w.y - 60, 40, 66);
    g.clip();
    ORCA.draw(g, w.x, w.y + 18 - up);
    g.restore();
    rect(g, "#ffffff", w.x - 11, w.y + 5, 22, 2);
    rect(g, "#8fd0e4", w.x - 14, w.y + 7, 28, 1);
  }

  private drawFloe(g: CanvasRenderingContext2D): void {
    const left = this.melt.map((m) => m - this.time);
    const [, wave, , ice, print, edge, deep] = LIGHTS[FLOES[this.floe]!.light];
    const gone = (x: number, y: number) => x < 0 || x >= COLS || !(left[y * COLS + x]! > 0);
    /** Außenecken der Scholle werden rund: links oben, rechts oben, rechts unten, links unten. */
    const corners = (i: number, lower = false) => {
      const x = i % COLS;
      const y = Math.floor(i / COLS);
      return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([dx, dy]) => (gone(x + dx, y) && gone(x, y + dy) && !(lower && dy < 0) ? 3.5 : 0));
    };
    // Erst die Kante unter dem Eis, dann die Oberfläche
    left.forEach((n, i) => {
      if (n > 0 && !(left[i + COLS]! > 0)) {
        const x = (i % COLS) * TILE;
        const y = (Math.floor(i / COLS) + 1) * TILE;
        // Setzt schon unter der Oberfläche an, damit hinter den runden Ecken Kante zu sehen ist.
        pill(g, deep, x, y - 4, TILE, 11, corners(i, true));
        pill(g, edge, x, y - 4, TILE, 8, corners(i, true));
        if (i % 3 === 0) rect(g, edge, x + 2, y + 4, 2, 3);
        rect(g, wave, x - 1, y + 8, TILE + 2, 1);
      }
    });
    left.forEach((n, i) => {
      if (n <= 0) return;
      const x = (i % COLS) * TILE;
      const y = Math.floor(i / COLS) * TILE;
      const thin = n < WARN;
      pill(g, thin ? (n < WARN / 3 ? edge : print) : ice, x, y, TILE, TILE, corners(i));
      if (thin) {
        rect(g, deep, x + 1, y + 2 + (i % 3), 3, 1);
        rect(g, deep, x + 4, y + 3 + (i % 3), 3, 1);
        rect(g, deep, x + 3, y + 4 + (i % 3), 1, 3);
        return;
      }
      // Heller Schneerand an der Oberkante, Kratzer und Glitzer auf der Fläche
      if (!(left[i - COLS]! > 0)) {
        const [a, b] = corners(i) as [number, number];
        pill(g, "#ffffff", x + a / 2, y, TILE - (a + b) / 2, 2, [a / 2, b / 2, 0, 0]);
      }
      if (i % 7 === 0) rect(g, print, x + 1, y + 3, 5, 1);
      if (i % 11 === 0) rect(g, print, x + 4, y + 5, 3, 1);
      if (i % 17 === 0) rect(g, "#ffffff", x + 3, y + 5, 2, 2);
    });
  }

  private drawPenguin(g: CanvasRenderingContext2D, p: Penguin, i: PlayerIndex): void {
    const flip = Math.cos(p.a) < 0;
    if (p.wet) {
      const bob = Math.round(Math.sin(this.tick / 9) * 1.5);
      SWIMMING[i]!.draw(g, p.x, p.y + bob, { flip });
      rect(g, "#8fd0e4", p.x - 9, p.y + 4 + bob, 18, 1);
      rect(g, "#1f7394", p.x - 7, p.y + 5 + bob, 14, 1);
      return;
    }
    // Kurz vor dem Ende flackern Fisch und Steigeisen.
    const lasts = (left: number) => left > 90 || left % 16 > 7;
    const fat = lasts(p.heavy);
    if (p.slide > 0) return (fat ? FAT_SLIDING : SLIDING)[i]!.draw(g, p.x, p.y, { steps: Math.round((p.a / (2 * Math.PI)) * 32) });
    const shade = LIGHTS[FLOES[this.floe]!.light][5];
    rect(g, shade, p.x - (fat ? 8 : 6), p.y + 6, fat ? 17 : 13, 3);
    rect(g, shade, p.x - (fat ? 6 : 4), p.y + 5, fat ? 13 : 9, 5);
    const speed = Math.hypot(p.vx, p.vy);
    const wobble = p.dizzy > 0 || p.charge > 0 ? 3 : 7;
    const steps = speed > 0.25 || p.dizzy > 0 || p.charge > 0 ? (Math.floor(this.tick / wobble) % 2 ? 1 : -1) : 0;
    const hop = this.pause > 0 || this.result ? Math.abs(Math.round(Math.sin(this.tick / 6) * 5)) : 0;
    (fat ? FAT : STANDING)[i]!.draw(g, p.x, p.y - 2 - hop, { flip, steps });
    if (lasts(p.spikes)) for (let k = 0; k < 4; k++) rect(g, "#4a5468", p.x - 5 + k * 3, p.y + 7 - hop, 1, 3);
    if (p.ball) ICONS.schneeball.draw(g, p.x + (flip ? -10 : 10), p.y - 2 - hop);
    if (p.dizzy > 0) for (let k = 0; k < 3; k++) rect(g, "#ffe27a", p.x + Math.cos(this.tick / 5 + k * 2.1) * 9 - 1, p.y - 14 + Math.sin(this.tick / 5 + k * 2.1) * 3, 2, 2);
    // Punkte zeigen Richtung und Kraft des Anlaufs.
    for (let n = 0; n < Math.ceil((p.charge / CHARGE) * 5); n++) {
      const d = 14 + n * 7;
      rect(g, "#fffdf0", p.x + Math.cos(p.a) * d - 2, p.y + Math.sin(p.a) * d - 2, 4, 4);
      rect(g, TEAM[i], p.x + Math.cos(p.a) * d - 1.5, p.y + Math.sin(p.a) * d - 1.5, 3, 3);
    }
  }
}
