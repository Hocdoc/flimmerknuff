import { t } from "../i18n";
import { angleTo, clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { big, hop, smoke } from "../finale";
import { drawNumber, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 3;
export const LAPS = 4;
/** Halbe Breite der gemähten Bahn. */
const ROAD = 17;
const TOP_SPEED = 1.75;
/** Im hohen Gras geht es zäh voran. */
const GRASS_SPEED = 0.8;
const POWER = 0.045;
const STEER = 0.062;
const TURBO_TIME = 50;
const TURBO_SPEED = 2.7;
const TURBOS = 3;
const SPIN_TIME = 45;
/** Stützpunkte der Mittellinie nach der Glättung. */
export const SAMPLES = 160;
const READY = 150;
/** Vollgas-Anteil und Schlenker des Computers. */
const BOTS = [
  { gas: 0.8, sway: 9, turbo: 0.002 },
  { gas: 0.9, sway: 6, turbo: 0.006 },
  { gas: 1, sway: 3, turbo: 0.012 },
] as const;

/** Ecken der Strecken im Uhrzeigersinn, gestartet wird beim ersten Punkt in Richtung des zweiten. */
export const TRACKS: { name: string; points: [number, number][] }[] = [
  { name: t("Vorgarten", "Front Yard"), points: [[130, 30], [230, 30], [288, 60], [288, 180], [230, 210], [90, 210], [32, 180], [32, 60], [70, 32]] },
  { name: t("Bohnenbeet", "Bean Patch"), points: [[90, 30], [240, 30], [290, 60], [270, 110], [190, 118], [190, 150], [280, 170], [270, 210], [80, 210], [32, 170], [32, 60]] },
  { name: t("Schneckenhaus", "Snail Shell"), points: [[120, 28], [250, 30], [292, 80], [280, 190], [210, 212], [160, 190], [165, 130], [215, 110], [190, 78], [110, 84], [100, 150], [90, 208], [40, 200], [28, 110], [50, 40]] },
  { name: t("Gartenzwergkurs", "Gnome Run"), points: [[60, 30], [130, 34], [160, 80], [200, 34], [270, 34], [292, 90], [240, 130], [290, 180], [250, 212], [170, 190], [90, 212], [32, 180], [70, 126], [28, 80]] },
  { name: t("Teichrunde", "Pond Loop"), points: [[150, 30], [270, 40], [290, 110], [230, 140], [240, 205], [150, 210], [110, 160], [40, 200], [28, 120], [80, 90], [70, 36]] },
];

const MOWERS = TEAM.map((c, i) => new Sprite(["..kk....kk...", "..kk....kk...", "ggggtttttt...", "gggttttttttt.", "ggffttttwwtt.", "ghhhfkttwwttt", "ghhhfkttwwttt", "ggffttttwwtt.", "gggttttttttt.", "ggggtttttt...", "..kk....kk...", "..kk....kk..."], { k: "#2a1420", g: "#4a4358", t: c, f: "#f0b98a", h: i ? "#ffe27a" : "#8a4a1c", w: i ? "#9dbcff" : "#ff9a7d" }));
/** Von der Seite, für die Schlussszene. */
const SIDE = TEAM.map((c) => new Sprite(["....hhhh........", "...hhhhhh.......", "....ffff........", "....fkfk........", "....ffff..k.....", "...tttt..k......", "...ttttfkk......", "gg.tttt..tttttt.", "gggppppptttttttt", "ggtttttttttttwwt", ".tkkkttttttkkktt", "..kwk......kwk..", "..kkk......kkk.."], { h: "#e0b040", f: "#f0b98a", k: "#2a1420", t: c, p: "#3b3450", g: "#4a4358", w: "#ffe27a" }));
const GNOME = new Sprite(["...r...", "..rrr..", ".rrrrr.", ".fffff.", ".wwwww.", ".bwwwb.", ".bbwbb.", ".bbbbb.", ".kk.kk."], { r: "#d4301c", f: "#f0b98a", w: "#fffdf0", b: "#2350b8", k: "#2a1420" });

interface Mower { x: number; y: number; vx: number; vy: number; a: number; at: number; lap: number; turbo: number; turbos: number; spin: number; fired: boolean }
interface Spot { x: number; y: number }

/** Glatte geschlossene Linie durch die Ecken, in gleichen Abständen abgetastet. */
export function smooth(points: readonly [number, number][]): Spot[] {
  const fine: Spot[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((d) => points[(i + d + n) % n]!) as [[number, number], [number, number], [number, number], [number, number]];
    for (let k = 0; k < 24; k++) {
      const u = k / 24;
      const at = (c: 0 | 1) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u);
      fine.push({ x: at(0), y: at(1) });
    }
  }
  const length = [0];
  fine.forEach((p, i) => length.push(length[i]! + Math.hypot(fine[(i + 1) % fine.length]!.x - p.x, fine[(i + 1) % fine.length]!.y - p.y)));
  let k = 0;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const want = (length.at(-1)! * i) / SAMPLES;
    while (length[k + 1]! < want) k++;
    return fine[k]!;
  });
}

