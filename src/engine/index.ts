/**
 * /src/engine/index.ts
 *
 * Central barrel for the game engine. Import from here in API routes so that
 * internal engine structure can change without touching call-sites.
 *
 * All engine modules are:
 *  - Pure (no side-effects beyond controlled Math.random usage)
 *  - Synchronous
 *  - Free of React, Next.js, and DB dependencies
 */

// Dice primitives
export {
  rollDie,
  rollDice,
  rollWithAdvantage,
  rollWithDisadvantage,
  parseDiceNotation,
  isCriticalHit,
  isCriticalFail,
} from './dice';

// Character creation & stat calculations
export {
  CLASS_DEFINITIONS,
  STARTING_INVENTORY,
  createCharacter,
  calculateMaxHP,
  getSpellSlotsMax,
  calculateAC,
  getProficiencyBonus,
  getFeaturesAtLevel,
} from './character';

// Enemy registry
export { ENEMIES } from './enemies';
export type { EnemyDefinition } from './enemies';

// Combat engine
export {
  getEnemy,
  initiateCombat,
  playerAttack,
  enemyAttack,
  useHealingPotion,
  checkCombatStatus,
} from './combat';

// XP & leveling progression
export {
  XP_THRESHOLDS,
  LEVEL_CAP,
  calculateLevel,
  xpToNextLevel,
  applyLevelUp,
  awardXP,
} from './progression';

// World infestation escalation
export {
  INFESTATION_MIN,
  INFESTATION_MAX,
  INFESTATION_DESCRIPTIONS,
  getInfestationDescription,
  hookIgnored,
  majorFailure,
  majorSuccess,
  advanceDay,
} from './infestation';

// Inventory management
export {
  FIST_ATTACK,
  getEquippedWeapon,
  countPotions,
  consumePotion,
  addItem,
  removeItem,
  hasQuestItem,
  formatInventoryDisplay,
} from './inventory';

// Spell system
export {
  SPELLS,
  getSpellsForClass,
  getAvailableSpells,
  castSpell,
  resolveSpellEffect,
  longRest,
} from './spells';
export type { SpellDefinition } from './spells';
