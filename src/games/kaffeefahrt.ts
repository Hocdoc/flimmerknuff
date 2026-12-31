import { t } from "../i18n";
import { clamp, H, IDLE, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput, type Skill } from "../game";
import { big, hop, sky, smoke } from "../finale";
import { Backdrop, Particles, rect, Sprite, TEAM } from "../gfx";

/** Der Bus rollt immer: ohne Steuern mit CRUISE, gebremst mit SLOW, mit Gas FAST. */
const SLOW = 0.95;
export const CRUISE = 1.7;
export const FAST = 2.5;
const TURBO = 0.7;
const JUMP = 3;
/** Schwerkraft beim Steigen mit gehaltenem Knopf und sonst. */
const G_HOLD = 0.11;
const G = 0.17;
/** Losgelassen steigt der Bus höchstens noch so schnell. */
const CUT = 1.6;
const TRAMPOLINE = 4.6;
/** Aufgespannte Schirme bremsen auf dieses Falltempo, so viele Schritte je Sprung. */
const FLOAT = 1.5;
const UMBRELLA = 45;
/** Räder: So weit vor und hinter der Mitte trägt der Boden noch. */
export const WHEEL = 12;
const LEDGE = 9;
export const SEATS = 8;
/** Bis zu diesem Aufprall gilt die Landung als sanft. */
const GENTLE = 2.2;
/** Je Schwierigkeit: wie weit Schluchten die Sprungweite ausreizen, ab welchem Aufprall jemand hinausfliegt, Verschnaufstrecke, Busse. */
const LEVELS = [
  { tight: 0.56, hard: 5.3, rest: 130, buses: 4 },
  { tight: 0.7, hard: 4.8, rest: 90, buses: 3 },
  { tight: 0.82, hard: 4.4, rest: 60, buses: 3 },
] as const;
const EXTRA_BUS = 8000;
const TREE_FALL = 45;
const LOOP_R = 34;
const LOOP_SHIFT = 30;
/** Ab diesem Tempo geht der Looping gut aus. */
const LOOP_SPEED = 1.95;
const GOAL_WAIT = 190;

/** Extras: Decke hält alle fest, Kaffee macht Tempo und stark, Raketenstuhl springt in der Luft noch einmal, Blech fängt einen Rempler oder Absturz ab, Autogramme verdoppeln Punkte. */
export const EXTRAS = ["decke", "kaffee", "rakete", "blech", "autogramm"] as const;
export type Extra = (typeof EXTRAS)[number];
const LASTS: Record<Extra, number> = { decke: 720, kaffee: 330, rakete: 840, blech: 1, autogramm: 720 };

type Low = "kuh" | "gans" | "kamel" | "pinguin" | "clown" | "mondkuh" | "kiste" | "kegel" | "schornstein" | "kaktus" | "wrack" | "schneemann" | "stein" | "heu" | "karren";
type Over = "leine" | "last" | "laube" | "schild" | "girlande" | "zapfen" | "netz";
type Roll = "fass" | "steppe" | "schneeball" | "reifen";
type Drop = "baum" | "tanne" | "meteor" | "palme";
export type Kind = Low | Over | Roll | Drop | "loch" | "voegel" | "looping";
type Way = "tief" | "hoch" | "luft" | "loch" | "looping";
/** Etwas auf der Strecke. way: tief heißt drüberspringen, hoch heißt ducken, luft heißt unten bleiben. */
export interface Thing { kind: Kind; way: Way; x: number; y: number; w: number; h: number; vx: number; honk: boolean; /** Umfallendes: 0 steht noch, danach zählt es hoch. */ fall: number | null; gone: number; on: boolean }
type PlatKind = "weg" | "kran" | "faehre" | "platte" | "trampolin" | "rampe";
/** Stück Fahrbahn von x0 bis x1; bob schaukelt, sink gibt unter Last nach. */
export interface Plat { x0: number; x1: number; y0: number; y1: number; kind: PlatKind; bob: number; phase: number; sink: number }
type Sign = "hupe" | "ducken" | "schirm" | "gas" | "sprung";
export interface Route { plats: Plat[]; things: Thing[]; cakes: { x: number; y: number; gone: boolean }[]; items: { x: number; y: number; kind: Extra; gone: boolean }[]; signs: { x: number; y: number; kind: Sign }[]; stops: { x: number; y: number; left: [number, number] }[]; goal: number; dealer: number; grav: number; grip: number }

type Section = "tier" | "hindernis" | "doppel" | "loecher" | "schlucht" | "daecher" | "absturz" | "huegel" | "rampe" | "ducken" | "kran" | "faehren" | "platten" | "umfaller" | "roller" | "voegel" | "looping" | "trampolin";
type Look = "gras" | "dach" | "beton" | "erde" | "sand" | "bruecke" | "holz" | "schnee" | "kai" | "mond";
interface Stage {
  name: string;
  look: Look;
  /** Der erste Abschnitt kommt zuerst, alle anderen mindestens einmal. */
  sections: readonly Section[];
  animal: Low; blocks: readonly Low[]; over: Over; roll: Roll; drop: Drop;
  grav?: number; grip?: number;
  dealer?: boolean;
  sky: readonly string[];
  /** Ferne, Nähe, dann Fahrbahn: Kante, Fläche, Schatten. */
  far: string; near: string; road: readonly [string, string, string];
  /** Was unten in den Lücken ist. */
  deep: readonly [string, string];
  water?: boolean;
}
export const STAGES: readonly Stage[] = [
  { name: t("Almstraße", "Alpine Road"), look: "gras", sections: ["tier", "huegel", "schlucht", "loecher", "hindernis", "tier", "absturz"], animal: "kuh", blocks: ["heu", "karren"], over: "laube", roll: "fass", drop: "tanne", sky: ["#5aa8dc", "#78bce4", "#98d0ea", "#bce2ee", "#def0e8", "#f6f4d4"], far: "#8fb4cc", near: "#6aa860", road: ["#a4d860", "#8a7a68", "#5e8a3c"], deep: ["#4a7a80", "#3a6470"] },
  { name: t("Altstadtdächer", "Old Town Roofs"), look: "dach", sections: ["daecher", "ducken", "voegel", "hindernis", "daecher", "absturz", "tier"], animal: "gans", blocks: ["schornstein"], over: "leine", roll: "fass", drop: "baum", sky: ["#6a4a8a", "#9a5a8c", "#cc7084", "#ec9074", "#fcb870", "#ffe09a"], far: "#a86a8c", near: "#7a4a74", road: ["#f09060", "#c4502e", "#8a3424"], deep: ["#4a2c54", "#38203f"] },
  { name: t("Baustelle", "Building Site"), look: "beton", sections: ["hindernis", "kran", "ducken", "schlucht", "loecher", "roller", "kran"], animal: "gans", blocks: ["kegel", "kiste"], over: "last", roll: "fass", drop: "baum", sky: ["#7ab0c4", "#94c2cc", "#b0d2d0", "#cce0cc", "#e8e8c0", "#fcecb0"], far: "#9ab4b0", near: "#c09a5c", road: ["#d8d4c4", "#a8a294", "#77705f"], deep: ["#7a5c3c", "#604628"] },
  { name: t("Weinberg", "Vineyard"), look: "erde", sections: ["huegel", "roller", "umfaller", "ducken", "schlucht", "roller", "absturz", "hindernis"], animal: "gans", blocks: ["karren", "kiste"], over: "laube", roll: "fass", drop: "baum", sky: ["#e08a5c", "#eca06a", "#f4b67c", "#facc92", "#fde0aa", "#fff0c8"], far: "#b8886c", near: "#8a8a3c", road: ["#c8a03c", "#9a6440", "#6a4028"], deep: ["#6a4a50", "#523840"] },
  { name: t("Wüste", "Desert"), look: "sand", sections: ["roller", "tier", "platten", "huegel", "umfaller", "schlucht", "hindernis"], animal: "kamel", blocks: ["kaktus", "stein"], over: "schild", roll: "steppe", drop: "palme", dealer: true, sky: ["#3aa0c0", "#64b8c8", "#98ccc4", "#d0dcb0", "#f8dc94", "#ffc870"], far: "#dca868", near: "#c8884c", road: ["#ffe098", "#e8b45c", "#b8803c"], deep: ["#a0643c", "#7c4a2c"] },
  { name: t("Trümmerbrücke", "Broken Bridge"), look: "bruecke", sections: ["platten", "hindernis", "rampe", "ducken", "absturz", "roller", "doppel", "loecher"], animal: "gans", blocks: ["wrack", "kegel"], over: "schild", roll: "reifen", drop: "baum", dealer: true, sky: ["#4a5470", "#5e6884", "#768098", "#949cac", "#b6b8bc", "#d8d4c8"], far: "#7c8496", near: "#5c6472", road: ["#f4f0e0", "#686874", "#484854"], deep: ["#3c5a6c", "#4c7080"], water: true },
  { name: t("Vergnügungspark", "Fun Fair"), look: "holz", sections: ["looping", "trampolin", "tier", "rampe", "ducken", "trampolin", "looping"], animal: "clown", blocks: ["kiste", "karren"], over: "girlande", roll: "reifen", drop: "baum", sky: ["#241a54", "#382468", "#54307c", "#783e8c", "#a45094", "#d47094"], far: "#4c2c74", near: "#6c3a84", road: ["#ffd880", "#c47c48", "#8a4c34"], deep: ["#2c1c4c", "#20143c"] },
  { name: t("Winterpass", "Winter Pass"), look: "schnee", sections: ["huegel", "tier", "umfaller", "schlucht", "roller", "ducken", "absturz", "hindernis"], animal: "pinguin", blocks: ["schneemann", "stein"], over: "zapfen", roll: "schneeball", drop: "tanne", grip: 0.3, sky: ["#5474a4", "#6c8cb8", "#8ca8cc", "#acc4dc", "#ccdcec", "#e8f0f4"], far: "#a8c0dc", near: "#7894b8", road: ["#ffffff", "#b4d8f0", "#7ca4c8"], deep: ["#40608c", "#34507a"] },
  { name: t("Hafen", "Harbour"), look: "kai", sections: ["faehren", "hindernis", "voegel", "ducken", "faehren", "kran", "doppel"], animal: "gans", blocks: ["kiste", "karren"], over: "netz", roll: "fass", drop: "baum", dealer: true, sky: ["#f0785c", "#f8946c", "#fcb080", "#fcc89c", "#f8dcbc", "#e8e4d4"], far: "#c88c8c", near: "#94606c", road: ["#e8d0a8", "#a08470", "#6c5450"], deep: ["#2c6c84", "#48909c"], water: true },
  { name: t("Mond", "Moon"), look: "mond", sections: ["schlucht", "tier", "umfaller", "huegel", "platten", "hindernis", "daecher", "absturz"], animal: "mondkuh", blocks: ["stein"], over: "schild", roll: "steppe", drop: "meteor", grav: 0.55, dealer: true, sky: ["#0c0c24", "#12122e", "#1a1a3a", "#222246", "#2c2c54", "#383862"], far: "#4c4c74", near: "#68688c", road: ["#e4e4ec", "#a8a8bc", "#74748c"], deep: ["#18182c", "#101020"] },
];

/** Nach drei Fahrten bis zum Mond geht es heim. */
const LAST = STAGES.length * 3 - 1;

/** Alles, was die Fahrphysik braucht; der Computer rechnet damit voraus. */
export interface Motion { x: number; y: number; vx: number; vy: number; air: boolean; airTime: number; slope: number; hold: boolean; fired: boolean; early: number; low: number; duck: boolean; umbrella: number; open: boolean; rocket: boolean; rockets: boolean; turbo: boolean; /** Aufprall in diesem Schritt, sonst 0. */ impact: number }
export const still = (x: number, y: number): Motion => ({ x, y, vx: CRUISE, vy: 0, air: false, airTime: 0, slope: 0, hold: false, fired: false, early: 0, low: 0, duck: false, umbrella: UMBRELLA, open: false, rocket: false, rockets: false, turbo: false, impact: 0 });

export function platAt(plats: readonly Plat[], x: number): Plat | null {
  let lo = 0;
  let hi = plats.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (plats[mid]!.x0 <= x) lo = mid;
    else hi = mid - 1;
  }
  const p = plats[lo];
  return p && x >= p.x0 && x <= p.x1 ? p : null;
}
/** Höhe der Fahrbahn: Hügel sind weich geschwungen, Rampen gerade. */
function surface(p: Plat, x: number, time: number): number {
  const u = (x - p.x0) / (p.x1 - p.x0);
  const f = p.kind === "rampe" ? u : (1 - Math.cos(Math.PI * u)) / 2;
  return p.y0 + (p.y1 - p.y0) * f + p.sink + (p.bob ? p.bob * Math.sin(time * 0.025 + p.phase) : 0);
}
export function groundAt(plats: readonly Plat[], x: number, time: number): number {
  const p = platAt(plats, x);
  return p ? surface(p, x, time) : Infinity;
}
/** Was den Bus trägt: die Mitte, an Kanten das höchste Rad. */
function support(plats: readonly Plat[], x: number, time: number): number {
  const mid = groundAt(plats, x, time);
  return mid < Infinity ? mid : Math.min(groundAt(plats, x + WHEEL, time), groundAt(plats, x - WHEEL, time));
}

/** Ein Schritt Fahrphysik. */
export function advance(m: Motion, input: PlayerInput, route: Pick<Route, "plats" | "grav" | "grip">, time: number): void {
  const { plats, grav, grip } = route;
  m.impact = 0;
  const cruise = CRUISE + (m.turbo ? TURBO : 0);
  const target = input.x > 0.2 ? cruise + input.x * (FAST - CRUISE) : input.x < -0.2 ? cruise + input.x * (CRUISE - SLOW) : cruise;
  const rate = m.air ? 0.022 : 0.05 * grip;
  m.vx += clamp(target - m.vx, -rate * 1.4, rate);
  const press = input.fire && !m.fired;
  m.fired = input.fire;
  m.early = press ? 7 : input.fire ? Math.max(0, m.early - 1) : 0;
  const down = input.y > 0.35;
  if (!m.air) {
    m.duck = down;
    if (m.early > 0) {
      // Aus der Hocke geht es etwas höher.
      m.vy = -JUMP - (m.low > 15 ? 0.35 : 0) + Math.min(0, m.slope) * 0.4;
      Object.assign(m, { air: true, airTime: 0, hold: true, early: 0, duck: false, open: false, umbrella: UMBRELLA, rocket: m.rockets, low: 0 });
    }
    m.low = down ? Math.min(20, m.low + 1) : Math.max(0, m.low - 2);
  } else if (press) {
    if (m.rocket) Object.assign(m, { rocket: false, vy: -JUMP * 0.95, hold: true, early: 0 });
    else m.open = m.umbrella > 0;
  }
  if (!input.fire) m.open = false;
  m.x += m.vx;
  if (!m.air) {
    const ground = support(plats, m.x, time);
    const dy = ground - m.y;
    if (dy > m.slope + G * grav + 1.5) Object.assign(m, { air: true, airTime: 0, vy: m.slope, hold: false, open: false, umbrella: UMBRELLA, rocket: m.rockets, duck: false });
    else {
      m.y = ground;
      m.slope = clamp(dy, -2.5, 2.5);
      return;
    }
  }
  m.airTime++;
  if (m.hold && !input.fire) {
    m.hold = false;
    m.vy = Math.max(m.vy, -CUT);
  }
  if (m.vy >= 0) m.hold = false;
  m.vy = Math.min(6, m.vy + (m.hold ? G_HOLD : G) * grav * (down ? 2.4 : 1));
  if (m.open && m.vy > FLOAT && m.umbrella > 0) {
    m.umbrella--;
    m.vy = Math.max(FLOAT, m.vy - 0.4);
  } else if (m.umbrella <= 0) m.open = false;
  m.y += m.vy;
  const ground = support(plats, m.x, time);
  const depth = m.y - ground;
  if (depth < 0) return;
  if (depth > Math.max(LEDGE, m.vy + 5)) {
    // Gegen die Kante gefahren: Er rutscht an der Wand hinab.
    const wall = platAt(plats, m.x + WHEEL);
    if (wall && platAt(plats, m.x) !== wall) {
      m.x = wall.x0 - WHEEL - 0.1;
      m.vx = Math.max(0.4, m.vx * 0.6);
    }
    return;
  }
  if (m.vy < -1.5) return;
  const plat = platAt(plats, m.x) ?? platAt(plats, m.x + WHEEL) ?? platAt(plats, m.x - WHEEL)!;
  m.y = ground;
  if (plat.kind === "trampolin") {
    Object.assign(m, { vy: -TRAMPOLINE, hold: false, open: false, umbrella: UMBRELLA, rocket: m.rockets, airTime: 0 });
    return;
  }
  const at = clamp(m.x, plat.x0 + 2, plat.x1 - 2);
  m.slope = ((surface(plat, at + 2, time) - surface(plat, at - 2, time)) / 4) * m.vx;
  m.impact = Math.max(0.01, m.vy - m.slope);
  Object.assign(m, { air: false, vy: 0, hold: false, open: false });
}

