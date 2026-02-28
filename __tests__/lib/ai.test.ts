/**
 * __tests__/lib/ai.test.ts
 *
 * Tests for the AI narration service (src/lib/ai.ts) and the
 * POST /api/ai/narrate route.
 *
 * Mocking strategy:
 *  - jest.mock('@anthropic-ai/sdk') replaces the entire SDK module.
 *  - The mock factory returns a class whose constructor returns an object
 *    with a `messages.create` jest.fn() we can control per-test.
 *  - We use `mockResolvedValueOnce` / `mockRejectedValueOnce` to simulate
 *    success and failure in individual tests.
 *
 * AI functions NEVER throw — on error they return fallback strings.
 * The narrate route ALWAYS returns 200 — never a 4xx/5xx.
 */

// ---------------------------------------------------------------------------
// Mock setup — must precede all imports that transitively use the SDK
// ---------------------------------------------------------------------------

const mockCreate = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  return {
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      messages: { create: mockCreate },
    })),
  };
});

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

import { NextRequest } from 'next/server';

import {
  generateSessionRecap,
  generateSceneIntro,
  generateNPCDialogue,
  generateCombatIntro,
  generateCombatEnd,
  FALLBACK_MESSAGES,
  type AIContext,
} from '@/lib/ai';

import { POST as narrateRoute } from '@/app/api/ai/narrate/route';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const BASE_CONTEXT: AIContext = {
  character: { class: 'fighter', level: 2 },
  town:      { infestation_level: 2, days_passed: 3 },
};

const NPC_CONTEXT: AIContext = {
  ...BASE_CONTEXT,
  npcName:        'Aldric the innkeeper',
  npcPersonality: 'gruff but helpful',
  playerAction:   'Any news about the missing livestock?',
};

const COMBAT_CONTEXT: AIContext = {
  ...BASE_CONTEXT,
  enemyName:     'Goblin',
  combatOutcome: 'victory',
};

/** Successful Anthropic API response shape */
function mockSuccess(text: string) {
  mockCreate.mockResolvedValueOnce({
    content: [{ type: 'text', text }],
  });
}

/** Simulate an API error (network, auth, rate-limit, etc.) */
function mockFailure(message = 'API error') {
  mockCreate.mockRejectedValueOnce(new Error(message));
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
});

// ===========================================================================
// generateSessionRecap
// ===========================================================================

describe('generateSessionRecap', () => {
  it('returns AI-generated string on success', async () => {
    mockSuccess('You trudge back into Oak Hollow as dawn breaks.');
    const result = await generateSessionRecap(BASE_CONTEXT);
    expect(result).toBe('You trudge back into Oak Hollow as dawn breaks.');
  });

  it('calls the Anthropic API exactly once', async () => {
    mockSuccess('Recap text.');
    await generateSessionRecap(BASE_CONTEXT);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('passes the system prompt to the API', async () => {
    mockSuccess('Recap.');
    await generateSessionRecap(BASE_CONTEXT);
    const callArg = mockCreate.mock.calls[0][0];
    expect(callArg.system).toMatch(/dungeon master/i);
  });

  it('returns fallback message (not throw) when API fails', async () => {
    mockFailure('Network timeout');
    const result = await generateSessionRecap(BASE_CONTEXT);
    expect(result).toBe(FALLBACK_MESSAGES.session_recap);
  });

  it('returns fallback when API returns empty content', async () => {
    mockCreate.mockResolvedValueOnce({ content: [] });
    const result = await generateSessionRecap(BASE_CONTEXT);
    expect(result).toBe(FALLBACK_MESSAGES.session_recap);
  });

  it('includes character class in the user prompt', async () => {
    mockSuccess('Recap.');
    await generateSessionRecap({ ...BASE_CONTEXT, character: { class: 'wizard', level: 3 } });
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/wizard/i);
  });

  it('includes infestation level in the user prompt', async () => {
    mockSuccess('Recap.');
    await generateSessionRecap({ ...BASE_CONTEXT, town: { infestation_level: 4, days_passed: 7 } });
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/4/);
  });

  it('includes recentEvent when provided', async () => {
    mockSuccess('Recap.');
    await generateSessionRecap({ ...BASE_CONTEXT, recentEvent: 'defeated a wolf pack' });
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/wolf/i);
  });
});

