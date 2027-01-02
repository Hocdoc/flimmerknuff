import { describe, expect, it } from "vitest";
import { IDLE, type PlayerInput, type Skill } from "../src/game";
import { COLS, CRUMBLE, FUSE, GOAL, Krapfenkrach, ROOMS, ROWS, RUSH, SPIRAL, trayTime } from "../src/games/krapfenkrach";
import { seeded } from "../src/lockstep";

const options = (seed = 1, skill: Skill = 1) => ({ players: 2 as const, skill, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const at = (x: number, y: number) => y * COLS + x;
const place = (x: number, y: number) => ({ x: 20 + x * 20, y: 20 + y * 20 });
/** Leere Backstube nur mit den Öfen. */
function empty(): Krapfenkrach {
  const game = new Krapfenkrach(options());
  game.tiles = game.tiles.map((t) => (t === "sack" ? "" : t));
  game.items = game.items.map(() => null);
  return game;
}
const run = (game: Krapfenkrach, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};

describe("Krapfenkrach", () => {
  it("baut punktsymmetrische Backstuben, in denen jedes Feld erreichbar ist", () => {
    for (let room = 0; room < ROOMS.length; room++)
      for (let seed = 1; seed <= 10; seed++) {
        const game = new Krapfenkrach(options(seed));
        game.room = room;
        game["startRound"]();
        expect([...game.tiles].reverse()).toEqual(game.tiles);
        expect([...game.items].reverse()).toEqual(game.items);
        for (const k of [at(0, 0), at(1, 0), at(0, 1)]) expect(game.tiles[k]).toBe("");
        const seen = new Set([0]);
        for (const k of seen)
          for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
            const x = (k % COLS) + dx;
            const y = Math.floor(k / COLS) + dy;
            if (x >= 0 && x < COLS && y >= 0 && y < ROWS && game.tiles[at(x, y)] !== "ofen") seen.add(at(x, y));
          }
        expect(seen.size).toBe(game.tiles.filter((t) => t !== "ofen").length);
      }
  });
  it("spritzt in Kreuzform, Öfen und Säcke halten auf", () => {
    const game = empty();
    game.tiles[at(2, 0)] = "sack";
    game.tiles[at(3, 0)] = "sack";
    Object.assign(game.bakers[0], place(0, 0), { range: 5 });
    run(game, 1);
    run(game, 1, FIRE);
    Object.assign(game.bakers[0], place(8, 4));
    run(game, FUSE);
    const wet = game.jam.flatMap((n, k) => (n > 0 ? [k] : []));
    expect(wet).toEqual([at(0, 0), at(1, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(0, 5)]);
    run(game, CRUMBLE);
    expect(game.tiles[at(2, 0)]).toBe("");
    expect(game.tiles[at(3, 0)]).toBe("sack");
  });
  it.each([0, 1, CRUMBLE - 1, CRUMBLE])("hält mit einem getroffenen Sack auch einen zweiten Krapfen auf, der %i Schritte später platzt", (later) => {
    const game = empty();
    game.tiles[at(6, 4)] = game.tiles[at(7, 4)] = "sack";
    game.items[at(6, 4)] = "marmelade";
    game.krapfen = [{ ...place(6, 2), timer: 1, range: 2, owner: 0, roll: null }, { ...place(4, 4), timer: 1 + later, range: 5, owner: 1, roll: null }];
    run(game, 1 + later);
    const through = later >= CRUMBLE;
    expect(game.crumble[at(7, 4)]! > 0).toBe(through);
    expect(game.items[at(6, 4)]).toBe(through ? null : "marmelade");
    expect(game.jam[at(6, 4)]! > 0).toBe(through);
  });
  it("zündet Krapfen in der Nähe mit", () => {
    const game = empty();
    game.krapfen = [2, 4, 6].map((x, n) => ({ ...place(x, 0), timer: 10 + n * 60, range: 2, owner: 0 as const, roll: null }));
    Object.assign(game.bakers[0], place(0, 6));
    run(game, 11);
    expect(game.krapfen).toHaveLength(0);
  });
  it("gibt den Punkt dem Sauberen; erwischt es beide, zählt die Runde nicht", () => {
    for (const both of [false, true]) {
      const game = empty();
      game.jam[at(0, 0)] = 20;
      if (both) game.jam[at(COLS - 1, ROWS - 1)] = 20;
      run(game, 60);
      expect(game.score).toEqual([0, both ? 0 : 1]);
    }
  });
  it("lässt niemanden durch Öfen, Säcke oder Krapfen laufen", () => {
    const game = new Krapfenkrach(options(4));
    let laid = 0;
    for (let t = 0; t < 60 * 90; t++) {
      const before = game.bakers.map((b) => at(Math.floor((b.x - 10) / 20), Math.floor((b.y - 10) / 20)));
      game.update([game.bot(0), game.bot(1)]);
      laid = Math.max(laid, game.krapfen.length);
      game.bakers.forEach((b, i) => {
        const cell = at(Math.floor((b.x - 10) / 20), Math.floor((b.y - 10) / 20));
        if (!b.out && cell !== before[i]) expect(["", "blech"]).toContain(game.tiles[cell]);
      });
    }
    expect(laid).toBeGreaterThan(1);
  });
  it("schubst auf Zuckerguss Krapfen bis zum nächsten Hindernis", () => {
    const game = empty();
    game.krapfen = [{ ...place(2, 0), timer: 500, range: 1, owner: 1, roll: null }];
    game.floor[at(2, 0)] = "g";
    game.tiles[at(9, 0)] = "sack";
    run(game, 100, { ...IDLE, x: 1 });
    expect(game.krapfen[0]).toMatchObject({ ...place(8, 0), roll: null });
  });
  it("deckt mit Blechen alles paarweise zu, die Arena in der Mitte zuletzt", () => {
    const cells = SPIRAL.flat().map((s) => at(s.x, s.y));
    expect(new Set(cells).size).toBe(COLS * ROWS);
    for (const [a, b] of SPIRAL) expect([a.x + b.x, a.y + b.y]).toEqual([COLS - 1, ROWS - 1]);
    expect(trayTime(0)).toBe(RUSH);
    const game = empty();
    game["time"] = RUSH - 1;
    run(game, 400);
    // Wer in der Ecke stehen bleibt, wird zugedeckt: hier beide zugleich.
    expect(game.score).toEqual([0, 0]);
  });
  it.each([1, 2, 3, 4])("endet unter Computerspielern mit genau einem Sieger, Partie %i", (seed) => {
    const game = new Krapfenkrach(options(seed, seed % 2 ? 0 : 2));
    for (let t = 0; t < 60 * 60 * 30 && !game.result; t++) game.update([game.bot(0), game.bot(1)]);
    expect(Math.max(...game.score)).toBe(GOAL);
    expect(Math.min(...game.score)).toBeLessThan(GOAL);
  });
  it.each([[0, 1], [1, 2]] as const)("macht den Computer stärker: Stufe %i verliert gegen %i", (weak, strong) => {
    const rounds = { weak: 0, strong: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const o = { ...options(seed), skill: weak as Skill };
      const game = new Krapfenkrach(o);
      // Seiten tauschen, damit keine Ecke zählt.
      const skills: Skill[] = seed % 2 ? [weak, strong] : [strong, weak];
      for (let t = 0; t < 60 * 60 * 8 && !game.result; t++) {
        const inputs = ([0, 1] as const).map((i) => {
          o.skill = skills[i]!;
          return game.bot(i);
        }) as [PlayerInput, PlayerInput];
        game.update(inputs);
      }
      rounds.weak += game.score[seed % 2 ? 0 : 1];
      rounds.strong += game.score[seed % 2 ? 1 : 0];
    }
    expect(rounds.strong).toBeGreaterThan(rounds.weak);
  });
});
