/**
 * __tests__/engine/spells.test.ts
 *
 * Unit tests for the spell casting and resolution engine.
 *
 * Determinism strategy:
 *  - resolveSpellEffect delegates to parseDiceNotation → rollDice → rollDie.
 *    For value-range assertions we run many iterations rather than spying.
 *  - For exact-value assertions (log strings, slot counts) we spy on
 *    parseDiceNotation to return a fixed result.
 */

import * as diceModule from '@/engine/dice';
import {
  SPELLS,
  getSpellsForClass,
  getAvailableSpells,
  castSpell,
  resolveSpellEffect,
  longRest,
} from '@/engine/spells';
import type { Character } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeWizard(
  level: number = 1,
  slotsOverride?: Record<string, number>
): Character {
  /** Wizard spell slots max by level */
  const maxByLevel: Record<number, Record<string, number>> = {
    1: { '1': 2 },
    2: { '1': 3 },
    3: { '1': 4, '2': 2 },
    4: { '1': 4, '2': 3 },
    5: { '1': 4, '2': 3, '3': 2 },
  };
  const slotsMax = maxByLevel[level] ?? { '1': 2 };
  const slotsCurrent = slotsOverride ?? { ...slotsMax };

  return {
    id: 'wizard-001',
    class: 'wizard',
    level,
    xp: 0,
    hp_current: 6,
    hp_max: 6,
    spell_slots_current: slotsCurrent,
    spell_slots_max: slotsMax,
    inventory: [{ name: 'Quarterstaff', type: 'weapon', damage: '1d6' }],
    active_quest: null,
    created_at: '2024-01-01T00:00:00Z',
  };
}

function makeCleric(
  level: number = 1,
  slotsOverride?: Record<string, number>
): Character {
  const maxByLevel: Record<number, Record<string, number>> = {
    1: { '1': 2 },
    2: { '1': 3 },
    3: { '1': 4, '2': 2 },
    5: { '1': 4, '2': 3, '3': 2 },
  };
  const slotsMax = maxByLevel[level] ?? { '1': 2 };
  const slotsCurrent = slotsOverride ?? { ...slotsMax };

  return {
    id: 'cleric-001',
    class: 'cleric',
    level,
    xp: 0,
    hp_current: 8,
    hp_max: 8,
    spell_slots_current: slotsCurrent,
    spell_slots_max: slotsMax,
    inventory: [{ name: 'Mace', type: 'weapon', damage: '1d6' }],
    active_quest: null,
    created_at: '2024-01-01T00:00:00Z',
  };
}

function makeFighter(): Character {
  return {
    id: 'fighter-001',
    class: 'fighter',
    level: 1,
    xp: 0,
    hp_current: 10,
    hp_max: 10,
    spell_slots_current: {},
    spell_slots_max: {},
    inventory: [{ name: 'Longsword', type: 'weapon', damage: '1d8' }],
    active_quest: null,
    created_at: '2024-01-01T00:00:00Z',
  };
}

// ---------------------------------------------------------------------------
// Test lifecycle
// ---------------------------------------------------------------------------

afterEach(() => jest.restoreAllMocks());

// ---------------------------------------------------------------------------
// getSpellsForClass
// ---------------------------------------------------------------------------

describe('getSpellsForClass', () => {
  describe('wizard', () => {
    const wizardSpells = getSpellsForClass('wizard');

    it('returns exactly 6 spells', () => {
      expect(wizardSpells).toHaveLength(6);
    });

    it('includes magic_missile', () => {
      const names = wizardSpells.map((s) => s.name);
      expect(names).toContain('Magic Missile');
    });

    it('includes fireball', () => {
      const names = wizardSpells.map((s) => s.name);
      expect(names).toContain('Fireball');
    });

    it('contains no cleric-only spells', () => {
      wizardSpells.forEach((s) => {
        expect(s.classes).toContain('wizard');
      });
    });
  });

  describe('cleric', () => {
    const clericSpells = getSpellsForClass('cleric');

    it('returns exactly 6 spells', () => {
      expect(clericSpells).toHaveLength(6);
    });

    it('includes cure_wounds', () => {
      const names = clericSpells.map((s) => s.name);
      expect(names).toContain('Cure Wounds');
    });

    it('includes spirit_guardians', () => {
      const names = clericSpells.map((s) => s.name);
      expect(names).toContain('Spirit Guardians');
    });

    it('contains no wizard-only spells', () => {
      clericSpells.forEach((s) => {
        expect(s.classes).toContain('cleric');
      });
    });
  });
});

