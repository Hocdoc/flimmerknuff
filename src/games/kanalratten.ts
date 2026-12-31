import { t } from "../i18n";
import { clamp, H, IDLE, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, sky } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";
import { seeded } from "../lockstep";

/** Je Schwierigkeit: Schritte, bis das Wasser kommt, und Schritte je Rohr. */
const PACE = [
  { delay: 1560, flow: 165 },
  { delay: 1260, flow: 125 },
  { delay: 960, flow: 92 },
] as const;
/** So viel flotter fließt es von Kanal zu Kanal. */
const FASTER = 0.955;
/** Und noch einmal so viel, wenn alle Kanäle durch sind und die nächste Runde beginnt. */
const ROUND = 0.75;
const MIN_FLOW = 13;
const MIN_DELAY = 300;
/** Steht der Weg, rauscht das Wasser mit so vielen Schritten je Rohr hindurch. */
const RUSH = 7;
/** Ein Auffangbecken hält das Wasser so viel länger auf. */
const TANK = 3;
/** Mit zwei Zuflüssen kommt alles Wasser später, das zweite noch einmal so viel. */
const SECOND = 480;
const LAY = 8;
const REPLACE = 34;
const STEP_FIRST = 13;
const STEP_NEXT = 6;
const WON = 120;
const LOST = 140;
const EXTRA_LIFE = 10000;
const ITEM_LIFE = 1000;
const CLOCK = 480;
const TAPE = 480;
const TURNS = 3;
/** So lange blubbert und lauert das Krokodil, bevor es zuschnappt. */
export const LURK = 210;
const CHEW = 46;
const POINTS = { pipe: 50, more: 100, cross: 300, gold: 500, tank: 150, drain: 500, duck: 400, croc: 200, blast: 100, first: 300, replace: -50 } as const;

/** Himmelsrichtungen: 0 oben, 1 rechts, 2 unten, 3 links; als Öffnung eines Rohrs das passende Bit. */
type Dir = 0 | 1 | 2 | 3;
const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;
const DIRS = [0, 1, 2, 3] as const;
const back = (d: Dir) => ((d + 2) % 4) as Dir;
const bits = (a: Dir, b: Dir) => (1 << a) | (1 << b);
const NS = 5;
const EW = 10;
const CROSS = 15;
/** Jede Runde des Beutels enthält alle sieben Rohre einmal: kein Stück lässt lange auf sich warten. */
export const KINDS = [NS, EW, 3, 6, 12, 9, CROSS] as const;

/** Rohrstück. way: Einbahnrohr, lässt nur in diese Richtung durch. */
export interface Pipe { mask: number; way: Dir | null; gold: boolean }
interface Water { from: Dir; to: Dir; p: number }
export interface Cell { block: boolean; drain: boolean; start: Dir | null; fixed: boolean; tank: boolean; pipe: Pipe | null; water: Water[] }
interface Spot { x: number; y: number }
interface Leg extends Spot { from: Dir; to: Dir }
/** path[0] ist das Startrohr. wait: Schritte, bis es (weiter) fließt; best: weiter war das Wasser noch nie. */
export interface Flow { path: Leg[]; p: number; wait: number; done: boolean; best: number }
/** Wohin das Wasser mit den jetzigen Rohren käme. */
export interface Plan { cells: number[]; length: number; end: "drain" | "open" | "stuck"; x: number; y: number; from: Dir }

type Floor = "fliesen" | "bretter" | "gras" | "stein" | "blech" | "sand" | "tafel";
interface Look {
  floor: Floor;
  /** Boden hell und dunkel, Wand, Fugen. */
  ground: readonly [string, string];
  wall: readonly [string, string];
  /** Rohr: Rand, Schatten, Fläche, Licht. */
  pipe: readonly [string, string, string, string];
  /** Was hier fließt, mit Glanz. */
  water: readonly [string, string];
  thing: Sprite;
}
export interface Canal {
  name: string;
  need: number;
  /** Zeichen: # Hindernis, u d l r Startrohr, X Ausguss, - | + L J F 7 feste Rohre, = H Auffangbecken, ^ v < > feste Einbahnrohre. */
  map: readonly string[];
  /** Offene Ränder: Wer in dieser Zeile oder Spalte hinausfließt, kommt gegenüber wieder herein. */
  rows?: readonly number[];
  cols?: readonly number[];
  croc?: boolean;
  /** In der Schlange kommen auch Einbahnrohre. */
  ways?: boolean;
  look: Look;
}

const COPPER = ["#4a1c10", "#a8502a", "#e0824a", "#ffc890"] as const;
const STEEL = ["#1f2638", "#66748e", "#a4b4c8", "#eef6ff"] as const;
const BRASS = ["#44280a", "#a0701c", "#dca83c", "#fff0a0"] as const;
const CLAY = ["#3c1a1a", "#9a4a44", "#d07a68", "#f8c0a4"] as const;
const JADE = ["#0e3028", "#2f7a62", "#5cb890", "#c4f4d4"] as const;
const PINK = ["#481838", "#b04a80", "#ec88b4", "#ffd4e8"] as const;
const IRON = ["#201820", "#5a4a5a", "#8e7c8c", "#d4c4cc"] as const;
const GOLD = ["#5a3408", "#c88a14", "#ffd23c", "#fffbd0"] as const;

const THINGS = {
  papier: new Sprite(["..wwwwwww..", ".wllwwwwww.", "wlkklwwwwww", "wlkklwwwwww", ".wllwwwwww.", ".gwwwwwwwg.", "..ggggggww.", "........ww.", "........wg.", "........ww."], { w: "#fffdf0", l: "#e0d4c0", g: "#c4b8a8", k: "#7a5a44" }),
  waschmaschine: new Sprite(["wwwwwwwwwww", "wrggggggbbw", "wwwwwwwwwww", "wwwkkkkkwww", "wwkbbbbbkww", "wwkblbbbkww", "wwkbrrbbkww", "wwkrrbbbkww", "wwwkkkkkwww", "wggggggggww"], { w: "#f4f0f4", g: "#b4b0c0", r: "#d4301c", b: "#4a90c8", l: "#ffffff", k: "#4a4a60" }),
  blumentopf: new Sprite(["...rr.yy...", "..rrrryyy..", "..rryryoy..", "...rr.yy...", "....g.g....", "..gggggg...", ".bbbbbbbbb.", ".dbbbbbbbd.", "..dbbbbbd..", "..ddbbbdd.."], { r: "#f0508a", y: "#ffe27a", o: "#e08a2c", g: "#3f8a3a", b: "#d8743c", d: "#a04a20" }),
  schaedel: new Sprite(["..wwwwwww..", ".wwwwwwwww.", ".wkkwwwkkw.", ".wkrwwwkrw.", ".wwwwkwwww.", "..wwwwwww..", "...wkwkw...", "ww.wwwww.ww", ".wwwwwwwww.", "ww.......ww"], { w: "#ece4d0", k: "#241a2c", r: "#d4301c" }),
  ball: new Sprite(["...rrrww...", ".wrrrrwwbb.", ".wwrrrwbbb.", "wwwwrrwbbbb", "yywwwkkbbbw", "yyyyykkwwww", "yyyygggwwww", ".yygggggrr.", ".yyggggrrr.", "...gggrr..."], { r: "#e2402c", w: "#fffdf0", b: "#2f6ad0", y: "#ffd23c", g: "#3f9a63", k: "#fffdf0" }),
  fass: new Sprite(["..kkkkkkk..", ".kbbbbbbbk.", ".gggggggggg", "kblbbblbbbk", "kblbbblbbbk", "kblbkkblbbk", "kblbbblbbbk", ".gggggggggg", ".kbbbbbbbk.", "..kkkkkkk.."], { k: "#4a2414", b: "#b0682c", l: "#dc9850", g: "#8a8a98" }),
  mumie: new Sprite(["...wwwww...", "..wlwwwlw..", "..wwllwww..", "..kkkkkkk..", "..kykkkyk..", "..wwwwwww..", "...lwwwl...", ".wwwllwwww.", ".wlwwwwlww.", "..wwwllww.."], { w: "#f0e4c0", l: "#c0a878", k: "#3a2420", y: "#ffe27a" }),
  praline: new Sprite(["....www....", "...wbbbw...", "..bbwwbbb..", ".bbbbbwwbb.", ".blbbbbbbb.", "bblbbbbbbbb", "bbbbbbbbbbb", "ppppppppppp", ".pwpwpwpwp.", "..p.p.p.p.."], { b: "#6a341c", l: "#b0704c", w: "#fff0d8", p: "#e8a0b8" }),
  mine: new Sprite([".....g.....", ".k...g...k.", "..kkkkkkk..", ".kkllkkkkk.", ".klkkkkkkk.", "gkkkkrrkkkg", ".kkkkrrkkk.", ".kkkkkkkkk.", "..kkkkkkk..", ".k...g...k.", ".....g....."], { k: "#2f3a4c", l: "#8a9ab0", g: "#8a9ab0", r: "#ff5a3c" }),
  ufo: new Sprite(["....ccc....", "...clccc...", "..cckkccc..", "..cgggggc..", ".ppppppppp.", "ppypppypppy", "ddddddddddd", "..dd...dd..", "..y.....y.."], { c: "#8ae0e8", l: "#ffffff", k: "#1f3a2c", g: "#5ac85a", p: "#b08ae0", d: "#6a4a9c", y: "#ffe27a" }),
  lava: new Sprite(["....kkk....", "...krrkk...", "..kkrykkk..", ".kkkrykkkk.", ".kdkkrykkk.", "kkdkkkryrkk", "kkkrrkkryrk", "kkryyrkkkkk", "kkkrrkkkdkk", ".kkkkkkkkk."], { k: "#3c2630", d: "#64444c", r: "#ff5a1c", y: "#ffd23c" }),
  kessel: new Sprite(["..g..gg.g..", ".ggggglgggg", "kkkkkkkkkkk", ".kggggggpk.", "kklkkkkkkkk", "klkkkkkkkkk", "kkkkkkkkkkk", ".kkkkkkkkk.", "..kk...kk..", ".oyo.oyo.oy"], { g: "#8ae04c", l: "#e8ffb0", p: "#c878f0", k: "#241a34", o: "#ff7a2c", y: "#ffe27a" }),
  pinguin: new Sprite(["...kkkkk...", "..kkkkkkk..", "..kwwkwwk..", "..kwkokwk..", "..kwooowk..", ".kkwwwwwkk.", ".kwwwwwwwk.", "kkwwwwwwwkk", ".kwwwwwwwk.", "..kwwwwwk..", "..ooo.ooo.."], { k: "#24304c", w: "#ffffff", o: "#ff9f1c" }),
  krone: new Sprite(["y....y....y", "yy..yyy..yy", "yry.yby.yry", "yyyyyyyyyyy", "ywyyyyyyyyo", "ywyyyyyyyyo", "yrryybbyyrr", "yyyyyyyyyyo", ".ooooooooo.", "pppppppppp."], { y: "#ffd23c", w: "#fffbd0", o: "#c88a14", r: "#e2402c", b: "#3f7ae0", p: "#8a2a4c" }),
} as const;

