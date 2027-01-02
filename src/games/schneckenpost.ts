import { t } from "../i18n";
import { H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop } from "../finale";
import { disc, drawNumber, FineBackdrop, Particles, pill, rect, TEAM } from "../gfx";
import { at, fade, INK, line, pose, shape, type G } from "../vector";
import { ROOMS } from "./schneckenpost.karten";

/** Zimmer sind 9 × 9 Felder, der Rand besteht aus Regalen. */
export const SIZE = 9;
/** Schritte für ein Feld. */
const STEP = 9;
/** Zeit je Zug der Lösung und Grundzeit, in Sekunden; je Schwierigkeit. */
const TIME = [
  { base: 120, move: 2.6 },
  { base: 75, move: 1.8 },
  { base: 45, move: 1.1 },
] as const;
/** So lange hat die langsamere Schnecke noch, wenn die andere fertig ist. */
const LATE = 60 * 30;
const PAUSE = 100;
const DIRS = { R: [1, 0], L: [-1, 0], D: [0, 1], U: [0, -1] } as const;
type Dir = keyof typeof DIRS;

const PLACES = [
  { name: t("Postamt", "Post Office"), floor: ["#e9d7a8", "#dfc993"], shelf: "#9a6238", wall: "#c98a4c" },
  { name: t("Glashaus", "Greenhouse"), floor: ["#cfe0a4", "#bed391"], shelf: "#3f7a44", wall: "#7fb35c" },
  { name: t("Pilzkeller", "Mushroom Cellar"), floor: ["#cdbfd4", "#bcacc6"], shelf: "#5a4070", wall: "#8a6aa4" },
  { name: t("Nachtschalter", "Night Counter"), floor: ["#8ea4c8", "#7f95bb"], shelf: "#2c3a68", wall: "#5068a0" },
] as const;

interface Desk {
  /** Felder der Schnecke und der Pakete. */
  at: number;
  boxes: number[];
  dir: Dir;
  /** Alle Züge, zum Zurücknehmen: Richtung und ob ein Paket mitging. */
  past: { dir: Dir; pushed: boolean; face: Dir }[];
  /** 0..STEP, läuft beim Kriechen herunter. */
  move: number;
  from: number;
  pushing: number;
  undo: number;
  done: boolean;
  trail: number[];
}

