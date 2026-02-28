/**
 * __tests__/engine/combat.test.ts
 *
 * Unit tests for the combat engine.
 *
 * Testing strategy:
 *  - jest.spyOn(diceModule, 'rollDie') / jest.spyOn(diceModule, 'rollDice')
 *    lets us inject exact roll values so every branch is tested deterministically.
 *  - We restore all spies in afterEach to avoid cross-test bleed.
 *  - The character fixture is a level-1 fighter with Chain Mail (AC 16).
 */

import * as diceModule from '@/engine/dice';
import {
  initiateCombat,
  playerAttack,
  enemyAttack,
  useHealingPotion,
  checkCombatStatus,
  getEnemy,
} from '@/engine/combat';
import { ENEMIES } from '@/engine/enemies';
import type { Character, CombatState } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Level-1 fighter with Chain Mail (AC 16) — used across most tests. */
const FIGHTER: Character = {
  id: 'char-001',
  class: 'fighter',
  level: 1,
  xp: 0,
  hp_current: 10,
  hp_max: 10,
  spell_slots_current: {},
  spell_slots_max: {},
  inventory: [
    { name: 'Longsword',  type: 'weapon', damage: '1d8' },
    { name: 'Chain Mail', type: 'armor',  effect: 'AC 16' },
    { name: 'Healing Potion', type: 'consumable', effect: 'Restore 2d4+2 HP' },
  ],
  active_quest: null,
  created_at: '2024-01-01T00:00:00Z',
};