export const CANALS: readonly Canal[] = [
  {
    name: t("Badezimmer", "Bathroom"), need: 8,
    map: [".r.....", ".......", ".......", ".......", ".......", ".......", ".......", ".....X.", "......."],
    look: { floor: "fliesen", ground: ["#3f7a86", "#376c78"], wall: ["#8ccac4", "#5a9a9c"], pipe: COPPER, water: ["#8ab83c", "#d4f07a"], thing: THINGS.papier },
  },
  {
    name: t("Waschküche", "Laundry Room"), need: 11,
    map: ["d......", "..#....", ".......", "....#..", ".......", ".#...#.", ".......", "...#...", ".....X."],
    look: { floor: "stein", ground: ["#5a5478", "#4e486a"], wall: ["#a898b8", "#74668c"], pipe: STEEL, water: ["#4ab8e8", "#e4faff"], thing: THINGS.waschmaschine },
  },
  {
    name: t("Blumengarten", "Flower Garden"), need: 13, croc: true,
    map: ["...d...", ".......", ".#.....", ".......", "....#..", ".......", "..#....", ".......", "......."],
    look: { floor: "gras", ground: ["#4a7a3a", "#427034"], wall: ["#a8703c", "#6e4424"], pipe: CLAY, water: ["#3f9ad8", "#b4ecff"], thing: THINGS.blumentopf },
  },
  {
    name: t("Schlossverlies", "Castle Dungeon"), need: 14, croc: true,
    map: ["r.....#", "....-..", ".#.....", ".|..#..", ".......", "..#..|.", ".......", ".-...#.", "#....X."],
    look: { floor: "stein", ground: ["#443c54", "#3a3348"], wall: ["#6c6480", "#423a54"], pipe: COPPER, water: ["#7ab43c", "#d8f47a"], thing: THINGS.schaedel },
  },
  {
    name: t("Schwimmbad", "Swimming Pool"), need: 12, rows: [2, 6], croc: true,
    map: ["...#...", ".d.#...", "...#...", "...#...", "...#...", "...#...", "...#.X.", "...#...", "...#..."],
    look: { floor: "fliesen", ground: ["#2f7ab0", "#286ca0"], wall: ["#f0e8d0", "#c0a884"], pipe: COPPER, water: ["#5ce0e8", "#ffffff"], thing: THINGS.ball },
  },
  {
    name: t("Brauerei", "Brewery"), need: 14, croc: true,
    map: [".d..#..", ".......", "..H....", ".......", "#..=...", ".......", "....H.#", ".......", "..X...."],
    look: { floor: "bretter", ground: ["#6a4028", "#5c3622"], wall: ["#a4683c", "#663c20"], pipe: BRASS, water: ["#f4a820", "#fff4d0"], thing: THINGS.fass },
  },
  {
    name: t("Pyramide", "Pyramid"), need: 16, ways: true, croc: true,
    map: ["...d...", ".......", ".......", "#v###^#", ".......", ".......", "#^###v#", ".......", ".X....."],
    look: { floor: "sand", ground: ["#a87c44", "#9c723c"], wall: ["#dcb068", "#a47838"], pipe: JADE, water: ["#3fa8c8", "#c4f4ff"], thing: THINGS.mumie },
  },
  {
    name: t("Schokofabrik", "Chocolate Factory"), need: 17, croc: true,
    map: ["r......", "...#...", ".H...H.", ".......", "...#...", ".......", ".=...=.", "...#...", "......X"],
    look: { floor: "tafel", ground: ["#7a4a5c", "#6c4052"], wall: ["#e8b8a0", "#b47c6c"], pipe: PINK, water: ["#7a3c18", "#d89058"], thing: THINGS.praline },
  },
  {
    name: t("U-Boot", "Submarine"), need: 13, cols: [2, 4], ways: true, croc: true,
    map: ["#.....#", ".......", "..>....", ".r.....", "#######", ".....X.", "....<..", ".......", "#.....#"],
    look: { floor: "blech", ground: ["#2c5a5c", "#264e52"], wall: ["#c89a3c", "#7c5a20"], pipe: BRASS, water: ["#3f8ae0", "#b4dcff"], thing: THINGS.mine },
  },
  {
    name: t("Raumstation", "Space Station"), need: 8, croc: true,
    map: ["d.....d", "...#...", ".......", "..#.#..", ".......", "...#...", ".......", ".......", ".X...X."],
    look: { floor: "blech", ground: ["#3a3a68", "#32325c"], wall: ["#b4bcd8", "#707a9c"], pipe: STEEL, water: ["#5ae04c", "#e0ffb4"], thing: THINGS.ufo },
  },
  {
    name: t("Vulkan", "Volcano"), need: 19, croc: true,
    map: [".......", ".#...#.", ".......", "...#...", "r......", "...#...", ".......", ".#...#.", "......."],
    look: { floor: "sand", ground: ["#5c3438", "#502c32"], wall: ["#7a4440", "#44242c"], pipe: STEEL, water: ["#ff6a1c", "#ffe27a"], thing: THINGS.lava },
  },
  {
    name: t("Hexenküche", "Witch's Kitchen"), need: 9, croc: true,
    map: ["r.....l", ".......", ".#...#.", ".......", ".......", "...X...", ".......", ".#...#.", "......."],
    look: { floor: "bretter", ground: ["#4c3a5c", "#423250"], wall: ["#6c8a5a", "#40583a"], pipe: COPPER, water: ["#b04ce0", "#f4b8ff"], thing: THINGS.kessel },
  },
  {
    name: t("Eishöhle", "Ice Cave"), need: 19, ways: true, croc: true,
    map: ["X..#...", "..H#...", "...#...", "...#...", ".......", ".-#.#-.", ".......", "...#...", "......u"],
    look: { floor: "stein", ground: ["#5c94b8", "#5288ac"], wall: ["#d4f0fc", "#8cbcd8"], pipe: CLAY, water: ["#2f6ad0", "#a4d4ff"], thing: THINGS.pinguin },
  },
  {
    name: t("Goldenes Klo", "Golden Loo"), need: 10, rows: [4], ways: true, croc: true,
    map: ["r.....l", ".......", "#..H..#", "..#.#..", ".......", "..#.#..", ".v...v.", ".......", "..X.X.."],
    look: { floor: "fliesen", ground: ["#8a2c48", "#7a243e"], wall: ["#f0c040", "#a87818"], pipe: STEEL, water: ["#3fc8d8", "#e4ffff"], thing: THINGS.krone },
  },
];

const FIXED: Record<string, number> = { "|": NS, "-": EW, "+": CROSS, L: 3, F: 6, "7": 12, J: 9, "=": EW, H: NS, "^": NS, v: NS, "<": EW, ">": EW };
const STARTS = "urdl";
const WAYS = "^>v<";
/** Quer gelegt (für eine Person): Zeilen und Spalten tauschen, also oben mit links und rechts mit unten. */
const turned = (d: Dir) => (3 - d) as Dir;
const turnedMask = (m: number) => DIRS.reduce((sum: number, d) => sum | (m & (1 << d) ? 1 << turned(d) : 0), 0);

/**
 * Extras auf dem Feld: Stoppuhr hält das Wasser an, mit dem Schraubenschlüssel dreht Feuer liegende Rohre,
 * Dichtband rettet das nächste Leck, die Bombe sprengt mit Feuer ein Hindernis samt Nachbarn.
 */
export const EXTRAS = ["uhr", "schluessel", "band", "bombe"] as const;
export type Extra = (typeof EXTRAS)[number];
const ICONS: Record<Extra, Sprite> = {
  uhr: new Sprite(["...kkk...", "....k..k.", "..wwwww..", ".wwwkwww.", "wwwwkwwww", "wwwwkkkww", "wwwwwwwww", ".wwwwwww.", "..wwwww.."], { k: "#d4301c", w: "#fffdf0" }),
  schluessel: new Sprite([".ss..ss..", ".s....s..", ".ss..ss..", "..ssss...", "...ss....", "...ss....", "...ss....", "..ssss...", "..s..s..."], { s: "#c4d4e4" }),
  band: new Sprite(["..yyyyy..", ".yyyyyyy.", "yyykkkyyy", "yykkkkkyy", "yykkkkkyy", "yyykkkyyy", ".yyyyyyyy", "..yyyyyyy", ".......yy"], { y: "#f0a83c", k: "#3a2a3c" }),
  bombe: new Sprite([".....yr..", "....k.y..", "...kk....", "..kkkkk..", ".kwkkkkk.", ".kkkkkkk.", ".kkkkkkk.", ".kkkkkkk.", "..kkkkk.."], { k: "#8078a0", w: "#ffffff", y: "#ffe27a", r: "#ff5a3c" }),
};
const DUCK = new Sprite(["...yyy....", "..yykyy...", "..yyyyooo.", "...yyyoo..", "y.yyyyy...", "yyyyoyyy..", "yyyooyyy..", ".yyyyyy..."], { y: "#ffdc3c", k: "#241a2c", o: "#ff8a1c" });
const DROP = new Sprite(["...w...", "...w...", "..www..", ".wwwww.", ".wlwww.", ".wlwww.", "..www.."], { w: "#5cc8f0", l: "#ffffff" });
const RAT_COLORS = TEAM.map((c, i) => ({ h: "#ffd23c", w: "#fffbd0", d: "#c98a1a", p: "#f0a0a0", g: "#9a8c94", l: "#d0c4c8", k: "#1c1018", t: c, s: ["#8f1a0d", "#14307a"][i]!, b: "#3a2430" }));
const RAT_TOP = ["....hhhh.....", "...hhhhhhw...", ".pphhhhhhh...", ".pgdddddddd..", ".ggggkgglll..", "..gggggglllk.", "...ggggll....", "..tttttt....."];
const RAT = RAT_COLORS.map((c) => [
  new Sprite([...RAT_TOP, ".ttsttttg....", ".tgsttt......", "p..tttt......", "p..tt.tt.....", ".pp.bb.bb...."], c),
  new Sprite([...RAT_TOP, ".ttstttt.....", ".tgstttgg....", ".p.tttt......", "p..ttttt.....", ".ppbb..bb...."], c),
  // Hämmert oder jubelt: beide Pfoten oben
  new Sprite([...RAT_TOP.slice(0, 5), "g.gggggglllk.", "tt.ggggll..g.", ".ttttttttttt.", "...sttttt....", "...sttt......", "p..tttt......", "p..tt.tt.....", ".pp.bb.bb...."], c),
]);
const CROC_COLORS = { g: "#3f9a3a", d: "#26682c", l: "#8ad05a", w: "#fffdf0", k: "#141018", r: "#b8304c", y: "#ffe27a" };
/** Nur die Augen, zu und offen; dann mit offenem und mit zugeklapptem Maul. */
const CROC_EYES = [
  new Sprite(["..ggg...ggg..", ".gwwwg.gwwwg.", ".gwkwg.gwkwg.", "gggggggggggggg", "dddddddddddddd"], CROC_COLORS),
  new Sprite(["..ggg...ggg..", ".ggggg.ggggg.", ".gdddg.gdddg.", "gggggggggggggg", "dddddddddddddd"], CROC_COLORS),
];
const CROC = [
  new Sprite(["...ggg...ggg...", "..gwkwg.gwkwg..", "..ggggggggggg..", ".glglgglgglglg.", ".ggkggggggggkgg", ".wgwgwgwgwgwgw.", ".krrrrrrrrrrrk.", ".krrrrrrrrrrrk.", ".krrrrrrrrrrrk.", ".wgwgwgwgwgwgw.", ".ggggggggggggg.", "..ddddddddddd.."], CROC_COLORS),
  new Sprite(["", "", "...ggg...ggg...", "..gwkwg.gwkwg..", "..ggggggggggg..", ".glglgglgglglg.", ".ggkggggggggkgg", ".wgwgwgwgwgwgw.", ".gwgwgwgwgwgwg.", ".ggggggggggggg.", "..ddddddddddd..", ""], CROC_COLORS),
];

