/**
 * dice.ts — Server-authoritative dice rolling engine.
 *
 * All functions are pure and synchronous. No client-supplied randomness
 * is accepted; every roll originates here on the server so results cannot
 * be spoofed.
 *
 * Design rules:
 *  - No imports from React, Next.js, or any DB layer.
 *  - No side-effects; every function depends only on its arguments (plus
 *    Math.random, which is the single, controlled entropy source).
 *  - All totals are clamped to a minimum of 1 so a heavy negative modifier
 *    cannot produce a nonsensical zero or negative damage value.
 */

// ---------------------------------------------------------------------------
// Core primitives
// ---------------------------------------------------------------------------

/**
 * Roll a single die with `sides` faces.
 *
 * @param sides - Number of faces (e.g. 6 for a d6, 20 for a d20).
 * @returns A uniformly-distributed integer in the range [1, sides].
 * @throws {RangeError} If `sides` is less than 1.
 *
 * @example
 * rollDie(6);  // → 1 | 2 | 3 | 4 | 5 | 6
 * rollDie(20); // → 1 … 20
 */
export function rollDie(sides: number): number {
  if (sides < 1 || !Number.isInteger(sides)) {
    throw new RangeError(`rollDie: sides must be a positive integer, got ${sides}`);
  }
  return Math.floor(Math.random() * sides) + 1;
}

/**
 * Roll `count` dice each with `sides` faces and return the individual rolls
 * together with their combined total.
 *
 * @param count - How many dice to roll (e.g. 2 for "2d6").
 * @param sides - Faces per die.
 * @returns An object containing the `rolls` array and the `total` sum.
 * @throws {RangeError} If `count` or `sides` is less than 1.
 *
 * @example
 * rollDice(2, 6); // → { rolls: [3, 5], total: 8 }
 * rollDice(3, 4); // → { rolls: [1, 4, 2], total: 7 }
 */
export function rollDice(count: number, sides: number): { rolls: number[]; total: number } {
  if (count < 1 || !Number.isInteger(count)) {
    throw new RangeError(`rollDice: count must be a positive integer, got ${count}`);
  }

  const rolls: number[] = Array.from({ length: count }, () => rollDie(sides));
  const total = rolls.reduce((sum, r) => sum + r, 0);

  return { rolls, total };
}

// ---------------------------------------------------------------------------
// Advantage / disadvantage
// ---------------------------------------------------------------------------

/**
 * Roll a d20 with **advantage**: roll twice and take the higher result.
 * Used when the rules grant a beneficial circumstance to the player.
 *
 * @returns Both raw rolls and the winning (higher) `result`.
 *
 * @example
 * rollWithAdvantage(); // → { rolls: [7, 14], result: 14 }
 */
export function rollWithAdvantage(): { rolls: [number, number]; result: number } {
  const rolls: [number, number] = [rollDie(20), rollDie(20)];
  const result = Math.max(...rolls);
  return { rolls, result };
}

/**
 * Roll a d20 with **disadvantage**: roll twice and take the lower result.
 * Used when conditions penalise the player (darkness, poisoned, etc.).
 *
 * @returns Both raw rolls and the losing (lower) `result`.
 *
 * @example
 * rollWithDisadvantage(); // → { rolls: [7, 14], result: 7 }
 */
export function rollWithDisadvantage(): { rolls: [number, number]; result: number } {
  const rolls: [number, number] = [rollDie(20), rollDie(20)];
  const result = Math.min(...rolls);
  return { rolls, result };
}

// ---------------------------------------------------------------------------
// Dice notation parser
// ---------------------------------------------------------------------------

/**
 * Regex that matches standard dice notation:
 *   - Group 1 (count)    — number of dice      e.g. "2" in "2d6+3"
 *   - Group 2 (sides)    — faces per die        e.g. "6"
 *   - Group 3 (modifier) — optional ±N modifier e.g. "+3" or "-1"
 */
const DICE_NOTATION_RE = /^(\d+)d(\d+)([+-]\d+)?$/i;

/**
 * Parse a dice notation string and roll it, returning a full breakdown.
 *
 * Supported formats:
 *  - `"2d6"`   — two six-sided dice, no modifier
 *  - `"2d6+3"` — two six-sided dice plus 3
 *  - `"1d4-1"` — one four-sided die minus 1 (total clamped to minimum 1)
 *
 * The final `total` is always clamped to a minimum of **1** so that large
 * negative modifiers cannot produce invalid zero or negative values.
 *
 * @param notation - Dice string in XdY or XdY±Z format.
 * @returns Breakdown with the original `notation`, individual `rolls`,
 *          the numeric `modifier`, and the clamped `total`.
 * @throws {Error} If `notation` does not match the expected format.
 *
 * @example
 * parseDiceNotation("2d6+3"); // → { notation: "2d6+3", rolls: [4,2], modifier: 3, total: 9 }
 * parseDiceNotation("1d8");   // → { notation: "1d8",   rolls: [6],   modifier: 0, total: 6 }
 * parseDiceNotation("1d4-1"); // → { notation: "1d4-1", rolls: [1],   modifier:-1, total: 1 }
 */
export function parseDiceNotation(notation: string): {
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
} {
  const trimmed = notation.trim();
  const match = DICE_NOTATION_RE.exec(trimmed);

  if (!match) {
    throw new Error(
      `parseDiceNotation: invalid notation "${notation}". ` +
        'Expected format: XdY, XdY+Z, or XdY-Z (e.g. "2d6+3")'
    );
  }

  const count = parseInt(match[1], 10);
  const sides = parseInt(match[2], 10);
  const modifier = match[3] ? parseInt(match[3], 10) : 0;

  const { rolls } = rollDice(count, sides);
  const rawTotal = rolls.reduce((sum, r) => sum + r, 0) + modifier;
  const total = Math.max(1, rawTotal);

  return { notation: trimmed, rolls, modifier, total };
}

// ---------------------------------------------------------------------------
// Critical hit / fail detection
// ---------------------------------------------------------------------------

/**
 * Return `true` when a d20 roll is a **natural 20** (critical hit).
 *
 * A natural 20 always hits regardless of the target's AC and typically
 * doubles the damage dice rolled.
 *
 * @param roll - The raw d20 result (1–20).
 *
 * @example
 * isCriticalHit(20); // → true
 * isCriticalHit(19); // → false
 */
export function isCriticalHit(roll: number): boolean {
  return roll === 20;
}

/**
 * Return `true` when a d20 roll is a **natural 1** (critical failure /
 * fumble).
 *
 * A natural 1 always misses regardless of any attack bonus.
 *
 * @param roll - The raw d20 result (1–20).
 *
 * @example
 * isCriticalFail(1);  // → true
 * isCriticalFail(2);  // → false
 */
export function isCriticalFail(roll: number): boolean {
  return roll === 1;
}
