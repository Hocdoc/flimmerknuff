import { H, W } from "./game";

/** Bildpunkte je logischem Pixel: Spiele rechnen auf 320 × 240, gezeichnet wird feiner. */
export const RES = 3;

/** Leinwände, die RES-mal feiner sind als ihre Koordinaten. Alle anderen sind grob: dort bleibt es bei ganzen Pixeln. */
const fineOnes = new WeakSet<CanvasRenderingContext2D>();

/** Richtet eine feine Leinwand mit logischer Größe w × h ein. */
export function fine(canvas: HTMLCanvasElement, w = W, h = H): CanvasRenderingContext2D {
  canvas.width = w * RES;
  canvas.height = h * RES;
  const g = canvas.getContext("2d")!;
  g.scale(RES, RES);
  fineOnes.add(g);
  return g;
}
const snap = (g: CanvasRenderingContext2D, v: number) => (fineOnes.has(g) ? Math.round(v * RES) / RES : Math.round(v));

/** Fast gleiche Farben, etwa zwei Zeilen eines Verlaufs. */
function near(a: number, b: number): boolean {
  if (a === b) return true;
  return a >>> 24 === b >>> 24 && Math.abs((a & 255) - (b & 255)) < 12 && Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) < 12 && Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)) < 12;
}

/** Verdoppelt ein Bild und rundet dabei Treppen ab: Ecken nehmen die Farbe an, wenn beide Nachbarn dort gleich sind. */
function double(src: Uint32Array, w: number, h: number, edge: "clear" | "repeat"): Uint32Array {
  const out = new Uint32Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = src[i]!;
      const rim = edge === "clear" ? 0 : p;
      const up = y ? src[i - w]! : rim;
      const down = y < h - 1 ? src[i + w]! : rim;
      const left = x ? src[i - 1]! : rim;
      const right = x < w - 1 ? src[i + 1]! : rim;
      const o = y * w * 4 + x * 2;
      if (p === up && p === down && p === left && p === right) {
        out[o] = out[o + 1] = out[o + w * 2] = out[o + w * 2 + 1] = p;
        continue;
      }
      const turn = !near(up, down) && !near(left, right);
      out[o] = turn && near(left, up) ? left : p;
      out[o + 1] = turn && near(right, up) ? right : p;
      out[o + w * 2] = turn && near(left, down) ? left : p;
      out[o + w * 2 + 1] = turn && near(right, down) ? right : p;
    }
  return out;
}

/** So groß sind die Stücke, in denen ein geändertes Bild neu geglättet wird. */
const TILE = 20;
/** Das fertige Bild liegt in größeren Kacheln, damit nach einer Änderung nicht alles neu zur Grafikkarte muss. */
const BLOCK = TILE * 4;
/** Fertige Stücke sammeln sich auf einem Blatt und kommen gemeinsam ins Bild: einzeln bremst das die Grafikkarte aus. */
const SHEET = { cols: 8, rows: 8 };
let sheet: CanvasRenderingContext2D | null = null;
/** Anteile von vier auf drei Punkte: je zwei Quellen und ihr Gewicht. */
const SHARE = [[0, 1, 0.75], [1, 2, 0.5], [2, 3, 0.25]] as const;

/** Grob gemaltes Bild, das geglättet auf die feine Leinwand kommt. Gerechnet wird erst beim Zeichnen und nur, was sich geändert hat und zu sehen ist. */
export class Smooth {
  /** Hierauf wird gemalt, in ganzen Pixeln. */
  readonly g: CanvasRenderingContext2D;
  private blocks: CanvasRenderingContext2D[] = [];
  private before: Uint32Array | null = null;
  private painted = false;
  private stale = new Set<number>();
  private ready: { x: number; y: number; w: number; h: number }[] = [];

