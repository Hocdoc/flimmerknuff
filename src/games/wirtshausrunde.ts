import { t } from "../i18n";
import { H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop } from "../finale";
import { disc, FineBackdrop, Particles, pill, rect, TEAM } from "../gfx";
import { fade, INK, line, pose, shape, type G } from "../vector";

/** Je Schwierigkeit: Tempo der Gäste und Abstand, in dem sie kommen. */
const LEVELS = [
  { speed: 0.55, every: 190 },
  { speed: 0.75, every: 150 },
  { speed: 1, every: 115 },
] as const;
/** Höhen der vier Theken. */
export const LANES = [72, 118, 164, 210] as const;
/** Länge einer Theke: allein fast der ganze Raum, zu zweit je eine Hälfte. */
const LONG = [248, 112] as const;
const EXTRA_LIFE = 15000;
const PAUSE = 110;
const COOL = 13;
/** So lange spielt die Blasmusik, wenn man das Trinkgeld einsteckt: Alle tanzen und rücken nicht vor. */
const DANCE = 330;
/** Kracherl und Knödel, mit links und rechts gewählt. */
export const GOODS = ["kracherl", "knoedel"] as const;

export const INNS = [
  { name: t("Zum schiefen Ofen", "The Crooked Stove"), wall: ["#d8a468", "#a8703c"], bar: "#8a4a28", light: "#c87c44", floor: "#6a3a24" },
  { name: t("Almhütte", "Mountain Hut"), wall: ["#b8844c", "#7c5430"], bar: "#6c4424", light: "#a87440", floor: "#4c3020" },
  { name: t("Gastgarten", "Beer Garden"), wall: ["#a4d4ec", "#8cc06c"], bar: "#4c7c44", light: "#7cac5c", floor: "#5c9448" },
  { name: t("Rathauskeller", "Town Hall Cellar"), wall: ["#7c6488", "#4c3c5c"], bar: "#54304c", light: "#8c5478", floor: "#34243c" },
  { name: t("Pistenstüberl", "Ski Slope Bar"), wall: ["#bcd4ec", "#84a4cc"], bar: "#3c5c8c", light: "#6c90c0", floor: "#dce8f4" },
  { name: t("Nachtcafé", "Night Café"), wall: ["#34407c", "#1c2450"], bar: "#8c3458", light: "#c45880", floor: "#14183c" },
] as const;

/** pos zählt auf der Theke von der Tür (0) bis zur Kellnerin. */
export interface Guest { lane: number; pos: number; want: number; back: number; look: number; speed: number; away: boolean }
interface Dish { lane: number; pos: number; good: number; v: number; empty: boolean; gone: boolean }
interface Side { lane: number; good: number; held: number; cool: number; guests: Guest[]; dishes: Dish[]; tip: { lane: number; pos: number } | null; served: number; coming: number; next: number; pause: number; dance: number; done: boolean; throwing: number; y: number }