// ===========================================================================
// generateSceneIntro
// ===========================================================================

describe('generateSceneIntro', () => {
  it('returns AI-generated string on success', async () => {
    const expected = 'The marketplace is eerily quiet today.';
    mockSuccess(expected);
    const result = await generateSceneIntro(BASE_CONTEXT);
    expect(result).toBe(expected);
  });

  it('returns fallback on API failure', async () => {
    mockFailure();
    const result = await generateSceneIntro(BASE_CONTEXT);
    expect(result).toBe(FALLBACK_MESSAGES.scene_intro);
  });

  it('returns a non-empty string in all cases', async () => {
    mockFailure();
    const result = await generateSceneIntro(BASE_CONTEXT);
    expect(result.length).toBeGreaterThan(0);
  });
});

// ===========================================================================
// generateNPCDialogue
// ===========================================================================

describe('generateNPCDialogue', () => {
  it('returns AI-generated dialogue string', async () => {
    const expected = '"Aye, strange things afoot," mutters the innkeeper.';
    mockSuccess(expected);
    const result = await generateNPCDialogue(NPC_CONTEXT);
    expect(result).toBe(expected);
  });

  it('returns fallback string when API throws — does NOT throw', async () => {
    mockFailure('Rate limit exceeded');
    await expect(generateNPCDialogue(NPC_CONTEXT)).resolves.toBe(
      FALLBACK_MESSAGES.npc_dialogue
    );
  });

  it('includes NPC name in the user prompt', async () => {
    mockSuccess('Dialogue.');
    await generateNPCDialogue(NPC_CONTEXT);
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/Aldric/);
  });

  it('includes player action in the user prompt', async () => {
    mockSuccess('Dialogue.');
    await generateNPCDialogue(NPC_CONTEXT);
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/livestock/i);
  });

  it('uses default NPC name when none provided', async () => {
    mockSuccess('Dialogue.');
    await generateNPCDialogue(BASE_CONTEXT);
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/townsperson/i);
  });
});

// ===========================================================================
// generateCombatIntro
// ===========================================================================

describe('generateCombatIntro', () => {
  it('returns AI-generated combat intro on success', async () => {
    const expected = 'The goblin bares its teeth, blade glinting in the torchlight.';
    mockSuccess(expected);
    const result = await generateCombatIntro(COMBAT_CONTEXT);
    expect(result).toBe(expected);
  });

  it('returns fallback (combat_start) when API throws — NEVER throws itself', async () => {
    mockFailure('Connection refused');
    const result = await generateCombatIntro(COMBAT_CONTEXT);
    expect(result).toBe(FALLBACK_MESSAGES.combat_start);
  });

  it('includes enemy name in prompt', async () => {
    mockSuccess('Intro.');
    await generateCombatIntro(COMBAT_CONTEXT);
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/goblin/i);
  });

  it('uses fallback enemy name when none provided', async () => {
    mockSuccess('Intro.');
    await generateCombatIntro(BASE_CONTEXT);
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/creature/i);
  });
});

// ===========================================================================
// generateCombatEnd
// ===========================================================================

describe('generateCombatEnd', () => {
  it('returns non-empty string on victory', async () => {
    mockSuccess('You stand victorious over the fallen goblin.');
    const result = await generateCombatEnd(COMBAT_CONTEXT);
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns non-empty string on defeat', async () => {
    mockSuccess('The goblin delivers the finishing blow. All fades to black.');
    const result = await generateCombatEnd({ ...COMBAT_CONTEXT, combatOutcome: 'defeat' });
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns victory fallback on API error with victory outcome', async () => {
    mockFailure();
    const result = await generateCombatEnd({ ...COMBAT_CONTEXT, combatOutcome: 'victory' });
    expect(result).toBe(FALLBACK_MESSAGES.combat_end_victory);
  });

  it('returns defeat fallback on API error with defeat outcome', async () => {
    mockFailure();
    const result = await generateCombatEnd({ ...COMBAT_CONTEXT, combatOutcome: 'defeat' });
    expect(result).toBe(FALLBACK_MESSAGES.combat_end_defeat);
  });

  it('includes combat outcome in the user prompt', async () => {
    mockSuccess('Outcome narration.');
    await generateCombatEnd({ ...COMBAT_CONTEXT, combatOutcome: 'victory' });
    const userMsg = mockCreate.mock.calls[0][0].messages[0].content;
    expect(userMsg).toMatch(/won/i);
  });
});

