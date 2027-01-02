import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, smoke } from "../finale";
import { Backdrop, disc, drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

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
/**
 * Extras auf dem Tisch: große Pfanne, zweites Ei, Pfeffer lässt das Ei Haken schlagen, der Teller rettet einmal,
 * Butter lässt die andere Pfanne rutschen, am Käse bleibt das nächste Ei kleben, bis man es abfeuert.
 */
export const EXTRAS = ["gross", "ei", "pfeffer", "teller", "butter", "kaese"] as const;
export type Extra = (typeof EXTRAS)[number];
/** So viele Schritte klebt das Ei höchstens am Käse. */
const STICKY = 80;
/** Wie schnell die Pfanne auf Eis oder mit Butter ihrer Steuerung folgt. */
const SLICK = 0.1;
/** Langsamer kommt kein Ei von einem Hindernis weg, sonst bliebe es zwischen zweien hängen. */
const DRIFT = 1;
/** Nach so vielen Punkten wird umgedeckt. */
const TABLE_POINTS = 2;
const PIN_H = 27;
const PIZZA_R = 38;
const POT_R = 11;

interface Table {
  name: string;
  /** Zwei Farben des Musters, Leiste und deren heller Rand. */
  colors: readonly [string, string, string, string];
  pattern: "karo" | "bretter" | "streifen" | "fliesen";
  /** Runde Bierkrüge zum Abprallen. */
  mugs?: readonly number[];
  /** Kleckse, in denen das Ei nur zäh vorankommt. */
  honey?: readonly number[];
  /** Töpfe: in einen hinein, aus dem anderen heraus. */
  pots?: readonly [number, number];
  toast?: boolean;
  pin?: boolean;
  pizza?: boolean;
  ice?: boolean;
}
/** Alle Hindernisse stehen auf der Mittellinie, damit beide Seiten gleich sind. */
export const TABLES: readonly Table[] = [
  { name: t("Küchentisch", "Kitchen Table"), colors: ["#e4877a", "#f3dfc0", "#8a5a3a", "#b07a50"], pattern: "karo" },
  { name: t("Wirtshaus", "Tavern"), colors: ["#a86a3c", "#955a30", "#4a2a18", "#6b4024"], pattern: "bretter", mugs: [72, 170] },
  { name: t("Backstube", "Bakery"), colors: ["#d0a470", "#c49460", "#7a4a2c", "#a06a40"], pattern: "bretter", pin: true },
  { name: t("Picknick", "Picnic"), colors: ["#78b464", "#dceab8", "#3f7530", "#5c9a48"], pattern: "karo", honey: [66, 176] },
  { name: t("Pizzeria", "Pizzeria"), colors: ["#b84a3c", "#d8685a", "#2f6a3c", "#4a9a54"], pattern: "karo", pizza: true },
  { name: t("Eisdiele", "Ice Cream Bar"), colors: ["#7cb4d4", "#94c8e0", "#a84878", "#e088ac"], pattern: "fliesen", ice: true },
  { name: t("Hexenküche", "Witch's Kitchen"), colors: ["#4a3a62", "#54446e", "#241a34", "#6e5a90"], pattern: "fliesen", pots: [62, 180] },
  { name: t("Frühstück", "Breakfast"), colors: ["#e8b04c", "#f0c468", "#a8542c", "#d07a44"], pattern: "streifen", toast: true },
];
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
  teller: new Sprite(["...bbbbb...", ".bbwwwwwbb.", ".bwwbbbwwb.", "bwwbwwwbwwb", "bwwbwwwbwwb", "bwwbwwwbwwb", ".bwwbbbwwb.", ".bbwwwwwbb.", "...bbbbb..."], { b: "#2350b8", w: "#ffffff" }),
  butter: new Sprite([".....yyyyy..", "...yyllllyy.", ".yyllllllyyy", "kyyyyyyyyyyk", "kyyyyyydddyk", "kyyyyyydddyk", "kkkkkkkkkkkk"], { k: "#8a5a1c", y: "#ffd23c", l: "#fff3a8", d: "#e0a828" }),
  kaese: new Sprite([".......kk...", ".....kkyykk.", "...kkyyyyyyk", ".kkyyyoyyyyk", "kyyyyyyyyyyk", "kkkkkkkkkkkk", "kyyoyyyyyoyk", "kyyyyyoyyyyk", "kkkkkkkkkkkk"], { k: "#a8602a", y: "#ffc83c", o: "#e0902c" }),
};
const MUG = new Sprite(["...wwwwwww....", "..wwwlwwwww...", ".wwlwwwwlwww..", ".wwwwwwwwwwwkk", ".kwwwkwwwwkk.k", ".kyyykyyykyk.k", ".kylykylykyk.k", ".kylykylykyk.k", ".kylykylykykk.", ".kylykylykyk..", ".kyyykyyykyk..", ".kkkkkkkkkkk..", "..kkkkkkkkk..."], { w: "#fffdf0", l: "#e4dcc8", k: "#8a6a3c", y: "#f0a030" });
const TOAST = new Sprite(["..kkkkkkk..", ".kbbbbbbbk.", "kbllllllbbk", "kblllllllbk", "kbbllllllbk", ".kblllllbk.", ".kbllllbbk.", ".kblllllbk.", ".kblllllbk.", ".kbbbbbbbk.", "..kkkkkkk.."], { k: "#7a4018", b: "#c8803c", l: "#f4d498" });
/** Rund aus einer Formel, damit sie sich beim Drehen nicht verzieht. */
const PIZZA = new Sprite(
  Array.from({ length: PIZZA_R * 2 }, (_, y) => Array.from({ length: PIZZA_R * 2 }, (_, x) => {
    const [dx, dy] = [x + 0.5 - PIZZA_R, y + 0.5 - PIZZA_R];
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) + Math.PI;
    if (d > PIZZA_R) return ".";
    if (d > PIZZA_R - 2) return "k";
    if (d > PIZZA_R - 6) return "b";
    // Schnitte, Salami und Basilikum
    if (Math.abs(Math.sin(a * 4)) * d < 0.9) return "s";
    const slice = ((a + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8;
    const inner = Math.hypot(d * Math.cos(slice) - 22, d * Math.sin(slice));
    if (Math.floor(a / (Math.PI / 4) + 0.5) % 2 ? inner < 5 : false) return inner < 3.6 ? "r" : "d";
    if ((x * 7 + y * 13) % 53 < 2) return "g";
    return (x * 5 + y * 3) % 11 < 3 ? "o" : "c";
  }).join("")),
  { k: "#8a4a1c", b: "#d8944c", s: "#c4682c", r: "#c4301c", d: "#8f1a0d", g: "#4a8a3a", c: "#ffd25a", o: "#f4b840" },
);
const CHEF = TEAM.map((c) => new Sprite(["....wwww....", "...wwwwww...", "...wwwwww...", "....wwww....", "....ffff....", "....fkfk....", "....ffff....", "....fmmf....", "...tttttt...", "..tttttttt..", "..ftttttt...", "...wwwwww...", "...pppppp...", "...pp..pp...", "...bb..bb..."], { w: "#fffdf0", f: "#f0b98a", k: "#2a1420", m: "#d4301c", t: c, p: "#3b3450", b: "#2a1420" }));

/** large und butter: Restzeiten; plate rettet einmal am eigenen Rand; cheese hält das nächste Ei fest. */
interface Pan { x: number; y: number; swing: number; fired: boolean; large: number; vx: number; vy: number; butter: number; plate: boolean; cheese: boolean }
/** held: so lange klebt es noch am Käse des Besitzers; pot: Pause, bis es wieder in einen Topf fallen kann. */
export interface Egg { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; pepper: number; hits: number; held?: number; pot?: number }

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
  private table = 0;
  private unseen = TABLES.map((_, i) => i).slice(1);
  /** Höhen der Toastscheiben, die noch stehen. */
  toasts: number[] = [];
  private cloth = new Backdrop();
  private stains: { x: number; y: number; life: number }[] = [];
  private fx = new Particles();
  private brain = [0, 1].map(() => ({ egg: null as Egg | null, hits: -1, miss: 0, slap: false }));

  constructor(private o: GameOptions) {
    this.server = o.random() < 0.5 ? 0 : 1;
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${TABLES[this.table]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  private pan(i: PlayerIndex): Pan {
    return { x: i ? W - 28 : 28, y: H / 2, swing: 0, fired: true, large: 0, vx: 0, vy: 0, butter: 0, plate: false, cheese: false };
  }

  private slick(p: Pan): boolean {
    return p.butter > 0 || !!TABLES[this.table]!.ice;
  }

  /** Höhe des Nudelholzes. */
  private pinY(): number {
    return (TOP + BOTTOM) / 2 + Math.sin(this.tick / 55) * 72;
  }

  private setTable(i: number): void {
    this.table = i;
    this.toasts = TABLES[i]!.toast ? Array.from({ length: 8 }, (_, k) => TOP + 18 + k * 26) : [];
    this.stains = [];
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
    else {
      this.wait = 60;
      if ((this.score[0] + this.score[1]) % TABLE_POINTS) return;
      // Umdecken: jeder Tisch kommt einmal, ehe sich einer wiederholt.
      if (!this.unseen.length) this.unseen = TABLES.map((_, i) => i).filter((i) => i !== this.table);
      this.setTable(this.unseen.splice(Math.floor(this.o.random() * this.unseen.length), 1)[0]!);
      this.wait = 90;
      this.o.sound("level");
    }
  }

  private serve(): void {
    const dir = this.server ? -1 : 1;
    const angle = (this.o.random() - 0.5) * 0.9;
    // Steht in der Mitte etwas, kommt das Ei von knapp daneben.
    const { mugs, pin, toast, pots } = TABLES[this.table]!;
    const x = W / 2 + (mugs || pin || toast || pots ? dir * 22 : 0);
    this.eggs = [{ x, y: H / 2 + (this.o.random() - 0.5) * 80, vx: Math.cos(angle) * START * dir, vy: Math.sin(angle) * START, owner: this.server, pepper: 0, hits: 0 }];
    this.o.sound("plop");
  }

  private move(p: Pan, i: PlayerIndex, input: PlayerInput): void {
    const len = Math.max(1, Math.hypot(input.x, input.y));
    const near = i ? W - NEAR : NEAR;
    const far = i ? W - FAR : FAR;
    const follow = this.slick(p) ? SLICK : 1;
    p.vx += ((input.x / len) * SPEED - p.vx) * follow;
    p.vy += ((input.y / len) * SPEED - p.vy) * follow;
    p.x = clamp(p.x + p.vx, Math.min(near, far), Math.max(near, far));
    p.y = clamp(p.y + p.vy, TOP + 8, BOTTOM - 8);
    if (follow < 1 && Math.abs(p.vy) > 1.5 && this.tick % 5 === 0) this.fx.puff(p.x, p.y - Math.sign(p.vy) * this.half(p), p.butter > 0 ? "#ffd23c" : "#ffffff", 2, 0, 0, 12);
    if (p.large > 0) p.large--;
    if (p.butter > 0) p.butter--;
    if (p.swing > 0) p.swing--;
    if (input.fire && !p.fired && p.swing === 0) {
      p.swing = SWING + SWING_REST;
      this.o.sound("throw");
    }
    p.fired = input.fire;
  }

  /** false = vom Tisch gefallen. */
  private fly(e: Egg): boolean {
    if (e.held) {
      const p = this.pans[e.owner];
      e.x = p.x + (e.owner ? -8 : 8);
      e.y = p.y;
      // Losgeschossen wird mit Feuer; die Bewegung der Pfanne gibt die Richtung.
      if (--e.held > 0 && (e.held > STICKY - SWING || p.swing <= SWING_REST)) return true;
      e.held = 0;
      this.strike(e, e.owner, (clamp(p.vy / SPEED, -1, 1) * Math.PI) / 4, 1.5);
    }
    if (e.pot) e.pot--;
    if (Math.hypot(e.vx, e.vy) > 3.6) this.fx.puff(e.x, e.y, "#ffb52e", 3, 0, 0, 10);
    if (e.pepper > 0 && --e.pepper % 24 === 0) e.vy = -e.vy + (this.o.random() - 0.5);
    // Kleine Schritte, damit auch ein schnelles Ei nicht durch die Pfanne fliegt.
    const steps = Math.ceil(Math.hypot(e.vx, e.vy) / 2);
    for (let n = 0; n < steps && !e.held; n++) {
      const pace = this.inHoney(e) ? 0.45 : 1;
      e.x += (e.vx / steps) * pace;
      e.y += (e.vy / steps) * pace;
      this.obstacles(e, steps);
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
    const side: PlayerIndex = e.x < W / 2 ? 0 : 1;
    const saved = this.pans[side];
    if (saved.plate && !e.held && (side ? e.x > W - 7 && e.vx > 0 : e.x < 7 && e.vx < 0)) {
      saved.plate = false;
      e.vx *= -0.85;
      e.owner = side;
      this.fx.burst(e.x, e.y, ["#ffffff", "#2350b8", "#d9d2c2"], 28, 2.6, 0.06);
      this.o.sound("shatter");
    }
    if (e.x > -8 && e.x < W + 8) return true;
    const winner = e.x < 0 ? 1 : 0;
    this.score[winner]++;
    // Wer den Punkt verliert, bekommt das nächste Ei als Erster zugespielt.
    this.server = winner;
    this.stains.push({ x: clamp(e.x, 12, W - 12), y: e.y, life: 400 });
    this.fx.burst(clamp(e.x, 8, W - 8), e.y, ["#ffffff", "#ffb52e", "#fff3d8"], 30, 2.6);
    this.fx.points(winner ? W - 40 : 40, e.y, 1, "#ffffff");
    this.o.sound("splat");
    return false;
  }

  private inHoney(e: Egg): boolean {
    return !!TABLES[this.table]!.honey?.some((y) => Math.hypot(e.x - W / 2, (e.y - y) * 1.2) < 26);
  }

  /** Nach einem Abprall nie fast senkrecht weiterfliegen. */
  private unstick(e: Egg): void {
    if (Math.abs(e.vx) >= DRIFT) return;
    const speed = Math.max(START, Math.hypot(e.vx, e.vy));
    e.vx = (Math.sign(e.vx) || 1) * DRIFT;
    e.vy = (Math.sign(e.vy) || 1) * Math.sqrt(speed * speed - DRIFT * DRIFT);
  }

  private obstacles(e: Egg, steps: number): void {
    const table = TABLES[this.table]!;
    for (const y of table.mugs ?? []) {
      const [dx, dy] = [e.x - W / 2, e.y - y];
      const d = Math.hypot(dx, dy) || 1;
      const into = (e.vx * dx + e.vy * dy) / d;
      if (d > 14 || into >= 0) continue;
      e.vx -= (2 * into * dx) / d;
      e.vy -= (2 * into * dy) / d;
      this.unstick(e);
      this.fx.burst(e.x, e.y, ["#fffdf0", "#f0a030"], 9, 1.4, 0.05);
      this.o.sound("clink");
    }
    const inward = (W / 2 - e.x) * e.vx > 0;
    if (table.pin && inward && Math.abs(e.x - W / 2) < 10 && Math.abs(e.y - this.pinY()) < PIN_H + 4) {
      e.vx *= -1;
      this.fx.burst(e.x, e.y, ["#ffffff", "#f4e2c0"], 9, 1.4);
      this.o.sound("bounce");
    }
    const toast = inward && Math.abs(e.x - W / 2) < 10 ? this.toasts.find((y) => Math.abs(e.y - y) < 14) : undefined;
    if (toast !== undefined) {
      this.toasts = this.toasts.filter((y) => y !== toast);
      e.vx *= -1;
      this.fx.burst(W / 2, toast, ["#c8803c", "#f4d498", "#7a4018"], 24, 2, 0.07);
      this.o.sound("crunch");
    }
    if (table.pizza && Math.hypot(e.x - W / 2, e.y - (TOP + BOTTOM) / 2) < PIZZA_R) {
      // Die Pizza dreht sich und nimmt das Ei mit.
      const a = Math.atan2(e.vy, e.vx) + (0.012 * Math.hypot(e.vx, e.vy)) / steps;
      const speed = Math.hypot(e.vx, e.vy);
      e.vx = Math.cos(a) * speed;
      e.vy = Math.sin(a) * speed;
      this.unstick(e);
    }
    if (table.pots && !e.pot) {
      const k = table.pots.findIndex((y) => Math.hypot(e.x - W / 2, e.y - y) < POT_R);
      if (k < 0) return;
      this.fx.burst(e.x, e.y, ["#8cf07a", "#c8ffb0"], 14, 1.6, -0.03);
      e.x = W / 2;
      e.y = table.pots[1 - k]!;
      e.pot = 40;
      this.fx.burst(e.x, e.y, ["#8cf07a", "#c8ffb0"], 14, 1.6, -0.03);
      this.o.sound("water");
    }
  }

  private hit(e: Egg, p: Pan, i: PlayerIndex): void {
    if (p.cheese) {
      p.cheese = false;
      Object.assign(e, { held: STICKY, owner: i, pepper: 0 });
      e.hits++;
      this.o.sound("splat");
      return;
    }
    // Je weiter außen es trifft, desto schräger fliegt es weg.
    const angle = clamp((e.y - p.y) / this.half(p), -1, 1) * 0.95;
    this.strike(e, i, angle, p.swing > SWING_REST ? 1.28 : 1.03);
  }

  private strike(e: Egg, i: PlayerIndex, angle: number, boost: number): void {
    const slap = boost > 1.1;
    const speed = clamp(Math.hypot(e.vx, e.vy) * boost, START, FASTEST);
    e.vx = Math.cos(angle) * speed * (i ? -1 : 1);
    e.vy = Math.sin(angle) * speed;
    e.owner = i;
    e.pepper = 0;
    e.hits++;
    // Lange Ballwechsel zählen mit.
    if (e.hits % 5 === 0) this.fx.points(e.x, e.y - 12, e.hits);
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
    const egg = this.eggs.find((e) => !e.held && Math.abs(e.x - x.x) < 13 && Math.abs(e.y - x.y) < 13);
    if (egg) this.take(x.kind, egg);
  }

  take(kind: Extra, egg: Egg): void {
    if (kind === "gross") this.pans[egg.owner].large = EXTRA_TIME;
    else if (kind === "pfeffer") egg.pepper = 150;
    else if (kind === "teller") this.pans[egg.owner].plate = true;
    else if (kind === "butter") this.pans[1 - egg.owner]!.butter = EXTRA_TIME;
    else if (kind === "kaese") this.pans[egg.owner].cheese = true;
    else this.eggs.push({ ...egg, vy: -egg.vy + 0.6, vx: egg.vx * 0.85 });
    this.fx.burst(egg.x, egg.y, ["#ffe27a", "#ffffff"], 14, 1.6);
    this.o.sound("power");
    this.extra = null;
    this.extraIn = 420 + this.o.random() * 300;
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.pans[player];
    const mind = this.brain[player]!;
    const level = BOTS[this.o.skill];
    const home = player ? W - 28 : 28;
    // Klebt das Ei am Käse, zieht er kurz weg vom Gegner und schießt dann schräg.
    const stuck = this.eggs.find((e) => e.held && e.owner === player);
    if (stuck) return { x: 0, y: this.pans[1 - player]!.y > H / 2 ? -level.speed : level.speed, fire: stuck.held! < STICKY - 30, analog: true };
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
    // Auf Eis und Butter bremst er rechtzeitig.
    if (this.slick(me)) goal -= me.vy * 7;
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

  /** Tischplatte samt Klecksen; bleibt gleich, bis umgedeckt wird. */
  private paintTable(g: CanvasRenderingContext2D): void {
    const { colors: [a, b, rim, light], pattern, honey, ice, pin, pots } = TABLES[this.table]!;
    rect(g, a, 0, 0, W, H);
    const shade = (color: string, alpha: number, x: number, y: number, w: number, h: number) => {
      g.globalAlpha = alpha;
      rect(g, color, x, y, w, h);
      g.globalAlpha = 1;
    };
    if (pattern === "karo") for (let y = 0; y < H; y += 20) for (let x = 0; x < W; x += 20) {
      if (((x + y) / 20) % 2) rect(g, b, x, y, 20, 20);
      // Gewebe
      for (let k = 2; k < 20; k += 6) shade("#ffffff", 0.1, x, y + k, 20, 1);
    }
    if (pattern === "bretter") for (let y = 0; y < H; y += 24) {
      rect(g, y % 48 ? a : b, 0, y, W, 24);
      shade("#1b0a16", 0.35, 0, y, W, 1);
      shade("#ffffff", 0.12, 0, y + 1, W, 1);
      for (let i = 0; i < 9; i++) shade("#1b0a16", 0.14, (i * 47 + y * 3) % W, y + 5 + ((i * 7) % 15), 26, 1);
      shade("#1b0a16", 0.35, (y * 7 + 60) % W, y, 1, 24);
    }
    if (pattern === "streifen") for (let x = 0; x < W; x += 16) rect(g, (x / 16) % 2 ? a : b, x, 0, 16, H);
    if (pattern === "fliesen") for (let y = 0; y < H; y += 24) for (let x = 0; x < W; x += 24) {
      if ((x * 5 + y * 3) % 7 < 3) rect(g, b, x, y, 24, 24);
      shade("#1b0a16", 0.22, x, y, 24, 1);
      shade("#1b0a16", 0.22, x, y, 1, 24);
      shade("#ffffff", ice ? 0.35 : 0.08, x + 3, y + 3, 6, 1);
      shade("#ffffff", ice ? 0.35 : 0.08, x + 3, y + 4, 1, 4);
    }
    if (ice) for (let i = 0; i < 14; i++) for (let k = 0; k < 12; k++) shade("#ffffff", 0.3, ((i * 73) % W) + k * 2, ((i * 47) % H) + 12 - k, 2, 1);
    if (pin) for (let i = 0; i < 260; i++) shade("#ffffff", 0.5, W / 2 + (((i * 61) % 97) - 48) * (1 + (i % 3) * 0.5), (i * 37) % H, 1 + (i % 3), 1 + (i % 2));
    shade("#fffdf0", 0.85, W / 2 - 1, TOP, 3, BOTTOM - TOP);
    const blob = (color: string, y: number, rx: number, ry: number) => {
      for (let dy = -ry; dy < ry; dy++) {
        const half = Math.sqrt(1 - ((dy + 0.5) / ry) ** 2) * rx;
        rect(g, color, W / 2 - half, y + dy, half * 2, 1);
      }
    };
    for (const y of honey ?? []) {
      blob("#a8601c", y + 1, 28, 23);
      blob("#e89a24", y, 26, 21);
      blob("#f8b83c", y - 2, 21, 16);
      rect(g, "#ffe9a0", W / 2 - 13, y - 11, 9, 2);
      rect(g, "#ffe9a0", W / 2 - 16, y - 8, 3, 4);
    }
    for (const y of pots ?? []) {
      blob("#1b1228", y + 3, 18, 17);
      blob("#3b3450", y, 17, 16);
      blob("#6e6488", y - 1, 15, 14);
      blob("#2f7a3c", y, 12, 11);
      blob("#58c04c", y - 1, 10, 8);
      for (const side of [-1, 1]) rect(g, "#3b3450", W / 2 + side * 19 - 3, y - 2, 6, 5);
    }
    // Leisten mit Besteck
    for (const [y, h] of [[0, TOP], [BOTTOM, H - BOTTOM]] as const) {
      rect(g, rim, 0, y, W, h);
      rect(g, light, 0, y ? y : y + h - 3, W, 3);
      for (let x = 30; x < W; x += 65) {
        const top = y ? y + 5 : 3;
        rect(g, "#c9c3d6", x, top, 16, 2);
        rect(g, "#c9c3d6", x + 14, top - 1, x % 2 ? 6 : 4, 4);
        rect(g, "#e8e4f0", x, top, 14, 1);
      }
    }
    shade("#1b0a16", 0.2, 0, TOP, W, 3);
  }

  private drawObstacles(g: CanvasRenderingContext2D): void {
    const { mugs, pin, pizza, pots } = TABLES[this.table]!;
    const middle = (TOP + BOTTOM) / 2;
    const shadow = (x: number, y: number, w: number, h: number) => {
      g.globalAlpha = 0.28;
      rect(g, "#1b0a16", x, y, w, h);
      g.globalAlpha = 1;
    };
    if (pizza) PIZZA.draw(g, W / 2, middle, { steps: Math.floor(this.tick / 7) });
    for (const y of mugs ?? []) {
      shadow(W / 2 - 9, y + 4, 20, 8);
      MUG.draw(g, W / 2 + 1, y);
    }
    for (const y of this.toasts) {
      shadow(W / 2 - 4, y - 3, 12, 11);
      TOAST.draw(g, W / 2, y);
    }
    if (pin) {
      const y = this.pinY();
      shadow(W / 2 - 3, y - PIN_H + 3, 11, PIN_H * 2 + 6);
      rect(g, "#7a4018", W / 2 - 2, y - PIN_H - 6, 4, PIN_H * 2 + 12);
      rect(g, "#a8602a", W / 2 - 5, y - PIN_H, 10, PIN_H * 2);
      rect(g, "#d8944c", W / 2 - 4, y - PIN_H + 1, 7, PIN_H * 2 - 2);
      rect(g, "#f0bc7c", W / 2 - 3, y - PIN_H + 2, 2, PIN_H * 2 - 4);
      // Die Maserung wandert, so sieht man es rollen.
      for (let k = 0; k < 5; k++) rect(g, "#a8602a", W / 2 - 4 + ((this.tick / 6 + k * 3) % 7), y - PIN_H + 6 + k * 10, 1, 5);
    }
    for (const y of pots ?? []) for (let k = 0; k < 5; k++) {
      const age = (this.tick + k * 17) % 60;
      rect(g, age < 40 ? "#a8f08c" : "#d8ffc8", W / 2 - 8 + k * 4, y + 3 - age / 5, age < 40 ? 3 : 2, age < 40 ? 3 : 2);
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    this.cloth.draw(g, this.table, (b) => this.paintTable(b));
    for (const s of this.stains) drawEgg(g, s.x, s.y, 1.3, 0);
    this.drawObstacles(g);
    if (this.extra) {
      const { x, y, kind } = this.extra;
      g.globalAlpha = 0.28;
      rect(g, "#1b0a16", x - 7, y - 6, 19, 19);
      g.globalAlpha = 1;
      rect(g, "#5a3015", x - 9, y - 9, 18, 18);
      rect(g, this.tick % 30 < 15 ? "#fff3c4" : "#ffffff", x - 8, y - 8, 16, 16);
      ICONS[kind].draw(g, x, y);
    }
    this.pans.forEach((p, i) => {
      const back = i ? 1 : -1;
      // Beim Ausholen schnellt die Pfanne vor.
      const x = p.x - back * (p.swing > SWING_REST ? 6 : 0);
      const h = this.half(p);
      if (p.plate) {
        const edge = i ? W - 5 : 0;
        for (let y = TOP + 2; y < BOTTOM - 16; y += 18) {
          rect(g, "#2350b8", edge, y, 5, 17);
          rect(g, "#ffffff", edge + 1, y + 1, 3, 15);
        }
      }
      g.globalAlpha = 0.28;
      rect(g, "#1b0a16", x - 2, p.y - h + 4, 9, h * 2);
      g.globalAlpha = 1;
      // Arm des Kochs
      rect(g, TEAM[i]!, i ? x + 16 : 0, p.y - 5, i ? W - x - 16 : x - 16, 9);
      rect(g, "#fffdf0", x + back * 17 - 2, p.y - 6, 4, 11);
      rect(g, "#2a2433", x - 3, p.y - h, 7, h * 2);
      rect(g, "#2a2433", x - 4, p.y - h + 3, 9, h * 2 - 6);
      rect(g, TEAM[i]!, x - back * 2 - 1, p.y - h + 2, 3, h * 2 - 4);
      rect(g, "#a8602a", x + back * 3 - (back < 0 ? 12 : 0), p.y - 3, 12, 5);
      rect(g, "#f0b98a", x + back * 12 - 3, p.y - 4, 6, 7);
      rect(g, "#6a647c", x - back * 4 - (back < 0 ? 0 : 1), p.y - h + 5, 1, h * 2 - 10);
      if (p.cheese) for (let y = -h + 3; y < h - 2; y += 4) rect(g, y % 3 ? "#ffc83c" : "#ffe27a", x - back * 5 - 1, p.y + y, 3, 4);
      // Butter tropft, solange sie wirkt.
      if (p.butter > 90 || p.butter % 16 > 7) for (let k = 0; k < 4; k++) rect(g, "#ffd23c", x - 3, p.y - h + 3 + (k * h) / 2, 7, 3 + ((this.tick / 9 + k * 2) % 5));
    });
    for (const e of this.eggs) {
      g.globalAlpha = 0.3;
      rect(g, "#1b0a16", e.x - 5, e.y + 4, 13, 5);
      g.globalAlpha = 1;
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
  for (const [color, drop] of [["#d9d2c2", s], ["#ffffff", 0]] as const) {
    disc(g, color, x, y + drop, 6 * s);
    for (let k = 0; k < 5; k++) disc(g, color, x + Math.cos(k * 1.26 + 0.4) * (3.6 * s + d * 0.5), y + drop + Math.sin(k * 1.26 + 0.4) * (3.6 * s - d * 0.5), (2.9 + (k % 3) * 0.5) * s);
  }
  disc(g, "#e88a10", x, y + 0.4 * s, 3.4 * s);
  disc(g, "#ffae2c", x, y, 3.2 * s);
  disc(g, "#fff0a8", x - 1.1 * s, y - 1.2 * s, 0.9 * s);
}
