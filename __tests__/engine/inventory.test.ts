/**
 * __tests__/engine/inventory.test.ts
 *
 * Tests for all pure inventory manipulation functions.
 * No mocks needed — all functions are synchronous and side-effect free.
 */

import {
  FIST_ATTACK,
  getEquippedWeapon,
  countPotions,
  consumePotion,
  addItem,
  removeItem,
  hasQuestItem,
  formatInventoryDisplay,
} from '@/engine/inventory';
import type { InventoryItem } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const LONGSWORD: InventoryItem = { name: 'Longsword',      type: 'weapon',      damage: '1d8+0' };
const DAGGER:    InventoryItem = { name: 'Dagger',         type: 'weapon',      damage: '1d4+0' };
const LEATHER:   InventoryItem = { name: 'Leather Armor',  type: 'armor',       effect: '+2_ac'  };
const POTION_A:  InventoryItem = { name: 'Healing Potion', type: 'consumable',  effect: '2d4+2'  };
const POTION_B:  InventoryItem = { name: 'Healing Potion', type: 'consumable',  effect: '2d4+2'  };
const SCROLL:    InventoryItem = { name: 'Scroll of Charm',type: 'consumable'                    };
const AMULET:    InventoryItem = { name: 'Ancient Amulet', type: 'quest'                         };

// ===========================================================================
// getEquippedWeapon
// ===========================================================================

describe('getEquippedWeapon', () => {
  it('returns the first weapon in inventory', () => {
    const result = getEquippedWeapon([LONGSWORD, POTION_A]);
    expect(result.name).toBe('Longsword');
  });

  it('returns FIST_ATTACK when inventory is empty', () => {
    expect(getEquippedWeapon([])).toEqual(FIST_ATTACK);
  });

  it('returns FIST_ATTACK when no weapon-type items exist', () => {
    expect(getEquippedWeapon([POTION_A, LEATHER])).toEqual(FIST_ATTACK);
  });

  it('returns the first weapon, not the second', () => {
    const result = getEquippedWeapon([LONGSWORD, DAGGER]);
    expect(result.name).toBe('Longsword');
  });

  it('FIST_ATTACK has damage 1d4', () => {
    expect(FIST_ATTACK.damage).toBe('1d4');
  });

  it('FIST_ATTACK has type weapon', () => {
    expect(FIST_ATTACK.type).toBe('weapon');
  });

  it('returns armor item as weapon if type is weapon (does not filter by name)', () => {
    const weirdWeapon: InventoryItem = { name: 'Shield Bash', type: 'weapon', damage: '1d4' };
    expect(getEquippedWeapon([weirdWeapon])).toEqual(weirdWeapon);
  });

  it('does not mutate the input array', () => {
    const inv = [LONGSWORD];
    getEquippedWeapon(inv);
    expect(inv).toHaveLength(1);
  });
});

// ===========================================================================
// countPotions
// ===========================================================================

describe('countPotions', () => {
  it('returns 0 for empty inventory', () => {
    expect(countPotions([])).toBe(0);
  });

  it('returns 0 when no potions present', () => {
    expect(countPotions([LONGSWORD, LEATHER])).toBe(0);
  });

  it('returns 1 for a single potion', () => {
    expect(countPotions([POTION_A])).toBe(1);
  });

  it('returns 2 for two potions', () => {
    expect(countPotions([POTION_A, POTION_B])).toBe(2);
  });

  it('does not count non-potion consumables', () => {
    expect(countPotions([SCROLL])).toBe(0);
  });

  it('counts potions mixed with other items', () => {
    expect(countPotions([LONGSWORD, POTION_A, LEATHER, POTION_B])).toBe(2);
  });
});

// ===========================================================================
// consumePotion
// ===========================================================================