export class Wirtshausrunde implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level: number;
  sides: Side[];
  readonly length: number;
  private wait = 0;
  private tick = 0;
  private extra: [number, number] = [EXTRA_LIFE, EXTRA_LIFE];
  private back = new FineBackdrop();
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = o.start ?? 1;
    this.length = LONG[o.players - 1]!;
    this.sides = Array.from({ length: o.players }, () => this.side());
  }

  get reached(): number {
    return this.level;
  }
  private get inn() {
    return INNS[(this.level - 1) % INNS.length]!;
  }
  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.wait ? t("Feierabend!", "Closing time!") : `${this.inn.name} ${this.level}` };
  }

  private side(): Side {
    return { lane: 1, good: 0, held: 0, cool: 0, guests: [], dishes: [], tip: null, served: 0, coming: 7 + Math.min(16, this.level * 2), next: 30, pause: 0, dance: 0, done: false, throwing: 0, y: LANES[1] };
  }

  private x(i: number, pos: number): number {
    return this.o.players === 1 ? 24 + pos : i ? W / 2 + 6 + pos : W / 2 - 6 - pos;
  }

  private add(i: PlayerIndex, n: number, pos: number, lane: number): void {
    this.score[i] += n;
    this.fx.points(this.x(i, pos), LANES[lane]! - 26, n);
    if (this.score[i] < this.extra[i]) return;
    this.extra[i] += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    if (this.wait > 0) {
      if (--this.wait > 0) return;
      this.level++;
      this.sides = this.sides.map(() => this.side());
      return;
    }
    this.sides.forEach((s, i) => this.lives[i as PlayerIndex] > 0 && this.run(s, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Sperrstunde!", "Last orders!"), this.score, this.o.players, t(`bis Wirtshaus ${this.level}`, `reached inn ${this.level}`));
      return;
    }
    if (!this.sides.every((s, i) => s.done || this.lives[i as PlayerIndex] <= 0)) return;
    this.wait = PAUSE;
    this.o.sound("level");
  }

  private run(s: Side, i: PlayerIndex, input: PlayerInput): void {
    s.y += (LANES[s.lane]! - s.y) * 0.4;
    if (s.throwing) s.throwing--;
    if (s.pause > 0) {
      s.pause--;
      return;
    }
    if (s.done) return;
    this.serve(s, input);
    if (s.dance > 0) s.dance--;
    this.invite(s);
    for (const d of s.dishes) this.slide(s, d, i);
    if (s.pause) return;
    for (const q of s.guests) this.walk(s, q, i);
    if (s.pause) return;
    s.dishes = s.dishes.filter((d) => !d.gone);
    s.guests = s.guests.filter((q) => !q.away);
    if (s.tip) {
      s.tip.pos += 0.8;
      if (s.tip.pos >= this.length) {
        if (s.lane === s.tip.lane) {
          s.dance = DANCE;
          this.add(i, 200, this.length, s.lane);
          this.o.sound("coin");
          this.o.sound("power");
        }
        s.tip = null;
      }
    }
    if (s.coming || s.guests.length || s.dishes.length) return;
    s.done = true;
    const first = !this.sides.some((q) => q !== s && q.done);
    this.add(i, 300 + this.level * 50 + (first && this.o.players === 2 ? 300 : 0), this.length, s.lane);
    this.o.sound("pick");
  }

  private serve(s: Side, input: PlayerInput): void {
    const dir = input.y > 0.5 ? 1 : input.y < -0.5 ? -1 : 0;
    if (!dir) s.held = 0;
    else if (s.held++ % 11 === 0) {
      // Oben geht es unten weiter, wie hinter einer echten Theke.
      s.lane = (s.lane + dir + LANES.length) % LANES.length;
      this.o.sound("tick");
    }
    if (Math.abs(input.x) > 0.5) {
      const good = input.x > 0 ? 1 : 0;
      if (good !== s.good) this.o.sound("turn");
      s.good = good;
    }
    if (s.cool > 0) s.cool--;
    if (!input.fire) return void (s.cool = Math.min(s.cool, 4));
    if (s.cool) return;
    s.cool = COOL * 2;
    s.throwing = 10;
    s.dishes.push({ lane: s.lane, pos: this.length - 6, good: s.good, v: -2.3 * this.scale, empty: false, gone: false });
    this.o.sound("slide");
  }

  /** Zu zweit sind die Theken kürzer, dann geht auf ihnen alles gemächlicher. */
  private get scale(): number {
    return this.length === LONG[0] ? 1 : 0.62;
  }

  private invite(s: Side): void {
    if (!s.coming || --s.next > 0) return;
    const { random, skill } = this.o;
    const calm = LEVELS[skill].every / (1 + Math.min(24, this.level) * 0.09);
    s.next = calm * (0.7 + random() * 0.6);
    // Nicht direkt hinter einen, der gerade erst hereinkommt.
    const free = LANES.map((_, k) => k).filter((k) => !s.guests.some((q) => q.lane === k && q.pos < 26 * this.scale + 6));
    if (!free.length) return;
    s.coming--;
    const speed = LEVELS[skill].speed * (0.8 + random() * 0.4) * (1 + Math.min(24, this.level) * 0.08) * 0.5 * this.scale;
    s.guests.push({ lane: free[Math.floor(random() * free.length)]!, pos: 0, want: random() < (this.level === 1 ? 0.3 : 0.5) ? 1 : 0, back: 0, look: Math.floor(random() * 6), speed, away: false });
  }

  private slide(s: Side, d: Dish, i: PlayerIndex): void {
    d.pos += d.v;
    if (d.empty) {
      if (d.pos < this.length) return;
      d.gone = true;
      if (s.lane === d.lane) {
        this.add(i, 50, this.length, d.lane);
        this.o.sound("clink");
      } else this.mishap(s, i, d.lane, this.length);
      return;
    }
    const q = s.guests.filter((x) => x.lane === d.lane && !x.back && !x.away && Math.abs(x.pos - d.pos) < 9).sort((a, b) => b.pos - a.pos)[0];
    if (q) {
      d.gone = true;
      if (q.want !== d.good) {
        // Falsche Bestellung: Der Gast schiebt alles vom Tisch und kommt näher.
        q.pos = Math.min(this.length - 8, q.pos + 12 * this.scale);
        this.fx.burst(this.x(i, d.pos), LANES[d.lane]! - 8, ["#c98a4c", "#ffe27a", "#ffffff"], 16, 1.8, 0.06);
        this.o.sound("splat");
        return;
      }
      q.back = 46;
      this.add(i, 100, q.pos, q.lane);
      this.o.sound("pick");
      return;
    }
    if (d.pos > 0) return;
    d.gone = true;
    this.mishap(s, i, d.lane, 0);
  }

  private walk(s: Side, q: Guest, i: PlayerIndex): void {
    if (q.back > 0) {
      // Zufrieden geht es Richtung Tür, vielleicht sogar hinaus.
      q.back--;
      q.pos -= 2 * this.scale;
      if (q.pos < -2) {
        q.away = true;
        s.served++;
        this.add(i, 50, 8, q.lane);
        if (s.served % 4 === 0 && !s.tip) s.tip = { lane: q.lane, pos: 0 };
      } else if (q.back === 0) {
        s.dishes.push({ lane: q.lane, pos: q.pos + 8, good: q.want, v: 1.15 * this.scale, empty: true, gone: false });
        q.want = this.o.random() < 0.5 ? 1 : 0;
      }
      return;
    }
    if (s.dance > 0) return;
    q.pos += q.speed;
    if (q.pos < this.length - 4) return;
    this.mishap(s, i, q.lane, this.length);
  }

  private mishap(s: Side, i: PlayerIndex, lane: number, pos: number): void {
    this.lives[i]--;
    s.pause = 90;
    s.tip = null;
    this.fx.burst(this.x(i, pos), LANES[lane]! - 8, ["#d8f0ff", "#ffffff", "#ffb52e"], 34, 2.8, 0.08);
    this.o.sound("shatter");
    // Alle beruhigen sich wieder und stehen an der Tür, wer schon da war, muss noch bedient werden.
    s.coming += s.guests.length;
    s.guests = [];
    s.dishes = [];
    s.next = 20;
    s.dance = 0;
  }

  bot(player: PlayerIndex): PlayerInput {
    const s = this.sides[player];
    const input = { x: 0, y: 0, fire: false, analog: true };
    if (!s || s.done || s.pause) return input;
    const go = (lane: number) => {
      const d = (lane - s.lane + 4) % 4;
      // Jeder Schritt ist ein neuer Druck.
      return { ...input, y: d === 0 || this.tick % 8 < [5, 4, 3][this.o.skill]! ? 0 : d === 3 ? -1 : 1 };
    };
    const arriving = s.dishes.filter((d) => d.empty).map((d) => ({ lane: d.lane, eta: (this.length - d.pos) / d.v })).sort((a, b) => a.eta - b.eta)[0];
    if (arriving && arriving.eta < 34) return go(arriving.lane);
    // Je Theke der vorderste Gast, zu dem noch nichts unterwegs ist
    const open = LANES.flatMap((_, lane) => {
      const list = s.guests.filter((q) => q.lane === lane && !q.back).sort((a, b) => b.pos - a.pos);
      const sent = s.dishes.filter((d) => d.lane === lane && !d.empty).length;
      return list.slice(sent, sent + 1);
    }).sort((a, b) => b.pos / b.speed - a.pos / a.speed || b.pos - a.pos)[0];
    if (!open) return arriving ? go(arriving.lane) : input;
    if (open.lane !== s.lane) return go(open.lane);
    if (open.want !== s.good) return { ...input, x: open.want ? 1 : -1 };
    return { ...input, fire: s.cool === 0 };
  }

  /** Feierabend: Kellnerin und Gäste stoßen an. */
  ending(g: G, time: number, happy: boolean): void {
    this.back.draw(g, "ende", (b) => {
      const inn = INNS[0]!;
      b.fillStyle = fade(b, 0, 0, 0, 200, ...inn.wall);
      b.fillRect(0, 0, W, H);
      paintShelf(b, 70, 40, 180);
      rect(b, inn.floor, 0, 196, W, 44);
    });
    if (happy) for (let k = 0; k < 4; k++) drawGuest(g, [44, 92, 232, 280][k]!, 196 - hop(time, 9, k), 1.9, k, k > 1 ? -1 : 1, "froh", time);
    this.sides.forEach((_, i) => drawWaiter(g, this.sides.length === 2 ? 136 + i * 48 : 160, 200 - (happy ? hop(time, 12, i) : 0), 2.3, i as PlayerIndex, i ? -1 : 1, happy ? 8 : 0, i));
    pill(g, INK, 19, 195, 282, 46, 5);
    pill(g, "#8a4a28", 20, 196, 280, 46, 4);
    pill(g, "#c87c44", 20, 196, 280, 8, 4);
    for (let k = 0; k < 6; k++) drawDish(g, 50 + k * 44, 196, k % 2, 1.5, !happy);
    if (!happy) for (let k = 0; k < 9; k++) shape(g, "#d8f0ff", `M${40 + k * 29} 196l5 -7l4 7z`, INK, 0.6);
  }

  draw(g: G): void {
    this.back.draw(g, this.level, (b) => this.paintInn(b));
    this.sides.forEach((s, i) => {
      const alive = this.lives[i as PlayerIndex] > 0;
      const dir = this.x(i, 1) > this.x(i, 0) ? 1 : -1;
      LANES.forEach((y, lane) => {
        // Gäste stehen hinter der Theke, Geschirr darauf.
        for (const q of s.guests) if (q.lane === lane) {
          const mood = s.dance ? "tanz" : q.back ? "froh" : q.pos > this.length * 0.68 ? "grantig" : "wartet";
          const x = this.x(i, q.pos);
          drawGuest(g, x, y + 2 - (s.dance ? Math.abs(Math.sin(this.tick / 7 + q.look)) * 5 : 0), 0.95, q.look, dir, mood, this.tick);
          if (!q.back && !s.dance) {
            pill(g, INK, x - dir * 2 - 7.6, y - 41.6, 15.2, 14.2, 4);
            pill(g, q.pos > this.length * 0.68 && this.tick % 16 < 8 ? "#ffc8b0" : "#ffffff", x - dir * 2 - 7, y - 41, 14, 13, 3.6);
            drawDish(g, x - dir * 2, y - 30, q.want, 0.72, false);
          }
        }
        this.drawBar(g, i, y);
        for (const d of s.dishes) if (d.lane === lane) drawDish(g, this.x(i, d.pos), y - 1, d.good, 1, d.empty);
        if (s.tip?.lane === lane) {
          const x = this.x(i, s.tip.pos);
          disc(g, INK, x, y - 6, 5.6);
          disc(g, "#ffd23c", x, y - 6, 4.8);
          disc(g, "#fff3a8", x - 1.2, y - 7.2, 1.7);
        }
      });
      if (!alive) {
        g.globalAlpha = 0.55;
        rect(g, "#1b0a16", i && this.o.players === 2 ? W / 2 : 0, 0, this.o.players === 2 ? W / 2 : W, H);
        g.globalAlpha = 1;
        return;
      }
      const x = this.x(i, this.length + 17);
      if (s.pause % 12 < 7) drawWaiter(g, x, s.y + 13, 1, i as PlayerIndex, -dir, s.throwing, s.good);
      if (s.done) {
        pill(g, INK, this.x(i, this.length / 2) - 21, 20, 42, 21, 6);
        pill(g, "#8fc46a", this.x(i, this.length / 2) - 20, 21, 40, 19, 5);
        line(g, "#ffffff", 3.4, [this.x(i, this.length / 2) - 7, 30], [this.x(i, this.length / 2) - 2, 35], [this.x(i, this.length / 2) + 8, 25]);
      }
    });
    this.fx.draw(g);
  }

  private drawBar(g: G, i: number, y: number): void {
    const inn = this.inn;
    const [a, b] = [this.x(i, -4), this.x(i, this.length)].sort((p, q) => p - q) as [number, number];
    pill(g, INK, a - 0.8, y - 1.8, b - a + 1.6, 15.6, 3);
    pill(g, inn.bar, a, y - 1, b - a, 14, 2.4);
    pill(g, inn.light, a, y - 1, b - a, 4.6, 2.2);
    g.globalAlpha = 0.45;
    pill(g, "#ffffff", a + 3, y - 0.4, b - a - 6, 1, 0.5);
    g.globalAlpha = 0.25;
    for (let x = a + 14; x < b - 4; x += 22) rect(g, INK, x, y + 5, 0.8, 8);
    g.globalAlpha = 1;
  }

  private paintInn(g: G): void {
    const inn = this.inn;
    g.fillStyle = fade(g, 0, 0, 0, H, ...inn.wall);
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.14;
    for (let x = 0; x < W; x += 24) rect(g, INK, x, 0, 0.8, H);
    g.globalAlpha = 1;
    LANES.forEach((y) => {
      g.globalAlpha = 0.5;
      rect(g, inn.floor, 0, y + 12, W, 7);
      g.globalAlpha = 1;
    });
    rect(g, inn.floor, 0, 224, W, 16);
    // Girlande und Lampen
    for (let k = 0; k < 16; k++) shape(g, ["#d4301c", "#ffe27a", "#2350b8", "#fff3d8"][k % 4]!, `M${k * 20} ${4 + Math.sin(k / 5) * 2}h16l-8 11z`, INK, 0.5);
    this.sides.forEach((_, i) => {
      const dir = this.x(i, 1) > this.x(i, 0) ? 1 : -1;
      for (const y of LANES) {
        // Türen
        const x = this.x(i, -14);
        if (this.o.players === 1 || i === 0) {
          const cx = this.o.players === 2 ? W / 2 : x + 2;
          pill(g, INK, cx - 10, y - 32, 20, 44, [10, 10, 0, 0]);
          pill(g, "#5c3420", cx - 9, y - 31, 18, 43, [9, 9, 0, 0]);
          pill(g, "#ffe9a8", cx - 5, y - 25, 10, 12, [5, 5, 1, 1]);
          disc(g, "#ffd23c", cx + 5, y - 4, 1.3);
        }
        // Zapfhahn und Topf bei der Kellnerin
        const bx = this.x(i, this.length + 32);
        pill(g, INK, bx - 7, y - 20, 14, 32, 3);
        pill(g, "#9a5c30", bx - 6, y - 19, 12, 30, 2.4);
        rect(g, "#e8c068", bx - 6, y - 12, 12, 2);
        rect(g, "#e8c068", bx - 6, y + 3, 12, 2);
        line(g, "#e8c068", 2, [bx - dir * 5, y - 4], [bx - dir * 9, y - 4], [bx - dir * 9, y - 1]);
      }
    });
  }
}

