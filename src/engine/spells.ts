/**
 * spells.ts — Spell casting and resolution engine for AI Solo D&D.
 *
 * Pure, synchronous, server-authoritative. No DB calls, no React.
 *
 * Design notes:
 *  - Spell slots are tracked as Record<string, number> where the key is the
 *    spell-level string ('1', '2', '3') — matching the Character type exactly.
 *  - resolveSpellEffect is the single source of truth for numeric outcomes.
 *    Buff/utility spells return value: 0 with a descriptive log.
 *  - castSpell returns a new `updatedSlots` object; the caller owns the merge
 *    back onto the character and any DB persistence.
 */

import type { Character } from '@/types';
import { parseDiceNotation } from './dice';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SpellDefinition {
  name: string;
  /** Spell slot level required to cast (1, 2, or 3). */
  level: number;
  classes: ('wizard' | 'cleric')[];
  type: 'damage' | 'heal' | 'utility' | 'buff';
  /**
   * For damage/heal spells: a dice notation string (e.g. "3d4+3").
   * For buff/utility spells: a short descriptor (e.g. "+5_ac_one_round").
   */
  effect: string;
  description: string;
  targets: 'enemy' | 'self' | 'ally';
}

// ---------------------------------------------------------------------------
// Spell registry
// ---------------------------------------------------------------------------

/**
 * All curated spells indexed by their lookup key (snake_case slug).
 * Wizard has 6 spells across levels 1–3; cleric has 6 spells across levels 1–3.
 */
export const SPELLS: Record<string, SpellDefinition> = {
  // ── Wizard spells ──────────────────────────────────────────────────────
  magic_missile: {
    name: 'Magic Missile',
    level: 1,
    classes: ['wizard'],
    type: 'damage',
    effect: '3d4+3',    // 3 darts, each 1d4+1 — auto-hit, no attack roll needed
    description: 'Three glowing darts of magical force.',
    targets: 'enemy',
  },
  burning_hands: {
    name: 'Burning Hands',
    level: 1,
    classes: ['wizard'],
    type: 'damage',
    effect: '3d6',
    description: 'A thin sheet of flames.',
    targets: 'enemy',
  },
  shield: {
    name: 'Shield',
    level: 1,
    classes: ['wizard'],
    type: 'buff',
    effect: '+5_ac_one_round',
    description: 'An invisible barrier of magical force.',
    targets: 'self',
  },
  misty_step: {
    name: 'Misty Step',
    level: 2,
    classes: ['wizard'],
    type: 'utility',
    effect: 'bonus_action_reposition',
    description: 'Teleport up to 30 feet.',
    targets: 'self',
  },
  fireball: {
    name: 'Fireball',
    level: 3,
    classes: ['wizard'],
    type: 'damage',
    effect: '8d6',
    description: 'A bright streak that explodes in a roar of flame.',
    targets: 'enemy',
  },
  ice_knife: {
    name: 'Ice Knife',
    level: 1,
    classes: ['wizard'],
    type: 'damage',
    effect: '1d10',
    description: 'A shard of ice that explodes on impact.',
    targets: 'enemy',
  },

  // ── Cleric spells ──────────────────────────────────────────────────────
  cure_wounds: {
    name: 'Cure Wounds',
    level: 1,
    classes: ['cleric'],
    type: 'heal',
    effect: '1d8+2',
    description: 'A creature you touch regains HP.',
    targets: 'self',
  },
  guiding_bolt: {
    name: 'Guiding Bolt',
    level: 1,
    classes: ['cleric'],
    type: 'damage',
    effect: '4d6',
    description: 'A flash of light streaks toward a creature.',
    targets: 'enemy',
  },
  bless: {
    name: 'Bless',
    level: 1,
    classes: ['cleric'],
    type: 'buff',
    effect: '+1d4_attack_rolls_3_rounds',
    description: 'Bless up to three creatures.',
    targets: 'self',
  },
  spiritual_weapon: {
    name: 'Spiritual Weapon',
    level: 2,
    classes: ['cleric'],
    type: 'damage',
    effect: '1d8+2',
    description: 'A floating spectral weapon attacks for you.',
    targets: 'enemy',
  },
  prayer_of_healing: {
    name: 'Prayer of Healing',
    level: 2,
    classes: ['cleric'],
    type: 'heal',
    effect: '2d8+2',
    description: 'Healing washes over you.',
    targets: 'self',
  },
  spirit_guardians: {
    name: 'Spirit Guardians',
    level: 3,
    classes: ['cleric'],
    type: 'damage',
    effect: '3d8_per_round',
    description: 'Spectral forms swirl around you.',
    targets: 'enemy',
  },
} as const;

// ---------------------------------------------------------------------------
// Dice notation detection
// ---------------------------------------------------------------------------

