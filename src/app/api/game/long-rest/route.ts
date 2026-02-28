/**
 * POST /api/game/long-rest
 *
 * Performs a Long Rest for a character:
 *  1. Restores hp_current to hp_max.
 *  2. Restores all spell slots to max (via engine longRest()).
 *  3. Advances the world clock by one day (via engine advanceDay()).
 *  4. Persists both updates.
 *
 * Request body: { character_id: string }
 * Response:     { success: true, data: { character: Character, town: TownState } }
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, notFound, serverError } from '@/lib/api';
import { longRest, advanceDay } from '@/engine';
import * as db from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    // ── 1. Parse + validate body ───────────────────────────────────────────
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest('Request body must be valid JSON.');
    }

    const { character_id } = (body ?? {}) as Record<string, unknown>;

    if (!character_id || typeof character_id !== 'string') {
      return badRequest('character_id (string) is required.');
    }

    // ── 2. Fetch current state ─────────────────────────────────────────────
    const [character, town] = await Promise.all([
      db.getCharacter(character_id),
      db.getTownState(character_id),
    ]);

    if (!character) return notFound(`Character "${character_id}" not found.`);
    if (!town)      return notFound(`Town state for "${character_id}" not found.`);

    // ── 3. Compute restored state (pure engine, no side-effects) ──────────
    const restoredSlots = longRest(character);
    const advancedTown  = advanceDay(town);

    // ── 4. Persist ─────────────────────────────────────────────────────────
    const [updatedCharacter, updatedTown] = await Promise.all([
      db.updateCharacter(character_id, {
        hp_current:           character.hp_max,
        spell_slots_current:  restoredSlots,
      }),
      db.updateTownState(character_id, {
        days_passed: advancedTown.days_passed,
      }),
    ]);

    return ok({ character: updatedCharacter, town: updatedTown });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[POST /api/game/long-rest]', message);
    return serverError(message);
  }
}
