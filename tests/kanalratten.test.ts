import { describe, expect, it } from "vitest";
import { IDLE, type PlayerInput, type Skill } from "../src/game";
import { Board, CANALS, EXTRAS, Kanalratten, KINDS, LURK, planRoutes, type Pipe } from "../src/games/kanalratten";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 1, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const pipe = (mask: number): Pipe => ({ mask, way: null, gold: false });
const FIRE: PlayerInput = { ...IDLE, fire: true };
const [NS, EW] = KINDS;
const run = (game: Kanalratten, ticks: number, red: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, IDLE]);
};
/** Kanal n (ab 1) zu zweit, also hochkant wie in der Karte. */
const canal = (n: number, players: 1 | 2 = 2, seed = 1) => {
  const game = new Kanalratten(options(players, seed));
  const board = game.boards[0]!;
  if (n > 1) board.begin(n);
  return { game, board };
};
const put = (b: Board, x: number, y: number, mask: number) => (b.at(x, y)!.pipe = pipe(mask));
const press = (game: Kanalratten, b: Board, x: number, y: number) => {
  run(game, 40);
  Object.assign(b.rat, { x, y });
  run(game, 1, FIRE);
};
/** Verlegt den geplanten Weg fertig. */
const build = (b: Board, seed = 1) => {
  for (const l of planRoutes(b, seeded(seed)).flat()) if (!b.at(l.x, l.y)!.fixed) put(b, l.x, l.y, (1 << l.from) | (1 << l.to));
};

