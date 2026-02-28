/**
 * __tests__/api/routes.test.ts
 *
 * Tests for all App Router API route handlers.
 *
 * Strategy:
 *  - jest.mock('@/lib/db') replaces every DB function with a jest.fn()
 *  - jest.mock('@/engine') is NOT used — engine functions are pure and fast;
 *    we let them run for real
 *  - NextRequest is constructed directly (no test server needed)
 *  - We parse NextResponse bodies via .json() — the built-in Web API
 *
 * All DB mocks are reset in beforeEach to prevent cross-test contamination.
 */

// ---------------------------------------------------------------------------
// Mock setup — must be declared before imports that use the mocked modules
// ---------------------------------------------------------------------------

jest.mock('@/lib/db', () => ({
  createCharacter:   jest.fn(),
  getCharacter:      jest.fn(),
  updateCharacter:   jest.fn(),
  getTownState:      jest.fn(),
  createTownState:   jest.fn(),
  updateTownState:   jest.fn(),
  saveMessages:      jest.fn(),
  getRecentMessages: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

import { NextRequest } from 'next/server';
import * as db from '@/lib/db';

import { POST as createCharacterRoute }    from '@/app/api/character/create/route';
import { GET  as getCharacterRoute,
         PATCH as patchCharacterRoute }    from '@/app/api/character/[id]/route';
import { POST as longRestRoute }           from '@/app/api/game/long-rest/route';
import { GET  as getGameStateRoute }       from '@/app/api/game/state/[character_id]/route';

// ---------------------------------------------------------------------------
// Type helpers
// ---------------------------------------------------------------------------

type MockDB = {
  [K in keyof typeof db]: jest.Mock;
};

const mockDb = db as unknown as MockDB;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const CHARACTER = {
  id:                   'char-uuid-001',
  class:                'fighter' as const,
  level:                1,
  xp:                   0,
  hp_current:           10,
  hp_max:               10,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory:            [
    { name: 'Longsword',  type: 'weapon', damage: '1d8' },
    { name: 'Chain Mail', type: 'armor',  effect: 'AC 16' },
  ],
  active_quest:         null,
  created_at:           '2024-01-01T00:00:00Z',
};

const TOWN = {
  player_id:          'char-uuid-001',
  infestation_level:  1,
  ignored_hooks:      0,
  days_passed:        0,
  npc_relationships:  {},
};

const MESSAGES = [
  { id: 'msg-1', role: 'dm' as const,    content: 'You enter the tavern.', timestamp: '2024-01-01T00:00:00Z' },
  { id: 'msg-2', role: 'player' as const, content: 'I look around.',       timestamp: '2024-01-01T00:00:01Z' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a NextRequest with an optional JSON body. */
function makeRequest(
  url: string,
  options: { method?: string; body?: unknown } = {}
): NextRequest {
  const { method = 'GET', body } = options;
  return new NextRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

/** Parse the JSON body from a NextResponse. */
async function parseResponse(response: Response) {
  return response.json() as Promise<{ success: boolean; data?: unknown; error?: string }>;
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
});

// ===========================================================================
// POST /api/character/create
// ===========================================================================

describe('POST /api/character/create', () => {
  beforeEach(() => {
    mockDb.createCharacter.mockResolvedValue(CHARACTER);
    mockDb.createTownState.mockResolvedValue(TOWN);
  });

  it('returns 200 with character and town on valid class', async () => {
    const req  = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   { class: 'fighter' },
    });
    const res  = await createCharacterRoute(req);
    const body = await parseResponse(res);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect((body.data as { character: typeof CHARACTER }).character).toMatchObject({ class: 'fighter' });
    expect((body.data as { town: typeof TOWN }).town).toBeDefined();
  });

  it('calls db.createCharacter with engine-generated data', async () => {
    const req = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   { class: 'wizard' },
    });
    await createCharacterRoute(req);

    expect(mockDb.createCharacter).toHaveBeenCalledTimes(1);
    const arg = mockDb.createCharacter.mock.calls[0][0];
    expect(arg.class).toBe('wizard');
    expect(arg.level).toBe(1);
    expect(typeof arg.hp_max).toBe('number');
  });

  it('calls db.createTownState with player_id from created character', async () => {
    const req = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   { class: 'cleric' },
    });
    await createCharacterRoute(req);

    const arg = mockDb.createTownState.mock.calls[0][0];
    expect(arg.player_id).toBe(CHARACTER.id);
    expect(arg.infestation_level).toBe(1);
    expect(arg.days_passed).toBe(0);
  });

  it('returns 400 for invalid class', async () => {
    const req  = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   { class: 'paladin' },
    });
    const res  = await createCharacterRoute(req);
    const body = await parseResponse(res);

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe('string');
  });

  it('returns 400 when class is missing', async () => {
    const req  = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   {},
    });
    const res  = await createCharacterRoute(req);

    expect(res.status).toBe(400);
  });

  it('returns 400 for malformed JSON', async () => {
    // Manually build a request with invalid body
    const req = new NextRequest('http://localhost/api/character/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json!!!',
    });
    const res = await createCharacterRoute(req);
    expect(res.status).toBe(400);
  });

  it('returns 500 when db.createCharacter throws', async () => {
    mockDb.createCharacter.mockRejectedValue(new Error('DB connection failed'));
    const req  = makeRequest('http://localhost/api/character/create', {
      method: 'POST',
      body:   { class: 'fighter' },
    });
    const res  = await createCharacterRoute(req);

    expect(res.status).toBe(500);
    expect((await parseResponse(res)).success).toBe(false);
  });

  it.each(['fighter', 'wizard', 'rogue', 'cleric'] as const)(
    'returns 200 for valid class "%s"',
    async (cls) => {
      const req = makeRequest('http://localhost/api/character/create', {
        method: 'POST',
        body:   { class: cls },
      });
      const res = await createCharacterRoute(req);
      expect(res.status).toBe(200);
    }
  );
});

