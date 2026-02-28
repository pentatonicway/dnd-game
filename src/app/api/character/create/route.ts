/**
 * POST /api/character/create
 *
 * Creates a new player character and an initial TownState, persists both,
 * and returns them together.
 *
 * Request body: { class: 'fighter' | 'wizard' | 'rogue' | 'cleric' }
 * Response:     { success: true, data: { character: Character, town: TownState } }
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, serverError, isValidClass } from '@/lib/api';
import { createCharacter as buildCharacter } from '@/engine';
import * as db from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    // ── 1. Parse + validate request body ──────────────────────────────────
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest('Request body must be valid JSON.');
    }

    const { class: characterClass } = body as Record<string, unknown>;

    if (!isValidClass(characterClass)) {
      return badRequest(
        `Invalid class "${characterClass}". Must be one of: fighter, wizard, rogue, cleric.`
      );
    }

    // ── 2. Build character object (pure engine, no DB) ─────────────────────
    const characterData = buildCharacter(characterClass);

    // ── 3. Persist character ───────────────────────────────────────────────
    const character = await db.createCharacter(characterData);

    // ── 4. Build + persist initial TownState ──────────────────────────────
    const townData = {
      player_id: character.id,
      infestation_level: 1,
      ignored_hooks: 0,
      days_passed: 0,
      npc_relationships: {} as Record<string, number>,
    };

    const town = await db.createTownState(townData);

    // ── 5. Return ──────────────────────────────────────────────────────────
    return ok({ character, town });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[POST /api/character/create]', message);
    return serverError(message);
  }
}
