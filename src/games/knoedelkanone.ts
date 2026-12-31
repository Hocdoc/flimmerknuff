import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, sky, smoke } from "../finale";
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

/**
 * Beide bekommen reihum dieselbe Sorte: normal, Riesenknödel mit großem Krater, Dreierlei teilt sich am Scheitelpunkt,
 * Marillenknödel hüpfen weiter, Germknödel gehen auf und schütten Hügel an, Bohrknödel graben sich durch den Berg.
 */
const DUMPLINGS = ["normal", "normal", "riesig", "drei", "marille", "germ", "bohr"] as const;
export type Dumpling = (typeof DUMPLINGS)[number];
const DOUGH: Record<Dumpling, readonly [string, string, string]> = {
  normal: ["#fff3d8", "#c0a068", "#6fa84e"],
  riesig: ["#ffe9b8", "#b88a4c", "#a8602a"],
  drei: ["#fff3d8", "#c0a068", "#d4301c"],
  marille: ["#ffb85a", "#c8702a", "#fff3d8"],
  germ: ["#ffffff", "#b4a8c4", "#4a3a78"],
  bohr: ["#c98a50", "#7a4a24", "#d9e2ec"],
};
/** So viele Schritte gräbt sich der Bohrknödel durch die Erde. */
const DRILL = 26;
/** Marillenknödel hüpfen so oft, ehe sie platzen. */
const HOPS = 2;