// ===========================================================================
// GET /api/character/[id]
// ===========================================================================

describe('GET /api/character/[id]', () => {
  it('returns 200 with character and town when found', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(TOWN);

    const req  = makeRequest('http://localhost/api/character/char-uuid-001');
    const res  = await getCharacterRoute(req, { params: { id: 'char-uuid-001' } });
    const body = await parseResponse(res);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect((body.data as { character: typeof CHARACTER }).character.id).toBe('char-uuid-001');
    expect((body.data as { town: typeof TOWN }).town.player_id).toBe('char-uuid-001');
  });

  it('returns 404 when character is not found', async () => {
    mockDb.getCharacter.mockResolvedValue(null);
    mockDb.getTownState.mockResolvedValue(null);

    const req  = makeRequest('http://localhost/api/character/unknown-id');
    const res  = await getCharacterRoute(req, { params: { id: 'unknown-id' } });
    const body = await parseResponse(res);

    expect(res.status).toBe(404);
    expect(body.success).toBe(false);
  });

  it('returns 404 when town state is missing', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(null);

    const req = makeRequest('http://localhost/api/character/char-uuid-001');
    const res = await getCharacterRoute(req, { params: { id: 'char-uuid-001' } });

    expect(res.status).toBe(404);
  });

  it('returns 500 on DB error', async () => {
    mockDb.getCharacter.mockRejectedValue(new Error('timeout'));

    const req = makeRequest('http://localhost/api/character/char-uuid-001');
    const res = await getCharacterRoute(req, { params: { id: 'char-uuid-001' } });

    expect(res.status).toBe(500);
  });
});

// ===========================================================================
// PATCH /api/character/[id]
// ===========================================================================

