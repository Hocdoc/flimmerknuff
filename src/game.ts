import { t } from "./i18n";
import type { SoundName } from "./sound";

/** Logische Bildgröße aller Spiele. */
export const W = 320;
export const H = 240;

export type PlayerIndex = 0 | 1;

export interface PlayerInput {
  /** Steuerrichtung, je -1..1; y zeigt nach unten. */
  x: number;
  y: number;
  fire: boolean;
  /** true bei Stick oder Computerspieler, false bei Tasten. */
  analog: boolean;
}

export const IDLE: PlayerInput = { x: 0, y: 0, fire: false, analog: false };

/** Schwierigkeit: 0 leicht, 1 normal, 2 schwer. In Duellen bestimmt sie nur die Stärke des Computers. */
export type Skill = 0 | 1 | 2;

export interface GameOptions {
  players: 1 | 2;
  skill: Skill;
  sound: (name: SoundName) => void;
  random: () => number;
  /** Level, bei dem ein Spiel auf Punkte beginnt, ab 1. */
  start?: number;
}

export interface Hud {
  scores: [number, number | null];
  /** Verbleibende Leben, null bei Duellen. */
  lives: [number, number] | null;
  middle: string;
  /** Restzeit, groß angezeigt. */
  clock?: string;
}

export interface GameResult {
  title: string;
  text: string;
  /** Punkte für die Bestenliste, null bei Duellen. */
  record: number | null;
}

export interface Game {
  /** Ein Schritt, 60-mal pro Sekunde. */
  update(inputs: readonly [PlayerInput, PlayerInput]): void;
  draw(g: CanvasRenderingContext2D): void;
  /** Schlussszene nach dem Ergebnis, t zählt die Schritte. happy: gewonnen oder neuer Rekord. */
  ending(g: CanvasRenderingContext2D, t: number, happy: boolean): void;
  /** Eingabe eines Computerspielers. */
  bot(player: PlayerIndex): PlayerInput;
  readonly hud: Hud;
  readonly result: GameResult | null;
  /** Erreichtes Level, ab 1; damit lässt sich dort weiterspielen. */
  readonly reached?: number;
  /** Alle Zahlen, die den Verlauf bestimmen; auf zwei Geräten müssen sie gleich sein. */
  state?(): number[];
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Kleinster Winkelabstand von a nach b, -PI..PI. */
export function angleTo(a: number, b: number): number {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

export function duelResult(score: readonly [number, number], players: 1 | 2): GameResult {
  if (score[0] === score[1]) return { title: t("Unentschieden!", "It's a draw!"), text: t(`${score[0]} zu ${score[1]}`, `${score[0]} to ${score[1]}`), record: null };
  const redWins = score[0] > score[1];
  const title = players === 1 ? (redWins ? t("Gewonnen!", "You win!") : t("Der Computer gewinnt", "The computer wins")) : redWins ? t("Rot gewinnt!", "Red wins!") : t("Blau gewinnt!", "Blue wins!");
  return { title, text: t(`${score[0]} zu ${score[1]}`, `${score[0]} to ${score[1]}`), record: null };
}

/** Ergebnis der Spiele auf Punkte: allein, gemeinsam oder um die Wette. reached: wie weit es ging, etwa „bis Welle 4“. */
export function pointsResult(title: string, score: readonly [number, number], players: 1 | 2, reached: string): GameResult {
  const [a, b] = score;
  const text = players === 2 ? t(`Rot ${a}, Blau ${b}: zusammen ${a + b} Punkte`, `Red ${a}, Blue ${b}: ${a + b} points together`) : t(`${a} Punkte ${reached}`, `${a} points, ${reached}`);
  return { title, text, record: a + b };
}
