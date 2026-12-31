import { describe, expect, it } from "vitest";
import { H, IDLE, type PlayerInput, type Skill } from "../src/game";
import { advance, CRUISE, EXTRAS, groundAt, Kaffeefahrt, makeRoute, platAt, reach, SEATS, STAGES, still, WHEEL, type Extra, type Kind, type Route } from "../src/games/kaffeefahrt";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const GAS: PlayerInput = { x: 1, y: 0, fire: false, analog: false };
const FIRE: PlayerInput = { ...IDLE, fire: true };
const riders = (game: Kaffeefahrt, i = 0) => game.buses[i]!.seats.filter((s) => s !== null).length;
const run = (game: Kaffeefahrt, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};
/** Lange gerade Straße mit höchstens einem Hindernis. */
const flat = (players: 1 | 2 = 1, kind?: Kind) => {
  const game = new Kaffeefahrt(options(players));
  const route: Route = { ...game.route, plats: [{ x0: -400, x1: 9000, y0: 190, y1: 190, kind: "weg", bob: 0, phase: 0, sink: 0 }], things: [], cakes: [], items: [], signs: [], stops: [], goal: 8500, dealer: Infinity };
  if (kind) route.things.push({ ...makeThing(kind), x: 300, y: 190 });
  game.route = route;
  for (const b of game.buses) b.safe = 0;
  return game;
};
/** Holt sich ein Hindernis dieser Art aus einer echten Strecke. */
const makeThing = (kind: Kind) => {
  for (let n = 0; n < STAGES.length; n++) for (let seed = 1; seed < 9; seed++) {
    const found = makeRoute(n, 1, seeded(seed)).things.find((o) => o.kind === kind);
    if (found) return found;
  }
  throw new Error(`${kind} kommt nirgends vor`);
};

describe("Kaffeefahrt: Strecken", () => {
  it("hat zehn verschiedene Etappen", () => {
    expect(STAGES).toHaveLength(10);
    expect(new Set(STAGES.map((s) => s.look)).size).toBe(10);
    expect(Math.max(...STAGES.map((s) => s.name.length))).toBeLessThanOrEqual(20);
  });
  it("lässt an jeder Lücke genug Zeit zum Abspringen, auch bei ungünstigem Schaukeln", () => {
    for (const skill of [0, 1, 2] as const)
      for (const n of STAGES.keys())
        for (const round of [0, 2])
          for (let seed = 1; seed <= 12; seed++) {
            const { plats, grav } = makeRoute(n, skill, seeded(seed), round);
            for (let k = 1; k < plats.length; k++) {
              const [a, b] = [plats[k - 1]!, plats[k]!];
              const width = b.x0 - a.x1;
              expect(width).toBeGreaterThanOrEqual(0);
              if (!width) continue;
              const sink = a.kind === "platte" ? 7 : 0;
              const window = 2 * WHEEL + reach(b.y0 - a.y1 - a.bob - b.bob - sink, grav) - width;
              // Vom Trampolin federt es von selbst weiter.
              const steps = a.kind === "trampolin" ? 99 : window / CRUISE;
              if (steps < [14, 8, 5][skill]!) expect.fail(`${STAGES[n]!.name}, Stufe ${skill}, Runde ${round}, Zufall ${seed}: nur ${steps} Schritte bei ${a.x1}`);
            }
          }
  });
  it("trägt vom Trampolin von jeder Stelle aus in Reisetempo hinüber", () => {
    const { plats } = makeRoute(6, 1, seeded(1));
    const route = { plats, grav: 1, grip: 1 };
    for (const p of plats.filter((q) => q.kind === "trampolin"))
      for (let x = p.x0 - WHEEL + 1; x < p.x1 + WHEEL; x += 3) {
        const m = { ...still(x, p.y0 - 1), air: true, vy: 3 };
        for (let i = 0; i < 90 && (m.air || i < 3); i++) advance(m, IDLE, route, i);
        expect(m.y, `Absprung bei ${x - p.x0}`).toBeLessThan(H);
        expect(m.air).toBe(false);
      }
  });
  it("stellt Hindernisse auf festen Boden, weit genug von Start und Kanten", () => {
    for (const n of STAGES.keys())
      for (let seed = 1; seed <= 20; seed++) {
        const { plats, things, goal, items } = makeRoute(n, 1, seeded(seed));
        for (const o of things) {
          if (o.x < 330 || o.x > goal) expect.fail(`${o.kind} bei ${o.x}`);
          for (const d of [-90, -40, 0, 40, 75]) if (!platAt(plats, o.x + d)) expect.fail(`${STAGES[n]!.name}: ${o.kind} bei ${o.x} zu nah am Rand`);
        }
        for (const i of items) expect(groundAt(plats, i.x, 0)).toBeLessThan(H);
      }
  });
  it("ist in jeder Etappe und auf jeder Stufe ohne Absturz zu schaffen", () => {
    for (const n of STAGES.keys())
      for (const [skill, seed] of [[0, 1], [1, 2], [1, 3], [2, 4]] as const) {
        const game = new Kaffeefahrt(options(1, seed, skill));
        game["drowsy"] = 0;
        game.level = n;
        game["start"]();
        const lives = game.lives[0];
        for (let i = 0; i < 7000 && game.level === n && game.lives[0] >= lives; i++) game.update([game.bot(0), IDLE]);
        if (game.level === n) expect.fail(`${STAGES[n]!.name}, Stufe ${skill}, Zufall ${seed}: hängt bei ${Math.round(game.buses[0]!.x)} von ${game.route.goal}`);
      }
  });
});