describe('PATCH /api/character/[id]', () => {
  it('returns 200 with updated character', async () => {
    const updated = { ...CHARACTER, hp_current: 5, xp: 50 };
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.updateCharacter.mockResolvedValue(updated);

    const req  = makeRequest('http://localhost/api/character/char-uuid-001', {
      method: 'PATCH',
      body:   { hp_current: 5, xp: 50 },
    });
    const res  = await patchCharacterRoute(req, { params: { id: 'char-uuid-001' } });
    const body = await parseResponse(res);

    expect(res.status).toBe(200);
    expect((body.data as { character: typeof updated }).character.hp_current).toBe(5);
  });

  it('calls db.updateCharacter with the patch payload', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.updateCharacter.mockResolvedValue({ ...CHARACTER, xp: 300 });

    const req = makeRequest('http://localhost/api/character/char-uuid-001', {
      method: 'PATCH',
      body:   { xp: 300 },
    });
    await patchCharacterRoute(req, { params: { id: 'char-uuid-001' } });

    expect(mockDb.updateCharacter).toHaveBeenCalledWith('char-uuid-001', { xp: 300 });
  });

  it('returns 404 when character does not exist', async () => {
    mockDb.getCharacter.mockResolvedValue(null);

    const req  = makeRequest('http://localhost/api/character/missing', {
      method: 'PATCH',
      body:   { hp_current: 3 },
    });
    const res  = await patchCharacterRoute(req, { params: { id: 'missing' } });

    expect(res.status).toBe(404);
  });

  it('returns 400 for non-JSON body', async () => {
    const req = new NextRequest('http://localhost/api/character/char-uuid-001', {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    'bad body',
    });
    const res = await patchCharacterRoute(req, { params: { id: 'char-uuid-001' } });

    expect(res.status).toBe(400);
  });
});

// ===========================================================================
// POST /api/game/long-rest
// ===========================================================================

describe('POST /api/game/long-rest', () => {
  it('restores hp_current to hp_max in the response', async () => {
    const injuredChar   = { ...CHARACTER, hp_current: 3 };      // injured
    const restoredChar  = { ...CHARACTER, hp_current: 10 };     // full HP
    const advancedTown  = { ...TOWN, days_passed: 1 };

    mockDb.getCharacter.mockResolvedValue(injuredChar);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.updateCharacter.mockResolvedValue(restoredChar);
    mockDb.updateTownState.mockResolvedValue(advancedTown);

    const req  = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    const res  = await longRestRoute(req);
    const body = await parseResponse(res);

    expect(res.status).toBe(200);
    const data = body.data as { character: typeof CHARACTER; town: typeof TOWN };
    expect(data.character.hp_current).toBe(10); // fully restored
  });

  it('advances town days_passed by 1', async () => {
    const advancedTown = { ...TOWN, days_passed: 1 };

    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.updateCharacter.mockResolvedValue(CHARACTER);
    mockDb.updateTownState.mockResolvedValue(advancedTown);

    const req  = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    const res  = await longRestRoute(req);
    const body = await parseResponse(res);

    const data = body.data as { town: typeof TOWN };
    expect(data.town.days_passed).toBe(1);
  });

  it('calls updateTownState with incremented days_passed', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue({ ...TOWN, days_passed: 5 });
    mockDb.updateCharacter.mockResolvedValue(CHARACTER);
    mockDb.updateTownState.mockResolvedValue({ ...TOWN, days_passed: 6 });

    const req = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    await longRestRoute(req);

    expect(mockDb.updateTownState).toHaveBeenCalledWith(
      'char-uuid-001',
      expect.objectContaining({ days_passed: 6 })
    );
  });

  it('calls updateCharacter with hp_current = hp_max', async () => {
    const char = { ...CHARACTER, hp_current: 2, hp_max: 10 };

    mockDb.getCharacter.mockResolvedValue(char);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.updateCharacter.mockResolvedValue({ ...char, hp_current: 10 });
    mockDb.updateTownState.mockResolvedValue(TOWN);

    const req = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    await longRestRoute(req);

    expect(mockDb.updateCharacter).toHaveBeenCalledWith(
      'char-uuid-001',
      expect.objectContaining({ hp_current: 10 })
    );
  });

  it('restores spell slots for wizard', async () => {
    const wizard = {
      ...CHARACTER,
      class:               'wizard' as const,
      spell_slots_current: { '1': 0 },         // depleted
      spell_slots_max:     { '1': 2 },
    };
    const restoredWizard = {
      ...wizard,
      spell_slots_current: { '1': 2 },          // restored
    };

    mockDb.getCharacter.mockResolvedValue(wizard);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.updateCharacter.mockResolvedValue(restoredWizard);
    mockDb.updateTownState.mockResolvedValue(TOWN);

    const req = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    await longRestRoute(req);

    expect(mockDb.updateCharacter).toHaveBeenCalledWith(
      'char-uuid-001',
      expect.objectContaining({ spell_slots_current: { '1': 2 } })
    );
  });

  it('returns 400 when character_id is missing', async () => {
    const req  = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   {},
    });
    const res  = await longRestRoute(req);

    expect(res.status).toBe(400);
  });

  it('returns 404 when character does not exist', async () => {
    mockDb.getCharacter.mockResolvedValue(null);
    mockDb.getTownState.mockResolvedValue(null);

    const req  = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'ghost-id' },
    });
    const res  = await longRestRoute(req);

    expect(res.status).toBe(404);
  });

  it('returns 500 on DB error', async () => {
    mockDb.getCharacter.mockRejectedValue(new Error('DB down'));

    const req  = makeRequest('http://localhost/api/game/long-rest', {
      method: 'POST',
      body:   { character_id: 'char-uuid-001' },
    });
    const res  = await longRestRoute(req);

    expect(res.status).toBe(500);
  });
});