/** Was ein Feld vom Spiel braucht. */
interface Site {
  o: GameOptions;
  fx: Particles;
  seed: (level: number) => number;
  points: (i: PlayerIndex, n: number, x: number, y: number) => void;
  /** true für die erste Ratte, die diesen Kanal schafft. */
  first: (level: number) => boolean;
}

/** Baustelle einer Ratte. Zu zweit hat jede ihre eigene, mit gleichen Kanälen und gleicher Rohrfolge. */
export class Board {
  level = 0;
  lives = 3;
  phase: "play" | "won" | "lost" | "out" = "play";
  /** Schritte seit Beginn der Phase. */
  t = 0;
  cols = 0;
  rows = 0;
  cells: Cell[] = [];
  flows: Flow[] = [];
  plans: Plan[] = [];
  queue: Pipe[] = [];
  rat = { x: 0, y: 0, sx: 0, sy: 0, held: 0, lastX: false, fired: true, busy: 0, flip: false };
  item: (Spot & { kind: Extra; t: number }) | null = null;
  bag = { schluessel: 0, band: 0, bombe: 0 };
  duck: Spot | null = null;
  croc: (Spot & { t: number }) | null = null;
  clock = 0;
  rush = false;
  /** Zählt gesprengte Hindernisse, damit der Hintergrund neu gemalt wird. */
  blasts = 0;
  attempt = 0;
  leak: { x: number; y: number; to: Dir } | null = null;
  readonly s: number;
  readonly ox: number;
  readonly oy: number;
  private kinds: Pipe[] = [];
  private itemIn = 0;
  private crocIn = 0;
  private random: () => number = () => 0;

  constructor(readonly i: PlayerIndex, private site: Site) {
    const two = site.o.players === 2;
    this.s = two ? 21 : 28;
    this.ox = two ? 6 + i * 161 : 62;
    this.oy = two ? 29 : 26;
    this.begin(site.o.start ?? 1);
  }

  get canal(): Canal {
    return CANALS[(this.level - 1) % CANALS.length]!;
  }
  at(x: number, y: number): Cell | undefined {
    return x < 0 || y < 0 || x >= this.cols || y >= this.rows ? undefined : this.cells[y * this.cols + x];
  }
  px(x: number): number {
    return this.ox + (x + 0.5) * this.s;
  }
  py(y: number): number {
    return this.oy + (y + 0.5) * this.s;
  }
  /** Schritte, die das Wasser je Rohr braucht. */
  get pace(): number {
    return Math.max(MIN_FLOW, PACE[this.site.o.skill].flow * FASTER ** (this.level - 1) * ROUND ** Math.floor((this.level - 1) / CANALS.length));
  }
  /** Offene Zeilen und Spalten, wie sie gerade im Bild liegen. */
  get open(): { rows: readonly number[]; cols: readonly number[] } {
    const { rows = [], cols = [] } = this.canal;
    return this.site.o.players === 2 ? { rows, cols } : { rows: cols, cols: rows };
  }

  begin(level: number): void {
    this.attempt = level === this.level ? this.attempt + 1 : 0;
    this.level = level;
    this.random = seeded(this.site.seed(level) + this.attempt * 7919);
    const { map } = this.canal;
    const wide = this.site.o.players === 1;
    this.cols = wide ? map.length : map[0]!.length;
    this.rows = wide ? map[0]!.length : map.length;
    this.flows = [];
    const { skill } = this.site.o;
    const delay = Math.max(MIN_DELAY, PACE[skill].delay - (level - 1) * 26 - Math.floor((level - 1) / CANALS.length) * 150) + (map.join("").match(/[udlr]/g)!.length - 1) * SECOND;
    this.cells = Array.from({ length: this.cols * this.rows }, (_, n) => {
      const [x, y] = [n % this.cols, Math.floor(n / this.cols)];
      const c = wide ? map[x]![y]! : map[y]![x]!;
      const turn = (d: number) => (d < 0 ? null : wide ? turned(d as Dir) : (d as Dir));
      const start = turn(STARTS.indexOf(c));
      const mask = FIXED[c];
      if (start !== null) this.flows.push({ path: [{ x, y, from: back(start), to: start }], p: 0, wait: delay + this.flows.length * SECOND, done: false, best: 0 });
      return { block: c === "#", drain: c === "X", start, fixed: mask !== undefined, tank: c === "=" || c === "H", pipe: mask === undefined ? null : { mask: wide ? turnedMask(mask) : mask, way: turn(WAYS.indexOf(c)), gold: false }, water: [] };
    });
    this.kinds = [];
    this.queue = [];
    while (this.queue.length < 5) this.queue.push(this.next());
    const { x, y, to } = this.flows[0]!.path[0]!;
    Object.assign(this.rat, { x: x + DX[to], y: y + DY[to], held: 0, fired: true, busy: 0 });
    this.rat.sx = this.rat.x;
    this.rat.sy = this.rat.y;
    this.item = this.croc = this.leak = null;
    this.duck = this.freeSpot();
    this.itemIn = 260;
    this.crocIn = 900;
    this.clock = 0;
    this.rush = false;
    this.phase = "play";
    this.t = 0;
    this.plan();
  }

  private next(): Pipe {
    if (!this.kinds.length) {
      this.kinds = KINDS.map((mask) => ({ mask, way: null, gold: false }));
      if (this.canal.ways) {
        const way = Math.floor(this.random() * 4) as Dir;
        this.kinds.push({ mask: way % 2 ? EW : NS, way, gold: false });
      }
      // Ungefähr jeder zweite Beutel hat ein Goldrohr.
      if (this.random() < 0.55) this.kinds[Math.floor(this.random() * 7)]!.gold = true;
      for (let k = this.kinds.length - 1; k > 0; k--) {
        const j = Math.floor(this.random() * (k + 1));
        [this.kinds[k], this.kinds[j]] = [this.kinds[j]!, this.kinds[k]!];
      }
    }
    return this.kinds.pop()!;
  }

  private freeSpot(): Spot | null {
    const free = this.cells.flatMap((c, n) => {
      const spot = { x: n % this.cols, y: Math.floor(n / this.cols) };
      const near = Math.abs(spot.x - this.rat.x) + Math.abs(spot.y - this.rat.y) < 3;
      return c.block || c.drain || c.start !== null || c.pipe || near || (this.duck?.x === spot.x && this.duck.y === spot.y) ? [] : [spot];
    });
    return free.length ? free[Math.floor(this.random() * free.length)]! : null;
  }

  /** Nachbarfeld, an offenen Rändern das gegenüber. */
  beside(x: number, y: number, d: Dir): Spot | null {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (this.at(nx, ny)) return { x: nx, y: ny };
    if (d % 2 ? !this.open.rows.includes(y) : !this.open.cols.includes(x)) return null;
    return { x: (nx + this.cols) % this.cols, y: (ny + this.rows) % this.rows };
  }

  /** Wohin Wasser weiterfließt, das von der Seite from in dieses Rohr will; null = passt nicht. */
  static through(pipe: Pipe | null, from: Dir): Dir | null {
    if (!pipe || !(pipe.mask & (1 << from))) return null;
    const to = pipe.mask === CROSS ? back(from) : DIRS.find((d) => d !== from && pipe.mask & (1 << d))!;
    return pipe.way !== null && pipe.way !== to ? null : to;
  }

  /** Verfolgt die gelegten Rohre vom Wasser an bis zum offenen Ende. */
  trace(flow: Flow): Plan {
    let { x, y, to } = flow.path.at(-1)!;
    const plan: Plan = { cells: [], length: flow.path.length - 1, end: "stuck", x, y, from: back(to) };
    const seen = new Set<number>();
    for (;;) {
      const next = this.beside(x, y, to);
      if (!next) return plan;
      ({ x, y } = next);
      const from = back(to);
      const cell = this.at(x, y)!;
      Object.assign(plan, { x, y, from });
      if (cell.drain) return { ...plan, end: "drain" };
      if (cell.block || cell.start !== null) return plan;
      if (!cell.pipe) return { ...plan, end: "open" };
      const out = Board.through(cell.pipe, from);
      const n = y * this.cols + x;
      const lane = n * 2 + (cell.pipe.mask === CROSS ? from % 2 : 0);
      if (out === null || seen.has(lane) || cell.water.some((w) => cell.pipe!.mask !== CROSS || w.from % 2 === from % 2)) return plan;
      seen.add(lane);
      plan.cells.push(n);
      plan.length++;
      to = out;
    }
  }
  private plan(): void {
    this.plans = this.flows.map((f) => this.trace(f));
  }
  /** Ohne Ausguss gilt es, möglichst lange durchzuhalten. */
  get endless(): boolean {
    return !this.cells.some((c) => c.drain);
  }

  update(input: PlayerInput): void {
    this.t++;
    const { rat } = this;
    rat.sx += (rat.x - rat.sx) * 0.4;
    rat.sy += (rat.y - rat.sy) * 0.4;
    if (this.phase === "won" && this.t >= WON) {
      this.site.o.sound("level");
      this.begin(this.level + 1);
    } else if (this.phase === "lost" && this.t >= LOST) {
      if (this.lives > 0) this.begin(this.level);
      else this.phase = "out";
    }
    if (this.phase !== "play") return;
    this.move(input);
    this.updateItem();
    if (!this.rush) this.updateCroc();
    this.plan();
    if (!this.rush && !this.endless && this.flows.every((f, k) => f.done || (this.plans[k]!.end === "drain" && this.plans[k]!.length >= this.canal.need))) this.hurry();
    if (this.clock > 0 && !this.rush) {
      this.clock--;
      return;
    }
    for (const f of this.flows) if (this.phase === "play" && !f.done) this.run(f);
    if (this.phase === "play" && this.flows.every((f) => f.done)) this.win();
  }

  /** Der Weg steht: Wasser marsch, übrige Wartezeit gibt Punkte. */
  private hurry(): void {
    this.rush = true;
    this.croc = null;
    const left = Math.floor(this.flows[0]!.wait / 60) * 20;
    if (left > 0) this.score(left, this.flows[0]!.path[0]!);
    this.site.o.sound("whistle");
  }

  private score(n: number, at: Spot): void {
    this.site.points(this.i, n, this.px(at.x), this.py(at.y) - 6);
  }

  private move(input: PlayerInput): void {
    const { rat } = this;
    const press = input.fire && !rat.fired;
    // Beim Hämmern bleibt der Druck stehen und gilt gleich danach.
    if (rat.busy > 0) {
      rat.busy--;
      if (!input.fire) rat.fired = false;
      return;
    }
    rat.fired = input.fire;
    let dx = Math.abs(input.x) > 0.35 ? Math.sign(input.x) : 0;
    let dy = Math.abs(input.y) > 0.35 ? Math.sign(input.y) : 0;
    if (!dx && !dy) rat.held = 0;
    else if (rat.held === 0 || (rat.held >= STEP_FIRST && (rat.held - STEP_FIRST) % STEP_NEXT === 0)) {
      // Schräg: mit dem Stick zählt die stärkere Richtung, mit Tasten geht es abwechselnd.
      if (dx && dy) {
        if (input.analog ? Math.abs(input.x) >= Math.abs(input.y) : !rat.lastX) dy = 0;
        else dx = 0;
      }
      const x = clamp(rat.x + dx, 0, this.cols - 1);
      const y = clamp(rat.y + dy, 0, this.rows - 1);
      if (x !== rat.x || y !== rat.y) this.site.o.sound("turn");
      if (dx) rat.flip = dx < 0;
      rat.lastX = dx !== 0;
      rat.x = x;
      rat.y = y;
      rat.held++;
    } else rat.held++;
    if (press && !this.rush) this.act();
  }

