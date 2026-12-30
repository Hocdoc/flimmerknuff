import { renderSVG } from "uqr";
import type { PlayerIndex, PlayerInput } from "./game";
import { t } from "./i18n";
import { delayFor, Lockstep } from "./lockstep";
import { Peer, SIGNAL, type LostReason } from "./peer";

/** Spiel auf zwei Geräten: Einladung, gemeinsamer Start, Pause und Abbruch. Rot lädt ein, Blau kommt dazu. */

export const onlineReady = SIGNAL !== "";

export interface OnlineEvents {
  /** Neue Runde; random liefert auf beiden Geräten dieselbe Folge. */
  start(session: Session, seed: number): void;
  pause(): void;
  resume(): void;
  /** Vorbei, mit Erklärung für das Ergebnisfenster. */
  lost(text: string): void;
  share(url: string): void;
}

type Message =
  | { type: "ping" | "pong"; at: number }
  | { type: "start"; round: number; seed: number; delay: number }
  | { type: "sum"; round: number; tick: number; sum: number }
  | { type: "pause" | "resume" | "again" | "bye" };

const PINGS = 5;
/** Bilder ohne Eingabe der anderen Seite, bis die Verbindung als verloren gilt. */
const GIVE_UP = 60 * 10;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne I, O, 0 und 1; genau 32, also gleich verteilt
const REASONS: Record<LostReason, string> = {
  full: t("In diesem Spiel sind schon zwei Personen.", "This game already has two players."),
  expired: t("Die Einladung ist abgelaufen. Ladet euch neu ein.", "The invitation has expired. Please send a new one."),
  signal: t("Der Vermittler ist nicht erreichbar. Versucht es später noch einmal.", "The matchmaking server can't be reached. Please try again later."),
  direct: t("Zwischen euren Geräten klappt keine direkte Verbindung. Im selben WLAN geht es meistens.", "Your devices can't connect directly. It usually works on the same Wi-Fi."),
  gone: t("Die Verbindung zum anderen Gerät ist weg.", "The connection to the other device was lost."),
};

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const dialog = $<HTMLDialogElement>("#online-dialog");
let session: Session | null = null;

export class Session {
  readonly player: PlayerIndex;
  private peer: Peer;
  private lockstep: Lockstep | null = null;
  private round = 0;
  private trips: number[] = [];
  private sums = new Map<number, number>();
  private over = false;

  constructor(
    room: string,
    private host: boolean,
    private on: OnlineEvents,
  ) {
    this.player = host ? 0 : 1;
    this.peer = new Peer(room, host ? "host" : "guest", {
      connecting: () => status(t("Verbindung wird aufgebaut …", "Connecting …")),
      open: () => host && this.ping(),
      message: (data) => this.receive(data as Message),
      input: (packet) => this.lockstep?.receive(packet),
      lost: (reason) => this.end(REASONS[reason]),
    });
  }

  /** Wartet das Spiel spürbar auf die andere Seite? */
  get waiting(): boolean {
    return (this.lockstep?.waiting ?? 0) > 20;
  }

  /** Eingaben für den nächsten Schritt oder null, solange die der anderen Seite fehlen. */
  next(input: PlayerInput): [PlayerInput, PlayerInput] | null {
    const inputs = this.lockstep!.next(input);
    if (!inputs && this.lockstep!.waiting > GIVE_UP) this.end(REASONS.gone);
    return inputs;
  }

  /** In Pause und nach Spielende weiter senden, falls der anderen Seite noch Eingaben fehlen. */
  flush(): void {
    this.lockstep?.flush();
  }

  /** Vergleicht einmal pro Sekunde, ob beide Geräte noch dasselbe Spiel zeigen. */
  verify(sum: () => number): void {
    const { tick } = this.lockstep!;
    if (tick % 60 !== 0) return;
    const mine = sum();
    this.send({ type: "sum", round: this.round, tick, sum: mine });
    this.compare(tick, mine);
  }

  pause = () => this.send({ type: "pause" });
  resume = () => this.send({ type: "resume" });
  again(): void {
    if (this.host) this.begin();
    else this.send({ type: "again" });
  }

  leave(): void {
    if (this.over) return;
    this.over = true;
    this.send({ type: "bye" });
    // Dem Abschied einen Moment lassen, sonst verschluckt ihn das Schließen.
    setTimeout(() => this.peer.close(), 200);
  }

  private send(m: Message): void {
    this.peer.send(m);
  }

  private end(text: string): void {
    if (this.over) return;
    this.over = true;
    this.peer.close();
    this.on.lost(text);
  }

