/** Alle Geräusche entstehen im Browser, es gibt keine Audiodateien. */
export type SoundName = "shoot" | "bounce" | "hit" | "boom" | "tick" | "mow" | "pick" | "water" | "turn" | "slide" | "splash" | "burn" | "win" | "lose";

let audio: AudioContext | null = null;
let output: AudioNode | null = null;
/** Gesamtlautstärke; der Kompressor dahinter verhindert Übersteuern, wenn viel zugleich klingt. */
const VOLUME = 3;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

/** Nur aus einer Nutzeraktion aufrufen, sonst bleibt der Browser stumm. */
export function unlockSound(): void {
  if (!audio) {
    audio = new AudioContext();
    const gain = audio.createGain();
    gain.gain.value = VOLUME;
    gain.connect(audio.createDynamicsCompressor()).connect(audio.destination);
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
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + seconds);
}

function noise(cutoff: number, seconds: number, volume: number): void {
  if (!audio || !output) return;
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime;
  const src = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  src.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(80, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(gain).connect(output);
  src.start(t);
  src.stop(t + seconds);
}

const SOUNDS: Record<SoundName, () => void> = {
  shoot: () => tone("square", 620, 180, 0.12, 0.06),
  bounce: () => tone("triangle", 900, 1500, 0.07, 0.12),
  hit: () => tone("sawtooth", 300, 70, 0.18, 0.08),
  boom: () => noise(2400, 0.5, 0.25),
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
  water: () => noise(5000, 0.25, 0.12),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone("square", f, f, 0.14, 0.05, i * 0.11)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone("triangle", f, f, 0.2, 0.14, i * 0.15)),
};

export function playSound(name: SoundName): void {
  if (!muted) SOUNDS[name]();
}
