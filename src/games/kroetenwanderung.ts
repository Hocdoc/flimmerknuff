import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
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

/** Am Straßenrand liegen Extras: Helm hält einen Aufprall aus, Schwimmreifen einen Sturz ins Wasser, die Ampel stoppt den Verkehr, die Krone verdoppelt den nächsten Teich. */
export const EXTRAS = ["helm", "reifen", "ampel", "krone"] as const;
export type Extra = (typeof EXTRAS)[number];
const RED_LIGHT = 300;
/** Der Schatten warnt, dann schnappt der Storch zu. */
const STORK_WARN = 85;
const STORK_REACH = 15;

type Ride = "stamm" | "rose" | "boot" | "matratze" | "ente" | "laub" | "kroko" | "scholle";
type Vehicle = "auto" | "laster" | "roller" | "traktor" | "bus" | "cabrio" | "eiswagen" | "rad" | "heuwagen" | "igel" | "pflug" | "schlitten" | "feuerwehr" | "entchen";
/** wobble: fährt mal schneller, mal langsamer, um so viele Pixel vor und zurück. */
interface Lane { row: number; kind: Ride | Vehicle; speed: number; length: number; gap: number; wobble?: number }
const WOBBLE_RATE = 0.028;
/** Vorn beim Krokodil ist das Maul, da sitzt man schlecht. */
const JAWS = 17;
/** Je Jahreszeit andere Spuren, erst bei Tag, im zweiten Jahr bei Nacht.
    Tempo in Pixeln je Schritt, minus heißt nach links. Länge und Abstand in Pixeln.
    Ohne die Böschung: Reihe 1–4 steht an Stelle 0–3, Reihe 6–10 an Stelle 4–8. */
export const LAYOUTS: readonly (readonly Lane[])[] = [
  [
    { row: 1, kind: "stamm", speed: 0.55, length: 76, gap: 56 },
    { row: 2, kind: "rose", speed: -0.7, length: 56, gap: 50 },
    { row: 3, kind: "stamm", speed: 0.85, length: 100, gap: 66 },
    { row: 4, kind: "boot", speed: -0.45, length: 52, gap: 48 },
    { row: 6, kind: "laster", speed: -0.75, length: 44, gap: 96 },
    { row: 7, kind: "roller", speed: 1.5, length: 18, gap: 142 },
    { row: 8, kind: "auto", speed: -1, length: 26, gap: 86 },
    { row: 9, kind: "bus", speed: 0.65, length: 54, gap: 110 },
    { row: 10, kind: "traktor", speed: -0.5, length: 28, gap: 88 },
  ],
  [
    { row: 1, kind: "matratze", speed: -0.5, length: 62, gap: 50 },
    { row: 2, kind: "rose", speed: 0.65, length: 56, gap: 50 },
    { row: 3, kind: "boot", speed: -0.8, length: 66, gap: 58 },
    { row: 4, kind: "ente", speed: 0.5, length: 42, gap: 42 },
    { row: 6, kind: "eiswagen", speed: 0.6, length: 42, gap: 108 },
    { row: 7, kind: "cabrio", speed: -1.45, length: 28, gap: 150 },
    { row: 8, kind: "rad", speed: 0.8, length: 18, gap: 80 },
    { row: 9, kind: "bus", speed: -0.7, length: 54, gap: 116 },
    { row: 10, kind: "auto", speed: 0.9, length: 26, gap: 96 },
  ],
  [
    { row: 1, kind: "laub", speed: 0.6, length: 57, gap: 48 },
    { row: 2, kind: "stamm", speed: -0.75, length: 84, gap: 60 },
    { row: 3, kind: "kroko", speed: 0.55, length: 74, gap: 48 },
    { row: 4, kind: "laub", speed: -0.5, length: 57, gap: 40, wobble: 12 },
    { row: 6, kind: "traktor", speed: 0.55, length: 28, gap: 92 },
    { row: 7, kind: "heuwagen", speed: -0.65, length: 58, gap: 110 },
    { row: 8, kind: "igel", speed: 0.35, length: 40, gap: 74 },
    { row: 9, kind: "auto", speed: -1.2, length: 26, gap: 112 },
    { row: 10, kind: "laster", speed: 0.8, length: 44, gap: 110 },
  ],
  [
    { row: 1, kind: "scholle", speed: -0.6, length: 64, gap: 50 },
    { row: 2, kind: "scholle", speed: 0.5, length: 50, gap: 40 },
    { row: 3, kind: "stamm", speed: -0.85, length: 96, gap: 64 },
    { row: 4, kind: "scholle", speed: 0.4, length: 60, gap: 46, wobble: 14 },
    { row: 6, kind: "schlitten", speed: 1.3, length: 32, gap: 140 },
    { row: 7, kind: "auto", speed: -0.9, length: 26, gap: 100, wobble: 12 },
    { row: 8, kind: "pflug", speed: 0.55, length: 46, gap: 118 },
    { row: 9, kind: "bus", speed: -0.7, length: 54, gap: 112 },
    { row: 10, kind: "laster", speed: 0.7, length: 44, gap: 104 },
  ],
  [
    { row: 1, kind: "ente", speed: 0.6, length: 42, gap: 44 },
    { row: 2, kind: "kroko", speed: -0.6, length: 76, gap: 50 },
    { row: 3, kind: "rose", speed: 0.7, length: 56, gap: 46 },
    { row: 4, kind: "stamm", speed: -0.6, length: 72, gap: 50 },
    { row: 6, kind: "feuerwehr", speed: -1.7, length: 50, gap: 200 },
    { row: 7, kind: "entchen", speed: 0.35, length: 46, gap: 76 },
    { row: 8, kind: "auto", speed: -1.1, length: 26, gap: 106 },
    { row: 9, kind: "rad", speed: 0.8, length: 18, gap: 84 },
    { row: 10, kind: "bus", speed: -0.6, length: 54, gap: 110 },
  ],
  [
    { row: 1, kind: "boot", speed: -0.6, length: 60, gap: 48 },
    { row: 2, kind: "matratze", speed: 0.7, length: 58, gap: 48, wobble: 12 },
    { row: 3, kind: "ente", speed: -0.55, length: 42, gap: 40 },
    { row: 4, kind: "kroko", speed: 0.55, length: 76, gap: 46 },
    { row: 6, kind: "cabrio", speed: 1.6, length: 28, gap: 160 },
    { row: 7, kind: "auto", speed: -1.1, length: 26, gap: 106 },
    { row: 8, kind: "eiswagen", speed: 0.6, length: 42, gap: 108 },
    { row: 9, kind: "roller", speed: -1.5, length: 18, gap: 136 },
    { row: 10, kind: "igel", speed: 0.35, length: 40, gap: 72 },
  ],
  [
    { row: 1, kind: "stamm", speed: 0.8, length: 78, gap: 56 },
    { row: 2, kind: "laub", speed: -0.6, length: 57, gap: 44 },
    { row: 3, kind: "rose", speed: 0.6, length: 56, gap: 46 },
    { row: 4, kind: "stamm", speed: -0.8, length: 90, gap: 60 },
    { row: 6, kind: "heuwagen", speed: 0.6, length: 58, gap: 112 },
    { row: 7, kind: "traktor", speed: -0.6, length: 28, gap: 92 },
    { row: 8, kind: "cabrio", speed: 1.5, length: 28, gap: 156 },
    { row: 9, kind: "igel", speed: -0.35, length: 40, gap: 78 },
    { row: 10, kind: "feuerwehr", speed: 1.6, length: 50, gap: 200 },
  ],
  [
    { row: 1, kind: "scholle", speed: 0.7, length: 62, gap: 48 },
    { row: 2, kind: "stamm", speed: -0.7, length: 80, gap: 56 },
    { row: 3, kind: "scholle", speed: 0.6, length: 54, gap: 40, wobble: 14 },
    { row: 4, kind: "kroko", speed: -0.5, length: 76, gap: 44 },
    { row: 6, kind: "pflug", speed: -0.6, length: 46, gap: 118 },
    { row: 7, kind: "schlitten", speed: 1.4, length: 32, gap: 150 },
    { row: 8, kind: "laster", speed: -0.8, length: 44, gap: 112, wobble: 12 },
    { row: 9, kind: "schlitten", speed: 1.1, length: 32, gap: 130 },
    { row: 10, kind: "auto", speed: -1, length: 26, gap: 98 },
  ],
];
const SEASONS = [
  { name: t("Frühling", "Spring"), grass: "#85bd60", tuft: "#6fa84e", bloom: ["#ffffff", "#ffd23c", "#ff9ac0"], reed: ["#4a8a3a", "#6fa84e", "#3a7030"], water: "#2f7f9c", wave: "#4a9ab4" },
  { name: t("Sommer", "Summer"), grass: "#a9c058", tuft: "#8aa840", bloom: ["#ffd23c", "#ffb03c", "#e0342a"], reed: ["#6a9a34", "#90b84a", "#4f7a28"], water: "#2a94a8", wave: "#5cc0c8" },
  { name: t("Herbst", "Autumn"), grass: "#b8914a", tuft: "#9a7434", bloom: ["#d4602c", "#e0a02c", "#a83c24"], reed: ["#8a6a30", "#b08a3c", "#6a4e24"], water: "#3a6c80", wave: "#5a8c9c" },
  { name: t("Winter", "Winter"), grass: "#dce8f4", tuft: "#b4c8de", bloom: ["#ffffff", "#c8daea", "#ffffff"], reed: ["#8aa4b8", "#c8daea", "#6a8498"], water: "#2c5c88", wave: "#5a90b8" },
] as const;

