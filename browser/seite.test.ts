import { chromium, type Browser, type Page } from "playwright-core";
import { preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAMES } from "../src/games";

/** Prüft die gebaute Seite in dist/, vorher also `pnpm build`. */
let server: PreviewServer;
let browser: Browser;
let site: string;

beforeAll(async () => {
  server = await preview({ preview: { port: 0, host: "127.0.0.1" }, logLevel: "error" });
  site = server.resolvedUrls!.local[0]!;
  browser = await chromium.launch({ channel: "chrome" });
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

/** Knöpfe und Punkte, die aus dem Bild ragen oder verdeckt sind. */
const troubles = (page: Page, longScores: boolean) =>
  page.evaluate(async (long) => {
    await document.fonts.ready;
    window.requestAnimationFrame = () => 0; // Spiel anhalten, damit die Punkte stehen bleiben
    if (long) for (const b of document.querySelectorAll(".hud .score b")) if (b.textContent) b.textContent = "9999";
    const tv = document.querySelector(".tv")!.getBoundingClientRect();
    return ["#pause", "#quit", ".hud .fullscreen", ".score.red", ".score.blue"].flatMap((selector) => {
      const el = document.querySelector(selector)!;
      const r = el.getBoundingClientRect();
      if (!r.width) return [];
      if (r.right > Math.min(tv.right, innerWidth) + 1 || r.left < Math.max(tv.left, 0) - 1) return [`${selector} ragt hinaus`];
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(selector) ? [] : [`${selector} ist verdeckt`];
    });
  }, longScores);

describe.concurrent("Jedes Spiel startet, und alle Knöpfe sind erreichbar", () => {
  for (const [name, width, height, touch] of [
    ["kleines Handy", 320, 568, true],
    ["Handy hochkant", 360, 740, true],
    ["Handy quer", 740, 360, true],
    ["schmales Fenster", 600, 800, false],
    ["großer Bildschirm", 1920, 950, false],
  ] as const)
    it(name, async () => {
      const context = await browser.newContext({ viewport: { width, height }, locale: "de-DE", hasTouch: touch, isMobile: touch, serviceWorkers: "block", reducedMotion: "reduce" });
      const page = await context.newPage();
      const found: string[] = [];
      page.on("pageerror", (e) => found.push(e.message));
      for (const game of GAMES)
        for (const players of [1, 2]) {
          await page.goto(`${site}${game.id}/`);
          await page.click(`[data-players="${players}"]`);
          await page.waitForFunction(() => document.querySelector(".place")!.textContent);
          for (const trouble of await troubles(page, !game.duel)) found.push(`${game.name} zu ${players}: ${trouble}`);
        }
      expect(found).toEqual([]);
      await page.goto(`${site}dachschaden/`);
      await page.click('[data-players="1"]');
      await page.click("#quit", { timeout: 5000 });
      await page.waitForFunction(() => !document.body.dataset.playing);
      await context.close();
    });
});

it("malt auf der Startseite alle Etiketten", async () => {
  const page = await browser.newPage();
  await page.goto(site);
  await page.waitForFunction(
    (count) => {
      const labels = [...document.querySelectorAll<HTMLCanvasElement>(".cart canvas")];
      return labels.length === count && labels.every((c) => c.getContext("2d")!.getImageData(60, 26, 1, 1).data[3]);
    },
    GAMES.length,
    { timeout: 10000 },
  );
  await page.close();
});

it("läuft ohne Internet weiter, auch auf Spielseiten, die noch nie offen waren", async () => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(site);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  await context.setOffline(true);
  for (const path of ["", "flatterzank/", "krapfenkrach/?x=1"]) {
    await page.goto(site + path);
    await page.click('[data-players="1"]');
    await page.waitForFunction(() => document.querySelector(".place")!.textContent);
    expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check("20px 'Bagel Fat One'")))).toBe(true);
  }
  await context.close();
});

it("zeigt die Startknöpfe am Computer ohne Scrollen und nach der Spielwahl überall", async () => {
  for (const [width, height] of [[1366, 768], [740, 900], [360, 740], [320, 568]] as const) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    await page.goto(site);
    if (width < 700) await page.click(".cart.weltraumschrott");
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll("[data-players]")].filter((el) => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("[data-players]") !== el || r.bottom > innerHeight;
      }).length,
    );
    expect(hidden, `${width} x ${height}`).toBe(0);
    await page.close();
  }
});

it("zeigt beim ersten Start die Steuerung und startet danach sofort; das Regal ragt nie hinaus", async () => {
  const page = await browser.newPage({ viewport: { width: 740, height: 900 }, reducedMotion: "reduce", locale: "de-DE" });
  await page.goto(`${site}schafskoepfe/`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(740);
  await page.click('[data-players="1"]');
  expect(await page.isVisible("#overlay-help")).toBe(true);
  expect(await page.isVisible("#onward")).toBe(false);
  await page.click("#again");
  expect(await page.isVisible(".overlay")).toBe(false);
  await page.click("#quit");
  await page.waitForFunction(() => !document.body.dataset.playing);
  await page.click('[data-players="1"]');
  expect(await page.isVisible(".overlay")).toBe(false);
  await page.close();
});

it("wählt auf der Startseite mit den Pfeiltasten und startet mit Enter", async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce", locale: "de-DE" });
  await page.goto(site);
  const chosen = () => page.evaluate(() => {
    const cart = document.querySelector(".cart:has(:checked)")!;
    const r = cart.getBoundingClientRect();
    return [cart.querySelector("input")!.value, r.top >= 0 && r.bottom <= innerHeight, document.querySelector("#name")!.textContent];
  });
  const at = (n: number) => [GAMES[n]!.id, true, GAMES[n]!.name];
  for (const [key, n] of [["ArrowLeft", 0], ["ArrowUp", 0], ["ArrowDown", 2], ["ArrowRight", 3], ["ArrowDown", 5], ["ArrowUp", 3], ["ArrowLeft", 2]] as const) {
    await page.keyboard.press(key);
    expect(await chosen(), key).toEqual(at(n));
  }
  for (let i = 0; i < GAMES.length; i++) await page.keyboard.press("ArrowDown");
  expect(await chosen()).toEqual(at(GAMES.length - 1));
  // Die Schwierigkeit behält ihre eigenen Pfeiltasten.
  await page.focus("[name=stufe]:checked");
  await page.keyboard.press("ArrowRight");
  expect((await chosen())[0]).toBe(GAMES.at(-1)!.id);
  await page.keyboard.press("Shift+Tab");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Enter");
  // Die Steuerung bleibt stehen, bis noch einmal gedrückt wird.
  expect(await page.isVisible("#overlay-help")).toBe(true);
  await page.keyboard.press("Enter");
  expect(await page.isVisible(".overlay")).toBe(false);
  await page.keyboard.press("ArrowDown");
  expect(await page.evaluate(() => document.body.dataset.playing)).toBeDefined();
  expect((await chosen())[0]).toBe(GAMES.at(-1)!.id);
  await page.close();
});
