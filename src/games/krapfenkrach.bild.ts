import type { PlayerIndex } from "../game";
import { disc, pill, rect, RES, TEAM } from "../gfx";
import { at, fade, INK, line, shape, shine, type G } from "../vector";

/** Zeichnungen für Krapfenkrach: Kurven und Verläufe statt Klötzchen. Felder sind 20 × 20, (x, y) ist ihre linke obere Ecke. */
const SIZE = 20;

export interface Look { floor: readonly [string, string]; shadow: string; wall: string; tile: string; oven: string; panel: string }

/** Bodenfliese mit feiner Lichtkante. */
export function paintTile(g: G, color: string, shadow: string, x: number, y: number, n: number, crumbs: boolean): void {
  rect(g, color, x, y, SIZE, SIZE);
  g.globalAlpha = 0.35;
  rect(g, "#ffffff", x, y, SIZE, 0.67);
  rect(g, "#ffffff", x, y, 0.67, SIZE);
  rect(g, shadow, x, y + SIZE - 0.67, SIZE, 0.67);
  rect(g, shadow, x + SIZE - 0.67, y, 0.67, SIZE);
  // Mehlstaub und Krümel
  if (crumbs) for (let i = 0; i < 3; i++) if ((n * 7 + i * 5) % 4 === 0) disc(g, i % 2 ? shadow : "#ffffff", x + 2 + ((n * 11 + i * 7) % 16), y + 3 + ((n * 5 + i * 9) % 14), i ? 0.8 : 1.8, i ? 0.6 : 0.8);
  g.globalAlpha = 1;
}

/** Weicher Schatten, den etwas Hohes auf das Feld darunter wirft. */
export function paintShade(g: G, x: number, y: number): void {
  g.fillStyle = fade(g, 0, y, 0, y + 6, "rgb(50 20 40 / 0.34)", "rgb(50 20 40 / 0)");
  g.fillRect(x, y, SIZE, 6);
}

export function paintFloor(g: G, sign: string, x: number, y: number): void {
  if (sign === "g") {
    rect(g, "#e3f2fb", x, y, SIZE, SIZE);
    pill(g, fade(g, x, y, x + SIZE, y + SIZE, "#ffffff", "#e6f4fc", "#f6fbff"), x + 0.5, y + 0.5, 19, 19, 3);
    line(g, "#ffffff", 1.6, [x + 4, y + 11], [x + 10, y + 5]);
    line(g, "#ffffff", 1, [x + 8, y + 12], [x + 11, y + 9]);
    for (const [dx, dy, c, a] of [[14, 5, "#ff9ab0", 0.5], [5, 15, "#9ad6a8", 2], [13, 14, "#ffd86a", 1.2]] as const) line(g, c, 1, [x + dx, y + dy], [x + dx + Math.cos(a) * 1.8, y + dy + Math.sin(a) * 1.8]);
  } else if (sign === "L") {
    pill(g, "#5a3015", x + 1, y + 1, 18, 18, 3);
    pill(g, fade(g, x, y, x, y + SIZE, "#ffdf8a", "#c9963c", "#9a6a20"), x + 1.7, y + 1.7, 16.6, 16.6, 2.5);
    pill(g, "#241e2c", x + 4, y + 4, 12, 12, 1.5);
    for (const dy of [6.5, 9.5, 12.5]) pill(g, "#6a6278", x + 4.5, y + dy, 11, 1.2, 0.6);
  } else if (sign) {
    const flat = sign === ">" || sign === "<";
    rect(g, "#544c60", x, y, SIZE, SIZE);
    g.fillStyle = flat ? fade(g, 0, y, 0, y + SIZE, "#3c3547", "#675e74", "#3c3547") : fade(g, x, 0, x + SIZE, 0, "#3c3547", "#675e74", "#3c3547");
    g.fillRect(x, y, SIZE, SIZE);
    for (const d of [0, 17]) {
      rect(g, "#8f8a9e", flat ? x : x + d, flat ? y + d : y, flat ? SIZE : 3, flat ? 3 : SIZE);
      rect(g, "#d6d2e0", flat ? x : x + d + 0.33, flat ? y + d + 0.33 : y, flat ? SIZE : 0.9, flat ? 0.9 : SIZE);
    }
  }
}

