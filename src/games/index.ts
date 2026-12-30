import type { Game, GameOptions } from "../game";
import { Kettenknall } from "./kettenknall";
import { Maehdrama } from "./maehdrama";
import { Mottenkugel } from "./mottenkugel";
import { Querschlaeger } from "./querschlaeger";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama";

export interface GameInfo {
  id: GameId;
  name: string;
  text: string;
  one: string;
  two: string;
  /** Was Steuerrichtung und Feuer bewirken. */
  stick: string;
  fire: string;
  /** Duell: im Einzelspiel steuert der Computer die zweite Figur. */
  duel: boolean;
  create: (o: GameOptions) => Game;
}

export const GAMES: readonly GameInfo[] = [
  {
    id: "mottenkugel",
    name: "Mottenkugel",
    text: "Ein Mottenschwarm flattert auf deine Pullover zu, Reihe um Reihe tiefer. Triff die Glühbirne, dann sind die Motten kurz geblendet. Sind sie unten, ist es vorbei.",
    one: "Allein gegen den Schwarm",
    two: "Zusammen gegen den Schwarm",
    stick: "links und rechts laufen",
    fire: "Mottenkugeln schießen, gedrückt halten für Dauerfeuer",
    duel: false,
    create: (o) => new Mottenkugel(o),
  },
  {
    id: "querschlaeger",
    name: "Querschläger",
    text: "Zwei Cowboys, eine Wüste, Kugeln, die überall abprallen. Schieß um Kakteen, Fässer und den Güterzug herum. Wer zuerst 7 Treffer hat, gewinnt.",
    one: "Gegen den Computer",
    two: "Gegeneinander",
    stick: "laufen, bei gedrücktem Feuer zielen",
    fire: "halten zum Zielen, loslassen zum Schießen",
    duel: true,
    create: (o) => new Querschlaeger(o),
  },
  {
    id: "kettenknall",
    name: "Kettenknall",
    text: "Panzerduell zwischen Mauern. Jede Granate prallt dreimal ab und trifft dabei auch den, der sie abgefeuert hat. Wer zuerst 7 Treffer hat, gewinnt.",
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
    text: "Mäh den ganzen Heckengarten, bevor die Maulwürfe deinen Rasenmäher erwischen. Sie graben sich unter den Hecken durch. Jeder Garten ist neu ausgewürfelt.",
    one: "Allein mähen",
    two: "Um die Wette mähen",
    stick: "fahren",
    fire: "Wasser spritzen, Nachschub gibt es aus Gießkannen",
    duel: false,
    create: (o) => new Maehdrama(o),
  },
];
