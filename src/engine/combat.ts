/**
 * combat.ts — Turn-based combat engine for AI Solo D&D.
 *
 * Server-authoritative: every roll happens here, never on the client.
 * All functions are pure and synchronous — no DB calls, no React, no I/O.
 *
 * Combat flow:
 *  1. initiateCombat()     — roll initiative, build CombatState
 *  2. playerAttack() │ useHealingPotion()   — player's turn
 *  3. enemyAttack()        — enemy's turn (auto-triggered by the route handler)
 *  4. checkCombatStatus()  — detect win/loss after each action
 *
 * All state mutations return a *new* state object; the caller owns persistence.
 */

import type { Character, CombatState } from '@/types';
import { rollDie, rollDice, parseDiceNotation, isCriticalHit } from './dice';
import { getProficiencyBonus, calculateAC } from './character';
import { getEquippedWeapon, countPotions } from './inventory';
import { ENEMIES, type EnemyDefinition } from './enemies';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Generate a short unique id for new combat sessions (no uuid dependency). */
function newCombatId(): string {
  return `combat_${Date.now()}_${Math.floor(Math.random() * 0xffff).toString(16)}`;
}

/**
 * Clamp `value` to the inclusive range [min, max].
 * Used to cap HP so it never exceeds max or drops below 0.
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ---------------------------------------------------------------------------
// getEnemy
// ---------------------------------------------------------------------------

/**
 * Retrieve an enemy definition by its registry key.
 *
 * @param enemyKey - Lowercase slug matching a key in ENEMIES (e.g. `'goblin'`).
 * @returns The matching {@link EnemyDefinition}.
 * @throws {Error} If `enemyKey` is not found in the registry.
 *
 * @example
 * getEnemy('goblin'); // → { name: 'Goblin', hp: 7, ac: 13, ... }
 * getEnemy('dragon'); // throws Error
 */
export function getEnemy(enemyKey: string): EnemyDefinition {
  const enemy = ENEMIES[enemyKey];
  if (!enemy) {
    throw new Error(
      `getEnemy: unknown enemy key "${enemyKey}". ` +
        `Valid keys are: ${Object.keys(ENEMIES).join(', ')}`
    );
  }
  return enemy;
}

// ---------------------------------------------------------------------------
// initiateCombat
// ---------------------------------------------------------------------------

/**
 * Initialize a new combat encounter between the player's character and an enemy.
 *
 * Initiative is determined by rolling a d20 for each side; ties go to the
 * player. The `initiative_order` array reflects who acts first.
 *
 * @param character - The player's current character (used for AC, HP).
 * @param enemyKey  - Registry key of the enemy to fight.
 * @returns A freshly-built {@link CombatState} with `status: 'active'`.
 * @throws {Error} If `enemyKey` is not in the enemy registry.
 *
 * @example
 * const state = initiateCombat(myFighter, 'goblin');
 * // state.enemy_name    → 'Goblin'
 * // state.enemy_hp      → 7
 * // state.status        → 'active'
 */
export function initiateCombat(character: Character, enemyKey: string): CombatState {
  const enemy = getEnemy(enemyKey); // throws if not found

  const playerInitiative = rollDie(20);
  const enemyInitiative = rollDie(20);

  // Ties go to the player (player-favourable tiebreak)
  const initiative_order: CombatState['initiative_order'] =
    playerInitiative >= enemyInitiative ? ['player', 'enemy'] : ['enemy', 'player'];

  return {
    combat_id: newCombatId(),
    player_hp: character.hp_current,
    enemy_hp: enemy.hp,
    enemy_hp_max: enemy.hp,
    enemy_name: enemy.name,
    initiative_order,
    round: 1,
    active_effects: [],
    status: 'active',
  };
}

// ---------------------------------------------------------------------------
// playerAttack
// ---------------------------------------------------------------------------

/**
 * Resolve the player's attack action against the current enemy.
 *
 * Attack roll: d20 + proficiency bonus vs enemy AC.
 * Critical hit (natural 20): damage dice are doubled (not the modifier).
 * Critical miss (natural 1): auto-miss regardless of bonuses.
 *
 * @param state        - Current {@link CombatState} (not mutated).
 * @param character    - Player character (for level/proficiency, inventory, and max HP).
 * @returns New state, human-readable log line, hit flag, and damage dealt.
 *
 * @example
 * const result = playerAttack(state, fighter);
 * // result.hit    → true / false
 * // result.damage → 0 when miss, otherwise rolled damage
 * // result.log    → "You attack the Goblin and hit for 6 damage!"
 */
