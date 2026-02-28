/**
 * __tests__/engine/dice.test.ts
 *
 * Comprehensive unit tests for the deterministic dice engine.
 * No mocking needed — these are pure functions; we verify statistical
 * bounds and structural contracts directly.
 */

import {
  rollDie,
  rollDice,
  rollWithAdvantage,
  rollWithDisadvantage,
  parseDiceNotation,
  isCriticalHit,
  isCriticalFail,
} from '@/engine/dice';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Run a callback n times and collect results. */
function repeat<T>(n: number, fn: () => T): T[] {
  return Array.from({ length: n }, fn);
}

// ---------------------------------------------------------------------------
// rollDie
// ---------------------------------------------------------------------------

describe('rollDie', () => {
  it('always returns an integer between 1 and 6 (100 rolls)', () => {
    const results = repeat(100, () => rollDie(6));
    results.forEach((r) => {
      expect(Number.isInteger(r)).toBe(true);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(6);
    });
  });

  it('always returns an integer between 1 and 20 (100 rolls)', () => {
    const results = repeat(100, () => rollDie(20));
    results.forEach((r) => {
      expect(Number.isInteger(r)).toBe(true);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(20);
    });
  });

  it('always returns 1 for a d1', () => {
    repeat(20, () => expect(rollDie(1)).toBe(1));
  });

  it('returns values from the full range over many rolls (d6 hits all faces)', () => {
    // With 600 rolls we have overwhelming probability of seeing every face.
    const results = new Set(repeat(600, () => rollDie(6)));
    expect(results.size).toBe(6);
  });

  it('throws RangeError for sides < 1', () => {
    expect(() => rollDie(0)).toThrow(RangeError);
    expect(() => rollDie(-4)).toThrow(RangeError);
  });

  it('throws RangeError for non-integer sides', () => {
    expect(() => rollDie(1.5)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// rollDice
// ---------------------------------------------------------------------------

describe('rollDice', () => {
  it('returns a rolls array of the requested length', () => {
    const { rolls } = rollDice(2, 6);
    expect(rolls).toHaveLength(2);
  });

  it('total equals the sum of individual rolls', () => {
    const { rolls, total } = rollDice(2, 6);
    expect(total).toBe(rolls[0] + rolls[1]);
  });

  it('each roll is within the valid die range', () => {
    const { rolls } = rollDice(5, 8);
    rolls.forEach((r) => {
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(8);
    });
  });

  it('total for 1d6 is between 1 and 6', () => {
    repeat(100, () => {
      const { total } = rollDice(1, 6);
      expect(total).toBeGreaterThanOrEqual(1);
      expect(total).toBeLessThanOrEqual(6);
    });
  });

  it('total for 4d6 is between 4 and 24', () => {
    repeat(100, () => {
      const { total } = rollDice(4, 6);
      expect(total).toBeGreaterThanOrEqual(4);
      expect(total).toBeLessThanOrEqual(24);
    });
  });

  it('throws RangeError when count is 0', () => {
    expect(() => rollDice(0, 6)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// rollWithAdvantage
// ---------------------------------------------------------------------------

describe('rollWithAdvantage', () => {
  it('returns exactly two d20 rolls', () => {
    const { rolls } = rollWithAdvantage();
    expect(rolls).toHaveLength(2);
    rolls.forEach((r) => {
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(20);
    });
  });

  it('result equals the higher of the two rolls', () => {
    repeat(200, () => {
      const { rolls, result } = rollWithAdvantage();
      expect(result).toBe(Math.max(rolls[0], rolls[1]));
    });
  });

  it('result is never lower than either individual roll', () => {
    repeat(200, () => {
      const { rolls, result } = rollWithAdvantage();
      expect(result).toBeGreaterThanOrEqual(rolls[0]);
      expect(result).toBeGreaterThanOrEqual(rolls[1]);
    });
  });
});

// ---------------------------------------------------------------------------
// rollWithDisadvantage
// ---------------------------------------------------------------------------

describe('rollWithDisadvantage', () => {
  it('returns exactly two d20 rolls', () => {
    const { rolls } = rollWithDisadvantage();
    expect(rolls).toHaveLength(2);
    rolls.forEach((r) => {
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(20);
    });
  });

  it('result equals the lower of the two rolls', () => {
    repeat(200, () => {
      const { rolls, result } = rollWithDisadvantage();
      expect(result).toBe(Math.min(rolls[0], rolls[1]));
    });
  });

  it('result is never higher than either individual roll', () => {
    repeat(200, () => {
      const { rolls, result } = rollWithDisadvantage();
      expect(result).toBeLessThanOrEqual(rolls[0]);
      expect(result).toBeLessThanOrEqual(rolls[1]);
    });
  });
});

// ---------------------------------------------------------------------------
// Advantage vs disadvantage: statistical property
// ---------------------------------------------------------------------------

describe('advantage vs disadvantage statistical property', () => {
  it('advantage average is higher than disadvantage average over 1000 rolls', () => {
    const adv = repeat(1000, () => rollWithAdvantage().result);
    const dis = repeat(1000, () => rollWithDisadvantage().result);
    const avgAdv = adv.reduce((a, b) => a + b, 0) / adv.length;
    const avgDis = dis.reduce((a, b) => a + b, 0) / dis.length;
    // Theoretical: advantage ≈ 13.8, disadvantage ≈ 7.2 on a d20
    expect(avgAdv).toBeGreaterThan(avgDis);
  });
});

// ---------------------------------------------------------------------------
// parseDiceNotation
// ---------------------------------------------------------------------------

describe('parseDiceNotation', () => {
  it('"2d6+3": total equals sum of 2 d6 rolls plus 3', () => {
    repeat(50, () => {
      const { rolls, modifier, total } = parseDiceNotation('2d6+3');
      expect(rolls).toHaveLength(2);
      expect(modifier).toBe(3);
      expect(total).toBe(rolls[0] + rolls[1] + 3);
    });
  });

  it('"1d8": total is between 1 and 8', () => {
    repeat(100, () => {
      const { rolls, modifier, total } = parseDiceNotation('1d8');
      expect(rolls).toHaveLength(1);
      expect(modifier).toBe(0);
      expect(total).toBeGreaterThanOrEqual(1);
      expect(total).toBeLessThanOrEqual(8);
    });
  });

  it('"1d4-1": handles negative modifier correctly', () => {
    repeat(100, () => {
      const { rolls, modifier, total } = parseDiceNotation('1d4-1');
      expect(rolls).toHaveLength(1);
      expect(modifier).toBe(-1);
      // Raw total could be 0 (roll of 1 - 1) but clamped to 1
      const expectedRaw = rolls[0] - 1;
      expect(total).toBe(Math.max(1, expectedRaw));
    });
  });

  it('returns the original notation string unchanged', () => {
    expect(parseDiceNotation('2d6+3').notation).toBe('2d6+3');
    expect(parseDiceNotation('1d8').notation).toBe('1d8');
    expect(parseDiceNotation('1d4-1').notation).toBe('1d4-1');
  });

  it('"3d6+0" modifier is 0 when no modifier is present', () => {
    const { modifier } = parseDiceNotation('3d6');
    expect(modifier).toBe(0);
  });

  it('"1d20+5" total is between 6 and 25', () => {
    repeat(100, () => {
      const { total } = parseDiceNotation('1d20+5');
      expect(total).toBeGreaterThanOrEqual(6);
      expect(total).toBeLessThanOrEqual(25);
    });
  });

  it('is case-insensitive (1D6 works)', () => {
    expect(() => parseDiceNotation('1D6')).not.toThrow();
    const { total } = parseDiceNotation('1D6');
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(6);
  });

  it('trims whitespace from notation input', () => {
    expect(() => parseDiceNotation('  2d6+3  ')).not.toThrow();
  });

  it('throws on invalid notation', () => {
    expect(() => parseDiceNotation('invalid')).toThrow();
    expect(() => parseDiceNotation('d6')).toThrow();
    expect(() => parseDiceNotation('')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// isCriticalHit
// ---------------------------------------------------------------------------

describe('isCriticalHit', () => {
  it('returns true for a natural 20', () => {
    expect(isCriticalHit(20)).toBe(true);
  });

  it('returns false for 19', () => {
    expect(isCriticalHit(19)).toBe(false);
  });

  it('returns false for all values 1–19', () => {
    for (let i = 1; i < 20; i++) {
      expect(isCriticalHit(i)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// isCriticalFail
// ---------------------------------------------------------------------------

describe('isCriticalFail', () => {
  it('returns true for a natural 1', () => {
    expect(isCriticalFail(1)).toBe(true);
  });

  it('returns false for 2', () => {
    expect(isCriticalFail(2)).toBe(false);
  });

  it('returns false for all values 2–20', () => {
    for (let i = 2; i <= 20; i++) {
      expect(isCriticalFail(i)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Minimum total guarantee
// ---------------------------------------------------------------------------

describe('minimum total guarantee', () => {
  it('parseDiceNotation total is never below 1 when modifier is 0 (1000 rolls)', () => {
    repeat(1000, () => {
      const { total } = parseDiceNotation('1d4');
      expect(total).toBeGreaterThanOrEqual(1);
    });
  });

  it('parseDiceNotation total is never below 1 even with heavy negative modifier', () => {
    // "1d4-10" would give -9 to -6 raw; should clamp to 1
    repeat(100, () => {
      const { total } = parseDiceNotation('1d4-10');
      expect(total).toBeGreaterThanOrEqual(1);
    });
  });

  it('rollDice total is always at least equal to the count of dice', () => {
    // Minimum is 1 per die, so total >= count
    repeat(200, () => {
      const count = 3;
      const { total } = rollDice(count, 8);
      expect(total).toBeGreaterThanOrEqual(count);
    });
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports', () => {
  it('re-exports all dice functions', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.rollDie).toBe('function');
    expect(typeof engine.rollDice).toBe('function');
    expect(typeof engine.rollWithAdvantage).toBe('function');
    expect(typeof engine.rollWithDisadvantage).toBe('function');
    expect(typeof engine.parseDiceNotation).toBe('function');
    expect(typeof engine.isCriticalHit).toBe('function');
    expect(typeof engine.isCriticalFail).toBe('function');
  });
});
