import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { clearInput, listenKeys, readInput } from "../src/input";

const handlers: Record<string, (e: unknown) => void> = {};
const press = (...codes: string[]) => codes.forEach((code) => handlers.keydown!({ code, preventDefault() {} }));

beforeAll(() => {
  vi.stubGlobal("addEventListener", (type: string, handler: (e: unknown) => void) => (handlers[type] = handler));
  vi.stubGlobal("navigator", { getGamepads: () => [] });
  listenKeys(() => true);
});
beforeEach(clearInput);
afterAll(() => vi.unstubAllGlobals());

it("nimmt allein beide Tastensätze, auch gemischt", () => {
  for (const [move, fire] of [["KeyD", "Space"], ["ArrowRight", "Enter"], ["ArrowRight", "Space"], ["KeyD", "Enter"]] as const) {
    clearInput();
    press(move, fire);
    expect(readInput(0, true)).toEqual({ x: 1, y: 0, fire: true, analog: false });
  }
});

it("trennt die Tastensätze zu zweit", () => {
  press("ArrowRight", "Space");
  expect(readInput(0, false)).toMatchObject({ x: 0, fire: true });
  expect(readInput(1, false)).toMatchObject({ x: 1, fire: false });
});
