import { t } from "../i18n";
import { H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop } from "../finale";
import { Backdrop, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

const CELL = 20;
export const ROWS = 12;
/** Reihen von oben: 0 Teiche, 1–4 Bach, 5 Böschung, 6–10 Straße, 11 Start. */
export const BANK = 5;
const START = 11;
/** Dauer eines Sprungs; gehaltene Richtung springt danach weiter. */
const HOP = 9;
const REST = 3;
const SAFE = 60;
/** Halbe Breite der Kröte beim Zusammenstoß. */
const HALF = 6;
/** Zeitbonus: nach so vielen Schritten ist er aufgebraucht. */
const BONUS_TIME = 40 * 60;
export const PONDS = [32, 96, 160, 224, 288] as const;
const POND_HALF = 14;
const FLY_POINTS = 200;
const EXTRA_LIFE = 3000;
const PACE = [0.7, 1, 1.3] as const;
/** Seerosen tauchen reihum ab. */
const DIVE = 260;
const UNDER = 70;

/** Wie oft der Computer unbedacht losspringt. */
const HASTE = [0.12, 0.08, 0.05] as const;
/** Hoch, rechts, links, runter, warten. */
const MOVES = [[0, -1], [1, 0], [-1, 0], [0, 1], [0, 0]] as const;

type Kind = "auto" | "laster" | "roller" | "traktor" | "bus" | "stamm" | "rose" | "boot";
interface Lane { row: number; kind: Kind; speed: number; length: number; gap: number }
/** Tempo in Pixeln je Schritt, minus heißt nach links. Länge und Abstand in Pixeln. */
/** Ohne die Böschung: Reihe 1–4 steht an Stelle 0–3, Reihe 6–10 an Stelle 4–8. */
const LANES: readonly Lane[] = [
  { row: 1, kind: "stamm", speed: 0.55, length: 76, gap: 56 },
  { row: 2, kind: "rose", speed: -0.7, length: 56, gap: 50 },
  { row: 3, kind: "stamm", speed: 0.85, length: 100, gap: 66 },
  { row: 4, kind: "boot", speed: -0.45, length: 52, gap: 48 },
  { row: 6, kind: "laster", speed: -0.75, length: 44, gap: 96 },
  { row: 7, kind: "roller", speed: 1.5, length: 18, gap: 142 },
  { row: 8, kind: "auto", speed: -1, length: 26, gap: 86 },
  { row: 9, kind: "bus", speed: 0.65, length: 54, gap: 110 },
  { row: 10, kind: "traktor", speed: -0.5, length: 28, gap: 88 },
];

const TOAD = (c: string, d: string, l: string) => ({ g: c, d, l, w: "#fffdf0", k: "#2a1420" });
const LOOKS = [TOAD("#d4301c", "#8f1a0d", "#ff9a7d"), TOAD("#2350b8", "#14307a", "#9dbcff")];
const SIT = LOOKS.map((c) => new Sprite(mirror(["..ww..", ".gwkgg", ".gwwgg", "..gggg", "g.gglg", "gggggg", ".ggdgg", ".gggggl", "gggggg", "gg.ggd", "dg.ggg", "dd..dd"].map((r) => r.slice(0, 6))), c));
const JUMP = LOOKS.map((c) => new Sprite(mirror(["g.ww..", "ggwkgg", ".gwwgg", "..gggg", "..gglg", "..gggg", "..gdgg", "..gggg", ".ggggg", "gg.ggd", "g...gg", "g.....", "dd...."]), c));
const FLY = new Sprite(["ww..ww", "wwkkww", ".wkkw.", "..kk.."], { w: "#cfe6ff", k: "#2a1420" });

interface Toad { x: number; row: number; fromX: number; fromRow: number; toX: number; toRow: number; hop: number; rest: number; face: 0 | 1 | 2 | 3; best: number; time: number; safe: number; out: number; fired: boolean }

const mod = (v: number, n: number) => ((v % n) + n) % n;

export class Kroetenwanderung implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 1;
  toads: Toad[];
  /** Wer in welchem Teich sitzt. */
  ponds: (PlayerIndex | null)[] = PONDS.map(() => null);
  fly: { pond: number; life: number } | null = null;
  private flyIn = 500;
  private pause = 0;
  private time = 0;
  private offsets = LANES.map((l) => l.row * 37);
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private fx = new Particles();
  private backdrop = new Backdrop();
  /** Wann der Computer das nächste Mal nachdenkt. */
  private brain = [0, 0];

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.toads = Array.from({ length: o.players }, (_, i) => this.toad(i));
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Frühling", "Spring")} ${this.level}` };
  }

  private toad(i: number): Toad {
    const x = this.o.players === 1 ? 170 : i ? 230 : 90;
    return { x, row: START, fromX: x, fromRow: START, toX: x, toRow: START, hop: 0, rest: 10, face: 0, best: START, time: 0, safe: SAFE, out: 0, fired: true };
  }

  private speed(lane: Lane): number {
    return lane.speed * PACE[this.o.skill] * Math.min(1 + (this.level - 1) * 0.08, 1.7);
  }

  /** Wie weit diese Spur in ahead Schritten gewandert ist. */
  private moved(lane: Lane, ahead: number): number {
    return this.offsets[LANES.indexOf(lane)]! + this.speed(lane) * ahead;
  }

  /** Taucht dieses Seerosenblatt gerade? Jede dritte Gruppe taucht. */
  private diving(lane: Lane, group: number, ahead = 0): boolean {
    return lane.kind === "rose" && mod(group, 3) === 0 && mod(this.time + ahead, DIVE) > DIVE - UNDER;
  }

  private rideAt(x: number, row: number, ahead = 0): Lane | null {
    const lane = LANES[row - 1];
    if (!lane || row < 1 || row >= BANK) return null;
    const step = lane.length + lane.gap;
    const u = x - this.moved(lane, ahead);
    const group = Math.floor(u / step);
    const inside = u - group * step;
    return inside > 1 && inside < lane.length - 1 && !this.diving(lane, group, ahead) ? lane : null;
  }

  private hitAt(x: number, row: number, ahead = 0): boolean {
    const lane = LANES[row - 2];
    if (!lane || row <= BANK) return false;
    return mod(x + HALF - this.moved(lane, ahead), lane.length + lane.gap) < lane.length + 2 * HALF;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.time++;
    LANES.forEach((l, i) => (this.offsets[i]! += this.speed(l)));
    if (this.result) return;
    this.toads.forEach((f, i) => this.updateToad(f, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.updateFly();
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Plattgemacht!", "Splat!"), this.score, this.o.players, t(`bis Frühling ${this.level}`, `reached spring ${this.level}`));
      return;
    }
    if (this.ponds.every((p) => p !== null) && ++this.pause > 80) {
      this.pause = 0;
      this.level++;
      this.ponds = PONDS.map(() => null);
      this.o.sound("win");
    }
  }

  private updateToad(f: Toad, i: PlayerIndex, input: PlayerInput): void {
    if (f.out > 0) {
      if (this.lives[i] > 0 && --f.out === 0) Object.assign(f, this.toad(i));
      return;
    }
    if (f.safe > 0) f.safe--;
    f.time++;
    const long = input.fire && !f.fired;
    f.fired = input.fire;
    if (f.hop > 0) {
      f.hop--;
      const p = 1 - f.hop / HOP;
      f.x = f.fromX + (f.toX - f.fromX) * p;
      f.row = p > 0.5 ? f.toRow : f.fromRow;
      if (f.hop > 0) {
        // In der Luft trifft nur, was auf der Zielspur schon da ist.
        if (p > 0.6) this.check(f, i, true);
        return;
      }
      this.land(f, i);
      return;
    }
    const ride = this.rideAt(f.x, f.row);
    if (ride) f.x += this.speed(ride);
    if (!this.check(f, i, false)) return;
    if (f.rest > 0) {
      f.rest--;
      return;
    }
    const across = Math.abs(input.x) > Math.abs(input.y);
    const push = Math.max(Math.abs(input.x), Math.abs(input.y)) > 0.4;
    if (push) f.face = across ? (input.x > 0 ? 1 : 3) : input.y < 0 ? 0 : 2;
    if (push || long) this.jump(f, long ? 2 : 1);
  }

  private jump(f: Toad, cells: 1 | 2): void {
    const [dx, dy] = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[f.face];
    const toRow = f.row + dy * cells;
    const toX = f.x + dx * cells * CELL;
    if (toRow > START || toRow < 0 || toX < 8 || toX > W - 8) return;
    // Oben ist Schilf: Nur in einen freien Teich geht es hinein.
    if (toRow === 0 && !PONDS.some((p, k) => this.ponds[k] === null && Math.abs(p - toX) < POND_HALF)) return;
    Object.assign(f, { fromX: f.x, fromRow: f.row, toX, toRow, hop: HOP });
    this.o.sound(cells === 2 ? "croak" : "tick");
  }

  private land(f: Toad, i: PlayerIndex): void {
    f.row = f.toRow;
    f.x = f.toX;
    f.rest = REST;
    if (f.row < f.best) {
      this.earn(i, 10 * (f.best - f.row));
      f.best = f.row;
    }
    if (f.row > 0) return void this.check(f, i, false);
    const pond = PONDS.findIndex((p, k) => this.ponds[k] === null && Math.abs(p - f.x) < POND_HALF);
    // Die andere Kröte war im selben Augenblick schneller: zurück aufs letzte Holz.
    if (pond < 0) return void Object.assign(f, { row: 1 });
    this.ponds[pond] = i;
    this.earn(i, 100 + Math.max(0, Math.round((1 - f.time / BONUS_TIME) * 20)) * 10);
    if (this.fly?.pond === pond) {
      this.earn(i, FLY_POINTS);
      this.fly = null;
    }
    this.fx.burst(PONDS[pond]!, 10, ["#ffe27a", "#ffffff", "#8fd0e0"], 24, 1.8);
    this.o.sound("pick");
    Object.assign(f, this.toad(i));
  }

  /** false = erwischt. */
  private check(f: Toad, i: PlayerIndex, air: boolean): boolean {
    if (f.row > BANK) {
      if (f.safe > 0 || !this.hitAt(f.x, f.row)) return true;
      this.lose(f, i, "splat");
      return false;
    }
    if (air || f.row === BANK || f.row === 0) return true;
    if (this.rideAt(f.x, f.row) && f.x > 2 && f.x < W - 2) return true;
    this.lose(f, i, "splash");
    return false;
  }

  private earn(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    if (this.score[i] < this.bonus[i]!) return;
    this.bonus[i]! += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  private lose(f: Toad, i: PlayerIndex, how: "splat" | "splash"): void {
    this.lives[i]--;
    f.out = 70;
    const y = f.row * CELL + 10;
    this.fx.burst(f.x, y, how === "splash" ? ["#8fd0e0", "#ffffff"] : [TEAM[i], "#fff3c4", "#8cc466"], 30, 2.2);
    this.o.sound(how);
  }

  private updateFly(): void {
    if (this.fly) {
      if (--this.fly.life <= 0) this.fly = null;
      return;
    }
    if (--this.flyIn > 0) return;
    this.flyIn = 500 + this.o.random() * 400;
    const free = PONDS.map((_, k) => k).filter((k) => this.ponds[k] === null);
    const pond = free[Math.floor(this.o.random() * free.length)];
    if (pond !== undefined) this.fly = { pond, life: 420 };
  }

  /** Sucht ein paar Hüpfer voraus, denn Verkehr und Bach laufen nach festem Takt. */
  bot(player: PlayerIndex): PlayerInput {
    const f = this.toads[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!f || f.out || f.hop || f.rest) return out;
    if (this.time < this.brain[player]!) return out;
    this.brain[player] = this.time + 5;
    // Manchmal hüpft der Computer einfach drauflos.
    if (f.row !== START && this.o.random() < HASTE[this.o.skill]) return { ...out, y: -1 };
    interface Step { x: number; row: number; at: number; first: number }
    let front: Step[] = [{ x: f.x, row: f.row, at: 0, first: -1 }];
    let best = { value: Infinity, first: 4 };
    const seen = new Set<number>();
    for (let depth = 0; depth < 9 && front.length; depth++) {
      const next: Step[] = [];
      for (const s of front) MOVES.forEach(([dx, dy], m) => {
        const row = s.row + dy;
        const x = s.x + dx * CELL;
        const wait = m === 4;
        if (row > START || x < 14 || x > W - 14) return;
        const touch = s.at + (wait ? 0 : HOP);
        const at = touch + (wait ? 6 : REST + 1);
        const first = s.first < 0 ? m : s.first;
        if (row === 0) {
          if (PONDS.some((p, k) => this.ponds[k] === null && Math.abs(p - x) < POND_HALF - 1) && depth - 100 < best.value) best = { value: depth - 100, first };
          return;
        }
        const lane = row < BANK ? LANES[row - 1] : row > BANK ? LANES[row - 2] : undefined;
        let end = x;
        if (lane && row < BANK) {
          end += this.speed(lane) * (at - touch);
          if (![-4, 4].every((d) => this.rideAt(x + d, row, touch) && this.rideAt(end + d, row, at)) || end < 14 || end > W - 14) return;
        } else if (lane) for (let n = wait ? s.at : s.at + 4; n <= at; n += 3) if (this.hitAt(x, row, n)) return;
        const key = Math.round(end / 8) * 1000 + row * 10000000 + at;
        if (seen.has(key)) return;
        seen.add(key);
        next.push({ x: end, row, at, first });
        // Im Bach zählt auch, ob ein freier Teich in Fahrtrichtung liegt.
        const side = PONDS.filter((_, k) => this.ponds[k] === null).map((p) => (lane && (p - end) * lane.speed < 0 ? 60 : 0) + Math.abs(p - end));
        const value = row * 22 + (row <= BANK ? Math.min(...side, 200) * 0.2 : 0) + depth * 0.5 - (depth === 8 ? 5 : 0);
        if (value < best.value) best = { value, first };
      });
      front = next;
    }
    const [x, y] = MOVES[best.first]!;
    return { ...out, x, y };
  }

  /** Rekord: Krötenchor am Teich bei Mondschein. Sonst sitzt die Kröte im Regen, und der Bus fährt durch die Pfütze. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    if (happy) {
      rect(g, "#23305c", 0, 0, W, 130);
      for (let i = 0; i < 50; i++) rect(g, "#c8d4ff", (i * 83) % W, (i * 37) % 120, 1, 1);
      rect(g, "#fff3c4", 236, 20, 34, 34);
      rect(g, "#fff3c4", 240, 16, 26, 42);
      rect(g, "#2f7f9c", 0, 130, W, H);
      for (let i = 0; i < 12; i++) rect(g, "#8fd0e0", ((i * 53 + time * 0.3) % (W + 30)) - 20, 138 + i * 8, 22, 1);
      for (let k = 0; k < 7; k++) {
        const x = 22 + k * 46;
        rect(g, "#3f8a4a", x - 17, 150 + (k % 2) * 10, 34, 7);
        big(g, SIT[k % 2]!, x, 154 + (k % 2) * 10 - hop(time, 8, k * 0.8), 2);
      }
      for (let i = 0; i < n; i++) {
        const x = n === 2 ? 100 + i * 120 : W / 2;
        rect(g, "#4a9a58", x - 46, 214, 92, 12);
        rect(g, "#66b765", x - 42, 212, 84, 6);
        big(g, (hop(time, 1, i) > 0.4 ? JUMP : SIT)[i]!, x, 220 - hop(time, 24, i), 5.5);
      }
      for (let k = 0; k < 5; k++) {
        const y = 120 - ((time * 0.7 + k * 26) % 110);
        const x = 70 + k * 46 + Math.sin(time / 14 + k) * 6;
        rect(g, "#ffe27a", x, y, 5, 4);
        rect(g, "#ffe27a", x + 4, y - 10, 1, 11);
      }
      return;
    }
    rect(g, "#7a86a0", 0, 0, W, 140);
    rect(g, "#5a6478", 0, 140, W, 60);
    rect(g, "#6fa84e", 0, 200, W, 40);
    for (let i = 0; i < 9; i++) rect(g, "#fff3c4", i * 40 + 4, 168, 20, 3);
    for (let i = 0; i < 60; i++) rect(g, "#b8c8e0", (i * 47 + time) % W, (i * 31 + time * 4) % H, 1, 7);
    const x = ((time * 3) % 560) - 120;
    drawVehicle(g, "bus", x, 128, 110, 52, 1);
    for (let i = 0; i < n; i++) {
      const at = n === 2 ? 100 + i * 120 : W / 2;
      big(g, SIT[i]!, at, 230, 5);
      if (Math.abs(x - at) < 80) for (let k = 0; k < 14; k++) rect(g, "#8fd0e0", at - 40 + k * 6, 196 - Math.sin((k / 14) * Math.PI) * 40 + ((k * 7) % 9), 4, 4);
    }
  }

  /** Schilf, Teiche, Bach, Wiese und Straße ohne alles, was sich bewegt. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    rect(g, "#4a8a3a", 0, 0, W, CELL);
    for (let x = 0; x < W; x += 7) rect(g, x % 2 ? "#6fa84e" : "#3a7030", x, 0, 3, 14 + (x % 5));
    PONDS.forEach((x) => {
      rect(g, "#2f7f9c", x - 15, 0, 30, CELL);
      rect(g, "#5ab0c8", x - 13, 2, 26, 2);
    });
    rect(g, "#2f7f9c", 0, CELL, W, CELL * 4);
    for (const row of [BANK, START]) {
      rect(g, "#85bd60", 0, row * CELL, W, CELL);
      for (let i = 0; i < 40; i++) rect(g, i % 6 ? "#6fa84e" : "#ffffff", (i * 43) % W, row * CELL + 3 + ((i * 7) % 14), 2, 2);
    }
    rect(g, "#4a4a58", 0, 6 * CELL, W, CELL * 5);
    for (let row = 7; row <= 10; row++) for (let x = 6; x < W; x += 32) rect(g, "#8a8794", x, row * CELL - 1, 14, 1);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, 0, (b) => this.paintBackdrop(b));
    PONDS.forEach((x, k) => {
      const who = this.ponds[k] ?? null;
      if (who !== null) SIT[who]!.draw(g, x, 10);
      else if (this.fly?.pond === k) FLY.draw(g, x + Math.sin(this.time / 7) * 4, 10 + Math.cos(this.time / 5) * 2);
    });
    for (let i = 0; i < 24; i++) rect(g, "#4a9ab4", (i * 67 + Math.floor(this.time / 10) * (i % 2 ? 1 : -1) + W * 20) % W, CELL + 4 + ((i * 13) % 76), 9, 1);
    for (const lane of LANES) for (let step = lane.length + lane.gap, group = Math.floor(-this.moved(lane, 0) / step); ; group++) {
      const left = group * step + this.moved(lane, 0);
      if (left > W) break;
      const y = lane.row * CELL;
      if (lane.kind === "stamm") {
        rect(g, "#6b4226", left, y + 3, lane.length, 14);
        rect(g, "#8a5a3a", left, y + 4, lane.length, 8);
        for (let k = 8; k < lane.length - 8; k += 17) rect(g, "#6b4226", left + k, y + 6 + (k % 3), 9, 1);
        rect(g, "#d9b98a", left + lane.length - 5, y + 4, 5, 12);
      } else if (lane.kind === "rose") {
        const down = this.diving(lane, group);
        const soon = !down && this.diving(lane, group, 40);
        if (down) rect(g, "#5ab0c8", left + 8, y + 9, lane.length - 16, 2);
        else for (let k = 0; k < 3; k++) {
          const x = left + k * 19;
          const s = soon && this.time % 10 < 5 ? 2 : 0;
          rect(g, "#3f8a4a", x + s, y + 4 + s, 17 - s * 2, 12 - s * 2);
          rect(g, "#66b765", x + 2 + s, y + 3 + s, 13 - s * 2, 11 - s * 2);
          if (k === 1) rect(g, "#ff9ac0", x + 6, y + 6, 5, 5);
        }
      } else if (lane.kind === "boot") {
        rect(g, "#fffdf0", left + 4, y + 3, lane.length - 6, 14);
        rect(g, "#fffdf0", left, y + 7, 5, 6);
        rect(g, "#c98044", left + 7, y + 5, lane.length - 12, 10);
        for (const k of [16, 30]) rect(g, "#8a5a3a", left + k, y + 5, 4, 10);
      } else drawVehicle(g, lane.kind, left, y + 2, lane.length, 16, Math.sign(lane.speed));
    }
    this.toads.forEach((f, i) => {
      if (f.out || f.safe % 12 > 6) return;
      const p = f.hop > 0 ? 1 - f.hop / HOP : 0;
      const y = (f.hop > 0 ? f.fromRow + (f.toRow - f.fromRow) * p : f.row) * CELL + 10;
      (f.hop > 0 ? JUMP : SIT)[i]!.draw(g, f.x, y - (f.hop > 0 ? Math.sin(p * Math.PI) * 5 : 0), { steps: f.face * 8 });
    });
    this.fx.draw(g);
  }
}

/** Fahrzeug von oben, dir 1 fährt nach rechts. */
function drawVehicle(g: CanvasRenderingContext2D, kind: Kind, x: number, y: number, w: number, h: number, dir: number): void {
  const part = (color: string, dx: number, dy: number, pw: number, ph: number) => rect(g, color, dir > 0 ? x + dx * w : x + w - (dx + pw) * w, y + dy * h, pw * w, ph * h);
  if (kind === "roller") {
    part("#2a1420", 0, 0.35, 1, 0.3);
    part("#66b765", 0.2, 0.25, 0.6, 0.5);
    part("#fff3c4", 0.35, 0.25, 0.3, 0.5);
    part("#2a1420", 0.78, 0.1, 0.1, 0.8);
    return;
  }
  for (const dx of [0.1, 0.7]) for (const dy of [-0.04, 0.88]) part("#2a1420", dx, dy, 0.2, 0.16);
  if (kind === "auto") {
    part("#e0b040", 0, 0.06, 1, 0.88);
    part("#f4d06a", 0.25, 0.14, 0.45, 0.72);
    part("#8fd0e8", 0.7, 0.16, 0.1, 0.68);
    part("#ffffff", 0.95, 0.12, 0.05, 0.2);
    part("#ffffff", 0.95, 0.68, 0.05, 0.2);
  } else if (kind === "laster") {
    part("#d9d2c2", 0, 0, 0.7, 1);
    part("#f4f1fa", 0.03, 0.08, 0.64, 0.84);
    part("#66b765", 0.2, 0.38, 0.3, 0.24);
    part("#8a5a96", 0.74, 0.06, 0.26, 0.88);
    part("#8fd0e8", 0.88, 0.16, 0.06, 0.68);
  } else if (kind === "bus") {
    part("#e0701c", 0, 0, 1, 1);
    part("#ff9a4c", 0.03, 0.12, 0.9, 0.76);
    for (let k = 0; k < 5; k++) part("#fff3c4", 0.08 + k * 0.16, 0.2, 0.09, 0.6);
    part("#8fd0e8", 0.92, 0.12, 0.05, 0.76);
  } else {
    part("#3f8a3a", 0.35, 0.22, 0.62, 0.56);
    part("#2a1420", 0.02, 0, 0.36, 0.26);
    part("#2a1420", 0.02, 0.74, 0.36, 0.26);
    part("#d4301c", 0.1, 0.26, 0.3, 0.48);
    part("#2a2433", 0.7, 0.42, 0.1, 0.16);
  }
}
