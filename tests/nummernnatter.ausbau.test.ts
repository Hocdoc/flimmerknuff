import { describe, expect, it } from "vitest";
import { IDLE, type Skill } from "../src/game";
import { BOARDS, COLS, EXTRAS, layout, Nummernnatter, ROWS, type Extra } from "../src/games/nummernnatter";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const idle = (game: Nummernnatter, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};
const id = (c: { x: number; y: number }) => c.y * COLS + c.x;

describe("Nummernnatter: Ausbau", () => {
  it("hat punktsymmetrische Felder ohne Sackgassen, auf denen jede Nummer erreichbar ist", () => {
    for (let n = 0; n < BOARDS.length; n++) {
      const { walls, tunnels } = layout(n);
      const solid = new Set(walls.map(id));
      const portal = new Map(tunnels.flatMap(([a, b]) => [[id(a), id(b)], [id(b), id(a)]]));
      for (const w of walls) {
        expect(w.x).toBeLessThan(COLS);
        expect(solid.has(id({ x: COLS - 1 - w.x, y: ROWS - 1 - w.y }))).toBe(true);
      }
      const around = (c: number) =>
        [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]) => {
          const x = (c % COLS) + dx!;
          const y = Math.floor(c / COLS) + dy!;
          const to = id({ x, y });
          return x < 0 || x >= COLS || y < 0 || y >= ROWS || solid.has(to) ? [] : [to];
        });
      const start = id({ x: 12, y: 8 });
      const seen = new Set([start]);
      for (const c of seen) {
        if (around(c).length < 2) expect.fail(`Feld ${n}: Sackgasse bei ${c % COLS},${Math.floor(c / COLS)}`);
        // Tunnel zählen hier nicht als Abkürzung: auch ohne sie hängt alles zusammen.
        for (const to of around(c)) if (!portal.has(to)) seen.add(to);
      }
      expect(seen.size, `Feld ${n}`).toBe(COLS * ROWS - solid.size - portal.size);
      // Beide starten frei und haben bis zur Mitte Platz.
      for (let x = 3; x <= 12; x++) for (const c of [{ x, y: 11 }, { x: COLS - 1 - x, y: 5 }]) if (solid.has(id(c)) || portal.has(id(c))) expect.fail(`Feld ${n}: Start verbaut bei ${c.x},${c.y}`);
    }
  });
  it("wechselt nach der 9 das Feld; neue Mauern sind erst harmlos und wachsen nie vor der Nase", () => {
    const game = new Nummernnatter(options(1, 1, 0));
    game.number = 9;
    const [s] = game.snakes;
    game.target = { x: s!.body[0]!.x + 1, y: s!.body[0]!.y };
    idle(game, 12);
    expect([game.board, game.number, game.walls.size]).toEqual([1, 1, 0]);
    const all = game.coming.length;
    expect(all).toBe(layout(1).walls.length);
    for (let i = 0; i < 900; i++) {
      const before = new Set(game.walls);
      const head = s!.body[0]!;
      game.update([game.bot(0), IDLE]);
      for (const w of game.walls) if (!before.has(w) && Math.abs((w % COLS) - head.x) + Math.abs(Math.floor(w / COLS) - head.y) < 4) expect.fail("Mauer vor der Nase");
    }
    expect(game.walls.size).toBe(all);
    expect(game.result).toBeNull();
  });
  it("stirbt an Mauern, auch auf Leicht, und kommt am anderen Tunnelende heraus", () => {
    const game = new Nummernnatter(options(1, 1, 0));
    const [s] = game.snakes;
    const head = s!.body[0]!;
    game.target = { x: 0, y: 0 };
    game.tunnels = [[{ x: head.x + 1, y: head.y }, { x: 18, y: 5 }]];
    idle(game, 11);
    expect(s!.body[0]).toEqual({ x: 18, y: 5 });
    idle(game, 11);
    expect(s!.body[0]).toEqual({ x: 19, y: 5 });
    game.walls.add(id({ x: 20, y: 5 }));
    idle(game, 200);
    expect(game.result?.title).toBe("Verknotet!");
  });
  it("wendet jedes Extra an", () => {
    const take = (kind: Extra) => {
      const game = new Nummernnatter(options(2, 1, 0));
      const [red, blue] = game.snakes;
      red!.body = Array.from({ length: 20 }, (_, i) => ({ x: (6 - i + COLS) % COLS, y: 11 }));
      game.extra = { x: 7, y: 11, kind, timer: 100 };
      idle(game, 11);
      expect(game.extra).toBeNull();
      return { game, red: red!, blue: blue! };
    };
    expect(take("schere").red.body).toHaveLength(10);
    const apple = take("apfel");
    expect([apple.game.score[0], apple.blue.grow, apple.red.grow]).toEqual([10, 5, 0]);
    const slow = take("schnecke");
    const from = slow.red.body[0]!.x;
    idle(slow.game, 44);
    expect(slow.red.body[0]!.x - from).toBeLessThan(4);
    const ghost = take("geist");
    ghost.blue.body = [8, 9, 10].map((x) => ({ x, y: 11 }));
    ghost.blue.dir = [0, -1];
    idle(ghost.game, 22);
    expect(ghost.red.dead).toBe(false);
    const solid = take("schere");
    solid.blue.body = [8, 9, 10].map((x) => ({ x, y: 11 }));
    solid.blue.dir = [0, -1];
    idle(solid.game, 22);
    expect(solid.red.dead).toBe(true);
  });
  it("lässt den Computerspieler mehrere Felder schaffen und alle Extras vorkommen", () => {
    const seen = new Set<string>();
    const reached: number[] = [];
    for (let seed = 1; seed <= 14; seed++) {
      const game = new Nummernnatter(options(1, seed));
      for (let i = 0; i < 60 * 900 && !game.result; i++) {
        game.update([game.bot(0), IDLE]);
        if (game.extra) seen.add(game.extra.kind);
        if (game.walls.has(id(game.target))) expect.fail("Nummer in der Mauer");
      }
      reached.push(game.score[0]);
    }
    expect([...seen].sort()).toEqual([...EXTRAS].sort());
    reached.sort((a, b) => a - b);
    expect(reached[7], `${reached}`).toBeGreaterThan(60);
    expect(reached.at(-1), `${reached}`).toBeGreaterThan(135);
  });
});
