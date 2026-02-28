/**
 * __tests__/lib/db.test.ts
 *
 * Unit tests for src/lib/db.ts.
 * The Supabase client is fully mocked — no network requests are made.
 *
 * Mock strategy:
 *   jest.mock('@/lib/supabase') replaces the module with a factory that
 *   returns a chainable builder object. Each builder method returns `this`
 *   so we can test the full `.from().insert().select().single()` chains.
 *   The terminal method (single / then) resolves with a configurable payload.
 */

import {
  createCharacter,
  getCharacter,
  updateCharacter,
  getTownState,
  createTownState,
  updateTownState,
  saveMessages,
  getRecentMessages,
} from '@/lib/db';

// ---------------------------------------------------------------------------
// Mock setup
// ---------------------------------------------------------------------------

// We'll mutate these per-test to control what the builder resolves with.
let mockResolvedData: unknown = null;
let mockResolvedError: { message: string } | null = null;

/**
 * A chainable query-builder mock that records which methods were called.
 * Every method returns the same object so chains work naturally.
 */
const mockBuilder = {
  insert: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  single: jest.fn().mockImplementation(() =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError })
  ),
  // Non-terminal methods that end a chain without .single()
  then: jest.fn().mockImplementation((resolve: Function) =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError }).then(resolve)
  ),
};

// supabase.from() always returns the shared builder so we can inspect calls.
const mockFrom = jest.fn().mockReturnValue(mockBuilder);

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const characterFixture = {
  id: 'char-uuid-001',
  class: 'fighter' as const,
  level: 1,
  xp: 0,
  hp_current: 10,
  hp_max: 10,
  spell_slots_current: {},
  spell_slots_max: {},
  inventory: [],
  active_quest: null,
  created_at: '2024-01-01T00:00:00Z',
};

const townStateFixture = {
  player_id: 'char-uuid-001',
  infestation_level: 2,
  ignored_hooks: 1,
  days_passed: 3,
  npc_relationships: { innkeeper: 5 },
};

const messageFixture = {
  id: 'msg-uuid-001',
  role: 'dm' as const,
  content: 'You enter the tavern.',
  timestamp: '2024-01-01T00:00:00Z',
  metadata: { player_id: 'char-uuid-001' },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Reset all mocks and configure the resolved payload before each test. */
function setupMocks(data: unknown, error: { message: string } | null = null) {
  jest.clearAllMocks();

  mockResolvedData = data;
  mockResolvedError = error;

  // Re-wire after clearAllMocks wipes implementations
  mockFrom.mockReturnValue(mockBuilder);
  mockBuilder.insert.mockReturnThis();
  mockBuilder.select.mockReturnThis();
  mockBuilder.update.mockReturnThis();
  mockBuilder.eq.mockReturnThis();
  mockBuilder.order.mockReturnThis();
  mockBuilder.limit.mockReturnThis();
  mockBuilder.single.mockImplementation(() =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError })
  );
  mockBuilder.then.mockImplementation((resolve: Function) =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError }).then(resolve)
  );
}

// Override the non-single terminal for array-returning queries
function setupArrayMocks(data: unknown, error: { message: string } | null = null) {
  setupMocks(data, error);
  // For queries that don't call .single(), the chain resolves via .limit()
  // which in the real client returns a PostgrestResponse, so we simulate it.
  mockBuilder.limit.mockImplementation(() =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError })
  );
  // eq chains that don't end in single/limit:
  mockBuilder.eq.mockImplementation(() =>
    Promise.resolve({ data: mockResolvedData, error: mockResolvedError })
  );
}

// ---------------------------------------------------------------------------
// createCharacter
// ---------------------------------------------------------------------------

