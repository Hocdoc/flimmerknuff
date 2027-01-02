import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, sky } from "../finale";
import { Backdrop, disc, drawNumber, drawShot, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 10;
const SPEED = 2.6;
const BOUNCES = 4;
export const MAX_BULLETS = 1;
/** Schussrichtungen: -2 senkrecht hoch, -1 schräg hoch, 0 gerade, 1 schräg runter, 2 senkrecht runter. */
const UP = -2;
const DOWN = 2;
/** Kosinus und Sinus von 36 Grad als feste Zahlen: Browser runden Math.cos verschieden, zwei Geräte müssen aber gleich rechnen. */
const SLANT_X = 0.8090169943749475;
const SLANT_Y = 0.5877852522924731;
/** Computerspieler je Schwierigkeit: weicht aus, zielt richtig (Wahrscheinlichkeit), Pause zwischen Schüssen, so oft wartet er auf eine freie Schussbahn. */
const BOTS = [
  { dodge: 0.1, aim: 0.25, wait: 110, patience: 2 },
  { dodge: 0.3, aim: 0.45, wait: 70, patience: 8 },
  { dodge: 0.45, aim: 0.65, wait: 45, patience: 16 },
] as const;
/** Hier beginnt jede Runde; der Computer hält sich meist auf seiner Seite auf. */
const HOME = [50, W - 50] as const;
const ZONES = [
  [14, 108],
  [W - 108, W - 14],
] as const;
/** Halbe Breite und Höhe, mit der ein Cowboy an Hindernisse stößt. Breiter als der Abstand der Mündung (7): so startet keine Kugel im Hindernis. */
const BODY_X = 8;
const BODY_Y = 9;
/** Abstand der Zugteile und Länge des ganzen Umlaufs. Der Umlauf ist länger als Bild plus Waggon, darum rollt jeder Teil von ganz oben herein. */
const CAR = 90;
const LOOP = 5 * CAR;
const BLAST = 38;
/** Extras aus der Kiste: Stern fängt einen Treffer ab, Fächer schießt dreifach, Stiefel machen schnell,
 * Hufeisen lässt öfter abprallen, Colt erlaubt zwei Schüsse zugleich, Dynamit sprengt beim ersten Aufprall, die Uhr bremst den anderen.
 * Geisterkugeln fliegen durch Hindernisse, dicke Kugeln treffen leichter, der Trank macht klein, der Wirbel tauscht die Plätze.
 * Splitterkugeln teilen sich beim ersten Abprallen, die Pfanne schickt eine Kugel zum Schützen zurück. */
export const EXTRAS = ["stern", "faecher", "stiefel", "hufeisen", "colt", "dynamit", "uhr", "geist", "dick", "trank", "wirbel", "splitter", "pfanne"] as const;
type Extra = (typeof EXTRAS)[number];
const FAN_SHOTS = 2;
const GHOST_SHOTS = 2;
const BIG_SHOTS = 3;
const SPLIT_SHOTS = 2;
/** Mehr Kugeln je Schütze gibt es auch mit Splittern nicht. */
const MOST = 4;
const LUCK = 4;
const SLOW_TIME = 360;
/** Kristalle beschleunigen Kugeln bis zu diesem Tempo je Achse. */
const FASTEST = 4.4;
const NOTHING = { star: false, fan: 0, boots: false, luck: false, twin: false, bomb: false, slow: 0, ghost: 0, big: 0, small: false, split: 0, pan: false };
const CRATE_LIFE = 540;
const TOP = 10;
/** Umlauf eines Geysirs in Schritten: ab BUBBLE brodelt er, ab ERUPT schießt er hoch. */
export const GEYSER = 320;
const BUBBLE = 215;
const ERUPT = 280;

type Kind = "kaktus" | "fass" | "pulver" | "lok" | "waggon" | "busch" | "fels" | "mauer" | "grab" | "kuh" | "tisch" | "kutsche" | "kristall" | "teich" | "heu" | "stollen" | "geysir" | "treibsand" | "schneemann";
/** Darüber kann man laufen und schießen. */
const FLAT: readonly Kind[] = ["geysir", "treibsand"];
interface Obstacle { kind: Kind; x: number; y: number; w: number; h: number; vy: number }
export interface Bullet { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number; max: number; bomb: boolean; ghost: boolean; big: boolean; split?: boolean }
interface Cowboy { x: number; y: number; aiming: boolean; aim: number; held: number; cooldown: number; down: number; step: number; face: 1 | -1; star: boolean; fan: number; boots: boolean; luck: boolean; twin: boolean; bomb: boolean; slow: number; ghost: number; big: number; small: boolean; split: number; pan: boolean }

const box = (kind: Kind, x: number, y: number, w: number, h: number, vy = 0): Obstacle => ({ kind, x, y, w, h, vy });
/** Je zwei gleiche Hindernisse, das zweite um die Bildmitte gedreht: so ist kein Platz im Vorteil. */
const pair = (kind: Kind, x: number, y: number, w: number, h: number, vy = 0): Obstacle[] => [box(kind, x, y, w, h, vy), box(kind, W - x - w, H - y - h, w, h, -vy)];
/** Boden je Landschaft: Grundfarbe, Flecken, Glanz, Schatten. */
const LOOKS = {
  sand: ["#e9bd6b", "#dba956", "#f4d08a", "#c99645"],
  nacht: ["#8a7399", "#7a6489", "#a28cb0", "#635077"],
  schnee: ["#dfe8f0", "#c8d5e2", "#ffffff", "#a5b8ca"],
  wiese: ["#a8bf68", "#94ad57", "#c3d582", "#7c9446"],
  dielen: ["#c08c56", "#a87443", "#d0a06a", "#8e5e34"],
  hoehle: ["#a68c88", "#947976", "#bba29c", "#775f60"],
  glut: ["#d98f60", "#c67a4c", "#eaa97a", "#a95f3a"],
} as const;
type Look = keyof typeof LOOKS;
/** Links von x = 70 und rechts von W - 70 bleibt alles frei, dort beginnen die Runden. */
export const SCENES: { name: string; look?: Look; build: () => Obstacle[] }[] = [
  { name: t("Kakteental", "Cactus Valley"), build: () => [...pair("kaktus", 132, 34, 14, 30), ...pair("kaktus", 132, 130, 14, 30), ...pair("fels", 84, 70, 18, 16)] },
  { name: t("Fasslager", "Barrel Yard"), build: () => [...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(i % 3 === 1 ? "pulver" : "fass", i % 2 ? 164 : 142, 22 + i * 26, 14, 17)), ...pair("mauer", 92, 48, 12, 34), ...pair("mauer", 92, 158, 12, 34)] },
  { name: t("Güterzug", "Freight Train"), build: () => [...[0, 1, 2, 3].map((i) => box(i ? "waggon" : "lok", 146, -110 - i * CAR, 28, 44, 1)), ...pair("fels", 84, 50, 20, 26), ...pair("kaktus", 86, 154, 14, 30)] },
  { name: t("Friedhof", "Boot Hill"), look: "nacht", build: () => [84, 124, 184, 224].flatMap((x, i) => [0, 1, 2, 3].map((n) => box("grab", x, (i % 2 ? 52 : 28) + n * 48, 12, 16))) },
  { name: t("Buschwind", "Tumbleweed"), build: () => [...pair("busch", 126, 40, 16, 16, 1.1), box("fels", 148, 104, 24, 32), ...pair("mauer", 78, 60, 26, 12), ...pair("mauer", 78, 168, 26, 12)] },
  { name: t("Geisterstadt", "Ghost Town"), look: "glut", build: () => [...pair("mauer", 86, 44, 12, 48), ...pair("mauer", 98, 44, 26, 12), ...pair("mauer", 86, 160, 40, 12), ...pair("mauer", 150, 72, 20, 14), box("fass", 153, 111, 14, 17)] },
  { name: t("Kuhweide", "Cow Pasture"), look: "wiese", build: () => [...pair("kuh", 120, 60, 24, 17, 0.5), box("fels", 151, 40, 18, 16), box("fels", 151, 184, 18, 16), box("kaktus", 153, 105, 14, 30), ...pair("mauer", 80, 100, 10, 40)] },
  { name: t("Goldmine", "Gold Mine"), look: "hoehle", build: () => [...pair("fels", 112, 28, 30, 24), ...pair("fels", 112, 108, 18, 24), ...pair("fels", 112, 188, 30, 24), ...pair("pulver", 153, 62, 14, 17), box("mauer", 148, 112, 24, 16), ...pair("mauer", 78, 70, 12, 26)] },
  { name: t("Saloon", "Saloon"), look: "dielen", build: () => [...pair("tisch", 84, 36, 22, 18), ...pair("tisch", 84, 150, 22, 18), ...pair("tisch", 126, 84, 22, 18), ...pair("tisch", 126, 194, 22, 18), box("mauer", 151, 100, 18, 40)] },
  { name: t("Postkutsche", "Stagecoach"), build: () => [...pair("kutsche", 98, 40, 26, 38, 0.8), ...pair("kaktus", 153, 32, 14, 30), box("fels", 148, 104, 24, 32)] },
  { name: t("Kristallhöhle", "Crystal Cave"), look: "hoehle", build: () => [...pair("kristall", 92, 60, 14, 22), ...pair("kristall", 92, 156, 14, 22), ...pair("kristall", 132, 28, 14, 22), ...pair("kristall", 128, 108, 14, 22), box("fels", 151, 60, 18, 20), box("fels", 151, 160, 18, 20)] },
  { name: t("Doppelgleis", "Double Track"), build: () => [...[100, 192].flatMap((x, k) => [0, 1, 2].map((i) => box(i ? "waggon" : "lok", x, -110 - k * 200 - i * CAR, 28, 44, 1))), ...pair("fels", 150, 40, 20, 24), box("mauer", 153, 104, 14, 32)] },
  { name: t("Schlucht", "Canyon"), look: "glut", build: () => [...pair("fels", 104, 14, 24, 62), ...pair("fels", 104, 164, 24, 62), box("fels", 148, 92, 24, 56), ...pair("kaktus", 153, 26, 14, 30)] },
  { name: t("Stampede", "Stampede"), build: () => [...pair("kuh", 84, 40, 24, 17, 0.9), ...pair("kuh", 128, 150, 24, 17, 1.2)] },
  { name: t("Sprengplatz", "Blast Site"), build: () => [...pair("pulver", 92, 50, 14, 17), ...pair("pulver", 92, 176, 14, 17), ...pair("pulver", 130, 92, 14, 17), ...pair("pulver", 130, 124, 14, 17), ...pair("mauer", 148, 40, 24, 12)] },
  { name: t("Oase", "Oasis"), build: () => [box("teich", 128, 82, 64, 76), ...pair("kaktus", 106, 32, 14, 30), ...pair("kaktus", 106, 178, 14, 30), ...pair("fels", 80, 108, 16, 24), ...pair("grab", 154, 30, 12, 16)] },
  { name: t("Heuernte", "Haymaking"), look: "wiese", build: () => [...pair("heu", 96, 40, 20, 18), ...pair("heu", 96, 104, 20, 18), ...pair("heu", 128, 160, 20, 18), box("fels", 151, 108, 18, 24)] },
  { name: t("Stollen", "Mine Shaft"), look: "hoehle", build: () => [...pair("stollen", 96, 50, 16, 40), box("fels", 148, 100, 24, 40), ...pair("mauer", 126, 180, 24, 12), ...pair("fass", 96, 150, 14, 17)] },
  { name: t("Bahnübergang", "Railroad Crossing"), build: () => [...[0, 1, 2].map((i) => box(i ? "waggon" : "lok", 146, -110 - i * CAR, 28, 44, 1.2)), ...pair("kutsche", 92, 50, 26, 38, 0.6)] },
  { name: t("Glitzersturm", "Glitter Storm"), look: "nacht", build: () => [...pair("kristall", 96, 50, 14, 22), ...pair("kristall", 96, 170, 14, 22), ...pair("busch", 130, 60, 16, 16, 0.9), box("fels", 152, 108, 16, 24)] },
  { name: t("Rollende Ballen", "Rolling Bales"), build: () => [...pair("heu", 84, 40, 20, 18, 0.8), ...pair("heu", 122, 150, 20, 18, 1.1), box("mauer", 151, 60, 18, 20), box("mauer", 151, 160, 18, 20)] },
  { name: t("Pulverzug", "Powder Express"), build: () => [...[0, 1, 2, 3].map((i) => box(i ? "waggon" : "lok", 146, -110 - i * CAR, 28, 44, 1)), ...pair("pulver", 110, 60, 14, 17), ...pair("pulver", 110, 160, 14, 17), ...pair("mauer", 80, 100, 12, 40)] },
  { name: t("Fort", "Fort"), build: () => [...pair("mauer", 96, 60, 12, 30), ...pair("mauer", 96, 150, 12, 30), ...pair("mauer", 120, 20, 30, 12), ...pair("mauer", 120, 208, 30, 12), ...pair("heu", 126, 100, 20, 18), box("pulver", 153, 112, 14, 17)] },
  { name: t("Zauberquelle", "Magic Spring"), look: "nacht", build: () => [...pair("stollen", 128, 30, 16, 40), ...pair("kristall", 92, 100, 14, 22), box("teich", 132, 92, 56, 56), ...pair("grab", 84, 170, 12, 16)] },
  { name: t("Geysirfeld", "Geyser Field"), look: "glut", build: () => [...pair("geysir", 102, 52, 24, 20), ...pair("geysir", 102, 150, 24, 20), box("fels", 148, 104, 24, 32), ...pair("kaktus", 153, 34, 14, 30)] },
  { name: t("Treibsand", "Quicksand"), build: () => [box("treibsand", 118, 80, 84, 80), ...pair("kaktus", 96, 30, 14, 30), ...pair("kaktus", 96, 180, 14, 30), ...pair("fels", 80, 112, 16, 16)] },
  { name: t("Geisterstunde", "Witching Hour"), look: "nacht", build: () => [...[50, 112, 174].flatMap((y) => pair("grab", 90, y, 12, 16)), ...pair("busch", 128, 60, 16, 16, 0.8), box("mauer", 153, 98, 14, 44)] },
  { name: t("Schneemannparade", "Snowman Parade"), look: "schnee", build: () => [...[38, 110, 182].flatMap((y) => pair("schneemann", 98, y, 14, 20)), ...pair("schneemann", 132, 70, 14, 20, 0.7), box("fels", 151, 104, 18, 32)] },
  { name: t("Winterexpress", "Winter Express"), look: "schnee", build: () => [...[0, 1, 2, 3].map((i) => box(i ? "waggon" : "lok", 146, -110 - i * CAR, 28, 44, 1.4)), ...pair("schneemann", 102, 50, 14, 20), ...pair("schneemann", 102, 160, 14, 20), ...pair("fels", 80, 106, 18, 28)] },
  { name: t("Mondscheinfahrt", "Moonlight Ride"), look: "nacht", build: () => [...pair("kutsche", 94, 44, 26, 38, 0.9), ...pair("kuh", 126, 150, 24, 17, 0.7), box("kaktus", 153, 105, 14, 30)] },
  { name: t("Vulkankrater", "Volcano Crater"), look: "glut", build: () => [box("geysir", 146, 106, 28, 28), ...pair("kristall", 96, 60, 14, 22), ...pair("pulver", 96, 156, 14, 17), ...pair("fels", 126, 28, 22, 22)] },
  { name: t("Almwiese", "Alpine Meadow"), look: "wiese", build: () => [box("teich", 126, 86, 68, 68), ...pair("kuh", 88, 50, 24, 17, 0.6), ...pair("heu", 126, 32, 20, 18), ...pair("fass", 128, 180, 14, 17)] },
];

