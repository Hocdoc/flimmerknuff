import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky, smoke } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

/** Dauer einer Halbzeit und der Verlängerung mit goldenem Tor. */
export const HALF_TIME = 75 * 60;
export const GOLDEN_TIME = 45 * 60;
/** Spielfeld innerhalb der Bande. */
export const LEFT = 24;
export const RIGHT = W - 24;
export const TOP = 26;
export const BOTTOM = 222;
const CX = W / 2;
const CY = (TOP + BOTTOM) / 2;
/** Halbe Torbreite. */
const GOAL_HALF = 28;
const NET = 17;
const SPEED = 1.5;
const KEEPER_SPEED = 1;
const BALL_R = 4;
const GIANT_R = 8;
/** So lange gilt Feuer als Antippen (Pass), danach lädt der Schuss bis FULL und geht bei LIMIT von selbst los. */
export const TAP = 12;
const FULL = 44;
const LIMIT = 80;
const LUNGE = 13;
const LUNGE_SPEED = 3.1;
const MISSED = 36;
const STUN = 52;
/** Nach dem Taumeln ist man so lange vor dem nächsten Rempler sicher. */
const SAFE = 60;
/** Schnellere Bälle hält der Tormann nicht fest, Feldspieler bekommen sie nicht unter Kontrolle. */
const CATCH = 4.1;
const TRAP = 4.3;
/** Um so viel darf man beim Schuss am Tor vorbeischauen; schräge Tasten (45 Grad) sind damit abgedeckt. */
const AIM_HELP = 1.05;
const HOLD = 45;
const CHEER = 130;
const BREAK = 170;
const HONEY_R = 19;
const PUDDLE_R = 20;
const DISC_R = 50;
const JET = 92;
const FAN_CYCLE = 420;
const FROG_WAIT = 540;
const FROG_FULL = 70;
const FROG_REACH = 30;
const MOLE_TIME = 560;

/**
 * Extras: Nektar macht das Team schnell, Stachel rempelt doppelt so arg, Riesenball für alle, Honig klebt vor dem
 * gegnerischen Tor, der gegnerische Tormann schläft ein, das nächste Tor zählt doppelt, das gegnerische Tor wird breiter.
 */
export const EXTRAS = ["nektar", "stachel", "riese", "honig", "schlaf", "doppel", "breit"] as const;
export type Extra = (typeof EXTRAS)[number];
const LASTS: Record<Extra, number> = { nektar: 540, stachel: 720, riese: 600, honig: 720, schlaf: 330, doppel: 1500, breit: 720 };

interface Spot { x: number; y: number }
interface Bump extends Spot { r: number }

/** Punktsymmetrisch ergänzt: Was Rot vorfindet, findet Blau um 180 Grad gedreht vor. */
const twin = <T extends Spot>(...spots: T[]): T[] => spots.flatMap((s) => [s, { ...s, x: W - s.x, y: 2 * CY - s.y }]);

interface Arena {
  name: string;
  look: "beet" | "wabe" | "regen" | "kuerbis" | "eis" | "nacht" | "decke" | "glas" | "dusche" | "party";
  /** Boden, zweiter Ton, Tupfen; Bande und deren heller Rand. */
  colors: readonly [string, string, string, string, string];
  /** Wie viel Tempo der Ball je Schritt behält, sonst ROLL. */
  roll?: number;
  /** Wie schnell die Hummeln der Steuerung folgen, sonst GRIP. */
  grip?: number;
  bumps?: readonly Bump[];
  /** Blüten geben Schwung. */
  blooms?: readonly Spot[];
  honey?: readonly Spot[];
  puddles?: readonly Spot[];
  /** Ameisenstraßen nehmen alles mit: x und Richtung. */
  ants?: readonly { x: number; dir: 1 | -1 }[];
  /** Ventilatoren am Rand blasen quer übers Feld. */
  fans?: readonly { x: number; dir: 1 | -1 }[];
  jets?: boolean;
  disc?: boolean;
}
const ROLL = 0.985;
const GRIP = 0.2;

export const ARENAS: readonly Arena[] = [
  { name: t("Blumenbeet", "Flower Bed"), look: "beet", colors: ["#7fb858", "#8cc464", "#a4d47c", "#8a5a3a", "#c08a58"], blooms: twin({ x: 104, y: 72 }, { x: 104, y: 176 }) },
  { name: t("Honigwabe", "Honeycomb"), look: "wabe", colors: ["#e0a83c", "#eab850", "#c88c28", "#8a5018", "#c07c2c"], honey: twin({ x: 112, y: 76 }, { x: 112, y: 172 }) },
  { name: t("Regenwiese", "Rainy Lawn"), look: "regen", colors: ["#5c9468", "#679f72", "#7cb486", "#4a5a68", "#7c90a0"], puddles: twin({ x: 88, y: 84 }, { x: 126, y: 182 }) },
  { name: t("Kürbisfeld", "Pumpkins"), look: "kuerbis", colors: ["#a87c4c", "#b48856", "#94683c", "#5a3a20", "#8a6038"], bumps: twin({ x: 106, y: 88, r: 11 }, { x: 106, y: 160, r: 11 }, { x: CX, y: 60, r: 9 }) },
  { name: t("Eisfläche", "Ice Rink"), look: "eis", colors: ["#cfe6ee", "#dceff5", "#f4fbff", "#5a7c9c", "#a4c0d4"], roll: 0.993, grip: 0.045 },
  { name: t("Nachtwiese", "Night Lawn"), look: "nacht", colors: ["#3f7466", "#487f70", "#5c9482", "#2a3048", "#4e5878"], bumps: twin({ x: 122, y: 74, r: 8 }, { x: 98, y: 166, r: 8 }) },
  { name: t("Picknick", "Picnic"), look: "decke", colors: ["#f4e8d0", "#eca48c", "#dc7c68", "#6a8a3c", "#94b45c"], ants: [{ x: 108, dir: -1 }, { x: W - 108, dir: 1 }] },
  { name: t("Gewächshaus", "Greenhouse"), look: "glas", colors: ["#c4b08c", "#ccba98", "#ac9874", "#4a7a6c", "#9cd0c0"], fans: [{ x: 110, dir: 1 }, { x: W - 110, dir: -1 }] },
  { name: t("Duschwiese", "Sprinklers"), look: "dusche", colors: ["#68b070", "#74bc7a", "#90d090", "#2f6a8a", "#64a4c4"], jets: true },
  { name: t("Gartenparty", "Lawn Party"), look: "party", colors: ["#9c7ab0", "#a888ba", "#b89cc8", "#4a2c5c", "#d088b8"], disc: true },
];

/** Computer je Stufe: Tempo, Denkpause, Zielfehler, wie gern er grätscht, wie weit er den Schuss lädt. */
const BOTS = [
  { speed: 0.64, think: 44, error: 20, tackle: 0.007, charge: 14, pass: 0.12 },
  { speed: 0.79, think: 24, error: 12, tackle: 0.024, charge: 20, pass: 0.35 },
  { speed: 0.94, think: 12, error: 5, tackle: 0.08, charge: 32, pass: 0.6 },
] as const;

export interface Bee {
  x: number; y: number; vx: number; vy: number;
  /** Blickrichtung. */
  a: number;
  team: PlayerIndex;
  keeper: boolean;
  /** Restzeiten: taumeln, danach sicher, grätschen, am Boden nach Fehlgriff, Blütenschwung, Ball nicht berühren. */
  stun: number; safe: number; lunge: number; rest: number; boost: number; deaf: number;
  hit: boolean;
  /** Wohin der Tormann den Schuss kommen sieht. */
  guess: number;
}
export interface Ball {
  x: number; y: number; vx: number; vy: number;
  holder: Bee | null;
  /** Letzte Hummel am Ball und ihr Team. */
  last: Bee | null;
  /** Restzeit als Schuss: Eigene Leute lassen ihn durch. */
  hot: number;
  /** Rollwinkel, nur fürs Auge. */
  spin: number;
}
/** charge -1: Feuer muss erst losgelassen werden. pass: dieser Hummel gilt der Pass gerade. */
interface Hand { active: Bee; since: number; fired: boolean; charge: number; pass: Bee | null; front: Bee }

const BEE = (c: string, wings: boolean, light: string) => new Sprite(wings ? [
  "....www........", "...wwwww.......", "...wwwwww......", "....wwwwww.....", "...kkcwwckk....", "..kcckccckyy.k.", ".wkcckccckyykk.", ".wklckclckyykkk", ".wkcckccckyykk.", "..kcckccckyy.k.", "...kkcwwckk....", "....wwwwww.....", "...wwwwww......", "...wwwww.......", "....www........",
] : [
  "...............", "...............", "......wwww.....", ".....wwwwww....", "...kkcwwckk....", "..kcckccckyy.k.", ".wkcckccckyykk.", ".wklckclckyykkk", ".wkcckccckyykk.", "..kcckccckyy.k.", "...kkcwwckk....", ".....wwwwww....", "......wwww.....", "...............", "...............",
], { k: "#1f1420", c, l: light, y: "#ffd23c", w: "#f4f8ff" });
const LIGHT = ["#ff8a6c", "#7ca4ff"] as const;
const BEES = TEAM.map((c, i) => [BEE(c, true, LIGHT[i]!), BEE(c, false, LIGHT[i]!)] as const);
/** Der Tormann trägt Mütze und weiße Handschuhe. */
const KEEPERS = TEAM.map((c, i) => [["....wwww.......", "...wwwwww......"], ["...............", ".....wwww......"]].map((wing) => {
  const half = [...wing, "...kkkkkkk.....", "..kccccccckgg..", ".kcccccccctggg.", ".kclkccckctkgg.", ".kcckccckcttk.."];
  return new Sprite([...half, ".kclkccckcttkk.", ...half.slice().reverse()], { k: "#1f1420", c, l: LIGHT[i]!, t: "#ffe27a", w: "#f4f8ff", g: "#ffffff" });
}));