describe('createCharacter', () => {
  it('calls supabase.from("characters") with the correct table name', async () => {
    setupMocks(characterFixture);
    await createCharacter({
      class: 'fighter',
      level: 1,
      xp: 0,
      hp_current: 10,
      hp_max: 10,
      spell_slots_current: {},
      spell_slots_max: {},
      inventory: [],
      active_quest: null,
    });

    expect(mockFrom).toHaveBeenCalledWith('characters');
  });

  it('calls .insert() with the provided data', async () => {
    setupMocks(characterFixture);

    const input = {
      class: 'wizard' as const,
      level: 3,
      xp: 900,
      hp_current: 14,
      hp_max: 14,
      spell_slots_current: { '1': 3, '2': 2 },
      spell_slots_max: { '1': 4, '2': 2 },
      inventory: [{ name: 'Staff', type: 'weapon' as const }],
      active_quest: 'find-the-tome',
    };

    await createCharacter(input);

    expect(mockBuilder.insert).toHaveBeenCalledWith(input);
  });

  it('calls .select().single() to return the created row', async () => {
    setupMocks(characterFixture);
    await createCharacter({
      class: 'fighter',
      level: 1,
      xp: 0,
      hp_current: 10,
      hp_max: 10,
      spell_slots_current: {},
      spell_slots_max: {},
      inventory: [],
      active_quest: null,
    });

    expect(mockBuilder.select).toHaveBeenCalled();
    expect(mockBuilder.single).toHaveBeenCalled();
  });

  it('returns the character object from the DB response', async () => {
    setupMocks(characterFixture);

    const result = await createCharacter({
      class: 'fighter',
      level: 1,
      xp: 0,
      hp_current: 10,
      hp_max: 10,
      spell_slots_current: {},
      spell_slots_max: {},
      inventory: [],
      active_quest: null,
    });

    expect(result).toEqual(characterFixture);
  });

  it('throws when supabase returns an error', async () => {
    setupMocks(null, { message: 'duplicate key value' });

    await expect(
      createCharacter({
        class: 'fighter',
        level: 1,
        xp: 0,
        hp_current: 10,
        hp_max: 10,
        spell_slots_current: {},
        spell_slots_max: {},
        inventory: [],
        active_quest: null,
      })
    ).rejects.toThrow('duplicate key value');
  });
});

// ---------------------------------------------------------------------------
// getCharacter
// ---------------------------------------------------------------------------

describe('getCharacter', () => {
  it('returns null when supabase returns an empty array', async () => {
    // Simulate Supabase returning [] (row not found) via .eq() terminal
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: [], error: null });

    const result = await getCharacter('non-existent-id');

    expect(result).toBeNull();
  });

  it('returns null when supabase returns null data', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: null, error: null });

    const result = await getCharacter('non-existent-id');

    expect(result).toBeNull();
  });

  it('queries the characters table with the correct id filter', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: [characterFixture], error: null });

    await getCharacter('char-uuid-001');

    expect(mockFrom).toHaveBeenCalledWith('characters');
    expect(mockBuilder.eq).toHaveBeenCalledWith('id', 'char-uuid-001');
  });

  it('returns the first matching character', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: [characterFixture], error: null });

    const result = await getCharacter('char-uuid-001');

    expect(result).toEqual(characterFixture);
  });

  it('throws when supabase returns an error', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: null, error: { message: 'connection refused' } });

    await expect(getCharacter('char-uuid-001')).rejects.toThrow('connection refused');
  });
});

// ---------------------------------------------------------------------------
// updateCharacter
// ---------------------------------------------------------------------------

describe('updateCharacter', () => {
  it('calls .update() with the provided patch data', async () => {
    setupMocks(characterFixture);

    const patch = { hp_current: 5, xp: 100 };
    await updateCharacter('char-uuid-001', patch);

    expect(mockBuilder.update).toHaveBeenCalledWith(patch);
  });

  it('filters by the correct id via .eq()', async () => {
    setupMocks(characterFixture);

    await updateCharacter('char-uuid-001', { level: 2 });

    expect(mockBuilder.eq).toHaveBeenCalledWith('id', 'char-uuid-001');
  });

  it('calls .select().single() to return the updated row', async () => {
    setupMocks(characterFixture);

    await updateCharacter('char-uuid-001', { level: 2 });

    expect(mockBuilder.select).toHaveBeenCalled();
    expect(mockBuilder.single).toHaveBeenCalled();
  });

  it('returns the updated character', async () => {
    const updated = { ...characterFixture, level: 2, xp: 300 };
    setupMocks(updated);

    const result = await updateCharacter('char-uuid-001', { level: 2, xp: 300 });

    expect(result.level).toBe(2);
    expect(result.xp).toBe(300);
  });

  it('throws when supabase returns an error', async () => {
    setupMocks(null, { message: 'row not found' });

    await expect(updateCharacter('bad-id', { level: 2 })).rejects.toThrow('row not found');
  });
});

// ---------------------------------------------------------------------------
// getTownState
// ---------------------------------------------------------------------------