  /** Feuer: legen, ersetzen, drehen, sprengen oder am Startrohr das Wasser aufdrehen. */
  private act(): void {
    const { rat, bag } = this;
    const { sound } = this.site.o;
    const cell = this.at(rat.x, rat.y)!;
    if (cell.start !== null) {
      // Zu früh aufgedreht wäre der Kanal verloren.
      const ready = this.endless && this.plans[0]!.length >= this.canal.need;
      return ready ? this.hurry() : sound("bounce");
    }
    if (cell.block && bag.bombe) return this.blast();
    if (cell.block || cell.drain || cell.fixed || cell.water.length) return sound("bounce");
    if (cell.pipe && bag.schluessel && cell.pipe.mask !== CROSS) {
      bag.schluessel--;
      const { pipe } = cell;
      cell.pipe = { ...pipe, mask: ((pipe.mask << 1) | (pipe.mask >> 3)) & 15, way: pipe.way === null ? null : (((pipe.way + 1) % 4) as Dir) };
      rat.busy = LAY;
      return sound("clink");
    }
    if (cell.pipe) {
      this.score(POINTS.replace, rat);
      this.site.fx.burst(this.px(rat.x), this.py(rat.y), [this.canal.look.pipe[2], this.canal.look.pipe[0]], 12, 1.8, 0.08);
      rat.busy = REPLACE;
      sound("clang");
    } else {
      rat.busy = LAY;
      sound("clink");
    }
    cell.pipe = this.queue.shift()!;
    this.queue.push(this.next());
    for (const d of [-1, 1]) this.site.fx.puff(this.px(rat.x) + d * 8, this.py(rat.y) + 7, "#e8dcc8", 2, d * 0.6, -0.2);
  }

  private blast(): void {
    const { rat } = this;
    this.bag.bombe--;
    this.blasts++;
    for (let y = rat.y - 1; y <= rat.y + 1; y++)
      for (let x = rat.x - 1; x <= rat.x + 1; x++) {
        const cell = this.at(x, y);
        if (!cell?.block) continue;
        cell.block = false;
        this.score(POINTS.blast, { x, y });
        this.site.fx.burst(this.px(x), this.py(y), ["#ffe27a", "#ff7a2c", "#5b4a50", "#fffdf0"], 26, 3, 0.04);
      }
    this.site.o.sound("boom");
  }

  private updateItem(): void {
    const { item, rat, bag } = this;
    if (item && item.x === rat.x && item.y === rat.y) {
      if (item.kind === "uhr") this.clock = CLOCK;
      else bag[item.kind] = item.kind === "schluessel" ? TURNS : Math.min(3, bag[item.kind] + 1);
      this.site.fx.burst(this.px(item.x), this.py(item.y), ["#ffe27a", "#ffffff"], 14, 2);
      this.site.o.sound(item.kind === "uhr" ? "freeze" : "power");
      this.item = null;
    } else if (item && --item.t <= 0) this.item = null;
    if (this.item || --this.itemIn > 0) return;
    this.itemIn = 560 + this.random() * 300;
    const spot = this.freeSpot();
    const kinds = EXTRAS.filter((k) => k !== "bombe" || this.cells.some((c) => c.block));
    const kind = kinds[Math.floor(this.random() * kinds.length)]!;
    if (!spot) return;
    this.item = { ...spot, kind, t: ITEM_LIFE };
    this.site.o.sound("plop");
  }

  private updateCroc(): void {
    const { croc, rat } = this;
    if (!croc) {
      if (!this.canal.croc || --this.crocIn > 0) return;
      this.crocIn = 800 + this.random() * 400;
      const prey = this.cells.flatMap((c, n) => (c.pipe && !c.fixed && !c.water.length && n !== rat.y * this.cols + rat.x ? [n] : []));
      if (!prey.length) return;
      const n = prey[Math.floor(this.random() * prey.length)]!;
      this.croc = { x: n % this.cols, y: Math.floor(n / this.cols), t: 0 };
      this.site.o.sound("warn");
      return;
    }
    croc.t++;
    const cell = this.at(croc.x, croc.y)!;
    if (croc.t < LURK) {
      const bonk = rat.x === croc.x && rat.y === croc.y;
      if (!bonk && !cell.water.length) return;
      // Eins auf die Schnauze, oder das Wasser spült es weg.
      this.score(POINTS.croc, croc);
      this.site.fx.burst(this.px(croc.x), this.py(croc.y), ["#ffe27a", "#fffdf0", "#8ad05a"], 18, 2.4);
      this.site.o.sound(bonk ? "hit" : "splash");
      this.croc = null;
    } else if (croc.t === LURK) {
      cell.pipe = null;
      this.site.fx.burst(this.px(croc.x), this.py(croc.y), [this.canal.look.pipe[2], this.canal.look.pipe[1]], 14, 2, 0.08);
      this.site.o.sound("crunch");
    } else if (croc.t > LURK + CHEW) this.croc = null;
  }

  /** Lässt das Wasser einen Schritt weiterfließen. */
  private run(f: Flow): void {
    if (f.wait > 0) {
      f.wait = this.rush ? 0 : f.wait - 1;
      if (f.wait > 0 && f.wait <= 300 && f.wait % 60 === 0) this.site.o.sound("tick");
      if (f.wait === 0) this.site.o.sound("water");
      return;
    }
    const leg = f.path.at(-1)!;
    const here = this.at(leg.x, leg.y)!;
    f.p = Math.min(1, f.p + 1 / (this.rush ? RUSH : this.pace * (here.tank ? TANK : 1)));
    const wet = here.water.at(-1);
    if (wet) wet.p = f.p;
    if (f.p < 1) return;
    const next = this.beside(leg.x, leg.y, leg.to);
    const cell = next && this.at(next.x, next.y)!;
    const from = back(leg.to);
    const count = f.path.length - 1;
    const enough = count >= this.canal.need;
    if (next && cell?.drain && enough) {
      f.done = true;
      this.score(POINTS.drain, next);
      this.site.o.sound("coin");
      return;
    }
    const out = cell && !cell.block ? Board.through(cell.pipe, from) : null;
    const crossed = !!cell?.water.length && cell.pipe?.mask === CROSS && cell.water.length === 1 && cell.water[0]!.from % 2 !== from % 2;
    if (!next || !cell || out === null || (cell.water.length && !crossed)) {
      if (this.endless && enough) f.done = true;
      else if (this.bag.band) this.patch(f);
      else this.lose(leg);
      return;
    }
    f.path.push({ ...next, from, to: out });
    f.p = 0;
    cell.water.push({ from, to: out, p: 0 });
    if (this.duck?.x === next.x && this.duck.y === next.y) {
      this.duck = null;
      this.score(POINTS.duck, next);
      this.site.fx.burst(this.px(next.x), this.py(next.y), ["#ffdc3c", "#fffdf0"], 16, 2.2);
      this.site.o.sound("croak");
    }
    // Was nach einem geflickten Leck noch einmal durchfließt, zählt nicht doppelt.
    if (f.path.length - 1 <= f.best) return;
    f.best = f.path.length - 1;
    this.score((f.best > this.canal.need ? POINTS.more : POINTS.pipe) + (crossed ? POINTS.cross : 0) + (cell.pipe!.gold ? POINTS.gold : 0) + (cell.tank ? POINTS.tank : 0), next);
    this.site.o.sound(crossed || cell.pipe!.gold ? "pick" : "water");
  }

  /** Dichtband: Das letzte Rohr läuft leer und lässt sich ersetzen, das Wasser wartet davor. */
  private patch(f: Flow): void {
    this.bag.band--;
    if (f.path.length > 1) {
      const { x, y } = f.path.pop()!;
      this.at(x, y)!.water.pop();
      this.site.fx.burst(this.px(x), this.py(y), ["#f0a83c", "#fffdf0"], 18, 2);
    }
    f.p = 1;
    f.wait = TAPE;
    this.rush = false;
    this.site.o.sound("zap");
  }

  private win(): void {
    this.phase = "won";
    this.t = 0;
    this.croc = null;
    if (this.site.first(this.level)) this.score(POINTS.first, this.rat);
    this.site.o.sound("win");
  }

  private lose(leg: Leg): void {
    this.phase = "lost";
    this.t = 0;
    this.lives--;
    this.leak = { x: leg.x, y: leg.y, to: leg.to };
    this.croc = null;
    const [x, y] = [this.px(leg.x + DX[leg.to] / 2), this.py(leg.y + DY[leg.to] / 2)];
    this.site.fx.burst(x, y, this.canal.look.water, 40, 3.4, 0.08);
    this.site.o.sound("splash");
  }
}

/** Weg des Computers: welches Feld welche Öffnungen braucht, in Fließrichtung. */
type Route = (Spot & { from: Dir; to: Dir })[];
interface Brain { key: string; routes: Route[]; wait: number; random: () => number; stuck: number }

