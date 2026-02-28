/**
 * POST /api/combat/action
 *
 * Server-authoritative combat action resolution.
 * All dice rolls happen here; the client is never trusted for game outcomes.
 *
 * Body: {
 *   character_id: string
 *   action: 'attack' | 'spell' | 'potion' | 'flee'
 *   spell_key?: string
 *   combat_state: CombatState     ← client passes current state (no combat DB table yet)
 * }
 *
 * Response: {
 *   combat, character,
 *   player_log, enemy_log,
 *   xp_gained, leveled_up, new_level, features_gained,
 *   d20_roll, damage_rolls          ← for dice animation
 * }
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, notFound, serverError } from '@/lib/api';
import { getCharacter, updateCharacter, getTownState, updateTownState } from '@/lib/db';
import {
  playerAttack,
  enemyAttack,
  useHealingPotion,
  checkCombatStatus,
  awardXP,
  applyLevelUp,
  calculateLevel,
  majorFailure,
  getFeaturesAtLevel,
  ENEMIES,
} from '@/engine';
import { consumePotion, countPotions } from '@/engine/inventory';
import type { CombatState } from '@/types';

type Action = 'attack' | 'spell' | 'potion' | 'flee';

export async function POST(request: NextRequest) {
  let body: {
    character_id?: unknown;
    action?: unknown;
    spell_key?: unknown;
    combat_state?: unknown;
  };

  try {
    body = await request.json() as typeof body;
  } catch {
    return badRequest('Invalid JSON body');
  }

  const { character_id, action, combat_state: rawState } = body;

  if (typeof character_id !== 'string' || !character_id.trim()) {
    return badRequest('character_id is required');
  }
  if (!['attack', 'spell', 'potion', 'flee'].includes(action as string)) {
    return badRequest('action must be: attack | spell | potion | flee');
  }
  if (!rawState || typeof rawState !== 'object') {
    return badRequest('combat_state is required');
  }

  // Flee is handled client-side
  if (action === 'flee') {
    return badRequest('Flee is handled client-side');
  }

  const character = await getCharacter(character_id);
  if (!character) return notFound('Character not found');

  let combatState = rawState as CombatState;
  if (combatState.status !== 'active') {
    return badRequest('Combat is not active');
  }

  let playerLog     = '';
  let enemyLog:     string | null = null;
  let xpGained      = 0;
  let leveledUp     = false;
  let newLevel:     number | undefined;
  let featsGained:  string[] = [];
  let d20Roll       = 0;
  let damageRolls:  number[] = [];

  try {
    // ── Player action ──────────────────────────────────────────────────
    switch (action as Action) {
      case 'attack': {
        const result = playerAttack(combatState, character);
        combatState  = result.state;
        playerLog    = result.log;
        d20Roll      = result.d20Roll;
        damageRolls  = result.damageRolls;
        break;
      }
      case 'potion': {
        if (countPotions(character.inventory) === 0) {
          return badRequest('No potions available');
        }
        const result  = useHealingPotion(combatState, character.hp_max, character.inventory);
        combatState   = result.state;
        playerLog     = result.log;
        character.inventory = consumePotion(character.inventory);
        d20Roll       = 0;  // no attack roll for potion
        break;
      }
      case 'spell': {
        // Spell resolution delegates to attack for now
        const result = playerAttack(combatState, character);
        combatState  = result.state;
        playerLog    = result.log;
        d20Roll      = result.d20Roll;
        damageRolls  = result.damageRolls;
        break;
      }
    }

    // ── Enemy counter-attack ───────────────────────────────────────────
    if (combatState.status === 'active') {
      const enemyKey = Object.keys(ENEMIES).find(
        (k) => ENEMIES[k].name === combatState.enemy_name
      ) ?? 'goblin';
      const enemyResult = enemyAttack(combatState, enemyKey, character);
      combatState = enemyResult.state;
      enemyLog    = enemyResult.log;
    }

    // ── Final status check ─────────────────────────────────────────────
    combatState = { ...combatState, status: checkCombatStatus(combatState) };

    let updatedCharacter = {
      ...character,
      hp_current: combatState.player_hp,
    };

    // ── Victory: award XP, check level-up ─────────────────────────────
    if (combatState.status === 'player_won') {
      const enemyKey = Object.keys(ENEMIES).find(
        (k) => ENEMIES[k].name === combatState.enemy_name
      );
      const enemy = enemyKey ? ENEMIES[enemyKey] : null;

      if (enemy) {
        xpGained = enemy.xp_reward;
        const before = updatedCharacter.level;
        const xpResult = awardXP(updatedCharacter, xpGained);
        updatedCharacter = xpResult.character;

        if (calculateLevel(updatedCharacter.xp) > before) {
          updatedCharacter = applyLevelUp(updatedCharacter);
          leveledUp  = true;
          newLevel   = updatedCharacter.level;
          featsGained = getFeaturesAtLevel(updatedCharacter.class, updatedCharacter.level);
        }
      }
    }

    // ── Defeat: half HP, majorFailure on town ──────────────────────────
    if (combatState.status === 'player_lost') {
      updatedCharacter = {
        ...updatedCharacter,
        hp_current: Math.max(1, Math.floor(updatedCharacter.hp_max / 2)),
      };
      // Best-effort town escalation
      try {
        const town = await getTownState(character_id);
        if (town) {
          const { town: badTown } = majorFailure(town);
          await updateTownState(character_id, {
            infestation_level: badTown.infestation_level,
            ignored_hooks:     badTown.ignored_hooks,
          });
        }
      } catch { /* non-fatal */ }
    }

    // ── Persist character ──────────────────────────────────────────────
    await updateCharacter(character_id, {
      hp_current:          updatedCharacter.hp_current,
      xp:                  updatedCharacter.xp,
      level:               updatedCharacter.level,
      hp_max:              updatedCharacter.hp_max,
      spell_slots_max:     updatedCharacter.spell_slots_max,
      spell_slots_current: updatedCharacter.spell_slots_current,
      inventory:           updatedCharacter.inventory,
    });

    return ok({
      combat:           combatState,
      character:        updatedCharacter,
      player_log:       playerLog,
      enemy_log:        enemyLog,
      xp_gained:        xpGained,
      leveled_up:       leveledUp,
      new_level:        newLevel,
      features_gained:  featsGained,
      d20_roll:         d20Roll,
      damage_rolls:     damageRolls,
    });
  } catch (err) {
    return serverError(err instanceof Error ? err.message : 'Combat action failed');
  }
}
