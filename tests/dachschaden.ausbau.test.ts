import { describe, expect, it } from "vitest";
import { IDLE, W, type PlayerInput, type Skill } from "../src/game";
import { Dachschaden, EXTRAS, HOUSES, roofY, TOP, type Extra } from "../src/games/dachschaden";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const run = (game: Dachschaden, ticks: number, red: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, IDLE]);
};
/** Haus n (ab 0) ohne Tonnen, Katzen und Extras. */
const house = (n: number, seed = 1, empty = true) => {
  const game = new Dachschaden(options(1, seed));
  game.level = n;
  game["startLevel"]();
  if (!empty) return game;
  game["throwIn"] = game["itemIn"] = 1e9;
  game.cats = [];
  game.broom = null;
  game.climbers[0]!.safe = 0;
  return game;
};

describe("Dachschaden: Ausbau", () => {
  it("stellt in jedem Haus die Leitern auf beide Dächer, weg von Lücken und Marder", () => {
    for (const [n, h] of HOUSES.entries())
      for (let seed = 1; seed <= 30; seed++) {
        const game = house(n, seed);
        for (const l of game.ladders) {
          for (const f of [l.floor, l.floor + 1]) {
            const gap = h.gaps[f];
            if (l.x < h.from[f]! + 8 || l.x > h.to[f]! - 8 || (gap && l.x > gap[0] - 9 && l.x < gap[1] + 9)) expect.fail(`Haus ${n + 1}: Leiter bei ${l.x} auf Dach ${f}`);
          }
          if (roofY(l.floor, l.x, h) - roofY(l.floor + 1, l.x, h) < 20) expect.fail(`Haus ${n + 1}: Leiter zu kurz`);
          if (l.floor === 3) expect(Math.abs(l.x - h.marten)).toBeGreaterThan(14);
        }
        // Zu jedem Dach führt mindestens eine Leiter.
        expect(new Set(game.ladders.map((l) => l.floor)).size).toBe(TOP);
      }
  });
  it("rollt Tonnen in jedem Haus bis ganz unten hinaus", () => {
    for (const n of HOUSES.keys()) {
      const game = house(n);
      game["throwIn"] = 1;
      run(game, 1);
      game["throwIn"] = 1e9;
      expect(game.barrels).toHaveLength(1);
      game.climbers[0]!.safe = 1e9;
      let ground = false;
      for (let i = 0; i < 2600 && game.barrels.length; i++) {
        run(game, 1);
        ground ||= game.barrels[0]?.floor === 0;
      }
      expect([ground, game.barrels.length], `Haus ${n + 1}`).toEqual([true, 0]);
    }
  });
  it("lässt durch die Lücke fallen, ein Sprung trägt hinüber", () => {
    const n = HOUSES.findIndex((h) => h.style === "traeger");
    const [a, b] = HOUSES[n]!.gaps[1]!;
    const walk = house(n);
    Object.assign(walk.climbers[0]!, { floor: 1, x: a - 6 });
    run(walk, 60, { ...IDLE, x: 1 });
    expect([walk.climbers[0]!.floor, walk.lives[0]]).toEqual([0, 3]);
    const jump = house(n);
    Object.assign(jump.climbers[0]!, { floor: 1, x: a - 4, fired: false });
    run(jump, 36, { ...IDLE, x: 1, fire: true });
    expect(jump.climbers[0]!.floor).toBe(1);
    expect(jump.climbers[0]!.x).toBeGreaterThan(b);
  });
  it("rutscht auf Schnee nach", () => {
    const slide = (style: string) => {
      const game = house(HOUSES.findIndex((h) => h.style === style));
      const c = game.climbers[0]!;
      Object.assign(c, { floor: 1, x: W / 2 });
      run(game, 30, { ...IDLE, x: 1 });
      const from = c.x;
      run(game, 40);
      return c.x - from;
    };
    expect(slide("schnee")).toBeGreaterThan(5);
    expect(slide("stroh")).toBe(0);
  });
  it("wendet jedes Extra an", () => {
    const take = (kind: Extra) => {
      const game = house(0);
      const c = game.climbers[0]!;
      Object.assign(c, { floor: 1, x: 150 });
      game.items = [{ x: 152, floor: 1, kind, timer: 99 }];
      run(game, 1);
      expect(game.items).toHaveLength(0);
      return { game, c };
    };
    expect(take("goldziegel").game.score[0]).toBe(500);
    const { game, c } = take("helm");
    game.barrels = [{ x: 156, floor: 1, h: 0, vh: 0, ladder: null, speed: 1, spin: 0 }];
    run(game, 3);
    expect([game.lives[0], c.helmet, game.barrels.length]).toEqual([3, false, 0]);
    const fast = take("semmel");
    run(fast.game, 20, { ...IDLE, x: 1 });
    expect(fast.c.x).toBeGreaterThan(150 + 20 * 1.3);
    const fed = take("wurst");
    fed.game["throwIn"] = 1;
    run(fed.game, 300);
    expect(fed.game.barrels).toHaveLength(0);
  });
  it("macht die Katze gefährlich, überspringbar und wegfegbar", () => {
    const meet = (set: object, input: PlayerInput = IDLE) => {
      const game = house(1);
      Object.assign(game.climbers[0]!, { floor: 1, x: 150, fired: false, ...set });
      game.cats = [{ x: 172, floor: 1, dir: -1, from: 60, to: 200 }];
      run(game, 40, input);
      return game;
    };
    expect(meet({}).lives[0]).toBe(2);
    const jumped = meet({}, { ...IDLE, x: 1, fire: true });
    expect([jumped.lives[0], jumped.score[0]]).toEqual([3, 100]);
    const swept = meet({ broom: 100 });
    expect([swept.lives[0], swept.score[0], swept.cats.length]).toEqual([3, 300, 0]);
  });
  it("lässt den Computerspieler jedes Haus schaffen, und alle Extras kommen vor", () => {
    const seen = new Set<string>();
    for (const n of HOUSES.keys()) {
      let done = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const game = house(n, seed, false);
        for (let i = 0; i < 60 * 90 && game.level === n + 1 && !game.result; i++) {
          game.update([game.bot(0), IDLE]);
          for (const e of game.items) seen.add(e.kind);
        }
        if (game.level > n + 1) done++;
      }
      expect(done, `Haus ${n + 1}`).toBeGreaterThan(6);
    }
    expect([...seen].sort()).toEqual([...EXTRAS].sort());
  });
});
