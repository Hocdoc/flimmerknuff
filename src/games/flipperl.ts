import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop } from "../finale";
import { disc, drawNumber, FineBackdrop, Particles, pill, rect, TEAM } from "../gfx";
import { at, fade, INK, line, pose, shape, shine, type G } from "../vector";

export const GOAL = 7;
const R = 5;
const TOP = 10;
const BOTTOM = H - 10;
const MIDDLE = H / 2;
/** Der Tisch ist zu beiden Seiten hin abschüssig: Jede Kugel rollt zu dem, in dessen Hälfte sie liegt. */
const SLOPE = 0.03;
const FASTEST = 7;
const SUB = 5;
/** Drehpunkte der Flipperfinger, von der eigenen Seite aus gemessen. */
const PIVOT = { x: 32, y: 49 } as const;
const LENGTH = 40;
const THICK = 4.5;
/** Winkel gegen die Senkrechte zur Mitte hin: in Ruhe schräg nach hinten, geschlagen nach vorn. */
const REST = -0.5;
const UP = 0.55;
const SNAP = 0.2;
const BACK = 0.1;
const NUDGE_REST = 110;
/** Nach so vielen Treffern an Gondeln und Pilzen kommt eine zweite Kugel. */
const MULTI = 14;
/** So lange darf eine Kugel in einer Hälfte bleiben, dann rüttelt der Tisch. */
const TILT = 60 * 14;
const WHEEL = 31;
const BUMPERS = [[W / 2, 44], [W / 2, H - 44]] as const;
/** Computer je Schwierigkeit: wie oft er danebenhaut und wie ungenau er den Moment trifft. */
const BOTS = [
  { miss: 0.34, late: 6 },
  { miss: 0.17, late: 3.5 },
  { miss: 0.05, late: 1.5 },
] as const;

export interface Ball { x: number; y: number; vx: number; vy: number; side: number; stay: number; trail: number[] }
interface Finger { angle: number; speed: number }
interface Lamp { x: number; y: number; on: boolean; owner: PlayerIndex }
type Segment = readonly [number, number, number, number];

/** Wände der linken Hälfte; die rechte ist ihr Spiegelbild. */
const WALLS: readonly Segment[] = [
  [104, TOP, W / 2, TOP],
  [104, TOP, PIVOT.x, MIDDLE - PIVOT.y],
  [104, BOTTOM, W / 2, BOTTOM],
  [104, BOTTOM, PIVOT.x, MIDDLE + PIVOT.y],
  [PIVOT.x, MIDDLE - PIVOT.y, -12, MIDDLE - PIVOT.y + 6],
  [PIVOT.x, MIDDLE + PIVOT.y, -12, MIDDLE + PIVOT.y - 6],
];
const SEGMENTS: readonly Segment[] = WALLS.flatMap((s) => [s, [W - s[0], s[1], W - s[2], s[3]] as const]);

