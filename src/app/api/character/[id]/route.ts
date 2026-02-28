/**
 * /api/character/[id]
 *
 * GET  — Fetch character + town state by character id.
 *        Returns 404 when either record doesn't exist.
 *
 * PATCH — Partially update character fields (hp, inventory, xp, etc.).
 *         Returns the updated character.
 */

import { NextRequest } from 'next/server';
import { ok, badRequest, notFound, serverError } from '@/lib/api';
import * as db from '@/lib/db';

type Params = { params: { id: string } };

// ---------------------------------------------------------------------------
// GET /api/character/[id]
// ---------------------------------------------------------------------------

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = params;

    if (!id) return badRequest('Character id is required.');

    const [character, town] = await Promise.all([
      db.getCharacter(id),
      db.getTownState(id),
    ]);

    if (!character) {
      return notFound(`Character "${id}" not found.`);
    }

    // Town state is created alongside the character; treat missing state as
    // a server-side inconsistency rather than a normal 404.
    if (!town) {
      return notFound(`Town state for character "${id}" not found.`);
    }

    return ok({ character, town });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[GET /api/character/${params.id}]`, message);
    return serverError(message);
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/character/[id]
// ---------------------------------------------------------------------------

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { id } = params;

    if (!id) return badRequest('Character id is required.');

    // ── Parse body ─────────────────────────────────────────────────────────
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest('Request body must be valid JSON.');
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return badRequest('Request body must be a JSON object.');
    }

    // ── Confirm character exists ───────────────────────────────────────────
    const existing = await db.getCharacter(id);
    if (!existing) {
      return notFound(`Character "${id}" not found.`);
    }

    // ── Apply update ───────────────────────────────────────────────────────
    const character = await db.updateCharacter(id, body as Parameters<typeof db.updateCharacter>[1]);

    return ok({ character });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[PATCH /api/character/${params.id}]`, message);
    return serverError(message);
  }
}