function paintShelf(g: G, x: number, y: number, w: number): void {
  for (const dy of [30, 64]) {
    for (let k = 8; k < w - 8; k += 17) {
      const c = ["#4a8a5c", "#c8502c", "#e8b84c", "#5c7cb4"][(k + dy) % 4]!;
      pill(g, INK, x + k - 0.7, y + dy - 20.7, 9.4, 21, 3);
      pill(g, c, x + k, y + dy - 20, 8, 20, 2.4);
      rect(g, "#fff3d8", x + k, y + dy - 12, 8, 6);
      pill(g, c, x + k + 2.4, y + dy - 26, 3.2, 8, 1);
    }
    pill(g, INK, x - 1, y + dy - 1, w + 2, 6, 2);
    pill(g, "#6c3c20", x, y + dy, w, 4, 1.4);
  }
}

/** Kracherl im Krug oder Knödel auf dem Teller, Unterkante bei y. */
function drawDish(g: G, x: number, y: number, good: number, size: number, empty: boolean): void {
  pose(g, x, y, { size }, () => {
    if (good === 0) {
      g.strokeStyle = INK;
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(5, -5.5, 3, -1.3, 1.3);
      g.stroke();
      g.strokeStyle = "#d8f0ff";
      g.lineWidth = 1.2;
      g.stroke();
      pill(g, INK, -5.7, -11.7, 11, 12, 2);
      pill(g, "#d8f0ff", -5, -11, 9.6, 10.6, 1.5);
      if (!empty) {
        pill(g, "#f0503c", -4, -8.5, 7.6, 7.5, 1);
        for (const [bx, by] of [[-2, -4], [1, -6], [2, -3]] as const) disc(g, "#ffb0a0", bx, by, 0.7);
        for (const bx of [-3.5, -0.3, 2.8]) disc(g, "#fff6f0", bx, -10.4, 2.3);
      }
      return;
    }
    disc(g, INK, 0, -1.7, 8.7, 2.7);
    disc(g, "#ffffff", 0, -2, 8, 2);
    disc(g, "#c8d4e4", 0, -2, 5, 1.2);
    if (empty) return;
    disc(g, INK, 0, -6.5, 5.5);
    disc(g, "#e8b868", 0, -6.5, 4.8);
    disc(g, "#f8dca0", -1.4, -8, 2);
    for (const [bx, by] of [[1.5, -8], [-2, -5], [2, -4.5]] as const) disc(g, "#5c8a3c", bx, by, 0.7);
  });
}