interface Land {
  name: string;
  /** Höhe über der Ebene, d = Abstand zur Mitte, r = zwei Zufallszahlen je Runde. */
  hill: (d: number, r: readonly [number, number]) => number;
  sky: readonly string[];
  /** Ferne Berge und ihre Gipfel. */
  far: readonly [string, string];
  /** Erde, Steine darin, Bewuchs und dessen heller Rand. */
  soil: readonly [string, string, string, string];
  plant: Sprite;
  gravity?: number;
  /** Anteil des üblichen Windes. */
  wind?: number;
  /** Auf Pudding hüpft jeder Knödel einmal öfter. */
  bouncy?: boolean;
  weather?: readonly [color: string, fall: number, drift: number];
  night?: boolean;
}
const bell = (d: number, wide: number) => Math.exp(-((d / wide) ** 2));
const PINE = ["....g....", "...ggg...", "...ghg...", "..ggggg..", "..gghgg..", ".ggggggg.", "...ggg...", "..ghggg..", ".gggghgg.", "ggggggggg", "....b....", "....b...."];
const OAK = ["...gggg...", ".gghgggg..", "ggggghggg.", "gghggggggg", "gggggghggg", ".ggghgggg.", "...gbbg...", "....bb....", "....bb....", "...bbbb..."];
export const LANDS: readonly Land[] = [
  { name: t("Sommeralm", "Summer Alp"), hill: (d, [a, b]) => bell(d - (a - 0.5) * 50, 38 + b * 26) * (80 + a * 55), sky: ["#5a9ac8", "#74aed2", "#92c2dc", "#b4d6e2", "#d6e8e0"], far: ["#9ab0c8", "#eef4f8"], soil: ["#7a5a3a", "#64482c", "#6fa84e", "#8cc466"], plant: new Sprite(PINE, { g: "#3a7a44", h: "#5a9c58", b: "#5a3015" }) },
  { name: t("Herbstwald", "Autumn Woods"), hill: (d, [a]) => (bell(d - 44, 25) + bell(d + 44, 25)) * (64 + a * 44), sky: ["#c8785a", "#dc9468", "#ecb27c", "#f6cc98", "#fbe2ba"], far: ["#a87468", "#c89a80"], soil: ["#6e4630", "#583624", "#b07a34", "#d8a04a"], plant: new Sprite(OAK, { g: "#d4622c", h: "#f0a030", b: "#4a2a18" }), weather: ["#e0702c", 0.5, 0.5] },
  { name: t("Gletscher", "Glacier"), hill: (d, [a, b]) => Math.max(0, 1 - Math.abs(d) / (46 + b * 22)) * (100 + a * 32), sky: ["#5c7ea6", "#7c9cbe", "#9cb8d2", "#bcd2e2", "#dce8ee"], far: ["#8aa4c4", "#ffffff"], soil: ["#6c8cac", "#54749a", "#dcecf6", "#ffffff"], plant: new Sprite(PINE, { g: "#4a7a7c", h: "#f4fafc", b: "#4a3a30" }), wind: 1.4, weather: ["#ffffff", 0.8, 0.3] },
  { name: t("Kaktuswüste", "Cactus Desert"), hill: (d, [a, b]) => clamp((44 + b * 14 - Math.abs(d)) / 8, 0, 1) * (62 + a * 44), sky: ["#e08a5a", "#eca26a", "#f4ba7e", "#f8d09a", "#fbe4bc"], far: ["#c87a58", "#d89470"], soil: ["#c08444", "#a06a34", "#e4b468", "#f4d08c"], plant: new Sprite(["....gg....", "....gh....", ".g..gh....", ".g..gh..g.", ".gg.gh..g.", "..gggh.gg.", "....gggg..", "....gh....", "....gh....", "....gh...."], { g: "#4a8a4a", h: "#74b064" }) },
  { name: t("Mondkrater", "Moon Crater"), hill: (d, [a, b]) => bell(d, 58) * (56 + a * 30) - bell(d, 20) * 28 + Math.abs(Math.sin(d / 17 + b)) * 8, sky: ["#0d0b22", "#141232", "#1c1a42", "#262250", "#322c5c"], far: ["#4a4668", "#6a6688"], soil: ["#77738c", "#5c5874", "#a5a1b6", "#c9c6d6"], plant: new Sprite(["...rrrw...", "...rrww...", "...rrrw...", "...k......", "...k......", "...k......", "...k......", "..kkk....."], { r: "#d4301c", w: "#fffdf0", k: "#d9d2e2" }), gravity: 0.03, wind: 0, night: true },
  { name: t("Vulkan", "Volcano"), hill: (d, [a]) => bell(d, 44) * (128 + a * 24) - bell(d, 13) * 34, sky: ["#2a1428", "#481c2e", "#6e2a30", "#983c30", "#c45a34"], far: ["#3a1c2c", "#e8702c"], soil: ["#3c2c34", "#e0561c", "#54424a", "#6e5a60"], plant: new Sprite(["....k.....", "...kk..k..", ".k.kk.kk..", ".kk.kkk...", "..kkkk....", "....kk....", "....kk....", "....kk...."], { k: "#1c1018" }), weather: ["#ff9a3c", -0.5, 0.3], night: true },
  { name: t("Puddingland", "Pudding Land"), hill: (d, [a]) => (Math.abs(d) < 104 ? (1 - Math.cos(((Math.abs(d) - 104) / 104) * Math.PI * 3)) * (26 + a * 14) : 0), sky: ["#d88ab8", "#e6a2c4", "#f0bad0", "#f8d2dc", "#fdeae4"], far: ["#c890c4", "#fff3f8"], soil: ["#f2cc6a", "#d8a848", "#8a4a2c", "#b06c40"], plant: new Sprite(["..rrrr...", ".rwwrrr..", "rrwrrwrr.", "rwrrwwrr.", "rwrrrrwr.", "rrwwwwrr.", ".rrrrrr..", "..rrrr...", "...ww....", "...ww....", "...ww....", "...ww...."], { r: "#e84a7a", w: "#fffdf0" }), bouncy: true },
  { name: t("Schlucht", "Canyon"), hill: (d, [a, b]) => clamp((Math.abs(d) - 62) / 12, 0, 1) * 58 - 22 + clamp((17 + b * 5 - Math.abs(d)) / 5, 0, 1) * (78 + a * 34), sky: ["#3c7a8c", "#5a969c", "#80b2ac", "#acccba", "#d8e2c6"], far: ["#6e8c94", "#98b0a8"], soil: ["#a45a3c", "#844430", "#7c9c4a", "#a0c060"], plant: new Sprite(OAK, { g: "#5c8c3c", h: "#88b454", b: "#5a3015" }) },
];
/** Stellen für Bäume und Kakteen; wer unterhöhlt wird, fällt. */
const PLANTS = [66, 82, 108, 134, 187, 213, 238, 255] as const;