describe('getTownState', () => {
  it('returns null when no town_state row exists', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: [], error: null });

    const result = await getTownState('char-uuid-001');

    expect(result).toBeNull();
  });

  it('queries town_state filtered by player_id', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({ data: [{ ...townStateFixture, id: 'ts-uuid', updated_at: '2024-01-01' }], error: null });

    await getTownState('char-uuid-001');

    expect(mockFrom).toHaveBeenCalledWith('town_state');
    expect(mockBuilder.eq).toHaveBeenCalledWith('player_id', 'char-uuid-001');
  });

  it('maps the DB row to a TownState (strips id / updated_at)', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.select.mockReturnThis();
    mockBuilder.eq.mockResolvedValue({
      data: [{ ...townStateFixture, id: 'ts-uuid', updated_at: '2024-01-01' }],
      error: null,
    });

    const result = await getTownState('char-uuid-001');

    expect(result).toEqual(townStateFixture);
    expect((result as Record<string, unknown>)?.id).toBeUndefined();
    expect((result as Record<string, unknown>)?.updated_at).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// createTownState
// ---------------------------------------------------------------------------

describe('createTownState', () => {
  it('inserts into town_state and returns a TownState', async () => {
    setupMocks({ ...townStateFixture, id: 'ts-uuid', updated_at: '2024-01-01' });

    const result = await createTownState(townStateFixture);

    expect(mockFrom).toHaveBeenCalledWith('town_state');
    expect(mockBuilder.insert).toHaveBeenCalledWith(townStateFixture);
    expect(result).toEqual(townStateFixture);
  });
});

// ---------------------------------------------------------------------------
// updateTownState
// ---------------------------------------------------------------------------

describe('updateTownState', () => {
  it('updates town_state filtered by player_id', async () => {
    setupMocks({ ...townStateFixture, infestation_level: 3, id: 'ts-uuid', updated_at: '2024-01-01' });

    const result = await updateTownState('char-uuid-001', { infestation_level: 3 });

    expect(mockBuilder.update).toHaveBeenCalledWith({ infestation_level: 3 });
    expect(mockBuilder.eq).toHaveBeenCalledWith('player_id', 'char-uuid-001');
    expect(result.infestation_level).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// saveMessages
// ---------------------------------------------------------------------------

describe('saveMessages', () => {
  it('does nothing when passed an empty array', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.insert.mockResolvedValue({ data: [], error: null });

    await saveMessages([]);

    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('inserts into the messages table', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.insert.mockResolvedValue({ data: [messageFixture], error: null });

    await saveMessages([messageFixture]);

    expect(mockFrom).toHaveBeenCalledWith('messages');
    expect(mockBuilder.insert).toHaveBeenCalled();
  });

  it('maps player_id from metadata into the insert row', async () => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue(mockBuilder);
    mockBuilder.insert.mockResolvedValue({ data: [], error: null });

    await saveMessages([messageFixture]);

    const insertedRows = mockBuilder.insert.mock.calls[0][0] as Array<{ player_id: string }>;
    expect(insertedRows[0].player_id).toBe('char-uuid-001');
  });
});

// ---------------------------------------------------------------------------
// getRecentMessages
// ---------------------------------------------------------------------------

describe('getRecentMessages', () => {
  it('queries the messages table with player_id filter and limit', async () => {
    setupArrayMocks([]);

    await getRecentMessages('char-uuid-001', 10);

    expect(mockFrom).toHaveBeenCalledWith('messages');
    expect(mockBuilder.eq).toHaveBeenCalledWith('player_id', 'char-uuid-001');
    expect(mockBuilder.limit).toHaveBeenCalledWith(10);
  });

  it('orders results by timestamp descending', async () => {
    setupArrayMocks([]);

    await getRecentMessages('char-uuid-001', 5);

    expect(mockBuilder.order).toHaveBeenCalledWith('timestamp', { ascending: false });
  });

  it('returns an empty array when no messages found', async () => {
    setupArrayMocks([]);

    const result = await getRecentMessages('char-uuid-001', 10);

    expect(result).toEqual([]);
  });

  it('returns messages mapped to GameMessage shape, reversed to chronological order', async () => {
    const dbRows = [
      { id: 'msg-2', player_id: 'char-uuid-001', role: 'player', content: 'I attack!', timestamp: '2024-01-01T00:00:02Z', metadata: {} },
      { id: 'msg-1', player_id: 'char-uuid-001', role: 'dm', content: 'You enter.', timestamp: '2024-01-01T00:00:01Z', metadata: {} },
    ];
    setupArrayMocks(dbRows);

    const result = await getRecentMessages('char-uuid-001', 10);

    // reversed → oldest first
    expect(result[0].id).toBe('msg-1');
    expect(result[1].id).toBe('msg-2');
    expect(result[0].role).toBe('dm');
  });
});