export class Kanalratten implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly boards: Board[];
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private seeds: number[] = [];
  /** Kanäle, die schon jemand geschafft hat. */
  private done = 0;
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();
  private brains: Brain[] = [0, 1].map((i) => ({ key: "", routes: [], wait: 0, random: seeded(i + 1), stuck: 0 }));

  constructor(private o: GameOptions) {
    const site: Site = {
      o,
      fx: this.fx,
      seed: (level) => (this.seeds[level] ??= Math.floor(o.random() * 2 ** 31)),
      points: (i, n, x, y) => this.add(i, n, x, y),
      first: (level) => {
        const first = level > this.done && o.players === 2 && this.boards.every((b) => b.lives > 0);
        this.done = Math.max(this.done, level);
        return first;
      },
    };
    this.boards = Array.from({ length: o.players }, (_, i) => new Board(i as PlayerIndex, site));
  }

  get reached(): number {
    return Math.max(...this.boards.map((b) => b.level));
  }

  get hud(): Hud {
    const [a, b] = this.boards;
    const middle = b ? t(`Kanal ${a!.level} und ${b.level}`, `Canals ${a!.level} and ${b.level}`) : `${a!.level}: ${a!.canal.name}`;
    return { scores: [this.score[0], b ? this.score[1] : null], lives: [a!.lives, b?.lives ?? 0], middle };
  }

  private add(i: PlayerIndex, n: number, x: number, y: number): void {
    this.score[i] = Math.max(0, this.score[i] + n);
    if (n > 0) this.fx.points(x, y, n);
    while (this.score[i] >= this.bonus[i]!) {
      this.bonus[i]! += EXTRA_LIFE;
      this.boards[i]!.lives++;
      this.o.sound("life");
    }
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.boards.forEach((b, i) => b.update(inputs[i as PlayerIndex]));
    if (this.boards.every((b) => b.phase === "out")) {
      const level = this.reached;
      this.result = pointsResult(t("Land unter!", "All flooded!"), this.score, this.o.players, t(`bis Kanal ${level}`, `reached canal ${level}`));
    }
  }

  // ---- Computer ----

  bot(player: PlayerIndex): PlayerInput {
    const b = this.boards[player];
    const brain = this.brains[player]!;
    if (!b || b.phase !== "play" || b.rush) return IDLE;
    const key = `${b.level} ${b.attempt}`;
    if (brain.key !== key || (brain.stuck > 0 && --brain.stuck === 0)) {
      Object.assign(brain, { key, wait: 30, stuck: 0, routes: planRoutes(b, brain.random) });
    }
    if (brain.wait > 0) {
      brain.wait--;
      return IDLE;
    }
    const { rat } = b;
    const goal = this.target(b, brain);
    if (!goal) return IDLE;
    const dx = Math.sign(goal.x - rat.x);
    const dy = dx ? 0 : Math.sign(goal.y - rat.y);
    if (dx || dy) return { x: dx, y: dy, fire: false, analog: true };
    if (!goal.fire || rat.busy || rat.fired) return IDLE;
    brain.wait = 24 + Math.floor(brain.random() * 30);
    return { x: 0, y: 0, fire: true, analog: true };
  }

  /** Nächstes Feld, auf das die Ratte will, und ob sie dort Feuer drückt. */
  private target(b: Board, brain: Brain): (Spot & { fire: boolean }) | null {
    const { rat, croc, item } = b;
    const pipe = b.queue[0]!;
    const far = (s: Spot) => Math.abs(s.x - rat.x) + Math.abs(s.y - rat.y);
    const legs = brain.routes.flat();
    const onRoute = (s: Spot) => legs.some((l) => l.x === s.x && l.y === s.y);
    if (croc && croc.t < LURK && onRoute(croc)) return { ...croc, fire: false };
    if (item && far(item) < 5) return { ...item, fire: false };
    let best: Spot | null = null;
    let cost = Infinity;
    let missing = false;
    for (const route of brain.routes)
      route.forEach((l, k) => {
        const cell = b.at(l.x, l.y)!;
        if (cell.water.length || Board.through(cell.pipe, l.from) === l.to) return;
        missing = true;
        // Falsches festes Rohr oder etwas im Weg: neu planen.
        if (cell.fixed || cell.block) brain.stuck ||= 1;
        else if (Board.through(pipe, l.from) === l.to && far(l) + k * 0.6 < cost) {
          best = l;
          cost = far(l) + k * 0.6;
        }
      });
    if (best) return { ...(best as Spot), fire: true };
    if (!missing) {
      // Alles liegt: ohne Ausguss dreht er selbst auf, sonst stimmt etwas nicht und er plant neu.
      if (b.endless) return { ...b.flows[0]!.path[0]!, fire: true };
      brain.stuck ||= 30;
      return null;
    }
    // Unpassendes Stück daneben ablegen, notfalls auf ein anderes unpassendes.
    b.cells.forEach((c, n) => {
      const s = { x: n % b.cols, y: Math.floor(n / b.cols) };
      if (c.block || c.drain || c.start !== null || c.fixed || c.water.length || onRoute(s)) return;
      const price = far(s) + (c.pipe ? 6 : 0);
      if (price < cost) {
        best = s;
        cost = price;
      }
    });
    return best && { ...(best as Spot), fire: true };
  }

  // ---- Bild ----

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, this.boards.map((b) => `${b.level} ${b.attempt} ${b.blasts}`).join(), (bg) => this.boards.forEach((b) => paintSite(bg, b, this.o.players)));
    for (const b of this.boards) this.drawBoard(g, b);
    this.fx.draw(g);
  }

  private drawBoard(g: CanvasRenderingContext2D, b: Board): void {
    const { s, canal, rat } = b;
    const { look } = canal;
    const { tick } = this;
    b.cells.forEach((c, n) => {
      const x = b.ox + (n % b.cols) * s;
      const y = b.oy + Math.floor(n / b.cols) * s;
      if (c.pipe) drawPipe(g, c, x, y, s, look, tick);
      if (c.drain) this.drawDrain(g, b, x, y);
    });
    b.flows.forEach((f) => this.drawStart(g, b, f));
    if (b.phase === "play" && !b.rush) for (const p of b.plans) this.drawTarget(g, b, p);
    if (b.duck) DUCK.draw(g, b.px(b.duck.x) + 2, b.py(b.duck.y) + Math.sin(tick / 16) * 1.2);
    if (b.item && !(b.item.t < 160 && b.item.t % 16 > 9)) {
      const [x, y] = [b.px(b.item.x), b.py(b.item.y) + Math.sin(tick / 14) * 1.5];
      frame(g, tick % 30 < 15 ? "#ffe27a" : "#fffdf0", x - 8, y - 8, 16, 16);
      rect(g, "#4a3a68", x - 7, y - 7, 14, 14);
      ICONS[b.item.kind].draw(g, x, y);
    }
    if (b.croc) this.drawCroc(g, b, b.croc);
    if (b.phase !== "out") this.drawRat(g, b, rat);
    if (b.clock > 0) {
      g.globalAlpha = 0.16 + Math.sin(tick / 10) * 0.05;
      rect(g, "#a4e4ff", b.ox, b.oy, b.cols * s, b.rows * s);
      g.globalAlpha = 1;
    }
    if (b.leak && b.phase === "lost") this.drawFlood(g, b, b.leak);
    if (b.phase === "out") this.drawOut(g, b);
    this.drawPanel(g, b);
  }

  /** Startrohr mit Ventilrad; davor steht groß, in wie vielen Sekunden das Wasser kommt. */
  private drawStart(g: CanvasRenderingContext2D, b: Board, f: Flow): void {
    const { s } = b;
    const { x, y, from, to } = f.path[0]!;
    const [cx, cy] = [b.px(x), b.py(y)];
    const { look } = b.canal;
    const mask = 1 << to;
    g.drawImage(pipeStamp(s, bits(from, to), look.pipe, mask), b.ox + x * s, b.oy + y * s);
    if (f.path.length > 1 || f.p > 0) g.drawImage(waterStamp(s, from, to, f.path.length > 1 ? 1 : f.p, look.water), b.ox + x * s, b.oy + y * s);
    const r = Math.round(s * 0.36);
    disc(g, "#1c1018", cx, cy, r + 1);
    disc(g, "#e2402c", cx, cy, r);
    disc(g, "#8f1a0d", cx, cy, r - 2);
    const waiting = f.path.length === 1 && f.wait > 0;
    if (waiting) {
      const seconds = Math.ceil(f.wait / 60);
      drawNumber(g, seconds, cx + 0.5, cy, s > 24 ? 2 : 1, seconds <= 5 && this.tick % 20 < 10 ? "#ff9a7a" : "#fffdf0");
    } else {
      // Offenes Rad dreht sich
      const a = this.tick / 9;
      for (let k = 0; k < 4; k++) rect(g, "#ffd0b0", cx + Math.cos(a + (k * Math.PI) / 2) * (r - 4) - 1, cy + Math.sin(a + (k * Math.PI) / 2) * (r - 4) - 1, 2, 2);
      rect(g, "#ffe27a", cx - 1, cy - 1, 3, 3);
    }
    // Tropfen am Hahn, je später desto mehr
    if (waiting && f.wait < 400 && this.tick % 24 < 14) rect(g, look.water[0], cx + DX[to] * s * 0.6 - 1, cy + DY[to] * s * 0.6 + (this.tick % 24) / 4 - 1, 2, 3);
    if (b.endless && b.phase === "play" && !b.rush && b.plans[0]!.length >= b.canal.need && this.tick % 40 < 26) this.arrows(g, cx, cy - s * 0.62);
  }

  /** Doppelpfeil: vorspulen. */
  private arrows(g: CanvasRenderingContext2D, x: number, y: number): void {
    for (const dx of [-6, 1]) for (let k = 0; k < 5; k++) {
      rect(g, "#1c1018", x + dx + k, y - 5 + k, 2, 11 - k * 2);
      rect(g, "#ffe27a", x + dx + k, y - 4 + k, 1, 9 - k * 2);
    }
  }

  /** Ausguss: rote Lampe und Deckel, bis genug Rohre liegen, dann grün. */
  private drawDrain(g: CanvasRenderingContext2D, b: Board, x: number, y: number): void {
    const { s } = b;
    const [cx, cy] = [x + s / 2, y + s / 2];
    const r = Math.round(s * 0.42);
    const open = b.plans.every((p) => p.length >= b.canal.need);
    disc(g, "#1c1018", cx, cy, r + 1);
    disc(g, open ? "#5ac85a" : "#d4402c", cx, cy, r);
    disc(g, "#b8b4c4", cx, cy, r - 2);
    disc(g, "#241c30", cx, cy, r - 3);
    if (b.flows.some((f) => f.done)) {
      disc(g, b.canal.look.water[0], cx, cy, r - 4);
      const a = this.tick / 6;
      for (let k = 0; k < 3; k++) rect(g, b.canal.look.water[1], cx + Math.cos(a + k * 2) * (r - 6) - 1, cy + Math.sin(a + k * 2) * (r - 6) - 1, 2, 2);
    } else for (let k = -r + 5; k < r - 3; k += 3) rect(g, open ? "#4a4460" : "#b8b4c4", cx + k - 1, cy - r + 5, 1, r * 2 - 10);
  }

  /** Markiert, wo das nächste Rohr hingehört. */
  private drawTarget(g: CanvasRenderingContext2D, b: Board, p: Plan): void {
    const { s } = b;
    const x = b.ox + p.x * s;
    const y = b.oy + p.y * s;
    if (p.end === "stuck") {
      if (this.tick % 30 < 18) drawBang(g, b.px(p.x - DX[back(p.from)] * 0.5), b.py(p.y - DY[back(p.from)] * 0.5));
      return;
    }
    if (p.end !== "open") return;
    const inset = 2 + Math.floor(this.tick / 12) % 3;
    g.globalAlpha = 0.75;
    corners(g, "#fffdf0", x + inset, y + inset, s - inset * 2, 4);
    // Pfeil von der Seite, aus der das Wasser kommt
    const d = back(p.from);
    const at = s * (0.3 - ((this.tick / 60) % 1) * 0.15);
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = [b.px(p.x) - DX[d] * (at - k), b.py(p.y) - DY[d] * (at - k)];
      rect(g, "#fffdf0", ax - (d % 2 ? 0 : 3 - k), ay - (d % 2 ? 3 - k : 0), d % 2 ? 1 : 7 - k * 2, d % 2 ? 7 - k * 2 : 1);
    }
    g.globalAlpha = 1;
  }

  private drawCroc(g: CanvasRenderingContext2D, b: Board, c: Spot & { t: number }): void {
    const [x, y] = [b.px(c.x), b.py(c.y)];
    if (c.t < LURK) {
      // Taucht langsam auf; der Ring darum wird enger, bis es zuschnappt.
      disc(g, "#14301c", x, y + 5, 8);
      CROC_EYES[c.t % 50 > 42 ? 1 : 0]!.draw(g, x, y + 5 - Math.min(5, c.t / 20));
      const r = 7 + (1 - c.t / LURK) * 12;
      if (c.t % 16 < 11) corners(g, "#ff5a3c", x - r, y - r, r * 2, 5);
      if (c.t % 30 < 20) drawBang(g, x, y - 9);
      return;
    }
    CROC[Math.floor((c.t - LURK) / 7) % 2]!.draw(g, x, y + Math.max(0, c.t - LURK - CHEW + 10));
  }

  private drawRat(g: CanvasRenderingContext2D, b: Board, rat: Board["rat"]): void {
    const { s } = b;
    const x = b.ox + rat.sx * s;
    const y = b.oy + rat.sy * s;
    const cell = b.at(rat.x, rat.y)!;
    if (b.phase === "play" && !b.rush) {
      // So läge das nächste Rohr.
      if (!cell.block && !cell.drain && cell.start === null && !cell.pipe) {
        g.globalAlpha = 0.45;
        g.drawImage(pipeStamp(s, b.queue[0]!.mask, b.queue[0]!.gold ? GOLD : b.canal.look.pipe), Math.round(x), Math.round(y));
        g.globalAlpha = 1;
      }
      frame(g, "#1c1018", x - 2, y - 2, s + 4, s + 4);
      frame(g, TEAM[b.i], x - 1, y - 1, s + 2, s + 2);
      corners(g, "#fffdf0", x - 1, y - 1, s + 2, 5);
    }
    const won = b.phase === "won";
    const walking = Math.abs(rat.x - rat.sx) + Math.abs(rat.y - rat.sy) > 0.1;
    const pose = won || (rat.busy > 0 && rat.busy % 12 > 5) ? 2 : walking && this.tick % 10 < 5 ? 1 : 0;
    const lift = won ? Math.abs(Math.sin(b.t / 8)) * 7 : 0;
    const [rx, ry] = [x + s - 4, y + s - 6];
    g.globalAlpha = 0.35;
    rect(g, "#140a18", rx - 5, ry + 6, 11, 2);
    g.globalAlpha = 1;
    RAT[b.i]![pose]!.draw(g, rx, ry - lift, { flip: rat.flip });
    const { schluessel, bombe } = b.bag;
    if (b.phase === "play" && cell.pipe && !cell.fixed && !cell.water.length && schluessel) ICONS.schluessel.draw(g, x + 5, y + 5);
    if (b.phase === "play" && cell.block && bombe) ICONS.bombe.draw(g, x + 6, y + 6);
  }

  /** Leck: Es spritzt, und die Brühe steigt. */
  private drawFlood(g: CanvasRenderingContext2D, b: Board, leak: { x: number; y: number; to: Dir }): void {
    const [main, light] = b.canal.look.water;
    const [x, y] = [b.px(leak.x + DX[leak.to] / 2), b.py(leak.y + DY[leak.to] / 2)];
    const wide = b.cols * b.s;
    const high = b.rows * b.s;
    for (let k = 0; k < 26; k++) {
      const age = (b.t * 0.7 + k * 5) % 30;
      const spread = ((k * 7) % 11) - 5;
      rect(g, k % 3 ? main : light, clamp(x + (DX[leak.to] * 2.2 + spread * 0.22) * age, b.ox, b.ox + wide - 3), clamp(y + DY[leak.to] * age * 1.6 - age * 1.1 + age * age * 0.06, b.oy, b.oy + high - 3), 3, 3);
    }
    const level = Math.min(high, Math.max(0, b.t - 20) * 1.2);
    this.drawWater(g, b, level, 0.72);
  }

  private drawWater(g: CanvasRenderingContext2D, b: Board, level: number, alpha: number): void {
    const [main, light] = b.canal.look.water;
    const wide = b.cols * b.s;
    const top = b.oy + b.rows * b.s - level;
    if (level <= 0) return;
    g.globalAlpha = alpha;
    rect(g, main, b.ox, top, wide, level);
    g.globalAlpha = 1;
    for (let x = 0; x < wide; x += 6) rect(g, light, b.ox + x, top + Math.sin(this.tick / 12 + x / 9) * 1.5, Math.min(6, wide - x), 2);
  }

  /** Ausgeschieden: Die Ratte treibt im Schwimmring, bis auch die andere fertig ist. */
  private drawOut(g: CanvasRenderingContext2D, b: Board): void {
    const wide = b.cols * b.s;
    this.drawWater(g, b, b.rows * b.s * 0.62, 0.85);
    const x = b.ox + wide / 2 + Math.sin(this.tick / 50) * 24;
    const y = b.oy + b.rows * b.s * 0.38 + Math.sin(this.tick / 20) * 2;
    big(g, RAT[b.i]![0]!, x, y + 8, 3);
    ring(g, x, y + 6, 24);
  }

  /** Rohrschlange, Zähler und Vorräte. */
  private drawPanel(g: CanvasRenderingContext2D, b: Board): void {
    const { s, bag, canal } = b;
    const two = this.o.players === 2;
    const left = b.ox - 6;
    b.queue.forEach((p, k) => {
      const x = two ? left + 4 + k * 24 + (k ? 5 : 0) : 14;
      const y = two ? 3 : 28 + k * 33 + (k ? 7 : 0);
      if (k === 0) {
        frame(g, "#1c1018", x - 3, y - 3, s + 6, s + 6);
        frame(g, TEAM[b.i], x - 2, y - 2, s + 4, s + 4);
      }
      rect(g, k ? "#3a3048" : "#584a68", x, y, s, s);
      drawPipe(g, { pipe: p, water: [], fixed: false, tank: false }, x, y, s, canal.look, this.tick);
    });
    // Fortschritt je Zufluss: geflossen, schon verlegt, noch nötig
    const gx = two ? b.ox : b.ox + 26;
    const gw = two ? b.cols * s : b.cols * s - 26;
    b.flows.forEach((f, k) => {
      const h = b.flows.length > 1 ? 4 : 8;
      const y = (two ? 222 : 8) + k * 5;
      rect(g, "#1c1018", gx - 1, y - 1, gw + 1, h + 1);
      const { length } = b.plans[k]!;
      for (let n = 0; n < canal.need; n++) {
        const [from, to] = [Math.round((n * gw) / canal.need), Math.round(((n + 1) * gw) / canal.need)];
        const wet = n < f.path.length - 1;
        rect(g, wet ? canal.look.water[0] : n < length ? "#fffdf0" : "#5a4c64", gx + from, y, to - from - 1, h - 1);
        if (wet) rect(g, canal.look.water[1], gx + from, y, to - from - 1, 1);
      }
    });
    // So viele Rohre fehlen noch
    const missing = Math.max(0, ...b.plans.map((p) => canal.need - p.length));
    const [nx, ny] = two ? [b.ox + 139, 13] : [b.ox + 10, 13];
    if (missing) drawNumber(g, missing, nx, ny + 0.5, 2, "#fffdf0");
    else tickMark(g, nx, ny);
    // Vorräte
    let at = 0;
    for (const kind of ["schluessel", "band", "bombe"] as const)
      for (let k = 0; k < bag[kind]; k++) {
        const x = two ? b.ox + 5 + at * 11 : 14 + (at % 3) * 14;
        const y = two ? 235 : 201 + Math.floor(at / 3) * 12;
        ICONS[kind].draw(g, x, y);
        at++;
      }
    // Wie lange das Wasser noch wartet
    const wait = b.clock > 0 ? b.clock / CLOCK : Math.max(...b.flows.map((f) => (f.path.length === 1 || f.wait > 0 ? f.wait : 0))) / (PACE[this.o.skill].delay + (b.flows.length - 1) * SECOND * 2);
    if (wait > 0 && b.phase === "play") {
      const x = two ? b.ox + 104 : b.ox + 12;
      const y = two ? 235 : 231;
      const w = two ? 42 : b.cols * s - 12;
      (b.clock > 0 ? ICONS.uhr : DROP).draw(g, x - 6, y);
      rect(g, "#1c1018", x, y - 2, w, 5);
      rect(g, b.clock > 0 ? "#a4e4ff" : wait < 0.2 && this.tick % 20 < 10 ? "#ff7a52" : "#5cc8f0", x + 1, y - 1, (w - 2) * Math.min(1, wait), 3);
    }
  }

  /** Rekord: Fest am goldenen Rohrbrunnen. Sonst steht die Straße unter Wasser, und das Krokodil grinst. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    if (happy) {
      sky(g, ["#2c2050", "#48306c", "#744484", "#a85c8c", "#e08484", "#ffb47c"], 170);
      for (let i = 0; i < 10; i++) {
        const h = 44 + ((i * 37) % 46);
        rect(g, "#4a2c5c", i * 34 - 6, 170 - h, 30, h);
        for (let k = 0; k < 5; k++) if ((i * 3 + k) % 4) rect(g, "#ffd88a", i * 34 + (k % 2) * 11, 178 - h + Math.floor(k / 2) * 13, 5, 7);
      }
      rect(g, "#6a5a78", 0, 168, W, 72);
      for (let y = 0; y < 6; y++) for (let x = -1; x < 12; x++) rect(g, (x + y) % 2 ? "#74648a" : "#7e6e94", x * 32 + (y % 2) * 16, 168 + y * 12, 30, 11);
      // Brunnen: Becken, Rohre, goldenes Klo mit Fontäne
      rect(g, "#1c1018", 90, 186, 140, 32);
      rect(g, "#c4b8cc", 92, 188, 136, 28);
      rect(g, "#e8e0ec", 92, 188, 136, 4);
      rect(g, "#4ac0e0", 98, 192, 124, 9);
      for (let x = 0; x < 124; x += 12) rect(g, "#d8faff", 98 + x + Math.sin(time / 9 + x) * 2, 193 + (x % 3) * 2, 7, 1);
      const [edge, dark, main, light] = GOLD;
      rect(g, edge, 139, 152, 42, 34);
      rect(g, main, 141, 152, 38, 14);
      rect(g, light, 141, 152, 38, 3);
      rect(g, dark, 147, 166, 26, 20);
      rect(g, main, 149, 166, 14, 20);
      rect(g, edge, 135, 146, 50, 8);
      rect(g, light, 137, 148, 46, 4);
      // Spülkasten und Spültaste
      rect(g, edge, 143, 118, 34, 29);
      rect(g, main, 145, 120, 30, 27);
      rect(g, light, 145, 120, 30, 4);
      rect(g, dark, 170, 126, 5, 21);
      rect(g, "#e2402c", 155, 114, 10, 5);
      // Aus beiden Seiten der Schüssel sprudelt es im Bogen ins Becken.
      const jet = Math.min(1, time / 60);
      for (let k = 0; k < 220; k++) {
        const age = (time * 0.022 + k * 0.6180339) % 1;
        const side = (k % 2 ? 1 : -1) * (0.35 + ((k * 29) % 23) / 34);
        const x = 160 + side * (14 + age * 52);
        const y = 150 - Math.sin(age * Math.PI) * 74 * jet * (1.25 - Math.abs(side) * 0.6) + age * 42;
        rect(g, ["#6cd4f0", "#4ab8e0", "#ffffff"][k % 3]!, x, y, 3, 4);
      }
      for (let i = 0; i < n; i++) big(g, RAT[i]![Math.floor(time / 12) % 2 ? 2 : 0]!, n === 2 ? 52 + i * 216 : 52, 226 - hop(time, 24, i * 1.4), 5, { flip: i === 1 });
      if (n === 1) big(g, CROC[Math.floor(time / 16) % 2]!, 268, 226 - hop(time, 8, 1), 4);
      for (let i = 0; i < 3; i++) big(g, DUCK, 116 + i * 44 + Math.sin(time / 25 + i) * 6, 199 + Math.sin(time / 11 + i) * 1.5, 1.6, { flip: i === 2 });
      return;
    }
    sky(g, ["#3a4460", "#48546e", "#58667c", "#6a7a8a", "#7e8e94"], 200);
    for (let i = 0; i < 6; i++) {
      const x = i * 56 - 8;
      rect(g, ["#8a5a5c", "#6e6a84", "#8a7454"][i % 3]!, x, 70 + ((i * 23) % 34), 52, 150);
      for (let k = 0; k < 6; k++) {
        rect(g, "#2c2838", x + 7 + (k % 2) * 22, 82 + ((i * 23) % 34) + Math.floor(k / 2) * 28, 14, 17);
        rect(g, (i + k) % 3 ? "#e8c070" : "#4a4860", x + 8 + (k % 2) * 22, 83 + ((i * 23) % 34) + Math.floor(k / 2) * 28, 12, 15);
      }
    }
    for (let k = 0; k < 60; k++) rect(g, "#a4b4c4", (k * 53 + time) % W, (k * 37 + time * 5) % H, 1, 5);
    const [main, light] = ["#7a9a3c", "#c4dc7a"];
    const top = 236 - Math.min(76, time * 0.9);
    // Gullydeckel auf der Fontäne
    const lid = top - 58 - Math.abs(Math.sin(time / 10)) * 12;
    for (let k = 0; k < 30; k++) rect(g, k % 3 ? main : light, 244 + ((k * 7) % 22), lid + 6 + ((k * 17 + time * 3) % Math.max(1, top - lid)), 4, 9);
    rect(g, "#1c1018", 236, lid, 40, 8);
    rect(g, "#8a8698", 238, lid + 1, 36, 3);
    for (let i = 0; i < n; i++) {
      const x = (n === 2 ? 66 + i * 84 : 100) + Math.sin(time / 40 + i) * 8;
      const y = top + Math.sin(time / 18 + i * 2) * 3;
      big(g, RAT[i]![0]!, x, y + 4, 5, { flip: i === 1 });
      ring(g, x, y - 8, 38);
    }
    rect(g, main, 0, top + 12, W, H);
    for (let x = 0; x < W; x += 8) rect(g, light, x, top + 11 + Math.sin(time / 14 + x / 14) * 2, 8, 2);
    big(g, CROC[Math.floor(time / 22) % 2]!, 205 + Math.sin(time / 60) * 60, top + 52, 3);
    DUCK.draw(g, 20 + ((time * 0.4) % 300), top + 7 + Math.sin(time / 9));
    for (let k = 0; k < 8; k++) rect(g, light, (k * 47 + time * 0.3) % W, top + 28 + ((k * 13) % 44), 14, 1);
  }
}

// ---- Wegplanung des Computers ----

/** Kürzester Weg von einem offenen Rohrende zum Ausguss oder, ohne Ausguss, zu einem entfernten Feld. */
function shortest(b: Board, start: Leg, taken: Set<number>, random: () => number): Route | null {
  interface Node { x: number; y: number; from: Dir; to: Dir; prev: Node | null }
  const seen = new Set<number>();
  const nodes: Node[] = [{ ...start, prev: null }];
  const { endless } = b;
  let last: Node | null = null;
  for (let k = 0; k < nodes.length; k++) {
    const node = nodes[k]!;
    const next = b.beside(node.x, node.y, node.to);
    if (!next) continue;
    const cell = b.at(next.x, next.y)!;
    if (cell.drain) {
      last = node;
      break;
    }
    const n = next.y * b.cols + next.x;
    if (cell.block || cell.start !== null || cell.water.length || taken.has(n) || seen.has(n)) continue;
    const from = back(node.to);
    const exits = cell.fixed ? [Board.through(cell.pipe, from)].filter((d) => d !== null) : DIRS.filter((d) => d !== from);
    if (!exits.length) continue;
    seen.add(n);
    // Mischen, damit nicht jeder Weg gleich aussieht
    if (exits.length > 1) exits.push(...exits.splice(0, Math.floor(random() * exits.length)));
    for (const to of exits) nodes.push({ ...next, from, to, prev: node });
  }
  if (endless) last = nodes[nodes.length - 1 - Math.floor(random() * Math.min(20, nodes.length - 1))] ?? null;
  const route: Route = [];
  for (let node = last; node?.prev; node = node.prev) route.unshift({ x: node.x, y: node.y, from: node.from, to: node.to });
  return last ? route : null;
}

