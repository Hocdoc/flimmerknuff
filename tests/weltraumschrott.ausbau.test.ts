import { describe, expect, it } from "vitest";
import { IDLE, W } from "../src/game";
import { EXTRAS, SECTORS, Weltraumschrott, type Junk } from "../src/games/weltraumschrott";
import { seeded } from "../src/lockstep";

const FIRE = { ...IDLE, fire: true };
const start = (level = 1, players: 1 | 2 = 1, seed = 1) => {
  const game = new Weltraumschrott({ players, skill: 1, sound: () => {}, random: seeded(seed) });
  game.level = level - 1;
  game["startLevel"]();
  return game;
};
const junk = (x: number, y: number, size: 0 | 1 | 2, look = 0): Junk => ({ x, y, vx: 0, vy: 0, size, look, spin: 0, turn: 0 });
const run = (game: Weltraumschrott, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};

describe("Weltraumschrott, Ausbau", () => {
  it("sprengt mit einem Giftfass alles in der Nähe, auch das Schiff, und zieht dabei nur ein Leben ab", () => {
    const game = start();
    const s = game.ships[0]!;
    Object.assign(s, { x: 100, y: 100, safe: 0 });
    game.junk = [junk(112, 100, 1, 2), junk(140, 100, 0), junk(250, 200, 0)];
    game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
    expect(game.junk.map((j) => j.x)).toEqual([250]);
  });
  it("verschluckt am Schwarzen Loch Schiff und Schrott und spuckt sie anderswo aus", () => {
    const game = start(4);
    expect(game.sector).toBe("loch");
    expect(Math.abs(game.ships[0]!.x - W / 2)).toBeGreaterThan(80);
    Object.assign(game.ships[0]!, { x: 164, y: 121, safe: 0 });
    game.junk = [junk(158, 122, 1)];
    game.update([IDLE, IDLE]);
    for (const b of [game.ships[0]!, game.junk[0]!]) expect(Math.hypot(b.x - 160, b.y - 120)).toBeGreaterThan(60);
    expect(game.lives[0]).toBe(3);
  });
  it("lässt den Kapitän erst nach mehreren Treffern untergehen, bei ihm gibt es ein Extra", () => {
    const game = start(7);
    expect(game.pirate?.captain).toBe(true);
    const hp = game.pirate!.hp;
    for (let n = 0; n < hp; n++) {
      expect(game.pirate).not.toBeNull();
      game["hitPirate"](0);
    }
    expect([game.pirate, game.score[0]]).toEqual([null, 1500]);
    expect(game.extra).not.toBeNull();
  });
  it("gibt jedem Extra seine Wirkung", () => {
    for (const extra of EXTRAS) {
      const game = start();
      const s = game.ships[0]!;
      Object.assign(s, { x: 100, y: 100, a: 0 });
      game.junk = [junk(300, 230, 2), junk(200, 20, 0)];
      game.take(extra, 0);
      if (extra === "schild") expect(s.shield).toBe(true);
      else if (extra === "bombe") expect(game.junk).toHaveLength(1);
      else if (extra === "uhr") {
        game.junk[0]!.vx = 1;
        run(game, 10);
        expect(game.junk[0]!.x).toBeCloseTo(304);
      } else if (extra === "birne") {
        game.junk = [junk(122, 100, 0), junk(300, 230, 2)];
        run(game, 60);
        expect(game.score[0]).toBe(100);
      } else {
        game.junk[1] = junk(180, 130, 0);
        game.update([FIRE, IDLE]);
        expect(game.lasers).toHaveLength(extra === "faecher" ? 3 : 1);
        run(game, 45);
        if (extra === "sucher") expect(game.score[0]).toBe(100);
      }
    }
  });
  it("belohnt das Einladen der Kuh", () => {
    const game = start(8);
    Object.assign(game.ships[0]!, { x: 100, y: 100 });
    game.cow = { x: 105, y: 100, vx: 0.4 };
    game.update([IDLE, IDLE]);
    expect([game.score[0], game.cow]).toEqual([500, null]);
  });
  it("ist in jedem Sektor für zwei Computer zu schaffen", () => {
    for (let level = 1; level <= SECTORS.length; level++) {
      let won = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const game = start(level, 2, seed);
        for (let t = 0; t < 60 * 200 && !game.result && game.level === level; t++) game.update([game.bot(0), game.bot(1)]);
        if (game.level > level) won++;
      }
      expect(won, SECTORS[level - 1]).toBeGreaterThan(0);
    }
  });
});
