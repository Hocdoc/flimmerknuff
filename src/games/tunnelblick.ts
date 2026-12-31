import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky } from "../finale";
import { drawNumber, drawShot, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 3;
/** Fallen beide zugleich, zählt die Runde nicht; nach so vielen Runden ist trotzdem Schluss. */
export const MAX_ROUNDS = 7;
/** Die Karte besteht aus Klötzchen zu 4 Pixeln. */
export const CELL = 4;
export const COLS = 200;
export const ROWS = 136;
const MW = COLS * CELL;
const MH = ROWS * CELL;

/** Stoffe, geordnet: bis LAVA begehbar, bis TOUGH grabbar, ab ROCK im Weg. */
export const FREE = 0;
export const WATER = 1;
export const LAVA = 2;
export const EARTH = 3;
export const TOUGH = 4;
export const ROCK = 5;
export const CRYSTAL = 6;
export const BORDER = 7;
export const BRICK = 8;

const FULL = 100;
const RUN = 1.7;
const DIG = 0.8;
const CLAW_DIG = 1.45;
const TOUGH_DIG = 0.38;
const DIG_COST = 0.07;
const SHOT_COST = 3;
const SHOT_DAMAGE = 7;
const COOLDOWN = 15;
/** So weit reicht das Licht am Helm. */
export const LIGHT = 60;
export const LAMP = 100;
/** Wer verschnauft, kommt wenigstens bis hierhin wieder zu Kräften. */
export const BREATH = 15;
/** Ab hier bebt die Erde: Das Gebiet wird enger, und beide sehen, wo der andere steckt. */
export const QUAKE = 70 * 60;
const SHRINK = 30 * 60;
const LAST = QUAKE + SHRINK + 15 * 60;
const PAUSE = 130;
/** Innenmaß der Baue, halbe Breite und Höhe in Klötzchen. */
const NEST_W = 7;
const NEST_H = 5;

/** Extras: Dynamit, Knallerbse und Prellschuss für den Feuerknopf, der Rest wirkt sofort. */
export const EXTRAS = ["dynamit", "kralle", "lampe", "wurm", "knallerbse", "kompass", "prellschuss", "kaffee"] as const;
export type Extra = (typeof EXTRAS)[number];
const ICONS: Record<Extra, Sprite> = {
  dynamit: new Sprite([".....y.", "....w..", "..rrw..", ".rRrr..", ".rRrr..", ".www...", ".rRrr..", ".rRrr..", ".rrrr.."], { r: "#c8281c", R: "#ff8a6a", w: "#fff3d8", y: "#ffe27a" }),
  kralle: new Sprite(["w.w.w.w", "w.w.w.w", "sws.sws", "sssssss", ".ggggg.", ".gyyyg.", ".ggggg.", "..ggg.."], { w: "#ffffff", s: "#b8c4d4", g: "#e08a2c", y: "#ffd27a" }),
  lampe: new Sprite(["...k...", "..kkk..", ".k...k.", ".yyyyy.", ".ywwwy.", ".ywwwy.", ".yyyyy.", ".kkkkk.", "..kkk.."], { k: "#8a94a8", y: "#ffb83c", w: "#fffbd0" }),
  wurm: new Sprite(["..ppp....", ".pPpp....", ".p..pp...", "....pP...", "k..ppp...", "pp.pP....", ".pppp....", "..pp....."], { p: "#f08a94", P: "#ffc4c0", k: "#3a1420" }),
  knallerbse: new Sprite(["...ww..", "...w...", "..ggg..", ".gGggg.", "ggGgggg", "ggggggd", ".ggggd.", "..ddd.."], { g: "#5cb040", G: "#d0f090", d: "#2c6a28", w: "#fff3d8" }),
  kompass: new Sprite(["..yyyyy..", ".ywwwwwy.", "ywwwrwwwy", "ywwrrwwwy", "ywwwkwwwy", "ywwwbbwwy", "ywwwbwwwy", ".ywwwwwy.", "..yyyyy.."], { y: "#d89a2c", w: "#fffbe8", r: "#d4301c", b: "#2350b8", k: "#2a1420" }),
  prellschuss: new Sprite(["..mmmm..", ".mWWmmm.", "mWmmmmMm", "mmmmmMmm", "mmmmMmmm", "mmMMmmmm", ".mmmmmm.", "..mmmm.."], { m: "#c050d0", W: "#ffffff", M: "#f0b0ff" }),
  kaffee: new Sprite(["..w..w..", "...w..w.", "..w..w..", "bbbbbb..", "bccccbbb", "bbbbbb.b", "bbbbbbbb", ".bbbb..."], { w: "#e8e0e8", b: "#f4f0ff", c: "#6a3a1c" }),
};
const CLAW_TIME = 900;
const LAMP_TIME = 1200;
const COMPASS_TIME = 900;

type Beast = "engerling" | "geist" | "olm" | "ameise" | "ratte" | "fledermaus" | "salamander" | "pinguin";
/** Alle Tiere schauen nach rechts. */
const BEASTS: Record<Beast, Sprite> = {
  engerling: new Sprite(["...www.www..", ".wwWwwwWwww.", "wwWwwwWwwwoo", "wwwwwwwwwwok", ".wwsswwsswoo", "...oo.oo.oo."], { w: "#f4e4b8", W: "#fffbe8", s: "#c8a878", o: "#c8702c", k: "#2a1420" }),
  geist: new Sprite(["...wwww...", "..wwwwww..", ".wwwwwwww.", ".wwkwwkww.", ".wwkwwkww.", ".wwwwwwww.", "wwwwkkwwww", "wwwwkkwwww", ".wwwwwwww.", ".wwwwwwww.", ".ww.ww.ww.", ".w...w..w."], { w: "#dcf4ff", k: "#30305a" }),
  olm: new Sprite([".........r....", "p...ppppprppp.", "pp.pppPPppppkp", ".pppppppppppp.", "...p..p.rp....", "..p....p......"], { p: "#f4b8b4", P: "#ffe0d8", r: "#e03c4c", k: "#2a1420" }),
  ameise: new Sprite(["......k..k", ".kk.k..kk.", "kkkkkkkkrk", ".kk.kk.kk.", "..k..k..k."], { k: "#4a1c14", r: "#ff8a5a" }),
  ratte: new Sprite(["........gg..", "..gggggggg..", ".gggggggggkg", "pggggggggggp", "p.g.g..g.g..", ".pp........."], { g: "#8a8494", p: "#f0a0a8", k: "#ffe27a" }),
  fledermaus: new Sprite(["v....v.v....v", "vv...vvv...vv", "vvvvvyvyvvvvv", ".vvvvvvvvvvv.", ".v.v.vvv.v.v.", "......v......"], { v: "#6a4a9c", y: "#ffe27a" }),
  salamander: new Sprite(["...k...k.....", ".....kkkk.kk.", "kk.kykkkykkwk", ".kkkkkykkkkkk", "...kkkkkk.kk.", "...k...k....."], { k: "#2a1a1c", y: "#ffc83c", w: "#ffffff" }),
  pinguin: new Sprite(["..kkkkkk...", ".kkkkkkkkk.", "kkkkkkkkwko", ".wwwwwwwwkk", "..wwwwwwww.", "o..kkk....."], { k: "#2a3050", w: "#ffffff", o: "#ffa02c" }),
};

type Rgb = string;
interface Place {
  id: string;
  name: string;
  /** Erde: Grund, zweiter Ton, dunkle und helle Krümel. */
  soil: readonly [Rgb, Rgb, Rgb, Rgb];
  /** Tunnelboden: Grund und Krümel. */
  floor: readonly [Rgb, Rgb];
  /** Zähes: Wurzeln, Knochen, Schotter, Eis. */
  tough: readonly [Rgb, Rgb];
  rock: readonly [Rgb, Rgb, Rgb];
  beasts?: readonly [Beast, number];
  /** Steckt zur Zierde in der Erde. */
  decor: readonly Sprite[];
  light?: number;
}
const FOSSIL = new Sprite(["..ssss..", ".sSSSSs.", "sSssssSs", "sSsSSsSs", "sSssSsSs", ".sSSSsS.", "..ssss.."], { s: "#7a6e78", S: "#d8ccc0" });
const PLACES: readonly Place[] = [
  { id: "garten", name: t("Gemüsegarten", "Vegetable patch"), soil: ["#8a5430", "#7c4828", "#5c321c", "#b07844"], floor: ["#3e2418", "#50301e"], tough: ["#c89858", "#8a6030"], rock: ["#8c8890", "#b8b4b8", "#54505c"], beasts: ["engerling", 3],
    decor: [new Sprite([".g.g.g.", "..ggg..", "...g...", ".ooooo.", ".oOooo.", ".oOooo.", "..ooo..", "..oOo..", "...o...", "...o..."], { g: "#6cb84a", o: "#f0802c", O: "#ffc07a" }), new Sprite(["..g.g..", "...g...", "..rrr..", ".rRrrr.", ".rRrrr.", ".rrrrr.", "..www..", "...w..."], { g: "#6cb84a", r: "#d8386c", R: "#ffa0c0", w: "#fff0f0" }), new Sprite(["...g...", "..yyy..", ".yYyyy.", "yYyyyyy", "yYyyydy", ".yyydy.", "..w.w.."], { g: "#8cc050", y: "#d8a850", Y: "#fff0b8", d: "#a87430", w: "#f0e8d0" })] },
  { id: "steinbruch", name: t("Steinbruch", "Quarry"), soil: ["#a88a64", "#98795a", "#74583e", "#d0b48a"], floor: ["#4c3c34", "#5e4c40"], tough: ["#c4b49c", "#84745f"], rock: ["#8a94a4", "#c0c8d0", "#4c5468"],
    decor: [FOSSIL, new Sprite(["..k...", ".kck..", "kcCck.", "kccck.", ".kck..", "..k..."], { k: "#3c5a7a", c: "#5cc0dc", C: "#ffffff" })] },
  { id: "friedhof", name: t("Friedhof", "Graveyard"), soil: ["#5a5068", "#4e445c", "#362e44", "#7c7088"], floor: ["#221c2e", "#30283e"], tough: ["#e8e0c8", "#a89c84"], rock: ["#6c7a78", "#9cacaa", "#38444a"], beasts: ["geist", 2],
    decor: [new Sprite([".wwwww.", "wwwwwww", "wkkwkkw", "wkkwkkw", "wwwkwww", ".wwwww.", ".w.w.w."], { w: "#ece4cc", k: "#2a2234" }), new Sprite(["..bbbb..", ".bBBBBb.", "bBBwBBBb", "bBwwwBBb", "bBBwBBBb", "bBBwBBBb", ".bBBBBb.", ".bBBBBb.", ".bbbbbb."], { b: "#4a2a1c", B: "#8a5634", w: "#e8c878" })] },
  { id: "ubahn", name: t("U-Bahn", "Underground"), soil: ["#7a6a5c", "#6e5e52", "#4e4240", "#a0907c"], floor: ["#2e2c38", "#3c3a48"], tough: ["#a8a4a0", "#6c6868"], rock: ["#8c8478", "#bcb4a4", "#504a48"], beasts: ["ratte", 1],
    decor: [new Sprite(["rrrrrrrrrrrr", "............", "yyyyyyyyyyyy", "............", "bbbbbbbbbbbb"], { r: "#b8402c", y: "#d8a83c", b: "#3c6cb0" }), new Sprite([".sssss.", "sSwwwSs", "swkwwws", "swwkkws", "swwwwws", "sSwwwSs", ".sssss."], { s: "#8c94a0", S: "#c8d0d8", w: "#f4f0e0", k: "#2a1420" })] },
  { id: "see", name: t("Höhlensee", "Cave lake"), soil: ["#4c6a5c", "#425e54", "#2c443e", "#74947c"], floor: ["#1e302e", "#2a403c"], tough: ["#8cac74", "#5c7c4c"], rock: ["#5c7484", "#94acb8", "#344654"], beasts: ["olm", 2],
    decor: [new Sprite(["...p...", ".pPpPp.", "pPpPpPp", "pPpPpPp", ".pPpPp.", "..ppp.."], { p: "#e0987c", P: "#fcd8b8" }), FOSSIL] },
  { id: "kristall", name: t("Kristallhöhle", "Crystal cave"), soil: ["#583c78", "#4c3268", "#34204c", "#8058a0"], floor: ["#241838", "#34244c"], tough: ["#a878c0", "#70488c"], rock: ["#5cd0dc", "#e4ffff", "#2c70a4"], beasts: ["fledermaus", 2], light: 18,
    decor: [new Sprite(["...m...", "..mMm..", "..mMm.m", "m.mMmmM", "MmmMmMm", ".mMMMm."], { m: "#d85cc0", M: "#ffc8f4" }), new Sprite(["..y..", ".yYy.", "yYYYy", ".yYy.", "..y.."], { y: "#e0b040", Y: "#fffbc0" })] },
  { id: "muell", name: t("Müllhalde", "Rubbish dump"), soil: ["#6c6a3c", "#605e34", "#444424", "#94925a"], floor: ["#2c2c20", "#3c3c2a"], tough: ["#4c8cb0", "#b8583c"], rock: ["#a06c4c", "#d49c70", "#5c3828"], beasts: ["ratte", 2],
    decor: [new Sprite(["sssssss", "sSSSSSs", ".rrrrr.", ".rwwwr.", ".rrrrr.", ".rrrrr.", "sssssss"], { s: "#98a4ac", S: "#d8e4e8", r: "#d04430", w: "#fff0d8" }), new Sprite(["bbb.......", "bBb.......", "bBbb......", "bBBbbbbb..", "bBBBBBBbb.", "bbbbbbbbbb", "k..kkkkkkk"], { b: "#5c3820", B: "#9c6840", k: "#1c1418" }), new Sprite(["..wwww..", ".w....w.", "w.w..w.w", "w......w", "w.w..w.w", "w..ww..w", ".wwwwww."], { w: "#c8d8b0" })] },
  { id: "ameisen", name: t("Ameisenbau", "Ant hill"), soil: ["#b8683c", "#a85c34", "#803e22", "#e09458"], floor: ["#4c2418", "#602f1e"], tough: ["#6c9c3c", "#a8d060"], rock: ["#8c6c5c", "#c09c84", "#503830"], beasts: ["ameise", 7],
    decor: [new Sprite([".www..", "wWwwww", "wwwWww", ".wwwww", "...ww."], { w: "#f4ead0", W: "#ffffff" }), new Sprite(["....gg.", "..gGGg.", ".gGgGg.", "gGgGg..", "gGGg...", "ggg...."], { g: "#4c8c34", G: "#a0d060" })] },
  { id: "vulkan", name: t("Vulkan", "Volcano"), soil: ["#5c3c3c", "#503234", "#361e24", "#8c5648"], floor: ["#281418", "#3a1e20"], tough: ["#8c6c68", "#583c40"], rock: ["#48404c", "#80747c", "#241c28"], beasts: ["salamander", 2],
    decor: [new Sprite(["..r..", ".ror.", "royor", ".ror.", "..r.."], { r: "#a82c1c", o: "#f0702c", y: "#ffe27a" }), new Sprite(["kkkkkk", "kooook", "kokkok", "kooook", "kkkkkk"], { k: "#301c20", o: "#c04c24" })] },
  { id: "eis", name: t("Ewiges Eis", "Permafrost"), soil: ["#8cb4cc", "#80a6c0", "#5c84a4", "#c8e4f0"], floor: ["#34506c", "#406080"], tough: ["#d8f4ff", "#94c8e4"], rock: ["#6c84a8", "#b0c4dc", "#3c4c70"], beasts: ["pinguin", 2],
    decor: [new Sprite(["w..w..w", ".w.w.w.", "..www..", "wwwwwww", "..www..", ".w.w.w.", "w..w..w"], { w: "#f4ffff" }), new Sprite(["......bbbb....", "...bbbbbbbb...", "..bbbbbbbkbb..", ".bbbbbbbbbbbb.", "bbbbbbbbbb.bbw", "bbbbbbbbbb..bw", "bbbbbbbbbw..bb", "bb.bb.bb.w.w.b", "bb.bb.bb..ww.b", "kk.kk.kk....bb"], { b: "#7c5040", k: "#2a1c20", w: "#fffbe8" })] },
];

const FUR = (c: string, d: string, l: string) => ({ b: "#4a3340", B: "#6b4c58", h: c, d, l, L: "#fffbd0", p: "#f4a898", n: "#ff8a94", k: "#1c1018", w: "#fffdf0" });
const COATS = [FUR(TEAM[0], "#8f1a0d", "#ff8a6a"), FUR(TEAM[1], "#14307a", "#7aa8ff")] as const;
/** Von oben, die Nase nach oben; die Pfoten graben abwechselnd. */
const MOLES = COATS.map((c) =>
  [
    ["......n......", "pp...nnn.....", "ppp.bBLBb....", ".pbbhlLlhbb..", "..bhllhhhhbpp", "..bhlhhhhdbpp", "..bhhhhhddb.p", "..bBhhhddBb..", "..bBBBBBBBb..", "...bBBBBBb...", "...pbbbbbp...", "......n......"],
    ["......n......", ".....nnn...pp", "....bBLBb.ppp", "..bbhlLlhbbp.", "ppbhllhhhhb..", "ppbhlhhhhdb..", "p.bhhhhhddb..", "..bBhhhddBb..", "..bBBBBBBBb..", "...bBBBBBb...", "...pbbbbbp...", "......n......"],
  ].map((rows) => new Sprite(rows, c)),
);
/** Von vorn, für die Schlussszene. */
const FRONT = COATS.map((c) => new Sprite(mirror(["......hhh", "....hhhhh", "...hllhLL", "...hlhhLL", "..ddddddd", "...bbbbbb", "...bkwbbb", "...bkkbbn", "...bbbbnn", "....bbbbn", "..bbbbwww", ".bbhhhhhh", "ppbhhhhhh", "pp.hhhhhl", "...dddddd", "...bbbbbb", "...bbb...", "..ppp...."]), c));

export interface Mole {
  x: number; y: number;
  /** Blickrichtung, dorthin geht der Schuss. */
  a: number;
  armor: number; energy: number;
  fired: boolean; cool: number; step: number;
  /** Gräbt gerade; zugleich Takt der Erschütterungen. */
  dig: number;
  /** Zuletzt berührte Erde und wie lange sie noch bremst. */
  soil: number; soilFor: number;
  vx: number; vy: number;
  /** Stoß von Zug, Pinguin oder Knall. */
  kx: number; ky: number;
  claw: number; lamp: number; compass: number; bounce: number;
  special: "dynamit" | "knallerbse" | null;
  hurt: number;
  /** So lange nach einem Treffer heilt der eigene Bau nicht. */
  sore: number;
}
interface Shot { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; life: number; bounces: number }
interface Item { x: number; y: number; kind: Extra }
interface Animal { kind: Beast; x: number; y: number; a: number; t: number; gone: number; hx: number; hy: number }
interface Bomb { x: number; y: number; owner: PlayerIndex; fuse: number; mine: boolean }
/** Erschütterung, wie man sie spürt: grobe Richtung und grobe Stärke, mehr nicht. */
export interface Signal { a: number; near: number; loud: boolean; age: number }
interface Train { x: number; y: number; dir: 1 | -1; hit: [boolean, boolean] }

/** Gedächtnis des Computers; außer Sicht, Spuren im Boden und eigener Karte weiß er nichts. */
interface Brain {
  round: number; field: Int32Array; goal: { x: number; y: number }; plan: number;
  guess: { x: number; y: number; at: number; near: number } | null;
  refuel: boolean; roam: { x: number; y: number } | null;
  seen: number; next: number; dodge: number; side: 1 | -1; back: number;
  px: number; py: number; stuck: number; wild: number; wa: number; rest: boolean;
}
const BOTS = [
  { react: 38, every: 46, hear: 0.35, dodge: 0, plan: 60, dawdle: 0.55 },
  { react: 22, every: 27, hear: 0.75, dodge: 0.4, plan: 40, dawdle: 0.85 },
  { react: 7, every: COOLDOWN, hear: 1, dodge: 0.8, plan: 24, dawdle: 1 },
] as const;
/** Wegsuche auf Feldern zu 8 Pixeln. */
const NC = COLS / 2;
const NR = ROWS / 2;
const STEP_COST = [2, 4, 16, 5, 11, 200, 200, 200, 200] as const;
const buckets: number[][] = Array.from({ length: 512 }, () => []);
const nodeCost = new Uint8Array(NC * NR);

/** Von der Karte Pixel für Pixel gemalt; danach nur noch veränderte Klötzchen. */
class Ground {
  readonly canvas = document.createElement("canvas");
  private g: CanvasRenderingContext2D;
  private inSoil!: Uint32Array;
  private onFloor!: Uint32Array;
  private colors!: { soil: number[]; floor: number[]; tough: number[]; rock: number[]; edge: number[]; brick: number[][] };
  private patch: ImageData;
  private done = 0;
  round = -1;

  constructor() {
    this.canvas.width = MW;
    this.canvas.height = MH;
    this.g = this.canvas.getContext("2d")!;
    this.patch = this.g.createImageData(CELL * 3, CELL * 3);
  }

  sync(game: Tunnelblick): void {
    if (this.round !== game.round) this.start(game);
    const { changed, cells } = game;
    const size = CELL * 3;
    const data = new Uint32Array(this.patch.data.buffer);
    for (; this.done < changed.length; this.done++) {
      const i = changed[this.done]!;
      const x0 = ((i % COLS) - 1) * CELL;
      const y0 = (Math.floor(i / COLS) - 1) * CELL;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[y * size + x] = this.pixel(cells, clamp(x0 + x, 0, MW - 1), clamp(y0 + y, 0, MH - 1));
      this.g.putImageData(this.patch, x0, y0);
    }
  }

  private start(game: Tunnelblick): void {
    this.round = game.round;
    this.done = 0;
    const { place, cells } = game;
    this.colors = { soil: place.soil.map(pack), floor: place.floor.map(pack), tough: place.tough.map(pack), rock: place.rock.map(pack), edge: place.rock.map((c) => dim(pack(c), 0.55)), brick: [["#a83c2c", "#e07858", "#5c1c18"], ["#3458a8", "#7ca4e8", "#182c64"]].map((c) => c.map(pack)) };
    this.inSoil = layer((g) => {
      for (let i = 0; i < 260; i++) {
        const x = 20 + ((i * 197 + noise(i, 3) * 3) % (MW - 40));
        const y = 20 + ((i * 113 + noise(3, i) * 5) % (MH - 40));
        const at = (dx: number, dy: number) => cells[Math.floor((y + dy) / CELL) * COLS + Math.floor((x + dx) / CELL)];
        if ([[0, 0], [-8, -6], [8, -6], [-8, 6], [8, 6]].every(([dx, dy]) => at(dx!, dy!) === EARTH)) place.decor[i % place.decor.length]!.draw(g, x, y, { flip: i % 4 > 1 });
      }
    });
    this.onFloor = layer((g) => {
      for (const y of game.tracks) {
        for (let x = 0; x < MW; x += 10) rect(g, "#5a4438", x, y - 7, 4, 15);
        for (const d of [-5, 4]) {
          rect(g, "#a8b0bc", 0, y + d, MW, 2);
          rect(g, "#e8f0f4", 0, y + d, MW, 1);
        }
      }
      if (place.id === "friedhof") for (const [x, y] of game.crypts) {
        rect(g, "#4c465c", x - 12, y - 7, 24, 14);
        rect(g, "#7a7488", x - 11, y - 6, 22, 11);
        rect(g, "#a8a2b4", x - 1, y - 5, 2, 9);
        rect(g, "#a8a2b4", x - 4, y - 3, 8, 2);
      }
      game.nests.forEach((n, i) => {
        const w = NEST_W * CELL;
        const h = NEST_H * CELL;
        rect(g, i ? "#22345c" : "#5c2420", n.x - w, n.y - h, w * 2, h * 2);
        for (let k = 0; k < 24; k++) rect(g, i ? "#2c4478" : "#743028", n.x - w + ((k * 23) % (w * 2 - 4)), n.y - h + ((k * 11) % (h * 2 - 2)), 5, 1);
        // Teppich, Bett und Kiste
        rect(g, i ? "#3c68b8" : "#b84430", n.x - 12, n.y - 7, 24, 15);
        rect(g, "#ffe9b8", n.x - 10, n.y - 5, 20, 11);
        rect(g, i ? "#3c68b8" : "#b84430", n.x - 8, n.y - 3, 16, 7);
        const s = i ? -1 : 1;
        rect(g, "#7a4a28", n.x - 7 - s * 17, n.y - s * 13 - 5, 14, 9);
        rect(g, "#fff8e8", n.x - 6 - s * 17, n.y - s * 13 - 4, 4, 7);
        rect(g, TEAM[i]!, n.x - 2 - s * 17, n.y - s * 13 - 4, 8, 7);
        rect(g, "#a8743c", n.x - 4 + s * 19, n.y + s * 13 - 4, 9, 8);
        rect(g, "#e0b060", n.x - 3 + s * 19, n.y + s * 13 - 3, 7, 1);
        rect(g, "#ffe27a", n.x + s * 19, n.y + s * 13 - 1, 1, 3);
      });
    });
    const all = this.g.createImageData(MW, MH);
    const data = new Uint32Array(all.data.buffer);
    for (let y = 0, i = 0; y < MH; y++) for (let x = 0; x < MW; x++) data[i++] = this.pixel(cells, x, y);
    this.g.putImageData(all, 0, 0);
  }

  private pixel(cells: Uint8Array, x: number, y: number): number {
    const { soil, floor, tough, brick } = this.colors;
    const n = noise(x, y);
    // Verwackelt nachsehen: so werden aus Klötzchen krumme Ränder.
    const wob = noise((x >> 1) + 91, (y >> 1) + 17);
    const wx = (wob & 3) - 1;
    const wy = ((wob >> 2) & 3) - 1;
    const flat = stuff(cells, x, y);
    if (flat === BRICK) {
      const c = brick[x < MW / 2 ? 0 : 1]!;
      return y % 4 === 3 || (x + (y & 4)) % 8 === 7 ? c[2]! : y % 4 === 0 ? c[1]! : c[0]!;
    }
    let m = stuff(cells, x + wx, y + wy);
    if (m === BRICK) m = flat;
    if (m === FREE) {
      const above = stuff(cells, x + wx, y + wy - 3);
      const shade = above >= EARTH ? 0.62 : 1;
      const deco = this.onFloor[y * MW + x]!;
      const c = deco >>> 24 === 255 ? deco : n > 232 ? floor[1]! : floor[0]!;
      return shade < 1 ? dim(c, shade) : c;
    }
    if (m === WATER) return stuff(cells, x + wx, y + wy - 3) >= EARTH ? WET_EDGE : (x + (wob & 7) + y * 3) % 23 < 5 && y % 5 === 0 ? WET_LIGHT : (n & 1 ? WET : WET_DARK);
    if (m === LAVA) return stuff(cells, x + wx, y + wy - 3) >= EARTH ? HOT_EDGE : noise(x >> 2, y >> 2) > 200 ? HOT_LIGHT : (n > 128 ? HOT : HOT_DARK);
    if (m >= ROCK) {
      const c = m === BORDER ? this.colors.edge : this.colors.rock;
      if (stuff(cells, x + wx - 3, y + wy - 3) < ROCK) return c[1]!;
      if (stuff(cells, x + wx + 3, y + wy + 3) < ROCK) return c[2]!;
      if (m === CRYSTAL) return (x + y) % 11 === 0 ? c[1]! : (x - y + MH) % 13 < 3 ? c[2]! : c[0]!;
      return noise((x >> 2) + 40, y >> 2) > 205 ? c[2]! : n > 238 ? c[1]! : c[0]!;
    }
    // Am Tunnelrand oben eine helle, unten eine dunkle Kante
    if (stuff(cells, x + wx, y + wy - 2) < EARTH) return m === TOUGH ? tough[0]! : soil[3]!;
    if (stuff(cells, x + wx, y + wy + 2) < EARTH) return soil[2]!;
    if (m === TOUGH) return stuff(cells, x + wx + 2, y + wy + 2) !== TOUGH || (x + y * 2 + (wob & 3)) % 9 === 0 ? tough[1]! : tough[0]!;
    const deco = this.inSoil[y * MW + x]!;
    if (deco >>> 24 === 255) return deco;
    if (n < 12) return soil[2]!;
    if (n > 246) return soil[3]!;
    return noise((x + (wob & 3)) >> 4, (y + (wob & 3)) >> 3) > 128 ? soil[1]! : soil[0]!;
  }
}

/** Stoff unter einem Pixel. */
function stuff(cells: Uint8Array, x: number, y: number): number {
  return cells[(y < 0 ? 0 : y >= MH ? ROWS - 1 : y >> 2) * COLS + (x < 0 ? 0 : x >= MW ? COLS - 1 : x >> 2)]!;
}
/** Fester Zufall für Muster, 0 bis 255. */
function noise(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) & 255;
}
/** Farbe als Zahl für ImageData. */
function pack(color: string): number {
  const n = parseInt(color.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}
const [WET_EDGE, WET_LIGHT, WET, WET_DARK] = ["#1c4c78", "#6cc4e0", "#2c74a8", "#2a6ca0"].map(pack) as [number, number, number, number];
const [HOT_EDGE, HOT_LIGHT, HOT, HOT_DARK] = ["#a82414", "#ffd84c", "#f0641c", "#e85418"].map(pack) as [number, number, number, number];
const dim = (c: number, f: number) => ((255 << 24) | ((((c >> 16) & 255) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | ((c & 255) * f)) >>> 0;
function layer(paint: (g: CanvasRenderingContext2D) => void): Uint32Array {
  const c = document.createElement("canvas");
  c.width = MW;
  c.height = MH;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  paint(g);
  return new Uint32Array(g.getImageData(0, 0, MW, MH).data.buffer);
}

const DARK = 270;
const darkness = new Map<number, HTMLCanvasElement>();
/** Finsternis mit einem Loch in der Größe des Lichts. */
function dark(radius: number): HTMLCanvasElement {
  let c = darkness.get(radius);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = DARK * 2;
  const g = c.getContext("2d")!;
  const img = g.createImageData(DARK * 2, DARK * 2);
  const data = new Uint32Array(img.data.buffer);
  for (let y = 0; y < DARK * 2; y++) for (let x = 0; x < DARK * 2; x++) {
    const d = Math.hypot(x - DARK, y - DARK) - radius + (noise(x >> 1, y >> 1) & 3);
    const a = d < -16 ? 0 : d < -7 ? 45 : d < 1 ? 110 : d < 7 ? 175 : 226;
    data[y * DARK * 2 + x] = ((a << 24) | 0x140810) >>> 0;
  }
  g.putImageData(img, 0, 0);
  darkness.set(radius, c);
  return c;
}

export class Tunnelblick implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  round = 0;
  cells = new Uint8Array(COLS * ROWS);
  /** Wie die Karte zu Beginn war; Ameisen stellen das wieder her. */
  private first = new Uint8Array(COLS * ROWS);
  /** Veränderte Klötzchen in ihrer Reihenfolge, zum Nachmalen. */
  changed: number[] = [];
  /** Was jeder zuletzt an einer Stelle gesehen hat: Stoff + 1, 0 = nie. */
  known: [Uint8Array, Uint8Array] = [new Uint8Array(0), new Uint8Array(0)];
  /** Entdeckte Extras, auch wenn sie inzwischen weg sind. */
  found: [Item[], Item[]] = [[], []];
  /** Neues auf der Karte der einzelnen Person, zum Nachmalen. */
  private learned: number[] = [];
  nests: { x: number; y: number }[] = [];
  moles: [Mole, Mole];
  shots: Shot[] = [];
  items: Item[] = [];
  bombs: Bomb[] = [];
  animals: Animal[] = [];
  barrels: { x: number; y: number }[] = [];
  tracks: number[] = [];
  trains: Train[] = [];
  crypts: [number, number][] = [];
  /** Angekündigte Sprengungen im Steinbruch. */
  blasts: { x: number; y: number; fuse: number }[] = [];
  signals: [Signal[], Signal[]] = [[], []];
  age = 0;
  over = false;
  private flowed = 0;
  private wait = 0;
  private placeIndex = -1;
  private left: number[] = [];
  private cams = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  /** Ausschlag des Erdbebenmessers im Spiel allein. */
  private needle: number[] = [];
  private tick = 0;
  private fx = new Particles();
  private brains: [Brain | null, Brain | null] = [null, null];
  private ground: Ground | null = null;
  private chart: { canvas: HTMLCanvasElement; round: number; done: number } | null = null;

  constructor(private o: GameOptions) {
    this.moles = [this.mole(0, 0, 0), this.mole(0, 0, Math.PI)];
    this.startRound();
  }

  get place(): Place {
    return PLACES[this.placeIndex]!;
  }
  get hud(): Hud {
    const quake = this.age >= QUAKE && !this.over;
    return { scores: [this.score[0], this.score[1]], lives: null, middle: quake ? t("Erdbeben!", "Earthquake!") : this.place.name, clock: quake || this.over ? undefined : String(Math.ceil((QUAKE - this.age) / 60)) };
  }

  private mole(x: number, y: number, a: number): Mole {
    return { x, y, a, armor: FULL, energy: FULL, fired: true, cool: 0, step: 0, dig: 0, soil: 0, soilFor: 0, vx: 0, vy: 0, kx: 0, ky: 0, claw: 0, lamp: 0, compass: 0, bounce: 0, special: null, hurt: 0, sore: 0 };
  }

  // ---------------------------------------------------------------- Karte

  /** Setzt ein Klötzchen und sein Gegenstück; so ist jede Karte punktsymmetrisch. */
  private put(c: number, r: number, m: number): void {
    c = Math.round(c);
    r = Math.round(r);
    if (c < 2 || r < 2 || c >= COLS - 2 || r >= ROWS - 2) return;
    this.cells[r * COLS + c] = m;
    this.cells[(ROWS - 1 - r) * COLS + COLS - 1 - c] = m;
  }
  private blob(m: number, c: number, r: number, size: number, squash = 1): void {
    const wave = this.o.random() * 6;
    for (let dy = -size; dy <= size; dy++) for (let dx = -size * 1.3; dx <= size * 1.3; dx++) {
      const a = Math.atan2(dy, dx);
      if (Math.hypot(dx / 1.1, dy / squash) < size * (0.85 + 0.15 * Math.sin(a * 3 + wave))) this.put(c + dx, r + dy, m);
    }
  }
  private vein(m: number, c: number, r: number, a: number, length: number, width: number, bend = 0.25): void {
    for (let k = 0; k < length; k++) {
      for (let dy = -width; dy <= width; dy++) for (let dx = -width; dx <= width; dx++) if (dx * dx + dy * dy <= width * width + 0.5) this.put(c + dx, r + dy, m);
      c += Math.cos(a);
      r += Math.sin(a);
      a += (this.o.random() - 0.5) * bend * 2;
    }
  }

  private build(): void {
    const { random } = this.o;
    const any = (lo: number, hi: number) => lo + random() * (hi - lo);
    const many = (n: number, f: (c: number, r: number) => void) => {
      for (let i = 0; i < n; i++) f(any(6, COLS - 6), any(6, ROWS - 6));
    };
    this.cells.fill(EARTH);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (c < 2 || r < 2 || c >= COLS - 2 || r >= ROWS - 2) this.cells[r * COLS + c] = BORDER;
    this.tracks = [];
    this.crypts = [];
    let nestRow = Math.round(any(24, ROWS - 24));
    switch (this.place.id) {
      case "garten":
        many(3, (c, r) => this.vein(FREE, c, r, any(-0.6, 0.6), 34, 1.5));
        many(26, (c, r) => this.vein(TOUGH, c, r, any(1, 2.1), any(12, 30), 0.8));
        many(6, (c, r) => this.blob(ROCK, c, r, any(2, 4)));
        break;
      case "steinbruch":
        many(9, (c, r) => this.blob(TOUGH, c, r, any(4, 8)));
        many(17, (c, r) => this.blob(ROCK, c, r, any(4, 8), any(0.6, 1)));
        break;
      case "friedhof":
        many(18, (c, r) => this.vein(TOUGH, c, r, any(0, 6), any(5, 12), 0.8, 0.05));
        many(5, (c, r) => {
          c = Math.round(clamp(c, 14, COLS - 14));
          r = Math.round(clamp(r, 12, ROWS - 12));
          for (let y = -5; y <= 5; y++) for (let x = -9; x <= 9; x++) this.put(c + x, r + y, (Math.abs(y) === 5 || Math.abs(x) === 9) && Math.abs(x) > 2 && Math.abs(y) > 1 ? ROCK : FREE);
          this.crypts.push([(c + 0.5) * CELL, (r + 0.5) * CELL], [MW - (c + 0.5) * CELL, MH - (r + 0.5) * CELL]);
        });
        break;
      case "ubahn": {
        nestRow = Math.round(any(56, ROWS - 56));
        const row = Math.round(any(22, 34));
        many(9, (c, r) => this.blob(ROCK, c, r, any(2, 5)));
        many(9, (c, r) => this.blob(TOUGH, c, r, any(3, 5)));
        // Bahnsteige und Quergänge
        for (const c of [any(40, 70), any(110, 160)]) {
          this.vein(FREE, c, row, Math.PI / 2, 36, 1.6, 0.08);
          for (let x = -14; x <= 14; x++) for (let y = 3; y < 8; y++) this.put(c + x, row + y, FREE);
        }
        for (let c = 2; c < COLS - 2; c++) for (let r = -5; r <= 5; r++) this.put(c, row + r, Math.abs(r) < 4 ? FREE : this.cells[(row + r) * COLS + c]! === FREE ? FREE : EARTH);
        this.tracks = [(row + 0.5) * CELL, MH - (row + 0.5) * CELL];
        break;
      }
      case "see":
        many(8, (c, r) => this.blob(ROCK, c, r, any(2, 5)));
        many(5, (c, r) => this.blob(TOUGH, c, r, any(3, 5)));
        many(3, (c, r) => this.blob(WATER, c, r, any(9, 14), 0.7));
        this.blob(WATER, COLS / 2 - any(0, 14), ROWS / 2, 19, 0.75);
        break;
      case "kristall":
        many(5, (c, r) => this.blob(FREE, c, r, any(8, 13), 0.8));
        many(3, (c, r) => this.vein(FREE, c, r, any(0, 6), 40, 1.6));
        many(17, (c, r) => this.blob(CRYSTAL, c, r, any(1.6, 3.6)));
        break;
      case "muell":
        many(4, (c, r) => this.vein(FREE, c, r, any(0, 6), 36, 1.6));
        many(15, (c, r) => this.blob(TOUGH, c, r, any(2, 5), any(0.5, 1)));
        many(12, (c, r) => {
          const w = any(4, 10);
          const h = any(3, 5);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.put(c + x, r + y, ROCK);
        });
        break;
      case "ameisen":
        many(5, (c, r) => this.blob(ROCK, c, r, any(2, 4)));
        many(6, (c, r) => this.blob(TOUGH, c, r, any(2, 4)));
        many(9, (c, r) => this.vein(FREE, c, r, any(0, 6), any(30, 60), 1.6));
        many(5, (c, r) => this.blob(FREE, c, r, any(5, 8), 0.7));
        break;
      case "vulkan":
        many(12, (c, r) => this.blob(ROCK, c, r, any(3, 6)));
        many(6, (c, r) => this.blob(TOUGH, c, r, any(3, 5)));
        many(5, (c, r) => this.blob(LAVA, c, r, any(4, 7), 0.7));
        many(4, (c, r) => this.vein(FREE, c, r, any(0, 6), 36, 1.6));
        break;
      default:
        many(12, (c, r) => this.blob(TOUGH, c, r, any(4, 8), 0.6));
        many(7, (c, r) => this.blob(ROCK, c, r, any(3, 5)));
        many(5, (c, r) => this.vein(FREE, c, r, any(0, 6), 60, 2.2, 0.03));
        many(3, (c, r) => this.blob(FREE, c, r, any(7, 10), 0.8));
    }
    // Baue: Mauer mit je einer Öffnung nach allen Seiten, ringsum weiche Erde
    const nc = 20;
    for (let r = -NEST_H - 5; r <= NEST_H + 5; r++) for (let c = -NEST_W - 5; c <= NEST_W + 5; c++) {
      const [x, y] = [Math.abs(c), Math.abs(r)];
      if (x <= NEST_W && y <= NEST_H) this.put(nc + c, nestRow + r, FREE);
      else if (x <= NEST_W + 1 && y <= NEST_H + 1) this.put(nc + c, nestRow + r, x > 2 && y > 2 ? BRICK : FREE);
      else if (this.cells[(nestRow + r) * COLS + nc + c]! !== FREE) this.put(nc + c, nestRow + r, EARTH);
    }
    const [x, y] = [(nc + 0.5) * CELL, (nestRow + 0.5) * CELL];
    this.nests = [{ x, y }, { x: MW - x, y: MH - y }];
    if (!this.reach()[this.cell(this.nests[1]!.x, this.nests[1]!.y)]) {
      // Sollte Fels den Weg versperren, führt mitten hindurch ein weicher Streifen.
      const steps = Math.ceil(Math.hypot(COLS / 2 - nc, ROWS / 2 - nestRow));
      this.vein(EARTH, nc + 10, nestRow, 0, 4, 2, 0);
      for (let k = Math.ceil(steps * 0.14); k <= steps; k++) this.vein(EARTH, nc + ((COLS / 2 - nc) * k) / steps, nestRow + ((ROWS / 2 - nestRow) * k) / steps, 0, 1, 2);
    }
  }

  private cell(x: number, y: number): number {
    return clamp(Math.floor(y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(x / CELL), 0, COLS - 1);
  }
  /** Alle Klötzchen, zu denen ein Maulwurf vom roten Bau aus kommt. */
  reach(): Uint8Array {
    const seen = new Uint8Array(COLS * ROWS);
    const fits = (i: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.cells[i + dy * COLS + dx]! >= ROCK) return false;
      return true;
    };
    const queue = [this.cell(this.nests[0]!.x, this.nests[0]!.y)];
    seen[queue[0]!] = 1;
    while (queue.length) {
      const i = queue.pop()!;
      for (const d of [1, -1, COLS, -COLS]) if (!seen[i + d] && fits(i + d)) {
        seen[i + d] = 1;
        queue.push(i + d);
      }
    }
    return seen;
  }

  private startRound(): void {
    const { random } = this.o;
    if (!this.left.length) this.left = PLACES.map((_, i) => i).filter((i) => i !== this.placeIndex);
    this.placeIndex = this.left.splice(Math.floor(random() * this.left.length), 1)[0]!;
    this.round++;
    this.build();
    this.first = this.cells.slice();
    this.changed = [];
    this.learned = [];
    this.known = [new Uint8Array(COLS * ROWS), new Uint8Array(COLS * ROWS)];
    this.found = [[], []];
    this.signals = [[], []];
    this.needle = [];
    const [a, b] = this.nests as [{ x: number; y: number }, { x: number; y: number }];
    this.moles = [this.mole(a.x, a.y, 0), this.mole(b.x, b.y, Math.PI)];
    this.shots = [];
    this.bombs = [];
    this.trains = [];
    this.blasts = [];
    this.barrels = [];
    this.animals = [];
    this.items = [];
    this.age = this.flowed = 0;
    this.over = false;
    // Extras, Fässer und Tiere immer paarweise, damit beide gleich weit haben
    const reach = this.reach();
    const spot = (ok: (m: number) => boolean): [number, number] => {
      for (let n = 0; n < 400; n++) {
        const x = 24 + random() * (MW - 48);
        const y = 24 + random() * (MH - 48);
        if (reach[this.cell(x, y)] && ok(this.cells[this.cell(x, y)]!) && this.nests.every((s) => Math.hypot(s.x - x, s.y - y) > 90) && this.items.every((s) => Math.hypot(s.x - x, s.y - y) > 40)) return [x, y];
      }
      return [MW / 2, MH / 2];
    };
    const kinds = [...EXTRAS];
    for (let k = 0; k < 7; k++) {
      const kind = kinds.splice(Math.floor(random() * kinds.length), 1)[0]!;
      const [x, y] = spot((m) => m === EARTH || m === TOUGH);
      this.items.push({ x, y, kind }, { x: MW - x, y: MH - y, kind });
    }
    if (this.place.id === "muell") for (let k = 0; k < 9; k++) {
      const [x, y] = spot((m) => m === EARTH);
      this.barrels.push({ x, y }, { x: MW - x, y: MH - y });
    }
    const [kind, pairs] = this.place.beasts ?? ["ratte", 0];
    for (let k = 0; k < pairs; k++) {
      const [x, y] = spot(kind === "engerling" || kind === "geist" ? (m) => m === EARTH : kind === "olm" ? (m) => m === WATER : (m) => m === FREE);
      const a = random() * 6.28;
      for (const [hx, hy, turn] of [[x, y, 0], [MW - x, MH - y, Math.PI]] as const) {
        // Ein wenig Platz ums Nest
        if (kind !== "olm" && kind !== "geist") this.carve(hx, hy, 9);
        this.animals.push({ kind, x: hx, y: hy, a: a + turn, t: 60, gone: 0, hx, hy });
      }
    }
    for (const i of [0, 1] as const) {
      this.look(i);
      this.follow(i, 1);
    }
  }

  // ---------------------------------------------------------------- Regeln

  private set(i: number, m: number): void {
    if (this.cells[i] === m) return;
    this.cells[i] = m;
    this.changed.push(i);
  }
  /** Räumt Erde rund um einen Punkt weg; hard sprengt auch Fels. */
  private carve(x: number, y: number, r: number, hard = false): number {
    let n = 0;
    for (let cy = Math.floor((y - r) / CELL); cy <= (y + r) / CELL; cy++) for (let cx = Math.floor((x - r) / CELL); cx <= (x + r) / CELL; cx++) {
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
      const i = cy * COLS + cx;
      const m = this.cells[i]!;
      if ((m !== EARTH && m !== TOUGH && !(hard && (m === ROCK || m === CRYSTAL))) || Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) > r) continue;
      this.set(i, FREE);
      n++;
    }
    return n;
  }
  /** Das Härteste, was ein Körper an dieser Stelle berührt. */
  private touch(x: number, y: number): number {
    const r = 4.5;
    let worst = 0;
    for (let cy = Math.floor((y - r) / CELL); cy <= (y + r) / CELL; cy++) for (let cx = Math.floor((x - r) / CELL); cx <= (x + r) / CELL; cx++) {
      const m = this.cells[cy * COLS + cx] ?? BORDER;
      if (m <= worst) continue;
      const dx = x - clamp(x, cx * CELL, (cx + 1) * CELL);
      const dy = y - clamp(y, cy * CELL, (cy + 1) * CELL);
      if (dx * dx + dy * dy < r * r) worst = m;
    }
    return worst;
  }

  lightOf(i: PlayerIndex): number {
    return (this.moles[i].lamp > 0 ? LAMP : LIGHT) + (this.place.light ?? 0);
  }
  /** Ob dieser Maulwurf die Stelle in seinem Licht hat. */
  sees(i: PlayerIndex, x: number, y: number): boolean {
    return Math.hypot(this.moles[i].x - x, this.moles[i].y - y) < this.lightOf(i);
  }
  private look(i: PlayerIndex): void {
    const m = this.moles[i];
    const known = this.known[i];
    const r = Math.floor(this.lightOf(i) / CELL);
    const [c, w] = [Math.floor(m.x / CELL), Math.floor(m.y / CELL)];
    for (let y = Math.max(0, w - r); y <= Math.min(ROWS - 1, w + r); y++) for (let x = Math.max(0, c - r); x <= Math.min(COLS - 1, c + r); x++) {
      const k = y * COLS + x;
      if (known[k] === this.cells[k]! + 1 || (x - c) ** 2 + (y - w) ** 2 > r * r) continue;
      known[k] = this.cells[k]! + 1;
      if (i === 0) this.learned.push(k);
    }
    this.found[i] = this.found[i].filter((n) => this.items.includes(n) || !this.sees(i, n.x, n.y));
    for (const n of this.items) if (this.sees(i, n.x, n.y) && !this.found[i].includes(n)) this.found[i].push(n);
  }

  /** Erschütterung bei (x, y): Wer sie spürt, erfährt nur eine von 16 Richtungen und vier Stärken. */
  private shake(x: number, y: number, loud: boolean, to: readonly PlayerIndex[]): void {
    for (const i of to) {
      const m = this.moles[i];
      const d = Math.hypot(x - m.x, y - m.y);
      const a = (Math.round((Math.atan2(y - m.y, x - m.x) / Math.PI) * 8) / 8) * Math.PI;
      this.signals[i].push({ a, near: d < 110 ? 3 : d < 220 ? 2 : d < 400 ? 1 : 0, loud, age: 0 });
    }
  }

  private hurt(i: PlayerIndex, n: number): void {
    const m = this.moles[i];
    if (this.over) return;
    m.armor -= n;
    m.sore = 150;
    if (n < 1) return;
    m.hurt = 14;
    this.fx.burst(m.x, m.y, [TEAM[i], "#ffe27a", "#ffffff"], 10, 1.8);
    this.o.sound("hit");
  }

  private explode(x: number, y: number, r: number, damage: number): void {
    this.carve(x, y, r, true);
    this.shake(x, y, true, [0, 1]);
    this.fx.burst(x, y, ["#ffe27a", "#ff7a52", "#ffffff", this.place.soil[0]], 40, r / 9);
    this.o.sound("boom");
    this.moles.forEach((m, i) => {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d > r + 5) return;
      this.hurt(i as PlayerIndex, damage * (1 - (0.6 * d) / (r + 5)));
      m.kx = ((m.x - x) / (d || 1)) * 3.5;
      m.ky = ((m.y - y) / (d || 1)) * 3.5;
    });
    for (const b of this.animals) if (b.kind !== "geist" && !b.gone && Math.hypot(b.x - x, b.y - y) < r) b.gone = 600;
    const near = this.barrels.filter((b) => Math.hypot(b.x - x, b.y - y) < r + 6);
    this.barrels = this.barrels.filter((b) => !near.includes(b));
    for (const b of near) this.explode(b.x, b.y, 32, 28);
  }

  /** Das noch sichere Gebiet als halbe Breite und Höhe um die Mitte. */
  get zone(): { w: number; h: number } {
    const k = clamp((this.age - QUAKE) / SHRINK, 0, 1);
    return { w: MW / 2 + (64 - MW / 2) * k, h: MH / 2 + (50 - MH / 2) * k };
  }
  private outside(x: number, y: number, margin = 0): boolean {
    const { w, h } = this.zone;
    return this.age > QUAKE && (Math.abs(x - MW / 2) > w - margin || Math.abs(y - MH / 2) > h - margin);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    this.age++;
    for (const list of this.signals) for (const s of list) s.age++;
    this.signals = [this.signals[0].filter((s) => s.age < 50), this.signals[1].filter((s) => s.age < 50)];
    // Reihenfolge wechselt, damit niemand einen Vorteil hat.
    for (const i of this.tick % 2 ? ([0, 1] as const) : ([1, 0] as const)) if (this.moles[i].armor > 0) this.move(i, this.over ? { ...inputs[i], fire: false } : inputs[i]);
    this.separate();
    this.shots = this.shots.filter((s) => this.fly(s));
    this.updateBombs();
    this.updateAnimals();
    this.updatePlace();
    if (this.age === QUAKE) {
      this.o.sound("warn");
      this.o.sound("boom");
    }
    if (this.age > QUAKE && this.age % 90 === 0) this.o.sound("tick");
    for (const i of [0, 1] as const) {
      const m = this.moles[i];
      if (this.outside(m.x, m.y)) this.hurt(i, 0.11);
      if (this.age > LAST) this.hurt(i, 0.05);
      if ((this.age + i * 2) % 5 === 0) this.look(i);
      this.follow(i, 0.12);
    }
    if (this.o.players === 1) {
      const s = this.signals[0].reduce((n, v) => Math.max(n, v.age < 24 ? (v.near + 1 + Number(v.loud)) * (1 - v.age / 24) : 0), 0);
      this.needle.push(Math.sin(this.age * 1.3) * s * 2);
      if (this.needle.length > 88) this.needle.shift();
    }
    this.judge();
  }

  private judge(): void {
    const [a, b] = this.moles;
    if (this.over) {
      if (--this.wait > 0) return;
      if (Math.max(...this.score) >= GOAL || this.round >= MAX_ROUNDS) this.result = duelResult(this.score, this.o.players);
      else {
        this.startRound();
        this.o.sound("level");
      }
      return;
    }
    if (a.armor > 0 && b.armor > 0) return;
    if (a.armor > 0) this.score[0]++;
    else if (b.armor > 0) this.score[1]++;
    this.over = true;
    this.wait = PAUSE;
    this.shots = [];
    this.moles.forEach((m, i) => {
      if (m.armor > 0) return;
      m.armor = 0;
      this.fx.burst(m.x, m.y, [TEAM[i]!, "#ffe27a", "#ffffff", "#4a3340"], 60, 3.4);
    });
    this.o.sound("boom");
    this.o.sound(this.o.players === 1 && a.armor <= 0 ? "lose" : "win");
  }

  private follow(i: PlayerIndex, f: number): void {
    const { w, h } = this.viewOf(i);
    const m = this.moles[i];
    const cam = this.cams[i]!;
    cam.x += (clamp(m.x + Math.cos(m.a) * 16 - w / 2, 0, MW - w) - cam.x) * f;
    cam.y += (clamp(m.y + Math.sin(m.a) * 16 - h / 2, 0, MH - h) - cam.y) * f;
  }

  private move(i: PlayerIndex, input: PlayerInput): void {
    const m = this.moles[i];
    for (const k of ["cool", "claw", "lamp", "compass", "hurt", "sore", "soilFor"] as const) if (m[k] > 0) m[k]--;
    const force = Math.hypot(input.x, input.y);
    const going = force > 0.35;
    const here = this.cells[this.cell(m.x, m.y)]!;
    let digging = false;
    let [wx, wy] = [0, 0];
    if (going) {
      const [ux, uy] = [input.x / force, input.y / force];
      m.a = Math.atan2(uy, ux);
      const ahead = this.touch(m.x + ux * 2, m.y + uy * 2);
      let speed = RUN;
      const slip = ahead >= EARTH && this.side(m, ux, uy, ahead);
      if (slip) {
        // Knapp neben Gang oder Felskante: von selbst hineinrutschen
        wx = -uy * slip * 0.9 + ux * 0.2;
        wy = ux * slip * 0.9 + uy * 0.2;
        speed = 1;
      } else {
        // Die Pfoten räumen ein Stück voraus; bis dahin geht es im Grabtempo weiter.
        if (ahead === EARTH || ahead === TOUGH) [m.soil, m.soilFor] = [ahead, ahead === TOUGH ? 13 : 7];
        if (m.soilFor > 0) {
          digging = true;
          speed = m.claw ? CLAW_DIG : m.soil === TOUGH ? TOUGH_DIG : DIG;
        }
        wx = ux;
        wy = uy;
      }
      if (here === WATER) speed *= 0.45;
      if (m.energy <= 0) speed *= 0.5;
      speed *= Math.min(1, force * 1.15);
      wx *= speed;
      wy *= speed;
      m.step += speed;
    }
    // Auf Eis rutscht man im Gang.
    const grip = this.place.id === "eis" && !digging ? 0.07 : 1;
    m.vx += (wx - m.vx) * grip;
    m.vy += (wy - m.vy) * grip;
    m.kx *= 0.88;
    m.ky *= 0.88;
    if (Math.hypot(m.kx, m.ky) > 0.3 && this.touch(m.x + m.kx, m.y + m.ky) < EARTH) {
      m.x += m.kx;
      m.y += m.ky;
    }
    const free = (x: number, y: number) => this.touch(x, y) < (digging ? ROCK : EARTH);
    const [nx, ny] = [m.x + m.vx, m.y + m.vy];
    if (free(nx, ny)) [m.x, m.y] = [nx, ny];
    else if (free(nx, m.y)) [m.x, m.vy] = [nx, 0];
    else if (free(m.x, ny)) [m.y, m.vx] = [ny, 0];
    else m.vx = m.vy = 0;
    if (digging) {
      this.carve(m.x + Math.cos(m.a) * 1.5, m.y + Math.sin(m.a) * 1.5, 7);
      m.energy -= DIG_COST * (m.claw ? 0.5 : 1);
      if (m.dig++ % 28 === 0) this.shake(m.x, m.y, false, [(1 - i) as PlayerIndex]);
      if (m.dig % 12 === 1) this.o.sound("mow");
      if (m.dig % 4 === 0) this.fx.puff(m.x + Math.cos(m.a) * 8, m.y + Math.sin(m.a) * 8, this.place.soil[m.dig % 8 ? 3 : 0], 2, -Math.cos(m.a) + Math.random() - 0.5, -Math.sin(m.a) + Math.random() - 0.5, 14);
    } else m.dig = 0;
    // Baue: im eigenen schnell tanken und heilen, im fremden langsam tanken
    const nest = this.nests.findIndex((n) => Math.abs(m.x - n.x) < NEST_W * CELL + 4 && Math.abs(m.y - n.y) < NEST_H * CELL + 4);
    if (nest >= 0 && !this.outside(m.x, m.y)) {
      m.energy += nest === i ? 0.75 : 0.28;
      if (nest === i && !m.sore) m.armor = Math.min(FULL, m.armor + 0.16);
    } else if (!going && m.energy < BREATH) m.energy += 0.08;
    else m.energy -= 0.006;
    m.energy = clamp(m.energy, 0, FULL);
    if (here === LAVA) {
      this.hurt(i, 0.22);
      if (this.tick % 20 === 0) {
        m.hurt = 6;
        this.o.sound("burn");
      }
    }
    if (here === WATER && going && this.tick % 22 === 0) this.o.sound("water");
    const item = this.items.find((n) => Math.hypot(n.x - m.x, n.y - m.y) < 11);
    if (item) this.take(m, item);
    if (input.fire && !this.over) this.shoot(i, !m.fired);
    m.fired = input.fire;
  }

  /** Auf welcher Seite es gleich nebenan leichter vorangeht: -1, 1 oder 0. */
  private side(m: Mole, ux: number, uy: number, ahead: number): number {
    const limit = ahead >= ROCK ? ROCK : EARTH;
    // Im Vollen gräbt man geradeaus weiter; nur wer schon halb im Gang steht, rutscht.
    for (let d = 1; d <= 5; d++) for (const s of [1, -1]) if (this.touch(m.x - uy * s * d + ux * 5, m.y + ux * s * d + uy * 5) < limit && this.touch(m.x - uy * s, m.y + ux * s) < limit) return s;
    return 0;
  }

  /** Zwei Maulwürfe passen nicht auf denselben Fleck. */
  private separate(): void {
    const [a, b] = this.moles;
    if (a.armor <= 0 || b.armor <= 0) return;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d >= 11) return;
    const [ux, uy] = d > 0.01 ? [(b.x - a.x) / d, (b.y - a.y) / d] : [1, 0];
    for (const [m, s] of [[a, -1], [b, 1]] as const) if (this.touch(m.x + ux * s, m.y + uy * s) < EARTH) {
      m.x += ux * s;
      m.y += uy * s;
    }
  }

  private take(m: Mole, item: Item): void {
    this.items = this.items.filter((n) => n !== item);
    this.fx.burst(item.x, item.y, ["#ffe27a", "#ffffff"], 18, 1.7);
    this.o.sound(item.kind === "wurm" || item.kind === "kaffee" ? "crunch" : "power");
    if (item.kind === "dynamit" || item.kind === "knallerbse") m.special = item.kind;
    else if (item.kind === "kralle") m.claw = CLAW_TIME;
    else if (item.kind === "lampe") m.lamp = LAMP_TIME;
    else if (item.kind === "kompass") m.compass = COMPASS_TIME;
    else if (item.kind === "prellschuss") m.bounce = 10;
    else if (item.kind === "wurm") m.armor = Math.min(FULL, m.armor + 40);
    else m.energy = FULL;
  }

  /** press: frisch gedrückt; nur dann fliegen Dynamit und Knallerbse, Halten schießt weiter. */
  private shoot(i: PlayerIndex, press: boolean): void {
    const m = this.moles[i];
    if (m.cool > 0) return;
    const [ux, uy] = [Math.cos(m.a), Math.sin(m.a)];
    if (m.special && press) {
      const mine = m.special === "knallerbse";
      // Dynamit fliegt voraus, so weit frei ist; die Knallerbse bleibt liegen.
      let d = 0;
      while (!mine && d < 40 && this.touch(m.x + ux * (d + 4), m.y + uy * (d + 4)) < EARTH) d += 4;
      this.bombs.push({ x: m.x + ux * d, y: m.y + uy * d, owner: i, fuse: mine ? 40 : 75, mine });
      m.special = null;
      m.cool = COOLDOWN;
      this.o.sound(mine ? "plop" : "throw");
      return;
    }
    if (m.energy < SHOT_COST) {
      if (press) this.o.sound("clink");
      return;
    }
    // Zielhilfe: Wer den anderen im Licht hat und ungefähr hinschaut, trifft auch mit acht Tastenrichtungen.
    const foe = this.moles[1 - i]!;
    const to = Math.atan2(foe.y - m.y, foe.x - m.x);
    const a = this.sees(i, foe.x, foe.y) && Math.abs(angleTo(m.a, to)) < 0.42 ? to : m.a;
    const [vx, vy] = [Math.cos(a) * 3.6, Math.sin(a) * 3.6];
    this.shots.push({ x: m.x + vx, y: m.y + vy, vx, vy, owner: i, life: 62, bounces: m.bounce ? 4 : 0 });
    if (m.bounce) m.bounce--;
    m.energy -= SHOT_COST;
    m.cool = COOLDOWN;
    this.fx.puff(m.x + vx * 2.6, m.y + vy * 2.6, "#ffe27a", 5, 0, 0, 6);
    this.shake(m.x, m.y, true, [(1 - i) as PlayerIndex]);
    this.o.sound("shoot");
  }

  private fly(s: Shot): boolean {
    if (--s.life <= 0) return false;
    for (let n = 0; n < 2; n++) {
      const [ox, oy] = [s.x, s.y];
      s.x += s.vx / 2;
      s.y += s.vy / 2;
      const m = this.cells[this.cell(s.x, s.y)]!;
      if (m >= EARTH) {
        if (m === CRYSTAL || s.bounces > 0) {
          const sideways = this.cells[this.cell(s.x, oy)]! >= EARTH;
          const upright = this.cells[this.cell(ox, s.y)]! >= EARTH;
          if (sideways || !upright) s.vx = -s.vx;
          if (upright || !sideways) s.vy = -s.vy;
          s.x = ox;
          s.y = oy;
          if (m !== CRYSTAL) s.bounces--;
          this.o.sound("bounce");
          return true;
        }
        const hole = this.carve(s.x, s.y, m === TOUGH ? 3.5 : 6);
        this.fx.burst(s.x, s.y, hole ? [this.place.soil[0], this.place.soil[3]] : ["#ffffff", "#ffe27a"], 7, 1.3);
        this.o.sound(hole ? "tick" : "clink");
        return false;
      }
      const foe = this.moles[1 - s.owner]!;
      if (foe.armor > 0 && Math.hypot(foe.x - s.x, foe.y - s.y) < 8) {
        this.hurt((1 - s.owner) as PlayerIndex, SHOT_DAMAGE);
        foe.kx = s.vx * 0.35;
        foe.ky = s.vy * 0.35;
        return false;
      }
      const barrel = this.barrels.find((b) => Math.hypot(b.x - s.x, b.y - s.y) < 8);
      if (barrel) {
        this.explode(barrel.x, barrel.y, 32, 28);
        return false;
      }
      const beast = this.animals.find((b) => !b.gone && Math.hypot(b.x - s.x, b.y - s.y) < 8);
      if (beast) {
        this.bag(beast, this.moles[s.owner]);
        return false;
      }
    }
    return true;
  }

  /** Getroffenes Tier: Der Geist flieht nur, die anderen geben Energie und kommen später wieder. */
  private bag(b: Animal, by: Mole): void {
    if (b.kind === "geist") {
      b.t = -360;
      this.o.sound("puff");
      return;
    }
    b.gone = b.kind === "ameise" ? 420 : 900;
    by.energy = Math.min(FULL, by.energy + (b.kind === "ameise" ? 10 : 25));
    this.fx.burst(b.x, b.y, ["#ffe27a", "#f4e4b8", "#ffffff"], 14, 1.6);
    this.o.sound("splat");
  }

  private updateBombs(): void {
    const ready: Bomb[] = [];
    this.bombs = this.bombs.filter((b) => {
      if (b.fuse > 0) b.fuse--;
      const foe = this.moles[1 - b.owner]!;
      const go = b.mine ? b.fuse === 0 && foe.armor > 0 && Math.hypot(foe.x - b.x, foe.y - b.y) < 13 : b.fuse === 0;
      if (!b.mine && this.tick % 5 === 0) this.fx.puff(b.x + 3, b.y - 6, "#ffe27a", 2, Math.random() - 0.5, -0.5, 8);
      if (go) ready.push(b);
      return !go;
    });
    for (const b of ready) this.explode(b.x, b.y, b.mine ? 20 : 38, b.mine ? 38 : 48);
  }

  private updateAnimals(): void {
    const { random } = this.o;
    for (const b of this.animals) {
      if (b.gone > 0) {
        if (--b.gone === 0) Object.assign(b, { x: b.hx, y: b.hy, t: 60 });
        continue;
      }
      const near = this.moles.map((m, i) => ({ m, i: i as PlayerIndex, d: Math.hypot(m.x - b.x, m.y - b.y) })).filter((n) => n.m.armor > 0).sort((p, q) => p.d - q.d)[0];
      const to = near ? Math.atan2(near.m.y - b.y, near.m.x - b.x) : 0;
      const d = near?.d ?? Infinity;
      if (b.kind === "geist") {
        // Schwebt durch die Erde und saugt Energie; angeschossen flieht er.
        b.t++;
        const scared = b.t < 0;
        if (d < 150) b.a += clamp(angleTo(b.a, scared ? to + Math.PI : to), -0.05, 0.05);
        else b.a += (random() - 0.5) * 0.2;
        b.x = clamp(b.x + Math.cos(b.a) * (scared ? 1.2 : 0.5), 12, MW - 12);
        b.y = clamp(b.y + Math.sin(b.a) * (scared ? 1.2 : 0.5), 12, MH - 12);
        if (near && d < 13 && !scared) {
          near.m.energy = Math.max(0, near.m.energy - 0.35);
          if (this.tick % 24 === 0) this.o.sound("moth");
        }
        continue;
      }
      if (b.t > 0) b.t--;
      const [speed, max] = b.kind === "engerling" ? [0.3, EARTH] : b.kind === "olm" ? [1, WATER] : b.kind === "ameise" ? [0.7, FREE] : b.kind === "fledermaus" ? [1.2, WATER] : b.kind === "pinguin" ? [1.9, FREE] : [0.95, b.kind === "salamander" ? LAVA : FREE];
      const hunts = (b.kind === "olm" || b.kind === "ratte" || b.kind === "salamander") && d < 75 && !b.t && near && (b.kind !== "olm" || this.cells[this.cell(near.m.x, near.m.y)] === WATER);
      if (hunts) b.a = to;
      else if (b.kind !== "pinguin") b.a += (random() - 0.5) * 0.24;
      const [nx, ny] = [b.x + Math.cos(b.a) * speed, b.y + Math.sin(b.a) * speed];
      const next = this.cells[this.cell(nx + Math.cos(b.a) * 4, ny + Math.sin(b.a) * 4)]!;
      if (next > max || (b.kind === "olm" && next !== WATER)) b.a = random() * 6.283;
      else [b.x, b.y] = [nx, ny];
      if (b.kind === "engerling") {
        // Der Engerling gräbt auch, das gibt falschen Alarm.
        this.carve(b.x, b.y, 5);
        if (!b.t) {
          b.t = 170;
          this.shake(b.x, b.y, false, [0, 1]);
        }
      } else if (b.kind === "ameise") {
        if (!b.t && d > 22) {
          b.t = 26;
          this.refill(b.x, b.y);
        }
      } else if (b.kind === "fledermaus") {
        // Aufgescheucht verrät sie, wo jemand ist.
        if (near && d < 36 && !b.t) {
          b.t = 200;
          b.a = to + Math.PI;
          this.shake(b.x, b.y, true, [(1 - near.i) as PlayerIndex]);
          this.o.sound("flap");
        }
      } else if (near && d < 11 && !b.t) {
        b.t = 90;
        const push = b.kind === "pinguin" ? 5 : 2;
        near.m.kx = Math.cos(b.a) * push;
        near.m.ky = Math.sin(b.a) * push;
        this.hurt(near.i, b.kind === "pinguin" ? 3 : 7);
        if (b.kind !== "pinguin") b.a = to + Math.PI;
      }
    }
  }

  /** Ameisen schütten Gegrabenes wieder zu. */
  private refill(x: number, y: number): void {
    const [c, r] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const i = (r + dy) * COLS + c + dx;
      if (dx * dx + dy * dy < 11 && this.cells[i] === FREE && this.first[i] === EARTH && this.moles.every((m) => Math.hypot((c + dx + 0.5) * CELL - m.x, (r + dy + 0.5) * CELL - m.y) > 14)) this.set(i, EARTH);
    }
  }

  /** Was der Schauplatz selbst anstellt. */
  private updatePlace(): void {
    const { random } = this.o;
    if (this.place.id === "ubahn") {
      const phase = this.age % 780;
      if (phase === 480) this.o.sound("whistle");
      if (phase === 600) this.trains = this.tracks.map((y, k) => ({ x: k ? MW + 90 : -90, y, dir: k ? -1 : 1, hit: [false, false] }));
      for (const z of this.trains) {
        z.x += z.dir * 5;
        this.moles.forEach((m, i) => {
          if (z.hit[i as PlayerIndex] || m.armor <= 0 || Math.abs(m.x - z.x) > 88 || Math.abs(m.y - z.y) > 16) return;
          // Der Zug schleudert zur Seite, notfalls in die Erde.
          z.hit[i as PlayerIndex] = true;
          const s = m.y < z.y ? -1 : 1;
          this.hurt(i as PlayerIndex, 34);
          m.y = z.y + s * 21;
          m.kx = m.ky = 0;
          this.carve(m.x, m.y, 8, true);
          this.o.sound("clang");
        });
        for (const b of this.animals) if (!b.gone && Math.abs(b.x - z.x) < 86 && Math.abs(b.y - z.y) < 14) b.gone = 500;
      }
      this.trains = this.trains.filter((z) => z.x > -100 && z.x < MW + 100);
    }
    if (this.place.id === "steinbruch") {
      if (this.age % 660 === 360) {
        const x = 130 + random() * (MW - 260);
        const y = 50 + random() * (MH - 100);
        this.blasts = [{ x, y, fuse: 200 }, { x: MW - x, y: MH - y, fuse: 200 }];
        this.o.sound("warn");
      }
      for (const b of this.blasts) if (--b.fuse === 0) this.explode(b.x, b.y, 42, 32);
      this.blasts = this.blasts.filter((b) => b.fuse > 0);
    }
    if (this.place.id === "vulkan" && this.age % 4 === 0 && this.flowed < 420) {
      // Lava läuft in angegrabene Gänge.
      for (let n = 0; n < 40; n++) {
        const i = COLS + Math.floor(random() * COLS * (ROWS - 2));
        if (this.cells[i] !== FREE || this.first[i] === FREE || ![1, -1, COLS, -COLS].some((d) => this.cells[i + d] === LAVA)) continue;
        this.set(i, LAVA);
        this.flowed++;
      }
    }
  }

  // ---------------------------------------------------------------- Computer

  bot(player: PlayerIndex): PlayerInput {
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    const m = this.moles[player];
    if (this.result || this.over || m.armor <= 0) return out;
    const { random } = this.o;
    const level = BOTS[this.o.skill];
    let b = this.brains[player];
    if (b?.round !== this.round) b = this.brains[player] = { round: this.round, field: new Int32Array(NC * NR), goal: { x: m.x, y: m.y }, plan: 0, guess: null, refuel: false, roam: null, seen: 0, next: 0, dodge: 0, side: 1, back: 0, px: m.x, py: m.y, stuck: 0, wild: 0, wa: 0, rest: false };
    const foe = this.moles[1 - player]!;
    const seen = this.sees(player, foe.x, foe.y);
    b.seen = seen ? b.seen + 1 : 0;
    // Bekannt ist der andere im eigenen Licht, mit Kompass und wenn das Beben ihn verrät, sonst nur ungefähr.
    if (seen || m.compass || this.age > QUAKE) b.guess = { x: foe.x, y: foe.y, at: this.age, near: 3 };
    else for (const s of this.signals[player]) if (s.age === 1 && random() < level.hear) {
      const d = [480, 300, 160, 75][s.near]!;
      const [x, y] = [clamp(m.x + Math.cos(s.a) * d, 20, MW - 20), clamp(m.y + Math.sin(s.a) * d, 20, MH - 20)];
      const old = b.guess && this.age - b.guess.at < 200 ? b.guess : { x, y };
      b.guess = { x: (x + old.x) / 2, y: (y + old.y) / 2, at: this.age, near: s.near };
    }
    if (this.age % 30 === 0) {
      const waiting = b.rest || (b.refuel && Math.hypot(m.x - b.goal.x, m.y - b.goal.y) < 14);
      b.stuck = Math.hypot(m.x - b.px, m.y - b.py) < 3 && !waiting ? b.stuck + 1 : 0;
      b.px = m.x;
      b.py = m.y;
      if (b.stuck > 2) {
        b.stuck = 0;
        b.wild = 40;
        b.wa = random() * 6.283;
        b.roam = null;
        b.guess = null;
      }
    }
    const steer = (a: number, f = 1): PlayerInput => ({ ...out, x: Math.cos(a) * f, y: Math.sin(a) * f });
    if (b.wild > 0) {
      b.wild--;
      return steer(b.wa);
    }
    // Vor eigenem Dynamit und angekündigter Sprengung zurückweichen
    const danger = this.bombs.find((n) => !n.mine && Math.hypot(n.x - m.x, n.y - m.y) < 50 && this.sees(player, n.x, n.y)) ?? this.blasts.find((n) => Math.hypot(n.x - m.x, n.y - m.y) < 54);
    if (danger) return steer(Math.atan2(m.y - danger.y, m.x - danger.x));
    if (this.age >= b.plan) {
      b.plan = this.age + level.plan;
      b.goal = this.aimFor(player, b, seen);
      this.route(player, b);
    }
    if (m.special === "knallerbse" && !seen && this.age > 300 && m.dig === 0 && !m.fired) return { ...steer(m.a), fire: true };
    const to = Math.atan2(foe.y - m.y, foe.x - m.x);
    const d = Math.hypot(foe.x - m.x, foe.y - m.y);
    if (seen && b.seen > level.react && !(b.refuel && m.energy < SHOT_COST) && this.clear(m, foe)) {
      if (b.dodge > 0) {
        b.dodge--;
        return steer(to + b.side * (d < 40 ? 1.9 : 1.3));
      }
      const aimed = Math.abs(angleTo(m.a, to)) < 0.35;
      const ready = aimed && this.age >= b.next && m.cool <= 1;
      if (ready) {
        b.next = this.age + level.every;
        if (random() < level.dodge) {
          b.dodge = level.every - 5;
          if (random() < 0.4) b.side = b.side > 0 ? -1 : 1;
        }
      }
      // Nahe genug: stehen bleiben und nur zielen
      return { ...(aimed && d < 34 ? out : steer(to, aimed ? 0.6 : 1)), fire: ready };
    }
    // Ganz leer: erst verschnaufen, dann weiter
    if (m.energy <= 0) b.rest = true;
    if (seen || m.energy > BREATH - 2 || this.outside(m.x, m.y, 45)) b.rest = false;
    if (b.rest) return out;
    const way = this.descend(m, b);
    if (way === null) return out;
    // Blind schießen, wenn es ganz in der Nähe rumpelt
    const g = b.guess;
    const blind = this.o.skill > 0 && !seen && g && g.near === 3 && this.age - g.at < 30 && m.energy > 45 && this.age >= b.next && Math.abs(angleTo(m.a, Math.atan2(g.y - m.y, g.x - m.x))) < 0.3;
    if (blind) b.next = this.age + level.every * 2;
    return { ...steer(way, m.dig || this.o.skill === 2 ? 1 : level.dawdle), fire: !!blind };
  }

  /** Nur Fels hält Schüsse auf Dauer auf. */
  private clear(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    for (let k = 1; k < n; k++) if (this.cells[this.cell(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)]! >= ROCK) return false;
    return true;
  }

  private aimFor(player: PlayerIndex, b: Brain, seen: boolean): { x: number; y: number } {
    const { random, skill } = this.o;
    const m = this.moles[player];
    const middle = { x: MW / 2, y: MH / 2 };
    if (this.outside(m.x, m.y, 45)) return middle;
    const home = this.nests[player]!;
    const other = this.nests[1 - player]!;
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - m.x, p.y - m.y);
    const open = (p: { x: number; y: number }) => !this.outside(p.x, p.y, 60) && this.age < QUAKE - far(p);
    // Rechtzeitig umkehren: Der Heimweg führt meist durch fertige Gänge und kostet wenig.
    if (m.energy < 26 + far(home) * 0.04 || (m.armor < 40 && !(seen && this.moles[1 - player]!.armor < m.armor))) b.refuel = true;
    if (m.energy > 92 && (m.armor > 85 || far(home) > 40)) b.refuel = false;
    if (b.refuel) {
      const at = m.armor > 40 && far(other) < far(home) ? other : home;
      if (open(at)) return at;
      b.refuel = false;
    }
    if (seen) return this.moles[1 - player]!;
    const useful = this.found[player].filter((n) => !this.outside(n.x, n.y) && !(m.special && (n.kind === "dynamit" || n.kind === "knallerbse")) && !(n.kind === "wurm" && m.armor > 80) && !(n.kind === "kaffee" && m.energy > 70));
    const item = useful.sort((p, q) => far(p) - far(q))[0];
    if (item && far(item) < 130) return item;
    if (b.guess && this.age - b.guess.at < 500 && far(b.guess) > 26) return b.guess;
    b.guess = null;
    if (b.roam && far(b.roam) < 30) b.roam = null;
    // Ohne Spur: Die Karte ist gespiegelt, also ist der fremde Bau kein Geheimnis.
    b.roam ??= random() < 0.3 + skill * 0.2 ? { x: other.x + (random() - 0.5) * 160, y: clamp(other.y + (random() - 0.5) * 160, 30, MH - 30) } : { x: 60 + random() * (MW - 120), y: 40 + random() * (MH - 80) };
    b.roam.x = clamp(b.roam.x, 30, MW - 30);
    return b.roam;
  }

  /** Entfernungen zum Ziel auf der selbst entdeckten Karte; Unbekanntes gilt als Erde. */
  private route(player: PlayerIndex, b: Brain): void {
    const known = this.known[player];
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) {
      let cost = 0;
      for (let y = Math.max(0, r * 2 - 1); y <= Math.min(ROWS - 1, r * 2 + 2); y++) for (let x = Math.max(0, c * 2 - 1); x <= Math.min(COLS - 1, c * 2 + 2); x++) {
        const k = known[y * COLS + x]!;
        cost = Math.max(cost, k ? STEP_COST[k - 1]! : 5);
      }
      nodeCost[r * NC + c] = cost;
    }
    const node = (p: { x: number; y: number }) => clamp(Math.floor(p.y / 8), 1, NR - 2) * NC + clamp(Math.floor(p.x / 8), 1, NC - 2);
    const { field } = b;
    field.fill(1e9);
    for (const list of buckets) list.length = 0;
    const start = node(b.goal);
    const end = node(this.moles[player]);
    field[start] = 0;
    buckets[0]!.push(start);
    let open = 1;
    for (let d = 0; open > 0; d++) {
      const list = buckets[d & 511]!;
      for (let n = 0; n < list.length; n++) {
        const i = list[n]!;
        open--;
        if (field[i] !== d) continue;
        if (i === end) return;
        const c = i % NC;
        const r = Math.floor(i / NC);
        if (c < 1 || r < 1 || c > NC - 2 || r > NR - 2) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const j = i + dy * NC + dx;
          const next = d + (dx && dy ? Math.round(nodeCost[i]! * 1.45) : nodeCost[i]!);
          if (next >= field[j]!) continue;
          field[j] = next;
          buckets[next & 511]!.push(j);
          open++;
        }
      }
      list.length = 0;
    }
  }

  /** Richtung bergab im Entfernungsfeld, null am Ziel. */
  private descend(m: Mole, b: Brain): number | null {
    if (Math.hypot(b.goal.x - m.x, b.goal.y - m.y) < 12) return Math.hypot(b.goal.x - m.x, b.goal.y - m.y) < 4 ? null : Math.atan2(b.goal.y - m.y, b.goal.x - m.x);
    let [c, r] = [Math.floor(m.x / 8), Math.floor(m.y / 8)];
    for (let n = 0; n < 2; n++) {
      let best = b.field[r * NC + c]!;
      let [bc, br] = [c, r];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const v = b.field[(r + dy) * NC + c + dx] ?? 1e9;
        if (v < best) [best, bc, br] = [v, c + dx, r + dy];
      }
      [c, r] = [bc, br];
    }
    return Math.atan2(r * 8 + 4 - m.y, c * 8 + 4 - m.x);
  }

  // ---------------------------------------------------------------- Bild

  /** Ausschnitt auf dem Schirm; allein ist er breiter, daneben steht die eigene Karte. */
  private viewOf(i: PlayerIndex): { x: number; y: number; w: number; h: number } {
    if (this.o.players === 1) return { x: 0, y: 0, w: 212, h: 208 };
    return { x: i * 162, y: 0, w: 158, h: 208 };
  }

  draw(g: CanvasRenderingContext2D): void {
    this.ground ??= new Ground();
    this.ground.sync(this);
    rect(g, "#1c1016", 0, 0, W, H);
    this.drawView(g, 0);
    if (this.o.players === 2) {
      this.drawView(g, 1);
      rect(g, "#5a3a28", 158, 0, 4, 208);
      rect(g, "#8a5c3c", 159, 0, 1, 208);
    } else this.drawDesk(g);
    this.drawPanel(g);
    if (this.over)
      for (const [i, x] of [[0, W / 2 - 44], [1, W / 2 + 44]] as const) {
        drawNumber(g, this.score[i], x + 3, 73, 10, "#1c1016");
        drawNumber(g, this.score[i], x, 70, 10, "#fffdf0");
        drawNumber(g, this.score[i], x + 1, 71, 9, TEAM[i]);
      }
  }

  private drawView(g: CanvasRenderingContext2D, i: PlayerIndex): void {
    const v = this.viewOf(i);
    const m = this.moles[i];
    const cam = this.cams[i]!;
    const bump = this.age > QUAKE && !this.over ? Math.sin(this.tick * 1.7) * 1.2 : 0;
    const cx = clamp(Math.round(cam.x + bump), 0, MW - v.w);
    const cy = clamp(Math.round(cam.y - bump), 0, MH - v.h);
    g.save();
    g.beginPath();
    g.rect(v.x, v.y, v.w, v.h);
    g.clip();
    g.drawImage(this.ground!.canvas, cx, cy, v.w, v.h, v.x, v.y, v.w, v.h);
    g.translate(v.x - cx, v.y - cy);
    // Nur was im Licht liegt, ist zu sehen.
    const light = this.lightOf(i);
    const lit = (o: { x: number; y: number }) => Math.hypot(o.x - m.x, o.y - m.y) < light;
    this.drawLiquid(g, cx, cy, v.w, v.h);
    this.nests.forEach((n, k) => {
      // Fahne und Lampe am Bau
      const wave = Math.floor(this.tick / 9) % 2;
      rect(g, "#d8c8a0", n.x + 20, n.y - 36, 1, 14);
      rect(g, TEAM[k]!, n.x + 21, n.y - 36 + wave, 10, 6);
      rect(g, "#ffffff", n.x + 24, n.y - 34 + wave, 3, 2);
    });
    for (const n of this.items) if (lit(n)) {
      const bob = Math.sin(this.tick / 12 + n.x) > 0 ? 1 : 0;
      rect(g, "#1c1016", n.x - 6, n.y - 5, 13, 12);
      rect(g, this.place.soil[2], n.x - 5, n.y - 6, 11, 14);
      ICONS[n.kind].draw(g, n.x, n.y - bob);
      const spark = (this.tick + Math.floor(n.x)) % 60;
      if (spark < 8) {
        rect(g, "#ffffff", n.x + 3, n.y - 7, 1, 5);
        rect(g, "#ffffff", n.x + 1, n.y - 5, 5, 1);
      }
    }
    for (const b of this.barrels) if (lit(b)) {
      rect(g, "#3a1c18", b.x - 5, b.y - 6, 11, 13);
      rect(g, "#d8a02c", b.x - 4, b.y - 6, 9, 12);
      rect(g, "#ffd870", b.x - 3, b.y - 6, 2, 12);
      rect(g, "#5a3010", b.x - 4, b.y - 3, 9, 1);
      rect(g, "#5a3010", b.x - 4, b.y + 3, 9, 1);
      rect(g, "#d4301c", b.x - 1, b.y - 1, 3, 3);
    }
    for (const b of this.blasts) if (b.fuse % 20 < 12) for (let k = 0; k < 24; k++) rect(g, "#ff5a3c", b.x + Math.cos(k * 0.262) * 40 - 1, b.y + Math.sin(k * 0.262) * 40 - 1, 3, 3);
    for (const b of this.bombs) if (b.owner === i || lit(b)) {
      if (b.mine) {
        ICONS.knallerbse.draw(g, b.x, b.y);
        rect(g, this.tick % 30 < 15 ? TEAM[b.owner] : "#fffdf0", b.x, b.y, 2, 2);
      } else {
        const hot = b.fuse % 10 < 5;
        if (hot) rect(g, "#ffb060", b.x - 5, b.y - 6, 10, 12);
        ICONS.dynamit.draw(g, b.x, b.y);
      }
    }
    for (const b of this.animals) if (!b.gone && lit(b)) {
      const hopY = b.kind === "fledermaus" ? Math.sin(this.tick / 4) * 2 : b.kind === "geist" ? Math.sin(this.tick / 14) * 2 : Math.sin(this.tick / 5 + b.hx) > 0 ? 1 : 0;
      if (b.kind === "geist") g.globalAlpha = b.t < 0 ? 0.35 : 0.8;
      else rect(g, "#00000055", b.x - 5, b.y + 3, 10, 2);
      BEASTS[b.kind].draw(g, b.x, b.y - hopY, { flip: Math.cos(b.a) < 0 });
      g.globalAlpha = 1;
    }
    for (const k of [1 - i, i] as PlayerIndex[]) if (k === i || lit(this.moles[k]) || this.over) this.drawMole(g, k);
    this.fx.draw(g);
    for (const y of this.tracks) {
      const phase = this.age % 780;
      if (phase > 480 && phase < 640 && this.tick % 20 < 10) for (let x = 60; x < MW; x += 100) rect(g, "#ff3c2c", x, y - 15, 4, 4);
    }
    for (const z of this.trains) drawTrain(g, z);
    if (this.age > QUAKE) {
      const { w, h } = this.zone;
      const [l, r, o, u] = [MW / 2 - w, MW / 2 + w, MH / 2 - h, MH / 2 + h];
      const glow = this.tick % 40 < 20 ? "#d4301c66" : "#d4301c50";
      rect(g, glow, 0, 0, l, MH);
      rect(g, glow, r, 0, MW - r, MH);
      rect(g, glow, l, 0, r - l, o);
      rect(g, glow, l, u, r - l, MH - u);
      for (const [x, y, dx, dy] of [[l, o, 1, 0], [l, u, 1, 0], [l, o, 0, 1], [r, o, 0, 1]] as const) for (let k = 0; k < (dx ? w : h) * 2; k += 10) rect(g, "#ffb04c", x + dx * k - 1, y + dy * k - 1, dx ? 6 : 2, dx ? 2 : 6);
    }
    if (!this.over) g.drawImage(dark(light), Math.round(m.x) - DARK, Math.round(m.y) - DARK);
    for (const s of this.shots) {
      drawShot(g, s);
      if (s.bounces) rect(g, "#f0b0ff", s.x - 1, s.y - 1, 3, 3);
    }
    g.restore();
    if (!this.over) this.drawHints(g, i, cx, cy);
    if (m.hurt > 8) for (const [x, y, w, h] of [[v.x, 0, v.w, 3], [v.x, v.h - 3, v.w, 3], [v.x, 0, 3, v.h], [v.x + v.w - 3, 0, 3, v.h]] as const) rect(g, "#ff5a3c", x, y, w, h);
  }

  /** Bewegte Lichter auf Wasser und Lava. */
  private drawLiquid(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number): void {
    if (this.place.id !== "see" && this.place.id !== "vulkan") return;
    for (let r = Math.floor(cy / CELL); r <= (cy + h) / CELL; r++) for (let c = Math.floor(cx / CELL); c <= (cx + w) / CELL; c++) {
      const m = this.cells[r * COLS + c];
      if ((m !== WATER && m !== LAVA) || (noise(c, r) + (this.tick >> 1)) % 97 > 9) continue;
      rect(g, m === WATER ? "#a8e4f0" : "#fff0a0", c * CELL, r * CELL + 1, m === WATER ? 5 : 3, m === WATER ? 1 : 3);
    }
  }

  private drawMole(g: CanvasRenderingContext2D, i: PlayerIndex): void {
    const m = this.moles[i];
    if (m.armor <= 0) {
      // Übrig bleibt der Helm auf einem Häufchen.
      rect(g, this.place.soil[2], m.x - 9, m.y + 1, 18, 6);
      rect(g, this.place.soil[3], m.x - 6, m.y - 2, 12, 5);
      rect(g, TEAM[i], m.x - 4, m.y - 7, 9, 5);
      rect(g, "#fffbd0", m.x - 1, m.y - 6, 3, 2);
      return;
    }
    rect(g, "#00000060", m.x - 5, m.y + 4, 11, 4);
    if (m.hurt > 0 && m.hurt % 4 < 2) rect(g, "#ffffff", m.x - 5, m.y - 5, 11, 11);
    else MOLES[i]![Math.floor(m.step / 7) % 2]!.draw(g, m.x, m.y, { steps: Math.round(((m.a + Math.PI / 2) / (2 * Math.PI)) * 32) });
    if (m.claw) for (const s of [0.6, -0.6]) rect(g, "#ffffff", m.x + Math.cos(m.a + s) * 9 - 1, m.y + Math.sin(m.a + s) * 9 - 1, 3, 3);
    if (m.energy <= 0 && this.tick % 50 < 25) {
      // Schweißtropfen: ganz erschöpft
      rect(g, "#8cd8ff", m.x + 7, m.y - 9, 2, 3);
      rect(g, "#8cd8ff", m.x - 9, m.y - 7, 2, 3);
    }
    if (m.special) ICONS[m.special].draw(g, m.x, m.y - 16);
  }

  /** Alles am Rand: Erschütterungen, Weg zum eigenen Bau, Kompass. */
  private drawHints(g: CanvasRenderingContext2D, i: PlayerIndex, cx: number, cy: number): void {
    const v = this.viewOf(i);
    const m = this.moles[i];
    const [mx, my] = [clamp(m.x - cx, 12, v.w - 12), clamp(m.y - cy, 12, v.h - 12)];
    /** Punkt am Bildrand in Richtung a. */
    const edge = (a: number, inset: number): [number, number] => {
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      const f = Math.min(ux > 0.01 ? (v.w - inset - mx) / ux : ux < -0.01 ? (inset - mx) / ux : 1e9, uy > 0.01 ? (v.h - inset - my) / uy : uy < -0.01 ? (inset - my) / uy : 1e9);
      return [v.x + mx + ux * Math.max(0, f), my + uy * Math.max(0, f)];
    };
    g.save();
    g.beginPath();
    g.rect(v.x, 0, v.w, v.h);
    g.clip();
    // Wer den anderen vor sich sieht, braucht kein Gerumpel am Rand.
    const foe = this.moles[1 - i]!;
    if (!this.sees(i, foe.x, foe.y)) for (const s of this.signals[i]) {
      const [x, y] = edge(s.a, 2);
      const fade = 1 - s.age / 50;
      g.globalAlpha = fade;
      for (let k = 0; k <= s.near; k++) {
        const r = 8 + k * 7 + s.age * 0.25;
        for (let n = -5; n <= 5; n++) rect(g, s.loud ? "#ff9a4c" : "#ffe9a0", x - Math.cos(s.a + n * 0.12) * r - 1, y - Math.sin(s.a + n * 0.12) * r - 1, 3, 3);
      }
      g.globalAlpha = 1;
    }
    const pointer = (to: { x: number; y: number }, color: string, inset: number) => {
      const a = Math.atan2(to.y - m.y, to.x - m.x);
      const [x, y] = edge(a, inset);
      for (let k = 0; k < 6; k++) for (const [c, wide] of [["#1c1016", 2], [color, 0]] as const) rect(g, c, x + Math.cos(a) * (8 + k) - (6 - k + wide) / 2, y + Math.sin(a) * (8 + k) - (6 - k + wide) / 2, 6 - k + wide, 6 - k + wide);
      return [x, y] as const;
    };
    const home = this.nests[i]!;
    const [hx, hy] = [home.x - cx, home.y - cy];
    const low = m.energy < 30 || m.armor < 30;
    if ((hx < 0 || hy < 0 || hx > v.w || hy > v.h) && this.age < QUAKE && (!low || this.tick % 30 < 20)) {
      const [x, y] = pointer(home, low ? "#ffe27a" : TEAM[i], 17);
      rect(g, "#1c1016", x - 6, y - 6, 12, 12);
      for (let k = 0; k < 4; k++) rect(g, TEAM[i], x - 1 - k, y - 5 + k, 2 + k * 2, 1);
      rect(g, "#ffe9b8", x - 3, y - 1, 6, 5);
      rect(g, "#5a3015", x - 1, y + 1, 2, 3);
    }
    if ((m.compass > 0 || this.age > QUAKE) && !this.sees(i, foe.x, foe.y)) {
      const [x, y] = pointer(foe, TEAM[1 - i]!, 19);
      rect(g, "#1c1016", x - 6, y - 6, 12, 12);
      if (m.compass > 0) ICONS.kompass.draw(g, x, y);
      else {
        rect(g, TEAM[1 - i]!, x - 4, y - 4, 8, 5);
        rect(g, "#fffbd0", x - 1, y - 3, 2, 2);
        rect(g, "#f4a898", x - 2, y + 1, 4, 3);
      }
    }
    if (this.outside(m.x, m.y, 20) && this.tick % 24 < 16) pointer({ x: MW / 2, y: MH / 2 }, "#fffdf0", 60);
    g.restore();
  }

  /** Allein statt der Sicht des Computers: Karte des selbst Entdeckten und Erdbebenmesser. */
  private drawDesk(g: CanvasRenderingContext2D): void {
    if (!this.chart || this.chart.round !== this.round) {
      const canvas = this.chart?.canvas ?? document.createElement("canvas");
      canvas.width = COLS / 2;
      canvas.height = ROWS / 2;
      this.chart = { canvas, round: this.round, done: 0 };
    }
    const c = this.chart;
    const own = c.canvas.getContext("2d")!;
    const { soil, tough, rock } = this.place;
    const colors = ["#fff3d8", "#4c9cd0", "#f0641c", soil[0], tough[1], rock[2], "#5cd0dc", "#3a2a30", "#1c1016"];
    for (; c.done < this.learned.length; c.done++) {
      const k = this.learned[c.done]!;
      rect(own, colors[this.known[0][k]! - 1]!, Math.floor((k % COLS) / 2), Math.floor(k / COLS / 2), 1, 1);
    }
    rect(g, "#5a3a28", 212, 0, W - 212, 208);
    rect(g, "#8a5c3c", 213, 0, 1, 208);
    for (let y = 9; y < 208; y += 13) rect(g, "#4c3022", 214, y, W - 214, 1);
    // Karte auf Papier
    const [x0, y0] = [216, 8];
    rect(g, "#2a1814", x0 - 1, y0 + 1, 104, 73);
    rect(g, "#d8bc88", x0 - 1, y0 - 2, 102, 72);
    rect(g, "#b89864", x0, y0, 100, 68);
    for (let k = 0; k < 60; k++) rect(g, "#a88854", x0 + ((k * 37) % 98), y0 + ((k * 23) % 67), 2, 1);
    g.drawImage(c.canvas, x0, y0);
    const dot = (p: { x: number; y: number }, color: string, s: number) => {
      rect(g, "#1c1016", x0 + p.x / 8 - s / 2 - 1, y0 + p.y / 8 - s / 2 - 1, s + 2, s + 2);
      rect(g, color, x0 + p.x / 8 - s / 2, y0 + p.y / 8 - s / 2, s, s);
    };
    this.nests.forEach((n, k) => (k === 0 || this.known[0][this.cell(n.x, n.y)]) && dot(n, TEAM[k]!, 4));
    for (const n of this.found[0]) dot(n, "#ffe27a", 2);
    if (this.age > QUAKE) {
      const { w, h } = this.zone;
      for (const [x, y, dx, dy] of [[-w, -h, 1, 0], [-w, h, 1, 0], [-w, -h, 0, 1], [w, -h, 0, 1]] as const) rect(g, "#d4301c", x0 + clamp((MW / 2 + x) / 8, 0, 99), y0 + clamp((MH / 2 + y) / 8, 0, 67), dx ? w / 4 : 1, dy ? h / 4 : 1);
      dot(this.moles[1], TEAM[1], 3);
    }
    if (this.tick % 30 < 22) dot(this.moles[0], "#ffffff", 3);
    // Seismograf: Papierstreifen und zitternde Nadel
    rect(g, "#2a1814", 216, 86, 102, 50);
    rect(g, "#f4ecd4", 219, 89, 90, 44);
    for (let y = 95; y < 133; y += 8) rect(g, "#d8ccb0", 219, y, 90, 1);
    for (let k = 0; k < 9; k++) rect(g, "#d8ccb0", 219 + ((k * 10 + 90 - (this.age % 10)) % 90), 89, 1, 44);
    this.needle.forEach((n, k) => {
      const before = this.needle[k - 1] ?? n;
      rect(g, "#d4301c", 219 + k, 111 + Math.min(n, before), 1, Math.abs(n - before) + 1);
    });
    const tip = 111 + (this.needle[this.needle.length - 1] ?? 0);
    rect(g, "#6b7484", 308, tip - 1, 9, 3);
    rect(g, "#c8d0dc", 308, tip - 1, 9, 1);
    // Richtungsrose: Hier leuchtet auf, woher es zuletzt gerumpelt hat.
    const [rx, ry] = [266, 172];
    disc(g, rx, ry, 30, "#2a1814");
    disc(g, rx, ry, 28, "#c89a4c");
    disc(g, rx, ry, 25, "#2c3444");
    for (let k = 0; k < 16; k++) rect(g, "#5c6880", rx + Math.cos((k * Math.PI) / 8) * 22 - 1, ry + Math.sin((k * Math.PI) / 8) * 22 - 1, 2, 2);
    for (const s of this.signals[0]) {
      g.globalAlpha = 1 - s.age / 50;
      for (let k = 6; k < 23; k += 3) {
        const size = 2 + (k / 23) * (3 + s.near);
        rect(g, s.loud ? "#ff9a4c" : "#ffe9a0", rx + Math.cos(s.a) * k - size / 2, ry + Math.sin(s.a) * k - size / 2, size, size);
      }
      g.globalAlpha = 1;
    }
    MOLES[0]![0]!.draw(g, rx, ry, { steps: Math.round(((this.moles[0].a + Math.PI / 2) / (2 * Math.PI)) * 32) });
  }

  /** Unten: Herz und Panzerung, Blitz und Energie, laufende Extras. */
  private drawPanel(g: CanvasRenderingContext2D): void {
    rect(g, "#3a2420", 0, 208, W, 32);
    rect(g, "#8a5c3c", 0, 208, W, 1);
    rect(g, "#1c1016", 0, 209, W, 1);
    this.moles.forEach((m, i) => {
      const x = i * 162;
      rect(g, TEAM[i]!, x + 2, 212, 3, 25);
      const bar = (y: number, value: number, color: string, light: string, danger: boolean) => {
        rect(g, "#1c1016", x + 20, y, 88, 9);
        const w = Math.round((clamp(value, 0, FULL) / FULL) * 84);
        rect(g, danger && this.tick % 24 < 12 ? "#fffdf0" : color, x + 22, y + 2, w, 5);
        rect(g, light, x + 22, y + 2, w, 1);
        for (let k = 1; k < 7; k++) rect(g, "#1c1016", x + 22 + k * 12, y + 2, 1, 5);
      };
      HEART.draw(g, x + 13, 217);
      bar(213, m.armor, "#e0483c", "#ff9a88", m.armor < 30);
      // Die Energie des Computers geht niemanden etwas an.
      if (i === 0 || this.o.players === 2) {
        BOLT.draw(g, x + 13, 230);
        bar(226, m.energy, "#f0b030", "#ffe99a", m.energy < 25);
        const running: [Extra, number][] = [["kralle", m.claw / CLAW_TIME], ["lampe", m.lamp / LAMP_TIME], ["kompass", m.compass / COMPASS_TIME], ["prellschuss", m.bounce / 10]];
        if (m.special) running.unshift([m.special, 1]);
        running.filter(([, f]) => f > 0).slice(0, 4).forEach(([kind, f], k) => {
          const px = x + 113 + (k % 4) * 11;
          ICONS[kind].draw(g, px + 4, 220);
          rect(g, "#1c1016", px, 230, 9, 3);
          rect(g, "#8ce06c", px, 230, Math.ceil(f * 9), 3);
        });
      }
    });
  }

  /** Oben feiert der Sieger mit der Riesenmöhre, unten klatschen die Würmer; der andere schaut verbeult aus seinem Hügel. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] >= this.score[1] ? 0 : 1;
    const draw = this.score[0] === this.score[1];
    sky(g, ["#2c3c78", "#4c5c9c", "#8c7cb4", "#d89cac", "#f8c8a0"], 150);
    disc(g, 250, 60, 20, "#fff0c0");
    for (let k = 0; k < 9; k++) {
      // Lattenzaun
      rect(g, "#a87c5c", k * 38, 118, 14, 36);
      rect(g, "#c89c74", k * 38, 118, 11, 36);
      rect(g, "#c89c74", k * 38 + 3, 114, 5, 4);
    }
    rect(g, "#a87c5c", 0, 128, W, 4);
    rect(g, "#5c9c48", 0, 150, W, 14);
    rect(g, "#8cc864", 0, 150, W, 3);
    for (let k = 0; k < 40; k++) rect(g, "#8cc864", (k * 53) % W, 147 + (k % 3), 2, 5);
    rect(g, "#8a5430", 0, 164, W, H - 164);
    for (let k = 0; k < 90; k++) rect(g, k % 2 ? "#6c3e22" : "#b07844", (k * 71) % W, 168 + ((k * 29) % 70), 3, 2);
    // Publikum in seinen Löchern
    for (let k = 0; k < 7; k++) {
      const x = 26 + k * 45;
      const y = 205 + (k % 2) * 14;
      disc(g, x, y, 12, "#3e2418");
      const up = Math.abs(Math.sin(time / 9 + k * 1.3)) * 7;
      for (let n = 0; n < 5; n++) rect(g, n % 2 ? "#f08a94" : "#ffb4b0", x - 3 + Math.sin(time / 9 + k + n / 2) * 2, y + 6 - n * 4 - up, 7, 5);
      const hx = x - 3 + Math.sin(time / 9 + k + 2.5) * 2;
      rect(g, "#ffb4b0", hx - 1, y - 14 - up, 9, 6);
      rect(g, "#2a1420", hx + 1, y - 12 - up, 1, 2);
      rect(g, "#2a1420", hx + 5, y - 12 - up, 1, 2);
      if (k % 3 === 0) rect(g, TEAM[winner]!, hx + 8, y - 18 - up, 7, 5);
    }
    const hill = (x: number, w: number, h: number) => {
      for (let k = 0; k < h; k += 3) rect(g, k > h - 5 ? "#b07844" : k % 2 ? "#7c4828" : "#8a5430", x - (w / 2) * Math.sqrt(1 - (k / h) ** 2), 160 - k, w * Math.sqrt(1 - (k / h) ** 2), 3);
    };
    const wx = draw ? 100 : 118;
    hill(wx, 110, 26);
    const jump = hop(time, 20);
    const lift = grow(time, 70);
    if (!draw) {
      // Riesenmöhre über dem Kopf
      const y = 60 - jump + (1 - lift) * 70;
      for (let k = 0; k < 70; k++) rect(g, k % 11 < 2 ? "#c85c18" : "#f0802c", wx - 32 + k, y - 9 * (1 - (k / 72) ** 2), 1, 18 * (1 - (k / 72) ** 2) + 1);
      for (let k = 0; k < 50; k++) rect(g, "#ffc07a", wx - 30 + k, y - 5 * (1 - k / 60), 1, 2);
      for (const d of [-7, 0, 7]) rect(g, d ? "#5ca83c" : "#8cd05c", wx - 48, y + d - 2, 18, 4);
    }
    big(g, FRONT[winner]!, wx, 140 - jump, 4);
    const lx = 240;
    hill(lx, 96, 22);
    if (draw) big(g, FRONT[1]!, lx, 142 - hop(time, 20, 1.5), 4);
    else {
      const peek = Math.min(24, time / 4) + Math.sin(time / 20) * 2;
      g.save();
      g.beginPath();
      g.rect(180, 0, 140, 141);
      g.clip();
      big(g, FRONT[1 - winner]!, lx, 194 - peek, 4);
      // Pflaster am Helm
      rect(g, "#ffe0b8", lx - 14, 130 - peek, 14, 6);
      rect(g, "#d89c74", lx - 9, 130 - peek, 4, 6);
      g.restore();
      rect(g, "#7c4828", lx - 34, 139, 68, 6);
      // weißes Taschentuch
      const flag = Math.sin(time / 10) * 5;
      rect(g, "#8a5c3c", lx + 34, 104, 3, 40);
      for (let k = 0; k < 20; k++) rect(g, k % 6 ? "#ffffff" : "#d8dce8", lx + 37 + k, 104 + Math.sin(time / 8 + k / 4) * 2 + (flag * k) / 40, 1, 15);
      // Sternchen kreisen
      for (let k = 0; k < 3; k++) rect(g, "#ffe27a", lx + Math.cos(time / 12 + k * 2.1) * 32 - 2, 106 - peek / 2 + Math.sin(time / 12 + k * 2.1) * 7, 4, 4);
    }
  }
}

const HEART = new Sprite([".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], { r: "#e0483c", w: "#ffd0c8" });
const BOLT = new Sprite(["...yy", "..yy.", ".yyy.", "yyyyy", ".yyy.", ".yy..", "yy..."], { y: "#ffd23c" });

function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  for (let dy = -r; dy < r; dy++) {
    const half = Math.sqrt(r * r - (dy + 0.5) ** 2);
    rect(g, color, x - half, y + dy, half * 2, 1);
  }
}

/** Drei Wagen, vorn die Scheinwerfer. */
function drawTrain(g: CanvasRenderingContext2D, z: Train): void {
  for (let k = 0; k < 3; k++) {
    const x = z.x - 86 + k * 58;
    rect(g, "#1c1016", x, z.y - 13, 56, 27);
    rect(g, "#e8b030", x + 1, z.y - 12, 54, 24);
    rect(g, "#fff0a0", x + 1, z.y - 12, 54, 3);
    rect(g, "#a86c18", x + 1, z.y + 8, 54, 4);
    for (let w = 0; w < 4; w++) rect(g, w % 2 ? "#a8e4f0" : "#dcf8ff", x + 6 + w * 12, z.y - 6, 8, 9);
  }
  const front = z.x + z.dir * 87;
  for (const d of [-8, 6]) rect(g, "#ffffff", front - 2, z.y + d, 4, 4);
  g.globalAlpha = 0.25;
  for (let k = 0; k < 12; k++) rect(g, "#fff8c0", front + z.dir * k * 5 - 2, z.y - 8 - k, 5, 17 + k * 2);
  g.globalAlpha = 1;
}