describe("Kanalratten", () => {
  it("hat mindestens zwölf Kanäle, jeder ist längs und quer lösbar", () => {
    expect(CANALS.length).toBeGreaterThanOrEqual(12);
    for (const players of [1, 2] as const)
      for (const n of CANALS.keys()) {
        const { game, board } = canal(n + 1, players);
        build(board);
        board["crocIn"] = 1e9;
        for (const f of board.flows) f.wait = 1;
        for (let i = 0; i < 9000 && board.phase === "play"; i++) run(game, 1);
        expect(board.phase, `${CANALS[n]!.name}, ${players}`).toBe("won");
        for (const f of board.flows) expect(f.path.length - 1).toBeGreaterThanOrEqual(CANALS[n]!.need);
      }
  });
  it("lässt kein Rohrstück lange auf sich warten und gibt beiden dieselbe Folge", () => {
    for (const n of [1, 7]) {
      const { game } = canal(n);
      const [a, b] = game.boards as [Board, Board];
      if (n > 1) b.begin(n);
      const drawn = (x: Board) => {
        const list = x.queue.slice();
        for (let i = 0; i < 300; i++) list.push(x["next"]());
        return list;
      };
      const list = drawn(a);
      expect(drawn(b)).toEqual(list);
      for (const mask of KINDS) {
        const at = list.flatMap((p, i) => (p.mask === mask ? [i] : []));
        at.forEach((k, i) => expect(k - (at[i - 1] ?? -1)).toBeLessThanOrEqual(15));
      }
    }
  });
  it("legt mit Feuer das vorderste Rohr, Ersetzen kostet Punkte und Zeit, nasse Rohre bleiben", () => {
    const { game, board } = canal(1);
    const [first, second] = board.queue;
    press(game, board, 3, 3);
    expect(board.at(3, 3)!.pipe).toBe(first);
    game.score[0] = 500;
    press(game, board, 3, 3);
    expect([board.at(3, 3)!.pipe, game.score[0]]).toEqual([second, 450]);
    expect(board.rat.busy).toBeGreaterThan(20);
    board.at(3, 3)!.water.push({ from: 0, to: 2, p: 1 });
    press(game, board, 3, 3);
    expect(board.at(3, 3)!.pipe).toBe(second);
  });
  it("wiederholt den Schritt beim Halten, schräg geht es mit Tasten abwechselnd", () => {
    const { game, board } = canal(1);
    Object.assign(board.rat, { x: 0, y: 0 });
    run(game, 1, { ...IDLE, x: 1 });
    expect(board.rat.x).toBe(1);
    run(game, 60, { ...IDLE, x: 1 });
    expect(board.rat.x).toBe(6);
    Object.assign(board.rat, { x: 0, y: 0, held: 0 });
    run(game, 60, { ...IDLE, x: 1, y: 1 });
    expect(Math.min(board.rat.x, board.rat.y)).toBeGreaterThan(2);
  });
  it("kostet bei einem Leck ein Leben und wiederholt den Kanal, Dichtband verhindert es", () => {
    const { game, board } = canal(1);
    board.flows[0]!.wait = 1;
    run(game, 400);
    expect([board.lives, board.level, board.phase]).toEqual([2, 1, "play"]);
    const { game: g2, board: b2 } = canal(1);
    b2.bag.band = 1;
    put(b2, 2, 0, EW);
    b2.flows[0]!.wait = 1;
    for (let i = 0; i < 1000 && b2.bag.band; i++) run(g2, 1);
    // Das letzte Rohr ist wieder trocken und darf ersetzt werden.
    expect([b2.lives, b2.phase, b2.at(2, 0)!.water.length]).toEqual([3, "play", 0]);
    build(b2);
    for (let i = 0; i < 1500 && b2.phase === "play"; i++) run(g2, 1);
    expect(b2.phase).toBe("won");
  });
  it("beachtet Einbahnrohre, offene Ränder und Kreuzungen", () => {
    expect(Board.through({ mask: EW, way: 1, gold: false }, 3)).toBe(1);
    expect(Board.through({ mask: EW, way: 1, gold: false }, 1)).toBeNull();
    const { board } = canal(5);
    expect(board.beside(0, 2, 3)).toEqual({ x: 6, y: 2 });
    expect(board.beside(0, 3, 3)).toBeNull();
    // Schleife durch eine Kreuzung zählt sie doppelt.
    const { game, board: b } = canal(1);
    for (const [x, y, m] of [[2, 0, 12], [2, 1, 15], [2, 2, 3], [3, 2, 9], [3, 1, 12], [1, 1, 6], [1, 2, NS]] as const) put(b, x, y, m);
    b["plan"]();
    expect(b.plans[0]).toMatchObject({ length: 8, end: "open", x: 1, y: 3 });
    b.flows[0]!.wait = 1;
    run(game, 1700);
    expect(game.score[0]).toBeGreaterThanOrEqual(8 * 50 + 300);
  });
  it("hält im Auffangbecken länger auf", () => {
    const ticks = (tank: boolean) => {
      const { game, board } = canal(1);
      put(board, 2, 0, EW);
      board.at(2, 0)!.tank = tank;
      board.flows[0]!.wait = 1;
      let i = 0;
      for (; board.phase === "play"; i++) run(game, 1);
      return i;
    };
    expect(ticks(true)).toBeGreaterThan(ticks(false) + 200);
  });
  it("wendet Stoppuhr, Schraubenschlüssel und Bombe an", () => {
    const { game, board } = canal(2);
    for (const kind of EXTRAS) {
      board.item = { x: board.rat.x, y: board.rat.y, kind, t: 99 };
      run(game, 1);
    }
    expect(board.bag).toEqual({ schluessel: 3, band: 1, bombe: 1 });
    const { wait } = board.flows[0]!;
    run(game, 100);
    expect(board.flows[0]!.wait).toBe(wait);
    put(board, 4, 1, NS);
    press(game, board, 4, 1);
    expect([board.at(4, 1)!.pipe!.mask, board.bag.schluessel]).toEqual([EW, 2]);
    press(game, board, 2, 1);
    expect([board.at(2, 1)!.block, board.bag.bombe]).toEqual([false, 0]);
  });
  it("kündigt das Krokodil an; es klaut ein Rohr, wenn niemand es verjagt", () => {
    const meet = (chase: boolean) => {
      const { game, board } = canal(3);
      put(board, 5, 5, NS);
      board.croc = { x: 5, y: 5, t: 0 };
      run(game, LURK - 10);
      expect(board.at(5, 5)!.pipe).not.toBeNull();
      if (chase) Object.assign(board.rat, { x: 5, y: 5 });
      run(game, 20);
      return board.at(5, 5)!.pipe;
    };
    expect(meet(true)).not.toBeNull();
    expect(meet(false)).toBeNull();
  });
  it("dreht ohne Ausguss am Startrohr erst auf, wenn genug Rohre liegen", () => {
    const { game, board } = canal(3);
    const { x, y } = board.flows[0]!.path[0]!;
    press(game, board, x, y);
    expect(board.rush).toBe(false);
    build(board);
    press(game, board, x, y);
    expect(board.rush).toBe(true);
    run(game, 200);
    expect(board.phase).toBe("won");
  });
  it("lässt die eine weiterspielen, wenn die andere ausgeschieden ist", () => {
    const game = new Kanalratten(options(2));
    for (let i = 0; i < 60 * 60 * 40 && !game.result; i++) game.update([IDLE, game.bot(1)]);
    expect([game.boards[0]!.level, game.score[0]]).toEqual([1, 0]);
    expect(game.boards[1]!.level).toBeGreaterThan(3);
    expect(game.result?.record).toBe(game.score[1]);
  });
  it("bringt den Computer mehrere Kanäle weit, endet immer und wird je Stufe schwerer", () => {
    const reached = ([0, 1, 2] as const).map((skill) => {
      let sum = 0;
      for (let seed = 1; seed <= 5; seed++) {
        const game = new Kanalratten(options(1, seed, skill));
        for (let i = 0; i < 60 * 60 * 40 && !game.result; i++) game.update([game.bot(0), IDLE]);
        expect(game.result).not.toBeNull();
        expect(game.boards[0]!.level).toBeGreaterThan(3);
        sum += game.boards[0]!.level;
      }
      return sum;
    });
    expect(reached[0]).toBeGreaterThan(reached[1]!);
    expect(reached[1]).toBeGreaterThan(reached[2]!);
  });
});
