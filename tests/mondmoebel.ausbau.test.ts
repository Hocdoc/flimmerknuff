import { describe, expect, it } from "vitest";
import { IDLE, W, type Skill } from "../src/game";
import { EXTRAS, Mondmoebel, PLANETS, type Extra } from "../src/games/mondmoebel";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const idle = (game: Mondmoebel, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};
/** Spiel auf dem Planeten n. */
const on = (n: number, players: 1 | 2 = 1, seed = 1) => {
  const game = new Mondmoebel(options(players, seed));
  game.level = n;
  game["startLevel"]();
  return game;
};

describe("Mondmöbel: Ausbau", () => {
  it("baut auf jedem Planeten ebene Stellplätze und Boden im Bild", () => {
    for (let n = 0; n < PLANETS.length * 2; n++)
      for (let seed = 1; seed <= 20; seed++) {
        const { ground, pads } = on(n, seed % 2 ? 1 : 2, seed);
        expect(ground).toHaveLength(W);
        for (const y of ground) if (!(y > 70 && y < 236)) expect.fail(`Boden bei ${y} in Umzug ${n + 1}`);
        for (const p of pads) for (let x = p.x; x < p.x + p.w; x++) expect(ground[x]).toBe(p.y);
      }
  });
  it("lässt auf jedem Planeten anders fallen und treiben", () => {
    const drop = PLANETS.map((_, n) => {
      const game = on(n);
      const [taxi] = game.taxis;
      Object.assign(taxi!, { state: "fly" });
      let drift = 0;
      for (let i = 0; i < 80; i++) {
        game.update([IDLE, IDLE]);
        drift = Math.max(drift, Math.abs(taxi!.vx));
      }
      expect(drift > 0, `Wind auf Planet ${n}`).toBe(PLANETS[n]!.wind > 0);
      return taxi!.vy;
    });
    // Käsemond am leichtesten, Ringplanet am schwersten
    expect(Math.min(...drop)).toBe(drop[3]);
    expect(Math.max(...drop)).toBe(drop[5]);
  });
  it("wendet jedes Extra an", () => {
    const take = (kind: Extra) => {
      const game = new Mondmoebel(options());
      const taxi = game.taxis[0]!;
      Object.assign(taxi, { state: "fly", x: 160, y: 80, fuel: 50 });
      game.gift = { x: 160, y: 80, kind, timer: 100 };
      idle(game, 1);
      expect(game.gift).toBeNull();
      return { game, taxi };
    };
    expect(take("sprit").taxi.fuel).toBeGreaterThan(150);
    expect(take("trinkgeld").game.score[0]).toBe(300);
    const { game, taxi } = take("schild");
    taxi.vy = 3;
    idle(game, 60);
    expect([game.lives[0], taxi.state, taxi.shield]).toEqual([3, "fly", false]);
    idle(game, 400);
    expect(game.lives[0]).toBeLessThan(3);
    const soft = take("schirm");
    const pad = soft.game.pads[0]!;
    Object.assign(soft.taxi, { x: pad.x + pad.w / 2, y: 60, vx: 0, vy: 0 });
    for (let i = 0; i < 600 && soft.taxi.state === "fly"; i++) idle(soft.game, 1);
    expect(pad.full).not.toBeNull();
    expect(soft.game.lives[0]).toBe(3);
  });
  it("hebt unter dem Ufo an und schleudert Lava aus dem Vulkan", () => {
    const game = on(3);
    const taxi = game.taxis[0]!;
    Object.assign(taxi, { state: "fly", x: 100, y: 110, vy: 0.2 });
    game.ufo = { x: 96, dir: 1 };
    idle(game, 10);
    expect(taxi.vy).toBeLessThan(0.2);
    const hot = on(4);
    let most = 0;
    for (let i = 0; i < 400; i++) {
      hot.taxis = [];
      hot.taxis.push({ ...on(4).taxis[0]!, state: "landed", timer: 99 });
      idle(hot, 1);
      most = Math.max(most, hot.rocks.filter((r) => r.lava).length);
    }
    expect(most).toBe(3);
  });
  it("lässt den Computerspieler auf allen Planeten liefern", () => {
    for (let n = 0; n < PLANETS.length; n++) {
      let full = 0;
      let lost = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const game = on(n, 1, seed);
        for (let i = 0; i < 60 * 60 && game.level === n + 1 && !game.result; i++) game.update([game.bot(0), IDLE]);
        if (game.level > n + 1) full++;
        lost += 3 - game.lives[0];
      }
      expect(full, `Planet ${n}, ${lost} Abstürze`).toBeGreaterThan(5);
    }
  });
  it("lässt alle Extras vorkommen", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Mondmoebel(options(2, seed, 0));
      for (let i = 0; i < 6000 && !game.result; i++) {
        game.update([game.bot(0), game.bot(1)]);
        if (game.gift) seen.add(game.gift.kind);
      }
    }
    expect([...seen].sort()).toEqual([...EXTRAS].sort());
  });
});