export class Flipperl implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  balls: Ball[] = [];
  /** Je Seite der obere und der untere Finger. */
  fingers: [[Finger, Finger], [Finger, Finger]] = [this.pair(), this.pair()];
  /** Drei Lampen vor jedem Spieler: Sind alle an, verschließt ein Gitter einmal das eigene Loch. */
  lamps: Lamp[] = ([0, 1] as const).flatMap((owner) => [-1, 0, 1].map((k) => ({ x: owner ? W - 104 + Math.abs(k) * 8 : 104 - Math.abs(k) * 8, y: MIDDLE + k * 42, on: false, owner })));
  gate: [boolean, boolean] = [false, false];
  private nudges = [0, 0];
  private hits = 0;
  private wait = 70;
  private server: PlayerIndex;
  private spin = 0;
  private tick = 0;
  private glow = [0, 0, 0, 0, 0, 0];
  private shake = 0;
  private back = new FineBackdrop();
  private fx = new Particles();
  private minds = [0, 1].map(() => ({ plan: 0, miss: false, late: 0, hold: 0, which: 0 }));

  constructor(private o: GameOptions) {
    this.server = o.random() < 0.5 ? 0 : 1;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: this.balls.length > 1 ? t("Zwei Kugeln!", "Two balls!") : t(`Bis ${GOAL}`, `First to ${GOAL}`) };
  }

  private pair(): [Finger, Finger] {
    return [{ angle: REST, speed: 0 }, { angle: REST, speed: 0 }];
  }

  /** Dreh- und Endpunkt eines Fingers. */
  finger(side: PlayerIndex, k: 0 | 1, angle = this.fingers[side][k].angle): { x: number; y: number; tx: number; ty: number } {
    const dir = side ? -1 : 1;
    const down = k ? -1 : 1;
    const x = side ? W - PIVOT.x : PIVOT.x;
    const y = MIDDLE - down * PIVOT.y;
    return { x, y, tx: x + dir * Math.sin(angle) * LENGTH, ty: y + down * Math.cos(angle) * LENGTH };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    this.glow = this.glow.map((n) => Math.max(0, n - 1));
    if (this.shake > 0) this.shake--;
    if (this.result) return;
    this.spin += 0.011;
    for (const i of [0, 1] as const) this.control(i, inputs[i]);
    if (this.wait > 0) {
      if (--this.wait === 0) this.serve();
      return;
    }
    for (let n = 0; n < SUB; n++) {
      for (const pair of this.fingers) for (const f of pair) f.angle = clamp(f.angle + f.speed / SUB, REST, UP);
      for (const b of this.balls) this.roll(b);
    }
    for (const b of this.balls) {
      b.trail.unshift(b.x, b.y);
      b.trail.length = Math.min(b.trail.length, 16);
      const side = b.x < W / 2 ? 0 : 1;
      b.stay = side === b.side ? b.stay + 1 : 0;
      b.side = side;
      if (b.stay > TILT) {
        b.stay = 0;
        b.vx = (side ? -1 : 1) * 5;
        b.vy = (this.o.random() - 0.5) * 4;
        this.shake = 16;
        this.o.sound("clang");
      }
    }
    if (this.balls.length > 1) this.collide(this.balls[0]!, this.balls[1]!);
    this.balls = this.balls.filter((b) => this.keep(b));
    // Der letzte Punkt beendet die Partie, auch wenn noch eine Kugel rollt.
    if (Math.max(...this.score) >= GOAL) this.balls = [];
    if (this.balls.length || this.wait) return;
    if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
    else this.wait = 70;
  }

  private control(i: PlayerIndex, input: PlayerInput): void {
    const wants = [input.fire || input.y < -0.4, input.fire || input.y > 0.4];
    this.fingers[i].forEach((f, k) => {
      const goal = wants[k] ? SNAP : -BACK;
      if (goal > 0 && f.speed <= 0 && f.angle < UP - 0.1) this.o.sound("clink");
      // Am Anschlag steht der Finger still und schiebt die Kugel nicht mehr.
      f.speed = (goal > 0 && f.angle >= UP) || (goal < 0 && f.angle <= REST) ? 0 : goal;
    });
    if (this.nudges[i]! > 0) this.nudges[i]!--;
    else if (Math.abs(input.x) > 0.6 && !this.wait) {
      // Rempeln stößt nur Kugeln in der eigenen Hälfte.
      for (const b of this.balls) if (b.side === i) {
        b.vx += Math.sign(input.x) * 1.3;
        b.vy += (this.o.random() - 0.5) * 1.2;
      }
      this.nudges[i] = NUDGE_REST;
      this.shake = 10;
      this.o.sound("bounce");
    }
  }

  private serve(): void {
    const dir = this.server ? 1 : -1;
    this.balls = [this.ball(W / 2 + dir * 42, MIDDLE + (this.o.random() - 0.5) * 60, dir)];
    this.hits = 0;
    this.o.sound("plop");
  }

  private ball(x: number, y: number, dir: number): Ball {
    return { x, y, vx: dir * (0.6 + this.o.random() * 0.5), vy: (this.o.random() - 0.5) * 2.4, side: dir > 0 ? 1 : 0, stay: 0, trail: [] };
  }

  /** false = durchs Loch gefallen. */
  private keep(b: Ball): boolean {
    if (b.x > -R && b.x < W + R) return true;
    const loser: PlayerIndex = b.x < 0 ? 0 : 1;
    this.score[1 - loser]!++;
    this.server = loser;
    this.fx.burst(loser ? W - 8 : 8, b.y, [TEAM[1 - loser]!, "#ffe27a", "#ffffff"], 34, 3);
    this.fx.points(loser ? 70 : W - 70, MIDDLE, 1, "#ffffff");
    this.o.sound("lose");
    return false;
  }

  private roll(b: Ball): void {
    b.vx += ((b.x < W / 2 ? -1 : 1) * SLOPE) / SUB;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > FASTEST) {
      b.vx *= FASTEST / speed;
      b.vy *= FASTEST / speed;
    }
    b.x += b.vx / SUB;
    b.y += b.vy / SUB;
    for (const [x0, y0, x1, y1] of SEGMENTS) this.touch(b, x0, y0, x1, y1, R, 0.62, 0, 0, 0);
    for (const i of [0, 1] as const) {
      const shut = i ? b.x > W - 6 - R : b.x < 6 + R;
      if (this.gate[i] && shut && Math.abs(b.y - MIDDLE) < PIVOT.y) {
        this.gate[i] = false;
        b.vx = (i ? -1 : 1) * Math.max(3.4, Math.abs(b.vx));
        b.x = i ? W - 6 - R : 6 + R;
        this.fx.burst(b.x, b.y, ["#ffe27a", "#ffffff"], 24, 2.4);
        this.o.sound("clang");
      }
      for (const k of [0, 1] as const) {
        const f = this.finger(i, k);
        const flip = this.fingers[i][k];
        const spin = flip.speed > 0 ? flip.speed * (i ? 1 : -1) * (k ? -1 : 1) : 0;
        this.touch(b, f.x, f.y, f.tx, f.ty, R + THICK, 0.35, spin, f.x, f.y);
      }
    }
    for (let k = 0; k < 4; k++) {
      const a = this.spin + (k * Math.PI) / 2;
      this.bump(b, W / 2 + Math.cos(a) * WHEEL, MIDDLE + Math.sin(a) * WHEEL, 8, 2.6, k);
    }
    BUMPERS.forEach(([x, y], k) => this.bump(b, x, y, 12, 3.2, 4 + k));
    for (const l of this.lamps) {
      if (l.on || Math.hypot(b.x - l.x, b.y - l.y) > R + 6) continue;
      l.on = true;
      this.o.sound("coin");
      this.fx.burst(l.x, l.y, ["#ffe27a", TEAM[l.owner]], 12, 1.6);
      const own = this.lamps.filter((x) => x.owner === l.owner);
      if (!own.every((x) => x.on)) continue;
      for (const x of own) x.on = false;
      this.gate[l.owner] = true;
      this.o.sound("power");
    }
  }

  /** Kugel gegen Strecke; spin ist die Drehung des Fingers um (px, py). */
  private touch(b: Ball, x0: number, y0: number, x1: number, y1: number, reach: number, bounce: number, spin: number, px: number, py: number): void {
    const [lx, ly] = [x1 - x0, y1 - y0];
    const along = clamp(((b.x - x0) * lx + (b.y - y0) * ly) / (lx * lx + ly * ly), 0, 1);
    const [cx, cy] = [x0 + lx * along, y0 + ly * along];
    const d = Math.hypot(b.x - cx, b.y - cy);
    if (d >= reach || d === 0) return;
    const [nx, ny] = [(b.x - cx) / d, (b.y - cy) / d];
    b.x = cx + nx * reach;
    b.y = cy + ny * reach;
    const [sx, sy] = [-(cy - py) * spin, (cx - px) * spin];
    const into = (b.vx - sx) * nx + (b.vy - sy) * ny;
    if (into >= 0) return;
    b.vx -= (1 + bounce) * into * nx;
    b.vy -= (1 + bounce) * into * ny;
    if (into < -2.5) this.fx.burst(cx, cy, ["#ffffff"], 4, 1);
  }

  private bump(b: Ball, x: number, y: number, r: number, kick: number, k: number): void {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d >= r + R || d === 0) return;
    const [nx, ny] = [(b.x - x) / d, (b.y - y) / d];
    b.x = x + nx * (r + R);
    b.y = y + ny * (r + R);
    const into = b.vx * nx + b.vy * ny;
    b.vx += (kick - Math.min(0, into)) * nx;
    b.vy += (kick - Math.min(0, into)) * ny;
    this.glow[k] = 14;
    this.fx.burst(b.x, b.y, ["#ffe27a", "#ff7a52"], 6, 1.4);
    this.o.sound("bounce");
    if (++this.hits < MULTI || this.balls.length > 1) return;
    this.hits = 0;
    const dir = b.x < W / 2 ? 1 : -1;
    this.balls.push(this.ball(W / 2 + dir * 46, MIDDLE, dir));
    this.o.sound("level");
  }

  private collide(a: Ball, b: Ball): void {
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d >= R * 2 || d === 0) return;
    const [nx, ny] = [(a.x - b.x) / d, (a.y - b.y) / d];
    const push = (R * 2 - d) / 2;
    a.x += nx * push;
    a.y += ny * push;
    b.x -= nx * push;
    b.y -= ny * push;
    const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (into >= 0) return;
    a.vx -= into * nx;
    a.vy -= into * ny;
    b.vx += into * nx;
    b.vy += into * ny;
    this.o.sound("tick");
  }

  bot(player: PlayerIndex): PlayerInput {
    const mind = this.minds[player]!;
    const still = { x: 0, y: 0, fire: false, analog: true };
    if (mind.hold > 0) {
      mind.hold--;
      return { ...still, y: mind.which ? 1 : -1 };
    }
    const own = (x: number) => (player ? W - x : x);
    const level = BOTS[this.o.skill];
    const ball = this.balls.filter((b) => b.side === player).sort((a, b) => own(a.x) - own(b.x))[0];
    if (!ball || own(ball.x) > 75) {
      mind.plan = 0;
      return still;
    }
    if (!mind.plan) Object.assign(mind, { plan: 1, miss: this.o.random() < level.miss, late: (this.o.random() - 0.5) * 2 * level.late });
    if (mind.miss) return still;
    // Er schlägt, sobald die Kugel den Finger fast berührt.
    const k = ball.y < MIDDLE ? 0 : 1;
    const f = this.finger(player, k, REST);
    const [lx, ly] = [f.tx - f.x, f.ty - f.y];
    const along = ((ball.x - f.x) * lx + (ball.y - f.y) * ly) / (LENGTH * LENGTH);
    const gap = Math.abs((ball.x - f.x) * ly - (ball.y - f.y) * lx) / LENGTH;
    const coming = (player ? ball.vx : -ball.vx) > -0.4;
    if (along > 0.35 && along < 1.25 && coming && gap < R + THICK + 4 + mind.late + Math.abs(ball.vx) * 2) {
      Object.assign(mind, { hold: 12, which: k, plan: 0 });
    }
    return still;
  }

  /** Der Sieger reitet auf der Kugel. */
  ending(g: G, time: number): void {
    const winner = this.score[0] >= this.score[1] ? 0 : 1;
    this.back.draw(g, "ende", paintFair);
    drawWheel(g, 236, 96, 62, time / 60, [0, 0, 0, 0], 8);
    rect(g, "#3a2450", 0, 200, W, 40);
    rect(g, "#5c3a78", 0, 200, W, 4);
    const x = 104 + Math.sin(time / 30) * 34;
    drawBall(g, x, 180, 28, time / 20);
    drawKid(g, x, 154 - hop(time, 8), 2.3, winner, true, time);
    drawKid(g, 284, 226, 1.7, (1 - winner) as PlayerIndex, false, time);
  }

  draw(g: G): void {
    this.back.draw(g, "tisch", paintTable);
    g.save();
    if (this.shake > 0) g.translate(Math.sin(this.tick * 2) * this.shake * 0.15, 0);
    drawWheel(g, W / 2, MIDDLE, WHEEL, this.spin, this.glow, 8);
    BUMPERS.forEach(([x, y], k) => drawMushroom(g, x, y, this.glow[4 + k]! > 0));
    for (const l of this.lamps) {
      disc(g, INK, l.x, l.y, 6.4);
      disc(g, l.on ? "#ffe27a" : "#6a5480", l.x, l.y, 5.4);
      disc(g, l.on ? "#ffffff" : TEAM[l.owner], l.x, l.y, 2.6);
      if (!l.on) continue;
      g.globalAlpha = 0.25;
      disc(g, "#ffe27a", l.x, l.y, 11 + Math.sin(this.tick / 8));
      g.globalAlpha = 1;
    }
    for (const i of [0, 1] as const) {
      if (this.gate[i]) for (let y = MIDDLE - 34; y <= MIDDLE + 34; y += 8) pill(g, this.tick % 20 < 10 ? "#ffe27a" : "#ffb52e", i ? W - 6 : 2, y - 3, 4, 6, 1.5);
      for (const k of [0, 1] as const) {
        const f = this.finger(i, k);
        line(g, "#2a1840", THICK * 2 + 2.4, [f.x, f.y], [f.tx, f.ty]);
        line(g, TEAM[i], THICK * 2, [f.x, f.y], [f.tx, f.ty]);
        line(g, i ? "#7c9cf0" : "#ff8a70", 2, [f.x + (i ? -2 : 2), f.y], [f.tx + (i ? -2 : 2), f.ty]);
        disc(g, "#fff3d8", f.x, f.y, 3.2);
        disc(g, "#8a7a9c", f.x, f.y, 1.5);
      }
    }
    for (const b of this.balls) {
      for (let k = b.trail.length - 2; k >= 2; k -= 2) {
        g.globalAlpha = 0.25 * (1 - k / 16);
        disc(g, "#fff3d8", b.trail[k]!, b.trail[k + 1]!, R * (1 - k / 22));
      }
      g.globalAlpha = 0.3;
      disc(g, "#120820", b.x + 2, b.y + 3, R);
      g.globalAlpha = 1;
      drawBall(g, b.x, b.y, R, (b.x + b.y) / 9);
    }
    g.restore();
    for (const [i, x] of [[0, 84], [1, W - 84]] as const) {
      g.globalAlpha = this.wait || this.result ? 1 : 0.3;
      drawNumber(g, this.score[i], x, MIDDLE, this.wait || this.result ? 8 : 5, this.wait ? "#ffffff" : TEAM[i]);
      g.globalAlpha = 1;
    }
    this.fx.draw(g);
  }
}

