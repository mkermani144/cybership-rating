import type { Clock } from "../../domain/ports/clock.js";

/** Production clock. */
export class SystemClock implements Clock {
  public now(): number {
    return Date.now();
  }
}
