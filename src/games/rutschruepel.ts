import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, grow, hop, sky } from "../finale";
import { Backdrop, Particles, rect, Sprite, TEAM } from "../gfx";

/** Gewonnene Runden bis zum Sieg. */
export const GOAL = 5;
const TILE = 8;
const COLS = W / TILE;
const ROWS = H / TILE;
const R = 8;
const ACCEL = 0.05;
const FRICTION = 0.975;
/** Schritte bis zum vollen Anlauf. */
const CHARGE = 40;
const SLIDE = 26;
const COOLDOWN = 34;
/** Auf dem Bauch rempelt es sich wuchtiger. */
const SLIDE_MASS = 2.5;
const BOUNCE = 0.9;
/** Die Scholle schmilzt vom Rand her: erste und letzte Kachel, in Schritten. */
const MELT_START = 5 * 60;
const MELT_END = 30 * 60;
const MELT_JITTER = 70;
/** So lange vorher bekommt eine Kachel Risse. */
const WARN = 100;
const PAUSE = 100;
const READY = 45;

/** Computer je Schwierigkeit: Schritte zwischen zwei Entscheidungen, Zielfehler, Angriffslust. */
const BOT_THINK = [24, 12, 5] as const;
const BOT_NOISE = [0.5, 0.22, 0.05] as const;
const BOT_ATTACK = [0.2, 0.4, 0.7] as const;

/** Formen in Kacheln ab der Mitte; punktsymmetrisch, damit beide gleich gut stehen. */
export const FLOES: readonly { name: string; ice: (x: number, y: number) => boolean }[] = [
  { name: t("Scholle", "Floe"), ice: (x, y) => (x / 15) ** 2 + (y / 11.5) ** 2 < 1 },
  { name: t("Eisloch", "Ice hole"), ice: (x, y) => (x / 16) ** 2 + (y / 12.5) ** 2 < 1 && x * x + y * y > 10 },
  { name: t("Brücke", "Bridge"), ice: (x, y) => (Math.abs(x) - 8.5) ** 2 + y * y < 72 || Math.abs(y) < 5 && Math.abs(x) < 9 },
];

/** Je Form der Abstand jeder Kachel zum Wasser, 0 = Wasser. */
const DEPTHS = FLOES.map(({ ice }) => {
  const solid = Array.from({ length: COLS * ROWS }, (_, i) => ice((i % COLS) + 0.5 - COLS / 2, Math.floor(i / COLS) + 0.5 - ROWS / 2));
  const far = (a: number, b: number) => Math.hypot((a % COLS) - (b % COLS), Math.floor(a / COLS) - Math.floor(b / COLS));
  // Nur Wasser direkt am Eis zählt, das spart viel Rechnen.
  const shore = solid.flatMap((s, i) => (!s && [1, -1, COLS, -COLS].some((d) => solid[i + d]) ? [i] : []));
  return solid.map((s, i) => (s ? Math.min(...shore.map((w) => far(w, i))) : 0));
});

const STAND_BODY = [
  "...tttwwwtt....",
  "...tttwkwwooo..",
  "...tttwwwwoo...",
  "...dddddddd....",
  "..tttdwwwwt....",
  ".tttttwwwwwt...",
  ".tdtttwwwwwt...",
  ".tddttwwwwwt...",
  ".tddttwwwwwt...",
  "..tdttwwwwwt...",
  "...tttwwwwt....",
  "...tttttttt....",
  "....oo..oo.....",
  "....ooo.ooo....",
];
/** Rot trägt eine runde Bommelmütze, Blau einen eckigen Zylinder: so hilft auch die Form beim Unterscheiden. */
const HATS = [
  ["......ll.......", ".....llll......", "....dddddd.....", "...dddddddd...."],
  ["....dddddd.....", "....dddddd.....", "....llllll.....", "..dddddddddd..."],
];
/** Auf dem Bauch, von oben, Schnabel nach rechts. */
const slideRows = (hat: readonly string[]) => [
  "......tttt...........",
  "....ttttttt..........",
  "ooo.tddddtttt........",
  "oottttttttttd" + hat[0],
  "..tttttttttdd" + hat[1],
  "..tttttttttdd" + hat[2],
  "..tttttttttdd" + hat[1],
  "oottttttttttd" + hat[0],
  "ooo.tddddtttt........",
  "....ttttttt..........",
  "......tttt...........",
];
const SLIDE_HATS = [["ddd.....", "lldddoo.", "lllddooo"], ["dddddd..", "ddllddoo", "ddllddoo"]];
const COLORS = [
  { t: TEAM[0], d: "#8f1a0d", l: "#ffb39a", w: "#fff3d6", k: "#2a1420", o: "#f0a030" },
  { t: TEAM[1], d: "#14307a", l: "#a9c8ff", w: "#fff3d6", k: "#2a1420", o: "#f0a030" },
];
const STANDING = HATS.map((hat, i) => new Sprite([...hat, ...STAND_BODY], COLORS[i]!));
const SLIDING = SLIDE_HATS.map((hat, i) => new Sprite(slideRows(hat), COLORS[i]!));
/** Im Wasser schaut nur der Kopf heraus. */
const SWIMMING = HATS.map((hat, i) => new Sprite([...hat, ...STAND_BODY.slice(0, 4)], COLORS[i]!));

