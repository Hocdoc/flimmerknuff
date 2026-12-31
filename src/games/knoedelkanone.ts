import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, sky } from "../finale";
import { Backdrop, drawNumber, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 3;
export const HP = 3;
const GRAVITY = 0.05;
/** Abschusstempo bei leerer und voller Kraftanzeige. */
const SLOW = 1.4;
const FAST = 5.2;
/** Schritte, bis die Kraftanzeige voll ist; danach fällt sie wieder. */
const CHARGE = 75;
/** Bedenkzeit je Zug. */
export const TURN = 15 * 60;
const STEEP = 1.48;
const FLAT = 0.09;
const PAUSE = 45;
/** Nach so vielen Schüssen gibt es nur noch Riesenknödel, damit jede Runde endet. */
const LATE = 16;
/** Wie weit der Computer beim ersten Versuch danebenliegt; jeder weitere wird genauer. */
const BOT_ERROR = [0.2, 0.13, 0.07] as const;

/** Beide bekommen reihum dieselbe Sorte: normal, Riesenknödel mit großem Krater, Dreierlei teilt sich am Scheitelpunkt. */
const DUMPLINGS = ["normal", "normal", "riesig", "drei"] as const;
type Dumpling = (typeof DUMPLINGS)[number];

const CASTLE = mirror([
  ".........p",
  ".........p",
  "s.ss.ss..s",
  "ssssssssss",
  "slsssssssl",
  "ssssskksss",
  "sssllkksss",
  "ssssssssss",
  "slssssssdd",
  "ssssllsddd",
  "ssssssdddd",
  "ssllssdddd",
  "ssssssdddd",
]);
const CASTLES = TEAM.map((_, i) => new Sprite(CASTLE, { s: i ? "#8f9cc4" : "#c49a8f", l: i ? "#b3bfe0" : "#e0bdb0", k: "#2a1420", d: "#5a3015", p: "#5a3015" }));
const COOK = TEAM.map((c) => new Sprite(mirror(["..www", ".wwww", ".wwww", "..www", "..fff", "..fkf", "..fff", "..mmf", ".tttt", "ttttt", "ftwww", ".twww", ".twww", "..ppp", "..pp.", ".bbb."]), { w: "#fffdf0", f: "#f0b98a", k: "#2a1420", m: "#5a3015", t: c, p: "#3b3450", b: "#2a1420" }));

interface Castle { x: number; y: number; hp: number; angle: number }
interface Shot { x: number; y: number; vx: number; vy: number; kind: Dumpling; small: boolean }

export class Knoedelkanone implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  /** Bodenhöhe je Bildspalte. */
  ground: number[] = [];
  castles: [Castle, Castle];
  shots: Shot[] = [];
  turn: PlayerIndex = 0;
  wind = 0;
  kind: Dumpling = "normal";
  /** Kraft 0 bis 1, null solange Feuer nicht gedrückt ist. */
  charge: number | null = null;
  private held = 0;
  private clock = TURN;
  private wait = 0;
  private shotsFired = 0;
  private starter: PlayerIndex = 1;
  private over = false;
  private ready = false;
  private tick = 0;
  private fx = new Particles();
  private mountains = new Backdrop();
  private soil = new Backdrop();
  private plan: { angle: number; charge: number } | null = null;
  private tries = [0, 0];

  constructor(private o: GameOptions) {
    this.castles = [this.castle(0), this.castle(1)];
    this.startRound();
  }

  get hud(): Hud {
    const blow = Math.round(Math.abs(this.wind) * 1000);
    const arrow = blow === 0 ? "" : this.wind < 0 ? "← " : "→ ";
    return { scores: [this.score[0], this.score[1]], lives: [Math.max(0, this.castles[0].hp), Math.max(0, this.castles[1].hp)], middle: `Wind ${arrow}${blow}` };
  }

  private castle(i: PlayerIndex): Castle {
    return { x: i ? W - 36 : 36, y: 0, hp: HP, angle: 0.8 };
  }

  private startRound(): void {
    const { random } = this.o;
    const peak = 70 + random() * 55;
    const middle = W / 2 + (random() - 0.5) * 50;
    const wide = 38 + random() * 26;
    const bumps = [random() * 6, random() * 6];
    this.ground = Array.from({ length: W }, (_, x) => {
      const hill = Math.exp(-(((x - middle) / wide) ** 2)) * (205 - peak);
      return Math.round(205 - hill + Math.sin(x / 19 + bumps[0]!) * 6 + Math.sin(x / 7 + bumps[1]!) * 2);
    });
    this.castles = [this.castle(0), this.castle(1)];
    for (const c of this.castles) {
      const y = this.ground[c.x]!;
      for (let x = c.x - 14; x <= c.x + 14; x++) this.ground[x] = y;
      c.y = y;
    }
    this.starter = (1 - this.starter) as PlayerIndex;
    this.shotsFired = 0;
    this.tries = [0, 0];
    this.over = false;
    this.startTurn(this.starter);
  }

  private startTurn(i: PlayerIndex): void {
    this.turn = i;
    this.clock = TURN;
    this.charge = null;
    this.ready = false;
    this.plan = null;
    // Wind und Sorte wechseln erst, wenn beide damit geschossen haben.
    if (this.shotsFired % 2 === 0) {
      this.wind = Math.round((this.o.random() * 2 - 1) * 9) / 1000;
      this.kind = this.shotsFired >= LATE ? "riesig" : DUMPLINGS[Math.floor(this.o.random() * DUMPLINGS.length)]!;
    }
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    // Unterhöhlte Burgen sacken ab.
    for (const c of this.castles) {
      let floor = 0;
      for (let x = c.x - 9; x <= c.x + 9; x++) floor += this.ground[x]! / 19;
      c.y = Math.min(c.y + 1.2, Math.max(c.y, floor));
    }
    if (this.shots.length) {
      this.shots = this.shots.flatMap((s) => this.fly(s));
      if (!this.shots.length) this.wait = PAUSE;
      return;
    }
    if (this.wait > 0) {
      if (--this.wait > 0) return;
      this.next();
      return;
    }
    this.aim(inputs[this.turn]);
  }

  private next(): void {
    const [a, b] = this.castles;
    if (this.over) {
      if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
      else this.startRound();
      return;
    }
    if (a.hp > 0 && b.hp > 0) return this.startTurn((1 - this.turn) as PlayerIndex);
    // Fallen beide zugleich, zählt die Runde nicht.
    if (a.hp > 0) this.score[0]++;
    else if (b.hp > 0) this.score[1]++;
    this.over = true;
    this.wait = 90;
  }

  private aim(input: PlayerInput): void {
    const c = this.castles[this.turn];
    if (this.charge === null) c.angle = clamp(c.angle - input.y * 0.014, FLAT, STEEP);
    // Feuer vom vorigen Zug zählt nicht.
    if (!input.fire && this.charge === null) this.ready = true;
    const late = --this.clock <= 0;
    if (input.fire && this.ready && !late) {
      if (this.charge === null) this.held = 0;
      this.held++;
      const phase = (this.held / CHARGE) % 2;
      this.charge = phase > 1 ? 2 - phase : phase;
      return;
    }
    if (this.charge === null && !late) return;
    this.shots = [this.launch(this.turn, c.angle, this.charge ?? 0.5)];
    this.shotsFired++;
    this.tries[this.turn]!++;
    this.charge = null;
    this.fx.burst(this.shots[0]!.x, this.shots[0]!.y, ["#ffffff", "#e8dcc8"], 12, 1.4);
    this.o.sound("boom");
  }

  private launch(i: PlayerIndex, angle: number, charge: number): Shot {
    const c = this.castles[i];
    const speed = SLOW + (FAST - SLOW) * charge;
    const dir = i ? -1 : 1;
    return { x: c.x + dir * Math.cos(angle) * 16, y: c.y - 14 - Math.sin(angle) * 16, vx: dir * Math.cos(angle) * speed, vy: -Math.sin(angle) * speed, kind: this.kind, small: false };
  }

  /** Bewegt um einen Schritt; true = eingeschlagen. */
  private step(s: Shot): boolean {
    s.vx += this.wind;
    s.vy += GRAVITY;
    s.x += s.vx;
    s.y += s.vy;
    const floor = this.ground[Math.round(s.x)];
    return (floor !== undefined && s.y >= floor) || s.y > H || this.castles.some((c) => c.hp > 0 && Math.abs(s.x - c.x) < 10 && s.y > c.y - 13 && s.y < c.y);
  }

  private fly(s: Shot): Shot[] {
    const rising = s.vy < 0;
    if (this.step(s)) {
      this.explode(s);
      return [];
    }
    if (s.x < -60 || s.x > W + 60) return [];
    if (s.kind === "drei" && !s.small && rising && s.vy >= 0) {
      this.o.sound("plop");
      return [-0.5, 0, 0.5].map((d) => ({ ...s, vx: s.vx + d, small: true }));
    }
    return [s];
  }

  private explode(s: Shot): void {
    const r = s.kind === "riesig" ? 27 : s.small ? 11 : 17;
    for (let x = Math.max(0, Math.ceil(s.x - r)); x <= Math.min(W - 1, s.x + r); x++) {
      const half = Math.sqrt(r * r - (x - s.x) ** 2);
      const top = Math.max(this.ground[x]!, s.y - half);
      const dug = s.y + half - top;
      if (dug > 0) this.ground[x] = Math.min(H - 6, Math.round(this.ground[x]! + dug));
    }
    this.fx.burst(s.x, s.y, ["#fff3d8", "#e8c98a", "#7a5a3a", "#ffffff"], r * 2, r / 7);
    this.o.sound("splat");
    this.castles.forEach((c, i) => {
      if (c.hp <= 0) return;
      const d = Math.hypot(s.x - c.x, s.y - (c.y - 7));
      if (d > r + 9) return;
      c.hp -= d < 13 && !s.small ? 2 : 1;
      this.fx.burst(c.x, c.y - 8, [TEAM[i]!, "#c9c3d6", "#ffe27a"], 24, 2.4);
      if (c.hp <= 0) this.o.sound("boom");
    });
  }

  bot(player: PlayerIndex): PlayerInput {
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (player !== this.turn || this.shots.length || this.wait > 0 || this.result) return out;
    this.plan ??= this.think(player);
    const c = this.castles[player];
    const diff = c.angle - this.plan.angle;
    if (this.charge === null && Math.abs(diff) > 0.01) return { ...out, y: clamp(diff / 0.014, -1, 1) };
    // Eine Sekunde zielen, dann laden bis zur geplanten Kraft.
    if (this.clock > TURN - 60) return out;
    return { ...out, fire: this.charge === null || this.charge < this.plan.charge };
  }

  /** Probiert Winkel und Kraft durch und merkt sich den Schuss, der dem Gegner am nächsten kommt. */
  private think(player: PlayerIndex): { angle: number; charge: number } {
    const foe = this.castles[1 - player]!;
    const { random } = this.o;
    let best = { angle: 0.8, charge: 0.7 };
    let least = Infinity;
    for (let angle = 0.35; angle < 1.4; angle += 0.07)
      for (let charge = 0.2; charge <= 0.98; charge += 0.03) {
        const s = this.launch(player, angle, charge);
        for (let n = 0; n < 400 && !this.step(s); n++);
        const miss = Math.hypot(s.x - foe.x, s.y - foe.y + 7) + random() * 6;
        if (miss < least) {
          least = miss;
          best = { angle, charge };
        }
      }
    const error = BOT_ERROR[this.o.skill] * 0.78 ** this.tries[player]!;
    return { angle: best.angle, charge: clamp(best.charge + (random() * 2 - 1) * error, 0.05, 0.99) };
  }

  /** Der Sieger tanzt neben einem Berg Knödel, die Burg des Verlierers ist eine Ruine. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    sky(g, ["#5a9ac8", "#7fb4d6", "#a8cfe0", "#d6e8e0"], 180);
    for (const [x, h] of [[30, 70], [100, 110], [190, 90], [280, 120]] as const) for (let k = 0; k < h; k += 4) rect(g, k > h - 24 ? "#ffffff" : "#8a9ab4", x - (h - k) * 0.6, 180 - k, (h - k) * 1.2, 4);
    rect(g, "#6fa84e", 0, 178, W, H);
    rect(g, "#8cc466", 0, 178, W, 4);
    const side = winner ? -1 : 1;
    const heap = W / 2 - side * 84;
    for (let row = 0; row < 5; row++) for (let k = 0; k < 5 - row; k++) {
      if (time < 20 + row * 16 + k * 3) continue;
      const x = heap + (k - (4 - row) / 2) * 22;
      const y = 214 - row * 17;
      rect(g, "#c9ab78", x - 10, y - 7, 20, 15);
      rect(g, "#fff3d8", x - 9, y - 9, 18, 15);
      rect(g, "#fff3d8", x - 7, y - 11, 14, 19);
      rect(g, "#6fa84e", x - 3, y - 6, 2, 2);
      rect(g, "#6fa84e", x + 3, y - 2, 2, 2);
    }
    big(g, COOK[winner]!, W / 2, 224 - hop(time, 22), 6);
    const x = W / 2 + side * 104;
    big(g, CASTLES[1 - winner]!, x, 216, 3, { steps: Math.min(4, time / 14) * side });
    for (let i = 0; i < 14; i++) rect(g, i % 2 ? "#8a8794" : "#6b6474", x - 34 + ((i * 23) % 68), 210 + ((i * 7) % 12), 8, 6);
  }

  /** Berg und Wiese; neu gemalt, wenn ein Knödel ein Loch reißt. */
  private paintSoil(g: CanvasRenderingContext2D): void {
    this.ground.forEach((y, x) => {
      rect(g, "#7a5a3a", x, y, 1, H - y);
      rect(g, "#6fa84e", x, y, 1, 5);
      rect(g, "#8cc466", x, y, 1, 2);
      if ((x * 7) % 11 < 2) rect(g, "#64482c", x, y + 12 + ((x * 13) % 40), 2, 3);
    });
  }

  /** Himmel und ferne Berge. */
  private paintMountains(g: CanvasRenderingContext2D): void {
    sky(g, ["#5a9ac8", "#74aed2", "#92c2dc", "#b4d6e2", "#d6e8e0"], 200);
    for (const [x, h] of [[20, 60], [90, 100], [150, 74], [236, 112], [310, 80]] as const) for (let k = 0; k < h; k += 4) rect(g, k > h - 20 ? "#eef4f8" : "#9ab0c8", x - (h - k) * 0.7, 200 - k, (h - k) * 1.4, 4);
    rect(g, "#9ab0c8", 0, 200, W, H - 200);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.mountains.draw(g, 0, (b) => this.paintMountains(b));
    // Wolken ziehen mit dem Wind.
    for (let i = 0; i < 4; i++) {
      const x = ((((i * 97 + this.tick * this.wind * 40) % (W + 60)) + W + 60) % (W + 60)) - 40;
      rect(g, "#ffffff", x, 22 + i * 13, 34, 6);
      rect(g, "#ffffff", x + 7, 18 + i * 13, 18, 5);
    }
    this.soil.draw(g, this.ground.join(), (b) => this.paintSoil(b));
    this.castles.forEach((c, i) => {
      const dir = i ? -1 : 1;
      if (c.hp <= 0) {
        for (let k = 0; k < 10; k++) rect(g, k % 2 ? "#8a8794" : "#6b6474", c.x - 12 + ((k * 7) % 22), c.y - 3 - ((k * 5) % 7), 6, 5);
        return;
      }
      // Rohr aus Klötzchen, damit es in jedem Winkel pixelig bleibt
      for (let d = 4; d < 17; d += 2) rect(g, "#2a2433", c.x + dir * Math.cos(c.angle) * d - 2, c.y - 14 - Math.sin(c.angle) * d - 2, 5, 5);
      CASTLES[i]!.draw(g, c.x, c.y - 6);
      const wave = Math.floor(this.tick / 10) % 2;
      rect(g, TEAM[i]!, c.x + 1, c.y - 24, 9, 5 + wave);
      rect(g, "#5a3015", c.x, c.y - 24, 1, 12);
      for (let k = c.hp; k < HP; k++) rect(g, "#2a1420", c.x - 7 + k * 5, c.y - 9 + k * 2, 3, 4);
    });
    if (!this.shots.length && this.wait === 0 && !this.result) this.drawAim(g);
    for (const s of this.shots) {
      const r = s.kind === "riesig" ? 7 : s.small ? 3 : 5;
      if (s.y < 0) {
        rect(g, "#fffdf0", s.x - 2, 2, 5, 5); // Pfeil: fliegt oberhalb des Bildes
        continue;
      }
      rect(g, "#a88a58", s.x - r, s.y - r + 1, r * 2, r * 2);
      rect(g, "#fff3d8", s.x - r, s.y - r + 1, r * 2, r * 2 - 3);
      rect(g, "#fff3d8", s.x - r + 1, s.y - r, r * 2 - 2, r * 2 - 1);
      rect(g, "#6fa84e", s.x - 1, s.y - 1, 2, 2);
    }
    if (this.over)
      for (const [i, x] of [[0, W / 2 - 50], [1, W / 2 + 50]] as const) {
        drawNumber(g, this.score[i], x + 3, 67, 10, "#fffdf0");
        drawNumber(g, this.score[i], x, 64, 10, TEAM[i]);
      }
    this.fx.draw(g);
  }

  private drawAim(g: CanvasRenderingContext2D): void {
    const c = this.castles[this.turn];
    const dir = this.turn ? -1 : 1;
    for (let d = 22; d < 52; d += 5) rect(g, "#fffdf0", c.x + dir * Math.cos(c.angle) * d - 1, c.y - 14 - Math.sin(c.angle) * d - 1, 2, 2);
    const bob = Math.floor(this.tick / 12) % 2;
    for (let k = 0; k < 4; k++) rect(g, TEAM[this.turn], c.x - 4 + k, c.y - 38 + k + bob, 8 - k * 2, 1);
    // Kraftanzeige
    const x = this.turn ? W - 78 : 8;
    rect(g, "#2a1420", x, 226, 70, 9);
    const power = this.charge ?? 0;
    for (let k = 0; k < 22; k++) if (k / 22 < power) rect(g, k > 16 ? "#d4301c" : k > 9 ? "#f0a030" : "#66b765", x + 2 + k * 3, 228, 2, 5);
    // Sorte dieses Zuges
    const count = this.kind === "drei" ? 3 : 1;
    for (let k = 0; k < count; k++) rect(g, "#fff3d8", x + (this.turn ? -12 - k * 9 : 76 + k * 9), 226, this.kind === "riesig" ? 10 : 7, this.kind === "riesig" ? 10 : 7);
    if (this.clock < 300) drawNumber(g, Math.ceil(this.clock / 60), W / 2, 30, 5, "#d4301c");
  }
}