// ===========================================================================
// GET /api/game/state/[character_id]
// ===========================================================================

describe('GET /api/game/state/[character_id]', () => {
  it('returns 200 with character, town, and messages', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.getRecentMessages.mockResolvedValue(MESSAGES);

    const req  = makeRequest('http://localhost/api/game/state/char-uuid-001');
    const res  = await getGameStateRoute(req, { params: { character_id: 'char-uuid-001' } });
    const body = await parseResponse(res);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    const data = body.data as { character: typeof CHARACTER; town: typeof TOWN; messages: typeof MESSAGES };
    expect(data.character.id).toBe('char-uuid-001');
    expect(data.town).toBeDefined();
    expect(Array.isArray(data.messages)).toBe(true);
  });

  it('fetches exactly 20 messages', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.getRecentMessages.mockResolvedValue([]);

    const req = makeRequest('http://localhost/api/game/state/char-uuid-001');
    await getGameStateRoute(req, { params: { character_id: 'char-uuid-001' } });

    expect(mockDb.getRecentMessages).toHaveBeenCalledWith('char-uuid-001', 20);
  });

  it('returns 404 when character not found', async () => {
    mockDb.getCharacter.mockResolvedValue(null);
    mockDb.getTownState.mockResolvedValue(null);

    const req  = makeRequest('http://localhost/api/game/state/ghost');
    const res  = await getGameStateRoute(req, { params: { character_id: 'ghost' } });

    expect(res.status).toBe(404);
    expect((await parseResponse(res)).success).toBe(false);
  });

  it('returns empty messages array when no history exists', async () => {
    mockDb.getCharacter.mockResolvedValue(CHARACTER);
    mockDb.getTownState.mockResolvedValue(TOWN);
    mockDb.getRecentMessages.mockResolvedValue([]);

    const req  = makeRequest('http://localhost/api/game/state/char-uuid-001');
    const res  = await getGameStateRoute(req, { params: { character_id: 'char-uuid-001' } });
    const body = await parseResponse(res);

    const data = body.data as { messages: unknown[] };
    expect(data.messages).toEqual([]);
  });

  it('returns 500 on DB error', async () => {
    mockDb.getCharacter.mockRejectedValue(new Error('timeout'));

    const req = makeRequest('http://localhost/api/game/state/char-uuid-001');
    const res = await getGameStateRoute(req, { params: { character_id: 'char-uuid-001' } });

    expect(res.status).toBe(500);
  });
});