interface Body { x: number; y: number; vx: number; vy: number }
export interface Penguin extends Body {
  /** Blickrichtung als Winkel; dorthin geht der Anlauf. */
  a: number;
  charge: number;
  slide: number;
  cooldown: number;
  dizzy: number;
  wet: boolean;
}

export class Rutschruepel implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  penguins: [Penguin, Penguin] = [this.spawn(0), this.spawn(1)];
  /** Schritt, in dem die Kachel schmilzt; 0 = Wasser von Anfang an. */
  private melt: number[] = [];
  private floe = 0;
  private time = 0;
  private ready = READY;
  private pause = 0;
  private tick = 0;
  private fx = new Particles();
  private ice = new Backdrop();
  private brain = [this.freshMind(), this.freshMind()];

  constructor(private o: GameOptions) {
    this.floe = Math.floor(o.random() * FLOES.length);
    this.freeze();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${FLOES[this.floe]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  private freshMind() {
    return { wait: 0, hold: 0, out: { x: 0, y: 0, fire: false, analog: true } as PlayerInput };
  }

  private spawn(i: PlayerIndex): Penguin {
    return { x: W / 2 + (i ? 68 : -68), y: H / 2, vx: 0, vy: 0, a: i ? Math.PI : 0, charge: 0, slide: 0, cooldown: 0, dizzy: 0, wet: false };
  }

  /** Baut die Scholle: Je weiter eine Kachel vom Wasser weg ist, desto später schmilzt sie. */
  private freeze(): void {
    const depth = DEPTHS[this.floe]!;
    const deepest = Math.max(...depth);
    this.melt = depth.map(() => 0);
    for (let i = 0; i < depth.length / 2; i++) {
      if (!depth[i]) continue;
      const fromMiddle = Math.hypot((i % COLS) + 0.5 - COLS / 2, Math.floor(i / COLS) + 0.5 - ROWS / 2) / 17;
      const late = clamp((0.7 * (depth[i]! - 1 + this.o.random() * 1.2)) / deepest + 0.3 * (1 - fromMiddle), 0, 1);
      // Gegenüberliegende Kacheln schmelzen fast gleichzeitig; ganz gleichzeitig fielen am Ende oft beide ins Wasser.
      for (const k of [i, depth.length - 1 - i]) this.melt[k] = Math.round(MELT_START + late * (MELT_END - MELT_START) + this.o.random() * MELT_JITTER);
    }
  }

  /** Verbleibende Schritte der Kachel an dieser Stelle, 0 = Wasser. */
  iceLeft(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    return Math.max(0, this.melt[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)]! - this.time);
  }

  /** Mit einem Fuß auf dem Eis fällt man noch nicht. */
  private stands(x: number, y: number, later = 0): boolean {
    return [-3, 3].some((d) => this.iceLeft(x + d, y) > later || this.iceLeft(x, y + d) > later);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.ready > 0) {
      this.ready--;
      return;
    }
    if (this.pause > 0) {
      if (--this.pause === 0) this.nextRound();
      return;
    }
    this.time++;
    this.penguins.forEach((p, i) => this.control(p, inputs[i as PlayerIndex]));
    this.collide();
    for (const p of this.penguins) p.wet = !this.stands(p.x, p.y);
    const [red, blue] = this.penguins;
    if (red.wet || blue.wet) this.splash(red.wet, blue.wet);
  }

  private splash(red: boolean, blue: boolean): void {
    // Fallen beide im selben Schritt, bekommt niemand den Punkt.
    if (!red) this.score[0]++;
    if (!blue) this.score[1]++;
    this.pause = PAUSE;
    for (const p of this.penguins) {
      p.charge = p.slide = p.dizzy = 0;
      if (p.wet) this.fx.burst(p.x, p.y, ["#ffffff", "#8fd0e4", "#4fa3c0"], 34, 2.4);
    }
    this.o.sound("splash");
    if (Math.max(...this.score) < GOAL) return;
    this.result = duelResult(this.score, this.o.players);
  }

  private nextRound(): void {
    this.floe = (this.floe + 1 + Math.floor(this.o.random() * (FLOES.length - 1))) % FLOES.length;
    this.time = 0;
    this.freeze();
    this.penguins = [this.spawn(0), this.spawn(1)];
    this.brain = [this.freshMind(), this.freshMind()];
    this.ready = READY;
  }

  private control(p: Penguin, input: PlayerInput): void {
    if (p.cooldown > 0) p.cooldown--;
    if (p.slide > 0) p.slide--;
    else if (p.dizzy > 0) p.dizzy--;
    else {
      const len = Math.hypot(input.x, input.y);
      if (len > 0.2) p.a = Math.atan2(input.y, input.x);
      if (input.fire && p.cooldown === 0) p.charge = Math.min(CHARGE, p.charge + 1);
      else if (p.charge > 0) this.launch(p);
      // Beim Anlaufnehmen bleibt nur wenig Kraft zum Lenken.
      const power = (len > 0.2 ? ACCEL / Math.max(1, len) : 0) * (p.charge > 0 ? 0.3 : 1);
      p.vx += input.x * power;
      p.vy += input.y * power;
    }
    this.glide(p);
  }

  private launch(p: Penguin): void {
    const speed = 1.4 + (2 * p.charge) / CHARGE;
    p.vx = p.vx * 0.3 + Math.cos(p.a) * speed;
    p.vy = p.vy * 0.3 + Math.sin(p.a) * speed;
    p.charge = 0;
    p.slide = SLIDE;
    p.cooldown = SLIDE + COOLDOWN;
    this.o.sound("slide");
  }

  private glide(b: Body): void {
    b.x += b.vx;
    b.y += b.vy;
    b.vx *= FRICTION;
    b.vy *= FRICTION;
  }

  private collide(): void {
    const [p, q] = this.penguins;
    const dist = Math.hypot(q.x - p.x, q.y - p.y);
    if (dist >= 2 * R) return;
    const nx = dist ? (q.x - p.x) / dist : 1;
    const ny = dist ? (q.y - p.y) / dist : 0;
    const overlap = (2 * R - dist) / 2;
    p.x -= nx * overlap;
    p.y -= ny * overlap;
    q.x += nx * overlap;
    q.y += ny * overlap;
    const closing = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
    if (closing <= 0) return;
    const mp = p.slide > 0 ? SLIDE_MASS : 1;
    const mq = q.slide > 0 ? SLIDE_MASS : 1;
    const push = ((1 + BOUNCE) * closing) / (mp + mq);
    p.vx -= push * mq * nx;
    p.vy -= push * mq * ny;
    q.vx += push * mp * nx;
    q.vy += push * mp * ny;
    const hard = p.slide > 0 || q.slide > 0;
    if (hard) {
      // Wer steht und auf dem Bauch gerammt wird, taumelt kurz und verliert den Anlauf.
      for (const x of this.penguins) if (x.slide === 0) Object.assign(x, { dizzy: 16, charge: 0 });
      p.slide = q.slide = 0;
      this.fx.burst(p.x + nx * R, p.y + ny * R, ["#fff3c4", "#f0a030"], 14, 1.8);
    }
    if (hard || closing > 0.4) this.o.sound(hard ? "hit" : "bounce");
  }

  /** Rechnet voraus: Wie viele Schritte bleibt man trocken, und wo landet man? */
  private foresee(p: Penguin, x: number, y: number, ticks: number, dash = 0): { dry: number; x: number; y: number } {
    const b: Body = { x: p.x, y: p.y, vx: p.vx, vy: p.vy };
    if (dash) {
      b.vx = b.vx * 0.3 + x * dash;
      b.vy = b.vy * 0.3 + y * dash;
    }
    for (let n = 0; n < ticks; n++) {
      if (!dash && n >= p.slide + p.dizzy) {
        b.vx += x * ACCEL;
        b.vy += y * ACCEL;
      }
      this.glide(b);
      if (!this.stands(b.x, b.y, n)) return { dry: n, x: b.x, y: b.y };
    }
    return { dry: ticks, x: b.x, y: b.y };
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.penguins[player];
    const foe = this.penguins[1 - player]!;
    const mind = this.brain[player]!;
    if (this.ready > 0 || this.pause > 0 || this.result) return { x: 0, y: 0, fire: false, analog: true };
    if (mind.hold > 0) mind.hold--;
    if (--mind.wait > 0) return { ...mind.out, fire: mind.hold > 0 };
    const { skill, random } = this.o;
    mind.wait = BOT_THINK[skill];
    const dist = Math.hypot(foe.x - me.x, foe.y - me.y);
    const aim = Math.atan2(foe.y - me.y + foe.vy * 12, foe.x - me.x + foe.vx * 12) + (random() - 0.5) * 2 * BOT_NOISE[skill];
    const x = Math.cos(aim);
    const y = Math.sin(aim);

    if (me.charge > 0 || mind.hold > 0) {
      // Droht das Wasser, wird der Anlauf zur Flucht.
      if (this.foresee(me, 0, 0, 24).dry === 24) mind.out = { x, y, fire: true, analog: true };
      else {
        mind.hold = 0;
        mind.out = this.flee(me, foe, 0);
      }
      return { ...mind.out, fire: mind.hold > 0 };
    }
    if (me.cooldown === 0 && dist < 100 && random() < BOT_ATTACK[skill]) {
      const power = clamp(dist / 80, 0.35, 1);
      // Nur anlaufen, wenn man bis zum Gegner und ein Stück weiter trocken bleibt.
      const reach = this.foresee(me, x, y, 30, 1.4 + 2 * power);
      if (reach.dry === 30 || Math.hypot(reach.x - me.x, reach.y - me.y) > dist + 12) {
        mind.hold = Math.round(power * CHARGE);
        mind.out = { x, y, fire: true, analog: true };
        return mind.out;
      }
    }
    mind.out = this.flee(me, foe, 0.25);
    return mind.out;
  }

  /** Beste Richtung: trocken bleiben, dickes Eis suchen und, je nach hunt, zum Gegner. */
  private flee(me: Penguin, foe: Penguin, hunt: number): PlayerInput {
    let best: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    let top = -Infinity;
    for (let i = 0; i <= 16; i++) {
      const x = i < 16 ? Math.cos((i / 8) * Math.PI) : 0;
      const y = i < 16 ? Math.sin((i / 8) * Math.PI) : 0;
      const end = this.foresee(me, x, y, 40);
      const value = (end.dry < 40 ? end.dry * 10 - 1000 : 0) + Math.min(this.iceLeft(end.x, end.y), 900) * 0.06 - Math.hypot(end.x - foe.x, end.y - foe.y) * hunt;
      if (value > top) {
        top = value;
        best = { x, y, fire: false, analog: true };
      }
    }
    return best;
  }

  /** Polarlicht: Der Sieger hüpft auf dem Eisblock, der Verlierer treibt vorbei, Fische springen. */
  ending(g: CanvasRenderingContext2D, t: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    sky(g, ["#131a3c", "#182449", "#1d3057", "#244066"], 150);
    for (let i = 0; i < 40; i++) rect(g, "#dff2f8", (i * 83) % W, (i * 37) % 120, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
    for (let x = 0; x < W; x += 5) {
      const y = 34 + Math.sin(x / 34 + t / 40) * 14 + Math.sin(x / 13 - t / 60) * 5;
      rect(g, "#2f8f7c", x, y, 5, 38);
      rect(g, "#58c79a", x, y + 6, 5, 18);
      rect(g, "#a8efc0", x, y + 12, 5, 4);
    }
    for (const [x, w, h] of [[0, 60, 34], [44, 40, 20], [232, 52, 26], [272, 60, 44]] as const) {
      rect(g, "#8cc4da", x, 150 - h, w, h);
      rect(g, "#c3e3ee", x + 4, 150 - h, w - 14, h - 6);
    }
    rect(g, "#1f7394", 0, 150, W, H);
    for (let i = 0; i < 40; i++) rect(g, i % 3 ? "#2c86a8" : "#4fa3c0", ((i * 71 + t * 0.3) % (W + 14)) - 14, 154 + ((i * 47) % 84), 14, 1);
    // Springende Fische im Bogen
    for (let i = 0; i < 3; i++) {
      const f = ((t + i * 47) % 140) / 70;
      if (f > 1) continue;
      const x = 34 + i * 108 + f * 44;
      const y = 178 - Math.sin(f * Math.PI) * 52;
      rect(g, "#f0a030", x - 6, y - 3, 12, 6);
      rect(g, "#f0a030", x - 10, y - 5, 4, 10);
      rect(g, "#2a1420", x + 3, y - 2, 2, 2);
    }
    rect(g, "#5fa6c2", 96, 218, 128, 14);
    rect(g, "#8cc4da", 96, 206, 128, 14);
    rect(g, "#eaf6fa", 96, 196, 128, 12);
    const jump = hop(t, 18);
    rect(g, "#b4d6e3", W / 2 - 34 + jump, 198, 68 - jump * 2, 5);
    big(g, STANDING[winner]!, W / 2, 202 - jump, 1 + 5 * grow(t), { flip: Math.floor(t / 80) % 2 === 1, steps: jump > 2 ? (Math.floor(t / 7) % 2 ? 1 : -1) : 0 });
    const x = 300 - t * 0.65;
    const bob = Math.sin(t / 9) * 2;
    big(g, SWIMMING[1 - winner]!, x, 226 + bob, 2, { flip: true });
    rect(g, "#8fd0e4", x - 20, 224 + bob, 40, 2);
    rect(g, "#1f7394", x - 18, 226 + bob, 36, 3);
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, "#1f7394", 0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      const drift = Math.round(Math.sin(this.tick / 50 + i) * 3);
      rect(g, i % 3 ? "#2c86a8" : "#4fa3c0", ((i * 71) % W) + drift, (i * 47) % H, 10, 1);
    }
    // Nur neu malen, wenn ein Feld dünner wird oder schmilzt.
    const state = this.melt.map((m) => (m <= this.time ? 0 : m - this.time < WARN / 3 ? 1 : m - this.time < WARN ? 2 : 3)).join("");
    this.ice.draw(g, state, (f) => this.drawFloe(f));
    // Wer weiter unten steht, verdeckt den anderen.
    const order = ([0, 1] as const).toSorted((a, b) => this.penguins[a].y - this.penguins[b].y);
    for (const i of order) this.drawPenguin(g, this.penguins[i], i);
    this.fx.draw(g);
  }

  private drawFloe(g: CanvasRenderingContext2D): void {
    const left = this.melt.map((m) => m - this.time);
    // Erst die Kante unter dem Eis, dann die Oberfläche
    left.forEach((n, i) => {
      if (n > 0 && !(left[i + COLS]! > 0)) {
        const x = (i % COLS) * TILE;
        const y = (Math.floor(i / COLS) + 1) * TILE;
        rect(g, "#8cc4da", x, y, TILE, 4);
        rect(g, "#5fa6c2", x, y + 4, TILE, 2);
      }
    });
    left.forEach((n, i) => {
      if (n <= 0) return;
      const x = (i % COLS) * TILE;
      const y = Math.floor(i / COLS) * TILE;
      const thin = n < WARN;
      rect(g, thin ? (n < WARN / 3 ? "#9fd0e2" : "#c3e3ee") : "#eaf6fa", x, y, TILE, TILE);
      if (thin) {
        rect(g, "#5fa6c2", x + 1, y + 2 + (i % 3), 3, 1);
        rect(g, "#5fa6c2", x + 4, y + 3 + (i % 3), 3, 1);
      } else if (i % 7 === 0) rect(g, "#cfe7f0", x + 1, y + 3, 5, 1);
    });
  }

  private drawPenguin(g: CanvasRenderingContext2D, p: Penguin, i: PlayerIndex): void {
    const flip = Math.cos(p.a) < 0;
    if (p.wet) {
      const bob = Math.round(Math.sin(this.tick / 9) * 1.5);
      SWIMMING[i]!.draw(g, p.x, p.y + bob, { flip });
      rect(g, "#8fd0e4", p.x - 9, p.y + 4 + bob, 18, 1);
      rect(g, "#1f7394", p.x - 7, p.y + 5 + bob, 14, 1);
      return;
    }
    if (p.slide > 0) return SLIDING[i]!.draw(g, p.x, p.y, { steps: Math.round((p.a / (2 * Math.PI)) * 32) });
    rect(g, "#b4d6e3", p.x - 6, p.y + 6, 13, 3);
    const speed = Math.hypot(p.vx, p.vy);
    const wobble = p.dizzy > 0 || p.charge > 0 ? 3 : 7;
    const steps = speed > 0.25 || p.dizzy > 0 || p.charge > 0 ? (Math.floor(this.tick / wobble) % 2 ? 1 : -1) : 0;
    const hop = this.pause > 0 || this.result ? Math.abs(Math.round(Math.sin(this.tick / 6) * 5)) : 0;
    STANDING[i]!.draw(g, p.x, p.y - 2 - hop, { flip, steps });
    // Punkte zeigen Richtung und Kraft des Anlaufs.
    for (let n = 0; n < Math.ceil((p.charge / CHARGE) * 5); n++) {
      const d = 14 + n * 7;
      rect(g, "#fffdf0", p.x + Math.cos(p.a) * d - 2, p.y + Math.sin(p.a) * d - 2, 4, 4);
      rect(g, TEAM[i], p.x + Math.cos(p.a) * d - 1.5, p.y + Math.sin(p.a) * d - 1.5, 3, 3);
    }
  }
}