const TOAD = (c: string, d: string, l: string) => ({ g: c, d, l, w: "#fffdf0", k: "#2a1420" });
const LOOKS = [TOAD("#d4301c", "#8f1a0d", "#ff9a7d"), TOAD("#2350b8", "#14307a", "#9dbcff")];
const SIT = LOOKS.map((c) => new Sprite(mirror(["..ww..", ".gwkgg", ".gwwgg", "..gggg", "g.gglg", "gggggg", ".ggdgg", ".gggggl", "gggggg", "gg.ggd", "dg.ggg", "dd..dd"].map((r) => r.slice(0, 6))), c));
const JUMP = LOOKS.map((c) => new Sprite(mirror(["g.ww..", "ggwkgg", ".gwwgg", "..gggg", "..gglg", "..gggg", "..gdgg", "..gggg", ".ggggg", "gg.ggd", "g...gg", "g.....", "dd...."]), c));
const FLY = new Sprite(["ww..ww", "wwkkww", ".wkkw.", "..kk.."], { w: "#cfe6ff", k: "#2a1420" });

const ICONS: Record<Extra, Sprite> = {
  helm: new Sprite(["...yyyy...", "..yYYYyy..", ".yYyyyyyy.", ".yyyyyyyy.", "yyyyyyyyyy", "yyyyyyyyyy", "oooooooooo", ".k......k.", "..kkkkkk.."], { y: "#f0b030", Y: "#fff3c4", o: "#c07a1c", k: "#5a3015" }),
  reifen: new Sprite(["..rrwwrr..", ".rrrwwrrr.", "rrr....rrr", "rr......rr", "ww......ww", "ww......ww", "rr......rr", "rrr....rrr", ".rrrwwrrr.", "..rrwwrr.."], { r: "#e0342a", w: "#ffffff" }),
  ampel: new Sprite(["kkkkkk", "krrrrk", "krrrrk", "kkkkkk", "kyyyyk", "kkkkkk", "kggggk", "kkkkkk", "..kk..", "..kk.."], { k: "#2a2433", r: "#ff3c28", y: "#6a5a20", g: "#2a5a34" }),
  krone: new Sprite(["y...y...y", "yy.yyy.yy", "yyyyyyyyy", "yryyByyry", "yyyyyyyyy", "ooooooooo"], { y: "#ffc83c", o: "#c07a1c", r: "#d4301c", B: "#2350b8" }),
};
const STORK = new Sprite(["......wwww......", "....wwwwwwww....", "kkkwwwwwwwwwwkkk", "kkkkwwwwwwwwkkkk", ".kkkkwwwwwwkkkk.", "....wwwwwwww....", "......wwww......", "......wwww......", "......wwww......", ".....wwwwww.....", ".....wkwwkw.....", ".....wwwwww.....", "......rrrr......", ".......rr.......", ".......rr.......", ".......rr.......", ".......rr......."], { w: "#fffdf0", k: "#2a2433", r: "#e8502c" });

