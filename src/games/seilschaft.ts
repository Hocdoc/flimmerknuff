import { t } from "../i18n";
import { clamp, H, pointsResult, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { hop, sky } from "../finale";
import { cloud, disc, FineBackdrop, Particles, pill, rect, ridge, TEAM } from "../gfx";
import { at, INK, line, pose, shape, type G } from "../vector";

/** Je Schwierigkeit: wie schnell der Nebel steigt und wie oft Steine fallen. */
const LEVELS = [
  { fog: 0.1, stones: 420 },
  { fog: 0.15, stones: 300 },
  { fog: 0.21, stones: 200 },
] as const;
const GRAVITY = 0.15;
const JUMP = -3.35;
const WALK = 1.5;
/** Länge des Seils, ganz ausgegeben und ganz eingeholt. */
export const ROPE = 78;
const SHORT = 22;
const REEL = 0.9;
const EXTRA_LIFE = 15000;
/** So lange hält man es im Nebel aus. */
const COLD = 80;
const CRUMBLE = 55;
const GONE = 220;
/** Edelweiß gibt Punkte, die Thermoskanne drückt den Nebel zurück. */
type Find = "edelweiss" | "tee";

export const PEAKS = [
  { name: t("Hausmugel", "Molehill Mountain"), sky: ["#5ba4dc", "#a8d4ee", "#e4f2f4"], far: "#8fb4c8", rock: ["#8a8478", "#6a6458"], top: "#6cae4c" },
  { name: t("Schiefer Zahn", "Crooked Tooth"), sky: ["#e88a5c", "#f4b884", "#fce4bc"], far: "#c4907c", rock: ["#a07058", "#7c5040"], top: "#c8a04c" },
  { name: t("Zuckerspitz", "Sugar Peak"), sky: ["#6c8cc8", "#a8bce4", "#e8ecf8"], far: "#a4b4d4", rock: ["#8c98b0", "#68748c"], top: "#f4fbff" },
  { name: t("Nasenwand", "The Nose"), sky: ["#3c6c84", "#74a49c", "#d4d8a8"], far: "#6c9488", rock: ["#74806c", "#545f50"], top: "#8ab84c" },
  { name: t("Nachthorn", "Night Horn"), sky: ["#10183c", "#2c3c70", "#6c6498"], far: "#3c4470", rock: ["#5c6088", "#40446c"], top: "#a4b4e4" },
  { name: t("Wolkenkratzer", "Cloud Scraper"), sky: ["#8c5ca4", "#d88cb0", "#fcd0bc"], far: "#b084b0", rock: ["#94708c", "#6c5068"], top: "#f0a8c0" },
] as const;

export interface Ledge { x: number; y: number; w: number; kind: "fels" | "eis" | "morsch"; main: boolean; worn: number; gone: number; find: Find | null; goat: { x: number; dir: number } | null }
interface Climber { x: number; y: number; vx: number; vy: number; dir: 1 | -1; ledge: Ledge | null; hold: boolean; upped: boolean; stun: number; safe: number; cold: number; down: number; walk: number; wait: number; goal: Ledge | null }
interface Stone { x: number; y: number; vy: number; warn: number; spin: number }

export class Seilschaft implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  /** Herzen gehören der ganzen Seilschaft. */
  hearts = 3;
  level: number;
  ledges: Ledge[] = [];
  climbers: [Climber, Climber];
  rope = ROPE;
  fog = 130;
  stones: Stone[] = [];
  private cam = 0;
  private best = 0;
  private done = 0;
  private time = 0;
  private tick = 0;
  private next = EXTRA_LIFE;
  private back = new FineBackdrop();
  private fx = new Particles();

  constructor(private o: GameOptions) {
    this.level = o.start ?? 1;
    this.climbers = [this.climber(), this.climber()];
    this.build();
  }

  get reached(): number {
    return this.level;
  }
  private get peak() {
    return PEAKS[(this.level - 1) % PEAKS.length]!;
  }
  get summit(): Ledge {
    return this.ledges.at(-1)!;
  }
  get hud(): Hud {
    const left = Math.max(0, Math.round((this.best - this.summit.y) / 8));
    return { scores: [this.score[0], this.o.players === 2 ? this.score[1] : null], lives: [this.hearts, this.o.players === 2 ? this.hearts : 0], middle: t(`${this.peak.name}, noch ${left} m`, `${this.peak.name}, ${left} m to go`) };
  }

  private climber(): Climber {
    return { x: 0, y: 0, vx: 0, vy: 0, dir: 1, ledge: null, hold: false, upped: true, stun: 0, safe: 120, cold: 0, down: 0, walk: 0, wait: 0, goal: null };
  }

  /** Ein Weg aus Bändern, auf dem jedes mit einem Sprung vom vorigen aus erreichbar ist. */
  private build(): void {
    const { random } = this.o;
    const make = (x: number, y: number, w: number, main = true): Ledge => ({ x, y, w, kind: "fels", main, worn: 0, gone: 0, find: null, goat: null });
    this.ledges = [make(-20, 0, W + 40)];
    let last = make(130, 0, 60);
    const count = 18 + Math.min(20, this.level * 3);
    for (let k = 1; k <= count; k++) {
      const top = k === count;
      const w = top ? 130 : Math.max(30, 62 - this.level * 2 - random() * 18);
      const gap = random() * 22;
      const right = last.x + last.w + gap;
      const left = last.x - gap - w;
      const fits = [left >= 12, right + w <= W - 12] as const;
      const side = fits[0] && fits[1] ? random() < 0.5 : fits[1];
      const x = clamp(side ? right : left, 12, W - 12 - w);
      const next = make(x, last.y - 23 - random() * 7, w);
      if (!top && k > 2) {
        const dice = random();
        if (dice < 0.1 + Math.min(0.2, this.level * 0.03)) next.kind = "eis";
        else if (dice > 0.92 - Math.min(0.16, this.level * 0.025)) next.kind = "morsch";
        if (random() < 0.28) next.find = random() < 0.16 ? "tee" : "edelweiss";
        else if (this.level > 1 && w > 44 && next.kind === "fels" && random() < 0.3) next.goat = { x: x + w / 2, dir: 1 };
      }
      this.ledges.push(next);
      // Abseits lockt manchmal ein Edelweiß, das man nur mit Schwung am Seil erreicht.
      if (!top && random() < 0.35) {
        const far = x + w / 2 < W / 2 ? W - 44 - random() * 20 : 14 + random() * 20;
        if (Math.abs(far + 14 - x - w / 2) > w / 2 + 30) {
          const extra = make(far, next.y - 4 - random() * 10, 28, false);
          extra.find = "edelweiss";
          this.ledges.splice(-1, 0, extra);
        }
      }
      last = next;
    }
    Object.assign(this.climbers[0], this.climber(), { x: 146, ledge: this.ledges[0] });
    Object.assign(this.climbers[1], this.climber(), { x: 172, ledge: this.ledges[0], dir: -1 });
    Object.assign(this, { rope: ROPE, fog: 130, stones: [], best: 0, cam: -150, done: 0, time: 0 });
  }

  private add(i: PlayerIndex, n: number, x: number, y: number): void {
    // Allein zählt auch, was der Computer einsammelt.
    this.score[this.o.players === 2 ? i : 0] += n;
    this.fx.points(x, y - this.cam, n);
    if (this.score[0] + this.score[1] < this.next) return;
    this.next += EXTRA_LIFE;
    this.hearts++;
    this.o.sound("life");
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.tick++;
    this.fx.update();
    if (this.result) return;
    const [a, b] = this.climbers;
    const focus = Math.min(0, (a.y + b.y) / 2) - 138;
    this.cam += (focus - this.cam) * 0.08;
    if (this.done > 0) {
      if (--this.done > 0) return;
      this.level++;
      this.build();
      return;
    }
    this.time++;
    const both: [PlayerInput, PlayerInput] = [inputs[0], this.o.players === 2 ? inputs[1] : this.bot(1)];
    for (const l of this.ledges) this.age(l);
    for (const i of [0, 1] as const) this.move(this.climbers[i], i, both[i]);
    this.pull();
    for (const i of [0, 1] as const) this.meet(this.climbers[i], i);
    this.fall();
    this.rise();
    if (this.hearts <= 0 || a.ledge !== this.summit || b.ledge !== this.summit) return;
    const bonus = 1000 + this.level * 100 + Math.max(0, 90 - Math.floor(this.time / 60)) * 10;
    for (const i of [0, 1] as const) if (i < this.o.players) this.add(i, Math.round(bonus / this.o.players), this.climbers[i].x, this.climbers[i].y - 30);
    this.fx.burst(W / 2, 90, ["#ffe27a", "#ffffff", ...TEAM], 40, 3);
    this.done = 130;
    this.o.sound("level");
  }

  private age(l: Ledge): void {
    if (l.gone > 0 && --l.gone === 0) l.worn = 0;
    if (l.goat) {
      l.goat.x += l.goat.dir * 0.45;
      if (l.goat.x < l.x + 8 || l.goat.x > l.x + l.w - 8) l.goat.dir = l.goat.x < l.x + l.w / 2 ? 1 : -1;
    }
    if (l.kind !== "morsch" || l.gone || !this.climbers.some((c) => c.ledge === l)) return;
    if (++l.worn === 8) this.o.sound("crunch");
    if (l.worn < CRUMBLE) return;
    l.gone = GONE;
    for (const c of this.climbers) if (c.ledge === l) c.ledge = null;
    this.fx.burst(l.x + l.w / 2, l.y - this.cam, ["#8a6a4c", "#c8a47c", "#5c4430"], 24, 2, 0.08);
    this.o.sound("boom");
  }

  private move(c: Climber, i: PlayerIndex, input: PlayerInput): void {
    if (c.safe > 0) c.safe--;
    if (c.down > 0) c.down--;
    if (c.stun > 0) c.stun--;
    const free = c.stun === 0;
    const mate = this.climbers[1 - i]!;
    c.hold = free && input.fire && !!c.ledge;
    const dir = free && !c.hold && Math.abs(input.x) > 0.3 ? clamp(input.x, -1, 1) : 0;
    if (dir) c.dir = dir > 0 ? 1 : -1;
    const grip = c.ledge ? (c.ledge.kind === "eis" && !c.hold ? 0.05 : 0.4) : 0.1;
    // Wer am Seil baumelt, schaukelt mit links und rechts.
    const hangs = !c.ledge && !!mate.ledge && mate.y < c.y - 12 && Math.hypot(c.x - mate.x, c.y - mate.y) > this.rope - 3;
    if (hangs) c.vx += dir * 0.06;
    else c.vx += (dir * WALK - c.vx) * grip;
    c.x = clamp(c.x + c.vx, 8, W - 8);
    c.walk = c.ledge && dir ? c.walk + Math.abs(c.vx) : 0;
    const up = input.y < -0.5;
    if (up && !c.upped && c.ledge && free) {
      c.vy = JUMP;
      c.ledge = null;
      this.o.sound("flap");
    }
    c.upped = up;
    if (input.y > 0.6 && c.ledge && c.ledge.y < 0 && free) {
      c.down = 12;
      c.ledge = null;
    }
    if (c.ledge && (c.x < c.ledge.x - 3 || c.x > c.ledge.x + c.ledge.w + 3)) c.ledge = null;
    if (c.ledge) {
      c.y = c.ledge.y;
      c.vy = 0;
      return;
    }
    const before = c.y;
    c.vy = Math.min(4.5, c.vy + GRAVITY);
    c.y += c.vy;
    this.land(c, before, i);
  }

  private land(c: Climber, before: number, i: PlayerIndex): void {
    if (c.vy < 0 || c.down) return;
    const l = this.ledges.find((q) => !q.gone && before <= q.y + 0.5 && c.y >= q.y && c.x > q.x - 3 && c.x < q.x + q.w + 3);
    if (!l) return;
    this.stand(c, l, i);
  }

  private stand(c: Climber, l: Ledge, i: PlayerIndex): void {
    c.ledge = l;
    c.y = l.y;
    c.vy = 0;
    if (l.y < this.best - 1) {
      this.add(i, Math.round((this.best - l.y) / 2.5) * 10, c.x, c.y - 24);
      this.best = l.y;
    }
    this.o.sound("tick");
  }

  /** Das Seil: Wer hält, steht wie angewurzelt und holt den anderen ein. */
  private pull(): void {
    const [a, b] = this.climbers;
    const top = a.y < b.y ? a : b;
    const low = top === a ? b : a;
    const reeling = top.hold && low.y > top.y + 10;
    this.rope = reeling ? Math.max(SHORT, this.rope - REEL) : Math.min(ROPE, this.rope + 1.4);
    if (reeling && this.tick % 12 === 0) this.o.sound("turn");
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const d = Math.hypot(dx, dy);
    if (reeling && d < SHORT + 6 && top.ledge) {
      // Das letzte Stück hilft eine Hand über die Kante.
      low.x = clamp(top.x + (low.x < top.x ? -9 : 9), top.ledge.x + 2, top.ledge.x + top.ledge.w - 2);
      low.vx = 0;
      low.down = 0;
      this.stand(low, top.ledge, (low === a ? 0 : 1) as PlayerIndex);
      this.fx.puff(low.x, low.y - this.cam, "#ffffff", 3, 0, -0.4, 14);
      this.o.sound("pick");
      return;
    }
    if (d <= this.rope || d === 0) return;
    const weight = (c: Climber) => (c.hold ? 0 : c.ledge && !(reeling && c === low) ? 0.12 : 1);
    const [wa, wb] = [weight(a), weight(b)];
    if (!(wa + wb)) return;
    const [nx, ny] = [dx / d, dy / d];
    const over = d - this.rope;
    const apart = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    for (const [c, w, sign] of [[a, wa, 1], [b, wb, -1]] as const) {
      const share = (w / (wa + wb)) * sign;
      if (!w) continue;
      c.x = clamp(c.x + nx * over * share, 8, W - 8);
      if (apart > 0) c.vx += nx * apart * share;
      // Wer steht, rutscht nur seitwärts, außer er wird hochgezogen.
      if (c.ledge && !(reeling && c === low)) continue;
      if (ny * share < 0) c.ledge = null;
      c.y += ny * over * share;
      if (apart > 0) c.vy += ny * apart * share;
    }
  }

  private meet(c: Climber, i: PlayerIndex): void {
    for (const l of this.ledges) {
      if (l.gone || Math.abs(l.y - c.y) > 26) continue;
      if (l.find && Math.abs(c.x - l.x - l.w / 2) < 11 && Math.abs(c.y - l.y) < 16) {
        if (l.find === "tee") {
          this.fog += 90;
          this.o.sound("power");
        } else this.o.sound("coin");
        this.add(i, l.find === "tee" ? 100 : 200, l.x + l.w / 2, l.y - 16);
        l.find = null;
      }
      if (!l.goat || c.safe || c.stun || Math.abs(c.x - l.goat.x) > 12 || c.y < l.y - 14 || c.y > l.y + 2) continue;
      l.goat.dir = Math.sign(l.goat.x - c.x) || 1;
      // Festhalten hilft auch gegen Gämsen.
      if (c.hold) continue;
      Object.assign(c, { vx: -l.goat.dir * 2.6, vy: -1.8, ledge: null, stun: 24, safe: 50 });
      this.fx.burst(c.x, c.y - 8 - this.cam, ["#ffffff", "#ffe27a"], 10, 1.6);
      this.o.sound("hit");
    }
  }

  /** Steinschlag: erst bröselt es am oberen Rand, dann kommt der Stein. */
  private fall(): void {
    const every = LEVELS[this.o.skill].stones / (1 + Math.min(8, this.level) * 0.08);
    if (this.time > 300 && this.time % Math.round(every) === 0) {
      const c = this.climbers[this.o.random() < 0.5 ? 0 : 1];
      this.stones.push({ x: clamp(c.x + (this.o.random() - 0.5) * 50, 14, W - 14), y: this.cam - 12, vy: 0, warn: 60, spin: 0 });
      this.o.sound("warn");
    }
    this.stones = this.stones.filter((s) => {
      if (s.warn > 0) {
        s.warn--;
        s.y = this.cam - 12;
        return true;
      }
      s.vy = Math.min(3.4, s.vy + 0.07);
      s.y += s.vy;
      s.spin += 0.1;
      for (const c of this.climbers) {
        if (c.safe || c.stun || Math.hypot(c.x - s.x, c.y - 9 - s.y) > 13) continue;
        if (!c.hold) Object.assign(c, { vx: (c.x < s.x ? -1 : 1) * 1.8, vy: 0.5, ledge: null, down: 14, stun: 40, safe: 90 });
        this.fx.burst(s.x, s.y - this.cam, ["#8a8478", "#c8c0b0"], 18, 2, 0.08);
        this.o.sound(c.hold ? "clang" : "hit");
        return false;
      }
      return s.y < this.cam + H + 20;
    });
  }

  private rise(): void {
    const low = Math.max(this.climbers[0].y, this.climbers[1].y);
    const speed = LEVELS[this.o.skill].fog * (1 + Math.min(20, this.level) * 0.1);
    // Weit hinter der Seilschaft holt der Nebel auf.
    this.fog -= this.fog - low > 190 ? speed * 5 : speed;
    for (const c of this.climbers) {
      c.cold = c.y - 8 > this.fog ? c.cold + 1 : Math.max(0, c.cold - 2);
      if (c.cold > 0 && c.cold % 20 === 1) this.o.sound("freeze");
    }
    if (!this.climbers.some((c) => c.cold > COLD)) return;
    this.hearts--;
    this.o.sound("lose");
    if (this.hearts <= 0) {
      this.result = pointsResult(t("Vom Nebel verschluckt!", "Swallowed by the fog!"), this.score, this.o.players, t(`bis Gipfel ${this.level}`, `reached peak ${this.level}`));
      return;
    }
    // Weiter geht es am höchsten sicheren Band.
    const home = this.ledges.filter((l) => l.main && l.y >= this.best - 1).at(-1)!;
    this.climbers.forEach((c, i) => Object.assign(c, this.climber(), { x: clamp(home.x + home.w / 2 + (i ? 9 : -9), 12, W - 12), y: home.y, ledge: home }));
    Object.assign(home, { gone: 0, worn: 0 });
    this.fog = home.y + 130;
    this.rope = ROPE;
    this.stones = [];
  }

  bot(player: PlayerIndex): PlayerInput {
    const c = this.climbers[player];
    const mate = this.climbers[1 - player]!;
    const input = { x: 0, y: 0, fire: false, analog: true };
    const alone = this.o.players === 1;
    if (!c.ledge) {
      // Im Sprung bleibt das Ziel dasselbe; wer abstürzt, steuert das nächste Band darunter an.
      const missed = !c.goal || c.goal.gone || c.y > c.goal.y + 42 || (c.vy > 0 && c.y > c.goal.y + 3);
      const goal = missed ? this.ledges.filter((l) => l.main && !l.gone && l.y > c.y).sort((a, b) => a.y - b.y)[0] : c.goal;
      if (!goal) return input;
      return { ...input, x: clamp((clamp(c.x, goal.x + 7, goal.x + goal.w - 7) - c.x) / 5, -1, 1) };
    }
    const goal = this.ledges.filter((l) => l.main && !l.gone && l.y < c.y - 4).sort((a, b) => b.y - a.y)[0];
    c.goal = goal ?? null;
    const mateLow = mate.y > c.y + 10;
    // Hängt der andere in der Luft, wird er gehalten und eingeholt.
    if (mateLow && !mate.ledge && mate.vy > -0.5) {
      c.wait = 0;
      return { ...input, fire: true };
    }
    if (mateLow) {
      c.wait++;
      // Der Partner eines Menschen stört dessen Sprünge nicht.
      return { ...input, fire: c.wait > (alone && player ? 240 : 70) };
    }
    c.wait = 0;
    const leads = player === 0;
    if (!leads && mate.y > c.y - 10) {
      // Auf gleicher Höhe geht der andere voran; auf morschem Fels wird nicht gewartet.
      if (c.ledge.kind !== "morsch" || c.ledge.worn < 20) return input;
    }
    if (!goal) return input;
    const x = clamp(goal.x + goal.w / 2, c.ledge.x + 4, c.ledge.x + c.ledge.w - 4);
    if (Math.abs(x - c.x) > 3) return { ...input, x: clamp((x - c.x) / 6, -1, 1) };
    return { ...input, y: c.upped ? 0 : -1 };
  }

  /** Auf dem Gipfel weht die Fahne. Ohne Rekord sitzen beide im Nebel. */
  ending(g: G, time: number, happy: boolean): void {
    const look = PEAKS[happy ? 0 : 3]!;
    sky(g, look.sky, 200);
    if (happy) disc(g, "#fff3c4", 250, 54, 24);
    ridge(g, look.far, (x) => 150 - 30 * Math.abs(Math.sin(x / 47)) - 14 * Math.abs(Math.sin(x / 19)), H);
    cloud(g, ((time * 0.2) % 420) - 80, 90, 74, "#ffffff", "#d4e4f0");
    shape(g, look.rock[1], "M-10 240L60 176L112 166L150 150H196L236 170L330 240z");
    shape(g, look.rock[0], "M20 240L112 170L150 153H190L170 200L120 240z");
    shape(g, happy ? "#f4fbff" : look.top, "M112 166L150 150H196L236 170L214 172L196 164L176 174L154 164L134 174z");
    line(g, "#7a4a2c", 4, [173, 152], [173, 84]);
    line(g, "#7a4a2c", 4, [155, 104], [191, 104]);
    line(g, "#d8c090", 1.6, [134, 140], [173, 132], [212, 140]);
    for (const i of [0, 1] as const) drawClimber(g, 173 + (i ? 42 : -42), 158 - (happy ? hop(time, 10, i * 1.5) : 0), 1.9, i, i ? -1 : 1, 0, false, !happy);
    if (happy) return;
    for (let k = 0; k < 9; k++) {
      g.globalAlpha = 0.75;
      cloud(g, ((k * 61 + time * 0.3) % 430) - 90, 226 - (k % 3) * 18, 110, "#e4ecf0");
      g.globalAlpha = 1;
    }
  }

  draw(g: G): void {
    const look = this.peak;
    this.back.draw(g, this.level, (b) => this.paintFar(b));
    g.save();
    g.translate(0, -this.cam);
    this.drawWall(g, look);
    for (const l of this.ledges) if (!l.gone && l.y > this.cam - 30 && l.y < this.cam + H + 30) this.drawLedge(g, l);
    const s = this.summit;
    if (s.y > this.cam - 90) at(g, s.x + s.w / 2, s.y, () => {
      line(g, INK, 4.4, [0, 0], [0, -52]);
      line(g, "#9a6238", 3, [0, 0], [0, -52]);
      line(g, INK, 4.4, [-14, -36], [14, -36]);
      line(g, "#9a6238", 3, [-14, -36], [14, -36]);
    });
    this.drawRope(g);
    for (const i of [1, 0] as const) {
      const c = this.climbers[i];
      if (c.safe % 10 >= 6 && c.safe < 120) continue;
      drawClimber(g, c.x, c.y, 1, i, c.dir, c.ledge ? Math.sin(c.walk / 4) : 0.9, c.hold, c.stun > 0);
      if (c.cold) for (let k = 0; k < 3; k++) disc(g, "#ffffff", c.x - 7 + k * 7, c.y - 30 + Math.sin(this.tick / 4 + k) * 2, 1.3);
    }
    for (const q of this.stones) {
      if (q.warn) {
        if (q.warn % 16 > 7) shape(g, "#ffd23c", `M${q.x} ${this.cam + 6}l8 14h-16z`, INK, 1), rect(g, INK, q.x - 0.7, this.cam + 11, 1.4, 4.5), rect(g, INK, q.x - 0.7, this.cam + 16.8, 1.4, 1.4);
        continue;
      }
      pose(g, q.x, q.y, { turn: q.spin }, () => {
        shape(g, "#8a8478", "M-7 -3L-2 -7L5 -6L8 1L3 7L-5 6z", INK);
        shape(g, "#b4ac9c", "M-5 -3L-1 -6L4 -5L0 -1z");
      });
    }
    // Nebel von unten
    const fog = g.createLinearGradient(0, this.fog - 12, 0, this.fog + 50);
    fog.addColorStop(0, "rgb(236 242 248 / 0)");
    fog.addColorStop(0.35, "rgb(236 242 248 / 0.8)");
    fog.addColorStop(1, "rgb(214 224 236 / 0.97)");
    g.fillStyle = fog;
    g.fillRect(0, this.fog - 12, W, Math.max(0, this.cam + H - this.fog + 14));
    for (let k = 0; k < 9 && this.fog < this.cam + H + 40; k++) {
      g.globalAlpha = 0.6;
      cloud(g, ((k * 53 + this.tick * (k % 2 ? 0.25 : -0.2) + 4000) % 410) - 80, this.fog + 16 + (k % 3) * 6, 80, "#eef4f8");
      g.globalAlpha = 1;
    }
    g.restore();
    // Höhenmesser
    const way = clamp(this.best / (s.y || -1), 0, 1);
    pill(g, "rgb(27 10 22 / 0.5)", 5, 24, 6, 194, 3);
    pill(g, "#ffe27a", 6, 218 - way * 192, 4, way * 192 + 0.01, 2);
    shape(g, "#d4301c", "M8 12v12M8 12l8 3.5l-8 3.5z", "#fff3d8", 1);
    this.fx.draw(g);
  }

  private paintFar(g: G): void {
    const look = this.peak;
    sky(g, look.sky, H);
    const night = look.name === PEAKS[4].name;
    if (night) for (let k = 0; k < 60; k++) disc(g, "#ffffff", (k * 89) % W, (k * 53) % 200, k % 6 ? 0.5 : 1);
    disc(g, night ? "#f4ecc8" : "#fff8d8", 262, 46, night ? 15 : 20);
    if (night) disc(g, look.sky[0], 268, 42, 13);
    for (const [x, y, w] of [[30, 60, 60], [150, 38, 46], [214, 96, 70]] as const) {
      g.globalAlpha = night ? 0.18 : 0.85;
      cloud(g, x, y, w, "#ffffff");
    }
    g.globalAlpha = 0.6;
    ridge(g, look.far, (x) => 176 - 52 * Math.abs(Math.sin(x / 61 + 1)) - 16 * Math.abs(Math.sin(x / 17)), H);
    g.globalAlpha = 1;
    ridge(g, look.far, (x) => 212 - 42 * Math.abs(Math.sin(x / 43)) - 9 * Math.abs(Math.sin(x / 13)), H);
  }

  /** Die Felswand hinter den Bändern, nach oben hin schmäler. */
  private drawWall(g: G, look: (typeof PEAKS)[number]): void {
    const top = this.summit.y;
    const from = Math.max(top, this.cam - 20);
    const to = this.cam + H + 20;
    const mid = this.summit.x + this.summit.w / 2;
    const half = (y: number) => 62 + ((y - top) / -top) * 190 + Math.sin(y / 23) * 9 + Math.sin(y / 9) * 3;
    const center = (y: number) => mid + ((y - top) / -top) * (W / 2 - mid);
    g.fillStyle = look.rock[1];
    g.beginPath();
    for (let y = from; y <= to; y += 6) g.lineTo(center(y) - half(y), y);
    for (let y = to; y >= from; y -= 6) g.lineTo(center(y) + half(y), y);
    g.fill();
    // Risse und Platten, immer an derselben Stelle der Wand
    for (let n = Math.floor(from / 17); n * 17 < to; n++) for (let k = 0; k < 6; k++) {
      const y = n * 17 + ((k * 7 - n * 3) % 11);
      const x = (((k * 61 - n * 37) % W) + W) % W;
      if (y < from || Math.abs(x - center(y)) > half(y) - 16) continue;
      g.globalAlpha = 0.35;
      if ((k - n) % 3) line(g, look.rock[0], 2.2, [x, y], [x + 11, y - 4], [x + 15, y + 2]);
      else line(g, "#1b1a24", 0.7, [x, y], [x + 5, y + 7], [x + 3, y + 12]);
      g.globalAlpha = 1;
    }
  }

  private drawLedge(g: G, l: Ledge): void {
    const look = this.peak;
    const shake = l.worn > 8 ? Math.sin(this.tick * 1.7) * 0.9 : 0;
    at(g, l.x + shake, l.y, () => {
      const w = l.w;
      const body = `M0 1Q0 -1 3 -1H${w - 3}Q${w} -1 ${w} 1L${w - 4} 8L${w * 0.7} 9L${w * 0.55} 13L${w * 0.3} 9L5 8z`;
      shape(g, l.kind === "morsch" ? "#a07a54" : look.rock[0], body, INK, 1);
      if (l.kind === "eis") {
        pill(g, "#d8f4ff", 0, -1.8, w, 5, 2.4);
        pill(g, "#ffffff", 3, -1.2, w * 0.4, 1.2, 0.6);
        for (let k = 5; k < w - 4; k += 9) shape(g, "#d8f4ff", `M${k} 3h4l-2 ${5 + (k % 4)}z`);
      } else if (l.kind === "morsch") {
        for (let k = 6; k < w - 4; k += 11) line(g, "#5c4028", 0.9, [k, 0], [k + 3, 4], [k + 1, 7]);
      } else {
        pill(g, look.top, 0, -2, w, 4, 2);
        for (let k = 3; k < w - 3; k += 7) line(g, look.top, 1.2, [k, -1], [k + ((k * 3) % 5) - 2, -4]);
      }
      if (l.find === "edelweiss") at(g, w / 2, -2, () => {
        line(g, "#5c8a4c", 1.3, [0, 0], [0, -7]);
        for (let k = 0; k < 6; k++) disc(g, "#ffffff", Math.cos(k * 1.047) * 3.8, -10 + Math.sin(k * 1.047) * 3.8, 2);
        disc(g, "#ffe27a", 0, -10, 2.3);
      });
      if (l.find === "tee") at(g, w / 2, -2, () => {
        pill(g, INK, -4, -15, 8, 15, 2);
        pill(g, "#d4301c", -3.3, -11, 6.6, 10.3, 1.5);
        pill(g, "#fff3d8", -3.3, -14.3, 6.6, 4, 1.5);
      });
    });
    if (l.goat) drawGoat(g, l.goat.x, l.y - 1, l.goat.dir, this.tick);
  }

  private drawRope(g: G): void {
    const [a, b] = this.climbers;
    const [x0, y0, x1, y1] = [a.x, a.y - 9, b.x, b.y - 9];
    const slack = Math.max(0, this.rope - Math.hypot(x1 - x0, y1 - y0));
    for (const [c, w] of [[INK, 2.6], ["#f4c84c", 1.4]] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + Math.min(26, slack * 0.6), x1, y1);
      g.stroke();
    }
  }
}