/** Weite eines vollen Sprungs in Reisetempo, bis der Bus dy tiefer (minus: höher) ankommt. */
export function reach(dy: number, grav: number): number {
  let y = 0;
  let vy = -JUMP;
  for (let n = 1; n < 400; n++) {
    vy += (vy < 0 ? G_HOLD : G) * grav;
    y += vy;
    if (vy > 0 && y >= dy) return n * CRUISE;
  }
  return 0;
}

const overlaps = (o: Thing, m: Motion, ahead: number): boolean => {
  if (o.gone || !o.w) return false;
  const dx = Math.abs(m.x - (o.x + (o.on ? o.vx * ahead : 0)));
  if (o.way === "loch") return !m.air && dx < o.w / 2 + 5;
  if (dx > o.w / 2 + 14) return false;
  if (o.way === "tief") return m.y > o.y - o.h + 3 && m.y - 20 < o.y;
  if (o.way === "hoch") return m.y - (m.duck ? 14 : 23) < o.y - 18 && m.y > o.y - 46;
  return m.y - 20 < o.y - 38 && m.y > o.y - 66;
};

/** Baut eine Strecke aus Abschnitten. Jede Lücke richtet sich nach der Weite eines Sprungs in Reisetempo. */
class Builder {
  x = -320;
  y = 190;
  readonly route: Route;
  private taught = new Set<Sign>();
  private tight: number;
  constructor(readonly stage: Stage, readonly skill: Skill, readonly random: () => number, trip: number) {
    this.route = { plats: [], things: [], cakes: [], items: [], signs: [], stops: [], goal: 0, dealer: Infinity, grav: stage.grav ?? 1, grip: stage.grip ?? 1 };
    this.tight = Math.min(0.88, LEVELS[skill].tight * Math.min(1, 0.84 + trip * 0.04) + Math.floor(trip / STAGES.length) * 0.05);
  }
  r(lo: number, hi: number): number {
    return Math.floor(lo + this.random() * (hi - lo + 1));
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }
  road(length: number, dy = 0, kind: PlatKind = "weg", bob = 0): void {
    const y1 = clamp(this.y + dy, 144, 204);
    // Ebene Straße geht ohne Fuge weiter.
    const last = this.route.plats.at(-1);
    if (kind === "weg" && !dy && last?.kind === kind && last.x1 === this.x && last.y0 === last.y1) {
      last.x1 += length;
      this.x += length;
      return;
    }
    this.route.plats.push({ x0: this.x, x1: this.x + length, y0: this.y, y1, kind, bob, phase: this.random() * 6, sink: 0 });
    this.x += length;
    this.y = y1;
  }
  /** Lücke zum nächsten Stück; part: Anteil am Schwersten, sway: um so viel können die Ränder gegeneinander schwanken. */
  gap(part: number, dy = 0, sway = 0): void {
    const y = clamp(this.y + dy, 144, 204);
    const width = Math.round(2 * WHEEL + reach(y - this.y - sway, this.route.grav) * this.tight * part);
    // Kuchenstücke zeigen den Bogen.
    let cy = this.y;
    let vy = -JUMP;
    for (let n = 1; n < 100; n++) {
      vy += (vy < 0 ? G_HOLD : G) * this.route.grav;
      cy += vy;
      if (vy > 0 && cy > y) break;
      if (n % 11 === 6) this.route.cakes.push({ x: this.x + n * CRUISE - 8, y: cy - 12, gone: false });
    }
    this.x += width;
    this.y = y;
  }
  sign(kind: Sign, at = this.x): void {
    if (this.taught.has(kind)) return;
    this.taught.add(kind);
    this.route.signs.push({ x: at, y: groundAt(this.route.plats, at, 0), kind });
  }
  thing(kind: Kind, way: Way, back: number, w: number, h: number, more: Partial<Thing> = {}): void {
    const x = this.x - back;
    this.route.things.push({ kind, way, x, y: groundAt(this.route.plats, x, 0), w, h, vx: 0, honk: false, fall: null, gone: 0, on: false, ...more });
  }
  item(back: number, high: boolean): void {
    const x = this.x - back;
    this.route.items.push({ x, y: groundAt(this.route.plats, x, 0) - (high ? 42 : 14), kind: this.pick(EXTRAS), gone: false });
  }
  rest(): void {
    this.road(LEVELS[this.skill].rest + this.r(0, 40));
  }
  stop(): void {
    this.road(240);
    this.route.stops.push({ x: this.x - 200, y: this.y, left: [3, 3] });
  }
  block(back: number): void {
    this.thing(this.pick(this.stage.blocks), "tief", back, 14, 13);
  }

  section(s: Section): void {
    const { stage } = this;
    switch (s) {
      case "tier":
        this.road(210);
        this.sign("hupe", this.x - 190);
        this.thing(stage.animal, "tief", 80, 18, 12, { honk: true });
        break;
      case "hindernis":
        this.road(200);
        this.block(90);
        this.sign("sprung", this.x - 170);
        break;
      case "doppel":
        this.road(400);
        this.block(280);
        this.block(90);
        break;
      case "loecher":
        this.road(370);
        this.thing("loch", "loch", 270, 18, 0);
        this.thing("loch", "loch", 90, 18, 0);
        break;
      case "schlucht":
        this.road(70);
        this.sign("sprung", this.x - 60);
        this.gap(this.r(75, 100) / 100, this.r(-12, 14));
        this.road(160);
        break;
      case "daecher":
        this.road(60);
        for (let k = this.r(3, 4); k > 0; k--) {
          this.gap(this.r(65, 95) / 100, this.y < 165 ? this.r(6, 24) : this.r(-22, 16));
          this.road(k === 1 ? 160 : this.r(96, 140) + (this.skill ? 0 : 30));
        }
        break;
      case "absturz":
        this.road(140, 146 - this.y);
        this.road(80);
        this.sign("schirm", this.x - 70);
        this.gap(0.55, 48);
        this.road(200);
        break;
      case "huegel":
        for (let k = 0; k < 2; k++) {
          const up = this.r(18, 40);
          this.road(this.r(100, 130), -up);
          this.road(this.r(30, 60));
          this.road(this.r(100, 130), up);
        }
        break;
      case "rampe":
        this.road(60);
        this.road(46, -16, "rampe");
        this.gap(1, 14);
        this.road(210);
        break;
      case "ducken":
        this.road(230);
        this.sign("ducken", this.x - 200);
        this.thing(stage.over, "hoch", 80, 24, 28);
        break;
      case "kran":
        this.road(60);
        for (let k = this.r(2, 3); k > 0; k--) {
          this.gap(0.9, 175 - this.y, 20);
          this.road(this.r(100, 124), 0, "kran", 10);
        }
        this.gap(0.9, 8, 10);
        this.road(150);
        break;
      case "faehren":
        this.road(60, 190 - this.y);
        for (let k = 3; k > 0; k--) {
          this.gap(0.95, 0, 8);
          this.road(this.r(110, 150), 0, "faehre", 4);
        }
        this.gap(0.9, -4, 4);
        this.road(150);
        break;
      case "platten":
        this.road(60);
        for (let k = 4; k > 0; k--) {
          this.gap(this.r(65, 90) / 100, this.y < 165 ? this.r(4, 16) : this.r(-14, 10), 8);
          this.road(this.r(92, 124), 0, "platte");
        }
        this.gap(0.8, 0, 8);
        this.road(150);
        break;
      case "umfaller":
        this.road(300);
        this.thing(stage.drop, "tief", 90, 20, 12, { fall: 0 });
        break;
      case "roller":
        // Weit genug vor dem Rand, damit er immer auf dieser Strecke entgegenkommt.
        this.road(420);
        this.thing(stage.roll, "tief", 60, 12, 12, { vx: -0.7 });
        break;
      case "voegel":
        this.road(300);
        this.thing("voegel", "luft", 170, 34, 0, { honk: true });
        break;
      case "looping":
        this.road(330);
        this.sign("gas", this.x - 310);
        this.thing("looping", "looping", 160, 0, 0);
        break;
      case "trampolin":
        this.road(60, 184 - this.y);
        for (let k = 2; k > 0; k--) {
          this.gap(0.75, 8);
          this.road(40, 0, "trampolin");
          this.x += 50;
          this.y -= 8;
          this.road(k === 1 ? 200 : 170);
        }
        break;
    }
  }
}

export function makeRoute(n: number, skill: Skill, random: () => number, round = 0): Route {
  const stage = STAGES[n]!;
  const b = new Builder(stage, skill, random, round * STAGES.length + n);
  b.road(680);
  const [first, ...others] = stage.sections;
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [others[i], others[j]] = [others[j]!, others[i]!];
  }
  const list = [first!, ...others];
  while (list.length < 9 + Math.min(3, round)) list.push(b.pick(stage.sections.slice(1)));
  const third = Math.ceil(list.length / 3);
  list.forEach((s, i) => {
    if (i && i % third === 0) b.stop();
    b.section(s);
    b.rest();
    if (i % 3 === 1) b.item(30, random() < 0.5);
  });
  b.road(140, 190 - b.y);
  b.road(560);
  b.route.goal = b.x - 400;
  if (stage.dealer || round) b.route.dealer = b.route.stops[0]!.x + 60;
  return b.route;
}

export interface Bus extends Motion {
  mode: "fahrt" | "looping" | "blase" | "weg" | "ziel" | "aus";
  /** Wer auf welchem Platz sitzt, null = leer. */
  seats: (number | null)[];
  time: number;
  safe: number;
  extras: Record<Extra, number>;
  honk: number;
  stop: number;
  best: number;
  loop: { x: number; y: number; a: number; ok: boolean };
  bump: number;
  /** Federung, nur fürs Auge. */
  dip: number;
  dipV: number;
  tilt: number;
}
interface Flyer { x: number; y: number; vx: number; vy: number; look: number; age: number; down: number }

const HAIR = ["#f4f0e8", "#c8c4d0", "#e8b4d8", "#f4f0e8", "#5a4a4a", "#d8d0c0", "#a8a4b4", "#f0c8a0"] as const;
const HATS = [null, "#3f8a4a", null, "#f0b030", "#7a4a2a", null, "#c43c78", null] as const;
const SCREENS = ["#ffd23c", "#ff8ab0", "#6ad0b8", "#f8f4e4"] as const;