export function paintOven(g: G, look: Look, x: number, y: number): void {
  at(g, x, y, () => {
    pill(g, "#1c1420", 0.2, 0.4, 19.6, 19.4, 2.6);
    pill(g, fade(g, 0, 0, 0, 20, look.panel, look.oven, look.oven), 0.9, 1, 18.2, 18, 2);
    // Herdplatte mit Lichtkante, darunter die Knöpfe
    pill(g, fade(g, 0, 1, 0, 4, "rgb(255 255 255 / 0.65)", "rgb(255 255 255 / 0.06)"), 1.4, 1.3, 17.2, 2.6, 1.3);
    for (const dx of [4.6, 10, 15.4]) {
      disc(g, "#1c142080", dx, 5.9, 1.5);
      disc(g, "#f3ead8", dx, 5.5, 1.3);
      line(g, "#6b5a50", 0.5, [dx, 5.5], [dx, 4.5]);
    }
    pill(g, "#140d18", 2.8, 9.3, 14.4, 8.2, 2);
    pill(g, fade(g, 0, 8, 0, 9.4, "#fffdf0", "#a59c90"), 4, 7.8, 12, 1.2, 0.6);
  });
}
/** Flackernde Glut hinter der Ofenscheibe. */
export function drawGlow(g: G, x: number, y: number, n: number, tick: number): void {
  at(g, x, y, () => {
    const beat = Math.sin(tick / 9 + n * 1.7);
    const f = g.createRadialGradient(10, 17, 0.5, 10, 16, 8);
    f.addColorStop(0, "#ffe08a");
    f.addColorStop(0.35, `rgb(255 ${Math.round(130 + beat * 25)} 60)`);
    f.addColorStop(1, "rgb(150 30 20 / 0.15)");
    pill(g, f, 3.4, 10, 13.2, 7, 1.6);
    for (const dx of [6, 10, 14]) {
      const h = 2.6 + Math.sin(tick / 5 + n + dx * 2) * 1.1;
      g.fillStyle = "#ffcf5a";
      g.beginPath();
      g.moveTo(dx - 1.5, 17);
      g.quadraticCurveTo(dx - 1.2, 17 - h * 0.7, dx, 17 - h);
      g.quadraticCurveTo(dx + 1.2, 17 - h * 0.7, dx + 1.5, 17);
      g.fill();
    }
    g.globalAlpha = 0.3;
    line(g, "#ffffff", 0.8, [5, 12.5], [7, 10.9]);
    g.globalAlpha = 1;
  });
}

export function paintSack(g: G, x: number, y: number, flip: boolean): void {
  at(g, x, y, () => {
    disc(g, "rgb(50 20 40 / 0.25)", 10.8, 17.6, 8.6, 2);
    if (flip) {
      g.translate(SIZE, 0);
      g.scale(-1, 1);
    }
    // Zipfel, Schnur, Bauch
    shape(g, "#e6c999", "M7.2 4.6 C5.6 2.6 6 1.4 7.4 1.9 C8.6 1 9.6 2.2 10.3 1.3 C11.4 .9 12 2 13 1.7 C14.3 1.8 13.8 3.4 12.6 4.8 Z", INK, 0.8);
    shape(g, shine(g, 9, 11, 10, "#fbe9c4", "#e2c18e", "#b98d58"), "M7.3 4.9 C4 6.5 1.8 10 2 14.2 C2.1 17.4 4 18.5 10 18.5 C16 18.5 17.9 17.4 18 14.2 C18.2 10 16 6.5 12.7 4.9 C11 5.6 9 5.6 7.3 4.9 Z", INK, 0.9);
    line(g, "#a5502c", 1.1, [7.1, 4.8], [10, 5.4], [12.9, 4.8]);
    line(g, "#a87c48", 0.6, [5, 9.2], [4, 12.5]);
    line(g, "#a87c48", 0.6, [15.4, 9], [16.2, 11.6]);
    // Ähre als Aufdruck
    line(g, "#8a5a34", 0.7, [10, 16], [10, 9.6]);
    for (const dy of [10.2, 12, 13.8]) for (const s of [-1, 1]) {
      g.fillStyle = "#8a5a34";
      g.beginPath();
      g.ellipse(10 + s * 1.6, dy, 1.5, 0.75, s * -0.6, 0, 7);
      g.fill();
    }
  });
}