// ---------------------------------------------------------------------------
// getAvailableSpells
// ---------------------------------------------------------------------------

describe('getAvailableSpells', () => {
  describe('wizard', () => {
    it('level 1: only spell-level-1 spells', () => {
      const spells = getAvailableSpells('wizard', 1);
      spells.forEach((s) => expect(s.level).toBe(1));
    });

    it('level 1: no level-2 or level-3 spells', () => {
      const spells = getAvailableSpells('wizard', 1);
      expect(spells.every((s) => s.level === 1)).toBe(true);
    });

    it('level 2: still only spell-level-1 spells', () => {
      const spells = getAvailableSpells('wizard', 2);
      spells.forEach((s) => expect(s.level).toBeLessThanOrEqual(1));
    });

    it('level 3: spell levels 1 and 2 included', () => {
      const spells = getAvailableSpells('wizard', 3);
      const levels = spells.map((s) => s.level);
      expect(levels).toContain(1);
      expect(levels).toContain(2);
    });

    it('level 3: no spell-level-3 spells (fireball excluded)', () => {
      const spells = getAvailableSpells('wizard', 3);
      const names = spells.map((s) => s.name);
      expect(names).not.toContain('Fireball');
    });

    it('level 4: spell levels 1 and 2 included, not 3', () => {
      const spells = getAvailableSpells('wizard', 4);
      spells.forEach((s) => expect(s.level).toBeLessThanOrEqual(2));
    });

    it('level 5: all wizard spells included', () => {
      const all = getSpellsForClass('wizard');
      const available = getAvailableSpells('wizard', 5);
      expect(available).toHaveLength(all.length);
    });

    it('level 5: fireball is included', () => {
      const spells = getAvailableSpells('wizard', 5);
      const names = spells.map((s) => s.name);
      expect(names).toContain('Fireball');
    });
  });

  describe('cleric', () => {
    it('level 1: only spell-level-1 cleric spells', () => {
      const spells = getAvailableSpells('cleric', 1);
      spells.forEach((s) => expect(s.level).toBe(1));
    });

    it('level 5: all 6 cleric spells available', () => {
      const available = getAvailableSpells('cleric', 5);
      expect(available).toHaveLength(6);
    });
  });
});

// ---------------------------------------------------------------------------
// castSpell — success
// ---------------------------------------------------------------------------

describe('castSpell — success', () => {
  it('returns success: true when slot is available', () => {
    const wizard = makeWizard(1); // has 2 level-1 slots
    const { success } = castSpell('magic_missile', wizard);
    expect(success).toBe(true);
  });

  it('decrements the correct slot level by exactly 1', () => {
    const wizard = makeWizard(1, { '1': 2 });
    const { updatedSlots } = castSpell('magic_missile', wizard);
    expect(updatedSlots['1']).toBe(1);
  });

  it('does not change other slot levels', () => {
    const wizard = makeWizard(3, { '1': 4, '2': 2 });
    const { updatedSlots } = castSpell('magic_missile', wizard); // level-1 spell
    expect(updatedSlots['2']).toBe(2); // unchanged
  });

  it('returns the spell definition', () => {
    const wizard = makeWizard(1);
    const { spell } = castSpell('magic_missile', wizard);
    expect(spell.name).toBe('Magic Missile');
    expect(spell.type).toBe('damage');
  });

  it('no reason string on success', () => {
    const wizard = makeWizard(1);
    const { reason } = castSpell('magic_missile', wizard);
    expect(reason).toBeUndefined();
  });

  it('casting a level-2 spell decrements level-2 slots', () => {
    const wizard = makeWizard(3, { '1': 4, '2': 2 });
    const { updatedSlots } = castSpell('misty_step', wizard);
    expect(updatedSlots['2']).toBe(1);
    expect(updatedSlots['1']).toBe(4); // unchanged
  });

  it('does not mutate original spell_slots_current', () => {
    const wizard = makeWizard(1, { '1': 2 });
    castSpell('magic_missile', wizard);
    expect(wizard.spell_slots_current['1']).toBe(2); // unchanged
  });
});

