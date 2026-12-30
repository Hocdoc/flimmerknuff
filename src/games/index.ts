import type { Game, GameOptions } from "../game";
import { Kettenknall } from "./kettenknall";
import { Maehdrama } from "./maehdrama";
import { Mottenkugel } from "./mottenkugel";
import { Nummernnatter } from "./nummernnatter";
import { Querschlaeger } from "./querschlaeger";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama" | "nummernnatter";

export interface GameInfo {
  id: GameId;
  name: string;
  text: string;
  one: string;
  two: string;
  /** Was Steuerrichtung und Feuer bewirken. */
  stick: string;
  /** Leer, wenn das Spiel keinen Feuerknopf braucht. */
  fire: string;
  /** Duell: im Einzelspiel steuert der Computer die zweite Figur. */
  duel: boolean;
  create: (o: GameOptions) => Game;
}

export const GAMES: readonly GameInfo[] = [
  {
    id: "mottenkugel",
    name: "Mottenkugel",
    text: "Ein Mottenschwarm rückt auf deine Pullover vor, Reihe um Reihe tiefer. Je weniger Motten, desto schneller. Die Glühbirne bringt Extrapunkte, 1500 Punkte ein Extraleben. Sind die Motten unten, ist es vorbei.",
    one: "Allein gegen den Schwarm",
    two: "Zusammen gegen den Schwarm",
    stick: "links und rechts laufen",
    fire: "Mottenkugel werfen, immer nur eine zugleich",
    duel: false,
    create: (o) => new Mottenkugel(o),
  },
  {
    id: "querschlaeger",
    name: "Querschläger",
    text: "Zwei Cowboys, eine Wüste, jeder hat nur eine Kugel in der Luft. Sie prallt an Zaun, Boden und Hindernissen ab und trägt die Farbe des Schützen. Die eigene tut dir nichts. Wer zuerst 10 Treffer hat, gewinnt.",
    one: "Gegen den Computer",
    two: "Gegeneinander",
    stick: "laufen; bei gedrücktem Feuer hoch, gerade oder runter zielen",
    fire: "halten zum Zielen, loslassen zum Schießen",
    duel: true,
    create: (o) => new Querschlaeger(o),
  },
  {
    id: "kettenknall",
    name: "Kettenknall",
    text: "Panzerduell zwischen Mauern. Jeder hat nur eine Granate in der Luft, sie prallt dreimal ab. Wer getroffen wird, schleudert davon. Nach 2:16 Minuten gewinnen die meisten Treffer.",
    one: "Gegen den Computer",
    two: "Gegeneinander",
    stick: "fahren und drehen; am Handy: leicht ziehen dreht nur",
    fire: "schießen",
    duel: true,
    create: (o) => new Kettenknall(o),
  },
  {
    id: "maehdrama",
    name: "Mähdrama",
    text: "Mäh den ganzen Heckengarten, bevor die vier Maulwürfe deinen Rasenmäher erwischen. Eine Gießkanne in der Ecke macht sie kurz wasserscheu, dann fängst du sie. Links geht es hinaus und rechts wieder herein.",
    one: "Allein mähen",
    two: "Um die Wette mähen",
    stick: "fahren",
    fire: "",
    duel: false,
    create: (o) => new Maehdrama(o),
  },
  {
    id: "nummernnatter",
    name: "Nummernnatter",
    text: "Friss die Nummern von 1 bis 9 der Reihe nach. Jede macht dich um so viele Glieder länger, danach geht es schneller von vorn los. Beiß weder dich noch die Wand, auf Leicht ist der Rand offen. Zu zweit gewinnt, wer zuerst 5 Runden überlebt.",
    one: "Allein so lang wie möglich",
    two: "Gegeneinander",
    stick: "abbiegen",
    fire: "",
    duel: false,
    create: (o) => new Nummernnatter(o),
  },
];