const ICONS: Record<Extra, Sprite> = {
  nektar: new Sprite(["..kkkkk..", "..kwwwk..", ".kkkkkkk.", ".kyyyyyk.", ".kywyyyk.", ".kywyyyk.", ".kyyyyyk.", ".kkkkkkk."], { k: "#8a5018", y: "#ffb020", w: "#fff3c4" }),
  stachel: new Sprite([".......kk", "......ksk", ".....ksk.", "....ksk..", ".rrksk...", ".rrrk....", "rrrrr....", ".rrr....."], { k: "#2a1420", s: "#c9c3d6", r: "#d4301c" }),
  riese: new Sprite(["..kkkkk..", ".kyyyyyk.", "kywwyoyyk", "kywyyyyok", "kyyyoyyyk", "kyoyyyyyk", "kyyyyoyyk", ".kyyyyyk.", "..kkkkk.."], { k: "#8a5018", y: "#ffd23c", o: "#e8902c", w: "#ffffff" }),
  honig: new Sprite(["....k....", "...kok...", "..kooook.", "..koowok.", ".kooowook", ".koooooo.", ".koooooo.", "..koooo..", "...kkk..."], { k: "#8a5018", o: "#f0a020", w: "#fff3c4" }),
  schlaf: new Sprite(["bbbbb....", "...b.....", "..b......", ".b.......", "bbbbb.bbb", "........b", ".......b.", "......bbb"], { b: "#4a3a8c" }),
  doppel: new Sprite(["......rrr", "k...k...r", ".k.k..rrr", "..k...r..", ".k.k..rrr", "k...k...."], { k: "#2a1420", r: "#d4301c" }),
  breit: new Sprite(["....w....", "ggggggggg", "g.g.g.g.g", "ggggggggg", "g.g.g.g.g", "..k...k..", ".kkkkkkk.", "..k...k.."], { g: "#7a8a9c", w: "#ffffff", k: "#d4301c" }),
};
const PUMPKIN = new Sprite(["..........gg..........", ".........ggg..........", "......kkkggkkkkk......", "....kkoookkoooookk....", "...kooolookooolook....", "..koooloookoooolook...", ".kooolooookooooolook..", ".kooolooookooooolook..", "kooloooookoooooolook.k", "kooloooookoooooolooook", "kooloooookoooooolooook", "kooloooookoooooolooook", "kooloooookoooooolooook", "kooloooookoooooolooodk", "kooooooookooooooooodk.", ".koooooookoooooooodk..", ".kdoooooookoooooodk...", "..kdooooookoooooddk...", "...kddooookooooddk....", "....kkddddkddddkk.....", "......kkkkkkkkk......."], { k: "#8a3a10", o: "#e8782c", l: "#ffb05c", d: "#c4581c", g: "#4a7a34" });
const MUSHROOM = new Sprite(["....kkkkkkkk....", "..kkrrrrrrrrkk..", ".krrwwrrrrrrrrk.", ".krrwwrrrrwwrrk.", "krrrrrrrrrwwrrrk", "krrrrrwwrrrrrrrk", "krwwrrwwrrrrrrrk", "krwwrrrrrrrwwrrk", "krrrrrrrrrrwwrrk", "krrrrrwwrrrrrrrk", ".krrrrwwrrrrrrk.", ".krrrrrrrrrrrrk.", "..kkrrrrrrrrkk..", "....kkkkkkkk...."], { k: "#7a2c5c", r: "#e0609c", w: "#ffe4f0" });
const MOLE = new Sprite(["...kkkkk...", "..kkkkkkk..", "..kwkkkwk..", "..kkkpkkk..", ".pkkwwwkkp.", ".pkkkkkkkp.", "..kkkkkkk.."], { k: "#3b3040", w: "#fffdf0", p: "#f0a0a0" });
const FROG = new Sprite([".www....www.", "wkkw....wkkw", "wkkggggggkkw", ".gggggggggg.", "gggggggggggg", "gddddddddddg", "gggggggggggg", ".gyyyyyyyyg.", "ggyyyyyyyygg", "gg.yyyyyy.gg", "ggg......ggg"], { g: "#5cb04a", d: "#2f6a2c", y: "#c8e890", w: "#ffffff", k: "#1f1420" });
const FULL_FROG = new Sprite([".www....www.", "wkkw....wkkw", "wkkggggggkkw", "ggdddddddggg", "gggggggggggg", "gyyyyyyyyyyg", "yyyyyyyyyyyy", "yyyyyyyyyyyy", "yyyyyyyyyyyy", "gyyyyyyyyyyg", "ggg......ggg"], { g: "#5cb04a", d: "#2f6a2c", y: "#dcf0a0", w: "#ffffff", k: "#1f1420" });
const DAISY = (c: string) => new Sprite([".ccc...ccc.", "ccccc.ccccc", "ccccccccccc", ".cccyyyccc.", "..cyyyyyc..", ".ccyyoyycc.", "..cyyyyyc..", ".cccyyyccc.", "ccccccccccc", "ccccc.ccccc", ".ccc...ccc."], { c, y: "#ffc83c", o: "#e8902c" });
const BLOOMS = ["#ffffff", "#ffb0c8", "#ffffff", "#ffb0c8"].map(DAISY);
/** Publikum: Marienkäfer, Schnecke, Raupe, Käfer. */
const CROWD = [
  new Sprite(["..kkk..", ".kwkwk.", ".rrkrr.", "rkrkrkr", "rrrkrrr", "rkrkrkr"], { k: "#1f1420", r: "#e8542c", w: "#ffffff" }),
  new Sprite(["b..b...", "b..b.oo", "bbbboyy", "bkbkoyo", "bbbbyoy", "bbbbbbb"], { b: "#d8b890", k: "#1f1420", o: "#a8602a", y: "#e0a050" }),
  new Sprite(["k...k..", ".ggg...", "gkgkg..", "ggggg..", ".ggggg.", "..ggggg"], { g: "#9cd458", k: "#1f1420" }),
  new Sprite(["k.....k", ".kpppk.", ".pwpwp.", "ppppppp", "pplplpp", ".ppppp."], { p: "#8a5cb4", k: "#1f1420", w: "#ffffff", l: "#c49ce0" }),
];
/** Von vorn, für die Schlussszene. */
const FRONT = TEAM.map((c, i) => new Sprite(["...k......k...", "....k....k....", ".....kkkk.....", "....kkkkkk....", "ww..kwkkwk..ww", "wwwwkkkkkkwwww", "wwwwyyyyyywwww", ".wwyyyyyyyyww.", "...cclccccc...", "...kkkkkkkk...", "..cclccccccc..", "..kkkkkkkkkk..", "...ccccccc....", "....wwwwww....", ".....k..k....."], { k: "#1f1420", w: "#f4f8ff", y: "#ffd23c", c, l: LIGHT[i]! }));
const CUP = new Sprite(["yyyyyyyyy", "y.yywyy.y", "y.yywyy.y", ".yyywyyy.", "...yyy...", "....y....", "...yyy...", "..ooooo.."], { y: "#ffc83c", w: "#fff6d0", o: "#a8602a" });

function disc(g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, ry = r): void {
  for (let dy = -Math.ceil(ry); dy < ry; dy++) {
    const half = Math.sqrt(Math.max(0, 1 - ((dy + 0.5) / ry) ** 2)) * r;
    if (half >= 0.5) rect(g, color, x - half, y + dy, half * 2, 1);
  }
}

function drawBall(g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number): void {
  disc(g, "#6b3a0c", x, y, r + 1.4);
  disc(g, "#ffc52c", x, y, r + 0.4);
  // Pollenkörner wandern beim Rollen über die Kugel.
  for (let k = 0; k < 6; k++) {
    const a = spin + k * 1.05;
    const z = Math.cos(a);
    if (z > 0) rect(g, "#d8741c", x + Math.sin(a) * r * 0.8 - 0.5, y + (((k * 5) % 7) - 3) * r * 0.2 - 0.5, r > 5 ? 2 : 1, r > 5 ? 2 : 1);
  }
  rect(g, "#fffbe0", x - r * 0.5, y - r * 0.6, r > 5 ? 3 : 2, r > 5 ? 3 : 2);
}

const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const forward = (team: PlayerIndex) => (team ? -1 : 1);