  private ping(): void {
    this.send({ type: "ping", at: performance.now() });
  }

  private begin(): void {
    const start = { type: "start", round: this.round + 1, seed: crypto.getRandomValues(new Uint32Array(1))[0]!, delay: delayFor(this.trips) } as const;
    this.send(start);
    this.launch(start.round, start.seed, start.delay);
  }

  private launch(round: number, seed: number, delay: number): void {
    this.round = round;
    this.sums.clear();
    this.lockstep = new Lockstep(this.player, round, delay, this.peer.sendInput);
    dialog.close();
    this.on.start(this, seed);
  }

  private compare(tick: number, sum: number): void {
    const other = this.sums.get(tick);
    if (other === undefined) this.sums.set(tick, sum);
    else {
      this.sums.delete(tick);
      if (other !== sum) {
        console.error(`Spielstände verschieden in Schritt ${tick}`);
        this.send({ type: "sum", round: this.round, tick, sum }); // damit es auch die andere Seite sicher merkt
        this.end(t("Die beiden Geräte sind auseinandergelaufen. Bitte startet neu.", "The two devices got out of sync. Please start again."));
      }
    }
  }

  private receive(m: Message): void {
    if (this.over) return;
    if (m.type === "ping") this.send({ type: "pong", at: m.at });
    else if (m.type === "pong") {
      this.trips.push(performance.now() - m.at);
      if (this.trips.length < PINGS) this.ping();
      else if (this.round === 0) this.begin();
    } else if (m.type === "start") this.launch(m.round, m.seed, Math.max(1, Math.min(12, m.delay)));
    else if (m.type === "sum") m.round === this.round && this.compare(m.tick, m.sum);
    else if (m.type === "pause") this.on.pause();
    else if (m.type === "resume") this.on.resume();
    else if (m.type === "again") this.host && this.begin();
    else if (m.type === "bye") this.end(t("Die andere Person hat das Spiel verlassen.", "The other player has left the game."));
  }
}

function status(text: string): void {
  $("#online-status").textContent = text;
}

function show(title: string, text: string, part: "invite" | "join" | "none"): void {
  $("#online-title").textContent = title;
  status(text);
  $("#online-invite").hidden = part !== "invite";
  $("#online-join").hidden = part !== "join";
  if (!dialog.open) dialog.showModal();
}

/** Solange das Fenster offen ist, erscheint ein Abbruch darin, danach im Spiel. */
function connect(room: string, host: boolean, on: OnlineEvents): void {
  session?.leave();
  session = new Session(room, host, {
    ...on,
    lost: (text) => (dialog.open ? show(t("Das hat nicht geklappt", "That didn't work"), text, "none") : on.lost(text)),
  });
}

/** Rot: Raum öffnen und Einladung zeigen. */
export function invite(gameUrl: string, on: OnlineEvents): void {
  const room = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => LETTERS[n % 32]).join("");
  const url = `${gameUrl}#raum=${room}`;
  $("#online-qr").innerHTML = renderSVG(url, { border: 2 });
  $("#online-share").onclick = () => on.share(url);
  show(t("Zweites Gerät einladen", "Invite a second device"), t("Warte auf das zweite Gerät …", "Waiting for the second device …"), "invite");
  connect(room, true, on);
}

/** Blau: Steht eine Einladung in der Adresse, nachfragen. Erst der Knopfdruck verbindet, und er schaltet auch den Ton frei. */
export function checkInvitation(gameName: string, on: OnlineEvents, joined: () => void): void {
  const room = /^#raum=([A-Z2-9]{8})$/.exec(location.hash)?.[1];
  if (!room || !onlineReady) return;
  show(t(`${gameName}: Du bist eingeladen`, `${gameName}: You're invited`), t("Du spielst Blau auf diesem Gerät.", "You play Blue on this device."), "join");
  $("#online-join").onclick = () => {
    joined();
    $("#online-join").hidden = true;
    status(t("Warte auf das andere Gerät …", "Waiting for the other device …"));
    connect(room, false, on);
  };
}

/** Abbrechen, Esc oder Zurück-Geste: Einladung verwerfen. Beim Spielstart schließt sich das Fenster auch, dann bleibt sie. */
dialog.addEventListener("cancel", () => session?.leave());
$("#online-cancel").addEventListener("click", () => {
  session?.leave();
  dialog.close();
});
dialog.addEventListener("close", () => {
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
});
addEventListener("pagehide", () => session?.leave());
