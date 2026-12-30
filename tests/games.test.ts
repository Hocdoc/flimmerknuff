import { describe, expect, it } from "vitest";
import { H, IDLE, W, type Game } from "../src/game";
import { GAMES, type GameId } from "../src/games";
import { Kettenknall } from "../src/games/kettenknall";
import { COLS, Maehdrama, makeGarden, ROWS } from "../src/games/maehdrama";
import { Mottenkugel } from "../src/games/mottenkugel";
import { MAX_BULLETS, Querschlaeger } from "../src/games/querschlaeger";

function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const options = (players: 1 | 2, seed = 1) => ({ players, sound: () => {}, random: seeded(seed) });

/** Lässt Computerspieler spielen, bis das Spiel endet. Liefert die Zahl der Schritte. */
function playOut(game: Game, maxTicks: number, check?: () => void): number {
  for (let t = 0; t < maxTicks; t++) {
    if (game.result) return t;
    game.update([game.bot(0), game.bot(1)]);
    check?.();
  }
  return maxTicks;
}

describe("Computerspieler gegen Computerspieler", () => {
  for (const id of ["querschlaeger", "kettenknall"] as GameId[]) {
    it(`${id} endet mit genau einem Sieger bei 7 Punkten`, () => {
      const info = GAMES.find((g) => g.id === id)!;
      for (let seed = 1; seed <= 12; seed++) {
        const game = info.create(options(2, seed));
        const ticks = playOut(game, 60 * 60 * 10);
        expect(game.result, `Runde ${seed} nach ${ticks} Schritten, ${game.hud.scores}`).not.toBeNull();
        expect(Math.max(...(game.hud.scores as number[]))).toBe(7);
        expect(Math.min(...(game.hud.scores as number[]))).toBeLessThan(7);
      }
    });
  }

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
    playIdle(game, 60 * 300);
    expect(game.result?.title).toBe("Die Motten sind da!");
    expect(game.lives[0]).toBe(3);
  });
});

describe("Schwierigkeit", () => {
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
      expect(game.bullets.length).toBeLessThanOrEqual(2 * MAX_BULLETS);
    });
    expect(bounced).toBeGreaterThan(1);
  });
  it("schießt erst beim Loslassen", () => {
    const game = new Querschlaeger(options(2));
    const fire = { ...IDLE, fire: true };
    for (let i = 0; i < 5; i++) game.update([fire, IDLE]);
    expect(game.bullets).toHaveLength(0);
    game.update([IDLE, IDLE]);
    expect(game.bullets).toHaveLength(1);
  });
});

describe("Kettenknall", () => {
  it("hält Panzer und Granaten aus den Mauern heraus", () => {
    const game = new Kettenknall(options(2, 9));
    playOut(game, 60 * 180, () => {
      for (const p of [...game.tanks, ...game.shells]) expect(game.wall(p.x, p.y)).toBe(false);
    });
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
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx!, y + dy!] as [number, number]).filter(([a, b]) => wall[b]![a] === false);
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
  it("startet einen neuen Garten, sobald alles gemäht ist", () => {
    const game = new Maehdrama(options(1));
    for (const row of game.grass) row.fill(false);
    game.update([IDLE, IDLE]);
    expect(game.level).toBe(2);
    expect(game.grass.flat()).toContain(true);
  });
});

function playIdle(game: Game, ticks: number): void {
  for (let i = 0; i < ticks && !game.result; i++) game.update([IDLE, IDLE]);
}
