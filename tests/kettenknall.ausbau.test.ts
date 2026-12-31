import { describe, expect, it } from "vitest";
import { IDLE } from "../src/game";
import { EXTRAS, Kettenknall, MAPS } from "../src/games/kettenknall";
import { seeded } from "../src/lockstep";

const FIRE = { ...IDLE, fire: true };
const options = (seed = 1) => ({ players: 2 as const, skill: 2 as const, sound: () => {}, random: seeded(seed) });
/** Leeres Feld mit Rand, darauf einzelne Felder "x,y": Zeichen. */
function field(tiles: Record<string, string> = {}): Kettenknall {
  const game = new Kettenknall(options());
  game.grid = Array.from({ length: 12 }, (_, y) => Array.from({ length: 16 }, (_, x) => tiles[`${x},${y}`] ?? (x % 15 && y % 11 ? "." : "#")));
  for (const t of game.tanks) t.cooldown = 0;
  return game;
}
const run = (game: Kettenknall, ticks: number, red = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, IDLE]);
};

describe("Kettenknall, Ausbau", () => {
  it("hat 16 Schauplätze und neun Extras", () => {
    expect(new Set(MAPS.map((m) => m.name)).size).toBe(16);
    expect(new Set(EXTRAS).size).toBe(9);
  });
  it("schlägt mit Abrissgranaten Löcher in Mauern, nie in den Rand", () => {
    const game = field({ "5,6": "#" });
    Object.assign(game.tanks[0], { y: 130, breaker: 1 });
    run(game, 1, FIRE);
    run(game, 40);
    expect(game.grid[6]![5]).toBe(".");
    expect(game.shells).toHaveLength(0);
    Object.assign(game.tanks[0], { x: 42, a: Math.PI, breaker: 1, cooldown: 0 });
    run(game, 1, FIRE);
    run(game, 30);
    expect(game.grid[6]![0]).toBe("#");
  });
  it("verdreht beim Wirrwarr dem Gegner die Lenkung, bis er abklingt", () => {
    const game = field();
    game.take("wirr", 1, { x: 60, y: 60 });
    const { x } = game.tanks[0];
    run(game, 10, { ...IDLE, y: -1 });
    expect(game.tanks[0].x).toBeLessThan(x);
    expect(game.tanks[1].dizzy).toBe(0);
    run(game, 240);
    expect(game.tanks[0].dizzy).toBe(0);
  });
  it("sprengt mit einem Fass alle in der Nähe, samt Nachbarfass und Ziegeln", () => {
    const game = field({ "5,6": "f", "6,6": "f", "6,5": "x" });
    Object.assign(game.tanks[0], { x: 42, y: 130 });
    Object.assign(game.tanks[1], { x: 150, y: 130 });
    run(game, 1, FIRE);
    run(game, 40);
    expect(game.score).toEqual([1, 0]);
    expect(game.grid.flat().filter((c) => "fx".includes(c))).toHaveLength(0);
  });
  it("rutscht auf Eis weiter und kommt im Morast langsam voran", () => {
    const all = (c: string) => Object.fromEntries(Array.from({ length: 140 }, (_, i) => [`${1 + (i % 14)},${1 + Math.floor(i / 14)}`, c]));
    const way = (tiles: Record<string, string>) => {
      const game = field(tiles);
      const from = game.tanks[0].x;
      run(game, 40, { ...IDLE, y: -1 });
      const stop = game.tanks[0].x;
      run(game, 40);
      return [stop - from, game.tanks[0].x - stop] as const;
    };
    expect(way({})[1]).toBe(0);
    expect(way(all("e"))[1]).toBeGreaterThan(8);
    expect(way(all("m"))[0]).toBeCloseTo(40 * 1.05 * 0.55);
  });
  it("lässt den Computer auf jedem neuen Schauplatz treffen", () => {
    for (let map = 10; map < MAPS.length; map++) {
      let hits = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const game = new Kettenknall(options(seed));
        game["map"] = -1;
        game["enter"](map);
        for (let t = 0; t < 60 * 40; t++) game.update([game.bot(0), game.bot(1)]);
        hits += game.score[0] + game.score[1];
      }
      expect(hits, MAPS[map]!.name).toBeGreaterThan(5);
    }
  });
});
