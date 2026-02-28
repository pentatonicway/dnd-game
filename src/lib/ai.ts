/**
 * ai.ts — AI narration service for AI Solo D&D.
 *
 * This is the ONLY file that calls the Anthropic API.
 * AI is used for atmosphere and storytelling only — never for mechanics.
 *
 * Design contract:
 *  - Every exported function returns a string (never throws)
 *  - On any API failure, a local fallback message is returned immediately
 *  - Prompts are kept short to minimise token cost
 *  - Model: claude-haiku-4-5 (fastest + cheapest Claude model)
 *
 * The session is always playable even with no API key — fallback messages
 * cover every narration event.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { Character, TownState } from '@/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AIContext {
  character:      Pick<Character, 'class' | 'level'>;
  town:           Pick<TownState, 'infestation_level' | 'days_passed'>;
  recentEvent?:   string;
  npcName?:       string;
  npcPersonality?: string;
  playerAction?:  string;
  enemyName?:     string;
  combatOutcome?: 'victory' | 'defeat';
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Fallback messages returned when the API call fails.
 * Written to always make sense regardless of game state.
 */
export const FALLBACK_MESSAGES = {
  session_recap:       "You return to Oak Hollow, the weight of recent events on your shoulders.",
  scene_intro:         "The town bustles with nervous energy. Something is wrong.",
  npc_dialogue:        "The townsfolk eye you warily before speaking.",
  combat_start:        "Your enemy lunges forward with a snarl!",
  combat_end_victory:  "Your foe falls. Silence settles over the battlefield.",
  combat_end_defeat:   "The world goes dark. You wake up back in town, bruised and humbled.",
} as const;

/**
 * System prompt shared across all narration calls.
 * Kept lean to reduce token overhead on every request.
 */
const SYSTEM_PROMPT = `You are a friendly, slightly humorous dungeon master for a solo D&D game.
Town: Oak Hollow. You narrate scenes and dialogue only.
Rules: 1-3 short paragraphs. No dice numbers. No mechanics. No stats.
Keep responses under 100 words. Be vivid but concise.`;

/** Model to use for all narration calls. Haiku = fast + cheap. */
const MODEL = 'claude-haiku-4-5';

/** Hard token cap — keeps individual calls cheap. */
const MAX_TOKENS = 200;

// ---------------------------------------------------------------------------
// Anthropic client (lazy singleton)
// ---------------------------------------------------------------------------

let _client: Anthropic | null = null;

/**
 * Return a cached Anthropic client instance, creating one on first call.
 * Deferred so the module can be imported in tests without an API key.
 */
function getClient(): Anthropic {
  if (!_client) {
    _client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }
  return _client;
}

// ---------------------------------------------------------------------------
// Core call wrapper
// ---------------------------------------------------------------------------

/**
 * Execute a single completion call against the Anthropic API.
 *
 * Returns the text content on success.
 * On ANY error (network, auth, rate-limit) logs the error and returns null
 * so callers can fall through to their fallback immediately.
 */
