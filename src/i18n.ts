/** Sprache der Seite. Ein kleines Skript in index.html stellt sie bei englischem Browser vor dem ersten Bild um. */
export const english = typeof document !== "undefined" && document.documentElement.lang === "en";

/** Text in der Sprache der Seite. Beim Bauen und in den Tests gilt Deutsch. */
export const t = (de: string, en: string): string => (english ? en : de);
