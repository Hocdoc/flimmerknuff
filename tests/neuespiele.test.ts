import { describe, expect, it } from "vitest";
import { IDLE, W, type PlayerInput, type Skill } from "../src/game";
import { roofY, Dachschaden, TOP } from "../src/games/dachschaden";
import { Flatterzank, WATER } from "../src/games/flatterzank";
import { Knoedelkanone } from "../src/games/knoedelkanone";
import { BANK, Kroetenwanderung, PONDS } from "../src/games/kroetenwanderung";
import { LAPS, Rasenrowdys, SAMPLES, smooth, TRACKS } from "../src/games/rasenrowdys";
import { Watschentennis } from "../src/games/watschentennis";
import { Weltraumschrott } from "../src/games/weltraumschrott";
import { seeded } from "../src/lockstep";

const options = (players: 1 | 2 = 2, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });
const FIRE = { ...IDLE, fire: true };
const UP = { ...IDLE, y: -1 };
type Updating = { update(i: readonly [PlayerInput, PlayerInput]): void };
const run = (game: Updating, ticks: number, red: PlayerInput = IDLE, blue: PlayerInput = IDLE) => {
  for (let i = 0; i < ticks; i++) game.update([red, blue]);
};

describe("Rasenrowdys", () => {
  it("hält alle Strecken im Bild und die Bahnen auseinander", () => {
    for (const track of TRACKS) {
      const line = smooth(track.points);
      expect(line).toHaveLength(SAMPLES);
      for (const [i, p] of line.entries()) {
        if (p.x < 14 || p.x > W - 14 || p.y < 14 || p.y > 226) expect.fail(`${track.name}: Punkt ${i} am Rand (${p.x}, ${p.y})`);
        for (let k = i + 30; k < SAMPLES && i + SAMPLES - k > 30; k++) {
          const d = Math.hypot(line[k]!.x - p.x, line[k]!.y - p.y);
          if (d < 34) expect.fail(`${track.name}: Bahnen ${i} und ${k} liegen ${Math.round(d)} auseinander`);
        }
      }
    }
  });
  it("zählt nur ganze Runden, nicht das Pendeln über die Ziellinie", () => {
    const game = new Rasenrowdys(options());
    run(game, 150);
    const m = game.mowers[0];
    const go = (at: number) => {
      const p = game.line[((at % SAMPLES) + SAMPLES) % SAMPLES]!;
      Object.assign(m, { x: p.x, y: p.y, vx: 0, vy: 0 });
      game.update([IDLE, IDLE]);
    };
    for (const at of [-5, 5, -5, 5]) go(at);
    expect(m.lap).toBe(0);
    for (let at = 5; at <= SAMPLES + 5; at += 10) go(at);
    expect(m.lap).toBe(1);
    // Quer über den Rasen zählt nicht als Fortschritt.
    for (const at of [80, 5, 80, 5]) go(at);
    expect(m.lap).toBe(1);
    m.lap = LAPS - 1;
    for (let at = 5; at <= SAMPLES + 5; at += 10) go(at);
    expect(game.score).toEqual([1, 0]);
  });
});

describe("Flatterzank", () => {
  const ready = () => {
    const game = new Flatterzank(options(1));
    game["queue"] = [];
    game.hens[0]!.safe = 0;
    return game;
  };
  const crow = (game: Flatterzank, x: number, y: number) => {
    game.crows.push({ ...game.hens[0]!, x, y, vx: 0, vy: 0, safe: 0, kind: 0, goal: 0, think: 999 });
  };
  it("lässt den Höheren gewinnen, aus der Krähe wird ein Ei", () => {
    const game = ready();
    Object.assign(game.hens[0]!, { x: 100, y: 100, vy: 0 });
    crow(game, 104, 108);
    game.update([IDLE, IDLE]);
    expect([game.crows.length, game.eggs.length, game.score[0], game.lives[0]]).toEqual([0, 1, 250, 3]);
    Object.assign(game.hens[0]!, { x: 100, y: 110, vy: 0 });
    game.eggs = [];
    crow(game, 104, 100);
    game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
  });
  it("brütet liegengelassene Eier zu flinkeren Krähen aus", () => {
    const game = ready();
    game.eggs.push({ x: 60, y: 130, vx: 0, vy: 0, kind: 0, age: 0 });
    for (let i = 0; i < 620 && !game.crows.length; i++) {
      Object.assign(game.hens[0]!, { x: 250, y: 60, vy: 0 });
      game.update([IDLE, IDLE]);
    }
    expect(game.eggs).toHaveLength(0);
    expect(game.crows[0]!.kind).toBe(1);
  });
  it("kostet im Teich ein Leben, danach geht es am Start weiter", () => {
    const game = ready();
    crow(game, 160, 30);
    Object.assign(game.hens[0]!, { x: 5, y: WATER - 1, vy: 2 });
    game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
    run(game, 95);
    expect(game.hens[0]!.out).toBe(0);
  });
});