export class Kaffeefahrt implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  readonly lives: [number, number];
  /** Etappe, zählt nach dem Mond weiter: Dann beginnt die nächste, schwerere Fahrt. */
  level = 0;
  route!: Route;
  buses: Bus[] = [];
  flyers: Flyer[] = [];
  /** Teppichhändler: gap = Abstand hinter dem Bus. */
  dealer: { gap: number; y: number; honks: number; prey: number; away: number; goods: number | null } | null = null;
  time = 0;
  cam = 0;
  private arrived = 0;
  private goalTime = 0;
  private bonus = [EXTRA_BUS, EXTRA_BUS];
  private fx = new Particles();
  private numbers = new Particles();
  private backdrop = new Backdrop();
  private layers = [new Layer(), new Layer()] as const;
  private paper: HTMLCanvasElement | null = null;

  /** Wie oft der Computer träumt, in Prozent der Zeit. */
  private drowsy = 18;
  /** Letzter Entschluss des Computers, gilt ein paar Schritte. */
  private plan = [0, 1].map(() => ({ until: 0, air: false, act: IDLE }));

  constructor(private o: GameOptions) {
    const { buses } = LEVELS[o.skill];
    this.lives = [buses, o.players === 2 ? buses : 0];
    this.level = (o.start ?? 1) - 1;
    this.start();
  }

  get reached(): number {
    return this.level + 1;
  }

  get hud(): Hud {
    const round = Math.floor(this.level / STAGES.length) + 1;
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: this.lives, middle: this.stage.name + (round > 1 ? ` ${round}` : "") };
  }
  get stage(): Stage {
    return STAGES[this.level % STAGES.length]!;
  }

  private start(): void {
    this.route = makeRoute(this.level % STAGES.length, this.o.skill, this.o.random, Math.floor(this.level / STAGES.length));
    this.flyers = [];
    this.dealer = null;
    this.arrived = this.goalTime = 0;
    this.cam = -30;
    // Wer hinten startet, wechselt von Etappe zu Etappe.
    this.buses = Array.from({ length: this.o.players }, (_, i) => {
      const ahead = this.o.players === 1 || (i + this.level) % 2 === 0;
      const old = this.buses[i];
      return { ...this.fresh(ahead ? 104 : 46, 190), mode: old?.mode === "aus" ? "aus" : "fahrt" };
    });
  }
  private fresh(x: number, y: number): Bus {
    return { ...still(x, y), mode: "fahrt", seats: Array.from({ length: SEATS }, (_, k) => k), time: 0, safe: 60, extras: { decke: 0, kaffee: 0, rakete: 0, blech: 0, autogramm: 0 }, honk: 0, stop: -1, best: x, loop: { x: 0, y: 0, a: 0, ok: true }, bump: 0, dip: 0, dipV: 0, tilt: 0 };
  }

  private add(i: number, n: number, x: number, y: number): void {
    const bus = this.buses[i]!;
    const points = n * (bus.extras.autogramm > 0 ? 2 : 1);
    this.score[i]! += points;
    if (n >= 20) this.numbers.points(x - this.cam, y, points, i ? "#a9c8ff" : "#ffe27a");
    if (this.score[i]! >= this.bonus[i]!) {
      this.bonus[i]! += EXTRA_BUS;
      this.lives[i]!++;
      this.o.sound("life");
    }
  }
  private riders(bus: Bus): number {
    return bus.seats.reduce<number>((n, s) => n + (s === null ? 0 : 1), 0);
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.numbers.update();
    if (this.result) return;
    this.time++;
    this.buses.forEach((bus, i) => this.updateBus(bus, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.buses.length === 2) this.ram(this.buses[0]!, this.buses[1]!);
    this.updateThings();
    this.updateFlyers();
    this.updateDealer();
    this.follow();
    if (this.buses.every((b) => b.mode === "aus")) {
      this.result = pointsResult(t("Endstation!", "End of the line!"), this.score, this.o.players, t(`bis ${this.hud.middle}`, `reached ${this.hud.middle}`));
    } else if (this.buses.every((b) => b.mode === "ziel" || b.mode === "aus") && ++this.goalTime > GOAL_WAIT) {
      if (this.level === LAST) {
        this.result = pointsResult(t("Alle wieder daheim!", "Everyone is home again!"), this.score, this.o.players, t("bis nach Hause", "all the way home"));
        return;
      }
      this.level++;
      this.start();
      this.o.sound("level");
    }
  }

  private updateBus(bus: Bus, i: PlayerIndex, input: PlayerInput): void {
    bus.time++;
    // Federung wippt nach.
    bus.dipV += -bus.dip * 0.12 - bus.dipV * 0.16;
    bus.dip = clamp(bus.dip + bus.dipV, -3, 5);
    if (bus.safe > 0) bus.safe--;
    if (bus.honk > 0) bus.honk--;
    if (bus.bump > 0) bus.bump--;
    switch (bus.mode) {
      case "aus":
        return;
      case "weg":
        if (bus.time > 70) this.comeBack(bus, i);
        return;
      case "blase":
        this.floatOn(bus, i);
        return;
      case "ziel": {
        bus.vx = Math.max(0, Math.min(bus.vx, (this.route.goal + 74 - bus.stop * 58 - bus.x) * 0.06));
        bus.x += bus.vx;
        bus.y = groundAt(this.route.plats, bus.x, this.time);
        bus.tilt = 0;
        // Alle aussteigen, Kaffee und Kuchen!
        if (bus.time > 40 && bus.time % 13 === 0) {
          const k = bus.seats.findIndex((s) => s !== null);
          if (k >= 0) {
            bus.seats[k] = null;
            this.add(i, 100, bus.x - 14 + (k % 4) * 9, bus.y - 30);
            this.o.sound("coin");
          }
        }
        return;
      }
      case "looping":
        this.driveLoop(bus, i);
        return;
    }
    if (input.y < -0.35 && bus.honk === 0) this.toot(bus, i);
    for (const k of EXTRAS) if (k !== "blech" && bus.extras[k] > 0) bus.extras[k]--;
    // Mitten im Sprung geht der Kaffee nicht aus.
    bus.turbo = bus.extras.kaffee > 0 || (bus.air && bus.turbo);
    bus.rockets = bus.extras.rakete > 0;
    const was = { air: bus.air, open: bus.open, vy: bus.vy, rocket: bus.rocket };
    advance(bus, input, this.route, this.time);
    if (!was.air && bus.air && bus.vy < -1.5) {
      this.o.sound("bounce");
      bus.dipV = -1.6;
      this.dust(bus, 4);
    }
    if (was.air && was.rocket && !bus.rocket && bus.air) {
      this.o.sound("throw");
      this.fx.burst(bus.x - 18, bus.y, ["#ffe27a", "#ff7a52", "#ffffff"], 14, 2);
    } else if (!was.open && bus.open) this.o.sound("flap");
    if (was.vy > 0 && bus.vy < -4) {
      this.o.sound("throw");
      bus.dipV = 2;
    }
    if (bus.impact) this.land(bus, i);
    const slope = bus.air ? clamp(bus.vy * 0.09, -0.42, 0.42) : Math.atan2(bus.slope, bus.vx);
    bus.tilt += (slope - bus.tilt) * (bus.air ? 0.12 : 0.35);
    if (bus.turbo && this.time % 2) this.fx.puff(bus.x - 24, bus.y - 5, this.time % 4 < 2 ? "#ffe27a" : "#ff7a52", 3, 0, -0.2, 14);
    else if (this.time % 9 === 0) this.fx.puff(bus.x - 25, bus.y - 4, "#8a8490", 2, 0.4, -0.3, 18);
    if (bus.x > bus.best + 10) {
      this.add(i, 1, 0, 0);
      bus.best += 10;
    }
    if (bus.y > H + 24) {
      if (bus.extras.blech > 0) this.save(bus);
      else return this.crash(bus, i);
    }
    this.meet(bus, i);
    this.collect(bus, i);
    if (this.riders(bus) === 0) return this.crash(bus, i);
    if (bus.x >= this.route.goal && !bus.air) {
      Object.assign(bus, { mode: "ziel", time: 0, stop: this.arrived++, duck: false });
      this.o.sound("whistle");
      if (this.buses.length === 2 && bus.stop === 0) this.add(i, 200, bus.x, bus.y - 44);
    }
  }

  /** Landung: sanft bringt Punkte, zu hart kostet Fahrgäste. */
  private land(bus: Bus, i: PlayerIndex): void {
    const { hard } = LEVELS[this.o.skill];
    bus.dipV = Math.min(3, bus.impact * 0.6);
    if (bus.impact > hard) {
      this.o.sound("hit");
      this.dust(bus, 12);
      this.eject(bus, bus.impact > hard + 0.8 ? 2 : 1);
    } else {
      this.o.sound("tick");
      this.dust(bus, 3);
      if (bus.impact <= GENTLE && bus.airTime > 24) {
        this.add(i, 50, bus.x, bus.y - 36);
        this.fx.burst(bus.x, bus.y - 32, ["#ff9ac0", "#ffffff"], 6, 1);
      }
    }
  }
  private dust(bus: Bus, n: number): void {
    for (let k = 0; k < n; k++) this.fx.puff(bus.x - 16 + Math.random() * 32, bus.y - 1, this.stage.road[0], 2, Math.random() - 0.5, -Math.random() * 0.8, 14);
  }

  /** Fahrgäste fliegen hinaus und schweben am Schirm vor dem Bus her; wer sie erwischt, hat sie wieder. */
  private eject(bus: Bus, n: number): void {
    if (bus.extras.decke > 0) {
      this.fx.burst(bus.x, bus.y - 24, ["#ff9a5a", "#ffe27a"], 8, 1.2);
      return;
    }
    for (let k = 0; k < n; k++) {
      const taken = bus.seats.flatMap((s, seat) => (s === null ? [] : [seat]));
      if (!taken.length) return;
      const seat = taken[Math.floor(this.o.random() * taken.length)]!;
      this.flyers.push({ x: bus.x - 12 + (seat % 4) * 9, y: bus.y - 28, vx: bus.vx * 0.8 + 0.5 + k * 0.4, vy: -2.6 - k * 0.4, look: bus.seats[seat]!, age: 0, down: 0 });
      bus.seats[seat] = null;
    }
    this.o.sound("puff");
  }

  private updateFlyers(): void {
    for (const f of this.flyers) {
      if (f.down) {
        f.down++;
        continue;
      }
      f.age++;
      f.x += f.vx;
      f.vx += (1.35 - f.vx) * 0.02;
      f.vy = f.vy < 0 ? f.vy + 0.09 : 0.32;
      f.y += f.vy;
      if (f.y >= groundAt(this.route.plats, f.x, this.time)) f.down = 1;
      const bus = f.age > 25 ? this.buses.find((b) => b.mode === "fahrt" && Math.abs(b.x - f.x) < 24 && f.y > b.y - 42 && f.y < b.y + 4 && b.seats.includes(null)) : undefined;
      if (!bus) continue;
      bus.seats[bus.seats.indexOf(null)] = f.look;
      f.down = 1e6;
      this.add(this.buses.indexOf(bus), 50, bus.x, bus.y - 40);
      this.o.sound("pick");
    }
    this.flyers = this.flyers.filter((f) => f.down < 260 && f.y < H + 20);
  }

  private crash(bus: Bus, i: PlayerIndex): void {
    this.o.sound(bus.y > H && this.stage.water ? "splash" : "boom");
    this.fx.burst(bus.x, Math.min(bus.y - 8, H - 12), bus.y > H && this.stage.water ? ["#a8ecec", "#ffffff"] : ["#ffe27a", "#ff7a52", "#5b4a50"], 30, 3, 0.06);
    // Wer noch drin saß, segelt davon.
    if (bus.y > H) bus.seats.forEach((s, k) => s !== null && this.fx.puff(bus.x - 14 + (k % 4) * 9, H - 20, SCREENS[k % 4]!, 4, (k % 4) - 1.5, -2 - k * 0.2, 50));
    this.lives[i]--;
    Object.assign(bus, { mode: this.lives[i] > 0 ? "weg" : "aus", time: 0 });
    if (this.dealer?.prey === i) this.dealer = null;
  }

  /** Das Schutzblech federt den Bus aus der Tiefe zurück. */
  private save(bus: Bus): void {
    bus.extras.blech = 0;
    bus.y = H;
    this.o.sound("clang");
    this.fx.burst(bus.x, H - 8, ["#e8e8f4", "#a8b0c8"], 16, 2.4);
    this.lift(bus);
  }
  private lift(bus: Bus): void {
    Object.assign(bus, { mode: "blase", time: 0, open: false, duck: false, air: true, tilt: 0 });
  }

  private comeBack(bus: Bus, i: PlayerIndex): void {
    const mate = this.buses[1 - i];
    const { stops } = this.route;
    const last = stops[bus.stop];
    const seats = this.fresh(0, 0).seats.map((s) => (s! < 6 ? s : null));
    const keep = { seats, stop: bus.stop, best: bus.best };
    if (mate && (mate.mode === "fahrt" || mate.mode === "looping")) {
      Object.assign(bus, this.fresh(this.cam - 20, 90), keep);
      this.lift(bus);
    } else {
      const x = last?.x ?? 104;
      Object.assign(bus, this.fresh(x, groundAt(this.route.plats, x, this.time)), keep, { safe: 110 });
      if (!this.buses.some((b) => b !== bus && b.mode !== "aus" && b.mode !== "ziel" && b.mode !== "weg")) this.cam = x - this.lead;
    }
    this.o.sound("whistle");
  }

  /** Seifenblase: trägt Abgehängte und Abgestürzte zum nächsten freien Stück Straße. */
  private floatOn(bus: Bus, i: PlayerIndex): void {
    const mate = this.buses[1 - i];
    const goal = mate && (mate.mode === "fahrt" || mate.mode === "looping") ? Math.max(bus.x, mate.x - 34) : bus.x + 1.6;
    bus.x += clamp((goal - bus.x) * 0.06, 0.4, 5);
    bus.y += (Math.min(190, groundAt(this.route.plats, bus.x, this.time)) - 48 - bus.y) * 0.06;
    if (bus.time > 45 && this.isClear(bus.x)) {
      Object.assign(bus, { mode: "fahrt", vy: 0, vx: CRUISE, air: true, airTime: 0, hold: false, umbrella: UMBRELLA, safe: 90, best: Math.max(bus.best, bus.x), fired: true });
      this.o.sound("plop");
      this.fx.burst(bus.x, bus.y - 12, ["#ffffff", "#a8ecec"], 14, 2);
    }
  }
  /** Straße ohne Lücke und Hindernis voraus? */
  isClear(x: number): boolean {
    for (let d = -20; d <= 150; d += 10) if (platAt(this.route.plats, x + d)?.kind !== "weg") return false;
    return !this.route.things.some((o) => !o.gone && o.x > x - 30 && o.x < x + 190);
  }

  private toot(bus: Bus, i: PlayerIndex): void {
    bus.honk = 45;
    this.o.sound("croak");
    this.o.sound("warn");
    for (const o of this.route.things) {
      if (!o.honk || o.gone || o.x < bus.x - 10 || o.x > bus.x + 150) continue;
      o.gone = 1;
      this.add(i, 30, o.x, o.y - 24);
      if (o.kind === "kuh" || o.kind === "mondkuh") this.o.sound("moo");
      if (o.kind === "voegel") this.o.sound("flap");
    }
    const d = this.dealer;
    if (d && !d.away && d.prey === i) {
      d.gap += 52;
      if (++d.honks >= 3) {
        d.away = 1;
        this.add(i, 200, bus.x - 60, bus.y - 40);
      }
    }
  }

  private updateThings(): void {
    const front = Math.max(...this.buses.map((b) => (b.mode === "fahrt" || b.mode === "looping" ? b.x : -1e9)));
    for (const o of this.route.things) {
      if (o.gone) {
        o.gone++;
        continue;
      }
      if (o.fall !== null) {
        if (o.fall === 0 && o.x - front < 175 && o.x > front) {
          o.fall = 1;
          this.o.sound("crunch");
        } else if (o.fall > 0 && o.fall < TREE_FALL && ++o.fall === TREE_FALL) {
          this.o.sound("tick");
          this.fx.burst(o.x, o.y - 4, [this.stage.road[0], this.stage.road[2]], 12, 1.8);
        }
      }
      if (o.vx) {
        o.on ||= o.x < front + 260;
        if (o.on) o.x += o.vx;
        o.y = groundAt(this.route.plats, o.x, this.time);
        if (o.y === Infinity) o.gone = 1e6;
      }
    }
    for (const p of this.route.plats) {
      if (p.kind !== "platte") continue;
      const load = this.buses.some((b) => b.mode === "fahrt" && !b.air && b.x > p.x0 - WHEEL && b.x < p.x1 + WHEEL);
      p.sink = clamp(p.sink + (load ? 0.11 : -0.08), 0, 7);
      if (load && this.time % 5 === 0) this.fx.puff(p.x0 + Math.random() * (p.x1 - p.x0), p.y0 + 12, this.stage.road[1], 2, 0, 1.6, 26);
    }
  }

  /** Zusammenstöße mit allem, was auf der Strecke steht. */
  private meet(bus: Bus, i: PlayerIndex): void {
    for (const o of this.route.things) {
      if (o.way === "looping" && !bus.air && bus.x >= o.x && bus.x - bus.vx < o.x) {
        Object.assign(bus, { mode: "looping", loop: { x: o.x, y: o.y, a: 0, ok: bus.vx >= LOOP_SPEED }, duck: false });
        this.o.sound("slide");
        return;
      }
      if (bus.safe > 0 || (o.fall !== null && o.fall < TREE_FALL) || !overlaps(o, bus, 0)) continue;
      if (o.way !== "loch") o.gone = 1;
      const colors = o.way === "luft" ? ["#ffffff", "#c8c4d0"] : ["#e0b070", "#8a5a34", "#fff3c4"];
      this.fx.burst(o.x, o.y - (o.way === "tief" ? 8 : o.way === "loch" ? 2 : 34), colors, 18, 2.4, 0.06);
      if (bus.turbo) {
        this.o.sound("crunch");
        this.add(i, 20, o.x, o.y - 24);
        bus.safe = o.way === "loch" ? 20 : 0;
        continue;
      }
      bus.safe = 45;
      bus.dipV = 2.4;
      if (bus.extras.blech > 0) {
        bus.extras.blech = 0;
        this.o.sound("clang");
        continue;
      }
      this.o.sound(o.honk ? (o.kind === "voegel" ? "splat" : "moo") : "crunch");
      bus.vx = Math.max(SLOW, bus.vx * 0.55);
      this.eject(bus, o.way === "tief" && this.o.skill > 0 ? 2 : 1);
    }
  }

  private collect(bus: Bus, i: PlayerIndex): void {
    const near = (p: { x: number; y: number }, r: number) => Math.abs(p.x - bus.x) < 18 + r && p.y > bus.y - 28 - r && p.y < bus.y + r;
    for (const c of this.route.cakes) {
      if (c.gone || !near(c, 3)) continue;
      c.gone = true;
      this.add(i, 10, 0, 0);
      this.fx.burst(c.x, c.y, ["#ff9ac0", "#fff8e0"], 5, 1);
      this.o.sound("tick");
    }
    for (const n of this.route.items) {
      if (n.gone || !near(n, 6)) continue;
      n.gone = true;
      bus.extras[n.kind] = LASTS[n.kind];
      this.add(i, 50, n.x, n.y - 12);
      this.fx.burst(n.x, n.y, ["#ffe27a", "#ffffff"], 14, 2);
      this.o.sound("power");
    }
    const stop = this.route.stops[bus.stop + 1];
    if (!stop || bus.x < stop.x) return;
    bus.stop++;
    // Wer langsam vorbeirollt, nimmt mehr Leute mit.
    const want = bus.vx < 1.3 ? 3 : bus.vx < 2.1 ? 2 : 1;
    for (let k = 0; k < want; k++) {
      const free = bus.seats.indexOf(null);
      if (free < 0) break;
      bus.seats[free] = [0, 1, 2, 3, 4, 5, 6, 7].find((l) => !bus.seats.includes(l))!;
      stop.left[i]--;
    }
    this.add(i, 100, stop.x, stop.y - 44);
    this.fx.burst(bus.x, bus.y - 28, ["#ffe27a", "#ffffff"], 10, 1.6);
    this.o.sound("pick");
  }

  private driveLoop(bus: Bus, i: PlayerIndex): void {
    const { loop } = bus;
    const before = loop.a;
    loop.a += Math.max(1.9, bus.vx) / LOOP_R;
    bus.x = loop.x + Math.sin(loop.a) * LOOP_R + (loop.a / (2 * Math.PI)) * LOOP_SHIFT;
    bus.y = loop.y - LOOP_R + Math.cos(loop.a) * LOOP_R;
    bus.tilt = -loop.a;
    // Zu wenig Schwung: Oben fällt jemand heraus.
    if (before < Math.PI && loop.a >= Math.PI && !loop.ok) this.eject(bus, 1);
    if (loop.a < 2 * Math.PI) return;
    Object.assign(bus, { mode: "fahrt", x: loop.x + LOOP_SHIFT, y: loop.y, tilt: 0, air: false, slope: 0 });
    if (loop.ok) {
      this.add(i, 100, bus.x, bus.y - 36);
      this.o.sound("coin");
    }
  }

  /** Rempeln: Auffahren schiebt an, ein Sprung aufs Dach lockt Fahrgäste herüber. */
  private ram(a: Bus, b: Bus): void {
    if (a.mode !== "fahrt" || b.mode !== "fahrt" || a.safe || b.safe) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) > 38 || Math.abs(dy) > 22) return;
    const [rear, front] = dx >= 0 ? [a, b] : [b, a];
    const [upper, lower] = dy >= 0 ? [a, b] : [b, a];
    let robbed: [Bus, Bus] | null = null;
    if (Math.abs(dy) > 11 && upper.vy > 0) {
      Object.assign(upper, { vy: -2.6, y: lower.y - 23, air: true, airTime: 0, open: false, umbrella: UMBRELLA });
      robbed = [lower, upper];
    } else {
      const push = (38 - Math.abs(dx)) * 0.08;
      front.x += push;
      rear.x -= push;
      const speed = rear.vx - front.vx;
      if (speed > 0) {
        front.vx = Math.min(FAST + 0.4, front.vx + speed * 0.8);
        rear.vx = Math.max(SLOW, rear.vx - speed * 0.8);
        if (speed > 0.6) robbed = [front, rear];
      }
    }
    if (!robbed || a.bump || b.bump) return;
    a.bump = b.bump = 70;
    this.o.sound("clang");
    this.fx.burst((a.x + b.x) / 2, Math.min(a.y, b.y) - 10, ["#ffe27a", "#ffffff"], 10, 2);
    const [from, to] = robbed;
    from.dipV = 2.5;
    const seat = from.seats.findLastIndex((s) => s !== null);
    const free = to.seats.indexOf(null);
    if (from.extras.decke > 0 || this.riders(from) < 2) return;
    if (free < 0) this.eject(from, 1);
    else {
      to.seats[free] = from.seats[seat]!;
      from.seats[seat] = null;
      this.add(this.buses.indexOf(to), 50, to.x, to.y - 38);
    }
  }

  private updateDealer(): void {
    const leader = this.buses.reduce<Bus | null>((l, b) => (b.mode === "fahrt" && (!l || b.x > l.x) ? b : l), null);
    const d = this.dealer;
    if (!d) {
      if (!leader || leader.x < this.route.dealer) return;
      this.route.dealer = Infinity;
      this.dealer = { gap: 190, y: leader.y - 40, honks: 0, prey: this.buses.indexOf(leader), away: 0, goods: null };
      this.o.sound("warn");
      return;
    }
    if (d.away) {
      d.gap += 0.9;
      d.y -= 0.8;
      if (++d.away > 130) this.dealer = null;
      return;
    }
    const prey = this.buses[d.prey]!;
    if (prey.mode === "ziel" || prey.mode === "aus" || prey.mode === "weg") {
      d.away = 1;
      return;
    }
    d.gap -= d.gap > 120 ? 1 : 0.38;
    d.y += (prey.y - 14 - d.y) * 0.06;
    if (d.gap > 34) return;
    // Er hat jemanden überredet: Ein Fahrgast steigt auf den Teppich um.
    const seat = prey.seats.findLastIndex((s) => s !== null);
    d.away = 1;
    if (seat < 0 || prey.extras.decke > 0) return;
    d.goods = prey.seats[seat]!;
    prey.seats[seat] = null;
    this.o.sound("coin");
  }

  private get lead(): number {
    return this.o.players === 2 ? 150 : 88;
  }
  /** Die Kamera folgt dem Vorderen; wer links hinausfällt, kommt in die Seifenblase. */
  private follow(): void {
    const active = this.buses.filter((b) => b.mode === "fahrt" || b.mode === "looping" || (b.mode === "blase" && this.buses.every((o) => o === b || (o.mode !== "fahrt" && o.mode !== "looping"))));
    if (active.length) {
      const front = active.reduce((l, b) => (b.x > l.x ? b : l));
      const target = (front.mode === "looping" ? front.loop.x + (front.loop.a / 6.28) * LOOP_SHIFT : front.x) - this.lead;
      this.cam += clamp((target - this.cam) * 0.1 + (front.mode === "fahrt" ? front.vx * 0.9 : 0), -14, 14);
      if (Math.abs(target - this.cam) < 3) this.cam = target;
    }
    this.cam = Math.min(this.cam, this.route.goal - 150);
    for (const b of this.buses) {
      if (b.mode !== "fahrt" || active.length < 2 || b.x > this.cam + 8) continue;
      if (this.riders(b) > 1) this.eject(b, 1);
      this.lift(b);
      this.o.sound("puff");
    }
  }

  state(): number[] {
    return [this.level, this.time, this.cam, ...this.score, ...this.lives, ...this.buses.flatMap((b) => [b.x, b.y, b.vx, b.vy, this.riders(b), b.time])];
  }

  /** Rechnet ein paar Handlungen voraus und nimmt die beste. */
  bot(player: PlayerIndex): PlayerInput {
    const bus = this.buses[player];
    const go = (x: number, y = 0, fire = false): PlayerInput => ({ x, y, fire, analog: true });
    if (!bus || bus.mode !== "fahrt") return IDLE;
    // Ab und zu träumt er kurz.
    const dream = Math.imul(Math.floor(this.time / 80) + player * 101 + Math.floor(this.route.goal) * 13, 2654435761) >>> 0;
    if (dream % 100 < this.drowsy && this.time % 80 < 44) return go(0, 0, bus.air && bus.fired);
    const plan = this.plan[player]!;
    if (plan.until > this.time && plan.air === bus.air) return plan.act;
    const keep = (steps: number, act: PlayerInput): PlayerInput => {
      this.plan[player] = { until: this.time + steps, air: bus.air, act };
      return act;
    };
    const things = this.route.things.filter((o) => !o.gone && o.x > bus.x - 40 && o.x < bus.x + 420);
    const goodies = [...this.route.items, ...this.route.cakes].filter((c) => !c.gone && c.x > bus.x - 20 && c.x < bus.x + 300);
    const next = this.route.stops[bus.stop + 1];
    const slowly = next && next.x - bus.x < 60 && next.x > bus.x && bus.seats.includes(null);
    const cruise = slowly ? -1 : things.some((o) => o.way === "looping") ? 1 : 0.4;
    const { hard } = LEVELS[this.o.skill];

    /** Kosten einer Handlung: wait Schritte rollen, hold Schritte Knopf halten (0 = kein Sprung). */
    const trial = (hold: number, x: number, wait = 0, duck = false, umbrella = false): { cost: number; at: number } => {
      const m: Motion = { ...bus };
      let cost = 0;
      let at = 99;
      let landed = 0;
      let hits = 0;
      // Wann die Räder zuletzt den Boden verließen
      let off = 0;
      const steps = this.route.grav < 1 ? 190 : 125;
      const flying = bus.air;
      const taken = new Set<object>();
      for (let n = 0; n < steps; n++) {
        const falling = m.air && m.vy > 0.6;
        const fire = flying && n < hold ? true : !flying && n >= wait && n < wait + hold ? true : umbrella && falling && n > 0;
        const wasAir = m.air;
        advance(m, go(n < wait ? cruise : x, duck ? 1 : 0, fire), this.route, this.time + n + 1);
        if (!wasAir && m.air) off = n;
        if (m.y > H + 6) return { cost: 1000 - n, at: Math.min(at, off) };
        for (const o of things) {
          if (hits || !overlaps(o, m, n + 1) || bus.safe > n) continue;
          if (bus.turbo) continue;
          hits = 1;
          at = Math.min(at, n);
          cost += 200;
        }
        for (const c of goodies) {
          if (taken.has(c) || Math.abs(c.x - m.x) > 18 || c.y < m.y - 28 || c.y > m.y) continue;
          taken.add(c);
          cost -= "kind" in c ? 30 : 3;
        }
        if (m.impact > hard) {
          cost += 70;
          at = Math.min(at, n);
        } else if (wasAir && !m.air && m.impact < GENTLE && m.airTime > 24) cost -= 12;
        // Nach der Landung noch ein Stück weiterschauen.
        if (wasAir && !m.air) landed = n;
        if (landed && n > landed + 14) {
          // Nur die Kante gestreift und schon wieder über der Schlucht?
          if (m.air && groundAt(this.route.plats, m.x, 0) === Infinity) cost += 500;
          break;
        }
        if (!flying && !hold && n > (m.air ? 110 : 64)) break;
      }
      return { cost, at };
    };

    if (bus.air) {
      let best = { cost: Infinity, act: go(0) };
      const consider = (cost: number, act: PlayerInput) => {
        if (cost < best.cost) best = { cost, act };
      };
      for (const x of [0.4, 1, -1]) {
        if (best.cost < 40) break;
        if (bus.hold) {
          consider(trial(30, x).cost + 2, go(x, 0, true));
          consider(trial(5, x).cost, go(x, 0, true));
        }
        if (bus.open) consider(trial(200, x).cost, go(x, 0, true));
        consider(trial(0, x).cost, go(x));
        // Loslassen und neu drücken spannt die Schirme auf.
        if (!bus.open) consider(trial(0, x, 0, false, true).cost + 1, go(x, 0, bus.vy > 0.6 && !bus.fired));
      }
      return keep(3, best.act);
    }
    const roll = trial(0, cruise);
    const dealer = this.dealer && !this.dealer.away && this.dealer.prey === player && this.dealer.gap < 90;
    if (bus.honk === 0 && (dealer || things.some((o) => o.honk && o.x - bus.x < 110 && o.x > bus.x))) return go(cruise, -1);
    if (roll.cost < 60) return keep(5, go(cruise));
    if (roll.at < 34 && trial(0, cruise, 0, true).cost < 60) return go(cruise, 1);
    if (bus.fired) return go(cruise);
    if (roll.at > 38) return keep(2, go(cruise));
    const jumps = (wait: number) => {
      let best = { cost: Infinity, x: 1, hold: 30 };
      for (const hold of [30, 14, 5])
        for (const x of [0.4, 1, -1]) {
          const { cost } = trial(hold, x, wait, false, true);
          if (cost < best.cost) best = { cost, x, hold };
        }
      return best;
    };
    const now = jumps(0);
    if (now.cost > 60) return go(cruise);
    // Solange es sechs Schritte später auch noch geht, rollt er weiter.
    if (roll.at > 12 && jumps(6).cost <= now.cost + 4) return keep(2, go(cruise));
    return go(now.x, 0, true);
  }

  // Bild

  draw(g: CanvasRenderingContext2D): void {
    const { stage } = this;
    const cam = Math.round(this.cam);
    this.backdrop.draw(g, stage, (b) => paintSky(b, stage));
    this.layers[0].draw(g, stage, cam * 0.2, (b) => paintFar(b, stage));
    this.layers[1].draw(g, stage, cam * 0.45, (b) => paintNear(b, stage));
    this.drawDeep(g, cam);
    g.save();
    g.translate(-cam, 0);
    const seen = (x: number, r = 40) => x > cam - r && x < cam + W + r;
    for (const p of this.route.plats) if (p.x1 > cam - 4 && p.x0 < cam + W + 4) this.drawPlat(g, p, cam);
    if (seen(this.route.goal, 260)) this.drawCafe(g, this.route.goal + 30, groundAt(this.route.plats, this.route.goal + 30, this.time));
    for (const s of this.route.stops) if (seen(s.x)) this.drawStop(g, s);
    for (const s of this.route.signs) if (seen(s.x)) drawSign(g, s.x, s.y, s.kind, this.time);
    for (const o of this.route.things) if (seen(o.x, 90)) drawThing(g, o, this.time);
    for (const c of this.route.cakes) if (!c.gone && seen(c.x)) CAKE.draw(g, c.x, c.y + Math.sin(this.time / 12 + c.x) * 1.5);
    for (const n of this.route.items) if (!n.gone && seen(n.x)) drawItem(g, n.x, n.y + Math.sin(this.time / 14 + n.x) * 2, n.kind, this.time);
    for (const f of this.flyers) if (f.down < 1e5) drawFlyer(g, f, this.time);
    this.buses.forEach((_, i) => this.drawBus(g, this.buses.length - 1 - i));
    if (this.dealer) this.drawDealer(g, this.dealer);
    this.fx.draw(g);
    g.restore();
    this.drawWeather(g, cam);
    this.numbers.draw(g);
    this.drawProgress(g);
  }

  private drawDeep(g: CanvasRenderingContext2D, cam: number): void {
    const { deep, water } = this.stage;
    rect(g, deep[0], 0, 216, W, 24);
    rect(g, deep[1], 0, 224, W, 16);
    for (let k = 0; k < 22; k++) {
      const x = ((((k * 47 - cam * 0.8 + (water ? Math.sin(this.time / 30 + k) * 6 : 0)) % 352) + 352) % 352) - 20;
      rect(g, k % 2 ? deep[0] : deep[1], x, 213 + ((k * 7) % 22), water ? 14 : 24, water ? 2 : 4);
      if (water && k % 3 === 0) rect(g, "#c8ecec", x + 2, 218 + ((k * 7) % 18), 6, 1);
    }
  }

  private drawPlat(g: CanvasRenderingContext2D, p: Plat, cam: number): void {
    const { look, road, near, deep } = this.stage;
    const [edge, fill, shade] = road;
    const a = Math.max(p.x0, cam - 8);
    const b = Math.min(p.x1, cam + W + 8);
    const top = (x: number) => surface(p, x, this.time);
    const y = top(p.x0);
    const w = p.x1 - p.x0;
    if (p.kind === "kran") {
      for (const x of [p.x0 + 8, p.x1 - 10]) rect(g, "#4a4650", x, 0, 1, y);
      for (const x of [p.x0 + 5, p.x1 - 13]) rect(g, "#4a4650", x, y - 4, 7, 4);
      rect(g, "#7a4410", p.x0, y, w, 13);
      rect(g, "#f0a42c", p.x0, y, w, 3);
      rect(g, "#ffd880", p.x0, y, w, 1);
      rect(g, "#f0a42c", p.x0, y + 10, w, 3);
      for (let x = p.x0 + 2; x < p.x1 - 8; x += 12) for (let k = 0; k < 7; k++) rect(g, "#d08820", x + k, y + 3 + k, 2, 1);
      return;
    }
    if (p.kind === "faehre") {
      rect(g, "#f4ecd8", p.x0 + 3, y, w - 6, 3);
      rect(g, "#b43c30", p.x0, y + 3, w, 9);
      rect(g, "#e05c44", p.x0, y + 3, w, 2);
      rect(g, "#3c2c40", p.x0 + 6, y + 12, w - 12, 24);
      for (let x = p.x0 + 10; x < p.x1 - 8; x += 14) {
        rect(g, "#f4ecd8", x, y + 6, 4, 4);
        rect(g, "#28202c", x + 1, y + 7, 2, 2);
      }
      for (let x = p.x0 - 6; x < p.x1 + 6; x += 9) rect(g, "#d8f4f0", x + Math.sin(this.time / 14 + x) * 3, 216 + (x % 3), 7, 2);
      return;
    }
    if (p.kind === "trampolin") {
      rect(g, "#40305c", p.x0 + 2, y + 6, 3, 60);
      rect(g, "#40305c", p.x1 - 5, y + 6, 3, 60);
      rect(g, "#e8402c", p.x0 - 3, y, w + 6, 5);
      for (let x = p.x0 - 3; x < p.x1; x += 12) rect(g, "#fff4dc", x, y, 6, 5);
      rect(g, "#5ad0c4", p.x0 + 3, y - 1, w - 6, 2);
      const lift = 12 + (Math.floor(this.time / 14) % 3) * 4;
      for (let k = 0; k < 4; k++) rect(g, "#ffe27a", (p.x0 + p.x1) / 2 - k - 1, y - lift + k, 2 + k * 2, 1);
      return;
    }
    if (p.kind === "platte") {
      rect(g, shade, p.x0 + w / 2 - 8, y + 9, 16, 90);
      rect(g, fill, p.x0 + w / 2 - 8, y + 9, 6, 90);
      rect(g, shade, p.x0 + 3, y + 7, w - 6, 5);
      rect(g, fill, p.x0, y, w, 8);
      rect(g, edge, p.x0, y, w, 2);
      // Risse und Eisen
      for (let k = 0; k < 4; k++) rect(g, shade, p.x0 + 14 + k * 24, y + 2 + (k % 2) * 2, 2, 4);
      rect(g, "#8a4a30", p.x0 - 4, y + 5, 4, 1);
      rect(g, "#8a4a30", p.x1, y + 4, 5, 1);
      return;
    }
    if (p.kind === "rampe") {
      for (let x = a; x < b; x += 2) {
        const h = top(x);
        rect(g, x % 8 < 4 ? "#a86c38" : "#bc7e44", x, h, 2, 6);
        rect(g, "#f4c880", x, h, 2, 1);
        if (x % 14 < 2) rect(g, "#74441c", x, h + 6, 2, H - h);
      }
      return;
    }
    const step = p.y0 === p.y1 ? b - a : 2;
    const deck = look === "bruecke" || look === "holz" || look === "beton";
    for (let x = a; x < b; x += step) {
      const h = Math.round(top(x));
      rect(g, fill, x, h, step, deck ? 13 : H - h);
      if (!deck) rect(g, look === "dach" ? "#e8c8a0" : shade, x, h + 22, step, H - h);
      rect(g, edge, x, h, step, look === "schnee" ? 7 : look === "gras" ? 5 : 3);
      if (deck) rect(g, shade, x, h + 10, step, 4);
      else rect(g, shade, x, h + (look === "schnee" ? 7 : look === "gras" ? 5 : 3), step, 1);
    }
    // Einzelheiten hängen an Weltkoordinaten und wandern so nicht.
    for (let x = Math.ceil(a / 22) * 22; x < b - 8; x += 22) {
      if (x < p.x0 + 3) continue;
      const h = Math.round(top(x));
      const n = Math.abs((x / 22) * 7) % 11;
      switch (look) {
        case "gras":
          rect(g, "#c4ec80", x + n, h - 2, 1, 3);
          rect(g, "#7ab83c", x + n + 2, h - 1, 1, 2);
          if (n % 3 === 0) rect(g, n % 2 ? "#ffffff" : "#ffd23c", x + 12, h - 2, 2, 2);
          rect(g, shade, x + n, h + 12, 5, 2);
          rect(g, "#b0a08c", x + n + 6, h + 34, 6, 3);
          break;
        case "dach":
          for (let k = 0; k < 3; k++) for (let c = 0; c < 22; c += 7) if (x + c + (k % 2) * 3 < p.x1 - 2) rect(g, shade, x + c + (k % 2) * 3, h + 4 + k * 5, 1, 5);
          rect(g, "#e8c8a0", x, h + 21, 22, H);
          rect(g, "#c89c80", x, h + 21, 22, 2);
          rect(g, shade, x + 4, h + 27, 12, 15);
          rect(g, n % 3 ? "#ffe08a" : "#6a8aa8", x + 5, h + 28, 10, 13);
          rect(g, shade, x + 9, h + 28, 1, 13);
          rect(g, "#d4483c", x + 4, h + 42, 12, 2);
          rect(g, "#5a9a4c", x + 5, h + 40, 10, 2);
          break;
        case "beton":
          rect(g, shade, x + 3, h + 13, 3, H);
          rect(g, "#e0a040", x, h + 30, 22, 2);
          for (let k = 0; k < 16; k++) rect(g, "#c08430", x + 4 + k, h + 14 + k, 2, 1);
          if (n % 2) rect(g, "#f0c040", x + 6, h + 5, 6, 3);
          break;
        case "erde":
          rect(g, "#7a8a34", x + n, h - 2, 3, 2);
          rect(g, shade, x + 4, h + 10 + (n % 5), 8, 2);
          rect(g, "#b88058", x + 12, h + 18, 5, 2);
          rect(g, "#8a5a3a", x + n, h + 38, 9, 3);
          break;
        case "sand":
          rect(g, "#fff0c0", x + n, h + 6 + (n % 4) * 2, 9, 1);
          rect(g, shade, x + 6, h + 15, 12, 1);
          if (n === 7) {
            rect(g, "#f8f0dc", x + 6, h + 28, 9, 3);
            rect(g, "#f8f0dc", x + 5, h + 27, 2, 5);
            rect(g, "#f8f0dc", x + 14, h + 27, 2, 5);
          }
          break;
        case "bruecke":
          rect(g, "#ffe27a", x + 4, h + 5, 10, 2);
          rect(g, "#9ca4b0", x, h - 6, 2, 6);
          rect(g, "#c4ccd4", x, h - 6, 22, 2);
          if (x % 154 === 0) {
            rect(g, shade, x, h + 14, 18, H);
            rect(g, fill, x, h + 14, 7, H);
          }
          break;
        case "holz":
          for (let c = 0; c < 22; c += 7) rect(g, shade, x + c, h + 3, 1, 7);
          rect(g, shade, x + 4, h + 14, 3, H);
          rect(g, ["#ff5a4a", "#ffe27a", "#5ad0c4", "#ff8ad0"][Math.floor(n + this.time / 16) % 4]!, x + 9, h + 11, 3, 3);
          break;
        case "schnee":
          rect(g, "#ffffff", x + n, h + 7, 5, 1 + (n % 3));
          rect(g, "#e8f8ff", x + 8, h + 12, 10, 1);
          rect(g, "#e8f8ff", x + 11, h + 14, 5, 1);
          rect(g, "#6890b4", x + n, h + 34, 12, 2);
          break;
        case "kai":
          rect(g, shade, x, h + 9, 22, 1);
          rect(g, shade, x + 11, h + 3, 1, 6);
          rect(g, shade, x + 3, h + 10, 1, 8);
          if (n % 4 === 1) {
            rect(g, "#38303c", x + 6, h + 14, 9, 9);
            rect(g, fill, x + 9, h + 17, 3, 3);
          }
          break;
        case "mond":
          rect(g, shade, x + n, h + 6, 8, 2);
          rect(g, "#ffffff", x + n + 1, h + 8, 6, 1);
          rect(g, "#8c8ca4", x + 4, h + 30, 7, 4);
          break;
      }
    }
    // Abbruchkanten an Schluchten
    if (!deck) {
      const { plats } = this.route;
      if (platAt(plats, p.x0 - 2) === null) rect(g, shade, p.x0, top(p.x0) + 6, 2, H);
      if (platAt(plats, p.x1 + 2) === null) rect(g, look === "dach" ? near : deep[0], p.x1 - 2, top(p.x1) + 6, 2, H);
    }
  }

  private drawStop(g: CanvasRenderingContext2D, s: Route["stops"][number]): void {
    const { x, y } = s;
    rect(g, "#6a5a68", x - 24, y - 30, 2, 30);
    rect(g, "#6a5a68", x + 22, y - 30, 2, 30);
    g.globalAlpha = 0.35;
    rect(g, "#d8f0f8", x - 22, y - 28, 44, 26);
    g.globalAlpha = 1;
    rect(g, "#3f8a6a", x - 28, y - 34, 56, 5);
    rect(g, "#66b78c", x - 28, y - 34, 56, 1);
    rect(g, "#8a5a34", x - 18, y - 7, 36, 2);
    rect(g, "#6a5a68", x + 34, y - 40, 2, 40);
    rect(g, "#3f8a4a", x + 29, y - 48, 12, 12);
    rect(g, "#ffe27a", x + 31, y - 46, 8, 8);
    for (const [dx, dy, w, h] of [[1, 1, 1, 6], [6, 1, 1, 6], [1, 4, 6, 1]] as const) rect(g, "#3f8a4a", x + 31 + dx, y - 46 + dy, w, h);
    const waiting = Math.max(s.left[0], this.o.players === 2 ? s.left[1] : 0);
    for (let k = 0; k < waiting; k++) drawPensioner(g, x - 14 + k * 13, y - Math.abs(Math.sin(this.time / 10 + k)) * 2, k * 3 + 1, k % 2 === 0);
  }

  private drawCafe(g: CanvasRenderingContext2D, x: number, y: number): void {
    // Zielband
    rect(g, "#fffdf0", this.route.goal - 1, y - 58, 3, 58);
    for (let k = 0; k < 10; k++) rect(g, k % 2 ? "#1b0a16" : "#fffdf0", this.route.goal + 2 + (k % 5) * 4, y - 58 + Math.floor(k / 5) * 4 + Math.sin(this.time / 10 + (k % 5)), 4, 4);
    rect(g, "#f4dcb0", x, y - 50, 112, 50);
    rect(g, "#d8b080", x, y - 50, 112, 3);
    for (let k = 0; k < 14; k++) rect(g, k % 2 ? "#fffdf0" : "#c43c50", x - 4 + k * 9, y - 36, 9, 7 + (k % 2));
    for (let k = 0; k < 16; k++) rect(g, "#a84a38", x - 6 + k * 2, y - 51 - k, 124 - k * 4, 1);
    for (const dx of [10, 74]) {
      rect(g, "#8a5a34", x + dx, y - 26, 26, 18);
      rect(g, "#ffe9a0", x + dx + 2, y - 24, 22, 14);
      rect(g, "#8a5a34", x + dx + 12, y - 24, 2, 14);
    }
    rect(g, "#6a3a24", x + 46, y - 28, 18, 28);
    rect(g, "#ffc85c", x + 48, y - 26, 14, 12);
    // Riesentasse auf dem Dach
    rect(g, "#fffdf0", x + 42, y - 86, 26, 18);
    rect(g, "#d8d0c8", x + 46, y - 68, 18, 3);
    rect(g, "#fffdf0", x + 68, y - 82, 6, 3);
    rect(g, "#fffdf0", x + 72, y - 80, 3, 8);
    rect(g, "#6a3a24", x + 44, y - 85, 22, 3);
    for (let k = 0; k < 3; k++) rect(g, "#ffffff", x + 48 + k * 7 + Math.sin(this.time / 12 + k) * 2, y - 97 + (k % 2) * 3, 2, 7);
  }

  private drawBus(g: CanvasRenderingContext2D, i: number): void {
    const bus = this.buses[i]!;
    if (bus.mode === "aus" || bus.mode === "weg") return;
    if (bus.safe > 0 && bus.mode === "fahrt" && bus.time > 60 && bus.safe % 10 > 6) return;
    const { x, y } = bus;
    // Schatten auf der Straße
    const ground = groundAt(this.route.plats, x, this.time);
    if (ground < Infinity && bus.mode !== "looping") {
      const w = clamp(44 - (ground - y) * 0.25, 14, 44);
      g.globalAlpha = 0.3;
      rect(g, "#1b0a16", x - w / 2, ground, w, 2);
      g.globalAlpha = 1;
    }
    this.placeBus(g, i, bus, x, y + 1, bus.tilt, 1);
    if (bus.mode === "blase") {
      ring(g, x, y - 14, 33, "#d8f4ff");
      rect(g, "#ffffff", x - 18, y - 34, 6, 3);
      rect(g, "#ffffff", x - 21, y - 30, 3, 5);
    }
    if (bus.honk > 20) for (let k = 0; k < 3; k++) rect(g, "#ffe27a", x + 30 + k * 6, y - 14 - k * 3, 2, 6 + k * 6);
    // Laufende Extras als kleine Zeichen über dem Bus
    let n = 0;
    for (const k of EXTRAS) {
      const left = bus.extras[k];
      if (left <= 0) continue;
      if (k === "blech" || left > 120 || left % 16 < 10) ICONS[k].draw(g, x - 14 + n * 12, y - 44);
      n++;
    }
  }

  /** Malt den Bus auf ein kleines Blatt und stempelt es gedreht ins Bild. */
  private placeBus(g: CanvasRenderingContext2D, i: number, bus: Pick<Bus, "seats" | "duck" | "open" | "dip" | "extras" | "rocket">, x: number, y: number, tilt: number, scale: number): void {
    if (!this.paper) {
      this.paper = document.createElement("canvas");
      this.paper.width = 80;
      this.paper.height = 64;
    }
    const p = this.paper.getContext("2d")!;
    p.clearRect(0, 0, 80, 64);
    p.save();
    p.translate(40, 54);
    paintBus(p, i, bus, this.time);
    p.restore();
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(x), Math.round(y));
    if (Math.abs(tilt) > 0.02) g.rotate(tilt);
    g.drawImage(this.paper, -40 * scale, -54 * scale, 80 * scale, 64 * scale);
    g.restore();
  }

  private drawDealer(g: CanvasRenderingContext2D, d: NonNullable<Kaffeefahrt["dealer"]>): void {
    const x = this.buses[d.prey]!.x - d.gap;
    const y = d.y;
    paintDealer(g, x, y, this.time);
    if (d.goods !== null) drawHead(g, x - 13, y - 9, d.goods);
    if (d.away || this.time % 30 > 20) return;
    // Ausrufezeichen und Hupe: So wird man ihn los.
    const at = Math.max(x, this.cam + 16);
    rect(g, "#1b0a16", at - 9, y - 39, 19, 13);
    drawSymbol(g, at, y - 33, "hupe");
  }

  private drawWeather(g: CanvasRenderingContext2D, cam: number): void {
    const { look } = this.stage;
    const wrap = (v: number) => ((v % W) + W) % W;
    if (look === "schnee") for (let i = 0; i < 44; i++) rect(g, "#ffffff", wrap(i * i * 29 + Math.sin(this.time / 40 + i) * 12 - cam * 0.7), (i * 53 + this.time * (0.5 + (i % 3) * 0.2)) % H, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
    if (look === "sand") for (let i = 0; i < 16; i++) rect(g, "#ffe8b0", wrap(i * i * 31 - cam * 1.2 - this.time * 1.4), 90 + ((i * 37) % 120), 7, 1);
    if (look === "gras") for (let i = 0; i < 4; i++) {
      const x = wrap(i * 97 - cam * 0.6 + Math.sin(this.time / 30 + i) * 10);
      rect(g, i % 2 ? "#ffffff" : "#ffb03c", x, 110 + i * 13 + Math.sin(this.time / 11 + i) * 6, this.time % 12 < 6 ? 4 : 2, 2);
    }
    if (look === "erde") for (let i = 0; i < 10; i++) rect(g, i % 2 ? "#d4602c" : "#e0a02c", wrap(i * 71 - cam * 0.8 + Math.sin(this.time / 24 + i) * 14), (i * 41 + this.time * 0.5) % 200, 3, 2);
    if (look === "bruecke") for (let i = 0; i < 22; i++) rect(g, "#a8b8c8", wrap(i * i * 29 - cam), (i * 53 + this.time * 5) % H, 1, 5);
  }

  /** Strecke im Kleinen: Haltestellen, Ziel und wo die Busse sind. */
  private drawProgress(g: CanvasRenderingContext2D): void {
    const at = (x: number) => 60 + clamp(x / this.route.goal, 0, 1) * 200;
    rect(g, "#1b0a16", 58, 6, 204, 5);
    rect(g, "#fff3d8", 60, 8, 200, 1);
    for (const s of this.route.stops) rect(g, "#66b78c", at(s.x) - 1, 6, 3, 5);
    rect(g, "#ffe27a", 258, 4, 4, 9);
    this.buses.forEach((b, i) => {
      if (b.mode === "aus") return;
      rect(g, "#fffdf0", at(b.x) - 5, 4, 10, 8);
      rect(g, TEAM[i as PlayerIndex], at(b.x) - 4, 5, 8, 6);
    });
  }

  /** Rekord: Tanztee auf der Terrasse. Sonst steckt der Bus im Misthaufen, und die Heizdecken werden trotzdem verkauft. */
  ending(g: CanvasRenderingContext2D, time: number, happy: boolean): void {
    const n = this.o.players;
    const full = Array.from({ length: SEATS }, (_, k) => k);
    const none = { decke: 0, kaffee: 0, rakete: 0, blech: 0, autogramm: 0 };
    if (happy) {
      sky(g, ["#f08a6c", "#f8a878", "#fcc488", "#fde0a0", "#fff0c4"], 170);
      for (let k = 0; k < 4; k++) for (let y = 0; y < 60; y++) rect(g, y < 16 ? "#fffdf0" : "#b0809c", k * 96 - 10 + 30 - y * 0.8, 96 + (k % 2) * 16 + y, y * 1.6 + 2, 1);
      rect(g, "#8a6a5a", 0, 168, W, H);
      for (let x = 0; x < W; x += 24) for (let y = 168; y < H; y += 12) rect(g, "#a07c68", x + ((y / 12) % 2) * 12, y, 12, 12);
      for (let x = 0; x < W; x += 12) rect(g, "#f4e4c8", x, 154, 5, 16);
      rect(g, "#fffdf0", 0, 152, W, 4);
      for (let i = 0; i < n; i++) this.placeBus(g, i, { seats: full.map((k) => (k % 3 ? null : k)), duck: false, open: Math.floor(time / 40) % 2 === 1, dip: Math.sin(time / 6 + i) * 2, extras: none, rocket: false }, n === 2 ? 76 + i * 168 : 92, 190 - hop(time, 8, i), Math.sin(time / 14 + i) * 0.06, 2.2);
      // Torte und Kaffeekanne
      const x = n === 2 ? W / 2 : 240;
      rect(g, "#fffdf0", x - 26, 176, 52, 14);
      rect(g, "#ff9ac0", x - 26, 172, 52, 6);
      rect(g, "#fffdf0", x - 17, 160, 34, 12);
      rect(g, "#ff9ac0", x - 17, 157, 34, 5);
      for (let k = 0; k < 5; k++) {
        rect(g, "#c43c50", x - 14 + k * 7, 150, 2, 7);
        rect(g, time % 10 < 5 ? "#ffe27a" : "#ff7a52", x - 14 + k * 7, 147, 2, 3);
      }
      rect(g, "#6b4226", x - 32, 190, 64, 4);
      rect(g, "#6b4226", x - 3, 194, 6, 24);
      for (let k = 0; k < 7; k++) {
        g.save();
        g.translate(30 + k * 43, 228 - hop(time, 14, k * 1.3));
        g.scale(2, 2);
        drawPensioner(g, 0, 0, k, Math.floor(time / 16 + k) % 2 === 0);
        g.restore();
      }
      return;
    }
    sky(g, ["#4a4a6c", "#64607c", "#84788a", "#a89498", "#c8b0a4"], 180);
    rect(g, "#5e7a4a", 0, 164, W, H);
    for (let x = 0; x < W; x += 9) rect(g, "#74925a", x, 164 + ((x * 7) % 60), 4, 2);
    // Misthaufen mit Fliegen
    for (let k = 0; k < 46; k++) rect(g, k % 5 ? "#6a4a2c" : "#c8a04c", 108 - k * 1.7 - 8, 142 + k, k * 3.4 + 16, 1);
    for (let i = 0; i < n; i++) this.placeBus(g, i, { seats: full.map(() => null), duck: false, open: false, dip: 0, extras: none, rocket: false }, 70 + i * 74, 170 - i * 6, 0.42 - i * 0.84, 2);
    for (let k = 0; k < 40; k++) rect(g, k % 4 ? "#7a5634" : "#d8b058", 108 - 52 + ((k * 37) % 96), 166 + ((k * 11) % 22), 9, 4);
    smoke(g, 60, 128, time);
    for (let k = 0; k < 6; k++) rect(g, "#1b0a16", 108 + Math.sin(time / 9 + k * 2) * 50, 124 + Math.cos(time / 7 + k) * 14, 2, 2);
    for (let k = 0; k < 4; k++) {
      const x = 176 + k * 36;
      rect(g, ["#e0603c", "#3f8a9a", "#d89a2c", "#a84a7c"][k]!, x - 14, 214 + (k % 2) * 10, 30, 6);
      rect(g, "#fff3d8", x - 14, 216 + (k % 2) * 10, 30, 1);
      g.save();
      g.translate(x, 215 + (k % 2) * 10);
      g.scale(2, 2);
      drawPensioner(g, 0, Math.sin(time / 18 + k) > 0.8 ? -1 : 0, k + 2, false);
      g.restore();
    }
    g.save();
    g.translate(244, 136 + Math.sin(time / 20) * 5);
    g.scale(2, 2);
    paintDealer(g, 0, 0, time);
    g.restore();
    big(g, ICONS.decke, 292, 134 + Math.sin(time / 20) * 5, 2);
  }
}