async function callAI(userPrompt: string): Promise<string | null> {
  try {
    const response = await getClient().messages.create({
      model:      MODEL,
      max_tokens: MAX_TOKENS,
      system:     SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt }],
    });

    // Extract the first text block
    const block = response.content.find((b) => b.type === 'text');
    return block ? (block as { type: 'text'; text: string }).text.trim() : null;
  } catch (err) {
    // Always log so ops can investigate without crashing sessions
    console.error('[AI narration error]', err instanceof Error ? err.message : err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Prompt builders — each returns a terse, token-efficient user message
// ---------------------------------------------------------------------------

function buildRecapPrompt(ctx: AIContext): string {
  return [
    `Class: ${ctx.character.class} level ${ctx.character.level}`,
    `Town infestation: ${ctx.town.infestation_level}/5`,
    `Days in town: ${ctx.town.days_passed}`,
    ctx.recentEvent ? `Last event: ${ctx.recentEvent}` : '',
    'Write a 2-sentence session recap as the player returns to town.',
  ].filter(Boolean).join('\n');
}

function buildSceneIntroPrompt(ctx: AIContext): string {
  return [
    `Class: ${ctx.character.class} level ${ctx.character.level}`,
    `Town infestation: ${ctx.town.infestation_level}/5`,
    ctx.recentEvent ? `Scene: ${ctx.recentEvent}` : 'Scene: entering Oak Hollow',
    'Describe the atmosphere in 2–3 vivid sentences.',
  ].filter(Boolean).join('\n');
}

function buildNPCDialoguePrompt(ctx: AIContext): string {
  return [
    `NPC: ${ctx.npcName ?? 'Townsperson'} (${ctx.npcPersonality ?? 'nervous'})`,
    `Infestation level: ${ctx.town.infestation_level}/5`,
    `Player asked: ${ctx.playerAction ?? 'What is happening in town?'}`,
    'Respond in character in 2–4 sentences.',
  ].filter(Boolean).join('\n');
}

function buildCombatIntroPrompt(ctx: AIContext): string {
  return [
    `Player: ${ctx.character.class} level ${ctx.character.level}`,
    `Enemy: ${ctx.enemyName ?? 'a creature'}`,
    `Town infestation: ${ctx.town.infestation_level}/5`,
    'Write a dramatic 2-sentence combat intro.',
  ].filter(Boolean).join('\n');
}

function buildCombatEndPrompt(ctx: AIContext): string {
  const outcome = ctx.combatOutcome === 'victory' ? 'won' : 'lost';
  return [
    `Player: ${ctx.character.class} level ${ctx.character.level}`,
    `Enemy: ${ctx.enemyName ?? 'a creature'}`,
    `Outcome: player ${outcome}`,
    `Town infestation: ${ctx.town.infestation_level}/5`,
    'Write a 2-sentence post-combat narration.',
  ].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate a session recap shown at the start of each play session.
 * Summarises recent events and re-grounds the player in the world.
 *
 * @param context - Current character + town context, plus optional recent event.
 * @returns Narration string (fallback on error).
 */
export async function generateSessionRecap(context: AIContext): Promise<string> {
  const result = await callAI(buildRecapPrompt(context));
  return result ?? FALLBACK_MESSAGES.session_recap;
}

/**
 * Generate a scene intro when the player enters a new location or event.
 *
 * @param context - Current context; `recentEvent` describes the scene.
 * @returns Narration string (fallback on error).
 */
export async function generateSceneIntro(context: AIContext): Promise<string> {
  const result = await callAI(buildSceneIntroPrompt(context));
  return result ?? FALLBACK_MESSAGES.scene_intro;
}

/**
 * Generate NPC dialogue in response to a player action or question.
 * The NPC personality shapes the tone of the response.
 *
 * @param context - Must include `npcName`, `npcPersonality`, and `playerAction`.
 * @returns NPC speech string (fallback on error).
 */
export async function generateNPCDialogue(context: AIContext): Promise<string> {
  const result = await callAI(buildNPCDialoguePrompt(context));
  return result ?? FALLBACK_MESSAGES.npc_dialogue;
}

/**
 * Generate atmospheric narration to open a combat encounter.
 * Called before the first round of combat begins.
 *
 * @param context - Must include `enemyName`.
 * @returns Combat intro string (fallback on error).
 */
export async function generateCombatIntro(context: AIContext): Promise<string> {
  const result = await callAI(buildCombatIntroPrompt(context));
  return result ?? FALLBACK_MESSAGES.combat_start;
}

/**
 * Generate post-combat narration for victory or defeat.
 *
 * @param context - Must include `enemyName` and `combatOutcome`.
 * @returns Combat end narration (fallback on error).
 */
export async function generateCombatEnd(context: AIContext): Promise<string> {
  const result = await callAI(buildCombatEndPrompt(context));
  const fallback = context.combatOutcome === 'defeat'
    ? FALLBACK_MESSAGES.combat_end_defeat
    : FALLBACK_MESSAGES.combat_end_victory;
  return result ?? fallback;
}