/** Gämse. */
function drawGoat(g: G, x: number, y: number, dir: number, time: number): void {
  pose(g, x, y, { flip: dir < 0 }, () => {
    const s = Math.sin(time / 6) * 1.3;
    for (const [lx, q] of [[-5, s], [-3, -s], [3, s], [5, -s]] as const) line(g, INK, 1.6, [lx, -5], [lx + q, 0]);
    shape(g, "#8a5a3a", "M-7 -9Q0 -13 7 -10L7 -5Q0 -3 -7 -5z", INK);
    shape(g, "#a87048", "M5 -9L8 -15L13 -13L12 -10L8 -8z", INK);
    line(g, INK, 1.2, [8, -15], [7, -19], [4.5, -19]);
    line(g, INK, 1.2, [9.5, -15], [9, -19.5], [6.5, -20]);
    disc(g, INK, 10, -12.8, 0.7);
    line(g, "#fff3d8", 1.2, [11.5, -9.8], [11, -7.5]);
  });
}

/** Bergsteiger mit Helm und Rucksack, Füße bei y. */
function drawClimber(g: G, x: number, y: number, size: number, i: PlayerIndex, dir: number, step: number, hold: boolean, dizzy: boolean): void {
  pose(g, x, y, { size, flip: dir < 0 }, () => {
    const c = TEAM[i];
    pill(g, INK, -8.7, -17.7, 6.5, 10.5, 2);
    pill(g, i ? "#e8a23c" : "#4a8a5c", -8, -17, 5.2, 9, 1.6);
    const low = hold ? 2 : 0;
    for (const s of [step, -step]) {
      line(g, INK, 3.6, [0, -7 + low], [s * 3.5, -1.5]);
      line(g, "#6a4a34", 2.4, [0, -7 + low], [s * 3.5, -1.5]);
      line(g, INK, 2.6, [s * 3.5 - 0.5, -0.9], [s * 3.5 + 2, -0.9]);
    }
    at(g, 0, low, () => {
      shape(g, c, "M-4.5 -15q4 -3 8.5 0l0.5 9h-9.5z", INK, 0.8);
      rect(g, "#f4c84c", -4.8, -9, 9.4, 1.6);
      if (hold) line(g, "#f0b98a", 2.4, [1, -13], [6, -10]), line(g, c, 2.8, [0, -13.5], [4, -11.5]);
      else line(g, c, 2.8, [1, -13.5], [5, -12 - step * 3]), disc(g, "#f0b98a", 5.8, -12 - step * 3.3, 1.5);
      disc(g, INK, 0.5, -19.5, 5.3);
      disc(g, "#f0b98a", 0.5, -19.5, 4.6);
      shape(g, c, "M-5 -20.5q0.5 -6 5.5 -6t5.5 6z", INK, 0.8);
      rect(g, "#ffffff", 0, -26, 1.3, 5);
      if (dizzy) for (const ex of [1.6, 4]) line(g, INK, 0.7, [ex - 0.8, -19.5], [ex + 0.8, -18]), line(g, INK, 0.7, [ex + 0.8, -19.5], [ex - 0.8, -18]);
      else disc(g, INK, 2, -18.8, 0.8), disc(g, INK, 4.2, -18.8, 0.7);
    });
  });
}
