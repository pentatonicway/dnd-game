/**
 * combatMessages.ts — Converts raw combat API results into GameMessage arrays.
 *
 * All message building is centralised here so page.tsx and tests can import
 * a single pure function instead of duplicating message construction logic.
 */

import type { GameMessage, CombatState } from '@/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CombatResult {
  /** Log line describing the player's action (hit, miss, damage). */
  player_log: string;
  /** Log line for the enemy's counter-attack, or null if combat ended first. */
  enemy_log: string | null;
  /** Updated combat state after both actions. */
  combat: CombatState;
  /** XP awarded this round (non-zero only when enemy is defeated). */
  xp_gained?: number;
  /** True when the player gained enough XP to level up this round. */
  leveled_up?: boolean;
  /** New level if leveled_up is true. */
  new_level?: number;
}

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function msg(content: string): GameMessage {
  return {
    id:        `system_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    role:      'system',
    content,
    timestamp: new Date().toISOString(),
  };
}

function dmMsg(content: string): GameMessage {
  return {
    id:        `dm_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    role:      'dm',
    content,
    timestamp: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Build an ordered array of GameMessages from a combat round result.
 *
 * Message order:
 *  1. Player action log
 *  2. Enemy action log (omitted when enemy_log is null)
 *  3. XP award (when xp_gained > 0)
 *  4. Level-up notice (when leveled_up is true)
 *  5. Combat-end summary (when status is not 'active')
 *
 * All messages use role `'system'` so they render in the monospace style.
 * The caller appends any AI-narrated DM messages separately.
 */
export function buildCombatMessage(result: CombatResult): GameMessage[] {
  const messages: GameMessage[] = [];

  // 1. Player action log
  if (result.player_log) {
    messages.push(msg(result.player_log));
  }

  // 2. Enemy counter-attack log (null means combat ended on player's strike)
  if (result.enemy_log !== null && result.enemy_log !== undefined) {
    messages.push(msg(result.enemy_log));
  }

  // 3. XP award
  if (result.xp_gained && result.xp_gained > 0) {
    messages.push(msg(`+${result.xp_gained} XP`));
  }

  // 4. Level-up notice
  if (result.leveled_up) {
    const newLevel = result.new_level ?? result.combat.round; // fallback
    messages.push(msg(`⚔ Level Up! You are now level ${newLevel}!`));
  }

  // 5. Combat outcome summary
  if (result.combat.status === 'player_won') {
    messages.push(msg(`Victory! ${result.combat.enemy_name} has been defeated.`));
  } else if (result.combat.status === 'player_lost') {
    messages.push(msg('You have been defeated. You wake back in Oak Hollow, battered but alive.'));
  }

  return messages;
}

/**
 * Build the initiative/start-of-combat system message.
 *
 * @param enemyName     - Display name of the enemy.
 * @param playerGoesFirst - Whether the player won initiative.
 */
export function buildCombatStartMessage(
  enemyName: string,
  playerGoesFirst: boolean
): GameMessage {
  const initiative = playerGoesFirst
    ? 'You win initiative — strike first!'
    : `${enemyName} wins initiative — they strike first!`;
  return msg(`⚔ Combat begins! ${initiative}`);
}
