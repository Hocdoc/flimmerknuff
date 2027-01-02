import type { GameId } from "./games";
import { t } from "./i18n";

/**
 * Eigene Stücke, gespielt wie auf dem Soundchip eines Heimcomputers von 1982: drei Stimmen, Pulswellen mit wandernder
 * Breite, Akkorde als rasend schnelle Arpeggios, dazu Trommeln aus Rauschen.
 */
export interface Song {
  name: string;
  /** Schläge pro Minute. */
  bpm: number;
  /** Grundton als MIDI-Nummer. */
  root: number;
  scale: keyof typeof SCALES;
  /** Je Takt die Stufe des Akkords. */
  chords: string;
  /** Je Sechzehntel: r Grundton, f Quinte, o Oktave, . weiterklingen. */
  bass: string;
  /** Je Sechzehntel: k große Trommel, s kleine Trommel, h Becken. */
  drums: string;
  /** Zwei Melodien zu acht Takten, je Achtel: 1–7 Tonstufe, a–g dieselben eine Oktave höher, - halten, . Pause. */
  a: string;
  b: string;
}

/** moll: Beim Akkord der fünften Stufe wird der Leitton erhöht. */
export const SCALES = {
  dur: [0, 2, 4, 5, 7, 9, 11],
  moll: [0, 2, 3, 5, 7, 8, 10],
  dorisch: [0, 2, 3, 5, 7, 9, 10],
} as const;

