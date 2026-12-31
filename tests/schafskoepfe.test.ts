import { describe, expect, it } from "vitest";
import { IDLE, W, type PlayerInput, type Skill } from "../src/game";
import { buildLand, LEVELS, ROUNDS, SAFE_FALL, Schafskoepfe, TAP, type Sheep } from "../src/games/schafskoepfe";
import { seeded } from "../src/lockstep";

const FIRE = { ...IDLE, fire: true };
const options = (players: 1 | 2 = 1, skill: Skill = 1, seed = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
/** Level n (ab 0, über die Runden weitergezählt), Schild schon weggeklappt, Computer ohne Patzer. */
const pasture = (n: number, players: 1 | 2 = 1, skill: Skill = 1) => {
  const game = new Schafskoepfe(options(players, skill));
  game.level = n;
  game["startLevel"]();
  game["slip"] = { step: -1, by: 0 };
  game.phase = "weide";
  for (const p of game.shepherds) p.fired = false;
  return game;
};
const run = (game: Schafskoepfe, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks && game.phase === "weide"; i++) game.update([red, blue]);
};
const home = (game: Schafskoepfe) => game.saved[0] + game.saved[1];
/** Level 1 mit einem einzelnen Schaf auf der oberen Weide, die Hand schon dort. */
const lamb = (set: Partial<Sheep> = {}, players: 1 | 2 = 1, level = 0) => {
  const game = pasture(level, players);
  run(game, 60);
  const s = game.sheep[0]!;
  Object.assign(s, set);
  game["spawned"] = 99;
  Object.assign(game.shepherds[0]!, { x: s.x, y: s.y - 4 });
  run(game, 1);
  return { game, s, hand: game.shepherds[0]! };
};

describe("Schafsköpfe: Weiden", () => {
  it("sind alle zu schaffen, allein und zu zweit, auf jeder Stufe und in jeder Runde", () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(12);
    for (const players of [1, 2] as const)
      for (const [skill, rounds] of [[0, [0]], [1, [0, 1]], [2, [0, 1, 2]]] as const)
        for (const round of rounds)
          for (const [n, level] of LEVELS.entries()) {
            const game = pasture(round * LEVELS.length + n, players, skill);
            for (let i = 0; i < 60 * 200 && game.phase === "weide"; i++) game.update([game.bot(0), game.bot(1)]);
            const where = `${level.name[0]}, ${players} Hirten, Stufe ${skill}, Runde ${round + 1}`;
            expect(game.phase, where).toBe("abrechnung");
            expect(home(game), where).toBeGreaterThanOrEqual(level.best);
            // Es bleibt Luft zum Überlegen.
            expect(game.time, where).toBeGreaterThan(20 * 60);
          }
  });
  it("sind ohne Hirten auch auf leicht nicht zu schaffen", () => {
    for (const [n, level] of LEVELS.entries()) {
      const game = pasture(n, 1, 0);
      run(game, 60 * 300);
      expect([level.name[0], game.phase, game["won"]]).toEqual([level.name[0], "abrechnung", false]);
    }
  });
  it("führen am Anfang je einen Beruf ein und verlangen mit jeder Stufe und Runde mehr", () => {
    expect(pasture(0).kinds).toEqual(["schaufel"]);
    expect(pasture(1).kinds).toEqual(["bruecke"]);
    for (const n of LEVELS.keys()) {
      const [easy, , hard] = ([0, 1, 2] as const).map((skill) => pasture(n, 1, skill));
      const again = pasture(n + LEVELS.length, 1, 0);
      expect(easy!.need).toBeLessThan(hard!.need);
      expect(easy!.time).toBeGreaterThan(hard!.time);
      expect(again.need).toBeGreaterThan(easy!.need);
      expect(hard!.need).toBeLessThanOrEqual(LEVELS[n]!.best);
    }
  });
  it("sind in der zweiten Runde genau gespiegelt", () => {
    for (const level of LEVELS) {
      const [a, b] = [buildLand(level), buildLand(level, true)];
      expect(a.every((mat, i) => mat === b[i - (i % W) + W - 1 - (i % W)])).toBe(true);
    }
  });
});

