import { describe, expect, it } from "vitest";
import { IDLE, W } from "../src/game";
import { EXTRAS, Flatterzank, STALLS, WATER } from "../src/games/flatterzank";
import { seeded } from "../src/lockstep";

const start = (level = 1, players: 1 | 2 = 1, seed = 1) => {
  const game = new Flatterzank({ players, skill: 1, sound: () => {}, random: seeded(seed) });
  game.level = level - 1;
  game["startLevel"]();
  for (const h of game.hens) h.safe = 0;
  return game;
};
/** Ohne neue Krähen, aber die Nacht geht weiter, weil eine weit weg sitzt. */
const quiet = (level = 1) => {
  const game = start(level);
  game["queue"] = [];
  game["magpie"] = -99999;
  return game;
};
const crow = (game: Flatterzank, x: number, y: number, kind: 0 | 3 = 0) => {
  game.crows.push({ ...game.hens[0]!, x, y, vx: 0, vy: 0, kind, goal: 0, think: 999 });
};
const run = (game: Flatterzank, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};

describe("Flatterzank, Ausbau", () => {
  it("hat acht Orte, an denen niemand in einem Brett startet und Krähen frei sitzen", () => {
    expect(STALLS).toHaveLength(8);
    STALLS.forEach((stall, k) => {
      for (const players of [1, 2] as const) {
        const game = start(k + 1, players);
        const birds = [...game.hens, ...stall.perches.map(([x, y]) => ({ x, y }))];
        for (const b of birds) for (const l of game.ledges) {
          const inside = b.x > l.x - 4 && b.x < l.x + l.w + 4 && b.y + 7 > l.y + 1 && b.y - 7 < l.y + 6;
          expect(inside, `${stall.name}: ${b.x}, ${b.y}`).toBe(false);
        }
        run(game, 60);
        expect(game.lives[0], stall.name).toBe(3);
      }
    });
  });
  it("lässt morsche Bretter brechen und später wieder da sein, schwebende tragen mit", () => {
    const game = quiet(6);
    crow(game, 300, 20);
    game.frozen = 9999;
    const board = () => game.ledges.some((l) => l.index === 0);
    Object.assign(game.hens[0]!, { x: 58, y: 65, vy: 0 });
    run(game, 60);
    expect(board()).toBe(true);
    run(game, 20);
    expect(board()).toBe(false);
    run(game, 280);
    expect(board()).toBe(true);
    const mill = quiet(4);
    crow(mill, 300, 20);
    mill.frozen = 9999;
    const l = mill.ledges.find((n) => n.sway)!;
    Object.assign(mill.hens[0]!, { x: l.x + 20, y: l.y - 7, vy: 0 });
    run(mill, 90);
    const now = mill.ledges.find((n) => n.index === l.index)!;
    expect(Math.abs(now.x - l.x)).toBeGreaterThan(10);
    expect(mill.hens[0]!.x - now.x).toBeCloseTo(20, 0);
  });
  it("gibt jedem Extra seine Wirkung", () => {
    for (const extra of EXTRAS) {
      const game = quiet();
      const h = game.hens[0]!;
      if (extra === "korb") game.eggs = [{ x: 20, y: 60, vx: 0, vy: 0, kind: 0, age: 0 }, { x: 300, y: 60, vx: 0, vy: 0, kind: 0, age: 0 }];
      game.take(extra, 0);
      if (extra === "korb") expect([game.eggs.length, game.score[0]]).toEqual([0, 750]);
      else if (extra === "mais") {
        // Golden gewinnt auch, wer tiefer fliegt.
        Object.assign(h, { x: 100, y: 110 });
        crow(game, 104, 101);
        game.update([IDLE, IDLE]);
        expect([game.crows.length, game.lives[0]]).toEqual([0, 3]);
      } else if (extra === "reifen") {
        crow(game, 160, 30);
        game.frozen = 999;
        Object.assign(h, { x: 5, y: WATER - 1, vy: 2 });
        game.update([IDLE, IDLE]);
        expect([game.lives[0], h.ring, h.vy < 0]).toEqual([3, false, true]);
      } else {
        crow(game, 160, 30);
        run(game, 50);
        expect(game.crows[0]).toMatchObject({ x: 160, y: 30 });
      }
    }
  });
  it("nimmt der Elster ihr Diebesgut ab, sie selbst hält keine Nacht auf", () => {
    const game = quiet();
    Object.assign(game.hens[0]!, { x: 100, y: 100, vy: 0 });
    crow(game, 104, 108, 3);
    game.update([IDLE, IDLE]);
    expect([game.crows.length, game.eggs.length, game.score[0]]).toEqual([0, 0, 300]);
    expect(game.extra).not.toBeNull();
    crow(game, 300, 20, 3);
    run(game, 75);
    expect(game.level).toBe(2);
  });
  it("ruft den Uhu, wenn die Nacht zu lange dauert; von weit oben ist er zu schlagen", () => {
    const game = quiet();
    crow(game, 300, 20);
    game.frozen = 99999;
    game["owlIn"] = 5;
    run(game, 6);
    expect(game.owl).not.toBeNull();
    Object.assign(game.owl!, { x: 100, y: 112, vx: 0, vy: 0, shy: 0 });
    Object.assign(game.hens[0]!, { x: 100, y: 100, vy: 0 });
    game.update([IDLE, IDLE]);
    expect([game.owl, game.score[0]]).toEqual([null, 1000]);
    game.owl = { x: 100, y: 96, vx: 0, vy: 0, shy: 0 };
    Object.assign(game.hens[0]!, { x: 100, y: 100, vy: 0 });
    game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
  });
  it("ist an jedem Ort für zwei Computer zu schaffen", () => {
    for (let level = 1; level <= STALLS.length; level++) {
      let won = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const game = start(level, 2, seed);
        for (let t = 0; t < 60 * 150 && !game.result && game.level === level; t++) {
          game.update([game.bot(0), game.bot(1)]);
          for (const b of [...game.hens, ...game.crows]) if (!(b.x >= 0 && b.x < W)) expect.fail(`Vogel bei ${b.x}`);
        }
        if (game.level > level) won++;
      }
      expect(won, STALLS[level - 1]!.name).toBeGreaterThan(0);
    }
  });
});
