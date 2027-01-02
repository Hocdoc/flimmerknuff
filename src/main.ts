import "@fontsource/bagel-fat-one/latin.css";
import "@fontsource-variable/familjen-grotesk/wght.css";
import "./style.css";
import { H, IDLE, W, type Game, type PlayerIndex, type Skill } from "./game";
import { Finale } from "./finale";
import { fine } from "./gfx";
import { GAMES, type GameId, type GameInfo, type Pairing } from "./games";
import { english, t } from "./i18n";
import { Daydreamer } from "./computer";
import { clearInput, listenKeys, listenPad, readInput } from "./input";
import { checksum, seeded } from "./lockstep";
import { checkInvitation, invite, onlineReady, type OnlineEvents, type Session } from "./online";
import { SONGS } from "./music";
import { playSound, rewindTune, setMuted, setTune, unlockSound } from "./sound";

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>("#canvas");
const g = fine(canvas);
const hud = $(".hud");
const overlay = $(".overlay");
const pads = [...document.querySelectorAll<HTMLElement>(".pad")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** localStorage kann gesperrt sein; dann gelten Einstellungen nur bis zum Neuladen. */
const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`flimmerknuff.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(`flimmerknuff.${key}`, value);
    } catch {
      /* ohne Speicher weiterspielen */
    }
  },
};

type Mode = "demo" | "play" | "paused" | "over";
let mode: Mode = "demo";
let players: 1 | 2 = 1;
/** Level, bei dem die Partie begonnen hat. Wer später einsteigt, spielt ohne Rekord. */
let begin = 1;
let dreamer: Daydreamer;
/** Jedes Spiel hat eine eigene Adresse, etwa …/mottenkugel/. */
const linked = GAMES.find((x) => x.id === location.pathname.split("/").at(-2));
const root = new URL(linked ? "../" : "./", location.href);
const gameUrl = (i: GameInfo) => new URL(`${i.id}/`, root).href;
let info: GameInfo = linked ?? GAMES.find((x) => x.id === store.get("spiel")) ?? GAMES[0]!;
/** Schlüssel im Speicher, unabhängig von der Sprache. */
const SKILLS = ["leicht", "normal", "schwer"] as const;
const SKILL_NAMES = [t("leicht", "easy"), "normal", t("schwer", "hard")] as const;
let skill = Math.max(0, SKILLS.indexOf((store.get("stufe") ?? "normal") as (typeof SKILLS)[number])) as Skill;
let game: Game;
let previewOn = !calm.matches;
/** Bilder Rauschen beim Umschalten des Senders. */
let flicker = 0;
let ended = 0;
/** Schlussszene, läuft zwischen dem letzten Spielzug und dem Ergebnisfenster. */
let finale: Finale | null = null;
let outcome = { text: "", isRecord: false };
/** Gesetzt, solange auf zwei Geräten gespielt wird. */
let online: Session | null = null;
/** So viele Stücke hat jemand seit der Spielwahl weitergeschaltet. */
let skipped = 0;

const recordKey = (i: GameInfo, p: number) => `rekord.${i.id}.${p}.${SKILLS[skill]}`;

function startDemo(): void {
  mode = "demo";
  ended = 0;
  finale = null;
  game = info.create({ skill: 1, players: info.duel ? 2 : 1, sound: () => {}, random: Math.random });
  // Kurz vorspielen, damit auch das Standbild etwas zeigt.
  for (let i = 0; i < 200; i++) game.update([game.bot(0), game.bot(1)]);
  flicker = calm.matches ? 0 : 14;
  game.draw(g);
}

function choose(next: GameInfo): void {
  if (next !== info) skipped = 0; // jedes Spiel beginnt mit seinem eigenen Stück
  info = next;
  store.set("spiel", info.id);
  $("#name").textContent = info.name;
  $("#text").textContent = info.text;
  $("#stick").textContent = info.stick;
  $("#fire").textContent = info.fire;
  $("#skill-label").textContent = info.duel ? t("Stärke des Computers", "Computer strength") : t("Schwierigkeit", "Difficulty");
  for (const el of document.querySelectorAll<HTMLElement>("#fire, #fire-label, .fire")) el.hidden = !info.fire;
  $("[data-players='1'] small").textContent = info.one;
  $("[data-players='2'] small").textContent = info.two;
  $("[data-players='2'] .pairing svg").replaceWith(pairingBadge(info.pairing).firstElementChild!);
  $("#online").hidden = !info.online || !onlineReady;
  canvas.setAttribute("aria-label", t(`Spielbild von ${info.name}`, `${info.name} game screen`));
  showRecords();
  startDemo();
}

const bestOf = (i: GameInfo, p: number) => Number(store.get(recordKey(i, p)) ?? 0);
const digits = (n: number) => n.toLocaleString(document.documentElement.lang);

function showRecords(): void {
  $("#record").hidden = info.records.length === 0;
  $("#record-title").textContent = `${t("Rekord", "High score")} (${SKILL_NAMES[skill]})`;
  $("#record-list").replaceChildren(
    ...info.records.map((p) => {
      const entry = document.createElement("p");
      const value = document.createElement("b");
      const best = bestOf(info, p);
      value.textContent = best ? digits(best) : "–";
      entry.append(value, p === 1 ? t("1 Person", "1 player") : t("2 Personen", "2 players"));
      return entry;
    }),
  );
  // Bester Wert der gewählten Stufe auch auf dem Spielmodul
  for (const item of GAMES) {
    const badge = $(`.cart.${item.id} .best`);
    const best = Math.max(0, ...item.records.map((p) => bestOf(item, p)));
    badge.hidden = best === 0;
    badge.textContent = `★ ${digits(best)}`;
  }
}

function play(count: 1 | 2, random: () => number = Math.random, start = 1): void {
  players = count;
  begin = start;
  dreamer = new Daydreamer(skill, random);
  unlockSound();
  rewindTune();
  sampleUntil = 0;
  clearInput();
  game = info.create({ players, skill, sound: playSound, random, start });
  if (mode === "demo") history.pushState({ playing: true }, "");
  mode = "play";
  ended = 0;
  finale = null;
  flicker = calm.matches ? 0 : 14;
  // Auf zwei Geräten hat jedes nur eine Steuerung, wie beim Spiel allein.
  const padCount = online ? 1 : players;
  document.body.dataset.playing = String(padCount);
  document.body.classList.toggle("play-blue", online?.player === 1);
  hud.dataset.game = info.id;
  hud.hidden = false;
  overlay.hidden = true;
  $(".score.blue").hidden = game.hud.scores[1] === null;
  pads.forEach((p, i) => (p.hidden = i >= padCount));
  scrollTo(0, 0);
  (document.activeElement as HTMLElement | null)?.blur();
  // Beim ersten Mal erst die Steuerung zeigen; auf zwei Geräten läuft das Spiel sofort.
  if (online || store.get(`gesehen.${info.id}`)) return;
  store.set(`gesehen.${info.id}`, "ja");
  mode = "paused";
  showOverlay(info.name, "", t("Los geht’s", "Let’s go"));
  overlay.classList.add("intro");
}

/** Steuerung des Spiels, im Pausenfenster und vor der ersten Partie. */
function showHelp(): void {
  const line = (name: string, text: string) => {
    const p = document.createElement("p");
    const b = document.createElement("b");
    b.textContent = `${name}: `;
    p.append(b, text);
    return p;
  };
  $("#overlay-help").replaceChildren(line(t("Richtung", "Direction"), info.stick), ...(info.fire ? [line(t("Feuer", "Fire"), info.fire)] : []));
}

function leave(): void {
  sampleUntil = 0;
  const wasOnline = online !== null;
  online?.leave();
  online = null;
  document.body.classList.remove("play-blue");
  delete document.body.dataset.playing;
  hud.hidden = true;
  overlay.hidden = true;
  pads.forEach((p) => (p.hidden = true));
  clearInput();
  showRecords();
  startDemo();
  $(wasOnline ? "#online" : `[data-players='${players}']`).focus({ preventScroll: true });
}

function showOverlay(title: string, text: string, action: string, record = false): void {
  overlay.classList.toggle("new-record", record);
  overlay.classList.remove("intro");
  $("#overlay-help").hidden = mode !== "paused";
  if (mode === "paused") showHelp();
  // Weiter beim erreichten Level, wenn die Leben aus sind; wer alles geschafft hat, fängt von vorn an.
  const reached = mode === "over" && !online && !info.duel && !game.hud.lives?.some((n) => n > 0) ? (game.reached ?? 1) : 1;
  $("#onward").hidden = reached < 2;
  $("#onward").textContent = t(`Weiter ab Level ${reached}`, `Continue from level ${reached}`);
  clearInput();
  $("#overlay-title").textContent = title;
  $("#overlay-text").textContent = text;
  $("#again").textContent = action;
  $("#again").hidden = !action;
  overlay.hidden = false;
  $(action ? "#again" : "#leave").focus();
}

/** remote: Das andere Gerät hat Pause gemacht. */
function pause(remote = false): void {
  if (mode === "play" && finale && !remote) return finish(); // Pause überspringt die Schlussszene
  if (mode !== "play" || game.result) return;
  if (!remote) online?.pause();
  mode = "paused";
  syncTune();
  showOverlay("Pause", info.name, t("Weiterspielen", "Resume"));
}

function resume(remote = false): void {
  sampleUntil = 0;
  if (mode !== "paused") return;
  if (remote && document.hidden) return online?.pause(); // hier schaut gerade niemand zu
  if (!remote) online?.resume();
  unlockSound(); // Handys halten den Ton an, wenn man die Seite verlässt
  mode = "play";
  overlay.hidden = true;
  ($("#again") as HTMLElement).blur();
}

/** Spiel vorbei: Rekord sofort sichern, falls jemand während der Schlussszene geht. */
function startFinale(): void {
  const result = game.result!;
  let text = result.text;
  let isRecord = false;
  if (result.record !== null) {
    const key = recordKey(info, players);
    const best = bestOf(info, players);
    if (begin > 1) text += t(`. Ab Level ${begin}, ohne Rekord`, `. From level ${begin}, no high score`);
    else if (result.record > best) {
      store.set(key, String(result.record));
      isRecord = true;
      text += t(". Neuer Rekord!", ". New high score!");
    } else text += `. ${t("Rekord", "High score")}: ${digits(best)}`;
  }
  outcome = { text, isRecord };
  const [a, b] = game.hud.scores;
  const further = begin > 1 && (game.reached ?? 1) > begin;
  const lost = result.record !== null ? !isRecord && !further : players === 1 && b !== null && b > a;
  finale = new Finale(game, !lost, playSound, calm.matches);
}

/** Nach dem letzten Zug: kurz stehen lassen, Schlussszene zeigen, dann das Ergebnis. */
function wrapUp(fire: boolean): void {
  if (!finale) {
    if (++ended > 40) startFinale();
  } else if (finale.update(fire)) finish();
}

function finish(): void {
  mode = "over";
  showOverlay(game.result!.title, outcome.text, t("Noch mal", "Play again"), outcome.isRecord);
}

function updateHud(): void {
  // Nach der Entscheidung gibt es nichts mehr anzuhalten.
  $<HTMLButtonElement>("#pause").disabled = mode !== "play" || game.result !== null;
  const { scores, lives, clock, ...hudNow } = game.hud;
  const middle = finale ? game.result!.title : hudNow.middle;
  const set = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  for (const [i, name] of ["red", "blue"].entries()) {
    set($(`.score.${name} b`), String(scores[i as PlayerIndex] ?? ""));
    const el = $(`.score.${name} .lives`);
    set(el, lives ? "♥".repeat(Math.max(0, lives[i as PlayerIndex])) : "");
    if (lives) el.setAttribute("aria-label", `${lives[i as PlayerIndex]} ${t("Leben", "lives")}`);
  }
  set($(".clock"), clock ?? "");
  set($(".middle .place"), online?.waiting && mode === "play" ? t("Warte auf das andere Gerät …", "Waiting for the other device …") : middle);
}

function step(): void {
  if (mode === "demo") {
    game.update([game.bot(0), game.bot(1)]);
    if (game.result && ++ended > 120) startDemo();
  } else if (online) stepOnline(online);
  else if (mode === "play") {
    const alone = players === 1;
    const [red, blue] = game.hud.scores;
    const second = alone ? (info.duel ? dreamer.filter(game.bot(1), (blue ?? 0) - red) : IDLE) : readInput(1, false);
    const first = readInput(0, alone);
    game.update([first, second]);
    if (game.result) wrapUp(first.fire || (!alone && second.fire));
  }
}

function stepOnline(session: Session): void {
  if (mode !== "play" || game.result) {
    session.flush();
    if (mode !== "play") return;
    game.update([IDLE, IDLE]);
    wrapUp(readInput(0, true).fire);
    return;
  }
  const inputs = session.next(readInput(0, true));
  if (!inputs) return;
  game.update(inputs);
  session.verify(() => checksum(game.state!()));
}

let musicOn = true;
let effectsOn = true;
/** Bis dahin spielt auf der Startseite und in der Pause eine Hörprobe. */
let sampleUntil = 0;

/** Musik läuft im Spiel bis zur Entscheidung, dann übernimmt die Schlussszene. */
function syncTune(): void {
  const wanted = (mode === "play" && !game.result) || performance.now() < sampleUntil;
  setTune(musicOn && wanted ? currentTune() : null);
}

function currentTune(): GameId {
  const ids = GAMES.map((item) => item.id);
  return ids[(ids.indexOf(info.id) + skipped) % ids.length]!;
}

function nextTune(): void {
  skipped++;
  unlockSound();
  rewindTune();
  if (!musicOn) {
    musicOn = true;
    store.set("musik", "an");
    applySound();
  }
  // Außerhalb des laufenden Spiels nur eine Hörprobe
  if (mode !== "play") sampleUntil = performance.now() + 9000;
  toast(`♪ ${SONGS[currentTune()].name}`);
}

function drawNoise(): void {
  for (let y = 0; y < H; y += 4)
    for (let x = 0; x < W; x += 8) {
      const v = 60 + Math.floor(Math.random() * 170);
      g.fillStyle = `rgb(${v} ${v} ${v})`;
      g.fillRect(x, y, 8, 4);
    }
}

const TICK = 1000 / 60;
let last = 0;
let debt = 0;
/** Das stehende Bild ist schon gemalt. */
let resting = false;
function frame(now: number): void {
  requestAnimationFrame(frame);
  syncTune();
  debt = Math.min(debt + now - last, TICK * 5);
  last = now;
  if (mode === "demo" && !previewOn) return;
  let moved = false;
  while (debt >= TICK) {
    debt -= TICK;
    moved = true;
    if (flicker > 0) flicker--;
    else step();
  }
  if (!moved) return;
  if (flicker > 0) {
    resting = false;
    return drawNoise();
  }
  // In der Pause und im Ergebnisfenster steht das Bild: einmal malen genügt.
  const rest = mode === "paused" || mode === "over";
  if (!rest || !resting) (finale ?? game).draw(g);
  resting = rest;
  if (mode !== "demo") updateHud();
}

/** Zeichen für das Spiel zu zweit, Rot und Blau: Pfeile aufeinander zu, Herz aus zwei Hälften, zwei Zielfahnen. */
const PAIRINGS: Record<Pairing, readonly [name: string, red: string, blue: string]> = {
  gegen: [t("Gegeneinander", "Versus"), "M1 5h6V1.5L12.5 8 7 14.5V11H1z", "M23 5h-6V1.5L11.5 8 17 14.5V11h6z"],
  zusammen: [t("Zusammen", "Together"), "M12 15C5 10.5 2.5 8 2.5 5A4.5 4.5 0 0 1 12 3.5z", "M12 15c7-4.5 9.5-7 9.5-10A4.5 4.5 0 0 0 12 3.5z"],
  wette: [t("Um die Wette", "Race"), "M1.5 1h2v1H11L9 5l2 3H3.5v7h-2z", "M13 1h2v1h7.5l-2 3 2 3H15v7h-2z"],
};
function pairingBadge(kind: Pairing): HTMLElement {
  const [name, red, blue] = PAIRINGS[kind];
  const badge = document.createElement("small");
  badge.className = "pairing";
  badge.innerHTML = `<svg viewBox="0 0 24 16" aria-hidden="true"><path class="r" d="${red}"/><path class="b" d="${blue}"/></svg><span>${name}</span>`;
  return badge;
}

function pick(item: GameInfo): void {
  choose(item);
  history.replaceState(history.state, "", gameUrl(item));
  document.title = `${item.name} – Flimmerknuff`;
}

// Spielmodule im Regal
const carts = $("#carts");
for (const item of GAMES) {
  const label = document.createElement("label");
  label.className = `cart ${item.id}`;
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "spiel";
  input.value = item.id;
  input.checked = item === info;
  input.addEventListener("change", () => {
    pick(item);
    // Die Startknöpfe sollen nach der Wahl immer zu sehen sein.
    const { top, bottom } = $(".start .row").getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) $(".start").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
  });
  const picture = document.createElement("canvas");
  picture.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.textContent = item.name;
  const best = document.createElement("small");
  best.className = "best";
  label.append(input, picture, name, pairingBadge(item.pairing), best);
  carts.append(label);
}

/** Auf der Startseite wählen die Pfeiltasten im Regal, Enter startet das gewählte Spiel allein. */
addEventListener("keydown", (e) => {
  if (mode !== "demo" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || document.querySelector("dialog[open]")) return;
  const focus = document.activeElement;
  const shelf = [...carts.querySelectorAll<HTMLInputElement>("input")];
  if (e.code === "Enter" && !e.repeat && (focus === document.body || shelf.includes(focus as HTMLInputElement))) {
    e.preventDefault();
    e.stopImmediatePropagation(); // derselbe Druck soll im Spiel noch nicht feuern
    play(1);
    return;
  }
  // Bei der Schwierigkeit wechseln die Pfeile wie gewohnt die Stufe.
  if (focus instanceof HTMLInputElement && !shelf.includes(focus)) return;
  const tops = shelf.map((el) => el.parentElement!.offsetTop);
  const columns = tops.filter((top) => top === tops[0]).length;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.code];
  if (!step) return;
  e.preventDefault();
  const from = GAMES.indexOf(info);
  let to = from + step;
  // Von der letzten vollen Reihe geht es auch rechts hinunter zum einzelnen letzten Modul.
  if (to >= GAMES.length && tops.at(-1)! > tops[from]!) to = GAMES.length - 1;
  const input = shelf[to];
  if (!input) return;
  input.checked = true;
  input.focus({ preventScroll: true });
  input.parentElement!.scrollIntoView({ block: "nearest", behavior: calm.matches || e.repeat ? "auto" : "smooth" });
  pick(GAMES[to]!);
});

/** Etiketten: Ausschnitte aus echten Spielbildern. */
function drawLabels(): void {
  const crop = { mottenkugel: [28, 22], querschlaeger: [32, 110], kettenknall: [10, 94], maehdrama: [100, 94], nummernnatter: [58, 110], rutschruepel: [62, 92], mondmoebel: [100, 2], krapfenkrach: [10, 10], porzellanpanik: [100, 34], knoedelkanone: [0, 150], rasenrowdys: [100, 6], flatterzank: [60, 124], kroetenwanderung: [40, 188], dachschaden: [0, 40], watschentennis: [0, 90], weltraumschrott: [100, 94], schafskoepfe: [100, 84], gartenzwergkrieg: [14, 108], wuchtbrumme: [100, 98], tunnelblick: [8, 76], kanalratten: [0, 1], kaffeefahrt: [48, 148], strudelsturz: [100, 26], kellergeister: [20, 172], seilschaft: [100, 108], almabtrieb: [10, 84], wirtshausrunde: [200, 80], flipperl: [100, 94], schneckenpost: [36, 84] } as const;
  // Eines nach dem anderen, damit die Seite dazwischen auf Eingaben reagiert.
  const next = (n: number) => {
    const item = GAMES[n];
    if (!item) return;
    const [x, y] = crop[item.id];
    const label = fine($<HTMLCanvasElement>(`.cart.${item.id} canvas`), 120, 52);
    label.translate(-x, -y);
    item.create({ skill: 1, players: 2, sound: () => {}, random: Math.random }).draw(label);
    setTimeout(next, 0, n + 1);
  };
  setTimeout(next, 0, 0);
}

function toggle(button: HTMLElement, on: boolean): void {
  button.setAttribute("aria-pressed", String(on));
}
// Früher gab es nur einen Schalter für alles.
const wasOn = (key: string) => (store.get(key) ?? store.get("ton")) !== "aus";
effectsOn = wasOn("effekte");
musicOn = wasOn("musik");
const applySound = () => {
  setMuted(!effectsOn);
  for (const el of document.querySelectorAll<HTMLElement>(".effects")) toggle(el, effectsOn);
  for (const el of document.querySelectorAll<HTMLElement>(".music")) toggle(el, musicOn);
};
for (const el of document.querySelectorAll(".effects"))
  el.addEventListener("click", () => {
    effectsOn = !effectsOn;
    store.set("effekte", effectsOn ? "an" : "aus");
    applySound();
    unlockSound();
    playSound("pick");
  });
for (const el of document.querySelectorAll(".music"))
  el.addEventListener("click", () => {
    musicOn = !musicOn;
    store.set("musik", musicOn ? "an" : "aus");
    applySound();
    unlockSound();
    if (musicOn && mode !== "play") {
      rewindTune();
      sampleUntil = performance.now() + 9000;
    }
  });
$("#preview").addEventListener("click", () => {
  previewOn = !previewOn;
  toggle($("#preview"), previewOn);
});

for (const input of document.querySelectorAll<HTMLInputElement>("[name=stufe]")) {
  input.checked = Number(input.value) === skill;
  input.addEventListener("change", () => {
    skill = Number(input.value) as Skill;
    store.set("stufe", SKILLS[skill]);
    showRecords();
  });
}

// Beim Spielwechsel ändert sich die Adresse: relative Verweise vorher festschreiben.
for (const el of document.querySelectorAll<HTMLAnchorElement | HTMLLinkElement>("a[href^='.'], link[rel='icon']")) el.href = el.href;

let toastTimer = 0;
function toast(text: string): void {
  const el = $("#toast");
  // Ein offenes Fenster verdeckt alles außerhalb, auch den Hinweis.
  (document.querySelector("dialog[open]") ?? document.body).append(el);
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 2500);
}
async function share(url: string): Promise<void> {
  try {
    if (navigator.share) return await navigator.share({ title: `${info.name} – Flimmerknuff`, url });
    await navigator.clipboard.writeText(url);
    toast(t("Link kopiert", "Link copied"));
  } catch (e) {
    // Abgebrochen ist in Ordnung; sonst den Link zum Kopieren anzeigen.
    if ((e as Error).name !== "AbortError") prompt(t("Link zum Spiel", "Link to the game"), url);
  }
}
$("#share").addEventListener("click", () => share(gameUrl(info)));

const onlineEvents: OnlineEvents = {
  start(session, seed) {
    online = session;
    play(2, seeded(seed));
    toast(session.player === 0 ? t("Du bist Rot, links", "You are Red, on the left") : t("Du bist Blau, rechts", "You are Blue, on the right"));
    if (document.hidden) pause();
  },
  pause: () => pause(true),
  resume: () => resume(true),
  lost(text) {
    if (!online) return;
    online = null;
    // Ein fertiges Ergebnis bleibt stehen, nur „Noch mal“ geht nicht mehr.
    const title = game.result?.title ?? t("Spiel beendet", "Game ended");
    mode = "over";
    showOverlay(title, text, "");
  },
  share,
};
$("#online").addEventListener("click", () => {
  unlockSound();
  invite(gameUrl(info), onlineEvents);
});

// Vollbild: iPhones können das nicht, dort bleiben die Knöpfe weg.
const fullButtons = document.querySelectorAll<HTMLElement>("button.fullscreen");
function toggleFullscreen(): void {
  if (!document.fullscreenEnabled) return;
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" });
  change.catch(() => {}); // abgelehnt: es bleibt, wie es ist
}
for (const el of document.querySelectorAll<HTMLElement>(".fullscreen")) el.hidden = !document.fullscreenEnabled;
for (const b of fullButtons)
  b.addEventListener("click", () => {
    toggleFullscreen();
    if (mode === "play") b.blur();
  });
document.addEventListener("fullscreenchange", () => {
  const on = document.fullscreenElement !== null;
  for (const b of fullButtons) toggle(b, on);
  // Esc beendet im Browser zuerst das Vollbild; das Spiel soll dabei nicht weiterlaufen.
  if (!on) pause();
});
addEventListener("keydown", (e) => {
  if (e.code === "KeyF" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullscreen();
});

for (const b of document.querySelectorAll<HTMLElement>("[data-players]")) b.addEventListener("click", () => play(b.dataset.players === "2" ? 2 : 1));
$("#pause").addEventListener("click", () => pause());
$("#again").addEventListener("click", () => {
  if (mode === "paused") resume();
  else if (online) {
    online.again();
    if (mode === "over") $("#overlay-text").textContent = t("Warte auf das andere Gerät …", "Waiting for the other device …");
  } else play(players);
});
$("#onward").addEventListener("click", () => play(players, Math.random, game.reached));
/** Der Browser geht erst nach dem Klick zurück; ein Doppelklick darf nicht die ganze Seite verlassen. */
let leaving = false;
for (const id of ["#leave", "#quit"])
  $(id).addEventListener("click", () => {
    if (leaving || mode === "demo") return;
    leaving = true;
    history.back();
  });
addEventListener("popstate", () => {
  leaving = false;
  if (mode !== "demo") leave();
  else if (history.state?.playing) history.back(); // „Vorwärts“ führt in kein laufendes Spiel zurück
});
if (history.state?.playing) history.replaceState(null, "");
document.addEventListener("visibilitychange", () => document.hidden && pause());
addEventListener("keydown", (e) => {
  if (mode === "demo") return;
  // Noch gedrückte Feuertaste soll im Ergebnisfenster nichts auslösen.
  if (e.repeat && !overlay.hidden) e.preventDefault();
  const pauseKey = e.code === "Escape" || (e.code === "KeyP" && !e.ctrlKey && !e.metaKey && !e.altKey);
  if (e.code === "KeyN" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) nextTune();
  if (pauseKey && !e.repeat) mode === "paused" ? resume() : pause();
});

listenKeys(() => mode === "play");
pads.forEach((p, i) => listenPad(p, i as PlayerIndex));
const useTouch = (on: boolean) => document.body.classList.toggle("touch", on);
useTouch(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => e.pointerType === "touch" && useTouch(true), true);

if (english) {
  if (!linked) document.title = "Flimmerknuff: twenty-nine retro video games for one or two players";
  $(".hud .fullscreen").setAttribute("aria-label", "Fullscreen");
  $("#quit").setAttribute("aria-label", "All games");
}
applySound();
toggle($("#preview"), previewOn);
drawLabels();
choose(info);
const checkLink = () => mode === "demo" && info.online && checkInvitation(info.name, onlineEvents, unlockSound);
checkLink();
addEventListener("hashchange", checkLink);
// Kommt die Seite aus dem Verlauf zurück, ist die Verbindung schon getrennt.
addEventListener("pageshow", (e) => e.persisted && onlineEvents.lost(t("Die Verbindung zum anderen Gerät ist weg.", "The connection to the other device was lost.")));
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
// Ab dem zweiten Besuch läuft alles auch ohne Internet.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", () => navigator.serviceWorker.register(new URL("sw.js", root)).catch(() => {})); // ohne geht es auch, nur nicht offline