export class Schneckenpost implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  level: number;
  desks: Desk[] = [];
  walls: boolean[] = [];
  goals: number[] = [];
  /** Verbleibende Schritte für dieses Zimmer. */
  left = 0;
  private wait = 0;
  private tick = 0;
  private way = "";
  private back = new FineBackdrop();
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.level = o.start ?? 1;
    this.load();
  }

  get reached(): number {
    return this.level;
  }

  get hud(): Hud {
    const s = Math.ceil(this.left / 60);
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: null, middle: this.desks.some((d) => !d.done && d.boxes.some((b) => this.stuck(b))) ? t("Feuer = zurück", "Fire = undo") : `${this.place.name} ${this.level}`, clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
  }

  private get place() {
    return PLACES[Math.floor((this.level - 1) / 6) % PLACES.length]!;
  }

  /** Aus einem Eck ohne Zielfeld bringt man ein Paket nie mehr heraus. */
  stuck(b: number): boolean {
    return !this.goals.includes(b) && (this.walls[b - 1]! || this.walls[b + 1]!) && (this.walls[b - SIZE]! || this.walls[b + SIZE]!);
  }

  private load(): void {
    const room = ROOMS[(this.level - 1) % ROOMS.length]!;
    const lap = Math.floor((this.level - 1) / ROOMS.length);
    // Ab der zweiten Runde sind die Zimmer gespiegelt und die Zeit wird knapper.
    const mirrored = lap % 2 === 1;
    const text = room.rows.map((r) => (mirrored ? [...r].reverse().join("") : r)).join("");
    this.way = mirrored ? room.way.replace(/[LR]/g, (c) => (c === "L" ? "R" : "L")) : room.way;
    const all = (chars: string) => [...text].flatMap((c, i) => (chars.includes(c) ? [i] : []));
    this.walls = [...text].map((c) => c === "#");
    this.goals = all("o*+");
    const start = all("@+")[0]!;
    this.desks = Array.from({ length: this.o.players }, () => ({ at: start, boxes: all("$*"), dir: "D", past: [], move: 0, from: start, pushing: -1, undo: 0, done: false, trail: [start] }));
    const { base, move } = TIME[this.o.skill];
    this.left = Math.round((60 * (base + this.way.length * move)) / (1 + lap * 0.25));
    this.wait = 0;
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    if (this.wait > 0) {
      if (--this.wait > 0) return;
      this.level++;
      this.load();
      return;
    }
    this.desks.forEach((d, i) => !d.done && this.crawl(d, i as PlayerIndex, inputs[i as PlayerIndex]));
    if (this.desks.every((d) => d.done)) return void (this.wait = PAUSE);
    this.left--;
    if (this.left > 0 && this.left <= 600 && this.left % 60 === 0) this.o.sound("warn");
    if (this.left > 0) return;
    // War wenigstens eine Schnecke pünktlich, geht die Post weiter.
    if (this.desks.some((d) => d.done)) this.wait = PAUSE;
    else this.result = pointsResult(t("Annahmeschluss!", "The post office is closed!"), this.score, this.o.players, t(`bis Zimmer ${this.level}`, `reached room ${this.level}`));
  }

  private crawl(d: Desk, i: PlayerIndex, input: PlayerInput): void {
    if (d.move > 0 && --d.move > 0) return;
    if (d.pushing >= 0) {
      if (this.goals.includes(d.pushing)) {
        this.fx.burst(...this.middle(i, d.pushing), ["#ffe27a", "#ffffff"], 14, 1.6);
        this.o.sound("pick");
      }
      d.pushing = -1;
      if (d.boxes.every((b) => this.goals.includes(b))) return this.finish(d, i);
    }
    if (input.fire) {
      // Gedrückt halten spult immer schneller zurück.
      if (d.undo === 0 || (d.undo > 18 && d.undo % (d.undo > 90 ? 2 : 5) === 0)) this.takeBack(d);
      d.undo++;
      return;
    }
    d.undo = 0;
    const dir: Dir | null = Math.max(Math.abs(input.x), Math.abs(input.y)) < 0.5 ? null : Math.abs(input.x) > Math.abs(input.y) ? (input.x > 0 ? "R" : "L") : input.y > 0 ? "D" : "U";
    if (dir) this.go(d, dir);
  }

  go(d: Desk, dir: Dir): void {
    const [dx, dy] = DIRS[dir];
    const step = dx + dy * SIZE;
    const face = d.dir;
    d.dir = dir;
    const to = d.at + step;
    const box = d.boxes.indexOf(to);
    if (this.walls[to] || (box >= 0 && (this.walls[to + step] || d.boxes.includes(to + step)))) return;
    if (box >= 0) {
      d.boxes[box] = to + step;
      d.pushing = to + step;
      this.o.sound("slide");
    } else d.pushing = -1;
    d.past.push({ dir, pushed: box >= 0, face });
    d.from = d.at;
    d.at = to;
    d.move = STEP;
    d.trail.push(to);
    if (d.trail.length > 14) d.trail.shift();
  }

  private takeBack(d: Desk): void {
    const last = d.past.pop();
    if (!last) return;
    const [dx, dy] = DIRS[last.dir];
    const step = dx + dy * SIZE;
    if (last.pushed) d.boxes[d.boxes.indexOf(d.at + step)] = d.at;
    d.at -= step;
    d.from = d.at;
    d.dir = last.face;
    d.trail.pop();
    this.o.sound("tick");
  }

  private finish(d: Desk, i: PlayerIndex): void {
    d.done = true;
    const first = !this.desks.some((x) => x !== d && x.done);
    const points = 200 + this.level * 50 + Math.floor(this.left / 60) * 5 + (first && this.o.players === 2 ? 300 : 0);
    this.score[i] += points;
    this.fx.points(...this.middle(i, d.at), points);
    for (const b of d.boxes) this.fx.burst(...this.middle(i, b), [TEAM[i], "#ffe27a", "#ffffff"], 20, 2.4);
    this.o.sound("level");
    if (first) this.left = Math.min(this.left, LATE);
  }

  bot(player: PlayerIndex): PlayerInput {
    const d = this.desks[player];
    const still = { x: 0, y: 0, fire: false, analog: true };
    if (!d || d.done) return still;
    const n = d.past.length;
    // Wer vom Lösungsweg abgekommen ist, nimmt Züge zurück.
    if (d.past.some((p, k) => p.dir !== this.way[k])) return { ...still, fire: this.tick % 4 === 0 };
    // Zwischendurch überlegt die Schnecke.
    if ((this.tick + player * 9) % 70 < [34, 20, 6][this.o.skill]! || n >= this.way.length) return still;
    const [x, y] = DIRS[this.way[n] as Dir];
    return { ...still, x, y };
  }

  private get cell(): number {
    return this.o.players === 2 ? 17 : 24;
  }
  private left0(i: number): number {
    return this.o.players === 2 ? (i ? 163.5 : 3.5) : (W - SIZE * 24) / 2;
  }
  private get top(): number {
    return this.o.players === 2 ? 48 : 12;
  }
  private middle(i: number, c: number): [number, number] {
    return [this.left0(i) + ((c % SIZE) + 0.5) * this.cell, this.top + (Math.floor(c / SIZE) + 0.5) * this.cell];
  }

  /** Die Schnecke bringt das letzte Paket an die Haustür. */
  ending(g: G, time: number, happy: boolean): void {
    g.fillStyle = fade(g, 0, 0, 0, 190, "#f7b267", "#f9dcae");
    g.fillRect(0, 0, W, H);
    disc(g, "#fff3c4", 70, 70, 26);
    shape(g, "#7fb35c", "M0 190Q80 150 170 184T320 168V240H0z");
    shape(g, "#5c9448", "M0 206Q120 184 320 204V240H0z");
    at(g, 226, 110, () => {
      shape(g, "#d4584c", "M-10 34L32 -4L74 34z", INK, 1.4);
      shape(g, "#fff3d8", "M-2 34h68v62h-68z", INK, 1.4);
      shape(g, "#8a5a3a", "M22 52q12 -12 24 0v44h-24z", INK, 1.2);
      disc(g, "#ffe27a", 41, 76, 2);
    });
    const two = this.o.players === 2;
    for (const i of two ? [1, 0] : [0]) {
      const x = Math.min(170 - i * 84, -60 - i * 50 + time * 1.3);
      drawSnail(g, x, 212 - (happy ? hop(time, 8, i) : 0), 3, i as PlayerIndex, "R", time);
      drawParcel(g, x + 25, 168 - (happy ? hop(time, 8, i) : 0), 1.5, true);
    }
  }

  draw(g: G): void {
    const c = this.cell;
    this.back.draw(g, this.level, (b) => {
      b.fillStyle = fade(b, 0, 0, W, H, this.place.wall, this.place.shelf);
      b.fillRect(0, 0, W, H);
      for (let k = 0; k < 60; k++) {
        b.globalAlpha = 0.08;
        disc(b, "#ffffff", (k * 83) % W, (k * 47) % H, 3 + (k % 4));
      }
      b.globalAlpha = 1;
      this.desks.forEach((_, i) => this.paintRoom(b, this.left0(i), this.top, c, i));
    });
    this.desks.forEach((d, i) => {
      const f = d.move / STEP;
      const [dx, dy] = DIRS[d.dir];
      // Schleimspur
      g.globalAlpha = 0.45;
      d.trail.forEach((p, k) => {
        const [x, y] = this.middle(i, p);
        if (k < d.trail.length - 1) line(g, "#eafff0", c * 0.2 * ((k + 2) / d.trail.length), [x, y + c * 0.25], [this.middle(i, d.trail[k + 1]!)[0] - (k === d.trail.length - 2 ? dx * f * c : 0), this.middle(i, d.trail[k + 1]!)[1] + c * 0.25 - (k === d.trail.length - 2 ? dy * f * c : 0)]);
      });
      g.globalAlpha = 1;
      for (const b of d.boxes) {
        const moving = b === d.pushing && d.move > 0;
        const [x, y] = this.middle(i, b);
        drawParcel(g, x - (moving ? dx * f * c : 0), y - (moving ? dy * f * c : 0), c / 24, this.goals.includes(b), !moving && this.stuck(b));
      }
      const [x, y] = this.middle(i, d.at);
      const back = d.from !== d.at ? f * c : 0;
      drawSnail(g, x - dx * back, y + c * 0.36 - dy * back - (d.done ? hop(this.tick, 5) : 0), c / 24, i as PlayerIndex, d.dir, d.move > 0 ? this.tick : 0);
      if (this.o.players === 2) {
        pill(g, TEAM[i]!, this.left0(i) + 1, 26, c * SIZE - 2, 16, 5);
        const done = d.boxes.filter((b) => this.goals.includes(b)).length;
        d.boxes.forEach((_, k) => drawParcel(g, this.left0(i) + 14 + k * 15, 34, 0.5, k < done));
      }
    });
    if (this.o.players === 1) {
      const d = this.desks[0]!;
      const done = d.boxes.filter((b) => this.goals.includes(b)).length;
      d.boxes.forEach((_, k) => drawParcel(g, 26, 30 + k * 24, 0.75, k < done));
      drawNumber(g, d.past.length, 292, 28, 2, "#fff6dc");
    }
    this.fx.draw(g);
  }

  private paintRoom(g: G, x0: number, y0: number, c: number, i: number): void {
    g.globalAlpha = 0.35;
    pill(g, "#1b0a16", x0 + 1, y0 + 2, SIZE * c, SIZE * c, 6);
    g.globalAlpha = 1;
    pill(g, this.o.players === 2 ? TEAM[i]! : INK, x0 - 1.5, y0 - 1.5, SIZE * c + 3, SIZE * c + 3, 6);
    for (let k = 0; k < SIZE * SIZE; k++) {
      const x = x0 + (k % SIZE) * c;
      const y = y0 + Math.floor(k / SIZE) * c;
      pose(g, x, y, { size: c / 24 }, () => {
        if (!this.walls[k]) {
          rect(g, this.place.floor[((k % SIZE) + Math.floor(k / SIZE)) % 2]!, 0, 0, 24, 24);
          if (this.goals.includes(k)) {
            pill(g, "#ffffff", 3, 3, 18, 18, 4);
            pill(g, "#e05a3c", 4.5, 4.5, 15, 15, 3);
            // Briefmarke mit Ziel
            line(g, "#fff3d8", 1.8, [8, 8], [16, 16]);
            line(g, "#fff3d8", 1.8, [16, 8], [8, 16]);
          }
          return;
        }
        rect(g, this.place.shelf, 0, 0, 24, 24);
        pill(g, this.place.wall, 1, 1, 22, 22, 3);
        rect(g, this.place.shelf, 2.5, 10.8, 19, 1.8);
        // Briefe und Gläser im Regal
        for (let n = 0; n < 2; n++) {
          const kind = (k * 7 + n * 5) % 4;
          const ry = 3 + n * 10;
          if (kind === 0) for (let e = 0; e < 4; e++) rect(g, e % 2 ? "#fff6dc" : "#f0d8a0", 4 + e * 3.6, ry + (e % 2), 2.8, 7 - (e % 2));
          else if (kind === 1) pill(g, "#c98a4c", 4, ry + 1.5, 9, 6, 1), rect(g, "#fff6dc", 7.5, ry + 1.5, 2, 6);
          else if (kind === 2) disc(g, "#d4584c", 15, ry + 4, 3), rect(g, "#fff6dc", 5, ry + 2, 5, 5.5);
        }
      });
    }
  }
}

