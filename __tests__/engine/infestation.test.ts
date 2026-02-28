/**
 * __tests__/engine/infestation.test.ts
 *
 * Unit tests for the world infestation escalation engine.
 * All functions are pure — no mocking required.
 */

import {
  hookIgnored,
  majorFailure,
  majorSuccess,
  getInfestationDescription,
  advanceDay,
  INFESTATION_DESCRIPTIONS,
  INFESTATION_MIN,
  INFESTATION_MAX,
} from '@/engine/infestation';

import type { TownState } from '@/types';

// ---------------------------------------------------------------------------
// Fixture
// ---------------------------------------------------------------------------

function makeTown(overrides: Partial<TownState> = {}): TownState {
  return {
    player_id: 'player-001',
    infestation_level: 1,
    ignored_hooks: 0,
    days_passed: 0,
    npc_relationships: {},
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// hookIgnored
// ---------------------------------------------------------------------------

describe('hookIgnored', () => {
  it('first ignore: ignored_hooks becomes 1, escalated is false', () => {
    const town = makeTown({ ignored_hooks: 0, infestation_level: 1 });
    const { town: updated, escalated } = hookIgnored(town);
    expect(updated.ignored_hooks).toBe(1);
    expect(escalated).toBe(false);
  });

  it('first ignore: infestation_level unchanged', () => {
    const town = makeTown({ ignored_hooks: 0, infestation_level: 2 });
    const { town: updated } = hookIgnored(town);
    expect(updated.infestation_level).toBe(2);
  });

  it('second ignore: infestation_level increments by 1', () => {
    const town = makeTown({ ignored_hooks: 1, infestation_level: 1 });
    const { town: updated } = hookIgnored(town);
    expect(updated.infestation_level).toBe(2);
  });

  it('second ignore: ignored_hooks resets to 0', () => {
    const town = makeTown({ ignored_hooks: 1, infestation_level: 1 });
    const { town: updated } = hookIgnored(town);
    expect(updated.ignored_hooks).toBe(0);
  });

  it('second ignore: escalated is true', () => {
    const town = makeTown({ ignored_hooks: 1, infestation_level: 1 });
    const { escalated } = hookIgnored(town);
    expect(escalated).toBe(true);
  });

  it('two sequential ignores end at infestation level 2', () => {
    const t0 = makeTown({ infestation_level: 1 });
    const { town: t1 } = hookIgnored(t0);
    const { town: t2, escalated } = hookIgnored(t1);
    expect(t2.infestation_level).toBe(2);
    expect(escalated).toBe(true);
  });

  it('escalation from level 4 does not exceed level 5', () => {
    const town = makeTown({ ignored_hooks: 1, infestation_level: 5 });
    const { town: updated } = hookIgnored(town);
    expect(updated.infestation_level).toBe(5);
  });

  it('does not mutate the original town state', () => {
    const town = makeTown({ ignored_hooks: 1, infestation_level: 2 });
    hookIgnored(town);
    expect(town.ignored_hooks).toBe(1);
    expect(town.infestation_level).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// majorFailure
// ---------------------------------------------------------------------------

describe('majorFailure', () => {
  it('level 3 → 4 on major failure', () => {
    const town = makeTown({ infestation_level: 3 });
    const { town: updated } = majorFailure(town);
    expect(updated.infestation_level).toBe(4);
  });

  it('escalated is true when level increases', () => {
    const town = makeTown({ infestation_level: 3 });
    expect(majorFailure(town).escalated).toBe(true);
  });

  it('level 5 stays at 5 (cap)', () => {
    const town = makeTown({ infestation_level: 5 });
    const { town: updated } = majorFailure(town);
    expect(updated.infestation_level).toBe(5);
  });

  it('escalated is false when already at cap (level 5)', () => {
    const town = makeTown({ infestation_level: 5 });
    expect(majorFailure(town).escalated).toBe(false);
  });

  it('level 1 → 2 on failure', () => {
    const town = makeTown({ infestation_level: 1 });
    expect(majorFailure(town).town.infestation_level).toBe(2);
  });

  it('does not mutate the original town state', () => {
    const town = makeTown({ infestation_level: 3 });
    majorFailure(town);
    expect(town.infestation_level).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// majorSuccess
// ---------------------------------------------------------------------------

describe('majorSuccess', () => {
  it('level 3 → 2 on major success', () => {
    const town = makeTown({ infestation_level: 3 });
    const { town: updated } = majorSuccess(town);
    expect(updated.infestation_level).toBe(2);
  });

  it('reduced is true when level decreases', () => {
    const town = makeTown({ infestation_level: 3 });
    expect(majorSuccess(town).reduced).toBe(true);
  });

  it('level 1 stays at 1 (floor)', () => {
    const town = makeTown({ infestation_level: 1 });
    const { town: updated } = majorSuccess(town);
    expect(updated.infestation_level).toBe(1);
  });

  it('reduced is false when already at floor (level 1)', () => {
    const town = makeTown({ infestation_level: 1 });
    expect(majorSuccess(town).reduced).toBe(false);
  });

  it('level 5 → 4 on success', () => {
    const town = makeTown({ infestation_level: 5 });
    expect(majorSuccess(town).town.infestation_level).toBe(4);
  });

  it('does not mutate the original town state', () => {
    const town = makeTown({ infestation_level: 3 });
    majorSuccess(town);
    expect(town.infestation_level).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Boundary symmetry
// ---------------------------------------------------------------------------

describe('majorFailure / majorSuccess symmetry', () => {
  it('failure then success at level 3 returns to level 3', () => {
    const town = makeTown({ infestation_level: 3 });
    const { town: failed } = majorFailure(town);
    const { town: recovered } = majorSuccess(failed);
    expect(recovered.infestation_level).toBe(3);
  });

  it('success then failure at level 3 returns to level 3', () => {
    const town = makeTown({ infestation_level: 3 });
    const { town: improved } = majorSuccess(town);
    const { town: worsened } = majorFailure(improved);
    expect(worsened.infestation_level).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// getInfestationDescription
// ---------------------------------------------------------------------------

describe('getInfestationDescription', () => {
  it('level 1 contains "rumors" or "livestock"', () => {
    const desc = getInfestationDescription(1);
    expect(desc.toLowerCase()).toMatch(/rumors|livestock/);
  });

  it('level 2 describes aggressive wildlife', () => {
    const desc = getInfestationDescription(2);
    expect(desc.toLowerCase()).toMatch(/wildlife|aggressive/);
  });

  it('level 3 mentions roads or travelers', () => {
    const desc = getInfestationDescription(3);
    expect(desc.toLowerCase()).toMatch(/road|travel/);
  });

  it('level 4 mentions gates or monsters spotted', () => {
    const desc = getInfestationDescription(4);
    expect(desc.toLowerCase()).toMatch(/gate|monster/);
  });

  it('level 5 mentions siege and/or the Alpha', () => {
    const desc = getInfestationDescription(5);
    expect(desc.toLowerCase()).toMatch(/siege|alpha/);
  });

  it('returns a non-empty string for all valid levels', () => {
    for (let level = INFESTATION_MIN; level <= INFESTATION_MAX; level++) {
      const desc = getInfestationDescription(level);
      expect(typeof desc).toBe('string');
      expect(desc.length).toBeGreaterThan(0);
    }
  });

  it('all descriptions match the INFESTATION_DESCRIPTIONS map', () => {
    for (let level = INFESTATION_MIN; level <= INFESTATION_MAX; level++) {
      expect(getInfestationDescription(level)).toBe(INFESTATION_DESCRIPTIONS[level]);
    }
  });

  it('throws RangeError for level 0', () => {
    expect(() => getInfestationDescription(0)).toThrow(RangeError);
  });

  it('throws RangeError for level 6', () => {
    expect(() => getInfestationDescription(6)).toThrow(RangeError);
  });

  it('throws RangeError for non-integer level', () => {
    expect(() => getInfestationDescription(2.5)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// advanceDay
// ---------------------------------------------------------------------------

describe('advanceDay', () => {
  it('increments days_passed by 1', () => {
    const town = makeTown({ days_passed: 0 });
    expect(advanceDay(town).days_passed).toBe(1);
  });

  it('increments from an arbitrary value', () => {
    const town = makeTown({ days_passed: 14 });
    expect(advanceDay(town).days_passed).toBe(15);
  });

  it('does not change infestation_level', () => {
    const town = makeTown({ infestation_level: 3, days_passed: 5 });
    expect(advanceDay(town).infestation_level).toBe(3);
  });

  it('does not change ignored_hooks', () => {
    const town = makeTown({ ignored_hooks: 1, days_passed: 2 });
    expect(advanceDay(town).ignored_hooks).toBe(1);
  });

  it('does not change npc_relationships', () => {
    const town = makeTown({ npc_relationships: { innkeeper: 3 }, days_passed: 0 });
    expect(advanceDay(town).npc_relationships).toEqual({ innkeeper: 3 });
  });

  it('does not mutate the original town state', () => {
    const town = makeTown({ days_passed: 7 });
    advanceDay(town);
    expect(town.days_passed).toBe(7);
  });

  it('multiple calls compose correctly', () => {
    let town = makeTown({ days_passed: 0 });
    for (let i = 0; i < 10; i++) town = advanceDay(town);
    expect(town.days_passed).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports infestation functions', () => {
  it('re-exports all infestation symbols', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.hookIgnored).toBe('function');
    expect(typeof engine.majorFailure).toBe('function');
    expect(typeof engine.majorSuccess).toBe('function');
    expect(typeof engine.getInfestationDescription).toBe('function');
    expect(typeof engine.advanceDay).toBe('function');
    expect(typeof engine.INFESTATION_DESCRIPTIONS).toBe('object');
  });
});