/** Matches standard dice strings like "3d4+3", "1d8", "8d6". */
const DICE_NOTATION_RE = /^\d+d\d+([+-]\d+)?$/i;

/** Return true when `effect` looks like a rollable dice expression. */
function isDiceNotation(effect: string): boolean {
  // spirit_guardians uses '3d8_per_round' — strip suffix first
  const stripped = effect.replace(/_per_round$/, '');
  return DICE_NOTATION_RE.test(stripped);
}

/** Normalise the effect string to a plain dice notation for rolling. */
function normalisedEffect(effect: string): string {
  return effect.replace(/_per_round$/, '');
}

// ---------------------------------------------------------------------------
// Character level → max spell level mapping
// ---------------------------------------------------------------------------

/**
 * Highest spell level accessible at a given character level.
 *
 * Level 1–2 → spell level 1
 * Level 3–4 → spell level 2
 * Level 5   → spell level 3
 */
function maxSpellLevel(characterLevel: number): number {
  if (characterLevel >= 5) return 3;
  if (characterLevel >= 3) return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// getSpellsForClass
// ---------------------------------------------------------------------------

/**
 * Return all spells available to a class, regardless of character level.
 *
 * @param characterClass - `'wizard'` or `'cleric'`
 * @returns Array of {@link SpellDefinition} objects for that class.
 *
 * @example
 * getSpellsForClass('wizard'); // → [magic_missile, burning_hands, shield, misty_step, fireball, ice_knife]
 */
export function getSpellsForClass(
  characterClass: 'wizard' | 'cleric'
): SpellDefinition[] {
  return Object.values(SPELLS).filter((spell) =>
    spell.classes.includes(characterClass)
  );
}

// ---------------------------------------------------------------------------
// getAvailableSpells
// ---------------------------------------------------------------------------

/**
 * Return spells accessible to a class at a given character level.
 *
 * Filters by both class membership and the character-level → spell-level cap:
 * - Levels 1–2: spell levels 1 only
 * - Levels 3–4: spell levels 1–2
 * - Level 5:    spell levels 1–3
 *
 * @param characterClass  - `'wizard'` or `'cleric'`
 * @param characterLevel  - Character level 1–5
 * @returns Filtered array of {@link SpellDefinition}.
 *
 * @example
 * getAvailableSpells('wizard', 1); // only level-1 wizard spells
 * getAvailableSpells('wizard', 5); // all wizard spells
 */
export function getAvailableSpells(
  characterClass: 'wizard' | 'cleric',
  characterLevel: number
): SpellDefinition[] {
  const cap = maxSpellLevel(characterLevel);
  return Object.values(SPELLS).filter(
    (spell) => spell.classes.includes(characterClass) && spell.level <= cap
  );
}

// ---------------------------------------------------------------------------
// castSpell
// ---------------------------------------------------------------------------

/**
 * Attempt to cast a spell, consuming one slot of the spell's level.
 *
 * Validates:
 *  1. The spell key exists.
 *  2. The character's class can cast the spell.
 *  3. The character has at least one slot of the required spell level.
 *
 * Does **not** roll damage — call {@link resolveSpellEffect} for that.
 * Does **not** mutate the character — returns `updatedSlots` for the caller
 * to merge and persist.
 *
 * @param spellKey  - Registry key (e.g. `'magic_missile'`).
 * @param character - Current character state.
 * @returns Success flag, updated slot map, spell definition, and optional reason.
 *
 * @example
 * castSpell('magic_missile', wizard);
 * // → { success: true, updatedSlots: { '1': 1 }, spell: {...}, reason: undefined }
 *
 * castSpell('magic_missile', { ...wizard, spell_slots_current: { '1': 0 } });
 * // → { success: false, updatedSlots: { '1': 0 }, spell: {...}, reason: 'No spell slots remaining...' }
 */
export function castSpell(
  spellKey: string,
  character: Character
): {
  success: boolean;
  updatedSlots: Record<string, number>;
  spell: SpellDefinition;
  reason?: string;
} {
  const spell = SPELLS[spellKey];

  if (!spell) {
    throw new Error(
      `castSpell: unknown spell key "${spellKey}". ` +
        `Valid keys: ${Object.keys(SPELLS).join(', ')}`
    );
  }

  // Class check
  const classKey = character.class as 'wizard' | 'cleric';
  if (!spell.classes.includes(classKey)) {
    return {
      success: false,
      updatedSlots: { ...character.spell_slots_current },
      spell,
      reason: `${character.class} cannot cast ${spell.name}.`,
    };
  }

  const slotKey = String(spell.level);
  const currentSlots = character.spell_slots_current[slotKey] ?? 0;

  if (currentSlots <= 0) {
    return {
      success: false,
      updatedSlots: { ...character.spell_slots_current },
      spell,
      reason: `No spell slots remaining for level ${spell.level} spells. Consider a Long Rest.`,
    };
  }

  // Consume one slot
  const updatedSlots: Record<string, number> = {
    ...character.spell_slots_current,
    [slotKey]: currentSlots - 1,
  };

  return { success: true, updatedSlots, spell };
}

// ---------------------------------------------------------------------------
// resolveSpellEffect
// ---------------------------------------------------------------------------

/**
 * Roll and resolve the numeric effect of a spell.
 *
 * - **Damage spells** (including magic_missile, which auto-hits): roll the
 *   effect dice and return the total as `value`.
 * - **Heal spells**: same dice roll, `type` reported as `'heal'`.
 * - **Buff / utility spells**: `value` is 0; `log` describes the effect.
 *   The route handler is responsible for applying the mechanical state change
 *   (e.g. adding +5 AC for Shield).
 *
 * `spirit_guardians` uses `"3d8_per_round"` — the `_per_round` suffix is
 * stripped before rolling; the caller tracks the ongoing effect.
 *
 * @param spellKey  - Registry key (e.g. `'fireball'`).
 * @param character - Caster (used for contextual log messages).
 * @returns `{ value, log, type }` — value is 0 for buff/utility spells.
 * @throws {Error} If spellKey is not found.
 *
 * @example
 * resolveSpellEffect('magic_missile', wizard);
 * // → { value: 9, log: 'Magic Missile hits for 9 force damage! (auto-hit)', type: 'damage' }
 *
 * resolveSpellEffect('shield', wizard);
 * // → { value: 0, log: 'Shield raises your AC by 5 for this round.', type: 'buff' }
 */
export function resolveSpellEffect(
  spellKey: string,
  character: Character
): { value: number; log: string; type: SpellDefinition['type'] } {
  const spell = SPELLS[spellKey];

  if (!spell) {
    throw new Error(
      `resolveSpellEffect: unknown spell key "${spellKey}". ` +
        `Valid keys: ${Object.keys(SPELLS).join(', ')}`
    );
  }

  // ── Buff / utility spells ───────────────────────────────────────────────
  if (spell.type === 'buff' || spell.type === 'utility') {
    const log = buildBuffLog(spell);
    return { value: 0, log, type: spell.type };
  }

  // ── Damage / heal spells ────────────────────────────────────────────────
  if (!isDiceNotation(spell.effect)) {
    // Fallback for any non-dice effect strings (shouldn't occur with current
    // spell list, but guards against future additions)
    return {
      value: 0,
      log: `${spell.name}: ${spell.description}`,
      type: spell.type,
    };
  }

  const notation = normalisedEffect(spell.effect);
  const { total, rolls } = parseDiceNotation(notation);

  const rollStr = rolls.join(', ');
  const isPerRound = spell.effect.endsWith('_per_round');
  const autoHit = spellKey === 'magic_missile';

  let log: string;

  if (spell.type === 'heal') {
    log = `${spell.name} restores ${total} HP. (rolled: ${rollStr})`;
  } else if (autoHit) {
    log = `${spell.name} hits for ${total} force damage! (auto-hit) (rolled: ${rollStr})`;
  } else if (isPerRound) {
    log = `${spell.name} deals ${total} damage this round. (rolled: ${rollStr})`;
  } else {
    log = `${spell.name} deals ${total} damage! (rolled: ${rollStr})`;
  }

  return { value: total, log, type: spell.type };
}

/** Build a descriptive log for buff and utility spells. */
function buildBuffLog(spell: SpellDefinition): string {
  switch (spell.effect) {
    case '+5_ac_one_round':
      return `${spell.name} raises your AC by 5 for this round.`;
    case '+1d4_attack_rolls_3_rounds':
      return `${spell.name} adds 1d4 to attack rolls for 3 rounds.`;
    case 'bonus_action_reposition':
      return `${spell.name}: you teleport up to 30 feet.`;
    default:
      return `${spell.name}: ${spell.description}`;
  }
}

// ---------------------------------------------------------------------------
// longRest
// ---------------------------------------------------------------------------

/**
 * Restore all spell slots to their maximum values (Long Rest).
 *
 * Returns a new slot map equal to `spell_slots_max` so the caller can merge
 * it back onto the character and persist. Does not mutate the character.
 *
 * Non-spellcasting characters (fighter, rogue) have empty slot maps — the
 * function handles them gracefully by returning `{}`.
 *
 * @param character - The character taking a long rest.
 * @returns New `spell_slots_current` equal to `spell_slots_max`.
 *
 * @example
 * longRest(wizard); // → { '1': 4, '2': 3, '3': 2 }  (at level 5)
 * longRest(fighter); // → {}
 */
export function longRest(character: Character): Record<string, number> {
  return { ...character.spell_slots_max };
}
