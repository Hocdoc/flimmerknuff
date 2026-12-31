import { describe, expect, it } from "vitest";
import { IDLE, W } from "../src/game";
import { GOAL, HP, Knoedelkanone, LANDS, type Dumpling } from "../src/games/knoedelkanone";
import { seeded } from "../src/lockstep";

const options = (seed = 1) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const both = (game: Knoedelkanone) => game.update([game.bot(0), game.bot(1)]);
/** Lässt einen Knödel dieser Sorte fliegen, bis er weg ist. */
const shoot = (game: Knoedelkanone, kind: Dumpling, from: Partial<Knoedelkanone["shots"][number]>) => {
  game.wind = 0;
  game.kind = kind;
  game.shots = [{ ...game["launch"](0, 0.8, 0.5), ...from }];
  for (let i = 0; i < 900 && game.shots.length; i++) game.update([IDLE, IDLE]);
  expect(game.shots).toHaveLength(0);
};

describe("Knödelkanone, Ausbau", () => {
  it("zeigt acht Gegenden, jede erst wieder, wenn alle dran waren, mit Platz für Burgen und Ballon", () => {
    const game = new Knoedelkanone(options());
    const seen = [game["land"]];
    for (let i = 1; i < 8; i++) {
      game["startRound"]();
      seen.push(game["land"]);
      for (const c of game.castles) for (let x = c.x - 9; x <= c.x + 9; x++) expect(game.ground[x]).toBe(c.y);
      expect(Math.min(...game.ground.slice(W / 2 - 12, W / 2 + 12))).toBeGreaterThan(game.balloon.y + 15);
    }
    expect(LANDS).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);
  });
  it("gibt jeder Sorte ihre Eigenart", () => {
    const flat = () => {
      const game = new Knoedelkanone(options());
      game.ground = game.ground.map((_, x) => (x > 150 && x < 170 ? 160 : 205));
      game.balloon.popped = 0;
      for (const c of game.castles) c.y = 205;
      return game;
    };
    // Germ schüttet an, die anderen graben.
    const germ = flat();
    shoot(germ, "germ", { x: 100, y: 190, vx: 0, vy: 1 });
    expect(germ.ground[100]).toBeLessThan(190);
    // Der normale platzt am Turm in der Mitte, der Bohrknödel kommt auf der anderen Seite heraus und trifft.
    for (const [kind, hp] of [["normal", HP], ["bohr", HP - 2]] as const) {
      const game = flat();
      shoot(game, kind, { x: 130, y: 176, vx: 4, vy: -0.2 });
      expect(game.castles[1].hp).toBe(hp);
    }
    // Marille hüpft weiter.
    const far = (kind: Dumpling) => {
      const game = flat();
      shoot(game, kind, { x: 180, y: 195, vx: 1, vy: 1 });
      return game.ground.findIndex((y, x) => x > 175 && y > 206);
    };
    expect(far("marille")).toBeGreaterThan(far("normal") + 10);
  });
  it("schenkt für den Ballon einen Topfdeckel, der genau einen Treffer abhält", () => {
    const game = new Knoedelkanone(options());
    shoot(game, "normal", { x: W / 2, y: game.balloon.y - 30, vx: 0, vy: 1 });
    expect([game.castles[0].lid, game.castles[1].lid]).toEqual([true, false]);
    const c = game.castles[0];
    for (const [lid, hp] of [[false, HP], [false, HP - 2]] as const) {
      shoot(game, "normal", { x: c.x, y: c.y - 40, vx: 0, vy: 1 });
      expect([c.lid, c.hp]).toEqual([lid, hp]);
    }
  });
  it("kommt mit dem Computer in jeder Gegend zu einem Ende und bevorzugt keine Seite", () => {
    const won = [0, 0];
    for (let seed = 1; seed <= 10; seed++) {
      const game = new Knoedelkanone(options(seed));
      for (let i = 0; i < 60 * 60 * 20 && !game.result; i++) both(game);
      expect(Math.max(...game.score)).toBe(GOAL);
      won[0]! += game.score[0];
      won[1]! += game.score[1];
    }
    expect(Math.abs(won[0]! - won[1]!)).toBeLessThan((won[0]! + won[1]!) * 0.4);
  });
});