export function playerAttack(
  state: CombatState,
  character: Character
): { state: CombatState; log: string; hit: boolean; damage: number; d20Roll: number; damageRolls: number[] } {
  // Derive weapon from inventory — falls back to fist (1d4) if unarmed
  const weapon = getEquippedWeapon(character.inventory);
  const weaponDamage = weapon.damage ?? '1d4';
  if (state.status !== 'active') {
    return { state, log: 'Combat is already over.', hit: false, damage: 0 };
  }

  const enemy = Object.values(ENEMIES).find((e) => e.name === state.enemy_name);
  if (!enemy) {
    throw new Error(`playerAttack: cannot find enemy with name "${state.enemy_name}"`);
  }

  const proficiency = getProficiencyBonus(character.level);
  const attackRoll = rollDie(20);
  const totalAttack = attackRoll + proficiency;
  const isCrit = isCriticalHit(attackRoll);
  // Natural 1 is always a miss
  const isAutoMiss = attackRoll === 1;
  const hit = !isAutoMiss && (isCrit || totalAttack >= enemy.ac);

  if (!hit) {
    const missReason = isAutoMiss ? 'critical miss!' : `(${totalAttack} vs AC ${enemy.ac})`;
    const log = `You swing at the ${state.enemy_name} and miss ${missReason}`;
    return {
      state:       { ...state },
      log,
      hit:         false,
      damage:      0,
      d20Roll:     attackRoll,
      damageRolls: [],
    };
  }

  // Parse weapon damage — e.g. "1d8+0" → count=1, sides=8, modifier=0
  const parsed = parseDiceNotation(weaponDamage);

  let damage: number;
  let critNote = '';

  if (isCrit) {
    // Critical hit: roll damage dice twice (bonus dice, modifier applied once)
    const extraRolls = rollDice(parsed.rolls.length, /* sides inferred via re-parse */ (() => {
      // Extract sides from notation "XdY..."
      const match = weaponDamage.match(/\d+d(\d+)/i);
      return match ? parseInt(match[1], 10) : 6;
    })());
    damage = Math.max(1, parsed.total + extraRolls.total);
    critNote = ' CRITICAL HIT!';
  } else {
    damage = Math.max(1, parsed.total);
  }

  const newEnemyHp = clamp(state.enemy_hp - damage, 0, state.enemy_hp_max);
  const newStatus = checkCombatStatus({ ...state, enemy_hp: newEnemyHp });

  const log =
    `You attack the ${state.enemy_name} and hit for ${damage} damage!${critNote}` +
    (newStatus === 'player_won' ? ` The ${state.enemy_name} falls!` : '');

  return {
    state:       { ...state, enemy_hp: newEnemyHp, status: newStatus },
    log,
    hit:         true,
    damage,
    d20Roll:     attackRoll,
    damageRolls: parsed.rolls,
  };
}

// ---------------------------------------------------------------------------
// enemyAttack
// ---------------------------------------------------------------------------

/**
 * Resolve the enemy's attack action against the player.
 *
 * Attack roll: d20 + enemy's attack_bonus vs player's AC (derived from inventory).
 * Natural 1 is always a miss; natural 20 is always a hit.
 *
 * @param state     - Current {@link CombatState} (not mutated).
 * @param enemyKey  - Registry key used to look up the enemy's stats.
 * @param character - Player character (used to derive AC and cap HP).
 * @returns New state, human-readable log line, hit flag, and damage dealt.
 *
 * @example
 * const result = enemyAttack(state, 'goblin', myFighter);
 * // result.log → "The Goblin attacks you and hits for 4 damage!"
 */