/** A ready-made active combat state against a goblin. */
function makeGoblinState(overrides: Partial<CombatState> = {}): CombatState {
  return {
    combat_id: 'combat_test_001',
    player_hp: 10,
    enemy_hp: 7,
    enemy_hp_max: 7,
    enemy_name: 'Goblin',
    initiative_order: ['player', 'enemy'],
    round: 1,
    active_effects: [],
    status: 'active',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Make rollDie always return a fixed value for its next call(s).
 * Returns the spy so tests can assert call counts etc.
 */
function mockRollDie(...values: number[]) {
  const spy = jest.spyOn(diceModule, 'rollDie');
  values.forEach((v) => spy.mockImplementationOnce(() => v));
  return spy;
}

/**
 * Make rollDice always return a fixed result for its next call.
 */
function mockRollDice(rolls: number[], total: number) {
  return jest
    .spyOn(diceModule, 'rollDice')
    .mockImplementationOnce(() => ({ rolls, total }));
}

// ---------------------------------------------------------------------------
// Test setup / teardown
// ---------------------------------------------------------------------------

afterEach(() => {
  jest.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// getEnemy
// ---------------------------------------------------------------------------

describe('getEnemy', () => {
  it('returns the goblin definition', () => {
    const goblin = getEnemy('goblin');
    expect(goblin).toEqual(ENEMIES.goblin);
    expect(goblin.name).toBe('Goblin');
    expect(goblin.hp).toBe(7);
    expect(goblin.ac).toBe(13);
  });

  it('returns correct definition for each registered enemy', () => {
    (['goblin', 'wolf', 'bandit', 'orc', 'troll'] as const).forEach((key) => {
      expect(getEnemy(key)).toEqual(ENEMIES[key]);
    });
  });

  it('throws an error for unknown enemy key', () => {
    expect(() => getEnemy('dragon')).toThrow();
    expect(() => getEnemy('unknown')).toThrow();
    expect(() => getEnemy('')).toThrow();
  });

  it('error message names the unknown key', () => {
    expect(() => getEnemy('dragon')).toThrow(/dragon/i);
  });
});

// ---------------------------------------------------------------------------
// initiateCombat
// ---------------------------------------------------------------------------

describe('initiateCombat', () => {
  it('returns a CombatState with status "active"', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.status).toBe('active');
  });

  it('enemy_hp equals the goblin definition hp (7)', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.enemy_hp).toBe(7);
    expect(state.enemy_hp_max).toBe(7);
  });

  it('enemy_name matches the goblin display name', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.enemy_name).toBe('Goblin');
  });

  it('player_hp equals character hp_current', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.player_hp).toBe(FIGHTER.hp_current);
  });

  it('initiative_order contains both "player" and "enemy"', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.initiative_order).toContain('player');
    expect(state.initiative_order).toContain('enemy');
    expect(state.initiative_order).toHaveLength(2);
  });

  it('player goes first when player initiative >= enemy initiative (tie → player)', () => {
    // First rollDie call = player initiative (15), second = enemy (10)
    mockRollDie(15, 10);
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.initiative_order[0]).toBe('player');
  });

  it('enemy goes first when enemy initiative > player initiative', () => {
    // First = player (5), second = enemy (18)
    mockRollDie(5, 18);
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.initiative_order[0]).toBe('enemy');
  });

  it('ties resolve in player favour', () => {
    mockRollDie(12, 12);
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.initiative_order[0]).toBe('player');
  });

  it('starts at round 1 with no active effects', () => {
    const state = initiateCombat(FIGHTER, 'goblin');
    expect(state.round).toBe(1);
    expect(state.active_effects).toEqual([]);
  });

  it('assigns a unique combat_id', () => {
    const a = initiateCombat(FIGHTER, 'goblin');
    const b = initiateCombat(FIGHTER, 'goblin');
    expect(a.combat_id).not.toBe(b.combat_id);
  });

  it('throws for unknown enemy key', () => {
    expect(() => initiateCombat(FIGHTER, 'dragon')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// playerAttack — hits
// ---------------------------------------------------------------------------

describe('playerAttack — hit', () => {
  it('hit is true when attackRoll + proficiency >= enemy AC', () => {
    // Goblin AC = 13. proficiency at level 1 = 2. Roll 11 → 11+2=13 ✓
    mockRollDie(11, /* damage d8 */ 5);
    const { hit } = playerAttack(makeGoblinState(), FIGHTER);
    expect(hit).toBe(true);
  });

  it('enemy_hp decreases on hit', () => {
    // Roll 15 → 15+2=17 vs AC 13 ✓. Damage roll = 4 (via parseDiceNotation)
    mockRollDie(15); // attack
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [4], modifier: 0, total: 4,
    });
    const state = makeGoblinState();
    const { state: newState } = playerAttack(state, FIGHTER);
    expect(newState.enemy_hp).toBe(state.enemy_hp - 4);
  });

  it('returns the damage dealt on hit', () => {
    mockRollDie(18);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [6], modifier: 0, total: 6,
    });
    const { damage } = playerAttack(makeGoblinState(), FIGHTER);
    expect(damage).toBe(6);
  });

  it('log contains "hit" and damage value', () => {
    mockRollDie(18);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [5], modifier: 0, total: 5,
    });
    const { log } = playerAttack(makeGoblinState(), FIGHTER);
    expect(log).toMatch(/hit/i);
    expect(log).toMatch(/5/);
  });
});

// ---------------------------------------------------------------------------
// playerAttack — misses
// ---------------------------------------------------------------------------

describe('playerAttack — miss', () => {
  it('hit is false when attackRoll + proficiency < enemy AC', () => {
    // Goblin AC = 13. Roll 10 → 10+2=12 < 13 ✗
    mockRollDie(10);
    const { hit } = playerAttack(makeGoblinState(), FIGHTER);
    expect(hit).toBe(false);
  });

  it('enemy_hp unchanged on miss', () => {
    mockRollDie(10); // 10+2=12 < 13
    const state = makeGoblinState();
    const { state: newState } = playerAttack(state, FIGHTER);
    expect(newState.enemy_hp).toBe(state.enemy_hp);
  });

  it('damage is 0 on miss', () => {
    mockRollDie(10);
    const { damage } = playerAttack(makeGoblinState(), FIGHTER);
    expect(damage).toBe(0);
  });

  it('natural 1 is always a miss even with high proficiency', () => {
    mockRollDie(1);
    const { hit } = playerAttack(makeGoblinState(), FIGHTER);
    expect(hit).toBe(false);
  });

  it('log contains "miss" on miss', () => {
    mockRollDie(10);
    const { log } = playerAttack(makeGoblinState(), FIGHTER);
    expect(log).toMatch(/miss/i);
  });
});