/** Verlängert einen Weg um Schlenker, bis er lang genug ist: Aus einer Kante werden drei. */
function lengthen(b: Board, route: Route, taken: Set<number>, want: number, random: () => number): void {
  const free = (s: Spot | null) => {
    const cell = s && b.at(s.x, s.y);
    return !!cell && !cell.block && !cell.drain && cell.start === null && !cell.fixed && !cell.water.length && !taken.has(s.y * b.cols + s.x) && !route.some((l) => l.x === s.x && l.y === s.y);
  };
  for (let tries = 0; route.length < want && tries < 200; tries++) {
    const k = Math.floor(random() * (route.length - 1));
    const [one, two] = [route[k], route[k + 1]];
    if (!one || !two || b.at(one.x, one.y)!.fixed || b.at(two.x, two.y)!.fixed) continue;
    const d = one.to;
    const q = ((d + (random() < 0.5 ? 1 : 3)) % 4) as Dir;
    const c = b.beside(one.x, one.y, q);
    const e = b.beside(two.x, two.y, q);
    // Rückweg in dasselbe Rohr geht nicht, und beide neuen Felder müssen nebeneinander liegen.
    if (!c || !e || !free(c) || !free(e) || one.from === q || two.to === q) continue;
    const link = b.beside(c.x, c.y, d);
    if (link?.x !== e.x || link.y !== e.y) continue;
    one.to = q;
    two.from = q;
    route.splice(k + 1, 0, { ...c, from: back(q), to: d }, { ...e, from: back(d), to: back(q) });
  }
}

