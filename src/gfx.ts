import { H, W } from "./game";

/** Pixelgrafik: Sprites als Textzeilen, ein Zeichen pro Pixel, Punkt = durchsichtig. */
export type Colors = Record<string, string>;

export const RED = "#d4301c";
export const BLUE = "#2350b8";
export const TEAM = [RED, BLUE] as const;

export class Sprite {
  readonly w: number;
  readonly h: number;
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(
    private rows: readonly string[],
    private colors: Colors,
  ) {
    this.h = rows.length;
    this.w = Math.max(...rows.map((r) => r.length));
  }

  /** Zeichnet mittig auf (x, y). steps = Drehung in 32steln, im Uhrzeigersinn. */
  draw(g: CanvasRenderingContext2D, x: number, y: number, { flip = false, steps = 0 } = {}): void {
    const c = this.render(flip, ((steps % 32) + 32) % 32);
    g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
  }

  private render(flip: boolean, steps: number): HTMLCanvasElement {
    const key = `${flip}${steps}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    const size = steps ? Math.ceil(Math.hypot(this.w, this.h)) : 0;
    c.width = size || this.w;
    c.height = size || this.h;
    const g = c.getContext("2d")!;
    const a = (steps / 32) * 2 * Math.PI;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // Rückwärts abtasten, damit beim Drehen keine Löcher und keine weichen Kanten entstehen.
    for (let py = 0; py < c.height; py++) {
      for (let px = 0; px < c.width; px++) {
        const dx = px + 0.5 - c.width / 2;
        const dy = py + 0.5 - c.height / 2;
        let sx = Math.floor(dx * cos + dy * sin + this.w / 2);
        const sy = Math.floor(-dx * sin + dy * cos + this.h / 2);
        if (flip) sx = this.w - 1 - sx;
        const color = this.colors[this.rows[sy]?.[sx] ?? "."];
        if (!color) continue;
        g.fillStyle = color;
        g.fillRect(px, py, 1, 1);
      }
    }
    this.cache.set(key, c);
    return c;
  }
}

/** Spiegelt die linke Hälfte; das letzte Zeichen jeder Zeile ist die Mittelspalte. */
export const mirror = (rows: readonly string[]) =>
  rows.map((r) => r + [...r.slice(0, -1)].reverse().join(""));

const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
/** Zahl aus 3 × 5 Klötzchen je Ziffer, mittig auf (x, y). */
export function drawNumber(g: CanvasRenderingContext2D, n: number, x: number, y: number, size: number, color: string): void {
  const text = String(n);
  const left = x - ((text.length * 4 - 1) * size) / 2;
  [...text].forEach((d, k) =>
    [...DIGITS[Number(d)]!].forEach((on, i) => {
      if (on === "1") rect(g, color, left + (k * 4 + (i % 3)) * size, y + (Math.floor(i / 3) - 2.5) * size, size, size);
    }),
  );
}

export function rect(g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const SHOT_LIGHT = ["#ffb39a", "#a9c8ff"] as const;

/** Kugel in der Farbe ihres Schützen, mit Schweif. Rot ist rund, Blau eckig: so hilft auch die Form beim Unterscheiden. */
export function drawShot(g: CanvasRenderingContext2D, b: { x: number; y: number; vx: number; vy: number; owner: 0 | 1 }): void {
  for (let t = 4; t > 1; t--) rect(g, TEAM[b.owner], b.x - b.vx * t - 1, b.y - b.vy * t - 1, 2, 2);
  if (b.owner === 0) {
    rect(g, "#fffdf0", b.x - 4, b.y - 2, 8, 4);
    rect(g, "#fffdf0", b.x - 2, b.y - 4, 4, 8);
    rect(g, TEAM[0], b.x - 3, b.y - 2, 6, 4);
    rect(g, TEAM[0], b.x - 2, b.y - 3, 4, 6);
  } else {
    rect(g, "#fffdf0", b.x - 4, b.y - 4, 8, 8);
    rect(g, TEAM[1], b.x - 3, b.y - 3, 6, 6);
  }
  rect(g, SHOT_LIGHT[b.owner], b.x - 1, b.y - 1, 2, 2);
}

/** Bild, das über viele Schritte gleich bleibt: wird nur neu gemalt, wenn sich key ändert. */
export class Backdrop {
  private canvas: HTMLCanvasElement | null = null;
  private key: unknown;
  draw(g: CanvasRenderingContext2D, key: unknown, paint: (g: CanvasRenderingContext2D) => void): void {
    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
      this.canvas.width = W;
      this.canvas.height = H;
    } else if (key === this.key) {
      g.drawImage(this.canvas, 0, 0);
      return;
    }
    this.key = key;
    const own = this.canvas.getContext("2d")!;
    own.clearRect(0, 0, W, H);
    paint(own);
    g.drawImage(this.canvas, 0, 0);
  }
}

/** Kurzlebige Teilchen, nur Dekoration: Funken, Rauch und aufsteigende Punktezahlen. */
export class Particles {
  private list: { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number; fall: number }[] = [];
  private numbers: { x: number; y: number; n: number; color: string; life: number }[] = [];

  /** fall: Schwerkraft je Schritt, etwa 0.08 für Trümmer; negativ steigt auf. */
  burst(x: number, y: number, colors: readonly string[], count = 12, speed = 1.6, fall = 0): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 14 + Math.random() * 16, color: colors[i % colors.length]!, size: i % 4 ? 2 : 3, fall });
    }
  }

  /** Einzelnes Teilchen für Spuren wie Staub, Qualm oder Funkenflug. */
  puff(x: number, y: number, color: string, size = 2, vx = 0, vy = 0, life = 16): void {
    this.list.push({ x, y, vx, vy, life, color, size, fall: 0 });
  }

  /** Punktezahl, die vom Ort des Geschehens aufsteigt. */
  points(x: number, y: number, n: number, color = "#ffe27a"): void {
    const half = String(n).length * 4;
    this.numbers.push({ x: Math.max(half, Math.min(W - half, x)), y: Math.max(14, y), n, color, life: 44 });
  }

  update(): void {
    for (const p of this.list) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.95;
      p.vy = p.vy * 0.95 + p.fall;
      p.life--;
    }
    this.list = this.list.filter((p) => p.life > 0);
    for (const p of this.numbers) {
      p.y -= p.life > 24 ? 0.5 : 0.1;
      p.life--;
    }
    this.numbers = this.numbers.filter((p) => p.life > 0);
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const size = p.life < 7 ? Math.max(1, p.size - 1) : p.size;
      rect(g, p.color, p.x - size / 2, p.y - size / 2, size, size);
    }
    for (const p of this.numbers) {
      if (p.life < 10 && p.life % 4 < 2) continue;
      const x = Math.round(p.x);
      const y = Math.round(p.y) + 0.5;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawNumber(g, p.n, x + dx, y + dy, 1, "#1b0a16");
      drawNumber(g, p.n, x, y, 1, p.color);
    }
  }
}
