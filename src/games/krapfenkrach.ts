import { t } from "../i18n";
import { duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const COLS = 15;
export const ROWS = 11;
const CELL = 20;
const OX = 10;
const OY = 10;
/** So viele gewonnene Runden entscheiden. */
export const GOAL = 5;
/** Schritte vom Ablegen bis zum Platzen und so lange bleibt die Marmelade gefährlich. */
export const FUSE = 150;
const JAM = 28;
/** Nach dem ersten Treffer läuft die Runde kurz weiter: erwischt es den anderen auch noch, zählt sie nicht. */
const AFTER = 45;
const PAUSE = 70;
/** Dann schieben sich von außen nach innen Backbleche herein, alle TRAY Schritte zwei gegenüberliegende. */
export const RUSH = 45 * 60;
const TRAY = 24;
/** In der Mitte bleibt noch so lange eine kleine Arena frei. */
const ARENA_TIME = 25 * 60;
const MAX = { load: 5, range: 7, speed: 3 };
/** Computerspieler je Schwierigkeit: Schritte zwischen zwei Entscheidungen, wie oft er in Deckung geht statt zu träumen, wie gern er angreift, wie oft er nach einer Falle für den Gegner sucht. */
const BOTS = [
  { think: 16, care: 0.85, attack: 0.2, trap: 0 },
  { think: 9, care: 0.96, attack: 0.5, trap: 0.12 },
  { think: 4, care: 1, attack: 0.9, trap: 0.7 },
] as const;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** krapfen: einer mehr zugleich. marmelade: spritzt weiter. schuhe: schneller. holz: Krapfen wegschubsen.
 * chili: spritzt durch Säcke hindurch. schuerze: fängt einen Spritzer ab. sahne: bremst den anderen. Die vorderen sind häufiger. */
export const EXTRAS = ["krapfen", "marmelade", "schuhe", "holz", "chili", "schuerze", "sahne"] as const;
type Extra = (typeof EXTRAS)[number];
type Tile = "" | "ofen" | "sack" | "blech" | "kessel";
interface Baker { x: number; y: number; dir: Dir; step: number; load: number; range: number; speed: number; kick: boolean; chili: boolean; apron: boolean; safe: number; slow: number; lift: number; held: boolean; out: boolean }
export interface Krapfen { x: number; y: number; timer: number; range: number; owner: PlayerIndex; roll: Dir | null; chili?: boolean }
interface Spot { x: number; y: number }

/** Nach so vielen Schritten kochen die Marmeladenkessel jeweils über; vorher warnen sie. */
export const KETTLE = 420;
const SIMMER = 60;
const CREAM_TIME = 360;
/** Laufbänder tragen Krapfen, keine Bäcker; so viel Pixel je Schritt. */
const BELT = 0.5;
const BELTS: Record<string, Dir> = { ">": [1, 0], v: [0, 1], "<": [-1, 0], "^": [0, -1] };
const OPPOSITE: Record<string, string> = { ">": "<", "<": ">", v: "^", "^": "v" };

/** Farben je Backstube: Boden hell und dunkel, Schatten, Wand, Wandkacheln, Ofen, Ofenblende; dazu was im Weg steht. */
const LOOKS = {
  stube: { floor: ["#f3e2bd", "#ead4a6"], shadow: "#cdb07c", wall: "#6e3c3a", tile: "#8f5550", oven: "#4a4358", panel: "#6b6474", box: "sack" },
  kueche: { floor: ["#dfe9e4", "#c9d9d3"], shadow: "#9fb5b0", wall: "#2f6670", tile: "#4a8893", oven: "#59616e", panel: "#8b95a3", box: "sack" },
  lager: { floor: ["#cda878", "#bf9766"], shadow: "#96703f", wall: "#54402e", tile: "#735a42", oven: "#4a4358", panel: "#6b6474", box: "kiste" },
  cafe: { floor: ["#f5d9c8", "#d98d7c"], shadow: "#b06a5e", wall: "#7a2f4a", tile: "#a04a68", oven: "#5a3a4e", panel: "#8a5a74", box: "sack" },
  fabrik: { floor: ["#b9bfc9", "#aab1bd"], shadow: "#868e9c", wall: "#3d4658", tile: "#5a667c", oven: "#4b5468", panel: "#e0a52c", box: "kiste" },
  eis: { floor: ["#fbe3ea", "#d5efe8"], shadow: "#b3c9cc", wall: "#5d8fa8", tile: "#86b7cc", oven: "#6d6a94", panel: "#9a98c0", box: "sack" },
  keller: { floor: ["#a79a92", "#978a83"], shadow: "#6f6460", wall: "#3b2f3f", tile: "#574759", oven: "#40364a", panel: "#665871", box: "kiste" },
  hotel: { floor: ["#c8485a", "#b53c50"], shadow: "#842a3b", wall: "#5a3a1c", tile: "#c9963c", oven: "#3f3a52", panel: "#c9963c", box: "sack" },
  advent: { floor: ["#eef4f8", "#dde8f0"], shadow: "#b3c5d4", wall: "#2c5a3c", tile: "#3f7d52", oven: "#7a3a2c", panel: "#a85a3c", box: "geschenk" },
  torte: { floor: ["#fff3f0", "#fbdbe0"], shadow: "#dcabb6", wall: "#b8627e", tile: "#e291a8", oven: "#8a4a68", panel: "#c07a98", box: "geschenk" },
  nacht: { floor: ["#7f86ad", "#747ba2"], shadow: "#535a80", wall: "#272a4a", tile: "#3b4068", oven: "#33304c", panel: "#565278", box: "sack" },
  kirmes: { floor: ["#ffe9a8", "#ffd98a"], shadow: "#d6ab58", wall: "#a8322c", tile: "#fffdf0", oven: "#4a4a7a", panel: "#d4301c", box: "geschenk" },
} as const;
type Look = keyof typeof LOOKS;

const OFENREIHE = ".O.O.O.O.O.O.O.";
const FREI = "...............";
/** Obere Hälfte samt Mittelreihe; die untere ist um 180 Grad gedreht. O Ofen, K Kessel, . Sack oder frei,
 * g Zuckerguss (jeder rutscht flott und schubst ohne Nudelholz), ><^v Laufband für Krapfen, L Speisenaufzug zum Gegenüber. */
export const ROOMS: { name: string; look: Look; sacks: number; rows: readonly string[] }[] = [
  { name: t("Backstube", "Bakery"), look: "stube", sacks: 0.7, rows: [FREI, OFENREIHE, FREI, OFENREIHE, FREI, OFENREIHE] },
  { name: t("Großküche", "Canteen Kitchen"), look: "kueche", sacks: 0.6, rows: [FREI, ".O...O...O...O.", FREI, ".O...O...O...O.", FREI, ".O...O...O...O."] },
  { name: t("Lagerraum", "Storeroom"), look: "lager", sacks: 0.85, rows: [FREI, OFENREIHE, FREI, FREI, FREI, OFENREIHE] },
  { name: t("Tanzcafé", "Dance Café"), look: "cafe", sacks: 0.55, rows: [FREI, OFENREIHE, FREI, ".O.O.......O.O.", FREI, ".O.O.......O.O."] },
  { name: t("Krapfenfabrik", "Doughnut Factory"), look: "fabrik", sacks: 0.6, rows: [FREI, ".O.>>>>>>>>v.O.", ".O.^.......v.O.", "...^.O...O.v...", ".O.^.......v.O.", "...^.O.K.O.v..."] },
  { name: t("Eiskonditorei", "Ice Cream Parlor"), look: "eis", sacks: 0.55, rows: ["...ggggggggg...", ".O.O.O.g.O.O.O.", "..ggggggggggg..", ".O.OgO.g.OgO.O.", "..ggggggggggg..", "gO.g.O.g.O.g.Og"] },
  { name: t("Marmeladenkeller", "Jam Cellar"), look: "keller", sacks: 0.65, rows: [FREI, OFENREIHE, FREI, ".O.K.O...O.K.O.", FREI, ".O...O.K.O...O."] },
  { name: t("Grandhotel", "Grand Hotel"), look: "hotel", sacks: 0.65, rows: [".......O.......", ".O.O.O...O.O.O.", "..L....O....L..", OFENREIHE, FREI, "OO.O.O.O.O.O.OO"] },
  { name: t("Christkindlmarkt", "Christmas Market"), look: "advent", sacks: 0.5, rows: [FREI, ".O.O.g.g.g.O.O.", "....ggggggg....", ".O.g.O.g.O.g.O.", "...ggg.O.ggg...", ".O.gK..O..Kg.O."] },
  { name: t("Hochzeitstorte", "Wedding Cake"), look: "torte", sacks: 0.7, rows: [FREI, ".OOO.OO.OO.OOO.", ".O...........O.", "...O.OO.OO.O...", ".O.O.......O.O.", ".O...O.O.O...O."] },
  { name: t("Nachtschicht", "Night Shift"), look: "nacht", sacks: 0.65, rows: [".....v...^.....", ".O.O.v.O.^.O.O.", ".....v...^.....", ".O.O.v.O.^.O.O.", "..L..v...^..L..", ".O.O.v.O.^.O.O."] },
  { name: t("Kirmes", "Funfair"), look: "kirmes", sacks: 0.6, rows: [FREI, ".O.>>>v.v<<<.O.", ".O.O.Ov.vO.O.O.", "..L...g.g...L..", ".O.O.ggggg.O.O.", ".O.K.gOOOg.K.O."] },
];
const START: readonly Spot[] = [{ x: 0, y: 0 }, { x: COLS - 1, y: ROWS - 1 }];
/** Reihenfolge der Bleche: Spirale von außen nach innen, je Schritt ein Feld und sein Gegenüber, damit es beide gleich trifft. */
export const SPIRAL: readonly (readonly [Spot, Spot])[] = (() => {
  const out: Spot[] = [];
  for (let r = 0; r * 2 < ROWS; r++) {
    for (let x = r; x < COLS - r; x++) out.push({ x, y: r });
    for (let y = r + 1; y < ROWS - r; y++) out.push({ x: COLS - 1 - r, y });
    if (ROWS - 1 - r > r) for (let x = COLS - 2 - r; x >= r; x--) out.push({ x, y: ROWS - 1 - r });
    if (COLS - 1 - r > r) for (let y = ROWS - 2 - r; y > r; y--) out.push({ x: r, y });
  }
  const seen = new Set<number>();
  return out.flatMap((s) => {
    const twin = { x: COLS - 1 - s.x, y: ROWS - 1 - s.y };
    if (seen.has(s.y * COLS + s.x)) return [];
    for (const c of [s, twin]) seen.add(c.y * COLS + c.x);
    return [[s, twin] as const];
  });
})();

const BODY = ["....fffff", "...ffefff", "...ffffff", "....fffmm", "..wwwtttt", ".wwwwtttt", ".ww.wwwww", ".ff.wwwww", "....wwwww"];
/** Von hinten: Haare und Schürzenband statt Gesicht. */
const BACK = ["....fhhhh", "...fhhhhh", "...fhhhhh", "....fffff", "..wwwwwww", ".wwwwwwww", ".ww.ttttt", ".ff.wwwtw", "....wwwtw"];
const FEET = [
  ["....kkk..", "...kkkk.."],
  ["....kkk..", "........."],
];
/** Rot trägt eine hohe Haube, Blau eine flache Mütze. */
const HATS = [
  ["....wwwww", "...wwwwww", "...wwwwww", "....wwwww", "....ttttt"],
  [".........", ".........", "..wwwwwww", ".wwwwwwww", "...tttttt"],
];
const colors = (team: string) => ({ w: "#fffdf0", t: team, f: "#f0b98a", e: "#2a1420", m: "#a4301f", k: "#3b2a3a", h: "#8a4a1c" });
const bakers = (body: readonly string[]) => HATS.map((hat, i) => FEET.map((feet) => new Sprite(mirror([...hat, ...body, ...feet]), colors(TEAM[i]!))));
const BAKERS = bakers(BODY);
const BACKS = bakers(BACK);
const SACK = new Sprite(mirror(["...ssss", "....sss", "..ddddd", ".ssssss", "sssssss", "ssslsss", "sssllww", "sssslww", "sssssww", "ssssssw", "sssssss", "dssssss", "ddsssss", ".dddddd"]), { s: "#d9b98a", d: "#a8814f", l: "#f0dcb4", w: "#8a5a34" });
const KRAPFEN = new Sprite(mirror(["....bbb", "..bbbbb", ".bbzzbb", ".bbbbzb", "bbzbbbb", "bbbbbbb", "ccccccc", "ccccccc", "bbbbbbb", ".bbbbbb", "..bbbbb", "....bbb"]), { b: "#c9803a", z: "#fff3d6", c: "#f3d9a0" });
const ICONS: Record<Extra, Sprite> = {
  krapfen: new Sprite(["...bbb...", ".bbbbbbb.", "bbbzbzbbb", "ccccccccc", "bbbbbbbbb", ".bbbbbbb.", "...bbb..."], { b: "#c9803a", c: "#f3d9a0", z: "#fff3d6" }),
  marmelade: new Sprite(["..kkkkk..", "..kkkkk..", ".jjjjjjj.", ".jwwwwwj.", ".jwwjwwj.", ".jwwwwwj.", ".jjjjjjj.", "..jjjjj.."], { k: "#e0a52c", j: "#b3123f", w: "#fff3d6" }),
  schuhe: new Sprite(["..ttt....", "..ttt....", "..tttt...", "..tttttt.", ".kkkkkkk.", "..y...y..", ".yyy.yyy.", "..y...y.."], { t: "#2f8f7c", k: "#2a1420", y: "#e0a52c" }),
  holz: new Sprite(["......kk.", ".....kk..", "...bbb...", "..bbbbb..", "..bbbb...", ".bbbb....", ".kk......", "kk......."], { b: "#c98a4a", k: "#7a4219" }),
  chili: new Sprite(["......gg.", ".....gg..", "....rrr..", "...rrwr..", "..rrwr...", ".rrrr....", "rrrr.....", "rr......."], { r: "#d4301c", g: "#2f8f5a", w: "#ff9a7d" }),
  schuerze: new Sprite(["..k...k..", "..k...k..", "..bbbbb..", "..bwbwb..", "kkbwbwbkk", ".bbwbwbb.", ".bbwbwbb.", ".bbbbbbb."], { b: "#2350b8", w: "#fffdf0", k: "#14307a" }),
  sahne: new Sprite(["....d....", "...ddd...", "..dwwwd..", ".dwwwwwd.", ".dddddd..", "dwwwwwwwd", "dwwwwwwwd", ".ddddddd."], { w: "#ffffff", d: "#8ea8b8" }),
};

/** Hält die Pfeile der Laufbänder im Feld. */
const clampIn = (v: number) => Math.max(0, Math.min(CELL - 2, v));
const middle = (n: number, origin: number) => origin + (n + 0.5) * CELL;
const cellX = (px: number) => Math.floor((px - OX) / CELL);
const cellY = (py: number) => Math.floor((py - OY) / CELL);
const key = (x: number, y: number) => y * COLS + x;
/** Ab diesem Paar liegt ein Feld in der Arena (7 × 3 Felder). */
const ARENA = SPIRAL.findIndex(([s]) => s.x >= 4 && s.x <= COLS - 5 && s.y >= 4 && s.y <= ROWS - 5);
/** Schritt, in dem das n-te Paar Bleche kommt. */
export const trayTime = (n: number) => RUSH + n * TRAY + (n >= ARENA ? ARENA_TIME : 0);
/** Wann ein Feld an der Reihe ist, zugedeckt zu werden. */
const ORDER = Array<number>(COLS * ROWS).fill(0);
SPIRAL.forEach((pair, n) => pair.forEach((s) => (ORDER[key(s.x, s.y)] = n)));
const inside = (x: number, y: number) => x >= 0 && x < COLS && y >= 0 && y < ROWS;

export class Krapfenkrach implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  tiles: Tile[] = [];
  /** Was unter den Füßen ist, als Zeichen wie in ROOMS; leer = gewöhnlicher Boden. */
  floor: string[] = [];
  items: (Extra | null)[] = [];
  bakers: [Baker, Baker] = [this.baker(0), this.baker(1)];
  krapfen: Krapfen[] = [];
  /** Verbleibende Schritte Marmelade je Feld. */
  jam: number[] = [];
  room = 0;
  private unseen: number[] = [];
  private time = 0;
  /** So viele Paare Bleche liegen schon. */
  private trays = 0;
  private after = 0;
  private pause = 0;
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();
  private brain = [0, 1].map(() => ({ clock: 0, go: [0, 0] as Dir, fire: false, refuge: null as Spot | null }));

  constructor(private o: GameOptions) {
    this.startRound();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: this.time > RUSH ? t("Bleche kommen!", "Trays incoming!") : `${ROOMS[this.room]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  private baker(i: PlayerIndex): Baker {
    return { x: middle(START[i]!.x, OX), y: middle(START[i]!.y, OY), dir: [i ? -1 : 1, 0], step: 0, load: 1, range: 2, speed: 0, kick: false, chili: false, apron: false, safe: 0, slow: 0, lift: -1, held: true, out: false };
  }

  private startRound(): void {
    const { rows, sacks } = ROOMS[this.room]!;
    this.floor = Array<string>(COLS * ROWS).fill("");
    this.tiles = Array<Tile>(COLS * ROWS).fill("");
    this.items = Array<Extra | null>(COLS * ROWS).fill(null);
    this.jam = Array<number>(COLS * ROWS).fill(0);
    // Erste Hälfte auswürfeln, zweite um die Mitte gedreht: gleiche Säcke und gleiche Extras für beide.
    for (let k = 0; k * 2 < COLS * ROWS; k++) {
      const x = k % COLS;
      const y = Math.floor(k / COLS);
      const twin = COLS * ROWS - 1 - k;
      const near = START.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 3);
      const sign = rows[y]![x]!;
      const tile = sign === "O" ? "ofen" : sign === "K" ? "kessel" : ".g".includes(sign) && !near && this.o.random() < sacks ? "sack" : "";
      if (!".OK".includes(sign)) {
        this.floor[k] = sign;
        this.floor[twin] = OPPOSITE[sign] ?? sign;
      }
      const extra = tile === "sack" && this.o.random() < 0.42 ? EXTRAS[Math.floor(this.o.random() ** 1.6 * EXTRAS.length)]! : null;
      for (const at of [k, twin]) {
        this.tiles[at] = tile;
        this.items[at] = extra;
      }
    }
    this.bakers = [this.baker(0), this.baker(1)];
    this.krapfen = [];
    this.time = 0;
    this.trays = 0;
    this.after = 0;
  }

  /** Gewürfelt; keine Backstube kommt doppelt, bevor alle dran waren. */
  private nextRoom(): void {
    if (!this.unseen.length) this.unseen = ROOMS.map((_, i) => i).filter((i) => i !== this.room);
    this.room = this.unseen.splice(Math.floor(this.o.random() * this.unseen.length), 1)[0]!;
  }

  private krapfenAt(x: number, y: number): Krapfen | undefined {
    return this.krapfen.find((k) => cellX(k.x) === x && cellY(k.y) === y);
  }

  private free(x: number, y: number): boolean {
    return inside(x, y) && this.tiles[key(x, y)] === "" && !this.krapfenAt(x, y);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.pause > 0) {
      if (--this.pause > 0) return;
      if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
      else {
        this.nextRoom();
        this.startRound();
        this.o.sound("level");
      }
      return;
    }
    this.time++;
    this.bakers.forEach((b, i) => !b.out && this.control(b, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.jam = this.jam.map((n) => Math.max(0, n - 1));
    for (const k of this.krapfen) this.roll(k);
    this.boil();
    for (const k of [...this.krapfen]) if (--k.timer <= 0) this.burst(k);
    this.dropTray();
    this.checkBakers();
    if (this.after > 0 && --this.after === 0) {
      const [a, b] = this.bakers;
      if (a.out !== b.out) {
        const winner = a.out ? 1 : 0;
        this.score[winner]++;
        this.fx.points(this.bakers[winner].x, this.bakers[winner].y - 14, 1);
        this.o.sound("coin");
      }
      this.pause = PAUSE;
    }
  }

  private control(b: Baker, i: PlayerIndex, input: PlayerInput): void {
    const x = Math.abs(input.x) > 0.35 ? Math.sign(input.x) : 0;
    const y = Math.abs(input.y) > 0.35 ? Math.sign(input.y) : 0;
    if (b.safe > 0) b.safe--;
    if (b.slow > 0) b.slow--;
    if (x || y) this.walk(b, x, y, input);
    this.ride(b);
    if (input.fire && !b.held) this.lay(b, i);
    b.held = input.fire;
    const at = key(cellX(b.x), cellY(b.y));
    const extra = this.items[at];
    if (!extra || this.tiles[at] !== "") return;
    this.items[at] = null;
    if (extra === "krapfen") b.load = Math.min(MAX.load, b.load + 1);
    else if (extra === "marmelade") b.range = Math.min(MAX.range, b.range + 1);
    else if (extra === "schuhe") b.speed = Math.min(MAX.speed, b.speed + 1);
    else if (extra === "holz") b.kick = true;
    else if (extra === "chili") b.chili = true;
    else if (extra === "schuerze") b.apron = true;
    else {
      const foe = this.bakers[1 - i]!;
      foe.slow = CREAM_TIME;
      this.fx.burst(foe.x, foe.y, ["#ffffff", "#dfe8f0"], 22, 1.8);
      this.o.sound("puff");
    }
    this.fx.burst(b.x, b.y, ["#ffe27a", "#ffffff"], 12, 1.4);
    this.o.sound("power");
  }

  private pace(b: Baker): number {
    return (1.15 + b.speed * 0.2) * (b.slow > 0 ? 0.6 : 1);
  }

  /** Feld am anderen Ende des Speisenaufzugs, null wenn hier keiner ist oder drüben etwas steht. */
  private exit(x: number, y: number): Spot | null {
    const twin = { x: COLS - 1 - x, y: ROWS - 1 - y };
    return this.floor[key(x, y)] === "L" && this.tiles[key(x, y)] === "" && this.free(twin.x, twin.y) ? twin : null;
  }

  /** Wer in die Mitte des Speisenaufzugs tritt, kommt gegenüber heraus und muss dort erst einmal hinaus. */
  private ride(b: Baker): void {
    const x = cellX(b.x);
    const y = cellY(b.y);
    if (key(x, y) === b.lift) return;
    b.lift = -1;
    const exit = this.exit(x, y);
    if (!exit || Math.abs(b.x - middle(x, OX)) > 1 || Math.abs(b.y - middle(y, OY)) > 1) return;
    this.fx.burst(b.x, b.y, ["#ffe27a", "#ffffff"], 10, 1.2);
    b.x = middle(exit.x, OX);
    b.y = middle(exit.y, OY);
    b.lift = key(exit.x, exit.y);
    this.fx.burst(b.x, b.y, ["#ffe27a", "#ffffff"], 10, 1.2);
    this.o.sound("slide");
  }

  private lay(b: Baker, i: PlayerIndex): void {
    const x = cellX(b.x);
    const y = cellY(b.y);
    if (this.krapfen.filter((k) => k.owner === i).length >= b.load || !this.free(x, y)) return;
    this.krapfen.push({ x: middle(x, OX), y: middle(y, OY), timer: FUSE, range: b.range, owner: i, roll: null, chili: b.chili });
    this.o.sound("plop");
  }

  private walk(b: Baker, x: number, y: number, input: PlayerInput): void {
    const cx = cellX(b.x);
    const cy = cellY(b.y);
    let ways: Dir[] = [[x, 0], [0, y]];
    // Zwei Richtungen zugleich: lieber abbiegen als geradeaus, am Stick gilt die stärkere zuerst.
    if (x && y && (input.analog ? Math.abs(input.y) > Math.abs(input.x) : b.dir[0] !== 0)) ways = [[0, y], [x, 0]];
    ways = ways.filter((d) => d[0] || d[1]);
    const dir = ways.find((d) => this.free(cx + d[0], cy + d[1])) ?? ways[0]!;
    b.dir = dir;
    const slick = this.floor[key(cx, cy)] === "g";
    if (++b.step % 12 === 0) this.fx.puff(b.x - dir[0] * 5, b.y + 7 - dir[1] * 3, slick ? "#ffffff" : "#fff8e4", 2, -dir[0] * 0.3, -0.2, 14);
    const speed = this.pace(b) * (slick ? 1.3 : 1);
    const across = dir[0] ? "y" : "x";
    const along = dir[0] ? "x" : "y";
    const forward = dir[0] || dir[1];
    const mid = { x: middle(cx, OX), y: middle(cy, OY) };
    const off = b[across] - mid[across];
    const ahead = this.free(cx + dir[0], cy + dir[1]);
    // Bis zur Feldmitte geht es immer, darüber hinaus nur, wenn das nächste Feld frei ist.
    const room = ahead ? speed : Math.min(speed, Math.max(0, (mid[along] - b[along]) * forward));
    if (ahead || room > 0) {
      b[across] -= Math.sign(off) * Math.min(Math.abs(off), speed);
      if (Math.abs(off) < 7) b[along] += forward * room;
      return;
    }
    // Um die Ecke helfen, wenn man knapp neben einem Gang steht.
    const side = Math.sign(off);
    const [sx, sy] = dir[0] ? [0, side] : [side, 0];
    if (Math.abs(off) > 2 && this.free(cx + sx, cy + sy) && this.free(cx + sx + dir[0], cy + sy + dir[1])) {
      b[across] += side * speed;
      return;
    }
    const block = this.krapfenAt(cx + dir[0], cy + dir[1]);
    if (block && (b.kick || this.floor[key(cx + dir[0], cy + dir[1])] === "g") && !block.roll && this.free(cx + dir[0] * 2, cy + dir[1] * 2)) {
      block.roll = dir;
      this.o.sound("bounce");
    }
  }

  private roll(k: Krapfen): void {
    if (!k.roll) return this.carry(k);
    const [dx, dy] = k.roll;
    const x = cellX(k.x);
    const y = cellY(k.y);
    const left = (middle(x, OX) - k.x) * dx + (middle(y, OY) - k.y) * dy;
    const open = this.free(x + dx, y + dy) && !this.bakers.some((b) => !b.out && cellX(b.x) === x + dx && cellY(b.y) === y + dy);
    const way = open ? 3 : Math.min(3, Math.max(0, left));
    k.x += dx * way;
    k.y += dy * way;
    if (!open && left <= 3) {
      k.x = middle(x, OX);
      k.y = middle(y, OY);
      k.roll = null;
    }
  }

  /** Laufband: erst quer zur Feldmitte, dann in Bandrichtung weiter; daneben nur noch bis zur Feldmitte. */
  private carry(k: Krapfen): void {
    const x = cellX(k.x);
    const y = cellY(k.y);
    const to = { x: middle(x, OX), y: middle(y, OY) };
    const belt = BELTS[this.floor[key(x, y)]!];
    const across = belt?.[0] ? "y" : "x";
    if (belt && k[across] === to[across] && this.free(x + belt[0], y + belt[1]) && !this.bakers.some((b) => !b.out && cellX(b.x) === x + belt[0] && cellY(b.y) === y + belt[1])) {
      k.x += belt[0] * BELT;
      k.y += belt[1] * BELT;
      return;
    }
    k.x += Math.sign(to.x - k.x) * Math.min(BELT, Math.abs(to.x - k.x));
    k.y += Math.sign(to.y - k.y) * Math.min(BELT, Math.abs(to.y - k.y));
  }

  /** In welchem Feld der Krapfen in left Schritten liegt: Schubs und Laufband vorausgerechnet. */
  private landing(k: Krapfen, left = k.timer): Spot {
    const at = { x: cellX(k.x), y: cellY(k.y) };
    const pos = { x: k.x, y: k.y };
    let { roll } = k;
    for (;;) {
      const dir = roll ?? BELTS[this.floor[key(at.x, at.y)]!];
      if (!dir) return at;
      const mid = { x: middle(at.x, OX), y: middle(at.y, OY) };
      if (!this.free(at.x + dir[0], at.y + dir[1])) {
        if (!roll) return at;
        roll = null;
        continue;
      }
      const [along, across] = dir[0] ? (["x", "y"] as const) : (["y", "x"] as const);
      const edge = mid[along] + ((dir[0] || dir[1]) * CELL) / 2;
      left -= Math.abs(edge - pos[along]) / (roll ? 3 : BELT) + Math.abs(mid[across] - pos[across]) / BELT;
      if (left <= 0) return at;
      pos[along] = edge;
      pos[across] = mid[across];
      at.x += dir[0];
      at.y += dir[1];
    }
  }

  /** Felder rund um die Kessel, die beim Überkochen nass werden. */
  private spills(): number[] {
    return this.tiles.flatMap((tile, at) => (tile !== "kessel" ? [] : DIRS.map(([dx, dy]) => ({ x: (at % COLS) + dx, y: Math.floor(at / COLS) + dy })).filter((s) => inside(s.x, s.y) && !["ofen", "blech", "kessel"].includes(this.tiles[key(s.x, s.y)]!)).map((s) => key(s.x, s.y))));
  }

  private boil(): void {
    const left = KETTLE - (this.time % KETTLE);
    if (left !== SIMMER && left !== KETTLE) return;
    const cells = this.spills();
    if (!cells.length) return;
    if (left === SIMMER) return this.o.sound("warn");
    for (const at of cells) this.fx.burst(middle(at % COLS, OX), middle(Math.floor(at / COLS), OY), ["#b3123f", "#e8476a"], 8, 1.4);
    for (const k of this.krapfen) if (cells.includes(key(cellX(k.x), cellY(k.y)))) k.timer = 1;
    this.drench(new Set(cells));
  }

  /** Felder, die ein Krapfen bei (x, y) vollspritzt, samt getroffener Säcke. Chili geht durch Säcke hindurch. gone: Säcke, die bis dahin weg sind. */
  private splash(x: number, y: number, range: number, chili = false, gone?: ReadonlySet<number>): Spot[] {
    const out: Spot[] = [{ x, y }];
    for (const [dx, dy] of DIRS)
      for (let n = 1; n <= range; n++) {
        const at = { x: x + dx * n, y: y + dy * n };
        const tile = inside(at.x, at.y) ? this.tiles[key(at.x, at.y)] : "ofen";
        if (tile === "ofen" || tile === "blech" || tile === "kessel") break;
        out.push(at);
        if (tile === "sack" && !chili && !gone?.has(key(at.x, at.y))) break;
      }
    return out;
  }

  private burst(first: Krapfen): void {
    const queue = [first];
    const hit = new Set<number>();
    for (const k of queue) {
      this.krapfen = this.krapfen.filter((n) => n !== k);
      for (const s of this.splash(cellX(k.x), cellY(k.y), k.range, k.chili)) {
        hit.add(key(s.x, s.y));
        // Der Nachbarkrapfen platzt gleich mit.
        const next = this.krapfenAt(s.x, s.y);
        if (next && !queue.includes(next)) queue.push(next);
      }
      this.fx.burst(k.x, k.y, ["#b3123f", "#e8476a", k.chili ? "#ff8a3c" : "#f3d9a0"], 22, 2.6);
    }
    this.drench(hit);
  }

  private drench(hit: ReadonlySet<number>): void {
    // Säcke erst zum Schluss leeren, damit ein Sack auch zwei Krapfen zugleich aufhält.
    for (const at of hit) {
      this.jam[at] = JAM;
      if (this.tiles[at] === "sack") {
        this.tiles[at] = "";
        this.fx.burst(middle(at % COLS, OX), middle(Math.floor(at / COLS), OY), ["#fffdf0", "#d9b98a"], 14, 1.6, 0.04);
      } else this.items[at] = null;
    }
    this.o.sound("splat");
  }

  private dropTray(): void {
    const late = this.time - RUSH;
    if (late === -60) this.o.sound("whistle");
    const pair = SPIRAL[this.trays];
    if (!pair || this.time < trayTime(this.trays)) return;
    this.trays++;
    for (const s of pair) {
      const at = key(s.x, s.y);
      this.krapfen = this.krapfen.filter((k) => cellX(k.x) !== s.x || cellY(k.y) !== s.y);
      this.items[at] = null;
      if (this.tiles[at] !== "ofen") this.tiles[at] = "blech";
    }
    this.o.sound("tick");
  }

  private checkBakers(): void {
    for (const b of this.bakers) {
      const at = key(cellX(b.x), cellY(b.y));
      const wet = this.jam[at]! > 0;
      if (b.out || (!wet && this.tiles[at] === "")) continue;
      if (wet && this.tiles[at] === "" && (b.apron || b.safe > 0)) {
        if (!b.apron) continue;
        b.apron = false;
        b.safe = 80;
        this.fx.burst(b.x, b.y, ["#2350b8", "#fffdf0"], 18, 2);
        this.o.sound("clink");
        continue;
      }
      b.out = true;
      this.after ||= AFTER;
      this.fx.burst(b.x, b.y, ["#b3123f", "#e8476a", "#fffdf0"], 34, 2.6);
      this.o.sound("boom");
    }
  }

  /** Schritte bis zur Gefahr je Feld, Infinity = sicher. extra: ein gedachter weiterer Krapfen. */
  private danger(extra?: Krapfen): number[] {
    const out = this.jam.map((n) => (n > 0 ? 0 : Infinity));
    const land = (k: Krapfen, timer: number) => {
      const at = this.landing(k, timer);
      return { k, ...at, timer, cells: this.splash(at.x, at.y, k.range, k.chili).map((s) => key(s.x, s.y)) };
    };
    const all = (extra ? [...this.krapfen, extra] : this.krapfen).map((k) => land(k, k.timer));
    const boil = KETTLE - (this.time % KETTLE);
    if (boil < 170) for (const at of this.spills()) out[at] = Math.min(out[at]!, boil);
    // Kettenreaktion: wer im Kreuz eines früheren liegt, platzt mit ihm.
    for (let pass = 0; pass < 3; pass++) for (const a of all) for (const b of all) {
      if (b.timer <= a.timer) continue;
      // Auf dem Laufband zählt, wo er dann gerade ist.
      const at = this.landing(b.k, a.timer);
      if (a.cells.includes(key(at.x, at.y))) Object.assign(b, land(b.k, a.timer));
    }
    // Was früher platzt, räumt Säcke weg: Spätere spritzen dann weiter.
    const gone = new Set<number>();
    for (const k of all.sort((a, b) => a.timer - b.timer)) {
      const cells = this.splash(k.x, k.y, k.k.range, k.k.chili, gone).map((s) => key(s.x, s.y));
      for (const c of cells) {
        out[c] = Math.min(out[c]!, k.timer);
        if (this.tiles[c] === "sack") gone.add(c);
      }
    }
    SPIRAL.forEach((pair, n) => {
      const due = trayTime(n) - this.time;
      if (due < 170) for (const s of pair) out[key(s.x, s.y)] = Math.min(out[key(s.x, s.y)]!, Math.max(0, due));
    });
    return out;
  }

  /** Kürzester Weg über Felder, die beim Durchlaufen ungefährlich sind, zum ersten passenden Feld. */
  private path(dirs: readonly Dir[], from: Spot, pace: number, danger: number[], goal: (x: number, y: number, steps: number) => boolean, spare = 1): { go: Dir; steps: number } | null {
    const seen = new Set([key(from.x, from.y)]);
    const queue: { x: number; y: number; n: number; go: Dir | null }[] = [{ ...from, n: 0, go: null }];
    for (const c of queue) {
      if (goal(c.x, c.y, c.n)) return { go: c.go ?? [0, 0], steps: c.n };
      for (const d of dirs) {
        const x = c.x + d[0];
        const y = c.y + d[1];
        if (seen.has(key(x, y)) || !this.free(x, y)) continue;
        const reach = (c.n + 1) * pace;
        // Beim Betreten und Verlassen darf dort nichts platzen; Reste von Marmelade trocknen inzwischen, auch wenn er schon am Feldrand steht.
        const risky = (at: number) => {
          const due = danger[at]!;
          return due === 0 ? this.jam[at]! === 0 || Math.max(0, c.n - 0.5) * pace < this.jam[at]! : reach - pace / 2 < due + JAM + 4 && reach + pace * spare > due;
        };
        // Der Speisenaufzug führt geradewegs nach gegenüber.
        const to = this.exit(x, y) ?? { x, y };
        if (risky(key(x, y)) || risky(key(to.x, to.y))) continue;
        seen.add(key(x, y)).add(key(to.x, to.y));
        queue.push({ ...to, n: c.n + 1, go: c.go ?? d });
      }
    }
    return null;
  }

  bot(player: PlayerIndex): PlayerInput {
    const mind = this.brain[player]!;
    const me = this.bakers[player];
    if (me.out || this.pause > 0) return { x: 0, y: 0, fire: false, analog: true };
    if (--mind.clock <= 0) {
      const level = BOTS[this.o.skill];
      mind.clock = level.think;
      Object.assign(mind, this.decide(player, me, level));
    } else mind.fire = false;
    return { x: mind.go[0], y: mind.go[1], fire: mind.fire, analog: true };
  }

  private decide(player: PlayerIndex, me: Baker, level: (typeof BOTS)[number]): { go: Dir; fire: boolean } {
    const rnd = this.o.random;
    const mind = this.brain[player]!;
    // Bei gleich guten Wegen sucht jeder zuerst zur Mitte hin, sonst wäre eine Ecke im Vorteil.
    const dirs = player ? DIRS.map(([x, y]) => [-x, -y] as const) : DIRS;
    const foe = this.bakers[1 - player]!;
    const from = { x: cellX(me.x), y: cellY(me.y) };
    const there = { x: cellX(foe.x), y: cellY(foe.y) };
    const pace = CELL / this.pace(me);
    const danger = this.danger();
    const safe = (x: number, y: number) => danger[key(x, y)] === Infinity;
    // Schon halb im Aufzug: weitergehen statt umzukehren, außer drüben wird es brenzlig.
    const exit = me.lift === key(from.x, from.y) ? null : this.exit(from.x, from.y);
    if (exit && danger[key(exit.x, exit.y)]! > 20 && this.path(dirs, exit, pace, danger, safe)) {
      const dx = middle(from.x, OX) - me.x;
      return { go: Math.abs(dx) > 1 ? [Math.sign(dx), 0] : [0, Math.sign(middle(from.y, OY) - me.y)], fire: false };
    }
    if (!safe(from.x, from.y)) {
      if (rnd() > level.care) return { go: [0, 0], fire: false };
      // Beim einmal gewählten Unterschlupf bleiben, solange er taugt: Umentscheiden kostet Zeit.
      const { refuge } = mind;
      const kept = refuge && safe(refuge.x, refuge.y) ? this.path(dirs, from, pace, danger, (x, y) => x === refuge.x && y === refuge.y) : null;
      const out =
        kept ??
        this.path(dirs, from, pace, danger, (x, y) => {
          if (!safe(x, y)) return false;
          mind.refuge = { x, y };
          return true;
        });
      // Kein sicherer Weg: dorthin, wo es am längsten dauert.
      const last = [[0, 0] as const, ...dirs.filter((d) => this.free(from.x + d[0], from.y + d[1]))].sort((a, b) => danger[key(from.x + b[0], from.y + b[1])]! - danger[key(from.x + a[0], from.y + a[1])]!)[0];
      return { go: out?.go ?? last ?? [0, 0], fire: false };
    }
    mind.refuge = null;
    const canLay = this.krapfen.filter((k) => k.owner === player).length < me.load;
    /** Was ein Krapfen auf diesem Feld bringt: Säcke, oder der Gegner in Reichweite. */
    const worth = (x: number, y: number) => {
      const cells = this.splash(x, y, me.range, me.chili);
      return cells.filter((s) => this.tiles[key(s.x, s.y)] === "sack").length + (cells.some((s) => s.x === there.x && s.y === there.y) ? 3 : 0);
    };
    const escape = (x: number, y: number) => {
      const next = this.danger({ x: middle(x, OX), y: middle(y, OY), timer: FUSE, range: me.range, owner: player, roll: null, chili: me.chili });
      return this.path(dirs, { x, y }, pace, next, (cx, cy) => next[key(cx, cy)] === Infinity, 2.5) !== null;
    };
    /** Nach einem Krapfen auf diesem Feld käme der Gegner nicht mehr davon. */
    const trap = (x: number, y: number) => {
      if (!this.splash(x, y, me.range, me.chili).some((s) => s.x === there.x && s.y === there.y)) return false;
      const next = this.danger({ x: middle(x, OX), y: middle(y, OY), timer: FUSE, range: me.range, owner: player, roll: null, chili: me.chili });
      return this.path(dirs, there, CELL / this.pace(foe), next, (cx, cy) => next[key(cx, cy)] === Infinity) === null;
    };
    if (canLay && !foe.out && Math.abs(from.x - there.x) + Math.abs(from.y - there.y) < 9 && rnd() < level.trap) {
      if (trap(from.x, from.y) && escape(from.x, from.y)) return { go: [0, 0], fire: true };
      const ambush = this.path(dirs, from, pace, danger, (x, y, n) => n > 0 && n < 6 && safe(x, y) && trap(x, y) && escape(x, y));
      if (ambush) return { go: ambush.go, fire: false };
    }
    const here = worth(from.x, from.y);
    if (canLay && here > 0 && (here < 3 || rnd() < level.attack) && escape(from.x, from.y)) return { go: [0, 0], fire: true };
    // Bald kommen die Bleche: Felder weiter innen aufsuchen.
    if (this.time > RUSH - 500 && trayTime(ORDER[key(from.x, from.y)]!) - this.time < 700) {
      const inner = this.path(dirs, from, pace, danger, (x, y) => safe(x, y) && ORDER[key(x, y)]! > ORDER[key(from.x, from.y)]! + 3);
      if (inner) return { go: inner.go, fire: false };
    }
    const loot = this.path(dirs, from, pace, danger, (x, y, n) => n > 0 && n < 9 && this.items[key(x, y)] !== null && safe(x, y));
    if (loot) return { go: loot.go, fire: false };
    if (canLay) {
      const spot = this.path(dirs, from, pace, danger, (x, y, n) => n > 0 && safe(x, y) && worth(x, y) > 0);
      if (spot) return { go: spot.go, fire: false };
    }
    const hunt = this.path(dirs, from, pace, danger, (x, y, n) => n > 0 && safe(x, y) && Math.abs(x - there.x) + Math.abs(y - there.y) < 3);
    if (hunt && rnd() < level.attack) return { go: hunt.go, fire: false };
    const stroll = DIRS.filter((d) => {
      const to = { x: from.x + d[0], y: from.y + d[1] };
      const end = this.free(to.x, to.y) ? (this.exit(to.x, to.y) ?? to) : null;
      return end && safe(to.x, to.y) && safe(end.x, end.y);
    });
    return { go: stroll.length && rnd() < 0.5 ? stroll[Math.floor(rnd() * stroll.length)]! : [0, 0], fire: false };
  }

  /** Der Sieger jubelt neben der Krapfenpyramide, der Verlierer steckt voller Marmelade. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    for (let y = 0; y < 180; y += 20) for (let x = 0; x < W; x += 20) rect(g, (x + y) % 40 ? "#a9dcd6" : "#bfe8e2", x, y, 20, 20);
    rect(g, "#7a4a2a", 0, 180, W, H);
    rect(g, "#a9764c", 0, 180, W, 4);
    // Backofen mit Glut
    rect(g, "#5b4a50", 12, 92, 78, 88);
    rect(g, "#2a1420", 22, 112, 58, 40);
    for (let i = 0; i < 7; i++) rect(g, i % 2 ? "#ff7a52" : "#ffc24b", 25 + i * 8, 150 - Math.abs(Math.sin(time / 9 + i)) * 18, 6, 2 + Math.abs(Math.sin(time / 9 + i)) * 18);
    for (const x of [24, 40, 56, 72]) rect(g, "#ffe27a", x, 99, 6, 5);
    // Die Pyramide wächst Krapfen um Krapfen.
    let n = 0;
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 5 - row; k++, n++) {
        const fall = Math.min(1, Math.max(0, (time - 20 - n * 9) / 16));
        if (fall > 0) big(g, KRAPFEN, 218 + row * 10 + k * 20, 180 - row * 15 - (1 - fall) * 160, 1.5);
      }
    const loser = 1 - winner;
    const lx = 44;
    big(g, BAKERS[loser]![0]!, lx, 226, 2);
    for (const [x, y, s] of [[-12, 196, 9], [3, 204, 12], [-5, 212, 8], [9, 190, 7]] as const) {
      rect(g, "#b3123f", lx + x, y, s, s);
      rect(g, "#e8476a", lx + x + 2, y + 2, 3, 2);
      rect(g, "#b3123f", lx + x + s / 2, y + s, 2, (time / 12 + x + 12) % 10);
    }
    const jump = hop(time, 18);
    rect(g, "#5f381f", W / 2 - 30 + jump, 222, 60 - jump * 2, 5);
    big(g, BAKERS[winner]![jump > 6 ? 1 : 0]!, W / 2, 226 - jump, 1 + 4 * grow(time));
  }

  /** Wände, Boden, Öfen, Säcke und Extras. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { look } = ROOMS[this.room]!;
    const { floor, shadow, wall, tile: brick } = LOOKS[look];
    rect(g, wall, 0, 0, W, H);
    for (let x = 0; x < W; x += 20) for (const y of [0, H - 10]) rect(g, look === "kirmes" && x % 40 ? wall : brick, x + 1, y + 1, 18, 7);
    for (let y = 10; y < H - 10; y += 20) for (const x of [0, W - 10]) rect(g, look === "kirmes" && y % 40 === 10 ? wall : brick, x + 1, y + 1, 7, 18);
    rect(g, "#2a1420", OX - 1, OY - 1, COLS * CELL + 2, 1);
    // Lichterkette auf der Wand
    if (look === "advent" || look === "kirmes") for (let i = 0; i < 24; i++) rect(g, ["#ffe27a", "#ff7a52", "#7fd4ea"][i % 3]!, 6 + i * 13, 4 + (i % 2), 3, 3);
    this.tiles.forEach((tile, at) => {
      const x = at % COLS;
      const y = Math.floor(at / COLS);
      const px = OX + x * CELL;
      const py = OY + y * CELL;
      rect(g, floor[(x + y) % 2]!, px, py, CELL, CELL);
      this.paintFloor(g, this.floor[at]!, px, py);
      // Mehlstaub und Krümel
      if (!this.floor[at]) for (let i = 0; i < 3; i++) if ((at * 7 + i * 5) % 4 === 0) rect(g, i % 2 ? shadow : "#fffdf0", px + ((at * 11 + i * 7) % 17), py + ((at * 5 + i * 9) % 17), 2, 1);
      if (tile === "" && ["ofen", "sack", "kessel"].includes(this.tiles[at - COLS] ?? "ofen")) rect(g, shadow, px, py, CELL, 4);
      if (tile === "ofen") this.paintOven(g, px, py);
      else if (tile === "blech") {
        rect(g, "#8a8794", px, py, CELL, CELL);
        rect(g, "#b4b1bd", px + 1, py + 1, CELL - 2, CELL - 4);
        rect(g, "#6b6474", px + 3, py + 4, CELL - 6, CELL - 9);
        rect(g, "#e4e2ea", px + 1, py + 1, CELL - 2, 1);
      } else if (tile === "kessel") {
        rect(g, shadow, px + 1, py + 16, 19, 4);
        rect(g, "#8a4a22", px + 2, py + 4, 16, 13);
        rect(g, "#c9803a", px + 3, py + 4, 5, 12);
        rect(g, "#e8b06a", px + 4, py + 5, 1, 9);
        rect(g, "#5a2c14", px + 4, py + 17, 12, 2);
        for (const hx of [0, 18]) rect(g, "#5a2c14", px + hx, py + 7, 2, 5);
        rect(g, "#e8b06a", px + 1, py + 2, 18, 3);
      } else if (tile === "sack") this.paintBox(g, px, py, at);
      else if (this.items[at] && !this.jam[at]) {
        rect(g, shadow, px + 3, py + 17, 16, 2);
        rect(g, "#5a3015", px + 2, py + 2, 16, 16);
        rect(g, "#fffdf0", px + 3, py + 3, 14, 14);
        ICONS[this.items[at]!].draw(g, px + 10, py + 10);
      }
    });
  }

  private paintFloor(g: CanvasRenderingContext2D, sign: string, px: number, py: number): void {
    if (sign === "g") {
      rect(g, "#f7fbff", px, py, CELL, CELL);
      rect(g, "#dff0fa", px + 1, py + 1, CELL - 2, CELL - 2);
      for (let i = 0; i < 6; i++) rect(g, "#ffffff", px + 4 + i, py + 11 - i, 2, 1);
      for (const [x, y, c] of [[14, 5, "#ff9ab0"], [5, 15, "#9ad6a8"], [13, 14, "#ffd86a"]] as const) rect(g, c, px + x, py + y, 2, 1);
    } else if (sign === "L") {
      rect(g, "#5a3015", px + 1, py + 1, 18, 18);
      rect(g, "#c9963c", px + 2, py + 2, 16, 16);
      rect(g, "#2a2433", px + 4, py + 4, 12, 12);
      for (const y of [7, 10, 13]) rect(g, "#5d5568", px + 4, py + y, 12, 1);
    } else if (sign) {
      const flat = BELTS[sign]![0] !== 0;
      rect(g, "#5d5568", px, py, CELL, CELL);
      if (flat) for (const y of [0, 17]) rect(g, "#a8a4b4", px, py + y, CELL, 3);
      else for (const x of [0, 17]) rect(g, "#a8a4b4", px + x, py, 3, CELL);
    }
  }

  private paintOven(g: CanvasRenderingContext2D, px: number, py: number): void {
    const { oven, panel } = LOOKS[ROOMS[this.room]!.look];
    rect(g, oven, px, py, CELL, CELL);
    rect(g, panel, px + 1, py + 1, CELL - 2, 6);
    rect(g, "#ffffff", px + 1, py + 1, CELL - 2, 1);
    for (const dx of [3, 8, 13]) rect(g, "#d9d2c2", px + dx, py + 3, 3, 2);
    rect(g, "#1c1420", px + 3, py + 9, 14, 8);
    rect(g, "#d9d2c2", px + 5, py + 8, 10, 1);
    rect(g, "#1c1420", px, py + CELL - 1, CELL, 1);
  }

  /** Mehlsack, Holzkiste oder Geschenk, je nach Backstube. */
  private paintBox(g: CanvasRenderingContext2D, px: number, py: number, at: number): void {
    const { box, shadow } = LOOKS[ROOMS[this.room]!.look];
    rect(g, shadow, px + 3, py + 16, 16, 3);
    if (box === "sack") return SACK.draw(g, px + 10, py + 10, { flip: at % 2 === 1 });
    if (box === "kiste") {
      rect(g, "#6e4220", px + 2, py + 3, 16, 15);
      for (let i = 0; i < 3; i++) rect(g, i % 2 ? "#b87a42" : "#c98a4c", px + 3, py + 4 + i * 5, 14, 4);
      for (const x of [3, 14]) rect(g, "#8a5a2c", px + x, py + 3, 3, 15);
      rect(g, "#e0a868", px + 2, py + 3, 16, 1);
      return;
    }
    const [paper, dark, ribbon] = ([["#d4301c", "#8f1a0d", "#ffe27a"], ["#2f8f5a", "#1f5f3a", "#fffdf0"], ["#5e97ff", "#2350b8", "#fffdf0"], ["#e8a0c0", "#b0608a", "#d4301c"]] as const)[at % 4]!;
    rect(g, dark, px + 3, py + 5, 14, 13);
    rect(g, paper, px + 3, py + 5, 14, 10);
    rect(g, ribbon, px + 9, py + 4, 2, 14);
    rect(g, ribbon, px + 3, py + 9, 14, 2);
    for (const x of [6, 11]) rect(g, ribbon, px + x, py + 2, 3, 3);
  }

  /** Was sich in jedem Bild bewegt: Glut, Laufbänder, Kessel. */
  private drawMoving(g: CanvasRenderingContext2D): void {
    this.tiles.forEach((tile, at) => {
      const px = OX + (at % COLS) * CELL;
      const py = OY + Math.floor(at / COLS) * CELL;
      if (tile === "ofen") {
        const glow = (this.tick >> 3) + at * 3;
        rect(g, glow % 4 < 2 ? "#ff7a52" : "#e0562c", px + 5, py + 13, 10, 3);
        rect(g, "#ffc24b", px + 6 + (glow % 5), py + 12, 3, 2);
      } else if (tile === "kessel") {
        const left = KETTLE - (this.time % KETTLE);
        const hot = left < SIMMER;
        rect(g, hot && this.tick % 8 < 4 ? "#ff5a7a" : "#b3123f", px + 2, py + 3, 16, 2 + (hot ? 1 : 0));
        for (let i = 0; i < (hot ? 5 : 2); i++) rect(g, "#e8476a", px + 4 + ((i * 5 + (this.tick >> 3) * 3) % 12), py + 1 - (hot ? (this.tick + i * 3) % 6 : 0), 3, 3);
      } else if (tile === "" && BELTS[this.floor[at]!]) {
        const [dx, dy] = BELTS[this.floor[at]!]!;
        const shift = (this.tick * BELT) % 10;
        for (const n of [0, 1]) {
          const along = n * 10 + shift;
          const p = dx + dy > 0 ? along : CELL - 2 - along;
          // Pfeilspitze, die mit dem Band wandert
          for (const [back, side] of [[0, 9], [2, 7], [2, 11], [4, 5], [4, 13]] as const) rect(g, "#ffd23c", px + (dx ? clampIn(p - back * dx) : side), py + (dx ? side : clampIn(p - back * dy)), 2, 2);
        }
      } else if (tile === "" && this.floor[at] === "L" && this.tick % 40 < 20) rect(g, "#ffe27a", px + 8, py + 2, 4, 2);
    });
  }

  draw(g: CanvasRenderingContext2D): void {
    const { shadow, look } = { ...LOOKS[ROOMS[this.room]!.look], look: ROOMS[this.room]!.look };
    this.backdrop.draw(g, `${this.room} ${this.tiles.join()} ${this.items.join()} ${this.jam.map((n) => (n ? 1 : 0)).join("")}`, (b) => this.paintBackdrop(b));
    this.drawMoving(g);
    this.jam.forEach((n, at) => {
      if (!n) return;
      const px = OX + (at % COLS) * CELL;
      const py = OY + Math.floor(at / COLS) * CELL;
      const pad = n < 8 ? 5 - n / 2 : 0;
      const wet = (dx: number, dy: number) => (inside((at % COLS) + dx, Math.floor(at / COLS) + dy) ? this.jam[at + dx + dy * COLS]! > 0 : false);
      const left = wet(-1, 0) ? 0 : 2;
      const top = wet(0, -1) ? 0 : 2;
      rect(g, "#b3123f", px + left + pad, py + top + pad, CELL - left - (wet(1, 0) ? 0 : 2) - pad * 2, CELL - top - (wet(0, 1) ? 0 : 2) - pad * 2);
      rect(g, "#e8476a", px + 5 + pad, py + 5 + pad, 10 - pad * 2, 10 - pad * 2);
      rect(g, "#ffb3c2", px + 6 + ((at * 7) % 6), py + 6 + ((at * 5) % 6), 2, 2);
    });
    if (this.time > KETTLE - SIMMER && KETTLE - (this.time % KETTLE) < SIMMER && this.tick % 12 < 6) for (const at of this.spills()) rect(g, "#e8476a", OX + (at % COLS) * CELL + 8, OY + Math.floor(at / COLS) * CELL + 8, 4, 4);
    for (const k of this.krapfen) {
      const puff = Math.sin(this.tick / (k.timer < 50 ? 3 : 8));
      rect(g, shadow, k.x - 7, k.y + 6, 15, 3);
      big(g, KRAPFEN, k.x, k.y + 8 + puff, 1.1 + puff * 0.12);
      if (k.timer < 50 && this.tick % 8 < 4) rect(g, "#b3123f", k.x - 3, k.y - 2, 6, 4);
      if (k.chili) for (const [dx, dy] of [[-4, -3], [3, -4], [0, 1]] as const) rect(g, "#d4301c", k.x + dx, k.y + dy, 2, 2);
    }
    // Wohin das nächste Blech kommt
    const next = SPIRAL[this.trays];
    if (next && this.time > trayTime(this.trays) - 60 && this.tick % 10 < 5) for (const s of next) rect(g, "#ff3b1f", OX + s.x * CELL + 7, OY + s.y * CELL + 7, 6, 6);
    for (const i of ([0, 1] as const).toSorted((a, b) => this.bakers[a].y - this.bakers[b].y)) {
      const b = this.bakers[i];
      if (b.out) continue;
      rect(g, shadow, b.x - 6, b.y + 7, 13, 3);
      if (b.safe > 0 && b.safe % 8 < 3) continue;
      (b.dir[1] < 0 ? BACKS : BAKERS)[i]![Math.floor(b.step / 7) % 2]!.draw(g, b.x, b.y - 2, { flip: Math.floor(b.step / 14) % 2 === 1 });
      if (b.apron) for (const x of [-4, -1, 2]) rect(g, "#5e97ff", b.x + x, b.y + 3, 2, 5);
      if (b.slow > 0) for (const [x, y] of [[-7, 6], [-2, 8], [4, 6]] as const) {
        rect(g, "#ffffff", b.x + x, b.y + y - (this.tick % 20 < 10 ? 1 : 0), 5, 4);
        rect(g, "#c9d7e2", b.x + x, b.y + y + 3, 5, 1);
      }
    }
    this.fx.draw(g);
    if (look === "advent") for (let n = 0; n < 24; n++) rect(g, "#ffffff", (n * 57 + Math.sin(this.tick / 40 + n) * 9) % W, (n * 41 + this.tick * (0.3 + (n % 3) * 0.15)) % H, 2, 2);
  }
}
