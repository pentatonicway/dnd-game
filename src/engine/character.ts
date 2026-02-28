/**
 * character.ts — Character creation and stat calculation engine.
 *
 * Pure, synchronous functions. No React, no DB, no side-effects.
 * All randomness (HP rolls etc.) uses averages defined in CLASS_DEFINITIONS
 * so results are fully deterministic and predictable.
 */

import type { Character, InventoryItem } from '@/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Internal shape for a class definition entry. */
interface ClassDefinition {
  hit_die: number;
  base_hp: number;
  hp_per_level: number;
  proficiency_bonus: [number, number, number, number, number];
  features_by_level: Partial<Record<number, string[]>>;
  /** Outer key = spell level (1/2/3). Inner key = character level (1-5). */
  spell_slots: Partial<Record<number, Partial<Record<number, number>>>>;
}

// ---------------------------------------------------------------------------
// CLASS_DEFINITIONS
// ---------------------------------------------------------------------------

/**
 * Canonical stat block for each playable class (levels 1–5).
 *
 * `hp_per_level` uses the average roll (hit_die / 2 + 1) so HP is
 * deterministic and fair — no lucky or unlucky level-up rolls.
 *
 * `spell_slots[spellLevel][characterLevel]` = number of slots available.
 * Non-spellcasting classes use an empty object.
 */