describe("Kaffeefahrt: Bus", () => {
  it("springt mit langem Druck höher und weiter, Schirme machen die Landung sanft", () => {
    const jump = (hold: number, umbrella = false) => {
      const game = flat();
      const bus = game.buses[0]!;
      const x = bus.x;
      let top = 190;
      let i = 0;
      do {
        game.update([i < hold || (umbrella && bus.vy > 1) ? FIRE : IDLE, IDLE]);
        top = Math.min(top, bus.y);
        i++;
      } while (bus.air);
      return { high: 190 - top, far: bus.x - x, impact: bus.impact };
    };
    expect(jump(30).high).toBeGreaterThan(jump(3).high + 15);
    expect(jump(30).far).toBeGreaterThan(jump(3).far + 20);
    expect(jump(30).impact).toBeGreaterThan(3);
    expect(jump(30, true).impact).toBeLessThan(2.2);
  });
  it("bremst, gibt Gas und hängt nie ganz fest", () => {
    const speed = (x: number) => {
      const game = flat();
      run(game, 120, { ...IDLE, x });
      return game.buses[0]!.vx;
    };
    expect(speed(-1)).toBeGreaterThan(0.9);
    expect(speed(-1)).toBeLessThan(speed(0));
    expect(speed(0)).toBeLessThan(speed(1));
  });
  it("verliert an Kühen Fahrgäste, die Hupe verscheucht sie, ein Sprung geht darüber", () => {
    const hit = flat(1, "kuh");
    run(hit, 140);
    expect(riders(hit)).toBeLessThan(SEATS);
    const honk = flat(1, "kuh");
    run(honk, 40);
    run(honk, 100, { ...IDLE, y: -1 });
    expect(riders(honk)).toBe(SEATS);
    const over = flat(1, "kuh");
    while (over.buses[0]!.x < 262) run(over, 1);
    run(over, 60, FIRE);
    expect(riders(over)).toBe(SEATS);
  });
  it("kommt geduckt unter der Wäscheleine durch, aufrecht nicht", () => {
    for (const [y, all] of [[0, false], [1, true]] as const) {
      const game = flat(1, "leine");
      run(game, 150, { ...IDLE, y });
      expect(riders(game) === SEATS).toBe(all);
    }
  });
  it("wendet die Extras an", () => {
    const using = (k: Extra) => {
      const game = flat(1, "kiste");
      game.buses[0]!.extras[k] = 600;
      return game;
    };
    for (const k of ["decke", "kaffee", "blech"] as const) {
      const game = using(k);
      run(game, 140);
      expect(riders(game), k).toBe(SEATS);
    }
    const [plain, turbo] = [flat(), using("kaffee")];
    run(plain, 100);
    run(turbo, 100);
    expect(turbo.buses[0]!.x).toBeGreaterThan(plain.buses[0]!.x + 40);
    const twice = using("autogramm");
    twice["add"](0, 100, 0, 0);
    expect(twice.score[0]).toBe(200);
    const rocket = using("rakete");
    run(rocket, 26, FIRE);
    run(rocket, 1);
    run(rocket, 2, FIRE);
    expect(rocket.buses[0]!.vy).toBeLessThan(-2);
  });
  it("lässt alle Extras vorkommen", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 20; seed++) for (const i of makeRoute(0, 1, seeded(seed)).items) seen.add(i.kind);
    expect(seen.size).toBe(EXTRAS.length);
  });
  it("kostet beim Absturz einen Bus und fährt am letzten Haltepunkt weiter", () => {
    const game = new Kaffeefahrt(options());
    const stop = game.route.stops[0]!;
    const bus = game.buses[0]!;
    Object.assign(bus, { x: stop.x - 5, y: stop.y, stop: -1 });
    run(game, 10);
    expect(bus.stop).toBe(0);
    Object.assign(bus, { x: stop.x + 600, y: H + 40, air: true, vy: 5 });
    run(game, 1);
    expect(game.lives[0]).toBe(2);
    run(game, 80);
    expect(bus.mode).toBe("fahrt");
    expect(Math.abs(bus.x - stop.x)).toBeLessThan(30);
    expect(riders(game)).toBeGreaterThan(3);
  });
  it("nimmt an der Haltestelle langsam mehr Leute mit als schnell", () => {
    const board = (x: number) => {
      const game = flat();
      game.route.stops.push({ x: 400, y: 190, left: [3, 3] });
      game.buses[0]!.seats.fill(null, 2);
      run(game, 330, { ...IDLE, x });
      return riders(game);
    };
    expect(board(-1)).toBeGreaterThan(board(1));
  });
  it("wird den Teppichhändler mit dreimal Hupen los, sonst nimmt er jemanden mit", () => {
    const meet = (y: number) => {
      const game = flat();
      game.route.dealer = 120;
      run(game, 700, { ...IDLE, y });
      expect(game.dealer).toBeNull();
      return riders(game);
    };
    expect(meet(-1)).toBe(SEATS);
    expect(meet(0)).toBe(SEATS - 1);
  });
});

