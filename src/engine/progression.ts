/**
 * progression.ts — XP tracking and level-up engine for AI Solo D&D.
 *
 * Pure, synchronous, no side-effects. All stat changes are calculated from
 * CLASS_DEFINITIONS so progression is fully deterministic.
 *
 * Level cap: 5
 * XP thresholds follow 5e simplified progression.
 */

import type { Character } from '@/types';
import {
  CLASS_DEFINITIONS,
  calculateMaxHP,
  getSpellSlotsMax,
  getFeaturesAtLevel,
} from './character';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * XP required to *reach* each level.
 * Index corresponds to level number: XP_THRESHOLDS[2] = 300 means level 2
 * starts at 300 XP. Index 0 is unused (no "level 0").
 */
export const XP_THRESHOLDS = [0, 0, 300, 900, 2700, 6500] as const;

/** Maximum level a character can reach. */
export const LEVEL_CAP = 5;

// ---------------------------------------------------------------------------
// calculateLevel
// ---------------------------------------------------------------------------

/**
 * Determine what level a character should be based on their total XP.
 *
 * Iterates the XP thresholds from highest to lowest, returning the first
 * level whose threshold the character has met or exceeded.
 * Always capped at {@link LEVEL_CAP}.
 *
 * @param xp - Total XP accumulated (must be >= 0).
 * @returns Level in the range 1–5.
 *
 * @example
 * calculateLevel(0);     // → 1
 * calculateLevel(299);   // → 1
 * calculateLevel(300);   // → 2
 * calculateLevel(6500);  // → 5
 * calculateLevel(99999); // → 5  (capped)
 */
export function calculateLevel(xp: number): number {
  for (let level = LEVEL_CAP; level >= 2; level--) {
    if (xp >= XP_THRESHOLDS[level]) return level;
  }
  return 1;
}

// ---------------------------------------------------------------------------
// xpToNextLevel
// ---------------------------------------------------------------------------

/**
 * Return how much XP is still needed to reach the next level.
 *
 * Returns `0` when the character is at the level cap — there is no next
 * level to progress toward.
 *
 * @param currentXP - Character's current XP total.
 * @returns XP remaining until next level-up, or 0 at cap.
 *
 * @example
 * xpToNextLevel(0);    // → 300   (need 300 to reach level 2)
 * xpToNextLevel(300);  // → 600   (need 900 to reach level 3)
 * xpToNextLevel(6500); // → 0     (at cap)
 */
export function xpToNextLevel(currentXP: number): number {
  const currentLevel = calculateLevel(currentXP);
  if (currentLevel >= LEVEL_CAP) return 0;
  return XP_THRESHOLDS[currentLevel + 1] - currentXP;
}

// ---------------------------------------------------------------------------
// applyLevelUp
// ---------------------------------------------------------------------------

/**
 * Calculate the stat changes that result from reaching `newLevel`.
 *
 * HP increases by `hp_per_level` for the character's class.
 * The bonus HP is also added to `hp_current` (leveling up fully restores
 * the gained HP — standard 5e short-rest behaviour on level-up).
 *
 * Spell slots are recalculated from the class definition for `newLevel`.
 * `spell_slots_current` is set equal to `spell_slots_max` so the character
 * enters the new level with fresh slots (matching a long rest on level-up).
 *
 * @param character - The character who just leveled up.
 * @param newLevel  - The level they are advancing to (must be > character.level).
 * @returns A partial Character containing only the fields that change.
 *
 * @example
 * applyLevelUp(fighter, 2);
 * // → { level: 2, hp_max: 16, hp_current: 16, spell_slots_max: {}, spell_slots_current: {} }
 */
export function applyLevelUp(
  character: Character,
  newLevel: number
): Pick<Character, 'level' | 'hp_max' | 'hp_current' | 'spell_slots_max' | 'spell_slots_current'> {
  const def = CLASS_DEFINITIONS[character.class];
  const hpGain = def.hp_per_level;
  const newHpMax = calculateMaxHP(character.class, newLevel);
  const newHpCurrent = Math.min(character.hp_current + hpGain, newHpMax);

  const newSlotsMax = getSpellSlotsMax(character.class, newLevel);
  // Grant full slots on level-up (long rest equivalent)
  const newSlotsCurrent = { ...newSlotsMax };

  return {
    level: newLevel,
    hp_max: newHpMax,
    hp_current: newHpCurrent,
    spell_slots_max: newSlotsMax,
    spell_slots_current: newSlotsCurrent,
  };
}

// ---------------------------------------------------------------------------
// awardXP
// ---------------------------------------------------------------------------

/**
 * Add `xpGained` to a character and detect level-up transitions.
 *
 * This function is **pure** — it does not mutate the character or call the
 * database. The caller is responsible for persisting the result.
 *
 * Features unlocked at the new level are collected from `getFeaturesAtLevel`
 * so the caller can surface them in the narrative.
 *
 * @param character - Current character state.
 * @param xpGained  - Amount of XP to award (must be > 0).
 * @returns Breakdown of new XP total, new level, whether a level-up occurred,
 *          and any features gained.
 *
 * @example
 * awardXP(fighter, 300);
 * // fighter was level 1 (0 XP) → now 300 XP = level 2
 * // → { newXP: 300, newLevel: 2, leveledUp: true, featuresGained: ['Action Surge'] }
 *
 * awardXP(fighter, 50);
 * // fighter at 0 XP + 50 = 50, still level 1
 * // → { newXP: 50, newLevel: 1, leveledUp: false, featuresGained: [] }
 */
export function awardXP(
  character: Character,
  xpGained: number
): { newXP: number; newLevel: number; leveledUp: boolean; featuresGained: string[] } {
  const newXP = character.xp + xpGained;
  const oldLevel = character.level;
  const newLevel = calculateLevel(newXP);
  const leveledUp = newLevel > oldLevel;

  // Collect features for every level crossed (handles multi-level jumps)
  const featuresGained: string[] = [];
  if (leveledUp) {
    for (let lvl = oldLevel + 1; lvl <= newLevel; lvl++) {
      featuresGained.push(...getFeaturesAtLevel(character.class, lvl));
    }
  }

  return { newXP, newLevel, leveledUp, featuresGained };
}