const onRails = (o: Obstacle) => o.kind === "waggon" || o.kind === "lok";

const HAT = [".....hhhhh....", ".....hhhhh....", "...hhhhhhhhh..", ".....ffffe....", ".....fffff....", ".....sssff...."];
const BODY = ["...ttttttt....", "..tttttttt....", "..tt.tttttfff.", "..tt.ttttt.gg.", "..ff.ttttt....", ".....bbbbb....", ".....ppppp...."];
const LEGS = [
  [".....pp.pp....", ".....pp.pp....", ".....pp.pp....", "....bbb.bbb..."],
  ["....pp..pp....", "....pp...pp...", "...pp....pp...", "...bbb...bbb.."],
];
const cowboyColors = (team: string, hat: string) => ({ h: hat, f: "#f0b98a", e: "#2a1420", s: team, t: team, b: "#4a2416", p: "#3b3450", g: "#2a1420" });
const COLORS = [cowboyColors(TEAM[0], "#5e1410"), cowboyColors(TEAM[1], "#14265a")];
const STAND = COLORS.map((c) => LEGS.map((l) => new Sprite([...HAT, ...BODY, ...l], c)));
const BARE = COLORS.map((c) => new Sprite(["..............", "..............", ".....bbbbb....", ...HAT.slice(3), ...BODY, ...LEGS[0]!], c));
const FALLEN = COLORS.map((c) => new Sprite(["..............", "..............", "..ffff........", ".ffffe..tttt..", ".fffff.tttttt.", "..sss.tttttttt", "ff.tttttttttff", "...bbbbbpppppp", "...pppppppppbb", "bbbppppp......"], c));
const HATS = COLORS.map((c) => new Sprite(HAT.slice(0, 3), c));
const KAKTUS = new Sprite(
  mirror(["....gg.", "....ggg", "....glg", "....ggg", "gg..glg", "gl..ggg", "gg..glg", "gl..ggg", "gggggll", ".gggggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "...gggg", "..ddddd", ".dddddd", ".dddddd"]),
  { g: "#2f7d4a", l: "#66b765", d: "#c98a3c" },
);
const BUSCH = new Sprite(mirror(["...bbbbb", "..b.lb.b", ".b.b.bb.", "b.lb.b.b", "bb.bb.lb", "b.b.b.bb", "blb.bb.b", "b.bb.b.l", "bb.l.bbb", "b.bb.b.b", "bb.b.lb.", "b.lb.b.b", ".b.bb.bb", "..b.b.lb", "...bbbbb"]), { b: "#8a5a22", l: "#b98236" });

const ICONS: Record<Extra, Sprite> = {
  stern: new Sprite(["....o....", "...oyo...", "ooooyoooo", ".oyyyyyo.", "..oyyyo..", ".oyyoyyo.", ".ooo.ooo."], { o: "#a8602a", y: "#ffd23c" }),
  faecher: new Sprite([".......rr", "....r..rr", "..r......", "rr..r..rr", "..r......", "....r..rr", ".......rr"], { r: "#8a2be2" }),
  stiefel: new Sprite(["..bbb....", "..bbb....", "..bbb....", "..bbbb...", "..bbbbbb.", "yybbbbbbb", "..bb..bb."], { b: "#8a4a1c", y: "#ffb03c" }),
  hufeisen: new Sprite([".hhh.hhh.", "hhh...hhh", "hh.....hh", "hh.....hh", "hhh...hhh", ".hhh.hhh.", "..hhhhh.."], { h: "#5d6a80" }),
  colt: new Sprite([".........", "kkkkkkkkk", "kkkkkkkkk", "bbkk.....", "bb.k.....", "bb.......", "........."], { k: "#4a4358", b: "#a8602a" }),
  dynamit: new Sprite([".....yy..", "....k....", "..rrrr...", "..rwwr...", "..rwwr...", "..rrrr...", "..rrrr..."], { r: "#d4301c", w: "#fffdf0", k: "#2a1420", y: "#ff8a3c" }),
  uhr: new Sprite(["...kkk...", "..kwwwk..", ".kwwkwwk.", ".kwwkwwk.", ".kwwwkwk.", "..kwwwk..", "...kkk..."], { k: "#5a3a90", w: "#fffdf0" }),
  geist: new Sprite(["..ggggg..", ".ggggggg.", ".gkgggkg.", ".ggggggg.", ".ggggggg.", ".ggggggg.", ".g.gg.gg."], { g: "#7ab8c8", k: "#2a1420" }),
  dick: new Sprite(["..kkkkk..", ".kkwwkkk.", ".kwwkkkk.", ".kkkkkkk.", ".kkkkkkk.", ".kkkkkkk.", "..kkkkk.."], { k: "#2a2433", w: "#b4b1bd" }),
  trank: new Sprite(["...bbb...", "...www...", "...www...", "..wgggw..", ".wgggggw.", ".wggwggw.", "..wwwww.."], { b: "#a8602a", w: "#8ea8b8", g: "#3f9a4a" }),
  splitter: new Sprite(["......kk.", ".....kk..", "kkk.kk...", "kkkkk..y.", "kkk.kk...", ".....kk..", "......kk."], { k: "#b0562a", y: "#ff8a3c" }),
  pfanne: new Sprite([".kkkk....", "kddddk...", "kdwddk...", "kddddkbbb", "kddddk...", ".kkkk...."], { k: "#2a2433", d: "#5d5568", w: "#b4b1bd", b: "#a8602a" }),
  wirbel: new Sprite([".rrrrr...", ".r....r..", "....rrrr.", ".b...rr..", "bbbb.....", ".b....b..", "...bbbbb."], { r: "#d4301c", b: "#2350b8" }),
};

export class Querschlaeger implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  bullets: Bullet[] = [];
  obstacles: Obstacle[] = [];
  /** Kiste mit einem Extra, liegt immer in der Mitte. */
  crate: { x: number; y: number; extra: Extra; life: number } | null = null;
  private nextCrate = 200;
  private dice = 1;
  private scene = -1;
  private unseen: number[] = [];
  readonly men: [Cowboy, Cowboy];
  private freeze = 0;
  private tick = 0;
  private fx = new Particles();
  private ground = new Backdrop();
  /** Neue Kugeln aus Splittern, kommen nach dem Schritt dazu. */
  private born: Bullet[] = [];
  private brain = [0, 1].map(() => ({ wait: 60, tries: 0, plan: null as null | { aim: number; hold: number; side: 1 | -1 }, dodge: true, seen: null as Bullet | null, goalY: H / 2, goalX: 0, x: 0, y: 0, crate: null as Querschlaeger["crate"], greedy: false }));

  constructor(private o: GameOptions) {
    const man = (i: PlayerIndex): Cowboy => ({ x: HOME[i], y: H / 2, aiming: false, aim: 0, held: 0, cooldown: 0, down: 0, step: 0, face: i ? -1 : 1, ...NOTHING });
    this.men = [man(0), man(1)];
    this.nextScene();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${SCENES[this.scene]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  state(): number[] {
    return [
      ...this.score,
      this.scene,
      this.freeze,
      ...this.men.flatMap((m) => [m.x, m.y, Number(m.aiming), m.aim, m.held, m.cooldown, m.face, Number(m.star), m.fan, Number(m.boots), Number(m.luck), Number(m.twin), Number(m.bomb), m.slow, m.ghost, m.big, Number(m.small), m.split, Number(m.pan)]),
      ...this.bullets.flatMap((b) => [b.x, b.y, b.vx, b.vy, b.owner, b.bounces, b.max, Number(b.bomb), Number(b.ghost), Number(b.big), b.split ? 1 : 0]),
      ...this.obstacles.flatMap((o) => [o.x, o.y, o.vy]),
      this.nextCrate,
      this.dice,
      this.tick % GEYSER,
      ...(this.crate ? [this.crate.x, this.crate.y, EXTRAS.indexOf(this.crate.extra), this.crate.life] : []),
    ];
  }

  private nextScene(): void {
    // Erst das Kakteental, danach gewürfelt; keine Szene kommt doppelt, bevor alle dran waren.
    if (!this.unseen.length) this.unseen = SCENES.map((_, i) => i).filter((i) => i !== this.scene);
    this.scene = this.unseen.splice(this.scene < 0 ? 0 : this.roll(this.unseen.length), 1)[0]!;
    this.obstacles = SCENES[this.scene]!.build();
  }

  /** Beide zurück auf ihre Seite, sonst träfe der Sieger den Liegenden gleich wieder. */
  private startRound(): void {
    this.men.forEach((m, i) => Object.assign(m, { x: HOME[i], down: 0, face: i ? -1 : 1, ...NOTHING }));
    this.bullets = [];
    this.crate = null;
    this.nextCrate = 90 + this.roll(90);
  }

  /** Ganze Zahl unter n, gemischt aus dem Spielverlauf: o.random() läuft auf zwei Geräten nicht gleich. */
  private roll(n: number): number {
    let h = this.dice ^ this.tick;
    for (const m of this.men) h = Math.imul(Math.imul(h ^ Math.floor(m.x * 64), 0x01000193) ^ Math.floor(m.y * 64), 0x01000193);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    this.dice = (h ^ (h >>> 13)) >>> 0;
    return this.dice % n;
  }

  private overlaps(o: Obstacle, x: number, y: number): boolean {
    return x + BODY_X > o.x && x - BODY_X < o.x + o.w && y + BODY_Y > o.y && y - BODY_Y < o.y + o.h;
  }
  private blocked(x: number, y: number): boolean {
    return this.obstacles.some((o) => !FLAT.includes(o.kind) && this.overlaps(o, x, y));
  }

  /** Bewegt Züge und Büsche. Der Busch schiebt Cowboys vor sich her, der Zug überfährt sie. */
  private moveObstacles(): void {
    const hit: PlayerIndex[] = [];
    for (const o of this.obstacles) {
      if (!o.vy) continue;
      o.y += o.vy;
      if (onRails(o)) {
        if (o.y > H) o.y -= LOOP;
        if (o.kind === "lok" && o.y >= -100 && o.y - o.vy < -100) this.o.sound("whistle");
      } else if (o.y < 8 || o.y + o.h > H - 6) o.vy *= -1;
      this.men.forEach((m, i) => {
        if (!this.overlaps(o, m.x, m.y)) return;
        // Neben den Gleisen ist immer Platz, sonst geht es zum freien Rand hin.
        const outside = m.x < (onRails(o) ? o.x + o.w / 2 : W / 2) ? o.x - BODY_X : o.x + o.w + BODY_X;
        if (onRails(o)) {
          // Nur gestreift: zur Seite geschubst. Voll erwischt: überfahren.
          if (Math.abs(m.x - outside) > 4) hit.push(i as PlayerIndex);
          m.x = outside;
          return;
        }
        m.y = clamp(o.vy > 0 ? o.y + o.h + BODY_Y + 0.5 : o.y - BODY_Y - 0.5, TOP + 10, H - 14);
        if (this.blocked(m.x, m.y)) m.x = outside;
      });
    }
    if (hit.length) this.fell(hit);
  }

  /** Steht (x, y) mit den Füßen in so einer Stelle am Boden? */
  private standsIn(kind: Kind, x: number, y: number, more = 0): Obstacle | undefined {
    return this.obstacles.find((o) => o.kind === kind && x > o.x - more && x < o.x + o.w + more && y + 7 > o.y - more && y + 7 < o.y + o.h + more);
  }

  /** Alle Geysire brodeln gemeinsam und werfen um, wer dann noch darauf steht. */
  private updateGeysers(): void {
    const geysers = this.obstacles.filter((o) => o.kind === "geysir");
    if (!geysers.length) return;
    const at = this.tick % GEYSER;
    if (at === BUBBLE) this.o.sound("warn");
    if (at === ERUPT) this.o.sound("splash");
    if (at < BUBBLE) return;
    for (const o of geysers) if (at % 3 === 0) this.fx.puff(o.x + o.w / 2 + (Math.random() - 0.5) * 12, o.y + o.h / 2, at % 2 ? "#ffffff" : "#a8ecec", at < ERUPT ? 2 : 4, (Math.random() - 0.5) * 0.8, at < ERUPT ? -0.5 : -3.4, at < ERUPT ? 12 : 26);
    if (at >= ERUPT) this.fell(([0, 1] as const).filter((i) => this.standsIn("geysir", this.men[i].x, this.men[i].y)));
  }

  private updateCrate(): void {
    if (!this.crate) {
      if (--this.nextCrate > 0) return;
      const x = 124 + this.roll(73);
      const y = 40 + this.roll(160);
      if (this.obstacles.some((o) => this.overlaps(o, x, y))) return; // nächster Schritt, nächster Versuch
      this.crate = { x, y, extra: EXTRAS[this.roll(EXTRAS.length)]!, life: CRATE_LIFE };
      return;
    }
    const c = this.crate;
    // Reihum zuerst dran, damit bei Gleichstand keiner bevorzugt wird.
    const order: PlayerIndex[] = this.tick % 2 ? [0, 1] : [1, 0];
    const finder = order.find((i) => Math.abs(this.men[i].x - c.x) < 13 && Math.abs(this.men[i].y - c.y) < 14);
    if (finder !== undefined) {
      const m = this.men[finder];
      if (c.extra === "stern") m.star = true;
      else if (c.extra === "faecher") m.fan = FAN_SHOTS;
      else if (c.extra === "stiefel") m.boots = true;
      else if (c.extra === "hufeisen") m.luck = true;
      else if (c.extra === "colt") m.twin = true;
      else if (c.extra === "dynamit") m.bomb = true;
      else if (c.extra === "geist") m.ghost = GHOST_SHOTS;
      else if (c.extra === "dick") m.big = BIG_SHOTS;
      else if (c.extra === "trank") m.small = true;
      else if (c.extra === "splitter") m.split = SPLIT_SHOTS;
      else if (c.extra === "pfanne") m.pan = true;
      else if (c.extra === "wirbel") {
        const [a, b] = this.men;
        [a.x, a.y, b.x, b.y] = [b.x, b.y, a.x, a.y];
        for (const n of this.men) this.fx.burst(n.x, n.y, ["#ffffff", "#a9c8ff"], 14, 1.8);
      } else this.men[1 - finder]!.slow = SLOW_TIME;
      this.fx.burst(c.x, c.y, ["#ffe27a", "#ffffff"], 14, 1.6);
      this.o.sound(c.extra === "uhr" ? "freeze" : c.extra === "wirbel" ? "zap" : "power");
    } else if (--c.life > 0) return;
    this.crate = null;
    this.nextCrate = 180 + this.roll(180);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.freeze > 0) {
      if (--this.freeze === 0) {
        if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
        else {
          this.nextScene();
          this.startRound();
        }
      }
      return;
    }
    this.moveObstacles();
    this.updateGeysers();
    if (this.freeze > 0) return;
    this.updateCrate();
    this.men.forEach((m, i) => this.control(m, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.bullets = this.bullets.filter((b) => {
      const before = b.bounces;
      const alive = this.step(b, true);
      if (alive && b.bounces !== before) this.o.sound("bounce");
      const target = (1 - b.owner) as PlayerIndex;
      if (alive && this.freeze === 0 && this.touches(b, this.men[target])) {
        if (this.men[target].pan) {
          // Mit der Bratpfanne zurück an den Absender
          this.men[target].pan = false;
          Object.assign(b, { owner: target, vx: -b.vx, vy: -b.vy, bounces: 0 });
          this.fx.burst(b.x, b.y, ["#ffffff", "#b4b1bd"], 12, 2);
          this.o.sound("clang");
          return true;
        }
        this.fell([target]);
        return false;
      }
      return alive;
    });
    this.bullets.push(...this.born.splice(0));
    if (this.freeze > 0) this.bullets = [];
  }

  private loaded(i: PlayerIndex): boolean {
    return this.bullets.filter((b) => b.owner === i).length < MAX_BULLETS + (this.men[i].twin ? 1 : 0);
  }

  private control(m: Cowboy, i: PlayerIndex, input: PlayerInput): void {
    if (m.cooldown > 0) m.cooldown--;
    if (m.slow > 0) m.slow--;
    // Auch beim Zielen dreht links und rechts den Cowboy um.
    if (Math.abs(input.x) > 0.35) m.face = input.x > 0 ? 1 : -1;
    if (input.fire && m.cooldown === 0 && this.loaded(i)) {
      if (!m.aiming) {
        m.aiming = true;
        m.aim = 0;
        m.held = 0;
      }
      const notch = Math.abs(input.y) > 0.35 ? Math.sign(input.y) : 0;
      // Stick steil gehalten: senkrecht. Schräg gehalten: schräg.
      const steep = Math.abs(input.x) < 0.45 * Math.abs(input.y) ? 2 : 1;
      // Tasten schalten je Druck eine Richtung weiter; so bleibt sie beim Loslassen erhalten.
      if (input.analog) m.aim = notch * steep;
      else if (notch !== m.held) m.aim = clamp(m.aim + notch, UP, DOWN);
      m.held = notch;
    } else if (m.aiming) {
      m.aiming = false;
      m.cooldown = 22;
      this.bullets.push(...this.volley(m, i));
      m.bomb = false;
      if (m.fan > 0) m.fan--;
      if (m.ghost > 0) m.ghost--;
      if (m.big > 0) m.big--;
      if (m.split > 0) m.split--;
      for (let n = 0; n < 4; n++) this.fx.puff(m.x + m.face * 8, m.y, n % 2 ? "#ffe27a" : "#f7ecd9", 3, m.face * (0.4 + n * 0.3), -0.2 * n, 8 + n * 2);
      this.o.sound("shoot");
    } else {
      // Math.sqrt ist überall gleich genau, Math.hypot nicht.
      const push = Math.sqrt(input.x * input.x + input.y * input.y);
      const len = Math.max(1, push);
      const speed = (m.boots ? 2.3 : 1.5) * (m.slow > 0 ? 0.5 : 1) * (this.standsIn("treibsand", m.x, m.y) ? 0.45 : 1);
      const x = clamp(m.x + (input.x / len) * speed, 14, W - 14);
      if (!this.blocked(x, m.y)) m.x = x;
      const y = clamp(m.y + (input.y / len) * speed, TOP + 10, H - 14);
      if (!this.blocked(m.x, y)) m.y = y;
      if (push > 0.2 && ++m.step % 9 === 0) this.fx.puff(m.x - input.x * 4, m.y + 9, this.look[2], 2, -input.x * 0.3, -0.15, 14);
    }
  }

  /** Alle Kugeln eines Schusses; der Fächer schickt drei in Blickrichtung oder nach oben oder unten. */
  private volley(m: Cowboy, i: PlayerIndex): Bullet[] {
    if (m.fan === 0) return [this.aimBullet(m, i, m.aim)];
    if (Math.abs(m.aim) < 2) return [-1, 0, 1].map((aim) => this.aimBullet(m, i, aim));
    return [this.aimBullet(m, i, m.aim), this.aimBullet(m, i, m.aim / 2, 1), this.aimBullet(m, i, m.aim / 2, -1)];
  }

  private aimBullet(m: Cowboy, owner: PlayerIndex, aim: number, side = m.face): Bullet {
    const extra = { owner, bounces: 0, max: BOUNCES + (m.luck ? LUCK : 0), bomb: m.bomb, ghost: m.ghost > 0, big: m.big > 0, split: m.split > 0 };
    if (Math.abs(aim) === 2) return { x: m.x, y: m.y + aim * 4, vx: 0, vy: (aim / 2) * SPEED, ...extra };
    return { x: m.x + side * 7, y: m.y + 1, vx: (aim ? SLANT_X : 1) * SPEED * side, vy: aim * SLANT_Y * SPEED, ...extra };
  }

  private touches(b: Bullet, m: Cowboy): boolean {
    const more = b.big ? 5 : 0;
    return Math.abs(b.x - m.x) < (m.small ? 4 : 7) + more && Math.abs(b.y - m.y) < (m.small ? 6 : 10) + more;
  }

  /** Getroffen, gesprengt oder überfahren. Erwischt es beide zugleich, bekommt niemand einen Punkt. */
  private fell(victims: PlayerIndex[]): void {
    const down = victims.filter((i) => {
      const m = this.men[i];
      if (!m.star) return true;
      m.star = false;
      this.fx.burst(m.x, m.y, ["#ffe27a", "#ffffff"], 16, 2.2);
      this.o.sound("bounce");
      return false;
    });
    if (!down.length) return;
    for (const i of down) {
      const m = this.men[i];
      m.down = 1;
      if (down.length === 1) {
        this.score[(1 - i) as PlayerIndex]++;
        this.fx.points(this.men[1 - i]!.x, this.men[1 - i]!.y - 14, 1);
      }
      this.fx.burst(m.x, m.y, ["#fff3c4", TEAM[i], "#c98a3c"], 18, 2);
    }
    this.men.forEach((c) => (c.aiming = false));
    this.bullets = [];
    this.freeze = 80;
    this.o.sound("boom");
  }

  /** Pulverfass: reißt Fässer in der Nähe mit, andere Pulverfässer gehen mit hoch. */
  private explode(first: Obstacle): void {
    this.blast(first.x + first.w / 2, first.y + first.h / 2, [first]);
  }

  /** Sprengt bei (x, y); queue enthält Pulverfässer, die mit hochgehen. */
  private blast(x: number, y: number, queue: Obstacle[] = []): void {
    const places = [{ x, y }];
    const hit = new Set<PlayerIndex>();
    const near = (dx: number, dy: number) => dx * dx + dy * dy < BLAST * BLAST;
    for (const { x, y } of places) {
      this.fx.burst(x, y, ["#ffe27a", "#ff8a3c", "#d4301c", "#5b4a50"], 46, 4.2);
      for (const n of this.obstacles) if ((n.kind === "fass" || n.kind === "pulver" || n.kind === "schneemann") && !queue.includes(n) && near(n.x + n.w / 2 - x, n.y + n.h / 2 - y)) {
        if (n.kind === "pulver") {
          queue.push(n);
          places.push({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
        } else this.smash(n);
      }
      this.men.forEach((m, i) => near(m.x - x, m.y - y) && hit.add(i as PlayerIndex));
    }
    this.obstacles = this.obstacles.filter((o) => !queue.includes(o));
    this.o.sound("boom");
    this.fell([...hit]);
  }

  private smash(o: Obstacle): void {
    this.obstacles = this.obstacles.filter((n) => n !== o);
    this.fx.burst(o.x + 7, o.y + 8, o.kind === "fass" ? ["#a8602a", "#7a4219", "#d9d2c2"] : ["#ffffff", "#c8d5e2", "#ff8a3c"], 18, 1.9, 0.06);
    this.o.sound(o.kind === "fass" ? "crunch" : "puff");
  }

  private exit(from: Obstacle): Obstacle {
    return this.obstacles.find((o) => o.kind === "stollen" && o !== from) ?? from;
  }

  /** Splitterkugel: aus einer werden zwei, mit festen Winkeln, damit zwei Geräte gleich rechnen. */
  private split(b: Bullet): void {
    b.split = false;
    if ([...this.bullets, ...this.born].filter((n) => n.owner === b.owner).length >= MOST) return;
    const twin = { ...b };
    const v = Math.max(Math.abs(b.vx), Math.abs(b.vy));
    if (b.vy === 0) {
      b.vx = twin.vx = b.vx * SLANT_X;
      b.vy = v * SLANT_Y;
      twin.vy = -b.vy;
    } else if (b.vx === 0) {
      b.vy = twin.vy = b.vy * SLANT_Y;
      b.vx = v * SLANT_X;
      twin.vx = -b.vx;
    } else {
      twin.vx = Math.sign(b.vx) * SPEED;
      twin.vy = 0;
    }
    this.born.push(twin);
    this.fx.burst(b.x, b.y, ["#ffe27a", "#b0562a"], 8, 1.6);
  }

  /** Bewegt eine Kugel um einen Schritt; false = verschwunden. real=false simuliert nur (Computerspieler). */
  private step(b: Bullet, real: boolean): boolean {
    // Über Wasser, Geysire und Treibsand fliegen Kugeln hinweg.
    const inside = () => (b.ghost ? undefined : this.obstacles.find((o) => o.kind !== "teich" && !FLAT.includes(o.kind) && b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h));
    const hit = (o: Obstacle | undefined) => {
      b.bounces++;
      if (o?.kind === "kristall") {
        b.vx = clamp(b.vx * 1.35, -FASTEST, FASTEST);
        b.vy = clamp(b.vy * 1.35, -FASTEST, FASTEST);
      }
      if (b.bomb) {
        b.max = -1;
        if (real) return this.blast(b.x, b.y, o?.kind === "pulver" ? [o] : []);
      }
      // Im Heu bleibt jede Kugel stecken.
      if (o?.kind === "heu") {
        b.max = -1;
        if (real) this.fx.burst(b.x, b.y, ["#f4d06a", "#c9922a"], 10, 1.2);
      }
      if (real && (o?.kind === "fass" || o?.kind === "schneemann")) this.smash(o);
      if (real && o?.kind === "pulver") this.explode(o);
      // Eine getroffene Kuh kehrt beleidigt um.
      if (real && o?.kind === "kuh") {
        o.vy *= -1;
        this.o.sound("moo");
      }
      if (real && b.split && b.bounces <= b.max) this.split(b);
    };
    b.x += b.vx;
    const ox = inside();
    // Links und rechts fliegen Kugeln aus dem Bild, nur Zaun, Boden und Hindernisse werfen sie zurück.
    if (b.x < 3 || b.x > W - 3) return false;
    if (ox?.kind === "stollen") {
      // Hinein in den einen Stollen, gleich hoch aus dem anderen wieder heraus.
      const exit = this.exit(ox);
      b.y += exit.y - ox.y;
      b.x = b.vx > 0 ? exit.x + exit.w + 1 : exit.x - 1;
      b.bounces++;
    } else if (ox) {
      b.x -= b.vx;
      b.vx *= -1;
      hit(ox);
    }
    b.y += b.vy;
    const oy = inside();
    if (oy?.kind === "stollen") {
      const exit = this.exit(oy);
      b.x += exit.x - oy.x;
      b.y = b.vy > 0 ? exit.y + exit.h + 1 : exit.y - 1;
      b.bounces++;
    } else if (oy || b.y < TOP || b.y > H - 3) {
      b.y -= b.vy;
      b.vy *= -1;
      hit(oy);
    }
    // Ein fahrendes Hindernis hat die Kugel eingeholt: vor die Kante setzen.
    const caught = inside();
    if (caught) {
      const up = b.y < caught.y + caught.h / 2;
      b.y = up ? caught.y - 1 : caught.y + caught.h + 1;
      b.vy = Math.abs(b.vy) * (up ? -1 : 1);
    }
    return b.bounces <= b.max;
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.men[player];
    const foe = this.men[1 - player]!;
    const mind = this.brain[player]!;
    const rnd = this.o.random;
    const level = BOTS[this.o.skill];
    if (this.freeze > 0) {
      mind.plan = null;
      mind.wait = 30 + rnd() * 40;
      return { x: 0, y: 0, fire: false, analog: true };
    }
    if (mind.plan) {
      const fire = mind.plan.hold-- > 0;
      const y = mind.plan.aim;
      if (!fire) {
        const { side } = mind.plan;
        mind.plan = null;
        // Wer führt, lässt sich Zeit: so bleibt es spannend.
        mind.wait = level.wait + rnd() * 70 + Math.max(0, this.score[player] - this.score[1 - player]!) * 12;
        return { x: Math.abs(y) === 2 ? 0 : side, y: clamp(y, -1, 1), fire, analog: true };
      }
      return { x: Math.abs(y) === 2 ? 0 : mind.plan.side, y: clamp(y, -1, 1), fire, analog: true };
    }
    // Weg vom Geysir, sobald er brodelt
    const geyser = this.tick % GEYSER > BUBBLE - 20 ? this.standsIn("geysir", me.x, me.y, 12) : undefined;
    if (geyser) return { x: me.x < geyser.x + geyser.w / 2 ? -1 : 1, y: 0, fire: false, analog: true };
    for (const b of this.bullets) {
      if (me.pan || b.owner === player || Math.sign(me.x - b.x) !== Math.sign(b.vx)) continue;
      if (mind.seen !== b) {
        mind.seen = b;
        mind.dodge = rnd() < level.dodge;
      }
      if (!mind.dodge) continue;
      const t = (me.x - b.x) / b.vx;
      const dy = b.y + b.vy * t - me.y;
      if (t < 26 && Math.abs(dy) < 16) return { x: 0, y: me.y < 40 ? 1 : me.y > H - 40 ? -1 : dy > 0 ? -1 : 1, fire: false, analog: true };
    }
    // Nicht vor den Zug laufen: ist einer nah, runter von den Schienen.
    const train = this.obstacles.find((o) => onRails(o) && Math.abs(me.x - o.x - o.w / 2) < 32 && o.y + o.h < me.y + BODY_Y && o.y + o.h > me.y - 60);
    if (train) return { x: me.x < train.x + train.w / 2 ? -1 : 1, y: 0, fire: false, analog: true };
    if (--mind.wait <= 0 && this.loaded(player)) {
      // Der Computer rechnet höchstens zwei Abpraller voraus und schießt öfter auch mal daneben.
      const side = foe.x < me.x ? -1 : 1;
      const good = [UP, -1, 0, 1, DOWN].filter((aim) => {
        const b = this.aimBullet(me, player, aim, side);
        for (let t = 0; t < 130 && this.step(b, false) && b.bounces < 3; t++) if (this.touches(b, foe)) return true;
        return false;
      });
      if (!good.length && mind.tries < level.patience) {
        mind.tries++;
        mind.wait = 8;
      } else {
        const aim = good.length && rnd() < level.aim ? good[Math.floor(rnd() * good.length)]! : Math.floor(rnd() * 3) - 1;
        mind.plan = { aim, hold: 24, side };
        mind.tries = 0;
      }
    }
    if (this.crate && mind.crate !== this.crate) {
      mind.greedy = rnd() < 0.25 + this.o.skill * 0.2;
      if (mind.greedy) [mind.goalX, mind.goalY] = [this.crate.x, this.crate.y];
    }
    if (!this.crate) mind.greedy = false;
    mind.crate = this.crate;
    // Hängt er an einem Hindernis fest, sucht er sich ein neues Ziel.
    const stuck = me.x === mind.x && me.y === mind.y;
    [mind.x, mind.y] = [me.x, me.y];
    if (stuck || (!mind.greedy && Math.abs(mind.goalY - me.y) < 4) || rnd() < 0.008) {
      mind.greedy = false;
      // Meist auf der eigenen Seite, ab und zu ein Vorstoß über die Mitte.
      const [min, max] = rnd() < 0.3 ? [14, W - 14] : ZONES[player];
      mind.goalY = 30 + rnd() * (H - 60);
      mind.goalX = min + rnd() * (max - min);
    }
    return { x: clamp((mind.goalX - me.x) / 12, -0.7, 0.7), y: clamp((mind.goalY - me.y) / 8, -0.8, 0.8), fire: false, analog: true };
  }

  /** Sonnenuntergang: der Sieger groß in der Mitte, der Verlierer trottet davon. */
  ending(g: CanvasRenderingContext2D, t: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    sky(g, ["#3a1740", "#6b2148", "#a8324a", "#dd5a3f", "#f58b45", "#ffb95c"], 168);
    // Untergehende Sonne, unten von Dunststreifen zerschnitten
    const sun = 96 + Math.min(t, 300) * 0.12;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, sun + 8);
    for (let dy = 10; dy < 46; dy += 8) g.rect(0, sun + dy, W, 6);
    g.clip();
    disc(g, "#ffe27a", W / 2, sun, 46);
    g.restore();
    for (const [x, w, h] of [[-10, 74, 44], [18, 34, 66], [236, 40, 60], [262, 80, 38]] as const) rect(g, "#5b2140", x, 168 - h, w, h);
    rect(g, "#c98a3c", 0, 168, W, H);
    rect(g, "#e9bd6b", 0, 168, W, 3);
    for (let i = 0; i < 40; i++) rect(g, "#a8763a", (i * 83) % W, 176 + ((i * 47) % 60), 6, 1);
    const loser = 1 - winner;
    const away = winner ? -1 : 1;
    const step = Math.floor(t / 10) % 2;
    STAND[loser]![step]!.draw(g, W / 2 + away * (56 + t * 0.35), 178, { flip: away < 0 });

    // Sieger springt vor Freude und wirft den Hut
    const grow = Math.min(1, t / 40);
    const scale = 1 + 4 * grow * (2 - grow);
    const jump = hop(t, 14);
    const toss = t > 60 ? ((t - 60) % 90) / 60 : 0;
    const flying = toss > 0 && toss < 1;
    g.save();
    rect(g, "#a8763a", W / 2 - 34 + jump, 222, 68 - jump * 2, 5);
    g.translate(W / 2, 224 - 8.5 * scale - jump);
    g.scale(scale, scale);
    (flying ? BARE[winner]! : STAND[winner]![0]!).draw(g, 0, 0, { flip: winner === 1 });
    if (flying) HATS[winner]!.draw(g, 0, -7 - Math.sin(toss * Math.PI) * 14, { flip: winner === 1, steps: Math.floor(toss * 32) });
    g.restore();
  }

  draw(g: CanvasRenderingContext2D): void {
    this.ground.draw(g, this.scene, (b) => this.paintGround(b));
    for (const o of this.obstacles) if (FLAT.includes(o.kind)) this.drawObstacle(g, o);
    if (this.crate && (this.crate.life > 120 || this.crate.life % 16 > 6)) this.drawCrate(g, this.crate);
    for (const o of this.obstacles) {
      if (FLAT.includes(o.kind)) continue;
      if (o.kind !== "teich") rect(g, this.look[3], o.x + 2, o.y + o.h - 2, o.w, 4);
      this.drawObstacle(g, o);
    }
    // Warnlicht, solange die Lok noch oberhalb des Bildes ist
    for (const o of this.obstacles) if (o.kind === "lok" && o.y > -100 && o.y < 0 && this.tick % 20 < 10) for (const x of [o.x - 10, o.x + 33]) rect(g, "#ff3b1f", x, 10, 5, 5);
    this.men.forEach((m, i) => {
      const flip = m.face < 0;
      rect(g, this.look[3], m.x - 6, m.y + (m.down ? 6 : 8), 13, 2);
      if (m.down) {
        FALLEN[i]!.draw(g, m.x, m.y + 3, { flip });
        HATS[i]!.draw(g, m.x + (flip ? 6 : -6), m.y - Math.sin((1 - this.freeze / 80) * Math.PI) * 26, { flip, steps: this.freeze });
        return;
      }
      if (m.aiming) {
        for (const b of this.volley(m, i as PlayerIndex)) {
          for (let t = 3; t < 25; t += 3) rect(g, TEAM[i]!, b.x + b.vx * t, b.y + b.vy * t, 2, 2);
        }
      }
      const look = STAND[i]![Math.floor(m.step / 7) % 2]!;
      if (m.small) big(g, look, m.x, m.y + 8, 0.6, { flip });
      else look.draw(g, m.x, m.y, { flip });
      const has: Record<Extra, boolean> = { stern: m.star, faecher: m.fan > 0, stiefel: m.boots, hufeisen: m.luck, colt: m.twin, dynamit: m.bomb, uhr: false, geist: m.ghost > 0, dick: m.big > 0, trank: false, wirbel: false, splitter: m.split > 0, pfanne: m.pan };
      const own = EXTRAS.filter((e) => has[e]);
      // Gebremst: Schneckenspur aus Punkten unter den Füßen
      if (m.slow > 0) for (let n = 0; n < 3; n++) if ((this.tick >> 3) % 4 > n) rect(g, "#7a4ab0", m.x - 7 + n * 6, m.y + 11, 3, 3);
      own.forEach((e, n) => ICONS[e].draw(g, m.x + (n - (own.length - 1) / 2) * 10, m.y - 15));
    });
    for (const b of this.bullets) {
      if (b.big) {
        rect(g, "#2a1420", b.x - 5, b.y - 4, 10, 8);
        rect(g, "#2a1420", b.x - 4, b.y - 5, 8, 10);
      }
      rect(g, this.look[3], b.x - 2, b.y + 8, 5, 2);
      if (b.split) for (const d of [-5, 4]) rect(g, "#ff8a3c", b.x - 1, b.y + d, 2, 2);
      // Geisterkugeln flackern
      if (!b.ghost || this.tick % 4 < 3) drawShot(g, b);
      if (b.ghost) rect(g, "#e4fbff", b.x - b.vx * 3 - 1, b.y - b.vy * 3 - 1, 3, 3);
      if (b.bomb) rect(g, this.tick % 6 < 3 ? "#ffe27a" : "#ff3b1f", b.x - 1, b.y - 7, 3, 3);
    }
    // Nach einem Treffer steht der Spielstand groß im Bild.
    if (this.freeze > 0 || this.result) {
      for (const [i, x] of [[0, W / 2 - 62], [1, W / 2 + 62]] as const) {
        for (const d of [-3, 3]) {
          drawNumber(g, this.score[i], x + d, 62, 11, "#fffdf0");
          drawNumber(g, this.score[i], x, 62 + d, 11, "#fffdf0");
        }
        drawNumber(g, this.score[i], x, 62, 11, TEAM[i]);
      }
      for (const y of [50, 68]) rect(g, "#5a3015", W / 2 - 4, y, 8, 8);
    }
    this.fx.draw(g);
    // Schneeflocken und Glühwürmchen
    const { look } = SCENES[this.scene]!;
    if (look === "schnee") for (let i = 0; i < 34; i++) rect(g, "#ffffff", (i * 57 + Math.sin(this.tick / 40 + i) * 9 + this.tick / 5) % W, (i * 41 + this.tick * (0.4 + (i % 3) * 0.2)) % H, 2, 2);
    if (look === "nacht") for (let i = 0; i < 7; i++) if ((this.tick + i * 31) % 90 < 55) rect(g, "#ffe27a", 30 + i * 41 + Math.sin(this.tick / 50 + i * 2) * 14, 40 + ((i * 67) % 160) + Math.cos(this.tick / 37 + i) * 10, 2, 2);
  }

  private get look(): (typeof LOOKS)[Look] {
    return LOOKS[SCENES[this.scene]!.look ?? "sand"];
  }

  /** Boden, Zaun und Schienen; ändern sich nur mit dem Schauplatz. */
  private paintGround(g: CanvasRenderingContext2D): void {
    const look = SCENES[this.scene]!.look ?? "sand";
    const [ground, dark, light, shadow] = LOOKS[look];
    rect(g, ground, 0, 0, W, H);
    if (look === "dielen") {
      for (let y = 8; y < H; y += 15) {
        rect(g, dark, 0, y, W, 1);
        rect(g, light, 0, y + 1, W, 1);
        for (let x = (y * 7) % 60; x < W; x += 76) {
          rect(g, dark, x, y, 1, 15);
          for (const d of [-4, 4]) rect(g, shadow, x + d, y + 7, 1, 1);
        }
      }
    } else {
      // Sanfte Bodenwellen, dann Steinchen und Halme
      for (let i = 0; i < 14; i++) {
        const [x, y, w] = [(i * 131) % W, 18 + ((i * 67) % (H - 30)), 34 + ((i * 13) % 40)];
        rect(g, dark, x - w / 2, y, w, 3);
        rect(g, dark, x - w / 2 + 6, y - 2, w - 14, 2);
        rect(g, light, x - w / 2 + 8, y - 3, w - 20, 1);
      }
      for (let i = 0; i < 60; i++) rect(g, i % 3 ? dark : light, (i * 83) % W, 12 + ((i * 47) % (H - 16)), i % 3 ? 5 : 3, 1);
      for (let i = 0; i < 16; i++) {
        const [x, y] = [(i * 107 + 22) % W, 20 + ((i * 59) % (H - 34))];
        if (look === "hoehle" || look === "glut" || i % 3 === 0) {
          rect(g, shadow, x, y + 2, 5, 2);
          rect(g, look === "schnee" ? "#ffffff" : light, x, y, 4, 3);
        } else for (const [dx, h] of [[0, 4], [2, 6], [4, 3]] as const) rect(g, look === "schnee" ? "#8fa79a" : look === "nacht" ? "#54705f" : "#7a8f3e", x + dx, y + 5 - h, 1, h);
      }
      if (look === "wiese") for (let i = 0; i < 22; i++) {
        const [x, y] = [(i * 61 + 9) % W, 16 + ((i * 37) % (H - 24))];
        rect(g, i % 2 ? "#fffdf0" : "#f08a78", x - 1, y, 3, 1);
        rect(g, i % 2 ? "#fffdf0" : "#f08a78", x, y - 1, 1, 3);
        rect(g, "#ffd23c", x, y, 1, 1);
      }
      // Ein Kuhschädel bleicht in der Wüste vor sich hin
      if (look === "sand" || look === "glut") {
        rect(g, "#fff8e4", 24, 206, 7, 6);
        rect(g, "#fff8e4", 26, 212, 3, 4);
        for (const x of [21, 31]) rect(g, "#fff8e4", x, 204, 3, 2);
        for (const x of [25, 29]) rect(g, "#5a3015", x, 208, 1, 2);
      }
    }
    // Zaun, im Winter mit Schneehaube
    rect(g, "#a8602a", 0, 0, W, 6);
    rect(g, "#c98044", 0, 1, W, 1);
    rect(g, "#7a4219", 0, 6, W, 2);
    rect(g, shadow, 0, 8, W, 2);
    for (let x = 6; x < W; x += 28) rect(g, "#7a4219", x, 0, 4, 8);
    if (look === "schnee") for (let x = 0; x < W; x += 9) rect(g, "#ffffff", x, 0, 9, 2 + ((x * 7) % 3));
    for (const { x } of this.obstacles.filter((o) => o.kind === "lok")) {
      rect(g, dark, x - 7, 0, 42, H);
      for (let y = 0; y < H; y += 10) {
        rect(g, "#7a4f28", x - 4, y + 1, 36, 4);
        rect(g, "#a8763a", x - 4, y, 36, 3);
      }
      for (const dx of [2, 24]) {
        rect(g, "#6b6474", x + dx, 0, 2, H);
        rect(g, "#b4b1bd", x + dx, 0, 1, H);
      }
    }
  }

  private drawCrate(g: CanvasRenderingContext2D, c: { x: number; y: number; extra: Extra }): void {
    const y = c.y - (this.tick % 50 < 25 ? 1 : 0);
    rect(g, this.look[3], c.x - 8, c.y + 7, 17, 3);
    rect(g, "#5a3015", c.x - 8, y - 8, 16, 16);
    rect(g, "#fff3c4", c.x - 7, y - 7, 14, 14);
    ICONS[c.extra].draw(g, c.x, y);
    // Ein Glanz wandert über die Kiste
    const shine = this.tick % 90;
    if (shine < 14) rect(g, "#ffffff", c.x - 7 + shine, y - 7, 1, 14);
  }

  private drawObstacle(g: CanvasRenderingContext2D, o: Obstacle): void {
    const { x, y, w, h } = o;
    if (o.kind === "kaktus") return KAKTUS.draw(g, x + w / 2, y + h / 2);
    if (o.kind === "busch") return BUSCH.draw(g, x + w / 2, y + h / 2, { steps: Math.floor(y / 3) });
    if (o.kind === "fass" || o.kind === "pulver") {
      const powder = o.kind === "pulver";
      const wood = powder ? "#c22a18" : "#a8602a";
      rect(g, wood, x + 1, y, w - 2, h);
      rect(g, wood, x, y + 3, w, h - 6);
      rect(g, powder ? "#ff7a52" : "#c98044", x + 3, y, 2, h);
      rect(g, "#d9d2c2", x, y + 4, w, 1);
      rect(g, "#d9d2c2", x, y + h - 5, w, 1);
      if (powder) {
        rect(g, "#ffe27a", x + 5, y + 6, 5, 5);
        rect(g, "#2a1420", x + 6, y + 7, 3, 3);
        rect(g, this.tick % 16 < 8 ? "#ffe27a" : "#ff8a3c", x + 6, y - 3, 2, 3);
      }
    } else if (o.kind === "mauer") {
      rect(g, "#8f4a2c", x, y, w, h);
      rect(g, "#c9764a", x, y, w, h - 3);
      for (let row = 0; row * 5 < h - 3; row++) {
        rect(g, "#8f4a2c", x, y + row * 5 + 4, w, 1);
        for (let c = row % 2 ? 4 : 8; c < w; c += 8) rect(g, "#8f4a2c", x + c, y + row * 5, 1, Math.min(4, h - 3 - row * 5));
      }
      rect(g, "#e59c6c", x, y, w, 1);
    } else if (o.kind === "tisch") {
      rect(g, this.look[3], x + 1, y + h - 1, w - 2, 3);
      rect(g, "#6e3c1c", x + 3, y, w - 6, h);
      rect(g, "#6e3c1c", x, y + 3, w, h - 6);
      rect(g, "#a8602a", x + 3, y, w - 6, h - 4);
      rect(g, "#a8602a", x + 1, y + 3, w - 2, h - 9);
      rect(g, "#fffdf0", x + 5, y + 4, 4, 5);
      rect(g, "#d4301c", x + 6, y + 5, 2, 2);
      rect(g, "#fffdf0", x + 10, y + 6, 4, 5);
      rect(g, "#66b765", x + w - 6, y + 2, 3, 6);
    } else if (o.kind === "kutsche") {
      for (const wx of [x - 1, x + w - 3]) for (const wy of [y + 3, y + h - 13]) {
        rect(g, "#4a2416", wx, wy, 4, 10);
        rect(g, "#c98a3c", wx + 1, wy + (Math.floor(this.tick / 6) % 3) * 3, 2, 2);
      }
      rect(g, "#7a2418", x + 2, y, w - 4, h);
      rect(g, "#b8402a", x + 4, y + 2, w - 8, h - 4);
      rect(g, "#ffe27a", x + 4, y + 10, w - 8, 2);
      rect(g, "#ffe27a", x + 4, y + h - 12, w - 8, 2);
      rect(g, "#5a3015", x + 8, y + 15, w - 16, h - 30);
    } else if (o.kind === "kristall") {
      rect(g, "#3f7fa8", x + 2, y + 4, w - 4, h - 4);
      rect(g, "#3f7fa8", x, y + 9, w, h - 12);
      rect(g, "#7fd4ea", x + 4, y, w - 8, h - 3);
      rect(g, "#7fd4ea", x + 1, y + 10, 3, h - 14);
      rect(g, "#e4fbff", x + 5, y + 2, 2, h - 8);
      if ((this.tick + x * 3) % 70 < 12) rect(g, "#ffffff", x + w - 5, y + 5, 3, 3);
    } else if (o.kind === "teich") {
      rect(g, "#6f9a4a", x + 8, y - 2, w - 16, h + 4);
      rect(g, "#6f9a4a", x - 2, y + 8, w + 4, h - 16);
      rect(g, "#3f9fc0", x + 9, y, w - 18, h);
      rect(g, "#3f9fc0", x, y + 9, w, h - 18);
      for (let i = 0; i < 9; i++) rect(g, "#a8ecec", x + 6 + ((i * 23 + Math.floor(this.tick / 12)) % (w - 20)), y + 12 + ((i * 17) % (h - 24)), 8, 1);
    } else if (o.kind === "geysir") {
      const at = this.tick % GEYSER;
      const heat = at > BUBBLE;
      rect(g, "#8f5a48", x + 3, y, w - 6, h);
      rect(g, "#8f5a48", x, y + 3, w, h - 6);
      rect(g, "#e8d9c0", x + 4, y + 2, w - 8, h - 4);
      rect(g, "#e8d9c0", x + 2, y + 4, w - 4, h - 8);
      rect(g, heat && this.tick % 12 < 6 ? "#e4fbff" : "#3f9fc0", x + 5, y + 4, w - 10, h - 8);
      rect(g, "#1f5f80", x + w / 2 - 3, y + h / 2 - 2, 6, 4);
      if (at >= ERUPT) {
        const tall = Math.min(46, (at - ERUPT) * 6, (GEYSER - at) * 5);
        rect(g, "#a8ecec", x + w / 2 - 5, y + h / 2 - tall, 10, tall);
        rect(g, "#ffffff", x + w / 2 - 2 + (this.tick % 4 < 2 ? 1 : -1), y + h / 2 - tall - 3, 4, tall + 3);
        rect(g, "#e4fbff", x + w / 2 - 9, y + h / 2 - tall - 2, 18, 5);
      }
    } else if (o.kind === "treibsand") {
      rect(g, "#c08f45", x + 8, y, w - 16, h);
      rect(g, "#c08f45", x, y + 8, w, h - 16);
      // Ringe ziehen sich langsam zur Mitte zusammen
      for (let n = 0; n < 4; n++) {
        const f = 1 - ((this.tick / 160 + n / 4) % 1);
        const rw = (w - 14) * f;
        const rh = (h - 14) * f;
        for (const s of [-1, 1]) {
          rect(g, "#a87832", x + w / 2 - rw / 2 + 3, y + h / 2 + (s * rh) / 2, rw - 6, 2);
          rect(g, "#a87832", x + w / 2 + (s * rw) / 2 - 1, y + h / 2 - rh / 2 + 3, 2, rh - 6);
        }
      }
    } else if (o.kind === "schneemann") {
      rect(g, "#b7c7d6", x + 1, y + 11, 12, 9);
      rect(g, "#ffffff", x + 2, y + 10, 9, 9);
      rect(g, "#b7c7d6", x + 3, y + 4, 8, 7);
      rect(g, "#ffffff", x + 3, y + 4, 7, 6);
      rect(g, "#2a2433", x + 4, y, 6, 3);
      rect(g, "#2a2433", x + 2, y + 3, 10, 1);
      for (const ex of [5, 8]) rect(g, "#2a1420", x + ex, y + 5, 1, 2);
      rect(g, "#ff8a3c", x + 6, y + 7, 4, 1);
      rect(g, "#d4301c", x + 3, y + 9, 8, 2);
      for (const by of [13, 16]) rect(g, "#2a1420", x + 6, y + by, 1, 1);
    } else if (o.kind === "heu") {
      rect(g, this.look[3], x + 1, y + h - 1, w - 2, 3);
      rect(g, "#c9922a", x + 2, y, w - 4, h);
      rect(g, "#c9922a", x, y + 3, w, h - 6);
      rect(g, "#f4d06a", x + 2, y + 1, w - 4, h - 5);
      for (let i = 0; i < 6; i++) rect(g, "#c9922a", x + 3 + ((i * 7) % (w - 7)), y + 3 + ((i * 5) % (h - 7)), 4, 1);
      for (const s of [x + 5, x + w - 7]) rect(g, "#8a4a1c", s, y, 2, h);
    } else if (o.kind === "stollen") {
      // Holzrahmen, dahinter Dunkelheit mit wanderndem Schimmer
      rect(g, "#5a3015", x, y, w, h);
      rect(g, "#a8602a", x + 1, y + 1, w - 2, 2);
      rect(g, "#a8602a", x + 1, y + h - 3, w - 2, 2);
      rect(g, "#1c1030", x + 3, y + 4, w - 6, h - 8);
      for (let i = 0; i < 4; i++) rect(g, i % 2 ? "#8a5ae0" : "#5ac8e0", x + 4 + ((i * 5) % (w - 9)), y + 5 + ((i * 11 + Math.floor(this.tick / 4)) % (h - 12)), 2, 2);
    } else if (o.kind === "grab") {
      rect(g, this.look[3], x - 1, y + h - 2, w + 2, 3);
      rect(g, "#8a8794", x, y + 3, w, h - 3);
      rect(g, "#8a8794", x + 2, y, w - 4, 3);
      rect(g, "#b4b1bd", x + 1, y + 2, 2, h - 5);
      rect(g, "#4a4358", x + 5, y + 3, 2, 8);
      rect(g, "#4a4358", x + 3, y + 5, 6, 2);
    } else if (o.kind === "kuh") {
      const walk = Math.floor(this.tick / 12) % 2;
      const front = x < W / 2;
      const at = (dx: number, width: number) => (front ? x + dx : x + w - dx - width);
      for (const [n, dx] of [3, 6, 14, 17].entries()) rect(g, "#4a2416", at(dx, 2), y + 11, 2, n % 2 === walk ? 6 : 5);
      rect(g, "#fffdf0", at(2, 17), y + 3, 17, 9);
      rect(g, "#4a2416", at(4, 5), y + 3, 5, 5);
      rect(g, "#4a2416", at(12, 4), y + 6, 4, 5);
      rect(g, "#4a2416", at(0, 2), y + 4, 2, 7);
      rect(g, "#fffdf0", at(18, 6), y + 1, 6, 7);
      rect(g, "#f0a0a0", at(20, 4), y + 6, 4, 3);
      rect(g, "#2a1420", at(20, 1), y + 3, 1, 2);
      rect(g, "#c98a3c", at(18, 1), y - 1, 1, 2);
      rect(g, "#c98a3c", at(22, 1), y - 1, 1, 2);
    } else if (o.kind === "fels") {
      rect(g, "#8b6f73", x + 4, y, w - 8, h);
      rect(g, "#8b6f73", x, y + 6, w, h - 6);
      rect(g, "#ab9090", x + 5, y + 2, Math.min(9, w - 10), 5);
      rect(g, "#6d5560", x + 3, y + h - 6, w - 6, 4);
    } else if (o.kind === "lok") {
      // Fährt nach unten: vorn sind Schienenräumer und Lampe, hinten das Führerhaus.
      rect(g, "#2a2433", x + 3, y, w - 6, h - 4);
      rect(g, "#4a4358", x + 7, y + 14, w - 14, h - 20);
      rect(g, "#8e1f14", x, y, w, 13);
      rect(g, "#d4301c", x + 2, y + 2, w - 4, 9);
      rect(g, "#c98a3c", x + 3, y + 20, w - 6, 2);
      rect(g, "#15101c", x + 10, y + 26, 8, 8);
      rect(g, "#6b6474", x + 1, y + h - 5, w - 2, 5);
      rect(g, "#ffe27a", x + 11, y + h - 6, 6, 4);
      for (let i = 0; i < 4; i++) {
        const age = (this.tick / 3 + i * 7) % 28;
        const size = 4 + age / 4;
        rect(g, "#f7ecd9", x + 14 - size / 2 + (i % 2 ? 3 : -3), y + 28 - age * 1.8 - size / 2, size, size);
      }
    } else {
      rect(g, "#5b3a4e", x, y, w, h);
      rect(g, "#83566d", x + 3, y + 3, w - 6, h - 6);
      for (let i = 9; i < h - 4; i += 9) rect(g, "#5b3a4e", x + 3, y + i, w - 6, 1);
      rect(g, "#3b3450", x + w / 2 - 2, y + h, 4, CAR - h);
    }
  }
}
