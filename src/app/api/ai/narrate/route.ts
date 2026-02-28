/**
 * POST /api/ai/narrate
 *
 * Unified narration endpoint. Routes to the appropriate AI function based on
 * the requested narration type.
 *
 * Key guarantee: this route ALWAYS returns HTTP 200 — AI errors return the
 * fallback message rather than an error response. The `used_fallback` flag
 * tells the client whether the response was AI-generated or template-based.
 *
 * Request body:
 *   {
 *     type:    'session_recap' | 'scene_intro' | 'npc_dialogue' | 'combat_start' | 'combat_end',
 *     context: AIContext
 *   }
 *
 * Response (always 200):
 *   { success: true, data: { narration: string, used_fallback: boolean } }
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  generateSessionRecap,
  generateSceneIntro,
  generateNPCDialogue,
  generateCombatIntro,
  generateCombatEnd,
  FALLBACK_MESSAGES,
  type AIContext,
} from '@/lib/ai';

// ---------------------------------------------------------------------------
// Narration type registry
// ---------------------------------------------------------------------------

type NarrationType =
  | 'session_recap'
  | 'scene_intro'
  | 'npc_dialogue'
  | 'combat_start'
  | 'combat_end';

const VALID_TYPES: NarrationType[] = [
  'session_recap',
  'scene_intro',
  'npc_dialogue',
  'combat_start',
  'combat_end',
];

function isValidType(value: unknown): value is NarrationType {
  return VALID_TYPES.includes(value as NarrationType);
}

/** Map narration type → fallback so we can always guarantee a string. */
function getFallback(type: NarrationType, context: AIContext): string {
  if (type === 'combat_end') {
    return context.combatOutcome === 'defeat'
      ? FALLBACK_MESSAGES.combat_end_defeat
      : FALLBACK_MESSAGES.combat_end_victory;
  }
  const key = type === 'combat_start' ? 'combat_start' : type;
  return FALLBACK_MESSAGES[key as keyof typeof FALLBACK_MESSAGES];
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  // ── 1. Parse body ──────────────────────────────────────────────────────
  let type: unknown;
  let context: AIContext;

  try {
    const body = await request.json() as { type?: unknown; context?: unknown };
    type    = body.type;
    context = (body.context ?? {}) as AIContext;
  } catch {
    // Malformed JSON — return fallback for session_recap (safest default)
    return NextResponse.json({
      success:      true,
      data: {
        narration:     FALLBACK_MESSAGES.session_recap,
        used_fallback: true,
      },
    });
  }

  // ── 2. Validate type ───────────────────────────────────────────────────
  if (!isValidType(type)) {
    return NextResponse.json({
      success: true,
      data: {
        narration:     FALLBACK_MESSAGES.scene_intro,
        used_fallback: true,
      },
    });
  }

  // ── 3. Ensure context has required shape ───────────────────────────────
  // Provide safe defaults so AI functions always receive a valid AIContext
  const safeContext: AIContext = {
    character: {
      class: (context?.character?.class as AIContext['character']['class']) ?? 'fighter',
      level: context?.character?.level ?? 1,
    },
    town: {
      infestation_level: context?.town?.infestation_level ?? 1,
      days_passed:       context?.town?.days_passed       ?? 0,
    },
    recentEvent:    context?.recentEvent,
    npcName:        context?.npcName,
    npcPersonality: context?.npcPersonality,
    playerAction:   context?.playerAction,
    enemyName:      context?.enemyName,
    combatOutcome:  context?.combatOutcome,
  };

  // ── 4. Dispatch to AI function ─────────────────────────────────────────
  // AI functions never throw — they return fallback strings on error.
  // We still wrap in try/catch as a final safety net.
  let narration: string;
  let used_fallback = false;

  try {
    switch (type) {
      case 'session_recap':  narration = await generateSessionRecap(safeContext);  break;
      case 'scene_intro':    narration = await generateSceneIntro(safeContext);    break;
      case 'npc_dialogue':   narration = await generateNPCDialogue(safeContext);   break;
      case 'combat_start':   narration = await generateCombatIntro(safeContext);   break;
      case 'combat_end':     narration = await generateCombatEnd(safeContext);     break;
    }

    // Detect fallback: if the returned string exactly matches a fallback key
    used_fallback = Object.values(FALLBACK_MESSAGES).includes(
      narration as (typeof FALLBACK_MESSAGES)[keyof typeof FALLBACK_MESSAGES]
    );
  } catch {
    // Should never reach here (AI functions catch internally), but belt + braces
    narration     = getFallback(type, safeContext);
    used_fallback = true;
  }

  return NextResponse.json({
    success: true,
    data: { narration, used_fallback },
  });
}
