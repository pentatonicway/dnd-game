/**
 * __tests__/lib/gameLoop.test.ts
 *
 * Tests for the town hub action resolution and encounter triggering system.
 *
 * Mocking strategy:
 *  - jest.mock('@/lib/client') — replaces getNarration and longRest with jest.fn()
 *    so we don't need a real API or Anthropic key. getNarration returns a
 *    deterministic narration string; longRest returns a mock character + town.
 *  - Engine functions (getInfestationDescription, hookIgnored, advanceDay) are
 *    NOT mocked — they are pure synchronous functions we want to exercise for real.
 *  - Math.random is spied on in tests that verify probabilistic branching, so
 *    we can deterministically force the "encounter" vs "no encounter" paths.
 *
 * Randomness tests run multiple iterations to cover both branches without
 * freezing Math.random (where the spec doesn't require a specific outcome).
 */

// ---------------------------------------------------------------------------
// Mock setup — must precede imports that use the mocked modules
// ---------------------------------------------------------------------------

jest.mock('@/lib/client', () => ({
  getNarration: jest.fn().mockResolvedValue({
    narration:     'The dungeon master narrates.',
    used_fallback: false,
  }),
  longRest: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

import { getNarration, longRest as mockLongRestFn } from '@/lib/client';
import {
  handleTownAction,
  getScaledEnemy,
  getRumorText,
  TOWN_HUB_ACTIONS,
  TAVERN_ACTIONS,
  WILDERNESS_ACTIONS,
  EXPLORE_ACTIONS,
} from '@/lib/gameLoop';
import type { Character, TownState } from '@/types';

// ---------------------------------------------------------------------------
// Type helpers
// ---------------------------------------------------------------------------

const mockGetNarration = getNarration as jest.Mock;
const mockLongRest     = mockLongRestFn as jest.Mock;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id:                   'char-001',
    class:                'fighter',
    level:                2,
    xp:                   300,
    hp_current:           10,
    hp_max:               10,
    spell_slots_current:  {},
    spell_slots_max:      {},
    inventory:            [],
    active_quest:         null,
    created_at:           '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeTown(overrides: Partial<TownState> = {}): TownState {
  return {
    player_id:         'char-001',
    infestation_level: 1,
    ignored_hooks:     0,
    days_passed:       0,
    npc_relationships: {},
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
  // Default: getNarration always resolves with canned text
  mockGetNarration.mockResolvedValue({
    narration:     'The dungeon master narrates.',
    used_fallback: false,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ===========================================================================
// getScaledEnemy
// ===========================================================================

describe('getScaledEnemy', () => {
  it('returns "troll" at infestation level 5', () => {
    expect(getScaledEnemy(5)).toBe('troll');
  });

  it('always returns "troll" at infestation level 5 (deterministic)', () => {
    for (let i = 0; i < 20; i++) {
      expect(getScaledEnemy(5)).toBe('troll');
    }
  });

  it('returns "goblin" or "wolf" at infestation level 1', () => {
    const results = new Set<string>();
    // Run enough times to observe both outcomes
    for (let i = 0; i < 50; i++) {
      results.add(getScaledEnemy(1));
    }
    expect([...results]).toEqual(expect.arrayContaining(['goblin', 'wolf']));
    results.forEach(r => expect(['goblin', 'wolf']).toContain(r));
  });

  it('returns "goblin" or "wolf" at infestation level 2', () => {
    for (let i = 0; i < 20; i++) {
      expect(['goblin', 'wolf']).toContain(getScaledEnemy(2));
    }
  });

  it('returns "bandit" or "orc" at infestation level 3', () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getScaledEnemy(3));
    }
    expect([...results]).toEqual(expect.arrayContaining(['bandit', 'orc']));
    results.forEach(r => expect(['bandit', 'orc']).toContain(r));
  });

  it('returns "bandit" or "orc" at infestation level 4', () => {
    for (let i = 0; i < 20; i++) {
      expect(['bandit', 'orc']).toContain(getScaledEnemy(4));
    }
  });

  it('forces "goblin" when Math.random returns < 0.5', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.3);
    expect(getScaledEnemy(1)).toBe('goblin');
  });

  it('forces "wolf" when Math.random returns >= 0.5', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.7);
    expect(getScaledEnemy(1)).toBe('wolf');
  });

  it('forces "bandit" when Math.random returns < 0.5 at level 3', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.1);
    expect(getScaledEnemy(3)).toBe('bandit');
  });

  it('forces "orc" when Math.random returns >= 0.5 at level 3', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.9);
    expect(getScaledEnemy(3)).toBe('orc');
  });
});

