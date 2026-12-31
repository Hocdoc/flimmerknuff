import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop } from "../finale";
import { Backdrop, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

/** Je Schwierigkeit: Pause zwischen zwei Tonnen und ihr Tempo. */
const LEVELS = [
  { every: 190, speed: 0.95 },
  { every: 150, speed: 1.15 },
  { every: 112, speed: 1.4 },
] as const;
const WALK = 1.15;
const CLIMB = 0.85;
const JUMP = 1.95;
const GRAVITY = 0.115;
/** So hoch muss man über einer Tonne sein. */
const CLEAR = 8;
const SAFE = 100;
const BROOM_TIME = 420;
const TIME_BONUS = 2000;
const EXTRA_LIFE = 6000;
/** Oberstes Dach mit dem Loch; darunter wohnt der Marder. */
export const TOP = 5;
const MARTEN_X = 30;
/** Höhe der Dächer in der Bildmitte, von unten nach oben. */
const BASE = [222, 186, 150, 114, 78, 38] as const;
/** Gefälle: +1 rollt nach rechts. Am unteren Ende ist das Dach kürzer, dort fallen Tonnen eins tiefer. */
const DIR = [0, -1, 1, -1, 1, 0] as const;
const FROM = [0, 26, 0, 26, 0, 100] as const;
const TO = [W, W, W - 26, W, W - 26, 220] as const;

export const roofY = (floor: number, x: number) => BASE[floor]! + DIR[floor]! * ((x - W / 2) / W) * 12;

const ROOFER = (c: string, d: string) => ({ h: "#ffd23c", f: "#f0b98a", k: "#2a1420", t: c, d, p: "#4a5a80", b: "#4a2416" });
const STAND_ROWS = ["...hhhh...", "..hhhhhh..", "...ffkf...", "...ffff...", "..tttt....", ".tttttt...", ".tdtttff..", ".fdtttt...", "...pppp...", "...pppp...", "...pp.pp..", "...pp.pp..", "...bb.bbb."];
const STEP_ROWS = [...STAND_ROWS.slice(0, 9), "..ppppp...", ".ppp..pp..", ".pp....pp.", ".bbb...bbb"];
const CLIMB_ROWS = ["...hhhh...", "..hhhhhh..", "...kkkk...", ".f.ffff...", ".t.tttt.f.", ".ttttttttt", "..tttttt.t", "...tttt...", "...pppp...", "..ppppp...", "..pp.ppp..", ".bbb..pp..", "......bbb."];
const [RED, BLUE] = [ROOFER(TEAM[0], "#8f1a0d"), ROOFER(TEAM[1], "#14307a")];
const STAND = [RED, BLUE].map((c) => new Sprite(STAND_ROWS, c));
const STEP = [RED, BLUE].map((c) => new Sprite(STEP_ROWS, c));
const CLIMBING = [RED, BLUE].map((c) => new Sprite(CLIMB_ROWS, c));
const BARREL = new Sprite(["...bbbb...", ".bbggggbb.", ".bggwwggb.", "bggwggggcb", "bgggggcggb", "bggcgggggb", "bcgggggggb", ".bggggggb.", ".bbggggbb.", "...bbbb..."], { b: "#1f5a6a", g: "#3f9ab0", w: "#a8ecec", c: "#1f5a6a" });
const MARTEN = [
  new Sprite(["..b.....b.......", ".bbbbbbbbb......", ".bkbbbbkbb......", ".bbbbbbbbb......", "..wwkkwwb.......", "..wwwwwwb.....bb", "...wwwwbbb...bbb", "..bwwwwbbbb.bbbb", ".bbwwwwbbbbbbbb.", ".bbbwwbbbbbbbb..", "..bbbbbbbbbbb...", "..bb.bb.bbbb....", "..kk.kk.kkkk...."], { b: "#8a4a1c", w: "#fff3d8", k: "#2a1420" }),
  new Sprite(["b.b.....b.b.....", "bbbbbbbbbbb.....", "bbkbbbbkbbb.....", ".bbbbbbbbb......", ".bwwkkwwb.......", "..wkkkkwb.....bb", "...wwwwbbb...bbb", "...wwwwbbbb.bbbb", "...wwwwbbbbbbbb.", "...bwwbbbbbbbb..", "..bbbbbbbbbbb...", "..bb.bb.bbbb....", "..kk.kk.kkkk...."], { b: "#8a4a1c", w: "#fff3d8", k: "#2a1420" }),
];

export interface Climber { x: number; floor: number; h: number; vh: number; ladder: number | null; y: number; face: 1 | -1; step: number; broom: number; safe: number; out: number; fired: boolean; hopped: Barrel[] }
export interface Barrel { x: number; floor: number; h: number; vh: number; ladder: number | null; speed: number; spin: number }
/** Leiter vom Dach floor zum Dach darüber. */
interface Ladder { x: number; floor: number }

export class Dachschaden implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  level = 0;
  climbers: Climber[] = [];
  barrels: Barrel[] = [];
  ladders: Ladder[] = [];
  broom: { x: number; floor: number } | null = null;
  holeX = 0;
  private throwIn = 0;
  private time = 0;
  private pause = 0;
  private winner: PlayerIndex | null = null;
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private tick = 0;
  private fx = new Particles();
  private backdrop = new Backdrop();

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.startLevel();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: `${t("Haus", "House")} ${this.level}` };
  }

  private climber(i: number): Climber {
    return { x: i ? 50 : 24, floor: 0, h: 0, vh: 0, ladder: null, y: BASE[0], face: 1, step: 0, broom: 0, safe: SAFE, out: 0, fired: true, hopped: [] };
  }

  private startLevel(): void {
    this.level++;
    const { random } = this.o;
    this.ladders = [0, 1, 2, 3].flatMap((floor) => {
      // Eine Leiter weit weg von der vorigen Seite, eine irgendwo in der Mitte
      const far = floor % 2 ? 48 + random() * 30 : 242 + random() * 30;
      const mid = floor % 2 ? 150 + random() * 90 : 80 + random() * 90;
      return [far, mid].map((x) => ({ x: Math.round(x), floor }));
    });
    const left = random() < 0.5;
    this.ladders.push({ x: left ? 114 : 206, floor: 4 });
    this.holeX = left ? 194 : 126;
    this.climbers = Array.from({ length: this.o.players }, (_, i) => ({ ...this.climber(i), out: this.lives[i as PlayerIndex] > 0 ? 0 : 1 }));
    this.barrels = [];
    this.broom = { x: 60 + random() * 200, floor: 1 + Math.floor(random() * 3) };
    this.throwIn = 70;
    this.time = TIME_BONUS;
    this.winner = null;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.pause > 0) {
      if (--this.pause === 0) this.startLevel();
      return;
    }
    if (this.time > 0) this.time--;
    this.updateMarten();
    this.barrels = this.barrels.filter((b) => this.roll(b));
    this.climbers.forEach((c, i) => this.updateClimber(c, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.lives[0] + this.lives[1] <= 0) this.result = pointsResult(t("Vom Dach gefegt!", "Swept off the roof!"), this.score, this.o.players, t(`bis Haus ${this.level}`, `reached house ${this.level}`));
  }

  private updateMarten(): void {
    if (--this.throwIn > 0) return;
    const { every, speed } = LEVELS[this.o.skill];
    this.throwIn = Math.max(every - this.level * 6, 70) * (0.75 + this.o.random() * 0.5);
    this.barrels.push({ x: MARTEN_X + 14, floor: 4, h: 6, vh: 0, ladder: null, speed: speed * Math.min(1 + this.level * 0.04, 1.5), spin: 0 });
    this.o.sound("throw");
  }

  /** false = unten hinausgerollt. */
  private roll(b: Barrel): boolean {
    b.spin += 0.5;
    if (b.ladder !== null) {
      b.h -= 1.1;
      if (b.h <= 0) Object.assign(b, { h: 0, vh: 0, ladder: null });
      return true;
    }
    if (b.h > 0) {
      b.vh -= 0.13;
      b.h += b.vh;
      if (b.h <= 0) {
        // Kleiner Hüpfer beim Aufprall
        b.h = 0;
        b.vh = 0;
        this.o.sound("tick");
      }
      return true;
    }
    const before = b.x;
    // Ganz unten rollt sie weiter, wohin sie zuletzt gefallen ist.
    b.x += (DIR[b.floor] || -1) * b.speed;
    if (b.floor === 0) return b.x > -8;
    const down = this.ladders.find((l) => l.floor === b.floor - 1 && (before - l.x) * (b.x - l.x) <= 0);
    if (down && this.o.random() < 0.22) return this.drop(b, down.x, true);
    if (b.x < FROM[b.floor]! - 3 || b.x > TO[b.floor]! + 3) return this.drop(b, b.x, false);
    return true;
  }

  private drop(b: Barrel, x: number, ladder: boolean): true {
    const y = roofY(b.floor, x);
    b.floor--;
    Object.assign(b, { x, h: roofY(b.floor, x) - y, vh: 0, ladder: ladder ? x : null });
    return true;
  }

  private updateClimber(c: Climber, i: PlayerIndex, input: PlayerInput): void {
    if (c.out > 0) {
      if (this.lives[i] > 0 && --c.out === 0) Object.assign(c, this.climber(i));
      return;
    }
    if (c.safe > 0) c.safe--;
    if (c.broom > 0) c.broom--;
    const press = input.fire && !c.fired;
    c.fired = input.fire;
    const x = Math.abs(input.x) > 0.3 ? clamp(input.x * 1.3, -1, 1) : 0;
    const y = Math.abs(input.y) > 0.45 ? Math.sign(input.y) : 0;
    if (c.ladder !== null) {
      const low = roofY(c.floor, c.x);
      const high = roofY(c.floor + 1, c.x);
      c.y = clamp(c.y + y * CLIMB, high, low);
      if (y) c.step++;
      if (c.y <= high) c.floor++;
      if (c.y <= high || (c.y >= low && y >= 0)) c.ladder = null;
    } else if (c.h > 0 || c.vh > 0) {
      c.vh -= GRAVITY;
      c.h += c.vh;
      c.x += x * WALK;
      if (c.h <= 0) {
        c.h = c.vh = 0;
        c.hopped = [];
      }
    } else {
      const reach = (l: Ladder, floor: number) => l.floor === floor && Math.abs(l.x - c.x) < 7;
      const up = y < 0 && Math.abs(input.y) > Math.abs(input.x) * 0.8 ? this.ladders.find((l) => reach(l, c.floor)) : undefined;
      const down = y > 0 && Math.abs(input.y) > Math.abs(input.x) * 0.8 ? this.ladders.find((l) => reach(l, c.floor - 1)) : undefined;
      const ladder = up ?? down;
      if (ladder) {
        c.y = roofY(c.floor, ladder.x);
        c.x = ladder.x;
        c.ladder = ladder.x;
        if (down) c.floor--;
      } else {
        c.x += x * WALK;
        if (x) {
          c.face = x > 0 ? 1 : -1;
          c.step++;
        }
        if (press) {
          c.vh = JUMP;
          c.h = 0.01;
          this.o.sound("bounce");
        }
      }
    }
    c.x = clamp(c.x, FROM[c.floor]! + 5, TO[c.floor]! - 5);
    if (c.ladder === null) c.y = roofY(c.floor, c.x) - c.h;
    if (this.broom && this.broom.floor === c.floor && c.ladder === null && Math.abs(this.broom.x - c.x) < 10) {
      this.broom = null;
      c.broom = BROOM_TIME;
      this.earn(i, 200);
      this.o.sound("pick");
    }
    this.meet(c, i);
    if (c.out === 0 && c.floor === TOP && c.ladder === null && Math.abs(c.x - this.holeX) < 9) this.repair(c, i);
  }

  private meet(c: Climber, i: PlayerIndex): void {
    if (c.floor === 4 && c.ladder === null && c.x < MARTEN_X + 12 && c.safe === 0) return this.fall(c, i);
    for (const b of this.barrels) {
      const dy = roofY(b.floor, b.x) - b.h - c.y;
      const dx = Math.abs(b.x - c.x);
      if (c.broom > 0 && dx < 15 && Math.abs(dy) < 12) {
        this.barrels = this.barrels.filter((n) => n !== b);
        this.earn(i, 300);
        this.fx.burst(b.x, roofY(b.floor, b.x) - 5, ["#3f9ab0", "#a8ecec", "#ffffff"], 24, 2.2);
        this.o.sound("splash");
        continue;
      }
      if (c.h > CLEAR && dx < 5 && b.floor === c.floor && b.h === 0 && !c.hopped.includes(b)) {
        c.hopped.push(b);
        this.earn(i, 100);
        this.o.sound("plop");
      }
      if (c.safe === 0 && dx < 8 && Math.abs(dy) < CLEAR) return this.fall(c, i);
    }
  }

  private earn(i: PlayerIndex, points: number): void {
    this.score[i] += points;
    if (this.score[i] < this.bonus[i]!) return;
    this.bonus[i]! += EXTRA_LIFE;
    this.lives[i]++;
    this.o.sound("life");
  }

  private fall(c: Climber, i: PlayerIndex): void {
    this.lives[i]--;
    c.out = 80;
    this.fx.burst(c.x, c.y - 7, [TEAM[i], "#ffd23c", "#fff3c4"], 34, 2.4);
    this.o.sound("dusted");
  }

  private repair(c: Climber, i: PlayerIndex): void {
    this.winner = i;
    this.earn(i, 1000 + Math.round(this.time / 50) * 50);
    this.pause = 110;
    this.barrels.forEach((b) => this.fx.burst(b.x, roofY(b.floor, b.x) - 5, ["#3f9ab0", "#a8ecec"], 12, 1.6));
    this.barrels = [];
    this.fx.burst(c.x, c.y, ["#ffe27a", "#ffffff"], 40, 2.6);
    this.o.sound("win");
  }

  bot(player: PlayerIndex): PlayerInput {
    const c = this.climbers[player];
    const out: PlayerInput = { x: 0, y: 0, fire: false, analog: true };
    if (!c || c.out || this.pause) return out;
    if (c.ladder !== null) {
      // Oben kommt gerade eine Tonne vorbei: kurz warten.
      const high = roofY(c.floor + 1, c.x);
      const wait = c.y - high < 24 && c.y - high > 13 && this.barrels.some((b) => b.floor === c.floor + 1 && Math.abs(b.x - c.x) < 34);
      const above = this.barrels.some((b) => b.ladder === c.x && b.floor === c.floor);
      return { ...out, y: above ? 1 : wait ? 0 : -1 };
    }
    const ladders = this.ladders.filter((l) => l.floor === c.floor);
    const near = ladders.sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    const goal = c.floor === TOP ? this.holeX : (near?.x ?? c.x);
    const dir = Math.sign(goal - c.x);
    if (c.h > 0) return { ...out, x: dir };
    const close = this.barrels.find((b) => b.floor === c.floor && b.h < 14 && Math.abs(b.x - c.x) < 40 && (b.x - c.x) * (DIR[b.floor] || -1) < 6);
    if (close && c.broom === 0) {
      const gap = Math.abs(close.x - c.x);
      // Je schneller die Tonne, desto früher abspringen.
      const meet = (close.speed + (Math.sign(close.x - c.x) === dir ? WALK : 0)) * 13;
      if (gap < meet + 5) return { ...out, x: dir, fire: !c.fired };
    }
    if (near && Math.abs(goal - c.x) < 4) {
      const busy = this.barrels.some((b) => b.ladder === near.x || (b.floor === c.floor + 1 && b.h === 0 && Math.abs(b.x - near.x) < 26));
      return busy && !close ? out : { ...out, y: -1 };
    }
    return { ...out, x: clamp((goal - c.x) / 4, -1, 1) || dir };
  }

  /** Rekord: Richtfest auf dem First, sogar der Marder tanzt mit. Sonst regnet es durchs Loch in die Stube. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    if (happy) {
      rect(g, "#ffb87a", 0, 0, W, 90);
      rect(g, "#ffd29a", 0, 90, W, 110);
      rect(g, "#8a6a9a", 0, 200, W, 40);
      for (let i = 0; i < 9; i++) rect(g, "#6a5084", i * 38 - 6, 176 + ((i * 17) % 22), 26, 64);
      for (let k = 0; k < 90; k += 6) {
        rect(g, k % 12 ? "#b8402a" : "#d4603c", W / 2 - 70 - k * 1.6, 150 + k, 140 + k * 3.2, 6);
      }
      rect(g, "#7a4a2a", 252, 116, 22, 70);
      rect(g, "#5a3015", 248, 112, 30, 7);
      // Richtbaum mit Bändern
      rect(g, "#6b4226", 62, 92, 4, 66);
      for (let k = 0; k < 5; k++) rect(g, "#3f8a3a", 64 - 6 - k * 4, 74 + k * 9, 12 + k * 8, 8);
      for (let k = 0; k < 4; k++) rect(g, ["#d4301c", "#ffe27a", "#2350b8", "#ffffff"][k]!, 48 + k * 9, 112 + Math.sin(time / 12 + k) * 4, 4, 18);
      big(g, MARTEN[Math.floor(time / 14) % 2]!, 250, 114 - hop(time, 10, 1), 2.6);
      for (let i = 0; i < n; i++) big(g, (Math.floor(time / 10) % 2 ? STAND : STEP)[i]!, n === 2 ? 128 + i * 60 : W / 2, 152 - hop(time, 22, i), 5, { flip: i === 1 });
      return;
    }
    rect(g, "#e4c89a", 0, 0, W, 190);
    for (let x = 0; x < W; x += 24) rect(g, "#d8b880", x, 0, 10, 190);
    rect(g, "#8a5a3a", 0, 190, W, 50);
    rect(g, "#6b4226", 0, 0, W, 14);
    rect(g, "#46548a", W / 2 - 26, 0, 52, 14);
    for (let k = 0; k < 26; k++) rect(g, "#5ab0c8", W / 2 - 22 + ((k * 13) % 44), 10 + ((k * 37 + time * 4) % 178), 2, 8);
    // Wasser steigt in der Stube
    const flood = Math.min(34, time / 8);
    big(g, MARTEN[Math.floor(time / 16) % 2]!, 262, 60, 3);
    rect(g, "#5a3015", 226, 58, 74, 6);
    for (let i = 0; i < n; i++) big(g, STAND[i]!, n === 2 ? 90 + i * 70 : 110, 226, 5, { flip: i === 1 });
    rect(g, "#3f8fb0", 0, 236 - flood, W, H);
    for (let x = 0; x < W; x += 20) rect(g, "#a8ecec", x + Math.sin(time / 15 + x) * 4, 236 - flood, 11, 2);
    big(g, BARREL, 200 + Math.sin(time / 30) * 30, 240 - flood, 3, { steps: Math.floor(time / 12) });
  }

  /** Stadt, Leitern und Dächer, das oberste mit oder ohne Loch. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    rect(g, "#3a4a80", 0, 0, W, H);
    for (let k = 0; k < 6; k++) rect(g, ["#3a4a80", "#46568c", "#546498", "#6474a4", "#7686b0", "#8a98bc"][k]!, 0, k * 40, W, 40);
    for (let i = 0; i < 30; i++) rect(g, "#a8b4d8", (i * 71) % W, (i * 29) % 110, 1, 1);
    for (let i = 0; i < 9; i++) {
      const h = 30 + ((i * 37) % 50);
      rect(g, "#2c3866", i * 38 - 6, H - h, 34, h);
      for (let k = 0; k < 3; k++) if ((i + k) % 2) rect(g, "#ffd88a", i * 38 + k * 9, H - h + 9 + k * 8, 4, 5);
    }
    for (const l of this.ladders) {
      const top = roofY(l.floor + 1, l.x);
      const bottom = roofY(l.floor, l.x);
      for (const dx of [-5, 4]) rect(g, "#e0b070", l.x + dx, top, 2, bottom - top);
      for (let y = top + 3; y < bottom; y += 5) rect(g, "#c08a4a", l.x - 4, y, 8, 1);
    }
    for (let f = 0; f <= TOP; f++) for (let x: number = FROM[f]!; x < TO[f]!; x += 10) {
      const y = roofY(f, x + 5);
      const hole = f === TOP && this.winner === null && Math.abs(x + 5 - this.holeX) < 9;
      rect(g, hole ? "#1c1030" : "#8f3320", x, y, 10, 8);
      if (hole) continue;
      rect(g, "#d4603c", x, y, 9, 4);
      rect(g, "#b8452a", x + 1, y + 4, 7, 3);
      rect(g, "#f08a5c", x, y, 9, 1);
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, `${this.level} ${this.winner === null}`, (b) => this.paintBackdrop(b));
    if (this.winner === null && this.tick % 40 < 26) for (let k = 0; k < 4; k++) rect(g, "#ffe27a", this.holeX - 4 + k, 21 + k, 8 - k * 2, 1);
    MARTEN[this.throwIn < 24 ? 1 : 0]!.draw(g, MARTEN_X - 6, roofY(4, MARTEN_X) - 6, { flip: true });
    if (this.broom) this.drawBroom(g, this.broom.x, roofY(this.broom.floor, this.broom.x) - 12, false);
    for (const b of this.barrels) BARREL.draw(g, b.x, roofY(b.floor, b.x) - b.h - 5, { steps: Math.floor(b.spin) * (DIR[b.floor] || -1) });
    this.climbers.forEach((c, i) => {
      if (c.out || c.safe % 12 > 6) return;
      const sprite = c.ladder !== null ? CLIMBING[i]! : c.h > 0 || Math.floor(c.step / 6) % 2 ? STEP[i]! : STAND[i]!;
      sprite.draw(g, c.x, c.y - 6, { flip: c.ladder !== null ? Math.floor(c.step / 8) % 2 === 1 : c.face < 0 });
      if (c.broom > 0 && (c.broom > 90 || c.broom % 12 > 5)) this.drawBroom(g, c.x + c.face * (this.tick % 16 < 8 ? 10 : 6), c.y - (this.tick % 16 < 8 ? 6 : 17), this.tick % 16 < 8);
    });
    // Zeitbonus oben rechts
    drawNumber(g, Math.round(this.time / 50) * 50, W - 30, 12, 2, "#ffe27a");
    this.fx.draw(g);
  }

  private drawBroom(g: CanvasRenderingContext2D, x: number, y: number, low: boolean): void {
    rect(g, "#a8602a", x - 1, y - (low ? 4 : 0), 2, 12);
    rect(g, "#f4d06a", x - 4, y + (low ? 4 : -4), 9, 5);
    rect(g, "#c9922a", x - 4, y + (low ? 7 : -4), 9, 1);
  }
}
