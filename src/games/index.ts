import { t } from "../i18n";
import type { Game, GameOptions } from "../game";
import { Dachschaden } from "./dachschaden";
import { Flatterzank } from "./flatterzank";
import { Kettenknall } from "./kettenknall";
import { Knoedelkanone } from "./knoedelkanone";
import { Krapfenkrach } from "./krapfenkrach";
import { Kroetenwanderung } from "./kroetenwanderung";
import { Maehdrama } from "./maehdrama";
import { Mondmoebel } from "./mondmoebel";
import { Mottenkugel } from "./mottenkugel";
import { Nummernnatter } from "./nummernnatter";
import { Porzellanpanik } from "./porzellanpanik";
import { Querschlaeger } from "./querschlaeger";
import { Rasenrowdys } from "./rasenrowdys";
import { Rutschruepel } from "./rutschruepel";
import { Watschentennis } from "./watschentennis";
import { Weltraumschrott } from "./weltraumschrott";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama" | "nummernnatter" | "rutschruepel" | "mondmoebel" | "krapfenkrach" | "porzellanpanik" | "knoedelkanone" | "rasenrowdys" | "flatterzank" | "kroetenwanderung" | "dachschaden" | "watschentennis" | "weltraumschrott";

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
  {
    id: "knoedelkanone",
    name: "Knödelkanone",
    text: t("Zwei Burgen, ein Berg dazwischen und Kanonen voller Knödel. Reihum Winkel und Kraft wählen und dabei auf den Wind achten. Jeder Treffer reißt Löcher in Berg und Burg. Riesenknödel graben tiefer, Dreierlei teilt sich im Flug. Nach drei Schäden fällt die Burg, wer zuerst 3 Runden hat, gewinnt.", "Two castles, a mountain in between, and cannons full of dumplings. Take turns choosing angle and power, and mind the wind. Every hit tears holes in mountain and castle. Giant dumplings dig deeper, triples split in flight. A castle falls after three points of damage, first to 3 rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("hoch und runter: Winkel der Kanone", "up and down: angle of the cannon"),
    fire: t("halten zum Laden, loslassen zum Schießen", "hold to charge, release to shoot"),
    duel: true,
    records: [],
    create: (o) => new Knoedelkanone(o),
  },
  {
    id: "rasenrowdys",
    name: "Rasenrowdys",
    text: t("Zwei Aufsitzmäher rasen vier Runden durch den Garten. Im hohen Gras wird es zäh, auf Ölpfützen drehst du dich im Kreis, Kanister bringen einen Turbo mehr. Rempeln ist erlaubt. Wer zuerst 3 Rennen auf den fünf Strecken gewinnt, ist Rasenkönig.", "Two ride-on mowers race four laps around the garden. Tall grass slows you down, oil puddles spin you around, and gas cans add another turbo. Bumping is allowed. First to win 3 races on the five tracks rules the lawn."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("lenken; hoch gibt Gas, runter bremst; mit Stick einfach in Fahrtrichtung ziehen", "steer; up is gas, down is brake; with a stick, just point where you want to go"),
    fire: t("Turbo zünden", "fire the turbo"),
    duel: true,
    records: [],
    create: (o) => new Rasenrowdys(o),
  },
  {
    id: "flatterzank",
    name: "Flatterzank",
    text: t("Nachts fallen Krähen in den Hühnerstall ein. Flattere über sie und lande ihnen auf dem Kopf, denn wer höher ist, gewinnt. Sammle ihre Eier ein, bevor daraus noch flinkere Krähen schlüpfen. Und fall nicht in den Teich, dort wartet der Hecht.", "Crows raid the henhouse at night. Flutter above them and land on their heads, because whoever is higher wins. Collect their eggs before even quicker crows hatch. And don't fall into the pond, the pike is waiting."),
    one: t("Allein gegen die Krähen", "Alone against the crows"),
    two: t("Zusammen, Zanken erlaubt", "Together, squabbling allowed"),
    stick: t("nach links und rechts fliegen", "fly left and right"),
    fire: t("flattern, jeder Druck ein Flügelschlag", "flutter, one wingbeat per press"),
    duel: false,
    records: [1, 2],
    create: (o) => new Flatterzank(o),
  },
  {
    id: "kroetenwanderung",
    name: "Krötenwanderung",
    text: t("Bring deine Kröten über die Straße und den Bach in ihre Teiche. Auf der Straße zählt jede Lücke, auf dem Wasser tragen dich Stämme, Boote und Seerosen, die manchmal abtauchen. Die Fliege im Teich bringt Extrapunkte, 3000 Punkte ein Extraleben.", "Get your toads across the road and the stream into their ponds. On the road every gap counts, on the water you ride logs, boats and lily pads that sometimes dive. The fly in a pond gives bonus points, 3000 points an extra life."),
    one: t("Allein über die Straße", "Alone across the road"),
    two: t("Um die Wette", "Race each other"),
    stick: t("in vier Richtungen hüpfen", "hop in four directions"),
    fire: t("Weitsprung über zwei Felder", "long jump over two squares"),
    duel: false,
    records: [1, 2],
    create: (o) => new Kroetenwanderung(o),
  },
  {
    id: "dachschaden",
    name: "Dachschaden",
    text: t("Oben klafft ein Loch im Dach, und davor sitzt ein Marder, der Regentonnen herunterrollt. Klettere die Leitern hinauf, spring über die Tonnen und flick das Loch, bevor der Zeitbonus schmilzt. Mit dem Besen fegst du Tonnen einfach weg.", "There's a hole in the roof, and a marten guards it by rolling rain barrels down. Climb the ladders, jump the barrels and patch the hole before the time bonus melts away. With the broom you simply sweep barrels aside."),
    one: t("Allein aufs Dach", "Alone on the roof"),
    two: t("Um die Wette nach oben", "Race to the top"),
    stick: t("laufen; hoch und runter klettert auf Leitern", "walk; up and down climbs ladders"),
    fire: t("springen", "jump"),
    duel: false,
    records: [1, 2],
    create: (o) => new Dachschaden(o),
  },
  {
    id: "watschentennis",
    name: "Watschentennis",
    text: t("Zwei Bratpfannen, ein Spiegelei. Schlag es dem anderen um die Ohren, am Pfannenrand fliegt es schräger weg, mit einer Watsche viel schneller. Auf dem Tisch warten große Pfannen, ein zweites Ei und Pfeffer. Wer zuerst 7 Punkte hat, gewinnt.", "Two frying pans, one fried egg. Whack it past the other cook. It flies off at an angle from the edge of the pan, and much faster with a slap. Big pans, a second egg and pepper are waiting on the table. First to 7 points wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("Pfanne bewegen, auch ein Stück nach vorn", "move the pan, a little way forward too"),
    fire: t("Watsche: kurz vor dem Treffer drücken", "slap: press just before you hit"),
    duel: true,
    records: [],
    create: (o) => new Watschentennis(o),
  },
  {
    id: "weltraumschrott",
    name: "Weltraumschrott",
    text: t("Die Müllabfuhr räumt im All auf. Kühlschränke und Satelliten zerfallen in Fernseher und Reifen, die in Dosen und Schrauben. Der Bildrand führt auf die andere Seite. Schild, Fächerschuss und Magnet helfen, der Schrottpirat nicht. 5000 Punkte bringen ein Extraleben.", "The garbage crew cleans up space. Fridges and satellites break into TVs and tires, and those into cans and screws. The edge of the screen leads to the other side. Shield, fan shot and magnet help, the scrap pirate doesn't. 5000 points give an extra life."),
    one: t("Allein im All", "Alone in space"),
    two: t("Zusammen aufräumen", "Clean up together"),
    stick: t("drehen; hoch gibt Schub, runter bremst; mit Stick in Flugrichtung ziehen", "turn; up is thrust, down is brake; with a stick, point where you want to fly"),
    fire: t("schießen", "shoot"),
    duel: false,
    records: [1, 2],
    create: (o) => new Weltraumschrott(o),
  },
];
