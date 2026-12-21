-- =============================================================================
-- HushDrop Social Entertainment & Games Platform Schema (Migration 0007)
-- =============================================================================
-- Adds: Guess Who?, Hot Seat, This or That, Complete the Sentence,
-- Who Knows Me Better? (Personality Quizzes), Rate Me, Daily Drop,
-- Streaks & Achievements, and Game Moderation Reports.
--
-- Security & Privacy Principles:
-- - Anonymous submissions MUST go through trusted server-side routes using
--   service_role (never direct anon table inserts).
-- - Zero IP addresses, user agents, or private sender metadata stored on
--   anonymous answers, votes, completions, quiz attempts, or ratings.
-- - Quiz correct answers (quiz_options.is_correct) are strictly hidden from
--   public/anon reads; scoring happens server-side.
-- - Strict owner-only RLS policies on user-owned records and admin checks
--   on Daily Drop scheduling and moderation reports.
-- =============================================================================

-- Uses built-in PostgreSQL gen_random_uuid() so it runs cleanly without
-- depending on extensions schema search_path in Supabase SQL Editor.

-- -----------------------------------------------------------------------------
-- 1. Daily Drop: daily_challenges & challenge_questions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_date date NOT NULL UNIQUE,
  day_of_week text NOT NULL CHECK (day_of_week IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')),
  game_type text NOT NULL CHECK (game_type IN ('confession', 'truth_or_dare', 'quiz', 'rate_me', 'hot_seat', 'this_or_that', 'complete_sentence')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL CHECK (char_length(description) BETWEEN 3 AND 300),
  prompt_text text NOT NULL CHECK (char_length(prompt_text) BETWEEN 3 AND 240),
  accent_color text NOT NULL DEFAULT 'violet' CHECK (accent_color IN ('violet', 'rose', 'amber', 'emerald', 'indigo', 'fuchsia')),
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  is_active boolean NOT NULL DEFAULT true,
  participation_count integer NOT NULL DEFAULT 0 CHECK (participation_count >= 0),
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daily_challenges_date_idx ON public.daily_challenges (challenge_date DESC);
CREATE INDEX IF NOT EXISTS daily_challenges_active_idx ON public.daily_challenges (is_active, challenge_date DESC);

CREATE TABLE IF NOT EXISTS public.challenge_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.daily_challenges (id) ON DELETE CASCADE,
  question_text text NOT NULL CHECK (char_length(question_text) BETWEEN 3 AND 240),
  category text NOT NULL DEFAULT 'general' CHECK (char_length(category) BETWEEN 2 AND 40),
  option_a text CHECK (option_a IS NULL OR char_length(option_a) <= 80),
  option_b text CHECK (option_b IS NULL OR char_length(option_b) <= 80),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS challenge_questions_challenge_idx ON public.challenge_questions (challenge_id, sort_order ASC);

-- Tracks authenticated user participation in a Daily Drop (no anonymous spam)
CREATE TABLE IF NOT EXISTS public.daily_challenge_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.daily_challenges (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  response_text text CHECK (response_text IS NULL OR char_length(response_text) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_challenge_entries_unique UNIQUE (challenge_id, user_id)
);

CREATE INDEX IF NOT EXISTS daily_challenge_entries_user_idx ON public.daily_challenge_entries (user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Guess Who? (Message Guesses & Voluntary Reveal Tokens)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.message_guesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages (id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  guess_category text NOT NULL CHECK (guess_category IN (
    'school', 'work', 'close_friend', 'secret_crush', 'old_friend', 'neighbourhood'
  )),
  suspect_note text NOT NULL DEFAULT '' CHECK (char_length(suspect_note) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS message_guesses_message_idx ON public.message_guesses (message_id, created_at DESC);
CREATE INDEX IF NOT EXISTS message_guesses_owner_idx ON public.message_guesses (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.message_reveals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE REFERENCES public.messages (id) ON DELETE CASCADE,
  reveal_token_hash text NOT NULL UNIQUE,
  revealed_name text CHECK (revealed_name IS NULL OR char_length(revealed_name) <= 60),
  revealed_hint text CHECK (revealed_hint IS NULL OR char_length(revealed_hint) <= 140),
  revealed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. The Hot Seat
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hot_seat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  category text NOT NULL DEFAULT 'spicy' CHECK (category IN ('relationships', 'confessions', 'deep', 'funny', 'spicy', 'daily')),
  question_text text NOT NULL CHECK (char_length(question_text) BETWEEN 5 AND 240),
  is_public boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  is_daily boolean NOT NULL DEFAULT false,
  answer_count integer NOT NULL DEFAULT 0 CHECK (answer_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hot_seat_sessions_owner_idx ON public.hot_seat_sessions (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS hot_seat_sessions_public_idx ON public.hot_seat_sessions (is_public, is_active, answer_count DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS hot_seat_sessions_share_idx ON public.hot_seat_sessions (share_code);

CREATE TABLE IF NOT EXISTS public.hot_seat_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.hot_seat_sessions (id) ON DELETE CASCADE,
  answer_text text NOT NULL CHECK (char_length(answer_text) BETWEEN 1 AND 500),
  is_reported boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hot_seat_answers_session_idx ON public.hot_seat_answers (session_id, status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. This or That Polls
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.this_or_that_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  question text NOT NULL CHECK (char_length(question) BETWEEN 3 AND 160),
  category text NOT NULL DEFAULT 'life' CHECK (category IN ('love', 'life', 'money', 'friendship', 'fun', 'chaos')),
  is_public boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  total_votes integer NOT NULL DEFAULT 0 CHECK (total_votes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS this_or_that_polls_owner_idx ON public.this_or_that_polls (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS this_or_that_polls_trending_idx ON public.this_or_that_polls (is_public, is_active, total_votes DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.this_or_that_polls (id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  emoji text NOT NULL DEFAULT '' CHECK (char_length(emoji) <= 8),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1),
  vote_count integer NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS poll_options_poll_idx ON public.poll_options (poll_id, sort_order ASC);

-- voter_hash is a salted server-side hash preventing repeat votes without storing IP/PII
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.this_or_that_polls (id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.poll_options (id) ON DELETE CASCADE,
  voter_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT poll_votes_unique_voter UNIQUE (poll_id, voter_hash)
);

CREATE INDEX IF NOT EXISTS poll_votes_poll_idx ON public.poll_votes (poll_id);

-- -----------------------------------------------------------------------------
-- 5. Complete the Sentence
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sentence_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  prompt_text text NOT NULL CHECK (char_length(prompt_text) BETWEEN 5 AND 180),
  category text NOT NULL DEFAULT 'friends' CHECK (category IN ('friends', 'honesty', 'funny', 'future', 'relationships')),
  is_public boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  response_count integer NOT NULL DEFAULT 0 CHECK (response_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sentence_prompts_owner_idx ON public.sentence_prompts (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sentence_prompts_public_idx ON public.sentence_prompts (is_public, is_active, response_count DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sentence_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id uuid NOT NULL REFERENCES public.sentence_prompts (id) ON DELETE CASCADE,
  completion_text text NOT NULL CHECK (char_length(completion_text) BETWEEN 1 AND 300),
  is_reported boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sentence_responses_prompt_idx ON public.sentence_responses (prompt_id, status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Who Knows Me Better? (Personality Quizzes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.personality_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 240),
  show_participant_names boolean NOT NULL DEFAULT true,
  is_public boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS personality_quizzes_owner_idx ON public.personality_quizzes (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS personality_quizzes_public_idx ON public.personality_quizzes (is_public, is_active, attempt_count DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.personality_quizzes (id) ON DELETE CASCADE,
  question_text text NOT NULL CHECK (char_length(question_text) BETWEEN 3 AND 200),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_questions_quiz_idx ON public.quiz_questions (quiz_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.quiz_questions (id) ON DELETE CASCADE,
  option_text text NOT NULL CHECK (char_length(option_text) BETWEEN 1 AND 120),
  is_correct boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_options_question_idx ON public.quiz_options (question_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.personality_quizzes (id) ON DELETE CASCADE,
  participant_name text NOT NULL DEFAULT 'Anonymous Friend' CHECK (char_length(participant_name) BETWEEN 1 AND 40),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  total_questions integer NOT NULL CHECK (total_questions > 0),
  percentage integer NOT NULL DEFAULT 0 CHECK (percentage BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_attempts_quiz_idx ON public.quiz_attempts (quiz_id, score DESC, created_at ASC);

CREATE TABLE IF NOT EXISTS public.quiz_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts (id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.quiz_questions (id) ON DELETE CASCADE,
  selected_option_id uuid NOT NULL REFERENCES public.quiz_options (id) ON DELETE CASCADE,
  is_correct boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_answers_attempt_idx ON public.quiz_answers (attempt_id);

-- -----------------------------------------------------------------------------
-- 7. Rate Me (Positive Personality Ratings, 1-10)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rating_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  share_code text NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  categories jsonb NOT NULL DEFAULT '["Sense of humour","Intelligence","Friendliness","Dressing","Confidence","Communication","Relationship compatibility"]'::jsonb,
  is_public boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  response_count integer NOT NULL DEFAULT 0 CHECK (response_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rating_sessions_owner_idx ON public.rating_sessions (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS rating_sessions_public_idx ON public.rating_sessions (is_public, is_active, response_count DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.rating_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.rating_sessions (id) ON DELETE CASCADE,
  scores jsonb NOT NULL,
  average_score numeric(4,2) NOT NULL CHECK (average_score >= 1 AND average_score <= 10),
  compliment_note text NOT NULL DEFAULT '' CHECK (char_length(compliment_note) <= 240),
  voter_hash text NOT NULL,
  is_reported boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rating_responses_unique_voter UNIQUE (session_id, voter_hash)
);

CREATE INDEX IF NOT EXISTS rating_responses_session_idx ON public.rating_responses (session_id, status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. Streaks & Achievements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_streaks (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  current_streak integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak integer NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_active_date date,
  total_challenges_completed integer NOT NULL DEFAULT 0 CHECK (total_challenges_completed >= 0),
  hot_seat_count integer NOT NULL DEFAULT 0 CHECK (hot_seat_count >= 0),
  quizzes_created integer NOT NULL DEFAULT 0 CHECK (quizzes_created >= 0),
  polls_created integer NOT NULL DEFAULT 0 CHECK (polls_created >= 0),
  sentences_created integer NOT NULL DEFAULT 0 CHECK (sentences_created >= 0),
  ratings_created integer NOT NULL DEFAULT 0 CHECK (ratings_created >= 0),
  guesses_made integer NOT NULL DEFAULT 0 CHECK (guesses_made >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  badge_key text NOT NULL CHECK (char_length(badge_key) BETWEEN 2 AND 48),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  description text NOT NULL CHECK (char_length(description) BETWEEN 2 AND 200),
  unlocked_theme text CHECK (unlocked_theme IS NULL OR char_length(unlocked_theme) <= 32),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_achievements_unique UNIQUE (user_id, badge_key)
);

CREATE INDEX IF NOT EXISTS user_achievements_user_idx ON public.user_achievements (user_id, unlocked_at DESC);

-- -----------------------------------------------------------------------------
-- 9. Game Moderation Reports
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.game_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN (
    'hot_seat_session', 'hot_seat_answer', 'poll', 'sentence_prompt',
    'sentence_response', 'quiz', 'rating_session', 'rating_response', 'daily_challenge'
  )),
  content_id uuid NOT NULL,
  reporter_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (reason IN ('harassment', 'hate_speech', 'spam', 'threats', 'impersonation', 'inappropriate', 'other')),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS game_reports_status_idx ON public.game_reports (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. updated_at triggers (self-contained, matches 0001_initial_schema.sql)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'daily_challenges', 'message_guesses', 'hot_seat_sessions',
    'this_or_that_polls', 'sentence_prompts', 'personality_quizzes',
    'rating_sessions', 'user_streaks', 'game_reports'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 11. Extend notification_preferences with game & daily drop toggles
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notification_preferences'
  ) THEN
    ALTER TABLE public.notification_preferences
      ADD COLUMN IF NOT EXISTS notify_game_activity boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS notify_daily_drop boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS notify_achievement boolean NOT NULL DEFAULT true;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 12. Row Level Security & Least-Privilege Grants
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'daily_challenges', 'challenge_questions', 'daily_challenge_entries',
    'message_guesses', 'message_reveals',
    'hot_seat_sessions', 'hot_seat_answers',
    'this_or_that_polls', 'poll_options', 'poll_votes',
    'sentence_prompts', 'sentence_responses',
    'personality_quizzes', 'quiz_questions', 'quiz_options', 'quiz_attempts', 'quiz_answers',
    'rating_sessions', 'rating_responses',
    'user_streaks', 'user_achievements', 'game_reports'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon;', tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role;', tbl);
  END LOOP;
END $$;

-- Authenticated users can read public challenges & their own records via RLS
GRANT SELECT ON public.daily_challenges, public.challenge_questions TO anon, authenticated;
GRANT SELECT, INSERT ON public.daily_challenge_entries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_guesses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hot_seat_sessions TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.hot_seat_answers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.this_or_that_polls, public.poll_options TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sentence_prompts TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.sentence_responses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.personality_quizzes, public.quiz_questions, public.quiz_options TO authenticated;
GRANT SELECT ON public.quiz_attempts, public.quiz_answers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rating_sessions TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.rating_responses TO authenticated;
GRANT SELECT ON public.user_streaks, public.user_achievements TO authenticated;
GRANT INSERT ON public.game_reports TO authenticated;

-- Public read policies for active daily challenges
DROP POLICY IF EXISTS daily_challenges_public_read ON public.daily_challenges;
CREATE POLICY daily_challenges_public_read ON public.daily_challenges FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS challenge_questions_public_read ON public.challenge_questions;
CREATE POLICY challenge_questions_public_read ON public.challenge_questions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.daily_challenges c WHERE c.id = challenge_id AND c.is_active = true)
);

-- Owner-only policies
DROP POLICY IF EXISTS daily_entries_owner_all ON public.daily_challenge_entries;
CREATE POLICY daily_entries_owner_all ON public.daily_challenge_entries FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS message_guesses_owner_all ON public.message_guesses;
CREATE POLICY message_guesses_owner_all ON public.message_guesses FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS hot_seat_sessions_owner_all ON public.hot_seat_sessions;
CREATE POLICY hot_seat_sessions_owner_all ON public.hot_seat_sessions FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS hot_seat_answers_owner_manage ON public.hot_seat_answers;
CREATE POLICY hot_seat_answers_owner_manage ON public.hot_seat_answers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.hot_seat_sessions s WHERE s.id = session_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.hot_seat_sessions s WHERE s.id = session_id AND s.owner_id = auth.uid()));

DROP POLICY IF EXISTS polls_owner_all ON public.this_or_that_polls;
CREATE POLICY polls_owner_all ON public.this_or_that_polls FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS poll_options_owner_all ON public.poll_options;
CREATE POLICY poll_options_owner_all ON public.poll_options FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.this_or_that_polls p WHERE p.id = poll_id AND p.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.this_or_that_polls p WHERE p.id = poll_id AND p.owner_id = auth.uid()));

DROP POLICY IF EXISTS sentence_prompts_owner_all ON public.sentence_prompts;
CREATE POLICY sentence_prompts_owner_all ON public.sentence_prompts FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS sentence_responses_owner_manage ON public.sentence_responses;
CREATE POLICY sentence_responses_owner_manage ON public.sentence_responses FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sentence_prompts p WHERE p.id = prompt_id AND p.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.sentence_prompts p WHERE p.id = prompt_id AND p.owner_id = auth.uid()));

DROP POLICY IF EXISTS quizzes_owner_all ON public.personality_quizzes;
CREATE POLICY quizzes_owner_all ON public.personality_quizzes FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS quiz_questions_owner_all ON public.quiz_questions;
CREATE POLICY quiz_questions_owner_all ON public.quiz_questions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.personality_quizzes q WHERE q.id = quiz_id AND q.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.personality_quizzes q WHERE q.id = quiz_id AND q.owner_id = auth.uid()));

DROP POLICY IF EXISTS quiz_options_owner_all ON public.quiz_options;
CREATE POLICY quiz_options_owner_all ON public.quiz_options FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.personality_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND q.owner_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.quiz_questions qq
    JOIN public.personality_quizzes q ON q.id = qq.quiz_id
    WHERE qq.id = question_id AND q.owner_id = auth.uid()
  ));

DROP POLICY IF EXISTS quiz_attempts_owner_read ON public.quiz_attempts;
CREATE POLICY quiz_attempts_owner_read ON public.quiz_attempts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.personality_quizzes q WHERE q.id = quiz_id AND q.owner_id = auth.uid()));

DROP POLICY IF EXISTS quiz_answers_owner_read ON public.quiz_answers;
CREATE POLICY quiz_answers_owner_read ON public.quiz_answers FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.quiz_attempts a
    JOIN public.personality_quizzes q ON q.id = a.quiz_id
    WHERE a.id = attempt_id AND q.owner_id = auth.uid()
  ));

DROP POLICY IF EXISTS rating_sessions_owner_all ON public.rating_sessions;
CREATE POLICY rating_sessions_owner_all ON public.rating_sessions FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS rating_responses_owner_manage ON public.rating_responses;
CREATE POLICY rating_responses_owner_manage ON public.rating_responses FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rating_sessions s WHERE s.id = session_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.rating_sessions s WHERE s.id = session_id AND s.owner_id = auth.uid()));

DROP POLICY IF EXISTS user_streaks_owner_read ON public.user_streaks;
CREATE POLICY user_streaks_owner_read ON public.user_streaks FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS user_achievements_owner_read ON public.user_achievements;
CREATE POLICY user_achievements_owner_read ON public.user_achievements FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS game_reports_insert_auth ON public.game_reports;
CREATE POLICY game_reports_insert_auth ON public.game_reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 13. Seed a 7-day rotation of Daily Drops starting today (idempotent)
-- -----------------------------------------------------------------------------
INSERT INTO public.daily_challenges (challenge_date, day_of_week, game_type, title, description, prompt_text, accent_color)
VALUES
  (CURRENT_DATE, lower(trim(to_char(CURRENT_DATE, 'FMday'))), 'hot_seat',
   'Hot Seat Takeover',
   'Step into the spotlight and answer one spicy anonymous question honestly.',
   'What is one thing people completely misunderstand about you?', 'rose'),
  (CURRENT_DATE + 1, lower(trim(to_char(CURRENT_DATE + 1, 'FMday'))), 'confession',
   'Confession Monday',
   'Drop an honest anonymous confession you have been holding onto all week.',
   'What is something you have never told anyone in your circle?', 'violet'),
  (CURRENT_DATE + 2, lower(trim(to_char(CURRENT_DATE + 2, 'FMday'))), 'truth_or_dare',
   'Truth or Dare',
   'Pick a bold truth or dare prompt and share your link for friends to join.',
   'If you had to text your last crush one sentence right now, what would it say?', 'amber'),
  (CURRENT_DATE + 3, lower(trim(to_char(CURRENT_DATE + 3, 'FMday'))), 'quiz',
   'Who Knows Me Better?',
   'Build a quick 5-question quiz and see who in your group truly pays attention.',
   'Challenge your friends to beat the top score on your quiz!', 'indigo'),
  (CURRENT_DATE + 4, lower(trim(to_char(CURRENT_DATE + 4, 'FMday'))), 'rate_me',
   'Rate My Personality',
   'Invite honest 1-10 ratings across humor, confidence, style, and vibes.',
   'Which positive trait stands out most when people first meet you?', 'emerald'),
  (CURRENT_DATE + 5, lower(trim(to_char(CURRENT_DATE + 5, 'FMday'))), 'this_or_that',
   'This or That Showdown',
   'Vote on today''s hottest debate and create your own poll to settle it.',
   'Loyalty or Honesty — you only get to pick one.', 'fuchsia'),
  (CURRENT_DATE + 6, lower(trim(to_char(CURRENT_DATE + 6, 'FMday'))), 'complete_sentence',
   'Complete the Sentence',
   'Share an incomplete sentence about yourself and let friends fill in the blank.',
   'One thing I wish everyone knew about me is...', 'violet')
ON CONFLICT (challenge_date) DO NOTHING;

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
