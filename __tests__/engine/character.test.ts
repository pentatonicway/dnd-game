/**
 * __tests__/engine/character.test.ts
 *
 * Unit tests for the character creation engine.
 * All functions are pure — no mocking required.
 */

import {
  createCharacter,
  calculateMaxHP,
  getSpellSlotsMax,
  calculateAC,
  getProficiencyBonus,
  getFeaturesAtLevel,
  CLASS_DEFINITIONS,
  STARTING_INVENTORY,
} from '@/engine/character';

import type { InventoryItem } from '@/types';

// ---------------------------------------------------------------------------
// createCharacter
// ---------------------------------------------------------------------------

describe('createCharacter', () => {
  describe('fighter', () => {
    const char = createCharacter('fighter');

    it('returns class "fighter"', () => {
      expect(char.class).toBe('fighter');
    });

    it('starts at level 1', () => {
      expect(char.level).toBe(1);
    });

    it('starts with 0 XP', () => {
      expect(char.xp).toBe(0);
    });

    it('hp_max equals base_hp (10 for fighter)', () => {
      expect(char.hp_max).toBe(10);
    });

    it('hp_current equals hp_max at creation', () => {
      expect(char.hp_current).toBe(char.hp_max);
    });

    it('has no spell slots (empty objects)', () => {
      expect(char.spell_slots_max).toEqual({});
      expect(char.spell_slots_current).toEqual({});
    });

    it('active_quest is null', () => {
      expect(char.active_quest).toBeNull();
    });

    it('inventory contains Longsword', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Longsword');
    });

    it('inventory contains Chain Mail', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Chain Mail');
    });
  });

  describe('wizard', () => {
    const char = createCharacter('wizard');

    it('returns class "wizard"', () => {
      expect(char.class).toBe('wizard');
    });

    it('hp_max equals 6 at level 1', () => {
      expect(char.hp_max).toBe(6);
    });

    it('spell_slots_max has 2 level-1 slots at character level 1', () => {
      expect(char.spell_slots_max['1']).toBe(2);
    });

    it('spell_slots_current equals spell_slots_max at creation', () => {
      expect(char.spell_slots_current).toEqual(char.spell_slots_max);
    });

    it('inventory includes Quarterstaff', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Quarterstaff');
    });

    it('inventory includes Spellbook', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Spellbook');
    });

    it('inventory includes 2 Healing Potions', () => {
      const potions = char.inventory.filter((i) => i.name === 'Healing Potion');
      expect(potions).toHaveLength(2);
    });
  });

  describe('rogue', () => {
    const char = createCharacter('rogue');

    it('returns class "rogue"', () => {
      expect(char.class).toBe('rogue');
    });

    it('hp_max equals 8 at level 1', () => {
      expect(char.hp_max).toBe(8);
    });

    it('inventory includes Shortsword', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Shortsword');
    });

    it('inventory includes Leather Armor', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Leather Armor');
    });

    it('inventory includes Thieves Tools', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Thieves Tools');
    });

    it('has no spell slots', () => {
      expect(char.spell_slots_max).toEqual({});
    });
  });

  describe('cleric', () => {
    const char = createCharacter('cleric');

    it('returns class "cleric"', () => {
      expect(char.class).toBe('cleric');
    });

    it('hp_max equals 8 at level 1', () => {
      expect(char.hp_max).toBe(8);
    });

    it('spell_slots_max has 2 level-1 slots', () => {
      expect(char.spell_slots_max['1']).toBe(2);
    });

    it('inventory includes Mace', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Mace');
    });

    it('inventory includes Scale Mail', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Scale Mail');
    });

    it('inventory includes Holy Symbol', () => {
      const names = char.inventory.map((i) => i.name);
      expect(names).toContain('Holy Symbol');
    });
  });

  it('inventory items are deep-copied (mutations do not bleed between characters)', () => {
    const a = createCharacter('fighter');
    const b = createCharacter('fighter');
    a.inventory[0].name = 'MUTATED';
    expect(b.inventory[0].name).toBe('Longsword');
  });
});

// ---------------------------------------------------------------------------
// calculateMaxHP
// ---------------------------------------------------------------------------

describe('calculateMaxHP', () => {
  it('fighter level 1 = 10', () => {
    expect(calculateMaxHP('fighter', 1)).toBe(10);
  });

  it('fighter level 3 = 10 + 6 + 6 = 22', () => {
    expect(calculateMaxHP('fighter', 3)).toBe(22);
  });

  it('fighter level 5 = 10 + 6*4 = 34', () => {
    expect(calculateMaxHP('fighter', 5)).toBe(34);
  });

  it('wizard level 1 = 6', () => {
    expect(calculateMaxHP('wizard', 1)).toBe(6);
  });

  it('wizard level 5 = 6 + 4*4 = 22', () => {
    expect(calculateMaxHP('wizard', 5)).toBe(22);
  });

  it('rogue level 1 = 8', () => {
    expect(calculateMaxHP('rogue', 1)).toBe(8);
  });

  it('rogue level 2 = 8 + 5 = 13', () => {
    expect(calculateMaxHP('rogue', 2)).toBe(13);
  });

  it('cleric level 1 = 8', () => {
    expect(calculateMaxHP('cleric', 1)).toBe(8);
  });

  it('cleric level 4 = 8 + 5*3 = 23', () => {
    expect(calculateMaxHP('cleric', 4)).toBe(23);
  });
});