describe('consumePotion', () => {
  it('removes exactly one potion from inventory', () => {
    const result = consumePotion([POTION_A, LONGSWORD]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Longsword');
  });

  it('removes first matching potion, not all potions', () => {
    const result = consumePotion([POTION_A, POTION_B]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Healing Potion'); // second one remains
  });

  it('throws when no potions are available', () => {
    expect(() => consumePotion([LONGSWORD, LEATHER])).toThrow();
  });

  it('throws with descriptive message when no potions', () => {
    expect(() => consumePotion([])).toThrow(/no potion/i);
  });

  it('returns a new array (does not mutate input)', () => {
    const inv = [POTION_A, LONGSWORD];
    const result = consumePotion(inv);
    expect(inv).toHaveLength(2); // original unchanged
    expect(result).toHaveLength(1);
  });

  it('leaves non-potion consumables intact', () => {
    const result = consumePotion([SCROLL, POTION_A]);
    expect(result.some((i) => i.name === 'Scroll of Charm')).toBe(true);
  });
});

// ===========================================================================
// addItem
// ===========================================================================

describe('addItem', () => {
  it('increases inventory length by 1', () => {
    const result = addItem([LONGSWORD], POTION_A);
    expect(result).toHaveLength(2);
  });

  it('adds to empty inventory', () => {
    expect(addItem([], LONGSWORD)).toHaveLength(1);
  });

  it('appends item at the end', () => {
    const result = addItem([LONGSWORD], POTION_A);
    expect(result[result.length - 1]).toEqual(POTION_A);
  });

  it('does not mutate original array', () => {
    const inv = [LONGSWORD];
    addItem(inv, POTION_A);
    expect(inv).toHaveLength(1);
  });

  it('returns correct item at new index', () => {
    const result = addItem([LONGSWORD, LEATHER], AMULET);
    expect(result[2]).toEqual(AMULET);
  });
});

// ===========================================================================
// removeItem
// ===========================================================================

describe('removeItem', () => {
  it('removes the first item matching by name (case-insensitive)', () => {
    const result = removeItem([LONGSWORD, POTION_A], 'longsword');
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Healing Potion');
  });

  it('removes exact name match', () => {
    const result = removeItem([LONGSWORD, POTION_A], 'Longsword');
    expect(result.every((i) => i.name !== 'Longsword')).toBe(true);
  });

  it('removes only the first match, not duplicates', () => {
    const result = removeItem([POTION_A, POTION_B], 'Healing Potion');
    expect(result).toHaveLength(1);
  });

  it('returns unchanged array when item not found', () => {
    const result = removeItem([LONGSWORD], 'Fireball Wand');
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Longsword');
  });

  it('does not mutate original array', () => {
    const inv = [LONGSWORD, POTION_A];
    removeItem(inv, 'Longsword');
    expect(inv).toHaveLength(2);
  });

  it('handles empty inventory gracefully', () => {
    expect(removeItem([], 'Anything')).toEqual([]);
  });
});

// ===========================================================================
// hasQuestItem
// ===========================================================================

describe('hasQuestItem', () => {
  it('returns true when quest item is present', () => {
    expect(hasQuestItem([LONGSWORD, AMULET], 'Ancient Amulet')).toBe(true);
  });

  it('returns false when item is absent', () => {
    expect(hasQuestItem([LONGSWORD], 'Ancient Amulet')).toBe(false);
  });

  it('is case-insensitive for name match', () => {
    expect(hasQuestItem([AMULET], 'ancient amulet')).toBe(true);
  });

  it('returns false for empty inventory', () => {
    expect(hasQuestItem([], 'Ancient Amulet')).toBe(false);
  });

  it('does not match non-quest items by name', () => {
    const nonQuestItem: InventoryItem = { name: 'Ancient Amulet', type: 'weapon', damage: '1d4' };
    expect(hasQuestItem([nonQuestItem], 'Ancient Amulet')).toBe(false);
  });
});

// ===========================================================================
// formatInventoryDisplay
// ===========================================================================

describe('formatInventoryDisplay', () => {
  const fullInv: InventoryItem[] = [LONGSWORD, DAGGER, LEATHER, POTION_A, SCROLL, AMULET];

  it('groups weapons correctly', () => {
    const { weapons } = formatInventoryDisplay(fullInv);
    expect(weapons).toHaveLength(2);
    expect(weapons.some((w) => w.includes('Longsword'))).toBe(true);
  });

  it('groups armor correctly', () => {
    const { armor } = formatInventoryDisplay(fullInv);
    expect(armor).toHaveLength(1);
    expect(armor[0]).toContain('Leather Armor');
  });

  it('groups consumables correctly', () => {
    const { consumables } = formatInventoryDisplay(fullInv);
    expect(consumables).toHaveLength(2);
    expect(consumables.some((c) => c.includes('Healing Potion'))).toBe(true);
  });

  it('groups quest items correctly', () => {
    const { quest } = formatInventoryDisplay(fullInv);
    expect(quest).toHaveLength(1);
    expect(quest[0]).toContain('Ancient Amulet');
  });

  it('includes damage notation in weapon display strings', () => {
    const { weapons } = formatInventoryDisplay([LONGSWORD]);
    expect(weapons[0]).toContain('1d8+0');
  });

  it('includes effect notation in consumable display strings', () => {
    const { consumables } = formatInventoryDisplay([POTION_A]);
    expect(consumables[0]).toContain('2d4+2');
  });

  it('returns empty arrays for missing categories', () => {
    const { weapons, armor, consumables, quest } = formatInventoryDisplay([]);
    expect(weapons).toHaveLength(0);
    expect(armor).toHaveLength(0);
    expect(consumables).toHaveLength(0);
    expect(quest).toHaveLength(0);
  });

  it('handles single-item inventory', () => {
    const { weapons } = formatInventoryDisplay([LONGSWORD]);
    expect(weapons).toHaveLength(1);
  });

  it('does not mutate the input array', () => {
    const inv = [LONGSWORD];
    formatInventoryDisplay(inv);
    expect(inv).toHaveLength(1);
  });
});