describe("Schafsköpfe: Herde", () => {
  it("dreht an Wänden um und verträgt nur Stürze bis zur Grenze", () => {
    const { game, s } = lamb({ x: 310, dir: 1 });
    run(game, 40);
    expect(s.dir).toBe(-1);
    for (const [fallen, alive] of [[SAFE_FALL - 4, 1], [SAFE_FALL + 2, 0]] as const) {
      const drop = lamb();
      Object.assign(drop.s, { state: "fallen", fallen, y: drop.s.y });
      run(drop.game, 2);
      expect([drop.game.sheep.length, drop.game.lost]).toEqual([alive, 1 - alive]);
    }
  });
  it("schwebt mit Schirm und landet weich im Heu", () => {
    for (const set of [{ schirm: true, x: 230 }, { x: 202 }]) {
      const { game, s } = lamb({}, 1, 8);
      Object.assign(s, set, { y: 100, state: "fallen", fallen: 20 });
      run(game, 260);
      expect([game.lost, s.y]).toEqual([0, 190]);
    }
  });
  it("kehrt am Stopper um; ihn noch einmal anzutippen weckt ihn umsonst", () => {
    const { game, s, hand } = lamb({}, 1, 3);
    game.jobs.stopp = 1;
    hand.job = "stopp";
    game["spawned"] = 1;
    run(game, 1, FIRE);
    run(game, 1);
    expect([s.state, game.jobs.stopp]).toEqual(["stopp", 0]);
    run(game, 110);
    expect(game.sheep[1]!.dir).toBe(-1);
    Object.assign(hand, { target: s });
    run(game, 1, FIRE);
    run(game, 1);
    expect([s.state, game.jobs.stopp]).toEqual(["laufen", 0]);
  });
  it("lässt den Wolf kauen, solange andere vorbeigehen", () => {
    const { game, s } = lamb({}, 1, 6);
    game.wolves.length = 1;
    const wolf = game.wolves[0]!;
    Object.assign(s, { x: wolf.x - 8, y: wolf.y });
    game.sheep.push({ ...s, id: 1, x: wolf.x - 30, dir: 1 });
    run(game, 100);
    expect([game.lost, game.sheep.length]).toEqual([1, 1]);
    expect(game.sheep[0]!.x).toBeGreaterThan(wolf.x + 10);
  });
  it("schaltet den Zaun am Schalter ab und findet Beruf und Klee", () => {
    const { game, s } = lamb({}, 1, 5);
    const { lever, fences } = game["spots"];
    Object.assign(s, { x: fences[0]!.x + 8, y: fences[0]!.y, dir: -1 });
    run(game, 20);
    expect(game.lost).toBe(1);
    const other = lamb({}, 1, 5);
    Object.assign(other.s, { ...lever! });
    run(other.game, 2);
    expect([other.game.power, other.game.score[0]]).toEqual([false, 100]);
    const box = lamb({}, 1, 7);
    Object.assign(box.s, { ...box.game["spots"].box! });
    const before = box.game.jobs.bruecke;
    run(box.game, 60);
    expect([before, box.game.jobs.bruecke, box.game.score[0]]).toEqual([0, 1, 350]);
  });
  it("beendet ein Level, wenn nur noch Stopper stehen, und hält Festsitzende nur bis zum Zeitende", () => {
    const { game, s } = lamb({ state: "stopp" });
    game.lost = 0;
    run(game, 400);
    expect([s.state, game.phase, game.lives]).toEqual(["stopp", "abrechnung", 2]);
    const stuck = lamb();
    stuck.game.time = 100;
    run(stuck.game, 200);
    expect(stuck.game.phase).toBe("abrechnung");
  });
});

