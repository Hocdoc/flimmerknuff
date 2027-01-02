/** Kurven, Verläufe und Striche für fein gezeichnete Spiele. */
export type G = CanvasRenderingContext2D;
/** Farbe der Umrisse. */
export const INK = "#3a2030";

/** Fläche nach einem SVG-Pfad, auf Wunsch mit Umriss. */
export function shape(g: G, fill: string | CanvasGradient, path: string, line = "", width = 0.9): void {
  const p = paths.get(path) ?? new Path2D(path);
  paths.set(path, p);
  g.fillStyle = fill;
  g.fill(p);
  if (!line) return;
  g.strokeStyle = line;
  g.lineWidth = width;
  g.lineJoin = "round";
  g.stroke(p);
}
const paths = new Map<string, Path2D>();
export function fade(g: G, x0: number, y0: number, x1: number, y1: number, ...colors: string[]): CanvasGradient {
  const f = g.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  return f;
}
export function shine(g: G, x: number, y: number, r: number, ...colors: string[]): CanvasGradient {
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  return f;
}
export function line(g: G, color: string, width: number, ...points: readonly (readonly [number, number])[]): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
/** Zeichnet mit dem Ursprung in (x, y). */
export function at(g: G, x: number, y: number, paint: () => void): void {
  g.save();
  g.translate(x, y);
  paint();
  g.restore();
}

/** Wie at, dazu gespiegelt, gedreht oder vergrößert. */
export function pose(g: G, x: number, y: number, { flip = false, turn = 0, size = 1 }, paint: () => void): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(flip ? -size : size, size);
  paint();
  g.restore();
}
