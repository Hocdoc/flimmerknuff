import { describe, expect, it } from "vitest";
import { H, IDLE, W, type Game, type Skill } from "../src/game";
import { Finale, FINALE, SKIP_AFTER } from "../src/finale";
import { GAMES, type GameId } from "../src/games";
import { EXTRAS as TANK_EXTRAS, Kettenknall, MAPS, MATCH, MAX_SHELLS, STAGES } from "../src/games/kettenknall";
import { COLS, Maehdrama, makeGarden, ROWS } from "../src/games/maehdrama";
import { BOTTOM, Mondmoebel } from "../src/games/mondmoebel";
import { MAX_SHOTS, Mottenkugel } from "../src/games/mottenkugel";
import { LIVES, Nummernnatter } from "../src/games/nummernnatter";
import { EXTRAS, GOAL, MAX_BULLETS, Querschlaeger, SCENES } from "../src/games/querschlaeger";
import { GOAL as DRY, Rutschruepel } from "../src/games/rutschruepel";

function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const options = (players: 1 | 2, seed = 1, skill: Skill = 1) => ({ players, skill, sound: () => {}, random: seeded(seed) });

/** Lässt Computerspieler spielen, bis das Spiel endet. Liefert die Zahl der Schritte. */
function playOut(game: Game, maxTicks: number, check?: () => void): number {
  for (let t = 0; t < maxTicks; t++) {
    if (game.result) return t;
    game.update([game.bot(0), game.bot(1)]);
    check?.();
  }
  return maxTicks;
}

describe("Schlussszene", () => {
  const over = () => {
    const seen: number[] = [];
    const sounds: string[] = [];
    const game = { ending: (_: unknown, t: number) => seen.push(t) } as unknown as Game;
    return { game, seen, sounds, sound: (s: string) => void sounds.push(s) };
  };
  it("läuft sieben Sekunden; gehaltenes Feuer kürzt sie nicht ab, ein neuer Druck schon", () => {
    for (const [press, min, max] of [[() => false, FINALE, FINALE], [() => true, FINALE, FINALE], [(t: number) => t % 20 < 5, SKIP_AFTER, SKIP_AFTER + 21]] as const) {
      const { game, sound } = over();
      const finale = new Finale(game, true, sound);
      let t = 1;
      while (!finale.update(press(t))) t++;
      expect(t).toBeGreaterThanOrEqual(min);
      expect(t).toBeLessThanOrEqual(max);
    }
  });
  it("spielt Fanfare und Feuerwerk nur bei Sieg oder Rekord", () => {
    for (const happy of [true, false]) {
      const { game, sounds, sound } = over();
      const finale = new Finale(game, happy, sound);
      while (!finale.update(false));
      expect(sounds[0]).toBe(happy ? "triumph" : "defeat");
      expect(sounds.includes("firework")).toBe(happy);
    }
  });
});

describe("Computerspieler gegen Computerspieler", () => {
  it("Querschläger endet mit genau einem Sieger bei 10 Treffern", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Querschlaeger(options(2, seed));
      const ticks = playOut(game, 60 * 60 * 10);
      expect(game.result, `Runde ${seed} nach ${ticks} Schritten, ${game.score}`).not.toBeNull();
      expect(Math.max(...game.score)).toBe(GOAL);
      expect(Math.min(...game.score)).toBeLessThan(GOAL);
    }
  });
  it("Kettenknall endet nach Ablauf der Zeit, und es fallen Treffer", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Kettenknall(options(2, seed));
      expect(playOut(game, MATCH * 3)).toBeGreaterThanOrEqual(MATCH);
      expect(game.result).not.toBeNull();
      expect(game.score[0] + game.score[1]).toBeGreaterThan(0);
    }
  });

  it("Mottenkugel und Mähdrama enden irgendwann und die Punkte stimmen mit dem Ergebnis überein", () => {
    for (const id of ["mottenkugel", "maehdrama"] as GameId[])
      for (const players of [1, 2] as const) {
        const game = GAMES.find((g) => g.id === id)!.create(options(players, 5));
        playOut(game, 60 * 60 * 40);
        expect(game.result, id).not.toBeNull();
        expect(game.result!.record).toBeGreaterThan(0);
      }
  });
});

