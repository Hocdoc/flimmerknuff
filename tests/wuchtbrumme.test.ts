import { describe, expect, it } from "vitest";
import { IDLE, W, type PlayerIndex, type Skill } from "../src/game";
import { ARENAS, BOTTOM, EXTRAS, GOLDEN_TIME, HALF_TIME, LEFT, RIGHT, TAP, TOP, Wuchtbrumme } from "../src/games/wuchtbrumme";
import { seeded } from "../src/lockstep";

const CX = W / 2;
const CY = (TOP + BOTTOM) / 2;
const options = (seed = 1, skill: Skill = 1) => ({ players: 2 as const, skill, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const RIGHTWARD = { ...IDLE, x: 1 };

/** Laufendes Spiel auf dem Blumenbeet ohne Extras und Ereignisse; alle Hummeln stehen am Rand. */
const calm = (arena = 0) => {
  const game = new Wuchtbrumme(options());
  game.arena = arena;
  game["bloomRest"] = [0, 0, 0, 0];
  game.ready = 0;
  for (const h of game.hands) h.fired = false;
  game["extraIn"] = game["eventIn"] = 1e9;
  game.bees.filter((b) => !b.keeper).forEach((b, i) => Object.assign(b, { x: 40 + i * 48, y: BOTTOM - 8 }));
  return game;
};
/** Gibt dieser roten Hummel den Ball. */
const give = (game: Wuchtbrumme, x: number, y: number) => {
  const b = game.squad(0)[0]!;
  Object.assign(b, { x, y, a: 0 });
  Object.assign(game.ball, { x: x + 10, y, vx: 0, vy: 0, holder: b, last: b });
  return b;
};
const run = (game: Wuchtbrumme, ticks: number, red = IDLE, blue = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};
const playOut = (game: Wuchtbrumme, each?: () => void) => {
  let n = 0;
  for (; n < 60 * 60 * 8 && !game.result; n++) {
    game.update([game.bot(0), game.bot(1)]);
    each?.();
  }
  return n;
};

describe("Wuchtbrumme", () => {
  it("hat zehn punktsymmetrische Plätze mit Besonderheit, und der Anstoßpunkt ist überall frei", () => {
    expect(ARENAS).toHaveLength(10);
    expect(new Set(ARENAS.map((a) => a.look)).size).toBe(10);
    for (const a of ARENAS) {
      const spots = [...(a.bumps ?? []), ...(a.honey ?? []), ...(a.puddles ?? []), ...(a.blooms ?? [])];
      for (const s of spots) expect(spots.some((o) => o.x === W - s.x && o.y === 2 * CY - s.y), a.name).toBe(true);
      for (const r of [...(a.ants ?? []), ...(a.fans ?? [])]) expect([...(a.ants ?? []), ...(a.fans ?? [])].some((o) => o.x === W - r.x && o.dir === -r.dir)).toBe(true);
      for (const b of a.bumps ?? []) expect(Math.hypot(b.x - CX, b.y - CY)).toBeGreaterThan(b.r + 20);
    }
  });
  it("passt beim Antippen zum Mitspieler in Blickrichtung, danach steuert man den", () => {
    const game = calm();
    give(game, 100, 60);
    const mate = game.squad(0)[1]!;
    Object.assign(mate, { x: 170, y: 60 });
    run(game, 3, FIRE);
    run(game, 1);
    expect(game.ball.holder).toBeNull();
    expect(game.hands[0].active).toBe(mate);
    run(game, 60);
    expect(game.ball.holder).toBe(mate);
  });
  it("schießt nach dem Halten umso schärfer, je länger geladen wurde, und zielt auch mit schrägen Tasten ins Tor", () => {
    const speed = (ticks: number) => {
      const game = calm();
      give(game, 200, CY);
      run(game, ticks, FIRE);
      run(game, 1);
      return Math.hypot(game.ball.vx, game.ball.vy);
    };
    expect(speed(TAP + 40)).toBeGreaterThan(speed(TAP + 6) + 1);
    for (const y of [-1, 0, 1]) {
      const game = calm();
      game.keeper(1).y = TOP + 6;
      game.effects.schlaf[0] = 999;
      give(game, 200, CY);
      run(game, TAP + 30, { ...RIGHTWARD, y, fire: true });
      run(game, 60, { ...RIGHTWARD, y });
      expect(game.score, `Richtung ${y}`).toEqual([1, 0]);
    }
  });
  it("lässt den Gerempelten taumeln und den Ball verlieren, wer danebengrätscht, liegt selbst", () => {
    const game = calm();
    const holder = give(game, 200, 60);
    const blue = game.squad(1)[0]!;
    Object.assign(blue, { x: 230, y: 60, a: Math.PI });
    game.hands[1].active = blue;
    run(game, 14, IDLE, FIRE);
    expect(holder.stun).toBeGreaterThan(20);
    expect(game.ball.holder).not.toBe(holder);
    expect(blue.rest).toBe(0);
    const miss = calm();
    Object.assign(miss.ball, { x: 260, y: 60 });
    const red = miss.squad(0)[0]!;
    Object.assign(red, { x: 60, y: 60 });
    miss.hands[0].active = red;
    run(miss, 14, FIRE);
    expect(red.rest).toBeGreaterThan(20);
  });
  it("wechselt die gesteuerte Hummel nicht hin und her, wenn zwei fast gleich weit weg sind", () => {
    const game = calm();
    const [a, b] = game.squad(0) as [(typeof game.bees)[0], (typeof game.bees)[0]];
    let changes = 0;
    let last = game.hands[0].active;
    for (let i = 0; i < 200; i++) {
      Object.assign(a, { x: 100, y: 60 + Math.sin(i) * 6, vx: 0, vy: 0 });
      Object.assign(b, { x: 100, y: 120 - Math.sin(i) * 6, vx: 0, vy: 0 });
      Object.assign(game.ball, { x: 180, y: 90, vx: 0, vy: 0, holder: null });
      run(game, 1);
      if (game.hands[0].active !== last) changes++;
      last = game.hands[0].active;
    }
    expect(changes).toBeLessThanOrEqual(1);
  });
  it("lässt nach einem Tor das andere Team anstoßen, und das Doppeltor zählt zwei", () => {
    const game = calm();
    game.grant("doppel", 0);
    Object.assign(game.ball, { x: RIGHT - 6, y: CY + 20, vx: 5, vy: 0, last: game.squad(0)[0]! });
    run(game, 3);
    expect(game.score).toEqual([2, 0]);
    while (game["cheer"] > 0) run(game, 1);
    expect(game["kicker"]).toBe(1);
    run(game, 60);
    const near = (team: PlayerIndex) => Math.min(...game.squad(team).map((b) => Math.hypot(b.x - CX, b.y - CY)));
    expect(near(1)).toBeLessThan(20);
    expect(near(0)).toBeGreaterThan(35);
  });
  it("gibt jedem Extra seine Wirkung", () => {
    const game = calm();
    const [radius, wide] = [game.radius, game.goalHalf(1)];
    game.grant("riese", 0);
    game.grant("breit", 0);
    expect(game.radius).toBeGreaterThan(radius);
    expect([game.goalHalf(1) > wide, game.goalHalf(0) === wide]).toEqual([true, true]);
    const way = (kind?: "nektar" | "honig") => {
      const g = calm();
      Object.assign(g.squad(1)[1]!, { x: 60, y: TOP + 10 });
      const b = g.squad(0)[0]!;
      Object.assign(b, { x: LEFT + 10, y: CY - 20 });
      Object.assign(g.ball, { x: 250, y: CY - 20, holder: null });
      g.hands[0].active = b;
      if (kind) g.grant(kind, kind === "honig" ? 1 : 0);
      run(g, 25, RIGHTWARD);
      return b.x;
    };
    expect(way("nektar")).toBeGreaterThan(way() + 5);
    expect(way("honig")).toBeLessThan(way() - 5);
    const stun = (kind?: "stachel") => {
      const g = calm();
      const holder = give(g, 200, 60);
      const blue = g.squad(1)[0]!;
      Object.assign(blue, { x: 222, y: 60 });
      g.hands[1].active = blue;
      if (kind) g.grant(kind, 1);
      run(g, 8, IDLE, FIRE);
      return holder.stun;
    };
    expect(stun("stachel")).toBeGreaterThan(stun() * 1.6);
  });
  it("lässt den Frosch einen liegenden oder festgehaltenen Ball holen und wieder ausspucken", () => {
    const game = calm();
    give(game, 100, 60);
    let eaten = false;
    for (let i = 0; i < 500 && !(eaten && !game.frog); i++) {
      run(game, 1);
      eaten ||= (game.frog?.full ?? 0) > 0;
    }
    expect(eaten).toBe(true);
    expect(game.frog).toBeNull();
    expect(Math.hypot(game.ball.vx, game.ball.vy)).toBeGreaterThan(3);
  });
  it("wechselt zur Halbzeit den Platz und endet spätestens nach der Verlängerung", () => {
    const game = new Wuchtbrumme(options());
    const seen = new Set<number>();
    const periods = new Set<number>();
    let n = 0;
    // Ohne Anstoß fällt kein Tor
    for (; n < 60 * 60 * 6 && !game.result; n++) {
      game.squad(0).concat(game.squad(1)).forEach((b) => (b.deaf = 9));
      Object.assign(game.ball, { x: CX, y: CY, vx: 0, vy: 0, holder: null });
      game.frog = null;
      run(game, 1);
      seen.add(game.arena);
      periods.add(game.period);
    }
    expect(game.result?.title).toBe("Unentschieden!");
    expect([seen.size, periods.size]).toEqual([3, 3]);
    expect(n).toBeLessThan(2 * HALF_TIME + GOLDEN_TIME + 60 * 20);
  });
  it("Computer gegen Computer: ausgeglichen, mit Toren, Ball nie lange an einer Stelle, jede Partie endet", () => {
    const goals = [0, 0];
    const kinds = new Set<string>();
    const N = 20;
    for (let seed = 1; seed <= N; seed++) {
      const game = new Wuchtbrumme(options(seed));
      const { grant } = game;
      game.grant = (kind, team, at) => {
        kinds.add(kind);
        grant.call(game, kind, team, at);
      };
      let [x, y, still] = [0, 0, 0];
      const ticks = playOut(game, () => {
        if (!Number.isFinite(game.ball.x + game.ball.y)) expect.fail(`Ball verschwunden, Partie ${seed}`);
        const waits = game.ready > 0 || game["cheer"] > 0 || game["pause"] > 0;
        if (waits || Math.hypot(game.ball.x - x, game.ball.y - y) > 14) [x, y, still] = [game.ball.x, game.ball.y, 0];
        else if (++still > 400) expect.fail(`Ball hängt, Partie ${seed}`);
      });
      expect(game.result, `Partie ${seed}`).not.toBeNull();
      expect(ticks).toBeGreaterThan(60 * 120);
      expect(ticks).toBeLessThan(60 * 300);
      goals[0]! += game.score[0];
      goals[1]! += game.score[1];
    }
    const sum = goals[0]! + goals[1]!;
    expect(kinds.size).toBe(EXTRAS.length);
    expect(sum / N).toBeGreaterThan(3);
    expect(sum / N).toBeLessThan(9);
    expect(Math.abs(goals[0]! - goals[1]!)).toBeLessThan(sum * 0.3);
  });
  it("macht den Computer von Stufe zu Stufe stärker", () => {
    // Rot spielt immer mittelstark, Blau nach Stufe.
    const lead = ([0, 1, 2] as const).map((skill) => {
      let diff = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const o = { ...options(seed), skill: 1 as Skill };
        const game = new Wuchtbrumme(o);
        while (!game.result) {
          o.skill = 1;
          const red = game.bot(0);
          o.skill = skill;
          game.update([red, game.bot(1)]);
        }
        diff += game.score[1] - game.score[0];
      }
      return diff;
    });
    expect(lead[0]).toBeLessThan(lead[1]!);
    expect(lead[1]).toBeLessThan(lead[2]!);
  });
});