export class Rasenrowdys implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  line: Spot[] = [];
  mowers: [Mower, Mower];
  puddles: Spot[] = [];
  cans: (Spot & { gone: number })[] = [];
  private track = -1;
  private unseen: number[] = [];
  private ready = READY;
  private over = 0;
  private tick = 0;
  private lawn: HTMLCanvasElement | null = null;
  private marks: Spot[] = [];
  private fx = new Particles();
  private sway = [0, 0];

  constructor(private o: GameOptions) {
    this.mowers = [this.mower(0), this.mower(1)];
    this.startRace();
  }

  get hud(): Hud {
    const lap = clamp(Math.max(this.mowers[0].lap, this.mowers[1].lap) + 1, 1, LAPS);
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${TRACKS[this.track]!.name}, ${t("Runde", "lap")} ${lap}/${LAPS}` };
  }

  private mower(i: number): Mower {
    const [p, q] = [this.line[0] ?? { x: 0, y: 0 }, this.line[1] ?? { x: 1, y: 0 }];
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    const side = i ? 8 : -8;
    return { x: p.x - Math.sin(a) * side, y: p.y + Math.cos(a) * side, vx: 0, vy: 0, a, at: 0, lap: 0, turbo: 0, turbos: TURBOS, spin: 0, fired: true };
  }

  private startRace(): void {
    if (!this.unseen.length) this.unseen = TRACKS.map((_, i) => i).filter((i) => i !== this.track);
    this.track = this.unseen.splice(this.track < 0 ? 0 : Math.floor(this.o.random() * this.unseen.length), 1)[0]!;
    this.line = smooth(TRACKS[this.track]!.points);
    this.lawn = null;
    this.marks = [];
    this.mowers = [this.mower(0), this.mower(1)];
    const spot = (from: number) => {
      const p = this.line[Math.floor((from + this.o.random() * 0.12) * SAMPLES) % SAMPLES]!;
      return { x: p.x + (this.o.random() - 0.5) * 18, y: p.y + (this.o.random() - 0.5) * 18 };
    };
    this.puddles = [spot(0.22), spot(0.52), spot(0.8)];
    this.cans = [spot(0.36), spot(0.66)].map((s) => ({ ...s, gone: 0 }));
    this.ready = READY;
    this.over = 0;
  }

  /** Nächster Punkt der Mittellinie und Abstand dorthin. */
  private nearest(x: number, y: number): { at: number; d: number } {
    let at = 0;
    let least = Infinity;
    this.line.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < least) {
        least = d;
        at = i;
      }
    });
    return { at, d: Math.sqrt(least) };
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    if (this.ready > 0) {
      if (this.ready % 50 === 0) this.o.sound("tick");
      if (--this.ready === 0) this.o.sound("whistle");
      this.mowers.forEach((m, i) => (m.fired = inputs[i as PlayerIndex].fire));
      return;
    }
    if (this.over > 0) {
      if (--this.over > 0) return;
      if (Math.max(...this.score) >= GOAL) this.result = duelResult(this.score, this.o.players);
      else this.startRace();
      return;
    }
    this.mowers.forEach((m, i) => this.drive(m, inputs[i as PlayerIndex]));
    this.bump();
    if (this.tick % 9 === 0) this.o.sound("mow");
    const done = this.mowers.map((m) => m.lap >= LAPS);
    if (!done[0] && !done[1]) return;
    // Beide im selben Schritt: Wer weiter ist, war schneller.
    const winner = done[0] && (!done[1] || this.mowers[0].at >= this.mowers[1].at) ? 0 : 1;
    this.score[winner]++;
    this.over = 110;
    const m = this.mowers[winner];
    this.fx.burst(m.x, m.y, ["#ffe27a", "#ffffff", TEAM[winner]], 50, 3);
    this.o.sound("pick");
  }

  private drive(m: Mower, input: PlayerInput): void {
    let gas = 0;
    if (m.spin > 0) m.spin--;
    else if (input.analog) {
      const power = Math.min(1, Math.hypot(input.x, input.y));
      if (power > 0.2) {
        const diff = angleTo(m.a, Math.atan2(input.y, input.x));
        m.a += clamp(diff, -STEER * 1.2, STEER * 1.2);
        gas = Math.abs(diff) > 1.8 ? 0.3 : power;
      }
    } else {
      m.a += input.x * STEER;
      gas = input.y < 0 ? 1 : input.y > 0 ? -0.5 : 0;
    }
    if (input.fire && !m.fired && m.turbos > 0 && m.turbo === 0 && m.spin === 0) {
      m.turbo = TURBO_TIME;
      m.turbos--;
      this.o.sound("burn");
    }
    m.fired = input.fire;
    if (m.turbo > 0) {
      m.turbo--;
      gas = 1;
    }
    const { at, d } = this.nearest(m.x, m.y);
    const most = (m.turbo > 0 ? TURBO_SPEED : TOP_SPEED) * (d > ROAD + 2 && m.turbo === 0 ? GRASS_SPEED / TOP_SPEED : 1);
    m.vx += Math.cos(m.a) * gas * POWER * (m.turbo > 0 ? 2 : 1);
    m.vy += Math.sin(m.a) * gas * POWER * (m.turbo > 0 ? 2 : 1);
    // Seitwärts bremsen die Räder stärker als vorwärts: so rutscht er durch Kurven.
    const along = m.vx * Math.cos(m.a) + m.vy * Math.sin(m.a);
    const across = -m.vx * Math.sin(m.a) + m.vy * Math.cos(m.a);
    const grip = m.spin > 0 ? 0.985 : 0.87;
    const roll = along > most ? 0.94 : gas ? 1 : 0.975;
    m.vx = Math.cos(m.a) * along * roll - Math.sin(m.a) * across * grip;
    m.vy = Math.sin(m.a) * along * roll + Math.cos(m.a) * across * grip;
    m.x += m.vx;
    m.y += m.vy;
    if (m.x < 9 || m.x > W - 9) {
      m.x = clamp(m.x, 9, W - 9);
      m.vx *= -0.4;
    }
    if (m.y < 9 || m.y > H - 9) {
      m.y = clamp(m.y, 9, H - 9);
      m.vy *= -0.4;
    }
    if (Math.abs(across) > 0.45 && this.tick % 3 === 0) {
      this.marks.push({ x: m.x, y: m.y });
      if (this.marks.length > 260) this.marks.shift();
    }
    if (d > ROAD && Math.hypot(m.vx, m.vy) > 0.4 && this.tick % 5 === 0) this.fx.burst(m.x, m.y, ["#8cc466", "#4a8a3a"], 2, 1);
    // Fortschritt nur in kleinen Stücken, sonst zählte Querfeldein oder Rückwärtsfahren.
    const step = ((at - m.at + SAMPLES * 1.5) % SAMPLES) - SAMPLES / 2;
    if (Math.abs(step) < SAMPLES * 0.22) {
      if (m.at + step >= SAMPLES) m.lap++;
      if (m.at + step < 0) m.lap--;
      m.at = at;
    }
    if (m.spin === 0 && m.turbo === 0 && this.puddles.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < 8) && Math.hypot(m.vx, m.vy) > 0.7) {
      m.spin = SPIN_TIME;
      this.o.sound("slide");
    }
    if (m.spin > 0) m.a += 0.28 * (m.spin / SPIN_TIME);
    for (const c of this.cans) {
      if (c.gone > 0 || Math.hypot(c.x - m.x, c.y - m.y) > 13) continue;
      c.gone = 700;
      m.turbos++;
      this.fx.burst(c.x, c.y, ["#ffe27a", "#ffffff"], 14, 1.6);
      this.o.sound("pick");
    }
    for (const c of this.cans) if (c.gone > 0) c.gone -= 0.5; // beide Mäher zählen mit
  }

  private bump(): void {
    const [a, b] = this.mowers;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= 13) return;
    const nx = dx / d;
    const ny = dy / d;
    const gap = (13 - d) / 2;
    a.x -= nx * gap;
    a.y -= ny * gap;
    b.x += nx * gap;
    b.y += ny * gap;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    const push = closing * 0.9;
    a.vx -= push * nx;
    a.vy -= push * ny;
    b.vx += push * nx;
    b.vy += push * ny;
    if (closing > 0.4) this.o.sound("clang");
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.mowers[player];
    const level = BOTS[this.o.skill];
    const { random } = this.o;
    if (this.tick % 40 === 0) this.sway[player] = (random() - 0.5) * 2 * level.sway;
    const ahead = (n: number) => this.line[(me.at + n) % SAMPLES]!;
    const far = 7 + Math.round(Math.hypot(me.vx, me.vy) * 3);
    const p = ahead(far);
    const q = ahead(far + 2);
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    let side = this.sway[player]!;
    // Pfützen auf der weiteren Seite umfahren.
    const oil = this.puddles.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < 20);
    if (oil && random() < 0.97) side = -Math.sign((oil.x - p.x) * -Math.sin(a) + (oil.y - p.y) * Math.cos(a)) * 12;
    const goal = Math.atan2(p.y + Math.cos(a) * side - me.y, p.x - Math.sin(a) * side - me.x);
    const turn = Math.abs(angleTo(me.a, goal));
    const gas = level.gas * (turn > 0.7 ? 0.75 : 1);
    const straight = Math.abs(angleTo(a, Math.atan2(ahead(far + 14).y - q.y, ahead(far + 14).x - q.x))) < 0.25;
    return { x: Math.cos(goal) * gas, y: Math.sin(goal) * gas, fire: straight && turn < 0.2 && random() < level.turbo * 4, analog: true };
  }

  /** Siegerehrung zwischen Gartenzwergen, der Verlierer schiebt seinen qualmenden Mäher. */
  ending(g: CanvasRenderingContext2D, time: number): void {
    const winner = this.score[0] > this.score[1] ? 0 : 1;
    rect(g, "#8fd0e8", 0, 0, W, 130);
    for (let i = 0; i < 9; i++) {
      rect(g, "#fffdf0", i * 38 - 4, 92, 26, 50);
      rect(g, "#fffdf0", i * 38 + 2, 86, 14, 6);
      rect(g, "#d9d2c2", i * 38 + 18, 92, 4, 50);
    }
    rect(g, "#fffdf0", 0, 106, W, 6);
    for (let k = 0; k < 6; k++) rect(g, k % 2 ? "#6fa84e" : "#85bd60", 0, 130 + k * 19, W, 19);
    rect(g, "#a8602a", W / 2 - 60, 176, 120, 34);
    rect(g, "#c98044", W / 2 - 60, 176, 120, 5);
    drawNumber(g, 1, W / 2, 195, 4, "#fffdf0");
    big(g, SIDE[winner]!, W / 2, 178 - hop(time, 16), 5, { flip: winner === 1 });
    for (let i = 0; i < 6; i++) big(g, GNOME, 24 + i * 54 + (i > 2 ? 12 : -8), 232 - hop(time, 9, i), 2.4);
    const x = ((time * 0.7) % (W + 100)) - 50;
    big(g, SIDE[1 - winner]!, x, 158, 2, { steps: 1 });
    smoke(g, x + 8, 132, time);
  }

  /** Rasen und Bahn ändern sich im Rennen nicht: einmal malen, dann nur kopieren. */
  private paintLawn(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    rect(g, "#4f8a3a", 0, 0, W, H);
    for (let i = 0; i < 700; i++) rect(g, i % 2 ? "#6aa84a" : "#3f7530", (i * 83) % W, (i * 47 + Math.floor(i / 7)) % H, 1, 4);
    const band = (color: string, r: number) => this.line.forEach((p) => {
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.sqrt(r * r - dy * dy);
        rect(g, color, p.x - half, p.y + dy, half * 2, 1);
      }
    });
    band("#fffdf0", ROAD + 2);
    band("#a4cf6c", ROAD);
    // Mähstreifen quer zur Fahrt
    this.line.forEach((p, i) => {
      if (i % 8 > 3) return;
      const q = this.line[(i + 1) % SAMPLES]!;
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      for (let d = -ROAD + 2; d < ROAD - 1; d += 1) rect(g, "#b6dc80", p.x - Math.sin(a) * d - 2, p.y + Math.cos(a) * d - 2, 4, 4);
    });
    const [p, q] = [this.line[0]!, this.line[1]!];
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    for (let d = -ROAD; d < ROAD; d += 4) for (const row of [0, 1]) rect(g, (d / 4 + row) & 1 ? "#2a1420" : "#fffdf0", p.x - Math.sin(a) * (d + 2) + Math.cos(a) * (row * 4 + 8) - 2, p.y + Math.cos(a) * (d + 2) + Math.sin(a) * (row * 4 + 8) - 2, 4, 4);
    // Zwerge, Beete und Büsche nur dort, wo keine Bahn ist
    for (let i = 0; i < 90; i++) {
      const x = 14 + ((i * 0.618034) % 1) * (W - 28);
      const y = 14 + ((i * 0.7548777) % 1) * (H - 28);
      if (this.nearest(x, y).d < ROAD + 13) continue;
      if (i % 9 === 0) GNOME.draw(g, x, y);
      else if (i % 4 === 0) {
        rect(g, "#2f6a2c", x - 6, y - 4, 13, 9);
        rect(g, "#4a9a44", x - 5, y - 5, 10, 6);
      } else {
        rect(g, "#2f6a2c", x, y, 1, 4);
        rect(g, ["#ff7a9a", "#ffe27a", "#ffffff"][i % 3]!, x - 1, y - 2, 3, 3);
      }
    }
    return c;
  }

  draw(g: CanvasRenderingContext2D): void {
    this.lawn ??= this.paintLawn();
    g.drawImage(this.lawn, 0, 0);
    for (const m of this.marks) rect(g, "#86b052", m.x - 1, m.y - 1, 3, 3);
    for (const p of this.puddles) {
      rect(g, "#2a2433", p.x - 7, p.y - 3, 14, 7);
      rect(g, "#2a2433", p.x - 5, p.y - 5, 9, 11);
      rect(g, "#6a5a9a", p.x - 3, p.y - 2, 4, 2);
      rect(g, "#4a9a9a", p.x + 1, p.y + 1, 3, 2);
    }
    for (const c of this.cans) {
      if (c.gone > 0) continue;
      const bob = Math.floor(this.tick / 14) % 2;
      rect(g, "#8a1f10", c.x - 5, c.y - 5 + bob, 10, 11);
      rect(g, "#e84a2c", c.x - 5, c.y - 5 + bob, 9, 10);
      rect(g, "#ffe27a", c.x - 3, c.y - 2 + bob, 5, 4);
      rect(g, "#2a1420", c.x - 3, c.y - 7 + bob, 4, 2);
    }
    this.mowers.forEach((m, i) => {
      if (m.turbo > 0) for (let k = 0; k < 3; k++) rect(g, k % 2 ? "#ffe27a" : "#ff7a2c", m.x - Math.cos(m.a) * (8 + k * 3) - 2, m.y - Math.sin(m.a) * (8 + k * 3) - 2, 5 - k, 5 - k);
      MOWERS[i]!.draw(g, m.x, m.y, { steps: Math.round((m.a / (2 * Math.PI)) * 32) });
      // Turbo-Vorrat am unteren Rand
      for (let k = 0; k < Math.min(m.turbos, 6); k++) {
        const x = i ? W - 8 - k * 7 : 4 + k * 7;
        rect(g, "#fffdf0", x - 1, H - 10, 6, 8);
        rect(g, TEAM[i]!, x, H - 9, 4, 6);
      }
    });
    this.fx.draw(g);
    if (this.ready > 0) {
      const n = Math.ceil(this.ready / 50);
      drawNumber(g, n, W / 2 + 3, H / 2 + 3, 12, "#2a1420");
      drawNumber(g, n, W / 2, H / 2, 12, "#fffdf0");
    } else if (this.over > 0 || this.result) for (const [i, x] of [[0, W / 2 - 50], [1, W / 2 + 50]] as const) {
      for (const d of [-3, 3]) drawNumber(g, this.score[i], x + d, H / 2, 11, "#fffdf0");
      drawNumber(g, this.score[i], x, H / 2, 11, TEAM[i]);
    }
  }
}