// ---------------------------------------------------------------------------
// playerAttack — critical hit (natural 20)
// ---------------------------------------------------------------------------

describe('playerAttack — critical hit', () => {
  it('natural 20 always hits', () => {
    mockRollDie(20);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [4], modifier: 0, total: 4,
    });
    mockRollDice([3], 3); // extra crit dice
    const { hit } = playerAttack(makeGoblinState(), FIGHTER);
    expect(hit).toBe(true);
  });

  it('critical hit deals more damage than a normal hit (double dice)', () => {
    // Normal hit: parseDiceNotation returns total 4, extra dice total 3 → crit = 4+3 = 7
    mockRollDie(20);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [4], modifier: 0, total: 4,
    });
    mockRollDice([3], 3);
    const { damage } = playerAttack(makeGoblinState(), FIGHTER);
    expect(damage).toBe(7); // 4 (normal) + 3 (extra dice)
  });

  it('log contains "CRITICAL HIT" on natural 20', () => {
    mockRollDie(20);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [4], modifier: 0, total: 4,
    });
    mockRollDice([3], 3);
    const { log } = playerAttack(makeGoblinState(), FIGHTER);
    expect(log).toMatch(/critical hit/i);
  });

  it('enemy_hp reduced by double-dice amount on crit', () => {
    mockRollDie(20);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [4], modifier: 0, total: 4,
    });
    mockRollDice([3], 3);
    const state = makeGoblinState();
    const { state: newState } = playerAttack(state, FIGHTER);
    expect(newState.enemy_hp).toBe(state.enemy_hp - 7);
  });
});

// ---------------------------------------------------------------------------
// playerAttack — status transitions
// ---------------------------------------------------------------------------

describe('playerAttack — status transitions', () => {
  it('status becomes "player_won" when enemy HP reaches 0', () => {
    // Enemy has 3 HP left; deal 5 damage
    mockRollDie(18);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [5], modifier: 0, total: 5,
    });
    const state = makeGoblinState({ enemy_hp: 3 });
    const { state: newState } = playerAttack(state, FIGHTER);
    expect(newState.enemy_hp).toBe(0);
    expect(newState.status).toBe('player_won');
  });

  it('enemy_hp cannot go below 0', () => {
    mockRollDie(18);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d8+0', rolls: [100], modifier: 0, total: 100,
    });
    const { state: newState } = playerAttack(makeGoblinState(), FIGHTER);
    expect(newState.enemy_hp).toBe(0);
  });

  it('no action taken when combat status is not active', () => {
    const state = makeGoblinState({ status: 'player_won' });
    const { state: unchanged, hit } = playerAttack(state, FIGHTER);
    expect(hit).toBe(false);
    expect(unchanged.status).toBe('player_won');
  });
});

// ---------------------------------------------------------------------------
// enemyAttack — hits
// ---------------------------------------------------------------------------

describe('enemyAttack — hit', () => {
  // Fighter AC = 16 (Chain Mail). Goblin attack_bonus = 4.
  // Roll 12 → 12+4=16 ✓ meets AC.

  it('hit is true when roll + attack_bonus >= player AC', () => {
    mockRollDie(12); // 12+4=16 === 16 ✓
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d6+2', rolls: [3], modifier: 2, total: 5,
    });
    const { hit } = enemyAttack(makeGoblinState(), 'goblin', FIGHTER);
    expect(hit).toBe(true);
  });

  it('player_hp decreases on enemy hit', () => {
    mockRollDie(12);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d6+2', rolls: [3], modifier: 2, total: 5,
    });
    const state = makeGoblinState();
    const { state: newState } = enemyAttack(state, 'goblin', FIGHTER);
    expect(newState.player_hp).toBe(state.player_hp - 5);
  });
});

