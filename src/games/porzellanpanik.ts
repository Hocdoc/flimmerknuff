import { t } from "../i18n";
import { clamp, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const COLS = 13;
const BW = 22;
const BH = 11;
const LEFT = (W - COLS * BW) / 2;
const TOP = 26;
/** Innenkanten des Geschirrschranks. */
const EDGE = 10;
const LID = 14;
const TRAY_Y = 222;
const R = 3;
/** Je Schwierigkeit: Tempo des Flummis, halbe Breite des Tabletts, wie oft aus Geschirr etwas herausfällt. */
const LEVELS = [
  { speed: 1.9, half: 24, drop: 0.24 },
  { speed: 2.3, half: 20, drop: 0.18 },
  { speed: 2.8, half: 16, drop: 0.14 },
] as const;
const MAX_SPEED = 4.2;
/** So lange klebt der Flummi höchstens am Tablett. */
const HOLD = 240;
export const MAX_BALLS = 6;
/** Prallt ein Flummi so lange nur an Wänden und Pfannen ab, bekommt er einen Schubs. */
const BORED = 600;
const LONG = 900;
/** So lange zerschlägt ein Eisenflummi alles, statt abzuprallen; so lange ist ein eingeseiftes Tablett glitschig. */
const IRON_TIME = 420;
const SOAP_TIME = 480;
/** In manchen Schränken stapft nebenan ein Elefant: alle STOMP Schritte rutscht das Geschirr ein Fach tiefer, bis LOWEST. */
export const STOMP = 900;
const LOWEST = 158;
/** Hier spannt die Maus ihr Seil. */
export const ROPE = 172;
const MOUSE_POINTS = 150;

/** Geschirr: Teller, Tassen und Schüsseln in Farben; die Suppenschüssel springt erst, die Pfanne hält alles aus.
 * Aus der Vase fällt immer etwas heraus, der Schnellkochtopf explodiert und reißt alles ringsum mit, auch Pfannen. */
const WARE = {
  w: { color: "#fffdf0", dark: "#c9c3d6", accent: "#5e97ff", points: 10, hits: 1 },
  b: { color: "#8fb8f0", dark: "#4a78c0", accent: "#fffdf0", points: 20, hits: 1 },
  g: { color: "#8fd6a4", dark: "#4a9a68", accent: "#fffdf0", points: 30, hits: 1 },
  r: { color: "#f08a78", dark: "#b8443a", accent: "#ffe27a", points: 40, hits: 1 },
  y: { color: "#ffd86a", dark: "#c9922a", accent: "#d4301c", points: 50, hits: 1 },
  s: { color: "#d8a0d8", dark: "#8a5a96", accent: "#fffdf0", points: 80, hits: 2 },
  v: { color: "#5fc0c4", dark: "#2f7f8a", accent: "#fffdf0", points: 60, hits: 1 },
  x: { color: "#b9bfcc", dark: "#6f7688", accent: "#d4301c", points: 70, hits: 1 },
  p: { color: "#4a4358", dark: "#2a2433", accent: "#8a839c", points: 0, hits: Infinity },
} as const;
type Ware = keyof typeof WARE;

/** Schrank je Aussehen: Rückwand, Muster, Holz dunkel, mittel, hell. */
const LOOKS = {
  petrol: ["#24454f", "#2c525e", "#5a3015", "#7a4a2a", "#a9764c"],
  wein: ["#4f2436", "#5e2d42", "#3f2012", "#6a3a20", "#99623a"],
  wald: ["#2b4a38", "#355a45", "#5b4425", "#86683c", "#b8945a"],
  nacht: ["#262a4c", "#31365e", "#2e2440", "#4d3d66", "#79669a"],
  flieder: ["#4c3f62", "#594a73", "#6a5648", "#cfc0a8", "#f1e6d2"],
  karamell: ["#5c4028", "#6b4b30", "#33201a", "#573529", "#87584a"],
  himmel: ["#2f5578", "#3a648a", "#8a8f9a", "#d5dae2", "#ffffff"],
} as const;
type Look = keyof typeof LOOKS;

/** elefant: das Geschirr sinkt mit der Zeit. maus: sie kommt besonders oft. */
export const SHELVES: { name: string; look: Look; elefant?: true; maus?: true; rows: readonly string[] }[] = [
  { name: t("Sonntagsgeschirr", "Sunday Best"), look: "petrol", rows: ["yyyyyyyyyyyyy", "rrrrrrrrrrrrr", "ggggggggggggg", "bbbbbbbbbbbbb", "wwwwwwwwwwwww"] },
  { name: t("Tassenturm", "Cup Tower"), look: "wein", rows: ["......y......", ".....rrr.....", "....ggggg....", "...bbbbbbb...", "..wwwwwwwww..", ".bbbbbbbbbbb.", "sssssssssssss"] },
  { name: t("Schachbrett", "Checkerboard"), look: "wald", rows: ["r.r.r.r.r.r.r", ".y.y.y.y.y.y.", "g.g.g.g.g.g.g", ".b.b.b.b.b.b.", "r.r.r.r.r.r.r", ".y.y.y.y.y.y.", "w.w.w.w.w.w.w"] },
  { name: t("Teekanne", "Teapot"), look: "flieder", rows: ["......y......", "....sssss....", "gg.ggggggg.gg", ".ggggggggggg.", "..ggrrrrrgg.g", "..ggrrrrrgggg", "...ggggggg...", "....wwwww...."] },
  { name: t("Pfannenregal", "Pan Rack"), look: "karamell", rows: ["bbbbbbbbbbbbb", "wwwwwwwwwwwww", "pp..rrrrr..pp", "....yyyyy....", "gggg.....gggg", "..pp.....pp..", "wwwwwwwwwwwww"] },
  { name: t("Zwei Schränke", "Two Cabinets"), look: "himmel", rows: ["sssss...sssss", "ybbby...ybbby", "ybrby...ybrby", "ybbby...ybbby", "yyyyy...yyyyy", "......p......", "wwwww...wwwww"] },
  { name: t("Fischplatte", "Fish Platter"), look: "petrol", rows: ["....bbbbb....", "g..bbbbbbbb..", "gg.bbbbbbybb.", ".ggbbbbbbbbbb", "gg.bbbbbbbrr.", "g..bbbbbbbb..", "....sssss...."] },
  { name: t("Polterabend", "Wedding Eve"), look: "nacht", rows: [".rr.......rr.", "rrrr.....rrrr", "rrrrr...rrrrr", "prrrrrrrrrrrp", "..rrrrrrrrr..", "...sssssss...", "....rrrrr....", "......r......"] },
  { name: t("Vasensammlung", "Vase Collection"), look: "wein", rows: ["v.v.v.v.v.v.v", "wwwwwwwwwwwww", "bbbbbbbbbbbbb", ".v.v.v.v.v.v.", "ggggggggggggg"] },
  { name: t("Dampfküche", "Steam Kitchen"), look: "karamell", rows: ["wwwwwwwwwwwww", "wwxwwwxwwwxww", "bbbbbbbbbbbbb", "bbbbxbbbxbbbb", "ggggggggggggg", "ggxgggxgggxgg"] },
  { name: t("Elefantenbesuch", "Elephant Visit"), look: "himmel", elefant: true, rows: ["yyyyyyyyyyyyy", "..bbbbbbbbb..", "ggggg...ggggg", "..wwwwwwwww.."] },
  { name: t("Christbaum", "Christmas Tree"), look: "wald", rows: ["......y......", ".....ggg.....", "....grggg....", "...gggyggg...", "..gbggggrgg..", ".gggggvggggg.", "ggrgggggggbgg", "......p......"] },
  { name: t("Mauseloch", "Mouse Hole"), look: "flieder", maus: true, rows: ["ggggggggggggg", "gggg.....gggg", "ggg.vvvvv.ggg", "ggg..yyy..ggg", "ggg.......ggg", "wwwwwwwwwwwww"] },
  { name: t("Herzkasten", "Heart Cabinet"), look: "nacht", rows: [".rrr.....rrr.", "rrrrr...rrrrr", "rrrrrrrrrrrrr", ".rrrrrvrrrrr.", "..rrrrrrrrr..", "...rrrrrrr...", "....rrrrr....", "......r......"] },
  { name: t("Tresor", "Safe"), look: "petrol", rows: ["p.yyyyyyyyy.p", "p.yvyyxyyvy.p", "p.yyyyyyyyy.p", "p...........p", "ppp..www..ppp"] },
  { name: t("Kaffeekränzchen", "Coffee Party"), look: "karamell", maus: true, rows: ["..w..w..w....", "bbbbbbbbbb...", "bbbbbbbbbbbb.", "bbrrrrrrbb.bb", "bbrrrrrrbb.bb", "bbbbbbbbbbbb.", ".bbbbbbbb....", "sssssssssss.."] },
  { name: t("Schlangenlinie", "Serpentine"), look: "wald", rows: ["bbbbbbbbbbbbb", "............b", "bbbbbbbbbbbbb", "b............", "rrrrrrrrrrrrr", "............r", "ggggggggggggg"] },
  { name: t("Grinsekatze", "Grinning Cat"), look: "wein", maus: true, rows: ["y...........y", "yyy.......yyy", ".yyyyyyyyyyy.", ".yypyyyyypyy.", ".yyyyyryyyyy.", ".yryyyyyyyry.", "..yyrrrrryy..", "...yyyyyyy..."] },
  { name: t("Elefantenherde", "Elephant Herd"), look: "nacht", elefant: true, rows: ["sssssssssssss", "x.x.x.x.x.x.x", "rrrrrrrrrrrrr", "w.w.w.w.w.w.w"] },
  { name: t("Hochzeitstafel", "Wedding Banquet"), look: "himmel", rows: ["yvyvyvyvyvyvy", "sssssssssssss", "rrxrrrxrrrxrr", "p.p.p.p.p.p.p", "ggggggggggggg", "bxbbbbxbbbbxb", "wwwwwwwwwwwww"] },
];

/** breit: großes Tablett. honig: Flummi bleibt kleben. drei: drei Flummis. ruhe: langsamer. erbsen: mit Feuer schießen. herz: ein Leben.
 * eisen: zerschlägt alles, ohne abzuprallen. tuch: fängt einen Flummi auf. trinkgeld: doppelte Punkte. seife: lieber nicht auffangen, das Tablett wird glitschig. */
export const EXTRAS = ["breit", "honig", "drei", "ruhe", "erbsen", "herz", "eisen", "tuch", "trinkgeld", "seife"] as const;
type Extra = (typeof EXTRAS)[number];
const LUCK: readonly Extra[] = ["breit", "breit", "honig", "honig", "drei", "drei", "drei", "ruhe", "ruhe", "erbsen", "erbsen", "herz", "eisen", "eisen", "tuch", "tuch", "trinkgeld", "trinkgeld", "seife", "seife"];

const ICONS: Record<Extra, Sprite> = {
  breit: new Sprite([".........", "..t...t..", ".tt...tt.", "ttttttttt", ".tt...tt.", "..t...t.."], { t: "#2350b8" }),
  honig: new Sprite(["..kkkkk..", ".yyyyyyy.", ".yywwyyy.", ".ywyyyyy.", ".yyyyyyy.", "..yyyyy.."], { k: "#7a4219", y: "#e0951c", w: "#fff0c2" }),
  drei: new Sprite(["...rr....", "...rr....", ".........", "gg.....bb", "gg.....bb"], { r: "#d4301c", g: "#2f8f5a", b: "#2350b8" }),
  ruhe: new Sprite(["...kkk...", "..kkskk..", "..kskkk.f", ".ffkkkfff", "fffffffff"], { k: "#a8602a", s: "#f0b98a", f: "#5a9a48" }),
  erbsen: new Sprite(["....g....", "...ggg...", "....g....", "g...g...g", "gg.....gg", "g.......g"], { g: "#3f8a3a" }),
  herz: new Sprite([".rr..rr.", "rwrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rrrr..", "...rr..."], { r: "#d4301c", w: "#ffb3a0" }),
  eisen: new Sprite(["..kkkk..", ".kkwwkk.", "kkwwkkkk", "kkwkkkkk", "kkkkkkkk", ".kkkkkk.", "..kkkk.."], { k: "#3a3548", w: "#b4b1bd" }),
  tuch: new Sprite(["rwrwrwrwr", "wrwrwrwrw", "rwrwrwrwr", "wrwrwrwrw", "rwrwrwrwr", "w.w.w.w.w"], { r: "#d4301c", w: "#f3b0a4" }),
  trinkgeld: new Sprite(["..oooo..", ".oyyyyo.", "oyyooyyo", "oyoyyyyo", "oyyooyyo", ".oyyyyo.", "..oooo.."], { o: "#a8702a", y: "#ffd23c" }),
  seife: new Sprite([".b..b....", "...b..b..", ".ppppppp.", "pwwpppppp", "ppppppppd", "pppppppdd", ".ddddddd."], { p: "#f08ab0", w: "#ffffff", d: "#b8527a", b: "#7fb8e0" }),
};
/** Geschirr von vorn, je Sorte eine eigene Form. c, d, a: Farben aus WARE. */
const SHAPES: Record<Ware, readonly string[]> = {
  w: mirror(["....ccccccc", "..chhhhhhhh", ".chaaccccaa", "chhccdddddd", "chaacdhhhhh", "chhccdddddd", ".chaaccccaa", "..ccccccccc", "..ddddddddd", "....ddddddd"]),
  b: ["..hcccccccccccccc....", "..hcccccccccccccc....", "..hcccaccaccaccccddd.", "..hccaaaaaaaaacccd.d.", "..hcccaccaccaccccd.d.", "...hcccccccccccccddd.", "...ccccccccccccdd....", "....cccccccccddd.....", "dddddddddddddddddddd.", "..ddddddddddddddddd.."],
  g: mirror(["ddddddddddd", "chccccccccc", "chcaacccaac", "cccaaaccaaa", "cccaacccaac", ".cccccccccc", "..ccccccccc", "...cccccccc", "....ddddddd", ".....dddddd"]),
  r: [".........dd..........", "......ccccccccc......", "cc...hcccccccccc.ddd.", ".cc.hcccaaacccccdd.dd", ".ccchccaacaacccccc..d", "..cccccaaaaacccccc..d", "..ccccccaaacccccccdd.", "...cccccccccccccccd..", "....cccccccccccdd....", "....ddddddddddddd...."],
  y: mirror([".........aa", "........ccc", ".....cccccc", "....chhcccc", "...chhccccc", "...chcccccc", "..cchcccccc", "..ccccccccc", "ddddddddddd", ".dddddddddd"]),
  s: mirror([".........dd", ".....dddddd", "...cccccccc", "..chhcccccc", "ddddddddddd", "dcchcaaccca", "dcccaaaacaa", ".ccccaaccca", "..ccccccccd", "....ddddddd"]),
  v: ["...f..gf..g..f..g....", "..fyf.fyf..fyf.g.....", "...g..gfg.g.f.g......", ".....cccccccccc......", "......cccccccc.......", ".....hcccaaccccd.....", "....hccaaaaaaccdd....", "....hcccaaaaccccd....", ".....ccccccccccd.....", ".......dddddd........"],
  x: mirror(["..........a", ".........kk", "...dddddddd", "..chhcccccc", "kkchccccccc", "k.chccccaaa", "kkchccccahh", "..chccccaaa", "..ccccccccc", "...dddddddd"]),
  p: [".....................", ".ddddddddddd.........", "dcccccccccccd........", "dcacccccccccd........", "dcacccccccccddkkkkkkk", "dcccccccccccddkkkkkkk", "dcccccccccccd........", "ddcccccccccdd........", ".ddddddddddd.........", "....................."],
};
const DISHES = Object.fromEntries(Object.entries(SHAPES).map(([k, rows]) => [k, new Sprite(rows, { c: WARE[k as Ware].color, d: WARE[k as Ware].dark, a: WARE[k as Ware].accent, h: "#ffffff", k: k === "p" ? "#a8602a" : "#2a2433", f: "#f08a78", y: "#ffd23c", g: "#5a9a48" })])) as Record<Ware, Sprite>;
/** Seiltänzerin mit Balancierstange und Käse. */
const MOUSE = [
  [".....gg.gg.....", ".....gpgpg.....", "......ggggg....", "......gegen....", "t....gggggg....", ".t..gggggg.....", "bbbbbbbbbbbbbbb", "..ttgggggg.....", "....gg..gg.....", "....p....p....."],
  [".....gg.gg.....", ".....gpgpg.....", "......ggggg....", "......gegen....", ".t...gggggg....", "..t.gggggg.....", "bbbbbbbbbbbbbbb", "..ttgggggg.....", ".....gggg......", ".....p..p......"],
].map((rows) => new Sprite(rows, { g: "#b8b0c0", p: "#f0a0b0", e: "#2a1420", n: "#d4301c", t: "#d88a9a", b: "#e0b060" }));
const FANT = new Sprite(
  ["......gggggggg..........", "....gggggggggggg.gggg...", "...ggggggggggggggggggg..", "..gggggggggggddddggggggg", "..ggggggggggddddddggeggg", ".gggggggggggddddddggeggg", ".gggggggggggdddddddggggg", "gggggggggggggdddddgggggg", "g.gggggggggggddddgwwgggg", "g.ggggggggggggggggwwwggg", "..gggggggggggggg....wggg", "..ggggggggggggg......ggg", "..gggggggggggg.......ggg", "..gggg...ggggg......ggg.", "..gggg...gggg....g.ggg..", "..gggg...gggg....gggg...", "..kkkk...kkkk..........."],
  { g: "#9a94a8", d: "#7a7490", e: "#2a1420", w: "#fffdf0", k: "#5d5568" },
);
const CUP = new Sprite(mirror(["wwwwwwww", ".wbwbwbw", ".wwwwwww", "..wwwwww", "...wwwww", "dddddddd", ".ddddddd"]), { w: "#fffdf0", b: "#5e97ff", d: "#c9c3d6" });

export interface Brick { x: number; y: number; ware: Ware; hits: number }
export interface Ball { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; held: number; at: number; dull: number; iron?: number }
interface Tray { x: number; half: number; long: number; honey: number; peas: number; reload: number; fired: boolean; soap: number; double: number; v: number }

export class Porzellanpanik implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  bricks: Brick[] = [];
  balls: Ball[] = [];
  trays: Tray[] = [];
  drops: { x: number; y: number; extra: Extra }[] = [];
  /** Ein Geschirrtuch unter den Tabletts rettet den nächsten Flummi. */
  cloth = false;
  mouse: { x: number; dir: 1 | -1 } | null = null;
  private nextMouse = 0;
  /** Schritte, seit das Geschirr zuletzt gerutscht ist. */
  private calm = 0;
  private wall = new Backdrop();
  private china = new Backdrop();
  private peas: { x: number; y: number; owner: PlayerIndex }[] = [];
  private pause = 0;
  /** Wo der letzte Flummi heruntergefallen ist. */
  private lastX = 0;
  private tick = 0;
  private fx = new Particles();
  private mind = [0, 1].map(() => ({ aim: 0, ball: null as Ball | null, up: false }));

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = o.start ?? 1;
    this.startLevel(0);
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Schrank", "Cabinet")} ${this.level}` };
  }

  private get speed(): number {
    // Jeder Schrank ist etwas schneller als der vorige.
    return Math.min(LEVELS[this.o.skill].speed + (this.level - 1) * 0.08, 3.4);
  }

  private active(i: number): boolean {
    return this.lives[i as PlayerIndex] > 0;
  }

  private startLevel(server: PlayerIndex): void {
    const { rows } = this.shelf;
    this.bricks = rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === "." ? [] : [{ x: LEFT + x * BW, y: TOP + y * BH, ware: c as Ware, hits: WARE[c as Ware].hits }])));
    this.trays = Array.from({ length: this.o.players }, (_, i) => this.newTray(i));
    this.peas = [];
    this.drops = [];
    this.mouse = null;
    this.nextMouse = this.mousePause();
    this.calm = 0;
    this.serve(server);
  }

  private get shelf(): (typeof SHELVES)[number] {
    return SHELVES[(this.level - 1) % SHELVES.length]!;
  }

  private mousePause(): number {
    return (this.shelf.maus ? 240 : 800) + this.o.random() * 600;
  }

  private newTray(i: number): Tray {
    return { x: this.o.players === 1 ? W / 2 : i ? W * 0.72 : W * 0.28, half: LEVELS[this.o.skill].half, long: 0, honey: 0, peas: 0, reload: 0, fired: true, soap: 0, double: 0, v: 0 };
  }

  private serve(i: PlayerIndex): void {
    this.balls = [{ x: this.trays[i]!.x, y: TRAY_Y - R, vx: 0, vy: 0, owner: i, held: HOLD, at: 6, dull: 0 }];
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    if (this.result) return;
    this.tick++;
    this.trays.forEach((p, i) => this.active(i) && this.moveTray(p, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.pause > 0) {
      if (--this.pause === 0) {
        this.level++;
        this.startLevel(this.active(0) ? 0 : 1);
        this.o.sound("level");
      }
      return;
    }
    this.balls = this.balls.filter((b) => this.moveBall(b));
    this.movePeas();
    this.moveDrops();
    this.moveMouse();
    if (this.shelf.elefant) this.stomp();
    if (!this.bricks.some((b) => b.ware !== "p")) {
      this.pause = 80;
      this.balls = [];
      this.drops = [];
      this.peas = [];
      this.o.sound("win");
    } else if (!this.balls.length) this.lose(this.nearest(this.lastX));
  }

  private moveTray(p: Tray, i: PlayerIndex, input: PlayerInput): void {
    const base = LEVELS[this.o.skill].half;
    if (p.long > 0) p.long--;
    if (p.honey > 0) p.honey--;
    if (p.peas > 0) p.peas--;
    if (p.reload > 0) p.reload--;
    if (p.soap > 0) p.soap--;
    if (p.double > 0) p.double--;
    p.half += clamp((p.long > 0 ? base * 1.55 : base) - p.half, -1, 1);
    // Zwei Tabletts schieben sich nicht aneinander vorbei.
    const other = this.trays[1 - i];
    const both = other && this.active(1 - i);
    const min = both && i === 1 ? other.x + other.half + p.half + 1 : EDGE + p.half;
    const max = both && i === 0 ? other.x - other.half - p.half - 1 : W - EDGE - p.half;
    // Mit Seife schlittert das Tablett hinterher.
    p.v += (clamp(input.x * 1.3, -1, 1) * 4.2 - p.v) * (p.soap > 0 ? 0.09 : 1);
    const to = p.x + p.v;
    p.x = clamp(to, Math.min(min, W - EDGE - p.half), Math.max(max, EDGE + p.half));
    if (p.x !== to) p.v = 0;
    if (p.soap > 0 && this.tick % 7 === 0) this.fx.puff(p.x + (Math.random() - 0.5) * p.half * 2, TRAY_Y + 2, this.tick % 2 ? "#ffffff" : "#bfe0f5", 3, 0, -0.4, 22);
    const press = input.fire && !p.fired;
    p.fired = input.fire;
    for (const b of this.balls) {
      if (b.held <= 0 || b.owner !== i) continue;
      b.x = clamp(p.x + b.at, EDGE + R, W - EDGE - R);
      if (press || --b.held <= 0) this.launch(b, p);
    }
    if (input.fire && p.peas > 0 && p.reload === 0) {
      for (const side of [-1, 1]) this.peas.push({ x: p.x + side * (p.half - 4), y: TRAY_Y - 4, owner: i });
      p.reload = 16;
      this.o.sound("shoot");
    }
  }

  private launch(b: Ball, p: Tray): void {
    b.held = 0;
    this.bounceOff(b, p, this.speed);
  }

  /** Außen am Tablett fliegt der Flummi flacher weg, in der Mitte steil. */
  private bounceOff(b: Ball, p: Tray, speed: number): void {
    const angle = clamp((b.x - p.x) / (p.half + R), -1, 1) * 1.08;
    b.vx = Math.sin(angle) * speed;
    b.vy = -Math.cos(angle) * speed;
    b.y = TRAY_Y - R;
    b.dull = 0;
    this.o.sound("bounce");
  }

  /** false = heruntergefallen. */
  private moveBall(b: Ball): boolean {
    if (b.held > 0) return true;
    if (b.iron) b.iron--;
    if (this.tick % 3 === 0) this.fx.puff(b.x, b.y, b.iron ? "#8a839c" : this.color(b), 2, 0, 0, b.iron ? 12 : 9);
    // In kleinen Schritten, damit auch ein schneller Flummi nichts überspringt.
    const steps = Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) / 1.5);
    for (let n = 0; n < steps; n++) {
      b.x += b.vx / steps;
      if (b.x < EDGE + R || b.x > W - EDGE - R) {
        b.x = clamp(b.x, EDGE + R, W - EDGE - R);
        b.vx *= -1;
      }
      const side = this.brickAt(b);
      if (side && !this.pierce(b, side)) {
        b.x -= b.vx / steps;
        b.vx *= -1;
        this.hit(side, b.owner, b);
      }
      b.y += b.vy / steps;
      if (b.y < LID + R) {
        b.y = LID + R;
        b.vy = Math.abs(b.vy);
      }
      const flat = this.brickAt(b);
      if (flat && !this.pierce(b, flat)) {
        b.y -= b.vy / steps;
        b.vy *= -1;
        this.hit(flat, b.owner, b);
      }
      if (b.vy > 0 && b.y > TRAY_Y - R && b.y < TRAY_Y + 5) {
        const i = this.trays.findIndex((p, k) => this.active(k) && Math.abs(b.x - p.x) < p.half + R);
        if (i >= 0) {
          const p = this.trays[i]!;
          b.owner = i as PlayerIndex;
          this.bounceOff(b, p, Math.min(Math.hypot(b.vx, b.vy) * 1.012, MAX_SPEED));
          if (p.honey > 0) Object.assign(b, { held: HOLD, at: b.x - p.x, vx: 0, vy: 0 });
          return true;
        }
      }
    }
    if (this.cloth && b.vy > 0 && b.y > H - 9) {
      this.cloth = false;
      b.y = H - 9;
      b.vy *= -1;
      this.fx.burst(b.x, H - 6, ["#d4301c", "#fffdf0"], 26, 2.4);
      this.o.sound("flap");
    }
    if (++b.dull > BORED) this.nudge(b);
    if (b.y < H + 6) return true;
    this.lastX = b.x;
    return false;
  }

  /** Der Eisenflummi fliegt durch alles außer Pfannen einfach hindurch. */
  private pierce(b: Ball, k: Brick): boolean {
    if (!b.iron || k.ware === "p") return false;
    b.dull = 0;
    this.smash(k, b.owner);
    return true;
  }

  /** Immer dieselbe Bahn zwischen Pfannen und Wand: ein Schubs in eine andere Richtung. */
  private nudge(b: Ball): void {
    const speed = Math.hypot(b.vx, b.vy);
    const angle = 0.35 + this.o.random() * 0.7;
    b.vx = Math.sin(angle) * speed * (this.o.random() < 0.5 ? -1 : 1);
    b.vy = Math.cos(angle) * speed * (Math.sign(b.vy) || 1);
    b.dull = 0;
  }

  private brickAt(b: { x: number; y: number }): Brick | undefined {
    return this.bricks.find((k) => b.x + R > k.x && b.x - R < k.x + BW && b.y + R > k.y && b.y - R < k.y + BH);
  }

  private hit(k: Brick, owner: PlayerIndex, ball?: Ball): void {
    if (k.ware === "p") return this.o.sound("tick");
    if (ball) ball.dull = 0;
    if (--k.hits > 0) return this.o.sound("clink");
    this.smash(k, owner);
  }

  private smash(first: Brick, owner: PlayerIndex): void {
    const queue = [first];
    for (const k of queue) {
      const ware = WARE[k.ware];
      const x = k.x + BW / 2;
      const y = k.y + BH / 2;
      this.earn(owner, ware.points, x, y);
      this.fx.burst(x, y, [ware.color, ware.dark, "#ffffff"], 13, 1.9, 0.07);
      if (k.ware === "x") {
        this.fx.burst(x, y, ["#ffffff", "#ffe27a", "#ff8a3c"], 34, 3.4);
        for (const n of this.bricks) if (!queue.includes(n) && Math.abs(n.x - k.x) < BW * 1.5 && Math.abs(n.y - k.y) < BH * 1.5) queue.push(n);
      }
      if (k.ware === "v" || (k.ware !== "p" && this.drops.length < 3 && this.o.random() < LEVELS[this.o.skill].drop)) this.drop(x, y);
    }
    this.bricks = this.bricks.filter((n) => !queue.includes(n));
    this.o.sound(queue.some((k) => k.ware === "x") ? "boom" : "shatter");
  }

  private drop(x: number, y: number): void {
    this.drops.push({ x, y, extra: LUCK[Math.floor(this.o.random() * LUCK.length)]! });
  }

  private earn(owner: PlayerIndex, points: number, x: number, y: number): void {
    if (!points) return;
    const double = this.trays[owner]!.double > 0;
    this.score[owner] += double ? points * 2 : points;
    this.fx.points(x, y, double ? points * 2 : points, double ? "#ffd23c" : "#fffdf0");
  }

  /** Eine Maus balanciert übers Seil; wer sie anstupst, bekommt Punkte und ihr Päckchen. */
  private moveMouse(): void {
    const m = this.mouse;
    if (!m) {
      if (--this.nextMouse > 0) return;
      const dir = this.o.random() < 0.5 ? 1 : -1;
      this.mouse = { x: dir > 0 ? EDGE - 8 : W - EDGE + 8, dir };
      return;
    }
    m.x += m.dir * 0.75;
    const near = (p: { x: number; y: number }) => Math.abs(p.x - m.x) < 10 && Math.abs(p.y - ROPE + 5) < 9;
    const by = this.balls.find((b) => b.held <= 0 && near(b)) ?? this.peas.find(near);
    if (by) {
      this.earn(by.owner, MOUSE_POINTS, m.x, ROPE - 12);
      this.drop(m.x, ROPE);
      this.fx.burst(m.x, ROPE - 5, ["#b8b0c0", "#ffd23c", "#ffffff"], 18, 2);
      this.o.sound("coin");
    } else if (m.x > EDGE - 10 && m.x < W - EDGE + 10) return;
    this.mouse = null;
    this.nextMouse = this.mousePause();
  }

  private stomp(): void {
    this.calm++;
    if (this.calm === STOMP - 60) this.o.sound("warn");
    if (this.calm < STOMP) return;
    const sunk = this.bricks.map((k) => ({ ...k, y: k.y + BH }));
    if (sunk.some((k) => k.y + BH > LOWEST)) return;
    // Kein Geschirr auf einen Flummi fallen lassen: dann kurz warten.
    if (this.balls.some((b) => sunk.some((k) => b.x + R + 2 > k.x && b.x - R - 2 < k.x + BW && b.y + R + 2 > k.y && b.y - R - 2 < k.y + BH))) return;
    this.bricks = sunk;
    this.calm = 0;
    this.o.sound("crunch");
    for (let x = EDGE + 8; x < W - EDGE; x += 16) this.fx.puff(x, LID + 2, "#a9764c", 3, 0, 0.8, 26);
  }

  private nearest(x: number): PlayerIndex {
    if (!this.active(1)) return 0;
    if (!this.active(0)) return 1;
    return Math.abs(x - this.trays[0]!.x) <= Math.abs(x - this.trays[1]!.x) ? 0 : 1;
  }

  /** Zu zweit verliert ein Leben, wer dem letzten Flummi näher war. */
  private lose(i: PlayerIndex): void {
    this.lives[i]--;
    this.mouse = null;
    this.nextMouse = this.mousePause();
    this.o.sound("boom");
    this.fx.burst(this.trays[i]!.x, TRAY_Y, ["#ffe27a", TEAM[i]], 24, 2);
    if (this.lives[0] + this.lives[1] <= 0) return this.end();
    this.drops = [];
    this.peas = [];
    this.trays = this.trays.map((p, k) => ({ ...this.newTray(k), x: p.x }));
    const next = this.active(i) ? i : ((1 - i) as PlayerIndex);
    this.serve(next);
  }

  private movePeas(): void {
    this.peas = this.peas.filter((p) => {
      p.y -= 5;
      if (p.y < LID) return false;
      const k = this.bricks.find((n) => p.x > n.x && p.x < n.x + BW && p.y > n.y && p.y < n.y + BH);
      if (!k) return true;
      this.hit(k, p.owner);
      return false;
    });
  }

  private moveDrops(): void {
    this.drops = this.drops.filter((d) => {
      d.y += 1.1;
      const i = this.trays.findIndex((p, k) => this.active(k) && Math.abs(d.x - p.x) < p.half + 7 && Math.abs(d.y - TRAY_Y) < 8);
      if (i >= 0) this.take(d.extra, i as PlayerIndex);
      return i < 0 && d.y < H + 8;
    });
  }

  take(extra: Extra, i: PlayerIndex): void {
    const p = this.trays[i]!;
    if (extra === "seife") {
      p.soap = SOAP_TIME;
      this.fx.burst(p.x, TRAY_Y - 4, ["#f08ab0", "#ffffff"], 20, 1.8);
      return this.o.sound("splash");
    }
    this.earn(i, 100, p.x, TRAY_Y - 12);
    this.fx.burst(p.x, TRAY_Y - 4, ["#ffe27a", "#ffffff"], 16, 1.6);
    this.o.sound(extra === "herz" ? "life" : extra === "trinkgeld" ? "coin" : "power");
    if (extra === "breit") p.long = LONG;
    else if (extra === "honig") p.honey = LONG;
    else if (extra === "erbsen") p.peas = LONG / 2;
    else if (extra === "herz") this.lives[i]++;
    else if (extra === "tuch") this.cloth = true;
    else if (extra === "trinkgeld") p.double = LONG;
    else if (extra === "eisen") for (const b of this.balls) b.iron = IRON_TIME;
    else if (extra === "ruhe")
      for (const b of this.balls) {
        const f = (this.speed * 0.75) / (Math.hypot(b.vx, b.vy) || 1);
        b.vx *= f;
        b.vy *= f;
      }
    else {
      const b = this.balls.find((n) => n.held <= 0);
      if (!b) return;
      for (const turn of [-0.5, 0.5])
        if (this.balls.length < MAX_BALLS) this.balls.push({ ...b, vx: b.vx * Math.cos(turn) - b.vy * Math.sin(turn), vy: b.vx * Math.sin(turn) + b.vy * Math.cos(turn) });
    }
  }

  private end(): void {
    const [a, b] = this.score;
    const total = a + b;
    const text = this.o.players === 2 ? t(`Rot ${a}, Blau ${b}: zusammen ${total} Punkte`, `Red ${a}, Blue ${b}: ${total} points together`) : t(`${total} Punkte bis Schrank ${this.level}`, `${total} points, reached cabinet ${this.level}`);
    this.result = { title: t("Scherbenhaufen!", "Smashed to bits!"), text, record: total };
  }

  /** Wo der Flummi auf Höhe des Tabletts ankommt, Geschirr nicht mitgerechnet. */
  private landing(b: Ball): number {
    const span = W - 2 * (EDGE + R);
    const raw = b.x - EDGE - R + (b.vx / b.vy) * (TRAY_Y - R - b.y);
    const m = ((raw % (2 * span)) + 2 * span) % (2 * span);
    return EDGE + R + (m > span ? 2 * span - m : m);
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.trays[player];
    const mind = this.mind[player]!;
    if (!me || !this.active(player)) return { x: 0, y: 0, fire: false, analog: true };
    const partner = this.trays.length === 2 && this.active(1 - player) ? this.trays[1 - player]! : null;
    const falling = this.balls.filter((b) => b.held <= 0 && b.vy > 0).sort((a, b) => (TRAY_Y - a.y) / a.vy - (TRAY_Y - b.y) / b.vy);
    const ball = falling.find((b) => !partner || Math.abs(this.landing(b) - me.x) <= Math.abs(this.landing(b) - partner.x));
    // Je Anflug neu entscheiden, mit welcher Stelle er trifft, damit die Bahnen abwechseln.
    if (ball && (mind.ball !== ball || mind.up)) mind.aim = (this.o.random() - 0.5) * 1.75;
    mind.ball = ball ?? mind.ball;
    mind.up = !ball;
    const drop = this.drops.find((d) => d.extra !== "seife" && d.y > 120 && (!ball || (TRAY_Y - ball.y) / ball.vy > 70));
    const goal = drop ? drop.x : ball ? this.landing(ball) - mind.aim * me.half : partner ? (player ? W * 0.72 : W * 0.28) : W / 2;
    const held = this.balls.some((b) => b.held > 0 && b.held < HOLD - 40 && b.owner === player);
    return { x: clamp((goal - me.x - (me.soap > 0 ? me.v * 9 : 0)) / 9, -0.77, 0.77), y: 0, fire: (held || me.peas > 0) && this.tick % 20 < 10, analog: true };
  }

  /** Rekord: ein wackliger Tassenturm auf dem Tablett. Sonst steht der Elefant im Porzellanladen. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    rect(g, "#4f7f8a", 0, 0, W, H);
    for (let x = 0; x < W; x += 32) rect(g, "#578a95", x, 0, 16, H);
    rect(g, "#7a4a2a", 0, 196, W, H);
    rect(g, "#a9764c", 0, 196, W, 4);
    if (happy) {
      const count = 7;
      const sway = Math.sin(time / 24);
      for (let k = count - 1; k >= 0; k--) {
        const fall = Math.min(1, Math.max(0, (time - 10 - k * 14) / 18));
        if (fall > 0) big(g, CUP, W / 2 + sway * k * k * 0.75, 196 - k * 20 - (1 - fall) * 220, 3);
      }
      rect(g, "#c9c3d6", W / 2 - 62, 196, 124, 6);
      rect(g, "#fffdf0", W / 2 - 62, 196, 124, 2);
      const ball = hop(time, 40);
      for (const [i, x] of [40, 280].entries()) {
        rect(g, "#5f381f", x - 12, 214, 24, 3);
        rect(g, TEAM[i as PlayerIndex], x - 9, 199 - ball, 18, 12);
        rect(g, TEAM[i as PlayerIndex], x - 6, 196 - ball, 12, 18);
        rect(g, "#ffffff", x - 5, 199 - ball, 5, 5);
      }
      return;
    }
    // Regale mit den letzten heilen Tassen
    for (const y of [54, 100]) {
      rect(g, "#5a3015", 14, y, W - 28, 5);
      for (const [n, x] of [34, 286].entries()) {
        const fall = Math.max(0, time - 60 - n * 60 - y);
        big(g, CUP, x + fall * (n ? -0.3 : 0.3), Math.min(204, y + (fall * fall) / 26), 1.6, { steps: Math.min(4, fall / 5) * (n ? -1 : 1) });
      }
    }
    const walk = 2 + 4.5 * grow(time, 60);
    big(g, FANT, W / 2 + Math.sin(time / 40) * 10, 214 - Math.abs(Math.sin(time / 12)) * 5, walk, { flip: Math.cos(time / 40) < 0 });
    for (let i = 0; i < 70; i++) {
      const x = (i * 47) % W;
      const y = 206 + ((i * 29) % 30);
      const jolt = Math.abs(Math.sin(time / 12)) < 0.2 ? 2 : 0;
      rect(g, ["#fffdf0", "#8fb8f0", "#f08a78", "#c9c3d6"][i % 4]!, x, y - jolt, 3 + (i % 4), 2 + (i % 3));
    }
  }

  private color(b: Ball): string {
    return this.o.players === 2 ? ["#ff8a6a", "#7fb0ff"][b.owner]! : "#ffc24b";
  }

  /** Rückwand mit Tapete und der Rahmen des Schranks. */
  private paintWall(g: CanvasRenderingContext2D): void {
    const { look } = this.shelf;
    const [wall, pattern, dark, wood, light] = LOOKS[look];
    rect(g, wall, 0, 0, W, H);
    if (look === "petrol" || look === "karamell") for (let y = 30; y < H; y += 24) rect(g, pattern, EDGE, y, W - EDGE * 2, 12);
    else if (look === "wein" || look === "flieder") for (let x = EDGE; x < W - EDGE; x += 20) {
      rect(g, pattern, x, LID, 10, H);
      for (let y = 24; y < H; y += 20) rect(g, pattern, x + 14, y + (x % 40 ? 10 : 0), 3, 3);
    }
    else if (look === "wald") for (let y = 18; y < H; y += 16) for (let x = 16 + (y % 32 === 2 ? 0 : 12); x < W - EDGE; x += 24) {
      rect(g, pattern, x, y, 6, 2);
      rect(g, pattern, x + 2, y - 2, 2, 6);
    }
    else if (look === "himmel") for (let y = LID; y < H; y += 20) for (let x = EDGE + (y % 40 === LID ? 0 : 20); x < W - EDGE; x += 40) rect(g, pattern, x, y, 20, 20);
    else for (let i = 0; i < 70; i++) rect(g, i % 6 ? pattern : "#8f86b8", 14 + ((i * 67) % 292), 18 + ((i * 41) % 216), i % 6 ? 3 : 2, i % 6 ? 3 : 2);
    // Der Rahmen wirft Schatten in den Schrank.
    g.globalAlpha = 0.28;
    rect(g, "#0c0a18", EDGE, LID, W - EDGE * 2, 6);
    rect(g, "#0c0a18", EDGE, LID, 5, H);
    g.globalAlpha = 1;
    for (const x of [0, W - EDGE]) {
      rect(g, wood, x, 0, EDGE, H);
      rect(g, light, x + 2, 0, 3, H);
      rect(g, dark, x === 0 ? EDGE - 1 : x, LID, 1, H);
      // Scharniere
      for (const y of [44, 190]) {
        rect(g, "#c9963c", x + 1, y, 8, 12);
        rect(g, "#ffe27a", x + 2, y + 1, 2, 10);
        for (const dy of [2, 8]) rect(g, "#7a5220", x + 6, y + dy, 1, 1);
      }
    }
    rect(g, wood, 0, 0, W, LID);
    rect(g, light, 0, 3, W, 4);
    rect(g, dark, EDGE, LID - 2, W - EDGE * 2, 2);
    // Zahnleiste und ein Wappenteller in der Mitte
    for (let x = 12; x < W - 12; x += 10) rect(g, dark, x, 9, 5, 2);
    rect(g, dark, W / 2 - 13, 0, 26, 13);
    rect(g, light, W / 2 - 12, 0, 24, 12);
    DISHES.w.draw(g, W / 2, 6);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.wall.draw(g, this.level, (b) => this.paintWall(b));
    // Vor dem nächsten Elefantenschritt zittert das Geschirr.
    const shake = this.shelf.elefant && this.calm > STOMP - 60 && this.calm <= STOMP && this.tick % 6 < 3 ? 1 : 0;
    const { length } = this.bricks;
    const damage = this.bricks.reduce((n, k) => n + (k.ware === "s" ? k.hits : 0), 0);
    this.china.draw(g, `${this.level} ${length} ${damage} ${this.bricks[0]?.y} ${shake}`, (b) => {
      for (const k of this.bricks) this.drawBrick(b, k, shake);
    });
    for (const k of this.bricks) if (k.ware === "x" && this.tick % 40 < 24) rect(g, "#ffffff", k.x + 9 + ((this.tick >> 2) % 3), k.y - 1 - ((this.tick % 40) >> 2), 2, 2);
    if (this.mouse) {
      const { x, dir } = this.mouse;
      rect(g, "#d8c08a", EDGE, ROPE, W - EDGE * 2, 1);
      rect(g, "#ffd23c", x - 3, ROPE - 13, 6, 3);
      rect(g, "#c9922a", x + 1, ROPE - 12, 1, 1);
      MOUSE[(this.tick >> 3) % 2]!.draw(g, x, ROPE - 5, { flip: dir < 0 });
    }
    if (this.cloth) for (let x = EDGE; x < W - EDGE; x += 6) for (const row of [0, 1]) rect(g, (x / 6 + row) % 2 < 1 ? "#d4301c" : "#fffdf0", x, H - 6 + row * 3 + Math.sin(this.tick / 14 + x / 24), 6, 3);
    for (const d of this.drops) {
      const bad = d.extra === "seife";
      const y = d.y + (this.tick % 24 < 12 ? 0 : 1);
      rect(g, bad ? "#7a1f3a" : "#5a3015", d.x - 8, y - 7, 16, 13);
      rect(g, bad ? "#ffd0de" : "#fff3c4", d.x - 7, y - 6, 14, 11);
      ICONS[d.extra].draw(g, d.x, y - 1);
      // Kleiner Fallschirm
      rect(g, bad ? "#d4301c" : "#fffdf0", d.x - 6, y - 15, 12, 3);
      rect(g, bad ? "#d4301c" : "#fffdf0", d.x - 4, y - 17, 8, 2);
      for (const s of [-6, 5]) rect(g, "#c9c3d6", d.x + s, y - 12, 1, 5);
    }
    for (const p of this.peas) {
      rect(g, "#8fd65a", p.x - 2, p.y - 2, 4, 4);
      rect(g, "#dff5b0", p.x - 1, p.y - 2, 1, 1);
    }
    const [, , , , light] = LOOKS[this.shelf.look];
    this.trays.forEach((p, i) => {
      if (!this.active(i)) return;
      const left = p.x - p.half;
      const w = p.half * 2;
      rect(g, "#0f1826", left + 2, TRAY_Y + 7, w - 4, 2);
      rect(g, TEAM[i as PlayerIndex], left, TRAY_Y, w, 6);
      rect(g, i ? "#6f96ea" : "#ff7a5e", left + 7, TRAY_Y + 3, w - 14, 1);
      rect(g, p.honey > 0 ? "#ffc24b" : p.soap > 0 ? "#f8b0cc" : "#fffdf0", left + 1, TRAY_Y, w - 2, 2);
      if (p.honey > 0) for (let n = 0; n < 4; n++) rect(g, "#e0951c", left + 8 + n * ((w - 16) / 4), TRAY_Y + 2, 2, 2 + ((this.tick >> 4) + n) % 3);
      if (p.double > 0) for (const x of [-6, 0, 6]) rect(g, this.tick % 20 < 10 ? "#ffd23c" : "#fff3c4", p.x + x - 1, TRAY_Y + 3, 3, 2);
      // Weiße Handschuhe an den Griffen
      for (const x of [left - 1, left + w - 6]) {
        rect(g, "#fffdf0", x, TRAY_Y + 1, 7, 6);
        rect(g, "#c9c3d6", x + 2, TRAY_Y + 5, 3, 2);
      }
      if (p.peas > 0) for (const x of [left + 3, left + w - 6]) {
        rect(g, "#66b765", x, TRAY_Y - 4, 3, 5);
        rect(g, light, x, TRAY_Y - 5, 3, 1);
      }
    });
    for (const b of this.balls) {
      const c = b.iron ? "#4a4560" : this.color(b);
      const s = b.iron ? 1 : 0;
      rect(g, c, b.x - 3 - s, b.y - 2 - s, 6 + s * 2, 4 + s * 2);
      rect(g, c, b.x - 2 - s, b.y - 3 - s, 4 + s * 2, 6 + s * 2);
      if (b.iron) rect(g, "#b4b1bd", b.x - 3, b.y - 3, 3, 2);
      else rect(g, "#ffffff", b.x - 1, b.y - 2, 2, 2);
    }
    this.fx.draw(g);
  }

  private drawBrick(g: CanvasRenderingContext2D, k: Brick, shake: number): void {
    const x = k.x + (((k.x / BW + k.y) | 0) % 2 ? shake : -shake);
    g.globalAlpha = 0.35;
    rect(g, "#0c0a18", x + 3, k.y + 10, BW - 4, 1);
    g.globalAlpha = 1;
    DISHES[k.ware].draw(g, x + 10.5, k.y + 5);
    if (k.ware !== "s" || k.hits > 1) return;
    // Sprung in der Schüssel
    for (const [dx, dy, w, h] of [[9, 2, 1, 3], [10, 5, 2, 1], [12, 6, 1, 3], [7, 4, 2, 1]] as const) rect(g, "#2a1420", x + dx, k.y + dy, w, h);
  }
}