  constructor(
    readonly w = W,
    readonly h = H,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    this.g = canvas.getContext("2d", { willReadFrequently: true })!;
    for (let y = 0; y < h; y += BLOCK)
      for (let x = 0; x < w; x += BLOCK) {
        const block = document.createElement("canvas");
        block.width = Math.min(BLOCK, w - x) * RES;
        block.height = Math.min(BLOCK, h - y) * RES;
        this.blocks.push(block.getContext("2d")!);
      }
  }

  /** Merkt ein geändertes Rechteck vor, ohne das ganze Bild zu vergleichen. */
  touch(x: number, y: number, w: number, h: number): void {
    const cols = Math.ceil(this.w / TILE);
    const last = (v: number, size: number) => Math.floor(Math.min(size - 1, v + 1) / TILE);
    for (let ty = Math.floor(Math.max(0, y - 2) / TILE); ty <= last(y + h, this.h); ty++) for (let tx = Math.floor(Math.max(0, x - 2) / TILE); tx <= last(x + w, this.w); tx++) this.stale.add(ty * cols + tx);
  }

  /** Nach dem Malen aufrufen, wenn nicht feststeht, was sich geändert hat. */
  refresh(): void {
    const { w, h, before } = this;
    // Beim ersten Mal ist alles neu. Viele Bilder ändern sich nie, dann entfällt das Vergleichen ganz.
    if (!this.painted) {
      this.painted = true;
      return this.touch(0, 0, w, h);
    }
    const now = new Uint32Array(this.g.getImageData(0, 0, w, h).data.buffer);
    for (let ty = 0, k = 0; ty < h; ty += TILE) for (let tx = 0; tx < w; tx += TILE, k++) if (!before || differs(now, before, w, this.bounds(tx, ty))) this.stale.add(k);
    this.before = now;
  }

  /** Glättet die vorgemerkten Stücke, soweit sie beim Zeichnen ab (x, y) auf der Leinwand zu sehen sind. */
  private renewVisible(g: CanvasRenderingContext2D, x: number, y: number): void {
    if (!this.stale.size) return;
    const cols = Math.ceil(this.w / TILE);
    const { a, b, c, d, e, f } = g.getTransform();
    const due: Piece[] = [];
    for (const k of this.stale) {
      const tx = (k % cols) * TILE;
      const ty = Math.floor(k / cols) * TILE;
      const left = (x + tx) * a + e;
      const top = (y + ty) * d + f;
      if (!b && !c && (left + TILE * a <= 0 || top + TILE * d <= 0 || left >= g.canvas.width || top >= g.canvas.height)) continue;
      due.push(this.bounds(tx, ty));
      this.stale.delete(k);
    }
    // Viele Stücke liest man besser auf einmal aus.
    const all = due.length > 12 ? { x: Math.min(...due.map((o) => o.x0)), y: Math.min(...due.map((o) => o.y0)), r: Math.max(...due.map((o) => o.x1)), l: Math.max(...due.map((o) => o.y1)) } : null;
    const w = all ? all.r - all.x : 0;
    const data = all && new Uint32Array(this.g.getImageData(all.x, all.y, w, all.l - all.y).data.buffer);
    for (const o of due) {
      if (!all || !data) {
        this.renew(o, new Uint32Array(this.g.getImageData(o.x0, o.y0, o.x1 - o.x0, o.y1 - o.y0).data.buffer));
        continue;
      }
      const piece = new Uint32Array((o.x1 - o.x0) * (o.y1 - o.y0));
      for (let py = o.y0; py < o.y1; py++) piece.set(data.subarray((py - all.y) * w + o.x0 - all.x, (py - all.y) * w + o.x1 - all.x), (py - o.y0) * (o.x1 - o.x0));
      this.renew(o, piece);
    }
    this.flush();
  }

  /** Stück ab (tx, ty) samt zwei Pixeln Rand, denn so weit wirken Nachbarn. */
  private bounds(tx: number, ty: number): Piece {
    return { tx, ty, x0: Math.max(0, tx - 2), y0: Math.max(0, ty - 2), x1: Math.min(this.w, tx + TILE + 2), y1: Math.min(this.h, ty + TILE + 2) };
  }

