import { describe, expect, it } from "vitest";
import { H, IDLE, W, type PlayerInput, type Skill } from "../src/game";
import { Gartenzwergkrieg, GARDENS, GOAL, HOLD, HP, MAX_ROUNDS, TURN, WEAPONS, WET, type Shot, type Weapon } from "../src/games/gartenzwergkrieg";
import { seeded } from "../src/lockstep";

const create = (seed = 1, skill: Skill = 1) => new Gartenzwergkrieg({ players: 2, skill, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const RIGHT = { ...IDLE, x: 1 };
/** Dieselbe Eingabe für beide, nur wer am Zug ist, hört darauf. */
const run = (game: Gartenzwergkrieg, ticks: number, input: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([input, input]);
};
/** Zug mit gewählter Kanne, bereit zum Laufen und Zielen. */
const ready = (seed = 1) => {
  const game = create(seed);
  game.wind = 0;
  run(game, 2);
  run(game, 2, FIRE);
  run(game, 2);
  expect(game.phase).toBe("zug");
  return game;
};
/** Ebener Boden auf Höhe 200, alle Zwerge weit auseinander, keine Säcke. */
const flat = () => {
  const game = ready();
  game.soil.fill(0);
  game.soil.fill(1, 200 * W);
  game.sacks = [];
  game.gnomes.forEach((g, i) => Object.assign(g, { x: 20 + i * 55, y: 200, air: false, face: 1 }));
  game.active = game.gnomes.findIndex((g) => g.team === game.turn);
  return game;
};
const shot = (kind: Shot["kind"], x: number, y: number, vx: number, vy: number): Shot => ({ kind, x, y, vx, vy, team: 0, by: -1, age: 0, mode: 0 });
/** Lässt das Geschoss samt allem, was daraus wird, zu Ende fliegen. */
const settle = (game: Gartenzwergkrieg, ...shots: Shot[]) => {
  game.phase = "flucht";
  game.clock = 5000;
  game.shots = shots;
  for (let i = 0; i < 900 && game.shots.length; i++) run(game, 1);
  expect(game.shots).toHaveLength(0);
  run(game, 90);
};

describe("Gartenzwergkrieg", () => {
  it("hat zehn verschiedene Gärten, spiegelbildlich, mit sicherem Platz für alle", () => {
    expect(GARDENS.length).toBeGreaterThanOrEqual(8);
    const shapes = new Set<string>();
    for (const [i, garden] of GARDENS.entries()) for (let seed = 1; seed <= 3; seed++) {
      const game = create(seed);
      game.build(i);
      let holes = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) {
        if (game.soil[y * W + x] !== game.soil[y * W + W - 1 - x]) expect.fail(`${garden.name}: ${x},${y} nicht gespiegelt`);
        // Luft unter festem Boden: Höhle oder Überhang
        if (y && !game.solid(x, y) && game.solid(x, y - 1)) holes++;
      }
      expect(holes, garden.name).toBeGreaterThan(10);
      if (seed === 1) shapes.add(game.soil.join(""));
      for (let k = 0; k < 3; k++) {
        const [red, blue] = [game.gnomes[k]!, game.gnomes[k + 3]!];
        expect(red.x + blue.x, garden.name).toBe(W - 1);
        expect(red.y, garden.name).toBe(blue.y);
      }
      game.phase = "flucht";
      run(game, 120);
      for (const g of game.gnomes) {
        expect([g.hp, g.air], garden.name).toEqual([HP, false]);
        expect(g.y, garden.name).toBeLessThan(game.water - 15);
      }
    }
    expect(shapes.size).toBe(GARDENS.length);
  });

  it("unterscheidet Tippen und Halten: hüpfen, schießen, Rad öffnen, abbrechen", () => {
    const hop = ready();
    run(hop, HOLD - 5, FIRE);
    run(hop, 2);
    expect([hop.shots.length, hop.phase, hop.gnomes[hop.active]!.air]).toEqual([0, "zug", true]);

    const fire = ready();
    run(fire, HOLD + 40, FIRE);
    expect(fire.charge).toBeGreaterThan(0.4);
    run(fire, 1);
    expect([fire.shots.length, fire.phase]).toEqual([1, "flucht"]);

    const wheel = ready();
    run(wheel, 4, { ...FIRE, y: 1 });
    run(wheel, 1, { ...IDLE, y: 1 });
    expect(wheel.phase).toBe("rad");

    const cancel = ready();
    run(cancel, HOLD + 20, FIRE);
    run(cancel, 2, { ...FIRE, x: 1 });
    expect(cancel.charge).toBeNull();
    // Weiter gehaltenes Feuer lädt nicht gleich wieder.
    run(cancel, 60, FIRE);
    run(cancel, 2);
    expect([cancel.shots.length, cancel.phase]).toEqual([0, "zug"]);
  });

  it("schießt nicht, wenn Feuer seit dem vorigen Zug gehalten wird, und gibt nach Ablauf ab", () => {
    const game = create();
    run(game, 300, FIRE);
    expect([game.phase, game.shots.length]).toEqual(["rad", 0]);
    const { turn } = game;
    run(game, TURN);
    expect(game.turn).toBe(1 - turn);
    expect(game.turns).toBe(1);
  });

  it("läuft über Hügel und dreht sich bei kurzem Antippen nur um", () => {
    const game = flat();
    const g = game.gnomes[game.active]!;
    g.face = -1;
    const { x } = g;
    run(game, 4, RIGHT);
    run(game, 1);
    expect([g.face, g.x]).toEqual([1, x]);
    run(game, 40, RIGHT);
    expect(g.x).toBeGreaterThan(x + 15);
  });

  it("gibt jeder Waffe ihre Wirkung", () => {
    // Knaller treffen den Gegner, reißen ein Loch und schleudern.
    for (const kind of ["kanne", "kuerbis", "karre", "maulwurf"] as const) {
      const game = flat();
      const foe = game.gnomes[3]!;
      settle(game, kind === "karre" ? shot(kind, foe.x - 40, 199, 1.8, 0) : kind === "maulwurf" ? shot(kind, foe.x - 30, 195, 2.4, 0.9) : shot(kind, foe.x - 10, 170, 0.1, 1));
      expect(foe.hp, kind).toBeLessThan(HP);
      expect(game.soil.subarray(200 * W).includes(0), kind).toBe(true);
    }
    // Die Kartoffel wartet auf ihren Zünder.
    const potato = flat();
    potato.phase = "flucht";
    potato.clock = 999;
    potato.shots = [shot("kartoffel", 150, 180, 0.4, 0)];
    run(potato, 150);
    expect(potato.shots).toHaveLength(1);
    run(potato, 40);
    expect(potato.shots).toHaveLength(0);
    expect(potato.soil.subarray(200 * W).includes(0)).toBe(true);
    // Bienen stechen nur Gegner, der Sprenger macht alle nass.
    const bees = flat();
    Object.assign(bees.gnomes[1]!, { x: bees.gnomes[3]!.x - 12 });
    settle(bees, shot("bienen", bees.gnomes[3]!.x, 150, 0, 1));
    expect(bees.gnomes[3]!.hp).toBeLessThan(HP - 15);
    expect(bees.gnomes[1]!.hp).toBe(HP);
    const spray = flat();
    settle(spray, shot("sprenger", spray.gnomes[3]!.x - 14, 190, 0, 0.5));
    expect(spray.gnomes[3]!.hp).toBeLessThan(HP);
    // Der Topfregen trifft breit.
    const pots = flat();
    settle(pots, shot("topfregen", 150, 190, 0, 1));
    const width = [...pots.soil.subarray(202 * W, 203 * W)].filter((m) => !m).length;
    expect(width).toBeGreaterThan(50);
  });

  it("schlägt mit der Harke nur in Blickrichtung", () => {
    const game = flat();
    const me = game.gnomes[game.active]!;
    const [front, behind] = game.gnomes.filter((g) => g.team !== me.team);
    front!.x = me.x + 12;
    behind!.x = me.x - 12;
    game.weapon = "harke";
    run(game, HOLD + 30, FIRE);
    expect(front!.hp).toBeLessThan(HP);
    expect(behind!.hp).toBe(HP);
    expect(front!.x).toBeGreaterThan(me.x + 20);
  });

  it("verteilt mit Paketen Leben, Topf, Kaffee und Waffen", () => {
    const game = flat();
    const g = game.gnomes[game.active]!;
    g.hp = 20;
    const before = WEAPONS.reduce((n, w) => n + Math.min(99, game.stock[g.team][w]), 0);
    for (const kind of ["herz", "topf", "kaffee", "waffe"] as const) {
      game.crates = [{ x: g.x, y: g.y, kind, land: true }];
      run(game, 1);
    }
    expect([g.hp, g.helm, g.coffee]).toEqual([50, 40, true]);
    expect(WEAPONS.reduce((n, w) => n + Math.min(99, game.stock[g.team][w]), 0)).toBe(before + 1);
    // Der Topf schluckt den ersten Knall, Kaffee schenkt einen zweiten Schuss.
    game.explode(g.x + 14, g.y - 7, 17, 40);
    expect(g.hp).toBe(50);
    run(game, 60);
    run(game, HOLD + 30, FIRE);
    run(game, 1);
    expect([game.shots.length, game.phase, g.coffee]).toEqual([1, "rad", false]);
  });

  it("lässt den Teich steigen; Wasser ist tödlich, und der letzte Überlebende holt die Runde", () => {
    const game = flat();
    game.turns = WET - 1;
    const { water } = game;
    game.phase = "ruhe";
    run(game, 100);
    expect(game.water).toBeLessThan(water);
    const other = flat();
    for (const g of other.gnomes) if (g.team === 1) Object.assign(g, { y: H + 5, air: true });
    run(other, 100);
    if (other.phase !== "ende") run(other, 100);
    expect(other.score).toEqual([1, 0]);
  });

  it("endet auch, wenn niemand etwas tut", () => {
    const game = create(3);
    for (let i = 0; i < 60 * 60 * 40 && !game.result; i++) run(game, 1);
    expect(game.result).not.toBeNull();
    expect(game.round).toBeLessThanOrEqual(MAX_ROUNDS);
  });

  it("endet Computer gegen Computer mit einem Sieger, ohne dass bot() das Spiel verändert", () => {
    const used = new Set<Weapon>();
    for (let seed = 1; seed <= 2; seed++) {
      const game = create(seed);
      let ticks = 0;
      for (; ticks < 60 * 60 * 10 && !game.result; ticks++) {
        const before = ticks % 50 ? "" : JSON.stringify([game.gnomes, game.shots, game.crates, game.stock, game.phase]);
        const inputs = [game.bot(0), game.bot(1)] as const;
        if (before) expect(JSON.stringify([game.gnomes, game.shots, game.crates, game.stock, game.phase])).toBe(before);
        const { phase } = game;
        game.update(inputs);
        if (phase === "zug" && game.phase === "flucht") used.add(game.weapon);
      }
      expect(game.result, `Partie ${seed}`).not.toBeNull();
      expect(Math.max(...game.score)).toBeLessThanOrEqual(GOAL);
      expect(ticks).toBeGreaterThan(60 * 60);
    }
    expect(used.size).toBeGreaterThanOrEqual(4);
  });

  it("macht den Computer von Stufe zu Stufe stärker", () => {
    // Rot spielt immer normal, Blau in der jeweiligen Stufe.
    const lead = ([0, 2] as const).map((skill) => {
      let sum = 0;
      for (let seed = 14; seed <= 16; seed++) {
        const game = create(seed);
        while (!game.result) {
          game["o"].skill = 1;
          const red = game.bot(0);
          game["o"].skill = skill;
          game.update([red, game.bot(1)]);
        }
        sum += game.score[1] - game.score[0];
      }
      return sum;
    });
    expect(lead[0]).toBeLessThan(0);
    expect(lead[1]).toBeGreaterThan(0);
  });
});