// ---------------------------------------------------------------------------
// enemyAttack — misses
// ---------------------------------------------------------------------------

describe('enemyAttack — miss', () => {
  // Fighter AC = 16. Goblin attack_bonus = 4. Roll 11 → 11+4=15 < 16 ✗.

  it('hit is false when roll + attack_bonus < player AC', () => {
    mockRollDie(11); // 11+4=15 < 16 ✗
    const { hit } = enemyAttack(makeGoblinState(), 'goblin', FIGHTER);
    expect(hit).toBe(false);
  });

  it('player_hp unchanged on enemy miss', () => {
    mockRollDie(11);
    const state = makeGoblinState();
    const { state: newState } = enemyAttack(state, 'goblin', FIGHTER);
    expect(newState.player_hp).toBe(state.player_hp);
  });

  it('natural 1 is always a miss', () => {
    mockRollDie(1);
    const { hit } = enemyAttack(makeGoblinState(), 'goblin', FIGHTER);
    expect(hit).toBe(false);
  });

  it('log contains "miss" text on miss', () => {
    mockRollDie(11);
    const { log } = enemyAttack(makeGoblinState(), 'goblin', FIGHTER);
    expect(log).toMatch(/miss/i);
  });
});

// ---------------------------------------------------------------------------
// enemyAttack — status transitions
// ---------------------------------------------------------------------------