  private renew({ tx, ty, x0, y0, x1, y1 }: Piece, piece: Uint32Array): void {
    if (!sheet) {
      const canvas = document.createElement("canvas");
      canvas.width = SHEET.cols * TILE * RES;
      canvas.height = SHEET.rows * TILE * RES;
      sheet = canvas.getContext("2d", { willReadFrequently: true })!;
    }
    const w = Math.min(TILE, this.w - tx);
    const h = Math.min(TILE, this.h - ty);
    const image = sheet.createImageData(w * RES, h * RES);
    enlarge(piece, x1 - x0, y1 - y0, tx - x0, ty - y0, w, h, new Uint32Array(image.data.buffer));
    const n = this.ready.push({ x: tx, y: ty, w, h }) - 1;
    sheet.putImageData(image, (n % SHEET.cols) * TILE * RES, Math.floor(n / SHEET.cols) * TILE * RES);
    if (n + 1 === SHEET.cols * SHEET.rows) this.flush();
  }

  private flush(): void {
    this.ready.forEach(({ x, y, w, h }, n) => {
      const own = this.blocks[Math.floor(y / BLOCK) * Math.ceil(this.w / BLOCK) + Math.floor(x / BLOCK)]!;
      const to = [(x % BLOCK) * RES, (y % BLOCK) * RES, w * RES, h * RES] as const;
      own.clearRect(...to);
      own.drawImage(sheet!.canvas, (n % SHEET.cols) * TILE * RES, Math.floor(n / SHEET.cols) * TILE * RES, to[2], to[3], ...to);
    });
    this.ready = [];
  }

  /** Zeichnet den Ausschnitt ab (sx, sy) nach (x, y). */
  draw(g: CanvasRenderingContext2D, x = 0, y = 0, sx = 0, sy = 0, w = this.w, h = this.h): void {
    this.renewVisible(g, x - sx, y - sy);
    this.blocks.forEach(({ canvas }, n) => {
      const cols = Math.ceil(this.w / BLOCK);
      const bx = (n % cols) * BLOCK;
      const by = Math.floor(n / cols) * BLOCK;
      const x0 = Math.max(sx, bx);
      const y0 = Math.max(sy, by);
      const bw = Math.min(sx + w, bx + canvas.width / RES) - x0;
      const bh = Math.min(sy + h, by + canvas.height / RES) - y0;
      if (bw > 0 && bh > 0) g.drawImage(canvas, (x0 - bx) * RES, (y0 - by) * RES, bw * RES, bh * RES, x + x0 - sx, y + y0 - sy, bw, bh);
    });
  }
}

interface Piece { tx: number; ty: number; x0: number; y0: number; x1: number; y1: number }
function differs(a: Uint32Array, b: Uint32Array, w: number, { x0, y0, x1, y1 }: Piece): boolean {
  for (let y = y0; y < y1; y++) for (let i = y * w + x0; i < y * w + x1; i++) if (a[i] !== b[i]) return true;
  return false;
}

/** Vervierfacht mit runden Kanten und mittelt auf das Dreifache herunter; das ergibt weiche Übergänge. */
function enlarge(src: Uint32Array, w: number, h: number, ox: number, oy: number, tw: number, th: number, out: Uint32Array): void {
  if (src.every((c) => c === src[0])) {
    out.fill(src[0]!);
    return;
  }
  const four = double(double(src, w, h, "repeat"), w * 2, h * 2, "repeat");
  const row = w * 4;
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const i = (y + oy) * 4 * row + (x + ox) * 4;
      const first = four[i]!;
      let plain = true;
      for (let k = 1; k < 16; k++) if (four[i + (k >> 2) * row + (k & 3)] !== first) {
        plain = false;
        break;
      }
      for (let b = 0; b < 3; b++)
        for (let a = 0; a < 3; a++) {
          const o = (y * 3 + b) * tw * 3 + x * 3 + a;
          if (plain) {
            out[o] = first;
            continue;
          }
          const [xa, xb, xs] = SHARE[a]!;
          const [ya, yb, ys] = SHARE[b]!;
          out[o] = mix(four[i + ya * row + xa]!, four[i + ya * row + xb]!, four[i + yb * row + xa]!, four[i + yb * row + xb]!, xs * ys, (1 - xs) * ys, xs * (1 - ys), (1 - xs) * (1 - ys));
        }
    }
}