export class Wuchtbrumme implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  bees: Bee[];
  ball: Ball = { x: CX, y: CY, vx: 0, vy: 0, holder: null, last: null, hot: 0, spin: 0 };
  hands: [Hand, Hand];
  /** 1 und 2 sind die Halbzeiten, 3 ist die Verlängerung. */
  period: 1 | 2 | 3 = 1;
  time = HALF_TIME;
  extra: (Spot & { kind: Extra; age: number }) | null = null;
  /** Restzeit je Wirkung und Team, dem sie nützt. */
  effects = Object.fromEntries(EXTRAS.map((k) => [k, [0, 0]])) as Record<Extra, [number, number]>;
  frog: (Spot & { age: number; full: number }) | null = null;
  mole: (Spot & { age: number }) | null = null;
  arena = 0;
  /** Wartezeiten: Anstoß, Torjubel, Halbzeitpause. */
  ready = 110;
  private cheer = 0;
  private pause = 0;
  private scorer: PlayerIndex = 0;
  private unseen = ARENAS.map((_, i) => i);
  private opener: PlayerIndex;
  private kicker: PlayerIndex;
  private keep = 0;
  /** So lange bedrängen Gegner schon den Ballführenden, so lange kommt der Ball schon nicht von seen weg. */
  private press = 0;
  private still = 0;
  private seen: Spot = { x: CX, y: CY };
  private extraIn = 380;
  private eventIn = 700;
  private frogNext: boolean;
  private bloomRest: number[] = [];
  private tick = 0;
  private bulge = 0;
  private fx = new Particles();
  private ground = new Backdrop();
  private dark: HTMLCanvasElement | null = null;
  private brain = [0, 1].map(() => ({ think: 0, press: 0, x: 0, y: 0, miss: 0, weave: 0 }));

  constructor(private o: GameOptions) {
    this.bees = ([0, 1] as const).flatMap((team) => [false, false, false, true].map((keeper): Bee => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, team, keeper, stun: 0, safe: 0, lunge: 0, rest: 0, boost: 0, deaf: 0, hit: false, guess: CY })));
    const hand = (team: PlayerIndex): Hand => ({ active: this.squad(team)[0]!, since: 0, fired: true, charge: -1, pass: null, front: this.squad(team)[1]! });
    this.hands = [hand(0), hand(1)];
    this.opener = this.kicker = o.random() < 0.5 ? 0 : 1;
    this.frogNext = o.random() < 0.5;
    this.nextArena();
    this.kickoff(this.opener, 110);
    for (const b of this.bees) Object.assign(b, this.formation(b));
  }

  get hud(): Hud {
    const s = Math.max(0, Math.ceil(this.time / 60));
    const name = ARENAS[this.arena]!.name;
    return {
      scores: [this.score[0], this.score[1]],
      lives: null,
      middle: this.period === 3 ? t("Goldenes Tor!", "Golden goal!") : t(`${name}, ${this.period}. Hälfte`, `${name}, half ${this.period}`),
      clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
    };
  }

  private get place(): Arena {
    return ARENAS[this.arena]!;
  }

  /** Die drei Feldspieler. */
  squad(team: PlayerIndex): Bee[] {
    return this.bees.filter((b) => b.team === team && !b.keeper);
  }

  keeper(team: PlayerIndex): Bee {
    return this.bees.find((b) => b.team === team && b.keeper)!;
  }

  get radius(): number {
    return this.effects.riese[0] > 0 ? GIANT_R : BALL_R;
  }

  /** Halbe Breite des Tores, das dieses Team hütet; in der Verlängerung wachsen beide. */
  goalHalf(team: PlayerIndex): number {
    const late = this.period === 3 ? Math.min(16, ((GOLDEN_TIME - this.time) / GOLDEN_TIME) * 24) : 0;
    return GOAL_HALF + late + Math.min(10, this.effects.breit[1 - team]! / 4);
  }

  private nextArena(): void {
    this.arena = this.unseen.splice(Math.floor(this.o.random() * this.unseen.length), 1)[0]!;
    this.bloomRest = (this.place.blooms ?? []).map(() => 0);
  }

  private formation(b: Bee): Spot & { a: number } {
    const dir = forward(b.team);
    const a = b.team ? Math.PI : 0;
    if (b.keeper) return { x: b.team ? RIGHT - 9 : LEFT + 9, y: CY, a };
    const k = this.squad(b.team).indexOf(b);
    if (k === 0) return { x: CX - dir * (b.team === this.kicker ? 13 : 44), y: CY, a };
    return { x: CX - dir * (b.team === this.kicker ? 34 : 56), y: CY + (k === 1 ? -44 : 44), a };
  }

  private kickoff(team: PlayerIndex, ready: number): void {
    this.kicker = team;
    this.ready = ready;
    Object.assign(this.ball, { x: CX, y: CY, vx: 0, vy: 0, holder: null, last: null, hot: 0 });
    for (const b of this.bees) Object.assign(b, { stun: 0, safe: 0, lunge: 0, rest: 0, boost: 0, deaf: 0, vx: 0, vy: 0, guess: CY });
    for (const i of [0, 1] as const) Object.assign(this.hands[i], { active: this.squad(i)[0]!, since: 0, charge: -1, pass: null, front: this.squad(i)[1]! });
    this.press = this.still = 0;
    this.frog = this.mole = null;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.bulge > 0) this.bulge--;
    if (this.result) return;
    if (this.pause > 0) {
      if (--this.pause === 0) this.nextPeriod();
      return;
    }
    if (this.ready > 0) {
      this.ready--;
      for (const b of this.bees) {
        const f = this.formation(b);
        b.x += (f.x - b.x) * 0.09;
        b.y += (f.y - b.y) * 0.09;
        b.a += angleTo(b.a, f.a) * 0.15;
      }
      for (const i of [0, 1] as const) this.hands[i].fired = inputs[i].fire;
      if (this.ready === 0) this.o.sound("whistle");
      return;
    }
    if (this.cheer > 0) return this.celebrate();
    this.time--;
    for (const k of EXTRAS) for (const i of [0, 1] as const) if (this.effects[k][i] > 0) this.effects[k][i]--;
    this.updateEvents();
    for (const i of [0, 1] as const) this.choose(i);
    for (const b of this.bees) this.act(b, inputs[b.team]);
    for (const i of [0, 1] as const) this.hands[i].fired = inputs[i].fire;
    this.jostle();
    this.moveBall();
    if (this.cheer > 0) return;
    this.watch();
    this.updateExtra();
    // Ein Schuss, der noch unterwegs ist, darf zu Ende fliegen.
    if (this.time <= 0 && (this.ball.holder || this.ball.hot === 0 || this.time < -60)) this.endPeriod();
  }

  private endPeriod(): void {
    this.o.sound("whistle");
    const level = this.score[0] === this.score[1];
    if (this.period === 3 || (this.period === 2 && !level)) this.result = duelResult(this.score, this.o.players);
    else this.pause = BREAK;
  }

  private nextPeriod(): void {
    this.period = this.period === 1 ? 2 : 3;
    this.time = this.period === 3 ? GOLDEN_TIME : HALF_TIME;
    for (const k of EXTRAS) this.effects[k] = [0, 0];
    this.extra = null;
    this.nextArena();
    // Die zweite Hälfte eröffnet das andere Team, die Verlängerung wieder das erste.
    this.kickoff(this.period === 2 ? ((1 - this.opener) as PlayerIndex) : this.opener, 110);
    this.o.sound("level");
  }

  private celebrate(): void {
    const { ball } = this;
    // Der Ball zappelt im Netz aus.
    const side: PlayerIndex = ball.x < CX ? 0 : 1;
    const half = this.goalHalf(side) - this.radius;
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vx *= 0.86;
    ball.vy *= 0.86;
    ball.x = side ? clamp(ball.x, RIGHT + 3, RIGHT + NET - this.radius) : clamp(ball.x, LEFT - NET + this.radius, LEFT - 3);
    ball.y = clamp(ball.y, CY - half, CY + half);
    for (const b of this.bees) {
      if (b.team === this.scorer) {
        b.a += 0.2;
        b.x = clamp(b.x + Math.cos(b.a) * 1.8, LEFT + 6, RIGHT - 6);
        b.y = clamp(b.y + Math.sin(b.a) * 1.8, TOP + 6, BOTTOM - 6);
        if (this.tick % 7 === 0) this.fx.puff(b.x, b.y, ["#ffe27a", "#ffffff"][this.tick % 2]!, 2, 0, -0.5, 18);
      } else b.a += angleTo(b.a, Math.PI / 2) * 0.05;
    }
    if (--this.cheer > 0) return;
    if (this.period === 3) this.result = duelResult(this.score, this.o.players);
    else if (this.time <= 0) this.endPeriod();
    // Wer das Tor kassiert hat, stößt an.
    else this.kickoff((1 - this.scorer) as PlayerIndex, 60);
  }

  private goal(side: PlayerIndex): void {
    const team = (1 - side) as PlayerIndex;
    const worth = this.effects.doppel[team] > 0 ? 2 : 1;
    this.effects.doppel[team] = 0;
    this.score[team] += worth;
    this.scorer = team;
    this.cheer = CHEER;
    this.bulge = 40;
    const { ball } = this;
    ball.holder = null;
    const x = side ? RIGHT : LEFT;
    this.fx.burst(x, ball.y, ["#ffe27a", "#ffffff", TEAM[team], LIGHT[team]], 60, 3.4);
    this.fx.points(x + (side ? -24 : 24), ball.y - 14, worth, "#ffffff");
    this.o.sound("firework");
    this.o.sound("win");
  }

  // ---------------------------------------------------------------- Hummeln

  /** Wen steuert das Team? Den am Ball, sonst den Nächsten, aber nicht bei jeder Kleinigkeit einen anderen. */
  private choose(team: PlayerIndex): void {
    const hand = this.hands[team];
    const { ball } = this;
    hand.since++;
    const { holder } = ball;
    if (holder?.team === team && !holder.keeper) {
      if (hand.active !== holder) this.take(team, holder);
      hand.pass = null;
      return;
    }
    if (hand.pass) {
      if (hand.since < 70 && !holder && hand.pass.stun === 0 && ball.last?.team === team) return;
      hand.pass = null;
    }
    const target = { x: ball.x + ball.vx * 12, y: ball.y + ball.vy * 12 };
    const cost = (b: Bee) => dist(b, target) + (b.stun > 0 ? 40 + b.stun : 0);
    const best = this.squad(team).reduce((a, b) => (cost(b) < cost(a) ? b : a));
    if (best === hand.active || hand.active.lunge > 0) return;
    if (hand.active.stun > 12 || (hand.since > 36 && cost(best) + 26 < cost(hand.active))) this.take(team, best);
  }

  private take(team: PlayerIndex, b: Bee): void {
    Object.assign(this.hands[team], { active: b, since: 0, charge: -1 });
  }

  private act(b: Bee, input: PlayerInput): void {
    for (const k of ["stun", "safe", "boost", "deaf"] as const) if (b[k] > 0) b[k]--;
    if (b.stun > 0) {
      b.a += 0.3;
      if (b.stun === 1) b.safe = SAFE;
      return this.fly(b, 0, 0, 1);
    }
    if (b.lunge > 0) {
      this.strike(b);
      if (--b.lunge === 0 && !b.hit && this.ball.holder !== b) b.rest = MISSED;
      return this.shift(b);
    }
    if (b.rest > 0) {
      b.rest--;
      return this.fly(b, 0, 0, 1);
    }
    const hand = this.hands[b.team];
    if (b.keeper) return this.guard(b);
    if (hand.active !== b) {
      const w = this.steer(b, this.post(b));
      return this.fly(b, w.x * 0.88, w.y * 0.88, 1);
    }
    let { x, y } = input;
    const len = Math.max(1, Math.hypot(x, y));
    x /= len;
    y /= len;
    const idle = Math.hypot(x, y) < 0.2;
    // Wer einen Pass erwartet und nichts drückt, läuft ihm von selbst entgegen.
    if (idle && hand.pass === b) ({ x, y } = this.steer(b, this.meet(b)));
    const slow = this.fire(b, hand, input, idle ? b.a : Math.atan2(y, x));
    if (b.lunge === 0) this.fly(b, x, y, slow);
  }

  /** Feuer: am Ball passen oder schießen, sonst rempeln. Liefert, wie schnell es dabei noch vorangeht. */
  private fire(b: Bee, hand: Hand, input: PlayerInput, a: number): number {
    const fresh = input.fire && !hand.fired;
    if (this.ball.holder === b) {
      if (fresh) hand.charge = 0;
      if (hand.charge < 0) return 1;
      if (input.fire && hand.charge < LIMIT) return ++hand.charge > TAP ? 0.6 : 1;
      if (hand.charge <= TAP) this.pass(b, a);
      else this.shoot(b, a, (hand.charge - TAP) / (FULL - TAP));
      hand.charge = -1;
      return 1;
    }
    hand.charge = -1;
    if (!fresh) return 1;
    const own = this.keeper(b.team);
    if (this.ball.holder === own) this.throwOut(own, Math.hypot(input.x, input.y) > 0.35 ? a : null);
    else {
      // Die Grätsche hilft beim Zielen, wenn Ball oder Gegner ungefähr vorn liegen.
      const foe = this.ball.holder && !this.ball.holder.keeper ? this.ball.holder : this.ball;
      const to = Math.atan2(foe.y - b.y, foe.x - b.x);
      b.a = dist(b, foe) < 48 && Math.abs(angleTo(a, to)) < 1.1 ? to : a;
      const stachel = this.effects.stachel[b.team] > 0;
      Object.assign(b, { lunge: stachel ? LUNGE + 5 : LUNGE, hit: false, vx: Math.cos(b.a) * LUNGE_SPEED, vy: Math.sin(b.a) * LUNGE_SPEED });
      this.o.sound("throw");
    }
    return 1;
  }

  /** Trifft die Grätsche jemanden, taumelt er und verliert den Ball. */
  private strike(b: Bee): void {
    if (this.tick % 2) this.fx.puff(b.x - b.vx * 2, b.y - b.vy * 2, "#ffffff", 2, 0, 0, 10);
    if (b.hit) return;
    const foe = this.bees.find((e) => e.team !== b.team && !e.keeper && e.stun === 0 && e.safe === 0 && dist(e, b) < 14);
    if (!foe) return;
    const sting = this.effects.stachel[b.team] > 0;
    b.hit = true;
    b.lunge = Math.min(b.lunge, 3);
    const a = Math.atan2(b.vy, b.vx);
    const push = sting ? 4 : 2.6;
    Object.assign(foe, { stun: sting ? STUN * 2 : STUN, lunge: 0, rest: 0, vx: Math.cos(a) * push, vy: Math.sin(a) * push });
    if (this.ball.holder === foe) {
      Object.assign(this.ball, { holder: null, last: b, hot: 0, vx: Math.cos(a) * 1.3, vy: Math.sin(a) * 1.3 });
    }
    this.fx.burst(foe.x, foe.y, sting ? ["#ff5a3c", "#ffe27a", "#ffffff"] : ["#ffe27a", "#ffffff"], sting ? 26 : 14, sting ? 2.6 : 1.9);
    this.o.sound("hit");
  }

  /** Bewegung mit Trägheit; x, y höchstens 1 lang. */
  private fly(b: Bee, x: number, y: number, factor: number): void {
    const down = b.stun > 0 || b.rest > 0;
    let speed = (b.keeper ? KEEPER_SPEED : SPEED) * factor;
    if (this.ball.holder === b && !b.keeper) speed *= 0.88;
    if (this.effects.nektar[b.team] > 0 && !b.keeper) speed *= 1.3;
    if (b.boost > 0) speed *= 1.35;
    if (this.sticky(b)) speed *= 0.5;
    const follow = down ? 0.07 : (this.place.grip ?? GRIP);
    b.vx += (x * speed - b.vx) * follow;
    b.vy += (y * speed - b.vy) * follow;
    if (!down && !b.keeper && Math.hypot(x, y) > 0.2) b.a += clamp(angleTo(b.a, Math.atan2(y, x)), -0.24, 0.24);
    this.shift(b);
  }

  private sticky(b: Bee): boolean {
    if (this.place.honey?.some((h) => dist(h, b) < HONEY_R)) return true;
    // Der Honigfleck liegt vor dem Tor des anderen Teams und klebt nur an dessen Füßen.
    return this.effects.honig[1 - b.team]! > 0 && dist(b, { x: b.team ? RIGHT - 14 : LEFT + 14, y: CY }) < 34;
  }

  private shift(b: Bee): void {
    const [dx, dy] = this.drift(b);
    b.x += b.vx + dx * 0.6;
    b.y += b.vy + dy * 0.6;
    for (const s of this.solids()) {
      const d = dist(b, s) || 1;
      if (d >= s.r + 6) continue;
      b.x = s.x + ((b.x - s.x) / d) * (s.r + 6);
      b.y = s.y + ((b.y - s.y) / d) * (s.r + 6);
    }
    b.x = clamp(b.x, LEFT + 6, RIGHT - 6);
    b.y = clamp(b.y, TOP + 6, BOTTOM - 6);
    if (b.keeper) return;
    this.place.blooms?.forEach((f, i) => {
      if (this.bloomRest[i]! > 0 || dist(f, b) > 10) return;
      this.bloomRest[i] = 260;
      b.boost = 80;
      this.fx.burst(f.x, f.y, ["#ffc83c", "#ffffff", "#ffb0c8"], 16, 1.8);
      this.o.sound("pick");
    });
  }

  private solids(): readonly Bump[] {
    const bumps = this.place.bumps ?? [];
    return this.mole && this.mole.age > 60 ? [...bumps, { x: this.mole.x, y: this.mole.y, r: 8 }] : bumps;
  }

  /** Was der Platz mit allem macht, das darauf unterwegs ist: Wind, Wasserstrahl, Ameisen, Plattenteller. */
  private drift(s: Spot): readonly [number, number] {
    const { ants, fans, jets, disc: plate } = this.place;
    const road = ants?.find((a) => Math.abs(s.x - a.x) < 9);
    if (road) return [0, road.dir * 0.75];
    const fan = this.windy() ? fans?.find((f) => Math.abs(s.x - f.x) < 20) : undefined;
    if (fan) return [0, fan.dir * 0.85];
    const [dx, dy] = [s.x - CX, s.y - CY];
    const d = Math.hypot(dx, dy);
    if (plate && d < DISC_R) return [-dy * 0.016, dx * 0.016];
    if (jets && d > 8 && d < JET) {
      const off = Math.abs(angleTo(this.jet(), Math.atan2(dy, dx)));
      if (Math.min(off, Math.PI - off) * d < 9) return [(dx / d) * 1.1, (dy / d) * 1.1];
    }
    return [0, 0];
  }

  private windy(): boolean {
    return this.tick % FAN_CYCLE < FAN_CYCLE * 0.6;
  }

  /** Winkel des einen Wasserstrahls, der andere zeigt genau entgegen. */
  private jet(): number {
    return this.tick * 0.014;
  }

  /** Hummeln drängeln einander weg, vom Tormann mit Ball hält man Abstand. */
  private jostle(): void {
    this.bees.forEach((a, i) => {
      for (const b of this.bees.slice(i + 1)) {
        const shy = a.team !== b.team && (this.ball.holder === a || this.ball.holder === b) && this.ball.holder?.keeper;
        const room = shy ? 26 : 11;
        const d = dist(a, b) || 1;
        if (d >= room) continue;
        const push = Math.min(1.5, (room - d) / 2);
        const [nx, ny] = [(b.x - a.x) / d || 0, (b.y - a.y) / d || (a === b ? 0 : 0.1)];
        for (const [e, s] of [[a, -1], [b, 1]] as const) {
          if (e.keeper) continue;
          e.x = clamp(e.x + nx * push * s, LEFT + 6, RIGHT - 6);
          e.y = clamp(e.y + ny * push * s, TOP + 6, BOTTOM - 6);
        }
      }
    });
  }

  /** Weg zum Ziel, um Hindernisse herum. */
  private steer(b: Bee, to: Spot): Spot {
    const [dx, dy] = [to.x - b.x, to.y - b.y];
    const d = Math.hypot(dx, dy);
    if (d < 2) return { x: 0, y: 0 };
    let a = Math.atan2(dy, dx);
    for (const s of this.solids()) {
      const near = dist(b, s);
      if (near > s.r + 26 || near > d + s.r) continue;
      const off = angleTo(Math.atan2(s.y - b.y, s.x - b.x), a);
      const wide = Math.asin(Math.min(1, (s.r + 9) / near));
      if (Math.abs(off) < wide) a += (off < 0 ? -1 : 1) * (wide - Math.abs(off));
    }
    const pull = Math.min(1, d / 9);
    return { x: Math.cos(a) * pull, y: Math.sin(a) * pull };
  }

  /** Wo b den freien Ball am frühesten erreicht. */
  private meet(b: Bee): Spot {
    const { ball } = this;
    const roll = this.place.roll ?? ROLL;
    let [x, y, vx, vy] = [ball.x, ball.y, ball.vx, ball.vy];
    for (let n = 0; n < 70 && Math.hypot(x - b.x, y - b.y) > n * SPEED + 6; n++) {
      x += vx;
      y += vy;
      if (y < TOP + 4 || y > BOTTOM - 4) vy *= -0.8;
      if (x < LEFT + 4 || x > RIGHT - 4) vx *= -0.8;
      vx *= roll;
      vy *= roll;
    }
    return { x: clamp(x, LEFT + 6, RIGHT - 6), y: clamp(y, TOP + 6, BOTTOM - 6) };
  }

  /** Wohin die Mitspieler ohne Ball laufen: vorn anbieten und absichern, oder decken. */
  private post(b: Bee): Spot {
    const { ball } = this;
    const { team } = b;
    const hand = this.hands[team];
    const dir = forward(team);
    const mates = this.squad(team).filter((m) => m !== hand.active);
    // Vorne bleibt, wer vorne ist, bis der andere deutlich weiter ist.
    const lead = mates.reduce((a, m) => (m.x * dir > a.x * dir ? m : a));
    if (!mates.includes(hand.front) || (lead.x - hand.front.x) * dir > 24) hand.front = lead;
    const front = hand.front === b;
    const up = ball.y > CY ? -1 : 1;
    const own = { x: team ? RIGHT : LEFT, y: CY };
    const ours = (ball.holder ?? ball.last)?.team === team;
    let at: Spot;
    if (ours && front) at = { x: ball.x + dir * 64, y: CY + up * 44 };
    else if (ours) at = { x: ball.x - dir * 14, y: clamp(ball.y + up * 58, TOP + 22, BOTTOM - 22) };
    else if (front) {
      // Den gefährlichsten Gegner ohne Ball decken, vom Tor aus gesehen davor.
      const foes = this.squad((1 - team) as PlayerIndex).filter((e) => e !== ball.holder);
      const foe = foes.reduce((a, e) => (dist(e, own) < dist(a, own) ? e : a));
      const d = dist(foe, own) || 1;
      at = { x: foe.x + ((own.x - foe.x) / d) * 15, y: foe.y + ((own.y - foe.y) / d) * 15 };
    } else at = { x: ball.x + (own.x - ball.x) * 0.45, y: ball.y + (own.y - ball.y) * 0.45 };
    // Nicht am Gegner kleben, wenn man angespielt werden will.
    if (ours) for (const e of this.squad((1 - team) as PlayerIndex)) {
      const d = dist(e, at);
      if (d < 30) at.y += (at.y >= e.y ? 1 : -1) * (30 - d);
    }
    return { x: clamp(at.x, LEFT + 26, RIGHT - 26), y: clamp(at.y, TOP + 14, BOTTOM - 14) };
  }

  private guard(b: Bee): void {
    const { ball } = this;
    const dir = forward(b.team);
    b.a = b.team ? Math.PI : 0;
    if (this.effects.schlaf[1 - b.team]! > 0 && ball.holder !== b) {
      if (this.tick % 34 === 0) this.fx.puff(b.x + dir * 4, b.y - 8, "#ffffff", 3, 0.2 * dir, -0.4, 36);
      return this.fly(b, 0, 0, 1);
    }
    if (ball.holder === b) {
      if (--this.keep <= 0) this.throwOut(b, null);
      return this.fly(b, 0, 0, 1);
    }
    const line = b.team ? RIGHT - 9 : LEFT + 9;
    const reach = this.goalHalf(b.team) - 5;
    const speed = Math.hypot(ball.vx, ball.vy);
    const coming = !ball.holder && ball.vx * dir < -1.2;
    // Er schaut nur ab und zu genau hin und verschätzt sich ein wenig.
    if (this.tick % 11 === 0) {
      const hitsAt = coming ? ball.y + (ball.vy * (line - ball.x)) / ball.vx : CY + (ball.y - CY) * 0.42;
      b.guess = clamp(hitsAt, CY - reach, CY + reach) + (this.o.random() - 0.5) * (coming ? 20 : 4);
    }
    const loose = !ball.holder && speed < 1.6 && !this.frog?.full && Math.abs(ball.x - line) < 36 && Math.abs(ball.y - CY) < 44;
    const nearest = loose && this.squad((1 - b.team) as PlayerIndex).every((e) => dist(e, ball) > dist(b, ball) - 4);
    const to = nearest ? ball : { x: line + dir * (ball.x * dir < CX * dir ? 5 : 0), y: b.guess };
    const [dx, dy] = [to.x - b.x, to.y - b.y];
    const d = Math.max(4, Math.hypot(dx, dy));
    this.fly(b, dx / d, dy / d, 1);
  }

  // ---------------------------------------------------------------- Ball

  private kick(b: Bee, a: number, speed: number, hot: number): void {
    const { ball } = this;
    Object.assign(ball, { holder: null, last: b, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, hot });
    b.deaf = 16;
    this.press = 0;
    this.fx.burst(ball.x, ball.y, ["#ffe27a", "#ffffff"], hot ? 12 : 5, hot ? 2 : 1.1);
    this.o.sound(hot ? "shoot" : "bounce");
  }

  /** Winkelbereich des gegnerischen Tores und Abstand dorthin. */
  private sight(b: Bee): { lo: number; hi: number; d: number } {
    const foe = (1 - b.team) as PlayerIndex;
    const gx = foe ? RIGHT : LEFT;
    const half = this.goalHalf(foe) - this.radius - 2;
    const dir = forward(b.team);
    const at = (y: number) => Math.atan2(y - this.ball.y, Math.max(6, Math.abs(gx - this.ball.x))) * dir;
    const mid = b.team ? Math.PI : 0;
    const [p, q] = [at(CY - half), at(CY + half)];
    return { lo: mid + Math.min(p, q), hi: mid + Math.max(p, q), d: dist(this.ball, { x: gx, y: CY }) };
  }

  /** Zielhilfe: Wer ungefähr aufs Tor schaut, trifft es auch; schräg gehalten geht es in die Ecke. */
  private aim(b: Bee, a: number): { a: number; off: number; d: number } {
    const { lo, hi, d } = this.sight(b);
    const mid = (lo + hi) / 2;
    const rel = angleTo(mid, a);
    const inside = clamp(rel, lo - mid, hi - mid);
    return { a: mid + inside, off: Math.abs(rel - inside), d };
  }

  shoot(b: Bee, a: number, power: number): void {
    const goal = this.aim(b, a);
    this.kick(b, goal.off < AIM_HELP ? goal.a : a, 3.7 + 1.9 * clamp(power, 0, 1), 60);
  }

  /** Mitspieler, dem ein Pass in diese Richtung gelten würde. */
  private receiver(b: Bee, a: number): Bee | null {
    let best: Bee | null = null;
    let least = Infinity;
    for (const m of this.squad(b.team)) {
      const off = Math.abs(angleTo(a, Math.atan2(m.y - b.y, m.x - b.x)));
      const cost = off * 60 + Math.abs(dist(m, b) - 70) * 0.3;
      if (m === b || m.stun > 0 || off > 1.05 || cost >= least) continue;
      least = cost;
      best = m;
    }
    return best;
  }

  private passTo(b: Bee, m: Bee): void {
    const d = dist(b, m);
    const pace = 1.7 + d * (1 - (this.place.roll ?? ROLL)) * 1.15;
    const lead = Math.min(22, d / 3);
    this.kick(b, Math.atan2(m.y + m.vy * lead - this.ball.y, m.x + m.vx * lead - this.ball.x), pace, 0);
    this.take(b.team, m);
    this.hands[b.team].pass = m;
  }

  pass(b: Bee, a: number): void {
    const mate = this.receiver(b, a);
    const goal = this.aim(b, a);
    const beside = mate ? Math.abs(angleTo(a, Math.atan2(mate.y - b.y, mate.x - b.x))) : Infinity;
    // Dicht vor dem Tor ist Antippen ein schneller Schuss.
    if (goal.d < 85 && goal.off < 0.3 && beside > goal.off + 0.2) this.kick(b, goal.a, 3.9, 40);
    else if (mate) this.passTo(b, mate);
    else this.kick(b, a, 3.2, 0);
  }

  /** Abwurf des Tormanns, in die gewünschte Richtung oder zum Freiesten. */
  private throwOut(b: Bee, a: number | null): void {
    const foes = this.squad((1 - b.team) as PlayerIndex);
    const free = (m: Bee) => Math.min(...foes.map((e) => dist(e, m)), this.lane(b, m, b.team) * 2) - Math.abs(dist(b, m) - 80) * 0.25 - m.stun;
    const mate = (a === null ? null : this.receiver(b, a)) ?? this.squad(b.team).reduce((x, m) => (free(m) > free(x) ? m : x));
    this.passTo(b, mate);
  }

  /** Kleinster Abstand der Gegner zur Strecke von p nach q. */
  private lane(p: Spot, q: Spot, team: PlayerIndex): number {
    const d2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1;
    return Math.min(...this.squad((1 - team) as PlayerIndex).map((e) => {
      const u = clamp(((e.x - p.x) * (q.x - p.x) + (e.y - p.y) * (q.y - p.y)) / d2, 0, 1);
      return Math.hypot(e.x - p.x - u * (q.x - p.x), e.y - p.y - u * (q.y - p.y));
    }));
  }

  private moveBall(): void {
    const { ball } = this;
    if (this.frog && this.frog.full > 0) {
      Object.assign(ball, { x: this.frog.x, y: this.frog.y, vx: 0, vy: 0 });
      return;
    }
    if (ball.hot > 0) ball.hot--;
    if (ball.holder) return this.carry(ball.holder);
    const speed = Math.hypot(ball.vx, ball.vy);
    const steps = Math.max(1, Math.ceil(speed / 2));
    const [dx, dy] = this.drift(ball);
    for (let n = 0; n < steps; n++) {
      ball.x += (ball.vx + dx) / steps;
      ball.y += (ball.vy + dy) / steps;
      if (this.bounce()) return;
      const b = this.bees.find((e) => this.touches(e));
      if (b) {
        this.receive(b);
        break;
      }
    }
    ball.spin += speed * 0.16;
    let roll = this.place.roll ?? ROLL;
    if (this.place.puddles?.some((p) => dist(p, ball) < PUDDLE_R)) {
      roll = 0.945;
      if (speed > 1 && this.tick % 3 === 0) this.fx.burst(ball.x, ball.y, ["#a8d4f0", "#ffffff"], 4, 1.5, 0.05);
    }
    if (this.place.honey?.some((p) => dist(p, ball) < HONEY_R)) roll = 0.93;
    ball.vx *= roll;
    ball.vy *= roll;
    if (speed > 3.4) this.fx.puff(ball.x, ball.y, ball.last ? LIGHT[ball.last.team] : "#ffffff", 3, 0, 0, 10);
  }

  /** Kommt der Ball lange nicht vom Fleck, egal warum, holt ihn der Frosch. */
  private watch(): void {
    const { ball } = this;
    if (dist(ball, this.seen) > 14 || this.frog?.full) {
      this.seen = { x: ball.x, y: ball.y };
      this.still = 0;
    } else if (++this.still === 200) this.callFrog({ x: clamp(ball.x + (ball.x < CX ? 14 : -14), LEFT + 14, RIGHT - 14), y: clamp(ball.y, TOP + 14, BOTTOM - 14) });
  }

  private touches(b: Bee): boolean {
    const { ball } = this;
    if (b.stun > 0 || b.deaf > 0 || b.rest > 0) return false;
    if (b.keeper && this.effects.schlaf[1 - b.team]! > 0) return false;
    if (ball.hot > 0 && !b.keeper && ball.last?.team === b.team) return false;
    return dist(b, ball) < this.radius + (b.keeper ? 8 : 6);
  }

  private receive(b: Bee): void {
    const { ball } = this;
    const speed = Math.hypot(ball.vx, ball.vy);
    const giant = this.radius > BALL_R;
    const block = b.keeper ? speed > CATCH || giant : speed > TRAP && ball.last?.team !== b.team;
    if (block) {
      // Abgewehrt: Der Ball springt ins Feld zurück.
      const dir = b.keeper ? forward(b.team) : -Math.sign(ball.vx) || 1;
      ball.vx = dir * Math.max(1.4, Math.abs(ball.vx) * 0.45);
      ball.vy = ball.vy * 0.4 + (Math.sign(ball.y - b.y) || 1) * (b.keeper ? 1.9 : 1);
      Object.assign(ball, { last: b, hot: 0 });
      b.deaf = 12;
      this.fx.burst(ball.x, ball.y, ["#ffffff", LIGHT[b.team]], 14, 2);
      this.o.sound("hit");
      return;
    }
    Object.assign(ball, { holder: b, last: b, hot: 0 });
    this.press = 0;
    if (b.keeper) this.keep = HOLD;
    this.o.sound(b.keeper ? "clang" : "tick");
  }

  /** Der Ball klebt leicht vor den Füßen. */
  private carry(b: Bee): void {
    const { ball } = this;
    const r = this.radius;
    const [px, py] = [ball.x, ball.y];
    ball.x += (b.x + Math.cos(b.a) * (7 + r) - ball.x) * 0.4;
    ball.y += (b.y + Math.sin(b.a) * (7 + r) - ball.y) * 0.4;
    ball.vx = b.vx;
    ball.vy = b.vy;
    ball.y = clamp(ball.y, TOP + r, BOTTOM - r);
    const foe = (1 - b.team) as PlayerIndex;
    const open = !b.keeper && Math.abs(ball.y - CY) < this.goalHalf(foe) - r + 1;
    // Ins eigene Tor trägt ihn niemand.
    if (!(open && foe === 0)) ball.x = Math.max(ball.x, LEFT + r);
    if (!(open && foe === 1)) ball.x = Math.min(ball.x, RIGHT - r);
    ball.spin += Math.hypot(ball.x - px, ball.y - py) * 0.16;
    if (open && (foe ? ball.x > RIGHT + 1 : ball.x < LEFT - 1)) return this.goal(foe);
    if (b.keeper) return;
    // Wer lange bedrängt wird, dem springt der Ball weg.
    const rival = this.squad(foe).find((e) => e.stun === 0 && e.rest === 0 && dist(e, ball) < r + 7);
    this.press = rival ? this.press + 1 : Math.max(0, this.press - 1);
    if (!rival || this.press < 26) return;
    const a = Math.atan2(rival.y - b.y, rival.x - b.x);
    Object.assign(ball, { holder: null, last: rival, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 1.4 });
    b.deaf = 26;
    this.press = 0;
    this.o.sound("plop");
  }

  /** Bande, Pfosten und Hindernisse; true bei einem Tor. */
  private bounce(): boolean {
    const { ball } = this;
    const r = this.radius;
    let hard = 0;
    if (ball.y < TOP + r || ball.y > BOTTOM - r) {
      const inward = ball.y < CY ? 1 : -1;
      ball.y = clamp(ball.y, TOP + r, BOTTOM - r);
      hard = Math.abs(ball.vy);
      ball.vy = Math.abs(ball.vy) * 0.85 * inward;
    }
    const side: PlayerIndex = ball.x < CX ? 0 : 1;
    const depth = side ? ball.x - (RIGHT - r) : LEFT + r - ball.x;
    if (depth > 0) {
      const off = Math.abs(ball.y - CY) - this.goalHalf(side);
      if (off < -r + 1) {
        if (depth <= r + 1) return false;
        this.goal(side);
        return true;
      }
      const inward = side ? -1 : 1;
      hard = Math.max(hard, Math.abs(ball.vx));
      ball.x -= depth * -inward;
      ball.vx = Math.abs(ball.vx) * 0.85 * inward;
      if (off < r && hard > 1) {
        // Pfosten!
        ball.vy += Math.sign(ball.y - CY) * 0.6;
        this.fx.burst(ball.x, ball.y, ["#ffffff", "#ffe27a"], 12, 2);
        this.o.sound("clang");
        hard = 0;
      }
    }
    for (const s of this.solids()) {
      const d = dist(ball, s) || 1;
      if (d >= s.r + r) continue;
      const [nx, ny] = [(ball.x - s.x) / d || 1, (ball.y - s.y) / d];
      ball.x = s.x + nx * (s.r + r);
      ball.y = s.y + ny * (s.r + r);
      const into = ball.vx * nx + ball.vy * ny;
      if (into >= 0) continue;
      // Prallkörper geben Schwung dazu, aber nicht beliebig viel.
      const back = Math.min(4.4, Math.max(1.6, -into * 1.1));
      ball.vx += (back - into) * nx;
      ball.vy += (back - into) * ny;
      this.fx.burst(ball.x, ball.y, ["#ffe27a", "#ffffff"], 9, 1.7);
      this.o.sound("bounce");
    }
    if (hard > 0.8) {
      this.fx.burst(ball.x, ball.y, [this.place.colors[4], "#ffffff"], 6, 1.2);
      this.o.sound("tick");
    }
    return false;
  }

  // ---------------------------------------------------------------- Extras und Ereignisse

  /** Freie Stelle abseits von allem, was schon liegt. */
  private clearing(room: number): Spot {
    let s = { x: CX, y: CY };
    for (let n = 0; n < 14; n++) {
      s = { x: CX + (this.o.random() - 0.5) * 130, y: CY + (this.o.random() - 0.5) * 140 };
      if ([...this.bees, this.ball, ...this.solids()].every((e) => dist(e, s) > room)) break;
    }
    return s;
  }

  private updateExtra(): void {
    this.bloomRest = this.bloomRest.map((n) => Math.max(0, n - 1));
    const { extra } = this;
    if (!extra) {
      if (--this.extraIn > 0) return;
      this.extra = { ...this.clearing(26), kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, age: 0 };
      this.o.sound("plop");
      return;
    }
    const b = this.bees.find((e) => !e.keeper && e.stun === 0 && dist(e, extra) < 14);
    if (b) this.grant(extra.kind, b.team, extra);
    else if (++extra.age < 720) return;
    this.extra = null;
    this.extraIn = 320 + this.o.random() * 260;
  }

  grant(kind: Extra, team: PlayerIndex, at: Spot = { x: CX, y: CY }): void {
    if (kind === "riese") this.effects.riese = [LASTS.riese, LASTS.riese];
    else this.effects[kind][team] = LASTS[kind];
    this.fx.burst(at.x, at.y, ["#ffe27a", "#ffffff", LIGHT[team]], 22, 2);
    this.o.sound("power");
  }

  private callFrog(at: Spot): void {
    this.frog = { ...at, age: 0, full: 0 };
    this.o.sound("croak");
  }

  private updateEvents(): void {
    const { frog, mole, ball } = this;
    if (mole && ++mole.age === 60) this.o.sound("plop");
    if (mole && mole.age < 60 && mole.age % 6 === 0) this.fx.burst(mole.x, mole.y, ["#7a5030", "#9a6a40"], 3, 1.2, 0.06);
    if (mole && mole.age > MOLE_TIME) this.mole = null;
    if (!frog && !mole && --this.eventIn <= 0) {
      if (this.frogNext) this.callFrog(this.clearing(34));
      else this.mole = { ...this.clearing(34), age: 0 };
      this.frogNext = !this.frogNext;
      this.eventIn = 800 + this.o.random() * 500;
    }
    if (!frog) return;
    frog.age++;
    if (frog.full > 0) {
      if (--frog.full > 0) return;
      // Ausgespuckt wird irgendwohin, nur nicht geradewegs auf ein Tor.
      const a = (this.o.random() < 0.5 ? 1 : -1) * (Math.PI / 2) + (this.o.random() - 0.5) * 1.6;
      Object.assign(ball, { x: frog.x, y: frog.y, vx: Math.cos(a) * 3.6, vy: Math.sin(a) * 3.6, last: null, hot: 0 });
      this.fx.burst(frog.x, frog.y, ["#a8e070", "#ffffff"], 20, 2.2, 0.05);
      this.o.sound("splat");
      this.frog = null;
      return;
    }
    if (frog.age > FROG_WAIT) this.frog = null;
    else if (frog.age > 45 && dist(frog, ball) < FROG_REACH && !ball.holder?.keeper) {
      ball.holder = null;
      ball.hot = 0;
      frog.full = FROG_FULL;
      this.fx.burst(ball.x, ball.y, ["#ff7a9a", "#ffffff"], 12, 1.6);
      this.o.sound("croak");
    }
  }

  // ---------------------------------------------------------------- Computer

  bot(player: PlayerIndex): PlayerInput {
    const level = BOTS[this.o.skill];
    // Gegen einen Menschen lässt er nach, wenn er führt; auf Schwer nie.
    const mild = this.o.players === 1 && this.o.skill < 2;
    const ease = mild ? clamp(this.score[player] - this.score[1 - player]!, 0, 3) : 0;
    const top = level.speed * (1 - ease * 0.12);
    const mind = this.brain[player]!;
    const me = this.hands[player].active;
    const { ball } = this;
    const { random } = this.o;
    const go = (to: Spot, pace = 1, fire = false): PlayerInput => {
      const w = this.steer(me, to);
      // Auf Eis rechtzeitig gegenlenken.
      const lag = this.place.grip ? 0.45 : 0;
      return { x: clamp(w.x - me.vx * lag, -1, 1) * pace * top, y: clamp(w.y - me.vy * lag, -1, 1) * pace * top, fire, analog: true };
    };
    if (this.ready > 0 || this.cheer > 0 || this.pause > 0) {
      mind.press = mind.think = 0;
      return go(me);
    }
    mind.think--;
    const foe = (1 - player) as PlayerIndex;
    const dir = forward(player);
    if (ball.holder === me) {
      // Feuer halten bis zum Loslassen
      if (mind.press > 0) return { x: mind.x, y: mind.y, fire: --mind.press > 0, analog: true };
      const gx = foe ? RIGHT : LEFT;
      const d = dist(me, { x: gx, y: CY });
      const rivals = this.squad(foe).filter((e) => e.stun === 0);
      const close = rivals.some((e) => dist(e, me) < 30 && (e.x - me.x) * dir > -12);
      const point = (to: Spot, ticks: number): PlayerInput => {
        const len = dist(ball, to) || 1;
        Object.assign(mind, { x: (to.x - ball.x) / len, y: (to.y - ball.y) / len, press: ticks });
        return { x: mind.x, y: mind.y, fire: true, analog: true };
      };
      if (mind.think <= 0) {
        mind.think = level.think + ease * 20;
        mind.weave = (random() - 0.5) * 60;
        const half = this.goalHalf(foe) - 6;
        const up = this.keeper(foe).y > CY ? -1 : 1;
        const corner = { x: gx, y: CY + (random() < 0.8 ? up : -up) * half + (random() - 0.5) * (level.error + ease * 8) * 2 };
        const clear = this.lane(ball, corner, player) > 9;
        if (d < 62 || (d < 130 && clear && random() < (mild ? 0.15 + this.o.skill * 0.15 : 0.55))) return point(corner, TAP + 2 + (close ? 6 : level.charge));
        const mates = this.squad(player).filter((m) => m !== me && m.stun === 0 && this.lane(ball, m, player) > 13 && rivals.every((e) => dist(e, m) > 20));
        const mate = mates.sort((a, b) => (b.x - a.x) * dir)[0];
        if (mate && random() < (close ? level.pass + 0.35 : (mate.x - me.x) * dir > 25 ? level.pass * 0.5 : 0)) return point(mate, 3);
      }
      // Dribbeln: aufs Tor zu und um Gegner herum
      let y = CY + mind.weave;
      for (const e of rivals) if ((e.x - me.x) * dir > -6 && dist(e, me) < 46) y = me.y + (me.y >= e.y ? 40 : -40);
      if (y < TOP + 14 || y > BOTTOM - 14) y = CY;
      return go({ x: me.x + dir * 40, y });
    }
    mind.press = 0;
    const { holder } = ball;
    if (holder?.team === player) return go(this.post(me));
    if (this.frog && this.frog.full > 0) {
      const own = player ? RIGHT : LEFT;
      return go({ x: this.frog.x + Math.sign(own - this.frog.x) * 26, y: this.frog.y });
    }
    if (holder?.keeper) return go({ x: CX + dir * 28, y: CY + (me.y > CY ? 26 : -26) });
    if (holder) {
      const own = { x: player ? RIGHT : LEFT, y: CY };
      if (mind.think <= 0) {
        mind.think = level.think + ease * 20;
        mind.miss = (random() - 0.5) * level.error;
      }
      const d = dist(me, holder);
      const lead = Math.min(16, d / 3);
      const pull = d > 34 ? 16 / (dist(holder, own) || 1) : 0;
      const at = { x: ball.x + holder.vx * lead + (own.x - ball.x) * pull, y: ball.y + holder.vy * lead + (own.y - ball.y) * pull + mind.miss };
      const ready = d < 34 && holder.safe === 0 && me.rest === 0 && !this.hands[player].fired;
      return go(at, 1, ready && random() < level.tackle);
    }
    // Ein Extra in der Nähe nimmt er mit, wenn der Ball nicht drängt.
    const to = this.meet(me);
    if (this.extra && dist(me, this.extra) < 34 && dist(me, to) > 60) return go(this.extra);
    return go(to);
  }

  // ---------------------------------------------------------------- Bild

  /** Rasen, Linien und Bande bleiben gleich, bis der Platz wechselt. */
  private paintGround(g: CanvasRenderingContext2D): void {
    const { look, colors: [a, b, c, rim, light], honey, puddles, ants, fans, disc: plate, jets } = this.place;
    const alpha = (v: number, paint: () => void) => {
      g.globalAlpha = v;
      paint();
      g.globalAlpha = 1;
    };
    // Gleichmäßig verstreute Stellen im Feld
    const scatter = (n: number, put: (x: number, y: number, i: number) => void) => {
      for (let i = 1; i <= n; i++) put(LEFT + ((i * 0.618034) % 1) * (RIGHT - LEFT), TOP + ((i * 0.7548777) % 1) * (BOTTOM - TOP), i);
    };
    rect(g, a, 0, 0, W, H);
    if (look === "wabe") {
      for (let row = -1; row < 24; row++) for (let col = -1; col < 21; col++) {
        const [x, y] = [col * 16 + (row % 2 ? 8 : 0), row * 11];
        rect(g, c, x - 8, y - 5, 16, 11);
        rect(g, (row * 7 + col * 5) % 6 ? a : b, x - 7, y - 4, 14, 9);
        rect(g, (row * 7 + col * 5) % 6 ? a : b, x - 4, y - 6, 8, 13);
        rect(g, "#f6cc6c", x - 5, y - 4, 5, 1);
      }
    } else if (look === "decke") {
      for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) {
        const [p, q] = [(x / 16) % 2, (y / 16) % 2];
        if (p || q) rect(g, p && q ? c : b, x, y, 16, 16);
        alpha(0.14, () => {
          for (let k = 2; k < 16; k += 4) rect(g, "#ffffff", x, y + k, 16, 1);
        });
      }
    } else if (look === "eis") {
      scatter(26, (x, y, i) => {
        for (let k = 0; k < 14; k++) rect(g, i % 3 ? c : "#b4d2de", x + k * 2, y - k * (i % 2 ? 1 : 0.4), 2, 1);
      });
    } else if (look === "glas") {
      for (let y = TOP; y < BOTTOM; y += 28) for (let x = LEFT - 12; x < RIGHT; x += 28) {
        rect(g, ((x + y) / 28) % 2 < 1 ? a : b, x, y, 28, 28);
        rect(g, c, x, y, 28, 1);
        rect(g, c, x, y, 1, 28);
      }
    } else {
      // Mähstreifen
      for (let x = LEFT; x < RIGHT; x += 34) rect(g, b, x, 0, 17, H);
      scatter(420, (x, y, i) => rect(g, i % 3 ? c : a, x, y, 1, 2 + (i % 2)));
    }
    if (look === "beet") scatter(46, (x, y, i) => {
      rect(g, ["#ffffff", "#ffd0dc", "#fff0a0"][i % 3]!, x - 1, y - 1, 3, 3);
      rect(g, "#ffc83c", x, y, 1, 1);
    });
    if (look === "kuerbis") scatter(34, (x, y, i) => {
      rect(g, "#5c8a3c", x, y, 5, 3);
      rect(g, "#74a84c", x + 1, y - 1, 3, 2);
      for (let k = 0; k < 7; k++) rect(g, "#6a8c44", x - k * 2, y + 2 + Math.sin(k + i) * 2, 2, 1);
    });
    if (look === "nacht") scatter(24, (x, y, i) => rect(g, i % 2 ? "#9cc4b4" : "#c4a0d8", x, y, 2, 2));
    if (look === "party") scatter(110, (x, y, i) => rect(g, ["#ffe27a", "#ff8ab0", "#8ce0d0", "#ffffff"][i % 4]!, x, y, i % 3 ? 2 : 3, i % 2 ? 1 : 2));
    if (look === "regen" || look === "dusche") scatter(40, (x, y) => rect(g, "#b4dcc8", x, y, 2, 1));

    for (const road of ants ?? []) {
      alpha(0.35, () => rect(g, "#8a5a3a", road.x - 9, TOP, 18, BOTTOM - TOP));
      // Pfeile in Laufrichtung am Rand der Straße
      for (let y = TOP + 14; y < BOTTOM; y += 28) for (let k = -3; k <= 3; k++) alpha(0.7, () => rect(g, "#fff8e8", road.x + k - 0.5, y - Math.abs(k) * road.dir, 1, 3));
    }
    for (const fan of fans ?? []) alpha(0.2, () => rect(g, "#ffffff", fan.x - 20, TOP, 40, BOTTOM - TOP));
    for (const p of puddles ?? []) {
      disc(g, "#3f6e58", p.x, p.y, PUDDLE_R + 1, 17);
      disc(g, "#5c94b8", p.x, p.y, PUDDLE_R - 1, 15);
      disc(g, "#7cb4d0", p.x - 3, p.y - 3, 13, 8);
      rect(g, "#dcf0fa", p.x - 11, p.y - 7, 8, 2);
    }
    for (const h of honey ?? []) {
      disc(g, "#a8601c", h.x, h.y + 1, HONEY_R + 1, 18);
      disc(g, "#e88c1c", h.x, h.y, HONEY_R - 1, 16);
      disc(g, "#f8a82c", h.x - 1, h.y - 2, 14, 11);
      rect(g, "#fff0b0", h.x - 10, h.y - 9, 8, 2);
      rect(g, "#fff0b0", h.x - 12, h.y - 6, 3, 4);
    }

    // Linien
    const line = "#fffdf0";
    alpha(look === "decke" || look === "eis" ? 0.9 : 0.7, () => {
      const ink = look === "decke" ? "#8a3a30" : look === "eis" ? "#e0708c" : line;
      rect(g, ink, CX - 1, TOP, 2, BOTTOM - TOP);
      for (let k = 0; k < 160; k++) rect(g, ink, CX + Math.cos(k / 25.46) * 30 - 1, CY + Math.sin(k / 25.46) * 30 - 1, 2, 2);
      for (const x of [LEFT, RIGHT - 34]) {
        rect(g, ink, x, CY - 44, 34, 2);
        rect(g, ink, x, CY + 42, 34, 2);
        rect(g, ink, x === LEFT ? x + 32 : x, CY - 44, 2, 88);
      }
    });
    if (plate) {
      alpha(0.3, () => disc(g, "#1b0a16", CX + 3, CY + 4, DISC_R + 1));
      disc(g, "#1f1828", CX, CY, DISC_R);
      for (let r = DISC_R - 4; r > 20; r -= 5) {
        disc(g, "#3c3248", CX, CY, r);
        disc(g, "#28203a", CX, CY, r - 1.2);
      }
    }
    if (jets) disc(g, "#3f8a50", CX, CY, 9);

    // Bande mit Pfosten; dahinter sitzt das Publikum.
    rect(g, rim, 0, 0, W, TOP - 4);
    rect(g, rim, 0, BOTTOM + 4, W, H - BOTTOM);
    rect(g, rim, 0, 0, LEFT - 4, H);
    rect(g, rim, RIGHT + 4, 0, LEFT, H);
    alpha(0.25, () => {
      rect(g, "#1b0a16", 0, 0, W, 6);
      rect(g, "#1b0a16", LEFT, TOP, RIGHT - LEFT, 3);
      rect(g, "#1b0a16", LEFT, TOP, 2, BOTTOM - TOP);
    });
    for (const [x, y, w, h] of [[LEFT - 5, TOP - 5, RIGHT - LEFT + 10, 5], [LEFT - 5, BOTTOM, RIGHT - LEFT + 10, 5], [LEFT - 5, TOP, 5, BOTTOM - TOP], [RIGHT, TOP, 5, BOTTOM - TOP]] as const) {
      rect(g, light, x, y, w, h);
      rect(g, "#ffffff", x, y, w > h ? w : 1, w > h ? 1 : h);
      alpha(0.3, () => rect(g, "#1b0a16", x + (w > h ? 0 : 4), y + (w > h ? 4 : 0), w > h ? w : 1, w > h ? 1 : h));
    }
    for (let x = LEFT + 12; x < RIGHT; x += 28) for (const y of [TOP - 5, BOTTOM]) rect(g, rim, x, y + 1, 2, 3);
  }

  private drawGoal(g: CanvasRenderingContext2D, side: PlayerIndex): void {
    const half = this.goalHalf(side);
    const out = side ? 1 : -1;
    const x = side ? RIGHT : LEFT - NET - 1;
    const top = CY - half;
    rect(g, "#2c2434", x, top, NET + 1, half * 2);
    rect(g, side ? "#26386c" : "#6c2a26", x + 1, top + 1, NET - 1, half * 2 - 2);
    // Netz, nach einem Tor zappelt es.
    const wob = this.bulge > 0 && this.scorer !== side ? Math.sin(this.bulge / 2) * (this.bulge / 12) : 0;
    for (let k = 0; k <= NET; k += 4) for (let y = top + 1; y < CY + half - 1; y += 2) rect(g, "#d8dce8", (side ? RIGHT + k : LEFT - k - 1) + out * Math.cos((y - CY) / half) * wob, y, 1, 2);
    for (let y = top + 3; y < CY + half; y += 5) rect(g, "#aeb4c8", x, y + (wob > 1 ? 1 : 0), NET + 1, 1);
    rect(g, "#ffffff", side ? RIGHT : LEFT - 1, top, 1, half * 2);
    for (const y of [top - 4, CY + half - 1]) {
      rect(g, "#1f1420", x - 1, y - 1, NET + 4, 6);
      rect(g, "#ffffff", x, y, NET + 2, 4);
      for (let k = side ? 1 : 0; k < 4; k += 2) rect(g, TEAM[side]!, x + k * 5, y, 5, 4);
    }
    // Honigfleck vor dem Tor
    const goo = this.effects.honig[1 - side]!;
    if (goo > 0) {
      const f = Math.min(1, goo / 40);
      const cx = side ? RIGHT - 14 : LEFT + 14;
      g.globalAlpha = 0.85;
      disc(g, "#b8701c", cx, CY, 15 * f, 33 * f);
      disc(g, "#f0a020", cx, CY - 1, 13 * f, 31 * f);
      g.globalAlpha = 1;
      for (let k = 0; k < 4; k++) rect(g, "#fff0b0", cx - 6 + ((k * 7) % 9), CY - 22 * f + k * 13 * f, 3, 2);
    }
  }

  private drawPlace(g: CanvasRenderingContext2D): void {
    const { blooms, puddles, ants, fans, jets, disc: plate, honey } = this.place;
    const { tick } = this;
    if (plate) {
      const a = this.ready > 0 || this.cheer > 0 ? 0 : tick * 0.016;
      for (let k = 0; k < 2; k++) for (let r = 20; r < DISC_R - 3; r += 2) rect(g, "#6c6080", CX + Math.cos(a + k * Math.PI + r * 0.003) * r - 1, CY + Math.sin(a + k * Math.PI + r * 0.003) * r - 1, 2, 2);
      disc(g, "#f0708c", CX, CY, 17);
      disc(g, "#ffd0a0", CX, CY, 12);
      for (let k = 0; k < 3; k++) rect(g, "#8a2c50", CX + Math.cos(a + k * 2.1) * 8 - 2, CY + Math.sin(a + k * 2.1) * 8 - 2, 4, 4);
      disc(g, "#1f1828", CX, CY, 2);
    }
    blooms?.forEach((f, i) => {
      const fresh = this.bloomRest[i] === 0;
      if (fresh && tick % 40 < 20) disc(g, "#fff6c0", f.x, f.y, 8.5);
      g.globalAlpha = fresh ? 1 : 0.45;
      BLOOMS[i % BLOOMS.length]!.draw(g, f.x, f.y);
      g.globalAlpha = 1;
    });
    for (const [i, p] of (puddles ?? []).entries()) {
      const r = (tick / 4 + i * 5) % 16;
      for (let k = 0; k < 16; k++) rect(g, "#b8dcee", p.x + Math.cos(k * 0.393) * r - 0.5, p.y + 1 + Math.sin(k * 0.393) * r * 0.7, 1, 1);
    }
    for (const [i, p] of (honey ?? []).entries()) {
      const age = (tick / 2 + i * 21) % 70;
      if (age < 50) disc(g, "#ffd870", p.x + 5, p.y + 3, 1 + age / 20);
    }
    for (const road of ants ?? []) for (let k = 0; k < 9; k++) {
      const span = BOTTOM - TOP - 8;
      const run = (k * (span / 9) + tick * 0.75) % span;
      const y = road.dir > 0 ? TOP + 4 + run : BOTTOM - 4 - run;
      const x = road.x + (k % 2 ? 4 : -4);
      const leg = Math.floor(tick / 5 + k) % 2;
      for (const d of [-2, 0, 2]) rect(g, "#5a2c20", x - 4 + (leg ^ (d ? 1 : 0)), y + d, 8, 1);
      const head = road.dir * 4;
      rect(g, "#2a1420", x - 2, y - head - 2, 4, 4);
      rect(g, "#7a3420", x - 1, y - 1, 2, 3);
      rect(g, "#2a1420", x - 2, y + head - 1.5, 4, 3);
      if (k % 3 === 0) {
        rect(g, "#fff3c4", x - 3, y - 2, 7, 5);
        rect(g, "#e8b060", x - 3, y + 2, 7, 2);
      }
    }
    for (const fan of fans ?? []) {
      const y = fan.dir > 0 ? TOP - 9 : BOTTOM + 9;
      const on = this.windy();
      disc(g, "#2a3c40", fan.x, y, 16, 8);
      disc(g, "#d8e4e4", fan.x, y, 14, 6);
      for (let k = 0; k < 3; k++) rect(g, "#6a8c90", fan.x + Math.cos((on ? tick / 2 : 0) + k * 2.1) * 9 - 4, y - 2, 8, 4);
      rect(g, "#d4622c", fan.x - 2, y - 2, 4, 4);
      if (on) for (let k = 0; k < 14; k++) {
        const run = (k * 47 + tick * 3.2) % (BOTTOM - TOP - 14);
        rect(g, "#ffffff", fan.x - 18 + ((k * 13) % 36), fan.dir > 0 ? TOP + run : BOTTOM - run - 12, 1, 12);
      }
    }
    if (jets) {
      if (this.ready === 0) for (const turn of [0, Math.PI]) for (let r = 8; r < JET; r += 3) {
        const a = this.jet() + turn - r * 0.0015;
        const w = 2 + r / 18;
        const q = r + (tick % 3);
        g.globalAlpha = 0.75 - r / 200;
        rect(g, r % 2 ? "#ffffff" : "#a8e0f8", CX + Math.cos(a) * q - w / 2 + ((r * 7) % 5) - 2, CY + Math.sin(a) * q - w / 2 + ((r * 5) % 5) - 2, w, w);
      }
      g.globalAlpha = 1;
      disc(g, "#2a3c40", CX, CY, 5);
      disc(g, "#ffb040", CX, CY, 3.5);
    }
  }

  private drawBumps(g: CanvasRenderingContext2D): void {
    for (const s of this.place.bumps ?? []) {
      g.globalAlpha = 0.3;
      disc(g, "#1b0a16", s.x + 3, s.y + 4, s.r + 1);
      g.globalAlpha = 1;
      if (this.place.look === "nacht") MUSHROOM.draw(g, s.x, s.y);
      else PUMPKIN.draw(g, s.x, s.y - 1);
    }
    if (!this.mole) return;
    const { x, y, age } = this.mole;
    const up = Math.min(1, age / 60);
    disc(g, "#5c3a22", x, y + 2, 11 * up, 9 * up);
    disc(g, "#8a5c38", x, y, 9 * up, 7 * up);
    if (up === 1) MOLE.draw(g, x, y - 4 + (Math.floor(this.tick / 25) % 2));
  }

  private drawCrowd(g: CanvasRenderingContext2D): void {
    for (let i = 0; i < 48; i++) {
      const low = i >= 24;
      const x = 10 + (i % 24) * 13 + ((i * 5) % 4);
      if (this.place.fans?.some((f) => Math.abs(f.x - x) < 20 && f.dir > 0 !== low)) continue;
      // Links sitzen die Roten, rechts die Blauen.
      const fan = x < CX ? 0 : 1;
      const wild = this.cheer > 0 && this.scorer === fan;
      const jump = wild ? Math.abs(Math.sin(this.tick / 5 + i)) * 5 : Math.sin(this.tick / 22 + i * 1.7) > 0.85 ? 1 : 0;
      const y = (low ? H - 7 : 15) - jump;
      CROWD[(i * 7 + (i >> 2)) % CROWD.length]!.draw(g, x, y);
      if (i % 3 === 0) {
        const wave = Math.floor(this.tick / (wild ? 5 : 20) + i) % 2;
        rect(g, "#fffdf0", x + 5, y - 8, 1, 9);
        rect(g, TEAM[fan], x + 6, y - 8 + wave, 5, 3);
        rect(g, LIGHT[fan], x + 6, y - 7 + wave, 3, 1);
      }
    }
  }

  private drawBee(g: CanvasRenderingContext2D, b: Bee): void {
    const { tick } = this;
    const steps = Math.round((b.a / (2 * Math.PI)) * 32);
    const lift = b.rest > 0 || b.stun > 0 ? 0 : 2 + Math.sin(tick / 6 + b.y) * 0.8;
    g.globalAlpha = 0.3;
    disc(g, "#1b0a16", b.x + 2, b.y + 4 + lift, 7, 5);
    g.globalAlpha = 1;
    const hand = this.hands[b.team];
    const mine = hand.active === b && this.cheer === 0;
    if (mine) {
      // Ring unter der gesteuerten Hummel
      for (let k = 0; k < 20; k++) {
        const a = k * 0.314 + tick / 30;
        rect(g, k % 4 < 2 ? "#ffffff" : TEAM[b.team], b.x + Math.cos(a) * 11 - 1, b.y + Math.sin(a) * 11 - 1, 2, 2);
      }
    }
    if (b.boost > 0 || (this.effects.nektar[b.team] > 0 && !b.keeper)) for (let k = 2; k < 5; k++) rect(g, k % 2 ? "#ffe27a" : "#ffb020", b.x - b.vx * k * 3 - 1, b.y - b.vy * k * 3 - 1, 3, 3);
    const asleep = b.keeper && this.effects.schlaf[1 - b.team]! > 0;
    const wing = asleep || b.rest > 0 || b.stun > 0 ? 1 : Math.floor(tick / 2) % 2;
    (b.keeper ? KEEPERS : BEES)[b.team]![wing]!.draw(g, b.x, b.y - lift, { steps });
    if (this.effects.stachel[b.team] > 0 && !b.keeper) for (let k = 0; k < 5; k++) rect(g, k > 2 ? "#ffffff" : "#ff5a3c", b.x - Math.cos(b.a) * (7 + k) - 1, b.y - lift - Math.sin(b.a) * (7 + k) - 1, k > 2 ? 1 : 2, k > 2 ? 1 : 2);
    if (b.stun > 0) for (let k = 0; k < 3; k++) {
      const a = tick / 6 + k * 2.1;
      rect(g, "#ffe27a", b.x + Math.cos(a) * 9 - 1, b.y - 7 + Math.sin(a) * 3, 3, 1);
      rect(g, "#ffe27a", b.x + Math.cos(a) * 9, b.y - 8 + Math.sin(a) * 3, 1, 3);
    }
    if (asleep) for (let k = 0; k < 2; k++) {
      const up = (tick / 3 + k * 14) % 28;
      const x = b.x + (b.team ? -10 : 5) + k * 3;
      const y = b.y - 8 - up;
      rect(g, "#ffffff", x, y, 5, 1);
      rect(g, "#ffffff", x + 3, y + 1, 1, 1);
      rect(g, "#ffffff", x + 2, y + 2, 1, 1);
      rect(g, "#ffffff", x + 1, y + 3, 1, 1);
      rect(g, "#ffffff", x, y + 4, 5, 1);
    }
  }

  /** Was die gesteuerte Hummel vorhat: Pfeil, Ladebalken, Zielpunkte aufs Tor, Ring um den Passempfänger. */
  private drawPlan(g: CanvasRenderingContext2D, team: PlayerIndex): void {
    const hand = this.hands[team];
    const b = hand.active;
    const y = Math.max(8, b.y - 19 + (this.tick % 40 < 20 ? 0 : 1));
    for (let k = 0; k < 5; k++) rect(g, "#1f1420", b.x - 5 + k, y - 1 + k, 11 - k * 2, 2);
    for (let k = 0; k < 4; k++) rect(g, k ? TEAM[team] : "#ffffff", b.x - 3.5 + k, y + k, 7 - k * 2, 1);
    if (this.ball.holder !== b) return;
    if (hand.charge > TAP) {
      const power = clamp((hand.charge - TAP) / (FULL - TAP), 0, 1);
      rect(g, "#1f1420", b.x - 11, b.y + 11, 22, 5);
      rect(g, power === 1 && this.tick % 8 < 4 ? "#ffffff" : power > 0.6 ? "#ff7a2c" : "#ffe27a", b.x - 10, b.y + 12, 20 * power, 3);
      const goal = this.aim(b, b.a);
      const a = goal.off < AIM_HELP ? goal.a : b.a;
      for (let r = 12; r < 30 + power * 50; r += 7) rect(g, "#ffffff", this.ball.x + Math.cos(a) * (r + (this.tick % 7)) - 1, this.ball.y + Math.sin(a) * (r + (this.tick % 7)) - 1, 2, 2);
      return;
    }
    const mate = this.receiver(b, b.a);
    if (mate) for (let k = 0; k < 4; k++) {
      const [sx, sy] = [k % 2 ? 1 : -1, k > 1 ? 1 : -1];
      rect(g, LIGHT[team], mate.x + sx * 10 - (sx > 0 ? 3 : 0), mate.y + sy * 9, 4, 1);
      rect(g, LIGHT[team], mate.x + sx * 10, mate.y + sy * 9 - (sy > 0 ? 3 : 0), 1, 4);
    }
  }

  private drawFrog(g: CanvasRenderingContext2D): void {
    if (!this.frog) return;
    const { x, y, age, full } = this.frog;
    g.globalAlpha = 0.3;
    disc(g, "#1b0a16", x + 1, y + 6, 9, 4);
    g.globalAlpha = 1;
    // Er hüpft herein.
    const jump = age < 45 ? Math.sin((age / 45) * Math.PI) * 26 : 0;
    if (full > FROG_FULL - 8) {
      rect(g, "#ff7a9a", x - 2, y - 14, 4, 14);
      rect(g, "#ff7a9a", x - 4, y - 17, 8, 4);
    }
    if (full > 0) big(g, FULL_FROG, x, y + 8 + (this.tick % 10 < 5 ? 0 : 1), 1.7 + Math.sin(this.tick / 4) * 0.08);
    else FROG.draw(g, x, y - jump);
  }

  private drawDark(g: CanvasRenderingContext2D): void {
    if (!this.dark) {
      this.dark = document.createElement("canvas");
      this.dark.width = W;
      this.dark.height = H;
    }
    const d = this.dark.getContext("2d")!;
    d.clearRect(0, 0, W, H);
    d.globalAlpha = 0.5;
    rect(d, "#0c1034", 0, 0, W, H);
    d.globalCompositeOperation = "destination-out";
    const light = (x: number, y: number, r: number) => {
      d.globalAlpha = 0.5;
      disc(d, "#000000", x, y, r);
      disc(d, "#000000", x, y, r * 0.7);
    };
    light(this.ball.x, this.ball.y, 34);
    for (const b of this.bees) light(b.x, b.y, 15);
    for (const s of this.place.bumps ?? []) light(s.x, s.y, 17);
    if (this.extra) light(this.extra.x, this.extra.y, 16);
    for (const x of [LEFT - 6, RIGHT + 6]) light(x, CY, 36);
    d.globalAlpha = 1;
    d.globalCompositeOperation = "source-over";
    g.drawImage(this.dark, 0, 0);
    // Glühwürmchen
    for (let i = 0; i < 16; i++) {
      if (Math.sin(this.tick / 20 + i * 2.3) < -0.4) continue;
      const x = CX + Math.sin(this.tick / 130 + i * 1.9) * (60 + (i % 5) * 18);
      const y = CY + Math.cos(this.tick / 105 + i * 2.7) * (30 + (i % 4) * 18);
      g.globalAlpha = 0.35;
      disc(g, "#c8f07a", x, y, 3.5);
      g.globalAlpha = 1;
      rect(g, "#f4ffc0", x - 1, y - 1, 2, 2);
    }
  }

  /** Laufende Wirkungen in den unteren Ecken, mit Restzeit. */
  private drawEffects(g: CanvasRenderingContext2D): void {
    for (const i of [0, 1] as const) EXTRAS.filter((k) => this.effects[k][i] > 0 && (k !== "riese" || i === 0)).forEach((k, n) => {
      const x = i ? W - 9 - n * 17 : 9 + n * 17;
      rect(g, TEAM[i], x - 8, H - 18, 16, 18);
      rect(g, "#fff3c4", x - 7, H - 17, 14, 13);
      ICONS[k].draw(g, x, H - 10.5);
      rect(g, "#ffffff", x - 7, H - 3, (14 * this.effects[k][i]) / LASTS[k], 2);
    });
  }

  draw(g: CanvasRenderingContext2D): void {
    this.ground.draw(g, this.arena, (b) => this.paintGround(b));
    this.drawCrowd(g);
    for (const i of [0, 1] as const) this.drawGoal(g, i);
    this.drawPlace(g);
    this.drawFrog(g);
    if (this.extra && (this.extra.age < 600 || this.extra.age % 16 > 6)) {
      const { x, y, kind } = this.extra;
      const bob = Math.sin(this.tick / 9) * 1.5;
      g.globalAlpha = 0.3;
      disc(g, "#1b0a16", x + 2, y + 9, 8, 4);
      g.globalAlpha = 1;
      disc(g, "#8a5018", x, y + bob, 10);
      disc(g, this.tick % 30 < 15 ? "#fff3c4" : "#ffffff", x, y + bob, 9);
      ICONS[kind].draw(g, x, y + bob);
    }
    this.drawBumps(g);
    const { ball } = this;
    const r = this.radius;
    const down = [...this.bees].sort((a, b) => a.y - b.y);
    for (const b of down) this.drawBee(g, b);
    if (!this.frog?.full) {
      g.globalAlpha = 0.3;
      disc(g, "#1b0a16", ball.x + 2, ball.y + r * 0.8, r + 1, r * 0.7);
      g.globalAlpha = 1;
      drawBall(g, ball.x, ball.y, r, ball.spin);
    }
    if (this.place.look === "nacht") this.drawDark(g);
    if (this.place.look === "regen") for (let i = 0; i < 40; i++) rect(g, "#d0e4f0", (i * 67 + this.tick * 1.5) % W, (i * 43 + this.tick * 5) % H, 1, 5);
    if (this.cheer === 0 && this.pause === 0) for (const i of [0, 1] as const) this.drawPlan(g, i);
    this.drawEffects(g);
    this.fx.draw(g);
    // Vor dem Anstoß zeigen Pfeile, wohin jedes Team spielt.
    if (this.ready > 0) for (const i of [0, 1] as const) for (let k = 0; k < 3; k++) {
      if (Math.floor(this.ready / 8) % 3 === (i ? 2 - k : k)) continue;
      const dir = forward(i);
      const x = CX - dir * (118 - k * 14);
      for (let d = -8; d <= 8; d++) rect(g, Math.abs(d) > 7 ? "#ffffff" : TEAM[i], x + dir * (8 - Math.abs(d)) - 2, CY + (i ? 64 : -64) + d, 5, 1);
    }
    if (this.pause > 0 || this.result || (this.cheer > 0 && this.cheer < CHEER - 15)) for (const [i, x] of [[0, CX - 50], [1, CX + 50]] as const) {
      const size = this.cheer > 0 && this.scorer === i ? 10 + Math.round(Math.abs(Math.sin(this.tick / 9)) * 2) : 10;
      for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]] as const) drawNumber(g, this.score[i], x + dx, CY + dy, size, "#fffdf0");
      drawNumber(g, this.score[i], x, CY, size, TEAM[i]);
    }
  }

  /** Der Sieger stemmt den Pokal, bis der Frosch Appetit bekommt; der Verlierer sitzt mit plattem Ball da. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const even = this.score[0] === this.score[1];
    const winner = this.score[0] >= this.score[1] ? 0 : 1;
    // Verliert man gegen den Computer, zieht der Abend auf.
    sky(g, happy ? ["#7cc4e8", "#94d0ec", "#b0dcee", "#d0e8e8", "#f0ecd0"] : ["#4a4478", "#6c5488", "#985f8c", "#c87880", "#eca070"], 150);
    disc(g, happy ? "#fff6c0" : "#ffd890", 44, happy ? 34 : 122, 18);
    for (let i = 0; i < 5; i++) disc(g, happy ? "#8cc87c" : "#5c5c70", i * 84, 158, 58, 30);
    for (let k = 0; k < 6; k++) rect(g, (happy ? ["#74b858", "#68a84e"] : ["#54784c", "#4a6c46"])[k % 2]!, 0, 150 + k * 15, W, 15);
    for (let i = 0; i < 13; i++) BLOOMS[i % 4]!.draw(g, 12 + i * 25, 160 + ((i * 29) % 16));
    const podium = (x: number, top: number, wide: number) => {
      rect(g, "#3f8a3c", x - 4, top, 8, 236 - top);
      rect(g, "#5cac50", x - 4, top, 3, 236 - top);
      disc(g, "#5cac50", x + 16, top + 30, 14, 5);
      disc(g, "#4a9a44", x - 16, top + 40, 14, 5);
      for (let k = 0; k < 9; k++) disc(g, k % 2 ? "#ffffff" : "#ffe4ec", x + (k - 4) * (wide / 4.5), top + 3 + Math.sin((k / 8) * Math.PI) * 7, wide / 6, 7);
      disc(g, "#e8902c", x, top + 1, wide * 0.6, 7);
      disc(g, "#ffc83c", x, top - 1, wide * 0.6 - 2, 5);
    };
    const buzz = Math.floor(time / 2) % 2;
    if (even) {
      // Unentschieden: Beide zerren am Pokal.
      podium(CX, 178, 96);
      const tug = Math.sin(time / 11) * 9;
      big(g, FRONT[0]!, CX - 50 + tug, 180, 5, { steps: tug > 0 ? 1 : 0 });
      big(g, FRONT[1]!, CX + 50 + tug, 180, 5, { steps: tug < 0 ? 31 : 0 });
      big(g, CUP, CX + tug, 152 - buzz, 4);
      return;
    }
    const x = CX - 20;
    const up = hop(time, 14);
    podium(x, 168, 64);
    big(g, FRONT[winner]!, x, 170 - up - buzz, 6.5);
    // Ab hier holt sich der Frosch den Pokal.
    const lick = clamp((time - 250) / 14, 0, 1);
    const back = clamp((time - 268) / 14, 0, 1);
    const cup = { x: x + (268 - x) * back, y: 70 - up + (186 - 70 + up) * back };
    if (lick > 0 && back < 1) for (let k = 0; k <= 30; k++) {
      const f = (k / 30) * (lick - back);
      rect(g, "#ff7a9a", 268 + (x - 268) * f - 3, 190 + (60 - up - 190) * f - 2, 6, 5);
    }
    if (back < 1) big(g, CUP, cup.x, cup.y, 4.5 * grow(time, 30));
    big(g, back >= 1 ? FULL_FROG : FROG, 268, 226 - (back >= 1 ? Math.abs(Math.sin(time / 12)) * 4 : 0), 4.4);
    // Der Verlierer mit Pflaster und plattem Ball
    const lx = 48;
    big(g, FRONT[1 - winner]!, lx, 226, 4, { steps: Math.sin(time / 24) > 0 ? 1 : 31 });
    rect(g, "#f4d8b0", lx + 6, 178, 14, 5);
    rect(g, "#d8b088", lx + 11, 178, 4, 5);
    disc(g, "#8a5018", lx + 44, 224, 16, 6);
    disc(g, "#ffc52c", lx + 44, 223, 14, 4);
    smoke(g, lx + 44, 214, time, "#f0e0b0");
  }
}