export function paintCrate(g: G, x: number, y: number): void {
  at(g, x, y, () => {
    disc(g, "rgb(50 20 40 / 0.25)", 10.8, 18, 9, 1.8);
    pill(g, "#4a2a14", 1.4, 1.8, 17.2, 16.9, 2);
    for (let i = 0; i < 3; i++) pill(g, fade(g, 0, 2.5 + i * 5.3, 0, 7.5 + i * 5.3, "#e0a866", "#b87a42"), 2.2, 2.6 + i * 5.3, 15.6, 4.7, 0.8);
    line(g, "#7c4b22", 3.6, [4.6, 15.8], [15.4, 4.8]);
    line(g, "#cf9452", 2.5, [4.6, 15.8], [15.4, 4.8]);
    for (const dx of [2.2, 14.6]) {
      pill(g, "#7c4b22", dx, 2.3, 3.4, 16, 0.8);
      pill(g, fade(g, dx, 0, dx + 3, 0, "#e8b070", "#b0733c"), dx + 0.3, 2.5, 2.7, 15.5, 0.7);
      for (const dy of [4.4, 16]) disc(g, "#5a3818", dx + 1.65, dy, 0.55);
    }
  });
}

const PAPERS = [["#f0503a", "#b3200f", "#ffe27a"], ["#46b577", "#1f6b40", "#fffdf0"], ["#7aaeff", "#2350b8", "#fffdf0"], ["#ffb8d4", "#c0648e", "#d4301c"]] as const;
export function paintGift(g: G, x: number, y: number, n: number): void {
  const [light, dark, ribbon] = PAPERS[n % 4]!;
  at(g, x, y, () => {
    disc(g, "rgb(50 20 40 / 0.25)", 10.8, 17.8, 8.4, 1.8);
    pill(g, INK, 2.1, 6.1, 15.8, 12.6, 1.8);
    pill(g, fade(g, 2, 7, 18, 18, light, dark), 2.9, 7, 14.2, 11, 1.2);
    for (const [dx, dy] of [[5, 12], [7, 15.5], [14, 11.5], [15.3, 15.6]] as const) disc(g, "rgb(255 255 255 / 0.4)", dx, dy, 0.8);
    rect(g, ribbon, 8.7, 7, 2.6, 11);
    pill(g, INK, 1.2, 4.6, 17.6, 4.6, 1.6);
    pill(g, light, 2, 5.4, 16, 3, 1);
    rect(g, ribbon, 8.7, 5.4, 2.6, 3);
    for (const s of [-1, 1]) {
      g.fillStyle = ribbon;
      g.strokeStyle = INK;
      g.lineWidth = 0.7;
      g.beginPath();
      g.ellipse(10 + s * 2.7, 3.4, 2.7, 1.6, s * -0.45, 0, 7);
      g.fill();
      g.stroke();
    }
    disc(g, INK, 10, 4.3, 1.7);
    disc(g, ribbon, 10, 4.3, 1.1);
  });
}

export function paintTray(g: G, x: number, y: number): void {
  at(g, x, y, () => {
    pill(g, "#3c3648", 0.2, 0.4, 19.6, 19.4, 2.4);
    pill(g, fade(g, 0, 0, 20, 20, "#f2f0f8", "#a9a5b6", "#d8d5e2"), 0.9, 0.9, 18.2, 17.4, 2);
    pill(g, fade(g, 0, 3, 0, 16, "#565064", "#837d94"), 3, 3, 14, 13, 1.4);
    line(g, "rgb(255 255 255 / 0.45)", 1, [5, 11], [11, 5]);
    for (const [dx, dy] of [[2, 2], [18, 2], [2, 17.3], [18, 17.3]] as const) disc(g, "#6b6474", dx, dy, 0.55);
  });
}

export function paintKettle(g: G, x: number, y: number): void {
  at(g, x, y, () => {
    disc(g, "rgb(50 20 40 / 0.3)", 10.8, 17.8, 9, 2);
    for (const dx of [0.9, 19.1]) {
      g.strokeStyle = "#5a2c14";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(dx, 9.3, 2, 0, 7);
      g.stroke();
    }
    shape(g, fade(g, 1.5, 0, 18.5, 0, "#a5551f", "#ffc98a", "#d07f38", "#8a4218"), "M1.6 4.4 L1.9 12 C2.2 16.8 5 18.9 10 18.9 C15 18.9 17.8 16.8 18.1 12 L18.4 4.4 Z", "#4a2010", 0.9);
    line(g, "rgb(255 255 255 / 0.55)", 1.1, [5.2, 8], [5.4, 13]);
    disc(g, "#4a2010", 10, 4.4, 9, 3.3);
    disc(g, "#f0b070", 10, 4.1, 8.5, 2.9);
  });
}
/** Marmelade im Kessel; hot: gleich kocht sie über. */
export function drawBrew(g: G, x: number, y: number, tick: number, hot: boolean): void {
  at(g, x, y, () => {
    const lift = hot ? Math.sin(tick / 3) * 0.5 + 0.9 : 0;
    disc(g, hot && tick % 8 < 4 ? "#f0406a" : "#a80f3a", 10, 4.2 - lift, 7.6, 2.4 + lift * 0.3);
    disc(g, "rgb(255 150 175 / 0.6)", 7.6, 3.5 - lift, 2.8, 0.6);
    for (let i = 0; i < (hot ? 6 : 3); i++) {
      const age = ((tick + i * 23) % 46) / 46;
      disc(g, "#e8476a", 4.5 + ((i * 47) % 11), 4 - lift - (hot ? age * 5 : 0), (hot ? 1.7 : 1.3) * Math.sin(age * Math.PI));
    }
  });
}

