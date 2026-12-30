import { t } from "../i18n";
import type { Game, GameOptions } from "../game";
import { Kettenknall } from "./kettenknall";
import { Krapfenkrach } from "./krapfenkrach";
import { Maehdrama } from "./maehdrama";
import { Mondmoebel } from "./mondmoebel";
import { Mottenkugel } from "./mottenkugel";
import { Nummernnatter } from "./nummernnatter";
import { Porzellanpanik } from "./porzellanpanik";
import { Querschlaeger } from "./querschlaeger";
import { Rutschruepel } from "./rutschruepel";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama" | "nummernnatter" | "rutschruepel" | "mondmoebel" | "krapfenkrach" | "porzellanpanik";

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
  /** Mit wie vielen Personen es Rekorde gibt; Duelle haben keine. */
  records: readonly (1 | 2)[];
  /** Auch auf zwei Geräten spielbar: rechnet überall gleich und liefert state(). */
  online?: true;
  create: (o: GameOptions) => Game;
}

export const GAMES: readonly GameInfo[] = [
  {
    id: "mottenkugel",
    name: "Mottenkugel",
    text: t("Ein Mottenschwarm rückt auf deine Pullover vor, Reihe um Reihe tiefer. Je weniger Motten, desto schneller. Die Glühbirne bringt Extrapunkte, 1500 Punkte ein Extraleben. Sind die Motten unten, ist es vorbei.", "A swarm of moths marches down on your sweaters, row by row. The fewer there are left, the faster they get. The light bulb gives bonus points, 1500 points an extra life. Once the moths reach the bottom, it's over."),
    one: t("Allein gegen den Schwarm", "Alone against the swarm"),
    two: t("Zusammen gegen den Schwarm", "Together against the swarm"),
    stick: t("links und rechts laufen", "move left and right"),
    fire: t("Mottenkugeln werfen, bis zu drei zugleich", "throw mothballs, up to three at a time"),
    duel: false,
    records: [1, 2],
    create: (o) => new Mottenkugel(o),
  },
  {
    id: "querschlaeger",
    name: "Querschläger",
    text: t("Zwei Cowboys, eine Wüste, jeder hat nur eine Kugel in der Luft. Sie prallt an Zaun, Boden und Hindernissen ab und trägt die Farbe des Schützen. Die eigene tut dir nichts. 24 Schauplätze, in der Mitte Kisten mit elf Extras: Stern, Fächerschuss, Dynamit, Geisterkugeln und mehr. Vorsicht vor Pulverfässern und Zügen! Wer zuerst 10 Punkte hat, gewinnt.", "Two cowboys, one desert, and only one bullet each in the air. It bounces off the fence, the ground and obstacles and has its shooter's color. Your own can't hurt you. 24 places, with crates in the middle holding eleven extras: a star, a fan shot, dynamite, ghost bullets and more. Watch out for powder kegs and trains! First to 10 points wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("überall hinlaufen; bei gedrücktem Feuer umdrehen und in alle Richtungen zielen (Tasten: zweimal hoch heißt senkrecht)", "walk anywhere; while holding fire, turn and aim in any direction (keys: up twice aims straight up)"),
    fire: t("halten zum Zielen, loslassen zum Schießen", "hold to aim, release to shoot"),
    duel: true,
    records: [],
    online: true,
    create: (o) => new Querschlaeger(o),
  },
  {
    id: "kettenknall",
    name: "Kettenknall",
    text: t("Panzerduell zwischen Mauern. Jeder hat bis zu zwei Granaten in der Luft, sie prallen dreimal ab. Wer getroffen wird, schleudert davon. Zweimal je Partie wechselt der Schauplatz, zehn gibt es. Ziegel lassen sich zerschießen, über Wasser fliegen nur Granaten. Kisten bringen Schild, Turbo, Lenkraketen, Minen und mehr. Nach 2:16 Minuten gewinnen die meisten Treffer.", "A tank duel between walls. Each tank can have two shells in the air, and they bounce three times. Whoever gets hit is sent spinning. The scene changes twice per match, and there are ten. Bricks can be shot to pieces, and only shells cross water. Crates bring a shield, turbo, homing rockets, mines and more. After 2:16 minutes, the most hits win."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("fahren und drehen; am Handy: leicht ziehen dreht nur", "drive and turn; on phones, a light pull only turns"),
    fire: t("schießen", "shoot"),
    duel: true,
    records: [],
    create: (o) => new Kettenknall(o),
  },
  {
    id: "maehdrama",
    name: "Mähdrama",
    text: t("Mäh den ganzen Heckengarten, bevor die Maulwürfe deinen Rasenmäher erwischen. Eine Gießkanne in der Ecke macht sie kurz wasserscheu, dann fängst du sie. Links geht es hinaus und rechts wieder herein.", "Mow the whole hedge garden before the moles catch your mower. A watering can in the corner makes them shy of water for a while, so you can catch them. Leave on the left and you come back in on the right."),
    one: t("Allein mähen", "Mow alone"),
    two: t("Um die Wette mähen", "Race each other"),
    stick: t("fahren", "drive"),
    fire: "",
    duel: false,
    records: [1, 2],
    create: (o) => new Maehdrama(o),
  },
  {
    id: "nummernnatter",
    name: "Nummernnatter",
    text: t("Friss die Nummern von 1 bis 9 der Reihe nach. Jede macht dich um so viele Glieder länger, danach geht es schneller von vorn los. Beiß weder dich noch die Wand, auf Leicht ist der Rand offen. Jede Nummer zählt als Punkte. Zu zweit hat jeder 5 Leben, wer sie zuerst verliert, ist raus.", "Eat the numbers from 1 to 9 in order. Each one makes you that many segments longer, then it starts over, faster. Don't bite yourself or the wall; on Easy the edges are open. Each number counts as points. With two players, you each have 5 lives; whoever runs out first loses."),
    one: t("Allein so lang wie möglich", "Alone, as long as you can"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("abbiegen", "turn"),
    fire: "",
    duel: false,
    records: [1],
    create: (o) => new Nummernnatter(o),
  },
  {
    id: "rutschruepel",
    name: "Rutschrüpel",
    text: t("Zwei Pinguine, eine Eisscholle, kein Benehmen. Nimm Anlauf und rutsch den anderen auf dem Bauch ins Wasser, aber nicht selbst hinterher. Das Eis schmilzt vom Rand her, Risse warnen dich. Wer zuerst 5 Runden trocken bleibt, gewinnt.", "Two penguins, one ice floe, no manners. Take a run-up and belly-slide the other one into the water, but don't follow them in. The ice melts from the edges, and cracks warn you. First to stay dry for 5 rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("schlittern und zielen", "slither and aim"),
    fire: t("halten für den Anlauf, loslassen zum Rutschen", "hold for the run-up, release to slide"),
    duel: true,
    records: [],
    create: (o) => new Rutschruepel(o),
  },
  {
    id: "mondmoebel",
    name: "Mondmöbel",
    text: t("Umzug auf dem Mond. Setz Sofa, Klavier und Badewanne sanft auf die Stellplätze, bevor der Sprit ausgeht. Schmale Plätze haben mehr Sterne und bringen mehr Punkte, butterweiche Landungen zählen doppelt. Bei einem Ausrufezeichen bist du zu schnell. Ab dem dritten Umzug fliegen Meteoriten.", "Moving day on the moon. Set sofa, piano and bathtub down gently on the pads before you run out of fuel. Narrow pads have more stars and give more points, and feather-soft landings count double. An exclamation mark means you're too fast. From the third move on, watch out for meteorites."),
    one: t("Allein umziehen", "Move alone"),
    two: t("Um die Wette liefern", "Race each other"),
    stick: t("hoch gibt Schub, links und rechts steuern", "up for thrust, left and right to steer"),
    fire: t("Notbremse: viel Schub, kostet viel Sprit", "emergency brake: lots of thrust, burns lots of fuel"),
    duel: false,
    records: [1, 2],
    create: (o) => new Mondmoebel(o),
  },
  {
    id: "krapfenkrach",
    name: "Krapfenkrach",
    text: t("Zwei Bäcker, eine Backstube, viel zu volle Krapfen. Leg sie ab und lauf: Sie platzen und spritzen Marmelade in alle vier Richtungen. Das räumt Mehlsäcke weg, darin stecken mehr Krapfen, mehr Marmelade, Rollschuhe und das Nudelholz zum Wegschubsen. Nach einer Weile wird der Platz eng. Wer zuerst 5 Runden sauber bleibt, gewinnt.", "Two bakers, one bakery, far too much filling. Drop your doughnuts and run: they burst and squirt jam in all four directions. That clears flour sacks, which hide more doughnuts, more jam, roller skates and the rolling pin for shoving. After a while, space gets tight. First to stay clean for 5 rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("laufen; mit Nudelholz gegen Krapfen laufen schubst sie weg", "walk; with the rolling pin, walk into doughnuts to shove them"),
    fire: t("Krapfen ablegen", "drop a doughnut"),
    duel: true,
    records: [],
    create: (o) => new Krapfenkrach(o),
  },
  {
    id: "porzellanpanik",
    name: "Porzellanpanik",
    text: t("Ein Flummi im Geschirrschrank. Halte ihn mit dem Tablett in der Luft, bis kein Teller mehr heil ist. Am Rand des Tabletts fliegt er flacher weg. Schüsseln brauchen zwei Treffer, Pfannen halten alles aus. Fang auf, was herausfällt: breites Tablett, Honig, drei Flummis, Erbsenkanone und mehr.", "A bouncy ball in the china cabinet. Keep it up with your tray until not a single plate is left. It flies off flatter from the edge of the tray. Bowls take two hits, pans take anything. Catch what falls out: a wide tray, honey, three balls, a pea cannon and more."),
    one: t("Allein im Porzellanladen", "Alone in the china shop"),
    two: t("Zusammen mit zwei Tabletts", "Together with two trays"),
    stick: t("Tablett nach links und rechts schieben", "slide the tray left and right"),
    fire: t("Flummi loslassen, mit Erbsenkanone schießen", "release the ball, shoot with the pea cannon"),
    duel: false,
    records: [1, 2],
    create: (o) => new Porzellanpanik(o),
  },
];
