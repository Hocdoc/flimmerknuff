import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, smoke } from "../finale";
import { drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 7;
const START = 1.9;
const FASTEST = 5.4;
/** So lange nach dem Druck auf Feuer ist die Pfanne in Bewegung und gibt dem Ei eine Watsche. */
const SWING = 12;
const SWING_REST = 26;
const SPEED = 3;
const HALF = 17;
const TOP = 12;
const BOTTOM = H - 10;
/** Bewegungsraum der Pfannen, von der eigenen Seite aus gemessen. */
const NEAR = 14;
const FAR = 104;
const EXTRA_TIME = 600;
/** Extras auf dem Tisch: große Pfanne, zweites Ei, Pfeffer lässt das Ei Haken schlagen. */
export const EXTRAS = ["gross", "ei", "pfeffer"] as const;
type Extra = (typeof EXTRAS)[number];
/** Computer je Schwierigkeit: Lauftempo, Zielfehler, wie gern er ausholt. */
const BOTS = [
  { speed: 0.5, error: 20, slap: 0.15 },
  { speed: 0.68, error: 15, slap: 0.4 },
  { speed: 0.92, error: 10, slap: 0.75 },
] as const;

const ICONS: Record<Extra, Sprite> = {
  gross: new Sprite(["....k....", "...kkk...", "....k....", "....k....", "....k....", "...kkk...", "....k...."], { k: "#2a2433" }),
  ei: new Sprite([".ww...ww.", "wwww.wwww", "wyyw.wyyw", "wyyw.wyyw", "wwww.wwww", ".ww...ww."], { w: "#c9c3d6", y: "#ff9f1c" }),
  pfeffer: new Sprite(["...kkk...", "..kkkkk..", "..wwwww..", "..wwkww..", "..wkwkw..", "..wwkww..", "..wwwww.."], { k: "#2a2433", w: "#a8602a" }),
};
const CHEF = TEAM.map((c) => new Sprite(["....wwww....", "...wwwwww...", "...wwwwww...", "....wwww....", "....ffff....", "....fkfk....", "....ffff....", "....fmmf....", "...tttttt...", "..tttttttt..", "..ftttttt...", "...wwwwww...", "...pppppp...", "...pp..pp...", "...bb..bb..."], { w: "#fffdf0", f: "#f0b98a", k: "#2a1420", m: "#d4301c", t: c, p: "#3b3450", b: "#2a1420" }));

interface Pan { x: number; y: number; swing: number; fired: boolean; large: number }
export interface Egg { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; pepper: number; hits: number }

export class Watschentennis implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  pans: [Pan, Pan] = [this.pan(0), this.pan(1)];
  eggs: Egg[] = [];
  extra: { x: number; y: number; vy: number; kind: Extra } | null = null;
  private extraIn = 400;
  private wait = 60;
  private server: PlayerIndex;
  private tick = 0;
  private stains: { x: number; y: number; life: number }[] = [];
  private fx = new Particles();
  private brain = [0, 1].map(() => ({ egg: null as Egg | null, hits: -1, miss: 0, slap: false }));

  constructor(private o: GameOptions) {
    this.server = o.random() < 0.5 ? 0 : 1;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${t("Küchentisch, bis", "Kitchen table, to")} ${GOAL}` };
  }

  private pan(i: PlayerIndex): Pan {
    return { x: i ? W - 28 : 28, y: H / 2, swing: 0, fired: true, large: 0 };
  }

  private half(p: Pan): number {
    return p.large > 0 ? HALF * 1.6 : HALF;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    for (const s of this.stains) s.life--;
    this.stains = this.stains.filter((s) => s.life > 0);
    if (this.result) return;
    this.pans.forEach((p, i) => this.move(p, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.wait > 0) {
      if (--this.wait === 0) this.serve();
      return;
    }
    this.eggs = this.eggs.filter((e) => this.fly(e));
    this.updateExtra();
    if (this.eggs.length) return;
    if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
    else this.wait = 60;
  }

  private serve(): void {
    const dir = this.server ? -1 : 1;
    const angle = (this.o.random() - 0.5) * 0.9;
    this.eggs = [{ x: W / 2, y: H / 2 + (this.o.random() - 0.5) * 80, vx: Math.cos(angle) * START * dir, vy: Math.sin(angle) * START, owner: this.server, pepper: 0, hits: 0 }];
    this.o.sound("plop");
  }

  private move(p: Pan, i: PlayerIndex, input: PlayerInput): void {
    const len = Math.max(1, Math.hypot(input.x, input.y));
    const near = i ? W - NEAR : NEAR;
    const far = i ? W - FAR : FAR;
    p.x = clamp(p.x + (input.x / len) * SPEED, Math.min(near, far), Math.max(near, far));
    p.y = clamp(p.y + (input.y / len) * SPEED, TOP + 8, BOTTOM - 8);
    if (p.large > 0) p.large--;
    if (p.swing > 0) p.swing--;
    if (input.fire && !p.fired && p.swing === 0) {
      p.swing = SWING + SWING_REST;
      this.o.sound("throw");
    }
    p.fired = input.fire;
  }

  /** false = vom Tisch gefallen. */
  private fly(e: Egg): boolean {
    if (e.pepper > 0 && --e.pepper % 24 === 0) e.vy = -e.vy + (this.o.random() - 0.5);
    // Kleine Schritte, damit auch ein schnelles Ei nicht durch die Pfanne fliegt.
    const steps = Math.ceil(Math.hypot(e.vx, e.vy) / 2);
    for (let n = 0; n < steps; n++) {
      e.x += e.vx / steps;
      e.y += e.vy / steps;
      if (e.y < TOP + 5 || e.y > BOTTOM - 5) {
        e.y = clamp(e.y, TOP + 5, BOTTOM - 5);
        e.vy *= -1;
        this.o.sound("tick");
      }
      this.pans.forEach((p, i) => {
        const toward = i ? e.vx > 0 : e.vx < 0;
        if (toward && Math.abs(e.x - p.x) < 7 && Math.abs(e.y - p.y) < this.half(p) + 4) this.hit(e, p, i as PlayerIndex);
      });
    }
    if (e.x > -8 && e.x < W + 8) return true;
    const winner = e.x < 0 ? 1 : 0;
    this.score[winner]++;
    // Wer den Punkt verliert, bekommt das nächste Ei als Erster zugespielt.
    this.server = winner;
    this.stains.push({ x: clamp(e.x, 12, W - 12), y: e.y, life: 400 });
    this.fx.burst(clamp(e.x, 8, W - 8), e.y, ["#ffffff", "#ffb52e", "#fff3d8"], 30, 2.6);
    this.o.sound("splat");
    return false;
  }

  private hit(e: Egg, p: Pan, i: PlayerIndex): void {
    const slap = p.swing > SWING_REST;
    const speed = clamp(Math.hypot(e.vx, e.vy) * (slap ? 1.28 : 1.03), START, FASTEST);
    // Je weiter außen es trifft, desto schräger fliegt es weg.
    const angle = clamp((e.y - p.y) / this.half(p), -1, 1) * 0.95;
    e.vx = Math.cos(angle) * speed * (i ? -1 : 1);
    e.vy = Math.sin(angle) * speed;
    e.owner = i;
    e.pepper = 0;
    e.hits++;
    this.fx.burst(e.x, e.y, slap ? ["#ffe27a", "#ffffff", "#ff7a52"] : ["#ffffff"], slap ? 20 : 5, slap ? 2.4 : 1);
    this.o.sound("clang");
  }

  private updateExtra(): void {
    const x = this.extra;
    if (!x) {
      if (--this.extraIn <= 0) this.extra = { x: W / 2 + (this.o.random() - 0.5) * 50, y: 50 + this.o.random() * 140, vy: this.o.random() < 0.5 ? 0.5 : -0.5, kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]! };
      return;
    }
    x.y += x.vy;
    if (x.y < TOP + 12 || x.y > BOTTOM - 12) x.vy *= -1;
    const egg = this.eggs.find((e) => Math.abs(e.x - x.x) < 13 && Math.abs(e.y - x.y) < 13);
    if (egg) this.take(x.kind, egg);
  }

  take(kind: Extra, egg: Egg): void {
    if (kind === "gross") this.pans[egg.owner].large = EXTRA_TIME;
    else if (kind === "pfeffer") egg.pepper = 150;
    else this.eggs.push({ ...egg, vy: -egg.vy + 0.6, vx: egg.vx * 0.85 });
    this.fx.burst(egg.x, egg.y, ["#ffe27a", "#ffffff"], 14, 1.6);
    this.o.sound("pick");
    this.extra = null;
    this.extraIn = 420 + this.o.random() * 300;
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.pans[player];
    const mind = this.brain[player]!;
    const level = BOTS[this.o.skill];
    const home = player ? W - 28 : 28;
    const coming = this.eggs.filter((e) => (player ? e.vx > 0 : e.vx < 0)).sort((a, b) => Math.abs(a.x - me.x) / Math.abs(a.vx) - Math.abs(b.x - me.x) / Math.abs(b.vx));
    const egg = coming[0];
    let goal = H / 2;
    if (egg) {
      if (mind.egg !== egg || mind.hits !== egg.hits) {
        // Je schneller das Ei, desto schlechter schätzt er.
        const pace = Math.hypot(egg.vx, egg.vy) / START;
        Object.assign(mind, { egg, hits: egg.hits, miss: (this.o.random() * 2 - 1) * level.error * pace, slap: this.o.random() < level.slap });
      }
      const span = BOTTOM - TOP - 10;
      const raw = egg.y - TOP - 5 + egg.vy * Math.abs((me.x - egg.x) / egg.vx);
      const m = ((raw % (2 * span)) + 2 * span) % (2 * span);
      goal = TOP + 5 + (m > span ? 2 * span - m : m) + mind.miss;
    }
    const soon = egg && Math.abs(egg.x - me.x) < Math.abs(egg.vx) * 7;
    return { x: clamp((home - me.x) / 10, -0.3, 0.3), y: clamp((goal - me.y) / 6, -level.speed, level.speed), fire: !!soon && mind.slap, analog: true };
  }

  /** Der Sieger wirft das Spiegelei hoch und fängt es wieder, der Verlierer hat eines auf dem Kopf. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    for (let y = 0; y < H; y += 20) for (let x = 0; x < W; x += 20) rect(g, (x + y) % 40 ? "#f4e2b8" : "#e8cf98", x, y, 20, 20);
    rect(g, "#8a5a3a", 0, 190, W, 50);
    rect(g, "#b07a50", 0, 190, W, 5);
    const side = winner ? 1 : -1;
    const x = W / 2 + side * 46;
    big(g, CHEF[winner]!, x, 222 - hop(time, 10), 6);
    const toss = Math.abs(Math.sin(time / 26));
    const px = x - side * 58;
    rect(g, "#2a2433", px - 26, 148, 52, 8);
    rect(g, "#4a4358", px - 26, 148, 52, 3);
    rect(g, "#a8602a", px + side * 40 - 14, 149, 28, 5);
    drawEgg(g, px, 142 - toss * 104, 2.4, toss > 0.2 ? time / 6 : 0);
    const lx = W / 2 - side * 118;
    big(g, CHEF[1 - winner]!, lx, 224, 4);
    drawEgg(g, lx, 166, 2, 0);
    smoke(g, lx + side * 26, 190, time, "#c9b088");
  }

  draw(g: CanvasRenderingContext2D): void {
    for (let y = 0; y < H; y += 20) for (let x = 0; x < W; x += 20) rect(g, ((x + y) / 20) % 2 ? "#f3dfc0" : "#e4877a", x, y, 20, 20);
    rect(g, "#fffdf0", W / 2 - 1, TOP, 3, BOTTOM - TOP);
    for (const [y, h] of [[0, TOP], [BOTTOM, H - BOTTOM]] as const) {
      rect(g, "#8a5a3a", 0, y, W, h);
      rect(g, "#b07a50", 0, y ? y : y + h - 3, W, 3);
    }
    for (const s of this.stains) drawEgg(g, s.x, s.y, 1.3, 0);
    if (this.extra) {
      rect(g, "#5a3015", this.extra.x - 9, this.extra.y - 9, 18, 18);
      rect(g, "#fff3c4", this.extra.x - 8, this.extra.y - 8, 16, 16);
      ICONS[this.extra.kind].draw(g, this.extra.x, this.extra.y);
    }
    this.pans.forEach((p, i) => {
      const back = i ? 1 : -1;
      // Beim Ausholen schnellt die Pfanne vor.
      const x = p.x - back * (p.swing > SWING_REST ? 6 : 0);
      const h = this.half(p);
      rect(g, "#c9685c", x - 3, p.y - h + 3, 8, h * 2);
      rect(g, "#2a2433", x - 3, p.y - h, 7, h * 2);
      rect(g, "#2a2433", x - 4, p.y - h + 3, 9, h * 2 - 6);
      rect(g, TEAM[i]!, x - back * 2 - 1, p.y - h + 2, 3, h * 2 - 4);
      rect(g, "#a8602a", x + back * 3 - (back < 0 ? 12 : 0), p.y - 3, 12, 5);
    });
    for (const e of this.eggs) {
      rect(g, "#b0584c", e.x - 5, e.y + 5, 11, 3);
      drawEgg(g, e.x, e.y, 1, this.tick / 5);
      if (e.pepper > 0) for (let k = 0; k < 4; k++) rect(g, "#2a1420", e.x - e.vx * (2 + k) + ((k * 5) % 7) - 3, e.y - e.vy * (2 + k) + ((k * 3) % 5) - 2, 1, 1);
    }
    if (this.wait > 0 || this.result) for (const [i, x] of [[0, W / 2 - 56], [1, W / 2 + 56]] as const) {
      for (const d of [-2, 2]) drawNumber(g, this.score[i], x + d, 80 + d, 10, "#fffdf0");
      drawNumber(g, this.score[i], x, 80, 10, TEAM[i]);
    }
    this.fx.draw(g);
  }
}

/** Spiegelei von oben, der Rand wabert beim Fliegen. */
function drawEgg(g: CanvasRenderingContext2D, x: number, y: number, s: number, wobble: number): void {
  const d = Math.sin(wobble) * s;
  rect(g, "#d9d2c2", x - 7 * s, y - 3 * s + d + s, 14 * s, 7 * s);
  rect(g, "#ffffff", x - 7 * s, y - 3 * s + d, 14 * s, 6 * s);
  rect(g, "#ffffff", x - 5 * s + d, y - 6 * s, 9 * s, 12 * s);
  rect(g, "#ff9f1c", x - 3 * s, y - 3 * s, 6 * s, 6 * s);
  rect(g, "#ffd23c", x - 2 * s, y - 2 * s, 2 * s, 2 * s);
}
