import { describe, expect, it } from "vitest";
import { IDLE, type PlayerInput, type Skill } from "../src/game";
import { COLS, EXTRAS, FUSE, KETTLE, Krapfenkrach, ROOMS, ROWS } from "../src/games/krapfenkrach";
import { seeded } from "../src/lockstep";

const options = (seed = 1, skill: Skill = 1) => ({ players: 2 as const, skill, sound: () => {}, random: seeded(seed) });
const at = (x: number, y: number) => y * COLS + x;
const place = (x: number, y: number) => ({ x: 20 + x * 20, y: 20 + y * 20 });
const krapfen = (x: number, y: number, more = {}) => ({ ...place(x, y), timer: FUSE, range: 1, owner: 1 as const, roll: null, ...more });
/** Ganz leere Backstube, die Bäcker in ihren Ecken. */
function empty(): Krapfenkrach {
  const game = new Krapfenkrach(options());
  game.tiles = game.tiles.map(() => "");
  game.items = game.items.map(() => null);
  return game;
}
const run = (game: Krapfenkrach, ticks: number, red: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, IDLE]);
};
/** Legt dem roten Bäcker ein Extra vor die Füße. */
const give = (game: Krapfenkrach, extra: (typeof EXTRAS)[number]) => {
  game.items[at(0, 0)] = extra;
  run(game, 1);
};

describe("Krapfenkrach, Ausbau", () => {
  it("hat zwölf Backstuben und sieben Extras", () => {
    expect(new Set(ROOMS.map((r) => r.name)).size).toBe(12);
    expect(new Set(EXTRAS).size).toBe(7);
    for (const { name, rows } of ROOMS) for (const row of rows) expect(row, name).toMatch(/^[.OKgL<>v^]{15}$/);
  });
  it("lässt jede Backstube auch um die Kessel herum zusammenhängen und dreht Laufbänder mit", () => {
    const back: Record<string, string> = { ">": "<", "<": ">", v: "^", "^": "v" };
    ROOMS.forEach(({ name }, room) => {
      const game = new Krapfenkrach(options(room));
      game.room = room;
      game["startRound"]();
      expect([...game.floor].reverse(), name).toEqual(game.floor.map((s) => back[s] ?? s));
      const open = (k: number) => !["ofen", "kessel"].includes(game.tiles[k]!);
      const seen = new Set([0]);
      for (const k of seen)
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
          const [x, y] = [(k % COLS) + dx, Math.floor(k / COLS) + dy];
          if (x >= 0 && x < COLS && y >= 0 && y < ROWS && open(at(x, y))) seen.add(at(x, y));
        }
      expect(seen.size, name).toBe(game.tiles.filter((_, k) => open(k)).length);
    });
  });
  it("zeigt alle Backstuben, bevor sich eine wiederholt", () => {
    const game = new Krapfenkrach(options(3));
    const rooms = new Set([game.room]);
    for (let i = 1; i < ROOMS.length; i++) {
      game["nextRoom"]();
      rooms.add(game.room);
    }
    expect(rooms.size).toBe(ROOMS.length);
  });
  it("spritzt mit Chili durch Säcke hindurch", () => {
    const game = empty();
    game.tiles[at(6, 5)] = game.tiles[at(7, 5)] = "sack";
    game.krapfen = [krapfen(5, 5, { timer: 1, range: 3, chili: true })];
    run(game, 1);
    expect([6, 7, 8].map((x) => game.tiles[at(x, 5)] === "" && game.jam[at(x, 5)]! > 0)).toEqual([true, true, true]);
  });
  it("fängt mit der Schürze genau einen Spritzer ab", () => {
    const game = empty();
    give(game, "schuerze");
    game.jam[at(0, 0)] = 28;
    run(game, 40);
    expect(game.bakers[0]).toMatchObject({ out: false, apron: false });
    run(game, 60);
    game.jam[at(0, 0)] = 28;
    run(game, 1);
    expect(game.bakers[0].out).toBe(true);
  });
  it("bremst mit Sahne den anderen", () => {
    const game = empty();
    give(game, "sahne");
    for (let i = 0; i < 20; i++) game.update([{ ...IDLE, x: 1 }, { ...IDLE, x: -1 }]);
    expect(300 - game.bakers[1].x).toBeCloseTo((game.bakers[0].x - 20) * 0.6);
  });
  it("trägt Krapfen auf dem Laufband davon, auch um die Ecke; der Computer weiß, wohin", () => {
    const game = empty();
    game.floor[at(5, 5)] = ">";
    game.floor[at(6, 5)] = "v";
    game.krapfen = [krapfen(5, 5)];
    expect(game["landing"](game.krapfen[0]!)).toEqual({ x: 6, y: 6 });
    run(game, FUSE - 1);
    expect(game.krapfen[0]).toMatchObject(place(6, 6));
  });
  it("schubst auf Zuckerguss ohne Nudelholz", () => {
    const game = empty();
    game.floor[at(2, 0)] = "g";
    game.krapfen = [krapfen(2, 0)];
    run(game, 60, { ...IDLE, x: 1 });
    expect(game.krapfen[0]!.x).toBeGreaterThan(100);
  });
  it("bringt mit dem Speisenaufzug ans andere Ende, und nicht gleich wieder zurück", () => {
    const game = empty();
    game.floor[at(2, 0)] = game.floor[at(COLS - 3, ROWS - 1)] = "L";
    for (let i = 0; i < 60 && game.bakers[0].x < 100; i++) run(game, 1, { ...IDLE, x: 1 });
    expect(game.bakers[0]).toMatchObject(place(COLS - 3, ROWS - 1));
    run(game, 30);
    expect(game.bakers[0]).toMatchObject(place(COLS - 3, ROWS - 1));
  });
  it("lässt Kessel regelmäßig überkochen", () => {
    const game = empty();
    game.tiles[at(1, 0)] = "kessel";
    run(game, KETTLE - 1);
    expect(game.bakers[0].out).toBe(false);
    run(game, 1);
    expect(game.bakers[0].out).toBe(true);
    expect(game.jam[at(2, 0)]).toBeGreaterThan(0);
  });
  it("lässt den Computer Aufzüge benutzen und in jeder Backstube zurechtkommen", () => {
    let rides = 0;
    ROOMS.forEach(({ name }, room) => {
      let clean = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const game = new Krapfenkrach(options(seed, 2));
        game.room = room;
        game["startRound"]();
        // Allein gelassen soll er sich nicht selbst einsauen.
        game.bakers[1].out = true;
        const seen = new Set<number>();
        for (let t = 0; t < 60 * 30 && !game.bakers[0].out; t++) {
          game.update([game.bot(0), IDLE]);
          seen.add(game.bakers[0].lift);
        }
        if (seen.size > 1) rides++;
        if (!game.bakers[0].out) clean++;
      }
      expect(clean, name).toBeGreaterThanOrEqual(2);
    });
    expect(rides).toBeGreaterThan(0);
  });
});
