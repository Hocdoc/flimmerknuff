import { describe, expect, it } from "vitest";
import { angleTo, IDLE } from "../src/game";
import { GOAL, Rasenrowdys, TRACKS } from "../src/games/rasenrowdys";
import { seeded } from "../src/lockstep";

const options = (seed = 1) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const UP = { ...IDLE, y: -1 };
/** Rennen auf dieser Strecke, der Startschuss ist gefallen, nichts liegt herum. */
const on = (track = 0, seed = 1) => {
  const game = new Rasenrowdys(options(seed));
  if (track) {
    game["unseen"] = [track];
    game["startRace"]();
  }
  for (let i = 0; i < 150; i++) game.update([IDLE, IDLE]);
  return game;
};
const bare = (track = 0) => {
  const game = on(track);
  Object.assign(game, { puddles: [], cans: [], crates: [], moles: [], moleIn: 9999, ramp: { x: -99, y: -99, a: 0 } });
  return game;
};

describe("Rasenrowdys, Ausbau", () => {
  it("hat zehn Strecken, stellt die Schanze auf ein gerades Stück und tauscht die Startplätze", () => {
    expect(new Set(TRACKS.map((t) => t.name)).size).toBe(10);
    TRACKS.forEach((track, n) => {
      const { ramp, line } = on(n);
      const at = line.findIndex((p) => p.x === ramp.x && p.y === ramp.y);
      const land = line[(at + 12) % line.length]!;
      expect(Math.abs(angleTo(ramp.a, Math.atan2(land.y - ramp.y, land.x - ramp.x))), track.name).toBeLessThan(0.35);
    });
    const game = new Rasenrowdys(options());
    const side = () => Math.sign(game.mowers[0].y - game.mowers[1].y);
    const first = side();
    game["unseen"] = [0];
    game["startRace"]();
    expect(side()).toBe(-first);
  });
  it("legt mit Feuer die Bananenschale statt des Turbos, und wer drüberfährt, dreht sich", () => {
    const game = bare();
    const [red, blue] = game.mowers;
    game.take(red, "banane");
    game.update([FIRE, IDLE]);
    expect([game.peels.length, red.item, red.turbo]).toEqual([1, false, 0]);
    const turbos = red.turbos;
    for (let i = 0; i < 20; i++) game.update([IDLE, IDLE]);
    Object.assign(blue, { x: game.peels[0]!.x, y: game.peels[0]!.y });
    game.update([FIRE, IDLE]);
    expect([game.peels.length, blue.spin > 0, red.turbos]).toEqual([0, true, turbos - 1]);
  });
  it("fährt mit Monsterreifen flott durchs hohe Gras und Maulwurfshügel platt", () => {
    const speed = (big: boolean) => {
      const game = bare();
      const [red, blue] = game.mowers;
      Object.assign(blue, { x: 300, y: 230 });
      Object.assign(red, { x: 100, y: 120, a: 0 });
      if (big) game.take(red, "reifen");
      for (let i = 0; i < 60; i++) game.update([UP, IDLE]);
      const before = red.vx;
      game.moles = [{ x: red.x, y: red.y, age: 100 }];
      game.update([UP, IDLE]);
      expect(game.moles).toHaveLength(0);
      return [before, red.vx / before];
    };
    const [slow, stopped] = speed(false);
    const [fast, kept] = speed(true);
    expect(fast).toBeGreaterThan(slow! * 1.5);
    expect(stopped).toBeLessThan(0.4);
    expect(kept).toBeGreaterThan(0.9);
  });
  it("fliegt über die Schanze und über Pfützen dahinter", () => {
    const game = bare();
    const [red] = game.mowers;
    game.ramp = { x: 130, y: 30, a: 0 };
    game.puddles = [{ x: 155, y: 30 }];
    Object.assign(red, { x: 124, y: 30, vx: 1.5, vy: 0, a: 0 });
    for (let i = 0; i < 4; i++) game.update([UP, IDLE]);
    expect(red.air).toBeGreaterThan(0);
    for (let i = 0; i < 32; i++) game.update([UP, IDLE]);
    expect([red.air, red.spin]).toEqual([0, 0]);
    expect(red.x).toBeGreaterThan(180);
  });
  it("lässt den Computer jede Strecke zu Ende fahren, ohne Vorteil für Rot oder Blau", () => {
    const won = [0, 0];
    TRACKS.forEach((track, n) => {
      for (let seed = 1; seed <= 6; seed++) {
        const game = on(n, seed);
        let ticks = 0;
        for (; ticks < 60 * 100 && game.score[0] + game.score[1] === 0; ticks++) game.update([game.bot(0), game.bot(1)]);
        if (ticks === 60 * 100) expect.fail(`${track.name} dauert zu lange`);
        won[0]! += game.score[0];
        won[1]! += game.score[1];
      }
    });
    expect(Math.min(...won)).toBeGreaterThan(18);
    const game = new Rasenrowdys(options(3));
    for (let i = 0; i < 60 * 600 && !game.result; i++) game.update([game.bot(0), game.bot(1)]);
    expect(Math.max(...game.score)).toBe(GOAL);
  });
});