describe("Mottenkugel", () => {
  it("ist verloren, wenn die Motten unten ankommen, auch mit vollen Leben", () => {
    const game = new Mottenkugel({ ...options(1), random: () => 0.999 }); // kein Staub
    playIdle(game, 60 * 900);
    expect(game.result?.title).toBe("Die Motten sind da!");
    expect(game.lives[0]).toBe(3);
  });
  it("lässt bei gedrücktem Feuer drei Kugeln je Person zugleich fliegen, nie mehr", () => {
    const thrown: number[] = [];
    let t = 0;
    const game = new Mottenkugel({ ...options(2), sound: (name) => void (name === "throw" && thrown.push(t)) });
    const fire = { ...IDLE, fire: true };
    const most = [0, 0];
    for (; t < 600; t++) {
      game.update([fire, fire]);
      for (const i of [0, 1]) most[i] = Math.max(most[i]!, game.shots.filter((s) => s.owner === i).length);
    }
    expect(most).toEqual([MAX_SHOTS, MAX_SHOTS]);
    expect(thrown.filter((x) => x < 30)).toHaveLength(2 * MAX_SHOTS);
  });
});

describe("Schwierigkeit", () => {
  it("macht den Computer in Querschläger von Stufe zu Stufe stärker", () => {
    const wins = ([0, 1, 2] as const).map((skill) => {
      let n = 0;
      for (let seed = 1; seed <= 14; seed++) {
        const game = new Querschlaeger(options(1, seed, skill));
        for (let t = 0; t < 60 * 60 * 10 && !game.result; t++) game.update([simple(game, t), game.bot(1)]);
        if (game.score[0] === GOAL) n++;
      }
      return n;
    });
    expect(wins[0]).toBeGreaterThan(wins[1]!);
    expect(wins[1]).toBeGreaterThan(wins[2]!);
  });
  describe("macht Partien von Stufe zu Stufe kürzer", () => {
    // Mottenkugel ohne Gegenwehr: der Computerspieler hält dort zu lange durch.
    const runs = {
      mottenkugel: (seed: number, skill: Skill) => {
        const game = new Mottenkugel(options(1, seed, skill));
        let t = 0;
        for (; t < 60 * 900 && !game.result; t++) game.update([IDLE, IDLE]);
        return t;
      },
      maehdrama: (seed: number, skill: Skill) => playOut(new Maehdrama(options(1, seed, skill)), 60 * 60 * 12),
    };
    for (const [id, run] of Object.entries(runs))
      it(id, () => {
        const ticks = ([0, 1, 2] as const).map((skill) => {
          let sum = 0;
          for (let seed = 1; seed <= 8; seed++) sum += run(seed, skill);
          return sum;
        });
        expect(ticks[0]).toBeGreaterThan(ticks[1]!);
        expect(ticks[1]).toBeGreaterThan(ticks[2]!);
      });
  });
  it("lässt den Computerspieler in Mottenkugel und Mähdrama mindestens die zweite Runde erreichen", () => {
    const best = { mottenkugel: 0, maehdrama: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      const motten = new Mottenkugel(options(1, seed));
      playOut(motten, 60 * 60 * 10);
      best.mottenkugel = Math.max(best.mottenkugel, motten.level);
      const garten = new Maehdrama(options(1, seed));
      playOut(garten, 60 * 60 * 10);
      best.maehdrama = Math.max(best.maehdrama, garten.level);
    }
    expect(best.mottenkugel).toBeGreaterThan(1);
    expect(best.maehdrama).toBeGreaterThan(1);
  });
});