/** Mittelt vier Farben; durchsichtige färben nicht ab. */
function mix(a: number, b: number, c: number, d: number, wa: number, wb: number, wc: number, wd: number): number {
  if (a === b && a === c && a === d) return a;
  wa *= a >>> 24;
  wb *= b >>> 24;
  wc *= c >>> 24;
  wd *= d >>> 24;
  const sum = wa + wb + wc + wd;
  if (sum < 1) return 0;
  const part = (s: number) => Math.round((((a >> s) & 255) * wa + ((b >> s) & 255) * wb + ((c >> s) & 255) * wc + ((d >> s) & 255) * wd) / sum);
  return ((Math.round(sum) << 24) | (part(16) << 16) | (part(8) << 8) | part(0)) >>> 0;
}

/** Figuren als Textzeilen, ein Zeichen pro Pixel, Punkt = durchsichtig. Auf feinen Leinwänden erscheinen sie mit runden Kanten. */
export type Colors = Record<string, string>;

export const RED = "#d4301c";
export const BLUE = "#2350b8";
export const TEAM = [RED, BLUE] as const;

/** So viel größer liegt die geglättete Vorlage einer Figur bereit. */
const MASTER = 8;

export class Sprite {
  readonly w: number;
  readonly h: number;
  private cache = new Map<string, HTMLCanvasElement>();
  private big: HTMLCanvasElement | null = null;
  constructor(
    private rows: readonly string[],
    private colors: Colors,
  ) {
    this.h = rows.length;
    this.w = Math.max(...rows.map((r) => r.length));
  }

  /** Zeichnet mittig auf (x, y). steps = Drehung in 32steln, im Uhrzeigersinn. */
  draw(g: CanvasRenderingContext2D, x: number, y: number, { flip = false, steps = 0 } = {}): void {
    const turn = ((steps % 32) + 32) % 32;
    if (!fineOnes.has(g)) {
      const c = this.render(flip, turn);
      g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
      return;
    }
    const w = turn ? Math.ceil(Math.hypot(this.w, this.h)) : this.w;
    const h = turn ? w : this.h;
    const left = snap(g, x) + Math.round(-w / 2);
    const top = snap(g, y) + Math.round(-h / 2);
    const { a, b } = g.getTransform();
    if (a * a + b * b > (RES * 1.3) ** 2) {
      // Stark vergrößert, etwa in der Schlussszene: gleich aus der Vorlage
      g.save();
      g.translate(left + w / 2, top + h / 2);
      this.place(g, flip, turn);
      g.restore();
    } else g.drawImage(this.soft(flip, turn, w, h), left, top, w, h);
  }

  private place(g: CanvasRenderingContext2D, flip: boolean, turn: number): void {
    g.rotate((turn / 16) * Math.PI);
    if (flip) g.scale(-1, 1);
    g.drawImage(this.master(), -this.w / 2, -this.h / 2, this.w, this.h);
  }

  private soft(flip: boolean, turn: number, w: number, h: number): HTMLCanvasElement {
    const key = `fein${flip}${turn}`;
    let c = this.cache.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = w * RES;
    c.height = h * RES;
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.scale(RES, RES);
    g.translate(w / 2, h / 2);
    this.place(g, flip, turn);
    this.cache.set(key, c);
    return c;
  }