export const SONGS: Record<GameId, Song> = {
  mottenkugel: {
    name: t("Nachts an der Laterne", "Night at the Lantern"),
    bpm: 118, root: 57, scale: "moll", chords: "11416455", bass: "r...r.o.r...f.o.", drums: "k..hs..hk.khs..h",
    a: "1-3-5-6- 5---3--- 4-6-a-b- a---5--- 6-a-c-b- a-6-4--- 5-7-b-a- 7---5---",
    b: "a-abc-b- a-5-3--- d-dcd-c- c-a-5--- c-cbc-a- 6-a-d--- b-bab-7- 5-7-b---",
  },
  querschlaeger: {
    name: t("Galopp durch die Prärie", "Prairie Gallop"),
    bpm: 148, root: 52, scale: "moll", chords: "17671371", bass: "r.rrr.rrf.fff.oo", drums: "k.hhs.hhk.hhs.hh",
    a: "1--35--- 4--27--- 6--ac--- b--a7--- 5--ac-b- c-b-7--- b-a-7-4- 5---a---",
    b: "e---c-a- d---b--- c-a-6--- b---7-b- c--cc-e- e-d-c-7- b-d-b-7- a-------",
  },
  kettenknall: {
    name: t("Schweres Gerät", "Heavy Machinery"),
    bpm: 126, root: 50, scale: "moll", chords: "11671145", bass: "r.r.r.r.r.r.o.f.", drums: "k.k.s..kk.k.s.ss",
    a: "1-1-5-5- 3-2-1--- 6-6-a-a- b-a-7--- c-b-a-5- a---5-3- 4-6-a-d- b---7---",
    b: "a--a5--5 c--ba--- c-c-a-6- 7-7-b--- e-d-c-b- a-5-3-5- 6-a-d-c- b---5---",
  },
  maehdrama: {
    name: t("Polka im Schrebergarten", "Garden Plot Polka"),
    bpm: 138, root: 55, scale: "dur", chords: "14511451", bass: "r...f...r...f...", drums: "k.h.s.h.k.h.s.hh",
    a: "5-3-1-3- 4-6-a--- 7-5-2-5- 3---1--- 1-3-5-a- a-6-4-6- 5-b-7-6- 5---1---",
    b: "c-cba-5- 6-a-6-4- 5-7-b-7- a---5--- c-d-e-c- d-c-a-6- 7-a-b-7- a-------",
  },
  nummernnatter: {
    name: t("Schleichender Funk", "Slithering Funk"),
    bpm: 112, root: 57, scale: "dorisch", chords: "14143471", bass: "r..r..o.r.r..fo.", drums: "k.hhs.hkh.k.s.hh",
    a: "1.3.5-4. 6.4.1--- 5.5.3-1. 4---6--- 7-5-3.5. 6.a.6-4- 7.4.2.4. 5---1---",
    b: "a..ac-b- a-6-4--- c..ce-d- d-a-6--- c-7-5-7- a-d-a-6- b-7-4-7- a-------",
  },
  rutschruepel: {
    name: t("Watscheln auf dünnem Eis", "Waddling on Thin Ice"),
    bpm: 132, root: 60, scale: "dur", chords: "16451645", bass: "r..or..or..or.fo", drums: "k..hs..hk.h.s.h.",
    a: "3.5.a-5. 6.a.c-a. a.6.4-6. 7---5--- 5.a.c-a. c.a.6-a. d.c.a.6. b---7---",
    b: "e-e.c-a- c-b-a-6- d-d.a-6- b-a-7-5- e-g-e-c- c-d-c-a- a-b-d-c- b-7-5---",
  },
  mondmoebel: {
    name: t("Schweben", "Floating"),
    bpm: 96, root: 54, scale: "moll", chords: "16371645", bass: "r.....r...o.....", drums: "k.......s.....h.",
    a: "5------- 3---1--- 7---5--- 4---2--- 5---a--- c---a--- 6-----a- 7-------",
    b: "a---c-e- c---a-6- 7---e--- d-c-b--- c-----b- a---6--- d---a-6- 5---7-b-",
  },
  krapfenkrach: {
    name: t("Verfolgungsjagd in der Backstube", "Bakery Chase"),
    bpm: 144, root: 52, scale: "moll", chords: "15151451", bass: "r.o.r.o.r.o.f.o.", drums: "k.h.s.h.k.k.s.hs",
    a: "1-121-3- 2-125-7- 3-235-a- 7-5-2--- 5-565-a- a-6-4-6- 5-7-b-7- a---1---",
    b: "a-7-a-c- b-a-7-5- c-b-c-e- b---5--- e-c-a-c- d-a-6-a- 7-b-5-7- a-------",
  },
  porzellanpanik: {
    name: t("Feine Gesellschaft in Eile", "High Society in a Hurry"),
    bpm: 140, root: 57, scale: "moll", chords: "14736251", bass: "r...o...r.r.o.f.", drums: "k.h.s.h.k.h.s.h.",
    a: "a-5-3-5- a-6-4-6- b-7-4-7- c-7-5-7- c-a-6-a- b-6-4-6- b-7-5-7- a---5---",
    b: "c-b-a--- d-c-a-6- d-c-b-7- e-d-c-7- c-d-c-a- d-c-b-6- 7-5-7-b- a-------",
  },
  knoedelkanone: {
    name: t("Jause auf der Alm", "Mountain Snack"),
    bpm: 124, root: 53, scale: "dur", chords: "14511451", bass: "r...f...r...f...", drums: "k.h.s.h.k.h.s.h.",
    a: "5-3-1-5- 6-4-1-4- 7-5-2-4- 3-5-1--- 5-a-c-a- 6-a-d-c- b-7-5-7- a-------",
    b: "c--bc-e- d--ca-6- b--ab-d- c-b-a-5- c--bc-e- d-c-a-6- 7-a-b-7- a-------",
  },
  rasenrowdys: {
    name: t("Vollgas im Vorgarten", "Front Yard Full Throttle"),
    bpm: 156, root: 52, scale: "dur", chords: "11441541", bass: "r.r.f.f.o.o.f.f.", drums: "k.hhs.h.k.khs.hs",
    a: "1-3-5-6- a-6-5-3- 4-6-a-b- a-6-4--- 5-3-1-3- 5-7-b-7- a-6-4-6- 5---1---",
    b: "c-cbc-a- c-e-c-a- d-ddd-c- a-6-4-6- e-c-a-c- b-d-b-7- a-b-d-c- a-------",
  },
  flatterzank: {
    name: t("Unruhe im Hühnerstall", "Henhouse Havoc"),
    bpm: 128, root: 55, scale: "moll", chords: "17651765", bass: "r..rr..rf..fo...", drums: "k..hs.h.k.k.s..h",
    a: "5-.5a-b- 7-a-b-4- a-6-a-c- b-a-7-5- 5-.5a-c- d-b-7-b- c-a-6-a- b---7---",
    b: "e-d-c-a- b-d-b-7- a-c-a-6- 7-5-2--- e-c-e-c- d-b-d-b- c-a-c-a- b-7-5---",
  },
  kroetenwanderung: {
    name: t("Spaziergang der Kröten", "Toads on Tour"),
    bpm: 120, root: 58, scale: "dur", chords: "16251625", bass: "r...o...r...f.o.", drums: "k.h.s.hhk.h.s.h.",
    a: "1.3.5-3. 6.5.3-1. 2.4.6-4. 5.4.2--- 1.3.5-a. c.b.a-6. 4.6.b-6. 7---5---",
    b: "e-c.a-c. a-6.3-6. b-6.4-6. 7-5.2--- e-g.e-c. c-e.c-a. d-b.6-b. b-7.5---",
  },
  dachschaden: {
    name: t("Über den Dächern", "Above the Rooftops"),
    bpm: 134, root: 50, scale: "moll", chords: "11416751", bass: "r.r.o.r.r.r.o.f.", drums: "k.hhs.h.k.hhs.hh",
    a: "1-5-3-5- 1-5-a-5- 4-a-6-a- 5-3-1--- 6-a-c-a- 7-b-d-b- b-7-5-7- a-------",
    b: "c-a-c-e- e-d-c--- d-c-a-6- a-5-3--- c-b-a-6- d-c-b-7- 7-a-b-d- a-------",
  },
  watschentennis: {
    name: t("Pfannentanz", "Frying Pan Dance"),
    bpm: 138, root: 57, scale: "dorisch", chords: "14147451", bass: "r.o.r..or.o.f.fo", drums: "k.h.s.hkk.h.s.hh",
    a: "1.1.5-6. 4.4.a-6. 5.5.3-5. 6---4--- 7-b-d-b- a-d-a-6- b-7-5-7- a---5---",
    b: "a-c-e-c- d-a-6-a- c-e-c-a- d---a--- d-b-7-b- a-6-4-6- 5-7-b-d- a-------",
  },
  weltraumschrott: {
    name: t("Müllabfuhr im Orbit", "Orbital Garbage Run"),
    bpm: 108, root: 54, scale: "moll", chords: "16164455", bass: "r..r..r.o..r..f.", drums: "k...s..hk.k.s...",
    a: "1---5--- 6---a--- c-b-a-5- 6---3--- 4---6--- d---a--- b---7--- 5---7---",
    b: "e---c--- c---a-6- a-c-e-c- a---6--- d-c-a-6- a---d--- 7-a-b-d- b---7---",
  },
  schafskoepfe: {
    name: t("Herdentrott", "Plodding Flock"),
    bpm: 104, root: 53, scale: "dur", chords: "14151645", bass: "r...f...r...o...", drums: "k.h.s.h.k.hks.h.",
    a: "3-2-1-5- 6---4-6- 5-3-1-3- 2---5--- 3-4-5-a- c-a-6--- 6-a-4-6- 5---7-5-",
    b: "a-5-a-c- d-c-a--- c-a-5-3- b---7--- a-b-c-e- c---a-6- d-c-6--- 7-b-5---",
  },
  gartenzwergkrieg: {
    name: t("Marsch der Zipfelmützen", "March of the Pointy Hats"),
    bpm: 116, root: 55, scale: "moll", chords: "11451165", bass: "r...f...r.r.f.o.", drums: "k.h.s.h.k.k.s.ss",
    a: "1---5-5- 3-2-1--- 4-6-a-6- 7---5--- a-5-3-5- c-b-a--- 6-a-c-a- b---7---",
    b: "a-abc--- e-c-a-5- d-dca--- b-7-5--- e-dcc-a- a-5-3--- 6-a-c--- 7-b-5---",
  },
  wuchtbrumme: {
    name: t("Anpfiff im Blumenbeet", "Kick-off in the Flower Bed"),
    bpm: 144, root: 57, scale: "dur", chords: "15641545", bass: "r.r.f.r.r.o.f.r.", drums: "k.hhs.h.k.khs.hh",
    a: "1-3-5-5- 7-5-2--- 6-a-c-a- a---6--- 5-3-1-3- 5-7-b--- d-c-a-6- 7---5---",
    b: "e---c-a- b-7-5--- c---a-6- a-6-4--- a-b-c-e- b---5-7- a-d-a-6- b-a-7---",
  },
  tunnelblick: {
    name: t("Maulwurfsblues", "Mole Blues"),
    bpm: 108, root: 50, scale: "dorisch", chords: "11741175", bass: "r..r..f.r..o..f.", drums: "k..hs..hk..ks..h",
    a: "1--3--5- 3-1-5--- 7--5--4- 4-6-4--- 1--3--5- a---5-3- 4-2-7--- 5---2---",
    b: "a--5--a- c-a-5--- b--7--4- a-6-4--- e--c--a- 5-3-1--- b-7-4--- 2---5---",
  },
  kanalratten: {
    name: t("Tropf, tropf, tropf", "Drip, Drip, Drip"),
    bpm: 132, root: 52, scale: "moll", chords: "14171657", bass: "r.r...o.r.r...f.", drums: "k.hhs.hhk.k.s.hh",
    a: "1-5-3-5- 4-a-6--- 5-3-1-3- 2-4-7--- a-5-c-a- 6-a-c--- b-7-5--- 7-b-4---",
    b: "c--ba--- d--ca--- e-c-a-5- b-7-4--- a-c-e--- c-a-6--- 5-7-b--- b---7---",
  },
  kaffeefahrt: {
    name: t("Heizdecken-Boogie", "Heated Blanket Boogie"),
    bpm: 152, root: 55, scale: "dur", chords: "11441541", bass: "r.r.f.f.o.o.f.f.", drums: "k.h.s.hhk.h.s.hs",
    a: "1-3-5-6- a-6-5-3- 4-6-a-b- d-b-a-6- 5-3-1-3- 2-5-7--- 6-4-a--- 1---5---",
    b: "c-ca--5- 3-5-a--- d-da--6- 4-6-a--- e-c-a-c- b-7-5--- a-6-4--- a-------",
  },
  strudelsturz: {
    name: t("Teigtanz", "Dough Dance"),
    bpm: 128, root: 55, scale: "dur", chords: "14151451", bass: "r..fr..fr..fr.o.", drums: "k..hs.h.k.khs.hh",
    a: "5-3-1-3- 6-4-a-6- 5-a-5-3- 7---5-2- 3-5-a-5- 6-a-d-a- b-7-5-7- a---5---",
    b: "c-c-a-5- a-6-4-6- 5-a-c-a- b-7-5--- e-c-a-c- d-a-6-a- 7-b-g-b- a-------",
  },
  kellergeister: {
    name: t("Spuk im Weinkeller", "Wine Cellar Haunting"),
    bpm: 104, root: 52, scale: "moll", chords: "11651146", bass: "r...r.f.r...o.f.", drums: "k...s..hk.k.s.h.",
    a: "1---3-5- 5-4-3--- a-6-3-1- 7-5-2--- 1-3-5-a- c-a-5--- 6---4-1- a-6-3---",
    b: "a-b-c--- c-b-a-5- 6-a-c-a- b---7-5- e-d-c-b- a-c-5--- d-c-a-6- c---a-6-",
  },
  seilschaft: {
    name: t("Am langen Seil", "On a Long Rope"),
    bpm: 116, root: 57, scale: "dur", chords: "15641564", bass: "r...o...r.f.o...", drums: "k.h.s.h.k.hhs.h.",
    a: "1-3-5--- 5-7-b--- a-6-3-6- 6-4-1--- 3-5-a--- b-7-5-7- 6-a-c-a- a---6---",
    b: "e---c-a- b-d-7-5- c-b-a-6- a-6-4--- e-f-e-c- b-d-7--- c-e-a-6- d---a---",
  },
  almabtrieb: {
    name: t("Kuhglocken im Tiefflug", "Low-Flying Cowbells"),
    bpm: 144, root: 50, scale: "dorisch", chords: "11441145", bass: "r.rrr.r.r.rrr.o.", drums: "k.h.s.h.k.k.s.hs",
    a: "1-1-3-5- a-5-3--- 4-6-a-6- d-a-6--- 1-3-5-a- c-a-5-3- 4-6-a-d- b-7-5---",
    b: "c--ca-5- e-c-a--- d--da-6- a-6-4--- c-e-c-a- 5-a-c-e- d-c-a-6- 7-b-5---",
  },
  wirtshausrunde: {
    name: t("Noch eine Runde", "One More Round"),
    bpm: 146, root: 53, scale: "dur", chords: "15511451", bass: "r...f...r...f...", drums: "k...s.h.k...s.hh",
    a: "3-3-5-1- 2-5-7--- b-7-5-2- 3-5-1--- 5-5-a-5- 6-4-a-6- 7-b-5-7- a---1---",
    b: "e-c-a-c- b-d-b-7- 5-7-b-d- c-a-5--- e-e-c-a- d-c-a-6- b-a-7-5- a-------",
  },
  flipperl: {
    name: t("Kugel im Prater", "Funfair Pinball"),
    bpm: 134, root: 57, scale: "dorisch", chords: "14171451", bass: "r..r..r.o..r..f.", drums: "k.hhs.h.k.hks.hh",
    a: "1.5.a.5. 6.4.a--- 3.5.c-a. b.7.4.2. 1.5.a.c. d.a.6.4. 5.7.b.7. a---5---",
    b: "a.c.e-c. d.c.a-6. c.a.5-3. 4.7.b-d. e.c.a.5. 6.a.d.a. b.7.5.7. a-------",
  },
  schneckenpost: {
    name: t("Eilsendung", "Express Delivery"),
    bpm: 92, root: 60, scale: "dur", chords: "16251645", bass: "r.....f.r...o...", drums: "k.....h.s...h...",
    a: "5---3-1- 6---3--- 4---6-a- 7-5-2--- 3---5-a- c---a-6- a-6-4--- 5---7---",
    b: "a---c-a- 6-a-c--- d---6-4- b-a-7-5- e-c-a-5- a---6-3- d-c-a--- b---5---",
  },
};