describe("Querschläger", () => {
  it("lässt Kugeln abprallen und nie aus dem Bild oder in Hindernisse geraten", () => {
    const game = new Querschlaeger(options(2, 3));
    let bounced = 0;
    playOut(game, 60 * 120, () => {
      for (const b of game.bullets) {
        bounced = Math.max(bounced, b.bounces);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(W);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeLessThanOrEqual(H);
      }
      expect(game.bullets.length).toBeLessThanOrEqual(2 * (3 + MAX_BULLETS)); // Colt und Fächer: eine, dann drei
    });
    expect(bounced).toBeGreaterThan(1);
  });
  it("ist gegen den Computer für einfache Spielweise zu schaffen", () => {
    // Läuft auf die Höhe des Gegners, schießt nur geradeaus, weicht nie aus.
    let wins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = new Querschlaeger(options(1, seed));
      for (let t = 0; t < 60 * 60 * 10 && !game.result; t++) game.update([simple(game, t), game.bot(1)]);
      if (game.score[0] === GOAL) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(12);
    expect(wins).toBeLessThanOrEqual(34);
  });
  it("schießt erst beim Loslassen", () => {
    const game = new Querschlaeger(options(2));
    const fire = { ...IDLE, fire: true };
    for (let i = 0; i < 5; i++) game.update([fire, IDLE]);
    expect(game.bullets).toHaveLength(0);
    game.update([IDLE, IDLE]);
    expect(game.bullets).toHaveLength(1);
  });
  /** Setzt das Spiel in die Szene mit so einem Hindernis. */
  const sceneWith = (kind: string) => {
    const game = new Querschlaeger(options(2));
    for (let n = 0; n < SCENES.length && !game.obstacles.some((o) => o.kind === kind); n++) game["nextScene"]();
    return game;
  };
  it("lässt über die Mitte laufen und in beide Richtungen schießen", () => {
    const game = new Querschlaeger(options(2));
    for (let i = 0; i < 160; i++) game.update([{ ...IDLE, x: 1 }, IDLE]);
    expect(game.men[0].x).toBeGreaterThan(W / 2 + 30);
    game.men[1].y = 200;
    for (const x of [-1, 1]) {
      game.bullets = [];
      for (let i = 0; i < 25; i++) game.update([{ ...IDLE, x, fire: true }, IDLE]);
      game.update([IDLE, IDLE]);
      expect(Math.sign(game.bullets[0]!.vx)).toBe(x);
    }
  });
  it("hat Levels ohne überlappende Hindernisse und mit freien Startplätzen", () => {
    for (const { name, build } of SCENES) {
      const all = build();
      all.forEach((a, i) => {
        expect(a.x, name).toBeGreaterThanOrEqual(70);
        expect(a.x + a.w, name).toBeLessThanOrEqual(W - 70);
        for (const b of all.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${name}: ${a.kind}, ${b.kind}`).toBe(false);
      });
    }
  });
  it("lässt niemanden in Hindernisse laufen", () => {
    for (let seed = 1; seed <= 4; seed++) {
      const game = new Querschlaeger(options(2, seed));
      playOut(game, 60 * 240, () => {
        if (game["freeze"] === 0) for (const m of game.men) expect(game["blocked"](m.x, m.y), `${game.hud.middle} ${m.x} ${m.y}`).toBe(false);
      });
    }
  });
  it("lässt Zugteile nur ganz außerhalb des Bildes auftauchen", () => {
    const game = sceneWith("lok");
    const train = game.obstacles.filter((o) => o.kind === "lok" || o.kind === "waggon");
    let wraps = 0;
    for (let i = 0; i < 1500; i++) {
      const before = train.map((o) => o.y);
      game.update([IDLE, IDLE]);
      train.forEach((o, n) => {
        if (o.y >= before[n]!) return;
        wraps++;
        expect(before[n]).toBeGreaterThanOrEqual(H - 1);
        expect(o.y + o.h).toBeLessThan(0);
      });
    }
    expect(wraps).toBeGreaterThan(8);
  });
  it("gibt dem anderen den Punkt, wenn der Zug jemanden überfährt; ein Stern rettet", () => {
    for (const star of [false, true]) {
      const game = sceneWith("lok");
      Object.assign(game.men[0], { x: W / 2, star });
      for (let i = 0; i < 300; i++) game.update([IDLE, IDLE]);
      expect(game.score).toEqual([0, star ? 0 : 1]);
    }
  });
  it("sprengt mit dem Pulverfass, wer daneben steht; trifft es beide, zählt es nicht", () => {
    for (const both of [false, true]) {
      const game = sceneWith("pulver");
      const keg = game.obstacles.find((o) => o.kind === "pulver")!;
      Object.assign(game.men[0], { x: keg.x - 15, y: keg.y });
      if (both) Object.assign(game.men[1], { x: keg.x + 30, y: keg.y });
      game["explode"](keg);
      expect(game.obstacles).not.toContain(keg);
      expect(game.men.map((m) => m.down)).toEqual([1, both ? 1 : 0]);
      expect(game.score).toEqual([0, both ? 0 : 1]);
    }
  });
  it("schießt auch senkrecht: Tasten zweimal, Stick steil gehalten", () => {
    for (const y of [-1, 1]) {
      const keys = new Querschlaeger(options(2));
      for (const press of [0, y, 0, y, 0]) for (let i = 0; i < 3; i++) keys.update([{ ...IDLE, y: press, fire: true }, IDLE]);
      keys.update([IDLE, IDLE]);
      const stick = new Querschlaeger(options(2));
      for (let i = 0; i < 5; i++) stick.update([{ x: 0.2, y: y * 0.9, fire: true, analog: true }, IDLE]);
      stick.update([IDLE, IDLE]);
      for (const { bullets } of [keys, stick]) expect(bullets[0]).toMatchObject({ vx: 0, vy: y * 2.6 });
    }
  });
  it("zeigt alle Levels, bevor sich eines wiederholt", () => {
    const game = new Querschlaeger(options(2));
    const names = new Set([game.hud.middle]);
    for (let i = 1; i < SCENES.length; i++) {
      game["nextScene"]();
      names.add(game.hud.middle);
    }
    expect(names.size).toBe(SCENES.length);
  });
  it("sprengt mit Dynamit beim ersten Aufprall, der Colt erlaubt zwei Schüsse, die Uhr bremst", () => {
    const game = new Querschlaeger(options(2));
    const [red, blue] = game.men;
    const shoot = () => {
      for (let i = 0; i < 30; i++) game.update([{ ...IDLE, fire: true }, IDLE]);
      game.update([IDLE, IDLE]);
    };
    game.obstacles = [];
    red.twin = true;
    red.y = 40;
    blue.y = 200;
    shoot();
    shoot();
    expect(game.bullets).toHaveLength(2);
    game.bullets = [];
    red.bomb = true;
    game.obstacles = [{ kind: "mauer", x: 240, y: 20, w: 10, h: 60, vy: 0 }];
    Object.assign(blue, { x: 270, y: 40 });
    shoot();
    for (let i = 0; i < 90; i++) game.update([IDLE, IDLE]);
    expect(game.score).toEqual([1, 0]);
    const slow = new Querschlaeger(options(2));
    slow.men[0].slow = 100;
    for (let i = 0; i < 20; i++) slow.update([{ ...IDLE, x: 1 }, { ...IDLE, x: -1 }]);
    expect(slow.men[0].x - 50).toBeCloseTo((W - 50 - slow.men[1].x) / 2);
  });
  it("fängt Kugeln im Heu, schickt sie durch Stollen, Geisterkugeln durch alles", () => {
    const wall = { kind: "mauer" as const, x: 100, y: 110, w: 20, h: 20, vy: 0 };
    const bullet = { x: 90, y: 120, vx: 2.6, vy: 0, owner: 0 as const, bounces: 0, max: 4, bomb: false, ghost: false, big: false };
    const fly = (obstacles: Querschlaeger["obstacles"], extra = {}) => {
      const game = new Querschlaeger(options(2));
      Object.assign(game, { obstacles });
      game.men[1].y = 40;
      game.bullets = [{ ...bullet, ...extra }];
      for (let i = 0; i < 20; i++) game.update([IDLE, IDLE]);
      return game.bullets[0];
    };
    expect(fly([wall])!.vx).toBeLessThan(0);
    expect(fly([{ ...wall, kind: "heu" }])).toBeUndefined();
    expect(fly([wall], { ghost: true })!.x).toBeCloseTo(90 + 52);
    const through = fly([{ ...wall, kind: "stollen" }, { ...wall, kind: "stollen", x: 200, y: 180 }])!;
    expect(through.x).toBeGreaterThan(220);
    expect(through.y).toBe(190);
  });
  it("trifft mit dicken Kugeln leichter, Geschrumpfte schwerer, der Wirbel tauscht die Plätze", () => {
    const game = new Querschlaeger(options(2));
    const [red, blue] = game.men;
    const near = (big: boolean) => game["touches"]({ x: blue.x, y: blue.y + 12, vx: 0, vy: 0, owner: 0, bounces: 0, max: 4, bomb: false, ghost: false, big }, blue);
    expect([near(false), near(true)]).toEqual([false, true]);
    blue.small = true;
    expect(near(true)).toBe(false);
    game.obstacles = [];
    Object.assign(red, { x: 160, y: 60 });
    game.crate = { x: 160, y: 60, extra: "wirbel", life: 100 };
    game.update([IDLE, IDLE]);
    expect([red.x, red.y, blue.x, blue.y]).toEqual([W - 50, H / 2, 160, 60]);
  });
  it("verteilt alle Extras", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Querschlaeger(options(2, seed));
      playOut(game, 60 * 120, () => game.crate && seen.add(game.crate.extra));
    }
    expect([...seen].sort()).toEqual([...EXTRAS].sort());
  });
});

describe("Nummernnatter", () => {
  const run = (game: Game, input = IDLE, max = 2000) => {
    for (let t = 0; t < max && !game.result; t++) game.update([input, IDLE]);
  };
  it("zählt 1 bis 9 der Reihe nach und wächst um die gefressene Nummer", () => {
    const game = new Nummernnatter(options(1, 4));
    let expected = 1;
    let eaten = 0;
    for (let t = 0; t < 60 * 240 && !game.result && eaten < 12; t++) {
      const before = game.score[0];
      game.update([game.bot(0), IDLE]);
      if (game.score[0] === before) continue;
      expect(game.score[0] - before).toBe(expected);
      expected = (expected % 9) + 1;
      eaten++;
    }
    expect(eaten).toBe(12);
    const [snake] = game.snakes;
    expect(snake!.body.length + snake!.grow).toBe(4 + game.score[0]);
  });
  it("endet an der Wand, nur auf Leicht geht es am anderen Rand weiter", () => {
    const normal = new Nummernnatter(options(1));
    run(normal);
    expect(normal.result?.title).toBe("Verknotet!");
    const easy = new Nummernnatter(options(1, 1, 0));
    run(easy);
    expect(easy.result).toBeNull();
  });
  it("lässt die Natter nicht auf der Stelle umkehren", () => {
    const game = new Nummernnatter(options(1, 1, 0));
    run(game, { ...IDLE, x: -1 }, 60);
    expect(game.result).toBeNull();
    expect(game.snakes[0]!.dir).toEqual([1, 0]);
  });
  it.each([1, 2])("endet zu zweit, wenn jemand alle Leben verloren hat, und zählt Punkte, Partie %i", (seed) => {
    const game = new Nummernnatter(options(2, seed, 2));
    playOut(game, 60 * 60 * 15);
    expect(Math.min(...game.lives), `${game.lives}`).toBe(0);
    expect(Math.max(...game.lives)).toBeGreaterThan(0);
    expect(Math.min(...game.score)).toBeGreaterThan(0);
    expect(game.result?.title).toBe(game.lives[0] > 0 ? "Rot gewinnt!" : "Blau gewinnt!");
    expect(game.result?.text).toBe(`${LIVES - game.lives[1]} zu ${LIVES - game.lives[0]} Runden, ${game.score[0]} zu ${game.score[1]} Punkte`);
    expect(game.result?.record).toBeNull();
  });
});

describe("Kettenknall", () => {
  it("lässt je Panzer zwei Granaten zugleich fliegen, nie mehr", () => {
    const game = new Kettenknall(options(2));
    const most = [0, 0];
    for (let t = 0; t < 1200; t++) {
      game.update([{ ...IDLE, fire: true }, { ...IDLE, fire: true }]);
      for (const i of [0, 1]) most[i] = Math.max(most[i]!, game.shells.filter((s) => s.owner === i).length);
    }
    expect(most).toEqual([MAX_SHELLS, MAX_SHELLS]);
  });
  it("hält Panzer und Granaten aus den Mauern heraus", () => {
    const game = new Kettenknall(options(2, 9));
    playOut(game, 60 * 180, () => {
      for (const p of [...game.tanks, ...game.shells]) expect(game.wall(p.x, p.y)).toBe(false);
    });
  });
});

describe("Kettenknall mit Extras", () => {
  const FIRE = { ...IDLE, fire: true };
  const load = (map: number) => {
    const game = new Kettenknall(options(2));
    game["map"] = -1;
    game["enter"](map);
    return game;
  };
  it("hat punktsymmetrische Karten, auf denen sich beide erreichen, ohne Ziegel zu zerschießen", () => {
    MAPS.forEach(({ name, rows }, map) => {
      expect(rows.map((r) => r.length), name).toEqual(Array(12).fill(16));
      expect([...rows].reverse().map((r) => [...r].reverse().join("")), name).toEqual(rows);
      const game = load(map);
      const [red, blue] = game.tanks;
      expect(game["blocked"](red.x, red.y), name).toBe(false);
      expect(game["reachable"](red).has(Math.floor(blue.y / 20) * 16 + Math.floor(blue.x / 20)), name).toBe(true);
    });
  });
  it("wechselt je Partie zweimal den Schauplatz und behält die Punkte", () => {
    const game = new Kettenknall(options(2, 5));
    game.score[0] = 3;
    const names = [game.hud.middle];
    for (let t = 0; t < MATCH && !game.result; t++) {
      game.update([IDLE, IDLE]);
      if (game.hud.middle !== names.at(-1)) names.push(game.hud.middle);
    }
    expect(names).toHaveLength(STAGES);
    expect(game.score).toEqual([3, 0]);
  });
  it("zerschießt Ziegel, Wasser hält nur Panzer auf", () => {
    const river = load(MAPS.findIndex((m) => m.rows.join("").includes("~")));
    Object.assign(river.tanks[0], { x: 125, y: 90, cooldown: 0 });
    river.update([FIRE, IDLE]);
    for (let i = 0; i < 25; i++) river.update([IDLE, IDLE]);
    expect(river.shells[0]!.x).toBeGreaterThan(180);
    expect(river["blocked"](150, 90)).toBe(true);
    const brick = load(3);
    brick.grid[6]![4] = "x";
    brick.grid[6]![3] = ".";
    Object.assign(brick.tanks[0], { x: 50, y: 130, cooldown: 0 });
    brick.update([FIRE, IDLE]);
    for (let i = 0; i < 20; i++) brick.update([IDLE, IDLE]);
    expect(brick.grid[6]![4]).toBe(".");
    expect(brick.shells).toHaveLength(0);
  });
  it("wendet jedes Extra an", () => {
    for (const extra of TANK_EXTRAS) {
      const game = load(0);
      const [red, blue] = game.tanks;
      game.take(extra, 0, { x: 60, y: 60 });
      if (extra === "schild") {
        game["explode"](0, { vx: 0, vy: 0 });
        expect(game.score).toEqual([0, 0]);
        game["explode"](0, { vx: 0, vy: 0 });
        expect(game.score).toEqual([0, 1]);
      } else if (extra === "mine") {
        Object.assign(red, { x: 60, y: 60 });
        game.update([IDLE, IDLE]);
        expect(game.score).toEqual([0, 0]);
        Object.assign(red, { x: 42, y: 120 });
        Object.assign(blue, { x: 60, y: 60 });
        game.update([IDLE, IDLE]);
        expect(game.score).toEqual([1, 0]);
      } else if (extra === "turbo" || extra === "frost") {
        const from = [red.x, blue.x];
        for (let i = 0; i < 10; i++) game.update([{ ...IDLE, y: -1 }, { ...IDLE, y: -1 }]);
        expect(red.x - from[0]!).toBeCloseTo(extra === "turbo" ? 18 : 10.5);
        expect(from[1]! - blue.x).toBeCloseTo(extra === "turbo" ? 10.5 : 0);
      } else {
        for (let i = 0; i < 40; i++) game.update([IDLE, IDLE]);
        game.update([FIRE, IDLE]);
        expect(game.shells).toHaveLength(extra === "faecher" ? 3 : 1);
        if (extra === "gummi") expect(game.shells[0]!.max).toBeGreaterThan(3);
        if (extra === "rakete") expect(game.shells[0]!.life).toBeLessThan(Infinity);
      }
    }
  });
  it("stellt Kisten paarweise gespiegelt auf und lässt alle Extras vorkommen", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const game = new Kettenknall(options(2, seed));
      let before = 0;
      playOut(game, MATCH * 3, () => {
        const [a, b] = game.crates;
        if (a && b && before === 0) {
          seen.add(a.extra);
          if (a.extra !== b.extra || a.x + b.x !== W || a.y + b.y !== H) expect.fail(JSON.stringify(game.crates));
        }
        before = game.crates.length;
      });
    }
    expect([...seen].sort()).toEqual([...TANK_EXTRAS].sort());
  });
});

describe("Mähdrama", () => {
  it("baut nur vollständig erreichbare, symmetrische Gärten ohne Sackgassen", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const wall = makeGarden(seeded(seed));
      const cells: [number, number][] = [];
      wall.forEach((r, y) => r.forEach((w, x) => !w && cells.push([x, y])));
      const seen = new Set(["1,1"]);
      const queue: [number, number][] = [[1, 1]];
      for (const [x, y] of queue) {
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [(x + dx! + COLS) % COLS, y + dy!] as [number, number]).filter(([a, b]) => wall[b]![a] === false);
        expect(next.length, `Sackgasse ${x},${y} bei ${seed}`).toBeGreaterThan(1);
        for (const n of next) if (!seen.has(`${n}`)) {
          seen.add(`${n}`);
          queue.push(n);
        }
      }
      expect(seen.size).toBe(cells.length);
      for (const [x, y] of cells) expect(wall[y]![COLS - 1 - x]).toBe(false);
      expect(wall.length).toBe(ROWS);
    }
  });
  it("macht Maulwürfe durch eine Gießkanne fangbar", () => {
    const game = new Maehdrama(options(1));
    const [mower] = game.mowers;
    const [mole] = game.moles;
    Object.assign(mole!, { state: "walk", x: 1, y: 1, timer: 9999 });
    Object.assign(mower!, { x: 1, y: 1, safe: 0 });
    game.grass[1]![1] = false;
    game.update([IDLE, IDLE]);
    expect(game.score[0]).toBe(250);
    expect(game.lives[0]).toBe(3);
    expect(mole!.state).toBe("home");
  });
  it("startet einen neuen Garten, sobald alles gemäht ist", () => {
    const game = new Maehdrama(options(1));
    for (const row of game.grass) row.fill(false);
    game.update([IDLE, IDLE]);
    expect(game.level).toBe(2);
    expect(game.grass.flat()).toContain(true);
  });
});

function simple(game: Querschlaeger, t: number) {
  const [me, foe] = game.men;
  const dy = foe.y - me.y;
  // Feuer 12 Schritte halten, dann loslassen; dazwischen hinterherlaufen.
  const phase = t % 50;
  if (phase < 12 && (me.aiming || Math.abs(dy) < 12)) return { ...IDLE, fire: true };
  return { ...IDLE, y: Math.abs(dy) < 5 ? 0 : Math.sign(dy) };
}

function playIdle(game: Game, ticks: number): void {
  for (let i = 0; i < ticks && !game.result; i++) game.update([IDLE, IDLE]);
}

describe("Rutschrüpel", () => {
  const wait = (game: Game, ticks: number, input = IDLE) => {
    for (let t = 0; t < ticks; t++) game.update([input, IDLE]);
  };
  /** Einfache Spielweise: läuft auf den Gegner zu, nimmt in der Nähe Anlauf, achtet nicht auf den Rand. */
  const rowdy = (game: Rutschruepel, t: number) => {
    const [me, foe] = game.penguins;
    const d = Math.hypot(foe.x - me.x, foe.y - me.y);
    return { x: (foe.x - me.x) / d, y: (foe.y - me.y) / d, fire: d < 90 && t % 60 < 30, analog: true };
  };

  it("endet mit genau einem Sieger bei 5 Runden", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Rutschruepel(options(2, seed));
      playOut(game, 60 * 60 * 10);
      expect(game.result, `Partie ${seed}, ${game.score}`).not.toBeNull();
      expect(Math.max(...game.score)).toBe(DRY);
      expect(Math.min(...game.score)).toBeLessThan(DRY);
    }
  });
  it("beginnt mit einer symmetrischen Scholle, die ganz schmilzt, und kürt fast immer einen Rundensieger", () => {
    let points = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = new Rutschruepel(options(2, seed));
      for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) expect(game.iceLeft(x, y) > 0).toBe(game.iceLeft(W - x, H - y) > 0);
      // Zwei Schlafmützen: Das Eis entscheidet innerhalb einer Runde.
      wait(game, 60 * 32);
      points += Math.min(1, game.score[0] + game.score[1]);
    }
    expect(points).toBeGreaterThanOrEqual(18);
  });
  it("rutscht erst beim Loslassen, mit langem Anlauf weiter", () => {
    const reach = (hold: number) => {
      const game = new Rutschruepel(options(2));
      game.penguins[1].y = 60;
      wait(game, 45);
      wait(game, hold, { ...IDLE, fire: true });
      const start = game.penguins[0].x;
      expect(game.penguins[0].slide).toBe(0);
      wait(game, 20);
      return game.penguins[0].x - start;
    };
    expect(reach(3)).toBeGreaterThan(10);
    expect(reach(40)).toBeGreaterThan(reach(3) * 1.5);
  });
  it("macht den Computer von Stufe zu Stufe stärker, auf Normal bleibt er schlagbar", () => {
    const rounds = ([0, 1, 2] as const).map((skill) => {
      let won = 0;
      let all = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const game = new Rutschruepel(options(1, seed, skill));
        for (let t = 0; t < 60 * 60 * 10 && !game.result; t++) game.update([rowdy(game, t), game.bot(1)]);
        won += game.score[0];
        all += game.score[0] + game.score[1];
      }
      return won / all;
    });
    expect(rounds[0]).toBeGreaterThan(rounds[1]!);
    expect(rounds[1]).toBeGreaterThan(rounds[2]!);
    expect(rounds[1]).toBeGreaterThan(0.15);
  });
});

describe("Mondmöbel", () => {
  /** Setzt das Taxi knapp über einen Stellplatz und lässt es mit diesem Tempo aufkommen. */
  const land = (vy: number, dx = 0) => {
    const game = new Mondmoebel(options(1, 3));
    const pad = game.pads[0]!;
    Object.assign(game.taxis[0]!, { state: "fly", x: pad.x + pad.w / 2 + dx, y: pad.y - BOTTOM - 0.1, vx: 0, vy });
    game.update([IDLE, IDLE]);
    return { game, pad };
  };
  it("nimmt sanfte Landungen an, butterweiche zählen mehr", () => {
    const soft = land(0.5);
    const gentle = land(0.2);
    expect(soft.pad.full).not.toBeNull();
    expect(soft.game.lives[0]).toBe(3);
    expect(gentle.game.score[0] - soft.game.score[0]).toBe(100 * gentle.pad.stars);
  });
  it("zerlegt die Möbel bei zu viel Tempo und neben dem Stellplatz", () => {
    for (const { game, pad } of [land(1), land(0.2, 20)]) {
      expect(pad.full).toBeNull();
      expect(game.lives[0]).toBe(2);
      expect(game.score[0]).toBe(0);
    }
  });
  it("gibt ohne Sprit keinen Schub mehr", () => {
    const game = new Mondmoebel(options(1));
    const [taxi] = game.taxis;
    Object.assign(taxi!, { state: "fly", fuel: 0 });
    game.update([{ x: 1, y: -1, fire: true, analog: true }, IDLE]);
    expect(taxi!.vy).toBeGreaterThan(0);
    expect(taxi!.vx).toBe(0);
  });
  it("baut nur ebene Stellplätze im Bild, breit genug und ohne Überschneidung", () => {
    for (let seed = 1; seed <= 100; seed++)
      for (const players of [1, 2] as const) {
        const { pads, ground } = new Mondmoebel(options(players, seed));
        expect(pads).toHaveLength(players === 2 ? 4 : 3);
        pads.forEach((p, i) => {
          for (let x = p.x; x < p.x + p.w; x++) expect(ground[x]).toBe(p.y);
          expect(p.x + p.w).toBeLessThan(pads[i + 1]?.x ?? W);
        });
        for (const y of ground) expect(y).toBeGreaterThan(70);
      }
  });
  it("endet immer, wird von Stufe zu Stufe schwerer und ist ohne Abstürze zu schaffen", () => {
    const levels = ([0, 1, 2] as const).map((skill) => {
      let sum = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const game = new Mondmoebel(options(1, seed, skill));
        playOut(game, 60 * 60 * 40);
        expect(game.result).not.toBeNull();
        expect(game.result!.record).toBe(game.score[0]);
        sum += game.level;
      }
      return sum / 12;
    });
    expect(levels[0]).toBeGreaterThan(levels[1]!);
    expect(levels[1]).toBeGreaterThan(levels[2]!);
    expect(levels[2]).toBeGreaterThan(2);
  });
  it("lässt zu zweit weiterspielen, wenn eine Person ausgeschieden ist", () => {
    const game = new Mondmoebel(options(2, 4));
    for (let t = 0; t < 60 * 60 && game.lives[0] > 0; t++) game.update([IDLE, game.bot(1)]);
    expect(game.lives[0]).toBe(0);
    expect(game.result).toBeNull();
    playOut(game, 60 * 60 * 40);
    expect(game.score[0]).toBe(0);
    expect(game.score[1]).toBeGreaterThan(0);
    expect(game.result?.title).toBe("Blau gewinnt!");
  });
});
