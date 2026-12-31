import { describe, expect, it } from "vitest";
import { IDLE, type PlayerInput, type Skill } from "../src/game";
import { BREATH, CELL, COLS, CRYSTAL, EARTH, EXTRAS, FREE, GOAL, LAMP, LIGHT, MAX_ROUNDS, QUAKE, ROCK, ROWS, TOUGH, Tunnelblick, WATER, type Extra } from "../src/games/tunnelblick";
import { seeded } from "../src/lockstep";

const PLACES = 10;
const options = (seed = 1, skill: Skill = 1) => ({ players: 2 as const, skill, sound: () => {}, random: seeded(seed) });
const RIGHT: PlayerInput = { ...IDLE, x: 1 };
const FIRE: PlayerInput = { ...IDLE, fire: true };
/** Leere Versuchskarte ohne Tiere und Extras: nur Erde, Rot bei (300, 200), Blau weit weg. */
function field(material = EARTH, place = 0): Tunnelblick {
  const game = new Tunnelblick(options());
  game["left"] = [place];
  game["startRound"]();
  for (let r = 3; r < ROWS - 3; r++) for (let c = 32; c < COLS - 32; c++) game.cells[r * COLS + c] = material;
  Object.assign(game, { items: [], animals: [], barrels: [], tracks: [], found: [[], []] });
  Object.assign(game.moles[0], { x: 300, y: 200, a: 0 });
  game["carve"](300, 200, 9);
  return game;
}
const run = (game: Tunnelblick, n: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < n; i++) game.update([red, blue]);
};