export const compact = (melody: string) => melody.replaceAll(" ", "");
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Halbtöne über dem Grundton für eine Tonstufe (0 = Grundton, 7 = Oktave) zum Akkord chord (1–7). */
export function pitch(song: Song, degree: number, chord: number): number {
  const step = ((degree % 7) + 7) % 7;
  const lift = song.scale === "moll" && chord === 5 && step === 6 ? 1 : 0;
  return SCALES[song.scale][step]! + 12 * Math.floor(degree / 7) + lift;
}

/** Vier Takte Vorspiel, dann A, A mit Oberstimme, B. */
const FORM = [
  { bars: 4, lead: null, high: false },
  { bars: 8, lead: "a", high: false },
  { bars: 8, lead: "a", high: true },
  { bars: 8, lead: "b", high: false },
] as const;
export const LOOP = FORM.reduce((n, f) => n + f.bars, 0) * 16;
/** So weit plant der Spieler voraus, damit ein Ruckeln im Spiel die Musik nicht stört. */
const AHEAD = 0.35;
/** Arpeggios wechseln 50-mal pro Sekunde den Ton, im Takt des alten Fernsehbilds. */
const FRAME = 0.02;

interface Voice {
  osc: OscillatorNode;
  env: GainNode;
}

export class Tune {
  private out: GainNode;
  private voices: { lead: Voice; arp: Voice; bass: Voice };
  private filter: BiquadFilterNode;
  private noise: AudioBuffer;
  private sources: AudioScheduledSourceNode[] = [];
  private next: number;

