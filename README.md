# Flimmerknuff

Vier Telespiele im Stil der ersten Spielkonsolen, für eine oder zwei Personen, am Computer und am Handy.

| Spiel | Worum es geht | Zu zweit |
| --- | --- | --- |
| Mottenkugel | Ein Mottenschwarm kommt von oben immer näher | zusammen |
| Querschläger | Cowboy-Duell mit abprallenden Kugeln | gegeneinander |
| Kettenknall | Panzerduell zwischen Mauern, Granaten prallen ab | gegeneinander |
| Mähdrama | Heckengarten mähen, Maulwürfen ausweichen | um die Wette |

Spielen: <https://hocdoc.github.io/flimmerknuff/>

Statische Seite aus TypeScript, HTML und CSS, ohne Framework und ohne Server.

```sh
pnpm install
pnpm dev      # öffnen: die angezeigte Adresse
pnpm test     # Spielregeln, Computerspieler gegeneinander
pnpm build    # fertige Seite in dist/, läuft in jedem Verzeichnis eines Webservers
```

## Aufbau

- `src/games/`: je Spiel eine Datei mit Regeln, Zeichnen und Computerspieler. Neue Spiele in `index.ts` eintragen.
- `src/game.ts`: gemeinsame Schnittstelle. Ein Spiel rechnet 60 Schritte pro Sekunde auf 320 × 240 Pixeln.
- `src/input.ts`: Tastatur, Gamepad und Touch. `src/gfx.ts`: Sprites als Text. `src/sound.ts`: erzeugte Töne.

## Rechte

Namen, Figuren, Grafik, Geräusche, Karten und Code sind eigens für dieses Projekt entstanden. Übernommen sind nur
allgemeine Spielideen des Genres. Bitte dabei bleiben: keine Namen, Figuren, Bilder, Töne oder Level bekannter Spiele
einbauen, auch nicht in Titel oder Beschreibung der Seite.

Schriften: Bagel Fat One und Familjen Grotesk, beide unter der SIL Open Font License 1.1, mit der Seite ausgeliefert.

Die Lizenztexte liegen in `public/schriften-lizenzen.txt`.

## Veröffentlichen

Jeder Push auf `main` testet, baut und veröffentlicht die Seite über GitHub Actions auf GitHub Pages.