const BALLOON = new Sprite(mirror(["......rrr", "....rrwww", "..rrrwwww", ".rrrrwwww", ".rrrwwwww", "rrrrwwwww", "rrrrwwwww", "rrrrwwwww", "rrrrwwwww", ".rrrrwwww", ".rrrrwwww", "..rrrwwww", "...rrrwww", "....rrwww", ".....kkkk", ".....k...", ".....k...", "....bbbbb", "....bnbnb", "....bbbbb"]), { r: "#d4688a", w: "#fff3d8", k: "#5a3015", b: "#a8602a", n: "#d0924c" });
/** Der Topfdeckel fängt einen Treffer ab. */
const LID = new Sprite(mirror([".........kk", ".........kk", ".....kkkkkk", "...kkwwllll", ".kkwwllllll", "kwwllllllll", "kkkkkkkkkkk"]), { k: "#3b3450", w: "#ffffff", l: "#b9c4d4" });
const BALLOON_R = 12;
/** So viele Schüsse nach dem Platzen kommt der nächste Ballon. */
const BALLOON_REST = 5;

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

interface Castle { x: number; y: number; hp: number; angle: number; lid: boolean }
/** hops: so oft hüpft er noch; dig: so lange gräbt er noch, null = noch nicht in der Erde. */
interface Shot { x: number; y: number; vx: number; vy: number; kind: Dumpling; small: boolean; owner: PlayerIndex; hops: number; dig: number | null }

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
  /** Schwebt genau in der Mitte; popped = Schussnummer, bei der er platzte. */
  balloon = { y: 60, popped: null as number | null };
  private land = 0;
  private unseen: number[] = [];
  private plants: { x: number; y: number }[] = [];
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
    return { scores: [this.score[0], this.score[1]], lives: [Math.max(0, this.castles[0].hp), Math.max(0, this.castles[1].hp)], middle: `${LANDS[this.land]!.name}, Wind ${arrow}${blow}` };
  }

  private castle(i: PlayerIndex): Castle {
    return { x: i ? W - 36 : 36, y: 0, hp: HP, angle: 0.8, lid: false };
  }

  /** Jede Runde eine andere Gegend; los geht es auf der Alm. */
  private startRound(): void {
    const { random } = this.o;
    const first = !this.ground.length;
    if (!first) {
      if (!this.unseen.length) this.unseen = LANDS.map((_, i) => i).filter((i) => i !== this.land);
      this.land = this.unseen.splice(Math.floor(random() * this.unseen.length), 1)[0]!;
      this.o.sound("level");
    } else this.unseen = LANDS.map((_, i) => i).slice(1);
    const { hill } = LANDS[this.land]!;
    const shape = [random(), random()] as const;
    const bumps = [random() * 6, random() * 6];
    this.ground = Array.from({ length: W }, (_, x) => Math.round(clamp(205 - hill(x - W / 2 + 0.5, shape) + Math.sin(x / 19 + bumps[0]!) * 5 + Math.sin(x / 7 + bumps[1]!) * 2, 60, H - 12)));
    this.castles = [this.castle(0), this.castle(1)];
    for (const c of this.castles) {
      const y = this.ground[c.x]!;
      for (let x = c.x - 14; x <= c.x + 14; x++) this.ground[x] = y;
      c.y = y;
    }
    this.plants = PLANTS.map((x) => ({ x, y: this.ground[x]! }));
    this.balloon = { y: clamp(Math.min(...this.ground.slice(W / 2 - 16, W / 2 + 16)) - 52, 30, 120), popped: null };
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
      this.wind = Math.round((this.o.random() * 2 - 1) * 9 * (LANDS[this.land]!.wind ?? 1)) / 1000;
      this.kind = this.shotsFired >= LATE ? "riesig" : DUMPLINGS[Math.floor(this.o.random() * DUMPLINGS.length)]!;
      const { popped } = this.balloon;
      if (popped !== null && this.shotsFired - popped >= BALLOON_REST) this.balloon.popped = null;
    }
  }

  /** Höhe des Ballons, er schaukelt langsam auf und ab. */
  private balloonY(): number {
    return this.balloon.y + Math.sin(this.tick / 70) * 8;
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
    this.fx.puff(this.shots[0]!.x, this.shots[0]!.y, "#ffe27a", 7, 0, 0, 7);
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
    return { x: c.x + dir * Math.cos(angle) * 16, y: c.y - 14 - Math.sin(angle) * 16, vx: dir * Math.cos(angle) * speed, vy: -Math.sin(angle) * speed, kind: this.kind, small: false, owner: i, hops: (this.kind === "marille" ? HOPS : 0) + (LANDS[this.land]!.bouncy ? 1 : 0), dig: null };
  }

  /** Bewegt um einen Schritt; true = eingeschlagen. Der Computer rechnet damit auch voraus, darum hier kein Klang. */
  private step(s: Shot): boolean {
    const digging = s.dig !== null && s.dig > 0;
    if (!digging) {
      s.vx += this.wind;
      s.vy += LANDS[this.land]!.gravity ?? GRAVITY;
    }
    s.x += s.vx;
    s.y += s.vy;
    if (s.y > H || this.castles.some((c) => c.hp > 0 && Math.abs(s.x - c.x) < 10 && s.y > c.y - 13 && s.y < c.y)) return true;
    const floor = this.ground[Math.round(s.x)];
    if (floor === undefined || s.y < floor) {
      // Auf der anderen Seite des Berges wieder draußen: weiter im freien Flug.
      if (digging) s.dig = 0;
      return false;
    }
    if (digging) return --s.dig! <= 0;
    if (s.kind === "bohr" && s.dig === null) {
      s.dig = DRILL;
      return false;
    }
    if (s.hops <= 0) return true;
    s.hops--;
    // Vom Hang weg abprallen
    const slope = Math.atan2((this.ground[Math.round(s.x) + 3] ?? floor) - (this.ground[Math.round(s.x) - 3] ?? floor), 6);
    const [nx, ny] = [Math.sin(slope), -Math.cos(slope)];
    const into = s.vx * nx + s.vy * ny;
    if (into < 0) {
      s.vx = (s.vx - 1.65 * into * nx) * 0.85;
      s.vy = (s.vy - 1.65 * into * ny) * 0.95;
    }
    s.y = floor - 2;
    return false;
  }

  private fly(s: Shot): Shot[] {
    const rising = s.vy < 0;
    const { hops, dig } = s;
    if (this.step(s)) {
      this.explode(s);
      return [];
    }
    if (s.hops < hops) {
      this.fx.burst(s.x, s.y, [LANDS[this.land]!.soil[3], "#ffffff"], 8, 1.3, 0.05);
      this.o.sound("bounce");
    }
    if (dig === null && s.dig) this.o.sound("crunch");
    if (s.dig) this.fx.burst(s.x, s.y, [LANDS[this.land]!.soil[0], LANDS[this.land]!.soil[1]], 3, 1.5, 0.08);
    else if (this.tick % 3 === 0) this.fx.puff(s.x, s.y, "#fffdf0", s.kind === "riesig" ? 3 : 2, 0, -0.1, 18);
    if (this.balloon.popped === null && Math.hypot(s.x - W / 2, s.y - this.balloonY() + 2) < BALLOON_R + (s.kind === "riesig" ? 7 : 4)) {
      this.balloon.popped = this.shotsFired;
      this.castles[s.owner].lid = true;
      this.fx.burst(W / 2, this.balloonY(), ["#d4688a", "#fff3d8", "#a8602a"], 34, 2.6, 0.05);
      this.o.sound("puff");
      this.o.sound("power");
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
    const r = s.kind === "riesig" ? 27 : s.kind === "germ" ? 22 : s.small ? 11 : 17;
    // Germ geht auf und schüttet an, nur die Burgen bleiben frei.
    if (s.kind === "germ") {
      for (let x = Math.max(0, Math.ceil(s.x - r)); x <= Math.min(W - 1, s.x + r); x++) {
        if (this.castles.some((c) => Math.abs(x - c.x) < 26)) continue;
        this.ground[x] = Math.max(60, Math.round(this.ground[x]! - Math.sqrt(r * r - (x - s.x) ** 2)));
      }
    } else for (let x = Math.max(0, Math.ceil(s.x - r)); x <= Math.min(W - 1, s.x + r); x++) {
      const half = Math.sqrt(r * r - (x - s.x) ** 2);
      const top = Math.max(this.ground[x]!, s.y - half);
      const dug = s.y + half - top;
      if (dug > 0) this.ground[x] = Math.min(H - 6, Math.round(this.ground[x]! + dug));
    }
    this.fx.burst(s.x, s.y, [DOUGH[s.kind][0], DOUGH[s.kind][2], LANDS[this.land]!.soil[0], "#ffffff"], r * 2, r / 7, 0.06);
    this.o.sound("splat");
    this.castles.forEach((c, i) => {
      if (c.hp <= 0) return;
      const d = Math.hypot(s.x - c.x, s.y - (c.y - 7));
      if (d > r + 9) return;
      if (c.lid) {
        c.lid = false;
        this.fx.burst(c.x, c.y - 24, ["#b9c4d4", "#ffffff"], 20, 2.2, 0.06);
        this.o.sound("clang");
        return;
      }
      const damage = d < 13 && !s.small && s.kind !== "germ" ? 2 : 1;
      c.hp -= damage;
      this.fx.burst(c.x, c.y - 8, [TEAM[i]!, "#c9c3d6", "#ffe27a"], 24, 2.4, 0.05);
      this.fx.points(c.x, c.y - 30, damage, TEAM[1 - i]!);
      this.o.sound(c.hp <= 0 ? "boom" : "crunch");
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

  /** Probiert Winkel und Kraft durch und merkt sich den Schuss, der dem Gegner am nächsten kommt. Manchmal gilt es dem Ballon. */
  private think(player: PlayerIndex): { angle: number; charge: number } {
    const foe = this.castles[1 - player]!;
    const { random } = this.o;
    const balloon = this.balloon.popped === null;
    const wantsLid = balloon && !this.castles[player].lid && this.castles[player].hp < HP && random() < 0.3;
    let best = { angle: 0.8, charge: 0.7 };
    let least = Infinity;
    for (let angle = 0.35; angle < 1.4; angle += 0.07)
      for (let charge = 0.2; charge <= 0.98; charge += 0.03) {
        const s = this.launch(player, angle, charge);
        let pass = Infinity;
        for (let n = 0; n < 500 && s.x > -60 && s.x < W + 60 && !this.step(s); n++) pass = Math.min(pass, Math.hypot(s.x - W / 2, s.y - this.balloon.y));
        const miss = wantsLid ? pass : Math.hypot(s.x - foe.x, s.y - foe.y + 7) + random() * 6 + (balloon && pass < BALLOON_R + 13 ? 60 : 0);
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
    const { soil: [earth, stone, grass, rim], plant } = LANDS[this.land]!;
    for (const p of this.plants) if (Math.abs(this.ground[p.x]! - p.y) < 4) plant.draw(g, p.x, p.y - plant.h / 2 + 2);
    this.ground.forEach((y, x) => {
      rect(g, earth, x, y, 1, H - y);
      rect(g, grass, x, y, 1, 5 + ((x * 5) % 7 < 2 ? 2 : 0));
      rect(g, rim, x, y, 1, 2);
      if ((x * 7) % 11 < 2) rect(g, stone, x, y + 12 + ((x * 13) % 40), 2, 3);
      if ((x * 3) % 17 < 2) rect(g, stone, x, y + 60 + ((x * 11) % 50), 3, 2);
    });
  }

  /** Himmel und ferne Berge. */
  private paintMountains(g: CanvasRenderingContext2D): void {
    const { sky: colors, far: [rock, top], night } = LANDS[this.land]!;
    sky(g, colors, 200);
    if (night) for (let i = 0; i < 50; i++) rect(g, i % 4 ? "#b8b0d8" : "#ffffff", (i * 83) % W, (i * 41) % 130, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
    // Sonne, über dem Mond die Erde
    const disc = (x: number, y: number, r: number, color: string) => {
      for (let dy = -r; dy <= r; dy++) rect(g, color, x - Math.sqrt(r * r - dy * dy), y + dy, Math.sqrt(r * r - dy * dy) * 2, 1);
    };
    if (LANDS[this.land]!.gravity) {
      disc(262, 42, 17, "#3a78c8");
      for (const [x, y, w, h] of [[252, 32, 12, 7], [260, 39, 8, 9], [268, 46, 8, 5], [254, 50, 7, 4]] as const) rect(g, "#66b765", x, y, w, h);
      rect(g, "#e8f2fa", 256, 27, 12, 2);
    } else if (!night) {
      disc(262, 40, 15, colors[4]!);
      disc(262, 40, 12, "#fff6d0");
    }
    for (const [x, h] of [[20, 60], [90, 100], [150, 74], [236, 112], [310, 80]] as const) for (let k = 0; k < h; k += 4) {
      rect(g, k > h - 20 ? top : rock, x - (h - k) * 0.7, 200 - k, (h - k) * 1.4, 4);
      // Schattenseite
      g.globalAlpha = 0.12;
      rect(g, "#1b0a16", x + (h - k) * 0.1, 200 - k, (h - k) * 0.6, 4);
      g.globalAlpha = 1;
    }
    rect(g, rock, 0, 200, W, H - 200);
  }

  draw(g: CanvasRenderingContext2D): void {
    const land = LANDS[this.land]!;
    this.mountains.draw(g, this.land, (b) => this.paintMountains(b));
    // Wolken ziehen mit dem Wind.
    if (!land.night) for (let i = 0; i < 4; i++) {
      const x = ((((i * 97 + this.tick * this.wind * 40) % (W + 60)) + W + 60) % (W + 60)) - 40;
      rect(g, land.sky[4]!, x + 2, 25 + i * 13, 34, 5);
      rect(g, "#ffffff", x, 22 + i * 13, 34, 6);
      rect(g, "#ffffff", x + 7, 18 + i * 13, 18, 5);
    }
    this.soil.draw(g, `${this.land} ${this.ground.join()}`, (b) => this.paintSoil(b));
    // Laub, Schnee und Funken treiben im Wind.
    if (land.weather) {
      const [color, fall, drift] = land.weather;
      for (let i = 0; i < 26; i++) {
        const x = i * 67 + this.tick * (this.wind * 90 + drift * Math.sin(i)) + Math.sin(this.tick / 30 + i) * 6;
        const y = i * 43 + this.tick * fall * (0.7 + (i % 4) * 0.2);
        rect(g, color, ((x % W) + W) % W, ((y % 210) + 210) % 210, i % 3 ? 2 : 1, i % 2 ? 2 : 1);
      }
    }
    if (this.balloon.popped === null) BALLOON.draw(g, W / 2, this.balloonY());
    this.castles.forEach((c, i) => {
      const dir = i ? -1 : 1;
      // Der Koch steht neben seiner Burg; er hüpft, wenn die andere gefallen ist.
      const cook = Math.round(c.x - dir * 21);
      const jump = this.over && c.hp > 0 ? Math.abs(Math.sin(this.tick / 7)) * 7 : 0;
      COOK[i]!.draw(g, cook, this.ground[cook]! - 7 - jump);
      if (c.hp <= 0) {
        for (let k = 0; k < 10; k++) rect(g, k % 2 ? "#8a8794" : "#6b6474", c.x - 12 + ((k * 7) % 22), c.y - 3 - ((k * 5) % 7), 6, 5);
        smoke(g, c.x, c.y - 6, this.tick);
        return;
      }
      rect(g, land.soil[1], c.x - 11, c.y, 23, 2);
      // Rohr aus Klötzchen, damit es in jedem Winkel pixelig bleibt
      for (const [color, size] of [["#8a849c", 7], ["#2a2433", 5]] as const) for (let d = 4; d < 17; d += 2) rect(g, color, c.x + dir * Math.cos(c.angle) * d - size / 2, c.y - 14 - Math.sin(c.angle) * d - size / 2, size, size);
      CASTLES[i]!.draw(g, c.x, c.y - 6);
      const wave = Math.floor(this.tick / 10) % 2;
      rect(g, TEAM[i]!, c.x + 1, c.y - 24, 9, 5 + wave);
      rect(g, "#5a3015", c.x, c.y - 24, 1, 12);
      for (let k = c.hp; k < HP; k++) {
        rect(g, "#2a1420", c.x - 7 + k * 5, c.y - 9 + k * 2, 3, 4);
        rect(g, "#2a1420", c.x - 5 + k * 5, c.y - 6 + k * 2, 1, 4);
      }
      if (c.hp === 1 && this.tick % 40 < 20) rect(g, "#6b6474", c.x - 4 + ((this.tick % 40) >> 3), c.y - 18 - (this.tick % 40) / 2, 3, 3);
      if (c.lid) LID.draw(g, c.x, c.y - 31);
    });
    if (!this.shots.length && this.wait === 0 && !this.result) this.drawAim(g);
    for (const s of this.shots) {
      if (s.y < 0) {
        // Pfeil: fliegt oberhalb des Bildes
        for (let k = 0; k < 4; k++) rect(g, "#fffdf0", s.x - k, 2 + k, k * 2 + 1, 1);
        rect(g, "#fffdf0", s.x - 1, 6, 3, 4);
        continue;
      }
      drawDumpling(g, s.kind, s.x, s.y, s.small, Math.atan2(s.vy, s.vx));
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
    for (let k = 0; k < count; k++) drawDumpling(g, this.kind, x + (this.turn ? -11 - k * 9 : 81 + k * 9), 230, count > 1, this.turn ? Math.PI : 0);
    if (this.clock < 300) drawNumber(g, Math.ceil(this.clock / 60), W / 2, 30, 5, "#d4301c");
  }
}

/** Jede Sorte hat ihre Farbe; der Bohrknödel trägt vorn eine Spitze in Flugrichtung a. */
function drawDumpling(g: CanvasRenderingContext2D, kind: Dumpling, x: number, y: number, small: boolean, a: number): void {
  const r = kind === "riesig" ? 7 : small ? 3 : kind === "germ" ? 6 : 5;
  const [dough, shade, fill] = DOUGH[kind];
  if (kind === "bohr") for (let d = 0; d < 5; d++) rect(g, d % 2 ? "#8f9cb4" : fill, x + Math.cos(a) * (r + d) - (5 - d) / 2, y + Math.sin(a) * (r + d) - (5 - d) / 2, 5 - d, 5 - d);
  // Zeile für Zeile rund, unten rechts im Schatten
  for (let dy = -r; dy < r; dy++) {
    const half = Math.round(Math.sqrt(r * r - (dy + 0.5) ** 2));
    rect(g, shade, x - half, y + dy, half * 2, 1);
    if (dy < r - 2) rect(g, dough, x - half, y + dy, half * 2 - (dy > -r / 2 ? 2 : 0), 1);
  }
  rect(g, "#ffffff", x - r / 2, y - r + 2, 2, 1);
  if (kind === "bohr") return;
  rect(g, fill, x - 1, y - 1, 2, 2);
  if (small) return;
  rect(g, fill, x + 2, y + 1, 1, 1);
  rect(g, fill, x - 3, y + 1, 1, 1);
}
