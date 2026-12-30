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

export function rect(g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Kurzlebige Teilchen, nur Dekoration. */
export class Particles {
  private list: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  burst(x: number, y: number, colors: readonly string[], count = 12, speed = 1.6): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 14 + Math.random() * 16, color: colors[i % colors.length]! });
    }
  }
  update(): void {
    for (const p of this.list) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life--;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.list) rect(g, p.color, p.x - 1, p.y - 1, 2, 2);
  }
}