  constructor(
    private ctx: BaseAudioContext,
    target: AudioNode,
    private song: Song,
    public step = 0,
  ) {
    this.next = ctx.currentTime + 0.06;
    this.out = ctx.createGain();
    // Im Hintergrund, Effekte sollen deutlich darüber liegen
    this.out.gain.value = 0.065;
    this.out.connect(target);

    const echo = ctx.createDelay(1);
    echo.delayTime.value = this.sixteenth * 3;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    echo.connect(wet).connect(this.out);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.Q.value = 7;
    this.filter.connect(this.out);

    this.voices = { lead: this.voice(0.31, 0.3), arp: this.voice(0.17, 0.35), bass: this.voice(0.11, 0.25) };
    this.voices.lead.env.connect(this.out);
    this.voices.lead.env.connect(echo);
    this.voices.arp.env.connect(this.out);
    this.voices.bass.env.connect(this.filter);
    const vibrato = this.run(ctx.createOscillator());
    vibrato.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.value = 9;
    vibrato.connect(depth).connect(this.voices.lead.osc.detune);

    this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  private get sixteenth(): number {
    return 15 / this.song.bpm;
  }

  private run<T extends AudioScheduledSourceNode>(source: T): T {
    source.start();
    this.sources.push(source);
    return source;
  }

  /** Pulswelle: ein Sägezahn über einer wandernden Schwelle, dahinter ohne Gleichanteil. */
  private voice(sweep: number, width: number): Voice {
    const { ctx } = this;
    const osc = this.run(ctx.createOscillator());
    osc.type = "sawtooth";
    const shaper = ctx.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.max(-1, Math.min(1, (i - 512) / 6)));
    shaper.oversample = "2x";
    const pre = ctx.createGain();
    pre.gain.value = 0.55;
    osc.connect(pre).connect(shaper);
    const lfo = this.run(ctx.createOscillator());
    lfo.type = "triangle";
    lfo.frequency.value = sweep;
    const depth = ctx.createGain();
    depth.gain.value = width;
    lfo.connect(depth).connect(shaper);
    const clean = ctx.createBiquadFilter();
    clean.type = "highpass";
    clean.frequency.value = 25;
    const env = ctx.createGain();
    env.gain.value = 0;
    shaper.connect(clean).connect(env);
    return { osc, env };
  }

