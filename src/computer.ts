import { clamp, IDLE, type PlayerInput, type Skill } from "./game";

/** Wie oft der Computer je Schritt gedanklich abschweift; auf Schwer nie. */
const DRIFT = [0.012, 0.004, 0] as const;

/** Macht den Computergegner menschlicher: Ab und zu passt er kurz nicht auf, und zwar öfter, wenn er führt. */
export class Daydreamer {
  private left = 0;
  constructor(
    private skill: Skill,
    private random: () => number,
  ) {}

  /** lead: Vorsprung des Computers in Punkten. */
  filter(input: PlayerInput, lead: number): PlayerInput {
    if (this.left > 0) this.left--;
    else if (this.random() < DRIFT[this.skill] * (1 + clamp(lead, -1, 3) * 0.6)) this.left = 20 + Math.floor(this.random() * 25);
    return this.left > 0 ? { ...IDLE, analog: true } : input;
  }
}
