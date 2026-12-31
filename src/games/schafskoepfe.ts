import { t } from "../i18n";
import { angleTo, clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

/** Berufe; ihre Plätze im Rad bleiben in jedem Level gleich. */
export const JOBS = ["klettern", "bruecke", "hacke", "schaufel", "stopp", "schirm"] as const;
export type Job = (typeof JOBS)[number];
/** Neben den Berufen: Hund hetzt die Herde, Glocke macht Feierabend. */
type Slot = Job | "hund" | "glocke";
const SLOTS: Record<Slot, number> = { klettern: -Math.PI / 2, bruecke: -Math.PI / 4, hacke: 0, glocke: Math.PI / 4, schaufel: Math.PI / 2, hund: (Math.PI * 3) / 4, stopp: Math.PI, schirm: (-Math.PI * 3) / 4 };

/** Schritte der Herde je Bild nach Schwierigkeit; das Verhalten der Schafe selbst bleibt immer gleich. */
const PACE = [0.85, 1, 1.12] as const;
const ROUND_PACE = 0.14;
/** Anteil der höchstens rettbaren Schafe, der verlangt wird, übrige Berufe je Sorte und Zeitvorrat, nach Stufe plus Runde. */
const QUOTA = [0.5, 0.65, 0.8, 0.9] as const;
const SPARE = [3, 2, 1, 0] as const;
const TIME = [1.4, 1.2, 1.05, 1] as const;
export const ROUNDS = 3;
const LIVES = 3;
const MAX_LIVES = 5;

const INTRO = 130;
const TALLY = 170;
const SPAWN = 70;
/** Tiefer als das fällt kein Schaf ohne Schirm oder Heu. */
export const SAFE_FALL = 60;
const STEP_UP = 5;
const STEP_DOWN = 4;
const DIG_EVERY = 6;
const HACK_EVERY = 4;
const PLANK_EVERY = 14;
const PLANKS = 12;
/** Nach der letzten Planke zuckt das Schaf so lange mit den Schultern; dann geht es weiter. */
const SHRUG = 45;
const CHEW = 170;
/** Kürzer gedrückt vergibt den Beruf, länger öffnet das Rad. */
export const TAP = 12;
const WHEEL_PACE = 0.12;
const RUSH = 6;
/** So lange muss die Glocke gewählt bleiben, damit niemand aus Versehen aufgibt. */
const BELL_HOLD = 36;
/** So kurz angetippt springt die Hand zum nächsten Schaf in dieser Richtung. */
const FLICK = 11;
const GRAB = 28;

const AIR = 0;
const EARTH = 1;
const ROCK = 2;
const PLANK = 3;

type Point = readonly [number, number];
/** huegel: vom Linienzug bis zum Bildrand; insel: schwebend mit runder Unterseite; block: Rechteck x, y, w, h. */
type Shape =
  | { huegel: readonly Point[] }
  | { insel: readonly Point[]; dick: number }
  | { block: readonly [number, number, number, number]; fels?: boolean };

/** Ein Schaf, das bei x in Richtung d vorbeikommt, bekommt den Beruf. */
export interface PlanStep {
  job: Job;
  x: number;
  y: number;
  d: 1 | -1;
  /** Nur ein Schaf, das gerade so beschäftigt ist: Buddler nach Tiefe, Brückenbauer nach Weg. */
  bei?: State;
  /** Ein Schaf mit Schirm oder Kletterseil, das sonst seiner Wege geht. */
  selbst?: boolean;
}

export interface Level {
  name: readonly [string, string];
  theme: ThemeName;
  total: number;
  /** So viele kann man retten, der Plan beweist es. */
  best: number;
  /** Zeit in Sekunden bei Tempo 1. */
  time: number;
  gate: readonly [number, number, 1 | -1];
  barn: Point;
  land: readonly Shape[];
  ponds?: readonly (readonly [number, number, number])[];
  /** Wölfe mit ihrem Hunger. */
  wolves?: readonly (readonly [number, number, number])[];
  /** Elektrozäune gehen aus, wenn ein Schaf auf den Schalter tritt. */
  fences?: readonly Point[];
  lever?: Point;
  hay?: readonly Point[];
  tramps?: readonly Point[];
  /** Werkzeugkiste mit einem Beruf. */
  box?: readonly [number, number, Job, number];
  clover?: Point;
  plan: readonly PlanStep[];
}

export const LEVELS: readonly Level[] = [
  {
    name: ["Almglück", "Alpine bliss"], theme: "alm", total: 10, best: 10, time: 50, gate: [50, 62, 1], barn: [272, 154],
    land: [{ insel: [[0, 92], [90, 96], [200, 90], [320, 94]], dick: 22 }, { huegel: [[0, 152], [100, 148], [220, 146], [320, 150]] }],
    clover: [30, 148],
    plan: [{ job: "schaufel", x: 170, y: 92, d: 1 }],
  },
  {
    name: ["Laubgraben", "Leafy gap"], theme: "herbst", total: 10, best: 10, time: 50, gate: [40, 90, 1], barn: [280, 126],
    land: [{ huegel: [[0, 126], [60, 132], [148, 130]] }, { huegel: [[178, 130], [250, 134], [320, 124]] }],
    ponds: [[148, 206, 30]], clover: [162, 118],
    plan: [{ job: "bruecke", x: 144, y: 130, d: 1 }],
  },
  {
    name: ["Steinbruch", "The quarry"], theme: "steinbruch", total: 12, best: 12, time: 65, gate: [40, 120, 1], barn: [288, 176],
    land: [{ huegel: [[0, 172], [90, 176], [320, 176]] }, { block: [104, 96, 28, 82] }, { block: [204, 84, 26, 94] }, { block: [200, 165, 34, 14], fels: true }],
    clover: [10, 168],
    plan: [{ job: "hacke", x: 70, y: 175, d: 1 }, { job: "hacke", x: 148, y: 176, d: 1 }, { job: "bruecke", x: 163, y: 176, d: 1 }],
  },
  {
    name: ["Klippenrand", "Cliff edge"], theme: "strand", total: 12, best: 11, time: 60, gate: [165, 58, 1], barn: [24, 96],
    land: [{ insel: [[92, 96], [170, 92], [250, 94]], dick: 34 }, { insel: [[0, 96], [64, 98]], dick: 40 }],
    ponds: [[0, 200, 320]], clover: [110, 90],
    plan: [{ job: "stopp", x: 236, y: 94, d: 1 }, { job: "bruecke", x: 96, y: 96, d: -1 }],
  },
  {
    name: ["Schirmherrschaft", "Under my umbrella"], theme: "wind", total: 12, best: 10, time: 60, gate: [140, 46, 1], barn: [15, 122],
    land: [{ insel: [[66, 84], [150, 80], [230, 84]], dick: 20 }, { insel: [[0, 122], [82, 120]], dick: 26 }, { huegel: [[205, 204], [320, 200]] }],
    fences: [[42, 120]], lever: [280, 196], clover: [306, 196],
    plan: [{ job: "schirm", x: 180, y: 82, d: 1 }, { job: "stopp", x: 214, y: 83, d: 1 }],
  },
  {
    name: ["Kraxelkurs", "Climbing class"], theme: "schnee", total: 12, best: 12, time: 60, gate: [150, 130, 1], barn: [18, 180],
    land: [{ huegel: [[0, 180], [150, 182], [320, 180]] }, { block: [244, 140, 76, 60], fels: true }, { block: [88, 120, 24, 64] }],
    fences: [[58, 180]], lever: [284, 136], clover: [264, 136],
    plan: [{ job: "klettern", x: 200, y: 181, d: 1 }, { job: "hacke", x: 200, y: 181, d: -1 }],
  },
  {
    name: ["Wolf im Weg", "Wolf in the way"], theme: "wald", total: 12, best: 12, time: 60, gate: [36, 70, 1], barn: [288, 150],
    land: [{ huegel: [[0, 104], [60, 108], [226, 108]] }, { huegel: [[226, 152], [320, 150]] }, { block: [0, 150, 226, 12], fels: true }],
    wolves: [[164, 104, 9], [192, 104, 9]], clover: [212, 104],
    plan: [{ job: "schaufel", x: 110, y: 108, d: 1 }, { job: "hacke", x: 110, y: 134, d: 1, bei: "schaufel" }],
  },
  {
    name: ["Käsekästchen", "Say cheese"], theme: "kaese", total: 12, best: 12, time: 75, gate: [170, 74, 1], barn: [15, 120],
    land: [{ insel: [[96, 120], [320, 118]], dick: 40 }, { insel: [[0, 120], [66, 120]], dick: 46 }, { block: [34, 70, 20, 52] }],
    ponds: [[0, 210, 320]], box: [292, 114, "bruecke", 1], clover: [306, 114],
    plan: [{ job: "hacke", x: 130, y: 120, d: -1 }, { job: "bruecke", x: 100, y: 120, d: -1 }],
  },
  {
    name: ["Heuhüpfer", "Hay fever"], theme: "eis", total: 14, best: 14, time: 65, gate: [40, 40, 1], barn: [296, 176],
    land: [{ insel: [[0, 72], [160, 68], [320, 72]], dick: 20 }, { huegel: [[0, 190], [320, 190]] }, { block: [164, 172, 10, 20], fels: true }, { huegel: [[260, 176], [320, 176]] }],
    ponds: [[50, 190, 110]], hay: [[202, 188]], clover: [240, 186],
    plan: [{ job: "schaufel", x: 202, y: 69, d: 1 }, { job: "bruecke", x: 226, y: 190, d: 1 }],
  },
  {
    name: ["Baustelle", "Building site"], theme: "baustelle", total: 14, best: 14, time: 65, gate: [30, 140, 1], barn: [294, 146],
    land: [{ huegel: [[0, 190], [126, 190]] }, { block: [126, 164, 10, 76], fels: true }, { block: [156, 146, 70, 12] }, { block: [184, 100, 16, 48] }, { block: [256, 146, 64, 14] }, { block: [270, 160, 8, 80], fels: true }, { block: [170, 158, 8, 82], fels: true }],
    tramps: [[106, 188]], clover: [130, 116],
    plan: [{ job: "hacke", x: 172, y: 146, d: 1 }, { job: "bruecke", x: 222, y: 146, d: 1 }],
  },
  {
    name: ["Nachtschicht", "Night shift"], theme: "moor", total: 14, best: 12, time: 70, gate: [30, 50, 1], barn: [292, 154],
    land: [{ insel: [[0, 90], [130, 90]], dick: 26 }, { insel: [[160, 88], [262, 90]], dick: 20 }, { huegel: [[142, 146], [230, 144], [320, 150]] }],
    ponds: [[0, 200, 142]], wolves: [[242, 84, 9], [160, 140, 9]], clover: [216, 82],
    plan: [{ job: "bruecke", x: 126, y: 90, d: 1 }, { job: "schaufel", x: 200, y: 89, d: 1 }, { job: "stopp", x: 184, y: 145, d: -1 }],
  },
  {
    name: ["Tiefbau", "Deep down"], theme: "hoehle", total: 14, best: 14, time: 100, gate: [60, 28, 1], barn: [290, 206],
    land: [
      { block: [0, 62, 240, 12], fels: true }, { block: [240, 62, 34, 12] }, { block: [274, 62, 46, 12], fels: true },
      { block: [0, 110, 42, 12], fels: true }, { block: [42, 110, 34, 12] }, { block: [76, 110, 244, 12], fels: true },
      { block: [0, 158, 196, 12], fels: true }, { block: [196, 158, 34, 12] }, { block: [230, 158, 90, 12], fels: true },
      { huegel: [[0, 208], [160, 206], [320, 206]] }, { block: [240, 170, 18, 40] },
    ],
    clover: [150, 104],
    plan: [{ job: "schaufel", x: 256, y: 62, d: 1 }, { job: "schaufel", x: 60, y: 110, d: -1 }, { job: "schaufel", x: 212, y: 158, d: 1 }, { job: "hacke", x: 222, y: 206, d: 1 }],
  },
  {
    name: ["Heißer Huf", "Hot hooves"], theme: "vulkan", total: 14, best: 14, time: 70, gate: [30, 66, 1], barn: [294, 152],
    land: [{ huegel: [[0, 100], [110, 100]] }, { huegel: [[172, 150], [320, 152]] }, { insel: [[172, 100], [256, 100]], dick: 18 }, { block: [172, 116, 10, 36], fels: true }, { block: [250, 60, 70, 60], fels: true }],
    ponds: [[110, 180, 62]], fences: [[262, 152]], lever: [272, 56], clover: [300, 56],
    plan: [{ job: "bruecke", x: 106, y: 100, d: 1 }, { job: "bruecke", x: 126, y: 93, d: 1, bei: "bruecke" }, { job: "klettern", x: 200, y: 100, d: 1 }, { job: "schaufel", x: 216, y: 100, d: 1 }],
  },
  {
    name: ["Mondschafe", "Moon sheep"], theme: "mond", total: 16, best: 14, time: 85, gate: [36, 38, 1], barn: [296, 184],
    land: [{ insel: [[0, 70], [120, 70]], dick: 20 }, { insel: [[0, 120], [150, 120]], dick: 24 }, { insel: [[180, 132], [250, 132]], dick: 18 }, { huegel: [[98, 190], [180, 188], [320, 188]] }, { block: [98, 172, 8, 24], fels: true }, { block: [226, 154, 16, 40] }],
    wolves: [[236, 128, 9]], fences: [[262, 184]], lever: [156, 184], clover: [20, 116],
    plan: [{ job: "schirm", x: 84, y: 70, d: 1 }, { job: "stopp", x: 106, y: 70, d: 1 }, { job: "schaufel", x: 50, y: 70, d: -1 }, { job: "hacke", x: 190, y: 188, d: 1, selbst: true }, { job: "bruecke", x: 146, y: 120, d: 1 }, { job: "schaufel", x: 206, y: 132, d: 1 }],
  },
];

type State = "laufen" | "fallen" | "schweben" | "huepfen" | "schultern" | Exclude<Job, "schirm">;
export interface Sheep {
  id: number;
  owner: PlayerIndex;
  x: number;
  /** Boden unter den Füßen. */
  y: number;
  dir: 1 | -1;
  state: State;
  /** Zählt die Schritte im jetzigen Zustand. */
  n: number;
  fallen: number;
  /** Bleibt ein Leben lang. */
  schirm: boolean;
  klettern: boolean;
  /** Hackt sich durch die nächste Wand. */
  hacke: boolean;
  planks: number;
  waits: boolean;
}
interface Wolf { x: number; y: number; hunger: number; chew: number }
/** Hand eines Hirten. */
interface Shepherd {
  x: number;
  y: number;
  /** Eingerastet bei diesem Schaf. */
  target: Sheep | null;
  job: Job;
  /** Schritte, die Feuer schon gehalten wird; 0 = losgelassen. */
  hold: number;
  fired: boolean;
  wheel: boolean;
  pick: Slot | null;
  pickAge: number;
  next: Slot | null;
  nextAge: number;
  /** Schritte, die der Stick schon ausgelenkt ist, und woher es losging. */
  push: number;
  from: Sheep | null;
  dx: number;
  dy: number;
}

type ThemeName = "alm" | "herbst" | "steinbruch" | "strand" | "wind" | "schnee" | "wald" | "kaese" | "eis" | "baustelle" | "moor" | "hoehle" | "vulkan" | "mond";
interface Theme {
  /** Himmel von oben nach unten. */
  sky: readonly string[];
  /** Ferne: hintere und vordere Farbe, Form. */
  far: readonly [string, string];
  shape: "berge" | "huegel" | "wellen" | "tannen" | "kraene" | "zapfen" | "krater" | "loecher";
  /** Erde: Fläche, Schatten, Licht. */
  earth: readonly [string, string, string];
  /** Bewuchs: oben hell, darunter dunkel. */
  top: readonly [string, string];
  tex: "erde" | "schichten" | "loecher" | "ziegel" | "kristalle";
  rock: readonly [string, string, string];
  /** Kleiner Schmuck am Boden. */
  props: readonly [string, string];
  /** Sonne, Mond oder Erde am Himmel. */
  orb?: readonly [number, number, number, string];
  stars?: boolean;
  fall?: "blaetter" | "schnee" | "funken" | "gluehwuermchen";
  hot?: boolean;
}
const GREY = ["#8c93a6", "#565c72", "#c4cad8"] as const;
const THEMES: Record<ThemeName, Theme> = {
  alm: { sky: ["#6ab8e8", "#7ec4ec", "#94d0f0", "#acdcf2", "#c6e8f0", "#def2ea"], far: ["#9ab8d8", "#7ab87a"], shape: "berge", earth: ["#a8703c", "#7c4c26", "#c89058"], top: ["#8ad84a", "#4a9a34"], tex: "erde", rock: GREY, props: ["#ff7aa0", "#ffe27a"], orb: [276, 44, 14, "#fff3a8"] },
  herbst: { sky: ["#c88a9a", "#dc9c90", "#ecb08a", "#f8c488", "#fcd694", "#fde6ae"], far: ["#c88060", "#a85a3c"], shape: "huegel", earth: ["#8a5638", "#643a26", "#ac7450"], top: ["#e8a03a", "#b4642a"], tex: "erde", rock: GREY, props: ["#e2371f", "#fff0d8"], orb: [70, 66, 18, "#fff0b8"], fall: "blaetter" },
  steinbruch: { sky: ["#8ab0c8", "#9cbccc", "#b0c8d0", "#c4d4d2", "#d8e0d2", "#eae8d0"], far: ["#b0a898", "#988c7c"], shape: "berge", earth: ["#c49a68", "#987048", "#e0bc88"], top: ["#ecd4a0", "#b48c5c"], tex: "schichten", rock: ["#6c7488", "#444a5e", "#a4acbe"], props: ["#7a9a4a", "#b8c070"] },
  strand: { sky: ["#38a8d8", "#54b8de", "#74c8e2", "#98d8e6", "#bce6e8", "#dcf2e6"], far: ["#7accd8", "#58b4c8"], shape: "wellen", earth: ["#e0b870", "#b88a48", "#f4d898"], top: ["#fff0c0", "#e8cc88"], tex: "schichten", rock: GREY, props: ["#ff8a6a", "#ffffff"], orb: [48, 42, 16, "#fff8c8"] },
  wind: { sky: ["#5a78b8", "#6c8cc4", "#84a2d0", "#9eb8da", "#b8cce2", "#d0dee8"], far: ["#8ca8cc", "#6a8cb4"], shape: "huegel", earth: ["#8a7a90", "#64566c", "#b0a0b4"], top: ["#7ad0a0", "#3f9074"], tex: "erde", rock: GREY, props: ["#e8a0e0", "#ffffff"] },
  schnee: { sky: ["#4a6ca4", "#5e80b2", "#7898c0", "#94b0ce", "#b2c8dc", "#d0deea"], far: ["#a8bcd8", "#7e9cc0"], shape: "berge", earth: ["#8a7468", "#64524a", "#ac9488"], top: ["#ffffff", "#c4d8ec"], tex: "erde", rock: ["#7484a4", "#4c5a7a", "#b0c0d8"], props: ["#3f7a5a", "#e2371f"], fall: "schnee" },
  wald: { sky: ["#2c5a5c", "#3a6e66", "#4c8470", "#649a7a", "#82b086", "#a4c494"], far: ["#3a6e5c", "#28544a"], shape: "tannen", earth: ["#7c5434", "#583822", "#9c7048"], top: ["#5cac3c", "#2f7030"], tex: "erde", rock: ["#74806c", "#4a5446", "#a4b098"], props: ["#e2371f", "#ffffff"] },
  kaese: { sky: ["#8a6ac0", "#a07cc8", "#b892d0", "#d0aad8", "#e4c2de", "#f4dae2"], far: ["#c49ad0", "#a87cc0"], shape: "loecher", earth: ["#ffc83c", "#d8942a", "#ffe07a"], top: ["#fff0a0", "#f0ac30"], tex: "loecher", rock: ["#c43c4c", "#8c2438", "#f07a80"], props: ["#7ac04a", "#d8f0a0"] },
  eis: { sky: ["#1e2a5c", "#28386e", "#344a80", "#446094", "#5878a6", "#7294b8"], far: ["#3c5488", "#2e4274"], shape: "zapfen", earth: ["#74bcdc", "#4488b4", "#b0e4f4"], top: ["#f4fcff", "#a8dcf0"], tex: "kristalle", rock: ["#68709c", "#424a74", "#9ca6cc"], props: ["#ffffff", "#c8f0ff"], stars: true, fall: "schnee" },
  baustelle: { sky: ["#5a4a8c", "#885a90", "#b86e8c", "#e08880", "#f4a878", "#fcc880"], far: ["#8c5480", "#6c3e6c"], shape: "kraene", earth: ["#c8643c", "#8e3e28", "#e88a5a"], top: ["#e8b89a", "#a84e30"], tex: "ziegel", rock: ["#a4a098", "#6c6a68", "#d0ccc0"], props: ["#ff9a2a", "#ffffff"], orb: [220, 104, 20, "#ffe9a0"] },
  moor: { sky: ["#141c38", "#1a2744", "#223450", "#2c445a", "#385662", "#486a68"], far: ["#24404c", "#1a2e3c"], shape: "tannen", earth: ["#5a5a48", "#3c3e36", "#7c7c60"], top: ["#8aa850", "#4c6c3c"], tex: "erde", rock: ["#5c6478", "#3a4056", "#8c96ac"], props: ["#c8a0ff", "#f0e0ff"], orb: [258, 46, 15, "#f4ecc8"], stars: true, fall: "gluehwuermchen" },
  hoehle: { sky: ["#2c2040", "#34264a", "#3c2c54", "#44325c", "#4c3864", "#543e6a"], far: ["#4a3862", "#382a50"], shape: "zapfen", earth: ["#a4785c", "#745040", "#c89c78"], top: ["#d8b48c", "#8c6048"], tex: "erde", rock: ["#665c84", "#423a60", "#988cb8"], props: ["#5ce0d8", "#ff7ac8"] },
  vulkan: { sky: ["#2c1428", "#44182c", "#641e2e", "#8a2a2e", "#b43e2e", "#dc5c30"], far: ["#6a2030", "#481828"], shape: "berge", earth: ["#66484c", "#442e36", "#8a666a"], top: ["#a48884", "#745658"], tex: "schichten", rock: ["#4e4a5e", "#302e42", "#7c788e"], props: ["#ff9a3a", "#ffe27a"], fall: "funken", hot: true },
  mond: { sky: ["#0c0c20", "#10122a", "#161834", "#1c203e", "#242a4a", "#2c3456"], far: ["#3c4468", "#2c3254"], shape: "krater", earth: ["#a8a8b8", "#747488", "#d0d0dc"], top: ["#ececf4", "#b4b4c4"], tex: "loecher", rock: ["#4c70a4", "#30497c", "#84a8d4"], props: ["#ffe27a", "#ffffff"], stars: true },
};

// ---- Figuren ----

/** Dunkler Rand rundum, damit sich die kleinen Schafe überall abheben. */
function outlined(rows: readonly string[]): string[] {
  const w = Math.max(...rows.map((r) => r.length));
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  return Array.from({ length: rows.length + 2 }, (_, y) =>
    Array.from({ length: w + 2 }, (_, x) => {
      const own = at(x - 1, y - 1);
      if (own !== ".") return own;
      return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => at(x - 1 + dx!, y - 1 + dy!) !== ".") ? "o" : ".";
    }).join(""),
  );
}
const WOOL = (scarf: string) => ({ w: "#ffffff", g: "#cfd4e4", k: "#3a2c3c", e: "#ffffff", s: scarf, o: "#1e1628", y: "#ffd23c", p: "#f4a8a0" });
// Halstuch und Deckchen zeigen, wem ein Schaf gehört.
const BODY = ["...ww......", ".wsssww.kk.", "wwssswwkkek", "wwssswskkkk", "wwgwwwss...", ".gggggws..."];
const poses = (rows: readonly string[]) => TEAM.map((c) => new Sprite(outlined(rows), WOOL(c)));
const WALKS = [["..k...k....", "..k...k...."], [".k...k.....", ".k....k...."], ["...k.k.....", "...k..k...."]].map((legs) => poses([...BODY, ...legs]));
const HAPPY = poses(["...ww....", ".kwwwwk..", ".kkkkkk..", "..kekek..", "..kkkk...", ".wssssw..", "wwwwwwww.", "wwwwwwww.", ".gwwwwg..", "..k..k..."]);
const HALT = poses(["....yy....", "...ywwy...", "....yy....", "...wwww...", ".k.kekek..", ".kwkkkkk.k", "..wsssswk.", "..wwwwww..", "..gwwwwg..", "...k..k..."]);
const HANG = poses(["..k..k...", "..kwwk...", ".wkkekw..", ".wkkkkw..", ".wssssw..", ".wwwwww..", ".gwwwwg..", "..k..k..."]);
const WOLF_COLORS = { g: "#77708c", d: "#4c465e", l: "#a8a0b8", e: "#ffe27a", k: "#1e1628", w: "#ffffff", r: "#e2371f", o: "#1a1424" };
const WOLF = [
  new Sprite(outlined(["...........g.g...", "...........ggg...", "..........ggegg..", "d..gggggggggggggk", "dd.gggggggggwkww.", ".ddgggggggllkkk..", "..dggggggglllww..", "...gglllllgg.....", "...dg.dg.dg.dg...", "...dg.dg.dg.dg..."]), WOLF_COLORS),
  new Sprite(outlined(["...........g.g...", ".d.........ggg...", ".d........gglgg..", ".d.gggggggggggggk", ".ddggggggggggggg.", "..dgggggggllwww..", "..dggggggglll....", "...gglllllgg.....", "...dg.dg.dg.dg...", "...dg.dg.dg.dg..."]), WOLF_COLORS),
];
const ICON_COLORS = { w: "#ffffff", g: "#c4cad8", d: "#5c6278", b: "#b0703a", y: "#ffd23c", r: "#ff6a4a", o: "#8a4a20", c: "#7ad8ff", k: "#2a1e34", p: "#f08ad0" };
const ICONS: Record<Slot, Sprite> = {
  klettern: new Sprite(["....yy...", "...yyyy..", "..yyyyyy.", "....yy..d", "....yy..d", "....yy.dd", "....yy.d.", "......dd.", ".....dd.."], ICON_COLORS),
  bruecke: new Sprite([".......bb", ".......oo", ".....bb..", ".....oo..", "...bb....", "...oo....", ".bb......", ".oo......", "........."], ICON_COLORS),
  hacke: new Sprite(["..ggggg..", ".gg...gg.", "gg..b..gg", "g...b...g", "....b....", "....b....", "....b....", "....b....", "....b...."], ICON_COLORS),
  schaufel: new Sprite(["...bbb...", "....b....", "....b....", "....b....", "..ggggg..", "..gwggg..", "..gwggg..", "...ggg...", "....g...."], ICON_COLORS),
  stopp: new Sprite(["..rrrrr..", ".rrrrrrr.", "rrrrrrrrr", "rwwwwwwwr", "rwwwwwwwr", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr..", "........."], ICON_COLORS),
  schirm: new Sprite(["....w....", "..ppwpp..", ".pppwppp.", "pppwwwppp", "p...b...p", "....b....", "....b....", "..b.b....", "...bb...."], ICON_COLORS),
  hund: new Sprite(["bb.....bb", "bobbbbbob", "bobbbbbob", "bbkbbbkbb", ".bbbbbbb.", ".bbkkkbb.", "..bwkwb..", "...rrr...", "...rr...."], ICON_COLORS),
  glocke: new Sprite(["....y....", "...yyy...", "..ywyyy..", "..ywyyy..", "..ywyyy..", ".yyyyyyy.", "yyyyyyyyy", "...ooo...", "....o...."], ICON_COLORS),
};
const CLOVER = new Sprite(outlined(["..gg.gg..", ".glgglgg.", ".ggggggg.", "..gglgg..", ".ggggggg.", ".glgggg..", "..gg.gg..", "....d....", "...d....."]), { g: "#4cc03a", l: "#b8f08a", d: "#2f7a2a", o: "#14381a" });
const HERDER = TEAM.map((c) => new Sprite(["...hhhhh...", "...hhhhh...", ".hhhhhhhhh.", "...fkfkf...", "...fffff...", "..bbfffbb..", "..tbbbbbt..", ".tttbbbttt.", ".ttttbtttt.", ".f.ttttt.f.", "...ttttt...", "...ppppp...", "...pp.pp...", "...pp.pp...", "..kkk.kkk.."], { h: "#6b4a2a", f: "#f0b98a", k: "#2a1420", b: "#e8e0d0", t: c, p: "#4a4038" }));

/** Fester Zufall je Bildpunkt, damit Gelände überall gleich aussieht. */
function noise(x: number, y: number): number {
  let n = Math.imul(x * 374761 + y * 668265 + 1274126, 1103515245);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const heightAt = (points: readonly Point[], x: number) => {
  const k = clamp(points.findIndex((p) => p[0] >= x), 1, points.length - 1);
  const [ax, ay] = points[k - 1]!;
  const [bx, by] = points[k]!;
  return Math.round(ay + ((by - ay) * clamp(x - ax, 0, bx - ax)) / (bx - ax));
};

/** Baut das Gelände eines Levels Punkt für Punkt. */
export function buildLand(level: Level, mirrored = false): Uint8Array {
  const mask = new Uint8Array(W * H);
  const fill = (x: number, from: number, to: number, mat: number) => {
    for (let y = Math.max(0, from); y < Math.min(H, to); y++) mask[y * W + (mirrored ? W - 1 - x : x)] = mat;
  };
  const block = ([x, y, w, h]: readonly [number, number, number, number], mat: number) => {
    for (let k = x; k < x + w; k++) fill(k, y, y + h, mat);
  };
  for (const s of level.land) {
    if ("block" in s) block(s.block, s.fels ? ROCK : EARTH);
    else {
      const points = "huegel" in s ? s.huegel : s.insel;
      const a = points[0]![0];
      const b = points.at(-1)![0];
      for (let x = a; x < b; x++) {
        const top = heightAt(points, x);
        const round = "insel" in s ? Math.round(s.dick * (0.6 + 0.4 * Math.sin((Math.PI * (x - a)) / (b - a))) + Math.sin(x / 5) * 1.5 + Math.sin(x / 2.3)) : 0;
        fill(x, top, "insel" in s ? top + round : H, EARTH);
      }
    }
  }
  for (const [x, y, w] of level.ponds ?? []) block([x, y, w, H - y], AIR);
  return mask;
}

type Phase = "schild" | "weide" | "abrechnung";

export class Schafskoepfe implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  lives = LIVES;
  /** Zählt ab 0 über alle Runden weiter. */
  level = 0;
  phase: Phase = "schild";
  sheep: Sheep[] = [];
  wolves: Wolf[] = [];
  jobs = {} as Record<Job, number>;
  /** So viele Berufe wurden in diesem Versuch schon vergeben. */
  orders = 0;
  saved: [number, number] = [0, 0];
  lost = 0;
  /** Verbleibende Schritte der Herde. */
  time = 0;
  rush = false;
  power = true;
  shepherds: Shepherd[] = [];
  private mask: Uint8Array = new Uint8Array(0);
  /** Geänderte Bildpunkte seit Levelbeginn, damit draw nur diese nachmalt: Stelle * 4 + Material. */
  private changes: number[] = [];
  private attempt = 0;
  private tries = 0;
  private spawned = 0;
  private steps = 0;
  private credit = 0;
  private phaseAge = 0;
  private idle = 0;
  private doomed = 0;
  private won = false;
  private bonus = 0;
  private box = false;
  private clover = false;
  private tick = 0;
  /** Patzer des Computerspielers: bei diesem Auftrag kommt er um so viele Pixel zu spät. */
  private slip = { step: -1, by: 0 };
  private fx = new Particles();
  private ghosts: { x: number; y: number; age: number }[] = [];
  private backdrop = new Backdrop();
  private land: HTMLCanvasElement | null = null;
  private landOf = 0;
  private painted = 0;

  constructor(private o: GameOptions) {
    this.level = (o.start ?? 1) - 1;
    this.startLevel();
  }

  get reached(): number {
    return this.level + 1;
  }

  get hud(): Hud {
    const two = this.o.players === 2;
    const number = (this.level % LEVELS.length) + 1;
    const middle = this.phase === "schild" ? `${number}. ${t(...this.plan.name)}` : `Level ${number}: ${this.home}/${this.need}`;
    return { scores: [this.score[0], two ? this.score[1] : null], lives: [this.lives, two ? this.lives : 0], middle, clock: String(Math.max(0, Math.ceil(this.time / 60))) };
  }

  get plan(): Level {
    return LEVELS[this.level % LEVELS.length]!;
  }
  get round(): number {
    return Math.floor(this.level / LEVELS.length);
  }
  /** Die zweite Runde zeigt alle Weiden spiegelverkehrt. */
  get mirrored(): boolean {
    return this.round % 2 === 1;
  }
  private get tier(): number {
    return Math.min(3, this.o.skill + this.round);
  }
  get need(): number {
    return Math.ceil(this.plan.best * QUOTA[this.tier]!);
  }
  private get home(): number {
    return this.saved[0] + this.saved[1];
  }
  /** Berufe, die es in diesem Level gibt. */
  get kinds(): Job[] {
    const { plan, box } = this.plan;
    return JOBS.filter((j) => box?.[2] === j || plan.some((p) => p.job === j));
  }
  private mx(x: number): number {
    return this.mirrored ? W - 1 - x : x;
  }
  private get gate() {
    const [x, y, d] = this.plan.gate;
    return { x: this.mx(x), y, dir: (this.mirrored ? -d : d) as 1 | -1 };
  }
  /** Gegenstand auf den Boden darunter gestellt. */
  private place([x, y]: readonly [number, number, ...unknown[]]): { x: number; y: number } {
    const at = this.mx(x);
    let ground = y;
    while (ground > 0 && this.solid(at, ground - 1)) ground--;
    while (ground < H && !this.solid(at, ground)) ground++;
    return { x: at, y: ground };
  }
  /** Feste Plätze aller Gegenstände, einmal je Versuch bestimmt. */
  private spots = { barn: { x: 0, y: 0 }, fences: [] as { x: number; y: number }[], lever: null as { x: number; y: number } | null, hay: [] as { x: number; y: number }[], tramps: [] as { x: number; y: number }[], box: null as { x: number; y: number } | null, clover: null as { x: number; y: number } | null };

  private startLevel(): void {
    const { plan } = this;
    this.mask = buildLand(plan, this.mirrored);
    this.changes = [];
    this.attempt++;
    this.phase = "schild";
    this.phaseAge = 0;
    this.sheep = [];
    this.ghosts = [];
    this.saved = [0, 0];
    this.lost = this.orders = this.spawned = this.steps = this.credit = this.idle = this.doomed = this.bonus = 0;
    this.rush = false;
    this.won = false;
    this.power = true;
    this.box = !!plan.box;
    this.clover = !!plan.clover;
    this.time = Math.round(plan.time * TIME[this.tier]! * 60);
    for (const job of JOBS) {
      const planned = plan.plan.filter((p) => p.job === job).length;
      this.jobs[job] = !planned || plan.box?.[2] === job ? 0 : planned + SPARE[this.tier]!;
    }
    const place = (p: readonly [number, number, ...unknown[]]) => this.place(p);
    this.spots = {
      barn: place(plan.barn),
      fences: (plan.fences ?? []).map(place),
      lever: plan.lever ? place(plan.lever) : null,
      hay: (plan.hay ?? []).map(place),
      tramps: (plan.tramps ?? []).map(place),
      box: plan.box ? place(plan.box) : null,
      clover: plan.clover ? { x: this.mx(plan.clover[0]), y: plan.clover[1] } : null,
    };
    this.wolves = (plan.wolves ?? []).map((w) => ({ ...place(w), hunger: w[2], chew: 0 }));
    const first = this.kinds.find((j) => this.jobs[j] > 0) ?? this.kinds[0]!;
    this.shepherds = Array.from({ length: this.o.players }, (_, i) => ({ x: this.gate.x + (i ? 24 : 0) * this.gate.dir, y: this.gate.y + 24, target: null, job: first, hold: 0, fired: true, wheel: false, pick: null, pickAge: 0, next: null, nextAge: 0, push: 0, from: null, dx: 0, dy: 0 }));
    // Nach einem Fehlversuch passt der Computer besser auf.
    this.slip = this.tries === 0 && this.o.random() < 0.13 ? { step: Math.floor(this.o.random() * plan.plan.length), by: 10 + this.o.random() * 12 } : { step: -1, by: 0 };
  }

  private solid(x: number, y: number): boolean {
    return this.at(x, y) !== AIR;
  }
  private at(x: number, y: number): number {
    return x < 0 || x >= W || y < 0 || y >= H ? AIR : this.mask[y * W + x]!;
  }
  private set(x: number, y: number, mat: number): void {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x;
    if (this.mask[i] === mat) return;
    this.mask[i] = mat;
    this.changes.push(i * 4 + mat);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    this.ghosts = this.ghosts.filter((s) => ++s.age < 90);
    if (this.result) return;
    if (this.phase !== "weide") return this.updateSign(inputs);
    this.shepherds.forEach((p, i) => this.updateShepherd(p, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.phase !== "weide") return;
    const choosing = this.shepherds.some((p) => p.wheel);
    const tapping = this.shepherds.some((p) => p.hold > 0 && !p.wheel);
    // Beim Antippen steht die Zeit: So sitzt der Beruf genau dort, wo gedrückt wurde.
    this.credit += tapping ? 0 : choosing ? WHEEL_PACE : (PACE[this.o.skill] + ROUND_PACE * this.round) * (this.rush ? RUSH : 1);
    while (this.credit >= 1 && this.phase === "weide") {
      this.credit--;
      this.step();
    }
  }

  /** Schild vor dem Level und Abrechnung danach; Feuer kürzt beides ab. */
  private updateSign(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.phaseAge++;
    let press = false;
    this.shepherds.forEach((p, i) => {
      press ||= inputs[i as PlayerIndex].fire && !p.fired;
      p.fired = inputs[i as PlayerIndex].fire;
    });
    if (this.phase === "schild") {
      if (this.phaseAge < INTRO && !(press && this.phaseAge > 20)) return;
      this.phase = "weide";
      this.o.sound("whistle");
      return;
    }
    if (this.phaseAge < TALLY && !(press && this.phaseAge > 50)) return;
    if (this.won) {
      this.level++;
      this.tries = 0;
      if (this.level % LEVELS.length === 0) this.lives = Math.min(MAX_LIVES, this.lives + 1);
    } else this.tries++;
    const rounds = this.level >= LEVELS.length * ROUNDS;
    if (rounds || this.lives <= 0) {
      if (rounds) this.level--;
      const number = (this.level % LEVELS.length) + 1;
      const reached = this.round ? t(`bis Runde ${this.round + 1}, Level ${number}`, `reached round ${this.round + 1}, level ${number}`) : t(`bis Level ${number}`, `reached level ${number}`);
      this.result = pointsResult(rounds ? t("Oberhirte!", "Head shepherd!") : t("Die Herde ist futsch!", "The flock is gone!"), this.score, this.o.players, reached);
      return;
    }
    this.startLevel();
    this.o.sound("level");
  }

  // ---- Hirten ----

  private get slots(): Slot[] {
    return [...this.kinds, "hund", "glocke"];
  }

  private updateShepherd(p: Shepherd, i: PlayerIndex, input: PlayerInput): void {
    const press = input.fire && !p.fired;
    p.fired = input.fire;
    if (p.target && !this.sheep.includes(p.target)) p.target = null;
    if (press && this.rush) {
      // Der erste Druck pfeift nur den Hund zurück.
      this.rush = false;
      this.o.sound("turn");
      return;
    }
    if (press) p.hold = 1;
    else if (p.hold > 0 && input.fire) p.hold++;
    else if (p.hold > 0) {
      if (p.wheel) this.choose(p);
      else this.assign(p, i);
      Object.assign(p, { hold: 0, wheel: false, pick: null, next: null, push: 0 });
      return;
    }
    if (p.hold > 0) {
      // Ist der Beruf aufgebraucht, geht das Rad sofort auf.
      const empty = this.jobs[p.job] <= 0 && !(p.job === "stopp" && p.target?.state === "stopp");
      if (!p.wheel && (p.hold > TAP || empty)) {
        p.wheel = true;
        this.o.sound("turn");
      }
      if (p.wheel) this.turnWheel(p, input);
      return;
    }
    this.moveHand(p, i, input);
  }

  /** Gewählt wird das nächstliegende Feld. Bei Tasten zählt ein neues erst nach kurzer Zeit, sonst verfehlt man beim Loslassen die Schrägen. */
  private turnWheel(p: Shepherd, input: PlayerInput): void {
    if (Math.hypot(input.x, input.y) > 0.5) {
      const a = Math.atan2(input.y, input.x);
      const slot = this.slots.reduce((best, s) => (Math.abs(angleTo(a, SLOTS[s])) < Math.abs(angleTo(a, SLOTS[best])) - 1e-6 ? s : best));
      p.nextAge = slot === p.next ? p.nextAge + 1 : 0;
      p.next = slot;
      if (slot !== p.pick && (!p.pick || p.nextAge > (input.analog ? 1 : 5))) {
        p.pick = slot;
        p.pickAge = 0;
        this.o.sound("tick");
      }
    } else p.next = null;
    if (p.pick) p.pickAge++;
    if (p.pick === "glocke" && p.pickAge >= BELL_HOLD) this.finish();
  }

  private choose(p: Shepherd): void {
    if (p.pick === "hund") {
      this.rush = true;
      this.o.sound("whistle");
    } else if (p.pick && p.pick !== "glocke") p.job = p.pick;
  }

  private assign(p: Shepherd, i: PlayerIndex): void {
    const s = p.target;
    if (s && this.can(s, p.job)) this.give(s, p.job, i);
    else {
      this.o.sound("warn");
      this.fx.burst(p.x, p.y, ["#ffffff", "#8a8a98"], 6, 0.8);
    }
  }

  private moveHand(p: Shepherd, i: PlayerIndex, input: PlayerInput): void {
    const len = Math.min(1, Math.hypot(input.x, input.y));
    if (len > 0.3) {
      if (p.push === 0) p.from = p.target;
      p.push++;
      p.dx = input.x / len;
      p.dy = input.y / len;
      const speed = input.analog ? 0.5 + len * 2.9 : Math.min(1.2 + p.push * 0.16, 3.6);
      p.x = clamp(p.x + p.dx * speed, 4, W - 4);
      p.y = clamp(p.y + p.dy * speed, 20, H - 4);
      p.target = this.nearest(p, i, 20);
      return;
    }
    if (p.push > 0) {
      const flick = p.push < FLICK && p.from && this.sheep.includes(p.from);
      p.target = flick ? (this.beside(p.from!, p, i) ?? p.from) : this.nearest(p, i, GRAB);
      p.push = 0;
    }
    p.target ??= this.nearest(p, i, GRAB);
    if (!p.target) return;
    p.x += (p.target.x - p.x) * 0.35;
    p.y += (p.target.y - 4 - p.y) * 0.35;
  }

  /** Nächstes eigenes Schaf; im Gedränge lieber eines, das den Beruf brauchen kann. */
  private nearest(p: Shepherd, i: PlayerIndex, reach: number): Sheep | null {
    let best: Sheep | null = null;
    let least = Infinity;
    for (const s of this.sheep) {
      const d = Math.hypot(s.x - p.x, s.y - 4 - p.y);
      if (s.owner !== i || d > reach) continue;
      const cost = d + (this.can(s, p.job) ? 0 : 12);
      if (cost < least) [best, least] = [s, cost];
    }
    return best;
  }

  private beside(from: Sheep, p: Shepherd, i: PlayerIndex): Sheep | null {
    let best: Sheep | null = null;
    let least = 130;
    for (const s of this.sheep) {
      if (s === from || s.owner !== i) continue;
      const along = (s.x - from.x) * p.dx + (s.y - from.y) * p.dy;
      const off = Math.abs((s.x - from.x) * p.dy - (s.y - from.y) * p.dx);
      if (along < 2 || off > along * 1.2) continue;
      if (along + off * 1.5 < least) [best, least] = [s, along + off * 1.5];
    }
    return best;
  }

  can(s: Sheep, job: Job): boolean {
    // Einen Stopper weckt man umsonst wieder auf.
    if (job === "stopp" && s.state === "stopp") return true;
    if (this.jobs[job] <= 0) return false;
    if (job === "schirm") return !s.schirm;
    if (job === "klettern") return !s.klettern;
    if (job === "hacke") return !s.hacke;
    if (s.state === "bruecke" && job === "bruecke") return s.planks < PLANKS;
    const grounded = s.state === "laufen" || s.state === "schultern" || s.state === "bruecke" || s.state === "hacke" || s.state === "schaufel" || s.state === "stopp";
    if (!grounded || s.state === job || !this.solid(s.x, s.y)) return false;
    return job !== "schaufel" || this.at(s.x, s.y) !== ROCK;
  }

  private give(s: Sheep, job: Job, i: PlayerIndex): void {
    if (job === "stopp" && s.state === "stopp") {
      this.turnTo(s, "laufen");
      this.o.sound("plop");
      return;
    }
    this.jobs[job]--;
    this.orders++;
    this.fx.burst(s.x, s.y - 8, [TEAM[i], "#ffffff", "#ffe27a"], 14, 1.4);
    this.o.sound("pick");
    if (job === "schirm") s.schirm = true;
    else if (job === "klettern") s.klettern = true;
    else if (job === "hacke") {
      s.hacke = true;
      if (s.state === "schaufel" || s.state === "bruecke" || s.state === "schultern" || s.state === "stopp") this.turnTo(s, "laufen");
    } else if (job === "bruecke") {
      s.planks = (s.state === "bruecke" ? s.planks : 0) + PLANKS;
      if (s.state !== "bruecke") this.turnTo(s, "bruecke");
    } else this.turnTo(s, job);
  }

  // ---- Herde ----

  private turnTo(s: Sheep, state: State): void {
    s.state = state;
    s.n = 0;
    if (state === "fallen") s.fallen = 0;
  }

  /** Ein Schritt der Herde, unabhängig vom Tempo immer gleich. */
  private step(): void {
    this.steps++;
    this.time--;
    if (this.spawned < this.plan.total && this.steps % SPAWN === 30) {
      const { x, y, dir } = this.gate;
      this.sheep.push({ id: this.spawned, owner: this.o.players === 2 && this.spawned % 2 ? 1 : 0, x, y: y + 8, dir, state: "fallen", n: 0, fallen: 0, schirm: false, klettern: false, hacke: false, planks: 0, waits: false });
      this.spawned++;
      this.o.sound("plop");
    }
    for (const w of this.wolves) {
      if (w.chew > 0) w.chew--;
      if (![-4, 0, 4].some((d) => this.solid(w.x + d, w.y))) w.y += 2;
      if (w.y > H + 10) {
        this.fx.points(w.x, H - 20, 300);
        this.share(300);
        this.o.sound("coin");
      }
    }
    this.wolves = this.wolves.filter((w) => w.y <= H + 10);
    this.sheep = this.sheep.filter((s) => {
      this.move(s);
      return this.survives(s);
    });
    this.checkEnd();
  }

  private move(s: Sheep): void {
    s.n++;
    s.waits = false;
    switch (s.state) {
      case "laufen":
        return this.walk(s);
      case "fallen":
        return this.fall(s);
      case "schweben":
        if (this.solid(s.x, s.y)) this.touchDown(s, true);
        else if (s.n % 2) s.y++;
        return;
      case "huepfen":
        return this.fly(s);
      case "schaufel":
        return this.dig(s);
      case "hacke":
        return this.hack(s);
      case "bruecke":
        return this.build(s);
      case "schultern":
        if (this.grounded(s) && s.n > SHRUG) this.turnTo(s, "laufen");
        return;
      case "klettern":
        return this.climb(s);
      case "stopp":
        this.grounded(s);
    }
  }

  /** Setzt das Schaf auf den Boden knapp darunter; false = es fällt. */
  private grounded(s: Sheep): boolean {
    for (let k = 0; k <= STEP_DOWN; k++)
      if (this.solid(s.x, s.y + k)) {
        s.y += k;
        return true;
      }
    this.turnTo(s, "fallen");
    return false;
  }

  /** Hinter Handwerkern stellt sich die Herde an, statt an ihnen vorbei ins Unglück zu laufen. */
  private queued(s: Sheep): boolean {
    return this.sheep.some((o) => {
      if (o === s || o.dir !== s.dir || Math.abs(o.y - s.y) > 7) return false;
      const ahead = (o.x - s.x) * s.dir;
      if (ahead < 0 || ahead > 7 || (ahead === 0 && o.id > s.id)) return false;
      return o.state === "bruecke" || o.state === "hacke" || o.state === "schultern" || (o.state === "laufen" && o.waits);
    });
  }

  private walk(s: Sheep): void {
    if (!this.grounded(s)) return;
    if (this.queued(s)) {
      s.waits = true;
      return;
    }
    if (s.n % 2) return;
    const x = s.x + s.dir;
    const stopped = this.sheep.some((o) => o.state === "stopp" && Math.abs(o.y - s.y) < 8 && (o.x - s.x) * s.dir > 0 && Math.abs(o.x - s.x) <= 7);
    if (stopped || x < 4 || x > W - 5) return this.turn(s);
    const front = s.x + s.dir * 4;
    let up = 0;
    while (up <= STEP_UP && this.solid(x, s.y - 1 - up)) up++;
    if (this.solid(front, s.y - 6) || up > STEP_UP) {
      if (s.hacke && !this.rockAhead(s)) return this.turnTo(s, "hacke");
      if (s.klettern) return this.turnTo(s, "klettern");
      if (s.hacke) this.o.sound("clang");
      return this.turn(s);
    }
    s.x = x;
    s.y -= up;
    if (this.grounded(s) && this.spots.tramps.some((p) => Math.abs(p.x - s.x) <= 2 && Math.abs(p.y - s.y) < 4)) this.bounce(s);
  }

  private turn(s: Sheep): void {
    s.dir = s.dir > 0 ? -1 : 1;
  }

  private rockAhead(s: Sheep): boolean {
    for (let k = 1; k <= 5; k++) for (let y = 1; y <= 10; y++) if (this.at(s.x + s.dir * k, s.y - y) === ROCK) return true;
    return false;
  }

  private fall(s: Sheep): void {
    for (let k = 0; k < 2; k++) {
      if (this.solid(s.x, s.y)) return this.touchDown(s, s.fallen <= SAFE_FALL);
      s.y++;
      s.fallen++;
    }
    if (s.schirm && s.fallen > 8) {
      this.turnTo(s, "schweben");
      this.o.sound("flap");
    }
  }

  private touchDown(s: Sheep, soft: boolean): void {
    if (this.spots.tramps.some((p) => Math.abs(p.x - s.x) <= 8 && Math.abs(p.y - s.y) < 5)) return this.bounce(s);
    if (this.spots.hay.some((p) => Math.abs(p.x - s.x) <= 13 && Math.abs(p.y - s.y) < 6)) {
      this.fx.burst(s.x, s.y - 5, ["#f4d06a", "#c9922a"], 8, 1.4, 0.05);
      soft = true;
    }
    if (soft) return this.turnTo(s, "laufen");
    // Zu tief gefallen: survives räumt auf.
    const { y } = s;
    s.y = H + 100;
    this.lose(s, s.x, y, "splat", ["#ffffff", "#e8e0d8", TEAM[s.owner]]);
  }

  private bounce(s: Sheep): void {
    this.turnTo(s, "huepfen");
    s.fallen = 0;
    this.o.sound("bounce");
  }

  /** Flugbahn vom Trampolin: gut 60 Pixel hoch, dabei ein Pixel je Schritt voran. */
  private fly(s: Sheep): void {
    const height = (n: number) => Math.round(0.06 * n * n - 4 * n);
    let dy = height(s.n) - height(s.n - 1);
    const x = s.x + s.dir;
    if (x < 4 || x > W - 5 || this.solid(s.x + s.dir * 4, s.y - 4)) this.turn(s);
    else s.x = x;
    for (; dy < 0; dy++) {
      if (this.solid(s.x, s.y - 9)) return this.turnTo(s, "fallen");
      s.y--;
    }
    for (; dy > 0; dy--) {
      if (this.solid(s.x, s.y)) return this.touchDown(s, s.fallen <= SAFE_FALL);
      s.y++;
      s.fallen++;
    }
    if (s.fallen > 8 && s.schirm) this.turnTo(s, "schweben");
  }

  private dig(s: Sheep): void {
    if (s.n % DIG_EVERY) return;
    for (let k = -5; k <= 5; k++)
      if (this.at(s.x + k, s.y) === ROCK) {
        this.o.sound("clang");
        return this.turnTo(s, "laufen");
      }
    for (let k = -5; k <= 5; k++) this.set(s.x + k, s.y, AIR);
    s.y++;
    this.crumbs(s.x, s.y);
    for (let k = -5; k <= 5; k++) if (this.solid(s.x + k, s.y)) return;
    this.turnTo(s, "fallen");
  }

  private hack(s: Sheep): void {
    if (s.n % HACK_EVERY) return;
    if (this.rockAhead(s) || s.x + s.dir < 4 || s.x + s.dir > W - 5) {
      s.hacke = false;
      this.o.sound("clang");
      this.turn(s);
      return this.turnTo(s, "laufen");
    }
    for (let k = 1; k <= 5; k++) for (let y = 1; y <= 10; y++) this.set(s.x + s.dir * k, s.y - y, AIR);
    s.x += s.dir;
    this.crumbs(s.x + s.dir * 5, s.y - 4);
    let more = false;
    for (let k = 4; k <= 9; k++) for (let y = 1; y <= 7; y++) more ||= this.solid(s.x + s.dir * k, s.y - y);
    if (!this.grounded(s)) s.hacke = more;
    else if (!more) {
      s.hacke = false;
      this.turnTo(s, "laufen");
    }
  }

  private crumbs(x: number, y: number): void {
    this.fx.burst(x, y, [THEMES[this.plan.theme].earth[0], THEMES[this.plan.theme].earth[2]], 3, 1.3, 0.06);
    if (this.steps % 12 < 4) this.o.sound("mow");
  }

  private build(s: Sheep): void {
    if (!this.grounded(s) || s.n % PLANK_EVERY) return;
    // Vor einer Wand oder Decke ist Schluss.
    if (this.solid(s.x + s.dir * 4, s.y - 6) || this.solid(s.x, s.y - 9)) return this.turnTo(s, "laufen");
    for (let k = 0; k <= 6; k++)
      for (const y of k > 1 ? [s.y - 1, s.y] : [s.y - 1]) if (!this.solid(s.x + s.dir * k, y)) this.set(s.x + s.dir * k, y, PLANK);
    s.x = clamp(s.x + s.dir * 3, 4, W - 5);
    s.y--;
    s.planks--;
    this.o.sound("tick");
    if (s.planks <= 0) this.turnTo(s, "schultern");
  }

  private climb(s: Sheep): void {
    if (s.n % 2) return;
    const front = s.x + s.dir * 4;
    if (!this.solid(front, s.y - 1) && !this.solid(front, s.y - 6)) {
      s.x += s.dir * 5;
      return this.turnTo(s, "laufen");
    }
    if (s.y < 26 || this.solid(s.x, s.y - 9)) {
      this.turn(s);
      return this.turnTo(s, "fallen");
    }
    s.y--;
  }

  /** Gefahren, Fundsachen und Stall; false = das Schaf ist weg. */
  private survives(s: Sheep): boolean {
    if (s.y >= H + 100) return false;
    const near = (p: { x: number; y: number } | null, dx: number, dy: number) => !!p && Math.abs(p.x - s.x) <= dx && Math.abs(p.y - s.y) <= dy;
    for (const [px, y, w] of this.plan.ponds ?? []) {
      const x = this.mirrored ? W - px - w : px;
      if (s.x < x || s.x >= x + w || s.y < y + 5) continue;
      const hot = !!THEMES[this.plan.theme].hot;
      this.lose(s, s.x, y, hot ? "burn" : "splash", hot ? ["#ff7a2a", "#ffe27a", "#3a2420"] : ["#8fd0e0", "#ffffff"]);
      return false;
    }
    if (s.y > H + 8) {
      this.lose(s, s.x, H - 6, "lose", ["#ffffff"]);
      return false;
    }
    if (this.power && this.spots.fences.some((f) => near(f, 3, 12))) {
      this.lose(s, s.x, s.y, "zap", ["#fffbd0", "#7ad8ff", "#241a2c"]);
      return false;
    }
    for (const w of this.wolves) {
      if (w.chew || w.hunger <= 0 || !near(w, 9, 9)) continue;
      w.chew = CHEW;
      w.hunger--;
      this.lose(s, s.x, s.y, "crunch", ["#ffffff", "#ffffff", TEAM[s.owner]]);
      return false;
    }
    if (this.power && near(this.spots.lever, 4, 6)) {
      this.power = false;
      this.o.sound("power");
      for (const f of this.spots.fences) this.fx.burst(f.x, f.y - 8, ["#7ad8ff", "#ffffff"], 20, 1.8);
      this.earn(s, 100);
    }
    if (this.box && near(this.spots.box, 5, 6)) {
      this.box = false;
      const [, , job, count] = this.plan.box!;
      this.jobs[job] += count;
      this.o.sound("power");
      this.fx.burst(s.x, s.y - 6, ["#ffe27a", "#ffffff"], 22, 1.8);
      this.earn(s, 100);
    }
    if (this.clover && near(this.spots.clover, 7, 12)) {
      this.clover = false;
      this.o.sound("coin");
      this.fx.burst(s.x, s.y - 6, ["#6cd04a", "#ffffff"], 22, 1.8);
      this.earn(s, 250);
    }
    const { barn } = this.spots;
    if (near(barn, 2, 5) && s.state !== "stopp" && s.state !== "fallen") {
      this.saved[s.owner]++;
      this.earn(s, 100);
      this.o.sound(this.home === this.need ? "life" : "coin");
      this.fx.burst(barn.x, barn.y - 8, ["#ff8aa0", "#ffffff"], 8, 1.2, -0.02);
      return false;
    }
    return true;
  }

  private earn(s: Sheep, points: number): void {
    this.score[s.owner] += points;
    // Beim Hetzen würden sich die Zahlen am Stall stapeln.
    if (!this.rush) this.fx.points(s.x, s.y - 16, points);
  }
  /** Gemeinsamer Verdienst, zu zweit gerecht geteilt. */
  private share(points: number): void {
    if (this.o.players === 1) this.score[0] += points;
    else for (const i of [0, 1] as const) this.score[i] += Math.round(points / 2);
  }

  private lose(s: Sheep, x: number, y: number, sound: "splat" | "splash" | "burn" | "zap" | "crunch" | "lose", colors: readonly string[]): void {
    this.lost++;
    this.o.sound(sound);
    this.fx.burst(x, y - 4, colors, 26, 2, 0.04);
    this.ghosts.push({ x, y: y - 6, age: 0 });
    for (const p of this.shepherds) if (p.target === s) p.target = null;
  }

  private checkEnd(): void {
    const all = this.spawned >= this.plan.total;
    // Auf Stopper wartet niemand ewig; geweckt laufen sie noch heim.
    const resting = all && this.sheep.every((s) => s.state === "stopp");
    this.idle = resting ? this.idle + 1 : 0;
    this.doomed = this.plan.total - this.lost < this.need ? this.doomed + 1 : 0;
    if (this.time <= 0 || this.doomed > 90 || (all && !this.sheep.length) || this.idle > (this.home >= this.need ? 90 : 300)) this.finish();
  }

  private finish(): void {
    this.phase = "abrechnung";
    this.phaseAge = 0;
    this.rush = false;
    for (const p of this.shepherds) Object.assign(p, { hold: 0, wheel: false, pick: null });
    this.won = this.home >= this.need;
    if (this.won) {
      const left = this.kinds.reduce((n, j) => n + this.jobs[j], 0);
      this.bonus = Math.max(0, Math.floor(this.time / 60)) * 10 + left * 50 + (this.home === this.plan.total ? 500 : 0);
      this.share(this.bonus);
      this.o.sound("win");
    } else {
      this.lives--;
      this.o.sound("dusted");
    }
  }

  // ---- Computerspieler ----

  /** Arbeitet den Plan des Levels ab: Den nächsten Auftrag übernimmt, wessen Schaf zuerst an die Stelle kommt. */
  bot(player: PlayerIndex): PlayerInput {
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    const p = this.shepherds[player];
    if (!p || this.phase !== "weide" || this.rush) return out;
    const wheel = (slot: Slot): PlayerInput => (p.wheel && p.pick === slot ? out : { ...out, x: Math.cos(SLOTS[slot]), y: Math.sin(SLOTS[slot]), fire: p.hold > 0 || !p.fired });
    if (p.hold > 0 && !p.wheel && p.job === this.plan.plan[this.orders]?.job && this.jobs[p.job] > 0) return out;
    const next = this.plan.plan[this.orders];
    const stuck = this.spawned >= this.plan.total && !this.sheep.some((s) => next && this.due(s, next) !== null) && this.steps > 1800;
    if (!next || stuck) return player === 0 && this.sheep.length ? wheel("hund") : out;
    if (this.jobs[next.job] <= 0) return out;
    let target: Sheep | null = null;
    let least = Infinity;
    for (const s of this.sheep) {
      const d = this.due(s, next);
      if (d !== null && d < least) [target, least] = [s, d];
    }
    if (p.job !== next.job) return wheel(next.job);
    if (!target || target.owner !== player) return out;
    const late = this.slip.step === this.orders && this.lost === 0 ? this.slip.by : 0;
    if (p.target === target && least + late <= 0) return { ...out, fire: !p.fired };
    const dx = target.x - p.x;
    const dy = target.y - 4 - p.y;
    const far = Math.hypot(dx, dy);
    if (p.target === target && far < 8) return out;
    const push = clamp(far / 14, 0.35, 0.9) / Math.max(far, 0.1);
    return { ...out, x: dx * push, y: dy * push };
  }

  /** Weg des Schafs bis zum Auftrag, negativ = knapp vorbei, null = kommt nicht in Frage. */
  private due(s: Sheep, step: PlanStep): number | null {
    const x = this.mx(step.x);
    const dir = this.mirrored ? -step.d : step.d;
    if (s.state !== (step.bei ?? "laufen") || s.dir !== dir || (s.schirm || s.klettern) !== !!step.selbst) return null;
    if (step.bei === "schaufel") return Math.abs(s.x - x) < 26 ? step.y - s.y : null;
    const way = (x - s.x) * dir;
    return Math.abs(s.y - step.y) <= 9 && way > -26 ? way : null;
  }

  // ---- Bild ----

  /** Rekord: Schafpyramide mit tanzenden Hirten. Sonst zählt der Hirte Schäfchen, bis er schläft, und eines davon ist gar keins. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    if (happy) {
      sky(g, ["#ff9a7a", "#ffb088", "#ffc698", "#ffdaaa", "#ffecc0"], 190);
      for (let i = 0; i < 12; i++) {
        g.globalAlpha = 0.25;
        g.fillStyle = "#fff8d8";
        g.beginPath();
        const a = time / 160 + (i * Math.PI) / 6;
        g.moveTo(W / 2, 120);
        g.lineTo(W / 2 + Math.cos(a) * 300, 120 + Math.sin(a) * 300);
        g.lineTo(W / 2 + Math.cos(a + 0.24) * 300, 120 + Math.sin(a + 0.24) * 300);
        g.fill();
        g.globalAlpha = 1;
      }
      for (let x = 0; x < W; x += 2) rect(g, "#5cac3c", x, 178 + Math.sin(x / 40) * 6, 2, 80);
      for (let i = 0; i < 40; i++) rect(g, i % 3 ? "#8ad84a" : "#ffe27a", (i * 83) % W, 192 + ((i * 29) % 44), 3, 2);
      this.paintBarn(g, 40, 190, 2);
      const rows = [4, 3, 2, 1];
      rows.forEach((count, r) => {
        const shown = grow(Math.max(0, time - r * 22), 30);
        for (let k = 0; k < count; k++) {
          const wobble = Math.sin(time / 18 + r) * r * 1.5;
          const sprite = (r === 3 ? HAPPY : WALKS[0]!)[n === 2 ? (k + r) % 2 : 0]!;
          if (shown > 0) big(g, sprite, W / 2 + 6 + (k - (count - 1) / 2) * 34 + wobble, 214 - r * 27 - (1 - shown) * 200, 3, { flip: (k + r) % 2 === 1 });
        }
      });
      for (let i = 0; i < n; i++) big(g, HERDER[i]!, n === 2 ? [76, 270][i]! : 266, 224 - hop(time, 18, i * 1.6), 4, { flip: Math.floor(time / 16) % 2 === 0 });
      return;
    }
    sky(g, ["#141c3c", "#1c284c", "#26365c", "#32466c", "#40587c"], 190);
    for (let i = 0; i < 50; i++) rect(g, "#c8d4ff", (i * 83) % W, (i * 37) % 130, 1, 1);
    disc(g, 270, 40, 16, "#f4ecc8");
    disc(g, 277, 35, 13, "#1c284c");
    for (let x = 0; x < W; x += 2) rect(g, "#2c5a48", x, 186 + Math.sin(x / 50) * 5, 2, 80);
    // Baum, an dem der Hirte lehnt
    rect(g, "#4a3024", 42, 96, 16, 100);
    disc(g, 50, 84, 40, "#1e4438");
    disc(g, 38, 74, 22, "#28584a");
    for (let i = 0; i < n; i++) big(g, HERDER[i]!, 78 + i * 40, 212, 3.4, { steps: i ? 2 : -2 });
    for (let k = 0; k < 3; k++) {
      const age = (time + k * 34) % 102;
      const z = 3 + age / 24;
      const [x, y] = [92 + age / 3, 150 - age / 1.6];
      g.globalAlpha = 1 - age / 102;
      rect(g, "#ffffff", x, y, z * 2, 2);
      for (let i = 0; i < 4; i++) rect(g, "#ffffff", x + z * 2 - 2 - (i * z) / 2, y + 2 + (i * z) / 2, 2, z / 2);
      rect(g, "#ffffff", x, y + z * 2, z * 2, 2);
      g.globalAlpha = 1;
    }
    // Schafe springen eins nach dem anderen über den Zaun; jedes vierte ist ein Wolf im Schafspelz.
    for (let k = 0; k < 4; k++) {
      const x = 340 - ((time * 1.1 + k * 51) % 204);
      const number = Math.floor((time * 1.1 + k * 51) / 204) * 4 + 4 - k;
      const jump = Math.max(0, 1 - ((x - 226) / 34) ** 2) * 40;
      if (k === 2) {
        big(g, WOLF[1]!, x, 214 - jump, 2.4, { flip: true });
        for (const dx of [-12, -4, 4, 12]) disc(g, x + 6 + dx, 196 - jump, 7, dx % 8 ? "#ffffff" : "#e4e8f4");
      } else big(g, WALKS[jump ? 1 : Math.floor(time / 6) % 3]![n === 2 ? k % 2 : 0]!, x, 214 - jump, 2.6, { flip: true });
      if (Math.abs(x - 226) < 30) drawNumber(g, number, 226, 130, 4, "#ffe27a");
    }
    for (const dx of [-14, 12]) rect(g, "#b8804a", 224 + dx, 184, 5, 34);
    for (const dy of [190, 202]) rect(g, "#d8a060", 206, dy, 42, 4);
  }

  draw(g: CanvasRenderingContext2D): void {
    const theme = THEMES[this.plan.theme];
    this.backdrop.draw(g, this.level, (b) => this.paintBackdrop(b, theme));
    this.drawClouds(g, theme);
    this.drawLand(g, theme);
    this.drawPonds(g, !!theme.hot);
    this.drawThings(g);
    for (const w of this.wolves) this.drawWolf(g, w);
    // Handwerker und Stopper zuletzt, sie dürfen nicht im Gedränge verschwinden.
    for (const s of this.sheep) if (s.state === "laufen") this.drawSheep(g, s);
    for (const s of this.sheep) if (s.state !== "laufen") this.drawSheep(g, s);
    for (const s of this.ghosts) this.drawGhost(g, s);
    this.drawGate(g);
    this.drawWeather(g, theme);
    this.fx.draw(g);
    if (this.phase === "weide") {
      this.drawHint(g);
      this.shepherds.forEach((p, i) => this.drawHand(g, p, i as PlayerIndex));
      this.shepherds.forEach((p, i) => p.wheel && this.drawWheel(g, p, i as PlayerIndex));
    } else this.drawSign(g);
    this.drawBar(g);
  }

  private paintBackdrop(g: CanvasRenderingContext2D, theme: Theme): void {
    theme.sky.forEach((c, k) => {
      rect(g, c, 0, k * 40, W, 40);
      if (k) for (let x = (k % 2) * 2; x < W; x += 4) rect(g, c, x, k * 40 - 2, 2, 2);
    });
    if (theme.stars) for (let i = 0; i < 60; i++) rect(g, i % 5 ? "#8c9cd0" : "#ffffff", (i * 83) % W, (i * 47) % 200, 1, 1);
    if (theme.orb) disc(g, ...theme.orb);
    if (this.plan.theme === "mond") {
      // Die Erde über dem Horizont
      disc(g, 278, 60, 22, "#3f7ad0");
      disc(g, 270, 54, 8, "#5cb85c");
      disc(g, 284, 66, 9, "#5cb85c");
      rect(g, "#ffffff", 264, 44, 18, 2);
      rect(g, "#ffffff", 276, 78, 12, 2);
    }
    const [back, front] = theme.far;
    const line = (x: number, layer: number): number => {
      const k = x + layer * 97;
      switch (theme.shape) {
        case "berge":
          return 118 + layer * 40 + Math.abs(((k * (layer ? 1.1 : 0.8)) % 90) - 45) * (layer ? 0.7 : 1.3);
        case "huegel":
          return 146 + layer * 34 + Math.sin(k / 34) * 16 + Math.sin(k / 15) * 3;
        case "wellen":
          return 168 + layer * 18 + Math.sin(k / 9) * 2;
        case "tannen":
          return 116 + layer * 46 + ((k * 3) % 40) * 0.9 - (k % 27 < 14 ? 14 : 0) + Math.abs((k % 14) - 7) * 3;
        case "kraene":
          return 190 - ((Math.floor(k / 26) * 37) % 60) + layer * 26;
        case "krater":
          return 176 + layer * 26 + Math.sin(k / 24) * 8 - (k % 80 < 6 || (k % 80 > 34 && k % 80 < 40) ? 5 : 0);
        case "loecher":
          return 150 + layer * 36 + Math.sin(k / 28) * 12;
        case "zapfen":
          return 200 - (k % 38 < 16 ? (8 - Math.abs((k % 38) - 8)) * (6 + (Math.floor(k / 38) % 4) * 2) : 0) + layer * 14;
      }
    };
    for (const layer of [0, 1]) {
      for (let x = 0; x < W; x++) {
        const y = line(x, layer);
        rect(g, layer ? front : back, x, y, 1, H - y);
        if (theme.shape === "berge" && !layer && !theme.hot && y < 142) rect(g, "#ffffff", x, y, 1, 9 + (x % 3) * 2);
        if (theme.shape === "zapfen") rect(g, layer ? front : back, x, 16, 1, (210 - line(x + 53, layer)) * (layer ? 0.6 : 1));
      }
      if (theme.shape === "loecher") for (let i = 0; i < 9; i++) disc(g, i * 38 + layer * 14, 190 + layer * 30 + ((i * 7) % 14), 6 + (i % 3) * 2, layer ? back : theme.sky[4]!);
      if (theme.shape === "kraene") for (let i = 0; i < 40; i++) if (i % 3) rect(g, "#ffd88a", (i * 26) % W + 6 + (i % 2) * 9, 180 + layer * 24 + ((i * 13) % 40), 3, 4);
    }
    if (theme.shape === "kraene") {
      rect(g, front, 40, 40, 5, 170);
      rect(g, front, 14, 46, 100, 4);
      rect(g, front, 98, 50, 1, 34);
      rect(g, front, 92, 84, 13, 8);
    }
    if (theme.shape === "wellen") for (let i = 0; i < 40; i++) rect(g, "#c8f0f0", (i * 71) % W, 178 + ((i * 13) % 60), 8, 1);
  }

  private drawClouds(g: CanvasRenderingContext2D, theme: Theme): void {
    if (theme.stars || theme.shape === "zapfen") return;
    g.globalAlpha = theme.hot ? 0.3 : 0.6;
    const c = theme.hot ? "#3a2030" : "#ffffff";
    for (const [x0, y, w, v] of [[20, 34, 44, 0.05], [150, 24, 30, 0.08], [260, 78, 38, 0.06]] as const) {
      const x = ((x0 + this.tick * v * (theme.shape === "huegel" ? 2.5 : 1)) % (W + 80)) - 50;
      rect(g, c, x, y, w, 6);
      rect(g, c, x + 7, y - 4, w - 18, 4);
      rect(g, c, x - 5, y + 3, w + 10, 4);
    }
    g.globalAlpha = 1;
  }

  /** Gelände: beim ersten Mal ganz, danach nur die gegrabenen und gebauten Punkte. */
  private drawLand(g: CanvasRenderingContext2D, theme: Theme): void {
    if (!this.land) {
      this.land = document.createElement("canvas");
      this.land.width = W;
      this.land.height = H;
    }
    const own = this.land.getContext("2d")!;
    if (this.landOf !== this.attempt) {
      this.landOf = this.attempt;
      this.painted = 0;
      this.paintLand(own, theme);
    }
    for (; this.painted < this.changes.length; this.painted++) {
      const change = this.changes[this.painted]!;
      const mat = change % 4;
      const i = (change - mat) / 4;
      const x = i % W;
      const y = (i - x) / W;
      if (mat === PLANK) {
        rect(own, (x + y * 2) % 6 ? "#d89a50" : "#8a5220", x, y, 1, 1);
        continue;
      }
      own.clearRect(x, y, 1, 1);
      // Gras und Blumen gehen mit dem Boden, Wände der Grube werden dunkler.
      for (let k = 1; k < 8 && !this.solid(x, y - k); k++) own.clearRect(x, y - k, 1, 1);
      own.fillStyle = "rgba(30, 12, 24, 0.3)";
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) if (this.solid(x + dx, y + dy)) own.fillRect(x + dx, y + dy, 1, 1);
    }
    g.drawImage(this.land, 0, 0);
  }

  private paintLand(g: CanvasRenderingContext2D, theme: Theme): void {
    const mask = buildLand(this.plan, this.mirrored);
    const solid = (x: number, y: number) => y >= H || mask[y * W + clamp(x, 0, W - 1)] !== AIR;
    const image = g.createImageData(W, H);
    const rgb = new Map<string, readonly [number, number, number]>();
    const put = (x: number, y: number, color: string) => {
      let c = rgb.get(color);
      if (!c) rgb.set(color, (c = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)) as [number, number, number]));
      image.data.set([...c, 255], (y * W + x) * 4);
    };
    for (let x = 0; x < W; x++) {
      let depth = 0;
      for (let y = 0; y < H; y++) {
        const mat = mask[y * W + x]!;
        depth = mat === AIR ? 0 : depth + 1;
        if (mat === AIR) continue;
        const side = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y + 1);
        put(x, y, mat === ROCK ? rockColor(theme, x, y, depth, side) : earthColor(theme, x, y, depth, side));
      }
    }
    g.putImageData(image, 0, 0);
    // Halme und Schmuck auf freien Erdflächen
    for (let x = 2; x < W - 2; x++)
      for (let y = 20; y < H; y++) {
        if (mask[y * W + x] !== EARTH || solid(x, y - 1)) continue;
        const r = noise(x, y);
        if (r < 0.3) rect(g, theme.top[r < 0.15 ? 0 : 1], x, y - 1, 1, 1);
        if (r > 0.965 && !solid(x - 1, y - 5) && !solid(x + 1, y - 5)) {
          rect(g, theme.top[1], x, y - 4, 1, 4);
          rect(g, theme.props[0], x - 1, y - 5, 3, 2);
          rect(g, theme.props[1], x, y - 5, 1, 1);
        }
      }
  }

  private drawPonds(g: CanvasRenderingContext2D, hot: boolean): void {
    for (const [px, y, w] of this.plan.ponds ?? []) {
      const x = this.mirrored ? W - px - w : px;
      rect(g, hot ? "#c83418" : "#2f7fb0", x, y + 3, w, H - y);
      rect(g, hot ? "#8a2014" : "#1f5a8c", x, y + 16, w, H - y);
      for (let k = 0; k < w; k++) rect(g, hot ? "#ffb03a" : "#a8e8f4", x + k, y + 2 + Math.sin((x + k) / 5 + this.tick / 18) * 1.4, 1, 2);
      for (let k = 0; k < w / 16; k++) {
        const at = x + 4 + ((k * 23 + 7) % Math.max(1, w - 8));
        const age = (this.tick * (hot ? 0.3 : 0.12) + k * 11) % 22;
        rect(g, hot ? "#ffe27a" : "#7ac4dc", at, y + 26 - age, hot ? 3 : 5, hot ? 3 : 1);
      }
    }
  }

  private drawThings(g: CanvasRenderingContext2D): void {
    const { barn, hay, tramps, lever, fences, box, clover } = this.spots;
    this.paintBarn(g, barn.x, barn.y, 1);
    if (this.home >= this.need) {
      // Fahne: genug Schafe sind daheim
      const wave = Math.floor(this.tick / 10) % 2;
      rect(g, "#5a3015", barn.x + 7, barn.y - 39, 1, 14);
      rect(g, "#4cc03a", barn.x + 8, barn.y - 39 + wave, 8, 6);
      rect(g, "#ffffff", barn.x + 9, barn.y - 36 + wave, 2, 2);
      rect(g, "#ffffff", barn.x + 11, barn.y - 38 + wave, 3, 2);
    }
    for (const p of hay)
      for (let k = 0; k < 9; k++) {
        const w = 28 - k * 2 - (k > 6 ? 5 : 0);
        rect(g, k % 2 ? "#f4d06a" : "#dcae48", p.x - w / 2, p.y - 1 - k, w, 1);
        rect(g, "#a87a24", p.x - w / 2 + ((k * 7) % w), p.y - 1 - k, 2, 1);
      }
    for (const p of tramps) {
      const bent = this.sheep.some((s) => s.state === "huepfen" && s.n < 7 && Math.abs(s.x - p.x) < 14) ? 2 : 0;
      for (const dx of [-9, 7]) rect(g, "#3a3450", p.x + dx, p.y - 4, 2, 4);
      rect(g, "#ff6a4a", p.x - 9, p.y - 5, 18, 2);
      rect(g, "#ffffff", p.x - 6, p.y - 5 + bent, 12, 2);
    }
    if (lever) {
      rect(g, "#2a1e34", lever.x - 5, lever.y - 4, 10, 4);
      rect(g, this.power ? "#ffd23c" : "#8a8a98", lever.x - 4, lever.y - 3, 8, 2);
      for (let k = 0; k < 6; k++) rect(g, "#c4cad8", lever.x + (this.power ? -k : k) * 0.7, lever.y - 5 - k, 2, 1);
      disc(g, lever.x + (this.power ? -4 : 5), lever.y - 11, 2, this.power ? "#e2371f" : "#4cc03a");
      if (this.power && this.tick % 60 < 36) for (let k = 0; k < 3; k++) rect(g, "#ffe27a", lever.x - 2 + k, lever.y - 20 + k, 5 - k * 2, 1);
    }
    for (const f of fences) {
      for (const dx of [-3, 3]) {
        rect(g, "#5a4a3a", f.x + dx - 1, f.y - 16, 2, 16);
        rect(g, "#ffffff", f.x + dx - 1, f.y - 17, 2, 2);
      }
      for (const dy of [4, 9, 14]) {
        rect(g, "#c4cad8", f.x - 3, f.y - dy, 6, 1);
        if (!this.power) continue;
        const zig = Math.floor(this.tick / 3 + dy) % 4;
        rect(g, this.tick % 6 < 3 ? "#7ad8ff" : "#fffbd0", f.x - 6 + zig * 3, f.y - dy - 1 + (zig % 2) * 2, 4, 1);
      }
      if (!this.power) continue;
      // Blitzschild
      rect(g, "#ffd23c", f.x - 5, f.y - 28, 10, 9);
      for (const [dx, dy, w] of [[1, -27, 2], [-1, -25, 3], [-2, -24, 5], [0, -23, 2], [-1, -22, 2]] as const) rect(g, "#1e1628", f.x + dx, f.y + dy, w, 1);
    }
    if (box && this.box) {
      const y = box.y - 5 + Math.sin(this.tick / 14);
      rect(g, "#1e1628", box.x - 7, y - 5, 14, 10);
      rect(g, "#e2473a", box.x - 6, y - 3, 12, 7);
      rect(g, "#ff8a6a", box.x - 6, y - 3, 12, 1);
      rect(g, "#c4cad8", box.x - 2, y - 5, 4, 2);
      ICONS[this.plan.box![2]].draw(g, box.x, y - 13);
    }
    if (clover && this.clover) CLOVER.draw(g, clover.x, clover.y - 4 + Math.sin(this.tick / 16) * 1.5);
  }

  /** Stall, unten offen; (x, y) = Schwelle. */
  private paintBarn(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
    const box = (c: string, dx: number, dy: number, w: number, h: number) => rect(g, c, x + dx * size, y + dy * size, w * size, h * size);
    box("#1e1628", -13, -18, 26, 18);
    box("#b8382a", -12, -17, 24, 17);
    for (let k = -12; k < 12; k += 4) box("#8e2820", k, -17, 1, 17);
    for (let k = 0; k < 9; k++) {
      box("#1e1628", -16 + k * 1.6, -17 - k, 32 - k * 3.2, 1);
      box(k % 3 ? "#6a4a58" : "#8c6474", -15 + k * 1.6, -17 - k, 30 - k * 3.2, 1);
    }
    box("#fff0d8", -6, -12, 12, 12);
    box("#3a2030", -5, -11, 10, 11);
    box("#e8b84a", -5, -2, 10, 2);
    // Herz über der Tür
    box("#ffd0d8", -2, -16, 2, 2);
    box("#ffd0d8", 1, -16, 2, 2);
    box("#ffd0d8", -1, -15, 3, 2);
  }

  /** Aus einer Schäfchenwolke mit Klappe plumpst die Herde. */
  private drawGate(g: CanvasRenderingContext2D): void {
    const { x, y } = this.gate;
    const soon = this.phase === "weide" && this.spawned < this.plan.total && (this.steps + 40) % SPAWN > 48;
    const bob = Math.sin(this.tick / 30) * 1.5;
    for (const [dx, dy, r] of [[-15, 1, 7], [15, 1, 7], [-7, -5, 8], [6, -6, 9], [0, 1, 8]] as const) disc(g, x + dx, y - 4 + dy + bob, r + 1, "#6c7ca4");
    for (const [dx, dy, r] of [[-15, 1, 7], [15, 1, 7], [-7, -5, 8], [6, -6, 9], [0, 1, 8]] as const) disc(g, x + dx, y - 4 + dy + bob, r, "#ffffff");
    rect(g, "#d4def0", x - 18, y + bob, 36, 3);
    rect(g, "#5a3015", x - 8, y + 1 + bob, 16, 4);
    rect(g, soon ? "#2a1e34" : "#c98a4a", x - 6, y + 2 + bob, 12, 2);
    if (soon) for (const d of [-8, 6]) rect(g, "#c98a4a", x + d, y + 4 + bob, 2, 6);
    const rest = this.plan.total - this.spawned;
    if (rest) drawNumber(g, rest, x, y - 6 + bob, 1, "#3a4a78");
  }

  private drawSheep(g: CanvasRenderingContext2D, s: Sheep): void {
    const { x, y, dir, state, owner: i } = s;
    const flip = dir < 0;
    if (state !== "fallen" && state !== "schweben" && state !== "huepfen" && state !== "klettern") {
      g.globalAlpha = 0.3;
      rect(g, "#1b0a16", x - 5, y, 10, 1);
      g.globalAlpha = 1;
    }
    if (state === "stopp") {
      HALT[i]!.draw(g, x, y - 5);
      return;
    }
    if (state === "schweben") {
      const sway = Math.round(Math.sin(this.tick / 12 + s.id) * 1.5);
      HANG[i]!.draw(g, x + sway, y - 4);
      ICONS.schirm.draw(g, x + sway, y - 13);
      return;
    }
    if (state === "fallen") {
      HANG[i]!.draw(g, x, y - 4 + (s.n % 4 < 2 ? 0 : 1));
      return;
    }
    if (state === "huepfen") {
      WALKS[1]![i]!.draw(g, x, y - 4, { flip, steps: Math.floor(s.n / 2) * dir });
      return;
    }
    if (state === "klettern") {
      WALKS[Math.floor(s.n / 6) % 3]![i]!.draw(g, x - dir, y - 5, { flip, steps: -8 * dir });
      return;
    }
    const busy = state !== "laufen" && state !== "schultern";
    const frame = busy || s.waits || state === "schultern" ? 0 : Math.floor((s.n + s.id * 5) / 6) % 3;
    const bob = busy && s.n % 12 < 6 ? 1 : 0;
    WALKS[frame]![i]!.draw(g, x, y - 3 - (state === "schultern" && s.n % 14 < 7 ? 2 : 0) - (busy ? bob : 0), { flip });
    if (busy) {
      // Helm und Werkzeug
      rect(g, "#1e1628", x + dir * 3 - 2.5, y - 10 - bob, 5, 1);
      rect(g, "#ffd23c", x + dir * 3 - 2.5, y - 9 - bob, 5, 2);
      if (state === "schaufel") {
        rect(g, "#b0703a", x + dir * 6 - 1, y - 7 + bob * 3, 1, 6);
        rect(g, "#e4e8f4", x + dir * 6 - 2, y - 2 + bob * 3, 3, 3);
      } else if (state === "hacke") {
        const swing = s.n % 16 < 8 ? 0 : 5;
        rect(g, "#b0703a", x + dir * 5, y - 11 + swing, 2, 5);
        rect(g, "#e4e8f4", x + dir * 5 - 2, y - 12 + swing, 6, 2);
      } else {
        for (let k = 0; k < Math.min(4, Math.ceil(s.planks / 4)); k++) rect(g, k % 2 ? "#b0703a" : "#e8b060", x - dir * 3 - 3, y - 9 - k, 6, 1);
      }
    } else if (state === "schultern") drawMark(g, x, y - 17, "#ffe27a");
    else {
      // Kennzeichen für Fähigkeiten, die noch warten
      if (s.hacke) rect(g, "#e4e8f4", x - 4, y - 10, 6, 1);
      if (s.hacke) rect(g, "#b0703a", x - 2, y - 9, 1, 3);
      if (s.schirm) rect(g, "#f08ad0", x - dir * 5 - 1, y - 9, 2, 5);
      if (s.klettern) rect(g, "#ffd23c", x + dir * 3 - 2, y - 9, 4, 2);
    }
  }

  private drawGhost(g: CanvasRenderingContext2D, s: { x: number; y: number; age: number }): void {
    g.globalAlpha = 0.8 * (1 - s.age / 90);
    const x = s.x + Math.sin(s.age / 9) * 3;
    const y = s.y - s.age * 0.5;
    WALKS[0]![0]!.draw(g, x, y);
    const beat = s.age % 14 < 7 ? 3 : 0;
    rect(g, "#ffffff", x - 5, y - 7 + beat, 3, 4);
    rect(g, "#ffffff", x + 1, y - 7 + beat, 3, 4);
    rect(g, "#ffe27a", x + 1, y - 9, 6, 1);
    g.globalAlpha = 1;
  }

  private drawWolf(g: CanvasRenderingContext2D, w: Wolf): void {
    // Er schaut dorthin, wo das nächste Schaf herkommt.
    const near = this.sheep.reduce<Sheep | null>((best, s) => (!best || Math.abs(s.x - w.x) < Math.abs(best.x - w.x) ? s : best), null);
    const flip = !!near && near.x < w.x;
    const chewing = w.chew > 0;
    WOLF[chewing && w.chew % 16 < 8 ? 1 : 0]!.draw(g, w.x, w.y - 5, { flip });
    if (chewing) {
      const side = flip ? -1 : 1;
      if (w.chew % 16 < 8) rect(g, "#ffffff", w.x + side * 9 - 1, w.y - 6, 3, 2);
      // Kauzeit: solange kommen die anderen vorbei
      rect(g, "#1e1628", w.x - 9, w.y - 17, 18, 3);
      rect(g, "#8ad84a", w.x - 8, w.y - 16, (16 * w.chew) / CHEW, 1);
    }
    if (this.plan.theme === "mond") {
      g.globalAlpha = 0.35;
      disc(g, w.x + (flip ? -5 : 5), w.y - 8, 7, "#c8ecff");
      g.globalAlpha = 1;
    }
  }

  private drawWeather(g: CanvasRenderingContext2D, theme: Theme): void {
    const wrap = (v: number, n: number) => ((v % n) + n) % n;
    if (theme.fall === "schnee") for (let i = 0; i < 40; i++) rect(g, "#ffffff", wrap(i * i * 29 + Math.sin(this.tick / 40 + i) * 12, W), wrap(i * 53 + this.tick * (0.3 + (i % 3) * 0.15), H), i % 4 ? 1 : 2, i % 4 ? 1 : 2);
    if (theme.fall === "blaetter") for (let i = 0; i < 12; i++) rect(g, ["#e2571f", "#ffc83c", "#b8442a"][i % 3]!, wrap(i * 67 + this.tick * 0.35 + Math.sin(this.tick / 20 + i) * 9, W), wrap(i * 41 + this.tick * 0.4, H), 2 + (Math.floor(this.tick / 12 + i) % 2), 2);
    if (theme.fall === "funken") for (let i = 0; i < 22; i++) rect(g, i % 2 ? "#ff9a3a" : "#ffe27a", wrap(i * 59 + Math.sin(this.tick / 16 + i) * 6, W), H - wrap(i * 43 + this.tick * (0.5 + (i % 3) * 0.2), H), 1, 1);
    if (theme.fall === "gluehwuermchen") for (let i = 0; i < 12; i++) if ((this.tick + i * 23) % 90 < 60) rect(g, "#d8ff7a", i * 28 + Math.sin(this.tick / 50 + i * 2) * 14, 70 + ((i * 47) % 130) + Math.cos(this.tick / 40 + i) * 9, 2, 2);
  }

  /** In den ersten Leveln zeigt ein Pfeil, wo der erste Beruf hingehört. */
  private drawHint(g: CanvasRenderingContext2D): void {
    if (this.level > 2 || this.orders >= (this.level === 2 ? 3 : 1)) return;
    const step = this.plan.plan[this.orders]!;
    const x = this.mx(step.x);
    const y = step.y - 17 - Math.abs(Math.sin(this.tick / 12)) * 5;
    disc(g, x, y - 9, 9, "#1e1628");
    disc(g, x, y - 9, 8, "#fff3c4");
    ICONS[step.job].draw(g, x, y - 9);
    for (let k = 0; k < 5; k++) rect(g, k ? "#fff3c4" : "#1e1628", x - 4 + k, y + 1 + k, 9 - k * 2, 1);
    // Anderer Beruf gewählt: ein Knopf, der sich beim Halten füllt, erinnert ans Rad.
    for (const p of this.shepherds) {
      if (p.job === step.job || p.wheel) continue;
      const cx = clamp(p.x, 20, W - 20);
      const cy = p.y < 180 ? p.y + 24 : p.y - 42;
      const full = Math.min(1, (this.tick % 80) / 50);
      disc(g, cx - 9, cy, 8, "#1e1628");
      disc(g, cx - 9, cy, 7, "#8a2a1c");
      disc(g, cx - 9, cy, Math.round(7 * full), "#ff6a4a");
      disc(g, cx + 9, cy, 8, "#1e1628");
      disc(g, cx + 9, cy, 7, full === 1 ? "#7a5a2a" : "#3c3054");
      ICONS[step.job].draw(g, cx + 9, cy);
    }
  }

  private drawHand(g: CanvasRenderingContext2D, p: Shepherd, i: PlayerIndex): void {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const ok = p.target && this.can(p.target, p.job);
    const r = p.target ? 9 : 7 + Math.round(Math.sin(this.tick / 10));
    // Rot: runde Klammern, Blau: eckige
    for (const [color, o] of [["#1e1628", 1], [ok ? "#ffffff" : TEAM[i], 0]] as const)
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const cx = x + sx * r;
          const cy = y + sy * r;
          if (i) rect(g, color, cx - (sx > 0 ? 4 : 0) - o, cy - o, 5 + o * 2, 1 + o * 2);
          else rect(g, color, cx - sx - (sx > 0 ? 3 : 0) - o, cy - o, 4 + o * 2, 1 + o * 2);
          if (i) rect(g, color, cx - o, cy - (sy > 0 ? 4 : 0) - o, 1 + o * 2, 5 + o * 2);
          else rect(g, color, cx - o, cy - sy - (sy > 0 ? 3 : 0) - o, 1 + o * 2, 4 + o * 2);
        }
    if (p.wheel) return;
    // Schildchen mit dem gewählten Beruf
    const up = y < 52 ? 1 : -1;
    const by = y + up * 21;
    const bx = clamp(x, 14, W - 14);
    rect(g, "#1e1628", bx - 13, by - 8, 26, 16);
    rect(g, TEAM[i], bx - 12, by - 7, 24, 14);
    rect(g, "#2c2440", bx - 11, by - 6, 22, 12);
    ICONS[p.job].draw(g, bx - 5, by);
    const n = this.jobs[p.job];
    if (n > 0 || this.tick % 30 < 18) drawNumber(g, n, bx + 6, by + 0.5, 1, n > 0 ? "#ffffff" : "#ff6a4a");
  }

  private drawWheel(g: CanvasRenderingContext2D, p: Shepherd, i: PlayerIndex): void {
    const x = clamp(Math.round(p.x), 50, W - 50);
    const y = clamp(Math.round(p.y), 66, H - 50);
    g.globalAlpha = 0.88;
    disc(g, x, y, 47, TEAM[i]);
    disc(g, x, y, 45, "#221a34");
    g.globalAlpha = 1;
    disc(g, x, y, 13, "#3c3054");
    ICONS[p.pick ?? p.job].draw(g, x, y);
    for (const slot of this.slots) {
      const cx = x + Math.round(Math.cos(SLOTS[slot]) * 32);
      const cy = y + Math.round(Math.sin(SLOTS[slot]) * 32);
      const chosen = p.pick === slot;
      const count = slot === "hund" || slot === "glocke" ? null : this.jobs[slot];
      disc(g, cx, cy, 12, chosen ? "#ffe27a" : "#54466e");
      disc(g, cx, cy, 11, chosen ? "#7a5a2a" : count === 0 ? "#2c2440" : "#3c3054");
      if (slot === "glocke" && chosen) {
        const f = Math.min(1, p.pickAge / BELL_HOLD);
        rect(g, "#ff6a4a", cx - 9, cy + 8, 18 * f, 2);
      }
      if (count === 0) g.globalAlpha = 0.35;
      ICONS[slot].draw(g, cx, cy - (count === null ? 0 : 3));
      g.globalAlpha = 1;
      if (count !== null) drawNumber(g, count, cx, cy + 6, 1, count ? "#ffffff" : "#ff6a4a");
    }
  }

  /** Holzschild: vorher die Aufgabe, nachher die Abrechnung. */
  private drawSign(g: CanvasRenderingContext2D): void {
    const after = this.phase === "abrechnung";
    const drop = after ? grow(this.phaseAge, 16) : 1;
    const [x, y] = [W / 2 - 60, 84 - (1 - drop) * 150];
    for (const dx of [16, 98]) rect(g, "#4e2f1c", x + dx, y - 90, 2, 92);
    rect(g, "#2a1812", x - 1, y - 1, 122, 54);
    rect(g, "#c08a50", x, y, 120, 52);
    for (let k = 0; k < 4; k++) {
      rect(g, "#a87040", x, y + 12 + k * 13, 120, 1);
      rect(g, "#d8a468", x, y + k * 13, 120, 1);
      rect(g, "#a87040", x + ((k * 47) % 90) + 8, y + 5 + k * 13, 14, 1);
    }
    for (const dx of [3, 115]) for (const dy of [3, 47]) rect(g, "#5a3015", x + dx, y + dy, 2, 2);
    const two = this.o.players === 2;
    if (!after) {
      const step = Math.floor(this.tick / 9) % 3;
      big(g, WALKS[step]![0]!, x + 25, y + 34, 3);
      if (two) big(g, WALKS[(step + 1) % 3]![1]!, x + 14, y + 46, 2);
      number(g, this.need, x + 66, y + 20, 3, "#ffffff");
      for (let k = 0; k < 5; k++) rect(g, "#4e2f1c", x + 60 + k * 3, y + 33, 2, 2);
      for (let k = 0; k < 4; k++) rect(g, "#4e2f1c", x + 74 + k, y + 31 + k, 1, 7 - k * 2);
      this.paintBarn(g, x + 99, y + 38, 1);
      this.kinds.forEach((job, k) => {
        const cx = W / 2 + (k - (this.kinds.length - 1) / 2) * 30;
        rect(g, "#2a1812", cx - 14, y + 57, 28, 17);
        rect(g, "#3c3054", cx - 13, y + 58, 26, 15);
        ICONS[job].draw(g, cx - 6, y + 65);
        drawNumber(g, this.jobs[job], cx + 6, y + 65.5, 1, "#ffffff");
      });
      return;
    }
    if (two) for (const i of [0, 1] as const) {
      WALKS[0]![i]!.draw(g, x + 14, y + 16 + i * 20);
      number(g, this.saved[i], x + 34, y + 17 + i * 20, 2, "#ffffff");
    } else {
      big(g, (this.won ? HAPPY : WALKS[0]!)[0]!, x + 20, y + 36, 2.4);
      number(g, this.home, x + 48, y + 26, 3, "#ffffff");
    }
    rect(g, "#4e2f1c", x + 62, y + 12, 2, 28);
    number(g, this.need, x + 76, y + 26, 2, "#ffe9b0");
    const stamp = Math.max(0, 24 - this.phaseAge) / 6;
    const color = this.won ? "#3f9a2f" : "#d4301c";
    for (let k = 0; k < 9; k++) {
      const s = 3 + stamp;
      if (this.won) rect(g, color, x + 90 + k * 2, y + 26 + (k < 3 ? k * 3 : 6 - (k - 3) * 3), s, s);
      else for (const d of [k, 8 - k]) rect(g, color, x + 92 + k * 2, y + 17 + d * 2, s, s);
    }
    if (this.won && this.phaseAge > 30) {
      rect(g, "#2a1812", W / 2 - 24, y + 56, 48, 16);
      drawNumber(g, this.bonus, W / 2, y + 64.5, 2, "#ffe27a");
    }
  }

  /** Leiste: Berufe mit Restzahl, rechts gerettete und verlangte Schafe. */
  private drawBar(g: CanvasRenderingContext2D): void {
    rect(g, "#221a34", 0, 0, W, 16);
    rect(g, "#54466e", 0, 16, W, 1);
    this.kinds.forEach((job, k) => {
      const x = 4 + k * 30;
      const { shepherds } = this;
      rect(g, "#3c3054", x, 1, 27, 14);
      shepherds.forEach((p, i) => {
        if (p.job !== job) return;
        const half = shepherds.length === 2 && shepherds.every((o) => o.job === job);
        rect(g, i ? "#6a9aff" : "#ff6a4a", x + (half && i ? 14 : 0), 13, half ? 13 : 27, 2);
      });
      if (!this.jobs[job]) g.globalAlpha = 0.4;
      ICONS[job].draw(g, x + 8, 7);
      g.globalAlpha = 1;
      drawNumber(g, this.jobs[job], x + 20, 7.5, 1, this.jobs[job] ? "#ffffff" : "#ff6a4a");
    });
    if (this.rush) {
      const x = 196 + (this.tick % 30) / 3;
      ICONS.hund.draw(g, x, 7);
      for (let k = 0; k < 2; k++) for (let d = 0; d < 4; d++) rect(g, "#ffe27a", x + 9 + k * 6 + d, 4 + d, 1, 7 - d * 2);
    }
    // Ein Strich je Schaf: weiß daheim, dunkel verloren, Marke bei der Quote
    const { total } = this.plan;
    const left = W - 6 - total * 5;
    WALKS[0]![0]!.draw(g, left - 10, 8);
    for (let k = 0; k < total; k++) rect(g, k < this.home ? "#8ad84a" : k >= total - this.lost ? "#c43c28" : "#6a5c88", left + k * 5, 4, 4, 8);
    rect(g, "#ffe27a", left + this.need * 5 - 1, 2, 1, 12);
  }
}

