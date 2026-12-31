import { t } from "../i18n";
import type { Game, GameOptions } from "../game";
import { Dachschaden } from "./dachschaden";
import { Flatterzank } from "./flatterzank";
import { Gartenzwergkrieg } from "./gartenzwergkrieg";
import { Kaffeefahrt } from "./kaffeefahrt";
import { Kanalratten } from "./kanalratten";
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
import { Schafskoepfe } from "./schafskoepfe";
import { Tunnelblick } from "./tunnelblick";
import { Watschentennis } from "./watschentennis";
import { Weltraumschrott } from "./weltraumschrott";
import { Wuchtbrumme } from "./wuchtbrumme";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama" | "nummernnatter" | "rutschruepel" | "mondmoebel" | "krapfenkrach" | "porzellanpanik" | "knoedelkanone" | "rasenrowdys" | "flatterzank" | "kroetenwanderung" | "dachschaden" | "watschentennis" | "weltraumschrott" | "schafskoepfe" | "gartenzwergkrieg" | "wuchtbrumme" | "tunnelblick" | "kanalratten" | "kaffeefahrt";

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
    text: t("Ein Mottenschwarm rückt auf deine Pullover vor, Reihe um Reihe tiefer. Je weniger Motten, desto schneller. Zehn Schwärme mit Pelzmotten, Sturzmotten und der Obermotte ziehen durch fünf Zimmer. Fang auf, was herunterfällt: Schirm, Riesenkugeln, Lavendel und mehr. Die Glühbirne bringt Extrapunkte, 1500 Punkte ein Extraleben. Sind die Motten unten, ist es vorbei.", "A swarm of moths marches down on your sweaters, row by row. The fewer there are left, the faster they get. Ten swarms with furry moths, diving moths and the boss moth move through five rooms. Catch what falls down: an umbrella, giant mothballs, lavender and more. The light bulb gives bonus points, 1500 points an extra life. Once the moths reach the bottom, it's over."),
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
    text: t("Zwei Cowboys, eine Wüste, jeder hat nur eine Kugel in der Luft. Sie prallt an Zaun, Boden und Hindernissen ab und trägt die Farbe des Schützen. Die eigene tut dir nichts. 32 Schauplätze, in der Mitte Kisten mit dreizehn Extras: Stern, Fächerschuss, Dynamit, Splitterkugeln, Bratpfanne und mehr. Vorsicht vor Pulverfässern, Zügen und Geysiren! Wer zuerst 10 Punkte hat, gewinnt.", "Two cowboys, one desert, and only one bullet each in the air. It bounces off the fence, the ground and obstacles and has its shooter's color. Your own can't hurt you. 32 places, with crates in the middle holding thirteen extras: a star, a fan shot, dynamite, splitting bullets, a frying pan and more. Watch out for powder kegs, trains and geysers! First to 10 points wins."),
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
    text: t("Panzerduell zwischen Mauern. Jeder hat bis zu zwei Granaten in der Luft, sie prallen dreimal ab. Wer getroffen wird, schleudert davon. Zweimal je Partie wechselt der Schauplatz, sechzehn gibt es, mit Eis, Morast und Pulverfässern. Ziegel lassen sich zerschießen, über Wasser fliegen nur Granaten. Kisten bringen neun Extras: Schild, Turbo, Lenkraketen, Abrissgranaten und mehr. Nach 2:16 Minuten gewinnen die meisten Treffer.", "A tank duel between walls. Each tank can have two shells in the air, and they bounce three times. Whoever gets hit is sent spinning. The scene changes twice per match, and there are sixteen, with ice, mud and powder kegs. Bricks can be shot to pieces, and only shells cross water. Crates bring nine extras: a shield, turbo, homing rockets, wrecking shells and more. After 2:16 minutes, the most hits win."),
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
    text: t("Mäh den ganzen Heckengarten, bevor die Maulwürfe deinen Rasenmäher erwischen. Eine Gießkanne in der Ecke macht sie kurz wasserscheu, dann fängst du sie. Links geht es hinaus und rechts wieder herein. Benzin, Dünger und Baldrian helfen, der Gartenzwerg bringt Finderlohn. Ab dem dritten Garten: Vorsicht, Wildschwein!", "Mow the whole hedge garden before the moles catch your mower. A watering can in the corner makes them shy of water for a while, so you can catch them. Leave on the left and you come back in on the right. Petrol, fertilizer and valerian help, and the garden gnome pays a finder's fee. From the third garden on, beware of the wild boar!"),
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
    text: t("Friss die Nummern von 1 bis 9 der Reihe nach. Jede macht dich um so viele Glieder länger, danach geht es schneller auf einem neuen Feld mit Mauern und Tunneln weiter. Beiß weder dich noch die Wand, auf Leicht ist der Rand offen. Jede Nummer zählt als Punkte. Schere, Schnecke, Apfel und Geist helfen. Zu zweit hat jeder 5 Leben, wer sie zuerst verliert, ist raus.", "Eat the numbers from 1 to 9 in order. Each one makes you that many segments longer, then it goes on, faster, on a new board with walls and tunnels. Don't bite yourself or the wall; on Easy the edges are open. Each number counts as points. Scissors, snail, apple and ghost help. With two players, you each have 5 lives; whoever runs out first loses."),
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
    text: t("Zwei Pinguine, elf Eisschollen, kein Benehmen. Nimm Anlauf und rutsch den anderen auf dem Bauch ins Wasser, aber nicht selbst hinterher. Das Eis schmilzt vom Rand her, Risse warnen dich, auch vor Orcas. Fisch macht schwer, Steigeisen geben Halt, und Schneebälle schubsen. Wer zuerst 5 Runden trocken bleibt, gewinnt.", "Two penguins, eleven ice floes, no manners. Take a run-up and belly-slide the other one into the water, but don't follow them in. The ice melts from the edges, and cracks warn you, even of orcas. Fish makes you heavy, crampons give you grip, and snowballs shove. First to stay dry for 5 rounds wins."),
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
    text: t("Umzug auf dem Mond, auf dem Mars und noch weiter draußen. Setz Sofa, Klavier und Badewanne sanft auf die Stellplätze, bevor der Sprit ausgeht. Schmale Plätze haben mehr Sterne und bringen mehr Punkte, butterweiche Landungen zählen doppelt. Bei einem Ausrufezeichen bist du zu schnell. An Ballons hängen Extras. Ab dem dritten Umzug fliegen Meteoriten, später kommen Lava und ein Ufo dazu.", "Moving day on the moon, on Mars and further out. Set sofa, piano and bathtub down gently on the pads before you run out of fuel. Narrow pads have more stars and give more points, and feather-soft landings count double. An exclamation mark means you're too fast. Balloons carry extras. From the third move on, watch out for meteorites, and later for lava and a UFO."),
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
    text: t("Zwei Bäcker, zwölf Backstuben, viel zu volle Krapfen. Leg sie ab und lauf: Sie platzen und spritzen Marmelade in alle vier Richtungen. Das räumt Säcke und Kisten weg, darin stecken sieben Extras, etwa mehr Krapfen, Rollschuhe, Nudelholz, Chili und Schürze. Dazu kommen Laufbänder, Zuckerguss, Speisenaufzüge und Kessel, die überkochen. Nach einer Weile wird der Platz eng. Wer zuerst 5 Runden sauber bleibt, gewinnt.", "Two bakers, twelve bakeries, far too much filling. Drop your doughnuts and run: they burst and squirt jam in all four directions. That clears sacks and crates, which hide seven extras such as more doughnuts, roller skates, the rolling pin, chili and an apron. There are also conveyor belts, icing, dumbwaiters and kettles that boil over. After a while, space gets tight. First to stay clean for 5 rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("laufen; mit Nudelholz oder auf Zuckerguss gegen Krapfen laufen schubst sie weg", "walk; with the rolling pin or on icing, walk into doughnuts to shove them"),
    fire: t("Krapfen ablegen", "drop a doughnut"),
    duel: true,
    records: [],
    create: (o) => new Krapfenkrach(o),
  },
  {
    id: "porzellanpanik",
    name: "Porzellanpanik",
    text: t("Ein Flummi im Geschirrschrank. Halte ihn mit dem Tablett in der Luft, bis kein Teller mehr heil ist. Am Rand des Tabletts fliegt er flacher weg. 20 Schränke: Schüsseln brauchen zwei Treffer, Pfannen halten fast alles aus, Schnellkochtöpfe explodieren. Fang auf, was herausfällt: breites Tablett, Honig, drei Flummis, Erbsenkanone, Eisenflummi und mehr, nur nicht die Seife.", "A bouncy ball in the china cabinet. Keep it up with your tray until not a single plate is left. It flies off flatter from the edge of the tray. 20 cabinets: bowls take two hits, pans take almost anything, pressure cookers explode. Catch what falls out: a wide tray, honey, three balls, a pea cannon, an iron ball and more, just not the soap."),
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
    text: t("Zwei Burgen, ein Berg dazwischen und Kanonen voller Knödel, in acht Gegenden von der Alm bis zum Mond. Reihum Winkel und Kraft wählen und auf den Wind achten. Sechs Sorten: Manche graben tief, teilen sich, hüpfen oder bohren sich durch den Berg. Im Ballon steckt ein Topfdeckel, der einen Treffer abhält. Nach drei Schäden fällt die Burg, wer zuerst 3 Runden hat, gewinnt.", "Two castles, a mountain in between, and cannons full of dumplings, in eight places from the Alps to the Moon. Take turns choosing angle and power, and mind the wind. Six kinds: some dig deep, split, bounce or drill through the mountain. The balloon holds a pot lid that blocks one hit. A castle falls after three points of damage, first to 3 rounds wins."),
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
    text: t("Zwei Aufsitzmäher rasen vier Runden durch den Garten. Im hohen Gras wird es zäh, auf Öl und Bananenschalen drehst du dich im Kreis, Maulwurfshügel bremsen. Kanister bringen einen Turbo mehr, Monsterreifen pflügen durch alles, und die Schanze lässt dich fliegen. Rempeln ist erlaubt. Wer zuerst 3 Rennen auf den zehn Strecken gewinnt, ist Rasenkönig.", "Two ride-on mowers race four laps around the garden. Tall grass slows you down, oil and banana peels spin you around, molehills stop you short. Gas cans add another turbo, monster tires plow through anything, and the ramp sends you flying. Bumping is allowed. First to win 3 races on the ten tracks rules the lawn."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("lenken; hoch gibt Gas, runter bremst; mit Stick einfach in Fahrtrichtung ziehen", "steer; up is gas, down is brake; with a stick, just point where you want to go"),
    fire: t("Turbo zünden oder Bananenschale fallen lassen", "fire the turbo or drop the banana peel"),
    duel: true,
    records: [],
    create: (o) => new Rasenrowdys(o),
  },
  {
    id: "flatterzank",
    name: "Flatterzank",
    text: t("Nachts fallen Krähen in den Hühnerstall ein, und nicht nur dort: Acht Orte warten, mit Eis, morschen Brettern und Aufwind. Flattere über sie und lande ihnen auf dem Kopf, denn wer höher ist, gewinnt. Sammle ihre Eier ein, bevor daraus noch flinkere Krähen schlüpfen. Die Elster trägt Extras, Trödler holt der Uhu. Und fall nicht in den Teich, dort wartet der Hecht.", "Crows raid the henhouse at night, and not only there: eight places await, with ice, rotten boards and updrafts. Flutter above them and land on their heads, because whoever is higher wins. Collect their eggs before even quicker crows hatch. The magpie carries extras, and the owl comes for dawdlers. And don't fall into the pond, the pike is waiting."),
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
    text: t("Bring deine Kröten über die Straße und den Bach in ihre Teiche, durch alle Jahreszeiten, bei Tag und bei Nacht. Auf der Straße zählt jede Lücke, auf dem Wasser tragen dich Stämme, Boote, Eisschollen und Seerosen, die manchmal abtauchen. Helm, Schwimmreifen, Ampel und Krone helfen. Wer auf der Wiese trödelt, den holt der Storch. Die Fliege im Teich bringt Extrapunkte, 3000 Punkte ein Extraleben.", "Get your toads across the road and the stream into their ponds, through all the seasons, by day and by night. On the road every gap counts, on the water you ride logs, boats, ice floes and lily pads that sometimes dive. Helmet, swim ring, traffic light and crown help. Dawdle on the grass and the stork gets you. The fly in a pond gives bonus points, 3000 points an extra life."),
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
    text: t("Oben klafft ein Loch im Dach, und davor sitzt ein Marder, der Regentonnen herunterrollt. Klettere die Leitern hinauf, spring über Tonnen, Katzen und Lücken und flick das Loch, bevor der Zeitbonus schmilzt. Mit dem Besen fegst du alles einfach weg, der Helm fängt einen Treffer ab, und eine Wurst lenkt den Marder ab.", "There's a hole in the roof, and a marten guards it by rolling rain barrels down. Climb the ladders, jump barrels, cats and gaps, and patch the hole before the time bonus melts away. With the broom you simply sweep everything aside, the helmet takes one hit, and a sausage distracts the marten."),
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
    text: t("Zwei Bratpfannen, ein Spiegelei. Schlag es dem anderen um die Ohren, am Pfannenrand fliegt es schräger weg, mit einer Watsche viel schneller. Alle zwei Punkte wird umgedeckt: acht Tische mit Bierkrügen, Nudelholz, Honig oder Zaubertöpfen. Dazu sechs Extras, vom zweiten Ei bis zum klebrigen Käse. Wer zuerst 7 Punkte hat, gewinnt.", "Two frying pans, one fried egg. Whack it past the other cook. It flies off at an angle from the edge of the pan, and much faster with a slap. The table changes every two points: eight of them, with beer mugs, a rolling pin, honey or magic pots. Plus six extras, from a second egg to sticky cheese. First to 7 points wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("Pfanne bewegen, auch ein Stück nach vorn", "move the pan, a little way forward too"),
    fire: t("Watsche: kurz vor dem Treffer drücken; schießt auch das Ei vom Käse ab", "slap: press just before you hit; also launches the egg off the cheese"),
    duel: true,
    records: [],
    create: (o) => new Watschentennis(o),
  },
  {
    id: "weltraumschrott",
    name: "Weltraumschrott",
    text: t("Die Müllabfuhr räumt im All auf, in acht Sektoren vom Ringplaneten bis zum Schwarzen Loch. Kühlschränke und Satelliten zerfallen in Fernseher und Reifen, die in Dosen und Schrauben. Der Bildrand führt auf die andere Seite. Schild, Abrissbirne, Zielsucher und mehr helfen, Giftfässer und Schrottpiraten nicht. Und rette die Kuh! 5000 Punkte bringen ein Extraleben.", "The garbage crew cleans up space, in eight sectors from the ringed planet to the black hole. Fridges and satellites break into TVs and tires, and those into cans and screws. The edge of the screen leads to the other side. Shield, wrecking ball, homing shots and more help, toxic barrels and scrap pirates don't. And save the cow! 5000 points give an extra life."),
    one: t("Allein im All", "Alone in space"),
    two: t("Zusammen aufräumen", "Clean up together"),
    stick: t("drehen; hoch gibt Schub, runter bremst; mit Stick in Flugrichtung ziehen", "turn; up is thrust, down is brake; with a stick, point where you want to fly"),
    fire: t("schießen", "shoot"),
    duel: false,
    records: [1, 2],
    create: (o) => new Weltraumschrott(o),
  },
  {
    id: "schafskoepfe",
    name: "Schafsköpfe",
    text: t("Eine Schafherde trottet stur geradeaus, auch in den Abgrund: Verteil Berufe, damit genug Schafe heil im Stall ankommen. Sie graben, hacken, klettern, bauen Brücken, schweben am Schirm oder halten die anderen auf. Hüte dich vor Wolf, Teich und Elektrozaun, den ein Schalter abstellt. Ist alles vergeben, hetzt der Hund die Herde. Vierzehn Weiden, drei Runden. Zu zweit hört jedes Schaf nur auf den Hirten seiner Farbe.", "A flock of sheep plods straight ahead, even off a cliff: hand out jobs so that enough of them reach the barn safely. They dig, hack, climb, build bridges, float on umbrellas or hold the others back. Beware of the wolf, the pond and the electric fence, which a switch turns off. Once every job is done, let the dog hurry the flock. Fourteen pastures, three rounds. With two players, each sheep only obeys the shepherd of its colour."),
    one: t("Allein mit der Herde", "Alone with the flock"),
    two: t("Zusammen, zwei Hirten", "Together, two shepherds"),
    stick: t("Hand bewegen, antippen springt zum nächsten Schaf", "move the hand, tap to jump to the next sheep"),
    fire: t("kurz: Beruf vergeben, halten: Beruf, Hund oder Glocke wählen", "tap: hand out the job, hold: choose a job, the dog or the bell"),
    duel: false,
    records: [1, 2],
    create: (o) => new Schafskoepfe(o),
  },
  {
    id: "gartenzwergkrieg",
    name: "Gartenzwergkrieg",
    text: t("Zwei Trupps zu je drei Gartenzwergen beschießen sich reihum mit Gießkannen, Kartoffeln und bissigem Gartengerät. Lauf und hüpf durch Höhlen und über Brücken, wähl eine von neun Waffen, ziel und halte Feuer für mehr Wucht. Danach schnell in Deckung! Pakete bringen Herzen, Kochtopf, Kaffee und Waffen. Der Teich ist tödlich und steigt bald. Wer zuerst zwei Runden holt, gewinnt.", "Two squads of three garden gnomes take turns blasting each other with watering cans, potatoes and vicious garden tools. Walk and hop through caves and over bridges, pick one of nine weapons, aim, and hold fire for more power. Then run for cover! Crates bring hearts, a cooking pot, coffee and weapons. The pond is deadly and soon starts to rise. First to win two rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("laufen, zielen, Waffe wählen", "walk, aim, pick a weapon"),
    fire: t("tippen: hüpfen, halten: laden und schießen", "tap to hop, hold to charge and shoot"),
    duel: true,
    records: [],
    create: (o) => new Gartenzwergkrieg(o),
  },
  {
    id: "wuchtbrumme",
    name: "Wuchtbrumme",
    text: t("Hummeln spielen Fußball im Blumenbeet, mit Bande und fiesen Fouls. Tippen passt zum Mitspieler, Halten lädt den Wuchtschuss, und wer den Ball nicht hat, rempelt. Zwei kurze Halbzeiten auf zwei von zehn Plätzen, vom Kürbisfeld über die Eisfläche bis zur drehenden Schallplatte. Nektar macht schnell, Honig klebt vor dem Tor, der Tormann schläft auch mal ein, und wer trödelt, dem frisst der Frosch den Ball weg.", "Bumblebees play soccer in the flower bed, with walls to bounce off and nasty fouls. Tap to pass to a teammate, hold to charge a power shot, and barge into others when you don't have the ball. Two short halves on two of ten pitches, from the pumpkin patch and the ice rink to a spinning record. Nectar makes you fast, honey clogs the goalmouth, the keeper may doze off, and if you dawdle, the frog eats the ball."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("fliegen und zielen", "fly and aim"),
    fire: t("tippen: passen, halten: schießen, ohne Ball: rempeln", "tap: pass, hold: shoot, without the ball: tackle"),
    duel: true,
    records: [],
    create: (o) => new Wuchtbrumme(o),
  },
  {
    id: "tunnelblick",
    name: "Tunnelblick",
    text: t("Zwei Maulwürfe graben sich durch die dunkle Erde und jagen einander fast blind. Jeder sieht nur, was im Licht seiner Helmlampe liegt; Wellen am Bildrand verraten, wo der andere gräbt oder schießt. Graben und Schießen kosten Energie, im eigenen Bau wird getankt und geheilt. Zehn Karten vom Gemüsegarten bis zum Vulkan, acht vergrabene Extras. Wer zuerst drei Runden gewinnt, siegt.", "Two moles dig through the dark earth, hunting each other almost blind. You only see what your helmet lamp lights up; ripples at the edge of the picture reveal where the other one is digging or shooting. Both cost energy, and your own burrow refuels and heals you. Ten maps from vegetable patch to volcano, eight buried extras. First to win three rounds wins the match."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    stick: t("graben und laufen", "dig and run"),
    fire: t("schießen, Extra einsetzen", "shoot, use extra"),
    duel: true,
    records: [],
    create: (o) => new Tunnelblick(o),
  },
  {
    id: "kanalratten",
    name: "Kanalratten",
    text: t("Leg Rohre zum Ausguss, bevor das Abwasser losfließt. Oben oder links siehst du die nächsten fünf Stücke, die Zahl daneben sagt, wie viele noch fehlen. Steht der Weg, rauscht das Wasser hindurch. Umwege, Goldrohre, Kreuzungen und die Badeente bringen Extrapunkte. Verjag das Krokodil, ehe es ein Rohr frisst! Vierzehn Kanäle vom Badezimmer bis zum Goldenen Klo.", "Lay pipes to the drain before the sewage starts to flow. The next five pieces are shown at the top or left, and the number beside them tells you how many are still missing. Once the route is complete, the water rushes through. Detours, golden pipes, crossings and the rubber duck earn extra points. Chase off the crocodile before it eats a pipe! Fourteen canals, from the bathroom to the Golden Loo."),
    one: t("Allein im Kanal", "Alone in the sewer"),
    two: t("Um die Wette", "Race each other"),
    stick: t("Feld wählen", "choose a square"),
    fire: t("Rohr legen oder ersetzen", "lay or replace a pipe"),
    duel: false,
    records: [1, 2],
    create: (o) => new Kanalratten(o),
  },
  {
    id: "kaffeefahrt",
    name: "Kaffeefahrt",
    text: t("Ein Reisebus springt über Dächer und Schluchten, und die Pensionisten sollen sitzen bleiben. Zehn Etappen führen von der Alm bis zum Mond. Wer hart landet, verliert Fahrgäste, sie segeln am Regenschirm davon und lassen sich wieder einfangen. Am Kaffeehaus zählt jeder Kopf. Heizdecke, Kaffeekanne und Raketenstuhl helfen, der Teppichhändler nicht: Den vertreibt nur die Hupe.", "A tour bus jumps over roofs and ravines, and the pensioners should stay in their seats. Ten stages lead from the alpine pasture to the moon. Land hard and you lose passengers: they sail off under umbrellas, but you can catch them again. Every head counts at the coffee house. Heated blanket, coffee pot and rocket chair help; the carpet seller does not, and only the horn drives him away."),
    one: t("Allein am Steuer", "Alone at the wheel"),
    two: t("Um die Wette", "Race each other"),
    stick: t("links bremsen, rechts Gas, runter ducken, hoch hupen", "left to brake, right to speed up, down to duck, up to honk"),
    fire: t("springen, länger halten = höher; in der Luft noch einmal: Schirme auf", "jump, hold to go higher; press again in the air to open umbrellas"),
    duel: false,
    records: [1, 2],
    create: (o) => new Kaffeefahrt(o),
  },
];
