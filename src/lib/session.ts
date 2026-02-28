/**
 * /src/lib/session.ts — Session persistence helpers.
 *
 * Manages the lifecycle of a saved game:
 *   - Reading/writing the character ID from localStorage
 *   - Loading full game state from the API on mount
 *   - Persisting new messages to the DB in batches
 *   - Building "session resumed" separator messages
 *
 * All localStorage access is guarded for SSR safety (typeof window check).
 * All async functions handle errors gracefully — they return null / void
 * rather than throwing, so page.tsx mount logic stays clean.
 */

import type { Character, TownState, GameMessage } from '@/types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const CHARACTER_ID_KEY = 'solo_dnd_character_id';

// ---------------------------------------------------------------------------
// localStorage helpers
// ---------------------------------------------------------------------------

/**
 * Get the saved character ID from localStorage.
 * Returns null when localStorage is unavailable or the key is absent.
 */
export function getSavedCharacterId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(CHARACTER_ID_KEY);
}

/**
 * Save a character ID to localStorage so the session can be resumed.
 */
export function saveCharacterId(id: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CHARACTER_ID_KEY, id);
}

/**
 * Remove the saved character ID — used by "New Game" to wipe the session.
 */
export function clearSavedCharacter(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(CHARACTER_ID_KEY);
}

// ---------------------------------------------------------------------------
// Game state loading
// ---------------------------------------------------------------------------

/**
 * Load the full game state (character, town, messages) for a character.
 *
 * Returns null when:
 *  - The character no longer exists in the DB (404)
 *  - Any network or parse error occurs
 *
 * The caller should treat null as "start fresh" — clear localStorage and
 * show character select.
 */
export async function loadGameState(characterId: string): Promise<{
  character: Character;
  town: TownState;
  messages: GameMessage[];
} | null> {
  try {
    const res = await fetch(`/api/game/state/${characterId}`);

    // Treat 404 and other non-ok responses as "character not found"
    if (!res.ok) return null;

    const json = await res.json() as {
      success: boolean;
      data?: { character: Character; town: TownState; messages: GameMessage[] };
    };

    if (!json.success || !json.data) return null;

    return {
      character: json.data.character,
      town:      json.data.town,
      messages:  json.data.messages ?? [],
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Message persistence
// ---------------------------------------------------------------------------

/**
 * Persist a batch of new messages to the database.
 *
 * Messages must include `metadata.player_id` so the DB row can be keyed.
 * The API endpoint accepts an array and silently deduplicates by ID.
 *
 * Errors are swallowed — message persistence is best-effort. The game
 * continues even if the network is unavailable.
 */
export async function persistMessages(
  characterId: string,
  messages: GameMessage[]
): Promise<void> {
  if (messages.length === 0) return;

  try {
    await fetch('/api/messages', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ character_id: characterId, messages }),
    });
  } catch {
    // Best-effort — do not surface persistence failures to the player
  }
}

// ---------------------------------------------------------------------------
// Session markers
// ---------------------------------------------------------------------------

/**
 * Build a visual separator message to insert when a session is resumed.
 * Gives the player a clear "you left here" reference point in the chat.
 */
export function buildSessionResumeMessages(): GameMessage[] {
  return [
    {
      id:        `session_resume_${Date.now()}`,
      role:      'system',
      content:   '── Session resumed ──',
      timestamp: new Date().toISOString(),
    },
  ];
}
