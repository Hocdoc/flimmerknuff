import { describe, expect, it } from "vitest";
import { GAMES } from "../src/games";
import { compact, pitch, SONGS } from "../src/music";

describe("Musik", () => {
  it.each(GAMES.map((g) => g.id))("hat für %s ein sauber notiertes Stück", (id) => {
    const song = SONGS[id];
    expect(song.chords).toMatch(/^[1-7]{8}$/);
    expect(song.bass).toMatch(/^r[rfo.]{15}$/);
    expect(song.drums).toMatch(/^[ksh.]{16}$/);
    for (const melody of [song.a, song.b]) {
      expect(melody.split(" ").map((bar) => bar.length)).toEqual(Array(8).fill(8));
      // Auf den betonten Schlägen 1 und 3 passt jeder neue Ton zum Akkord.
      [...compact(melody)].forEach((c, i) => {
        if (i % 4 || c === "." || c === "-") return;
        const degree = "1234567abcdefg".indexOf(c);
        const chord = Number(song.chords[Math.floor(i / 8)]);
        expect([0, 2, 4], `Takt ${Math.floor(i / 8) + 1}: ${c} zu ${chord}`).toContain((degree - (chord - 1) + 14) % 7);
      });
    }
  });
  it("erhöht in Moll den Leitton nur beim Akkord der fünften Stufe", () => {
    expect(pitch(SONGS.krapfenkrach, 6, 5)).toBe(11);
    expect(pitch(SONGS.krapfenkrach, 6, 7)).toBe(10);
    expect(pitch(SONGS.krapfenkrach, 7, 1)).toBe(12);
  });
});
