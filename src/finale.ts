import { H, W, type Game } from "./game";
import { Particles, rect, type Sprite } from "./gfx";
import type { SoundName } from "./sound";

/** Dauer der Schlussszene in Schritten; nach SKIP_AFTER beendet ein neuer Druck auf Feuer sie vorzeitig. */
export const FINALE = 420;
export const SKIP_AFTER = 90;
/** Dieses Bild sieht, wer Bewegung reduziert haben möchte, und nur kurz. */
const STILL = 200;

const SPARKS = [["#ffe27a", "#ffffff"], ["#ff7a52", "#ffe27a"], ["#a9c8ff", "#ffffff"]] as const;
const CONFETTI = ["#ffe27a", "#ff7a52", "#ffffff", "#66b765"] as const;

/** Schlussszene nach dem Ergebnis: Das Spiel malt das Bild, von hier kommen Musik, Feuerwerk und Konfetti. */
export class Finale {
  private t = 0;
  private held = true;
  private fx = new Particles();

  constructor(
    private game: Game,
    private happy: boolean,
    private sound: (name: SoundName) => void,
    private still = false,
  ) {
    sound(happy ? "triumph" : "defeat");
  }

  /** Ein Schritt; true, wenn die Szene vorbei ist. */
  update(fire: boolean): boolean {
    this.t++;
    this.fx.update();
    const skip = fire && !this.held && this.t > SKIP_AFTER;
    this.held = fire;
    if (this.happy && !this.still && this.t % 34 === 20 && this.t < FINALE - 40) {
      const n = Math.floor(this.t / 34);
      this.fx.burst(40 + ((n * 97) % 240), 34 + ((n * 41) % 70), SPARKS[n % 3]!, 44, 3.6);
      this.sound("firework");
    }
    return skip || this.t >= (this.still ? STILL : FINALE);
  }

  draw(g: CanvasRenderingContext2D): void {
    const t = this.still ? STILL : this.t;
    this.game.ending(g, t, this.happy);
    if (!this.happy) return;
    for (let i = 0; i < 46; i++) {
      const y = ((i * 53 + t * (0.8 + (i % 5) * 0.2)) % (H + 20)) - 10 - Math.max(0, 200 - t * 3);
      rect(g, CONFETTI[i % 4]!, ((i * 71) % W) + Math.sin(t / 15 + i) * 6, y, 3, i % 2 ? 2 : 4);
    }
    this.fx.draw(g);
  }
}

/** Himmel aus gleich hohen Farbstreifen. */
export function sky(g: CanvasRenderingContext2D, colors: readonly string[], height: number): void {
  const band = height / colors.length;
  colors.forEach((c, i) => rect(g, c, 0, i * band, W, band + 1));
}

/** Sprite vergrößert, die Füße auf Höhe bottom. */
export function big(g: CanvasRenderingContext2D, sprite: Sprite, x: number, bottom: number, scale: number, pose: { flip?: boolean; steps?: number } = {}): void {
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(x), Math.round(bottom - (sprite.h / 2) * scale));
  g.scale(scale, scale);
  sprite.draw(g, 0, 0, pose);
  g.restore();
}

/** Wächst in den ersten Schritten von 0 auf 1, am Ende sanft. */
export const grow = (t: number, steps = 40) => {
  const f = Math.min(1, t / steps);
  return f * (2 - f);
};
/** Freudensprünge, 0 = am Boden. */
export const hop = (t: number, height: number, phase = 0) => (t > 40 ? Math.abs(Math.sin(t / 13 + phase)) * height : 0);

/** Aufsteigender Qualm. */
export function smoke(g: CanvasRenderingContext2D, x: number, y: number, t: number, color = "#5b4a50"): void {
  for (let i = 0; i < 7; i++) {
    const age = (t / 2 + i * 9) % 63;
    const size = 5 + age / 5;
    rect(g, color, x + Math.sin(age / 9 + i) * 6 - size / 2, y - age * 1.1 - size / 2, size * (1 - age / 80), size * (1 - age / 80));
  }
}