// ---------------------------------------------------------------------------
// getSpellSlotsMax
// ---------------------------------------------------------------------------

describe('getSpellSlotsMax', () => {
  describe('wizard', () => {
    it('level 1 → { "1": 2 }', () => {
      expect(getSpellSlotsMax('wizard', 1)).toEqual({ '1': 2 });
    });

    it('level 2 → { "1": 3 } (no level-2 slots yet)', () => {
      expect(getSpellSlotsMax('wizard', 2)).toEqual({ '1': 3 });
    });

    it('level 3 → { "1": 4, "2": 2 }', () => {
      expect(getSpellSlotsMax('wizard', 3)).toEqual({ '1': 4, '2': 2 });
    });

    it('level 5 → { "1": 4, "2": 3, "3": 2 }', () => {
      expect(getSpellSlotsMax('wizard', 5)).toEqual({ '1': 4, '2': 3, '3': 2 });
    });

    it('zero-count spell levels are omitted from the result', () => {
      // Level 1 wizard has 0 level-2 and level-3 slots
      const slots = getSpellSlotsMax('wizard', 1);
      expect(slots['2']).toBeUndefined();
      expect(slots['3']).toBeUndefined();
    });
  });

  describe('cleric', () => {
    it('level 1 → { "1": 2 }', () => {
      expect(getSpellSlotsMax('cleric', 1)).toEqual({ '1': 2 });
    });

    it('level 5 → { "1": 4, "2": 3, "3": 2 }', () => {
      expect(getSpellSlotsMax('cleric', 5)).toEqual({ '1': 4, '2': 3, '3': 2 });
    });
  });

  describe('non-spellcasting classes', () => {
    it('fighter level 3 returns {}', () => {
      expect(getSpellSlotsMax('fighter', 3)).toEqual({});
    });

    it('rogue level 5 returns {}', () => {
      expect(getSpellSlotsMax('rogue', 5)).toEqual({});
    });
  });
});

// ---------------------------------------------------------------------------
// calculateAC
// ---------------------------------------------------------------------------

describe('calculateAC', () => {
  it('returns 10 for empty inventory (unarmored baseline)', () => {
    expect(calculateAC([])).toBe(10);
  });

  it('returns 16 for Chain Mail', () => {
    const inv: InventoryItem[] = [
      { name: 'Chain Mail', type: 'armor', effect: 'AC 16' },
    ];
    expect(calculateAC(inv)).toBe(16);
  });

  it('returns 11 for Leather Armor', () => {
    const inv: InventoryItem[] = [
      { name: 'Leather Armor', type: 'armor', effect: 'AC 11' },
    ];
    expect(calculateAC(inv)).toBe(11);
  });

  it('returns 14 for Scale Mail', () => {
    const inv: InventoryItem[] = [
      { name: 'Scale Mail', type: 'armor', effect: 'AC 14' },
    ];
    expect(calculateAC(inv)).toBe(14);
  });

  it('ignores non-armor items', () => {
    const inv: InventoryItem[] = [
      { name: 'Longsword', type: 'weapon', damage: '1d8' },
      { name: 'Chain Mail', type: 'armor', effect: 'AC 16' },
    ];
    expect(calculateAC(inv)).toBe(16);
  });

  it('returns highest AC when multiple armor pieces are present', () => {
    const inv: InventoryItem[] = [
      { name: 'Leather Armor', type: 'armor', effect: 'AC 11' },
      { name: 'Chain Mail',    type: 'armor', effect: 'AC 16' },
    ];
    expect(calculateAC(inv)).toBe(16);
  });

  it('returns 10 when inventory has items but no armor', () => {
    const inv: InventoryItem[] = [
      { name: 'Healing Potion', type: 'consumable', effect: 'Restore 2d4+2 HP' },
      { name: 'Shortsword',     type: 'weapon', damage: '1d6' },
    ];
    expect(calculateAC(inv)).toBe(10);
  });

  it('works with fighter starting inventory (Chain Mail → AC 16)', () => {
    expect(calculateAC(STARTING_INVENTORY.fighter)).toBe(16);
  });

  it('works with rogue starting inventory (Leather Armor → AC 11)', () => {
    expect(calculateAC(STARTING_INVENTORY.rogue)).toBe(11);
  });
});

// ---------------------------------------------------------------------------
// getProficiencyBonus
// ---------------------------------------------------------------------------

