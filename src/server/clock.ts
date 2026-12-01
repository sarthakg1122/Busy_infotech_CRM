/**
 * Every service reads the current time from here instead of calling `new Date()`.
 * Tests and the seed script substitute a fixed clock, which is how the demo data
 * gets eight weeks of history while still going through the real services.
 */
let source: () => Date = () => new Date();

export function now(): Date {
  return source();
}

export function setClock(fn: () => Date): void {
  source = fn;
}

export function resetClock(): void {
  source = () => new Date();
}
