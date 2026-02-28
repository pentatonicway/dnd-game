/**
 * GET /api/game/state/[character_id]
 *
 * Returns a complete snapshot of the current game state for a character:
 *  - Character record
 *  - Town state
 *  - Last 20 messages (conversation history for the AI DM)
 *
 * Response: { success: true, data: { character, town, messages } }
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, notFound, serverError } from '@/lib/api';
import * as db from '@/lib/db';

type Params = { params: { character_id: string } };

const MESSAGE_LIMIT = 20;

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { character_id } = params;

    if (!character_id) return badRequest('character_id is required.');

    // Fetch character + town in parallel; messages depend on confirming the
    // character exists first so we sequence that check before the message query.
    const [character, town] = await Promise.all([
      db.getCharacter(character_id),
      db.getTownState(character_id),
    ]);

    if (!character) {
      return notFound(`Character "${character_id}" not found.`);
    }

    if (!town) {
      return notFound(`Town state for character "${character_id}" not found.`);
    }

    // Fetch recent messages now that we know the character is valid.
    const messages = await db.getRecentMessages(character_id, MESSAGE_LIMIT);

    return ok({ character, town, messages });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[GET /api/game/state/${params.character_id}]`, message);
    return serverError(message);
  }
}
