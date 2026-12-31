import type { GameId } from "./games";
import { SONGS, Tune } from "./music";

/** Alle Geräusche entstehen im Browser, es gibt keine Audiodateien. */
export type SoundName = "shoot" | "bounce" | "hit" | "boom" | "tick" | "mow" | "pick" | "water" | "turn" | "slide" | "splash" | "burn" | "whistle" | "moo" | "firework" | "plop" | "splat" | "clink" | "shatter" | "clang" | "flap" | "croak" | "zap" | "triumph" | "defeat" | "win" | "lose" | "power" | "coin" | "warn" | "level" | "freeze" | "crunch" | MothSound;
/** Klänge von Mottenkugel. */
type MothSound = "throw" | "moth" | "wool" | "puff" | "lamp" | "dusted" | "life" | "march1" | "march2" | "march3" | "march4";

let audio: AudioContext | null = null;
let output: AudioNode | null = null;
/** Hier hinein spielt die Musik. Laute Effekte drücken sie im gemeinsamen Kompressor kurz zurück. */
let mixer: AudioNode | null = null;
/** Gesamtlautstärke; der Kompressor dahinter verhindert Übersteuern, wenn viel zugleich klingt. */
const VOLUME = 3;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

let tune: Tune | null = null;
let tuneId: GameId | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
/** Hier geht das Stück nach einer Pause weiter. */
let resumeAt = 0;

/** Musik zu einem Spiel laufen lassen, null hält sie an. Darf in jedem Bild aufgerufen werden. */
export function setTune(id: GameId | null): void {
  if (!audio || !mixer || id === tuneId) return;
  clearInterval(timer);
  resumeAt = id && tuneId ? 0 : (tune?.step ?? resumeAt);
  tune?.stop();
  tune = null;
  tuneId = id;
  if (!id) return;
  const playing = (tune = new Tune(audio, mixer, SONGS[id], resumeAt));
  playing.schedule();
  timer = setInterval(() => playing.schedule(), 80);
}

/** Das nächste Stück beginnt von vorn. */
export function rewindTune(): void {
  setTune(null);
  resumeAt = 0;
}

/** Nur aus einer Nutzeraktion aufrufen, sonst bleibt der Browser stumm. */
export function unlockSound(): void {
  if (!audio) {
    audio = new AudioContext();
    const gain = audio.createGain();
    gain.gain.value = VOLUME;
    mixer = audio.createDynamicsCompressor();
    gain.connect(mixer).connect(audio.destination);
    // Leises Echo, damit die Effekte nach einem Raum klingen
    const echo = audio.createDelay(0.5);
    echo.delayTime.value = 0.11;
    const damp = audio.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2200;
    const back = audio.createGain();
    back.gain.value = 0.28;
    const wet = audio.createGain();
    wet.gain.value = 0.2;
    gain.connect(echo).connect(damp).connect(wet).connect(mixer);
    damp.connect(back).connect(echo);
    output = gain;
  }
  if (audio.state !== "running") void audio.resume();
}

function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
  if (!audio || !output) return;
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  // Kurz einblenden, sonst knackt es
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + seconds);
}

function noise(cutoff: number, seconds: number, volume: number): void {
  filteredNoise("lowpass", cutoff, 80, seconds, volume);
}

function filteredNoise(type: BiquadFilterType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
  if (!audio || !output) return;
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime + delay;
  const src = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  src.buffer = noiseBuffer;
  filter.type = type;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(gain).connect(output);
  src.start(t);
  src.stop(t + seconds);
}

/** Leicht wechselnde Tonhöhe, damit schnelle Wiederholungen nicht mechanisch klingen. */
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** Dumpfer Schritt des Schwarms, mit Oberton, damit ihn auch kleine Lautsprecher wiedergeben. */
function march(f: number): void {
  tone("triangle", f * 1.5, f, 0.13, 0.2);
  tone("square", f * 2, f * 2, 0.05, 0.025);
}

