import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky } from "../finale";
import { Backdrop, drawNumber, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

/** So viele Runden braucht es zum Sieg; ohne Entscheidung ist nach MAX_ROUNDS Schluss. */
export const GOAL = 2;
export const MAX_ROUNDS = 4;
export const HP = 60;
/** Bedenkzeit je Zug und Fluchtzeit nach dem Schuss. */
export const TURN = 20 * 60;
const FLEE = 150;
/** So lange muss Feuer gehalten werden, bis es lädt; kürzer ist ein Hüpfer. */
export const HOLD = 13;
const CHARGE = 70;
/** Waffen ohne Kraft lösen nach dieser Zeit von selbst aus. */
const WINDUP = 24;
const SLOW = 1.1;
const FAST = 5.2;
const SHOT_G = 0.06;
const BODY_G = 0.1;
const WALK = 0.7;
/** Ab diesem Zug steigt der Teich, damit jede Runde endet. */
export const WET = 7;
const WATER = 226;
const FUSE = 170;
/** Schritte, die der Computer je Bild vorausrechnet. */
const BUDGET = 2000;
/** Streuung des Computers bei Winkel und Kraft. */
const BOT_ERROR = [0.34, 0.085, 0.01] as const;

export const WEAPONS = ["kanne", "kartoffel", "harke", "maulwurf", "karre", "sprenger", "bienen", "kuerbis", "topfregen"] as const;
export type Weapon = (typeof WEAPONS)[number];
/** Vorrat je Team und Runde; Kürbis und Topfregen gibt es nur aus Paketen. */
const STOCK: Record<Weapon, number> = { kanne: Infinity, kartoffel: Infinity, harke: Infinity, maulwurf: 2, karre: 2, sprenger: 1, bienen: 1, kuerbis: 0, topfregen: 0 };
const NO_POWER: readonly Weapon[] = ["harke", "karre"];
/** Radius und Schaden der Knaller. */
const BLAST: Partial<Record<Weapon | "topf" | "sack", readonly [number, number]>> = { kanne: [17, 44], kartoffel: [19, 46], maulwurf: [19, 48], karre: [20, 46], kuerbis: [30, 64], topf: [12, 24], sack: [22, 30] };

/** Stoffe im Gelände: 0 Luft, 1 Erde, 2 Bewuchs, 3 heller Rand, 4 Stein, 5 Holz, 6 Holzkante. */
type Form = (d: number, y: number, n: number) => number;
interface Garden {
  name: string;
  /** Stoff im Abstand d zur Bildmitte; links und rechts gleich. n wellt den Boden. */
  form: Form;
  /** Drei Plätze: Abstand zur Mitte (Rot; Blau steht gespiegelt) und Höhe, von der aus der Boden gesucht wird. */
  spots: readonly (readonly [number, number])[];
  /** Düngersäcke, ebenso gespiegelt. */
  sacks: readonly (readonly [number, number])[];
  sky: readonly string[];
  /** Erde, Steine darin, Bewuchs, Rand, Mauerstein, Holz, Holzkante. */
  soil: readonly [string, string, string, string, string, string, string];
  water: readonly [string, string];
  far: (g: CanvasRenderingContext2D) => void;
  weather?: readonly [color: string, fall: number, drift: number];
  gravity?: number;
  wind?: number;
  ice?: boolean;
  bouncy?: boolean;
  night?: boolean;
}
const bell = (d: number, wide: number) => Math.exp(-((d / wide) ** 2));
const oval = (d: number, y: number, cd: number, cy: number, rx: number, ry: number) => ((d - cd) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
const box = (d: number, y: number, a: number, b: number, top: number, low: number) => d >= a && d < b && y >= top && y < low;

const disc = (g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, flat = 1) => {
  for (let dy = -r; dy < r; dy++) rect(g, color, x - Math.sqrt(r * r - (dy + 0.5) ** 2), y + dy * flat, Math.sqrt(r * r - (dy + 0.5) ** 2) * 2, 1);
};
const hills = (g: CanvasRenderingContext2D, color: string, base: number, high: number, wave: number, phase = 0) => {
  for (let x = 0; x < W; x += 2) {
    const y = base - (Math.sin(x / wave + phase) + Math.sin(x / (wave * 0.43) + phase * 2) * 0.4) * high;
    rect(g, color, x, y, 2, H - y);
  }
};
const pines = (g: CanvasRenderingContext2D, color: string, base: number, high: number, snow?: string) => {
  for (let x = 6; x < W; x += 23) {
    const h = high * (0.7 + ((x * 7) % 10) / 20);
    for (let k = 0; k < h; k += 3) {
      const w = 3 + ((k % 12) + k * 0.5) * 0.6;
      rect(g, color, x - w / 2, base - h + k, w, 3);
      if (snow && k % 12 === 9) rect(g, snow, x - w / 2, base - h + k, w * 0.7, 1);
    }
  }
};
const house = (g: CanvasRenderingContext2D, x: number, y: number, wall: string, roof: string, light: string) => {
  rect(g, wall, x, y - 26, 38, 26);
  for (let k = 0; k < 16; k++) rect(g, roof, x - 4 + k * 1.4, y - 26 - k, 46 - k * 2.8, 1);
  rect(g, roof, x + 27, y - 44, 5, 12);
  for (const dx of [6, 23]) {
    rect(g, "#fffdf0", x + dx - 1, y - 20, 11, 11);
    rect(g, light, x + dx, y - 19, 9, 9);
    rect(g, "#fffdf0", x + dx + 4, y - 19, 1, 9);
  }
};

export const GARDENS: readonly Garden[] = [
  {
    name: t("Schrebergarten", "Allotment"),
    form: (d, y, n) => {
      if (d < 37 && y >= 150 + d * d / 52 && y < 156 + d * d / 52) return 5;
      if (d < 24 || box(d, y, 20, 76, 188, 204)) return 0;
      return y >= 176 - 36 * bell(d - 92, 26) - 14 * bell(d - 152, 22) + n ? 1 : 0;
    },
    spots: [[-140, 90], [-90, 90], [48, 90]],
    sacks: [[116, 90]],
    sky: ["#5aa2d0", "#7ab6da", "#9acae0", "#bcdce2", "#dcebdc"],
    soil: ["#8a5c38", "#6e4628", "#5c9c40", "#94cc58", "#9a94a4", "#a8682c", "#d89848"],
    water: ["#3a88b4", "#a4dcec"],
    far: (g) => {
      disc(g, "#fff2b8", 268, 40, 14);
      hills(g, "#a4c8a8", 150, 10, 40);
      house(g, 40, 152, "#e8d4b0", "#b85838", "#7ca8c8");
      house(g, 236, 150, "#d8e0d8", "#6e7ca0", "#7ca8c8");
      hills(g, "#84b484", 162, 5, 25, 2);
      for (let x = 0; x < W; x += 11) {
        rect(g, "#f0ead8", x, 148, 6, 40);
        rect(g, "#f0ead8", x + 1, 146, 4, 2);
        rect(g, "#c8c4b4", x + 5, 148, 1, 40);
      }
      rect(g, "#dcd4c0", 0, 158, W, 4);
    },
  },
  {
    name: t("Kürbisacker", "Pumpkin Patch"),
    form: (d, y, n) => {
      if (oval(d, y, 62, 118, 36, 10) && y > 112) return 1;
      if (box(d, y, 58, 66, 118, 200)) return 5;
      if (box(d, y, 14, 52, 182, 199) && y > 184) return 0;
      return y >= 172 - 22 * bell(d, 26) + Math.sin(d / 15) * 7 - 12 * bell(d - 140, 26) + n ? 1 : 0;
    },
    spots: [[-132, 90], [-62, 60], [84, 134]],
    sacks: [[28, 90]],
    sky: ["#c8684a", "#dc8450", "#eca25e", "#f6c07c", "#fbdca4"],
    soil: ["#6e4630", "#543424", "#b8842c", "#ecc04c", "#8c7468", "#7a4a2c", "#a8703c"],
    water: ["#5c5468", "#c89a8c"],
    far: (g) => {
      disc(g, "#fff0c0", 160, 62, 20);
      hills(g, "#c47c50", 146, 12, 34, 1);
      hills(g, "#a45c3c", 166, 7, 22, 3);
      for (const [x, y, r] of [[36, 160, 10], [96, 170, 7], [212, 168, 8], [284, 158, 11]] as const) {
        disc(g, "#d8702c", x, y, r);
        for (const k of [-0.5, 0, 0.5]) rect(g, "#b05420", x + k * r, y - r + 2, 1, r * 2 - 4);
        rect(g, "#54682c", x - 1, y - r - 3, 3, 4);
      }
    },
    weather: ["#e0702c", 0.5, 0.5],
  },
  {
    name: t("Steingarten", "Rockery"),
    form: (d, y, n) => {
      if (box(d, y, 0, 9, 112, 240)) return 4;
      if (box(d, y, 0, 30, 126, 135)) return 4;
      if (box(d, y, 44, 58, 150, 240) || box(d, y, 80, 100, 124, 240)) return box(d, y, 80, 100, 170, 186) ? 0 : 4;
      if (box(d, y, 74, 118, 124, 132)) return 4;
      if (d < 18) return y >= 196 ? 1 : 0;
      return y >= 186 - 30 * bell(d - 148, 20) + n ? 1 : 0;
    },
    spots: [[-145, 90], [-90, 90], [23, 90]],
    sacks: [[51, 90]],
    sky: ["#7c98a8", "#94aeb8", "#aec4c6", "#c8d6d0", "#e2e6d8"],
    soil: ["#76685c", "#5a5048", "#6c8c50", "#a0b86c", "#96909c", "#8c5c34", "#b88850"],
    water: ["#3c7480", "#a8d8d0"],
    far: (g) => {
      for (const [x, h] of [[30, 80], [110, 120], [210, 100], [296, 70]] as const) for (let k = 0; k < h; k += 4) {
        rect(g, k > h - 22 ? "#f0f0ec" : "#90a0a8", x - (h - k) * 0.6, 190 - k, (h - k) * 1.2, 4);
        rect(g, k > h - 22 ? "#d4dade" : "#7e8e98", x, 190 - k, (h - k) * 0.6, 4);
      }
      hills(g, "#7c9484", 176, 5, 28);
    },
  },
  {
    name: t("Winterbeet", "Winter Bed"),
    form: (d, y, n) => {
      if (oval(d, y, 0, 182, 78, 13)) return 0;
      if (box(d, y, 84, 128, 146, 152)) return 5;
      if (box(d, y, 104, 108, 150, 230)) return 5;
      return y >= 188 - 68 * bell(d, 46) - 20 * bell(d - 154, 16) + n ? 1 : 0;
    },
    spots: [[-146, 90], [-106, 100], [26, 80]],
    sacks: [[96, 160]],
    sky: ["#54749c", "#7494b8", "#98b4ce", "#bcd0de", "#dce6ea"],
    soil: ["#6480a0", "#50688c", "#d0e4f0", "#ffffff", "#8494ac", "#7a5a48", "#c8dce8"],
    water: ["#38648c", "#d4ecf8"],
    far: (g) => {
      hills(g, "#a4bcd4", 150, 14, 44, 2);
      pines(g, "#587c94", 178, 54, "#ecf4f8");
      house(g, 262, 172, "#8c6450", "#ecf4f8", "#ffd868");
      hills(g, "#c4d8e6", 178, 4, 26);
    },
    weather: ["#ffffff", 0.8, 0.3],
    wind: 1.4,
    ice: true,
  },
  {
    name: t("Kirschblütenteich", "Cherry Blossom Pond"),
    form: (d, y, n) => {
      const bow = (c: number, wide: number, top: number) => Math.abs(d - c) < wide && y >= top + (d - c) ** 2 / 34 && y < top + 5 + (d - c) ** 2 / 34;
      if (bow(47, 24, 150) || bow(105, 18, 152)) return 5;
      const isle = Math.min(168 + (d / 26) ** 6 * 60, 164 + (Math.abs(d - 77) / 17) ** 6 * 60, 162 + (Math.max(0, 142 - d) / 24) ** 6 * 60 - 20 * bell(d - 152, 12));
      if (box(d, y, 0, 18, 186, 201)) return 0;
      if (box(d, y, 0, 3, 120, 170) || box(d, y, 0, 26, 122, 127)) return 5;
      return y >= isle + n / 2 ? 1 : 0;
    },
    spots: [[-140, 90], [-77, 90], [16, 80]],
    sacks: [[150, 90]],
    sky: ["#c888b0", "#dca0bc", "#ecbcca", "#f6d4d4", "#fbe8de"],
    soil: ["#7c6058", "#604a48", "#78a458", "#b4d47c", "#a09aa4", "#b83c2c", "#ec7850"],
    water: ["#4c8c9c", "#c4ecdc"],
    far: (g) => {
      for (let k = 0; k < 96; k += 3) rect(g, k > 66 ? "#fdf2f0" : "#c4a0c0", 160 - (96 - k) * 1.2, 180 - k, (96 - k) * 2.4, 3);
      for (let f = 0; f < 4; f++) {
        rect(g, "#a86484", 262 - f, 152 - f * 18, 20 + f * 2 - f * 4, 14);
        rect(g, "#843c5c", 254 + f * 2, 148 - f * 18, 38 - f * 5, 4);
      }
      for (const [x, y] of [[20, 128], [48, 116], [74, 132], [228, 132]] as const) {
        rect(g, "#7c5058", x - 2, y, 4, 60);
        for (const [dx, dy, r] of [[0, -4, 15], [-12, 3, 10], [12, 2, 11]] as const) disc(g, "#f0a4bc", x + dx, y + dy, r);
        for (let i = 0; i < 12; i++) rect(g, "#fbd4de", x - 18 + ((i * 17) % 36), y - 14 + ((i * 11) % 22), 2, 2);
      }
    },
    weather: ["#fbd0dc", 0.4, 0.4],
  },
  {
    name: t("Mondscheinbeet", "Moonlight Bed"),
    form: (d, y, n) => {
      for (const [c, top, rx, ry] of [[0, 104, 26, 20], [72, 134, 30, 24], [126, 100, 24, 20]] as const) if (y >= top + n / 2 && oval(d, y, c, top, rx, ry)) return 1;
      if (oval(d, y, 60, 204, 16, 8)) return 0;
      return y >= 188 + 14 * bell(d, 20) - 16 * bell(d - 140, 24) + n ? 1 : 0;
    },
    spots: [[-126, 60], [-72, 100], [34, 150]],
    sacks: [[150, 130]],
    sky: ["#0f1030", "#181a42", "#242654", "#343666", "#4c4a7a"],
    soil: ["#4c4468", "#3a3454", "#3c7c74", "#7cd0ac", "#7c7898", "#6c5078", "#a080a8"],
    water: ["#242c60", "#8c9cdc"],
    far: (g) => {
      for (let i = 0; i < 60; i++) rect(g, i % 4 ? "#a8a8dc" : "#ffffff", (i * 83) % W, (i * 41) % 150, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
      disc(g, "#f4ecc8", 236, 46, 22);
      for (const [x, y, r] of [[228, 40, 5], [243, 52, 4], [240, 36, 2]] as const) disc(g, "#d8cca8", x, y, r);
      hills(g, "#302e5c", 168, 9, 32, 1);
      house(g, 20, 172, "#28264c", "#1c1a3c", "#ffd868");
    },
    weather: ["#d8f08c", -0.12, 0.6],
    gravity: 0.68,
    wind: 0.5,
    night: true,
  },
  {
    name: t("Hochbeete", "Raised Beds"),
    form: (d, y, n) => {
      for (const [a, b, top] of [[0, 27, 128], [27, 54, 148], [54, 82, 168], [100, 136, 156], [136, 161, 138]] as const) {
        if (d < a || d >= b || y < top) continue;
        if (box(d, y, a + 3, b - 3, top + 22, top + 37)) return 0;
        if ((d < a + 3 || d >= b - 3) && y < top + 40) return 5;
        if (y >= top + 37 && y < top + 41) return 5;
        return y < top + 2 && (d < a + 3 || d >= b - 3) ? 5 : 1;
      }
      return y >= 196 + n ? 1 : 0;
    },
    spots: [[-148, 90], [-40, 90], [116, 90]],
    sacks: [[68, 90]],
    sky: ["#58a4b8", "#7cbcc4", "#a0d0cc", "#c4e2d4", "#e4f0dc"],
    soil: ["#5c4030", "#443024", "#48883c", "#80bc4c", "#94909c", "#b07840", "#dcac68"],
    water: ["#3c8c94", "#b0e4dc"],
    far: (g) => {
      hills(g, "#a0ccb0", 146, 10, 36, 1);
      for (let x = 12; x < W; x += 28) {
        const h = 60 + ((x * 7) % 32);
        rect(g, "#5c9458", x, 186 - h, 3, h);
        for (let k = 0; k < 3; k++) disc(g, "#78b468", x + (k % 2 ? 6 : -4), 178 - k * 16, 4, 0.6);
        disc(g, "#f0b83c", x + 1, 184 - h, 9);
        disc(g, "#8c5828", x + 1, 184 - h, 4);
      }
    },
  },
  {
    name: t("Baumhaus", "Tree House"),
    form: (d, y, n) => {
      if (box(d, y, 0, 11 + Math.max(0, y - 170) / 4, 92, 210)) return box(d, y, 0, 12, 176, 196) ? 0 : 5;
      if (box(d, y, 0, 48, 92, 98) || box(d, y, 0, 66, 138, 144)) return 5;
      if (box(d, y, 88, 122, 116, 122) || box(d, y, 103, 108, 120, 200)) return 5;
      return y >= 192 - 12 * bell(d - 80, 18) - 26 * bell(d - 152, 20) + n ? 1 : 0;
    },
    spots: [[-148, 130], [-105, 80], [52, 110]],
    sacks: [[30, 60]],
    sky: ["#64a890", "#80bc9c", "#a0ceac", "#c0dfbc", "#dcecca"],
    soil: ["#74543c", "#58402c", "#4c8844", "#88bc54", "#8c8894", "#8a5a34", "#b88450"],
    water: ["#347c74", "#a0dcc4"],
    far: (g) => {
      for (let x = 10; x < W; x += 44) {
        rect(g, "#6c9c7c", x, 60, 9, 140);
        rect(g, "#80b08c", x + 1, 60, 3, 140);
      }
      for (let i = 0; i < 26; i++) disc(g, i % 3 ? "#5c9c70" : "#6cac7c", (i * 61) % 330, 6 + ((i * 17) % 34), 15 + (i % 4) * 3);
      disc(g, "#4c8c50", 160, 74, 44, 0.6);
      for (let i = 0; i < 18; i++) rect(g, i % 3 ? "#6cac5c" : "#d44838", 122 + ((i * 29) % 76), 54 + ((i * 13) % 36), 4, 3);
      hills(g, "#6ca074", 184, 4, 24);
    },
  },
  {
    name: t("Komposthaufen", "Compost Heap"),
    form: (d, y, n) => {
      if (oval(d, y, 0, 158, 32, 10) || oval(d, y, 52, 184, 30, 9) || oval(d, y, 26, 170, 12, 13) || oval(d, y, 84, 176, 14, 12)) return 0;
      if (box(d, y, 118, 124, 150, 230)) return 5;
      return y >= 186 - 76 * bell(d, 62) - 22 * bell(d - 150, 22) + n * 1.5 ? 1 : 0;
    },
    spots: [[-142, 90], [-52, 80], [14, 150]],
    sacks: [[104, 90]],
    sky: ["#949c64", "#acb074", "#c4c48c", "#dad6a8", "#ece6c8"],
    soil: ["#5c4428", "#a47c3c", "#6c7c30", "#a8a848", "#8c8880", "#8c6438", "#b88c50"],
    water: ["#5c6c30", "#c4cc74"],
    far: (g) => {
      hills(g, "#b0ac78", 158, 9, 38, 2);
      for (let y = 124; y < 190; y += 11) rect(g, y % 2 ? "#98805c" : "#8c7450", 0, y, W, 7);
      for (let x = 14; x < W; x += 58) rect(g, "#7c6444", x, 118, 8, 80);
      for (const [x, c] of [[60, "#e8dcb0"], [142, "#b8c45c"], [226, "#e07c3c"], [290, "#e8dcb0"]] as const) {
        disc(g, c, x, 118, 7, 0.7);
        rect(g, "#fffdf0", x - 2, 115, 3, 1);
      }
    },
    weather: ["#3c3420", -0.05, 1.2],
    bouncy: true,
  },
  {
    name: t("Gewächshaus", "Greenhouse"),
    form: (d, y, n) => {
      for (const [a, b, top] of [[0, 34, 104], [52, 96, 128], [112, 150, 100], [18, 44, 156], [96, 128, 162]] as const) {
        if (box(d, y, a, b, top, top + 5)) return 5;
        if (box(d, y, a + 5, b - 5, top - 5 + n / 2, top)) return 1;
      }
      if (box(d, y, 72, 76, 128, 200) || box(d, y, 129, 133, 100, 200) || box(d, y, 30, 33, 156, 210)) return 5;
      return y >= 194 + 8 * bell(d, 12) + n ? 1 : 0;
    },
    spots: [[-131, 60], [-74, 100], [26, 130]],
    sacks: [[108, 130]],
    sky: ["#8cc4c4", "#a0d0cc", "#b4dcd2", "#c8e6da", "#dceee0"],
    soil: ["#6c4830", "#503424", "#2c8c54", "#6ccc6c", "#98a0a4", "#a45c38", "#d88c5c"],
    water: ["#2c8088", "#9ce4d4"],
    far: (g) => {
      disc(g, "#f4f4d8", 70, 46, 16);
      hills(g, "#9ccca8", 160, 8, 30, 2);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) for (let k = 0; k < 26; k++) rect(g, i % 2 ? "#5cac78" : "#74bc84", 18 + i * 36 + s * k, 168 - Math.sin(k / 9) * 26 + k * 0.5 + (i % 3) * 8, 3, 5);
      for (let x = 0; x <= W; x += 40) {
        rect(g, "#f4faf4", x - 1, 20, 3, 190);
        for (let k = 0; k < 40; k++) rect(g, "#f4faf4", x + k, 20 - (x < 160 ? k / 4 + x / 4 - 20 : 20 - (x - 160 + k) / 4) + 0, 1, 3);
      }
      for (const y of [70, 120, 170]) rect(g, "#e4f0e8", 0, y, W, 2);
      g.globalAlpha = 0.25;
      for (let x = 6; x < W; x += 40) for (let k = 0; k < 24; k++) rect(g, "#ffffff", x + 24 - k, 28 + k * 2, 4, 2);
      g.globalAlpha = 1;
    },
    wind: 0,
  },
];

/** Drei Zwerge je Team, am Bart zu unterscheiden. */
const NAMES = [["Rüdiger", "Gisbert", "Knolle"], ["Eberhard", "Detlef", "Zipfel"]] as const;
const GNOME = mirror([".....r", ".....r", "....rr", "....rl", "...rrl", "...rrr", "..rrrr", ".drrrr", "..ffff", "..fkff", ".wffnn", ".wwwww", ".twwww", "ttwwww", "ttttww", "hbbbbg", ".ppppp", ".ppp..", "kkkk.."]);
const BEARDS = ["#fffdf0", "#b86c34", "#8c8c9c"] as const;
const GNOMES = TEAM.map((c, i) => BEARDS.map((w) => new Sprite(GNOME, { r: c, l: i ? "#6c94ec" : "#f07858", d: i ? "#16347c" : "#941c10", f: "#f4c094", n: "#e88870", k: "#2a1420", w, t: i ? "#3c6cd0" : "#e04c34", h: "#f4c094", b: "#2a1420", g: "#ffd23c", p: "#4a3a54" })));

const ICON: Record<Weapon, Sprite> = {
  kanne: new Sprite(["....kkk....", "...k...k..w", "...k...k.ws", "..ggggg.gs.", "k.gGGGgggs.", "k.gGGGggg..", "k.gGggggg..", ".kgGgggd...", "..gggggd...", "..ddddd...."], { k: "#2c5c3c", g: "#4ca864", G: "#8cdc94", d: "#2c7444", w: "#a4dcec", s: "#c8d4dc" }),
  kartoffel: new Sprite(["......y.", "......o.", ".....k..", "..bbbb..", ".bBBbbb.", "bBBbbkbb", "bBbbbbbb", "bbkbbbbd", ".bbbbkd.", "..bddd.."], { y: "#ffe27a", o: "#ff7a3c", k: "#5c3c1c", b: "#c89850", B: "#ecc884", d: "#946830" }),
  harke: new Sprite(["........s.s", ".......s.s.", "......ss..s", ".....bsss..", "....b....s.", "...b.......", "..b........", ".b.........", "b.........."], { s: "#c4ccd8", b: "#b87838" }),
  maulwurf: new Sprite(["..kkkk....", ".kKKkkk...", "kKkkkwkk..", "kkkkkkkknn", "kkkkkkkknn", "kkkkkkkk..", ".kpkkpk...", ".pp..pp..."], { k: "#4c4460", K: "#7c7494", w: "#ffffff", n: "#f08c9c", p: "#f0b0a0" }),
  karre: new Sprite(["......bbb..", ".rrRrrrb...", "rrRrrrrr...", ".rrrrrrr...", "..rrrrr..bb", "...rrrbbb..", "..kkk.b....", ".kskk.b....", ".kkkk......", "..kk......."], { r: "#3c9c6c", R: "#8cdcac", b: "#b87838", k: "#2a2433", s: "#c4ccd8" }),
  sprenger: new Sprite(["w...w...w", ".w..w..w.", "..w.w.w..", "....s....", ".sssssss.", "....y....", "...yyy...", "..yyyyy..", ".k.....k."], { w: "#7cc8ec", s: "#8c94a4", y: "#f0b83c", k: "#4c4460" }),
  bienen: new Sprite(["....k....", "..yyyyy..", ".yYYyyyy.", ".ooooooo.", "yYYyyyyyy", "yYyykkyyy", "ooookkooo", "yYyyyyyyy", ".yyyyyyy.", "..ooooo.."], { k: "#4c2c14", y: "#ecb43c", Y: "#ffe48c", o: "#b87820" }),
  kuerbis: new Sprite(["....gg.....", "....g......", "..oooOooo..", ".oOoooOooo.", "oOooOooOood", "oOkoOokOood", "oOooOooOood", "oOokkkkOood", ".oookkOood.", "..odddddd.."], { g: "#4c8c3c", o: "#ec7c24", O: "#ffa850", d: "#b45414", k: "#4c2410" }),
  topfregen: new Sprite(["r.r.r....", ".rrr..r.r", "..g...rrr", ".ggg...g.", ".tttt.ggg", ".TTt.tttt", "..t...TTt", "......tt."], { r: "#f07ca4", g: "#4ca84c", t: "#c46838", T: "#e89460" }),
};
const POT = new Sprite(["..r.r..", ".rryrr.", "..rgr..", "...g...", "ttttttt", ".TTttt.", ".Ttttd.", "..ttd.."], { r: "#f07ca4", y: "#ffe27a", g: "#4ca84c", t: "#c46838", T: "#e89460", d: "#944820" });
const SACK = new Sprite(["...kk...", "..wwww..", ".wWWwww.", "wWwwwwww", "wWwrrwww", "wwrrrrwd", "wwwrrwwd", "wwwwwwwd", ".wwwwdd."], { k: "#7c5c2c", w: "#dcc488", W: "#fff0c0", r: "#d4301c", d: "#a48c54" });
const HELMET = new Sprite(["....kk....", "..kSSssk..", ".kSsssssk.", ".ksssssdk.", "kkkkkkkkkk"], { k: "#3b3450", S: "#ffffff", s: "#b9c4d4", d: "#8c98ac" });

export const GIFTS = ["herz", "waffe", "topf", "kaffee"] as const;
export type Gift = (typeof GIFTS)[number];
const GIFT_ICON: Record<Gift, Sprite> = {
  herz: new Sprite([".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], { r: "#e8344c", w: "#ffc8d0" }),
  waffe: new Sprite([".kkk.", "k...k", "...kk", "..kk.", "..k..", ".....", "..k.."], { k: "#7a3c10" }),
  topf: HELMET,
  kaffee: new Sprite([".s.s...", "s.s....", "wwwww..", "wbbbwww", "wwwww.w", "wwwwwww", ".www..."], { s: "#a89c94", w: "#3c6cb8", b: "#5c3014" }),
};

type Mood = "wut" | "herz" | "schaedel" | "angst" | "frage" | "note";
const MOOD: Record<Mood, Sprite> = {
  wut: new Sprite(["r..r.", ".rr.r", ".rrr.", "r.rr.", ".r..r"], { r: "#d4301c" }),
  herz: new Sprite([".r.r.", "rrrrr", "rrrrr", ".rrr.", "..r.."], { r: "#e8344c" }),
  schaedel: new Sprite([".kkk.", "k.k.k", "kkkkk", ".kkk.", ".k.k."], { k: "#4a3a54" }),
  angst: new Sprite(["..b..", "..b..", ".bbb.", ".bbb.", "..b.."], { b: "#3c94d8" }),
  frage: GIFT_ICON.waffe,
  note: new Sprite(["..kkk", "..k.k", "..k.k", "kkkkk", "kk.kk"], { k: "#2f7a3c" }),
};

interface Body { x: number; y: number; vx: number; vy: number; air: boolean; face: 1 | -1; /** Schritte, in denen das Laufen nicht vorankam. */ stuck: number; /** Tempo des letzten harten Aufpralls. */ hard: number }
export interface Gnome extends Body { team: PlayerIndex; who: number; hp: number; angle: number; helm: number; coffee: boolean; dying: number; gone: boolean; swing: number; mood: Mood | null; moodFor: number }
/** by: Nummer des Schützen. mode zählt je nach Sorte: Graben beim Maulwurf, Sprühen beim Sprenger. */
export interface Shot { kind: Weapon | "biene" | "tropfen" | "topf"; x: number; y: number; vx: number; vy: number; team: PlayerIndex; by: number; age: number; mode: number }
interface Crate { x: number; y: number; kind: Gift; land: boolean }
interface Sack { x: number; y: number; vy: number; fuse: number }
type Phase = "rad" | "zug" | "flucht" | "ruhe" | "ende";
interface Plan { x: number; dir: number; weapon: Weapon; face: 1 | -1; angle: number; power: number; value: number; walked: boolean }
type Blast = "knall" | "weg" | null;

const empty = (): Record<Weapon, number> => ({ ...STOCK });

export class Gartenzwergkrieg implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  /** Gelände als Bitmap, ein Stoff je Bildpunkt. */
  readonly soil = new Uint8Array(W * H);
  gnomes: Gnome[] = [];
  shots: Shot[] = [];
  crates: Crate[] = [];
  sacks: Sack[] = [];
  stock: [Record<Weapon, number>, Record<Weapon, number>] = [empty(), empty()];
  phase: Phase = "rad";
  turn: PlayerIndex = 0;
  /** Nummer des Zwergs am Zug. */
  active = 0;
  weapon: Weapon = "kanne";
  clock = TURN;
  /** Kraft 0 bis 1, null solange nicht geladen wird. */
  charge: number | null = null;
  wind = 0;
  water = WATER;
  turns = 0;
  round = 0;
  garden = 0;
  private flood = WATER;
  private unseen: number[] = [];
  private starter: PlayerIndex;
  private queue: [number, number] = [0, 0];
  private last: [Weapon, Weapon] = ["kanne", "kanne"];
  private held = 0;
  private ready = false;
  private centred = false;
  private turned = 9;
  private aiming = 0;
  private menu = 0;
  private wait = 0;
  private hurt = false;
  /** Wann jedes Team zuletzt einen Zwerg verlor. */
  private lost: [number, number] = [0, 0];
  private tick = 0;
  // Nur fürs Bild
  private fx = new Particles();
  private back = new Backdrop();
  private ground: HTMLCanvasElement | null = null;
  private dirty: [number, number, number, number] | null = null;
  private hats: { x: number; y: number; team: PlayerIndex }[] = [];
  private shake = 0;
  // Gedächtnis des Computers
  private thinking: Generator<void, Plan> | null = null;
  private plan: Plan | null = null;
  private thought = -1;
  private cost = 0;
  private tries = [0, 0];

  constructor(private o: GameOptions) {
    this.starter = o.random() < 0.5 ? 0 : 1;
    this.unseen = GARDENS.map((_, i) => i).slice(1);
    this.startRound();
  }

  get hud(): Hud {
    const blow = Math.abs(this.wind);
    const arrow = blow === 0 ? "0" : `${this.wind < 0 ? "←" : "→"} ${blow}`;
    const g = this.gnomes[this.active]!;
    return { scores: [this.score[0], this.score[1]], lives: null, middle: this.phase === "ende" ? GARDENS[this.garden]!.name : `${NAMES[g.team][g.who]!}, Wind ${arrow}`, ...((this.phase === "rad" || this.phase === "zug") && { clock: String(Math.max(0, Math.ceil(this.clock / 60))) }) };
  }

  private startRound(): void {
    if (this.round > 0) {
      if (!this.unseen.length) this.unseen = GARDENS.map((_, i) => i).filter((i) => i !== this.garden);
      this.garden = this.unseen.splice(Math.floor(this.o.random() * this.unseen.length), 1)[0]!;
      this.o.sound("level");
    }
    this.round++;
    this.build(this.garden);
    this.starter = (1 - this.starter) as PlayerIndex;
    this.turn = this.starter;
    this.stock = [empty(), empty()];
    this.last = ["kanne", "kanne"];
    this.queue = [0, 0];
    this.shots = [];
    this.crates = [];
    this.hats = [];
    this.turns = 0;
    this.water = this.flood = WATER;
    this.tries = [0, 0];
    this.startTurn();
  }

  /** Legt Gelände, Zwerge und Säcke an. */
  build(garden: number): void {
    this.garden = garden;
    const { form, spots, sacks } = GARDENS[garden]!;
    const p = [this.o.random() * 6, this.o.random() * 6];
    for (let x = 0; x < W / 2; x++) {
      const d = W / 2 - 0.5 - x;
      const n = Math.sin(d / 13 + p[0]!) * 2 + Math.sin(d / 6 + p[1]!) * 1.2;
      // Tiefe unter der letzten Luft bestimmt den Bewuchs.
      let deep = 0;
      for (let y = 0; y < H; y++) {
        let m = form(d, y, n);
        deep = m ? deep + 1 : 0;
        if (m === 1 && deep <= 2) m = 3;
        else if (m === 1 && deep <= 4 + ((x * 5) % 7 < 3 ? 2 : 0)) m = 2;
        else if (m === 5 && deep <= 1) m = 6;
        this.soil[y * W + x] = m;
        this.soil[y * W + W - 1 - x] = m;
      }
    }
    this.dirty = [0, 0, W, H];
    const floor = (x: number, from: number) => {
      let y = from;
      while (y < H && !this.solid(x, y)) y++;
      while (y > 12 && !this.fits(x, y)) y--;
      return y;
    };
    this.gnomes = ([0, 1] as const).flatMap((team) =>
      spots.map(([d, from], who): Gnome => {
        const x = Math.round(W / 2 - 0.5 + (team ? -d : d) + (team ? 0.5 : -0.5));
        return { x, y: floor(x, from), vx: 0, vy: 0, air: false, face: x < W / 2 ? 1 : -1, stuck: 0, hard: 0, team, who, hp: HP, angle: 0.7, helm: 0, coffee: false, dying: 0, gone: false, swing: 0, mood: null, moodFor: 0 };
      }),
    );
    this.sacks = sacks.flatMap(([d, from]) => [-1, 1].map((s) => {
      const x = W / 2 + s * d - (s > 0 ? 1 : 0);
      return { x, y: floor(x, from), vy: 0, fuse: 0 };
    }));
  }

  private startTurn(): void {
    const mine = this.gnomes.filter((g) => g.team === this.turn);
    let i = this.queue[this.turn];
    while (mine[i % 3]!.gone) i++;
    this.queue[this.turn] = i + 1;
    this.active = this.gnomes.indexOf(mine[i % 3]!);
    // Beide Teams schießen reihum mit demselben Wind.
    if (this.turns % 2 === 0) this.wind = Math.round((this.o.random() * 2 - 1) * 6 * (GARDENS[this.garden]!.wind ?? 1));
    const { x } = this.gnomes[this.active]!;
    const foes = this.gnomes.filter((g) => g.team !== this.turn && !g.gone);
    const near = foes.reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
    this.gnomes[this.active]!.face = near.x < x ? -1 : 1;
    this.clock = TURN;
    this.arm();
  }

  /** Öffnet das Waffenrad. */
  private arm(): void {
    this.phase = "rad";
    this.weapon = this.stock[this.turn][this.last[this.turn]] > 0 ? this.last[this.turn] : "kanne";
    this.charge = null;
    this.held = 0;
    this.ready = false;
    this.hurt = false;
    this.menu = 0;
    this.thinking = null;
    this.plan = null;
  }

  solid(x: number, y: number): boolean {
    const [px, py] = [Math.round(x), Math.round(y)];
    return px >= 0 && px < W && py >= 0 && py < H && this.soil[py * W + px]! > 0;
  }

  /** Ist hier Platz für einen Zwerg, die Füße auf y? */
  fits(x: number, y: number): boolean {
    const px = Math.round(x);
    const low = Math.min(H, Math.round(y));
    for (let row = Math.max(0, low - 10); row < low; row++) for (let i = row * W + px - 2; i <= row * W + px + 2; i++) if (this.soil[i]) return false;
    return true;
  }

  /** Bewegt einen Zwerg um einen Schritt. Der Computer rechnet damit auch voraus. */
  private walk(b: Body, x: number, jump: boolean): void {
    const { gravity = 1, ice, bouncy } = GARDENS[this.garden]!;
    b.hard = 0;
    if (!b.air) {
      const want = x * WALK;
      // Auf Eis kommt man schwer in Gang und rutscht nach.
      const run = ice ? b.vx + (want - b.vx) * 0.09 : want;
      b.vx = 0;
      if (jump) {
        b.air = true;
        b.vx = x * 1.15;
        b.vy = -2.15;
      } else {
        if (Math.abs(run) > 0.05) {
          const nx = clamp(b.x + run, 4, W - 5);
          const up = [0, 1, 2, 3, 4].find((k) => this.fits(nx, b.y - k));
          if (up !== undefined && nx !== b.x) {
            b.x = nx;
            b.y -= up;
            b.stuck = 0;
            if (ice) b.vx = run;
          } else b.stuck++;
        }
        const down = [1, 2, 3, 4].find((k) => !this.fits(b.x, b.y + k));
        if (down === undefined || b.y >= H) {
          b.air = true;
          b.vx = run;
          b.vy = 0;
        } else b.y += down - 1;
        return;
      }
    }
    b.vy = Math.min(6, b.vy + BODY_G * gravity);
    const n = Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy), 1));
    for (let i = 0; i < n; i++) {
      const nx = clamp(b.x + b.vx / n, 4, W - 5);
      if (this.fits(nx, b.y)) b.x = nx;
      else if (this.fits(nx, b.y - 2)) {
        b.x = nx;
        b.y -= 2;
      } else b.vx *= -0.4;
      const ny = b.y + b.vy / n;
      if (ny > H + 20 || this.fits(b.x, ny)) b.y = ny;
      else {
        if (b.vy <= 0) {
          b.vy = 0;
          break;
        }
        b.hard = b.vy;
        b.y = Math.round(b.y);
        if (b.vy > (bouncy ? 2.35 : 2.8)) {
          b.vy *= bouncy ? -0.62 : -0.35;
          b.vx *= 0.6;
        } else {
          b.air = false;
          b.vx = b.vy = 0;
        }
        break;
      }
    }
  }

  /** Fliegt, hüpft oder rollt um einen Schritt weiter, ohne das Spiel zu verändern: Der Computer rechnet damit voraus. */
  private step(s: Shot, alone = false): Blast {
    const { gravity = 1 } = GARDENS[this.garden]!;
    s.age++;
    if (s.kind === "maulwurf" && s.mode > 0) {
      s.x += s.vx;
      s.y += s.vy;
      if (this.hits(s, alone)) return "knall";
      if (!this.solid(s.x, s.y)) {
        s.mode++;
        if (s.mode < 5) return null;
        // Wieder an der Luft: weiter im freien Flug, beim nächsten Mal knallt es.
        s.mode = -1;
      }
      return s.age > 60 ? "knall" : s.y > this.water || s.x < 0 || s.x > W ? "weg" : null;
    }
    if (s.kind === "karre") {
      s.vy += 0.12 * gravity;
      const dir = Math.sign(s.vx);
      const nx = s.x + s.vx;
      const up = [0, 1, 2, 3, 4, 5].find((k) => !this.solid(nx + dir * 3, s.y - k) && !this.solid(nx, s.y - 6 - k));
      if (up === undefined) return "knall";
      s.x = nx;
      s.y -= up;
      for (let k = 0; k < Math.ceil(s.vy); k++) {
        if (this.solid(s.x, s.y + 1) || this.solid(s.x - 3, s.y + 1)) {
          s.vy = 0;
          break;
        }
        s.y++;
      }
      if (this.hits(s, alone) || s.age > 190) return "knall";
      return s.y > this.water || s.x < -10 || s.x > W + 10 ? "weg" : null;
    }
    const bouncing = s.kind === "kartoffel" || s.kind === "kuerbis" || s.kind === "sprenger";
    // Liegt still, bis der Zünder abgelaufen oder der Boden weg ist.
    if (bouncing && s.mode === 1) {
      if (this.solid(s.x, s.y + 2)) return s.age >= FUSE ? "knall" : null;
      s.mode = 0;
    }
    if (!bouncing && s.kind !== "topf") s.vx += this.wind * 0.0022;
    s.vy += SHOT_G * gravity;
    const n = Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy), 1) / 1.5);
    for (let i = 0; i < n; i++) {
      const nx = s.x + s.vx / n;
      const ny = s.y + s.vy / n;
      if (this.solid(nx, ny)) {
        if (!bouncing) {
          s.x = nx;
          s.y = ny;
          if (s.kind !== "maulwurf" || s.mode < 0) return "knall";
          s.mode = 1;
          s.age = 0;
          const speed = Math.hypot(s.vx, s.vy) || 1;
          s.vx *= 1.7 / speed;
          s.vy *= 1.7 / speed;
          return null;
        }
        let [ax, ay] = [0, 0];
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (this.solid(nx + dx, ny + dy)) {
          ax -= dx;
          ay -= dy;
        }
        const long = Math.hypot(ax, ay);
        const into = long ? (s.vx * ax + s.vy * ay) / long : 0;
        const soft = s.kind === "sprenger" ? 1.2 : GARDENS[this.garden]!.bouncy ? 1.75 : 1.5;
        if (into < 0) {
          s.vx = (s.vx - (soft * into * ax) / long) * 0.86;
          s.vy = (s.vy - (soft * into * ay) / long) * 0.86;
        } else {
          s.vx *= -0.4;
          s.vy *= -0.4;
        }
        const speed = Math.hypot(s.vx, s.vy);
        if (s.kind === "sprenger" && speed < 0.9) return "knall";
        if (speed < 0.4 && this.solid(s.x, s.y + 2)) {
          s.vx = s.vy = 0;
          s.mode = 1;
        }
        break;
      }
      s.x = nx;
      s.y = ny;
      if (!bouncing && this.hits(s, alone)) return "knall";
    }
    if (bouncing && s.age >= FUSE) return "knall";
    return s.y > this.water + 2 || s.x < -40 || s.x > W + 40 ? "weg" : null;
  }

  private hits(s: Shot, alone: boolean): boolean {
    for (let i = 0; i < this.gnomes.length; i++) {
      const g = this.gnomes[i]!;
      if (g.gone || (i === s.by && (alone || s.age < 14))) continue;
      if (Math.abs(s.x - g.x) < 6 && s.y > g.y - 15 && s.y < g.y + 2) return true;
    }
    return false;
  }

  private launch(g: Body & { angle: number }, weapon: Weapon, power: number): Shot {
    const by = this.active;
    const { team } = this.gnomes[by]!;
    if (weapon === "karre") return { kind: weapon, x: g.x + g.face * 5, y: g.y - 1, vx: g.face * 1.8, vy: 0, team, by, age: 0, mode: 0 };
    const cos = Math.cos(g.angle) * g.face;
    const sin = -Math.sin(g.angle);
    const speed = SLOW + (FAST - SLOW) * power;
    const free = !this.solid(g.x + cos * 8, g.y - 7 + sin * 8);
    return { kind: weapon, x: g.x + (free ? cos * 8 : 0), y: g.y - 7 + (free ? sin * 8 : 0), vx: cos * speed, vy: sin * speed, team, by, age: 0, mode: 0 };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    this.shake = Math.max(0, this.shake - 1);
    if (this.result) return;
    const move = this.control(inputs[this.turn]);
    this.gnomes.forEach((g, i) => this.live(g, i === this.active ? move : { x: 0, jump: false }));
    this.water += clamp(this.flood - this.water, -0.25, 0.25);
    this.shots = this.shots.flatMap((s) => this.fly(s));
    this.drop();
    if (this.phase === "ruhe") this.settle();
    else if (this.phase === "ende" && --this.wait <= 0) {
      if (Math.max(...this.score) >= GOAL || this.round >= MAX_ROUNDS) this.result = duelResult(this.score, this.o.players);
      else this.startRound();
    }
  }

  /** Eingabe des Zwergs am Zug; liefert, wohin er läuft. */
  private control(input: PlayerInput): { x: number; jump: boolean } {
    const g = this.gnomes[this.active]!;
    const stand = { x: 0, jump: false };
    if (this.phase === "ruhe" || this.phase === "ende") return stand;
    const side = Math.abs(input.x) > 0.35 ? Math.sign(input.x) : 0;
    if (this.phase === "flucht") {
      const press = input.fire && this.ready;
      this.ready = !input.fire;
      if (--this.clock <= 0 || this.hurt) this.rest();
      if (side) g.face = side as 1 | -1;
      return { x: side, jump: press };
    }
    this.clock--;
    if (this.clock > 0 && this.clock <= 300 && this.clock % 60 === 0) this.o.sound("tick");
    if (this.hurt || g.dying || g.gone || this.gnomes.every((o) => o.gone || o.team === this.turn)) {
      this.rest();
      return stand;
    }
    if (this.phase === "rad") {
      if (!side) this.menu = 0;
      else if (this.menu++ % 11 === 0) this.browse(side);
      if (input.fire && this.ready) {
        this.phase = "zug";
        this.last[this.turn] = this.weapon;
        this.ready = false;
        this.held = 0;
        this.o.sound("pick");
      } else if (!input.fire) this.ready = true;
      if (this.clock <= 0) this.rest();
      return stand;
    }
    let jump = false;
    if (input.fire && this.ready) {
      if (this.held++ === 0) this.centred = false;
      if (!side) this.centred = true;
      if (this.held >= HOLD && !g.air) {
        const power = !NO_POWER.includes(this.weapon);
        if (this.charge === null) this.centred = !side;
        this.charge = Math.min(1, (this.charge ?? 0) + 1 / (power ? CHARGE : WINDUP));
        if (!power && this.charge >= 1) {
          this.shoot(1);
          return stand;
        }
        // Wer beim Laden neu zur Seite drückt, bricht ab.
        if (this.centred && Math.abs(input.x) > 0.7 && Math.abs(input.x) > Math.abs(input.y)) {
          this.disarm();
          this.o.sound("tick");
        }
      }
    } else {
      if (this.held > 0) {
        if (this.charge !== null) {
          if (!NO_POWER.includes(this.weapon) && this.charge > 0.06) {
            this.shoot(this.charge);
            return stand;
          }
          this.charge = null;
        } else if (this.held < HOLD) {
          if (input.y > 0.5) {
            this.held = 0;
            this.menu = 0;
            this.phase = "rad";
            return stand;
          }
          jump = true;
        }
      }
      this.held = 0;
      if (!input.fire) this.ready = true;
    }
    if (this.clock <= 0) {
      if (this.charge !== null && !NO_POWER.includes(this.weapon)) this.shoot(this.charge);
      else this.rest();
      return stand;
    }
    // Schräg gehaltener Stick: Es gilt nur die stärkere Richtung, sonst verreißt Laufen das Ziel.
    if (Math.abs(input.y) > 0.35 && (!side || this.charge !== null || Math.abs(input.y) > Math.abs(input.x) * 1.2)) {
      g.angle = clamp(g.angle - input.y * Math.min(0.032, 0.008 + this.aiming++ * 0.0008), -1.3, 1.5);
      if (side && Math.abs(input.y) > Math.abs(input.x)) return { x: 0, jump };
    } else this.aiming = 0;
    if (this.charge !== null || !side) {
      if (!side) this.turned = 9;
      return { x: 0, jump };
    }
    if (g.face !== side) {
      g.face = side as 1 | -1;
      this.turned = 0;
    }
    // Kurz antippen dreht nur um.
    return { x: this.turned++ > 5 ? side : 0, jump };
  }

  private disarm(): void {
    this.charge = null;
    this.held = 0;
    this.ready = false;
  }

  /** Blättert zur nächsten Waffe, von der noch etwas da ist. */
  private browse(dir: number): void {
    let i = WEAPONS.indexOf(this.weapon);
    do i = (i + dir + WEAPONS.length) % WEAPONS.length;
    while (this.stock[this.turn][WEAPONS[i]!] <= 0);
    this.weapon = WEAPONS[i]!;
    this.o.sound("turn");
  }

  private rest(): void {
    this.phase = "ruhe";
    this.disarm();
    this.wait = 0;
  }

  private shoot(power: number): void {
    const g = this.gnomes[this.active]!;
    this.stock[this.turn][this.weapon]--;
    this.tries[this.turn]!++;
    if (this.weapon === "harke") this.rake(g);
    else {
      const s = this.launch(g, this.weapon, power);
      this.shots.push(s);
      this.fx.burst(s.x, s.y, ["#ffffff", "#ffe27a"], 8, 1.2);
      this.o.sound(this.weapon === "maulwurf" || this.weapon === "karre" ? "whistle" : this.weapon === "kanne" ? "shoot" : "throw");
    }
    this.disarm();
    if (g.coffee && !this.hurt) {
      // Kaffee: gleich noch ein Schuss, sobald der erste vorbei ist.
      g.coffee = false;
      this.clock = Math.max(this.clock, 9 * 60);
      this.arm();
      return;
    }
    this.phase = "flucht";
    this.clock = FLEE;
  }

  private rake(g: Gnome): void {
    g.swing = 22;
    let struck = false;
    for (const o of this.gnomes) {
      if (o === g || o.gone || !this.raked(g, o)) continue;
      struck = true;
      this.wound(o, 24, g.face * 3.3, -2.4);
    }
    for (const s of this.sacks) if (this.raked(g, s)) s.fuse ||= 20;
    this.o.sound(struck ? "clang" : "flap");
  }

  private raked(g: Body, o: { x: number; y: number }): boolean {
    const dx = (o.x - g.x) * g.face;
    return dx > -3 && dx < 21 && Math.abs(o.y - g.y) < 14;
  }

  private wound(g: Gnome, damage: number, vx: number, vy: number): void {
    if (g.gone) return;
    const { x, y } = g;
    if (vx || vy) {
      g.air = true;
      g.vx = clamp(g.vx + vx, -4.5, 4.5);
      g.vy = clamp(g.vy + vy, -4.5, 4.5);
    }
    const kept = Math.min(g.helm, damage);
    g.helm -= kept;
    damage -= kept;
    if (kept) this.o.sound("clink");
    if (g === this.gnomes[this.active] && damage) this.hurt = true;
    if (damage <= 0) return;
    g.hp = Math.max(0, g.hp - damage);
    this.fx.points(x, y - 22, damage, "#ffb39a");
    this.fx.burst(x, y - 8, [TEAM[g.team], "#ffffff"], 8, 1.6, 0.06);
    this.say(g, "wut");
  }

  private say(g: Gnome, mood: Mood): void {
    g.mood = mood;
    g.moodFor = 80;
  }

  /** Ein Schritt im Leben eines Zwergs: laufen, fallen, ertrinken, zerspringen. */
  private live(g: Gnome, move: { x: number; jump: boolean }): void {
    g.swing = Math.max(0, g.swing - 1);
    if (g.moodFor > 0 && --g.moodFor === 0) g.mood = null;
    if (g.gone) return;
    const free = move.jump && !g.air;
    this.walk(g, g.dying ? 0 : move.x, move.jump);
    if (free) {
      this.o.sound("bounce");
      this.fx.burst(g.x, g.y, ["#ffffff"], 4, 0.8);
    }
    if (g.hard > 3.5 && !GARDENS[this.garden]!.bouncy) {
      this.wound(g, Math.round((g.hard - 3.2) * 9), 0, 0);
      this.o.sound("crunch");
    }
    if (g.y > this.water + 4) {
      this.fx.burst(g.x, this.water, [GARDENS[this.garden]!.water[1], "#ffffff"], 26, 2.2, 0.08);
      this.o.sound("splash");
      this.lose(g);
      return;
    }
    if (g.hp <= 0 && ++g.dying > 40 && (!g.air || g.dying > 200)) {
      this.fx.burst(g.x, g.y - 7, [TEAM[g.team], "#f4c094", BEARDS[g.who]!, "#ffffff"], 34, 2.4, 0.08);
      this.o.sound("shatter");
      this.hats.push({ x: g.x, y: g.y, team: g.team });
      this.lose(g);
      return;
    }
    const at = this.crates.findIndex((c) => Math.abs(c.x - g.x) < 10 && Math.abs(c.y - g.y) < 13);
    if (at >= 0 && !g.dying) this.unpack(g, this.crates.splice(at, 1)[0]!);
  }

  private lose(g: Gnome): void {
    g.gone = true;
    this.lost[g.team] = this.tick;
    g.hp = 0;
    if (g === this.gnomes[this.active]) this.hurt = true;
    for (const o of this.gnomes) if (!o.gone) this.say(o, o.team === g.team ? "schaedel" : "note");
  }

  private unpack(g: Gnome, c: Crate): void {
    this.o.sound(c.kind === "herz" ? "life" : "power");
    this.fx.burst(c.x, c.y - 6, ["#ffe27a", "#ffffff", "#c98a50"], 22, 1.9);
    this.say(g, "herz");
    if (c.kind === "herz") {
      const plus = Math.min(30, HP + 20 - g.hp);
      g.hp += plus;
      this.fx.points(g.x, g.y - 22, plus, "#8cdc6c");
    } else if (c.kind === "topf") g.helm = 40;
    else if (c.kind === "kaffee") g.coffee = true;
    else this.stock[g.team][(["kuerbis", "topfregen", "bienen", "maulwurf"] as const)[Math.floor(this.o.random() * 4)]!]++;
  }

  /** Ein Geschoss für einen Schritt; liefert, was davon übrig ist. */
  private fly(s: Shot): Shot[] {
    if (s.kind === "biene") return this.buzz(s);
    if (s.kind === "sprenger" && s.mode > 0) return this.spray(s);
    const { vx, vy, mode } = s;
    const end = this.step(s);
    if (s.kind === "maulwurf" && s.mode > 0) {
      this.carve(s.x, s.y, 4);
      if (mode <= 0) this.o.sound("crunch");
      if (this.tick % 2) this.fx.burst(s.x, s.y, [GARDENS[this.garden]!.soil[0], GARDENS[this.garden]!.soil[1]], 3, 1.4, 0.08);
    } else if ((s.kind === "kartoffel" || s.kind === "kuerbis") && Math.hypot(s.vx - vx, s.vy - vy) > 1) this.o.sound("bounce");
    else if (this.tick % 3 === 0 && s.kind !== "tropfen") this.fx.puff(s.x, s.y - (s.kind === "karre" ? 0 : 3), s.kind === "kanne" ? "#a4dcec" : "#fffdf0", 2, 0, -0.1, 16);
    if (end === null) return [s];
    if (end === "weg") {
      if (s.y > this.water && s.kind !== "tropfen") {
        this.fx.burst(s.x, this.water, [GARDENS[this.garden]!.water[1], "#ffffff"], 14, 1.6, 0.08);
        this.o.sound("plop");
      }
      return [];
    }
    if (s.kind === "sprenger") return [{ ...s, vx: 0, vy: 0, mode: 1 }];
    if (s.kind === "tropfen") {
      for (const g of this.gnomes) if (!g.gone && Math.abs(s.x - g.x) < 7 && s.y > g.y - 16 && s.y < g.y + 3) this.wound(g, 5, clamp(s.vx * 0.3, -0.8, 0.8), -0.5);
      this.carve(s.x, s.y, 2);
      this.fx.burst(s.x, s.y, ["#a4dcec", "#ffffff"], 3, 0.9, 0.05);
      return [];
    }
    if (s.kind === "bienen") {
      this.fx.burst(s.x, s.y, ["#ecb43c", "#b87820", "#ffe48c"], 18, 1.8, 0.06);
      this.o.sound("moth");
      return Array.from({ length: 6 }, (_, k) => ({ ...s, kind: "biene" as const, x: s.x - vx, y: s.y - vy, vx: Math.cos(k + 3.5) * 1.6, vy: -1.2, age: k * 9, mode: k }));
    }
    if (s.kind === "topfregen") {
      this.o.sound("warn");
      return [-2, -1, 0, 1, 2].map((k) => ({ ...s, kind: "topf" as const, x: s.x + k * 13, y: -14 - ((k + 2) * 2 % 5) * 16, vx: 0, vy: 1, age: 0, mode: 0, by: -1 }));
    }
    this.explode(s.x, s.y, ...BLAST[s.kind]!);
    return [];
  }

  private spray(s: Shot): Shot[] {
    s.mode++;
    // Untergraben fällt er weiter, statt in der Luft zu stehen.
    if (!this.solid(s.x, s.y + 3) && s.y < this.water) s.y++;
    if (s.mode > 24 && s.mode % 3 === 0) {
      const a = (s.mode / 3) * 2.4;
      if (s.mode % 9 === 0) this.o.sound("water");
      const drop: Shot = { ...s, kind: "tropfen", y: s.y - 5, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 1.8 - 1.1, by: -1, age: 0, mode: 0 };
      return s.mode > 150 ? [] : [s, drop];
    }
    return [s];
  }

  /** Bienen suchen den nächsten Gegner und fliegen um Hindernisse herum. */
  private buzz(s: Shot): Shot[] {
    if (++s.age > 330) return [];
    let near: Gnome | null = null;
    let least = 190;
    for (const g of this.gnomes) {
      const d = Math.hypot(g.x - s.x, g.y - 8 - s.y);
      if (g.team !== s.team && !g.gone && g.hp > 0 && d < least) [near, least] = [g, d];
    }
    if (near) {
      s.vx += ((near.x - s.x) / least) * 0.12;
      s.vy += ((near.y - 8 - s.y) / least) * 0.12;
    }
    s.vx += Math.sin(s.age / 7 + s.mode) * 0.07;
    s.vy += Math.cos(s.age / 9 + s.mode * 2) * 0.07;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > 1.5) {
      s.vx *= 1.5 / speed;
      s.vy *= 1.5 / speed;
    }
    if (this.solid(s.x + s.vx, s.y)) s.vx *= -0.8;
    else s.x += s.vx;
    if (this.solid(s.x, s.y + s.vy)) {
      s.vy = -Math.abs(s.vy) * 0.8;
      s.vx *= 1.2;
    } else s.y += s.vy;
    if (s.y > this.water - 4) s.vy = -1;
    if (!near || least > 7) return [s];
    this.wound(near, 6, clamp(s.vx * 0.5, -0.7, 0.7), -0.8);
    this.o.sound("hit");
    return [];
  }

  /** Reißt ein rundes Loch. */
  private carve(x: number, y: number, r: number): void {
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(x - r)), Math.max(0, Math.floor(y - r)), Math.min(W, Math.ceil(x + r) + 1), Math.min(H, Math.ceil(y + r) + 1)];
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) if ((px - x) ** 2 + (py - y) ** 2 < r * r) this.soil[py * W + px] = 0;
    const d = this.dirty;
    this.dirty = d ? [Math.min(d[0], x0 - 2), Math.min(d[1], y0 - 2), Math.max(d[2], x1 + 2), Math.max(d[3], y1 + 2)] : [x0 - 2, y0 - 2, x1 + 2, y1 + 2];
  }

  explode(x: number, y: number, r: number, damage: number): void {
    this.carve(x, y, r);
    const { soil } = GARDENS[this.garden]!;
    this.fx.puff(x, y, "#ffffff", r * 1.7, 0, 0, 4);
    this.fx.puff(x, y, "#ffe27a", r * 1.2, 0, 0, 8);
    this.fx.burst(x, y, ["#ffe27a", "#ff9a3c", "#ffffff"], r, r / 7);
    this.fx.burst(x, y, [soil[0], soil[1], soil[2]], r * 1.6, r / 7, 0.09);
    for (let i = 0; i < 6; i++) this.fx.puff(x + (Math.random() - 0.5) * r, y, "#8c8490", 5, (Math.random() - 0.5) * 0.6, -0.5, 26);
    this.shake = r > 25 ? 16 : 8;
    this.o.sound("boom");
    for (const g of this.gnomes) {
      if (g.gone) continue;
      const [hit, f, dx, dy] = this.reach(x, y, r, damage, g);
      if (hit) this.wound(g, hit, dx * (1 + f * 3.4), dy * (0.8 + f * 2.4) - 1.1);
    }
    for (const s of this.sacks) if (Math.hypot(s.x - x, s.y - 4 - y) < r + 6) s.fuse ||= 10;
    this.crates = this.crates.filter((c) => {
      if (Math.hypot(c.x - x, c.y - 6 - y) > r + 4) return true;
      this.fx.burst(c.x, c.y - 6, ["#c98a50", "#7a4a24"], 14, 1.8, 0.07);
      return false;
    });
  }

  /** Schaden, Stärke und Richtung eines Knalls für jemanden, der bei g steht. */
  private reach(x: number, y: number, r: number, damage: number, g: { x: number; y: number }): [number, number, number, number] {
    const [dx, dy] = [g.x - x, g.y - 7 - y];
    const d = Math.hypot(dx, dy);
    const f = 1 - d / (r + 11);
    return f <= 0 ? [0, 0, 0, 0] : [Math.ceil(damage * Math.min(1, f * 1.45)), f, dx / (d || 1), dy / (d || 1)];
  }

  /** Pakete schweben ein, Säcke fallen nach und gehen hoch. */
  private drop(): void {
    this.crates = this.crates.filter((c) => {
      c.land = this.solid(c.x, c.y) || this.solid(c.x - 5, c.y) || this.solid(c.x + 5, c.y);
      if (!c.land) c.y += 0.75;
      return c.y < this.water + 6;
    });
    this.sacks = this.sacks.filter((s) => {
      if (this.solid(s.x, s.y) || this.solid(s.x - 3, s.y) || this.solid(s.x + 3, s.y)) s.vy = 0;
      else {
        s.vy = Math.min(4, s.vy + 0.12);
        for (let k = 0; k < Math.ceil(s.vy) && !this.solid(s.x, s.y); k++) s.y++;
      }
      if (s.fuse > 0 && --s.fuse === 0) {
        this.explode(s.x, s.y - 4, ...BLAST.sack!);
        return false;
      }
      return s.y < this.water + 6;
    });
    for (const h of this.hats) if (!this.solid(h.x, h.y)) h.y += 1.5;
  }

  /** Wartet, bis alles still liegt; dann ist die andere Seite dran. */
  private settle(): void {
    const calm = !this.shots.length && this.gnomes.every((g) => g.gone || (!g.air && !g.dying)) && this.sacks.every((s) => !s.fuse && !s.vy) && this.water === this.flood;
    // Notbremse, falls doch einmal etwas ewig zappelt
    this.wait += calm ? 20 : 1;
    if (this.wait < 500) return;
    this.shots = [];
    const left = [0, 1].map((team) => this.gnomes.filter((g) => g.team === team && !g.gone && g.hp > 0));
    if (!left[0]!.length || !left[1]!.length) {
      // Wer als Letzter untergeht, gewinnt; genau zugleich zählt die Runde nicht.
      const later = Math.sign(this.lost[0] - this.lost[1]);
      const winner = left[0]!.length || (!left[1]!.length && later > 0) ? 0 : left[1]!.length || later < 0 ? 1 : null;
      if (winner !== null) {
        this.score[winner]++;
        this.o.sound("win");
        for (const g of left[winner]!) this.say(g, "note");
      }
      this.phase = "ende";
      this.wait = 150;
      return;
    }
    this.turns++;
    this.wait = 0;
    this.turn = (1 - this.turn) as PlayerIndex;
    if (this.turns >= WET) {
      this.flood -= 9 + (this.turns - WET) * 2;
      this.o.sound("warn");
      for (const g of this.gnomes) if (!g.gone && g.y > this.flood - 14) this.say(g, "angst");
    }
    if (this.crates.length < 3 && this.o.random() < 0.5) this.deliver();
    this.startTurn();
  }

  /** Lässt ein Paket über festem Boden herabschweben. */
  private deliver(): void {
    for (let k = 0; k < 8; k++) {
      const x = 16 + Math.floor(this.o.random() * (W - 32));
      let y = 0;
      while (y < this.flood && !this.solid(x, y)) y++;
      if (y >= this.flood || this.gnomes.some((g) => !g.gone && Math.abs(g.x - x) < 14)) continue;
      const r = this.o.random();
      this.crates.push({ x, y: -12, kind: r < 0.35 ? "herz" : r < 0.7 ? "waffe" : r < 0.85 ? "topf" : "kaffee", land: false });
      this.o.sound("coin");
      return;
    }
  }

  // ---- Computer ----

  bot(player: PlayerIndex): PlayerInput {
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (this.result || player !== this.turn || this.phase === "ruhe" || this.phase === "ende") return out;
    const g = this.gnomes[this.active]!;
    if (this.phase === "flucht") return this.escape(g, out);
    const key = this.round * 1000 + this.turns * 10 + this.tries[player]! * 1e5;
    if (key !== this.thought) {
      this.thought = key;
      this.plan = this.thinking = null;
    }
    // Beim Kaffee-Nachschuss erst den ersten Schuss abwarten.
    if (this.shots.length) return out;
    if (!this.plan) {
      this.thinking ??= this.think(true);
      this.cost = 0;
      while (this.cost < BUDGET) {
        const { value, done } = this.thinking.next();
        if (!done) continue;
        this.plan = value;
        this.thinking = null;
        break;
      }
      return out;
    }
    const { plan } = this;
    if (this.phase === "rad") {
      if (this.clock > TURN - 45) return out;
      if (this.weapon === plan.weapon) return { ...out, fire: this.ready && this.tick % 8 < 4 };
      const n = WEAPONS.length;
      const ahead = (WEAPONS.indexOf(plan.weapon) - WEAPONS.indexOf(this.weapon) + n) % n;
      return { ...out, x: this.tick % 14 < 5 ? (ahead > n / 2 ? -1 : 1) : 0 };
    }
    if (this.weapon !== plan.weapon && this.charge === null) return { ...out, y: 1, fire: this.ready && this.held < 3 };
    if (!plan.walked) {
      if ((plan.x - g.x) * plan.dir <= 0.5 || this.clock < 420 || g.stuck > 60) {
        plan.walked = true;
        // Am Ziel von hier aus neu zielen
        if (plan.dir) this.thinking = this.think(false);
        if (plan.dir) this.plan = null;
        return out;
      }
      return { ...out, x: plan.dir, fire: this.wantsHop(g) && this.ready && this.held < 4 };
    }
    if (g.air) return out;
    if (g.face !== plan.face) return { ...out, x: plan.face };
    const diff = g.angle - plan.angle;
    if (this.charge === null && this.held === 0 && Math.abs(diff) > 0.012 && !NO_POWER.includes(plan.weapon)) return { ...out, y: Math.sign(diff) * clamp(Math.abs(diff) / 0.032, 0.36, 1) };
    return { ...out, fire: this.ready && (this.charge === null || this.charge < plan.power || NO_POWER.includes(plan.weapon)) };
  }

  private wantsHop(b: Body): boolean {
    return !b.air && b.stuck > 2;
  }

  /** Nach dem Schuss weg vom Knall, aber nicht ins Wasser. */
  private escape(g: Gnome, out: PlayerInput): PlayerInput {
    const danger = this.shots.find((s) => s.kind !== "biene" && Math.abs(s.x - g.x) < 46 && Math.abs(s.y - g.y) < 50);
    if (!danger || g.air) return out;
    const dir = danger.x > g.x ? -1 : 1;
    const b = { ...g };
    for (let i = 0; i < 50; i++) {
      this.walk(b, dir, this.wantsHop(b));
      if (b.y > this.water - 4 || b.hard > 3.5) return out;
    }
    return { ...out, x: dir, fire: this.wantsHop(g) && this.tick % 6 < 3 };
  }

  /** Was ein Knall hier brächte: Schaden beim Gegner minus eigener. me steht am geplanten Platz. */
  private worth(x: number, y: number, [r, damage]: readonly [number, number], me: { x: number; y: number }, chain = true): number {
    let sum = 0;
    for (let i = 0; i < this.gnomes.length; i++) {
      const g = this.gnomes[i]!;
      if (g.gone || g.hp <= 0) continue;
      const at = i === this.active ? me : g;
      const [hit] = this.reach(x, y, r, damage, at);
      if (!hit) continue;
      const real = Math.max(0, hit - g.helm);
      const kill = real >= g.hp;
      const wet = at.y > this.water - 28 ? 8 : 0;
      sum += g.team === this.turn ? -1.5 * Math.min(real, g.hp) - (kill ? 40 : 0) - wet : Math.min(real, g.hp) + (kill ? 22 : 0) + wet;
    }
    if (chain) for (const s of this.sacks) if (Math.hypot(s.x - x, s.y - 4 - y) < r + 6) sum += this.worth(s.x, s.y - 4, BLAST.sack!, me, false) * 0.8;
    return sum;
  }

  /** Abstand zum nächsten Gegner, damit auch Fehlschüsse in die richtige Richtung gehen. */
  private far(x: number, y: number): number {
    let least = 400;
    for (const g of this.gnomes) if (!g.gone && g.team !== this.turn) least = Math.min(least, Math.hypot(g.x - x, g.y - 7 - y));
    return least;
  }

  /** Probiert Standorte, Waffen, Winkel und Kräfte durch; gibt zwischendurch ab, damit kein Bild ruckelt. */
  private *think(roam: boolean): Generator<void, Plan> {
    const g = this.gnomes[this.active]!;
    const { skill, random } = this.o;
    const stock = this.stock[this.turn];
    const spots: { x: number; y: number; dir: number; bonus: number }[] = [{ x: g.x, y: g.y, dir: 0, bonus: g.y > this.water - 18 ? -20 : 0 }];
    if (roam) for (const dir of [-1, 1]) {
      const b: Body = { ...g };
      let hops = 0;
      let gift = 0;
      const seen = new Set<Crate>();
      for (let i = 1; i <= [120, 200, 280][skill]!; i++) {
        const jump = this.wantsHop(b);
        if (jump && ++hops > 6) break;
        this.walk(b, dir, jump);
        if (jump) b.stuck = 0;
        this.cost += 12;
        if (b.y > this.water - 2 || b.hard > 3.5) break;
        for (const c of this.crates) if (Math.abs(c.x - b.x) < 9 && Math.abs(c.y - b.y) < 12 && !seen.has(c)) {
          seen.add(c);
          gift += c.kind === "herz" && g.hp > HP ? 4 : 16;
          if (!b.air) spots.push({ x: b.x, y: b.y, dir, bonus: gift });
        }
        if (i % 50 === 0 && !b.air) spots.push({ x: b.x, y: b.y, dir, bonus: gift - i * 0.015 + (this.turns >= WET - 3 ? clamp((g.y - b.y) * 0.3, -15, 15) : 0) - (b.y > this.water - 18 ? 20 : 0) });
      }
      yield;
    }
    // Nur die aussichtsreichsten Plätze genau prüfen; der eigene steht immer vorn.
    spots.splice(1, spots.length, ...spots.slice(1).sort((a, b) => b.bonus - a.bonus).slice(0, [1, 3, 5][skill]));
    let best: Plan = { x: g.x, dir: 0, weapon: "kanne", face: g.face, angle: 0.7, power: 0.5, value: -Infinity, walked: false };
    // Die leichte Stufe schätzt ihre Möglichkeiten nur grob ein.
    const blur = [34, 7, 0][skill]!;
    // Lust auf Abwechslung: Eine seltene Waffe reizt in diesem Zug besonders.
    const whim = WEAPONS[3 + Math.floor(random() * 6)]!;
    const offer = (spot: (typeof spots)[number], weapon: Weapon, face: 1 | -1, angle: number, power: number, value: number) => {
      // Vorräte nur für lohnende Schüsse hergeben
      const total = value + spot.bonus - (stock[weapon] < 9 ? 5 : 0) + (weapon === whim && value > 12 ? 22 : 0) + random() * blur;
      if (total > best.value) best = { x: spot.x, dir: spot.dir, weapon, face, angle, power, value: total, walked: false };
    };
    const fly = (spot: (typeof spots)[number], face: 1 | -1, angle: number, power: number, weapon: Weapon): Shot | null => {
      const s = this.launch({ x: spot.x, y: spot.y, vx: 0, vy: 0, air: false, face, stuck: 0, hard: 0, angle }, weapon, power);
      let end: Blast = null;
      for (let n = 0; n < 420 && !end; n++) {
        end = this.step(s, true);
        this.cost++;
        if (s.mode === 1 && (weapon === "kartoffel" || weapon === "kuerbis")) end = "knall";
      }
      return end === "knall" ? s : null;
    };
    const direct = (["kanne", "bienen", "topfregen"] as const).filter((w) => stock[w] > 0);
    const lobbed = (["kartoffel", "kuerbis"] as const).filter((w) => stock[w] > 0);
    const aim = (spot: (typeof spots)[number], face: 1 | -1, angle: number, power: number) => {
      const s = fly(spot, face, angle, power, "kanne");
      if (s) {
        const miss = -this.far(s.x, s.y) * 0.06;
        for (const w of direct) {
          let value = 0;
          if (w === "kanne") value = this.worth(s.x, s.y, BLAST.kanne!, spot);
          else if (w === "bienen") value = this.far(s.x, s.y) < 60 ? 25 : 0;
          else for (const k of [-2, -1, 0, 1, 2]) {
            let y = 0;
            while (y < this.water && !this.solid(s.x + k * 13, y)) y += 2;
            value += this.worth(s.x + k * 13, y, BLAST.topf!, spot, false) * 0.8;
          }
          offer(spot, w, face, angle, power, value + miss);
        }
      }
      const p = fly(spot, face, angle, power, "kartoffel");
      if (p) for (const w of lobbed) offer(spot, w, face, angle, power, this.worth(p.x, p.y, BLAST[w]!, spot) * 0.95 - this.far(p.x, p.y) * 0.07);
    };
    const [angles, powers] = [roam ? 10 : 17, roam ? 7 : 12];
    for (const spot of spots) {
      for (const face of [-1, 1] as const) {
        if (!this.gnomes.some((o) => o.team !== this.turn && !o.gone && (o.x - spot.x) * face > -12)) continue;
        const rakes = { ...g, x: spot.x, y: spot.y, face };
        let hit = 0;
        for (const o of this.gnomes) if (o !== g && !o.gone && this.raked(rakes, o)) hit += (o.team === this.turn ? -1.5 : 1) * (24 + (o.hp <= 24 ? 22 : 0) + (this.water - o.y < 45 ? 14 : 0));
        if (hit > 0) offer(spot, "harke", face, 0, 1, hit + 6);
        if (stock.karre > 0) {
          const s = fly(spot, face, 0, 1, "karre");
          if (s) offer(spot, "karre", face, 0, 1, this.worth(s.x, s.y, BLAST.karre!, spot));
        }
        for (let a = 0; a < angles; a++) {
          const angle = -0.6 + (a / (angles - 1)) * 2.05;
          for (let k = 0; k < powers; k++) {
            aim(spot, face, angle, 0.12 + (k / (powers - 1)) * 0.86);
            yield;
          }
          for (const w of ["maulwurf", "sprenger"] as const) {
            if (stock[w] <= 0 || spot.dir || a % 2) continue;
            for (const power of [0.35, 0.65, 0.95]) {
              const s = fly(spot, face, angle, power, w);
              yield;
              if (s && w === "maulwurf") offer(spot, w, face, angle, power, this.worth(s.x, s.y, BLAST.maulwurf!, spot));
              else if (s) offer(spot, w, face, angle, power, this.far(s.x, s.y) < 26 && Math.hypot(spot.x - s.x, spot.y - s.y) > 60 ? 27 : 0);
            }
          }
          yield;
        }
      }
    }
    // Den besten Schuss verfeinern
    const { x, dir, face, angle, power } = best;
    const spot = spots.find((s) => s.x === x && s.dir === dir)!;
    if (skill > 0 && best.weapon !== "harke" && best.weapon !== "karre") for (let i = -2; i <= 2; i++) {
      for (let k = -2; k <= 2; k++) {
        aim(spot, face, clamp(angle + i * 0.045, -1.3, 1.5), clamp(power + k * 0.03, 0.08, 1));
        yield;
      }
    }
    const error = BOT_ERROR[skill] * 0.93 ** this.tries[this.turn]!;
    best.angle = clamp(best.angle + (random() * 2 - 1) * error, -1.3, 1.5);
    best.power = clamp(best.power + (random() * 2 - 1) * error * 0.8, 0.08, 1);
    return best;
  }

  // ---- Bild ----

  /** Malt den geänderten Teil des Geländes neu. */
  private paintSoil(): HTMLCanvasElement {
    if (!this.ground) {
      this.ground = document.createElement("canvas");
      this.ground.width = W;
      this.ground.height = H;
    }
    if (!this.dirty) return this.ground;
    const [x0, y0, x1, y1] = [Math.max(0, this.dirty[0]), Math.max(0, this.dirty[1]), Math.min(W, this.dirty[2]), Math.min(H, this.dirty[3])];
    this.dirty = null;
    const g = this.ground.getContext("2d")!;
    const { soil } = GARDENS[this.garden]!;
    const rgb = [soil[0], soil[2], soil[3], soil[4], soil[5], soil[6], soil[1]].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    const img = g.createImageData(x1 - x0, y1 - y0);
    const at = (x: number, y: number) => (x < 0 || x >= W || y >= H ? 1 : y < 0 ? 0 : this.soil[y * W + x]!);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const m = at(x, y);
      if (!m) continue;
      let c = rgb[m - 1]!;
      let light = 1;
      if (m === 1) {
        // Steinchen und Krümel in der Erde
        const cell = (Math.floor(x / 9) * 37 + Math.floor(y / 7) * 61) % 11;
        if (cell < 3 && x % 9 > 2 + cell && x % 9 < 7 && y % 7 > 2 && y % 7 < 5) c = rgb[6]!;
        else if ((x * 7 + y * 13) % 17 === 0) light = 1.12;
        light *= 1 - Math.max(0, y - 170) * 0.003;
      } else if (m === 4) light = y % 12 === 0 || (x + (Math.floor(y / 12) % 2) * 9) % 18 === 0 ? 0.72 : y % 12 === 1 ? 1.14 : 1;
      else if (m === 5) light = (x * 3 + (y >> 1) * 7) % 13 < 2 ? 0.84 : 1;
      // Dunkle Kante an Löchern und unter Überhängen
      if (m !== 3 && m !== 6 && (!at(x, y + 1) || !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1))) light *= 0.62;
      else if (m !== 3 && m !== 6 && (!at(x, y + 2) || !at(x, y + 3))) light *= 0.82;
      const i = ((y - y0) * (x1 - x0) + x - x0) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = c[k]! * light;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, x0, y0);
    return this.ground;
  }

  draw(g: CanvasRenderingContext2D): void {
    const garden = GARDENS[this.garden]!;
    this.back.draw(g, this.garden, (b) => {
      sky(b, garden.sky, 200);
      rect(b, garden.sky[4]!, 0, 200, W, 40);
      garden.far(b);
    });
    if (!garden.night && garden.wind !== 0) for (let i = 0; i < 4; i++) {
      const x = ((((i * 97 + this.tick * this.wind * 0.05) % (W + 60)) + W + 60) % (W + 60)) - 40;
      rect(g, garden.sky[4]!, x + 2, 35 + i * 12, 34, 5);
      rect(g, "#ffffff", x, 32 + i * 12, 34, 6);
      rect(g, "#ffffff", x + 7, 28 + i * 12, 18, 5);
    }
    g.save();
    if (this.shake) g.translate(Math.round(Math.sin(this.tick * 2.1) * this.shake * 0.2), Math.round(Math.cos(this.tick * 1.7) * this.shake * 0.2));
    g.drawImage(this.paintSoil(), 0, 0);
    if (garden.weather) {
      const [color, fall, drift] = garden.weather;
      for (let i = 0; i < 26; i++) {
        const x = i * 67 + this.tick * (this.wind * 0.12 + drift * Math.sin(i)) + Math.sin(this.tick / 30 + i) * 6;
        const y = i * 43 + this.tick * fall * (0.7 + (i % 4) * 0.2);
        if (garden.night && (this.tick + i * 13) % 90 < 40) continue;
        rect(g, color, ((x % W) + W) % W, ((y % 210) + 210) % 210, i % 3 ? 2 : 1, i % 2 ? 2 : 1);
      }
    }
    for (const h of this.hats) if (h.y < this.water) for (let k = 0; k < 5; k++) rect(g, TEAM[h.team], h.x - 4 + k, h.y - 1 - k, 9 - k * 2, 1);
    for (const s of this.sacks) {
      shadow(g, s.x, s.y, 9);
      SACK.draw(g, s.x, s.y - 4);
      if (s.fuse && this.tick % 4 < 2) rect(g, "#ffffff", s.x - 3, s.y - 8, 6, 7);
    }
    for (const c of this.crates) this.drawCrate(g, c);
    this.gnomes.forEach((o, i) => this.drawGnome(g, o, i === this.active));
    for (const s of this.shots) this.drawShot(g, s);
    this.drawWater(g);
    this.fx.draw(g);
    g.restore();
    this.gnomes.forEach((o, i) => this.drawTag(g, o, i === this.active));
    this.drawTop(g);
    const human = this.o.players === 2 || this.turn === 0;
    if (!this.result && human) this.drawHints(g);
    if (this.phase === "rad" && !this.result) this.drawWheel(g);
    if (this.phase === "ende") for (const [i, x] of [[0, W / 2 - 50], [1, W / 2 + 50]] as const) {
      drawNumber(g, this.score[i], x + 3, 83, 10, "#fffdf0");
      drawNumber(g, this.score[i], x, 80, 10, TEAM[i]);
    }
  }

  private drawWater(g: CanvasRenderingContext2D): void {
    const [deep, foam] = GARDENS[this.garden]!.water;
    const y = this.water;
    g.globalAlpha = 0.72;
    for (let x = 0; x < W; x += 4) {
      const wave = Math.round(Math.sin(x / 13 + this.tick / 17) * 1.4 + Math.sin(x / 7 - this.tick / 23));
      rect(g, deep, x, y + wave, 4, H - y + 4);
      rect(g, foam, x, y + wave, 4, 1);
    }
    g.globalAlpha = 0.5;
    for (let i = 0; i < 14; i++) rect(g, foam, (((i * 53 + this.tick * 0.15 * (i % 2 ? 1 : -1)) % W) + W) % W, y + 5 + ((i * 7) % 11), 7, 1);
    g.globalAlpha = 1;
    // Rosa Seerosen zeigen, dass hier Teich ist.
    for (let i = 0; i < 5; i++) {
      const x = 22 + i * 68;
      if (this.solid(x, y + 1)) continue;
      const bob = Math.round(Math.sin(this.tick / 25 + i));
      rect(g, "#4c9c54", x - 5, y + 1 + bob, 11, 2);
      rect(g, "#f4a4c0", x - 1, y - 1 + bob, 3, 2);
    }
  }

  private drawCrate(g: CanvasRenderingContext2D, c: Crate): void {
    if (!c.land) {
      const sway = Math.sin(this.tick / 14) * 2;
      for (let k = 0; k < 7; k++) rect(g, k % 2 ? "#ffffff" : "#e85c7c", c.x + sway - 12 + k * 3.5, c.y - 30 + Math.abs(k - 3) * 1.3, 4, 7 - Math.abs(k - 3));
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) rect(g, "#5a3015", c.x + (s * (11 - k * 1.2)) + sway * (1 - k / 6), c.y - 24 + k * 2, 1, 2);
    } else shadow(g, c.x, c.y, 13);
    rect(g, "#6c3c18", c.x - 7, c.y - 13, 14, 13);
    rect(g, this.tick % 40 < 20 ? "#fff0c4" : "#ffffff", c.x - 6, c.y - 12, 12, 11);
    GIFT_ICON[c.kind].draw(g, c.x, c.y - 6.5);
  }

  private drawGnome(g: CanvasRenderingContext2D, o: Gnome, active: boolean): void {
    if (o.gone) return;
    const party = this.phase === "ende" && !o.air ? Math.abs(Math.sin(this.tick / 8 + o.who)) * 6 : 0;
    const y = o.y - party;
    if (!o.air) shadow(g, o.x, o.y, 11);
    const spin = o.air && Math.abs(o.vx) > 1.4 ? Math.round(this.tick * o.vx * 0.5) : 0;
    const step = active && !o.air && !this.shots.length && Math.floor(o.x / 3) % 2 ? 1 : 0;
    const blink = o.dying && this.tick % 6 < 3;
    GNOMES[o.team]![o.who]!.draw(g, o.x, y - 9.5 - step, { flip: o.face < 0, steps: spin });
    // Augen schauen in Laufrichtung, die Wolke Staub gehört zum Laufen.
    if (!spin) rect(g, "#2a1420", o.x + o.face * 3, y - 10 - step, 1, 1);
    if (blink) rect(g, "#ffffff", o.x - 4, y - 14, 8, 12);
    if (o.helm > 0) HELMET.draw(g, o.x, y - 17);
    if (o.coffee) GIFT_ICON.kaffee.draw(g, o.x - o.face * 8, y - 5);
    if (o.swing) {
      const a = ((o.swing - 11) / 11) * 1.4;
      for (let k = 4; k < 19; k++) rect(g, k > 15 ? "#c4ccd8" : "#b87838", o.x + o.face * Math.cos(a) * k, y - 7 - Math.sin(a) * k, 2, 2);
      rect(g, "#c4ccd8", o.x + o.face * Math.cos(a) * 18 - 1, y - 11 - Math.sin(a) * 18, 3, 9);
    }
    if (active && this.phase === "zug" && !this.result) this.drawAim(g, o);
  }

  /** Waffe in der Hand, Ziellinie und Kraftkeil. */
  private drawAim(g: CanvasRenderingContext2D, o: Gnome): void {
    const cos = Math.cos(o.angle) * o.face;
    const sin = -Math.sin(o.angle);
    const [x, y] = [o.x, o.y - 7];
    if (NO_POWER.includes(this.weapon)) {
      ICON[this.weapon].draw(g, x + o.face * 10, y + 1, { flip: this.weapon === "karre" ? o.face > 0 : o.face < 0 });
      for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) rect(g, "#fffdf0", x + o.face * (20 + k * 6 - i), y - 2 + i, 2, 1), rect(g, "#fffdf0", x + o.face * (20 + k * 6 - i), y + 2 - i, 2, 1);
    } else {
      ICON[this.weapon].draw(g, x + cos * 7, y + sin * 7, { flip: o.face < 0, steps: Math.round(((-o.angle * o.face) / (2 * Math.PI)) * 32) });
      for (let d = 18; d < 46; d += 6) {
        rect(g, "#2a1420", x + cos * d - 1, y + sin * d - 1, 3, 3);
        rect(g, "#fffdf0", x + cos * d - 1, y + sin * d - 1, 2, 2);
      }
      const [cx, cy] = [x + cos * 50, y + sin * 50];
      for (const [dx, dy, w, h] of [[-5, 0, 3, 1], [3, 0, 3, 1], [0, -5, 1, 3], [0, 3, 1, 3], [0, 0, 1, 1]] as const) {
        rect(g, "#2a1420", cx + dx - 1, cy + dy - 1, w + 2, h + 2);
      }
      for (const [dx, dy, w, h] of [[-5, 0, 3, 1], [3, 0, 3, 1], [0, -5, 1, 3], [0, 3, 1, 3], [0, 0, 1, 1]] as const) rect(g, "#ffe27a", cx + dx, cy + dy, w, h);
    }
    if (this.charge === null) return;
    const power = this.charge;
    for (let k = 0; k < 17 * power; k++) {
      const size = 2 + k * 0.4;
      const color = power >= 1 && this.tick % 8 < 4 ? "#ffffff" : k > 12 ? "#e8341c" : k > 7 ? "#ff9a2c" : "#ffe04c";
      rect(g, color, x + cos * (12 + k * 2) - size / 2, y + sin * (12 + k * 2) - size / 2, size, size);
    }
  }

  /** Lebenspunkte und Sprechblase über dem Zwerg. */
  private drawTag(g: CanvasRenderingContext2D, o: Gnome, active: boolean): void {
    if (o.gone || this.result) return;
    const top = o.y - 26 - (o.helm > 0 ? 3 : 0);
    // Am Bildrand rückt das Schild nach innen.
    const mid = clamp(o.x, 9, W - 9);
    const wide = String(o.hp).length * 4 + 3;
    rect(g, "#fffdf0", mid - wide / 2 - 1, top - 4, wide + 2, 9);
    rect(g, TEAM[o.team], mid - wide / 2, top - 3, wide, 7);
    drawNumber(g, o.hp, Math.round(mid - wide / 2) + wide / 2, top + 0.5, 1, "#ffffff");
    if (active && (this.phase === "zug" || this.phase === "rad")) {
      const bob = Math.floor(this.tick / 12) % 2;
      const y = top - 11 + bob;
      for (let k = 0; k < 5; k++) rect(g, "#fffdf0", mid - 5 + k, y + k, 10 - k * 2, 1);
      for (let k = 0; k < 3; k++) rect(g, TEAM[o.team], mid - 3 + k, y + 1 + k, 6 - k * 2, 1);
    }
    if (o.mood) {
      const x = mid > W - 24 ? mid - 13 : mid + 13;
      const y = top - 8;
      rect(g, "#2a1420", x - 6, y - 5, 12, 11);
      rect(g, "#fffdf0", x - 5, y - 4, 10, 9);
      rect(g, "#fffdf0", x - 6, y + 5, 3, 3);
      MOOD[o.mood].draw(g, x, y + 0.5);
    }
  }

  private drawShot(g: CanvasRenderingContext2D, s: Shot): void {
    if (s.y < -4) {
      for (let k = 0; k < 4; k++) rect(g, "#fffdf0", s.x - k, 14 + k, k * 2 + 1, 1);
      rect(g, "#fffdf0", s.x - 1, 18, 3, 4);
      return;
    }
    const heading = Math.round((Math.atan2(s.vy, Math.abs(s.vx)) / (2 * Math.PI)) * 32) * (s.vx < 0 ? -1 : 1);
    if (s.kind === "tropfen") {
      rect(g, "#ffffff", s.x - 1, s.y - 2, 2, 2);
      rect(g, "#4cb0e4", s.x - 1, s.y, 3, 2);
    } else if (s.kind === "biene") {
      rect(g, "#2a1420", s.x - 3, s.y - 1, 6, 4);
      rect(g, "#ffd23c", s.x - 2, s.y - 1, 2, 4);
      rect(g, "#ffd23c", s.x + 1, s.y - 1, 1, 4);
      rect(g, "#e4f4fc", s.x - 2, s.y - (this.tick % 4 < 2 ? 4 : 2), 4, 2);
    } else if (s.kind === "topf") POT.draw(g, s.x, s.y - 3, { steps: Math.floor(s.age / 5) });
    else if (s.kind === "maulwurf" || s.kind === "kanne") ICON[s.kind].draw(g, s.x, s.y, { flip: s.vx < 0, steps: heading });
    else if (s.kind === "karre") ICON.karre.draw(g, s.x, s.y - 4 - (s.age % 6 < 3 ? 1 : 0), { flip: s.vx > 0 });
    else if (s.kind === "sprenger" && s.mode > 0) ICON.sprenger.draw(g, s.x, s.y - 3, { flip: s.mode % 6 < 3 });
    else {
      ICON[s.kind as Weapon].draw(g, s.x, s.y - 2, { steps: Math.floor(s.age / 4) * Math.sign(s.vx) });
      if (s.kind !== "kartoffel" && s.kind !== "kuerbis") return;
      const left = Math.ceil((FUSE - s.age) / 60);
      for (const d of [-1, 1]) drawNumber(g, left, s.x + d, s.y - 14.5, 1, "#2a1420");
      drawNumber(g, left, s.x, s.y - 14.5, 1, "#ffffff");
      if (this.tick % 3 === 0) rect(g, "#ff9a3c", s.x - 1, s.y - 9, 3, 3);
    }
  }

  /** Oben: Lebensbalken beider Teams, dazwischen der Wind und die Runde. */
  private drawTop(g: CanvasRenderingContext2D): void {
    for (const team of [0, 1] as const) {
      const sum = this.gnomes.reduce((n, o) => n + (o.team === team ? Math.min(HP, o.hp) : 0), 0);
      const long = Math.round((sum / (HP * 3)) * 90);
      const x = team ? W - 98 : 6;
      rect(g, "#2a1420", x, 5, 92, 8);
      rect(g, "#5c4a54", x + 1, 6, 90, 6);
      rect(g, TEAM[team], team ? x + 91 - long : x + 1, 6, long, 6);
      rect(g, team ? "#6c94ec" : "#f07858", team ? x + 91 - long : x + 1, 6, long, 2);
      for (const k of [30, 60]) rect(g, "#2a1420", x + 1 + k, 6, 1, 6);
      for (let k = 0; k < GOAL; k++) rect(g, k < this.score[team] ? "#ffe27a" : "#2a1420", team ? x - 7 - k * 7 : x + 94 + k * 7, 7, 5, 5);
    }
    // Windsack
    const blow = Math.abs(this.wind);
    const dir = Math.sign(this.wind);
    rect(g, "#2a1420", W / 2 - 26, 4, 52, 11);
    rect(g, "#fffdf0", W / 2 - 25, 5, 50, 9);
    if (!blow) rect(g, "#a89c94", W / 2 - 3, 9, 6, 1);
    for (let k = 0; k < blow; k++) {
      const x = W / 2 + dir * (4 + k * 3.4 + Math.floor((this.tick / 8) % 3) * 0.7);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) rect(g, k > 3 ? "#e8341c" : "#3c94d8", x - dir * i, 9 + s * i, 2, 1);
    }
    if (blow) rect(g, "#2a1420", W / 2 - 1, 6, 2, 7);
    if ((this.phase === "rad" || this.phase === "zug") && this.clock < 300) {
      const n = Math.max(1, Math.ceil(this.clock / 60));
      drawNumber(g, n, W / 2 + 1, 34, 4, "#fffdf0");
      drawNumber(g, n, W / 2, 33, 4, "#d4301c");
    }
  }

  /** Waffenrad: ein Kranz aus Symbolen, das gewählte groß in der Mitte. */
  private drawWheel(g: CanvasRenderingContext2D): void {
    const list = WEAPONS.filter((w) => this.stock[this.turn][w] > 0);
    const wide = list.length * 19 + 5;
    const x0 = Math.round((W - wide) / 2);
    const y0 = 22;
    rect(g, "#2a1420", x0 - 1, y0 - 1, wide + 2, 28);
    rect(g, TEAM[this.turn], x0, y0, wide, 26);
    rect(g, "#fff3d8", x0 + 2, y0 + 2, wide - 4, 22);
    list.forEach((w, i) => {
      const x = x0 + 12 + i * 19;
      const chosen = w === this.weapon;
      if (chosen) {
        rect(g, "#2a1420", x - 10, y0 - 3, 20, 32);
        rect(g, this.tick % 20 < 10 ? "#ffe27a" : "#ffffff", x - 9, y0 - 2, 18, 30);
      }
      ICON[w].draw(g, x, y0 + 11 - (chosen ? 2 : 0));
      const n = this.stock[this.turn][w];
      if (n < 99) for (let k = 0; k < n; k++) rect(g, "#5a3015", x - n * 1.5 + k * 3, y0 + 20, 2, 2);
    });
  }

  /** Am unteren Rand: was Stick und Knopf gerade bewirken. */
  private drawHints(g: CanvasRenderingContext2D): void {
    if (this.phase !== "rad" && this.phase !== "zug" && this.phase !== "flucht") return;
    const cells = this.phase === "rad" ? ["seite", "waehlen"] : this.phase === "flucht" ? ["laufen", "hopp"] : this.charge !== null ? ["los", "abbruch"] : ["laufen", "zielen", "hopp", "laden", "rad"];
    const wide = cells.length * 31 + 2;
    const x0 = this.turn ? W - wide - 3 : 3;
    rect(g, "#2a1420", x0, 225, wide, 14);
    const arrow = (x: number, y: number, dx: number, dy: number) => {
      for (let k = 0; k < 3; k++) rect(g, "#ffe27a", dx ? x + dx * k - 0.5 : x - 2 + k, dy ? y + dy * k : y - 2 + k, dx ? 1 : 5 - k * 2, dy ? 1 : 5 - k * 2);
    };
    const button = (x: number, down: boolean) => {
      rect(g, TEAM[this.turn], x - 3, 229, 6, 6);
      rect(g, "#ffffff", x - 2, 230, 2, 1);
      if (down) rect(g, "#ffe27a", x - 4, 236, 8, 1);
    };
    cells.forEach((c, i) => {
      const x = x0 + 2 + i * 31;
      rect(g, "#4a3444", x, 226, 29, 12);
      if (c === "seite" || c === "laufen") {
        arrow(x + 6, 232, -1, 0);
        arrow(x + 9, 232, 1, 0);
        if (c === "laufen") {
          // Zwei Stiefel
          for (const [dx, dy] of [[16, 0], [22, -1]] as const) {
            rect(g, "#c98a50", x + dx, 229 + dy, 3, 5);
            rect(g, "#c98a50", x + dx, 233 + dy, 5, 2);
          }
        } else for (const dx of [15, 20, 25]) rect(g, dx === 20 ? "#ffe27a" : "#a89c94", x + dx - 1, 230, 3, 4);
      } else if (c === "zielen") {
        arrow(x + 7, 230, 0, -1);
        arrow(x + 7, 233, 0, 1);
        for (const [dx, dy, w, h] of [[16, 232, 3, 1], [22, 232, 3, 1], [20, 228, 1, 3], [20, 234, 1, 3]] as const) rect(g, "#ffffff", x + dx, dy, w, h);
      } else if (c === "rad") {
        arrow(x + 6, 230, 0, 1);
        button(x + 13, false);
        for (const dx of [18, 22, 26]) rect(g, dx === 22 ? "#ffe27a" : "#a89c94", x + dx - 1, 230, 3, 4);
      } else if (c === "hopp") {
        button(x + 6, false);
        for (const [dx, dy] of [[12, 235], [13, 232], [15, 230], [18, 229], [21, 230], [23, 232], [24, 235]] as const) rect(g, "#ffffff", x + dx, dy, 2, 2);
      } else if (c === "laden") {
        button(x + 6, true);
        for (let k = 0; k < 5; k++) rect(g, k > 3 ? "#e8341c" : k > 1 ? "#ff9a2c" : "#ffe04c", x + 12 + k * 3, 233 - k, 2, 2 + k);
      } else if (c === "waehlen") {
        button(x + 8, false);
        for (const [dx, dy] of [[14, 232], [16, 234], [18, 232], [20, 230], [22, 228]] as const) rect(g, "#8cdc6c", x + dx, dy, 2, 2);
      } else if (c === "los") {
        rect(g, TEAM[this.turn], x + 4, 230, 6, 6);
        arrow(x + 7, 228, 0, -1);
        for (let k = 0; k < 4; k++) rect(g, "#ffe27a", x + 14 + k * 3, 233 - k, 2, 2);
      } else {
        arrow(x + 6, 232, -1, 0);
        arrow(x + 9, 232, 1, 0);
        for (let k = 0; k < 6; k++) {
          rect(g, "#e8341c", x + 16 + k, 229 + k, 2, 1);
          rect(g, "#e8341c", x + 21 - k, 229 + k, 2, 1);
        }
      }
    });
  }

  /** Die Sieger tanzen um die goldene Gießkanne, die Verlierer stecken im Blumentopf und werden gegossen. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    g.imageSmoothingEnabled = false;
    const [a, b] = this.score;
    const winner = a === b ? null : a > b ? 0 : 1;
    sky(g, happy ? ["#5aa2d0", "#7ab6da", "#9acae0", "#bcdce2", "#f4ecc4"] : ["#5c5478", "#7c6c88", "#a48494", "#c8a09c", "#e4c0a4"], 170);
    disc(g, "#fff2b8", 262, 44, 16);
    hills(g, happy ? "#8cc090" : "#84808c", 158, 9, 38, 1);
    for (let x = 0; x < W; x += 13) {
      rect(g, "#f0ead8", x, 138, 8, 40);
      rect(g, "#f0ead8", x + 2, 135, 4, 3);
    }
    rect(g, "#d4ccb8", 0, 150, W, 5);
    rect(g, "#5c9c40", 0, 172, W, H);
    rect(g, "#94cc58", 0, 172, W, 3);
    for (let i = 0; i < 40; i++) rect(g, i % 3 ? "#78b44c" : "#f4a4c0", (i * 47) % W, 180 + ((i * 29) % 56), 3, 2);
    // Sonnenblumen wachsen in den Himmel.
    for (const [x, h] of [[18, 96], [302, 84]] as const) {
      const tall = grow(time, 90) * h;
      rect(g, "#4c8c3c", x - 1, 186 - tall, 4, tall);
      for (let k = 14; k < tall; k += 20) disc(g, "#68a84c", x + (k % 40 < 20 ? 7 : -5), 186 - k, 6, 0.5);
      disc(g, "#f4b82c", x + 1, 184 - tall, 13);
      disc(g, "#7c4c20", x + 1, 184 - tall, 6);
    }
    const losers = winner === null ? [0, 1] : [1 - winner];
    if (winner !== null) {
      // Pokal auf dem Baumstumpf
      rect(g, "#7a4c2c", 64, 176, 44, 26);
      rect(g, "#d8a468", 62, 172, 48, 7);
      g.save();
      g.translate(86, 172 - grow(time) * 22);
      g.scale(4, 4);
      GOLD.draw(g, 0, 0);
      g.restore();
      if (time % 40 < 20) for (const [dx, dy] of [[-22, -34], [24, -40], [8, -52]] as const) rect(g, "#ffffff", 86 + dx, 140 + dy + 10, 3, 3);
      for (let k = 0; k < 3; k++) big(g, GNOMES[winner]![k]!, 42 + k * 44, 226 - hop(time, 20, k * 1.1) + (k === 1 ? 8 : 0), 3, { flip: Math.floor(time / 26 + k) % 2 === 0 });
    }
    // Ausgerechnet die eigene Waffe gießt nun die Verlierer.
    const n = losers.length * 3;
    for (let k = 0; k < n; k++) {
      const x = winner === null ? 40 + k * 48 : 196 + k * 42;
      const y = 214 + (k % 2) * 8;
      const duck = Math.sin(time / 16 + k * 2) * 3;
      g.save();
      g.beginPath();
      g.rect(x - 30, 0, 60, y - 12);
      g.clip();
      big(g, GNOMES[losers[Math.floor(k / 3)]!]![k % 3]!, x, y + 12 + duck, 3);
      g.restore();
      rect(g, "#e08c58", x - 18, y - 13, 36, 8);
      rect(g, "#c46838", x - 15, y - 5, 30, 18);
      rect(g, "#944820", x + 7, y - 5, 8, 18);
      rect(g, "#5a3015", x - 15, y - 14, 30, 2);
    }
    const sweep = winner === null ? 160 + Math.sin(time / 40) * 110 : 236 + Math.sin(time / 34) * 44;
    g.save();
    g.translate(Math.round(sweep), 104);
    g.scale(3, 3);
    ICON.kanne.draw(g, 0, 0, { steps: 3 });
    g.restore();
    for (let i = 0; i < 16; i++) {
      const age = (time * 2 + i * 7) % 62;
      rect(g, i % 3 ? "#7cc8ec" : "#ffffff", sweep + 17 + ((i * 5) % 14) + age * 0.05, 104 + age, 2, 4);
    }
  }
}

const GOLD = new Sprite(["....kkk....", "...k...k..w", "...k...k.ws", "..ggggg.gs.", "k.gGGGgggs.", "k.gGGGggg..", "k.gGggggg..", ".kgGgggd...", "..gggggd...", "..ddddd...."], { k: "#b87c14", g: "#f4bc2c", G: "#fff0a0", d: "#c88c1c", w: "#ffffff", s: "#ffe27a" });

function shadow(g: CanvasRenderingContext2D, x: number, y: number, wide: number): void {
  g.globalAlpha = 0.3;
  rect(g, "#1b0a16", x - wide / 2, y - 1, wide, 2);
  g.globalAlpha = 1;
}