/** Paket, mittig; am Ziel bekommt es einen Stempel. */
function drawParcel(g: G, x: number, y: number, size: number, done: boolean, stuck = false): void {
  pose(g, x, y, { size }, () => {
    g.globalAlpha = 0.25;
    pill(g, "#1b0a16", -8, -6, 19, 17, 3);
    g.globalAlpha = 1;
    pill(g, INK, -10, -10, 20, 20, 3.2);
    pill(g, done ? "#8fc46a" : stuck ? "#d4301c" : "#d69a58", -9.2, -9.2, 18.4, 18.4, 2.6);
    pill(g, done ? "#b4de8c" : stuck ? "#f0705c" : "#eab878", -9.2, -9.2, 18.4, 5.5, 2.6);
    rect(g, done ? "#fff6dc" : "#b0382c", -1.6, -9.2, 3.2, 18.4);
    rect(g, done ? "#fff6dc" : "#b0382c", -9.2, -1.6, 18.4, 3.2);
    if (done) line(g, "#2f6a2c", 2.4, [-5, 0], [-1.5, 4], [5.5, -5]);
    else if (stuck) {
      // Pfeil zurück
      disc(g, "#fff6dc", 0, 0, 7.4);
      line(g, "#b0382c", 2.2, [4.5, 3], [4.5, -1], [-3.5, -1]);
      line(g, "#b0382c", 2.2, [-0.8, -4], [-4, -1], [-0.8, 2]);
    }
    else {
      disc(g, "#b0382c", -2.6, -9.6, 2.4, 1.6);
      disc(g, "#b0382c", 2.6, -9.6, 2.4, 1.6);
    }
  });
}