/** Je Zufluss ein Weg, der lang genug ist und keinem anderen in die Quere kommt. */
export function planRoutes(b: Board, random: () => number): Route[] {
  let routes: Route[] = [];
  for (let tries = 0; tries < 40; tries++) {
    const taken = new Set<number>();
    routes = [];
    let good = true;
    // Mal ist der eine, mal der andere Zufluss zuerst dran.
    const order = b.flows.map((_, k) => k);
    if (tries % 2) order.reverse();
    for (const k of order) {
      const f = b.flows[k]!;
      if (f.done) continue;
      const need = b.canal.need - (f.path.length - 1);
      const route = shortest(b, f.path.at(-1)!, taken, random);
      if (!route) {
        good = false;
        continue;
      }
      lengthen(b, route, taken, need + (b.endless ? 4 : 0), random);
      if (route.length < need) good = false;
      for (const l of route) taken.add(l.y * b.cols + l.x);
      routes.push(route);
    }
    if (good) return routes;
  }
  return routes;
}

// ---- Malen ----

const stamps = new Map<string, HTMLCanvasElement>();
/** Kleines Bild aus einer Farbformel je Pixel, nur einmal gemalt. */
function stamp(key: string, s: number, color: (x: number, y: number) => string | null): HTMLCanvasElement {
  const hit = stamps.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const fill = color(x + 0.5, y + 0.5);
      if (fill) rect(g, fill, x, y, 1, 1);
    }
  stamps.set(key, c);
  return c;
}

/** Lage eines Pixels im Rohr von from nach to: Abstand zur Mittellinie, Lichtseite, Strecke 0..1. */
function lane(s: number, from: Dir, to: Dir, x: number, y: number): { d: number; lit: boolean; t: number } {
  const m = s / 2;
  const upright = from % 2 === 0;
  if (from % 2 === to % 2) {
    const d = upright ? x - m : y - m;
    const along = (upright ? y : x) / s;
    return { d: Math.abs(d), lit: d < 0, t: from === 0 || from === 3 ? along : 1 - along };
  }
  const cx = from === 1 || to === 1 ? s : 0;
  const cy = from === 2 || to === 2 ? s : 0;
  const [dx, dy] = [x - cx, y - cy];
  const r = Math.hypot(dx, dy);
  const turn = Math.atan2(Math.abs(dy), Math.abs(dx)) / (Math.PI / 2);
  return { d: Math.abs(r - m), lit: (dx + dy) * Math.sign(r - m) < 0, t: upright ? turn : 1 - turn };
}
/** Punkt auf der Mittellinie. */
function lanePoint(s: number, from: Dir, to: Dir, t: number): Spot {
  const m = s / 2;
  if (from % 2 === to % 2) return { x: m + DX[to] * (t - 0.5) * s, y: m + DY[to] * (t - 0.5) * s };
  const right = from === 1 || to === 1;
  const low = from === 2 || to === 2;
  const a = (from % 2 === 0 ? t : 1 - t) * (Math.PI / 2);
  return { x: right ? s - Math.cos(a) * m : Math.cos(a) * m, y: low ? s - Math.sin(a) * m : Math.sin(a) * m };
}

/** Rohrstück mit zwei Öffnungen und Glasfenster; Kreuzungen sind zwei übereinander. ends: an diesen Öffnungen sitzt ein Flansch. */
function pipeStamp(s: number, mask: number, colors: readonly string[], ends = mask): HTMLCanvasElement {
  const key = `${s} ${mask} ${ends} ${colors[2]}`;
  const [edge, dark, main, light] = colors as readonly [string, string, string, string];
  const r = s * 0.27;
  const part = (m: number, x: number, y: number): string | null => {
    const [from, to] = DIRS.filter((d) => m & (1 << d)) as [Dir, Dir];
    const { d, lit, t: along } = lane(s, from, to, x, y);
    const near = Math.min(along, 1 - along) * s;
    const flange = near < s * 0.14 && ends & (1 << (along < 0.5 ? from : to));
    if (d < r * 0.42) return flange ? dark : "#2a2030";
    const outer = r + (flange ? 2 : 0);
    if (d > outer) return null;
    if (d > outer - 1.1 || (flange && near > s * 0.14 - 1)) return edge;
    return d < r * 0.62 ? dark : lit ? (d > r * 0.72 && d < outer - 1.6 ? light : main) : flange ? main : dark;
  };
  return stamp(key, s, (x, y) => (mask === CROSS ? (part(EW, x, y) ?? part(NS, x, y)) : part(mask, x, y)));
}

function waterStamp(s: number, from: Dir, to: Dir, p: number, [main, light]: readonly [string, string]): HTMLCanvasElement {
  const step = Math.round(p * 14);
  return stamp(`w${s} ${from} ${to} ${step} ${main}`, s, (x, y) => {
    const { d, lit, t: along } = lane(s, from, to, x, y);
    if (d >= s * 0.135 || along > step / 14) return null;
    return along > step / 14 - 0.09 || (lit && d > s * 0.06) ? light : main;
  });
}