const COATS = ["#4a8a5c", "#b8683c", "#7c5ca0", "#c8a03c", "#4c7ca8", "#a84c5c"] as const;
/** Gast mit Hut, die Theke verdeckt ihn ab y. */
function drawGuest(g: G, x: number, y: number, size: number, look: number, dir: number, mood: "wartet" | "grantig" | "froh" | "tanz", time: number): void {
  pose(g, x, y, { size, flip: dir < 0 }, () => {
    const c = COATS[look]!;
    shape(g, c, "M-7 4V-10Q0 -15 7 -10V4z", INK, 0.9);
    rect(g, "#fff3d8", 1, -11, 2.6, 12);
    const wave = mood === "froh" || mood === "tanz" ? Math.sin(time / 5 + look) * 3 - 5 : mood === "grantig" ? Math.sin(time / 3) * 3 : 0;
    line(g, INK, 3.8, [4, -7], [10, -5 + wave]);
    line(g, c, 2.4, [4, -7], [10, -5 + wave]);
    disc(g, "#f0b98a", 10.6, -5.3 + wave, 1.8);
    disc(g, INK, 1, -17.5, 6.4);
    disc(g, mood === "grantig" ? "#f09070" : ["#f0b98a", "#e0a070", "#f8cca4"][look % 3]!, 1, -17.5, 5.6);
    if (look % 3 === 0) {
      shape(g, "#5a7a3c", "M-7 -20H9L5 -21.5Q5 -27 0.5 -27T-4 -21.5z", INK, 0.8);
      line(g, "#ffffff", 1.3, [4, -23], [7, -28]);
    } else if (look % 3 === 1) shape(g, "#8a4a2c", "M-5 -17Q-6 -25 1 -25T7 -19Q2 -21 -5 -17z", INK, 0.7);
    else {
      shape(g, "#f0d06c", "M-6 -13Q-7 -25 1 -25T7.5 -18Q3 -21 -2 -20Q-2 -15 -6 -13z", INK, 0.7);
      disc(g, "#d4301c", -4, -24, 2);
    }
    for (const ex of [2, 5]) disc(g, INK, ex, -18, 0.9);
    if (mood === "grantig") {
      line(g, INK, 1, [0.7, -20.5], [2.8, -19.5]);
      line(g, INK, 1, [6.5, -20.5], [4.4, -19.5]);
      line(g, INK, 1, [1.8, -13.7], [3.6, -14.6], [5.4, -13.7]);
    } else if (mood === "wartet") line(g, INK, 0.9, [2, -14.3], [5, -14.3]);
    else line(g, INK, 1, [1.6, -15], [3.6, -13.7], [5.6, -15]);
    if (look === 3 || look === 0) line(g, "#6a4020", 1.7, [1.5, -15.7], [5.8, -15.7]);
  });
}

