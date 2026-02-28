-- =============================================================================
-- Migration: 001_initial_schema
-- Description: Core tables for the AI Solo D&D game
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Characters
-- ---------------------------------------------------------------------------
CREATE TABLE characters (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  class                TEXT        NOT NULL CHECK (class IN ('fighter','wizard','rogue','cleric')),
  level                INTEGER     NOT NULL DEFAULT 1,
  xp                   INTEGER     NOT NULL DEFAULT 0,
  hp_current           INTEGER     NOT NULL,
  hp_max               INTEGER     NOT NULL,
  spell_slots_current  JSONB       NOT NULL DEFAULT '{}',
  spell_slots_max      JSONB       NOT NULL DEFAULT '{}',
  inventory            JSONB       NOT NULL DEFAULT '[]',
  active_quest         TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- Town state  (one row per player / character)
-- ---------------------------------------------------------------------------
CREATE TABLE town_state (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id            UUID        REFERENCES characters(id) ON DELETE CASCADE,
  infestation_level    INTEGER     NOT NULL DEFAULT 1
                                   CHECK (infestation_level BETWEEN 1 AND 5),
  ignored_hooks        INTEGER     NOT NULL DEFAULT 0,
  days_passed          INTEGER     NOT NULL DEFAULT 0,
  npc_relationships    JSONB       NOT NULL DEFAULT '{}',
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_town_state_player_id ON town_state(player_id);

-- Auto-update updated_at on every write
CREATE OR REPLACE FUNCTION update_town_state_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_town_state_updated_at
BEFORE UPDATE ON town_state
FOR EACH ROW EXECUTE FUNCTION update_town_state_updated_at();

-- ---------------------------------------------------------------------------
-- Messages  (full conversation history)
-- ---------------------------------------------------------------------------
CREATE TABLE messages (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id   UUID        REFERENCES characters(id) ON DELETE CASCADE,
  role        TEXT        NOT NULL CHECK (role IN ('dm','system','player')),
  content     TEXT        NOT NULL,
  timestamp   TIMESTAMPTZ DEFAULT NOW(),
  metadata    JSONB       DEFAULT '{}'
);

CREATE INDEX idx_messages_player_id ON messages(player_id);
-- Useful for time-range queries and ordering
CREATE INDEX idx_messages_player_timestamp ON messages(player_id, timestamp DESC);