// ===========================================================================
// getRumorText
// ===========================================================================

describe('getRumorText', () => {
  it('level 1: mentions livestock or missing', () => {
    expect(getRumorText(1).toLowerCase()).toMatch(/livestock|missing/);
  });

  it('level 3: mentions road or caravan attack', () => {
    expect(getRumorText(3).toLowerCase()).toMatch(/road|caravan|attack/);
  });

  it('level 5: mentions siege or creature', () => {
    expect(getRumorText(5).toLowerCase()).toMatch(/siege|creature/);
  });

  it('returns different text for level 1 vs level 3', () => {
    expect(getRumorText(1)).not.toBe(getRumorText(3));
  });

  it('returns a non-empty string for all valid levels', () => {
    [1, 2, 3, 4, 5].forEach(level => {
      expect(getRumorText(level).length).toBeGreaterThan(0);
    });
  });
});

// ===========================================================================
// handleTownAction — explore_town
// ===========================================================================

describe('handleTownAction("explore_town")', () => {
  it('returns at least one dm message', async () => {
    const result = await handleTownAction('explore_town', makeCharacter(), makeTown());
    const dmMsgs = result.messages.filter(m => m.role === 'dm');
    expect(dmMsgs.length).toBeGreaterThanOrEqual(1);
  });

  it('calls getNarration with type "scene_intro"', async () => {
    await handleTownAction('explore_town', makeCharacter(), makeTown());
    expect(mockGetNarration).toHaveBeenCalledWith('scene_intro', expect.any(Object));
  });

  it('returns EXPLORE_ACTIONS as nextActions', async () => {
    const result = await handleTownAction('explore_town', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(EXPLORE_ACTIONS);
  });

  it('returns narration text from getNarration in messages', async () => {
    mockGetNarration.mockResolvedValueOnce({ narration: 'The market bustles with energy.', used_fallback: false });
    const result = await handleTownAction('explore_town', makeCharacter(), makeTown());
    expect(result.messages[0].content).toBe('The market bustles with energy.');
  });
});

// ===========================================================================
// handleTownAction — visit_tavern
// ===========================================================================

describe('handleTownAction("visit_tavern")', () => {
  it('returns at least one dm message', async () => {
    const result = await handleTownAction('visit_tavern', makeCharacter(), makeTown());
    const dmMsgs = result.messages.filter(m => m.role === 'dm');
    expect(dmMsgs.length).toBeGreaterThanOrEqual(1);
  });

  it('calls getNarration with type "npc_dialogue"', async () => {
    await handleTownAction('visit_tavern', makeCharacter(), makeTown());
    expect(mockGetNarration).toHaveBeenCalledWith('npc_dialogue', expect.any(Object));
  });

  it('passes barkeep NPC info to getNarration', async () => {
    await handleTownAction('visit_tavern', makeCharacter(), makeTown());
    const callArg = mockGetNarration.mock.calls[0][1];
    expect(callArg.npcName).toMatch(/barkeep|gareth/i);
  });

  it('returns TAVERN_ACTIONS as nextActions', async () => {
    const result = await handleTownAction('visit_tavern', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TAVERN_ACTIONS);
  });
});

// ===========================================================================
// handleTownAction — ask_about_rumors
// ===========================================================================

describe('handleTownAction("ask_about_rumors")', () => {
  it('returns at least one system message', async () => {
    const result = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown());
    const sysMsgs = result.messages.filter(m => m.role === 'system');
    expect(sysMsgs.length).toBeGreaterThanOrEqual(1);
  });

  it('message content varies between infestation level 1 and level 3', async () => {
    const resultLow  = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown({ infestation_level: 1 }));
    const resultHigh = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown({ infestation_level: 3 }));

    const lowText  = resultLow.messages.map(m => m.content).join(' ');
    const highText = resultHigh.messages.map(m => m.content).join(' ');
    expect(lowText).not.toBe(highText);
  });

  it('includes infestation description in messages', async () => {
    const result = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown({ infestation_level: 1 }));
    const allText = result.messages.map(m => m.content).join(' ');
    // Level 1 description from engine = "Strange rumors circulate about missing livestock."
    expect(allText.toLowerCase()).toMatch(/strange|missing|livestock|quiet/i);
  });

  it('returns WILDERNESS_ACTIONS after rumors', async () => {
    const result = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(WILDERNESS_ACTIONS);
  });

  it('does NOT call getNarration (uses local rumor text)', async () => {
    await handleTownAction('ask_about_rumors', makeCharacter(), makeTown());
    expect(mockGetNarration).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// handleTownAction — check_notice_board / notice_board
// ===========================================================================

describe('handleTownAction("notice_board")', () => {
  it('returns messages array with at least one message', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5); // 0.5 < 0.7 → quest hook
    const result = await handleTownAction('notice_board', makeCharacter(), makeTown());
    expect(result.messages.length).toBeGreaterThanOrEqual(1);
  });

  describe('when quest hook is present (70% branch)', () => {
    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0.1); // always < 0.7
    });

    it('sets triggerCombat with a valid enemy_key', async () => {
      const result = await handleTownAction('notice_board', makeCharacter(), makeTown({ infestation_level: 1 }));
      expect(result.triggerCombat).toBeDefined();
      expect(['goblin', 'wolf', 'bandit', 'orc', 'troll']).toContain(result.triggerCombat?.enemy_key);
    });

    it('calls getNarration for combat_start intro', async () => {
      await handleTownAction('notice_board', makeCharacter(), makeTown());
      expect(mockGetNarration).toHaveBeenCalledWith('combat_start', expect.any(Object));
    });

    it('includes intro_narration in triggerCombat', async () => {
      mockGetNarration.mockResolvedValueOnce({ narration: 'Bandits approach!', used_fallback: false });
      const result = await handleTownAction('notice_board', makeCharacter(), makeTown());
      expect(result.triggerCombat?.intro_narration).toBe('Bandits approach!');
    });
  });

  describe('when no quest hook (30% branch)', () => {
    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0.9); // always > 0.7
    });

    it('does NOT set triggerCombat', async () => {
      const result = await handleTownAction('notice_board', makeCharacter(), makeTown());
      expect(result.triggerCombat).toBeUndefined();
    });

    it('returns updatedTown (hookIgnored was called)', async () => {
      const result = await handleTownAction('notice_board', makeCharacter(), makeTown());
      expect(result.updatedTown).toBeDefined();
    });

    it('returns TOWN_HUB_ACTIONS', async () => {
      const result = await handleTownAction('notice_board', makeCharacter(), makeTown());
      expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
    });

    it('shows escalation message when 2 hooks have been ignored', async () => {
      // Second ignored hook triggers escalation (hookIgnored increments, at 2 it escalates)
      const townWithOneIgnored = makeTown({ ignored_hooks: 1 });
      const result = await handleTownAction('notice_board', makeCharacter(), townWithOneIgnored);
      const allText = result.messages.map(m => m.content).join(' ');
      expect(allText.toLowerCase()).toMatch(/infest|worse|escalat|worsens/i);
    });
  });
});

