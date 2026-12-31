import { describe, expect, it } from "vitest";
import { Daydreamer } from "../src/computer";
import { IDLE, type PlayerInput } from "../src/game";
import { GAMES } from "../src/games";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("Weiterspielen beim erreichten Level", () => {
  for (const info of GAMES.filter((g) => !g.duel))
    for (const players of info.records)
      it(`${info.name} zu ${players}`, () => {
        for (const start of [1, 4, 9]) {
          const game = info.create({ players, skill: 1, sound: () => {}, random: seeded(start * 31), start });
          expect(game.reached).toBe(start);
          expect(game.hud.scores[0]).toBe(0);
          for (let i = 0; i < 600; i++) game.update([game.bot(0), players === 2 ? game.bot(1) : IDLE]);
          expect(game.reached).toBeGreaterThanOrEqual(start);
        }
      });
});

describe("Tagträume des Computers", () => {
  const busy: PlayerInput = { x: 1, y: 0, fire: true, analog: true };
  const share = (skill: 0 | 1 | 2, lead: number) => {
    const d = new Daydreamer(skill, seeded(5));
    return Array.from({ length: 40000 }, () => d.filter(busy, lead)).filter((i) => i.x === 0).length / 40000;
  };
  it("kommen auf Leicht oft, auf Schwer nie, und öfter bei Vorsprung", () => {
    expect(share(2, 3)).toBe(0);
    expect(share(0, 0)).toBeGreaterThan(share(1, 0));
    for (const skill of [0, 1] as const) expect(share(skill, 3)).toBeGreaterThan(share(skill, -1));
    expect(share(0, 3)).toBeLessThan(0.6);
  });
});