describe("Schafsköpfe: Hirtenhand", () => {
  it("rastet am nächsten Schaf ein und springt beim Antippen zum Nachbarn", () => {
    const game = pasture(0);
    run(game, 260);
    const [a, b] = game.sheep;
    const hand = game.shepherds[0]!;
    Object.assign(hand, { target: b, x: b!.x, y: b!.y - 4 });
    run(game, 5, { ...IDLE, x: 1 });
    run(game, 20);
    expect(hand.target).toBe(a);
    expect(Math.abs(hand.x - a!.x)).toBeLessThan(3);
    run(game, 60, { ...IDLE, y: 1 });
    expect(hand.y).toBeGreaterThan(200);
  });
  it("vergibt kurz gedrückt genau dort, wo das Schaf beim Drücken war", () => {
    const { game, s, hand } = lamb();
    const { x } = s;
    run(game, 8, FIRE);
    expect(s.x).toBe(x);
    run(game, 1);
    expect([s.state, s.x, game.orders, hand.wheel]).toEqual(["schaufel", x, 1, false]);
  });
  it("öffnet gehalten das Rad; Tasten treffen auch die Schrägen, auch wenn man nacheinander loslässt", () => {
    const { game, s, hand } = lamb({}, 1, 13);
    const { x } = s;
    run(game, TAP + 2, FIRE);
    expect(hand.wheel).toBe(true);
    run(game, 3, { ...FIRE, x: 1 });
    run(game, 12, { ...FIRE, x: 1, y: -1 });
    run(game, 3, { ...FIRE, x: 1 });
    expect(Math.abs(s.x - x)).toBeLessThan(4);
    run(game, 1);
    expect([hand.job, hand.wheel, game.orders]).toEqual(["bruecke", false, 0]);
  });
  it("hetzt mit dem Hund, bis wieder jemand drückt, und die Glocke macht nur gehalten Feierabend", () => {
    const wheel = (game: Schafskoepfe, x: number, ticks: number) => {
      run(game, TAP + 2, FIRE);
      run(game, ticks, { x, y: 1, fire: true, analog: true });
      run(game, 1);
    };
    const { game } = lamb({}, 1, 13);
    wheel(game, -1, 10);
    const { time } = game;
    run(game, 10);
    expect([game.rush, time - game.time]).toEqual([true, 60]);
    run(game, 1, FIRE);
    run(game, 1);
    expect([game.rush, game.orders]).toEqual([false, 0]);
    wheel(game, 1, 10);
    expect(game.phase).toBe("weide");
    wheel(game, 1, 60);
    expect(game.phase).toBe("abrechnung");
  });
  it("gehorcht zu zweit nur dem eigenen Hirten", () => {
    const { game, s } = lamb({}, 2);
    const [red, blue] = game.shepherds;
    Object.assign(blue!, { x: s.x, y: s.y - 4 });
    run(game, 1, IDLE, FIRE);
    run(game, 1);
    expect([blue!.target, game.orders]).toEqual([null, 0]);
    expect(red!.target).toBe(s);
  });
});

describe("Schafsköpfe: Ablauf", () => {
  it("wiederholt ein verpatztes Level und endet ohne Leben", () => {
    const game = new Schafskoepfe(options());
    let failed = 0;
    for (let i = 0; i < 60 * 600 && !game.result; i++) {
      if (game.phase === "weide" && game.time > 10) game.time = 10;
      const before = game.lives;
      game.update([IDLE, IDLE]);
      if (game.lives < before) failed++;
      expect(game.level).toBe(0);
    }
    expect([failed, game.lives, game.result?.record]).toEqual([3, 0, 0]);
  });
  it("geht für den Computer nach der letzten Runde zu Ende, der Rekord ist die Summe", () => {
    const game = new Schafskoepfe(options(2, 1, 3));
    for (let i = 0; i < 60 * 60 * 30 && !game.result; i++) game.update([game.bot(0), game.bot(1)]);
    expect(game.level).toBe(LEVELS.length * ROUNDS - 1);
    expect(game.result!.record).toBe(game.score[0] + game.score[1]);
    // Beide Hirten kommen etwa gleich oft zum Zug.
    expect(Math.min(...game.score) / Math.max(...game.score)).toBeGreaterThan(0.8);
  });
});
