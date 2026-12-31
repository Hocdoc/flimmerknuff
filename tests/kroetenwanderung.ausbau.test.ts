import { describe, expect, it } from "vitest";
import { IDLE } from "../src/game";
import { BANK, EXTRAS, Kroetenwanderung, LAYOUTS } from "../src/games/kroetenwanderung";
import { seeded } from "../src/lockstep";

const start = (level = 1, players: 1 | 2 = 1, seed = 1) => {
  const game = new Kroetenwanderung({ players, skill: 1, sound: () => {}, random: seeded(seed) });
  game.level = level;
  return game;
};
const run = (game: Kroetenwanderung, ticks: number) => {
  for (let i = 0; i < ticks; i++) game.update([IDLE, IDLE]);
};
/** Stelle auf der Straße, an der gerade ein Fahrzeug ist. */
const busy = (game: Kroetenwanderung, row: number) => Array.from({ length: 280 }, (_, i) => i + 20).find((x) => game["hitAt"](x, row))!;

describe("Krötenwanderung, Ausbau", () => {
  it("hat acht verschiedene Spurpläne mit allen Reihen und benennt sie nach der Jahreszeit", () => {
    expect(new Set(LAYOUTS.map((l) => l.map((n) => n.kind).join())).size).toBe(8);
    for (const lanes of LAYOUTS) expect(lanes.map((l) => l.row)).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10]);
    expect([1, 4, 5].map((level) => start(level).hud.middle)).toEqual(["Frühling 1", "Winter 1", "Frühling 2"]);
  });
  it("sagt Verkehr und Bach auf jeder Spur richtig voraus, auch mit Ampel", () => {
    for (let level = 1; level <= LAYOUTS.length; level++) {
      const game = start(level);
      run(game, 50);
      game.stop = 20;
      const seen = LAYOUTS[level - 1]!.map((l) => game["moved"](l, 60));
      run(game, 60);
      LAYOUTS[level - 1]!.forEach((l, i) => expect(game["moved"](l, 0)).toBeCloseTo(seen[i]!, 6));
    }
  });
  it("gibt jedem Extra seine Wirkung", () => {
    for (const extra of EXTRAS) {
      const game = start();
      const f = game.toads[0]!;
      game.take(extra, 0);
      f.safe = 0;
      if (extra === "helm") {
        Object.assign(f, { row: 9, x: busy(game, 9) });
        run(game, 2);
        expect([game.lives[0], f.helmet]).toEqual([3, false]);
      } else if (extra === "reifen") {
        Object.assign(f, { row: 3, x: Array.from({ length: 280 }, (_, i) => i + 20).find((x) => !game["rideAt"](x - 3, 3) && !game["rideAt"](x + 3, 3)) });
        run(game, 1);
        expect([game.lives[0], f.ring, f.row]).toEqual([3, false, BANK]);
      } else if (extra === "ampel") {
        const before = [...game["offsets"]];
        run(game, 100);
        expect(game["offsets"].slice(4)).toEqual(before.slice(4));
        expect(game["offsets"][0]).not.toBe(before[0]);
      } else {
        Object.assign(f, { row: 1, x: 32, rest: 0, face: 0, time: 99999 });
        game["jump"](f, 1);
        f.hop = 1;
        run(game, 1);
        expect([game.score[0], f.crown]).toEqual([(11 * 10) + 200, false]);
      }
    }
  });
  it("lässt den Storch nur nach Trödlern schnappen, der Computer geht ihm aus dem Weg", () => {
    const game = start(2);
    game.stork = { x: 170, row: 11, wait: 85 };
    run(game, 90);
    expect(game.lives[0]).toBe(2);
    let caught = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const other = start(2, 1, seed);
      other.stork = { x: 170, row: 11, wait: 85 };
      for (let t = 0; t < 85; t++) other.update([other.bot(0), IDLE]);
      const f = other.toads[0]!;
      if (f.out && f.row === 11) caught++;
    }
    expect(caught).toBe(0);
  });
  it("trägt auf dem Rücken des Krokodils, nicht im Maul", () => {
    const game = start(3);
    const lane = LAYOUTS[2]![2]!;
    const left = game["moved"](lane, 0);
    expect(game["rideAt"](left + 20, 3)).toBe(lane);
    expect(game["rideAt"](left + lane.length - 6, 3)).toBeNull();
  });
  it("ist in jeder Jahreszeit für zwei Computer zu schaffen", () => {
    for (let level = 1; level <= LAYOUTS.length; level++) {
      let home = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const game = start(level, 2, seed);
        for (let t = 0; t < 60 * 60 && !game.result && game.level === level; t++) game.update([game.bot(0), game.bot(1)]);
        home += game.level > level ? 5 : game.ponds.filter((p) => p !== null).length;
      }
      expect(home, `Plan ${level}`).toBeGreaterThan(5);
    }
  });
});