const LAYER_W = 640;
/** Bildstreifen, der sich nach LAYER_W Pixeln wiederholt; wird je Etappe nur einmal gemalt. */
class Layer {
  private canvas: HTMLCanvasElement | null = null;
  private key: unknown;
  draw(g: CanvasRenderingContext2D, key: unknown, shift: number, paint: (g: CanvasRenderingContext2D) => void): void {
    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
      this.canvas.width = LAYER_W;
      this.canvas.height = H;
    }
    if (key !== this.key) {
      this.key = key;
      const own = this.canvas.getContext("2d")!;
      own.clearRect(0, 0, LAYER_W, H);
      paint(own);
    }
    const x = -(((Math.round(shift) % LAYER_W) + LAYER_W) % LAYER_W);
    g.drawImage(this.canvas, x, 0);
    if (x + LAYER_W < W) g.drawImage(this.canvas, x + LAYER_W, 0);
  }
}

function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  for (let k = -r; k < r; k++) {
    const half = Math.round(Math.sqrt(r * r - (k + 0.5) ** 2));
    rect(g, color, x - half, y + k, half * 2, 1);
  }
}
function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, size = 2): void {
  const n = Math.round(r * 5);
  for (let k = 0; k < n; k++) rect(g, color, x + Math.cos((k / n) * 6.283) * r - size / 2, y + Math.sin((k / n) * 6.283) * r - size / 2, size, size);
}

