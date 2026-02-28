export interface InventoryItem {
  name: string;
  type: 'weapon' | 'armor' | 'consumable' | 'quest';
  damage?: string;
  effect?: string;
}

export interface Character {
  id: string;
  class: 'fighter' | 'wizard' | 'rogue' | 'cleric';
  level: number;
  xp: number;
  hp_current: number;
  hp_max: number;
  spell_slots_current: Record<string, number>;
  spell_slots_max: Record<string, number>;
  inventory: InventoryItem[];
  active_quest: string | null;
  created_at: string;
}

export interface TownState {
  player_id: string;
  infestation_level: number;
  ignored_hooks: number;
  days_passed: number;
  npc_relationships: Record<string, number>;
}

export interface CombatState {
  combat_id: string;
  player_hp: number;
  enemy_hp: number;
  enemy_hp_max: number;
  enemy_name: string;
  initiative_order: ('player' | 'enemy')[];
  round: number;
  active_effects: string[];
  status: 'active' | 'player_won' | 'player_lost';
}

export interface GameMessage {
  id: string;
  role: 'dm' | 'system' | 'player';
  content: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}
