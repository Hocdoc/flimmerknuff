import type { PlayerInput } from "./game";

const KEYS = [
  { left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS", fire: "Space" },
  { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", fire: "Enter" },
] as const;
const GAME_KEYS = new Set<string>(KEYS.flatMap((k) => Object.values(k)));
/** Weg in Pixeln bis zum vollen Ausschlag. */
const STICK_RADIUS = 44;

const down = new Set<string>();
const touch = [
  { x: 0, y: 0, fire: false },
  { x: 0, y: 0, fire: false },
];

export function clearInput(): void {
  down.clear();
  for (const t of touch) Object.assign(t, { x: 0, y: 0, fire: false });
}

/** capture: ob Spieltasten gerade dem Spiel gehören und nicht der Seite. */
export function listenKeys(capture: () => boolean): void {
  addEventListener("keydown", (e) => {
    if (!capture() || e.ctrlKey || e.metaKey || e.altKey || !GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    down.add(e.code);
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  addEventListener("blur", clearInput);
}

export function listenPad(pad: HTMLElement, player: 0 | 1): void {
  const state = touch[player]!;
  const zone = pad.querySelector<HTMLElement>(".stick")!;
  const base = pad.querySelector<HTMLElement>(".base")!;
  const ball = pad.querySelector<HTMLElement>(".ball")!;
  const fire = pad.querySelector<HTMLElement>(".fire")!;
  let origin: { id: number; x: number; y: number } | null = null;

  zone.addEventListener("pointerdown", (e) => {
    if (origin) return;
    zone.setPointerCapture(e.pointerId);
    // Der Stick springt unter den Daumen, man muss ihn nicht genau treffen.
    base.style.translate = "";
    const r = base.getBoundingClientRect();
    base.style.translate = `${e.clientX - r.x - r.width / 2}px ${e.clientY - r.y - r.height / 2}px`;
    origin = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== origin?.id) return;
    const dx = (e.clientX - origin.x) / STICK_RADIUS;
    const dy = (e.clientY - origin.y) / STICK_RADIUS;
    const len = Math.max(1, Math.hypot(dx, dy));
    state.x = dx / len;
    state.y = dy / len;
    ball.style.translate = `${state.x * STICK_RADIUS}px ${state.y * STICK_RADIUS}px`;
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== origin?.id) return;
    origin = null;
    state.x = state.y = 0;
    base.style.translate = ball.style.translate = "";
  };
  zone.addEventListener("lostpointercapture", release);

  fire.addEventListener("pointerdown", (e) => {
    fire.setPointerCapture(e.pointerId);
    state.fire = true;
    fire.classList.add("down");
  });
  fire.addEventListener("lostpointercapture", () => {
    state.fire = false;
    fire.classList.remove("down");
  });
  pad.addEventListener("contextmenu", (e) => e.preventDefault());
}

/** Mehrere Tastensätze gelten zusammen, etwa Pfeile zum Laufen und Leertaste zum Schießen. */
function readKeys(...sets: (0 | 1)[]): PlayerInput {
  const on = (key: keyof (typeof KEYS)[number]) => sets.some((set) => down.has(KEYS[set][key]));
  return { x: Number(on("right")) - Number(on("left")), y: Number(on("down")) - Number(on("up")), fire: on("fire"), analog: false };
}

function readGamepad(pad: Gamepad | null | undefined): PlayerInput | null {
  if (!pad?.connected) return null;
  const pressed = (i: number) => pad.buttons[i]?.pressed ?? false;
  const cross = { x: Number(pressed(15)) - Number(pressed(14)), y: Number(pressed(13)) - Number(pressed(12)) };
  const axis = { x: pad.axes[0] ?? 0, y: pad.axes[1] ?? 0 };
  const stick = Math.hypot(axis.x, axis.y) > 0.25 ? axis : { x: 0, y: 0 };
  return { x: cross.x || stick.x, y: cross.y || stick.y, fire: [0, 1, 2, 3, 5, 7].some(pressed), analog: true };
}

const busy = (i: PlayerInput | null): i is PlayerInput => !!i && (i.x !== 0 || i.y !== 0 || i.fire);

/** Aktuelle Eingabe einer Person; allein gelten alle Tasten und jedes Gamepad. */
export function readInput(player: 0 | 1, alone: boolean): PlayerInput {
  const pads = [...(navigator.getGamepads?.() ?? [])].filter((p) => p !== null);
  const sources = alone ? [readKeys(0, 1), ...pads.map(readGamepad)] : [readKeys(player), readGamepad(pads[player])];
  return sources.find(busy) ?? { ...touch[player]!, analog: true };
}
