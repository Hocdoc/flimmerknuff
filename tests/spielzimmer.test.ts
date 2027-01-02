import { describe, expect, it } from "vitest";
import { IDLE, type Game, type PlayerInput, type Skill } from "../src/game";
import { GAMES } from "../src/games";
import { Almabtrieb, MILK } from "../src/games/almabtrieb";
import { Flipperl, GOAL as POINTS } from "../src/games/flipperl";
import { BAG, CELLARS, Kellergeister } from "../src/games/kellergeister";
import { Schneckenpost, SIZE } from "../src/games/schneckenpost";
import { ROOMS } from "../src/games/schneckenpost.karten";
import { ROPE, Seilschaft } from "../src/games/seilschaft";
import { COLS, CRUST, GOAL, ROWS, Strudelsturz, turn } from "../src/games/strudelsturz";
import { Wirtshausrunde } from "../src/games/wirtshausrunde";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 2, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const press = (o: Partial<PlayerInput>): PlayerInput => ({ ...IDLE, ...o });
const FIRE = press({ fire: true });
const run = (game: Pick<Game, "update">, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};
const bots = (game: Game, ticks: number) => {
  let n = 0;
  while (n < ticks && !game.result) {
    game.update([game.bot(0), game.bot(1)]);
    n++;
  }
  return n;
};

describe("Kennzeichnung zu zweit", () => {
  it("passt zu den Duellen", () => {
    for (const g of GAMES) if (g.duel) expect(g.pairing, g.id).toBe("gegen");
    for (const kind of ["gegen", "zusammen", "wette"]) expect(GAMES.some((g) => g.pairing === kind)).toBe(true);
  });
});

describe("Strudelsturz", () => {
  it("bäckt volle Reihen und schickt dem anderen Kruste", () => {
    const game = new Strudelsturz(options());
    const [a, b] = game.trays;
    for (let x = 0; x < COLS; x++) if (x !== 3) a.cells[(ROWS - 1) * COLS + x] = 1 + (x % 4);
    a.cells[(ROWS - 2) * COLS] = 2;
    Object.assign(a, { piece: { cells: [[0, 0]], fill: 1 }, x: 3, y: 0, upped: false });
    Object.assign(b, { piece: { cells: [[0, 0]], fill: 1 }, x: 3, y: 0, upped: false });
    game.update([press({ y: -1 }), IDLE]);
    expect(b.due).toBe(1);
    run(game, 25);
    // Was darüber lag, rutscht nach.
    expect(a.cells[(ROWS - 1) * COLS]).toBe(2);
    game.update([IDLE, press({ y: -1 })]);
    expect(b.cells.slice((ROWS - 1) * COLS).filter((c) => c === CRUST)).toHaveLength(COLS - 1);
  });
  it("dreht viermal im Kreis und nie durch Wand oder Teig", () => {
    const cells = [[-1, 0], [0, 0], [1, 0], [1, 1]] as const;
    expect(turn(turn(turn(turn(cells)))).map(([x, y]) => [x + 0, y + 0])).toEqual(cells);
    const game = new Strudelsturz(options());
    for (let i = 0; i < 2500; i++) {
      game.update([press({ x: i % 50 < 25 ? 1 : -1, fire: i % 9 === 0 }), press({ y: 1, fire: i % 7 === 0 })]);
      for (const s of game.trays) if (s.piece && !s.lost) expect(game.fits(s, s.piece.cells, s.x, s.y)).toBe(true);
    }
  });
  it("endet mit drei Blechen, der starke Computer schlägt den schwachen", () => {
    let strong = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const easy = options(2, seed, 0);
      const game = new Strudelsturz(easy);
      for (let n = 0; n < 60 * 60 * 25 && !game.result; n++) {
        easy.skill = 0;
        const red = game.bot(0);
        easy.skill = 2;
        game.update([red, game.bot(1)]);
      }
      expect(Math.max(...game.score)).toBe(GOAL);
      if (game.score[1] > game.score[0]) strong++;
    }
    expect(strong).toBeGreaterThanOrEqual(4);
  });
});

describe("Flipperl", () => {
  it("zählt für den anderen, wenn die Kugel ins Loch fällt; das Gitter rettet einmal", () => {
    const game = new Flipperl(options());
    run(game, 71);
    const ball = (x: number) => ({ x, y: 120, vx: -2, vy: 0, side: 0, stay: 0, trail: [] });
    game.gate[0] = true;
    game.balls = [ball(16)];
    run(game, 3);
    expect([game.gate[0], game.score[1], game.balls[0]!.vx > 0]).toEqual([false, 0, true]);
    game.balls = [ball(4)];
    run(game, 8);
    expect(game.score).toEqual([0, 1]);
  });
  it("schlägt die Kugel mit den Fingern weit in die andere Hälfte", () => {
    const game = new Flipperl(options());
    run(game, 71);
    const f = game.finger(0, 0);
    game.balls = [{ x: (f.x + f.tx * 2) / 3 + 11, y: (f.y + f.ty * 2) / 3, vx: -0.5, vy: 0, side: 0, stay: 0, trail: [] }];
    run(game, 6, FIRE);
    expect(game.balls[0]!.vx).toBeGreaterThan(2);
  });
  it("hält jede Kugel auf dem Tisch und endet immer", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const game = new Flipperl(options(2, seed, (seed % 3) as Skill));
      for (let n = 0; n < 60 * 60 * 20 && !game.result; n++) {
        game.update([game.bot(0), game.bot(1)]);
        for (const b of game.balls) if (!(b.y > 5 && b.y < 235)) expect.fail(`Kugel bei ${b.x}, ${b.y}`);
      }
      expect(Math.max(...game.score)).toBeGreaterThanOrEqual(POINTS);
    }
  });
});