/** Kärtchen, auf dem ein Extra liegt. */
export function paintCard(g: G, x: number, y: number): void {
  at(g, x, y, () => {
    disc(g, "rgb(50 20 40 / 0.28)", 10.6, 18, 8, 1.6);
    pill(g, "#7a4618", 1.6, 1.4, 16.8, 16.8, 4);
    pill(g, fade(g, 0, 2, 0, 18, "#ffd873", "#e0982c"), 2.2, 2, 15.6, 15.6, 3.5);
    pill(g, fade(g, 0, 3, 0, 17, "#ffffff", "#fff0cf"), 3.5, 3.3, 13, 13, 2.5);
  });
}

export function paintWall(g: G, look: Look, w: number, h: number, lights: boolean, stripes: boolean): void {
  rect(g, look.wall, 0, 0, w, h);
  const brick = (x: number, y: number, bw: number, bh: number, odd: boolean) => {
    pill(g, stripes && odd ? look.wall : look.tile, x, y, bw, bh, 1.6);
    pill(g, "rgb(255 255 255 / 0.2)", x + 0.8, y + 0.6, bw - 1.6, 1, 0.5);
  };
  for (let x = 0; x < w; x += 20) for (const y of [0, h - 10]) brick(x + 0.7, y + 1, 18.6, 7.6, x % 40 > 0);
  for (let y = 10; y < h - 10; y += 20) for (const x of [0, w - 10]) brick(x + 1, y + 0.7, 7.6, 18.6, y % 40 === 10);
  pill(g, "#2a1420", 9, 9, w - 18, h - 18, 1.5);
  if (!lights) return;
  for (let i = 0; i < 24; i++) {
    const [x, y] = [7.5 + i * 13, 5.5 + (i % 2)];
    line(g, "#2a1420", 0.5, [x, y], [x + 13, 5.5 + ((i + 1) % 2)]);
    const c = ["#ffe27a", "#ff7a52", "#7fd4ea"][i % 3]!;
    g.globalAlpha = 0.3;
    disc(g, c, x, y + 0.5, 3.4);
    g.globalAlpha = 1;
    disc(g, c, x, y + 0.5, 1.6);
  }
}

/** Krapfen um (x, y). hot: 0 ruhig bis 1 kurz vor dem Platzen. */
export function drawKrapfen(g: G, x: number, y: number, scale: number, { chili = false, flash = false } = {}): void {
  at(g, x, y, () => {
    g.scale(scale, scale);
    disc(g, INK, 0, 0, 8.3, 7.5);
    g.fillStyle = shine(g, 0, 0, 8, "#f6b866", "#d98a3a", "#a35a1e");
    g.beginPath();
    g.ellipse(0, 0, 7.5, 6.7, 0, 0, 7);
    g.fill();
    // Heller Rand vom Ausbacken
    shape(g, "#ffe3ad", "M-7.5 .2 C-5 2.9 5 2.9 7.5 .2 L7.3 1.9 C5 4.6 -5 4.6 -7.3 1.9 Z");
    // Zuckerguss, scharf mit Chili
    shape(g, chili ? "#ff6a4a" : "#fffaf0", "M-6.6 -1.4 C-6.4 -5 -3 -6.6 0 -6.6 C3 -6.6 6.4 -5 6.6 -1.4 C5.9 .6 4.6 -.6 3.6 .4 C2.4 1.6 1.4 -.2 0 .7 C-1.4 1.7 -2.4 -.2 -3.6 .5 C-4.8 1.2 -6 .4 -6.6 -1.4 Z");
    disc(g, "#8f0c30", 0.6, -3.5, 2.2, 1.4);
    disc(g, "#d8234f", 0.4, -3.8, 1.5, 0.8);
    if (chili) for (const [dx, dy, a] of [[-3.8, -2.6, 0.6], [3.9, -2.4, 2.4], [-0.6, -1.1, 0.1]] as const) line(g, "#8f1206", 0.9, [dx, dy], [dx + Math.cos(a) * 1.4, dy + Math.sin(a) * 1.4]);
    line(g, "rgb(255 255 255 / 0.85)", 1.1, [-4.7, -3], [-3, -4.7]);
    if (flash) {
      g.globalAlpha = 0.6;
      disc(g, "#ff2a4a", 0, 0, 7.8, 7);
      g.globalAlpha = 1;
    }
  });
}