describe('getProficiencyBonus', () => {
  it('level 1 = 2', () => expect(getProficiencyBonus(1)).toBe(2));
  it('level 2 = 2', () => expect(getProficiencyBonus(2)).toBe(2));
  it('level 3 = 2', () => expect(getProficiencyBonus(3)).toBe(2));
  it('level 4 = 2', () => expect(getProficiencyBonus(4)).toBe(2));
  it('level 5 = 3', () => expect(getProficiencyBonus(5)).toBe(3));

  it('throws RangeError for level 0', () => {
    expect(() => getProficiencyBonus(0)).toThrow(RangeError);
  });

  it('throws RangeError for level 6 (above cap)', () => {
    expect(() => getProficiencyBonus(6)).toThrow(RangeError);
  });

  it('throws RangeError for non-integer level', () => {
    expect(() => getProficiencyBonus(2.5)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// getFeaturesAtLevel
// ---------------------------------------------------------------------------

describe('getFeaturesAtLevel', () => {
  describe('fighter', () => {
    it('level 1 includes "Second Wind"', () => {
      expect(getFeaturesAtLevel('fighter', 1)).toContain('Second Wind');
    });

    it('level 2 includes "Action Surge"', () => {
      expect(getFeaturesAtLevel('fighter', 2)).toContain('Action Surge');
    });

    it('level 5 includes "Extra Attack"', () => {
      expect(getFeaturesAtLevel('fighter', 5)).toContain('Extra Attack');
    });

    it('level 3 returns [] (no features at this level)', () => {
      expect(getFeaturesAtLevel('fighter', 3)).toEqual([]);
    });

    it('level 4 returns []', () => {
      expect(getFeaturesAtLevel('fighter', 4)).toEqual([]);
    });
  });

  describe('wizard', () => {
    it('level 1 includes "Arcane Recovery"', () => {
      expect(getFeaturesAtLevel('wizard', 1)).toContain('Arcane Recovery');
    });

    it('level 2 returns []', () => {
      expect(getFeaturesAtLevel('wizard', 2)).toEqual([]);
    });
  });

  describe('rogue', () => {
    it('level 1 includes "Sneak Attack 1d6"', () => {
      expect(getFeaturesAtLevel('rogue', 1)).toContain('Sneak Attack 1d6');
    });

    it('level 3 includes "Sneak Attack 2d6"', () => {
      expect(getFeaturesAtLevel('rogue', 3)).toContain('Sneak Attack 2d6');
    });

    it('level 5 includes both "Sneak Attack 3d6" and "Cunning Action"', () => {
      const features = getFeaturesAtLevel('rogue', 5);
      expect(features).toContain('Sneak Attack 3d6');
      expect(features).toContain('Cunning Action');
    });
  });

  describe('cleric', () => {
    it('level 1 includes "Turn Undead"', () => {
      expect(getFeaturesAtLevel('cleric', 1)).toContain('Turn Undead');
    });

    it('level 2 includes "Channel Divinity"', () => {
      expect(getFeaturesAtLevel('cleric', 2)).toContain('Channel Divinity');
    });
  });
});

// ---------------------------------------------------------------------------
// CLASS_DEFINITIONS integrity
// ---------------------------------------------------------------------------

describe('CLASS_DEFINITIONS structural integrity', () => {
  const classes = ['fighter', 'wizard', 'rogue', 'cleric'] as const;

  it.each(classes)('%s has a proficiency_bonus array of length 5', (cls) => {
    expect(CLASS_DEFINITIONS[cls].proficiency_bonus).toHaveLength(5);
  });

  it.each(classes)('%s has a positive base_hp', (cls) => {
    expect(CLASS_DEFINITIONS[cls].base_hp).toBeGreaterThan(0);
  });

  it.each(classes)('%s has a positive hp_per_level', (cls) => {
    expect(CLASS_DEFINITIONS[cls].hp_per_level).toBeGreaterThan(0);
  });

  it('spellcasting classes have spell_slots entries', () => {
    expect(Object.keys(CLASS_DEFINITIONS.wizard.spell_slots).length).toBeGreaterThan(0);
    expect(Object.keys(CLASS_DEFINITIONS.cleric.spell_slots).length).toBeGreaterThan(0);
  });

  it('non-spellcasting classes have empty spell_slots', () => {
    expect(CLASS_DEFINITIONS.fighter.spell_slots).toEqual({});
    expect(CLASS_DEFINITIONS.rogue.spell_slots).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports character functions', () => {
  it('re-exports all character engine symbols', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.createCharacter).toBe('function');
    expect(typeof engine.calculateMaxHP).toBe('function');
    expect(typeof engine.getSpellSlotsMax).toBe('function');
    expect(typeof engine.calculateAC).toBe('function');
    expect(typeof engine.getProficiencyBonus).toBe('function');
    expect(typeof engine.getFeaturesAtLevel).toBe('function');
    expect(typeof engine.CLASS_DEFINITIONS).toBe('object');
    expect(typeof engine.STARTING_INVENTORY).toBe('object');
  });
});
