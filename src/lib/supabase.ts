import { createClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Database type definitions (mirrors the SQL schema exactly)
// ---------------------------------------------------------------------------

export interface Database {
  public: {
    Tables: {
      characters: {
        Row: {
          id: string;
          class: 'fighter' | 'wizard' | 'rogue' | 'cleric';
          level: number;
          xp: number;
          hp_current: number;
          hp_max: number;
          spell_slots_current: Record<string, number>;
          spell_slots_max: Record<string, number>;
          inventory: Array<{
            name: string;
            type: 'weapon' | 'armor' | 'consumable' | 'quest';
            damage?: string;
            effect?: string;
          }>;
          active_quest: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['characters']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['characters']['Insert']>;
      };
      town_state: {
        Row: {
          id: string;
          player_id: string;
          infestation_level: number;
          ignored_hooks: number;
          days_passed: number;
          npc_relationships: Record<string, number>;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['town_state']['Row'], 'id' | 'updated_at'> & {
          id?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['town_state']['Insert']>;
      };
      messages: {
        Row: {
          id: string;
          player_id: string;
          role: 'dm' | 'system' | 'player';
          content: string;
          timestamp: string;
          metadata: Record<string, unknown>;
        };
        Insert: Omit<Database['public']['Tables']['messages']['Row'], 'id' | 'timestamp'> & {
          id?: string;
          timestamp?: string;
        };
        Update: Partial<Database['public']['Tables']['messages']['Insert']>;
      };
    };
  };
}

// ---------------------------------------------------------------------------
// Client initialisation
// ---------------------------------------------------------------------------

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. ' +
      'Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local'
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
