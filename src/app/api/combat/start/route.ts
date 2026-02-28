/**
 * POST /api/combat/start
 * Body: { character_id: string; enemy_key: string }
 *
 * Initialises a new combat encounter and returns the starting CombatState
 * plus the EnemyDefinition so the client can render it.
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, notFound, serverError } from '@/lib/api';
import { getCharacter } from '@/lib/db';
import { initiateCombat, getEnemy } from '@/engine';

export async function POST(request: NextRequest) {
  let body: { character_id?: unknown; enemy_key?: unknown };
  try {
    body = await request.json() as { character_id?: unknown; enemy_key?: unknown };
  } catch {
    return badRequest('Invalid JSON body');
  }

  const { character_id, enemy_key } = body;

  if (typeof character_id !== 'string' || !character_id.trim()) {
    return badRequest('character_id is required');
  }
  if (typeof enemy_key !== 'string' || !enemy_key.trim()) {
    return badRequest('enemy_key is required');
  }

  // Load character
  const character = await getCharacter(character_id);
  if (!character) return notFound('Character not found');

  // Validate enemy key
  let enemy;
  try {
    enemy = getEnemy(enemy_key);
  } catch {
    return badRequest(`Unknown enemy: ${enemy_key}`);
  }

  try {
    const combat = initiateCombat(character, enemy_key);
    return ok({ combat, enemy });
  } catch (err) {
    return serverError(err instanceof Error ? err.message : 'Failed to start combat');
  }
}