function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  for (let y = -r; y < r; y++) {
    const half = Math.round(Math.sqrt(r * r - (y + 0.5) ** 2));
    rect(g, color, cx - half, cy + y, half * 2, 1);
  }
}
function number(g: CanvasRenderingContext2D, n: number, x: number, y: number, size: number, color: string): void {
  drawNumber(g, n, x + 1, y + 1, size, "#4e2f1c");
  drawNumber(g, n, x, y, size, color);
}
/** Fragezeichen über einem ratlosen Schaf. */
function drawMark(g: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  for (const [dx, dy, w] of [[-1, 0, 3], [1, 1, 1], [0, 2, 1], [0, 4, 1]] as const) rect(g, color, x + dx, y + dy, w, 1);
}

function rockColor(theme: Theme, x: number, y: number, depth: number, side: boolean): string {
  const [main, dark, light] = theme.rock;
  if (side) return dark;
  if (depth < 3) return light;
  const row = Math.floor(y / 8);
  const [u, v] = [(x + (row % 2) * 7) % 14, y % 8];
  if (u === 0 || v === 0) return dark;
  if (u === 1 || v === 1) return light;
  return noise(x, y) < 0.08 ? dark : main;
}
function earthColor(theme: Theme, x: number, y: number, depth: number, side: boolean): string {
  const [main, dark, light] = theme.earth;
  const cover = 3 + Math.floor(noise(Math.floor(x / 2), 7) * 3);
  if (depth <= 2) return theme.top[0];
  if (depth <= cover) return theme.top[1];
  if (side) return dark;
  const r = noise(x, y);
  if (theme.tex === "ziegel") {
    const row = Math.floor(y / 5);
    if (y % 5 === 0 || (x + (row % 2) * 6) % 12 === 0) return light;
    return noise(Math.floor((x + (row % 2) * 6) / 12), row) < 0.25 ? dark : main;
  }
  if (theme.tex === "loecher") {
    const [cx, cy] = [Math.floor(x / 15), Math.floor(y / 12)];
    const size = 1.5 + noise(cx, cy) * 3.5;
    const d = Math.hypot((x % 15) - 7, (y % 12) - 6);
    if (d < size) return dark;
    return d < size + 1 && y % 12 > 6 ? light : main;
  }
  if (theme.tex === "kristalle") {
    if ((x + y * 2) % 23 === 0 || (x * 2 - y + 480) % 31 === 0) return light;
    return r < 0.06 ? dark : main;
  }
  if (theme.tex === "schichten") {
    const band = Math.floor(y + Math.sin(x / 19) * 3) % 14;
    if (band === 0) return dark;
    if (band === 1) return light;
  }
  return r < 0.08 ? dark : r > 0.93 ? light : main;
}
