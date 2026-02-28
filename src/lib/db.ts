/**
 * db.ts — Typed wrapper functions for all Supabase database operations.
 * Components and API routes should import from here, never use supabase directly.
 */

import { supabase } from './supabase';
import type { Character, TownState, GameMessage } from '@/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function dbError(operation: string, error: { message: string }): never {
  throw new Error(`[db] ${operation} failed: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

/**
 * Insert a new character row and return the created record.
 */
export async function createCharacter(
  data: Omit<Character, 'id' | 'created_at'>
): Promise<Character> {
  const { data: rows, error } = await supabase
    .from('characters')
    .insert(data)
    .select()
    .single();

  if (error) dbError('createCharacter', error);
  return rows as Character;
}

/**
 * Fetch a single character by its UUID. Returns null if not found.
 */
export async function getCharacter(id: string): Promise<Character | null> {
  const { data: rows, error } = await supabase
    .from('characters')
    .select('*')
    .eq('id', id);

  if (error) dbError('getCharacter', error);
  if (!rows || rows.length === 0) return null;
  return rows[0] as Character;
}

/**
 * Patch a character and return the updated record.
 */
export async function updateCharacter(
  id: string,
  data: Partial<Character>
): Promise<Character> {
  const { data: rows, error } = await supabase
    .from('characters')
    .update(data)
    .eq('id', id)
    .select()
    .single();

  if (error) dbError('updateCharacter', error);
  return rows as Character;
}

// ---------------------------------------------------------------------------
// Town state
// ---------------------------------------------------------------------------

/**
 * Fetch the town state row for a given player. Returns null if not found.
 */
export async function getTownState(player_id: string): Promise<TownState | null> {
  const { data: rows, error } = await supabase
    .from('town_state')
    .select('*')
    .eq('player_id', player_id);

  if (error) dbError('getTownState', error);
  if (!rows || rows.length === 0) return null;

  // Map DB row → TownState (strip internal `id` / `updated_at` fields)
  const row = rows[0];
  return {
    player_id: row.player_id,
    infestation_level: row.infestation_level,
    ignored_hooks: row.ignored_hooks,
    days_passed: row.days_passed,
    npc_relationships: row.npc_relationships,
  } as TownState;
}

/**
 * Insert a new town_state row and return the created record.
 */
export async function createTownState(data: TownState): Promise<TownState> {
  const { data: rows, error } = await supabase
    .from('town_state')
    .insert(data)
    .select()
    .single();

  if (error) dbError('createTownState', error);

  const row = rows as {
    player_id: string;
    infestation_level: number;
    ignored_hooks: number;
    days_passed: number;
    npc_relationships: Record<string, number>;
  };

  return {
    player_id: row.player_id,
    infestation_level: row.infestation_level,
    ignored_hooks: row.ignored_hooks,
    days_passed: row.days_passed,
    npc_relationships: row.npc_relationships,
  };
}

/**
 * Patch a town_state row by player_id and return the updated record.
 */
export async function updateTownState(
  player_id: string,
  data: Partial<TownState>
): Promise<TownState> {
  const { data: rows, error } = await supabase
    .from('town_state')
    .update(data)
    .eq('player_id', player_id)
    .select()
    .single();

  if (error) dbError('updateTownState', error);

  const row = rows as {
    player_id: string;
    infestation_level: number;
    ignored_hooks: number;
    days_passed: number;
    npc_relationships: Record<string, number>;
  };

  return {
    player_id: row.player_id,
    infestation_level: row.infestation_level,
    ignored_hooks: row.ignored_hooks,
    days_passed: row.days_passed,
    npc_relationships: row.npc_relationships,
  };
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * Bulk-insert an array of GameMessages.
 */
export async function saveMessages(messages: GameMessage[]): Promise<void> {
  if (messages.length === 0) return;

  // GameMessage.timestamp maps to the DB column of the same name
  const rows = messages.map((m) => ({
    id: m.id,
    // player_id is carried inside metadata so the caller must include it
    player_id: (m.metadata?.player_id as string) ?? '',
    role: m.role,
    content: m.content,
    timestamp: m.timestamp,
    metadata: m.metadata ?? {},
  }));

  const { error } = await supabase.from('messages').insert(rows);
  if (error) dbError('saveMessages', error);
}

/**
 * Return the most recent `limit` messages for a player, ordered oldest-first
 * so they can be fed directly into an AI conversation history.
 */
export async function getRecentMessages(
  player_id: string,
  limit: number
): Promise<GameMessage[]> {
  const { data: rows, error } = await supabase
    .from('messages')
    .select('*')
    .eq('player_id', player_id)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error) dbError('getRecentMessages', error);
  if (!rows) return [];

  // Reverse so the result is chronological (oldest → newest)
  return rows.reverse().map((row) => ({
    id: row.id,
    role: row.role as GameMessage['role'],
    content: row.content,
    timestamp: row.timestamp,
    metadata: row.metadata ?? {},
  }));
}
