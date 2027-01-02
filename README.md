# Flimmerknuff

Neunundzwanzig Telespiele im Stil der ersten Spielkonsolen, für eine oder zwei Personen, am Computer und am Handy.

| Spiel | Worum es geht | Zu zweit |
| --- | --- | --- |
| Mottenkugel | Ein Mottenschwarm kommt von oben immer näher | zusammen |
| Querschläger | Cowboy-Duell mit abprallenden Kugeln | gegeneinander |
| Kettenknall | Panzerduell zwischen Mauern, Granaten prallen ab | gegeneinander |
| Mähdrama | Heckengarten mähen, Maulwürfen ausweichen oder sie fangen | um die Wette |
| Nummernnatter | Schlange frisst Nummern und wird länger | gegeneinander |
| Rutschrüpel | Pinguine rempeln sich von der schmelzenden Eisscholle | gegeneinander |
| Mondmöbel | Möbel mit wenig Sprit sanft auf Mond und Planeten absetzen | um die Wette |
| Krapfenkrach | Bäcker legen Krapfen, die Marmelade in Kreuzform verspritzen | gegeneinander |
| Porzellanpanik | Mit Tablett und Flummi den Geschirrschrank abräumen | zusammen |
| Knödelkanone | Burgen beschießen sich reihum über einen Berg hinweg | gegeneinander |
| Rasenrowdys | Aufsitzmäher im Rennen auf zehn Strecken | gegeneinander |
| Flatterzank | Hühner flattern Krähen auf den Kopf und sammeln Eier | zusammen |
| Krötenwanderung | Kröten über Straße und Bach in ihre Teiche bringen | um die Wette |
| Dachschaden | Dächer hinaufklettern, Regentonnen überspringen, Loch flicken | um die Wette |
| Watschentennis | Zwei Bratpfannen schlagen ein Spiegelei hin und her | gegeneinander |
| Weltraumschrott | Schrott im All zerkleinern, bis nichts mehr übrig ist | zusammen |
| Schafsköpfe | Einer sturen Schafherde Berufe geben und sie heil in den Stall bringen | zusammen |
| Gartenzwergkrieg | Zwergenteams beschießen sich reihum in zerstörbaren Gärten | gegeneinander |
| Wuchtbrumme | Hummeln spielen Fußball, Rempeln erlaubt | gegeneinander |
| Tunnelblick | Maulwürfe graben und jagen sich fast blind | gegeneinander |
| Kanalratten | Rohre legen, bevor das Abwasser kommt | um die Wette |
| Kaffeefahrt | Reisebus springt über Schluchten, die Fahrgäste sollen sitzen bleiben | um die Wette |
| Strudelsturz | Fallende Strudelstücke zu vollen Reihen stapeln, der andere bekommt die Kruste | gegeneinander |
| Kellergeister | Geister einsaugen und als Kugel durch den Keller schießen | zusammen |
| Seilschaft | Zwei Bergsteiger an einem Seil ziehen sich auf den Gipfel | zusammen |
| Almabtrieb | Kuh mit Raketenrucksack gegen Touristendrohnen | zusammen |
| Wirtshausrunde | Kracherl und Knödel über die Theke schieben, ehe die Gäste grantig werden | um die Wette |
| Flipperl | Flippertisch mit zwei Enden und einem Riesenrad in der Mitte | gegeneinander |
| Schneckenpost | Pakete an ihren Platz schieben, mit gleichem Rätsel für beide | um die Wette |

Spielen: <https://hocdoc.github.io/flimmerknuff/>

Statische Seite aus TypeScript, HTML und CSS, ohne Framework und ohne Server.

```sh
pnpm install
pnpm dev      # öffnen: die angezeigte Adresse
pnpm test     # Spielregeln, Computerspieler gegeneinander
pnpm build    # fertige Seite in dist/, läuft in jedem Verzeichnis eines Webservers
pnpm test:browser   # prüft dist/ in Chrome: Knöpfe in fünf Bildschirmgrößen, Betrieb ohne Internet
```

## Aufbau

- `src/games/`: je Spiel eine Datei mit Regeln, Zeichnen und Computerspieler. Neue Spiele in `index.ts` eintragen;
  `pairing` bestimmt das Zeichen im Regal: gegeneinander, zusammen oder um die Wette.
- `src/game.ts`: gemeinsame Schnittstelle. Ein Spiel rechnet 60 Schritte pro Sekunde auf 320 × 240 Pixeln. Gezeichnet wird
  dreimal so fein.
- `src/input.ts`: Tastatur, Gamepad und Touch. `src/gfx.ts`: Sprites als Text, beim Zeichnen geglättet. `src/sound.ts`: erzeugte Töne.
- Hintergründe: `Backdrop` malt grob und rundet Treppen ab, `FineBackdrop` malt gleich fein, mit Kurven und Verläufen wie in
  `src/games/krapfenkrach.bild.ts`. Werkzeug dafür steht in `src/vector.ts`.
- `src/music.ts`: ein eigenes Stück je Spiel, notiert als Text, im Klang alter Soundchips.
- `src/sw.js`: speichert die Seite beim ersten Besuch, danach läuft sie ohne Internet und lässt sich als App installieren.

## Rechte

Namen, Figuren, Grafik, Geräusche, Karten und Code sind eigens für dieses Projekt entstanden. Übernommen sind nur
allgemeine Spielideen des Genres. Bitte dabei bleiben: keine Namen, Figuren, Bilder, Töne oder Level bekannter Spiele
einbauen, auch nicht in Titel oder Beschreibung der Seite.

Schriften: Bagel Fat One und Familjen Grotesk, beide unter der SIL Open Font License 1.1, mit der Seite ausgeliefert.

Die Lizenztexte liegen in `public/schriften-lizenzen.txt`.

## Adressen und Vorschau

Jedes Spiel hat eine eigene Seite, etwa `/mottenkugel/`, mit Titel, Text und Bild für geteilte Links. `vite.config.ts`
erzeugt sie beim Bauen aus `src/games/index.ts`. Zu jedem Spiel gehört ein Bild `public/teilen/<id>.jpg`, 1200 × 630.

## Veröffentlichen

Jeder Push auf `main` testet, baut und veröffentlicht die Seite über GitHub Actions auf GitHub Pages.
