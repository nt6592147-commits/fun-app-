-- =============================================================================
-- Hushdrop Migration 0009: User Feedback & Admin-Controlled Feature Releases
-- Safe, idempotent, non-destructive migration.
-- =============================================================================

-- 1. Extend admin_audit_logs target_type safely to support feedback & feature flags
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_audit_logs_target_type_check'
  ) THEN
    ALTER TABLE public.admin_audit_logs DROP CONSTRAINT admin_audit_logs_target_type_check;
  END IF;
  ALTER TABLE public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_target_type_check
    CHECK (target_type IN ('user', 'message', 'report', 'system', 'feedback', 'feature'));
END $$;

-- 2. User Feedback table (primary durable record — independent of email delivery)
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  username text,
  display_name text,
  user_email text,
  category text NOT NULL,
  message text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new',
  admin_note text NOT NULL DEFAULT '',
  email_sent boolean NOT NULL DEFAULT false,
  email_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedback_category_check CHECK (
    category IN ('general', 'like', 'dislike', 'feature_request', 'improvement', 'bug_report')
  ),
  CONSTRAINT feedback_status_check CHECK (status IN ('new', 'reviewed', 'resolved')),
  CONSTRAINT feedback_message_len CHECK (char_length(message) BETWEEN 10 AND 2000),
  CONSTRAINT feedback_details_len CHECK (char_length(details) <= 2000),
  CONSTRAINT feedback_admin_note_len CHECK (char_length(admin_note) <= 1000)
);

CREATE INDEX IF NOT EXISTS feedback_user_created_idx
  ON public.feedback (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS feedback_status_created_idx
  ON public.feedback (status, created_at DESC);

CREATE INDEX IF NOT EXISTS feedback_category_created_idx
  ON public.feedback (category, created_at DESC);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.feedback FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.feedback TO authenticated;
GRANT SELECT, UPDATE ON public.feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback TO service_role;

-- Authenticated users can submit feedback ONLY as themselves with initial status 'new'
DROP POLICY IF EXISTS feedback_user_insert ON public.feedback;
CREATE POLICY feedback_user_insert
  ON public.feedback FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'new');

-- Authenticated users can view ONLY their own feedback; admins can view all
DROP POLICY IF EXISTS feedback_user_select_own ON public.feedback;
CREATE POLICY feedback_user_select_own
  ON public.feedback FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- Only admins can update feedback status or notes
DROP POLICY IF EXISTS feedback_admin_update ON public.feedback;
CREATE POLICY feedback_admin_update
  ON public.feedback FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Admin-controlled Feature Flags table (no automatic timer releases)
CREATE TABLE IF NOT EXISTS public.feature_flags (
  id text PRIMARY KEY,
  title text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  release_window text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.feature_flags FROM PUBLIC;
GRANT SELECT ON public.feature_flags TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.feature_flags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feature_flags TO service_role;

DROP POLICY IF EXISTS feature_flags_public_read ON public.feature_flags;
CREATE POLICY feature_flags_public_read
  ON public.feature_flags FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS feature_flags_admin_write ON public.feature_flags;
CREATE POLICY feature_flags_admin_write
  ON public.feature_flags FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Seed preserved games as disabled (released manually by admin, ~every 5 months)
INSERT INTO public.feature_flags (id, title, enabled, release_window)
VALUES
  ('hot_seat', 'Hot Seat', false, 'Release Wave 1 (Target: +5 months)'),
  ('this_or_that', 'This or That', false, 'Release Wave 2 (Target: +10 months)'),
  ('quiz', 'Who Knows Me Better?', false, 'Release Wave 3 (Target: +15 months)'),
  ('complete_sentence', 'Complete the Sentence', false, 'Release Wave 4 (Target: +20 months)'),
  ('rate_me', 'Rate Me', false, 'Release Wave 5 (Target: +25 months)'),
  ('guess_who', 'Guess Who?', false, 'Release Wave 6 (Target: +30 months)'),
  ('daily_drop', 'Daily Drop', false, 'Release Wave 7 (Target: +35 months)'),
  ('discover', 'Discover', false, 'Release Wave 8 (Target: +40 months)')
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