const SOUNDS: Record<SoundName, () => void> = {
  shoot: () => {
    const v = vary(0.06);
    tone("square", 640 * v, 170, 0.12, 0.05);
    tone("triangle", 320 * v, 70, 0.1, 0.12);
    filteredNoise("highpass", 2500, 1200, 0.05, 0.07);
  },
  bounce: () => {
    const v = vary(0.1);
    tone("triangle", 900 * v, 1500 * v, 0.07, 0.11);
    tone("sine", 2700 * v, 2600 * v, 0.05, 0.03);
  },
  hit: () => {
    const v = vary(0.08);
    tone("sawtooth", 300 * v, 70, 0.18, 0.07);
    tone("sine", 170 * v, 50, 0.16, 0.16);
    filteredNoise("lowpass", 2000, 300, 0.07, 0.12);
  },
  boom: () => {
    const v = vary(0.12);
    noise(2600 * v, 0.55, 0.22);
    tone("sine", 130 * v, 32, 0.45, 0.24);
    for (let i = 0; i < 3; i++) filteredNoise("bandpass", 1100 * v, 400, 0.06, 0.07, 0.14 + i * 0.09);
  },
  tick: () => tone("triangle", 110, 80, 0.07, 0.16),
  mow: () => tone("square", 150, 120, 0.03, 0.025),
  pick: () => {
    tone("square", 520, 520, 0.07, 0.05);
    tone("square", 780, 780, 0.1, 0.05, 0.07);
  },
  turn: () => tone("square", 330, 300, 0.035, 0.03),
  slide: () => noise(3200, 0.22, 0.12),
  burn: () => noise(700, 0.13, 0.07),
  splash: () => {
    noise(6000, 0.6, 0.22);
    tone("sine", 420, 90, 0.3, 0.12);
  },
  whistle: () => {
    for (const [delay, length] of [[0, 0.22], [0.3, 0.55]] as const) {
      for (const f of [466, 587, 698]) tone("triangle", f, f * 0.97, length, 0.036, delay);
      filteredNoise("bandpass", 2400, 1800, length, 0.03, delay);
    }
  },
  plop: () => {
    tone("sine", 210, 420, 0.07, 0.16);
    tone("sine", 420, 150, 0.09, 0.1, 0.07);
  },
  splat: () => {
    const v = vary(0.12);
    filteredNoise("lowpass", 1500 * v, 140, 0.32, 0.26);
    tone("sine", 190 * v, 45, 0.26, 0.24);
    for (let i = 0; i < 3; i++) filteredNoise("bandpass", 900 * v, 400, 0.05, 0.1, 0.12 + i * 0.07);
  },
  // Porzellan: helle, leicht schiefe Obertöne
  clink: () => {
    const v = vary(0.1);
    for (const [f, vol] of [[1900, 0.05], [2950, 0.035], [4700, 0.02]] as const) tone("sine", f * v, f * v * 0.99, 0.16, vol);
  },
  shatter: () => {
    const v = vary(0.15);
    filteredNoise("highpass", 3200, 6000, 0.12, 0.09);
    for (let i = 0; i < 4; i++) tone("sine", (2100 + i * 640) * v, (2000 + i * 560) * v, 0.1, 0.035, i * 0.025);
  },
  // Bratpfanne
  clang: () => {
    const v = vary(0.08);
    for (const [f, vol, len] of [[410, 0.09, 0.3], [667, 0.06, 0.24], [1130, 0.04, 0.16]] as const) tone("triangle", f * v, f * v * 0.98, len, vol);
  },
  flap: () => {
    filteredNoise("bandpass", 700 * vary(0.2), 1500, 0.07, 0.12);
    tone("triangle", 230, 330, 0.05, 0.05);
  },
  croak: () => {
    const v = vary(0.1);
    for (const at of [0, 0.07]) tone("sawtooth", 150 * v, 105 * v, 0.06, 0.06, at);
  },
  zap: () => tone("square", 980 * vary(0.05), 220, 0.09, 0.09),
  firework: () => {
    const v = vary(0.15);
    filteredNoise("lowpass", 1800 * v, 120, 0.45, 0.13);
    for (let i = 0; i < 6; i++) filteredNoise("highpass", 4500, 6500, 0.03, 0.05, 0.12 + i * 0.055 * v);
  },
  triumph: () => {
    // Fanfare in C mit Bass, Pauke und langem Schlussakkord, rund sechs Sekunden
    const beat = 0.19;
    const tune: [number, number, number][] = [[0, 392, 1], [1, 392, 1], [2, 392, 1], [3, 523, 3], [6, 659, 2], [8, 587, 1], [9, 523, 1], [10, 587, 1], [11, 784, 4], [16, 440, 1], [17, 523, 1], [18, 698, 3], [21, 659, 1], [22, 587, 1], [23, 659, 1], [24, 784, 1]];
    for (const [at, f, len] of tune) {
      tone("sawtooth", f, f, len * beat * 1.3, 0.0217, at * beat);
      tone("triangle", f, f, len * beat * 1.3, 0.0434, at * beat);
      tone("square", f * 0.75, f * 0.75, len * beat, 0.00744, at * beat);
    }
    for (const [at, f] of [[3, 131], [6, 131], [8, 98], [11, 98], [13, 98], [16, 175], [18, 175], [21, 98], [23, 98], [25, 131]] as const) {
      tone("triangle", f, f, beat * 2, 0.0744, at * beat);
      tone("sine", f * 1.2, f * 0.5, 0.25, 0.0868, at * beat);
    }
    for (const f of [262, 392, 523, 659, 1047]) tone("triangle", f, f, 1.7, 0.031, 25 * beat);
    filteredNoise("highpass", 7000, 4000, 1.1, 0.031, 25 * beat);
  },
  defeat: () => {
    // Einsame Mundharmonika: zwei leicht verstimmte Stimmen
    const tune: [number, number, number][] = [[0, 440, 0.5], [0.5, 523, 0.25], [0.75, 494, 0.25], [1, 440, 0.9], [2, 392, 0.4], [2.4, 349, 0.4], [2.8, 330, 1.3], [4.2, 220, 1.6]];
    for (const [at, f, len] of tune) {
      tone("square", f, f * 0.985, len * 1.4, 0.0165, at);
      tone("triangle", f * 1.006, f * 0.99, len * 1.4, 0.0675, at);
    }
    for (const at of [0, 1, 2, 2.8, 4.2]) tone("triangle", 110, 108, 0.7, 0.075, at);
  },
  moo: () => {
    tone("sawtooth", 165, 118, 0.45, 0.06);
    tone("triangle", 170, 120, 0.45, 0.12);
  },
  water: () => noise(5000, 0.25, 0.12),
  // Mottenkugel
  throw: () => {
    const v = vary(0.06);
    tone("sine", 340 * v, 920 * v, 0.1, 0.13);
    filteredNoise("bandpass", 1200, 3600, 0.09, 0.09);
  },
  moth: () => {
    const v = vary(0.12);
    tone("triangle", 1250 * v, 240 * v, 0.13, 0.15);
    // Drei Flügelschläge, die davontrudeln
    for (let i = 0; i < 3; i++) filteredNoise("bandpass", 2600 * v, 1100, 0.045, 0.16 - i * 0.04, 0.02 + i * 0.05);
  },
  wool: () => {
    tone("sine", 190, 85, 0.09, 0.16);
    filteredNoise("lowpass", 900, 200, 0.08, 0.14);
  },
  puff: () => filteredNoise("bandpass", 3200, 700, 0.14, 0.16),
  lamp: () => {
    filteredNoise("highpass", 5000, 8000, 0.16, 0.12);
    [1568, 1976, 2349, 3136].forEach((f, i) => {
      tone("sine", f, f, 0.32, 0.045, 0.03 + i * 0.055);
      tone("sine", f * 2.76, f * 2.76, 0.09, 0.015, 0.03 + i * 0.055);
    });
  },
  dusted: () => {
    filteredNoise("lowpass", 2600, 120, 0.55, 0.26);
    tone("sawtooth", 420, 55, 0.5, 0.09);
    tone("sine", 130, 38, 0.4, 0.18);
  },
  life: () =>
    [659, 784, 1319, 1047, 1175, 1568].forEach((f, i) => {
      tone("triangle", f, f, 0.16, 0.065, i * 0.075);
    }),
  march1: () => march(98),
  march2: () => march(87),
  march3: () => march(78),
  march4: () => march(73),
  // Extra aufgesammelt
  power: () => [392, 523, 659, 784, 1047].forEach((f, i) => {
    tone("square", f, f * 1.02, 0.09, 0.035, i * 0.045);
    tone("triangle", f * 2, f * 2, 0.12, 0.035, i * 0.045);
  }),
  // Kleine Punkte, Münzen, Kerne
  coin: () => {
    const v = vary(0.02);
    tone("square", 988 * v, 988 * v, 0.06, 0.035);
    tone("square", 1319 * v, 1319 * v, 0.2, 0.035, 0.06);
  },
  // Gleich wird es gefährlich
  warn: () => [0, 0.16].forEach((at) => tone("square", 740, 700, 0.1, 0.045, at)),
  // Nächstes Level
  level: () => [[523, 0], [659, 0.09], [784, 0.18], [659, 0.27], [1047, 0.36]].forEach(([f, at]) => {
    tone("square", f!, f!, 0.13, 0.035, at);
    tone("triangle", f! / 2, f! / 2, 0.16, 0.09, at);
  }),
  // Alles erstarrt
  freeze: () => {
    [2093, 1760, 1568, 1319].forEach((f, i) => tone("sine", f, f * 0.98, 0.3, 0.04, i * 0.05));
    filteredNoise("highpass", 6000, 3000, 0.3, 0.05);
  },
  // Holz, Ziegel, Knochenhartes zerbricht
  crunch: () => {
    const v = vary(0.15);
    for (let i = 0; i < 4; i++) filteredNoise("bandpass", (1500 - i * 250) * v, 300, 0.05, 0.16, i * 0.035);
    tone("triangle", 180 * v, 60, 0.12, 0.12);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone("square", f, f, 0.14, 0.05, i * 0.11)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone("triangle", f, f, 0.2, 0.14, i * 0.15)),
};

export function playSound(name: SoundName): void {
  if (!muted) SOUNDS[name]();
}
