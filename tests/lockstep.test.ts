import { describe, expect, it } from "vitest";
import { IDLE, type PlayerInput } from "../src/game";
import { GAMES } from "../src/games";
import { Querschlaeger } from "../src/games/querschlaeger";
import { checksum, delayFor, Lockstep, seeded } from "../src/lockstep";

const options = (seed: number) => ({ players: 2 as const, skill: 1 as const, sound: () => {}, random: seeded(seed) });

/** Zwei Geräte an einer schlechten Leitung: Pakete brauchen verschieden lang, überholen sich und gehen verloren. */
function match(seed: number, { delay = 5, loss = 0.2, latency = 3, jitter = 4, maxFrames = 60 * 60 * 20 } = {}) {
  const net = seeded(seed);
  const mail: { at: number; to: number; packet: ArrayBuffer }[] = [];
  let now = 0;
  const post = (to: number) => (packet: ArrayBuffer) => {
    if (net() >= loss) mail.push({ at: now + latency + Math.floor(net() * jitter), to, packet });
  };
  const sides = ([0, 1] as const).map((i) => ({ i, game: new Querschlaeger(options(seed + i)), lock: new Lockstep(i, 1, delay, post(1 - i)), sums: [] as number[], stalls: 0 }));
  for (; now < maxFrames && sides.some((s) => !s.game.result); now++) {
    for (let k = mail.length - 1; k >= 0; k--) if (mail[k]!.at <= now) sides[mail[k]!.to]!.lock.receive(mail.splice(k, 1)[0]!.packet);
    for (const s of sides) {
      if (s.game.result) {
        s.lock.flush();
        continue;
      }
      // Blau startet später, hier und da setzt ein Gerät aus.
      if ((s.i === 1 && now < 20) || net() < 0.02) continue;
      const inputs = s.lock.next(s.game.bot(s.i));
      if (!inputs) s.stalls++;
      else {
        s.game.update(inputs);
        s.sums.push(checksum(s.game.state()));
      }
    }
  }
  return { sides, frames: now };
}

describe("Spiel auf zwei Geräten", () => {
  // Je Partie ein Test, zusammen dauern sie länger als das Zeitlimit.
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("bleibt trotz verlorener und verspäteter Pakete bis zum Ende gleich, Partie %i", (seed) => {
    const [red, blue] = match(seed).sides;
    expect(red!.game.result).not.toBeNull();
    expect(blue!.game.result).toEqual(red!.game.result);
    expect(blue!.sums).toEqual(red!.sums);
  });

  it("läuft auf guter Leitung fast ohne Stocken", () => {
    const { sides, frames } = match(3, { loss: 0.01, latency: 1, jitter: 2, delay: 4 });
    // Aussetzer eines Geräts bremsen beide; darüber hinaus soll kaum etwas dazukommen.
    for (const s of sides) expect(s.stalls / frames).toBeLessThan(0.08);
  });

  it("bleibt stehen, wenn die andere Seite nichts schickt, und läuft danach weiter", () => {
    const sent: ArrayBuffer[] = [];
    const red = new Lockstep(0, 1, 3, () => {});
    const blue = new Lockstep(1, 1, 3, (p) => sent.push(p));
    for (let i = 0; i < 30; i++) red.next(IDLE);
    expect(red.tick).toBe(3);
    expect(red.waiting).toBe(27);
    blue.next({ x: -1, y: 1, fire: true, analog: false });
    red.receive(sent.at(-1)!);
    expect(red.next(IDLE)?.[1]).toEqual({ x: -1, y: 1, fire: true, analog: false });
    expect(red.waiting).toBe(0);
  });

  it("verwirft Pakete einer früheren Runde und Unsinn", () => {
    const sent: ArrayBuffer[] = [];
    const old = new Lockstep(1, 1, 1, (p) => sent.push(p));
    old.next(IDLE);
    const red = new Lockstep(0, 2, 1, () => {});
    red.receive(sent[0]!);
    red.receive(new ArrayBuffer(0));
    red.receive(new ArrayBuffer(10));
    red.next(IDLE);
    expect(red.next(IDLE)).toBeNull();
  });

  it("wählt die Verzögerung nach der Leitung", () => {
    expect(delayFor([2, 3, 2])).toBe(3);
    expect(delayFor([80, 400, 90])).toBeGreaterThan(delayFor([20, 20, 20]));
    expect(delayFor([5000])).toBe(12);
  });

  it("nutzt in freigegebenen Spielen keinen Zufall außer dem gemeinsamen", () => {
    for (const info of GAMES.filter((g) => g.online)) {
      const games = [info.create(options(7)), info.create(options(7))];
      const input = seeded(9);
      const some = (): PlayerInput => ({ x: input() * 2 - 1, y: input() * 2 - 1, fire: input() < 0.9, analog: true });
      for (let i = 0; i < 5000; i++) {
        const inputs = [some(), some()] as const;
        for (const g of games) g.update(inputs);
        if (i % 60 === 0) expect(games[0]!.state!()).toEqual(games[1]!.state!());
      }
    }
  });
});
