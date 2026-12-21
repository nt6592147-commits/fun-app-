-- =============================================================================
-- HushDrop Circles & AI Game Master Schema (Migration 0008)
-- =============================================================================
-- Adds multiplayer HushDrop Circles rooms, member presence, synchronized
-- Truth or Dare rounds, AI-generated & fallback challenges, answers,
-- special AI events, reactions, invitations, game history, and AI usage logs.
--
-- Security & Design Notes:
-- - Self-contained: uses built-in gen_random_uuid() (no pgcrypto extension).
-- - Idempotent: safe to re-run in the Supabase SQL Editor.
-- - Sensitive columns (password_hash, guest_token_hash) are never granted to
--   anon/authenticated roles. All room mutations go through trusted server
--   API routes using service_role.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. circles (Rooms)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL UNIQUE CHECK (char_length(room_code) BETWEEN 4 AND 12),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 220),
  theme text NOT NULL DEFAULT 'electric' CHECK (theme IN ('electric', 'neon_pink', 'midnight', 'sunset', 'emerald')),
  avatar_emoji text NOT NULL DEFAULT '🔥' CHECK (char_length(avatar_emoji) BETWEEN 1 AND 12),
  host_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  host_member_id uuid,
  is_public boolean NOT NULL DEFAULT false,
  has_password boolean NOT NULL DEFAULT false,
  password_hash text,
  min_players integer NOT NULL DEFAULT 2 CHECK (min_players BETWEEN 2 AND 20),
  max_players integer NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 20 AND max_players >= min_players),
  allow_late_join boolean NOT NULL DEFAULT true,
  allow_spectators boolean NOT NULL DEFAULT false,
  require_approval boolean NOT NULL DEFAULT false,
  max_rounds integer NOT NULL DEFAULT 10 CHECK (max_rounds BETWEEN 1 AND 50),
  turn_duration_sec integer NOT NULL DEFAULT 60 CHECK (turn_duration_sec BETWEEN 15 AND 300),
  intensity text NOT NULL DEFAULT 'spicy' CHECK (intensity IN ('mild', 'spicy', 'extreme')),
  game_mode text NOT NULL DEFAULT 'truth_or_dare' CHECK (game_mode IN ('truth_only', 'dare_only', 'truth_or_dare', 'ai_surprise')),
  ai_enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'paused', 'ended')),
  current_round integer NOT NULL DEFAULT 0 CHECK (current_round >= 0),
  bottle_angle numeric NOT NULL DEFAULT 0,
  spin_nonce text NOT NULL DEFAULT '',
  selected_member_id uuid,
  active_event text CHECK (active_event IS NULL OR active_event IN ('double_trouble', 'everybody_plays', 'hot_seat', 'friendship_test', 'random_chaos', 'secret_reveal')),
  saved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE INDEX IF NOT EXISTS circles_public_active_idx
  ON public.circles (is_public, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS circles_host_idx
  ON public.circles (host_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_circles_updated_at ON public.circles;
CREATE TRIGGER trg_circles_updated_at
  BEFORE UPDATE ON public.circles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. circle_members (Registered users & safe session-bound guests)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  is_guest boolean NOT NULL DEFAULT false,
  guest_token_hash text,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 32),
  avatar_emoji text NOT NULL DEFAULT '😎' CHECK (char_length(avatar_emoji) BETWEEN 1 AND 12),
  avatar_url text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('host', 'player', 'spectator')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'left', 'removed')),
  seat_index integer NOT NULL DEFAULT 0 CHECK (seat_index >= 0),
  turns_taken integer NOT NULL DEFAULT 0 CHECK (turns_taken >= 0),
  challenges_completed integer NOT NULL DEFAULT 0 CHECK (challenges_completed >= 0),
  skips_used integer NOT NULL DEFAULT 0 CHECK (skips_used >= 0),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS circle_members_circle_status_idx
  ON public.circle_members (circle_id, status, seat_index ASC);
CREATE INDEX IF NOT EXISTS circle_members_user_idx
  ON public.circle_members (user_id, joined_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS circle_members_unique_active_user_idx
  ON public.circle_members (circle_id, user_id)
  WHERE user_id IS NOT NULL AND status IN ('pending', 'active');

DROP TRIGGER IF EXISTS trg_circle_members_updated_at ON public.circle_members;
CREATE TRIGGER trg_circle_members_updated_at
  BEFORE UPDATE ON public.circle_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. circle_challenges (AI-generated & curated safe fallback prompts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  round_number integer NOT NULL CHECK (round_number >= 1),
  challenge_type text NOT NULL CHECK (challenge_type IN ('truth', 'dare', 'group_challenge', 'hot_seat', 'random_chaos')),
  category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 40),
  intensity text NOT NULL CHECK (intensity IN ('mild', 'spicy', 'extreme')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  challenge_text text NOT NULL CHECK (char_length(challenge_text) BETWEEN 5 AND 420),
  estimated_duration text NOT NULL DEFAULT '30 sec' CHECK (char_length(estimated_duration) <= 40),
  target_type text NOT NULL DEFAULT 'single' CHECK (target_type IN ('single', 'pair', 'everyone')),
  requires_answer boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'fallback', 'host_custom')),
  custom_prompt text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS circle_challenges_circle_round_idx
  ON public.circle_challenges (circle_id, round_number DESC);

