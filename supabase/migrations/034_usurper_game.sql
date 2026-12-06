-- ============================================
-- Migration: 034_usurper_game.sql
-- Date: 2026-12-06
-- Feature: a second game, Usurper
--
-- A room is now for one of two games. Rooms, players, seats and video are
-- shared; each game keeps its own state:
--   1. rooms.game_type: 'avalon' or 'usurper'. Every room so far is an Avalon
--      room. No default, so every insert states its game.
--   2. rooms.role_config is Avalon's setup. An Avalon room has one and a
--      Usurper room has none (a check holds both to it). Usurper has no setup
--      to choose: its roles follow from the number of players.
--   3. usurper_games: one row per game. The whole game (roles, deck, hands,
--      ballots, the log) is the JSON in `state`, which only the server reads
--      and writes; `version` goes up by one with every move, and a move is
--      written only onto the version it was computed from, so two moves at
--      once can't overwrite each other. winner, win_reason and ended_at repeat
--      the outcome for queries.
--   4. Closing a room ends its live Usurper game as abandoned, as it does an
--      Avalon game (migration 028).
--   5. usurper_games.next_room_id: the room opened for the next game (play
--      again). Cleared when that room closes before its game starts, as for
--      Avalon (migration 032).
-- The table is server-only like every other (migration 033): row-level
-- security on, no policy, no privilege for anon or authenticated.
-- ============================================

BEGIN;

-- --------------------------------------------
-- 1 + 2. A room's game.
-- --------------------------------------------
ALTER TABLE rooms
  ADD COLUMN game_type text NOT NULL DEFAULT 'avalon'
  CHECK (game_type IN ('avalon', 'usurper'));
ALTER TABLE rooms ALTER COLUMN game_type DROP DEFAULT;

ALTER TABLE rooms ALTER COLUMN role_config DROP NOT NULL;
ALTER TABLE rooms
  ADD CONSTRAINT rooms_role_config_is_avalons
  CHECK ((game_type = 'avalon') = (role_config IS NOT NULL));

COMMENT ON COLUMN rooms.game_type IS 'The game this room is for: avalon or usurper.';

-- --------------------------------------------
-- 3. Usurper games.
-- --------------------------------------------
CREATE TABLE usurper_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
  player_count int NOT NULL CHECK (player_count BETWEEN 5 AND 10),
  -- Everyone dealt into the game, clockwise. Never changes.
  seating_order uuid[] NOT NULL,
  state jsonb NOT NULL,
  version int NOT NULL DEFAULT 0,
  winner text CHECK (winner IN ('loyalists', 'traitors')),
  win_reason text,
  next_room_id uuid REFERENCES rooms(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE INDEX idx_usurper_games_next_room_id
  ON usurper_games(next_room_id) WHERE next_room_id IS NOT NULL;

ALTER TABLE usurper_games ENABLE ROW LEVEL SECURITY;
GRANT ALL ON usurper_games TO service_role;

COMMENT ON TABLE usurper_games IS 'One game of Usurper. Server-only: state holds every secret of the game.';
COMMENT ON COLUMN usurper_games.state IS 'The whole game as the app''s UsurperState (src/lib/usurper/types.ts).';
COMMENT ON COLUMN usurper_games.version IS 'Goes up by one with every move. A move is written only onto the version it was computed from.';
COMMENT ON COLUMN usurper_games.win_reason IS 'loyal_edicts, usurper_executed, traitor_edicts, usurper_crowned, or abandoned (the room closed mid-game; no winner).';
COMMENT ON COLUMN usurper_games.next_room_id IS 'The room opened for the next game by one of this game''s players (play again). Cleared when that room closes before its game starts.';

CREATE TRIGGER usurper_games_updated_at
  BEFORE UPDATE ON usurper_games
  FOR EACH ROW
  EXECUTE FUNCTION update_games_updated_at();

-- --------------------------------------------
-- 4. Closing a room ends its live game.
-- SECURITY DEFINER so it works whoever closes the room.
-- --------------------------------------------
CREATE FUNCTION end_usurper_games_in_closed_room()
RETURNS trigger AS $$
BEGIN
  UPDATE usurper_games
  SET ended_at = NOW(), win_reason = 'abandoned'
  WHERE room_id = NEW.id
    AND ended_at IS NULL;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER rooms_end_usurper_games_on_close
  AFTER UPDATE OF status ON rooms
  FOR EACH ROW
  WHEN (NEW.status = 'closed' AND OLD.status <> 'closed')
  EXECUTE FUNCTION end_usurper_games_in_closed_room();

-- --------------------------------------------
-- 5. A next room that closes before its game starts is no longer the next room.
-- --------------------------------------------
CREATE FUNCTION release_usurper_next_room_link()
RETURNS trigger AS $$
BEGIN
  UPDATE usurper_games
  SET next_room_id = NULL
  WHERE next_room_id = NEW.id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER rooms_release_usurper_next_room_link
  AFTER UPDATE OF status ON rooms
  FOR EACH ROW
  WHEN (NEW.status = 'closed' AND OLD.status IN ('waiting', 'roles_distributed'))
  EXECUTE FUNCTION release_usurper_next_room_link();

-- The trigger functions are called by triggers only.
REVOKE EXECUTE ON FUNCTION end_usurper_games_in_closed_room() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION release_usurper_next_room_link() FROM PUBLIC, anon, authenticated;

COMMIT;