// ===========================================================================
// handleTownAction — head_to_wilderness
// ===========================================================================

describe('handleTownAction("head_to_wilderness")', () => {
  it('at infestation level 3: returns goblin, wolf, bandit, or orc as enemy', async () => {
    // Mock random to trigger encounter (< 0.8)
    jest.spyOn(Math, 'random').mockReturnValue(0.4);
    const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown({ infestation_level: 3 }));
    expect(result.triggerCombat).toBeDefined();
    expect(['goblin', 'wolf', 'bandit', 'orc']).toContain(result.triggerCombat?.enemy_key);
  });

  describe('encounter path (80% chance)', () => {
    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0.2); // < 0.8
    });

    it('sets triggerCombat', async () => {
      const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown());
      expect(result.triggerCombat).toBeDefined();
    });

    it('enemy_key at infestation 5 is always troll', async () => {
      const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown({ infestation_level: 5 }));
      expect(result.triggerCombat?.enemy_key).toBe('troll');
    });

    it('enemy_key at infestation 1 is goblin or wolf', async () => {
      const enemiesFound = new Set<string>();
      for (let i = 0; i < 10; i++) {
        const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown({ infestation_level: 1 }));
        if (result.triggerCombat) enemiesFound.add(result.triggerCombat.enemy_key);
      }
      [...enemiesFound].forEach(k => expect(['goblin', 'wolf']).toContain(k));
    });

    it('calls getNarration for combat_start', async () => {
      await handleTownAction('head_to_wilderness', makeCharacter(), makeTown());
      expect(mockGetNarration).toHaveBeenCalledWith('combat_start', expect.any(Object));
    });
  });

  describe('uneventful scouting path (20% chance)', () => {
    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0.95); // > 0.8
    });

    it('does NOT set triggerCombat', async () => {
      const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown());
      expect(result.triggerCombat).toBeUndefined();
    });

    it('returns TOWN_HUB_ACTIONS', async () => {
      const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown());
      expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
    });

    it('includes scouting message', async () => {
      const result = await handleTownAction('head_to_wilderness', makeCharacter(), makeTown());
      const allText = result.messages.map(m => m.content).join(' ');
      expect(allText.toLowerCase()).toMatch(/scout|unevent|safely|silence/i);
    });
  });
});

