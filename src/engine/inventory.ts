/**
 * /src/engine/inventory.ts — Pure inventory manipulation functions.
 *
 * All functions are synchronous, side-effect-free, and return new arrays
 * (never mutate). This makes them easy to test and safe to call from
 * anywhere without worrying about shared state.
 */

import type { InventoryItem } from '@/types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Default unarmed attack used when no weapon is equipped. */
export const FIST_ATTACK: InventoryItem = {
  name:   'Fist',
  type:   'weapon',
  damage: '1d4',
};

/** Type label used to identify healing potions in inventory. */
const POTION_KEYWORD = 'potion';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isPotion(item: InventoryItem): boolean {
  return (
    item.type === 'consumable' &&
    item.name.toLowerCase().includes(POTION_KEYWORD)
  );
}

// ---------------------------------------------------------------------------
// Exported functions
// ---------------------------------------------------------------------------

/**
 * Get the currently equipped weapon — defined as the first weapon-type item
 * in the inventory array.
 *
 * Returns the FIST_ATTACK default if no weapons are present.
 */
export function getEquippedWeapon(inventory: InventoryItem[]): InventoryItem {
  const weapon = inventory.find((item) => item.type === 'weapon');
  return weapon ?? FIST_ATTACK;
}

/**
 * Count the number of healing potions in the inventory.
 */
export function countPotions(inventory: InventoryItem[]): number {
  return inventory.filter(isPotion).length;
}

/**
 * Remove one healing potion from the inventory.
 *
 * @returns A new inventory array with one potion removed.
 * @throws {Error} When no potions are available.
 */
export function consumePotion(inventory: InventoryItem[]): InventoryItem[] {
  const index = inventory.findIndex(isPotion);
  if (index === -1) {
    throw new Error('No potions available to consume');
  }
  return [...inventory.slice(0, index), ...inventory.slice(index + 1)];
}

/**
 * Add an item to the end of the inventory.
 *
 * @returns A new inventory array with the item appended.
 */
export function addItem(
  inventory: InventoryItem[],
  item: InventoryItem
): InventoryItem[] {
  return [...inventory, item];
}

/**
 * Remove the first item whose name matches (case-insensitive) the given name.
 *
 * No-ops silently if the item is not found.
 *
 * @returns A new inventory array with the first matching item removed.
 */
export function removeItem(
  inventory: InventoryItem[],
  itemName: string
): InventoryItem[] {
  const lower = itemName.toLowerCase();
  const index = inventory.findIndex((item) => item.name.toLowerCase() === lower);
  if (index === -1) return [...inventory];
  return [...inventory.slice(0, index), ...inventory.slice(index + 1)];
}

/**
 * Check whether the inventory contains a quest item with the given name
 * (case-insensitive match).
 */
export function hasQuestItem(
  inventory: InventoryItem[],
  itemName: string
): boolean {
  const lower = itemName.toLowerCase();
  return inventory.some(
    (item) => item.type === 'quest' && item.name.toLowerCase() === lower
  );
}

/**
 * Format the inventory for display by grouping items by type.
 *
 * Each string in the returned arrays is a compact display label,
 * e.g. `"Longsword (1d8+0)"` or `"Healing Potion (2d4+2 HP)"`.
 */
export function formatInventoryDisplay(inventory: InventoryItem[]): {
  weapons:     string[];
  armor:       string[];
  consumables: string[];
  quest:       string[];
} {
  const weapons:     string[] = [];
  const armor:       string[] = [];
  const consumables: string[] = [];
  const quest:       string[] = [];

  for (const item of inventory) {
    const stat = item.damage
      ? ` (${item.damage})`
      : item.effect
        ? ` (${item.effect})`
        : '';
    const label = `${item.name}${stat}`;

    switch (item.type) {
      case 'weapon':
        weapons.push(label);
        break;
      case 'armor':
        armor.push(label);
        break;
      case 'consumable':
        consumables.push(label);
        break;
      case 'quest':
        quest.push(label);
        break;
    }
  }

  return { weapons, armor, consumables, quest };
}
