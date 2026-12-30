import { t } from "../i18n";
import { clamp, duelResult, H, W, type Game, type GameOptions, type GameResult, type Hud, type PlayerIndex, type PlayerInput } from "../game";
import { drawShot, mirror, Particles, rect, Sprite, TEAM } from "../gfx";

export const GOAL = 10;
const SPEED = 2.6;
const BOUNCES = 3;
export const MAX_BULLETS = 1;
/** Drei Schussrichtungen: schräg hoch, gerade, schräg runter. */
const SLANT = Math.PI / 5;
/** Computerspieler je Schwierigkeit: weicht aus, zielt richtig (Wahrscheinlichkeit), Pause zwischen Schüssen. */
const BOTS = [
  { dodge: 0.1, aim: 0.25, wait: 110 },
  { dodge: 0.3, aim: 0.45, wait: 70 },
  { dodge: 0.45, aim: 0.6, wait: 50 },
] as const;
/** Laufbereich je Seite (x von, x bis). */
const ZONES = [
  [14, 108],
  [W - 108, W - 14],
] as const;
const TOP = 10;

type Kind = "kaktus" | "fass" | "waggon" | "busch" | "fels";
interface Obstacle { kind: Kind; x: number; y: number; w: number; h: number; vy: number }
export interface Bullet { x: number; y: number; vx: number; vy: number; owner: PlayerIndex; bounces: number }
interface Cowboy { x: number; y: number; aiming: boolean; aim: number; held: number; cooldown: number; down: number; step: number }

const box = (kind: Kind, x: number, y: number, w: number, h: number, vy = 0): Obstacle => ({ kind, x, y, w, h, vy });
const SCENES: { name: string; build: () => Obstacle[] }[] = [
  { name: t("Kakteental", "Cactus Valley"), build: () => [box("kaktus", 132, 34, 14, 30), box("kaktus", 174, 80, 14, 30), box("kaktus", 132, 130, 14, 30), box("kaktus", 174, 178, 14, 30)] },
  { name: t("Fasslager", "Barrel Yard"), build: () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => box("fass", i % 2 ? 164 : 142, 22 + i * 26, 14, 17)) },
  { name: t("Güterzug", "Freight Train"), build: () => [0, 1, 2].map((i) => box("waggon", 146, i * 90, 28, 44, 0.7)) },
  { name: t("Buschwind", "Tumbleweed"), build: () => [box("busch", 126, 40, 16, 16, 1.1), box("fels", 148, 104, 24, 32), box("busch", 178, 180, 16, 16, -1.1)] },
];