-- -----------------------------------------------------------------------------
-- 4. circle_rounds
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  round_number integer NOT NULL CHECK (round_number >= 1),
  selected_member_id uuid REFERENCES public.circle_members (id) ON DELETE SET NULL,
  secondary_member_id uuid REFERENCES public.circle_members (id) ON DELETE SET NULL,
  bottle_angle numeric NOT NULL DEFAULT 0,
  spin_nonce text NOT NULL DEFAULT '',
  choice text CHECK (choice IS NULL OR choice IN ('truth', 'dare', 'ai_surprise', 'group')),
  event_type text CHECK (event_type IS NULL OR event_type IN ('double_trouble', 'everybody_plays', 'hot_seat', 'friendship_test', 'random_chaos', 'secret_reveal')),
  challenge_id uuid REFERENCES public.circle_challenges (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'spinning' CHECK (status IN ('spinning', 'awaiting_choice', 'active_challenge', 'completed', 'skipped')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (circle_id, round_number)
);

CREATE INDEX IF NOT EXISTS circle_rounds_circle_idx
  ON public.circle_rounds (circle_id, round_number DESC);

-- -----------------------------------------------------------------------------
-- 5. circle_answers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  round_id uuid NOT NULL REFERENCES public.circle_rounds (id) ON DELETE CASCADE,
  member_id uuid REFERENCES public.circle_members (id) ON DELETE SET NULL,
  answer_text text NOT NULL CHECK (char_length(answer_text) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS circle_answers_round_idx
  ON public.circle_answers (round_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 6. circle_events (Activity feed & special events)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  event_kind text NOT NULL CHECK (char_length(event_kind) BETWEEN 2 AND 48),
  actor_name text NOT NULL DEFAULT 'HushDrop' CHECK (char_length(actor_name) <= 40),
  summary text NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 240),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS circle_events_circle_idx
  ON public.circle_events (circle_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. circle_reactions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  round_id uuid REFERENCES public.circle_rounds (id) ON DELETE CASCADE,
  member_id uuid REFERENCES public.circle_members (id) ON DELETE SET NULL,
  emoji text NOT NULL CHECK (emoji IN ('🔥', '😂', '😱', '👏', '💀', '❤️', '👀')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS circle_reactions_circle_idx
  ON public.circle_reactions (circle_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. circle_invitations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  inviter_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  invitee_username text NOT NULL CHECK (char_length(invitee_username) BETWEEN 3 AND 24),
  invitee_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 9. circle_history (Completed session summaries)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.circle_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.circles (id) ON DELETE CASCADE,
  circle_name text NOT NULL,
  rounds_played integer NOT NULL DEFAULT 0,
  total_players integer NOT NULL DEFAULT 0,
  challenges_completed integer NOT NULL DEFAULT 0,
  skips_used integer NOT NULL DEFAULT 0,
  events_triggered integer NOT NULL DEFAULT 0,
  summary_note text NOT NULL DEFAULT '',
  ended_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 10. ai_fallback_challenges (Admin-manageable safe backup prompts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_fallback_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_type text NOT NULL CHECK (challenge_type IN ('truth', 'dare', 'group_challenge', 'hot_seat', 'random_chaos')),
  category text NOT NULL,
  intensity text NOT NULL CHECK (intensity IN ('mild', 'spicy', 'extreme')),
  title text NOT NULL,
  challenge_text text NOT NULL,
  estimated_duration text NOT NULL DEFAULT '30 sec',
  target_type text NOT NULL DEFAULT 'single' CHECK (target_type IN ('single', 'pair', 'everyone')),
  requires_answer boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 11. ai_usage_logs (No private user messages stored — stats only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature text NOT NULL CHECK (feature IN ('circle_challenge', 'circle_event', 'reply_suggestion')),
  circle_id uuid REFERENCES public.circles (id) ON DELETE SET NULL,
  model text NOT NULL DEFAULT 'gemini-helium',
  source text NOT NULL CHECK (source IN ('ai', 'fallback', 'blocked')),
  latency_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_logs_created_idx
  ON public.ai_usage_logs (created_at DESC);

-- -----------------------------------------------------------------------------
-- 12. Security: RLS & least-privilege grants
-- -----------------------------------------------------------------------------
ALTER TABLE public.circles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_fallback_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.circles, public.circle_members, public.circle_challenges,
  public.circle_rounds, public.circle_answers, public.circle_events,
  public.circle_reactions, public.circle_invitations, public.circle_history,
  public.ai_fallback_challenges, public.ai_usage_logs
FROM PUBLIC, anon, authenticated;

-- Service role owns all authoritative mutations & reads via Express API
GRANT ALL ON public.circles, public.circle_members, public.circle_challenges,
  public.circle_rounds, public.circle_answers, public.circle_events,
  public.circle_reactions, public.circle_invitations, public.circle_history,
  public.ai_fallback_challenges, public.ai_usage_logs
TO service_role;

-- Authenticated/anon receive only safe non-secret realtime updates where needed
-- (No password_hash, no guest_token_hash columns exposed)
GRANT SELECT (id, room_code, name, description, theme, avatar_emoji, is_public, has_password,
  min_players, max_players, allow_late_join, allow_spectators, require_approval,
  max_rounds, turn_duration_sec, intensity, game_mode, ai_enabled, status,
  current_round, bottle_angle, spin_nonce, selected_member_id, active_event, updated_at)
ON public.circles TO anon, authenticated;

GRANT SELECT (id, circle_id, display_name, avatar_emoji, avatar_url, role, status, seat_index,
  turns_taken, challenges_completed, skips_used, last_seen_at)
ON public.circle_members TO anon, authenticated;

GRANT SELECT ON public.circle_rounds, public.circle_challenges, public.circle_answers,
  public.circle_events, public.circle_reactions
TO anon, authenticated;

DROP POLICY IF EXISTS circles_public_read ON public.circles;
CREATE POLICY circles_public_read ON public.circles FOR SELECT USING (is_public = true);

DROP POLICY IF EXISTS circle_members_read ON public.circle_members;
CREATE POLICY circle_members_read ON public.circle_members FOR SELECT
  USING (status IN ('active', 'pending') AND EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

DROP POLICY IF EXISTS circle_rounds_read ON public.circle_rounds;
CREATE POLICY circle_rounds_read ON public.circle_rounds FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

DROP POLICY IF EXISTS circle_challenges_read ON public.circle_challenges;
CREATE POLICY circle_challenges_read ON public.circle_challenges FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

DROP POLICY IF EXISTS circle_answers_read ON public.circle_answers;
CREATE POLICY circle_answers_read ON public.circle_answers FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

DROP POLICY IF EXISTS circle_events_read ON public.circle_events;
CREATE POLICY circle_events_read ON public.circle_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

DROP POLICY IF EXISTS circle_reactions_read ON public.circle_reactions;
CREATE POLICY circle_reactions_read ON public.circle_reactions FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.circles c WHERE c.id = circle_id AND c.is_public = true));

-- Seed safe fallback challenges (idempotent)
INSERT INTO public.ai_fallback_challenges (challenge_type, category, intensity, title, challenge_text, estimated_duration, target_type, requires_answer)
SELECT * FROM (VALUES
  ('truth', 'Funny', 'mild', 'Unpopular Snack Take', 'What food combination do you genuinely love that everyone else finds weird?', '30 sec', 'single', true),
  ('truth', 'Friendship', 'mild', 'First Impression', 'What was your very first honest impression of the person sitting across from you in the circle?', '45 sec', 'single', true),
  ('truth', 'Relationships', 'spicy', 'Biggest Green Flag', 'What small everyday habit instantly makes someone more attractive to you?', '45 sec', 'single', true),
  ('truth', 'Deep & Emotional', 'mild', 'Core Memory', 'What is a tiny memory from the past year that still makes you smile randomly?', '60 sec', 'single', true),
  ('dare', 'Funny', 'mild', 'Dramatic Reading', 'Read your last non-private reminder or grocery item like it is the climax of an action movie.', '30 sec', 'single', false),
  ('dare', 'Social Media', 'mild', 'Emoji Story', 'Drop five emojis in chat that summarize your entire week — everyone else tries to guess the plot.', '45 sec', 'single', true),
  ('group_challenge', 'Group Challenges', 'mild', 'Two-Word Vibe', 'Everyone in the circle describes tonight''s mood using strictly two words at the same time.', '45 sec', 'everyone', true)
) AS v(challenge_type, category, intensity, title, challenge_text, estimated_duration, target_type, requires_answer)
WHERE NOT EXISTS (SELECT 1 FROM public.ai_fallback_challenges LIMIT 1);

-- Realtime publication (safe idempotent registration)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['circles', 'circle_members', 'circle_rounds', 'circle_challenges', 'circle_answers', 'circle_events', 'circle_reactions']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
EXCEPTION WHEN undefined_object THEN
  -- supabase_realtime publication may not exist in standalone Postgres
  NULL;
END $$;
