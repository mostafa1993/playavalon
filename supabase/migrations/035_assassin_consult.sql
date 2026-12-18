-- ============================================
-- Migration: 035_assassin_consult.sql
-- Date: 2026-12-18
-- Feature: the Assassin consults the evil team once before striking
--
-- When good wins three quests the Assassin alone decides who Merlin is. Before
-- striking, the Assassin may consult the other evil players once, one way or
-- the other (src/lib/domain/assassin-consult.ts):
--   - a poll: every other evil player answers "who is Merlin?" within 30
--     seconds; the Assassin sees the answers once all are in or the time is up;
--   - a talk: within 50 seconds the Assassin picks one evil teammate, whose
--     microphone opens, and the two talk until the 50 seconds end.
-- This replaces the evil team's 2-minute discussion, which lived only in the
-- browsers and the voice room.
--
--   1. games.assassin_consult_mode / assassin_consult_started_at: the way
--      chosen and when. Chosen once: the app writes them with an update that
--      succeeds only while the mode is NULL.
--   2. games.assassin_consult_partner_id / assassin_consult_partner_at: the
--      teammate picked for the talk and when. Picked once, the same way.
--   3. assassin_poll_votes: one answer per evil teammate per game (the primary
--      key refuses a second).
-- The table is server-only like every other (migration 033): row-level
-- security on, no policy, no privilege for anon or authenticated.
-- ============================================

BEGIN;

ALTER TABLE games
  ADD COLUMN assassin_consult_mode text CHECK (assassin_consult_mode IN ('poll', 'talk')),
  ADD COLUMN assassin_consult_started_at timestamptz,
  ADD COLUMN assassin_consult_partner_id uuid REFERENCES players(id) ON DELETE SET NULL,
  ADD COLUMN assassin_consult_partner_at timestamptz;

COMMENT ON COLUMN games.assassin_consult_mode IS 'How the Assassin consulted the evil team before striking: poll or talk. NULL: not (yet) consulted. Set once.';
COMMENT ON COLUMN games.assassin_consult_started_at IS 'When the Assassin chose assassin_consult_mode: the poll''s 30 seconds and the talk''s 50 seconds run from here.';
COMMENT ON COLUMN games.assassin_consult_partner_id IS 'The evil teammate the Assassin picked to talk with (assassin_consult_mode = talk). Set once.';
COMMENT ON COLUMN games.assassin_consult_partner_at IS 'When the teammate was picked.';

CREATE TABLE assassin_poll_votes (
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  voter_id    uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  suspect_id  uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, voter_id)
);

COMMENT ON TABLE assassin_poll_votes IS 'The evil teammates'' answers to the Assassin''s poll: who each thinks Merlin is. One per teammate per game.';

ALTER TABLE assassin_poll_votes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.assassin_poll_votes FROM anon, authenticated;
GRANT ALL ON public.assassin_poll_votes TO service_role;

COMMIT;