describe("Kellergeister", () => {
  const empty = () => {
    const game = new Kellergeister(options(1));
    game["queue"] = [];
    run(game, 2);
    Object.assign(game.hunters[0]!, { x: 100, y: 222, dir: 1 });
    return game;
  };
  const ghost = (x: number, y = 212) => ({ x, y, vx: 1, vy: 0, kind: 0, think: 999, pull: 0, sleep: 999, phase: 0 });
  it("saugt höchstens vier Geister ein und schießt sie als Kugel auf die übrigen", () => {
    const game = empty();
    game.ghosts = [130, 136, 142, 148, 154, 280].map((x) => ghost(x));
    run(game, 60, FIRE);
    expect(game.hunters[0]!.bag).toHaveLength(BAG);
    const before = game.score[0];
    run(game, 60);
    expect(game.ghosts).toHaveLength(0);
    expect(game.score[0]).toBeGreaterThanOrEqual(before + 200 + 400);
  });
  it("lässt die Gefangenen frei, wenn es einen erwischt", () => {
    const game = empty();
    const h = game.hunters[0]!;
    Object.assign(h, { bag: [0, 0], safe: 0, fired: false });
    game.ghosts = [{ ...ghost(100), sleep: 0, vx: 0 }];
    game.update([FIRE, IDLE]);
    Object.assign(game.ghosts[0]!, { x: 88, pull: 0 });
    game.update([FIRE, IDLE]);
    expect([game.lives[0], game.ghosts.length, h.bag.length]).toEqual([2, 3, 0]);
  });
  it("hat in jedem Keller Bretter, die man erspringen kann", () => {
    for (const c of CELLARS) for (const [x, y, w] of c.shelves)
      expect([[0, 222, 320] as const, ...c.shelves].some(([a, b, v]) => b - y > 0 && b - y <= 46 && a < x + w && x < a + v), `${c.name} ${x},${y}`).toBe(true);
  });
});

describe("Seilschaft", () => {
  it("hält die beiden immer am Seil zusammen", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const game = new Seilschaft(options(2, seed));
      const random = seeded(seed + 50);
      let red = IDLE;
      let blue = IDLE;
      for (let n = 0; n < 4000 && !game.result; n++) {
        if (n % 20 === 0) [red, blue] = [0, 1].map(() => press({ x: Math.round(random() * 2 - 1), y: random() < 0.4 ? -1 : 0, fire: random() < 0.2 })) as [PlayerInput, PlayerInput];
        game.update([red, blue]);
        const [a, b] = game.climbers;
        if (Math.hypot(a.x - b.x, a.y - b.y) > ROPE + 24) expect.fail(`Seil gerissen bei Schritt ${n}`);
      }
    }
  });
  it("zieht den Hängenden herauf, wenn der andere festhält", () => {
    const game = new Seilschaft(options());
    const [a, b] = game.climbers;
    const top = game.ledges.filter((l) => l.main)[4]!;
    Object.assign(top, { goat: null, kind: "fels" });
    Object.assign(a, { x: top.x + 5, y: top.y, ledge: top, safe: 999 });
    Object.assign(b, { x: top.x - 4, y: top.y + 60, ledge: null, safe: 999 });
    run(game, 120, FIRE);
    expect(b.ledge).toBe(top);
  });
  it("führt auf jeden Gipfel, auch allein mit dem Computer", () => {
    for (const players of [1, 2] as const) for (const start of [1, 3, 6, 10]) {
      const game = new Seilschaft({ ...options(players, start * 7, 0), start });
      for (let n = 0; n < 60 * 240 && game.level === start && !game.result; n++) game.update([game.bot(0), game.bot(1)]);
      expect(game.level, `${players} ab ${start}`).toBe(start + 1);
    }
  });
});

