import { describe, expect, it } from "vitest";
import { H, IDLE, W, type PlayerInput } from "../src/game";
import { EXTRAS, FLOES, Rutschruepel } from "../src/games/rutschruepel";
import { seeded } from "../src/lockstep";

const options = (seed = 1) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });
const run = (game: Rutschruepel, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};
/** Neue Partie auf einer bestimmten Scholle, fertig zum Loslaufen. */
const on = (floe: number, seed = 1) => {
  const game = new Rutschruepel({ ...options(), random: () => (floe + 0.5) / FLOES.length });
  game["o"].random = seeded(seed);
  run(game, 45);
  return game;
};

describe("Rutschrüpel, Ausbau", () => {
  it("hat nur punktsymmetrische Schollen mit sicherem Start für beide", () => {
    expect(new Set(FLOES.map((f) => f.name)).size).toBe(11);
    FLOES.forEach((floe, n) => {
      const game = on(n);
      expect(game["floe"]).toBe(n);
      for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) if (game.iceLeft(x, y) > 0 !== game.iceLeft(W - x, H - y) > 0) expect.fail(`${floe.name} bei ${x}, ${y}`);
      for (const [x, y] of floe.posts ?? []) expect(floe.posts!.some((p) => p[0] === -x && p[1] === -y)).toBe(true);
      for (const p of game.penguins) for (const [dx, dy] of [[14, 0], [-14, 0], [0, 14], [0, -14]] as const) if (!game.iceLeft(p.x + dx, p.y + dy)) expect.fail(`${floe.name}: Start am Wasser`);
    });
  });
  it("legt Extras paarweise gegenüber aufs Eis", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const game = on(seed % FLOES.length, seed);
      game["extraIn"] = 1;
      run(game, 1);
      const [a, b] = game.extras;
      if (!a || !b) continue;
      seen.add(a.kind);
      expect([a.x + b.x, a.y + b.y, a.kind]).toEqual([expect.closeTo(W), expect.closeTo(H), b.kind]);
    }
    expect([...seen].sort()).toEqual([...EXTRAS].sort());
  });
  it("macht mit Fisch standfester, mit Steigeisen flinker, und der Schneeball schubst", () => {
    const pushed = (fish: boolean) => {
      const game = on(0);
      const [red, blue] = game.penguins;
      if (fish) game.take(blue, "fisch");
      Object.assign(red, { x: 140, vx: 3, slide: 20 });
      Object.assign(blue, { x: 158 });
      run(game, 3);
      return blue.vx;
    };
    expect(pushed(true)).toBeLessThan(pushed(false) * 0.75);
    const speed = (spikes: boolean) => {
      const game = on(0);
      if (spikes) game.take(game.penguins[0], "spikes");
      run(game, 20, { ...IDLE, y: 1 });
      return game.penguins[0].vy;
    };
    expect(speed(true)).toBeGreaterThan(speed(false) * 1.4);
    const game = on(0);
    game.take(game.penguins[0], "schneeball");
    run(game, 3, { ...IDLE, fire: true });
    run(game, 1);
    expect([game.balls.length, game.penguins[0].slide]).toEqual([1, 0]);
    run(game, 40);
    expect(game.balls).toHaveLength(0);
    expect(game.penguins[1].x).toBeGreaterThan(W / 2 + 70);
  });
  it("lässt Orcas nach einer Warnung zwei gegenüberliegende Löcher reißen", () => {
    const game = on(0);
    game["orcaIn"] = 1;
    run(game, 1);
    const [a, b] = game.orcas;
    expect(a!.x + b!.x).toBeCloseTo(W);
    expect(game.iceLeft(a!.x, a!.y)).toBeGreaterThan(80);
    run(game, 100);
    for (const w of [a!, b!]) expect(game.iceLeft(w.x, w.y)).toBe(0);
  });
  it("prallt an Schneemännern ab", () => {
    const game = on(FLOES.findIndex((f) => f.posts?.length === 3));
    Object.assign(game.penguins[0], { x: 135, vx: 3 });
    run(game, 10);
    expect(game.penguins[0].vx).toBeLessThan(0);
  });
  it("bringt den Computer auf jeder Scholle zu einem Rundensieger und bleibt zwischen Rot und Blau fair", () => {
    const wins = [0, 0];
    FLOES.forEach((_, n) => {
      for (let seed = 1; seed <= 12; seed++) {
        const game = on(n, seed * 31);
        for (let i = 0; i < 2100 && game.score[0] + game.score[1] === 0; i++) game.update([game.bot(0), game.bot(1)]);
        wins[0]! += game.score[0];
        wins[1]! += game.score[1];
      }
    });
    expect(wins[0]! + wins[1]!).toBeGreaterThan(FLOES.length * 12 * 0.9);
    expect(Math.abs(wins[0]! - wins[1]!)).toBeLessThan(FLOES.length * 12 * 0.25);
  });
});
