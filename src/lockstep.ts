import type { PlayerIndex, PlayerInput } from "./game";

/**
 * Zwei Geräte rechnen dasselbe Spiel und tauschen nur Eingaben aus. Schritt n läuft erst, wenn beide Eingaben für n da
 * sind. Damit das selten hakt, gilt jede Eingabe erst einige Schritte später.
 *
 * Paket: Runde (1 Byte), Zahl der empfangenen Eingaben (4), Nummer der ersten Eingabe (4), danach 3 Bytes je Eingabe.
 * Jedes Paket enthält alles, was die Gegenseite noch nicht bestätigt hat. Verlorene Pakete schaden darum nicht.
 */
const HEAD = 9;
const MAX_INPUTS = 100;
const IDLE_CODE = 0;

/** Rundet auf das, was über die Leitung geht; beide Seiten rechnen mit dem gerundeten Wert. */
const encode = (i: PlayerInput) =>
  ((Math.round(i.x * 127) & 255) << 16) | ((Math.round(i.y * 127) & 255) << 8) | (i.fire ? 1 : 0) | (i.analog ? 2 : 0);
const decode = (c: number): PlayerInput => ({ x: ((c << 8) >> 24) / 127, y: ((c << 16) >> 24) / 127, fire: (c & 1) > 0, analog: (c & 2) > 0 });

export class Lockstep {
  /** Zahl der gerechneten Schritte. */
  tick = 0;
  /** So viele Schritte wartet das Spiel schon auf die andere Seite. */
  waiting = 0;
  private own: number[];
  private other: number[];
  /** So viele eigene Eingaben hat die andere Seite bestätigt. */
  private acked: number;

  constructor(
    private player: PlayerIndex,
    private round: number,
    private delay: number,
    private send: (packet: ArrayBuffer) => void,
  ) {
    this.own = Array<number>(delay).fill(IDLE_CODE);
    this.other = [...this.own];
    this.acked = delay;
  }

  /** Einmal je Bild. Liefert die Eingaben für den nächsten Schritt oder null, wenn die der anderen Seite noch fehlen. */
  next(input: PlayerInput): [PlayerInput, PlayerInput] | null {
    if (this.own.length <= this.tick + this.delay) this.own.push(encode(input));
    this.flush();
    if (this.other.length <= this.tick) {
      this.waiting++;
      return null;
    }
    this.waiting = 0;
    const mine = decode(this.own[this.tick]!);
    const theirs = decode(this.other[this.tick]!);
    this.tick++;
    return this.player === 0 ? [mine, theirs] : [theirs, mine];
  }

  /** Schickt alle unbestätigten Eingaben; auch nach Spielende nötig, bis die andere Seite fertig ist. */
  flush(): void {
    const count = Math.min(MAX_INPUTS, this.own.length - this.acked);
    const view = new DataView(new ArrayBuffer(HEAD + count * 3));
    view.setUint8(0, this.round & 255);
    view.setUint32(1, this.other.length);
    view.setUint32(5, this.acked);
    for (let i = 0; i < count; i++) {
      const c = this.own[this.acked + i]!;
      view.setUint8(HEAD + i * 3, c >> 16);
      view.setUint16(HEAD + i * 3 + 1, c & 0xffff);
    }
    this.send(view.buffer);
  }

  receive(packet: ArrayBuffer): void {
    const view = new DataView(packet);
    const count = (packet.byteLength - HEAD) / 3;
    if (!Number.isInteger(count) || count < 0 || count > MAX_INPUTS || view.getUint8(0) !== (this.round & 255)) return;
    const ack = view.getUint32(1);
    if (ack > this.acked && ack <= this.own.length) this.acked = ack;
    const first = view.getUint32(5);
    if (first > this.other.length) return;
    for (let i = this.other.length - first; i < count; i++) {
      // Die andere Seite kann höchstens um die Verzögerung voraus sein, mehr ist Unsinn.
      if (this.other.length > this.tick + 2 * this.delay + 1) return;
      this.other.push((view.getUint8(HEAD + i * 3) << 16) | view.getUint16(HEAD + i * 3 + 1));
    }
  }
}

/** Eingabeverzögerung in Schritten aus gemessenen Umlaufzeiten in Millisekunden. */
export function delayFor(roundTrips: readonly number[]): number {
  const sorted = [...roundTrips].sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1] ?? 60;
  return Math.max(3, Math.min(12, Math.ceil((median / 2 + 20) / (1000 / 60)) + 1));
}

/** Prüfsumme über Zahlen; schon das letzte Bit einer Kommazahl ändert sie. */
export function checksum(values: readonly number[]): number {
  let h = 0x811c9dc5;
  for (const b of new Uint8Array(new Float64Array(values).buffer)) h = Math.imul(h ^ b, 0x01000193);
  return h >>> 0;
}

/** Wiederholbarer Zufall: gleicher Startwert, gleiche Folge auf beiden Geräten. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