describe("Almabtrieb", () => {
  it("lässt das Heu einen Treffer abfangen und kostet sonst ein Leben", () => {
    const game = new Almabtrieb(options(1));
    const c = game.cows[0]!;
    Object.assign(c, { safe: 0, hay: true });
    game.flashes = [{ x: c.x, y: c.y, vx: 0, vy: 0 }];
    run(game, 1);
    expect([c.hay, game.lives[0]]).toEqual([false, 3]);
    c.safe = 0;
    game.flashes = [{ x: c.x, y: c.y, vx: 0, vy: 0 }];
    run(game, 1);
    expect(game.lives[0]).toBe(2);
  });
  it("schickt nach dem Reisebus in die nächste Etappe", () => {
    const game = new Almabtrieb(options(1));
    game.time = 60 * 32;
    Object.assign(game.cows[0]!, { safe: 9999, milk: MILK });
    run(game, 2);
    expect(game.bus).not.toBeNull();
    game.bus!.hp = 1;
    for (let n = 0; n < 900 && game.level === 1; n++) game.update([press({ fire: true, y: Math.sign(Math.round((game.bus?.y ?? 0) - game.cows[0]!.y)) }), IDLE]);
    expect([game.level, game.bus]).toEqual([2, null]);
  });
});

describe("Wirtshausrunde", () => {
  const guest = (o = {}) => ({ lane: 1, pos: 100, want: 0, back: 0, look: 0, speed: 0.3, away: false, ...o });
  it("bedient nur mit dem Richtigen", () => {
    for (const want of [0, 1]) {
      const game = new Wirtshausrunde(options(1));
      const s = game.sides[0]!;
      Object.assign(s, { guests: [guest({ want })], next: 9999 });
      run(game, 1, FIRE);
      run(game, 90);
      expect(game.score[0] >= 100).toBe(want === 0);
      expect(game.lives[0]).toBe(3);
    }
  });
  it("macht Scherben, wenn niemand annimmt oder auffängt", () => {
    const game = new Wirtshausrunde(options(1));
    game.sides[0]!.next = 9999;
    run(game, 1, FIRE);
    run(game, 130);
    expect(game.lives[0]).toBe(2);
    const s = game.sides[0]!;
    run(game, 90);
    Object.assign(s, { next: 9999, lane: 0, pause: 0, guests: [], dishes: [{ lane: 2, pos: game.length - 3, good: 0, v: 1, empty: true, gone: false }] });
    run(game, 5);
    expect(game.lives[0]).toBe(1);
  });
});

describe("Schneckenpost", () => {
  it("hat vierundzwanzig Zimmer, und jeder Lösungsweg stimmt, auch gespiegelt", () => {
    expect(ROOMS).toHaveLength(24);
    for (const room of ROOMS) expect(room.rows.every((r) => r.length === SIZE) && room.rows.length === SIZE).toBe(true);
    for (let start = 1; start <= 48; start++) {
      const game = new Schneckenpost({ ...options(1), start });
      for (let n = 0; n < 60 * 90 && game.level === start && !game.result; n++) game.update([game.bot(0), IDLE]);
      expect(game.level, `Zimmer ${start}`).toBe(start + 1);
    }
  });
  it("nimmt Züge samt Paket zurück", () => {
    const game = new Schneckenpost({ ...options(1), start: 6 });
    const d = game.desks[0]!;
    const before = [d.at, ...d.boxes];
    for (let n = 0; n < 200; n++) game.update([game.bot(0), IDLE]);
    expect([d.at, ...d.boxes]).not.toEqual(before);
    run(game, 400, FIRE);
    expect([d.at, ...d.boxes]).toEqual(before);
  });
  it("warnt vor Paketen im Eck, nie auf dem Lösungsweg", () => {
    for (let start = 1; start <= 24; start++) {
      const game = new Schneckenpost({ ...options(1), start });
      for (let n = 0; n < 60 * 90 && game.level === start; n++) {
        game.update([game.bot(0), IDLE]);
        if (game.desks[0]!.boxes.some((b) => game.stuck(b))) expect.fail(`Zimmer ${start}`);
      }
    }
    const game = new Schneckenpost({ ...options(1), start: 2 });
    game.desks[0]!.boxes = [2 * SIZE + 2];
    expect(game.hud.middle).toContain("Feuer");
  });
  it("schließt den Schalter, wenn niemand rechtzeitig fertig wird", () => {
    const game = new Schneckenpost(options(2));
    game.left = 2;
    run(game, 3);
    expect(game.result).not.toBeNull();
  });
});

describe("Spiele auf Punkte", () => {
  it.each(["kellergeister", "almabtrieb", "wirtshausrunde", "seilschaft"])("%s läuft mit Computerspielern und endet, wenn niemand mehr spielt", (id) => {
    for (const players of [1, 2] as const) {
      const game = GAMES.find((g) => g.id === id)!.create({ ...options(players, 3, 2), start: 5 });
      bots(game, 60 * 60);
      expect(game.hud.scores[0]).toBeGreaterThan(0);
      for (let n = 0; n < 60 * 60 * 10 && !game.result; n++) game.update([IDLE, IDLE]);
      expect(game.result, `${players}`).not.toBeNull();
      expect(game.result!.record).toBeGreaterThan(0);
    }
  });
});
