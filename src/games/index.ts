import { t } from "../i18n";
import type { Game, GameOptions } from "../game";
import { Almabtrieb } from "./almabtrieb";
import { Dachschaden } from "./dachschaden";
import { Flatterzank } from "./flatterzank";
import { Flipperl } from "./flipperl";
import { Gartenzwergkrieg } from "./gartenzwergkrieg";
import { Kaffeefahrt } from "./kaffeefahrt";
import { Kanalratten } from "./kanalratten";
import { Kellergeister } from "./kellergeister";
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
import { Schneckenpost } from "./schneckenpost";
import { Seilschaft } from "./seilschaft";
import { Strudelsturz } from "./strudelsturz";
import { Tunnelblick } from "./tunnelblick";
import { Watschentennis } from "./watschentennis";
import { Weltraumschrott } from "./weltraumschrott";
import { Wirtshausrunde } from "./wirtshausrunde";
import { Wuchtbrumme } from "./wuchtbrumme";

export type GameId = "mottenkugel" | "querschlaeger" | "kettenknall" | "maehdrama" | "nummernnatter" | "rutschruepel" | "mondmoebel" | "krapfenkrach" | "porzellanpanik" | "knoedelkanone" | "rasenrowdys" | "flatterzank" | "kroetenwanderung" | "dachschaden" | "watschentennis" | "weltraumschrott" | "schafskoepfe" | "gartenzwergkrieg" | "wuchtbrumme" | "tunnelblick" | "kanalratten" | "kaffeefahrt" | "strudelsturz" | "kellergeister" | "seilschaft" | "almabtrieb" | "wirtshausrunde" | "flipperl" | "schneckenpost";