// ===========================================================================
// POST /api/ai/narrate
// ===========================================================================

describe('POST /api/ai/narrate', () => {
  function makeRequest(body: unknown): NextRequest {
    return new NextRequest('http://localhost/api/ai/narrate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
    });
  }

  async function parseResponse(res: Response) {
    return res.json() as Promise<{ success: boolean; data: { narration: string; used_fallback: boolean } }>;
  }

  // ── Always returns 200 ─────────────────────────────────────────────────

  it('always returns HTTP 200 on success', async () => {
    mockSuccess('The tavern is warm tonight.');
    const res = await narrateRoute(makeRequest({ type: 'session_recap', context: BASE_CONTEXT }));
    expect(res.status).toBe(200);
  });

  it('always returns HTTP 200 even when AI throws', async () => {
    mockFailure('Total API meltdown');
    const res = await narrateRoute(makeRequest({ type: 'session_recap', context: BASE_CONTEXT }));
    expect(res.status).toBe(200);
  });

  it('always returns HTTP 200 for invalid type', async () => {
    const res = await narrateRoute(makeRequest({ type: 'unknown_type', context: BASE_CONTEXT }));
    expect(res.status).toBe(200);
  });

  it('always returns HTTP 200 for malformed JSON', async () => {
    const req = new NextRequest('http://localhost/api/ai/narrate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    'not json!!',
    });
    const res = await narrateRoute(req);
    expect(res.status).toBe(200);
  });

  // ── Narration routing ──────────────────────────────────────────────────

  it('returns AI narration for session_recap', async () => {
    mockSuccess('The familiar streets of Oak Hollow greet you.');
    const res  = await narrateRoute(makeRequest({ type: 'session_recap', context: BASE_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.success).toBe(true);
    expect(body.data.narration).toBe('The familiar streets of Oak Hollow greet you.');
  });

  it('returns AI narration for npc_dialogue', async () => {
    mockSuccess('"Things are bad," the innkeeper whispers.');
    const res  = await narrateRoute(makeRequest({ type: 'npc_dialogue', context: NPC_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.narration).toContain('innkeeper');
  });

  it('routes combat_start to generateCombatIntro', async () => {
    mockSuccess('A snarl echoes through the forest clearing.');
    const res  = await narrateRoute(makeRequest({ type: 'combat_start', context: COMBAT_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.narration.length).toBeGreaterThan(0);
  });

  it('routes combat_end to generateCombatEnd', async () => {
    mockSuccess('The goblin crumples to the ground.');
    const res  = await narrateRoute(makeRequest({ type: 'combat_end', context: COMBAT_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.narration.length).toBeGreaterThan(0);
  });

  // ── used_fallback flag ─────────────────────────────────────────────────

  it('used_fallback is false when AI returns custom text', async () => {
    mockSuccess('Custom DM narration here.');
    const res  = await narrateRoute(makeRequest({ type: 'scene_intro', context: BASE_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.used_fallback).toBe(false);
  });

  it('used_fallback is true when AI throws and fallback is returned', async () => {
    mockFailure('Unauthorized');
    const res  = await narrateRoute(makeRequest({ type: 'scene_intro', context: BASE_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.used_fallback).toBe(true);
    expect(body.data.narration).toBe(FALLBACK_MESSAGES.scene_intro);
  });

  it('used_fallback is true for invalid narration type', async () => {
    const res  = await narrateRoute(makeRequest({ type: 'bad_type', context: BASE_CONTEXT }));
    const body = await parseResponse(res);
    expect(body.data.used_fallback).toBe(true);
  });

  // ── Safe defaults for partial context ─────────────────────────────────

  it('handles missing context gracefully (safe defaults applied)', async () => {
    mockSuccess('Narration.');
    const res = await narrateRoute(makeRequest({ type: 'session_recap', context: {} }));
    expect(res.status).toBe(200);
  });

  it('handles completely missing context field', async () => {
    mockSuccess('Narration.');
    const res = await narrateRoute(makeRequest({ type: 'session_recap' }));
    expect(res.status).toBe(200);
  });
});