export function enemyAttack(
  state: CombatState,
  enemyKey: string,
  character: Character
): { state: CombatState; log: string; hit: boolean; damage: number } {
  if (state.status !== 'active') {
    return { state, log: 'Combat is already over.', hit: false, damage: 0 };
  }

  const enemy = getEnemy(enemyKey);
  const playerAC = calculateAC(character.inventory);

  const attackRoll = rollDie(20);
  const totalAttack = attackRoll + enemy.attack_bonus;
  const isCrit = isCriticalHit(attackRoll);
  const isAutoMiss = attackRoll === 1;
  const hit = !isAutoMiss && (isCrit || totalAttack >= playerAC);

  if (!hit) {
    const missReason = isAutoMiss ? 'critical miss!' : `(${totalAttack} vs your AC ${playerAC})`;
    const log = `The ${state.enemy_name} attacks you but misses ${missReason}`;
    return {
      state: { ...state },
      log,
      hit: false,
      damage: 0,
    };
  }

  const parsed = parseDiceNotation(enemy.damage);
  let damage = Math.max(1, parsed.total);

  // Critical: double the damage dice (same rule as player crits)
  let critNote = '';
  if (isCrit) {
    const match = enemy.damage.match(/\d+d(\d+)/i);
    const sides = match ? parseInt(match[1], 10) : 6;
    const countMatch = enemy.damage.match(/^(\d+)d/i);
    const count = countMatch ? parseInt(countMatch[1], 10) : 1;
    const extra = rollDice(count, sides);
    damage = Math.max(1, parsed.total + extra.total);
    critNote = ' CRITICAL HIT!';
  }

  const newPlayerHp = clamp(state.player_hp - damage, 0, character.hp_max);
  const newStatus = checkCombatStatus({ ...state, player_hp: newPlayerHp });

  const log =
    `The ${state.enemy_name} attacks you and hits for ${damage} damage!${critNote}` +
    (newStatus === 'player_lost' ? ' You have fallen in battle...' : '');

  return {
    state: { ...state, player_hp: newPlayerHp, status: newStatus },
    log,
    hit: true,
    damage,
  };
}

// ---------------------------------------------------------------------------
// useHealingPotion
// ---------------------------------------------------------------------------

/**
 * Use a healing potion during combat, restoring 2d4+2 HP.
 *
 * HP is capped at `characterMaxHP` — you cannot over-heal.
 * Consuming the potion from the character's inventory is handled by the
 * route handler (this function only updates `player_hp` in combat state).
 *
 * @param state           - Current {@link CombatState} (not mutated).
 * @param characterMaxHP  - Player's maximum HP (used as the cap).
 * @returns New state, log line, and the amount healed.
 *
 * @example
 * const result = useHealingPotion(state, 10);
 * // result.healed  → 4–10
 * // result.log     → "You drink a Healing Potion and recover 7 HP. (HP: 8/10)"
 */
export function useHealingPotion(
  state: CombatState,
  characterMaxHP: number,
  inventory: import('@/types').InventoryItem[] = []
): { state: CombatState; log: string; healed: number } {
  if (state.status !== 'active') {
    return { state, log: 'Combat is already over.', healed: 0 };
  }

  // Validate that the character actually has a potion before consuming
  if (inventory.length > 0 && countPotions(inventory) === 0) {
    return { state, log: 'You reach for a potion but your pack is empty.', healed: 0 };
  }

  // 2d4+2 → min 4, max 10
  const { total: roll } = rollDice(2, 4);
  const healAmount = roll + 2;

  const oldHp = state.player_hp;
  const newHp = clamp(oldHp + healAmount, 0, characterMaxHP);
  const healed = newHp - oldHp; // actual amount (may be less if already near max)

  const log = `You drink a Healing Potion and recover ${healed} HP. (HP: ${newHp}/${characterMaxHP})`;

  return {
    state: { ...state, player_hp: newHp },
    log,
    healed,
  };
}

// ---------------------------------------------------------------------------
// checkCombatStatus
// ---------------------------------------------------------------------------

/**
 * Inspect a {@link CombatState} and determine whether combat is still active.
 *
 * Checked in priority order:
 *  1. `enemy_hp <= 0`  → `'player_won'`
 *  2. `player_hp <= 0` → `'player_lost'`
 *  3. Otherwise        → `'active'`
 *
 * @param state - State snapshot to inspect (not mutated).
 * @returns The appropriate status string.
 *
 * @example
 * checkCombatStatus({ ...state, enemy_hp: 0 });  // → 'player_won'
 * checkCombatStatus({ ...state, player_hp: 0 }); // → 'player_lost'
 * checkCombatStatus({ ...state });               // → 'active'
 */
export function checkCombatStatus(state: CombatState): CombatState['status'] {
  if (state.enemy_hp <= 0) return 'player_won';
  if (state.player_hp <= 0) return 'player_lost';
  return 'active';
}
