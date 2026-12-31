import { describe, expect, it } from "vitest";
import { IDLE } from "../src/game";
import { COLS, EXTRAS, GARDENS, Maehdrama, makeGarden, ROWS, type Extra } from "../src/games/maehdrama";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1) => ({ players, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const idle = (game: Maehdrama, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};
/** Garten ohne Maulwürfe. */
const quiet = (players: 1 | 2 = 1) => {
  const game = new Maehdrama(options(players));
  game.moles = [];
  return game;
};

describe("Mähdrama: Ausbau", () => {
  it("baut jedes Gartenthema erreichbar, symmetrisch und ohne Sackgassen", () => {
    for (const [n, garden] of GARDENS.entries())
      for (let seed = 1; seed <= 40; seed++) {
        const wall = makeGarden(seeded(seed), garden);
        const seen = new Set(["1,1"]);
        const queue: [number, number][] = [[1, 1]];
        for (const [x, y] of queue) {
          const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [(x + dx! + COLS) % COLS, y + dy!] as [number, number]).filter(([a, b]) => wall[b]?.[a] === false);
          if (next.length < 2) expect.fail(`Sackgasse ${x},${y} in Garten ${n}, Zufall ${seed}`);
          for (const c of next) if (!seen.has(`${c}`)) {
            seen.add(`${c}`);
            queue.push(c);
          }
        }
        expect(seen.size).toBe(wall.flat().filter((w) => !w).length);
        expect(wall).toHaveLength(ROWS);
        for (const row of wall) expect([...row].reverse()).toEqual(row);
        // Loch und Startplätze sind frei.
        for (const [x, y] of [[9, 7], [7, 13], [9, 13], [11, 13]] as const) expect(wall[y]![x]).toBe(false);
      }
  });
  it("wendet jedes Extra an: Benzin, Dünger, Baldrian", () => {
    const take = (kind: Extra) => {
      const game = new Maehdrama(options());
      const [m] = game.mowers;
      game.extra = { x: m!.x, y: m!.y, kind, timer: 100 };
      idle(game, 1);
      expect(game.extra).toBeNull();
      expect(game.score[0]).toBe(100);
      return game;
    };
    const way = (game: Maehdrama) => {
      for (let i = 0; i < 12; i++) game.update([{ ...IDLE, x: 1 }, IDLE]);
      return game.mowers[0]!.x * 16 + game.mowers[0]!.t;
    };
    expect(way(take("benzin"))).toBeGreaterThan(way(take("duenger")) + 4);
    const rich = take("duenger");
    way(rich);
    expect(rich.score[0]).toBeGreaterThanOrEqual(120);
    expect((rich.score[0] - 100) % 20).toBe(0);
    const sleepy = take("baldrian");
    const [m] = sleepy.mowers;
    Object.assign(sleepy.moles[0]!, { state: "walk", x: m!.x, y: m!.y, timer: 9999 });
    m!.safe = 0;
    idle(sleepy, 100);
    expect(sleepy.lives[0]).toBe(3);
    idle(sleepy, 260);
    expect(sleepy.lives[0]).toBe(2);
  });
  it("kündigt das Wildschwein an, dann kostet es ein Leben und jagt Maulwürfe ins Loch", () => {
    const game = new Maehdrama(options());
    game.level = 3;
    const [mole] = game.moles;
    Object.assign(mole!, { state: "walk", x: 3, y: 5, timer: 9999 });
    game.nap = 9999;
    Object.assign(game.mowers[0]!, { x: 15, y: 5, safe: 0 });
    game.boar = { row: 5, dir: 1, x: -14, warn: 100 };
    idle(game, 100);
    expect(game.lives[0]).toBe(3);
    idle(game, 130);
    expect(game.lives[0]).toBe(2);
    expect(mole!.state).not.toBe("walk");
    expect(game.boar).toBeNull();
  });
  it("lässt den Computerspieler dem Wildschwein ausweichen", () => {
    let hit = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = new Maehdrama(options(1, seed));
      game.moles = [];
      game.level = 3;
      const x = game.wall[5]!.findIndex((w, k) => !w && k > 2);
      Object.assign(game.mowers[0]!, { x, y: 5, safe: 0 });
      game.boar = { row: 5, dir: 1, x: -14, warn: 130 };
      for (let i = 0; i < 260; i++) game.update([game.bot(0), IDLE]);
      if (game.lives[0] < 3) hit++;
    }
    expect(hit).toBe(0);
  });
  it("zahlt Finderlohn für den Gartenzwerg", () => {
    const game = quiet();
    const [m] = game.mowers;
    game.gnome = { x: m!.x, y: m!.y, dir: [0, 0], t: 0, timer: 100 };
    idle(game, 1);
    expect(game.score[0]).toBe(500);
    expect(game.gnome).toBeNull();
  });
  it("lässt alle Extras, Zwerg und Wildschwein vorkommen, und der Computerspieler schafft alle Themen", () => {
    const seen = new Set<string>();
    let best = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const game = new Maehdrama(options(2, seed));
      for (let i = 0; i < 60 * 600 && !game.result; i++) {
        game.lives[0] = game.lives[1] = 3;
        game.update([game.bot(0), game.bot(1)]);
        if (game.extra) seen.add(game.extra.kind);
        if (game.gnome) seen.add("zwerg");
        if (game.boar) seen.add("wildschwein");
      }
      best = Math.max(best, game.level);
    }
    for (const e of [...EXTRAS, "zwerg", "wildschwein"]) expect(seen).toContain(e);
    expect(best).toBeGreaterThan(GARDENS.length);
  });
});
