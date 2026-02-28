/**
 * __tests__/lib/session.test.ts
 *
 * Tests for the session persistence helpers in src/lib/session.ts.
 *
 * Mocking strategy:
 *  - localStorage: replaced with a plain in-memory Map before each test.
 *    This lets tests run in jsdom without touching the real store.
 *  - fetch: replaced with jest.fn() so we can assert on request bodies
 *    without a real HTTP server.
 */

import {
  CHARACTER_ID_KEY,
  getSavedCharacterId,
  saveCharacterId,
  clearSavedCharacter,
  loadGameState,
  persistMessages,
  buildSessionResumeMessages,
} from '@/lib/session';
import type { Character, TownState, GameMessage } from '@/types';

// ---------------------------------------------------------------------------
// localStorage mock
// ---------------------------------------------------------------------------

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem:     (key: string) => store.get(key) ?? null,
    setItem:     (key: string, val: string) => { store.set(key, val); },
    removeItem:  (key: string) => { store.delete(key); },
    clear:       () => { store.clear(); },
    get length() { return store.size; },
    key:         (i: number) => [...store.keys()][i] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MOCK_CHARACTER: Character = {
  id:                   'char-abc',
  class:                'fighter',
  level:                2,
  xp:                   400,
  hp_current:           10,
  hp_max:               10,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory:            [],
  active_quest:         null,
  created_at:           '2024-01-01T00:00:00Z',
};

const MOCK_TOWN: TownState = {
  player_id:         'char-abc',
  infestation_level: 2,
  ignored_hooks:     0,
  days_passed:       3,
  npc_relationships: {},
};

const MOCK_MESSAGES: GameMessage[] = [
  { id: 'msg-1', role: 'dm',     content: 'Hello.', timestamp: '2024-01-01T00:00:00Z' },
  { id: 'msg-2', role: 'system', content: 'Day 1.',  timestamp: '2024-01-01T00:01:00Z' },
];

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

let lsMock: ReturnType<typeof makeLocalStorageMock>;

beforeEach(() => {
  lsMock = makeLocalStorageMock();
  Object.defineProperty(globalThis, 'localStorage', {
    value:        lsMock,
    writable:     true,
    configurable: true,
  });
  // Reset fetch mock
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ===========================================================================
// getSavedCharacterId
// ===========================================================================

describe('getSavedCharacterId', () => {
  it('returns null when localStorage is empty', () => {
    expect(getSavedCharacterId()).toBeNull();
  });

  it('returns null when a different key exists', () => {
    lsMock.setItem('some_other_key', 'xyz');
    expect(getSavedCharacterId()).toBeNull();
  });

  it('returns the stored id when the key is set', () => {
    lsMock.setItem(CHARACTER_ID_KEY, 'char-123');
    expect(getSavedCharacterId()).toBe('char-123');
  });

  it('uses the correct key constant', () => {
    lsMock.setItem(CHARACTER_ID_KEY, 'expected-id');
    expect(getSavedCharacterId()).toBe('expected-id');
  });
});

// ===========================================================================
// saveCharacterId
// ===========================================================================

describe('saveCharacterId', () => {
  it('stores the id so getSavedCharacterId returns it', () => {
    saveCharacterId('new-char-id');
    expect(getSavedCharacterId()).toBe('new-char-id');
  });

  it('overwrites a previously stored id', () => {
    saveCharacterId('first-id');
    saveCharacterId('second-id');
    expect(getSavedCharacterId()).toBe('second-id');
  });

  it('saves under CHARACTER_ID_KEY', () => {
    saveCharacterId('stored-id');
    expect(lsMock.getItem(CHARACTER_ID_KEY)).toBe('stored-id');
  });
});

// ===========================================================================
// clearSavedCharacter
// ===========================================================================

describe('clearSavedCharacter', () => {
  it('makes getSavedCharacterId return null after clearing', () => {
    saveCharacterId('some-id');
    clearSavedCharacter();
    expect(getSavedCharacterId()).toBeNull();
  });

  it('is safe to call when no id is stored', () => {
    expect(() => clearSavedCharacter()).not.toThrow();
    expect(getSavedCharacterId()).toBeNull();
  });

  it('removes only the character id key, not other keys', () => {
    lsMock.setItem('other_key', 'other_value');
    saveCharacterId('id-to-clear');
    clearSavedCharacter();
    expect(lsMock.getItem('other_key')).toBe('other_value');
  });
});

// ===========================================================================
// loadGameState
// ===========================================================================

describe('loadGameState', () => {
  function mockFetchSuccess(data: object) {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok:   true,
      json: async () => ({ success: true, data }),
    });
  }

  function mockFetchStatus(status: number) {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok:   status >= 200 && status < 300,
      status,
      json: async () => ({ success: false, error: 'Not found' }),
    });
  }

  it('returns character, town, and messages on success', async () => {
    mockFetchSuccess({ character: MOCK_CHARACTER, town: MOCK_TOWN, messages: MOCK_MESSAGES });
    const result = await loadGameState('char-abc');
    expect(result).not.toBeNull();
    expect(result?.character.id).toBe('char-abc');
    expect(result?.town.days_passed).toBe(3);
    expect(result?.messages).toHaveLength(2);
  });

  it('calls the correct API endpoint', async () => {
    mockFetchSuccess({ character: MOCK_CHARACTER, town: MOCK_TOWN, messages: [] });
    await loadGameState('char-xyz');
    expect(global.fetch).toHaveBeenCalledWith('/api/game/state/char-xyz');
  });

  it('returns null when API returns 404', async () => {
    mockFetchStatus(404);
    const result = await loadGameState('missing-id');
    expect(result).toBeNull();
  });

  it('returns null when API returns 500', async () => {
    mockFetchStatus(500);
    const result = await loadGameState('char-abc');
    expect(result).toBeNull();
  });

  it('returns null when fetch throws (network error)', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
    const result = await loadGameState('char-abc');
    expect(result).toBeNull();
  });

  it('returns null when response body has success: false', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok:   true,
      json: async () => ({ success: false, error: 'Something broke' }),
    });
    const result = await loadGameState('char-abc');
    expect(result).toBeNull();
  });

  it('returns empty messages array when messages field is missing', async () => {
    mockFetchSuccess({ character: MOCK_CHARACTER, town: MOCK_TOWN });
    const result = await loadGameState('char-abc');
    expect(result?.messages).toEqual([]);
  });
});

