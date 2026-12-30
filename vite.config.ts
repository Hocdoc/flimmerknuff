import { defineConfig, type Plugin } from "vite";
import { GAMES, type GameInfo } from "./src/games";

/** Vorschaubilder brauchen vollständige Adressen; bei einem Umzug der Seite hier ändern. */
const SITE = "https://hocdoc.github.io/flimmerknuff/";
const MARK = "<!-- Kopfdaten -->";

/** Titel, Beschreibung und Vorschau für WhatsApp und Co.; ohne Spiel für die Startseite. */
function head(game?: GameInfo): string {
  const title = game ? `${game.name} – Flimmerknuff` : "Flimmerknuff: neun Telespiele für eine oder zwei Personen";
  const text = game
    ? `${game.text.split(". ")[0]!.replace(/\.$/, "")}. Allein oder zu zweit, gleich im Browser spielen.`
    : "Neun kleine Telespiele wie früher vor der Flimmerkiste: Motten abwehren, Cowboy-Duell, Panzerduell, Rasenmähen, Nummern fressen, Pinguine schubsen, Möbel auf dem Mond landen, Krapfen platzen lassen und Porzellan zerdeppern. Allein oder zu zweit, am Computer und am Handy.";
  const url = game ? `${SITE}${game.id}/` : SITE;
  const image = `${SITE}teilen/${game?.id ?? "start"}.jpg`;
  const og = { type: "website", site_name: "Flimmerknuff", locale: "de_AT", title, description: text, url, image, "image:type": "image/jpeg", "image:width": "1200", "image:height": "630", "image:alt": `Spielbild von ${game?.name ?? "Flimmerknuff"}` };
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${text}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...Object.entries(og).map(([k, v]) => `<meta property="og:${k}" content="${v}" />`),
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
}

/** Legt je Spiel eine Seite an: dieselbe Seite, nur mit eigenen Kopfdaten. */
function gamePages(): Plugin {
  return {
    name: "spielseiten",
    enforce: "post",
    transformIndexHtml: { order: "pre", handler: (html) => html.replace(MARK, head()) },
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const page = bundle["index.html"];
        const html = page?.type === "asset" ? String(page.source) : "";
        if (!html.includes(head())) throw new Error("Kopfdaten in index.html nicht gefunden");
        for (const game of GAMES)
          this.emitFile({ type: "asset", fileName: `${game.id}/index.html`, source: html.replace(head(), head(game)).replaceAll('="./', '="../') });
      },
    },
  };
}

// Relative Pfade: der Build läuft in jedem Unterverzeichnis.
export default defineConfig({ base: "./", plugins: [gamePages()] });