interface Toad { x: number; row: number; fromX: number; fromRow: number; toX: number; toRow: number; hop: number; rest: number; face: 0 | 1 | 2 | 3; best: number; time: number; safe: number; out: number; fired: boolean; helmet: boolean; ring: boolean; crown: boolean }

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
  extra: { x: number; row: number; kind: Extra; life: number } | null = null;
  /** wait zählt bis zum Zuschnappen herunter, danach ins Minus, bis er wieder oben ist. */
  stork: { x: number; row: number; wait: number } | null = null;
  /** So lange steht der Verkehr noch. */
  stop = 0;
  private extraIn = 300;
  private storkIn = 700;
  private flyIn = 500;
  private pause = 0;
  private time = 0;
  private offsets = LAYOUTS[0]!.map((l) => l.row * 37);
  /** Wie weit jede Spur in diesem Schritt gerückt ist. */
  private steps = LAYOUTS[0]!.map(() => 0);
  private bonus = [EXTRA_LIFE, EXTRA_LIFE];
  private fx = new Particles();
  private backdrop = new Backdrop();
  /** Wann der Computer das nächste Mal nachdenkt. */
  private brain = [0, 0];

  constructor(private o: GameOptions) {
    this.lives = [3, o.players === 2 ? 3 : 0];
    this.level = o.start ?? 1;
    this.toads = Array.from({ length: o.players }, (_, i) => this.toad(i));
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.season };
  }

  private get lanes(): readonly Lane[] {
    return LAYOUTS[(this.level - 1) % LAYOUTS.length]!;
  }

  /** Jahreszeit und Jahr, etwa „Herbst 2“. */
  private get season(): string {
    return `${SEASONS[(this.level - 1) % 4]!.name} ${Math.ceil(this.level / 4)}`;
  }

  private get night(): boolean {
    return (this.level - 1) % LAYOUTS.length > 3;
  }

  private toad(i: number): Toad {
    const x = this.o.players === 1 ? 170 : i ? 230 : 90;
    return { x, row: START, fromX: x, fromRow: START, toX: x, toRow: START, hop: 0, rest: 10, face: 0, best: START, time: 0, safe: SAFE, out: 0, fired: true, helmet: false, ring: false, crown: false };
  }

  private speed(lane: Lane): number {
    return lane.speed * PACE[this.o.skill] * Math.min(1 + (this.level - 1) * 0.06, 1.7);
  }

  /** Weg dieser Spur in den nächsten ahead Schritten, mit roter Ampel und Schwankungen. */
  private drive(lane: Lane, ahead: number): number {
    const halt = lane.row > BANK ? Math.min(this.stop, ahead) : 0;
    const sway = lane.wobble ? lane.wobble * (Math.sin((this.time + ahead) * WOBBLE_RATE) - Math.sin((this.time + halt) * WOBBLE_RATE)) : 0;
    return this.speed(lane) * (ahead - halt) + sway;
  }

  /** Wie weit diese Spur in ahead Schritten gewandert ist. */
  private moved(lane: Lane, ahead: number): number {
    return this.offsets[lane.row - (lane.row > BANK ? 2 : 1)]! + this.drive(lane, ahead);
  }

  /** Taucht dieses Seerosenblatt gerade? Jede dritte Gruppe taucht. */
  private diving(lane: Lane, group: number, ahead = 0): boolean {
    return lane.kind === "rose" && mod(group, 3) === 0 && mod(this.time + ahead, DIVE) > DIVE - UNDER;
  }

  private rideAt(x: number, row: number, ahead = 0): Lane | null {
    const lane = this.lanes[row - 1];
    if (!lane || row < 1 || row >= BANK) return null;
    const step = lane.length + lane.gap;
    const u = x - this.moved(lane, ahead);
    const group = Math.floor(u / step);
    const inside = u - group * step;
    if (lane.kind === "kroko" && (lane.speed > 0 ? inside > lane.length - JAWS : inside < JAWS)) return null;
    return inside > 1 && inside < lane.length - 1 && !this.diving(lane, group, ahead) ? lane : null;
  }

  private hitAt(x: number, row: number, ahead = 0): boolean {
    const lane = this.lanes[row - 2];
    if (!lane || row <= BANK) return false;
    return mod(x + HALF - this.moved(lane, ahead), lane.length + lane.gap) < lane.length + 2 * HALF;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.steps = this.lanes.map((l) => this.drive(l, 1));
    this.steps.forEach((d, i) => (this.offsets[i]! += d));
    this.time++;
    if (this.stop > 0) this.stop--;
    if (this.result) return;
    this.toads.forEach((f, i) => this.updateToad(f, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.updateFly();
    this.updateExtra();
    this.updateStork();
    if (this.lives[0] + this.lives[1] <= 0) {
      this.result = pointsResult(t("Plattgemacht!", "Splat!"), this.score, this.o.players, t(`bis ${this.season}`, `reached ${this.season}`));
      return;
    }
    if (this.ponds.every((p) => p !== null) && ++this.pause > 80) {
      this.pause = 0;
      this.level++;
      this.ponds = PONDS.map(() => null);
      this.extra = null;
      this.stork = null;
      this.stop = 0;
      // Neue Jahreszeit, neue Spuren: Alle fangen wieder unten an.
      this.toads.forEach((f, i) => !f.out && Object.assign(f, this.toad(i), { helmet: f.helmet, ring: f.ring, crown: f.crown }));
      this.o.sound("level");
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
    if (ride) f.x += this.steps[ride.row - 1]!;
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
    this.fx.puff(f.x, f.row * CELL + 14, f.row < BANK ? "#8fd0e0" : "#d9d2c2", 2, -dx * 0.4, -dy * 0.4, 12);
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
    let points = 100 + Math.max(0, Math.round((1 - f.time / BONUS_TIME) * 20)) * 10;
    if (this.fly?.pond === pond) {
      points += FLY_POINTS;
      this.fly = null;
      this.o.sound("coin");
    }
    if (f.crown) points *= 2;
    this.earn(i, points);
    this.fx.points(PONDS[pond]!, 24, points);
    this.fx.burst(PONDS[pond]!, 10, ["#ffe27a", "#ffffff", "#8fd0e0"], 24, 1.8);
    this.o.sound("pick");
    Object.assign(f, this.toad(i), { helmet: f.helmet, ring: f.ring });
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
    const y = f.row * CELL + 10;
    if (how === "splat" && f.helmet) {
      f.helmet = false;
      f.safe = 70;
      this.fx.burst(f.x, y, ["#f0b030", "#ffffff"], 20, 2, 0.05);
      return this.o.sound("clang");
    }
    if (how === "splash" && f.ring) {
      // Der Reifen treibt zurück ans Ufer.
      const x = clamp(f.x, 14, W - 14);
      this.fx.burst(x, y, ["#8fd0e0", "#ffffff", "#e0342a"], 24, 2);
      Object.assign(f, { x, row: BANK, hop: 0, rest: 14, ring: false });
      return this.o.sound("water");
    }
    this.lives[i]--;
    f.out = 70;
    this.fx.burst(f.x, y, how === "splash" ? ["#8fd0e0", "#ffffff"] : [TEAM[i], "#fff3c4", "#8cc466"], 30, 2.2);
    this.o.sound(how);
  }

  /** Extras liegen auf der Böschung oder mitten auf der Straße. */
  private updateExtra(): void {
    const e = this.extra;
    if (!e) {
      if (--this.extraIn > 0) return;
      this.extraIn = 650 + this.o.random() * 500;
      this.extra = { x: 30 + this.o.random() * 260, row: BANK + Math.floor(this.o.random() * 6), kind: EXTRAS[Math.floor(this.o.random() * EXTRAS.length)]!, life: 900 };
      return;
    }
    const i = this.toads.findIndex((f) => !f.out && f.row === e.row && Math.abs(f.x - e.x) < 13);
    if (i >= 0) this.take(e.kind, i as PlayerIndex);
    if (i >= 0 || --e.life <= 0) this.extra = null;
  }

  take(kind: Extra, i: PlayerIndex): void {
    const f = this.toads[i]!;
    if (kind === "helm") f.helmet = true;
    else if (kind === "reifen") f.ring = true;
    else if (kind === "krone") f.crown = true;
    else this.stop = RED_LIGHT;
    this.fx.burst(f.x, f.row * CELL + 10, ["#ffe27a", "#ffffff"], 18, 1.8);
    this.o.sound(kind === "ampel" ? "freeze" : "power");
  }

  /** Ab dem Sommer kreist ein Storch. Er schnappt nach Kröten, die auf dem Gras trödeln. */
  private updateStork(): void {
    const s = this.stork;
    if (!s) {
      if (this.level < 2 || --this.storkIn > 0) return;
      const idle = this.toads.filter((f) => !f.out && !f.hop && (f.row === BANK || f.row === START));
      if (!idle.length) return;
      const f = idle[Math.floor(this.o.random() * idle.length)]!;
      this.stork = { x: f.x, row: f.row, wait: STORK_WARN };
      this.storkIn = 700 + this.o.random() * 500;
      this.o.sound("warn");
      return;
    }
    if (--s.wait < -26) this.stork = null;
    if (s.wait !== 0) return;
    this.o.sound("crunch");
    this.fx.burst(s.x, s.row * CELL + 10, ["#fffdf0", "#6fa84e"], 14, 1.8);
    this.toads.forEach((f, i) => {
      if (!f.out && f.safe === 0 && f.row === s.row && Math.abs(f.x - s.x) < STORK_REACH) this.lose(f, i as PlayerIndex, "splat");
    });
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
        const lane = row < BANK ? this.lanes[row - 1] : row > BANK ? this.lanes[row - 2] : undefined;
        const { stork } = this;
        if (stork && row === stork.row && Math.abs(x - stork.x) < STORK_REACH + 3 && stork.wait >= touch - 2 && stork.wait <= at + 2) return;
        let end = x;
        if (lane && row < BANK) {
          end += this.drive(lane, at) - this.drive(lane, touch);
          if (![-4, 4].every((d) => this.rideAt(x + d, row, touch) && this.rideAt(end + d, row, at)) || end < 14 || end > W - 14) return;
        } else if (lane) for (let n = wait ? s.at : s.at + 4; n <= at; n += 3) if (this.hitAt(x, row, n)) return;
        const key = Math.round(end / 8) * 1000 + row * 10000000 + at;
        if (seen.has(key)) return;
        seen.add(key);
        next.push({ x: end, row, at, first });
        // Im Bach zählt auch, ob ein freier Teich in Fahrtrichtung liegt.
        const side = PONDS.filter((_, k) => this.ponds[k] === null).map((p) => (lane && (p - end) * lane.speed < 0 ? 60 : 0) + Math.abs(p - end));
        const value = row * 22 + (row <= BANK ? Math.min(...side, 200) * 0.2 : 0) + depth * 0.5 - (depth === 8 ? 5 : 0) - (this.extra && f.row >= this.extra.row && row === this.extra.row && Math.abs(end - this.extra.x) < 11 ? 60 : 0);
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
    drawVehicle(g, "bus", x, 128, 110, 52, 1, 0);
    for (let i = 0; i < n; i++) {
      const at = n === 2 ? 100 + i * 120 : W / 2;
      big(g, SIT[i]!, at, 230, 5);
      if (Math.abs(x - at) < 80) for (let k = 0; k < 14; k++) rect(g, "#8fd0e0", at - 40 + k * 6, 196 - Math.sin((k / 14) * Math.PI) * 40 + ((k * 7) % 9), 4, 4);
    }
  }

  /** Schilf, Teiche, Bach, Wiese und Straße ohne alles, was sich bewegt. */
  private paintBackdrop(g: CanvasRenderingContext2D): void {
    const { grass, tuft, bloom, reed, water } = SEASONS[(this.level - 1) % 4]!;
    const snow = (this.level - 1) % 4 === 3;
    rect(g, reed[0], 0, 0, W, CELL);
    for (let x = 0; x < W; x += 7) {
      rect(g, x % 2 ? reed[1] : reed[2], x, 0, 3, 14 + (x % 5));
      if (x % 3 === 0) rect(g, snow ? "#ffffff" : "#7a4a2a", x, 2 + (x % 5), 3, 6);
    }
    PONDS.forEach((x) => {
      rect(g, "#1c4a5c", x - 16, 0, 32, CELL);
      rect(g, water, x - 15, 0, 30, CELL - 1);
      rect(g, "#5ab0c8", x - 13, 2, 26, 2);
      for (const dx of [-14, 11]) rect(g, reed[1], x + dx, 12, 3, 8);
    });
    rect(g, water, 0, CELL, W, CELL * 4);
    for (let row = 1; row < BANK; row++) for (let x = (row * 23) % 40; x < W; x += 40) rect(g, "#00000014", x, row * CELL + 1, 26, 2);
    rect(g, "#0000002e", 0, CELL, W, 3);
    for (const row of [BANK, START]) {
      const y = row * CELL;
      rect(g, grass, 0, y, W, CELL);
      for (let i = 0; i < 60; i++) {
        rect(g, tuft, (i * 43) % W, y + 2 + ((i * 7) % 15), 1, 3);
        rect(g, tuft, ((i * 43) % W) + 2, y + 3 + ((i * 7) % 15), 1, 2);
      }
      for (let i = 0; i < 16; i++) {
        const x = (i * 61 + row * 13) % W;
        const at = y + 4 + ((i * 7) % 12);
        rect(g, bloom[i % 3]!, x - 1, at, 3, 1);
        rect(g, bloom[i % 3]!, x, at - 1, 1, 3);
      }
    }
    // Ufer mit Kieseln, Bordstein
    rect(g, snow ? "#a8c0d4" : "#a08a5c", 0, BANK * CELL - 1, W, 3);
    for (let x = 3; x < W; x += 13) rect(g, "#c9b98a", x, BANK * CELL, 4, 2);
    rect(g, "#4a4a58", 0, 6 * CELL, W, CELL * 5);
    for (let i = 0; i < 130; i++) rect(g, i % 2 ? "#525262" : "#43434f", (i * 59) % W, 6 * CELL + 2 + ((i * 37) % 96), 2, 1);
    for (const y of [6 * CELL, 11 * CELL - 3]) for (let x = 0; x < W; x += 16) rect(g, x % 32 ? "#a8a4b0" : "#8a8794", x, y, 15, 3);
    for (let row = 7; row <= 10; row++) for (let x = 6; x < W; x += 32) rect(g, "#a8a08a", x, row * CELL - 1, 14, 1);
    if (snow) for (let i = 0; i < 46; i++) rect(g, "#c8d8e8", (i * 47) % W, 6 * CELL + ((i * 3) % 6) * CELL - 2, 8 + (i % 5) * 3, 3);
    // Gullydeckel
    for (const [x, y] of [[74, 148], [222, 188]] as const) {
      rect(g, "#34343f", x, y, 10, 8);
      for (let k = 1; k < 9; k += 2) rect(g, "#5a5a6a", x + k, y + 1, 1, 6);
    }
    if (this.night) rect(g, "#0a103c78", 0, 0, W, H);
  }

  /** Blüten, Pollen, Blätter oder Schnee ziehen durchs Bild, nachts Glühwürmchen. */
  private drawAir(g: CanvasRenderingContext2D): void {
    const season = (this.level - 1) % 4;
    const colors = [["#ffd0e0", "#ffffff"], ["#fff3a0", "#fff3a0"], ["#e08a2c", "#c8502c"], ["#ffffff", "#e0ecf8"]][season]!;
    for (let i = 0; i < [9, 6, 14, 40][season]!; i++) {
      const x = (i * 73 + this.time * (0.25 + (i % 3) * 0.1) + Math.sin(this.time / 30 + i) * 12) % W;
      const y = (i * 59 + this.time * (0.2 + (i % 4) * 0.12)) % H;
      rect(g, colors[i % 2]!, x, y, season === 2 ? 3 : 1 + (i % 2), season === 2 ? 2 : 1 + (i % 2));
    }
    if (this.night && season !== 3) for (let i = 0; i < 10; i++) if (Math.sin(this.time / 20 + i * 1.7) > 0) rect(g, "#d8f07a", (i * 67 + Math.sin(this.time / 60 + i) * 18 + W) % W, i % 2 ? BANK * CELL + 6 + (i % 5) * 2 : 4 + i, 2, 2);
  }

  draw(g: CanvasRenderingContext2D): void {
    this.backdrop.draw(g, (this.level - 1) % LAYOUTS.length, (b) => this.paintBackdrop(b));
    PONDS.forEach((x, k) => {
      const who = this.ponds[k] ?? null;
      if (who !== null) SIT[who]!.draw(g, x, 10 + (Math.sin(this.time / 16 + k) > 0.8 ? -1 : 0));
      else if (this.fly?.pond === k) FLY.draw(g, x + Math.sin(this.time / 7) * 4, 10 + Math.cos(this.time / 5) * 2);
    });
    const { wave } = SEASONS[(this.level - 1) % 4]!;
    for (let i = 0; i < 28; i++) rect(g, wave, (i * 67 + Math.floor(this.time / 10) * (i % 2 ? 1 : -1) + W * 20) % W, CELL + 4 + ((i * 13) % 74), 9 - (i % 3) * 2, 1);
    if (this.extra) this.drawExtra(g, this.extra);
    for (const lane of this.lanes) for (let step = lane.length + lane.gap, group = Math.floor(-this.moved(lane, 0) / step); ; group++) {
      const left = group * step + this.moved(lane, 0);
      if (left > W) break;
      const y = lane.row * CELL;
      if (lane.row < BANK) {
        const down = this.diving(lane, group);
        drawRide(g, lane, left, y, this.time, down ? 2 : this.diving(lane, group, 40) ? 1 : 0);
        continue;
      }
      const dir = Math.sign(lane.speed);
      const animal = lane.kind === "igel" || lane.kind === "entchen";
      rect(g, "#00000048", left + 1, y + (animal ? 14 : 5), lane.length, animal ? 3 : 15);
      if (this.night && !animal && lane.kind !== "schlitten") for (let k = 0; k < 4; k++) rect(g, "#ffe9a02a", dir > 0 ? left + lane.length + k * 7 : left - 7 - k * 7, y + 6 - k, 7, 8 + k * 2);
      drawVehicle(g, lane.kind as Vehicle, left, y + 2, lane.length, 16, dir, mod(group, 4), this.stop ? 0 : this.time);
      if (this.stop && !animal) rect(g, "#ff3c28", dir > 0 ? left - 1 : left + lane.length - 1, y + 4, 2, 12);
    }
    this.toads.forEach((f, i) => {
      if (f.out) return;
      const p = f.hop > 0 ? 1 - f.hop / HOP : 0;
      const y = (f.hop > 0 ? f.fromRow + (f.toRow - f.fromRow) * p : f.row) * CELL + 10;
      const up = f.hop > 0 ? Math.sin(p * Math.PI) * 6 : 0;
      rect(g, "#00000040", f.x - 5 + up / 3, y + 4 + up / 2, 11 - up / 2, 3);
      if (f.safe % 12 > 6) return;
      if (f.ring) for (let k = 0; k < 12; k++) rect(g, k % 3 ? "#e0342a" : "#ffffff", f.x + Math.cos(k * 0.524) * 8 - 1, y - up + Math.sin(k * 0.524) * 8 - 1, 3, 3);
      (f.hop > 0 ? JUMP : SIT)[i]!.draw(g, f.x, y - up, { steps: f.face * 8 });
      if (f.helmet) {
        rect(g, "#c07a1c", f.x - 4, y - up - 4, 8, 8);
        rect(g, "#f0b030", f.x - 3, y - up - 4, 6, 7);
        rect(g, "#fff3c4", f.x - 2, y - up - 3, 2, 2);
      }
      if (f.crown) ICONS.krone.draw(g, f.x, y - up - 9);
    });
    if (this.stork) this.drawStork(g, this.stork);
    this.drawAir(g);
    // Rote Ampel: Restzeit als schrumpfender Balken am Bordstein
    if (this.stop) for (const x of [2, W - 8]) {
      rect(g, "#2a2433", x, BANK * CELL + 4, 6, 14);
      rect(g, this.stop > 60 || this.stop % 16 > 7 ? "#ff3c28" : "#6a2018", x + 1, BANK * CELL + 5, 4, 4);
      rect(g, "#ffb03c", x + 1, BANK * CELL + 17 - (this.stop / RED_LIGHT) * 7, 4, (this.stop / RED_LIGHT) * 7);
    }
    this.fx.draw(g);
  }

  private drawExtra(g: CanvasRenderingContext2D, e: { x: number; row: number; kind: Extra; life: number }): void {
    if (e.life < 150 && e.life % 16 < 7) return;
    const y = e.row * CELL + 10;
    rect(g, "#00000040", e.x - 7, y - 5, 17, 15);
    rect(g, "#5a3015", e.x - 8, y - 8, 16, 16);
    rect(g, "#fff3c4", e.x - 7, y - 7, 14, 14);
    ICONS[e.kind].draw(g, e.x, y);
  }

  private drawStork(g: CanvasRenderingContext2D, s: { x: number; row: number; wait: number }): void {
    const y = s.row * CELL + 10;
    // Der Schatten wird dunkler und enger, je näher der Storch kommt.
    const far = Math.max(0, s.wait) / STORK_WARN;
    const half = STORK_REACH - 3 + far * 9;
    if (s.wait > 0) {
      rect(g, far > 0.5 ? "#00000038" : "#00000060", s.x - half, y - 5, half * 2, 10);
      rect(g, far > 0.5 ? "#00000038" : "#00000060", s.x - half / 2, y - 8, half, 16);
      if (s.wait % 16 > 7) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) rect(g, "#ff5a3c", s.x + dx * (half + 2) - 1, y + dy * 8 - 1, 3, 3);
    }
    const drop = s.wait > 12 ? 1 : Math.abs(s.wait) / (s.wait > 0 ? 12 : 26);
    if (s.wait <= 12) STORK.draw(g, s.x, y - 9 - drop * (y + 10));
  }
}

/** Was im Bach treibt. dip: 1 taucht gleich, 2 ist abgetaucht. */
function drawRide(g: CanvasRenderingContext2D, lane: Lane, left: number, y: number, time: number, dip: 0 | 1 | 2): void {
  const { kind, length, speed } = lane;
  const dir = Math.sign(speed);
  // Bugwelle und Schatten im Wasser
  if (dip < 2) {
    rect(g, "#00000030", left + 2, y + 6, length, 13);
    const back = dir > 0 ? left - 6 : left + length + 1;
    for (const k of [0, 1]) rect(g, "#a8d8e8", back - dir * k * 5, y + 5 + k * 6 + (time >> 4) % 2, 5, 1);
  }
  if (kind === "stamm") {
    rect(g, "#5a3620", left, y + 3, length, 14);
    rect(g, "#8a5a3a", left, y + 4, length, 9);
    rect(g, "#a8764c", left, y + 5, length, 2);
    for (let k = 8; k < length - 8; k += 17) rect(g, "#6b4226", left + k, y + 8 + (k % 3), 9, 1);
    for (let k = 20; k < length - 12; k += 31) rect(g, "#5f9a48", left + k, y + 3, 9, 3);
    rect(g, "#d9b98a", left + length - 5, y + 4, 5, 12);
    rect(g, "#a8764c", left + length - 4, y + 7, 3, 6);
  } else if (kind === "rose") {
    if (dip === 2) return rect(g, "#5ab0c8", left + 8, y + 9, length - 16, 2);
    for (let k = 0; k < 3; k++) {
      const x = left + k * 19;
      const s = dip && time % 10 < 5 ? 2 : 0;
      rect(g, "#3f8a4a", x + s, y + 4 + s, 17 - s * 2, 12 - s * 2);
      rect(g, "#66b765", x + 2 + s, y + 3 + s, 13 - s * 2, 11 - s * 2);
      rect(g, "#8cd080", x + 4, y + 8, 9, 1);
      if (k === 1) {
        rect(g, "#ff9ac0", x + 5, y + 6, 7, 5);
        rect(g, "#fff3c4", x + 7, y + 7, 3, 3);
      }
    }
  } else if (kind === "boot") {
    rect(g, "#fffdf0", left + 4, y + 3, length - 8, 14);
    rect(g, "#fffdf0", left, y + 7, 5, 6);
    rect(g, "#fffdf0", left + length - 5, y + 6, 4, 8);
    rect(g, "#c98044", left + 7, y + 5, length - 14, 10);
    for (let k = 14; k < length - 10; k += 14) rect(g, "#8a5a3a", left + k, y + 5, 4, 10);
    const row = Math.sin(time / 14) * 4;
    for (const dy of [0, 18]) rect(g, "#e0b070", left + length / 2 + row - 1, y + dy, 9, 2);
  } else if (kind === "matratze") {
    rect(g, "#c8283c", left, y + 3, length, 14);
    for (let k = 0; k < length; k += 10) {
      rect(g, (k / 10) % 2 ? "#ffd23c" : "#ff6a5a", left + k + 1, y + 4, Math.min(8, length - k - 1), 11);
      rect(g, "#ffffff60", left + k + 2, y + 5, 5, 2);
    }
    rect(g, "#fff3c4", dir > 0 ? left + length - 10 : left + 1, y + 4, 9, 12);
  } else if (kind === "ente") {
    for (let k = 0; k < 2; k++) {
      const x = left + k * 21;
      const part = (c: string, dx: number, dy: number, w: number, h: number) => rect(g, c, dir > 0 ? x + dx : x + 20 - dx - w, y + dy, w, h);
      part("#e0a020", 1, 5, 17, 12);
      part("#ffd23c", 0, 4, 17, 11);
      part("#fff08a", 3, 6, 7, 4);
      part("#ffd23c", 11, 2, 8, 9);
      part("#ff7a2c", 18, 6, 3, 3);
      part("#2a1420", 15, 4, 2, 2);
    }
  } else if (kind === "laub") {
    for (let k = 0; k < 3; k++) {
      const x = left + k * 19;
      const [dark, light] = ([["#a8482c", "#d86a34"], ["#b07a24", "#e8b03c"], ["#8a3a2c", "#c0502c"]] as const)[k]!;
      rect(g, dark, x, y + 6, 18, 8);
      rect(g, dark, x + 3, y + 3, 12, 14);
      rect(g, light, x + 2, y + 5, 14, 8);
      rect(g, light, x + 5, y + 4, 8, 11);
      rect(g, dark, x + 1, y + 9, 16, 1);
    }
  } else if (kind === "scholle") {
    rect(g, "#7fb0d0", left + 1, y + 5, length - 2, 13);
    rect(g, "#eaf6ff", left, y + 5, length, 9);
    rect(g, "#eaf6ff", left + 4, y + 3, length - 9, 13);
    for (let k = 10; k < length - 8; k += 19) {
      rect(g, "#b8d8ec", left + k, y + 6 + (k % 4), 8, 1);
      rect(g, "#b8d8ec", left + k + 7, y + 7 + (k % 4), 1, 4);
    }
  } else {
    // Krokodil, das Maul klappt vorn auf und zu
    const part = (c: string, dx: number, dy: number, w: number, h: number) => rect(g, c, dir > 0 ? left + dx : left + length - dx - w, y + dy, w, h);
    const open = (time >> 4) % 3 ? 2 : 0;
    const neck = length - JAWS;
    part("#3a6a34", 0, 8, 12, 4);
    part("#3a6a34", 10, 4, neck - 8, 13);
    part("#5a9a48", 11, 5, neck - 11, 9);
    for (let k = 14; k < neck - 4; k += 7) part("#2c5228", k, 8, 4, 3);
    part("#d8506a", neck, 7, 13, 6);
    part("#4a8a40", neck, 4 - open, JAWS, 4);
    part("#4a8a40", neck, 12 + open, JAWS, 4);
    for (let k = 3; k < JAWS - 1; k += 4) {
      part("#ffffff", neck + k, 8 - open, 2, 2);
      part("#ffffff", neck + k, 10 + open, 2, 2);
    }
    for (const dy of [2 - open, 15 + open]) {
      part("#ffe27a", neck, dy, 3, 3);
      part("#2a1420", neck + 1, dy + 1, 1, 1);
    }
  }
}

const PAINT = [["#e0b040", "#f4d06a"], ["#c8453a", "#ea7a62"], ["#4a80c0", "#7fb0e0"], ["#5a9a68", "#8cc88c"]] as const;

/** Fahrzeug von oben, dir 1 fährt nach rechts. look: Lackierung 0–3, time bewegt Beine und Blaulicht. */
function drawVehicle(g: CanvasRenderingContext2D, kind: Vehicle, x: number, y: number, w: number, h: number, dir: number, look: number, time = 0): void {
  const part = (color: string, dx: number, dy: number, pw: number, ph: number) => rect(g, color, dir > 0 ? x + dx * w : x + w - (dx + pw) * w, y + dy * h, pw * w, ph * h);
  if (kind === "roller" || kind === "rad") {
    const [dark, light] = PAINT[(look + 3) % 4]!;
    part("#2a1420", 0, 0.4, 1, 0.2);
    part(dark, 0.2, 0.25, 0.6, 0.5);
    part(light, 0.25, 0.3, 0.3, 0.4);
    part("#fff3c4", 0.42, 0.28, 0.26, 0.44);
    part("#2a1420", 0.78, 0.1, 0.1, 0.8);
    if (kind === "rad") {
      const push = Math.floor(time / 8) % 2 ? 0.12 : 0;
      part("#8a5a3a", 0, 0.2, 0.2, 0.6);
      part("#2a1420", 0.4 + push, 0.12, 0.14, 0.12);
      part("#2a1420", 0.52 - push, 0.76, 0.14, 0.12);
    }
    return;
  }
  if (kind === "igel" || kind === "entchen") {
    // Eine Familie im Gänsemarsch, vorn die Mutter
    const step = Math.floor(time / 9) % 2 ? 0.06 : 0;
    const child = (at: number, big: boolean) => {
      const n = big ? 1 : 0.62;
      const top = 0.5 - 0.36 * n + (big ? step : -step);
      if (kind === "igel") {
        part("#5a3a24", at, top, 0.32 * n, 0.72 * n);
        for (let k = 0; k < 4; k++) part("#a8845a", at + 0.02 + (k % 2) * 0.1 * n, top + 0.08 * n + k * 0.15 * n, 0.07 * n, 0.07);
        part("#e0b888", at + 0.29 * n, top + 0.18 * n, 0.12 * n, 0.36 * n);
        part("#2a1420", at + 0.4 * n, top + 0.3 * n, 0.04, 0.12);
      } else {
        part(big ? "#fffdf0" : "#ffd23c", at, top + 0.08, 0.26 * n, 0.6 * n);
        part(big ? "#d9d2c2" : "#f0b030", at + 0.04, top + 0.2, 0.14 * n, 0.3 * n);
        part(big ? "#fffdf0" : "#ffd23c", at + 0.22 * n, top + 0.18, 0.13 * n, 0.36 * n);
        part("#ff7a2c", at + 0.34 * n, top + 0.28, 0.07 * n, 0.16);
      }
    };
    child(0.56, true);
    child(0.28, false);
    child(0.02, false);
    return;
  }
  if (kind === "schlitten") {
    for (const dy of [0.06, 0.82]) part("#7a4a2a", 0, dy, 1, 0.12);
    for (let k = 0; k < 4; k++) part("#b07a48", 0.08 + k * 0.2, 0.06, 0.12, 0.88);
    const [dark, light] = PAINT[(look + 1) % 4]!;
    part(dark, 0.2, 0.22, 0.42, 0.56);
    part(light, 0.26, 0.3, 0.2, 0.4);
    part("#fff3c4", 0.58, 0.3, 0.18, 0.4);
    part(dark, 0.02, 0.44, 0.2, 0.14);
    return;
  }
  for (const dx of [0.1, 0.7]) for (const dy of [-0.04, 0.88]) part("#2a1420", dx, dy, 0.2, 0.16);
  if (kind === "auto" || kind === "cabrio") {
    const [dark, light] = PAINT[(look + (kind === "cabrio" ? 1 : 0)) % 4]!;
    part(dark, 0, 0.06, 1, 0.88);
    part(kind === "cabrio" ? "#4a2a2a" : light, 0.22, 0.14, 0.48, 0.72);
    if (kind === "cabrio") for (const dy of [0.2, 0.56]) {
      part("#e8c090", 0.44, dy, 0.18, 0.24);
      part("#7a3a20", 0.4, dy, 0.09, 0.24);
    }
    part("#8fd0e8", 0.7, 0.16, 0.1, 0.68);
    part("#ffffff", 0.95, 0.12, 0.05, 0.2);
    part("#ffffff", 0.95, 0.68, 0.05, 0.2);
    for (const dy of [0.12, 0.72]) part("#e0342a", 0, dy, 0.05, 0.16);
  } else if (kind === "eiswagen") {
    part("#ffb8d0", 0, 0, 0.78, 1);
    part("#fffdf0", 0.04, 0.08, 0.7, 0.84);
    for (let k = 0; k < 4; k++) part("#ff7aa0", 0.06 + k * 0.17, 0.08, 0.08, 0.84);
    part("#e0a050", 0.18, 0.34, 0.28, 0.32);
    part("#fffdf0", 0.4, 0.26, 0.16, 0.48);
    part("#8fd8c0", 0.78, 0.06, 0.22, 0.88);
    part("#8fd0e8", 0.88, 0.16, 0.06, 0.68);
  } else if (kind === "heuwagen") {
    part("#8a5a3a", 0, 0.02, 0.6, 0.96);
    part("#d8a83c", 0.03, 0, 0.54, 1);
    for (let k = 0; k < 9; k++) part(k % 2 ? "#f0cc68" : "#b08428", 0.05 + ((k * 0.13) % 0.46), 0.08 + ((k * 0.29) % 0.8), 0.1, 0.08);
    part("#5a4a40", 0.6, 0.44, 0.08, 0.12);
    part("#c8453a", 0.68, 0.22, 0.3, 0.56);
    part("#2a1420", 0.66, 0, 0.16, 0.24);
    part("#2a1420", 0.66, 0.76, 0.16, 0.24);
    part("#8fd0e8", 0.8, 0.3, 0.05, 0.4);
  } else if (kind === "pflug") {
    part("#e0701c", 0, 0.06, 0.82, 0.88);
    part("#ff9a4c", 0.04, 0.14, 0.4, 0.72);
    part("#8fd0e8", 0.62, 0.16, 0.08, 0.68);
    part(time % 20 < 10 ? "#ffe27a" : "#c07a1c", 0.5, 0.4, 0.08, 0.2);
    part("#c9d4e0", 0.86, -0.08, 0.08, 1.16);
    part("#ffffff", 0.94, -0.12, 0.08, 1.24);
  } else if (kind === "feuerwehr") {
    part("#c8201c", 0, 0, 1, 1);
    part("#ea4a34", 0.03, 0.1, 0.76, 0.8);
    for (const dy of [0.36, 0.58]) part("#e8e4f0", 0.05, dy, 0.6, 0.06);
    for (let k = 0; k < 7; k++) part("#e8e4f0", 0.07 + k * 0.085, 0.36, 0.02, 0.28);
    part("#8fd0e8", 0.88, 0.12, 0.06, 0.76);
    for (const [n, dy] of [0.1, 0.66].entries()) part(Math.floor(time / 6) % 2 === n ? "#7fd0ff" : "#2350b8", 0.76, dy, 0.07, 0.24);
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
    part("#ffe27a", 0.94, 0.28, 0.04, 0.12);
    part("#ffe27a", 0.94, 0.6, 0.04, 0.12);
  }
}