describe("Kaffeefahrt: zu zweit", () => {
  it("holt Abgehängte in der Seifenblase zurück und setzt sie auf freier Straße ab", () => {
    const game = flat(2);
    let bubble = false;
    for (let i = 0; i < 900; i++) {
      run(game, 1, GAS, { ...IDLE, x: -1 });
      bubble ||= game.buses[1]!.mode === "blase";
      expect(game.buses[1]!.x).toBeGreaterThan(game.cam - 45);
    }
    expect(bubble).toBe(true);
    expect(riders(game, 1)).toBeGreaterThan(0);
  });
  it("lässt den anderen weiterfahren, wenn einer ausscheidet", () => {
    const game = flat(2);
    game.lives[0] = 1;
    game.buses[0]!.seats.fill(null);
    run(game, 200);
    expect(game.buses[0]!.mode).toBe("aus");
    expect(game.buses[1]!.mode).toBe("fahrt");
    expect(game.result).toBeNull();
  });
  it("gibt Rot und Blau gleiche Aussichten", () => {
    const wins = [0, 0];
    for (let seed = 1; seed <= 6; seed++) {
      const game = new Kaffeefahrt(options(2, seed));
      for (let i = 0; i < 6000 && !game.result; i++) game.update([game.bot(0), game.bot(1)]);
      wins[game.score[0] > game.score[1] ? 0 : 1]!++;
    }
    expect(Math.min(...wins)).toBeGreaterThan(0);
  });
});

describe("Kaffeefahrt: Partien", () => {
  it("endet ohne Steuern schnell und nach drei Fahrten auf jeden Fall", () => {
    const idle = new Kaffeefahrt(options(1, 1, 0));
    for (let i = 0; i < 12000 && !idle.result; i++) run(idle, 1);
    expect(idle.result?.record).toBe(idle.score[0]);
    const last = new Kaffeefahrt(options());
    last.level = STAGES.length * 3 - 1;
    last.buses[0]!.mode = "ziel";
    run(last, 200);
    expect(last.result).not.toBeNull();
  });
  it("wird von Stufe zu Stufe schwerer; der Computer schafft auf Normal mehrere Etappen", () => {
    const levels = ([0, 1, 2] as const).map((skill) => {
      let sum = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const game = new Kaffeefahrt(options(1, seed, skill));
        for (let i = 0; i < 15000 && !game.result; i++) game.update([game.bot(0), IDLE]);
        sum += game.level;
      }
      return sum / 4;
    });
    expect(levels[0]).toBeGreaterThan(levels[2]!);
    expect(levels[1]).toBeGreaterThanOrEqual(2);
  });
  it("rechnet mit gleichem Zufall gleich, und der Computer verändert dabei nichts", () => {
    const [a, b] = [new Kaffeefahrt(options(2, 5)), new Kaffeefahrt(options(2, 5))];
    for (let i = 0; i < 1500; i++) {
      const inputs = [a.bot(0), a.bot(1)] as const;
      const before = JSON.stringify(a.state());
      a.bot(0);
      expect(JSON.stringify(a.state())).toBe(before);
      a.update(inputs);
      b.update(inputs);
    }
    expect(a.state()).toEqual(b.state());
  });
});
