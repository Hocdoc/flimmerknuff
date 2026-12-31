import { describe, expect, it } from "vitest";
import { H, IDLE, W, type Skill } from "../src/game";
import { COLS, EXTRAS, MAX_BALLS, Porzellanpanik, SHELVES } from "../src/games/porzellanpanik";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const launch = (game: Porzellanpanik) => {
  game.update([IDLE, IDLE]);
  game.update([FIRE, FIRE]);
};

describe("Porzellanpanik", () => {
  it("hat gleich breite Schränke mit etwas zum Zerschlagen", () => {
    for (const { name, rows } of SHELVES) {
      for (const row of rows) expect(row, name).toMatch(new RegExp(`^[.wbgryspvx]{${COLS}}$`));
      expect(rows.join("")).toMatch(/[wbgrysvx]/);
    }
  });
  it("hält den Flummi am Tablett, bis Feuer neu gedrückt wird", () => {
    const game = new Porzellanpanik(options());
    for (let i = 0; i < 60; i++) game.update([{ ...FIRE, x: -1 }, IDLE]);
    expect(game.balls[0]!.held).toBeGreaterThan(0);
    expect(game.balls[0]!.x).toBeCloseTo(game.trays[0]!.x + 6);
    launch(game);
    expect(game.balls[0]!.held).toBe(0);
    expect(game.balls[0]!.vy).toBeLessThan(0);
  });
  it("lässt den Flummi nie in Geschirr, Wänden oder im Unendlichen landen", () => {
    for (const skill of [0, 2] as const) {
      const game = new Porzellanpanik(options(2, 3, skill));
      for (let t = 0; t < 60 * 120; t++) {
        game.update([game.bot(0), game.bot(1)]);
        // Nur Verstöße melden: ein expect je Flummi und Schritt wäre zu langsam.
        const lost = game.balls.filter(
          (b) => !(b.x > 10 && b.x < W - 10 && b.y > 14 && b.y < H + 6) || game.bricks.some((k) => b.x > k.x && b.x < k.x + 22 && b.y > k.y && b.y < k.y + 11),
        );
        if (lost.length || game.balls.length > MAX_BALLS) expect.fail(`Schritt ${t}: ${JSON.stringify(game.balls)}`);
      }
    }
  });
  it("räumt mit dem Computerspieler jeden Schrank ab", () => {
    for (let level = 1; level <= SHELVES.length; level++) {
      const game = new Porzellanpanik(options(1, level, 0));
      game.level = level;
      game["startLevel"](0);
      for (let t = 0; t < 60 * 60 * 8 && game.level === level && !game.result; t++) game.update([game.bot(0), IDLE]);
      expect(game.level, SHELVES[level - 1]!.name).toBe(level + 1);
    }
  });
  it("kostet ein Leben je verlorenem Flummi und endet nach dem letzten", () => {
    const game = new Porzellanpanik(options());
    const lives = new Set([game.lives[0]]);
    for (let t = 0; t < 60 * 120 && !game.result; t++) {
      // Tablett immer weit weg vom Flummi
      const away = (game.balls[0]?.x ?? 0) > W / 2 ? -1 : 1;
      game.update([{ ...IDLE, x: away }, IDLE]);
      lives.add(game.lives[0]);
    }
    expect([...lives]).toEqual([3, 2, 1, 0]);
    expect(game.result?.record).toBe(game.score[0]);
  });
  it("lässt zu zweit das Leben verlieren, wer näher dran war, und den anderen weiterspielen", () => {
    const game = new Porzellanpanik(options(2));
    game.lives[1] = 1;
    game.balls = [{ x: 250, y: H + 5, vx: 0, vy: 2, owner: 0, held: 0, at: 0, dull: 0 }];
    game.update([IDLE, IDLE]);
    expect(game.lives).toEqual([3, 0]);
    expect(game.result).toBeNull();
    expect(game.balls[0]!.owner).toBe(0);
  });
  it("schiebt zwei Tabletts nicht ineinander", () => {
    const game = new Porzellanpanik(options(2));
    for (let i = 0; i < 120; i++) {
      game.update([{ ...IDLE, x: 1 }, { ...IDLE, x: -1 }]);
      const [a, b] = game.trays;
      expect(b!.x - a!.x).toBeGreaterThanOrEqual(a!.half + b!.half);
    }
  });
  it("wendet jedes Extra an", () => {
    for (const extra of EXTRAS) {
      const game = new Porzellanpanik(options());
      launch(game);
      const speed = Math.hypot(game.balls[0]!.vx, game.balls[0]!.vy);
      game.take(extra, 0);
      const [tray] = game.trays;
      if (extra === "breit") {
        for (let i = 0; i < 20; i++) game.update([IDLE, IDLE]);
        expect(game.trays[0]!.half).toBeGreaterThan(28);
      } else if (extra === "honig") expect(tray!.honey).toBeGreaterThan(0);
      else if (extra === "erbsen") expect(tray!.peas).toBeGreaterThan(0);
      else if (extra === "herz") expect(game.lives[0]).toBe(4);
      else if (extra === "drei") expect(game.balls).toHaveLength(3);
      else if (extra === "ruhe") expect(Math.hypot(game.balls[0]!.vx, game.balls[0]!.vy)).toBeLessThan(speed);
    }
  });
});