export const CLASS_DEFINITIONS: Record<Character['class'], ClassDefinition> = {
  fighter: {
    hit_die: 10,
    base_hp: 10,
    hp_per_level: 6,                       // avg of d10 = 5.5, rounded up to 6
    proficiency_bonus: [2, 2, 2, 2, 3],    // index = level - 1
    features_by_level: {
      1: ['Second Wind'],
      2: ['Action Surge'],
      5: ['Extra Attack'],
    },
    spell_slots: {},
  },

  wizard: {
    hit_die: 6,
    base_hp: 6,
    hp_per_level: 4,                       // avg of d6 = 3.5, rounded up to 4
    proficiency_bonus: [2, 2, 2, 2, 3],
    features_by_level: {
      1: ['Arcane Recovery'],
    },
    spell_slots: {
      1: { 1: 2, 2: 3, 3: 4, 4: 4, 5: 4 },
      2: { 1: 0, 2: 0, 3: 2, 4: 3, 5: 3 },
      3: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 2 },
    },
  },

  rogue: {
    hit_die: 8,
    base_hp: 8,
    hp_per_level: 5,                       // avg of d8 = 4.5, rounded up to 5
    proficiency_bonus: [2, 2, 2, 2, 3],
    features_by_level: {
      1: ['Sneak Attack 1d6'],
      3: ['Sneak Attack 2d6'],
      5: ['Sneak Attack 3d6', 'Cunning Action'],
    },
    spell_slots: {},
  },

  cleric: {
    hit_die: 8,
    base_hp: 8,
    hp_per_level: 5,
    proficiency_bonus: [2, 2, 2, 2, 3],
    features_by_level: {
      1: ['Turn Undead'],
      2: ['Channel Divinity'],
    },
    spell_slots: {
      1: { 1: 2, 2: 3, 3: 4, 4: 4, 5: 4 },
      2: { 1: 0, 2: 0, 3: 2, 4: 3, 5: 3 },
      3: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 2 },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// STARTING_INVENTORY
// ---------------------------------------------------------------------------

/**
 * Default gear granted to each class at character creation.
 *
 * Armor items carry their AC value in the `effect` field so that
 * `calculateAC` can parse it without a separate lookup table.
 */
export const STARTING_INVENTORY: Record<Character['class'], InventoryItem[]> = {
  fighter: [
    { name: 'Longsword',   type: 'weapon',     damage: '1d8' },
    { name: 'Chain Mail',  type: 'armor',      effect: 'AC 16' },
  ],

  wizard: [
    { name: 'Quarterstaff',    type: 'weapon',     damage: '1d6' },
    { name: 'Spellbook',       type: 'quest' },
    { name: 'Healing Potion',  type: 'consumable', effect: 'Restore 2d4+2 HP' },
    { name: 'Healing Potion',  type: 'consumable', effect: 'Restore 2d4+2 HP' },
  ],

  rogue: [
    { name: 'Shortsword',    type: 'weapon', damage: '1d6' },
    { name: 'Leather Armor', type: 'armor',  effect: 'AC 11' },
    { name: 'Thieves Tools', type: 'quest' },
  ],

  cleric: [
    { name: 'Mace',           type: 'weapon',     damage: '1d6' },
    { name: 'Scale Mail',     type: 'armor',      effect: 'AC 14' },
    { name: 'Holy Symbol',    type: 'quest' },
    { name: 'Healing Potion', type: 'consumable', effect: 'Restore 2d4+2 HP' },
  ],
} as const;

// ---------------------------------------------------------------------------
// Stat calculation helpers
// ---------------------------------------------------------------------------

/**
 * Calculate maximum HP for a class at the given level.
 *
 * Formula: `base_hp + (hp_per_level × (level - 1))`
 *
 * Level 1 always uses the full hit die value (base_hp) rather than the
 * average roll, matching standard 5e character creation rules.
 *
 * @param characterClass - One of the four playable classes.
 * @param level          - Character level in the range 1–5.
 * @returns Maximum hit point total as a positive integer.
 *
 * @example
 * calculateMaxHP('fighter', 1); // → 10
 * calculateMaxHP('fighter', 3); // → 10 + 6 + 6 = 22
 * calculateMaxHP('wizard',  1); // → 6
 */
export function calculateMaxHP(
  characterClass: Character['class'],
  level: number
): number {
  const def = CLASS_DEFINITIONS[characterClass];
  return def.base_hp + def.hp_per_level * (level - 1);
}

/**
 * Return spell-slot maximums for the given class at the given level.
 *
 * Each key in the returned object is a spell-level string ('1', '2', '3').
 * Slots with a count of 0 are omitted so callers can rely on key presence
 * to check spellcasting availability.
 *
 * Non-spellcasting classes (fighter, rogue) always return `{}`.
 *
 * @param characterClass - One of the four playable classes.
 * @param level          - Character level in the range 1–5.
 * @returns A `Record<string, number>` of spell level → slot count.
 *
 * @example
 * getSpellSlotsMax('wizard',  1); // → { '1': 2 }
 * getSpellSlotsMax('wizard',  2); // → { '1': 3 }
 * getSpellSlotsMax('wizard',  3); // → { '1': 4, '2': 2 }
 * getSpellSlotsMax('fighter', 3); // → {}
 */
export function getSpellSlotsMax(
  characterClass: Character['class'],
  level: number
): Record<string, number> {
  const { spell_slots } = CLASS_DEFINITIONS[characterClass];

  const result: Record<string, number> = {};

  for (const [spellLevelStr, byCharLevel] of Object.entries(spell_slots)) {
    const count = byCharLevel?.[level] ?? 0;
    if (count > 0) {
      result[spellLevelStr] = count;
    }
  }

  return result;
}

/**
 * Derive armor class from a character's inventory.
 *
 * Scans for items of type `'armor'` whose `effect` field matches the
 * pattern `"AC <number>"`. Returns the highest AC found, or 10 (unarmored
 * baseline) when no armor is present.
 *
 * @param inventory - Array of inventory items to inspect.
 * @returns Effective armor class as a positive integer (minimum 10).
 *
 * @example
 * calculateAC([{ name: 'Chain Mail', type: 'armor', effect: 'AC 16' }]); // → 16
 * calculateAC([]);                                                          // → 10
 */
export function calculateAC(inventory: InventoryItem[]): number {
  const AC_PATTERN = /\bAC\s+(\d+)\b/i;
  let best = 10; // unarmored baseline

  for (const item of inventory) {
    if (item.type !== 'armor' || !item.effect) continue;
    const match = AC_PATTERN.exec(item.effect);
    if (match) {
      const ac = parseInt(match[1], 10);
      if (ac > best) best = ac;
    }
  }

  return best;
}

/**
 * Return the proficiency bonus for a given character level.
 *
 * All four classes share the same proficiency progression in this game:
 * +2 for levels 1–4, +3 for level 5.
 *
 * @param level - Character level in the range 1–5.
 * @returns Proficiency bonus as a positive integer.
 * @throws {RangeError} If level is outside the 1–5 range.
 *
 * @example
 * getProficiencyBonus(1); // → 2
 * getProficiencyBonus(4); // → 2
 * getProficiencyBonus(5); // → 3
 */
export function getProficiencyBonus(level: number): number {
  if (level < 1 || level > 5 || !Number.isInteger(level)) {
    throw new RangeError(
      `getProficiencyBonus: level must be an integer 1–5, got ${level}`
    );
  }
  // All classes share the same array; use fighter as the reference.
  return CLASS_DEFINITIONS.fighter.proficiency_bonus[level - 1];
}

/**
 * Return all class features unlocked **at** the specified level.
 *
 * Only features from the exact level are returned — not cumulative features
 * from previous levels. Callers that need a full feature list should
 * accumulate across levels 1 → current.
 *
 * @param characterClass - One of the four playable classes.
 * @param level          - The level whose features to retrieve.
 * @returns Array of feature name strings (may be empty).
 *
 * @example
 * getFeaturesAtLevel('fighter', 1); // → ['Second Wind']
 * getFeaturesAtLevel('fighter', 5); // → ['Extra Attack']
 * getFeaturesAtLevel('fighter', 4); // → []
 */
export function getFeaturesAtLevel(
  characterClass: Character['class'],
  level: number
): string[] {
  const def = CLASS_DEFINITIONS[characterClass];
  return def.features_by_level[level] ?? [];
}

// ---------------------------------------------------------------------------
// Character factory
// ---------------------------------------------------------------------------

/**
 * Build a new level-1 `Character` object for the given class.
 *
 * This function is **pure** — it never touches the database. The caller is
 * responsible for persisting the returned object (e.g. via `createCharacter`
 * in `src/lib/db.ts`).
 *
 * Starting state:
 *  - Level 1, 0 XP
 *  - hp_current = hp_max = base_hp for the class
 *  - spell_slots_current = spell_slots_max (full slots at creation)
 *  - Inventory from STARTING_INVENTORY
 *  - active_quest = null
 *
 * The returned object intentionally omits `id` and `created_at` since those
 * are generated by the database layer.
 *
 * @param characterClass - The class to create.
 * @returns A fully-initialised character ready for DB insertion.
 *
 * @example
 * const newChar = createCharacter('wizard');
 * // newChar.hp_max           → 6
 * // newChar.spell_slots_max  → { '1': 2 }
 * // newChar.inventory[0]     → { name: 'Quarterstaff', type: 'weapon', damage: '1d6' }
 */
export function createCharacter(
  characterClass: Character['class']
): Omit<Character, 'id' | 'created_at'> {
  const hp = calculateMaxHP(characterClass, 1);
  const slotsMax = getSpellSlotsMax(characterClass, 1);

  // Deep-copy inventory so mutations on one character don't affect others.
  const inventory: InventoryItem[] = STARTING_INVENTORY[characterClass].map(
    (item) => ({ ...item })
  );

  return {
    class:                characterClass,
    level:                1,
    xp:                   0,
    hp_current:           hp,
    hp_max:               hp,
    spell_slots_current:  { ...slotsMax },
    spell_slots_max:      { ...slotsMax },
    inventory,
    active_quest:         null,
  };
}
