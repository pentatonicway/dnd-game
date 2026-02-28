import type { Character, TownState, CombatState, GameMessage, InventoryItem } from '@/types/index';

describe('Build pipeline smoke test', () => {
  it('imports types from @/types/index without error', () => {
    expect(true).toBe(true);
  });

  it('can create a valid Character object conforming to the interface', () => {
    const item: InventoryItem = {
      name: 'Longsword',
      type: 'weapon',
      damage: '1d8',
    };

    const character: Character = {
      id: 'char-001',
      class: 'fighter',
      level: 1,
      xp: 0,
      hp_current: 10,
      hp_max: 10,
      spell_slots_current: {},
      spell_slots_max: {},
      inventory: [item],
      active_quest: null,
      created_at: new Date().toISOString(),
    };

    expect(character.class).toBe('fighter');
    expect(character.inventory).toHaveLength(1);
  });

  it('can create a valid CombatState object', () => {
    const combat: CombatState = {
      combat_id: 'combat-001',
      player_hp: 10,
      enemy_hp: 8,
      enemy_hp_max: 8,
      enemy_name: 'Goblin',
      initiative_order: ['player', 'enemy'],
      round: 1,
      active_effects: [],
      status: 'active',
    };

    expect(combat.status).toBe('active');
  });

  it('can create a valid TownState object', () => {
    const town: TownState = {
      player_id: 'player-001',
      infestation_level: 1,
      ignored_hooks: 0,
      days_passed: 0,
      npc_relationships: { innkeeper: 0 },
    };

    expect(town.infestation_level).toBeGreaterThanOrEqual(1);
    expect(town.infestation_level).toBeLessThanOrEqual(5);
  });

  it('can create a valid GameMessage object', () => {
    const message: GameMessage = {
      id: 'msg-001',
      role: 'dm',
      content: 'You enter the tavern...',
      timestamp: new Date().toISOString(),
    };

    expect(message.role).toBe('dm');
  });
});
