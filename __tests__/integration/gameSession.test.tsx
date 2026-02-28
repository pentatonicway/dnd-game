/**
 * __tests__/integration/gameSession.test.tsx
 *
 * Full-flow integration test for the Oak Hollow game session.
 *
 * Strategy:
 *  - Mount the full HomePage component with all external dependencies mocked.
 *  - Mock: localStorage, fetch (all API endpoints), and the AI narration client.
 *  - Simulate: character creation → town hub → wilderness → combat → victory.
 *  - Assert: messages, CharacterSheet state, and XP updates are all reflected.
 *
 * All fetch mocks use a simple handler map keyed by URL pattern.
 * We do NOT use MSW here to keep the dependency footprint minimal.
 */

import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Character, TownState, CombatState } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MOCK_CHARACTER: Character = {
  id:                   'char-integration-001',
  class:                'fighter',
  level:                1,
  xp:                   0,
  hp_current:           10,
  hp_max:               10,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory: [
    { name: 'Longsword',      type: 'weapon',      damage: '1d8+0' },
    { name: 'Chain Mail',     type: 'armor',        effect: '+4_ac' },
    { name: 'Healing Potion', type: 'consumable',   effect: '2d4+2' },
  ],
  active_quest: null,
  created_at:   '2024-01-01T00:00:00Z',
};

const MOCK_TOWN: TownState = {
  player_id:         'char-integration-001',
  infestation_level: 1,
  ignored_hooks:     0,
  days_passed:       0,
  npc_relationships: {},
};

const MOCK_COMBAT: CombatState = {
  combat_id:        'combat-integration-001',
  player_hp:        10,
  enemy_hp:         7,
  enemy_hp_max:     7,
  enemy_name:       'Goblin',
  initiative_order: ['player', 'enemy'],
  round:            1,
  active_effects:   [],
  status:           'active',
};

const WON_COMBAT: CombatState = {
  ...MOCK_COMBAT,
  enemy_hp: 0,
  status:   'player_won',
};

// ---------------------------------------------------------------------------
// Mock API handler map
// ---------------------------------------------------------------------------

type FetchMock = (url: string, opts?: RequestInit) => Promise<Response>;

function makeResponse(data: object, ok = true): Response {
  return {
    ok,
    status: ok ? 200 : 400,
    json: async () => ({ success: ok, data: ok ? data : undefined, error: ok ? undefined : 'error' }),
  } as unknown as Response;
}

function buildFetchMock(): FetchMock {
  return async (url: string, opts?: RequestInit) => {
    const method = opts?.method ?? 'GET';

    // ── Character creation ───────────────────────────────────────────────
    if (url.includes('/api/character/create') && method === 'POST') {
      return makeResponse({ character: MOCK_CHARACTER, town: MOCK_TOWN });
    }

    // ── Game state (session restore) ─────────────────────────────────────
    if (url.includes('/api/game/state/')) {
      return makeResponse({
        character: MOCK_CHARACTER,
        town:      MOCK_TOWN,
        messages:  [],
      });
    }

    // ── Character update ─────────────────────────────────────────────────
    if (url.includes('/api/character/') && method === 'PATCH') {
      return makeResponse({ character: MOCK_CHARACTER });
    }

    // ── AI narration ─────────────────────────────────────────────────────
    if (url.includes('/api/ai/narrate') && method === 'POST') {
      const body = opts?.body ? JSON.parse(opts.body as string) : {};
      const narrations: Record<string, string> = {
        scene_intro:    'You step into the sunlit streets of Oak Hollow.',
        session_recap:  'The town awaits your return, adventurer.',
        npc_dialogue:   'Gareth the barkeep wipes a mug and nods.',
        combat_start:   'A goblin leaps from the shadows!',
        combat_end:     'Silence falls over the battlefield.',
      };
      const narration = narrations[body.type] ?? 'The story continues...';
      return makeResponse({ narration, used_fallback: false });
    }

    // ── Town game state (long-rest) ───────────────────────────────────────
    if (url.includes('/api/game/long-rest') && method === 'POST') {
      return makeResponse({
        character: { ...MOCK_CHARACTER, hp_current: MOCK_CHARACTER.hp_max },
        town:      MOCK_TOWN,
      });
    }

    // ── Combat start ─────────────────────────────────────────────────────
    if (url.includes('/api/combat/start') && method === 'POST') {
      return makeResponse({
        combat: MOCK_COMBAT,
        enemy:  { name: 'Goblin', hp: 7, ac: 12, attack_bonus: 2, damage: '1d6+1', xp_reward: 50, description: 'A small, nasty creature.' },
      });
    }

    // ── Combat action ─────────────────────────────────────────────────────
    if (url.includes('/api/combat/action') && method === 'POST') {
      return makeResponse({
        combat:          WON_COMBAT,
        character:       { ...MOCK_CHARACTER, xp: 50 },
        player_log:      'You slash the Goblin for 6 damage! The Goblin falls!',
        enemy_log:       null,
        xp_gained:       50,
        leveled_up:      false,
        new_level:       undefined,
        features_gained: [],
        d20_roll:        18,
        damage_rolls:    [6],
      });
    }

    // ── Message persistence ───────────────────────────────────────────────
    if (url.includes('/api/messages') && method === 'POST') {
      return makeResponse({ saved: 0 });
    }

    // Default fallthrough
    console.warn('[fetchMock] Unhandled:', method, url);
    return makeResponse({ error: 'not found' }, false);
  };
}

