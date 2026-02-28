/**
 * /src/lib/client.ts — Typed client-side API fetch wrappers.
 *
 * These are the ONLY functions that should make fetch() calls from React
 * components. They:
 *  - Throw a typed ApiClientError on any non-success response.
 *  - Handle the { success, data, error } envelope consistently.
 *  - Keep components free of raw fetch() and URL strings.
 *
 * Do NOT import anything from next/server here — this file runs in the browser.
 */

import type { Character, TownState, GameMessage } from '@/types';
import type { AIContext } from '@/lib/ai';

// ---------------------------------------------------------------------------
// Error type
// ---------------------------------------------------------------------------

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * POST JSON to a URL and return parsed response data.
 * Throws ApiClientError if the response body has success:false or HTTP >= 400.
 */
async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const json = await res.json() as { success: boolean; data?: T; error?: string };

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      json.error ?? `Request failed with status ${res.status}`,
      res.status
    );
  }

  return json.data as T;
}

/**
 * GET a URL and return parsed response data.
 * Throws ApiClientError on failure.
 */
async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = await res.json() as { success: boolean; data?: T; error?: string };

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      json.error ?? `Request failed with status ${res.status}`,
      res.status
    );
  }

  return json.data as T;
}

/**
 * PATCH JSON to a URL and return parsed response data.
 * Throws ApiClientError on failure.
 */
async function patch<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const json = await res.json() as { success: boolean; data?: T; error?: string };

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      json.error ?? `Request failed with status ${res.status}`,
      res.status
    );
  }

  return json.data as T;
}

// ---------------------------------------------------------------------------
// API client functions
// ---------------------------------------------------------------------------

export type CharacterClass = 'fighter' | 'wizard' | 'rogue' | 'cleric';

/**
 * Create a new character and its associated town state.
 *
 * @param characterClass — One of the four playable classes.
 * @returns { character, town }
 * @throws ApiClientError on failure (invalid class, server error, etc.)
 */
export async function createCharacter(
  characterClass: CharacterClass
): Promise<{ character: Character; town: TownState }> {
  return post('/api/character/create', { class: characterClass });
}

/**
 * Fetch the full game state for a character.
 *
 * @param characterId — UUID from localStorage.
 * @returns { character, town, messages }
 * @throws ApiClientError if character not found (404) or server error.
 */
export async function getGameState(characterId: string): Promise<{
  character: Character;
  town: TownState;
  messages: GameMessage[];
}> {
  return get(`/api/game/state/${characterId}`);
}

/**
 * Partially update a character's fields.
 *
 * @param id   — Character UUID.
 * @param data — Partial character fields to update.
 * @returns { character } — Updated character.
 * @throws ApiClientError if character not found or validation fails.
 */
export async function updateCharacter(
  id: string,
  data: Partial<Omit<Character, 'id' | 'created_at'>>
): Promise<{ character: Character }> {
  return patch(`/api/character/${id}`, data);
}

/**
 * Request AI-generated narration for a game event.
 *
 * This function never throws — the narration endpoint guarantees 200 with
 * either AI text or a fallback. If fetch itself fails, we return a static
 * fallback so the game remains playable offline.
 *
 * @param type    — Narration event type.
 * @param context — Game context for prompt generation.
 * @returns { narration, used_fallback }
 */
export async function getNarration(
  type: 'session_recap' | 'scene_intro' | 'npc_dialogue' | 'combat_start' | 'combat_end',
  context: AIContext
): Promise<{ narration: string; used_fallback: boolean }> {
  try {
    const data = await post<{ narration: string; used_fallback: boolean }>(
      '/api/ai/narrate',
      { type, context }
    );
    return data;
  } catch {
    // The narrate endpoint should never return non-200, but guard anyway
    return {
      narration: 'The world of Oak Hollow awaits your next move.',
      used_fallback: true,
    };
  }
}

/**
 * Trigger a long rest for a character.
 *
 * @param characterId — Character UUID.
 * @returns { character, town } — Both updated after the rest.
 * @throws ApiClientError if character not found or server error.
 */
export async function longRest(
  characterId: string
): Promise<{ character: Character; town: TownState }> {
  return post('/api/game/long-rest', { character_id: characterId });
}