// ---------------------------------------------------------------------------
// castSpell — failure: no slots
// ---------------------------------------------------------------------------

describe('castSpell — failure: no slots', () => {
  it('returns success: false when slot count is 0', () => {
    const wizard = makeWizard(1, { '1': 0 });
    const { success } = castSpell('magic_missile', wizard);
    expect(success).toBe(false);
  });

  it('provides a reason string when no slots remain', () => {
    const wizard = makeWizard(1, { '1': 0 });
    const { reason } = castSpell('magic_missile', wizard);
    expect(typeof reason).toBe('string');
    expect(reason!.length).toBeGreaterThan(0);
  });

  it('reason mentions spell level or rest', () => {
    const wizard = makeWizard(1, { '1': 0 });
    const { reason } = castSpell('magic_missile', wizard);
    expect(reason!.toLowerCase()).toMatch(/slot|level|rest/);
  });

  it('slot count unchanged on failure', () => {
    const wizard = makeWizard(1, { '1': 0 });
    const { updatedSlots } = castSpell('magic_missile', wizard);
    expect(updatedSlots['1']).toBe(0);
  });

  it('returns success: false when slot key is absent', () => {
    const wizard = makeWizard(1, {}); // no slots at all
    const { success } = castSpell('magic_missile', wizard);
    expect(success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// castSpell — failure: wrong class
// ---------------------------------------------------------------------------

describe('castSpell — failure: wrong class', () => {
  it('fighter cannot cast magic_missile', () => {
    const fighter = makeFighter();
    const { success } = castSpell('magic_missile', fighter);
    expect(success).toBe(false);
  });

  it('wizard cannot cast cure_wounds (cleric only)', () => {
    const wizard = makeWizard(1);
    const { success, reason } = castSpell('cure_wounds', wizard);
    expect(success).toBe(false);
    expect(reason).toBeDefined();
  });

  it('cleric cannot cast magic_missile (wizard only)', () => {
    const cleric = makeCleric(1);
    const { success } = castSpell('magic_missile', cleric);
    expect(success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// castSpell — error handling
// ---------------------------------------------------------------------------

describe('castSpell — invalid key', () => {
  it('throws for an unknown spell key', () => {
    const wizard = makeWizard(1);
    expect(() => castSpell('wish', wizard)).toThrow(/wish/);
  });
});

// ---------------------------------------------------------------------------
// resolveSpellEffect — damage spells
// ---------------------------------------------------------------------------

describe('resolveSpellEffect — damage', () => {
  describe('magic_missile (3d4+3, range 6–15)', () => {
    it('value is between 6 and 15 over 200 rolls', () => {
      const wizard = makeWizard(1);
      for (let i = 0; i < 200; i++) {
        const { value } = resolveSpellEffect('magic_missile', wizard);
        expect(value).toBeGreaterThanOrEqual(6);
        expect(value).toBeLessThanOrEqual(15);
      }
    });

    it('type is "damage"', () => {
      const { type } = resolveSpellEffect('magic_missile', makeWizard(1));
      expect(type).toBe('damage');
    });

    it('log mentions "auto-hit"', () => {
      jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
        notation: '3d4+3', rolls: [3, 2, 4], modifier: 3, total: 12,
      });
      const { log } = resolveSpellEffect('magic_missile', makeWizard(1));
      expect(log.toLowerCase()).toMatch(/auto.?hit/);
    });

    it('log contains the damage value', () => {
      jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
        notation: '3d4+3', rolls: [3, 2, 4], modifier: 3, total: 12,
      });
      const { log, value } = resolveSpellEffect('magic_missile', makeWizard(1));
      expect(log).toMatch(String(value));
    });
  });

  describe('burning_hands (3d6, range 3–18)', () => {
    it('value is between 3 and 18 over 100 rolls', () => {
      for (let i = 0; i < 100; i++) {
        const { value } = resolveSpellEffect('burning_hands', makeWizard(1));
        expect(value).toBeGreaterThanOrEqual(3);
        expect(value).toBeLessThanOrEqual(18);
      }
    });

    it('type is "damage"', () => {
      expect(resolveSpellEffect('burning_hands', makeWizard(1)).type).toBe('damage');
    });
  });

  describe('fireball (8d6, range 8–48)', () => {
    it('value is between 8 and 48 over 50 rolls', () => {
      for (let i = 0; i < 50; i++) {
        const { value } = resolveSpellEffect('fireball', makeWizard(5));
        expect(value).toBeGreaterThanOrEqual(8);
        expect(value).toBeLessThanOrEqual(48);
      }
    });
  });

  describe('guiding_bolt (4d6, range 4–24)', () => {
    it('value is between 4 and 24', () => {
      for (let i = 0; i < 100; i++) {
        const { value } = resolveSpellEffect('guiding_bolt', makeCleric(1));
        expect(value).toBeGreaterThanOrEqual(4);
        expect(value).toBeLessThanOrEqual(24);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// resolveSpellEffect — heal spells
// ---------------------------------------------------------------------------

describe('resolveSpellEffect — heal', () => {
  describe('cure_wounds (1d8+2, range 3–10)', () => {
    it('type is "heal"', () => {
      const { type } = resolveSpellEffect('cure_wounds', makeCleric(1));
      expect(type).toBe('heal');
    });

    it('value is positive', () => {
      for (let i = 0; i < 100; i++) {
        const { value } = resolveSpellEffect('cure_wounds', makeCleric(1));
        expect(value).toBeGreaterThan(0);
      }
    });

    it('value is between 3 and 10 over 100 rolls', () => {
      for (let i = 0; i < 100; i++) {
        const { value } = resolveSpellEffect('cure_wounds', makeCleric(1));
        expect(value).toBeGreaterThanOrEqual(3);
        expect(value).toBeLessThanOrEqual(10);
      }
    });

    it('log mentions "restore" or "HP"', () => {
      jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
        notation: '1d8+2', rolls: [5], modifier: 2, total: 7,
      });
      const { log } = resolveSpellEffect('cure_wounds', makeCleric(1));
      expect(log.toLowerCase()).toMatch(/restore|hp/);
    });
  });

  describe('prayer_of_healing (2d8+2, range 4–18)', () => {
    it('type is "heal"', () => {
      expect(resolveSpellEffect('prayer_of_healing', makeCleric(3)).type).toBe('heal');
    });

    it('value is between 4 and 18 over 100 rolls', () => {
      for (let i = 0; i < 100; i++) {
        const { value } = resolveSpellEffect('prayer_of_healing', makeCleric(3));
        expect(value).toBeGreaterThanOrEqual(4);
        expect(value).toBeLessThanOrEqual(18);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// resolveSpellEffect — buff / utility spells
// ---------------------------------------------------------------------------

describe('resolveSpellEffect — buff and utility', () => {
  it('shield: type is "buff", value is 0', () => {
    const { type, value } = resolveSpellEffect('shield', makeWizard(1));
    expect(type).toBe('buff');
    expect(value).toBe(0);
  });

  it('shield: log describes AC bonus', () => {
    const { log } = resolveSpellEffect('shield', makeWizard(1));
    expect(log.toLowerCase()).toMatch(/ac|armor/);
  });

  it('misty_step: type is "utility", value is 0', () => {
    const { type, value } = resolveSpellEffect('misty_step', makeWizard(3));
    expect(type).toBe('utility');
    expect(value).toBe(0);
  });

  it('misty_step: log mentions teleport', () => {
    const { log } = resolveSpellEffect('misty_step', makeWizard(3));
    expect(log.toLowerCase()).toMatch(/teleport/);
  });

  it('bless: type is "buff", value is 0', () => {
    const { type, value } = resolveSpellEffect('bless', makeCleric(1));
    expect(type).toBe('buff');
    expect(value).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// resolveSpellEffect — spirit_guardians (_per_round suffix)
// ---------------------------------------------------------------------------

describe('resolveSpellEffect — spirit_guardians (3d8_per_round)', () => {
  it('type is "damage"', () => {
    expect(resolveSpellEffect('spirit_guardians', makeCleric(5)).type).toBe('damage');
  });

  it('value is between 3 and 24 (3d8)', () => {
    for (let i = 0; i < 50; i++) {
      const { value } = resolveSpellEffect('spirit_guardians', makeCleric(5));
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(24);
    }
  });

  it('log mentions "round"', () => {
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '3d8', rolls: [3, 5, 4], modifier: 0, total: 12,
    });
    const { log } = resolveSpellEffect('spirit_guardians', makeCleric(5));
    expect(log.toLowerCase()).toMatch(/round/);
  });
});

// ---------------------------------------------------------------------------
// resolveSpellEffect — error handling
// ---------------------------------------------------------------------------

describe('resolveSpellEffect — invalid key', () => {
  it('throws for an unknown spell key', () => {
    expect(() => resolveSpellEffect('wish', makeWizard(1))).toThrow(/wish/);
  });
});

// ---------------------------------------------------------------------------
// longRest
// ---------------------------------------------------------------------------

describe('longRest', () => {
  it('returns full slots equal to spell_slots_max', () => {
    const wizard = makeWizard(5, { '1': 0, '2': 1, '3': 0 }); // depleted
    const restored = longRest(wizard);
    expect(restored).toEqual(wizard.spell_slots_max);
  });

  it('returns full slots for level-1 wizard (2 level-1 slots)', () => {
    const wizard = makeWizard(1, { '1': 0 });
    expect(longRest(wizard)).toEqual({ '1': 2 });
  });

  it('returns full multi-level slots for a level-5 wizard', () => {
    const wizard = makeWizard(5, { '1': 0, '2': 0, '3': 0 });
    expect(longRest(wizard)).toEqual({ '1': 4, '2': 3, '3': 2 });
  });

  it('returns {} for a non-spellcasting character (fighter)', () => {
    expect(longRest(makeFighter())).toEqual({});
  });

  it('does not mutate the character', () => {
    const wizard = makeWizard(3, { '1': 1, '2': 0 });
    longRest(wizard);
    expect(wizard.spell_slots_current['1']).toBe(1);
    expect(wizard.spell_slots_current['2']).toBe(0);
  });

  it('cleric long rest restores all slots', () => {
    const cleric = makeCleric(3, { '1': 0, '2': 0 });
    const restored = longRest(cleric);
    expect(restored).toEqual(cleric.spell_slots_max);
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports spell functions', () => {
  it('re-exports all spell symbols', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.SPELLS).toBe('object');
    expect(typeof engine.getSpellsForClass).toBe('function');
    expect(typeof engine.getAvailableSpells).toBe('function');
    expect(typeof engine.castSpell).toBe('function');
    expect(typeof engine.resolveSpellEffect).toBe('function');
    expect(typeof engine.longRest).toBe('function');
  });
});