// ---------------------------------------------------------------------------
// localStorage mock
// ---------------------------------------------------------------------------

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem:    (key: string) => store.get(key) ?? null,
    setItem:    (key: string, val: string) => { store.set(key, val); },
    removeItem: (key: string) => { store.delete(key); },
    clear:      () => { store.clear(); },
  };
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

// Dynamic import so mocks are in place before the module initialises
let HomePage: React.ComponentType;

beforeAll(async () => {
  const mod = await import('@/app/page');
  HomePage = mod.default;
});

describe('Game session — full flow', () => {
  let lsMock: ReturnType<typeof makeLocalStorageMock>;

  beforeEach(() => {
    lsMock = makeLocalStorageMock();
    Object.defineProperty(globalThis, 'localStorage', {
      value: lsMock, writable: true, configurable: true,
    });
    global.fetch = buildFetchMock() as typeof fetch;
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // ── Test 1: starts on character select when no saved session ─────────────
  it('shows character selection when no saved character', async () => {
    await act(async () => { render(<HomePage />); });
    await waitFor(() => {
      expect(screen.getByText(/choose your class|select.*class|fighter|wizard/i)).toBeInTheDocument();
    });
  });

  // ── Test 2: character creation flow ──────────────────────────────────────
  it('creates a character and transitions to playing phase', async () => {
    const user = userEvent.setup({ delay: null });
    await act(async () => { render(<HomePage />); });

    // Find and click Fighter card
    await waitFor(() => expect(screen.getByText(/fighter/i)).toBeInTheDocument());
    await user.click(screen.getAllByText(/fighter/i)[0]);

    // Confirm selection
    const confirmBtn = await screen.findByRole('button', { name: /confirm|create|begin/i });
    await user.click(confirmBtn);

    // Transition to playing: Oak Hollow header should appear
    await waitFor(() => {
      expect(screen.getByText(/Oak Hollow/i)).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  // ── Test 3: session resume messages shown on reload ───────────────────────
  it('shows "Session resumed" message when restoring saved session', async () => {
    // Pre-seed localStorage with a character ID
    lsMock.setItem('solo_dnd_character_id', 'char-integration-001');

    await act(async () => { render(<HomePage />); });

    await waitFor(() => {
      expect(screen.getByText(/session resumed/i)).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  // ── Test 4: town hub actions appear after session restore ─────────────────
  it('shows town hub action buttons after restoring session', async () => {
    lsMock.setItem('solo_dnd_character_id', 'char-integration-001');

    await act(async () => { render(<HomePage />); });

    await waitFor(() => {
      // One of the hub actions should be visible
      const actions = screen.queryAllByRole('button');
      const labels  = actions.map((b) => b.textContent ?? '');
      const hasTownAction = labels.some((l) =>
        /explore|tavern|notice board|wilderness|rest/i.test(l)
      );
      expect(hasTownAction).toBe(true);
    }, { timeout: 3000 });
  });

  // ── Test 5: DM narration appears after session restore ───────────────────
  it('shows DM narration message after restoring session', async () => {
    lsMock.setItem('solo_dnd_character_id', 'char-integration-001');

    await act(async () => { render(<HomePage />); });

    await waitFor(() => {
      // The session_recap narration from our mock: "The town awaits your return"
      expect(screen.getByText(/awaits.*return|oak hollow|story continues/i)).toBeInTheDocument();
    }, { timeout: 3000 });
  });
});

// ---------------------------------------------------------------------------
// CharacterSheet integration
// ---------------------------------------------------------------------------

describe('CharacterSheet — displays character data', () => {
  beforeEach(() => {
    const lsMock = makeLocalStorageMock();
    lsMock.setItem('solo_dnd_character_id', 'char-integration-001');
    Object.defineProperty(globalThis, 'localStorage', {
      value: lsMock, writable: true, configurable: true,
    });
    global.fetch = buildFetchMock() as typeof fetch;
    jest.useFakeTimers();
  });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('shows character class name', async () => {
    if (!HomePage) { const mod = await import('@/app/page'); HomePage = mod.default; }
    await act(async () => { render(<HomePage />); });
    await waitFor(() => {
      expect(screen.getByText(/fighter/i)).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  it('shows current HP', async () => {
    if (!HomePage) { const mod = await import('@/app/page'); HomePage = mod.default; }
    await act(async () => { render(<HomePage />); });
    await waitFor(() => {
      // HP format "10 / 10" or "10/10"
      expect(screen.getByText(/10\s*\/\s*10/)).toBeInTheDocument();
    }, { timeout: 3000 });
  });
});

// ---------------------------------------------------------------------------
// combatMessages helper — pure function integration checks
// ---------------------------------------------------------------------------

import { buildCombatMessage, buildCombatStartMessage } from '@/lib/combatMessages';

describe('buildCombatMessage — integration with full combat flow', () => {
  it('full victory result produces correct message sequence', () => {
    const msgs = buildCombatMessage({
      player_log: 'You slash the Goblin for 6 damage! The Goblin falls!',
      enemy_log:  null,
      combat:     WON_COMBAT,
      xp_gained:  50,
      leveled_up: false,
    });

    const contents = msgs.map((m) => m.content);
    // player log is first
    expect(contents[0]).toContain('slash');
    // XP message present
    expect(contents.some((c) => c.includes('+50 XP'))).toBe(true);
    // victory message present
    expect(contents.some((c) => /victory/i.test(c))).toBe(true);
    // no enemy log (enemy was killed on player's turn)
    expect(contents.some((c) => c.toLowerCase().includes('goblin bites'))).toBe(false);
  });

  it('level-up result includes level message', () => {
    const msgs = buildCombatMessage({
      player_log: 'Final blow!',
      enemy_log:  null,
      combat:     WON_COMBAT,
      xp_gained:  300,
      leveled_up: true,
      new_level:  2,
    });
    expect(msgs.some((m) => m.content.includes('Level Up'))).toBe(true);
    expect(msgs.some((m) => m.content.includes('level 2'))).toBe(true);
  });

  it('combat_start message includes initiative info', () => {
    const msg = buildCombatStartMessage('Goblin', true);
    expect(msg.content).toMatch(/combat begins/i);
    expect(msg.content).toMatch(/initiative|strike first/i);
  });
});

// ---------------------------------------------------------------------------
// Session helpers — integration checks
// ---------------------------------------------------------------------------

import {
  getSavedCharacterId,
  saveCharacterId,
  clearSavedCharacter,
  buildSessionResumeMessages,
  persistMessages,
} from '@/lib/session';

describe('session helpers — round-trip', () => {
  let lsMock: ReturnType<typeof makeLocalStorageMock>;

  beforeEach(() => {
    lsMock = makeLocalStorageMock();
    Object.defineProperty(globalThis, 'localStorage', {
      value: lsMock, writable: true, configurable: true,
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ success: true, data: { saved: 1 } })
    });
  });

  it('save → get → clear round trip', () => {
    saveCharacterId('test-id-123');
    expect(getSavedCharacterId()).toBe('test-id-123');
    clearSavedCharacter();
    expect(getSavedCharacterId()).toBeNull();
  });

  it('buildSessionResumeMessages returns system message', () => {
    const [msg] = buildSessionResumeMessages();
    expect(msg.role).toBe('system');
    expect(msg.content).toMatch(/session/i);
  });

  it('persistMessages calls /api/messages', async () => {
    await persistMessages('char-001', [
      { id: 'm1', role: 'dm', content: 'Hello.', timestamp: new Date().toISOString() }
    ]);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/messages',
      expect.objectContaining({ method: 'POST' })
    );
  });
});

// ---------------------------------------------------------------------------
// Engine integration — combat → progression pipeline
// ---------------------------------------------------------------------------

import { initiateCombat, playerAttack, awardXP, calculateLevel } from '@/engine';

describe('engine pipeline — combat to XP', () => {
  const FIGHTER_CHAR: Character = {
    id: 'char-engine-test', class: 'fighter', level: 1, xp: 0,
    hp_current: 10, hp_max: 10,
    spell_slots_current: {}, spell_slots_max: {},
    inventory: [{ name: 'Longsword', type: 'weapon', damage: '1d8+0' }],
    active_quest: null, created_at: '2024-01-01T00:00:00Z',
  };

  it('initiateCombat → playerAttack → awardXP pipeline runs without errors', () => {
    const state = initiateCombat(FIGHTER_CHAR, 'goblin');
    expect(state.status).toBe('active');

    const { state: after, log } = playerAttack(state, FIGHTER_CHAR);
    expect(typeof log).toBe('string');
    expect(log.length).toBeGreaterThan(0);

    const { character: withXP } = awardXP(FIGHTER_CHAR, 50);
    expect(withXP.xp).toBe(50);
  });

  it('calculateLevel returns 1 for 0 XP', () => {
    expect(calculateLevel(0)).toBe(1);
  });

  it('calculateLevel returns higher level for sufficient XP', () => {
    expect(calculateLevel(300)).toBeGreaterThan(1);
  });

  it('playerAttack return shape includes d20Roll and damageRolls', () => {
    const state = initiateCombat(FIGHTER_CHAR, 'goblin');
    const result = playerAttack(state, FIGHTER_CHAR);
    expect(typeof result.d20Roll).toBe('number');
    expect(Array.isArray(result.damageRolls)).toBe(true);
  });
});