// ===========================================================================
// handleTownAction — investigate_further
// ===========================================================================

describe('handleTownAction("investigate_further")', () => {
  it('always triggers combat', async () => {
    const result = await handleTownAction('investigate_further', makeCharacter(), makeTown());
    expect(result.triggerCombat).toBeDefined();
  });

  it('enemy_key matches scaled enemy for infestation level', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.1);
    const result = await handleTownAction('investigate_further', makeCharacter(), makeTown({ infestation_level: 1 }));
    expect(['goblin', 'wolf']).toContain(result.triggerCombat?.enemy_key);
  });

  it('calls getNarration for combat_start', async () => {
    await handleTownAction('investigate_further', makeCharacter(), makeTown());
    expect(mockGetNarration).toHaveBeenCalledWith('combat_start', expect.any(Object));
  });
});

// ===========================================================================
// handleTownAction — return_to_town
// ===========================================================================

describe('handleTownAction("return_to_town")', () => {
  it('returns TOWN_HUB_ACTIONS', async () => {
    const result = await handleTownAction('return_to_town', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
  });

  it('returns a system message', async () => {
    const result = await handleTownAction('return_to_town', makeCharacter(), makeTown());
    const sysMsgs = result.messages.filter(m => m.role === 'system');
    expect(sysMsgs.length).toBeGreaterThanOrEqual(1);
  });

  it('does NOT trigger combat', async () => {
    const result = await handleTownAction('return_to_town', makeCharacter(), makeTown());
    expect(result.triggerCombat).toBeUndefined();
  });

  it('does NOT call getNarration', async () => {
    await handleTownAction('return_to_town', makeCharacter(), makeTown());
    expect(mockGetNarration).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// handleTownAction — long_rest
// ===========================================================================

describe('handleTownAction("long_rest")', () => {
  const RESTORED_CHAR: Character = {
    ...makeCharacter(),
    hp_current: 10,
    hp_max:     10,
  };
  const ADVANCED_TOWN: TownState = { ...makeTown(), days_passed: 1 };

  beforeEach(() => {
    mockLongRest.mockResolvedValue({ character: RESTORED_CHAR, town: ADVANCED_TOWN });
    mockGetNarration.mockResolvedValue({ narration: 'Dawn breaks.', used_fallback: false });
  });

  it('calls the longRest API function', async () => {
    await handleTownAction('long_rest', makeCharacter(), makeTown());
    expect(mockLongRest).toHaveBeenCalledWith('char-001');
  });

  it('calls longRest with correct character id', async () => {
    const char = makeCharacter({ id: 'my-char-xyz' });
    await handleTownAction('long_rest', char, makeTown());
    expect(mockLongRest).toHaveBeenCalledWith('my-char-xyz');
  });

  it('returns system message with restored HP', async () => {
    const result = await handleTownAction('long_rest', makeCharacter(), makeTown());
    const sysMsgs = result.messages.filter(m => m.role === 'system');
    expect(sysMsgs[0].content).toMatch(/10/); // hp_max = 10
  });

  it('returns dm narration message', async () => {
    const result = await handleTownAction('long_rest', makeCharacter(), makeTown());
    const dmMsgs = result.messages.filter(m => m.role === 'dm');
    expect(dmMsgs.length).toBeGreaterThanOrEqual(1);
    expect(dmMsgs[0].content).toBe('Dawn breaks.');
  });

  it('returns updatedTown from API response', async () => {
    const result = await handleTownAction('long_rest', makeCharacter(), makeTown());
    expect(result.updatedTown?.days_passed).toBe(1);
  });

  it('returns TOWN_HUB_ACTIONS as nextActions', async () => {
    const result = await handleTownAction('long_rest', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
  });

  it('falls back gracefully when API throws', async () => {
    mockLongRest.mockRejectedValueOnce(new Error('Network error'));
    const result = await handleTownAction('long_rest', makeCharacter(), makeTown());
    // Should not throw — must return messages and actions
    expect(result.messages.length).toBeGreaterThanOrEqual(1);
    expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
  });
});

// ===========================================================================
// handleTownAction — order_drink
// ===========================================================================

describe('handleTownAction("order_drink")', () => {
  it('returns a dm message', async () => {
    const result = await handleTownAction('order_drink', makeCharacter(), makeTown());
    expect(result.messages.some(m => m.role === 'dm')).toBe(true);
  });

  it('returns updatedTown with incremented days_passed', async () => {
    const result = await handleTownAction('order_drink', makeCharacter(), makeTown({ days_passed: 3 }));
    expect(result.updatedTown?.days_passed).toBe(4);
  });

  it('returns TAVERN_ACTIONS', async () => {
    const result = await handleTownAction('order_drink', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TAVERN_ACTIONS);
  });
});

// ===========================================================================
// handleTownAction — leave
// ===========================================================================

describe('handleTownAction("leave")', () => {
  it('returns TOWN_HUB_ACTIONS', async () => {
    const result = await handleTownAction('leave', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
  });
});

// ===========================================================================
// handleTownAction — message shape validation
// ===========================================================================

describe('message shape', () => {
  it('every message has id, role, content, and timestamp', async () => {
    const result = await handleTownAction('explore_town', makeCharacter(), makeTown());
    result.messages.forEach(msg => {
      expect(typeof msg.id).toBe('string');
      expect(['dm', 'system', 'player']).toContain(msg.role);
      expect(typeof msg.content).toBe('string');
      expect(typeof msg.timestamp).toBe('string');
    });
  });

  it('message ids are unique within a single call', async () => {
    const result = await handleTownAction('ask_about_rumors', makeCharacter(), makeTown());
    const ids = result.messages.map(m => m.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});

// ===========================================================================
// handleTownAction — unknown action fallback
// ===========================================================================

describe('handleTownAction — unknown action', () => {
  it('returns TOWN_HUB_ACTIONS for unrecognised action', async () => {
    const result = await handleTownAction('do_something_random', makeCharacter(), makeTown());
    expect(result.nextActions).toEqual(TOWN_HUB_ACTIONS);
  });

  it('returns a message for unrecognised action', async () => {
    const result = await handleTownAction('do_something_random', makeCharacter(), makeTown());
    expect(result.messages.length).toBeGreaterThanOrEqual(1);
  });
});