  private master(): HTMLCanvasElement {
    if (this.big) return this.big;
    const small = this.render(false, 0).getContext("2d")!.getImageData(0, 0, this.w, this.h);
    let data: Uint32Array = new Uint32Array(small.data.buffer);
    for (let k = 1; k < MASTER; k *= 2) data = double(data, this.w * k, this.h * k, "clear");
    const c = document.createElement("canvas");
    c.width = this.w * MASTER;
    c.height = this.h * MASTER;
    const g = c.getContext("2d")!;
    const image = g.createImageData(c.width, c.height);
    new Uint32Array(image.data.buffer).set(data);
    g.putImageData(image, 0, 0);
    return (this.big = c);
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
  if (fineOnes.has(g)) {
    // Dieselben Klötzchen als durchgehender runder Strich
    g.strokeStyle = color;
    g.lineWidth = size;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    [...text].forEach((d, k) => {
      const on = (i: number) => DIGITS[Number(d)]![i] === "1";
      for (let i = 0; i < 15; i++) {
        if (!on(i)) continue;
        const px = left + (k * 4 + (i % 3) + 0.5) * size;
        const py = y + (Math.floor(i / 3) - 2) * size;
        g.moveTo(px, py);
        if (i % 3 < 2 && on(i + 1)) g.lineTo(px + size, py);
        g.moveTo(px, py);
        if (i < 12 && on(i + 3)) g.lineTo(px, py + size);
      }
    });
    g.stroke();
    return;
  }
  [...text].forEach((d, k) =>
    [...DIGITS[Number(d)]!].forEach((on, i) => {
      if (on === "1") rect(g, color, left + (k * 4 + (i % 3)) * size, y + (Math.floor(i / 3) - 2.5) * size, size, size);
    }),
  );
}

export function rect(g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(snap(g, x), snap(g, y), snap(g, w), snap(g, h));
}

/** Kreis oder Ellipse um (x, y); auf groben Leinwänden aus Zeilen. */
export function disc(g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, ry = r): void {
  if (r <= 0 || ry <= 0) return;
  if (fineOnes.has(g)) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    g.fill();
    return;
  }
  for (let dy = -Math.round(ry); dy < ry; dy++) {
    const half = Math.round(r * Math.sqrt(Math.max(0, 1 - ((dy + 0.5) / ry) ** 2)));
    rect(g, color, Math.round(x) - half, y + dy, half * 2, 1);
  }
}

/** Bauschige Wolke, Unterkante bei y, mit etwas Schatten. */
export function cloud(g: CanvasRenderingContext2D, x: number, y: number, w: number, color = "#ffffff", shade = ""): void {
  const puffs = [[0.2, 0.13, 0.13], [0.42, 0.2, 0.2], [0.66, 0.16, 0.16], [0.84, 0.1, 0.1]] as const;
  for (const [c, dy] of shade ? ([[shade, 1.5], [color, 0]] as const) : ([[color, 0]] as const)) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x, y + dy - w * 0.16, w, w * 0.16, w * 0.08);
    for (const [cx, up, r] of puffs) {
      g.moveTo(x + (cx + r) * w, y + dy - up * w);
      g.arc(x + cx * w, y + dy - up * w, r * w, 0, Math.PI * 2);
    }
    g.fill();
  }
}

/** Gestirn mit Schatten rechts. */
export function globe(g: CanvasRenderingContext2D, x: number, y: number, r: number, day: string, night: string): void {
  disc(g, day, x, y, r);
  if (!fineOnes.has(g)) {
    for (let dy = -Math.round(r); dy < r; dy++) {
      const half = Math.sqrt(Math.max(0, r * r - (dy + 0.5) ** 2));
      rect(g, night, x + half * 0.5, y + dy, half * 0.5, 1);
    }
    return;
  }
  g.fillStyle = night;
  g.beginPath();
  g.arc(x, y, r, -Math.PI / 2, Math.PI / 2);
  g.ellipse(x, y, r * 0.5, r, 0, Math.PI / 2, -Math.PI / 2, true);
  g.fill();
}