describe("Krötenwanderung", () => {
  it("trägt Kröten auf dem Holz, ertränkt sie daneben", () => {
    const game = new Kroetenwanderung(options(1));
    const f = game.toads[0]!;
    f.row = 3;
    f.x = Array.from({ length: 200 }, (_, i) => i + 40).find((x) => game["rideAt"](x - 20, 3) && game["rideAt"](x + 20, 3))!;
    const x = f.x;
    run(game, 10);
    expect(f.x).toBeCloseTo(x + 8.5, 5);
    expect(game.lives[0]).toBe(3);
    f.x = Array.from({ length: 200 }, (_, i) => i + 40).find((n) => !game["rideAt"](n - 10, 3) && !game["rideAt"](n + 10, 3))!;
    game.update([IDLE, IDLE]);
    expect(game.lives[0]).toBe(2);
  });
  it("lässt nur in freie Teiche springen, fünf füllen den Frühling", () => {
    const game = new Kroetenwanderung(options(1));
    for (const [k, pond] of PONDS.entries()) {
      const f = game.toads[0]!;
      Object.assign(f, { row: 1, x: pond + 30, rest: 0, hop: 0, face: 0 });
      game["jump"](f, 1);
      expect(f.hop).toBe(0);
      f.x = pond;
      game["jump"](f, 1);
      expect(f.hop).toBeGreaterThan(0);
      Object.assign(f, { hop: 1 });
      game.update([IDLE, IDLE]);
      expect(game.ponds[k]).toBe(0);
    }
    run(game, 90);
    expect(game.level).toBe(2);
    expect(game.ponds.every((p) => p === null)).toBe(true);
  });
  it("macht beim Weitsprung zwei Felder und lässt den Verkehr beim Levelwechsel nicht springen", () => {
    const game = new Kroetenwanderung(options(1));
    const f = game.toads[0]!;
    Object.assign(f, { row: BANK + 2, rest: 0, fired: false, safe: 99 });
    run(game, 9, FIRE);
    run(game, 3);
    expect(f.row).toBe(BANK);
    const before = [...game["offsets"]];
    game.level = 2;
    game.update([IDLE, IDLE]);
    game["offsets"].forEach((o, i) => expect(Math.abs(o - before[i]!)).toBeLessThan(3));
  });
});