const HAT = [".....hhhhh....", ".....hhhhh....", "...hhhhhhhhh..", ".....ffffe....", ".....fffff....", ".....sssff...."];
const BODY = ["...ttttttt....", "..tttttttt....", "..tt.tttttfff.", "..tt.ttttt.gg.", "..ff.ttttt....", ".....bbbbb....", ".....ppppp...."];
const LEGS = [
  [".....pp.pp....", ".....pp.pp....", ".....pp.pp....", "....bbb.bbb..."],
  ["....pp..pp....", "....pp...pp...", "...pp....pp...", "...bbb...bbb.."],
];
const cowboyColors = (team: string, hat: string) => ({ h: hat, f: "#f0b98a", e: "#2a1420", s: team, t: team, b: "#4a2416", p: "#3b3450", g: "#2a1420" });
const COLORS = [cowboyColors(TEAM[0], "#5e1410"), cowboyColors(TEAM[1], "#14265a")];
const STAND = COLORS.map((c) => LEGS.map((l) => new Sprite([...HAT, ...BODY, ...l], c)));
const FALLEN = COLORS.map((c) => new Sprite(["..............", "..............", "..ffff........", ".ffffe..tttt..", ".fffff.tttttt.", "..sss.tttttttt", "ff.tttttttttff", "...bbbbbpppppp", "...pppppppppbb", "bbbppppp......"], c));
const HATS = COLORS.map((c) => new Sprite(HAT.slice(0, 3), c));
const KAKTUS = new Sprite(
  mirror(["....gg.", "....ggg", "....glg", "....ggg", "gg..glg", "gl..ggg", "gg..glg", "gl..ggg", "gggggll", ".gggggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "....glg", "....ggg", "...gggg", "..ddddd", ".dddddd", ".dddddd"]),
  { g: "#2f7d4a", l: "#66b765", d: "#c98a3c" },
);
const BUSCH = new Sprite(mirror(["...bbbbb", "..b.lb.b", ".b.b.bb.", "b.lb.b.b", "bb.bb.lb", "b.b.b.bb", "blb.bb.b", "b.bb.b.l", "bb.l.bbb", "b.bb.b.b", "bb.b.lb.", "b.lb.b.b", ".b.bb.bb", "..b.b.lb", "...bbbbb"]), { b: "#8a5a22", l: "#b98236" });

export class Querschlaeger implements Game {
  result: GameResult | null = null;
  readonly score: [number, number] = [0, 0];
  bullets: Bullet[] = [];
  private obstacles: Obstacle[] = [];
  private scene = -1;
  readonly men: [Cowboy, Cowboy];
  private freeze = 0;
  private tick = 0;
  private fx = new Particles();
  private brain = [0, 1].map(() => ({ wait: 60, plan: null as null | { aim: number; hold: number }, dodge: true, seen: null as Bullet | null, goalY: H / 2, goalX: 0 }));

  constructor(private o: GameOptions) {
    const man = (x: number): Cowboy => ({ x, y: H / 2, aiming: false, aim: 0, held: 0, cooldown: 0, down: 0, step: 0 });
    this.men = [man(50), man(W - 50)];
    this.nextScene();
  }

  get hud(): Hud {
    return { scores: [this.score[0], this.score[1]], lives: null, middle: `${SCENES[this.scene]!.name}, ${t("bis", "to")} ${GOAL}` };
  }

  private nextScene(): void {
    this.scene = (this.scene + 1) % SCENES.length;
    this.obstacles = SCENES[this.scene]!.build();
  }

  update(inputs: readonly [PlayerInput, PlayerInput]): void {
    this.fx.update();
    this.tick++;
    if (this.result) return;
    for (const o of this.obstacles) {
      o.y += o.vy;
      if (o.kind === "waggon") {
        if (o.y > H) o.y -= 270;
      } else if (o.y < 8 || o.y + o.h > H - 6) o.vy *= -1;
    }
    if (this.freeze > 0) {
      if (--this.freeze === 0) {
        this.men.forEach((m) => (m.down = 0));
        if (Math.max(...this.score) >= GOAL) {
          this.result = duelResult(this.score, this.o.players);
          this.o.sound(this.o.players === 1 && this.score[1] > this.score[0] ? "lose" : "win");
        } else if ((this.score[0] + this.score[1]) % 2 === 0) this.nextScene();
      }
      return;
    }
    this.men.forEach((m, i) => this.control(m, i as PlayerIndex, inputs[i as PlayerIndex]));
    this.bullets = this.bullets.filter((b) => {
      const before = b.bounces;
      const alive = this.step(b, true);
      if (alive && b.bounces !== before) this.o.sound("bounce");
      const target = (1 - b.owner) as PlayerIndex;
      if (alive && this.freeze === 0 && this.touches(b, this.men[target])) {
        this.knock(target);
        return false;
      }
      return alive;
    });
    if (this.freeze > 0) this.bullets = [];
  }

  private control(m: Cowboy, i: PlayerIndex, input: PlayerInput): void {
    if (m.cooldown > 0) m.cooldown--;
    if (input.fire && m.cooldown === 0 && this.bullets.filter((b) => b.owner === i).length < MAX_BULLETS) {
      if (!m.aiming) {
        m.aiming = true;
        m.aim = 0;
        m.held = 0;
      }
      const notch = Math.abs(input.y) > 0.35 ? Math.sign(input.y) : 0;
      // Tasten schalten je Druck eine Richtung weiter; so bleibt sie beim Loslassen erhalten.
      if (input.analog) m.aim = notch;
      else if (notch !== m.held) m.aim = clamp(m.aim + notch, -1, 1);
      m.held = notch;
    } else if (m.aiming) {
      m.aiming = false;
      m.cooldown = 22;
      this.bullets.push(this.aimBullet(m, i, m.aim));
      this.o.sound("shoot");
    } else {
      const len = Math.max(1, Math.hypot(input.x, input.y));
      const [min, max] = ZONES[i];
      m.x = clamp(m.x + (input.x / len) * 1.5, min, max);
      m.y = clamp(m.y + (input.y / len) * 1.5, TOP + 10, H - 14);
      if (Math.hypot(input.x, input.y) > 0.2) m.step++;
    }
  }

  private aimBullet(m: Cowboy, owner: PlayerIndex, aim: number): Bullet {
    const angle = aim * SLANT;
    const side = owner === 0 ? 1 : -1;
    return { x: m.x + side * 7, y: m.y + 1, vx: Math.cos(angle) * SPEED * side, vy: Math.sin(angle) * SPEED, owner, bounces: 0 };
  }

  private touches(b: Bullet, m: Cowboy): boolean {
    return Math.abs(b.x - m.x) < 7 && Math.abs(b.y - m.y) < 10;
  }

  private knock(i: PlayerIndex): void {
    const m = this.men[i];
    m.down = 1;
    this.men.forEach((c) => (c.aiming = false));
    this.score[(1 - i) as PlayerIndex]++;
    this.freeze = 80;
    this.fx.burst(m.x, m.y, ["#fff3c4", TEAM[i], "#c98a3c"], 18, 2);
    this.o.sound("boom");
  }

  /** Bewegt eine Kugel um einen Schritt; false = verschwunden. real=false simuliert nur (Computerspieler). */
  private step(b: Bullet, real: boolean): boolean {
    const inside = () => this.obstacles.find((o) => b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h);
    const hit = (o: Obstacle | undefined) => {
      b.bounces++;
      if (real && o?.kind === "fass") {
        this.obstacles.splice(this.obstacles.indexOf(o), 1);
        this.fx.burst(o.x + 7, o.y + 8, ["#a8602a", "#7a4219", "#d9d2c2"], 14, 1.8);
      }
    };
    b.x += b.vx;
    const ox = inside();
    // Links und rechts fliegen Kugeln aus dem Bild, nur Zaun, Boden und Hindernisse werfen sie zurück.
    if (b.x < 3 || b.x > W - 3) return false;
    if (ox) {
      b.x -= b.vx;
      b.vx *= -1;
      hit(ox);
    }
    b.y += b.vy;
    const oy = inside();
    if (oy || b.y < TOP || b.y > H - 3) {
      b.y -= b.vy;
      b.vy *= -1;
      hit(oy);
    }
    // Ein fahrendes Hindernis hat die Kugel eingeholt: vor die Kante setzen.
    const caught = inside();
    if (caught) {
      const up = b.y < caught.y + caught.h / 2;
      b.y = up ? caught.y - 1 : caught.y + caught.h + 1;
      b.vy = Math.abs(b.vy) * (up ? -1 : 1);
    }
    return b.bounces <= BOUNCES;
  }

  bot(player: PlayerIndex): PlayerInput {
    const me = this.men[player];
    const foe = this.men[1 - player]!;
    const mind = this.brain[player]!;
    const rnd = this.o.random;
    const level = BOTS[this.o.skill];
    if (this.freeze > 0) {
      mind.plan = null;
      mind.wait = 30 + rnd() * 40;
      return { x: 0, y: 0, fire: false, analog: true };
    }
    if (mind.plan) {
      const fire = mind.plan.hold-- > 0;
      const y = mind.plan.aim;
      if (!fire) {
        mind.plan = null;
        // Wer führt, lässt sich Zeit: so bleibt es spannend.
        mind.wait = level.wait + rnd() * 70 + Math.max(0, this.score[player] - this.score[1 - player]!) * 12;
      }
      return { x: 0, y, fire, analog: true };
    }
    for (const b of this.bullets) {
      if (b.owner === player || Math.sign(me.x - b.x) !== Math.sign(b.vx)) continue;
      if (mind.seen !== b) {
        mind.seen = b;
        mind.dodge = rnd() < level.dodge;
      }
      if (!mind.dodge) continue;
      const t = (me.x - b.x) / b.vx;
      const dy = b.y + b.vy * t - me.y;
      if (t < 26 && Math.abs(dy) < 16) return { x: 0, y: me.y < 40 ? 1 : me.y > H - 40 ? -1 : dy > 0 ? -1 : 1, fire: false, analog: true };
    }
    if (--mind.wait <= 0 && this.bullets.filter((b) => b.owner === player).length < MAX_BULLETS) {
      // Der Computer rechnet höchstens einen Abpraller voraus und schießt öfter auch mal daneben.
      const good = [-1, 0, 1].filter((aim) => {
        const b = this.aimBullet(me, player, aim);
        for (let t = 0; t < 130 && this.step(b, false) && b.bounces < 2; t++) if (this.touches(b, foe)) return true;
        return false;
      });
      const aim = good.length && rnd() < level.aim ? good[Math.floor(rnd() * good.length)]! : Math.floor(rnd() * 3) - 1;
      mind.plan = { aim, hold: 24 };
    }
    const [min, max] = ZONES[player];
    if (Math.abs(mind.goalY - me.y) < 4 || rnd() < 0.008) {
      mind.goalY = 30 + rnd() * (H - 60);
      mind.goalX = min + rnd() * (max - min);
    }
    return { x: clamp((mind.goalX - me.x) / 12, -0.7, 0.7), y: clamp((mind.goalY - me.y) / 8, -0.8, 0.8), fire: false, analog: true };
  }

  draw(g: CanvasRenderingContext2D): void {
    rect(g, "#e9bd6b", 0, 0, W, H);
    for (let i = 0; i < 60; i++) rect(g, i % 3 ? "#dba956" : "#f4d08a", (i * 83) % W, 12 + ((i * 47) % (H - 16)), i % 3 ? 5 : 3, 1);
    rect(g, "#a8602a", 0, 0, W, 6);
    rect(g, "#7a4219", 0, 6, W, 2);
    for (let x = 6; x < W; x += 28) rect(g, "#7a4219", x, 0, 4, 8);
    if (this.obstacles.some((o) => o.kind === "waggon")) {
      for (let y = 0; y < H; y += 10) rect(g, "#a8763a", 142, y, 36, 4);
      rect(g, "#6b6474", 148, 0, 2, H);
      rect(g, "#6b6474", 170, 0, 2, H);
    }
    for (const o of this.obstacles) this.drawObstacle(g, o);
    this.men.forEach((m, i) => {
      const flip = i === 1;
      rect(g, "#c99645", m.x - 6, m.y + (m.down ? 6 : 8), 13, 2);
      if (m.down) {
        FALLEN[i]!.draw(g, m.x, m.y + 3, { flip });
        HATS[i]!.draw(g, m.x + (flip ? 6 : -6), m.y - Math.sin((1 - this.freeze / 80) * Math.PI) * 26, { flip, steps: this.freeze });
        return;
      }
      if (m.aiming) {
        const b = this.aimBullet(m, i as PlayerIndex, m.aim);
        for (let t = 3; t < 25; t += 3) rect(g, TEAM[i]!, b.x + b.vx * t, b.y + b.vy * t, 2, 2);
      }
      STAND[i]![Math.floor(m.step / 7) % 2]!.draw(g, m.x, m.y, { flip });
    });
    for (const b of this.bullets) drawShot(g, b);
    this.fx.draw(g);
  }

  private drawObstacle(g: CanvasRenderingContext2D, o: Obstacle): void {
    const { x, y, w, h } = o;
    if (o.kind === "kaktus") return KAKTUS.draw(g, x + w / 2, y + h / 2);
    if (o.kind === "busch") return BUSCH.draw(g, x + w / 2, y + h / 2, { steps: Math.floor(y / 3) });
    if (o.kind === "fass") {
      rect(g, "#a8602a", x + 1, y, w - 2, h);
      rect(g, "#a8602a", x, y + 3, w, h - 6);
      rect(g, "#c98044", x + 3, y, 2, h);
      rect(g, "#d9d2c2", x, y + 4, w, 1);
      rect(g, "#d9d2c2", x, y + h - 5, w, 1);
    } else if (o.kind === "fels") {
      rect(g, "#8b6f73", x + 4, y, w - 8, h);
      rect(g, "#8b6f73", x, y + 6, w, h - 6);
      rect(g, "#ab9090", x + 5, y + 2, 9, 5);
      rect(g, "#6d5560", x + 3, y + h - 6, w - 6, 4);
    } else {
      rect(g, "#5b3a4e", x, y, w, h);
      rect(g, "#83566d", x + 3, y + 3, w - 6, h - 6);
      for (let i = 9; i < h - 4; i += 9) rect(g, "#5b3a4e", x + 3, y + i, w - 6, 1);
      rect(g, "#3b3450", x + w / 2 - 2, y + h, 4, 46);
    }
  }
}