/** Rechteck mit runden Ecken. */
export function pill(g: CanvasRenderingContext2D, color: string | CanvasGradient, x: number, y: number, w: number, h: number, r: number | number[]): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** Alles unter der Linie f(x) bis bottom: Hügel, Wellen, Schnee. */
export function ridge(g: CanvasRenderingContext2D, color: string, f: (x: number) => number, bottom: number, from = 0, to = W): void {
  if (!fineOnes.has(g)) {
    for (let x = from; x < to; x++) rect(g, color, x, f(x), 1, bottom - f(x));
    return;
  }
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(from, bottom);
  for (let x = from; x <= to; x += 2) g.lineTo(x, f(x));
  g.lineTo(to, bottom);
  g.fill();
}

const SHOT_LIGHT = ["#ffb39a", "#a9c8ff"] as const;

/** Kugel in der Farbe ihres Schützen, mit Schweif. Rot ist rund, Blau eckig: so hilft auch die Form beim Unterscheiden. */
export function drawShot(g: CanvasRenderingContext2D, b: { x: number; y: number; vx: number; vy: number; owner: 0 | 1 }): void {
  if (fineOnes.has(g)) {
    for (let t = 4; t > 1; t -= 0.5) disc(g, TEAM[b.owner], b.x - b.vx * t, b.y - b.vy * t, 1.5 - t * 0.2);
    if (b.owner === 0) {
      disc(g, "#fffdf0", b.x, b.y, 4.2);
      disc(g, TEAM[0], b.x, b.y, 3.1);
    } else {
      pill(g, "#fffdf0", b.x - 4, b.y - 4, 8, 8, 1.5);
      pill(g, TEAM[1], b.x - 3, b.y - 3, 6, 6, 0.8);
    }
    disc(g, SHOT_LIGHT[b.owner], b.x - 0.9, b.y - 0.9, 1.1);
    return;
  }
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
  private smooth: Smooth | null = null;
  private key: unknown;
  draw(g: CanvasRenderingContext2D, key: unknown, paint: (g: CanvasRenderingContext2D) => void): void {
    if (!this.smooth || key !== this.key) {
      this.smooth ??= new Smooth();
      this.key = key;
      this.smooth.g.clearRect(0, 0, W, H);
      paint(this.smooth.g);
      this.smooth.refresh();
    }
    this.smooth.draw(g);
  }
}

/** Wie Backdrop, aber gleich fein gemalt, mit Kurven und Verläufen. */
export class FineBackdrop {
  private g: CanvasRenderingContext2D | null = null;
  private key: unknown;
  draw(g: CanvasRenderingContext2D, key: unknown, paint: (g: CanvasRenderingContext2D) => void): void {
    if (!this.g || key !== this.key) {
      this.g ??= fine(document.createElement("canvas"));
      this.key = key;
      this.g.clearRect(0, 0, W, H);
      paint(this.g);
    }
    g.drawImage(this.g.canvas, 0, 0, W, H);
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
      if (fineOnes.has(g)) {
        disc(g, p.color, p.x, p.y, p.size * 0.58 * Math.min(1, 0.3 + p.life / 10));
        continue;
      }
      const size = p.life < 7 ? Math.max(1, p.size - 1) : p.size;
      rect(g, p.color, p.x - size / 2, p.y - size / 2, size, size);
    }
    for (const p of this.numbers) {
      if (p.life < 10 && p.life % 4 < 2) continue;
      const x = p.x;
      const y = p.y;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawNumber(g, p.n, x + dx, y + dy, 1, "#1b0a16");
      drawNumber(g, p.n, x, y, 1, p.color);
    }
  }
}
