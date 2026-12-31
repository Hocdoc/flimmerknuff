import { describe, expect, it } from "vitest";
import { IDLE } from "../src/game";
import { EXTRAS, Mottenkugel, SWARMS, type Extra } from "../src/games/mottenkugel";
import { seeded } from "../src/lockstep";

const FIRE = { ...IDLE, fire: true };
const start = (level = 1, players: 1 | 2 = 1, seed = 1) => {
  const game = new Mottenkugel({ players, skill: 1, sound: () => {}, random: seeded(seed) });
  game.level = level;
  game["startLevel"]();
  return game;
};
/** Nur eine Motte, genau über dem Werfer. */
const alone = (game: Mottenkugel, kind: number, hp: number) => {
  game.moths = [{ col: 0, row: 0, kind, hp, x: 160, y: 60, flap: 0, dive: 0, aim: 0 }];
  game["lampIn"] = 9999;
  game["swarm"] = { dir: 1, next: 0, drop: false };
  game.cold = 9999;
  // Ohne Pullover in der Schusslinie
  game["pullis"] = [];
};

describe("Mottenkugel, Ausbau", () => {
  it("hat zehn verschiedene Schwärme mit elf Spalten und bekannten Motten", () => {
    expect(new Set(SWARMS.map((s) => s.rows.join())).size).toBe(10);
    for (const { rows } of SWARMS) for (const row of rows) expect(row).toMatch(/^[ovgps.]{11}$/);
  });
  it("braucht für Pelzmotten zwei Treffer, mit Riesenkugeln einen", () => {
    const hits = (extra: Extra | null) => {
      const game = start();
      alone(game, 3, 2);
      if (extra) game.take(extra, 0);
      let shots = 0;
      for (let t = 0; t < 400 && game.level === 1; t++) {
        const free = game.shots.length === 0;
        game.update([free ? FIRE : IDLE, IDLE]);
        if (free && game.shots.length) shots++;
      }
      expect(game.level).toBe(2);
      return shots;
    };
    expect([hits(null), hits("riese")]).toEqual([2, 1]);
  });
  it("lässt Sturzmotten bis zum Boden kommen und an ihren Platz zurückkehren", () => {
    const game = start(2);
    alone(game, 4, 1);
    game.cold = 0;
    game.moths[0]!.dive = 1;
    game.moths[0]!.aim = 160;
    for (let t = 0; t < 90; t++) game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
    for (let t = 0; t < 85; t++) game.update([IDLE, IDLE]);
    expect(game.moths[0]!.y).toBeLessThan(90);
  });
  it("gibt jedem Extra seine Wirkung", () => {
    for (const extra of EXTRAS) {
      const game = start();
      game.take(extra, 0);
      const p = game["players"][0]!;
      if (extra === "faecher") {
        game.update([FIRE, IDLE]);
        expect(game.shots).toHaveLength(3);
      } else if (extra === "riese") {
        game.update([FIRE, IDLE]);
        expect(game.shots[0]!.big).toBe(true);
      } else if (extra === "schirm") {
        game.dust = [{ x: p.x, y: 220, vx: 0 }];
        game.update([IDLE, IDLE]);
        expect([game.lives[0], p.umbrella]).toEqual([3, 2]);
      } else if (extra === "lavendel") {
        const before = game.moths.map((m) => m.x);
        for (let t = 0; t < 100; t++) game.update([IDLE, IDLE]);
        expect(game.moths.map((m) => m.x)).toEqual(before);
      } else {
        game["bite"](38, 190, 3);
        const wool = () => game["pullis"][0]!.cells.flat().filter(Boolean).length;
        const torn = wool();
        game.take(extra, 0);
        expect(wool()).toBeGreaterThan(torn);
      }
    }
  });
  it("lässt den Computer die Obermotte besiegen, erst dann geht es weiter", () => {
    let won = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const game = start(5, 2, seed);
      expect(game.boss).not.toBeNull();
      for (let t = 0; t < 60 * 120 && !game.result && game.level === 5; t++) {
        game.update([game.bot(0), game.bot(1)]);
        if (game.level === 5 && game.boss) expect(game.boss.hp).toBeGreaterThan(0);
      }
      if (game.level === 6) won++;
    }
    expect(won).toBeGreaterThan(2);
  });
});