describe("Dachschaden", () => {
  it("verbindet alle Dächer mit Leitern, die auf beiden Dächern stehen", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const game = new Dachschaden(options(1, seed));
      for (let floor = 0; floor < TOP; floor++) {
        const ladders = game.ladders.filter((l) => l.floor === floor);
        expect(ladders.length).toBeGreaterThan(0);
        for (const l of ladders) {
          if (l.x < 34 || l.x > W - 34) expect.fail(`Leiter bei ${l.x}`);
          expect(roofY(floor, l.x)).toBeGreaterThan(roofY(floor + 1, l.x) + 20);
        }
      }
      expect(Math.abs(game.holeX - game.ladders.at(-1)!.x)).toBeGreaterThan(20);
    }
  });
  it("gibt Punkte für übersprungene Tonnen, Treffer kosten ein Leben", () => {
    const game = new Dachschaden(options(1));
    game["throwIn"] = 9999;
    game.broom = null;
    const c = game.climbers[0]!;
    Object.assign(c, { safe: 0, fired: false, x: 100 });
    const barrel = () => ({ x: 121, floor: 0, h: 0, vh: 0, ladder: null, speed: 1.2, spin: 0 });
    game.barrels = [barrel()];
    run(game, 40, FIRE);
    expect([game.score[0], game.lives[0]]).toEqual([100, 3]);
    game.barrels = [barrel()];
    run(game, 40);
    expect(game.lives[0]).toBe(2);
  });
  it("fegt mit dem Besen Tonnen weg und flickt das Loch", () => {
    const game = new Dachschaden(options(1));
    game["throwIn"] = 9999;
    const c = game.climbers[0]!;
    Object.assign(c, { safe: 0, broom: 100, x: 100 });
    game.barrels = [{ x: 110, floor: 0, h: 0, vh: 0, ladder: null, speed: 1, spin: 0 }];
    game.update([IDLE, IDLE]);
    expect([game.barrels.length, game.score[0], game.lives[0]]).toEqual([0, 300, 3]);
    Object.assign(c, { floor: TOP, x: game.holeX });
    game.update([IDLE, IDLE]);
    expect(game.score[0]).toBeGreaterThan(2000);
    run(game, 110);
    expect(game.level).toBe(2);
  });
  it("klettert Leitern hoch", () => {
    const game = new Dachschaden(options(1));
    game["throwIn"] = 9999;
    game.climbers[0]!.x = game.ladders[0]!.x;
    run(game, 60, UP);
    expect(game.climbers[0]!.floor).toBe(1);
  });
});

describe("Knödelkanone", () => {
  it("wechselt nach jedem Schuss ab und reißt Löcher in den Boden", () => {
    const game = new Knoedelkanone(options());
    const before = [...game.ground];
    const first = game.turn;
    for (let i = 0; i < 3000 && game.turn === first; i++) game.update([game.bot(0), game.bot(1)]);
    expect(game.turn).toBe(1 - first);
    for (let i = 0; i < 3000 && game.ground.every((y, x) => y === before[x]); i++) game.update([game.bot(0), game.bot(1)]);
    expect(game.ground.some((y, x) => y > before[x]!)).toBe(true);
  });
  it("schießt von allein, wenn jemand nur zuschaut", () => {
    const game = new Knoedelkanone(options());
    const first = game.turn;
    for (let i = 0; i < 60 * 45 && game.turn === first; i++) game.update([IDLE, IDLE]);
    expect(game.turn).toBe(1 - first);
  });
});

describe("Watschentennis", () => {
  it("gibt den Punkt dem Gegner, wenn das Ei vorbeifliegt", () => {
    const game = new Watschentennis(options());
    run(game, 70);
    game.eggs = [{ x: 20, y: 200, vx: -3, vy: 0, owner: 1, pepper: 0, hits: 0 }];
    game.pans[0].y = 40;
    run(game, 40);
    expect(game.score).toEqual([0, 1]);
  });
  it("schlägt mit einer Watsche schneller zurück", () => {
    const back = (slap: boolean) => {
      const game = new Watschentennis(options());
      run(game, 70);
      game.eggs = [{ x: 60, y: game.pans[0].y, vx: -2, vy: 0, owner: 1, pepper: 0, hits: 0 }];
      for (let i = 0; i < 60 && game.eggs[0]!.vx < 0; i++) game.update([slap && game.eggs[0]!.x < 44 ? FIRE : IDLE, IDLE]);
      return game.eggs[0]!.vx;
    };
    expect(back(false)).toBeGreaterThan(1.5);
    expect(back(true)).toBeGreaterThan(back(false) * 1.2);
  });
});

describe("Weltraumschrott", () => {
  it("zerlegt großen Schrott, bis das All leer ist, und füllt es dann neu", () => {
    const game = new Weltraumschrott(options(2));
    const level = game["level"];
    for (let i = 0; i < 60 * 240 && game["level"] === level && !game.result; i++) game.update([game.bot(0), game.bot(1)]);
    expect(game["level"]).toBe(level + 1);
    expect(game.score[0] + game.score[1]).toBeGreaterThan(0);
  });
  it("hört erst auf, wenn beide keine Leben mehr haben", () => {
    const game = new Weltraumschrott(options(2));
    game.lives[0] = 0;
    run(game, 5);
    expect(game.result).toBeNull();
    game.lives[1] = 0;
    run(game, 5);
    expect(game.result).not.toBeNull();
  });
});