/** Marmelade auf allen nassen Feldern als eine zusammenhängende Lache. wet: Rest je Feld, 0 = trocken. */
export function drawJam(g: G, wet: readonly number[], cols: number, ox: number, oy: number): void {
  const layer = (color: string, grow: number, shift: number) => {
    g.fillStyle = color;
    g.beginPath();
    wet.forEach((n, i) => {
      if (!n) return;
      const r = Math.max(0.5, 8.6 * Math.min(1, 0.25 + n / 9) + grow);
      const cx = ox + ((i % cols) + 0.5) * SIZE + shift;
      const cy = oy + (Math.floor(i / cols) + 0.5) * SIZE + shift;
      const blob = (x: number, y: number, br: number) => {
        g.moveTo(x + br, y);
        g.arc(x, y, br, 0, Math.PI * 2);
      };
      blob(cx, cy, r);
      const half = r * 0.86;
      if ((i + 1) % cols && wet[i + 1]) g.rect(cx, cy - half, SIZE, half * 2);
      if (wet[i + cols]) g.rect(cx - half, cy, half * 2, SIZE);
      if ((i + 1) % cols && wet[i + 1] && wet[i + cols] && wet[i + cols + 1]) g.rect(cx, cy, SIZE, SIZE);
      // Kleckse am Rand, je Feld anders
      for (let k = 0; k < 4; k++) {
        const a = ((i * 37 + k * 90 + ((i * 13 + k * 29) % 40)) / 180) * Math.PI;
        blob(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82, r * (0.2 + ((i + k * 3) % 4) * 0.06));
      }
    });
    g.fill();
  };
  layer("#7a0a2c", 0.9, 0.5);
  layer("#c4164a", 0, 0);
  wet.forEach((n, i) => {
    if (n < 5) return;
    const x = ox + (i % cols) * SIZE;
    const y = oy + Math.floor(i / cols) * SIZE;
    disc(g, "#ec4a74", x + 8 + ((i * 5) % 4), y + 8 + ((i * 3) % 4), 4.4, 3.2);
    disc(g, "#ffc4d2", x + 6 + ((i * 7) % 5), y + 6 + ((i * 5) % 4), 1.7, 0.9);
    disc(g, "#8f0c36", x + 13 - ((i * 3) % 5), y + 14 - ((i * 7) % 3), 0.9);
  });
}

export interface Pose { dir: readonly [number, number]; step: number; apron?: boolean; cream?: boolean; jump?: boolean }