/** Schnecke mit Postmütze, der Bauch bei y. */
function drawSnail(g: G, x: number, y: number, size: number, i: PlayerIndex, dir: Dir, time: number): void {
  pose(g, x, y, { size, flip: dir === "L" }, () => {
    const s = Math.sin(time / 4) * 0.8;
    g.globalAlpha = 0.25;
    disc(g, "#1b0a16", 0, 1, 10, 2);
    g.globalAlpha = 1;
    const up = dir === "U";
    shape(g, "#f2c68c", `M-11 1Q-10 -3 -3 -3L4 -4Q5 -12 9 -12Q13 -11 11 -4Q12 1 7 1z`, INK);
    for (const ex of [7.6, 10.8]) {
      line(g, INK, 1.5, [ex, -11], [ex + 0.8 + s * 0.4, -15.5]);
      disc(g, "#ffffff", ex + 0.9 + s * 0.4, -16, 1.7);
      if (!up) disc(g, INK, ex + 1.3 + s * 0.4, -16, 0.8);
    }
    if (!up) line(g, "#a0522c", 0.9, [9, -7.2], [10.4, -6.6], [11.4, -7.4]);
    disc(g, INK, -2.5, -8, 8);
    disc(g, TEAM[i], -2.5, -8, 7.2);
    g.strokeStyle = "#ffe9c4";
    g.lineWidth = 1.5;
    g.lineCap = "round";
    g.beginPath();
    for (let a = 0; a < 11; a += 0.3) g.lineTo(-2.5 + Math.cos(a) * (0.4 + a * 0.5), -8 + Math.sin(a) * (0.4 + a * 0.5));
    g.stroke();
    shape(g, "#2c3a68", "M5 -12q4 -5 8 0z", INK, 0.7);
    line(g, "#ffd23c", 1.1, [5, -11.8], [13.6, -11.8]);
  });
}
