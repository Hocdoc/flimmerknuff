import { describe, expect, it } from "vitest";
import { IDLE, W } from "../src/game";
import { EXTRAS, TABLES, Watschentennis, type Egg } from "../src/games/watschentennis";
import { seeded } from "../src/lockstep";

const options = (seed = 1) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
/** Spiel an diesem Tisch mit einem Ei. */
const at = (table: number, egg: Partial<Egg> = {}) => {
  const game = new Watschentennis(options());
  game["setTable"](table);
  game["wait"] = 0;
  game.eggs = [{ x: 100, y: 120, vx: 2, vy: 0, owner: 0, pepper: 0, hits: 0, ...egg }];
  return game;
};
const run = (game: Watschentennis, ticks: number, red = IDLE, blue = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};
const table = (has: keyof (typeof TABLES)[number]) => TABLES.findIndex((t) => t[has]);

describe("Watschentennis, Ausbau", () => {
  it("deckt alle zwei Punkte um und zeigt jeden der acht Tische, ehe sich einer wiederholt", () => {
    const game = new Watschentennis(options());
    const seen = [game["table"]];
    for (let i = 1; i < 8; i++) {
      game["wait"] = 0;
      game.score.splice(0, 2, 1, 0);
      game.eggs = [{ x: 2, y: 200, vx: -5, vy: 0, owner: 1, pepper: 0, hits: 0 }];
      run(game, 4);
      expect(game.score).toEqual([1, 1]);
      seen.push(game["table"]);
    }
    expect(TABLES).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);
  });
  it("lässt das Ei an Krug, Nudelholz und Toast abprallen, der Toast ist danach weg", () => {
    const mugs = at(table("mugs"), { y: TABLES[table("mugs")]!.mugs![0]! });
    const pin = at(table("pin"), { y: 145 });
    pin["tick"] = 0;
    const toast = at(table("toast"));
    for (const game of [mugs, pin, toast]) {
      run(game, 34);
      expect(game.eggs[0]!.vx).toBeLessThan(0);
    }
    expect(toast.toasts).toHaveLength(7);
  });
  it("führt durch den einen Topf aus dem anderen heraus, Honig bremst, Pizza lenkt ab", () => {
    const t = table("pots");
    const [top, bottom] = TABLES[t]!.pots!;
    const pots = at(t, { y: top });
    run(pots, 40);
    expect(pots.eggs[0]!.y).toBe(bottom);
    expect(pots.eggs[0]!.x).toBeGreaterThan(W / 2);
    const far = (n: number, y: number) => {
      const game = at(n, { y });
      run(game, 40);
      return game.eggs[0]!;
    };
    const honey = table("honey");
    expect(far(honey, TABLES[honey]!.honey![0]!).x).toBeLessThan(far(0, 66).x - 10);
    // Von links und von rechts gleich stark
    const pizza = table("pizza");
    const [left, right] = [at(pizza, { x: 100, y: 121 }), at(pizza, { x: 220, y: 121, vx: -2, owner: 1 })];
    run(left, 55);
    run(right, 55);
    expect(left.eggs[0]!.vy).toBeGreaterThan(0.3);
    expect(right.eggs[0]!.vy).toBeCloseTo(-left.eggs[0]!.vy);
  });
  it("rettet mit dem Teller genau einmal", () => {
    const game = at(0, { x: 20, y: 200, vx: -3, owner: 0 });
    game.pans[0].y = 40;
    game.take("teller", game.eggs[0]!);
    run(game, 12);
    expect([game.eggs.length, game.eggs[0]!.vx > 0, game.pans[0].plate]).toEqual([1, true, false]);
    Object.assign(game.eggs[0]!, { x: 20, vx: -3 });
    run(game, 12);
    expect(game.score).toEqual([0, 1]);
  });
  it("hält das Ei am Käse fest, bis Feuer kommt, und macht die andere Pfanne mit Butter rutschig", () => {
    const game = at(0, { x: 60, vx: -2 });
    game.take("kaese", game.eggs[0]!);
    run(game, 40);
    expect(game.eggs[0]!.held).toBeGreaterThan(0);
    run(game, 1, FIRE);
    expect(game.eggs[0]!.held).toBe(0);
    expect(game.eggs[0]!.vx).toBeGreaterThan(2.5);
    game.take("butter", game.eggs[0]!);
    const [red, blue] = game.pans;
    const from = [red.y, blue.y];
    run(game, 5, { ...IDLE, y: 1 }, { ...IDLE, y: 1 });
    expect(blue.y - from[1]!).toBeLessThan((red.y - from[0]!) * 0.5);
  });
  it("lässt kein Ei hängen: Der Computer beendet jede Partie, Rot und Blau gewinnen ähnlich oft", () => {
    const points = [0, 0];
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const game = new Watschentennis(options(seed));
      const { take } = game;
      game.take = (kind, egg) => {
        kinds.add(kind);
        take.call(game, kind, egg);
      };
      for (let i = 0; i < 60 * 60 * 15 && !game.result; i++) game.update([game.bot(0), game.bot(1)]);
      if (!game.result) expect.fail(`Partie ${seed} endet nicht: ${game.score}`);
      points[0]! += game.score[0];
      points[1]! += game.score[1];
    }
    expect(kinds.size).toBe(EXTRAS.length);
    expect(Math.abs(points[0]! - points[1]!)).toBeLessThan((points[0]! + points[1]!) * 0.2);
  });
});
