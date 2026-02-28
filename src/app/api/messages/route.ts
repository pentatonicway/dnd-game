/**
 * /api/messages — Message persistence endpoints.
 *
 * POST /api/messages
 *   Body: { character_id: string, messages: GameMessage[] }
 *   Saves a batch of messages to the DB via db.saveMessages().
 *   Returns { success: true } on success.
 *   Idempotent — duplicate message IDs are ignored by the DB layer.
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, serverError } from '@/lib/api';
import { saveMessages } from '@/lib/db';
import type { GameMessage } from '@/types';

export async function POST(request: NextRequest) {
  let body: { character_id?: unknown; messages?: unknown };

  try {
    body = await request.json() as { character_id?: unknown; messages?: unknown };
  } catch {
    return badRequest('Invalid JSON body');
  }

  const { character_id, messages } = body;

  // Validate character_id
  if (typeof character_id !== 'string' || character_id.trim() === '') {
    return badRequest('character_id is required');
  }

  // Validate messages array
  if (!Array.isArray(messages)) {
    return badRequest('messages must be an array');
  }

  if (messages.length === 0) {
    return ok({ saved: 0 });
  }

  // Stamp each message with player_id in metadata so db.saveMessages can key it
  const stamped: GameMessage[] = (messages as GameMessage[]).map((m) => ({
    ...m,
    metadata: { ...m.metadata, player_id: character_id },
  }));

  try {
    await saveMessages(stamped);
    return ok({ saved: stamped.length });
  } catch {
    return serverError('Failed to save messages');
  }
}