/** Bäcker, die Füße auf (x, y). Rot trägt eine hohe Haube, Blau eine flache Mütze. */
export function drawBaker(g: G, team: PlayerIndex, x: number, y: number, scale: number, { dir, step, apron, cream, jump }: Pose): void {
  const color = TEAM[team];
  const dark = ["#94190b", "#14307a"][team]!;
  const swing = Math.sin(step / 4.5);
  const [dx, dy] = dir;
  const back = dy < 0;
  const look = dx * 1.9;
  at(g, Math.round(x * RES) / RES, Math.round(y * RES) / RES, () => {
    g.scale(scale, scale);
    const bob = Math.abs(swing) * 0.7;
    // Schuhe
    for (const s of [-1, 1]) {
      const stride = swing * s * 2;
      disc(g, INK, s * 2.9 + dx * stride * 0.8, -1.5 - (jump ? 1 : Math.max(0, stride) * 0.7) + (dx ? 0 : stride * 0.3), 2.7, 1.8);
    }
    g.translate(0, -bob);
    const arm = (s: number) => {
      const lift = jump ? -5.5 : swing * s * 1.5;
      line(g, INK, 3.9, [s * 4.6, -7.6], [s * 6.6, -5.4 + lift]);
      line(g, "#fffdf0", 2.5, [s * 4.6, -7.6], [s * 6.6, -5.4 + lift]);
      disc(g, INK, s * 6.9, -4.6 + lift, 1.9);
      disc(g, "#f6c29a", s * 6.9, -4.6 + lift, 1.35);
    };
    if (back) for (const s of [-1, 1]) arm(s);
    // Kittel und Schürze
    pill(g, INK, -5.8, -10.4, 11.6, 9, [4, 4, 3.4, 3.4]);
    pill(g, fade(g, 0, -10, 0, -2, "#ffffff", "#e8dccb"), -5, -9.7, 10, 7.6, [3.4, 3.4, 2.8, 2.8]);
    if (back) {
      rect(g, color, -5, -5.9, 10, 1.3);
      for (const s of [-1, 1]) line(g, color, 1.2, [0, -5.2], [s * 1.9, -3.1]);
    } else {
      pill(g, fade(g, 0, -8, 0, -2, color, dark), -3.5 + look * 0.5, -7.6, 7, 5.6, [1, 1, 2.2, 2.2]);
      disc(g, "rgb(255 255 255 / 0.85)", look * 0.6, -4.6, 1, 0.8);
      if (apron) {
        pill(g, "#fffdf0", -4.4, -8.2, 8.8, 6.4, 1.8);
        for (const k of [-3.2, -0.9, 1.4]) rect(g, "#4a86f0", k, -8, 1.5, 6);
      }
      for (const s of [-1, 1]) arm(s);
    }
    // Kopf
    disc(g, INK, 0, -14, 6.5, 5.9);
    disc(g, "#f6c29a", 0, -14, 5.75, 5.15);
    if (back) {
      g.fillStyle = "#8a4a1c";
      g.beginPath();
      g.ellipse(0, -14, 5.75, 5.15, 0, 0, 7);
      g.fill();
      disc(g, "#a8622c", -1.6, -14.8, 2, 2.4);
      pill(g, "#f6c29a", -2.6, -10.3, 5.2, 1.4, 0.7);
    } else {
      for (const s of [-1, 1]) {
        disc(g, "#f0937a", s * 3.7 + look * 0.7, -12.4, 1.15, 0.8);
        const ex = s * 2.15 + look;
        if (jump) line(g, INK, 0.9, [ex - 1, -14], [ex, -15], [ex + 1, -14]);
        else {
          disc(g, "#ffffff", ex, -14.4, 1.35, 1.75);
          disc(g, INK, ex + dx * 0.45, -14.2 + dy * 0.3, 0.9, 1.25);
          disc(g, "#ffffff", ex + dx * 0.45 - 0.3, -14.8, 0.35);
        }
        // Schnauzbart
        g.fillStyle = ["#8a4a1c", "#4a2c20"][team]!;
        g.beginPath();
        g.ellipse(s * 1.5 + look * 1.1, -11.2, 1.9, 0.85, s * 0.3, 0, 7);
        g.fill();
      }
      disc(g, "#e8987a", look * 1.35, -12.5, 1.15, 0.95);
    }
    if (team === 0) {
      shape(g, "#ffffff", "M-4.9 -17.4 C-8.4 -19.4 -7.2 -23.6 -3.9 -22.9 C-2.8 -25.5 2.8 -25.5 3.9 -22.9 C7.2 -23.6 8.4 -19.4 4.9 -17.4 Z", INK, 0.8);
      for (const k of [-2, 1.6]) line(g, "#d9cdbb", 0.6, [k, -18.6], [k * 1.2, -21]);
    } else {
      shape(g, "#ffffff", "M-5.2 -17.6 C-10 -18.4 -9 -22.2 -3 -22 C0 -22.6 3 -22.4 4 -21.9 C9.6 -22 9.8 -18.4 5.2 -17.6 Z", INK, 0.8);
      line(g, "#d9cdbb", 0.6, [-5, -19.8], [-2, -20.6]);
    }
    pill(g, INK, -5.7, -18.9, 11.4, 3.1, 1.3);
    pill(g, color, -5, -18.3, 10, 1.9, 0.9);
    if (cream) for (const [cx, cy, r] of [[-4.6, -1.2, 2.6], [0, -0.4, 2.9], [4.6, -1.2, 2.6]] as const) {
      disc(g, "#b6c7d4", cx, cy + 0.5, r, r * 0.8);
      disc(g, "#ffffff", cx, cy, r, r * 0.75);
    }
  });
}