// ===========================================================================
// persistMessages
// ===========================================================================

describe('persistMessages', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok:   true,
      json: async () => ({ success: true, data: { saved: 2 } }),
    });
  });

  it('calls POST /api/messages', async () => {
    await persistMessages('char-abc', MOCK_MESSAGES);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/messages',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('sends correct character_id in body', async () => {
    await persistMessages('char-abc', MOCK_MESSAGES);
    const callArgs = (global.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    expect(body.character_id).toBe('char-abc');
  });

  it('sends messages array in body', async () => {
    await persistMessages('char-abc', MOCK_MESSAGES);
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].id).toBe('msg-1');
  });

  it('sends Content-Type application/json header', async () => {
    await persistMessages('char-abc', MOCK_MESSAGES);
    const opts = (global.fetch as jest.Mock).mock.calls[0][1];
    expect(opts.headers['Content-Type']).toBe('application/json');
  });

  it('does NOT call fetch when messages array is empty', async () => {
    await persistMessages('char-abc', []);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('does not throw when fetch fails (best-effort)', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network down'));
    await expect(persistMessages('char-abc', MOCK_MESSAGES)).resolves.toBeUndefined();
  });
});

// ===========================================================================
// buildSessionResumeMessages
// ===========================================================================

describe('buildSessionResumeMessages', () => {
  it('returns a non-empty array', () => {
    const msgs = buildSessionResumeMessages();
    expect(msgs.length).toBeGreaterThan(0);
  });

  it('returns exactly 1 message', () => {
    expect(buildSessionResumeMessages()).toHaveLength(1);
  });

  it('message content contains "Session"', () => {
    const [msg] = buildSessionResumeMessages();
    expect(msg.content).toMatch(/Session/i);
  });

  it('message has role "system"', () => {
    const [msg] = buildSessionResumeMessages();
    expect(msg.role).toBe('system');
  });

  it('message has a non-empty id', () => {
    const [msg] = buildSessionResumeMessages();
    expect(typeof msg.id).toBe('string');
    expect(msg.id.length).toBeGreaterThan(0);
  });

  it('message has a valid timestamp string', () => {
    const [msg] = buildSessionResumeMessages();
    expect(typeof msg.timestamp).toBe('string');
    expect(new Date(msg.timestamp).getTime()).not.toBeNaN();
  });

  it('returns fresh messages with unique ids on each call', () => {
    const [a] = buildSessionResumeMessages();
    const [b] = buildSessionResumeMessages();
    expect(a.id).not.toBe(b.id);
  });
});

// ===========================================================================
// CHARACTER_ID_KEY constant
// ===========================================================================

describe('CHARACTER_ID_KEY', () => {
  it('is the expected string value', () => {
    expect(CHARACTER_ID_KEY).toBe('solo_dnd_character_id');
  });
});
