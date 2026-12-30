/** Direktverbindung zweier Browser. Der Vermittler (signal/) reicht nur die Nachrichten für den Aufbau weiter. */

/** Adresse des Vermittlers; ohne sie gibt es kein Spiel auf zwei Geräten. */
export const SIGNAL: string = import.meta.env.VITE_SIGNAL ?? (import.meta.env.DEV && typeof location !== "undefined" ? `ws://${location.hostname}:8790` : "");
/** Verrät einem Gerät seine öffentliche Adresse, damit es auch außerhalb des eigenen WLANs erreichbar ist. */
const ICE = [{ urls: "stun:stun.cloudflare.com:3478" }];
const CONNECT_TIMEOUT = 20_000;
const RETRIES = 5;

export type Role = "host" | "guest";
export type LostReason = "full" | "expired" | "signal" | "direct" | "gone";
type SignalMessage = { type: "ready" } | { type: "sdp"; sdp: RTCSessionDescriptionInit } | { type: "ice"; ice: RTCIceCandidateInit };

export interface PeerEvents {
  /** Die andere Seite ist da, die Direktverbindung wird aufgebaut. */
  connecting(): void;
  open(): void;
  message(data: unknown): void;
  input(packet: ArrayBuffer): void;
  lost(reason: LostReason): void;
}

export class Peer {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private control: RTCDataChannel | null = null;
  private inputs: RTCDataChannel | null = null;
  private opened = false;
  private closed = false;
  private failures = 0;
  private timer = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private room: string,
    private role: Role,
    private on: PeerEvents,
  ) {
    document.addEventListener("visibilitychange", this.wake);
    this.dial();
  }

  /** Zuverlässig und der Reihe nach. */
  send(message: object): void {
    if (this.control?.readyState === "open") this.control.send(JSON.stringify(message));
  }

  /** Schnell, darf verloren gehen. */
  sendInput = (packet: ArrayBuffer): void => {
    // Bei Stau lieber auslassen: Das nächste Paket enthält ohnehin alles.
    if (this.inputs?.readyState === "open" && this.inputs.bufferedAmount < 4096) this.inputs.send(packet);
  };

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    document.removeEventListener("visibilitychange", this.wake);
    this.ws?.close();
    this.pc?.close();
  }

  private lose(reason: LostReason): void {
    if (this.closed) return;
    this.close();
    this.on.lost(reason);
  }

  /** Handys kappen die Leitung, während man den Link in einer anderen App verschickt. */
  private wake = (): void => {
    if (!document.hidden && !this.opened && !this.ws) this.dial();
  };

  private dial(): void {
    const ws = new WebSocket(`${SIGNAL}/room/${this.room}?role=${this.role}`);
    this.ws = ws;
    ws.onopen = () => (this.failures = 0);
    ws.onmessage = (e) => {
      const message = JSON.parse(e.data as string) as SignalMessage;
      // Streng der Reihe nach, sonst überholen Netzadressen das Angebot, zu dem sie gehören.
      this.queue = this.queue.then(() => this.signal(message)).catch((error) => console.warn("Verbindungsaufbau:", error));
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closed || this.opened) return;
      if (e.code === 4001) return this.lose("full");
      if (e.code === 4008) return this.lose("expired");
      if (++this.failures > RETRIES) return this.lose("signal");
      if (!document.hidden) setTimeout(() => !this.closed && !this.opened && !this.ws && this.dial(), 1000);
    };
  }

  private async signal(m: SignalMessage): Promise<void> {
    if (this.closed || this.opened) return;
    if (m.type === "ready") {
      const pc = this.fresh();
      await pc.setLocalDescription();
      this.tell({ type: "sdp", sdp: pc.localDescription!.toJSON() });
    } else if (m.type === "sdp") {
      const pc = m.sdp.type === "offer" ? this.fresh() : this.pc!;
      await pc.setRemoteDescription(m.sdp);
      if (m.sdp.type !== "offer") return;
      await pc.setLocalDescription();
      this.tell({ type: "sdp", sdp: pc.localDescription!.toJSON() });
    } else await this.pc?.addIceCandidate(m.ice);
  }

  private tell(m: SignalMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Jeder Versuch beginnt mit einer neuen Verbindung, etwa wenn die andere Seite neu geladen hat. */
  private fresh(): RTCPeerConnection {
    this.pc?.close();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.lose("direct"), CONNECT_TIMEOUT);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc;
    this.on.connecting();
    pc.onicecandidate = (e) => e.candidate && this.tell({ type: "ice", ice: e.candidate.toJSON() });
    pc.onconnectionstatechange = () => pc === this.pc && pc.connectionState === "failed" && this.lose(this.opened ? "gone" : "direct");
    this.control = pc.createDataChannel("control", { negotiated: true, id: 0 });
    this.inputs = pc.createDataChannel("inputs", { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.inputs.binaryType = "arraybuffer";
    for (const channel of [this.control, this.inputs]) {
      channel.onopen = () => {
        if (pc !== this.pc || this.control?.readyState !== "open" || this.inputs?.readyState !== "open") return;
        this.opened = true;
        clearTimeout(this.timer);
        // Kurz warten: Die andere Seite braucht den Vermittler vielleicht noch.
        setTimeout(() => this.ws?.close(), 2000);
        this.on.open();
      };
      channel.onclose = () => pc === this.pc && this.opened && this.lose("gone");
    }
    this.control.onmessage = (e) => this.on.message(JSON.parse(e.data as string));
    this.inputs.onmessage = (e) => this.on.input(e.data as ArrayBuffer);
    return pc;
  }
}