  private note(v: Voice, t: number, semitones: number, seconds: number, volume: number, rest: number): void {
    v.osc.frequency.setValueAtTime(midi(this.song.root + semitones), t);
    v.env.gain.setTargetAtTime(volume, t, 0.003);
    v.env.gain.setTargetAtTime(volume * rest, t + 0.03, 0.09);
    v.env.gain.setTargetAtTime(0, t + seconds * 0.9, 0.015);
  }

  private hit(kind: string, t: number): void {
    const { ctx } = this;
    const env = ctx.createGain();
    const [length, volume] = kind === "k" ? [0.16, 0.6] : kind === "s" ? [0.15, 0.3] : [0.04, 0.1];
    env.gain.setValueAtTime(volume, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + length);
    env.connect(this.out);
    if (kind !== "h") {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(kind === "k" ? 190 : 260, t);
      osc.frequency.exponentialRampToValueAtTime(kind === "k" ? 42 : 120, t + 0.09);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + length);
    }
    if (kind !== "k") {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const tint = ctx.createBiquadFilter();
      tint.type = "highpass";
      tint.frequency.value = kind === "h" ? 7000 : 1400;
      src.connect(tint).connect(env);
      src.start(t, Math.random() * 0.3);
      src.stop(t + length);
    }
  }

  /** Alles planen, was bis zum Zeitpunkt until erklingt. */
  schedule(until = this.ctx.currentTime + AHEAD): void {
    // Nach einem langen Aussetzer nicht alles Versäumte auf einmal spielen.
    this.next = Math.max(this.next, this.ctx.currentTime);
    while (this.next < until) {
      this.play(this.step, this.next);
      this.step = (this.step + 1) % LOOP;
      this.next += this.sixteenth;
    }
  }

  private play(step: number, t: number): void {
    const { song, voices } = this;
    let bar = Math.floor(step / 16);
    const at = step % 16;
    let part: (typeof FORM)[number] = FORM[0];
    for (part of FORM) {
      if (bar < part.bars) break;
      bar -= part.bars;
    }
    const chord = Number(song.chords[bar]);
    const length = this.sixteenth;

    const drum = song.drums[at]!;
    if (drum !== ".") this.hit(drum, t);

    const low = song.bass[at]!;
    if (low !== ".") {
      const hold = song.bass.slice(at + 1).search(/[rfo]/);
      const deg = chord - 1 + (low === "f" ? 4 : low === "o" ? 7 : 0);
      this.note(voices.bass, t, pitch(song, deg, chord) - 24, length * (hold < 0 ? 16 - at : hold + 1), 0.42, 0.6);
    }
    if (at === 0) {
      // Filterfahrt über vier Takte
      const open = 500 + 1900 * Math.abs(((bar % 4) + 1) / 4 - 0.25);
      this.filter.frequency.setTargetAtTime(open, t, length * 6);
    }

    if (at % 4 === 0) {
      const { osc, env } = voices.arp;
      const tones = [0, 2, 4, 7].map((n) => midi(song.root + 12 + pitch(song, chord - 1 + n, chord) - (chord > 4 ? 12 : 0)));
      const count = Math.floor((length * 4) / FRAME);
      for (let i = 0; i < count; i++) osc.frequency.setValueAtTime(tones[i % 4]!, t + i * FRAME);
      env.gain.setTargetAtTime(part.lead ? 0.12 : 0.18, t, 0.004);
      env.gain.setTargetAtTime(0.03, t + length, 0.06);
    }

    if (part.lead && at % 2 === 0) {
      const melody = compact(song[part.lead]);
      const i = bar * 8 + at / 2;
      const c = melody[i]!;
      if (c === "." || c === "-") return;
      const hold = melody.slice(i + 1).search(/[^-]/);
      const degree = "1234567abcdefg".indexOf(c);
      const seconds = length * 2 * (hold < 0 ? melody.length - i : hold + 1);
      this.note(voices.lead, t, pitch(song, degree, chord) + 12, seconds, 0.3, 0.7);
      // Zweiter Durchgang: Jeder Ton springt kurz aus der Oktave herab.
      if (part.high) {
        const f = midi(song.root + pitch(song, degree, chord) + 12);
        voices.lead.osc.frequency.setValueAtTime(f * 2, t);
        voices.lead.osc.frequency.setValueAtTime(f, t + FRAME * 2);
      }
    }
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.03);
    for (const s of this.sources) s.stop(t + 0.25);
    setTimeout(() => this.out.disconnect(), 400);
  }
}