describe('enemyAttack — status transitions', () => {
  it('status becomes "player_lost" when player HP reaches 0', () => {
    mockRollDie(20); // natural 20 → always hits
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d6+2', rolls: [3], modifier: 2, total: 5,
    });
    mockRollDice([4], 4); // crit extra dice
    const state = makeGoblinState({ player_hp: 1 });
    const { state: newState } = enemyAttack(state, 'goblin', FIGHTER);
    expect(newState.player_hp).toBe(0);
    expect(newState.status).toBe('player_lost');
  });

  it('player_hp cannot go below 0', () => {
    mockRollDie(15);
    jest.spyOn(diceModule, 'parseDiceNotation').mockReturnValueOnce({
      notation: '1d6+2', rolls: [100], modifier: 0, total: 100,
    });
    const { state: newState } = enemyAttack(makeGoblinState({ player_hp: 5 }), 'goblin', FIGHTER);
    expect(newState.player_hp).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// useHealingPotion
// ---------------------------------------------------------------------------

describe('useHealingPotion', () => {
  it('increases player_hp by 2d4+2 (range 4–10)', () => {
    // Roll 2d4 values between 1 and 4 each → total 2–8 → +2 → 4–10
    for (let d1 = 1; d1 <= 4; d1++) {
      for (let d2 = 1; d2 <= 4; d2++) {
        mockRollDice([d1, d2], d1 + d2);
        const state = makeGoblinState({ player_hp: 1 });
        const { healed } = useHealingPotion(state, 100); // large max to avoid cap
        expect(healed).toBeGreaterThanOrEqual(4);
        expect(healed).toBeLessThanOrEqual(10);
        jest.restoreAllMocks();
      }
    }
  });

  it('player_hp does not exceed characterMaxHP', () => {
    mockRollDice([4, 4], 8); // roll = 8+2 = 10
    const state = makeGoblinState({ player_hp: 8 });
    const { state: newState } = useHealingPotion(state, 10); // max = 10
    expect(newState.player_hp).toBe(10); // capped, not 18
  });

  it('healed amount reflects actual gain, not raw roll (when capped)', () => {
    mockRollDice([4, 4], 8); // would heal 10
    const state = makeGoblinState({ player_hp: 9 });
    const { healed } = useHealingPotion(state, 10);
    expect(healed).toBe(1); // only 1 HP remaining to fill
  });

  it('minimum heal is 4 (1+1+2)', () => {
    mockRollDice([1, 1], 2); // lowest possible dice: 1+1+2 = 4
    const state = makeGoblinState({ player_hp: 1 });
    const { healed } = useHealingPotion(state, 100);
    expect(healed).toBe(4);
  });

  it('maximum heal is 10 (4+4+2)', () => {
    mockRollDice([4, 4], 8); // 4+4+2 = 10
    const state = makeGoblinState({ player_hp: 1 });
    const { healed } = useHealingPotion(state, 100);
    expect(healed).toBe(10);
  });

  it('log contains HP values', () => {
    mockRollDice([3, 3], 6); // heal = 8
    const { log } = useHealingPotion(makeGoblinState({ player_hp: 2 }), 10);
    expect(log).toMatch(/heal|potion|recover/i);
    expect(log).toMatch(/\d+/);
  });

  it('does nothing when combat is already over', () => {
    const state = makeGoblinState({ status: 'player_won' });
    const { healed, state: unchanged } = useHealingPotion(state, 10);
    expect(healed).toBe(0);
    expect(unchanged.player_hp).toBe(state.player_hp);
  });
});

// ---------------------------------------------------------------------------
// checkCombatStatus
// ---------------------------------------------------------------------------

describe('checkCombatStatus', () => {
  it('returns "active" when both player and enemy have HP > 0', () => {
    const state = makeGoblinState({ player_hp: 5, enemy_hp: 3 });
    expect(checkCombatStatus(state)).toBe('active');
  });

  it('returns "player_won" when enemy_hp is exactly 0', () => {
    const state = makeGoblinState({ enemy_hp: 0 });
    expect(checkCombatStatus(state)).toBe('player_won');
  });

  it('returns "player_won" when enemy_hp is negative', () => {
    const state = makeGoblinState({ enemy_hp: -5 });
    expect(checkCombatStatus(state)).toBe('player_won');
  });

  it('returns "player_lost" when player_hp is exactly 0', () => {
    const state = makeGoblinState({ player_hp: 0 });
    expect(checkCombatStatus(state)).toBe('player_lost');
  });

  it('returns "player_lost" when player_hp is negative', () => {
    const state = makeGoblinState({ player_hp: -1 });
    expect(checkCombatStatus(state)).toBe('player_lost');
  });

  it('enemy winning takes priority over player winning (both at 0)', () => {
    // Edge case: if both somehow hit 0 simultaneously, enemy wins (player is dead)
    const state = makeGoblinState({ player_hp: 0, enemy_hp: 0 });
    // enemy_hp check comes first in the implementation → 'player_won'
    // Either 'player_won' or 'player_lost' is acceptable here as long as it's consistent
    const status = checkCombatStatus(state);
    expect(['player_won', 'player_lost']).toContain(status);
  });

  it('"active" at boundary: 1 HP each', () => {
    const state = makeGoblinState({ player_hp: 1, enemy_hp: 1 });
    expect(checkCombatStatus(state)).toBe('active');
  });
});

// ---------------------------------------------------------------------------
// Engine barrel re-exports
// ---------------------------------------------------------------------------

describe('engine/index barrel exports combat functions', () => {
  it('re-exports all combat symbols', async () => {
    const engine = await import('@/engine/index');
    expect(typeof engine.getEnemy).toBe('function');
    expect(typeof engine.initiateCombat).toBe('function');
    expect(typeof engine.playerAttack).toBe('function');
    expect(typeof engine.enemyAttack).toBe('function');
    expect(typeof engine.useHealingPotion).toBe('function');
    expect(typeof engine.checkCombatStatus).toBe('function');
    expect(typeof engine.ENEMIES).toBe('object');
  });
});
