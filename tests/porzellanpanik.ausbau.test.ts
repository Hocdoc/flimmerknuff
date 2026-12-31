import { describe, expect, it } from "vitest";
import { H, IDLE, W, type Skill } from "../src/game";
import { type Ball, type Brick, EXTRAS, Porzellanpanik, ROPE, SHELVES, STOMP } from "../src/games/porzellanpanik";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const ball = (more: Partial<Ball> = {}): Ball => ({ x: 160, y: 150, vx: 0, vy: -2, owner: 0, held: 0, at: 0, dull: 0, ...more });
const brick = (x: number, y: number, ware: Brick["ware"], hits = 1): Brick => ({ x, y, ware, hits });
/** Weit weg vom Geschehen, damit der Schrank nicht als leer gilt. */
const SPARE = brick(17, 26, "w");
const run = (game: Porzellanpanik, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};

describe("Porzellanpanik, Ausbau", () => {
  it("hat 20 Schränke und zehn Extras", () => {
    expect(new Set(SHELVES.map((s) => s.name)).size).toBe(20);
    expect(new Set(EXTRAS).size).toBe(10);
  });
  it("lässt den Schnellkochtopf alles ringsum mitreißen, auch Pfannen und den nächsten Topf", () => {
    const game = new Porzellanpanik(options());
    game.bricks = [SPARE, brick(149, 80, "x"), brick(171, 80, "p"), brick(127, 91, "x"), brick(105, 91, "w"), brick(215, 80, "w")];
    game["hit"](game.bricks[1]!, 0);
    expect(game.bricks).toEqual([SPARE, brick(215, 80, "w")]);
    expect(game.score[0]).toBe(150);
  });
  it("lässt aus jeder Vase etwas fallen", () => {
    const game = new Porzellanpanik(options());
    game.bricks = [SPARE, brick(149, 80, "v"), brick(171, 80, "v")];
    for (const k of game.bricks.slice(1)) game["hit"](k, 0);
    expect(game.drops).toHaveLength(2);
  });
  it("fliegt als Eisenflummi durch Geschirr, prallt aber an Pfannen ab", () => {
    const game = new Porzellanpanik(options());
    game.bricks = [SPARE, brick(149, 80, "p"), brick(149, 102, "s", 2), brick(149, 113, "w")];
    game.balls = [ball({ iron: 100 })];
    run(game, 32);
    expect(game.bricks).toEqual([SPARE, brick(149, 80, "p")]);
    expect(game.balls[0]!.vy).toBeGreaterThan(0);
  });
  it("rettet mit dem Geschirrtuch genau einen Flummi", () => {
    const game = new Porzellanpanik(options());
    game.take("tuch", 0);
    game.balls = [ball({ x: 40, y: 225, vy: 2 })];
    run(game, 10);
    expect(game.cloth).toBe(false);
    expect(game.balls[0]!.vy).toBeLessThan(0);
    game.balls = [ball({ x: 40, y: H, vy: 2 })];
    run(game, 10);
    expect(game.lives[0]).toBe(2);
  });
  it("zählt mit Trinkgeld doppelt und lässt das eingeseifte Tablett nachrutschen", () => {
    const game = new Porzellanpanik(options());
    game.take("trinkgeld", 0);
    const before = game.score[0];
    game.bricks = [SPARE, brick(149, 80, "b")];
    game["hit"](game.bricks[1]!, 0);
    expect(game.score[0] - before).toBe(40);
    const slide = (soap: boolean) => {
      const g = new Porzellanpanik(options());
      if (soap) g.take("seife", 0);
      for (let i = 0; i < 8; i++) g.update([{ ...IDLE, x: 1 }, IDLE]);
      const { x } = g.trays[0]!;
      run(g, 10);
      return g.trays[0]!.x - x;
    };
    expect(slide(false)).toBe(0);
    expect(slide(true)).toBeGreaterThan(5);
  });
  it("schickt die Maus übers Seil; ein Treffer bringt Punkte und ein Päckchen", () => {
    const game = new Porzellanpanik(options());
    game.mouse = { x: 160, dir: 1 };
    game.balls = [ball({ y: ROPE + 8 })];
    run(game, 5);
    expect(game.mouse).toBeNull();
    expect(game.score[0]).toBe(150);
    expect(game.drops).toHaveLength(1);
    game.drops = [];
    game.balls = [ball({ held: 9999 })];
    game.mouse = { x: W - 12, dir: 1 };
    run(game, 40);
    expect(game.mouse).toBeNull();
    expect(game.score[0]).toBe(150);
  });
  it("lässt beim Elefanten das Geschirr rutschen, aber nie auf einen Flummi und nicht zu tief", () => {
    const game = new Porzellanpanik(options());
    game.level = 1 + SHELVES.findIndex((s) => s.elefant);
    game["startLevel"](0);
    const { y } = game.bricks[0]!;
    const under = { ...game.bricks.at(-1)! };
    game.balls = [ball({ x: under.x + 10, y: under.y + 18, held: 9999, owner: 1 })];
    run(game, STOMP + 50);
    expect(game.bricks[0]!.y).toBe(y);
    game.balls = [ball({ y: 200, held: 9999, owner: 1 })];
    run(game, STOMP * 12);
    expect(game.bricks[0]!.y).toBeGreaterThan(y);
    expect(Math.max(...game.bricks.map((k) => k.y + 11))).toBeLessThanOrEqual(158);
  });
  it("lässt den Computer Seife liegen und andere Päckchen holen", () => {
    const go = (extra: (typeof EXTRAS)[number]) => {
      const game = new Porzellanpanik(options());
      game.balls = [ball({ held: 9999, owner: 1 })];
      game.drops = [{ x: 60, y: 130, extra }];
      for (let i = 0; i < 90; i++) game.update([game.bot(0), IDLE]);
      return game.trays[0]!;
    };
    expect(go("seife").soap).toBe(0);
    expect(go("trinkgeld").double).toBeGreaterThan(0);
  });
});