function drawBall(g: G, x: number, y: number, r: number, roll: number): void {
  g.fillStyle = shine(g, x, y, r, "#ffffff", "#c8cede", "#5a6078");
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.35;
  disc(g, "#2a2433", x + Math.cos(roll) * r * 0.5, y + Math.sin(roll) * r * 0.5, r * 0.22);
  g.globalAlpha = 1;
  disc(g, "#ffffff", x - r * 0.35, y - r * 0.4, r * 0.24);
}

function drawMushroom(g: G, x: number, y: number, hot: boolean): void {
  g.globalAlpha = 0.3;
  disc(g, "#120820", x + 2, y + 4, 12.5);
  g.globalAlpha = 1;
  disc(g, INK, x, y, 12.8);
  disc(g, hot ? "#fff3a8" : "#e8622c", x, y, 11.8);
  disc(g, hot ? "#ffffff" : "#ffb52e", x, y, 7.6);
  disc(g, hot ? "#ffb52e" : "#fff3d8", x, y, 4);
  for (let k = 0; k < 8; k++) disc(g, "#fff3d8", x + Math.cos(k * 0.785) * 9.8, y + Math.sin(k * 0.785) * 9.8, 1.1);
}

/** Riesenrad von oben: vier Gondeln stoßen die Kugel weg. */
function drawWheel(g: G, x: number, y: number, r: number, spin: number, glow: readonly number[], size: number): void {
  g.strokeStyle = "#f4d9a0";
  g.lineWidth = 1.6;
  for (const q of [r, r * 0.62]) {
    g.beginPath();
    g.arc(x, y, q, 0, Math.PI * 2);
    g.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const a = spin + (k * Math.PI) / 4;
    line(g, k % 2 ? "#c89a5c" : "#f4d9a0", 1.1, [x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  disc(g, "#d4301c", x, y, r * 0.16);
  disc(g, "#ffe27a", x, y, r * 0.08);
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 2;
    const [cx, cy] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
    disc(g, INK, cx, cy, size + 0.8);
    disc(g, glow[k] ? "#fff3a8" : "#b8283a", cx, cy, size);
    pill(g, glow[k] ? "#ffffff" : "#ffe9c4", cx - size * 0.6, cy - size * 0.45, size * 1.2, size * 0.6, 1.4);
  }
}

function paintFair(g: G): void {
  g.fillStyle = fade(g, 0, 0, 0, 200, "#1d1440", "#5a2c6c", "#d8688a");
  g.fillRect(0, 0, W, H);
  for (let k = 0; k < 50; k++) disc(g, "#fff3d8", (k * 89) % W, (k * 37) % 120, k % 5 ? 0.6 : 1.1);
  for (const [x, c] of [[20, "#d4301c"], [150, "#2350b8"]] as const) {
    shape(g, "#fff3d8", `M${x} 200v-34h70v34z`, INK);
    for (let k = 0; k < 5; k++) pill(g, k % 2 ? "#fff3d8" : c, x - 4 + k * 15.6, 158, 15.6, 14, [2, 2, 7, 7]);
  }
}

function paintTable(g: G): void {
  g.fillStyle = fade(g, 0, 0, 0, H, "#8a5a34", "#5e3a22");
  g.fillRect(0, 0, W, H);
  for (let k = 0; k < 40; k++) line(g, k % 2 ? "#6e452a" : "#9a683e", 0.7, [(k * 53) % W, (k * 29) % H], [((k * 53) % W) + 40, (k * 29) % H]);
  const field = `M104 ${TOP}H${W - 104}L${W - PIVOT.x} ${MIDDLE - PIVOT.y}L${W + 12} ${MIDDLE - PIVOT.y + 6}V${MIDDLE + PIVOT.y - 6}L${W - PIVOT.x} ${MIDDLE + PIVOT.y}L${W - 104} ${BOTTOM}H104L${PIVOT.x} ${MIDDLE + PIVOT.y}L-12 ${MIDDLE + PIVOT.y - 6}V${MIDDLE - PIVOT.y + 6}L${PIVOT.x} ${MIDDLE - PIVOT.y}Z`;
  const felt = g.createLinearGradient(0, 0, W, 0);
  for (const [k, c] of [[0, "#a03048"], [0.4, "#4a2a68"], [0.6, "#3a2c74"], [1, "#2a4494"]] as const) felt.addColorStop(k, c);
  shape(g, felt, field, "#f4c35c", 5);
  shape(g, "transparent", field, "#8a4a1c", 1.4);
  g.save();
  g.clip(new Path2D(field));
  g.globalAlpha = 0.1;
  // Strahlen vom Riesenrad aus und Lichterketten
  for (let k = 0; k < 16; k += 2) {
    const [a, b] = [(k * Math.PI) / 8, ((k + 1) * Math.PI) / 8];
    shape(g, "#ffffff", `M${W / 2} ${MIDDLE}L${W / 2 + Math.cos(a) * 260} ${MIDDLE + Math.sin(a) * 260}L${W / 2 + Math.cos(b) * 260} ${MIDDLE + Math.sin(b) * 260}Z`);
  }
  g.globalAlpha = 0.3;
  disc(g, "#1b1030", W / 2, MIDDLE, 46);
  g.globalAlpha = 1;
  g.restore();
  // Pfeile zeigen, wohin der Tisch abfällt.
  g.globalAlpha = 0.3;
  for (const dir of [-1, 1]) for (let k = 0; k < 3; k++) line(g, "#ffffff", 2, [W / 2 + dir * (62 + k * 9), MIDDLE - 78], [W / 2 + dir * (67 + k * 9), MIDDLE - 73], [W / 2 + dir * (62 + k * 9), MIDDLE - 68]);
  g.globalAlpha = 1;
  for (const [x, y] of [[104, TOP], [W - 104, TOP], [104, BOTTOM], [W - 104, BOTTOM]] as const) {
    disc(g, INK, x, y, 5);
    disc(g, "#ffe27a", x, y, 3.8);
  }
  for (const [i, x] of [[0, 30], [1, W - 30]] as const) for (const y of [34, H - 34]) at(g, x, y, () => {
    shape(g, TEAM[i], "M0 -14L4 -4L14 -4L6 2.5L9 12.5L0 6.5L-9 12.5L-6 2.5L-14 -4L-4 -4Z", "#fff3d8", 1.4);
  });
}

/** Kind mit Zuckerwatte. */
function drawKid(g: G, x: number, y: number, size: number, i: PlayerIndex, glad: boolean, time: number): void {
  pose(g, x, y, { size, flip: i === 1 }, () => {
    shape(g, "#2c3a68", "M-5 -10h10l1 10h-4.5l-1.5 -6l-1.5 6h-4.5z", INK);
    shape(g, TEAM[i], "M-6 -21q6 -4 12 0l1 12h-14z", INK);
    const wave = glad ? Math.sin(time / 8) * 2 : 4;
    line(g, "#f0b98a", 2.8, [6, -18], [11, -23 + wave]);
    line(g, "#fff3d8", 1.2, [11, -21 + wave], [12, -28 + wave]);
    disc(g, "#ff9cc4", 12.3, -32 + wave, 5.4);
    disc(g, "#ffc8e0", 10.8, -33.6 + wave, 2.6);
    line(g, "#f0b98a", 2.8, [-6, -18], [-9, -12]);
    disc(g, INK, 0, -27, 7);
    disc(g, "#f0b98a", 0, -27, 6.3);
    shape(g, "#6a3c1c", "M-7 -27q0 -9 7 -8.5q7 0 7 8.5q-3 -5 -7 -5t-7 5z", INK, 0.6);
    for (const ex of [-2.2, 2.2]) disc(g, INK, ex, -27, 0.9);
    line(g, "#a03c2c", 1, [-2.2, glad ? -24 : -22.8], [0, glad ? -22.8 : -24], [2.2, glad ? -24 : -22.8]);
  });
}
