/**
 * infestation.ts — World-state escalation engine for AI Solo D&D.
 *
 * Tracks how dangerous the town's surroundings become over time.
 * All functions are pure and synchronous — no DB, no React, no side-effects.
 *
 * Escalation rules:
 *  - 2 ignored quest hooks since last escalation → infestation_level++
 *  - Major failure (player defeated in combat)   → infestation_level++
 *  - Major success (boss / significant win)       → infestation_level--
 *  - Level clamped to [1, 5] at all times
 */

import type { TownState } from '@/types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const INFESTATION_MIN = 1;
export const INFESTATION_MAX = 5;

/** How many ignored hooks trigger an automatic escalation. */
const HOOKS_TO_ESCALATE = 2;

// ---------------------------------------------------------------------------
// Narrative descriptions
// ---------------------------------------------------------------------------

/**
 * Map of infestation level → flavour text shown to the player.
 * Exposed as a constant so the AI prompt builder can reference it directly.
 */
export const INFESTATION_DESCRIPTIONS: Record<number, string> = {
  1: "Strange rumors circulate about missing livestock.",
  2: "Wildlife near town has become unnervingly aggressive.",
  3: "The roads are no longer safe for travelers.",
  4: "Monsters have been spotted at the town gates.",
  5: "The town is under siege. The Alpha stirs.",
};

// ---------------------------------------------------------------------------
// getInfestationDescription
// ---------------------------------------------------------------------------

/**
 * Return the narrative description for the given infestation level.
 *
 * @param level - Infestation level in the range 1–5.
 * @returns Flavour text string describing the current threat level.
 * @throws {RangeError} If `level` is outside the valid 1–5 range.
 *
 * @example
 * getInfestationDescription(1); // → "Strange rumors circulate about missing livestock."
 * getInfestationDescription(5); // → "The town is under siege. The Alpha stirs."
 */
export function getInfestationDescription(level: number): string {
  if (level < INFESTATION_MIN || level > INFESTATION_MAX || !Number.isInteger(level)) {
    throw new RangeError(
      `getInfestationDescription: level must be an integer 1–5, got ${level}`
    );
  }
  return INFESTATION_DESCRIPTIONS[level];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Clamp infestation level to the valid [1, 5] range. */
function clampLevel(level: number): number {
  return Math.max(INFESTATION_MIN, Math.min(INFESTATION_MAX, level));
}

// ---------------------------------------------------------------------------
// hookIgnored
// ---------------------------------------------------------------------------

/**
 * Record that the player ignored a quest hook.
 *
 * Each ignored hook increments `ignored_hooks`. When the count reaches
 * {@link HOOKS_TO_ESCALATE} (2), the infestation level rises by one and
 * the counter resets to zero.
 *
 * @param town - Current town state (not mutated).
 * @returns Updated town state and whether an escalation occurred.
 *
 * @example
 * hookIgnored(town); // first ignore: ignored_hooks = 1, escalated = false
 * hookIgnored(town); // second ignore: infestation_level++, ignored_hooks = 0, escalated = true
 */
export function hookIgnored(
  town: TownState
): { town: TownState; escalated: boolean } {
  const newIgnored = town.ignored_hooks + 1;

  if (newIgnored >= HOOKS_TO_ESCALATE) {
    return {
      town: {
        ...town,
        infestation_level: clampLevel(town.infestation_level + 1),
        ignored_hooks: 0,
      },
      escalated: true,
    };
  }

  return {
    town: { ...town, ignored_hooks: newIgnored },
    escalated: false,
  };
}

// ---------------------------------------------------------------------------
// majorFailure
// ---------------------------------------------------------------------------

/**
 * Record a major failure (player was defeated in combat).
 *
 * Escalates infestation by 1, up to the maximum of 5. If already at max,
 * the level stays at 5 and `escalated` is false.
 *
 * @param town - Current town state (not mutated).
 * @returns Updated town state and whether the level actually increased.
 *
 * @example
 * majorFailure({ ...town, infestation_level: 3 }); // → level 4, escalated: true
 * majorFailure({ ...town, infestation_level: 5 }); // → level 5, escalated: false
 */
export function majorFailure(
  town: TownState
): { town: TownState; escalated: boolean } {
  const alreadyAtMax = town.infestation_level >= INFESTATION_MAX;

  return {
    town: {
      ...town,
      infestation_level: clampLevel(town.infestation_level + 1),
    },
    escalated: !alreadyAtMax,
  };
}

// ---------------------------------------------------------------------------
// majorSuccess
// ---------------------------------------------------------------------------

/**
 * Record a major success (boss defeated or significant victory).
 *
 * Reduces infestation by 1, down to the minimum of 1. If already at min,
 * the level stays at 1 and `reduced` is false.
 *
 * @param town - Current town state (not mutated).
 * @returns Updated town state and whether the level actually decreased.
 *
 * @example
 * majorSuccess({ ...town, infestation_level: 3 }); // → level 2, reduced: true
 * majorSuccess({ ...town, infestation_level: 1 }); // → level 1, reduced: false
 */
export function majorSuccess(
  town: TownState
): { town: TownState; reduced: boolean } {
  const alreadyAtMin = town.infestation_level <= INFESTATION_MIN;

  return {
    town: {
      ...town,
      infestation_level: clampLevel(town.infestation_level - 1),
    },
    reduced: !alreadyAtMin,
  };
}

// ---------------------------------------------------------------------------
// advanceDay
// ---------------------------------------------------------------------------

/**
 * Advance the world clock by one in-game day.
 *
 * Only `days_passed` is incremented here. Hook-based escalation is triggered
 * explicitly via {@link hookIgnored} so the two concerns stay separate.
 *
 * @param town - Current town state (not mutated).
 * @returns New town state with `days_passed` incremented by 1.
 *
 * @example
 * advanceDay({ ...town, days_passed: 4 }); // → { ...town, days_passed: 5 }
 */
export function advanceDay(town: TownState): TownState {
  return { ...town, days_passed: town.days_passed + 1 };
}
