import { describe, expect, it } from "vitest";
import { IDLE } from "../src/game";
import { type Bullet, EXTRAS, GEYSER, Querschlaeger, SCENES } from "../src/games/querschlaeger";
import { seeded } from "../src/lockstep";

const options = (seed = 1) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const shot = (more: Partial<Bullet> = {}): Bullet => ({ x: 100, y: 120, vx: 2.6, vy: 0, owner: 0, bounces: 0, max: 4, bomb: false, ghost: false, big: false, ...more });
/** Leere Wüste, beide aus der Schusslinie. */
function empty(): Querschlaeger {
  const game = new Querschlaeger(options());
  game.obstacles = [];
  for (const m of game.men) m.y = 40;
  return game;
}
const run = (game: Querschlaeger, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};

describe("Querschläger, Ausbau", () => {
  it("hat 32 Schauplätze und dreizehn Extras", () => {
    expect(new Set(SCENES.map((s) => s.name)).size).toBe(32);
    expect(new Set(EXTRAS).size).toBe(13);
  });
  it("teilt Splitterkugeln beim ersten Abprallen, gespiegelt und nur einmal", () => {
    const game = empty();
    game.obstacles = [{ kind: "mauer", x: 130, y: 60, w: 20, h: 120, vy: 0 }];
    game.bullets = [shot({ split: true })];
    run(game, 16);
    const [a, b] = game.bullets;
    expect(game.bullets).toHaveLength(2);
    expect(a!.vx).toBeLessThan(0);
    expect([b!.vx, b!.vy]).toEqual([a!.vx, -a!.vy]);
    run(game, 40);
    expect(game.bullets).toHaveLength(2);
  });
  it("schickt mit der Pfanne eine Kugel zurück, die nun dem Verteidiger gehört", () => {
    const game = empty();
    const [red, blue] = game.men;
    red.y = blue.y = 120;
    blue.pan = true;
    game.bullets = [shot({ x: 250 })];
    run(game, 10);
    expect(game.score).toEqual([0, 0]);
    expect(blue.pan).toBe(false);
    expect(game.bullets[0]).toMatchObject({ owner: 1, vx: -2.6 });
    run(game, 100);
    expect(game.score).toEqual([0, 1]);
  });
  it("wirft um, wer beim Ausbruch auf dem Geysir steht; beim Brodeln passiert noch nichts", () => {
    const game = empty();
    game.obstacles = [{ kind: "geysir", x: 150, y: 110, w: 24, h: 20, vy: 0 }];
    Object.assign(game.men[0], { x: 160, y: 112 });
    game["tick"] = GEYSER - 60;
    run(game, 15);
    expect(game.score).toEqual([0, 0]);
    run(game, 10);
    expect(game.score).toEqual([0, 1]);
  });
  it("läuft im Treibsand langsamer, Kugeln fliegen darüber hinweg", () => {
    const game = empty();
    game.obstacles = [{ kind: "treibsand", x: 118, y: 80, w: 84, h: 80, vy: 0 }];
    Object.assign(game.men[0], { x: 140, y: 100 });
    game.bullets = [shot({ y: 140 })];
    for (let i = 0; i < 20; i++) game.update([{ ...IDLE, x: 1 }, IDLE]);
    expect(game.men[0].x - 140).toBeCloseTo(20 * 1.5 * 0.45);
    expect(game.bullets[0]!.x).toBeCloseTo(152);
  });
  it("lässt den Computer brodelnden Geysiren meist entkommen", () => {
    let fallen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = new Querschlaeger(options(seed));
      game.obstacles = [{ kind: "geysir", x: 150, y: 110, w: 24, h: 20, vy: 0 }];
      Object.assign(game.men[0], { x: 160, y: 112 });
      game["tick"] = 180;
      for (let i = 0; i < 135; i++) game.update([game.bot(0), IDLE]);
      fallen += game.score[1]!;
    }
    expect(fallen).toBeLessThanOrEqual(2);
  });
});
