/// <reference types="node" />
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { GAMES, type GameInfo } from "./src/games";

/** Vorschaubilder brauchen vollständige Adressen; bei einem Umzug der Seite hier ändern. */
const SITE = "https://hocdoc.github.io/flimmerknuff/";
const MARK = "<!-- Kopfdaten -->";

/** Titel, Beschreibung und Vorschau für WhatsApp und Co.; ohne Spiel für die Startseite. */
function head(game?: GameInfo): string {
  const title = game ? `${game.name} – Flimmerknuff` : "Flimmerknuff: neunundzwanzig Telespiele für eine oder zwei Personen";
  const text = game
    ? `${game.text.split(". ")[0]!.replace(/\.$/, "")}. Allein oder zu zweit, gleich im Browser spielen.`
    : "Neunundzwanzig kleine Telespiele wie früher vor der Flimmerkiste: Motten abwehren, Cowboy-Duell, Mäherrennen, Pinguine schubsen, Knödel verschießen, Kröten über die Straße bringen, Porzellan zerdeppern, Geister einsaugen und mehr. Allein oder zu zweit, am Computer und am Handy.";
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

/** Dateien aus public/, die offline gebraucht werden. Die großen Vorschaubilder für Links gehören nicht dazu. */
const PUBLIC = ["icon.svg", "icon-192.png", "manifest.webmanifest", "schriften-lizenzen.txt"];

/** Schreibt sw.js mit der Liste aller Dateien; jede Änderung ergibt eine neue Version. */
function offline(): Plugin {
  return {
    name: "offline",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const hash = createHash("sha256");
        const source = readFileSync("src/sw.js", "utf8");
        for (const [name, file] of Object.entries(bundle)) hash.update(name).update(file.type === "asset" ? file.source : file.code);
        for (const name of PUBLIC) hash.update(readFileSync(`public/${name}`));
        const files = [...Object.keys(bundle).map((name) => `./${name.replace(/index\.html$/, "")}`), ...PUBLIC.map((name) => `./${name}`)];
        this.emitFile({ type: "asset", fileName: "sw.js", source: source.replace("__FILES__", JSON.stringify(files)).replace("__VERSION__", JSON.stringify(hash.update(source).digest("hex").slice(0, 12))) });
      },
    },
  };
}

// Relative Pfade: der Build läuft in jedem Unterverzeichnis.
export default defineConfig({ base: "./", plugins: [gamePages(), offline()] });
