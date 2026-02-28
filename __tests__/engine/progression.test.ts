/**
 * __tests__/engine/progression.test.ts
 *
 * Unit tests for the XP and leveling progression engine.
 * All functions are pure — no mocking required.
 */

import {
  calculateLevel,
  xpToNextLevel,
  awardXP,
  applyLevelUp,
  XP_THRESHOLDS,
  LEVEL_CAP,
} from '@/engine/progression';

import type { Character } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeCharacter(
  cls: Character['class'],
  level: number,
  xp: number,
  hp_current?: number
): Character {
  const HP_MAX: Record<Character['class'], number[]> = {
    fighter: [10, 16, 22, 28, 34],
    wizard:  [6,  10, 14, 18, 22],
    rogue:   [8,  13, 18, 23, 28],
    cleric:  [8,  13, 18, 23, 28],
  };
  const hpMax = HP_MAX[cls][level - 1];
  return {
    id: 'char-test',
    class: cls,
    level,
    xp,
    hp_current: hp_current ?? hpMax,
    hp_max: hpMax,
    spell_slots_current: {},
    spell_slots_max: {},
    inventory: [],
    active_quest: null,
    created_at: '2024-01-01T00:00:00Z',
  };
}

// ---------------------------------------------------------------------------
// calculateLevel
// ---------------------------------------------------------------------------