function drawPipe(g: CanvasRenderingContext2D, c: Pick<Cell, "pipe" | "water" | "fixed" | "tank">, x: number, y: number, s: number, look: Look, tick: number): void {
  const pipe = c.pipe!;
  const colors = pipe.gold ? GOLD : c.fixed ? IRON : look.pipe;
  g.globalAlpha = 0.28;
  g.drawImage(pipeStamp(s, pipe.mask, ["#120a18", "#120a18", "#120a18", "#120a18"]), x + 1, y + 2);
  g.globalAlpha = 1;
  g.drawImage(pipeStamp(s, pipe.mask, colors), x, y);
  // Bei Kreuzungen liegt das waagrechte Rohr oben.
  for (const w of [...c.water].sort((a, b) => (a.from % 2) - (b.from % 2))) {
    g.drawImage(waterStamp(s, w.from, w.to, w.p, look.water), x, y);
    if (pipe.mask === CROSS && w.from % 2 === 0) {
      // Das senkrechte Wasser verschwindet unter dem oberen Rohr.
      const h = Math.round(s * 0.58);
      const top = Math.round((s - h) / 2);
      g.drawImage(pipeStamp(s, EW, colors), 0, top, s, h, x, y + top, s, h);
    }
    // Blasen treiben mit.
    for (let k = 0; k < 2; k++) {
      const at = (tick / 40 + k / 2) % 1;
      if (at > w.p || (pipe.mask === CROSS && w.from % 2 === 0 && Math.abs(at - 0.5) < 0.3)) continue;
      const spot = lanePoint(s, w.from, w.to, at);
      rect(g, look.water[1], x + spot.x - 1, y + spot.y - 1, 2, 2);
    }
  }
  const m = s / 2;
  if (c.tank) {
    const r = Math.round(s * 0.38);
    disc(g, IRON[0], x + m, y + m, r + 1);
    disc(g, IRON[2], x + m, y + m, r);
    disc(g, "#2a2030", x + m, y + m, r - 2);
    const fill = c.water[0]?.p ?? 0;
    for (let k = -r + 2; k < r - 2; k++) {
      if (k < r - 2 - fill * (r - 2) * 2) continue;
      const half = Math.floor(Math.sqrt((r - 2) ** 2 - (k + 0.5) ** 2));
      rect(g, k % 5 === Math.floor(tick / 12) % 5 ? look.water[1] : look.water[0], x + m - half, y + m + k, half * 2, 1);
    }
    rect(g, "#fffdf0", x + m - r / 2, y + m - r / 2, 2, 3);
  }
  if (pipe.way !== null) {
    // Einbahnschild: Pfeil in Fließrichtung
    disc(g, "#14307a", x + m, y + m, Math.round(s * 0.27));
    const d = pipe.way;
    for (let k = 0; k < 4; k++) rect(g, "#fffdf0", x + m + DX[d] * (3 - k) - (d % 2 ? 0.5 : k + 0.5), y + m + DY[d] * (3 - k) - (d % 2 ? k + 0.5 : 0.5), d % 2 ? 1 : k * 2 + 1, d % 2 ? k * 2 + 1 : 1);
  }
  if (pipe.gold && !c.water.length) {
    const k = Math.floor(tick / 9) % 9;
    if (k < 3) {
      rect(g, "#ffffff", x + s * 0.3 - k, y + s * 0.3, k * 2 + 1, 1);
      rect(g, "#ffffff", x + s * 0.3, y + s * 0.3 - k, 1, k * 2 + 1);
    }
  }
}

function disc(g: CanvasRenderingContext2D, color: string, cx: number, cy: number, r: number): void {
  for (let y = -r; y < r; y++) {
    const half = Math.round(Math.sqrt(r * r - (y + 0.5) ** 2));
    rect(g, color, cx - half, cy + y, half * 2, 1);
  }
}
function frame(g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  rect(g, color, x, y, w, 1);
  rect(g, color, x, y + h - 1, w, 1);
  rect(g, color, x, y, 1, h);
  rect(g, color, x + w - 1, y, 1, h);
}
/** Vier Ecken eines Quadrats. */
function corners(g: CanvasRenderingContext2D, color: string, x: number, y: number, s: number, len: number): void {
  for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    rect(g, color, x + cx * (s - len), y + cy * (s - 1), len, 1);
    rect(g, color, x + cx * (s - 1), y + cy * (s - len), 1, len);
  }
}
/** Ausrufezeichen: Hier geht es nicht weiter. */
function drawBang(g: CanvasRenderingContext2D, x: number, y: number): void {
  rect(g, "#1c1018", x - 3, y - 6, 6, 12);
  rect(g, "#ff5a3c", x - 2, y - 5, 4, 6);
  rect(g, "#ff5a3c", x - 2, y + 2, 4, 3);
}
function tickMark(g: CanvasRenderingContext2D, x: number, y: number): void {
  for (let k = 0; k < 9; k++) rect(g, "#8af06a", x - 6 + k, y + (k < 3 ? k : 5 - k), 2, 4);
}
/** Rettungsring, die Vorderseite liegt vor der Ratte. */
function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let k = -r; k < r; k += 2) {
    const y0 = y + Math.sqrt(1 - (k / r) ** 2) * r * 0.2;
    const h = r * 0.34;
    rect(g, "#1c1018", x + k, y0 - 1, 2, h + 2);
    rect(g, Math.floor((k + r) / (r / 3)) % 2 ? "#fffdf0" : "#ff7a3c", x + k, y0, 2, h);
  }
}

/** Mauer ringsum, Boden mit Feldern, Hindernisse und offene Ränder. */
function paintSite(g: CanvasRenderingContext2D, b: Board, players: 1 | 2): void {
  const { look } = b.canal;
  const two = players === 2;
  const x0 = two ? b.i * 160 : 0;
  const width = two ? 160 : W;
  const [wall, joint] = look.wall;
  rect(g, joint, x0, 0, width, H);
  g.save();
  g.beginPath();
  g.rect(x0, 0, width, H);
  g.clip();
  for (let y = 0; y < H / 8; y++)
    for (let x = -1; x < width / 16 + 1; x++) {
      rect(g, wall, x0 + x * 16 + (y % 2) * 8, y * 8, 15, 7);
      if ((x * 7 + y * 5) % 6 === 0) {
        g.globalAlpha = 0.35;
        rect(g, joint, x0 + x * 16 + (y % 2) * 8, y * 8, 15, 7);
        g.globalAlpha = 1;
      }
    }
  g.restore();
  // Dunkle Tafeln für Schlange und Anzeigen
  if (two) {
    rect(g, "#241a30", x0 + 2, 0, 156, 26);
    rect(g, "#241a30", x0 + 2, 219, 156, 21);
    if (b.i) rect(g, "#140c1c", x0 - 1, 0, 3, H);
  } else {
    rect(g, "#241a30", 6, 22, 46, 198);
    rect(g, "#4a3c58", 6, 22, 46, 2);
    rect(g, "#241a30", b.ox - 4, 4, 260, 17);
    rect(g, "#241a30", b.ox - 4, 225, 260, 13);
  }
  const { s } = b;
  const [wide, high] = [b.cols * s, b.rows * s];
  rect(g, "#140c1c", b.ox - 3, b.oy - 3, wide + 6, high + 6);
  rect(g, joint, b.ox - 2, b.oy - 2, wide + 4, high + 4);
  b.cells.forEach((c, n) => {
    const [cx, cy] = [n % b.cols, Math.floor(n / b.cols)];
    const [x, y] = [b.ox + cx * s, b.oy + cy * s];
    paintFloor(g, look, cx, cy, x, y, s);
    if (!c.block) return;
    // Sockel mit dem, was hier herumsteht
    rect(g, "#140c1c", x + 1, y + 2, s - 1, s - 2);
    rect(g, joint, x + 1, y + 1, s - 2, s - 2);
    rect(g, wall, x + 1, y + 1, s - 3, s - 4);
    g.globalAlpha = 0.3;
    rect(g, "#140c1c", x + 3, y + 3, s - 7, s - 8);
    g.globalAlpha = 1;
    big(g, look.thing, x + s / 2, y + s / 2 + (look.thing.h / 2) * (two ? 1 : 2) - 1, two ? 1 : 2);
  });
  // Offene Ränder: Torbogen mit Pfeil auf beiden Seiten
  const gate = (x: number, y: number, d: Dir) => {
    rect(g, "#140c1c", x - (d % 2 ? 3 : s * 0.36), y - (d % 2 ? s * 0.36 : 3), d % 2 ? 6 : s * 0.72, d % 2 ? s * 0.72 : 6);
    for (let k = 0; k < 4; k++) rect(g, "#ffe27a", x + DX[d] * (k - 1.5) - (d % 2 ? 0 : 3.5 - k), y + DY[d] * (k - 1.5) - (d % 2 ? 3.5 - k : 0), d % 2 ? 1 : 7 - k * 2, d % 2 ? 7 - k * 2 : 1);
  };
  for (const y of b.open.rows) {
    gate(b.ox - 3, b.py(y), 3);
    gate(b.ox + wide + 3, b.py(y), 1);
  }
  for (const x of b.open.cols) {
    gate(b.px(x), b.oy - 3, 0);
    gate(b.px(x), b.oy + high + 3, 2);
  }
}

function paintFloor(g: CanvasRenderingContext2D, look: Look, cx: number, cy: number, x: number, y: number, s: number): void {
  const [light, dark] = look.ground;
  const odd = (cx + cy) % 2;
  rect(g, odd ? light : dark, x, y, s, s);
  const shade = (a: number, dx: number, dy: number, w: number, h: number, color = "#140c1c") => {
    g.globalAlpha = a;
    rect(g, color, x + dx, y + dy, w, h);
    g.globalAlpha = 1;
  };
  const n = (cx * 7 + cy * 13) % 11;
  switch (look.floor) {
    case "fliesen":
      shade(0.22, 1, 1, s - 2, 1, "#ffffff");
      shade(0.12, s / 2, 0, 1, s);
      shade(0.12, 0, s / 2, s, 1);
      if (n === 3) shade(0.25, 4, 5, 5, 1, "#ffffff");
      break;
    case "bretter":
      for (let k = 0; k < s; k += 7) shade(0.25, 0, k, s, 1);
      shade(0.3, (n * 5) % s, 7 * (n % 3), 1, 7);
      if (n % 4 === 0) shade(0.3, 8, 10, 4, 2);
      break;
    case "gras":
      for (let k = 0; k < 7; k++) shade(0.4, (n * 3 + k * 8) % (s - 2), (n * 5 + k * 11) % (s - 4), 1, 3, k % 2 ? "#8ac05a" : "#2c5424");
      if (n === 5) {
        shade(1, 8, 8, 3, 3, "#fffdf0");
        shade(1, 9, 9, 1, 1, "#ffd23c");
      }
      break;
    case "stein":
      shade(0.25, 0, s / 2, s, 1);
      shade(0.25, (cy % 2 ? 0.3 : 0.7) * s, 0, 1, s / 2);
      shade(0.25, (cy % 2 ? 0.7 : 0.3) * s, s / 2, 1, s / 2);
      shade(0.14, 1, 1, s - 3, 1, "#ffffff");
      break;
    case "blech":
      for (const [a, c] of [[2, 2], [s - 4, 2], [2, s - 4], [s - 4, s - 4]] as const) shade(0.35, a, c, 2, 2, "#c4dce4");
      if (n < 3) for (let k = 0; k < 4; k++) shade(0.3, 7, 6 + k * 3, s - 14, 1);
      break;
    case "sand":
      for (let k = 0; k < 6; k++) shade(0.3, (n * 7 + k * 9) % (s - 3), (n * 3 + k * 13) % (s - 2), 2, 1, k % 2 ? "#140c1c" : "#ffe8b0");
      break;
    case "tafel":
      shade(0.2, 2, 2, s - 4, 1, "#ffffff");
      shade(0.2, 2, 2, 1, s - 4, "#ffffff");
      shade(0.25, 2, s - 3, s - 4, 1);
      shade(0.25, s - 3, 2, 1, s - 4);
      break;
  }
  shade(0.22, 0, s - 1, s, 1);
  shade(0.22, s - 1, 0, 1, s);
}