/** Zu zweit: gegeneinander, zusammen oder um die Wette, jeder für sich auf Punkte. */
export type Pairing = "gegen" | "zusammen" | "wette";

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
  pairing: Pairing;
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
    pairing: "zusammen",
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
    pairing: "gegen",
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
    pairing: "gegen",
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
    pairing: "wette",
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
    pairing: "gegen",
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
    pairing: "gegen",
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
    pairing: "wette",
    stick: t("hoch gibt Schub, links und rechts steuern", "up for thrust, left and right to steer"),
    fire: t("Notbremse: viel Schub, kostet viel Sprit", "emergency brake: lots of thrust, burns lots of fuel"),
    duel: false,
    records: [1, 2],
    create: (o) => new Mondmoebel(o),
  },
  {
    id: "krapfenkrach",
    name: "Krapfenkrach",
    text: t("Zwei Bäcker, zwölf Backstuben, viel zu volle Krapfen. Leg sie ab und lauf: Sie platzen und spritzen Marmelade in alle vier Richtungen. Das räumt Säcke und Kisten weg, dahinter kommt nichts an. Darin stecken mehr Krapfen, mehr Reichweite oder ein Totenkopf: Der macht zehn Sekunden krank, und das ist ansteckend. Dazu kommen Laufbänder, Zuckerguss, Speisenaufzüge und Kessel, die überkochen. Nach einer Weile wird der Platz eng. Wer zuerst 5 Runden sauber bleibt, gewinnt.", "Two bakers, twelve bakeries, far too much filling. Drop your doughnuts and run: they burst and squirt jam in all four directions. That clears sacks and crates, but nothing gets past them. They hide more doughnuts, longer range or a skull, which makes you ill for ten seconds, and it is contagious. There are also conveyor belts, icing, dumbwaiters and kettles that boil over. After a while, space gets tight. First to stay clean for 5 rounds wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    pairing: "gegen",
    stick: t("laufen; auf Zuckerguss schubst du Krapfen weg, wenn du dagegenläufst", "walk; on icing, walk into doughnuts to shove them"),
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
    pairing: "zusammen",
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
    pairing: "gegen",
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
    pairing: "gegen",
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
    pairing: "zusammen",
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
    pairing: "wette",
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
    pairing: "wette",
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
    pairing: "gegen",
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
    pairing: "zusammen",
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
    pairing: "zusammen",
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
    pairing: "gegen",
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
    pairing: "gegen",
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
    pairing: "gegen",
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
    pairing: "wette",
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
    pairing: "wette",
    stick: t("links bremsen, rechts Gas, runter ducken, hoch hupen", "left to brake, right to speed up, down to duck, up to honk"),
    fire: t("springen, länger halten = höher; in der Luft noch einmal: Schirme auf", "jump, hold to go higher; press again in the air to open umbrellas"),
    duel: false,
    records: [1, 2],
    create: (o) => new Kaffeefahrt(o),
  },
  {
    id: "strudelsturz",
    name: "Strudelsturz",
    text: t("Zwei Konditoren, zwei Bleche, und der Teig fällt von oben. Dreh die Stücke und füll ganze Reihen, dann sind sie gebacken und weg, und der andere bekommt verbrannte Kruste. Reihen mit fünf gleichen Füllungen schicken gleich doppelt. Die Marillenbombe sprengt Löcher. Nach einer Weile glüht der Ofen, und bei beiden wächst Kruste nach. Wer überläuft, verliert das Blech, drei Bleche gewinnen.", "Two pastry chefs, two trays, and the dough drops from above. Turn the pieces and fill whole rows: they get baked and vanish, and your opponent gets burnt crust. Rows with five matching fillings send double. The apricot bomb blasts holes. After a while the oven glows and crust grows for both. Overflow and you lose the tray; three trays win."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    pairing: "gegen",
    stick: t("links und rechts schieben, runter schneller, hoch fallen lassen", "left and right to move, down to speed up, up to drop"),
    fire: t("Stück drehen", "turn the piece"),
    duel: true,
    records: [],
    create: (o) => new Strudelsturz(o),
  },
  {
    id: "kellergeister",
    name: "Kellergeister",
    text: t("Im Keller spukt es, aber du hast einen Staubsauger. Halte Feuer und saug bis zu vier Geister ein, lass los und schieß sie als Kugel durch den Keller. Jeder Geist, den die Kugel trifft, zählt doppelt so viel wie der vorige. Sechs Keller mit Schlurfern, Flitzern und tellerwerfenden Poltergeistern. Wer trödelt, bekommt Besuch vom Hausgeist, und den kann man nicht einsaugen.", "The cellar is haunted, but you have a vacuum cleaner. Hold fire to suck in up to four ghosts, then let go to shoot them through the cellar as a ball. Every ghost the ball hits counts twice as much as the last. Six cellars with shufflers, dashers and plate-throwing poltergeists. Dawdle and the house ghost pays a visit, and that one can't be sucked in."),
    one: t("Allein gegen alle", "Alone against them all"),
    two: t("Zusammen", "Together"),
    pairing: "zusammen",
    stick: t("laufen, hoch springen, runter durchs Brett fallen", "walk, up to jump, down to drop through a shelf"),
    fire: t("halten = saugen, loslassen = Geisterkugel schießen", "hold to suck, let go to shoot a ghost ball"),
    duel: false,
    records: [1, 2],
    create: (o) => new Kellergeister(o),
  },
  {
    id: "seilschaft",
    name: "Seilschaft",
    text: t("Zwei Bergsteiger, ein Seil, und von unten steigt der Nebel. Klettert von Band zu Band bis zum Gipfelkreuz. Wer festhält, steht wie angewurzelt und zieht den anderen am Seil herauf; wer baumelt, holt Schwung bis zum Edelweiß. Dazu kommen Eis, morscher Fels, Steinschlag und schubsende Gämsen. Allein klettert der Computer mit. Die Herzen teilt ihr euch.", "Two climbers, one rope, and the fog is rising. Climb from ledge to ledge up to the summit cross. Hold on and you stand firm and haul your partner up the rope; dangle and you can swing across to the edelweiss. Watch out for ice, crumbling rock, falling stones and pushy chamois. Alone, the computer climbs with you. You share your hearts."),
    one: t("Mit dem Computer", "With the computer"),
    two: t("Zusammen", "Together"),
    pairing: "zusammen",
    stick: t("gehen und am Seil schaukeln, hoch springen, runter fallen lassen", "walk and swing on the rope, up to jump, down to let go"),
    fire: t("festhalten und den anderen heraufziehen", "hold on and haul your partner up"),
    duel: false,
    records: [1, 2],
    create: (o) => new Seilschaft(o),
  },
  {
    id: "almabtrieb",
    name: "Almabtrieb",
    text: t("Eine Kuh, ein Raketenrucksack und ein Himmel voller Touristendrohnen. Spritz sie mit Milch ab, weich Selfiestangen und Blitzlicht aus und hol am Ende jeder Etappe den fliegenden Reisebus herunter. Milchkannen machen den Strahl stärker, Heu fängt einen Treffer ab, die Kuhglocke fegt den Himmel leer. Sechs Etappen von der Hochalm bis zum Almfest.", "A cow, a rocket backpack and a sky full of tourist drones. Spray them with milk, dodge selfie sticks and camera flashes, and bring down the flying tour bus at the end of each stage. Milk churns strengthen your jet, hay absorbs one hit, the cowbell sweeps the sky clean. Six stages from the high pasture to the alpine fair."),
    one: t("Allein gegen alle", "Alone against them all"),
    two: t("Zusammen", "Together"),
    pairing: "zusammen",
    stick: t("fliegen", "fly"),
    fire: t("Milch spritzen, gedrückt halten", "squirt milk, keep holding"),
    duel: false,
    records: [1, 2],
    create: (o) => new Almabtrieb(o),
  },
  {
    id: "wirtshausrunde",
    name: "Wirtshausrunde",
    text: t("Vier Theken, lauter durstige Gäste, und alle werden grantig. Schieb ihnen Kracherl oder Knödel zu, je nachdem, was in der Blase steht, ehe sie am Ende der Theke ankommen. Leeres Geschirr rutscht zurück, fang es auf! Wer ins Leere schiebt, hat Scherben. Wer das Trinkgeld einsteckt, bekommt Blasmusik, und alle tanzen. Sechs Wirtshäuser.", "Four counters, lots of hungry guests, and all of them getting grumpy. Slide them soda or dumplings, whichever their bubble shows, before they reach your end of the counter. Empty dishes slide back, so catch them! Slide one to nobody and it smashes. Pocket the tip and the brass band plays while everyone dances. Six inns."),
    one: t("Allein auf Punkte", "Alone for points"),
    two: t("Um die Wette", "Race each other"),
    pairing: "wette",
    stick: t("hoch und runter die Theke wechseln, links Kracherl, rechts Knödel", "up and down to change counter, left for soda, right for dumplings"),
    fire: t("über die Theke schieben", "slide it down the counter"),
    duel: false,
    records: [1, 2],
    create: (o) => new Wirtshausrunde(o),
  },
  {
    id: "flipperl",
    name: "Flipperl",
    text: t("Ein Flippertisch mit zwei Enden: Jede Kugel rollt zu dem, in dessen Hälfte sie liegt. Schlag sie mit deinen Fingern am Riesenrad vorbei ins Loch des anderen. Drei Lampen schalten ein Gitter ein, das dein Loch einmal verschließt. Nach genug Treffern an Gondeln und Pilzen kommt eine zweite Kugel. Wer zuerst 7 Punkte hat, gewinnt.", "A pinball table with two ends: every ball rolls toward whoever's half it is in. Flip it past the Ferris wheel and into your opponent's hole. Three lamps switch on a gate that closes your hole once. After enough hits on gondolas and mushrooms, a second ball appears. First to 7 points wins."),
    one: t("Gegen den Computer", "Against the computer"),
    two: t("Gegeneinander", "Against each other"),
    pairing: "gegen",
    stick: t("hoch und runter bewegt den oberen oder unteren Finger, links und rechts rempelt den Tisch", "up and down move the upper or lower flipper, left and right nudge the table"),
    fire: t("beide Finger schlagen", "flip both flippers"),
    duel: true,
    records: [],
    create: (o) => new Flipperl(o),
  },
  {
    id: "schneckenpost",
    name: "Schneckenpost",
    text: t("Die Schnecke bringt die Post, nur eilig hat sie es nicht. Schieb alle Pakete auf ihre Plätze, bevor der Schalter schließt. Schieben geht, ziehen nicht, also schau gut, wo du anfängst. Liegt ein Paket im falschen Eck, wird es rot: Nimm mit Feuer Züge zurück, so viele du willst. Vierundzwanzig Zimmer vom Postamt bis zum Nachtschalter; zu zweit bekommt ihr beide dasselbe Rätsel.", "The snail delivers the mail, just not in a hurry. Push every parcel to its place before the counter closes. You can push but not pull, so think about where to start. A parcel in the wrong corner turns red: press fire to take back as many moves as you like. Twenty-four rooms from the post office to the night counter; with two players, you both get the same puzzle."),
    one: t("Allein auf Punkte", "Alone for points"),
    two: t("Um die Wette", "Race each other"),
    pairing: "wette",
    stick: t("kriechen und Pakete schieben", "crawl and push parcels"),
    fire: t("Zug zurücknehmen, halten für mehrere", "take back a move, hold for several"),
    duel: false,
    records: [1, 2],
    create: (o) => new Schneckenpost(o),
  },
];