describe('calculateLevel', () => {
  it('returns 1 at 0 XP', () => {
    expect(calculateLevel(0)).toBe(1);
  });

  it('returns 1 at 299 XP (just below level 2 threshold)', () => {
    expect(calculateLevel(299)).toBe(1);
  });

  it('returns 2 at exactly 300 XP', () => {
    expect(calculateLevel(300)).toBe(2);
  });

  it('returns 2 at 301 XP', () => {
    expect(calculateLevel(301)).toBe(2);
  });

  it('returns 2 at 899 XP (just below level 3)', () => {
    expect(calculateLevel(899)).toBe(2);
  });

  it('returns 3 at exactly 900 XP', () => {
    expect(calculateLevel(900)).toBe(3);
  });

  it('returns 3 at 2699 XP (just below level 4)', () => {
    expect(calculateLevel(2699)).toBe(3);
  });

  it('returns 4 at exactly 2700 XP', () => {
    expect(calculateLevel(2700)).toBe(4);
  });

  it('returns 4 at 6499 XP (just below level 5)', () => {
    expect(calculateLevel(6499)).toBe(4);
  });

  it('returns 5 at exactly 6500 XP', () => {
    expect(calculateLevel(6500)).toBe(5);
  });

  it('returns 5 at 99999 XP (level cap)', () => {
    expect(calculateLevel(99999)).toBe(5);
  });

  it('never returns a value above LEVEL_CAP', () => {
    expect(calculateLevel(Number.MAX_SAFE_INTEGER)).toBe(LEVEL_CAP);
  });

  it('each XP_THRESHOLDS boundary maps to the correct level', () => {
    // XP_THRESHOLDS[level] = XP needed to reach that level
    expect(calculateLevel(XP_THRESHOLDS[2])).toBe(2);
    expect(calculateLevel(XP_THRESHOLDS[3])).toBe(3);
    expect(calculateLevel(XP_THRESHOLDS[4])).toBe(4);
    expect(calculateLevel(XP_THRESHOLDS[5])).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// xpToNextLevel
// ---------------------------------------------------------------------------

describe('xpToNextLevel', () => {
  it('at 0 XP (level 1) needs 300 to reach level 2', () => {
    expect(xpToNextLevel(0)).toBe(300);
  });

  it('at 150 XP needs 150 more to reach level 2', () => {
    expect(xpToNextLevel(150)).toBe(150);
  });

  it('at 300 XP (level 2) needs 600 more to reach level 3', () => {
    expect(xpToNextLevel(300)).toBe(600);
  });

  it('at 900 XP (level 3) needs 1800 more to reach level 4', () => {
    expect(xpToNextLevel(900)).toBe(1800);
  });

  it('at 2700 XP (level 4) needs 3800 more to reach level 5', () => {
    expect(xpToNextLevel(2700)).toBe(3800);
  });

  it('at level cap (6500 XP) returns 0', () => {
    expect(xpToNextLevel(6500)).toBe(0);
  });

  it('above level cap also returns 0', () => {
    expect(xpToNextLevel(99999)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// applyLevelUp
// ---------------------------------------------------------------------------

describe('applyLevelUp', () => {
  describe('fighter', () => {
    it('level 1 → 2: hp_max increases by hp_per_level (6)', () => {
      const char = makeCharacter('fighter', 1, 0);
      const result = applyLevelUp(char, 2);
      expect(result.hp_max).toBe(16); // 10 + 6
    });

    it('level 1 → 2: level field is 2', () => {
      const char = makeCharacter('fighter', 1, 0);
      expect(applyLevelUp(char, 2).level).toBe(2);
    });

    it('level 2 → 3: hp_max = 22', () => {
      const char = makeCharacter('fighter', 2, 300);
      expect(applyLevelUp(char, 3).hp_max).toBe(22);
    });

    it('hp_current increases by hp_per_level (gains are added to current HP)', () => {
      const char = makeCharacter('fighter', 1, 0, 8); // injured: 8 of 10
      const result = applyLevelUp(char, 2);
      expect(result.hp_current).toBe(14); // 8 + 6 = 14
    });

    it('hp_current does not exceed hp_max', () => {
      const char = makeCharacter('fighter', 1, 0, 10); // full HP
      const result = applyLevelUp(char, 2);
      expect(result.hp_current).toBeLessThanOrEqual(result.hp_max);
    });

    it('no spell slots for fighter at any level', () => {
      const char = makeCharacter('fighter', 1, 0);
      const result = applyLevelUp(char, 2);
      expect(result.spell_slots_max).toEqual({});
      expect(result.spell_slots_current).toEqual({});
    });
  });

  describe('wizard', () => {
    it('level 1 → 2: hp_max increases by 4 (hp_per_level for wizard)', () => {
      const char = makeCharacter('wizard', 1, 0);
      const result = applyLevelUp(char, 2);
      expect(result.hp_max).toBe(10); // 6 + 4
    });

    it('level 2 → 3: spell_slots_max gains level-2 slots', () => {
      const char = makeCharacter('wizard', 2, 300);
      const result = applyLevelUp(char, 3);
      // Level 3 wizard: { '1': 4, '2': 2 }
      expect(result.spell_slots_max['2']).toBe(2);
    });

    it('spell_slots_current equals spell_slots_max on level-up (fresh slots)', () => {
      const char = makeCharacter('wizard', 2, 300);
      const result = applyLevelUp(char, 3);
      expect(result.spell_slots_current).toEqual(result.spell_slots_max);
    });

    it('level 1 → 2: spell_slots_max = { "1": 3 }', () => {
      const char = makeCharacter('wizard', 1, 0);
      const result = applyLevelUp(char, 2);
      expect(result.spell_slots_max).toEqual({ '1': 3 });
    });
  });

  describe('rogue', () => {
    it('level 1 → 2: hp_max = 13 (8 + 5)', () => {
      const char = makeCharacter('rogue', 1, 0);
      expect(applyLevelUp(char, 2).hp_max).toBe(13);
    });
  });

  describe('cleric', () => {
    it('level 1 → 2: spell_slots_max = { "1": 3 }', () => {
      const char = makeCharacter('cleric', 1, 0);
      const result = applyLevelUp(char, 2);
      expect(result.spell_slots_max).toEqual({ '1': 3 });
    });
  });
});

// ---------------------------------------------------------------------------
// awardXP
// ---------------------------------------------------------------------------

describe('awardXP', () => {
  describe('no level-up', () => {
    it('sets leveledUp to false when threshold not crossed', () => {
      const char = makeCharacter('fighter', 1, 0);
      const { leveledUp } = awardXP(char, 50);
      expect(leveledUp).toBe(false);
    });

    it('returns correct newXP total', () => {
      const char = makeCharacter('fighter', 1, 100);
      const { newXP } = awardXP(char, 150);
      expect(newXP).toBe(250);
    });

    it('featuresGained is empty when no level-up', () => {
      const char = makeCharacter('fighter', 1, 0);
      const { featuresGained } = awardXP(char, 50);
      expect(featuresGained).toEqual([]);
    });

    it('newLevel equals current level when no threshold crossed', () => {
      const char = makeCharacter('fighter', 2, 300);
      const { newLevel } = awardXP(char, 100);
      expect(newLevel).toBe(2);
    });
  });

  describe('level-up', () => {
    it('sets leveledUp to true when XP crosses threshold', () => {
      const char = makeCharacter('fighter', 1, 250); // needs 50 more for level 2
      const { leveledUp } = awardXP(char, 50);
      expect(leveledUp).toBe(true);
    });

    it('returns the new level after crossing threshold', () => {
      const char = makeCharacter('fighter', 1, 0);
      const { newLevel } = awardXP(char, 300);
      expect(newLevel).toBe(2);
    });

    it('fighter level 1→2: featuresGained includes "Action Surge"', () => {
      const char = makeCharacter('fighter', 1, 0);
      const { featuresGained } = awardXP(char, 300);
      expect(featuresGained).toContain('Action Surge');
    });

    it('wizard level 1→2: featuresGained is empty (no class feature at level 2)', () => {
      const char = makeCharacter('wizard', 1, 0);
      const { featuresGained } = awardXP(char, 300);
      expect(featuresGained).toEqual([]);
    });

    it('rogue level 2→3: featuresGained includes "Sneak Attack 2d6"', () => {
      const char = makeCharacter('rogue', 2, 300);
      const { featuresGained } = awardXP(char, 600); // 300+600=900 → level 3
      expect(featuresGained).toContain('Sneak Attack 2d6');
    });

    it('newXP is the full total including the XP gain', () => {
      const char = makeCharacter('fighter', 1, 0);
      const { newXP } = awardXP(char, 350);
      expect(newXP).toBe(350);
    });

    it('handles multi-level jump correctly (level 1 → 3)', () => {
      // 900 XP crosses both the level-2 (300) and level-3 (900) thresholds
      const char = makeCharacter('fighter', 1, 0);
      const { newLevel, leveledUp, featuresGained } = awardXP(char, 900);
      expect(newLevel).toBe(3);
      expect(leveledUp).toBe(true);
      // Should include features from both level 2 and level 3
      expect(featuresGained).toContain('Action Surge'); // level 2
    });
  });

  describe('at level cap', () => {
    it('XP still accumulates beyond cap', () => {
      const char = makeCharacter('fighter', 5, 6500);
      const { newXP } = awardXP(char, 1000);
      expect(newXP).toBe(7500);
    });

    it('leveledUp is false at cap', () => {
      const char = makeCharacter('fighter', 5, 6500);
      const { leveledUp } = awardXP(char, 1000);
      expect(leveledUp).toBe(false);
    });

    it('featuresGained is empty at cap', () => {
      const char = makeCharacter('fighter', 5, 6500);
      const { featuresGained } = awardXP(char, 1000);
      expect(featuresGained).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports progression functions', () => {
  it('re-exports all progression symbols', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.calculateLevel).toBe('function');
    expect(typeof engine.xpToNextLevel).toBe('function');
    expect(typeof engine.applyLevelUp).toBe('function');
    expect(typeof engine.awardXP).toBe('function');
    expect(Array.isArray(engine.XP_THRESHOLDS)).toBe(true);
    expect(typeof engine.LEVEL_CAP).toBe('number');
  });
});
