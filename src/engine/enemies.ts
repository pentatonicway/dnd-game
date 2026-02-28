/**
 * enemies.ts — Static enemy definitions for the AI Solo D&D combat engine.
 *
 * Pure data — no functions, no randomness, no imports.
 * Add new enemies here; combat.ts will pick them up automatically.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EnemyDefinition {
  /** Display name used in combat logs. */
  name: string;
  /** Starting (and maximum) hit points. */
  hp: number;
  /** Armor class — player must meet or beat this to hit. */
  ac: number;
  /** Added to the enemy's d20 attack roll. */
  attack_bonus: number;
  /** Damage dice notation, e.g. "1d6+2". */
  damage: string;
  /** XP awarded to the player on defeat. */
  xp_reward: number;
  /** Flavour text shown when the enemy is encountered. */
  description: string;
}

// ---------------------------------------------------------------------------
// Enemy registry
// ---------------------------------------------------------------------------

/**
 * All available enemies keyed by their lookup identifier (lowercase slug).
 *
 * Difficulty roughly scales: goblin → bandit/wolf → orc → troll.
 * The troll is the "alpha" boss encounter and should be reserved for
 * the final infestation level.
 */
export const ENEMIES: Record<string, EnemyDefinition> = {
  goblin: {
    name: 'Goblin',
    hp: 7,
    ac: 13,
    attack_bonus: 4,
    damage: '1d6+2',
    xp_reward: 50,
    description: 'A small, sneaky creature with a rusty blade',
  },

  wolf: {
    name: 'Wolf',
    hp: 11,
    ac: 13,
    attack_bonus: 4,
    damage: '2d4+2',
    xp_reward: 100,
    description: 'An aggressive wolf with glowing red eyes',
  },

  bandit: {
    name: 'Bandit',
    hp: 11,
    ac: 12,
    attack_bonus: 3,
    damage: '1d6+1',
    xp_reward: 100,
    description: 'A rough-looking human with a club',
  },

  orc: {
    name: 'Orc',
    hp: 15,
    ac: 13,
    attack_bonus: 5,
    damage: '1d12+3',
    xp_reward: 200,
    description: 'A brutish orc with a greataxe',
  },

  troll: {
    name: 'Troll',
    hp: 84,
    ac: 15,
    attack_bonus: 7,
    damage: '2d6+4',
    xp_reward: 1800,
    description: 'The alpha monster — enormous and regenerating',
  },
} as const;