describe("Tunnelblick", () => {
  it("baut zehn verschiedene, punktsymmetrische Karten, auf denen man zueinander kommt", () => {
    for (let seed = 1; seed <= 4; seed++) {
      const game = new Tunnelblick(options(seed));
      const seen = new Set<string>();
      for (let k = 0; k < PLACES; k++) {
        if (k) game["startRound"]();
        seen.add(game.place.id);
        const [a, b] = game.nests;
        const reach = game.reach();
        expect(reach[game["cell"](b!.x, b!.y)], game.place.id).toBe(1);
        expect([a!.x + b!.x, a!.y + b!.y]).toEqual([COLS * CELL, ROWS * CELL]);
        expect(game.cells.every((m, i) => m === game.cells[COLS * ROWS - 1 - i] || game.changed.length > 0)).toBe(true);
        for (const n of game.items) {
          expect(reach[game["cell"](n.x, n.y)], `${game.place.id} ${n.kind}`).toBe(1);
          expect(game.items.some((o) => o.kind === n.kind && Math.abs(o.x + n.x - COLS * CELL) < 0.01 && Math.abs(o.y + n.y - ROWS * CELL) < 0.01)).toBe(true);
        }
      }
      expect(seen.size).toBe(PLACES);
    }
  });

  it("gräbt langsam, laut und mit Energie, läuft im Gang schnell und leise", () => {
    const dig = field();
    run(dig, 60, RIGHT);
    const free = field(FREE);
    run(free, 60, RIGHT);
    const way = (g: Tunnelblick) => g.moles[0].x - 300;
    expect(way(dig)).toBeGreaterThan(25);
    expect(way(free)).toBeGreaterThan(way(dig) * 2);
    expect(free.moles[0].energy).toBeGreaterThan(dig.moles[0].energy + 2);
    expect(dig.signals[1].length).toBeGreaterThan(0);
    expect(free.signals[1]).toHaveLength(0);
    const slow = field(TOUGH);
    run(slow, 60, RIGHT);
    expect(way(slow)).toBeLessThan(way(dig) * 0.8);
    const wet = field(WATER);
    run(wet, 60, RIGHT);
    expect(way(wet)).toBeLessThan(way(free) * 0.6);
    const wall = field(ROCK);
    run(wall, 200, RIGHT);
    expect(way(wall)).toBeLessThan(12);
  });

  it("tankt und heilt im eigenen Bau, im fremden langsamer und ohne Heilung", () => {
    const at = (nest: number) => {
      const game = field();
      Object.assign(game.moles[0], { ...game.nests[nest]!, energy: 10, armor: 50 });
      Object.assign(game.moles[1], { x: 400, y: 60 });
      run(game, 60);
      return game.moles[0];
    };
    expect(at(0).energy).toBeGreaterThan(at(1).energy + 15);
    expect(at(1).energy).toBeGreaterThan(20);
    expect(at(0).armor).toBeGreaterThan(55);
    expect(at(1).armor).toBe(50);
  });

  it("lässt niemanden ohne Energie festsitzen", () => {
    const game = field();
    game.moles[0].energy = 0;
    run(game, 100, RIGHT);
    expect(game.moles[0].x).toBeGreaterThan(318);
    run(game, 400);
    expect(game.moles[0].energy).toBeGreaterThan(BREATH - 1);
  });

  it("schießt Löcher in die Erde, trifft mit Zielhilfe und prallt an Kristall ab", () => {
    const hole = field();
    run(hole, 40, FIRE);
    expect(hole.cells[hole["cell"](312, 200)]).toBe(FREE);
    expect(hole.moles[0].energy).toBeLessThan(100);
    const hit = field(FREE);
    Object.assign(hit.moles[1], { x: 340, y: 210 });
    run(hit, 20, FIRE);
    expect(hit.moles[1].armor).toBeLessThan(100);
    const back = field(FREE);
    for (let r = 40; r < 60; r++) for (let c = 85; c < 90; c++) back.cells[r * COLS + c] = CRYSTAL;
    run(back, 1, FIRE);
    run(back, 20);
    expect(back.shots[0]!.vx).toBeLessThan(0);
  });

  it("gibt jedem Extra seine Wirkung", () => {
    const take = (kind: Extra, material = EARTH) => {
      const game = field(material);
      Object.assign(game.moles[0], { armor: 40, energy: 40 });
      game.items = [{ x: 300, y: 200, kind }];
      run(game, 1);
      expect(game.items).toHaveLength(0);
      return game;
    };
    expect(EXTRAS).toHaveLength(8);
    expect(take("wurm").moles[0].armor).toBe(80);
    expect(take("kaffee").moles[0].energy).toBe(100);
    expect(take("kompass").moles[0].compass).toBeGreaterThan(0);
    expect([field().lightOf(0), take("lampe").lightOf(0)]).toEqual([LIGHT, LAMP]);
    const claw = take("kralle");
    run(claw, 40, RIGHT);
    expect(claw.moles[0].x).toBeGreaterThan(345);
    const ball = take("prellschuss", ROCK);
    run(ball, 2);
    run(ball, 1, FIRE);
    run(ball, 2);
    expect(ball.shots).toHaveLength(1);
    // Dynamit sprengt sogar Fels.
    const bang = take("dynamit", ROCK);
    run(bang, 1);
    run(bang, 1, FIRE);
    expect(bang.bombs).toHaveLength(1);
    run(bang, 80);
    expect(bang.cells[bang["cell"](325, 200)]).toBe(FREE);
    // Auf die Knallerbse tritt nur der andere.
    const pea = take("knallerbse", FREE);
    run(pea, 1);
    run(pea, 1, FIRE);
    run(pea, 60);
    expect(pea.bombs).toHaveLength(1);
    pea.moles[0].x = 200;
    Object.assign(pea.moles[1], { x: 305, y: 200 });
    run(pea, 1);
    expect(pea.bombs).toHaveLength(0);
    expect(pea.moles[1].armor).toBeLessThan(80);
  });

  it("lässt den Zug überfahren und die Ameisen Gänge zuschütten", () => {
    const train = field(FREE);
    train["left"] = [3];
    train["startRound"]();
    Object.assign(train.moles[0], { x: 400, y: train.tracks[0]! });
    run(train, 780);
    expect(train.moles[0].armor).toBeLessThan(70);
    expect(Math.abs(train.moles[0].y - train.tracks[0]!)).toBeGreaterThan(16);
    const ants = field(EARTH, 7);
    ants["first"] = ants.cells.slice();
    ants["first"][ants["cell"](500, 300)] = EARTH;
    ants["carve"](500, 300, 6);
    ants["refill"](500, 300);
    expect(ants.cells[ants["cell"](500, 300)]).toBe(EARTH);
  });

  it("wird mit dem Erdbeben enger und endet auch, wenn niemand etwas tut", () => {
    const game = new Tunnelblick(options(3));
    run(game, QUAKE);
    expect(game.over).toBe(false);
    for (let i = 0; i < 2400 && !game.over; i++) run(game, 1);
    expect(game.over).toBe(true);
    let n = 0;
    for (; n < 60 * 60 * 20 && !game.result; n++) run(game, 1);
    expect(game.result).not.toBeNull();
    expect(game.round).toBeLessThanOrEqual(MAX_ROUNDS);
  });

  it("verrät dem Computer nicht, wo der andere steckt", () => {
    const [a, b] = [1, 2].map(() => new Tunnelblick(options(5, 2)));
    for (let i = 0; i < 240; i++) {
      // Rot steht im einen Spiel ganz woanders, macht aber keinen Lärm.
      Object.assign(a!.moles[0], { x: 60, y: 60 });
      Object.assign(b!.moles[0], { x: 60, y: 480 });
      const [p, q] = [a!, b!].map((g) => {
        g.animals = [];
        g.signals = [[], []];
        return g.bot(1);
      });
      expect(p).toEqual(q);
      a!.update([IDLE, p!]);
      b!.update([IDLE, q!]);
    }
  });

  it("kommt mit dem Computer zu einem Ende, und stärker gewinnt gegen schwächer", () => {
    for (const [low, high] of [[0, 1], [1, 2]] as const) {
      const won = [0, 0];
      for (let seed = 1; seed <= 4; seed++) {
        const o = { ...options(seed), skill: low as Skill };
        const game = new Tunnelblick(o);
        const strong = seed % 2;
        for (let i = 0; i < 60 * 60 * 10 && !game.result; i++) {
          o.skill = strong === 0 ? high : low;
          const red = game.bot(0);
          o.skill = strong === 1 ? high : low;
          game.update([red, game.bot(1)]);
        }
        expect(Math.max(...game.score)).toBe(GOAL);
        won[0]! += game.score[strong]!;
        won[1]! += game.score[1 - strong]!;
      }
      expect(won[0]!, `Stufe ${high} gegen ${low}`).toBeGreaterThan(won[1]!);
    }
  });
});