/** Kellnerin oder Kellner mit Schürze, Füße bei y. */
function drawWaiter(g: G, x: number, y: number, size: number, i: PlayerIndex, dir: number, throwing: number, good: number): void {
  pose(g, x, y, { size, flip: dir < 0 }, () => {
    const c = TEAM[i];
    for (const lx of [-2.5, 2.5]) line(g, INK, 3, [lx, -6], [lx, -1]), line(g, INK, 2.4, [lx, -0.8], [lx + 2, -0.8]);
    shape(g, c, "M-5 -18Q0 -21 5 -18L6.5 -5H-6.5z", INK, 0.9);
    shape(g, "#fffaf0", "M-2 -15H4.5L6 -5.5H-2.5z", "#c8b8a0", 0.6);
    const out = throwing ? 5 : 0;
    line(g, INK, 3.8, [1, -16], [7 + out, -12]);
    line(g, "#fffaf0", 2.4, [1, -16], [7 + out, -12]);
    disc(g, "#f0b98a", 8 + out, -11.7, 1.7);
    if (!throwing) drawDish(g, 10, -12, good, 0.85, false);
    disc(g, INK, 0.5, -25, 6);
    disc(g, "#f0b98a", 0.5, -25, 5.2);
    shape(g, i ? "#4a2c1c" : "#c8642c", "M-5.5 -23Q-7 -32 0.5 -32T6.3 -26.5Q1 -29 -2 -27Q-3 -24 -5.5 -23z", INK, 0.7);
    if (!i) disc(g, INK, -5, -29.5, 3.3), disc(g, "#c8642c", -5, -29.5, 2.6);
    disc(g, INK, 2.4, -25, 0.8);
    disc(g, INK, 4.8, -25, 0.7);
    line(g, "#a03c2c", 0.9, [2, -22.4], [3.5, -21.7], [5, -22.4]);
  });
}