function paintSky(g: CanvasRenderingContext2D, { sky: colors, look }: Stage): void {
  sky(g, colors, H - 24);
  const band = (H - 24) / colors.length;
  colors.forEach((c, k) => {
    if (k) for (let x = (k % 2) * 2; x < W; x += 4) rect(g, c, x, k * band - 2, 2, 2);
  });
  if (look === "mond" || look === "holz") for (let i = 0; i < 60; i++) rect(g, i % 4 ? "#a8a4d0" : "#ffffff", (i * 71 + i * i * 3) % W, (i * 29) % 150, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
  if (look === "mond") {
    // Die Erde, von hier aus
    disc(g, 250, 52, 24, "#3f7ac8");
    for (const [x, y, w, h] of [[238, 36, 14, 9], [246, 45, 18, 12], [234, 58, 10, 9], [256, 60, 8, 6]] as const) rect(g, "#5cb06a", x, y, w, h);
    for (const [x, y, w] of [[232, 48, 16], [250, 38, 14], [244, 66, 18]] as const) rect(g, "#f0f8ff", x, y, w, 2);
  }
  if (look === "holz") disc(g, 262, 42, 13, "#ffe9b0");
  if (look === "gras" || look === "beton") disc(g, 258, 44, 15, "#fff6b8");
  if (look === "sand") disc(g, 236, 48, 19, "#fff4c8");
  if (look === "dach" || look === "erde") disc(g, 230, 112, 26, "#fff0b0");
  if (look === "kai") disc(g, 96, 120, 30, "#fff0c0");
  if (look !== "mond" && look !== "holz" && look !== "sand")
    for (const [x, y, w] of [[34, 36, 44], [140, 24, 34], [196, 62, 40], [288, 30, 36]] as const) {
      g.globalAlpha = 0.55;
      const c = look === "bruecke" ? "#8c94a4" : "#ffffff";
      rect(g, c, x, y, w, 6);
      rect(g, c, x + 7, y - 5, w - 18, 5);
      rect(g, c, x - 6, y + 3, w + 12, 4);
      g.globalAlpha = 1;
    }
}

/** Zacken, die sich nach LAYER_W wiederholen. */
const peak = (x: number, every: number, height: number) => (Math.abs((x % every) - every / 2) / (every / 2)) * height;
const wave = (x: number, n: number, height: number, shift = 0) => Math.sin((x / LAYER_W) * 2 * Math.PI * n + shift) * height;

function paintFar(g: CanvasRenderingContext2D, { look, far, sky: colors }: Stage): void {
  const light = colors[colors.length - 1]!;
  const columns = (top: (x: number) => number, color = far) => {
    for (let x = 0; x < LAYER_W; x += 2) rect(g, color, x, top(x), 2, H);
  };
  switch (look) {
    case "gras":
    case "schnee":
    case "bruecke": {
      const top = (x: number) => 70 + peak(x, 160, 50) + peak(x + 40, 64, 16) + wave(x, 3, 8);
      columns(top);
      if (look !== "bruecke") for (let x = 0; x < LAYER_W; x += 2) if (top(x) < 104) rect(g, "#ffffff", x, top(x), 2, Math.max(0, 104 - top(x)) * 0.55 + (x % 6));
      if (look === "bruecke") for (const x of [90, 300, 470]) {
        // Reste der alten Brücke
        rect(g, "#646c80", x, 84, 12, 160);
        rect(g, "#646c80", x - 34, 96, 80 - (x % 30), 8);
        for (let k = 0; k < 30; k += 2) rect(g, "#646c80", x + 6 + k, 84 + k * 0.45, 2, 1);
      }
      break;
    }
    case "dach":
      for (let k = 0; k < 20; k++) {
        const h = 50 + ((k * 37) % 46);
        rect(g, far, k * 32, 190 - h, 30, H);
        for (let r = 0; r < 14; r++) rect(g, far, k * 32 + r, 190 - h - r, 30 - r * 2, 1);
        if (k % 5 === 2) {
          rect(g, far, k * 32 + 8, 74, 14, 120);
          for (let r = 0; r < 22; r++) rect(g, far, k * 32 + 8 + r / 3.2, 74 - r, 14 - r / 1.6, 1);
          rect(g, light, k * 32 + 12, 82, 6, 6);
        }
        for (let w = 0; w < 4; w++) if ((k + w) % 3) rect(g, light, k * 32 + 6 + (w % 2) * 12, 198 - h + Math.floor(w / 2) * 14, 4, 5);
      }
      break;
    case "beton":
      for (let k = 0; k < 10; k++) {
        const h = 60 + ((k * 43) % 50);
        rect(g, far, k * 64, 200 - h, 44, H);
        for (let y = 0; y < h; y += 14) for (let x = 0; x < 3; x++) rect(g, light, k * 64 + 5 + x * 13, 206 - h + y, 8, 7);
      }
      for (const x of [110, 420]) {
        rect(g, "#d49a3c", x, 40, 6, 200);
        rect(g, "#d49a3c", x - 40, 40, 150, 5);
        rect(g, "#d49a3c", x, 26, 6, 14);
        for (let k = 0; k < 60; k += 2) rect(g, "#d49a3c", x + 6 + k, 27 + k * 0.22, 2, 1);
        rect(g, "#8a7a68", x + 84, 45, 1, 40);
        rect(g, "#8a7a68", x + 78, 85, 13, 9);
        rect(g, "#8a7a68", x - 38, 45, 16, 12);
      }
      break;
    case "erde":
      columns((x) => 116 + wave(x, 2, 18) + wave(x, 5, 6));
      for (const x of [130, 430]) {
        // Kapelle auf dem Hügel
        const y = 118 + wave(x, 2, 18) + wave(x, 5, 6);
        rect(g, "#f4e0c0", x, y - 18, 20, 20);
        rect(g, "#f4e0c0", x + 18, y - 32, 9, 34);
        for (let r = 0; r < 12; r++) rect(g, "#a85038", x + 18 + r / 2.6, y - 32 - r, 9 - r / 1.3, 1);
        for (let r = 0; r < 8; r++) rect(g, "#a85038", x - 2 + r, y - 18 - r, 22 - r, 1);
      }
      break;
    case "sand":
      for (const [x, s] of [[70, 74], [160, 48], [420, 62]] as const) for (let k = 0; k < s; k++) {
        rect(g, far, x - k, 190 - s + k, k * 2, 1);
        rect(g, "#b87c48", x, 190 - s + k, k, 1);
      }
      for (const x of [270, 540]) {
        rect(g, "#cc8a54", x, 104, 58, 100);
        rect(g, "#dc9c60", x, 104, 58, 5);
        rect(g, "#cc8a54", x - 8, 128, 74, 100);
      }
      columns((x) => 168 + wave(x, 3, 9) + wave(x, 7, 3));
      break;
    case "holz":
      for (const x of [120, 450]) {
        ring(g, x, 112, 52, "#e08ab8", 3);
        for (let k = 0; k < 8; k++) {
          const c = Math.cos((k / 8) * 6.283);
          const s = Math.sin((k / 8) * 6.283);
          for (let r = 0; r < 52; r += 3) rect(g, "#a0609c", x + c * r, 112 + s * r, 1, 1);
          rect(g, ["#ff5a4a", "#ffe27a", "#5ad0c4", "#ff8ad0"][k % 4]!, x + c * 52 - 5, 112 + s * 52 - 2, 10, 9);
        }
        for (let k = 0; k < 70; k++) {
          rect(g, "#a0609c", x - k * 0.5, 112 + k, 3, 1);
          rect(g, "#a0609c", x + k * 0.5, 112 + k, 3, 1);
        }
      }
      for (let x = 210; x < 370; x += 2) {
        const y = 100 + Math.sin((x - 210) / 20) * 30 + (x - 210) * 0.1;
        rect(g, "#e08ab8", x, y, 2, 3);
        if (x % 12 === 0) rect(g, far, x, y + 3, 2, 140);
      }
      columns((x) => 186 + wave(x, 4, 5));
      break;
    case "kai":
      for (const x of [60, 380]) {
        rect(g, far, x, 150, 150, 40);
        rect(g, "#f0dcc4", x + 100, 126, 34, 24);
        rect(g, "#c85040", x + 110, 106, 12, 20);
        for (let k = 0; k < 6; k++) rect(g, ["#d8785c", "#6c94a0", "#d8a858"][k % 3]!, x + 8 + k * 15, 138 - (k % 2) * 12, 14, 12 + (k % 2) * 12);
      }
      rect(g, "#fff4e0", 268, 72, 16, 120);
      for (let y = 84; y < 180; y += 28) rect(g, "#c85040", 268, y, 16, 13);
      rect(g, "#604050", 266, 62, 20, 10);
      rect(g, "#ffe88a", 270, 64, 12, 7);
      rect(g, "#4c8898", 0, 186, LAYER_W, 60);
      break;
    case "mond":
      columns((x) => 130 + peak(x, 128, 34) + wave(x, 5, 6));
      for (const x of [200, 520]) {
        // Gelandete Rakete als Wochenendhaus
        rect(g, "#d8d8e4", x, 96, 16, 48);
        for (let r = 0; r < 16; r++) rect(g, "#d4483c", x + r / 2, 96 - r, 16 - r, 1);
        rect(g, "#d4483c", x - 6, 130, 6, 16);
        rect(g, "#d4483c", x + 16, 130, 6, 16);
        disc(g, x + 8, 110, 4, "#8ad0f0");
      }
      break;
  }
}

function paintNear(g: CanvasRenderingContext2D, { look, near, road }: Stage): void {
  const ground = (top: (x: number) => number) => {
    for (let x = 0; x < LAYER_W; x += 2) rect(g, near, x, top(x), 2, H);
  };
  const cone = (x: number, y: number, h: number, color: string, tip = 0) => {
    for (let k = 0; k < h; k++) rect(g, k < tip ? "#ffffff" : color, x - (k % 8) * 0.8 - k * 0.22, y - h + k, (k % 8) * 1.6 + k * 0.44 + 1, 1);
  };
  switch (look) {
    case "gras":
    case "schnee":
      ground((x) => 168 + wave(x, 3, 10) + wave(x, 7, 3));
      for (let k = 0; k < 22; k++) cone(k * 29 + 9, 174 + wave(k * 29, 3, 10), 28 + ((k * 13) % 20), look === "gras" ? (k % 2 ? "#4a8a4c" : "#58985a") : k % 2 ? "#587aa0" : "#6484a8", look === "schnee" ? 12 : 0);
      if (look === "gras") for (const x of [150, 470]) {
        rect(g, "#8a5a3a", x, 140, 40, 22);
        rect(g, "#f4e4c8", x + 4, 150, 32, 12);
        for (let r = 0; r < 14; r++) rect(g, "#6a4028", x - 6 + r * 1.6, 141 - r, 52 - r * 3.2, 1);
        for (const dx of [8, 24]) rect(g, "#ffd070", x + dx, 152, 7, 6);
        rect(g, "#e0503c", x + 4, 147, 32, 3);
      }
      break;
    case "dach":
      for (let k = 0; k < 14; k++) {
        const x = k * 46;
        const y = 150 + ((k * 23) % 30);
        rect(g, near, x, y, 42, H);
        for (let r = 0; r < 15; r++) rect(g, "#944a5c", x - 3 + r * 1.3, y - r, 48 - r * 2.6, 1);
        rect(g, "#5e3860", x + 30, y - 22, 6, 14);
        for (let w = 0; w < 4; w++) rect(g, (k + w) % 3 ? "#ffce7a" : "#4e3058", x + 7 + (w % 2) * 18, y + 9 + Math.floor(w / 2) * 20, 8, 11);
      }
      break;
    case "beton":
      ground((x) => 188 + wave(x, 6, 3));
      for (let k = 0; k < 5; k++) {
        const x = k * 128 + 10;
        for (let c = 0; c < 4; c++) rect(g, "#8c7044", x + c * 22, 130 - (k % 2) * 16, 2, 80);
        for (let r = 0; r < 4; r++) rect(g, "#a88450", x - 3, 134 - (k % 2) * 16 + r * 18, 74, 3);
        for (let c = 0; c < 9; c++) rect(g, c % 2 ? "#e06040" : "#f8f0dc", x + 84 + c * 4, 180, 4, 5);
      }
      break;
    case "erde":
      ground((x) => 158 + wave(x, 2, 12, 1));
      for (let row = 0; row < 5; row++) for (let x = 0; x < LAYER_W; x += 16) {
        const y = 160 + wave(x, 2, 12, 1) + row * 13;
        rect(g, "#6a4a30", x + 4, y - 3, 1, 9);
        rect(g, row % 2 ? "#6c8a34" : "#a87c2c", x, y - 4, 12, 5);
        rect(g, "#6a3a6c", x + 3, y, 3, 3);
      }
      break;
    case "sand":
      ground((x) => 180 + wave(x, 2, 12, 2) + wave(x, 5, 4));
      for (let k = 0; k < 6; k++) palm(g, 50 + k * 106, 184 + wave(50 + k * 106, 2, 12, 2), 40 + (k % 3) * 9, "#8a5a34", "#5a8a48");
      break;
    case "bruecke":
      for (let k = 0; k < 8; k++) {
        const x = k * 80 + 12;
        const h = 40 + ((k * 31) % 40);
        rect(g, near, x, 210 - h, 46, H);
        for (let c = 0; c < 6; c++) rect(g, near, x + c * 8, 204 - h - ((c * 7 + k * 5) % 12), 7, 20);
        for (let w = 0; w < 6; w++) rect(g, w % 4 === k % 4 ? "#ffd070" : "#444c5a", x + 6 + (w % 3) * 13, 216 - h + Math.floor(w / 3) * 16, 7, 9);
      }
      break;
    case "holz":
      ground((x) => 192 + wave(x, 5, 2));
      for (let k = 0; k < 7; k++) {
        const x = k * 91 + 14;
        for (let r = 0; r < 26; r++) for (let c = 0; c < 7; c++) rect(g, c % 2 ? "#f8e4d0" : ["#d8405c", "#3c80b8", "#d8902c"][k % 3]!, x + 30 - r * 1.2 + (c * r * 2.4) / 7, 140 + r, (r * 2.4) / 7 + 1, 1);
        for (let c = 0; c < 7; c++) rect(g, c % 2 ? "#d8c0b8" : ["#a83050", "#2c5c90", "#a86c24"][k % 3]!, x + 2 + c * 8, 166, 8, 34);
        rect(g, "#ffe27a", x + 29, 130, 2, 10);
        rect(g, "#ff7a52", x + 31, 130, 8, 5);
        rect(g, "#38204c", x + 24, 176, 12, 24);
      }
      break;
    case "kai":
      for (let k = 0; k < 7; k++) {
        const x = k * 92 + 10;
        rect(g, near, x, 176, 54, 16);
        rect(g, "#f0d8b8", x + 12, 166, 20, 10);
        rect(g, near, x + 36, 96 + (k % 3) * 12, 3, 80);
        for (let r = 0; r < 44; r++) rect(g, k % 2 ? "#f8e8d0" : "#e88464", x + 34 - r * 0.6, 106 + (k % 3) * 12 + r, r * 0.6, 1);
      }
      rect(g, "#3c7c90", 0, 192, LAYER_W, 50);
      for (let x = 0; x < LAYER_W; x += 20) rect(g, "#6cb0b4", x + (x % 3) * 4, 196 + (x % 14), 10, 1);
      break;
    case "mond":
      ground((x) => 182 + wave(x, 3, 7) + wave(x, 8, 3));
      for (let k = 0; k < 9; k++) {
        const x = k * 71 + 20;
        rect(g, "#50506e", x, 192 + (k % 3) * 8, 26, 5);
        rect(g, road[0], x, 197 + (k % 3) * 8, 26, 1);
      }
      break;
  }
}

function palm(g: CanvasRenderingContext2D, x: number, y: number, h: number, trunk: string, leaf: string): void {
  for (let k = 0; k < h; k++) rect(g, trunk, x + Math.sin(k / 16) * 4 - 1, y - k, 3, 1);
  const tx = x + Math.sin(h / 16) * 4;
  for (let k = 0; k < 16; k++) for (const [s, d] of [[1, 0.5], [-1, 0.5], [1, 0.1], [-1, 0.1]] as const) rect(g, leaf, tx + s * k, y - h - 3 + (k * k) / 26 + (d < 0.3 ? -k * 0.5 : 0), 3, 2);
}

function drawHead(g: CanvasRenderingContext2D, x: number, y: number, look: number): void {
  rect(g, "#f4c49a", x, y + 2, 6, 5);
  rect(g, HAIR[look % 8]!, x, y, 6, 3);
  rect(g, HAIR[look % 8]!, x - 1, y + 1, 2, 4);
  const hat = HATS[look % 8];
  if (hat) {
    rect(g, hat, x, y - 2, 6, 3);
    rect(g, hat, x - 1, y + 1, 8, 1);
  }
  rect(g, "#2a1420", x + 4, y + 3, 1, 1);
  if (look % 3 === 0) rect(g, "#4a6a9a", x + 2, y + 3, 4, 1);
  rect(g, "#c4504a", x + 3, y + 5, 2, 1);
}

function drawUmbrella(g: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  rect(g, "#5a4a4a", x, y, 1, 9);
  rect(g, color, x - 3, y - 2, 7, 1);
  rect(g, color, x - 5, y - 1, 11, 2);
  rect(g, color, x - 6, y + 1, 13, 1);
  rect(g, "#fffdf0", x - 2, y - 1, 1, 3);
  rect(g, "#fffdf0", x + 3, y - 1, 1, 3);
}

/** Fahrgast zu Fuß, die Schuhe bei (x, y). */
function drawPensioner(g: CanvasRenderingContext2D, x: number, y: number, look: number, wave: boolean): void {
  const coat = ["#7a5a8a", "#4a7a6a", "#b8784c", "#5a6a9a", "#a85a6c"][look % 5]!;
  rect(g, "#3a2c34", x - 3, y - 2, 2, 2);
  rect(g, "#3a2c34", x + 1, y - 2, 2, 2);
  rect(g, coat, x - 4, y - 10, 8, 8);
  rect(g, "#fff3d8", x - 1, y - 10, 2, 3);
  if (wave) {
    rect(g, coat, x + 4, y - 14, 2, 5);
    rect(g, "#f4c49a", x + 4, y - 16, 2, 2);
  } else rect(g, "#8a4a2c", x + 4, y - 6, 4, 4);
  drawHead(g, x - 3, y - 17, look);
}

function drawFlyer(g: CanvasRenderingContext2D, f: Flyer, time: number): void {
  if (f.down) {
    // Gelandet im Heu
    rect(g, "#d8b04c", f.x - 10, f.y - 6, 20, 6);
    rect(g, "#f0d078", f.x - 7, f.y - 9, 14, 4);
    drawHead(g, f.x - 3, f.y - 14, f.look);
    return;
  }
  const sway = Math.sin(time / 12 + f.look) * 2;
  if (f.vy > 0) drawUmbrella(g, f.x + sway + 4, f.y - 21, SCREENS[f.look % 4]!);
  drawPensioner(g, f.x + sway, f.y, f.look, f.vy > 0);
}

function paintDealer(g: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  for (let k = -18; k < 18; k += 2) {
    const dy = Math.sin(time / 7 + k / 5) * 2;
    rect(g, k % 8 ? "#b8344c" : "#ffd23c", x + k, y + dy, 2, 4);
    rect(g, "#ffd23c", x + k, y + dy + 4, 1, 2);
  }
  // Rollen auf Lager, Turban, Schnauzer
  rect(g, "#3f8a9a", x - 15, y - 5, 10, 5);
  rect(g, "#e08a3c", x - 13, y - 9, 8, 4);
  rect(g, "#6a4a9a", x - 2, y - 10, 10, 10);
  rect(g, "#f0d078", x - 2, y - 5, 10, 2);
  rect(g, "#d8966a", x, y - 16, 7, 6);
  rect(g, "#fffdf0", x - 2, y - 21, 11, 5);
  rect(g, "#d4483c", x + 3, y - 22, 3, 3);
  rect(g, "#2a1420", x + 3, y - 13, 5, 1);
  rect(g, "#2a1420", x + 5, y - 15, 1, 1);
  rect(g, "#d8966a", x + 8, y - 9 + Math.sin(time / 6) * 2, 5, 2);
}

/** Doppeldecker: unten vier Fenster, oben offen. (0, 0) ist die Mitte zwischen den Rädern. */
function paintBus(g: CanvasRenderingContext2D, i: number, bus: Pick<Bus, "seats" | "duck" | "open" | "dip" | "extras" | "rocket">, time: number): void {
  const main = TEAM[i as PlayerIndex];
  const dark = i ? "#14307a" : "#8f1a0d";
  const light = i ? "#6c94f0" : "#ff8a6a";
  const down = Math.round(bus.dip) + (bus.duck ? 4 : 0);
  // Oberdeck: Köpfe hinter der Reling
  bus.seats.slice(0, 4).forEach((s, k) => {
    if (s === null) return;
    const x = -19 + k * 9;
    const bob = Math.sin(time / 7 + k * 2) > 0.6 ? 1 : 0;
    if (!bus.duck) rect(g, ["#7a5a8a", "#4a7a6a", "#b8784c", "#5a6a9a"][s % 4]!, x, -21 + down, 6, 3);
    drawHead(g, x, (bus.duck ? -23 : -27) + down + bob, s);
    if (bus.open) drawUmbrella(g, x + 5, -36 + down, SCREENS[k]!);
    if (bus.extras.decke > 0) rect(g, k % 2 ? "#ff9a5a" : "#e0603c", x - 1, -21 + down, 9, 3);
  });
  rect(g, main, -23, -19 + down, 46, 16);
  rect(g, light, -23, -19 + down, 38, 1);
  rect(g, dark, -23, -5 + down, 46, 2);
  rect(g, "#fff3d8", -23, -8 + down, 46, 2);
  // Kühlerhaube, Licht, Stoßstange
  rect(g, main, 20, -12 + down, 5, 9);
  rect(g, "#ffe27a", 23, -9 + down, 3, 3);
  rect(g, "#c8c8d4", 21, -4 + down, 6, 2);
  rect(g, "#c8c8d4", -25, -4 + down, 4, 2);
  bus.seats.slice(4).forEach((s, k) => {
    const x = -21 + k * 9;
    rect(g, s === null ? "#5a7a94" : "#bfe4f0", x, -17 + down, 8, 8);
    if (s !== null) drawHead(g, x + 1, -16 + down, s);
    rect(g, main, x, -9 + down, 8, 1);
    rect(g, dark, x + 8, -17 + down, 1, 8);
  });
  // Fahrerkabine mit Kapperl
  rect(g, "#bfe4f0", 16, -17 + down, 6, 8);
  rect(g, "#f4c49a", 16, -14 + down, 4, 5);
  rect(g, "#2a3a5a", 16, -16 + down, 5, 2);
  rect(g, "#2a1420", 19, -13 + down, 1, 1);
  // Flicken und Klebeband
  rect(g, dark, -10, -7 + down, 5, 3);
  rect(g, "#d8d0c0", 5, -7 + down, 6, 1);
  if (bus.extras.blech > 0) {
    rect(g, "#e8e8f4", 24, -16 + down, 3, 15);
    rect(g, "#8a90a8", 27, -14 + down, 1, 11);
    rect(g, "#e8e8f4", -22, -2 + down, 44, 2);
  }
  if (bus.extras.rakete > 0) {
    rect(g, "#e8e8f4", -30, -13 + down, 8, 6);
    rect(g, "#d4483c", -22, -12 + down, 2, 4);
    rect(g, bus.rocket && time % 6 < 3 ? "#ffe27a" : "#ff7a52", -33, -12 + down, 3, 4);
  }
  for (const x of [-14, 14]) {
    disc(g, x, -4, 5, "#1b1420");
    disc(g, x, -4, 2, "#d8d0c8");
    const a = time / 3;
    rect(g, "#6a6070", x + Math.round(Math.cos(a) * 2) - 1, -5 + Math.round(Math.sin(a) * 2), 1, 1);
  }
}

const CAKE = new Sprite(["...r...", "..www..", ".wwwww.", "ppppppp", "bbbbbbb", "ppppppp", "bbbbbbb"], { r: "#d4301c", w: "#fffdf0", p: "#ff9ac0", b: "#c88a50" });
const ICONS: Record<Extra, Sprite> = {
  decke: new Sprite([".rrrrrrrr.", "ryryryryrr", "rryryryryr", "ryryryryrr", "rryryryryr", ".rrrrrrrr.", "......k...", ".....kk..."], { r: "#e0503c", y: "#ffd070", k: "#2a1420" }),
  kaffee: new Sprite(["...ww.....", "..bbbb....", ".bbbbbb.b.", "bbwbbbbbbb", ".bwbbbb.b.", ".bwbbbb...", ".bbbbbb...", ".bbbbbb..."], { b: "#4a90b8", w: "#ffffff" }),
  rakete: new Sprite(["w.........", "w...rr....", "w..rwwr...", "w..rwwr...", "wwwwwwwww.", "w..yy...w.", "w..oo...w.", "...yy....."], { w: "#f0e0c0", r: "#d4301c", y: "#ffe27a", o: "#ff7a52" }),
  blech: new Sprite(["ssssssssss", "swwsssssds", "swssssssds", ".sssssssd.", ".sssssssd.", "..sssssd..", "...sssd...", "....sd...."], { s: "#b0b8d0", w: "#ffffff", d: "#6a7090" }),
  autogramm: new Sprite(["....y.....", "...yyy....", "yyyyyyyyy.", ".yyyyyyy..", "..yyyyy...", "..yyyyy...", ".yyy.yyy..", ".yy...yy.."], { y: "#ffd23c" }),
};

function drawItem(g: CanvasRenderingContext2D, x: number, y: number, kind: Extra, time: number): void {
  rect(g, time % 30 < 15 ? "#ffe27a" : "#fffdf0", x - 8, y - 8, 16, 16);
  rect(g, "#4a3a68", x - 7, y - 7, 14, 14);
  ICONS[kind].draw(g, x, y);
}

/** Zeichen auf Schildern: was hier hilft. */
function drawSymbol(g: CanvasRenderingContext2D, x: number, y: number, kind: Sign): void {
  const c = "#ffe27a";
  switch (kind) {
    case "hupe":
      rect(g, c, x - 6, y - 1, 5, 3);
      rect(g, c, x - 1, y - 2, 2, 5);
      rect(g, c, x + 1, y - 3, 2, 7);
      rect(g, "#ffffff", x + 5, y - 3, 1, 7);
      rect(g, "#ffffff", x + 7, y - 4, 1, 9);
      break;
    case "ducken":
    case "sprung":
      for (let k = 0; k < 5; k++) rect(g, c, x - 4 + k, kind === "ducken" ? y + k - 1 : y - k, 9 - k * 2, 1);
      rect(g, c, x - 1, kind === "ducken" ? y - 5 : y + 1, 3, 4);
      break;
    case "schirm":
      drawUmbrella(g, x, y - 3, c);
      break;
    case "gas":
      for (const dx of [-5, 1]) for (let k = 0; k < 7; k++) rect(g, c, x + dx + 3 - Math.abs(k - 3), y - 3 + k, 2, 1);
      break;
  }
}
function drawSign(g: CanvasRenderingContext2D, x: number, y: number, kind: Sign, time: number): void {
  rect(g, "#6b4226", x - 1, y - 30, 3, 30);
  rect(g, time % 40 < 24 ? "#fffdf0" : "#e0b070", x - 12, y - 47, 24, 19);
  rect(g, "#46305a", x - 11, y - 46, 22, 17);
  drawSymbol(g, x, y - 37, kind);
}

const COW_ROWS = [".kk...............", "kwwk.............k", "wwwwwwwwkkwwwwkkwk", "wkwwwkkkkkwwwkkkww", "ppwwwkkkkwwwwwkkww", "pp.wwwkkwwwwwwwww.", "...wwwwwwkkwwwwww.", "...wwwwwwwwwwwwww.", "...ww.ww...ww.ww..", "...ww.ww..pww.ww..", "...kk.kk...kk.kk.."];
const COW = { w: "#fffdf0", k: "#4a2a24", p: "#ff9aa8" };
const ANIMALS: Partial<Record<Kind, Sprite>> = {
  kuh: new Sprite(COW_ROWS, COW),
  mondkuh: new Sprite(["cccccc............", ...COW_ROWS.map((r, k) => (k < 6 ? `c${r.slice(1, 5).replaceAll(".", "l")}c${r.slice(6)}` : r))], { ...COW, k: "#5a4a9a", c: "#a8e4ff", l: "#d8f4ff" }),
  gans: new Sprite(["..ww......", ".wkw......", "oowww.....", "...ww.....", "...ww...ww", "...wwwwwww", "..wwwwwwww", "..wwwwggw.", "...wwwwww.", "....oo....", "...ooo...."], { w: "#fffdf0", k: "#2a1420", o: "#f08a2c", g: "#c8c4d0" }),
  kamel: new Sprite([".ss...............", "sksss...s....s....", "ssss...sss..sss...", "..ss..sssssssssss.", "..sss.ssssssssssss", "...sssssssssssssds", "....sssssssssssd.d", "....ssrrrrrrdds...", "....ss.ss..ss.ss..", "....ss.ss..ss.ss..", "....ss.ss..ss.ss..", "....dd.dd..dd.dd.."], { s: "#7e4420", d: "#4c2814", k: "#fff3d8", r: "#3f9ab0" }),
  pinguin: new Sprite(["...kkkk...", "..kkkkkk..", "..kwkkwk..", ".ookwwwk..", "..kwwwwkk.", ".kkwwwwkkk", ".kkwwwwkkk", ".kkwwwwkk.", "..kwwwwk..", "..kkwwkk..", "..ooo.ooo."], { k: "#28304c", w: "#fffdf0", o: "#f0a02c" }),
  clown: new Sprite(["....g.....", "...ggg....", "rr.fff.rr.", "rrfkfkfrr.", ".rffrffr..", "..fwwwf...", ".yyyyyyy..", "yybyyybyy.", ".yyyyyyy..", ".bbb.bbb..", "rrrr.rrrr."], { g: "#3f9a63", r: "#e8402c", f: "#fff0dc", k: "#2a1420", w: "#d4301c", y: "#ffd23c", b: "#3c80c8" }),
};

function drawThing(g: CanvasRenderingContext2D, o: Thing, time: number): void {
  const { x, y } = o;
  if (o.gone > 1e5) return;
  if (o.gone) {
    // Verscheuchte laufen und flattern davon, Kaputtes ist einfach weg.
    if (!o.honk || o.gone > 70) return;
    if (o.kind === "voegel") for (let k = 0; k < 4; k++) drawBird(g, x - 14 + k * 9 + o.gone * (1 + k * 0.4), y - 50 - o.gone * (1 + k * 0.3), time + k * 5);
    else ANIMALS[o.kind]!.draw(g, x + o.gone * 2.2, y - 6 - Math.abs(Math.sin(o.gone / 5)) * 10 - o.gone * 0.7, { flip: true, steps: Math.floor(o.gone / 6) % 3 });
    return;
  }
  if (o.way !== "hoch" && o.way !== "luft" && o.way !== "looping" && o.way !== "loch") {
    g.globalAlpha = 0.28;
    rect(g, "#1b0a16", x - o.w / 2 - 1, y, o.w + 2, 2);
    g.globalAlpha = 1;
  }
  const animal = ANIMALS[o.kind];
  if (animal) return animal.draw(g, x, y - animal.h / 2 - (Math.sin(time / 9 + x) > 0.7 ? 1 : 0));
  const spin = Math.floor(o.x / 4);
  const beam = (color: string, high: number) => {
    rect(g, color, x - 18, y - high, 3, high);
    rect(g, color, x + 15, y - high, 3, high);
  };
  switch (o.kind) {
    case "kiste":
      rect(g, "#a86c38", x - 8, y - 15, 16, 15);
      rect(g, "#e0a860", x - 8, y - 15, 16, 2);
      rect(g, "#74441c", x - 8, y - 2, 16, 2);
      for (let k = 0; k < 11; k++) rect(g, "#74441c", x - 6 + k, y - 13 + k, 2, 1);
      break;
    case "kegel":
      for (let k = 0; k < 14; k++) rect(g, k % 6 < 3 ? "#ff6a2c" : "#fffdf0", x - 1 - k * 0.35, y - 16 + k, 2 + k * 0.7, 1);
      rect(g, "#c84818", x - 8, y - 2, 16, 2);
      if (time % 30 < 15) rect(g, "#ffe27a", x - 2, y - 19, 4, 3);
      break;
    case "schornstein":
      rect(g, "#a84a38", x - 6, y - 14, 12, 14);
      rect(g, "#6a2c28", x - 8, y - 16, 16, 3);
      for (let k = 0; k < 3; k++) rect(g, "#6a2c28", x - 6 + (k % 2) * 5, y - 11 + k * 4, 6, 1);
      for (let k = 0; k < 3; k++) rect(g, "#e8d4cc", x - 2 + Math.sin(time / 14 + k) * 3, y - 21 - ((time / 3 + k * 8) % 24), 4, 4);
      break;
    case "kaktus":
      rect(g, "#4a8a44", x - 3, y - 17, 6, 17);
      rect(g, "#4a8a44", x - 9, y - 12, 4, 6);
      rect(g, "#4a8a44", x - 6, y - 8, 4, 3);
      rect(g, "#4a8a44", x + 5, y - 14, 4, 7);
      rect(g, "#4a8a44", x + 2, y - 9, 4, 3);
      rect(g, "#7ac064", x - 2, y - 16, 1, 15);
      rect(g, "#ff7ab0", x - 2, y - 20, 4, 3);
      break;
    case "wrack":
      rect(g, "#6a8a8c", x - 11, y - 9, 22, 7);
      rect(g, "#4c6668", x - 6, y - 15, 12, 6);
      rect(g, "#2a2430", x - 4, y - 14, 8, 4);
      rect(g, "#a8643c", x + 3, y - 8, 6, 3);
      rect(g, "#2a2430", x - 9, y - 4, 5, 4);
      rect(g, "#2a2430", x + 5, y - 3, 5, 3);
      break;
    case "schneemann":
      disc(g, x, y - 6, 7, "#ffffff");
      disc(g, x, y - 15, 5, "#ffffff");
      rect(g, "#a8c8e0", x - 5, y - 2, 11, 2);
      rect(g, "#2a1420", x - 4, y - 24, 8, 5);
      rect(g, "#2a1420", x - 6, y - 20, 12, 1);
      rect(g, "#ff8a2c", x - 6, y - 15, 4, 1);
      rect(g, "#d4483c", x - 5, y - 11, 10, 2);
      break;
    case "stein":
      rect(g, "#6a6474", x - 9, y - 9, 18, 9);
      rect(g, "#8c8698", x - 6, y - 14, 11, 9);
      rect(g, "#b4b0c0", x - 5, y - 14, 6, 2);
      break;
    case "heu":
      disc(g, x, y - 8, 8, "#e0b84c");
      ring(g, x, y - 8, 5, "#a87c28", 1);
      ring(g, x, y - 8, 2, "#a87c28", 1);
      break;
    case "karren":
      rect(g, "#8a5a34", x - 9, y - 12, 18, 6);
      rect(g, "#c08a50", x - 9, y - 12, 18, 1);
      for (let k = 0; k < 4; k++) disc(g, x - 6 + k * 4, y - 14, 2, k % 2 ? "#6a3a7c" : "#e0503c");
      disc(g, x, y - 4, 4, "#4a2c1c");
      break;
    case "leine":
      beam("#8a5a3a", 44);
      rect(g, "#fffdf0", x - 16, y - 42, 32, 1);
      for (let k = 0; k < 3; k++) {
        const w = Math.sin(time / 12 + k) * 1.5;
        rect(g, ["#ff9ac0", "#fffdf0", "#6ab0d8"][k]!, x - 13 + k * 9 + w, y - 41, 8, 14 + (k % 2) * 4);
      }
      rect(g, "#fffdf0", x - 13, y - 27, 3, 7);
      rect(g, "#6ab0d8", x + 6, y - 27, 3, 7);
      break;
    case "last":
      rect(g, "#4a4650", x, 0, 1, y - 46);
      rect(g, "#4a4650", x - 3, y - 48, 7, 4);
      rect(g, "#8a5a34", x - 14, y - 44, 28, 22);
      for (let k = 0; k < 4; k++) rect(g, k % 2 ? "#e0a860" : "#c88c48", x - 14, y - 42 + k * 5, 28, 4);
      rect(g, "#ff6a2c", x - 14, y - 24, 28, 2);
      break;
    case "laube":
      beam("#7a4a2c", 44);
      rect(g, "#7a4a2c", x - 20, y - 46, 40, 4);
      for (let k = 0; k < 7; k++) rect(g, k % 2 ? "#5a9a44" : "#78b454", x - 18 + k * 5, y - 42 + (k % 3), 7, 9);
      for (let k = 0; k < 4; k++) {
        rect(g, "#7a3a8c", x - 14 + k * 8, y - 34, 6, 7);
        rect(g, "#a860b4", x - 13 + k * 8, y - 27, 4, 5);
      }
      break;
    case "schild":
      beam("#7a8090", 46);
      rect(g, "#fffdf0", x - 18, y - 46, 36, 24);
      rect(g, "#2f6ab0", x - 17, y - 45, 34, 22);
      rect(g, "#fffdf0", x - 11, y - 41, 14, 2);
      rect(g, "#fffdf0", x - 11, y - 36, 20, 2);
      for (let k = 0; k < 4; k++) rect(g, "#ffe27a", x - 4 + k, y - 31 + k, 8 - k * 2, 1);
      break;
    case "girlande":
      beam("#d8405c", 46);
      for (let k = 0; k < 9; k++) {
        const h = y - 42 + Math.sin((k / 8) * Math.PI) * 10;
        rect(g, "#fff0dc", x - 16 + k * 4, h, 4, 1);
        for (let r = 0; r < 7; r++) rect(g, ["#ff5a4a", "#ffe27a", "#5ad0c4"][k % 3]!, x - 16 + k * 4 + r / 4, h + 1 + r, 4 - r / 2, 1);
      }
      break;
    case "zapfen":
      beam("#6890b4", 46);
      rect(g, "#ffffff", x - 20, y - 48, 40, 6);
      for (let k = 0; k < 8; k++) for (let r = 0; r < 12 + ((k * 5) % 9); r++) rect(g, r % 5 ? "#c8ecff" : "#ffffff", x - 16 + k * 4 + r / 9, y - 42 + r, 4 - r / 6, 1);
      break;
    case "netz":
      rect(g, "#5a4650", x, 0, 1, y - 46);
      for (let k = 0; k < 5; k++) disc(g, x - 9 + (k % 3) * 9, y - 36 + Math.floor(k / 3) * 7, 6, k % 2 ? "#7ab0c0" : "#a8ccd0");
      for (let k = 0; k < 7; k++) rect(g, "#5a4650", x - 15 + k * 5, y - 44, 1, 20);
      for (let k = 0; k < 4; k++) rect(g, "#5a4650", x - 15, y - 42 + k * 6, 31, 1);
      break;
    case "fass":
    case "schneeball":
    case "reifen": {
      const [rim, face] = o.kind === "fass" ? ["#5a3018", "#b87840"] : o.kind === "reifen" ? ["#241c28", "#8a8490"] : ["#c0dcf0", "#ffffff"];
      disc(g, x, y - 7, 7, rim!);
      disc(g, x, y - 7, o.kind === "reifen" ? 3 : 5, face!);
      rect(g, rim!, x + Math.cos(spin) * 3 - 1, y - 8 - Math.sin(spin) * 3, 2, 2);
      break;
    }
    case "steppe": {
      const up = Math.abs(Math.sin(o.x / 14)) * 3;
      ring(g, x, y - 7 - up, 6, "#a87c3c", 1);
      ring(g, x + (spin % 3), y - 7 - up, 4, "#c89a50", 1);
      ring(g, x, y - 8 - up, 2, "#7a5424", 1);
      break;
    }
    case "loch":
      rect(g, "#1b1420", x - 10, y, 20, 4);
      rect(g, "#1b1420", x - 7, y + 4, 14, 2);
      rect(g, "#fffdf0", x - 12, y, 2, 1);
      rect(g, "#fffdf0", x + 10, y, 2, 1);
      if (time % 40 < 24) for (const dx of [-14, 13]) {
        rect(g, "#ff6a2c", x + dx, y - 6, 2, 6);
        rect(g, "#fffdf0", x + dx, y - 4, 2, 2);
      }
      break;
    case "voegel":
      for (let k = 0; k < 4; k++) drawBird(g, x - 14 + k * 9, y - 52 + (k % 2) * 7 + Math.sin(time / 10 + k) * 2, time + k * 5);
      break;
    case "looping":
      ring(g, x + LOOP_SHIFT / 2, y - LOOP_R, LOOP_R + 4, "#a83050", 4);
      ring(g, x + LOOP_SHIFT / 2, y - LOOP_R, LOOP_R + 2, "#ffe27a", 2);
      for (let k = 0; k < 12; k++) rect(g, (k + Math.floor(time / 8)) % 3 ? "#fff0dc" : "#ff5a4a", x + LOOP_SHIFT / 2 + Math.cos(k * 0.5236) * (LOOP_R + 6) - 2, y - LOOP_R + Math.sin(k * 0.5236) * (LOOP_R + 6) - 2, 4, 4);
      break;
    case "baum":
    case "tanne":
    case "palme":
    case "meteor":
      drawFalling(g, o, time);
      break;
  }
}

/** Steht rechts von seinem Platz, knarrt und legt sich quer über die Straße; der Meteor kommt von oben. */
function drawFalling(g: CanvasRenderingContext2D, o: Thing, time: number): void {
  const { x, y } = o;
  const f = (o.fall ?? 0) / TREE_FALL;
  if (o.kind === "meteor") {
    if (f < 1) {
      if (time % 8 < 5) rect(g, "#ff7a52", x - 10, y - 1, 20, 2);
      if (!f) return;
      const [mx, my] = [x + (1 - f) * 150, y - 8 - (1 - f) * 200];
      for (let k = 1; k < 9; k++) rect(g, k % 2 ? "#ffe27a" : "#ff7a52", mx + k * 6 - 3, my - k * 8 - 3, 9 - k, 9 - k);
      disc(g, mx, my, 7, "#8c5a4a");
      return;
    }
    disc(g, x, y - 5, 8, "#8c5a4a");
    rect(g, "#c88a6a", x - 4, y - 11, 5, 2);
    rect(g, time % 20 < 10 ? "#ff7a52" : "#a84a34", x, y - 5, 3, 3);
    return;
  }
  const lying = f >= 1;
  if (f > 0 && f < 1 && time % 8 < 4) rect(g, "#ff7a52", x - 12, y - 1, 24, 2);
  g.save();
  g.translate(Math.round(x + 24), Math.round(y - (lying ? 5 : 0)));
  g.rotate(-(f * f) * (Math.PI / 2));
  if (o.kind === "palme") palm(g, 0, 0, 40, "#a87040", "#5a9a4c");
  else {
    rect(g, "#6b4226", -3, -20, 6, 20);
    if (o.kind === "baum") for (const [dx, dy, r, c] of [[-5, -28, 8, "#4a8a3c"], [5, -30, 8, "#5a9c48"], [0, -37, 8, "#74b45c"]] as const) disc(g, dx, dy, r, c);
    else for (let k = 0; k < 34; k++) rect(g, k % 9 < 2 ? "#e8f4f8" : "#3a7a54", -k * 0.22 - (k % 9) * 0.7, -46 + k, k * 0.44 + (k % 9) * 1.4 + 1, 1);
  }
  g.restore();
}

function drawBird(g: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  rect(g, "#e8e4f0", x - 3, y, 7, 3);
  rect(g, "#8c88a4", x + 3, y - 2, 3, 3);
  rect(g, "#f08a2c", x - 5, y + 1, 2, 1);
  rect(g, "#8c88a4", x - 1, time % 14 < 7 ? y - 4 : y + 2, 3, 4);
}
