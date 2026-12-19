-- =============================================================================
-- Hushdrop — Initial Supabase PostgreSQL Migration
-- Tables: profiles, messages, notifications, reports, blocked_users, reactions
-- Supporting: shared_responses, private.auth_mappings, private.rate_limits
-- Includes: constraints, indexes, triggers, RLS policies, Storage, Realtime
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema (NOT exposed by PostgREST) for internal auth mapping & rate limits
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  display_name text NOT NULL,
  avatar_url text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  theme text NOT NULL DEFAULT 'violet',
  prompt_text text NOT NULL DEFAULT 'Send an anonymous message.',
  accepting_messages boolean NOT NULL DEFAULT true,
  role text NOT NULL DEFAULT 'user',
  is_suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  CONSTRAINT profiles_display_name_len CHECK (char_length(display_name) BETWEEN 1 AND 50),
  CONSTRAINT profiles_bio_len CHECK (char_length(bio) <= 200),
  CONSTRAINT profiles_avatar_url_len CHECK (char_length(avatar_url) <= 600),
  CONSTRAINT profiles_prompt_len CHECK (char_length(prompt_text) BETWEEN 1 AND 140),
  CONSTRAINT profiles_theme_check CHECK (theme IN ('violet', 'midnight', 'lavender', 'sunset', 'obsidian')),
  CONSTRAINT profiles_role_check CHECK (role IN ('user', 'admin'))
);

-- Strict case-insensitive uniqueness on usernames
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username));

CREATE INDEX IF NOT EXISTS profiles_suspended_idx
  ON public.profiles (is_suspended)
  WHERE is_suspended = false;

-- Safe public view (zero role, zero internal auth identifiers).
-- Deliberately uses default view-owner execution (security_invoker = false) so
-- anon/authenticated can read ONLY these 11 safe columns without direct SELECT
-- access to public.profiles. security_barrier prevents predicate pushdown leaks.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true) AS
SELECT
  id AS owner_id,
  username,
  display_name,
  avatar_url,
  bio,
  theme,
  prompt_text,
  accepting_messages,
  is_suspended,
  created_at,
  updated_at
FROM public.profiles;

REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. PRIVATE AUTH MAPPINGS (username <-> internal Supabase Auth account)
--    Never exposed directly to browser clients.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.auth_mappings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  internal_email text NOT NULL,
  recovery_code_hash text,
  backup_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_mappings_username_format CHECK (username ~ '^[a-z0-9_]{3,24}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS auth_mappings_username_lower_uidx
  ON private.auth_mappings (lower(username));

CREATE UNIQUE INDEX IF NOT EXISTS auth_mappings_internal_email_uidx
  ON private.auth_mappings (lower(internal_email));

CREATE INDEX IF NOT EXISTS auth_mappings_backup_email_idx
  ON private.auth_mappings (lower(backup_email))
  WHERE backup_email IS NOT NULL AND backup_email <> '';

-- Defense-in-depth: enable RLS with zero client policies on private tables
ALTER TABLE private.auth_mappings ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. PRIVATE RATE LIMITS (used by Edge Functions / service role only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.rate_limits (
  bucket_key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 1,
  window_started_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.rate_limits ENABLE ROW LEVEL SECURITY;

-- Atomic rate limit helper callable only by service_role
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key text,
  p_max_hits integer,
  p_window_seconds integer
)
RETURNS TABLE (allowed boolean, retry_after_sec integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_hits integer;
  v_started timestamptz;
  v_window interval := make_interval(secs => GREATEST(1, p_window_seconds));
BEGIN
  INSERT INTO private.rate_limits (bucket_key, hits, window_started_at)
  VALUES (p_bucket_key, 1, v_now)
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    hits = CASE
      WHEN private.rate_limits.window_started_at + v_window <= v_now THEN 1
      ELSE private.rate_limits.hits + 1
    END,
    window_started_at = CASE
      WHEN private.rate_limits.window_started_at + v_window <= v_now THEN v_now
      ELSE private.rate_limits.window_started_at
    END
  RETURNING private.rate_limits.hits, private.rate_limits.window_started_at
  INTO v_hits, v_started;

  IF v_hits > p_max_hits THEN
    RETURN QUERY SELECT
      false,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_started + v_window) - v_now)))::integer);
  ELSE
    RETURN QUERY SELECT true, 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;

-- -----------------------------------------------------------------------------
-- 4. MESSAGES (anonymous messages — no sender identity stored)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_username text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  prompt_text text NOT NULL DEFAULT 'Send an anonymous message.',
  status text NOT NULL DEFAULT 'active',
  is_read boolean NOT NULL DEFAULT false,
  is_favorite boolean NOT NULL DEFAULT false,
  is_reported boolean NOT NULL DEFAULT false,
  response_text text,
  response_theme text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_content_len CHECK (char_length(content) BETWEEN 1 AND 500),
  CONSTRAINT messages_category_check CHECK (category IN ('question', 'compliment', 'confession', 'general')),
  CONSTRAINT messages_status_check CHECK (status IN ('active', 'flagged', 'removed')),
  CONSTRAINT messages_response_len CHECK (response_text IS NULL OR char_length(response_text) <= 500),
  CONSTRAINT messages_response_theme_check CHECK (
    response_theme IS NULL OR response_theme IN ('violet', 'midnight', 'lavender', 'sunset', 'obsidian')
  )
);

CREATE INDEX IF NOT EXISTS messages_recipient_created_idx
  ON public.messages (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS messages_recipient_unread_idx
  ON public.messages (recipient_id, is_read)
  WHERE is_read = false;

CREATE INDEX IF NOT EXISTS messages_status_idx
  ON public.messages (status);

-- -----------------------------------------------------------------------------
-- 5. SHARED RESPONSES (public Q&A cards safe to show publicly)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shared_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_username text NOT NULL,
  display_name text NOT NULL,
  question_text text NOT NULL,
  response_text text NOT NULL,
  theme text NOT NULL DEFAULT 'violet',
  card_image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shared_responses_question_len CHECK (char_length(question_text) BETWEEN 1 AND 500),
  CONSTRAINT shared_responses_response_len CHECK (char_length(response_text) BETWEEN 1 AND 500),
  CONSTRAINT shared_responses_theme_check CHECK (theme IN ('violet', 'midnight', 'lavender', 'sunset', 'obsidian'))
);

CREATE INDEX IF NOT EXISTS shared_responses_username_idx
  ON public.shared_responses (lower(recipient_username), created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. NOTIFICATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'account',
  title text NOT NULL DEFAULT 'Update',
  message text NOT NULL,
  link_path text NOT NULL DEFAULT '/dashboard',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_type_check CHECK (type IN ('new_message', 'reaction', 'account', 'moderation')),
  CONSTRAINT notifications_title_len CHECK (char_length(title) BETWEEN 1 AND 100),
  CONSTRAINT notifications_message_len CHECK (char_length(message) BETWEEN 1 AND 300),
  CONSTRAINT notifications_link_len CHECK (char_length(link_path) <= 160)
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. REPORTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_username text NOT NULL DEFAULT '',
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_reason_check CHECK (reason IN ('harassment', 'hate_speech', 'spam', 'threats', 'impersonation', 'other')),
  CONSTRAINT reports_status_check CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  CONSTRAINT reports_details_len CHECK (char_length(details) <= 400)
);

CREATE INDEX IF NOT EXISTS reports_status_created_idx
  ON public.reports (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. BLOCKED_USERS (supports blocking specific user IDs and/or keywords)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_tag text,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blocked_users_target_check CHECK (
    blocked_user_id IS NOT NULL OR (blocked_tag IS NOT NULL AND char_length(blocked_tag) BETWEEN 2 AND 80)
  ),
  CONSTRAINT blocked_users_not_self CHECK (blocked_user_id IS NULL OR blocked_user_id <> user_id),
  CONSTRAINT blocked_users_reason_len CHECK (char_length(reason) <= 160)
);

CREATE UNIQUE INDEX IF NOT EXISTS blocked_users_pair_uidx
  ON public.blocked_users (user_id, blocked_user_id)
  WHERE blocked_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS blocked_users_tag_uidx
  ON public.blocked_users (user_id, lower(blocked_tag))
  WHERE blocked_tag IS NOT NULL;

CREATE INDEX IF NOT EXISTS blocked_users_user_idx
  ON public.blocked_users (user_id);

-- -----------------------------------------------------------------------------
-- 9. REACTIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reaction_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reactions_type_check CHECK (reaction_type IN ('heart', 'fire', 'laugh', 'spark'))
);

CREATE INDEX IF NOT EXISTS reactions_message_idx
  ON public.reactions (message_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. HELPER FUNCTIONS & TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_suspended = false
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_messages_updated_at ON public.messages;
CREATE TRIGGER trg_messages_updated_at
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reports_updated_at ON public.reports;
CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Guard: regular users can NEVER elevate role or unsuspend themselves
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.role := OLD.role;
    NEW.is_suspended := OLD.is_suspended;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_admin_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_admin_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_fields();

-- Trigger: auto-create notification on new anonymous message
CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link_path)
  VALUES (
    NEW.recipient_id,
    'new_message',
    'New anonymous message',
    CASE
      WHEN char_length(NEW.content) > 100 THEN left(NEW.content, 100) || '...'
      ELSE NEW.content
    END,
    '/messages/' || NEW.id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_new_message ON public.messages;
CREATE TRIGGER trg_notify_on_new_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_message();

-- Trigger: auto-notify recipient when a message status changes (moderation)
CREATE OR REPLACE FUNCTION public.notify_on_message_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_path)
    VALUES (
      NEW.recipient_id,
      'moderation',
      'Message status updated',
      'A message in your inbox was marked as ' || NEW.status || '.',
      '/messages/' || NEW.id::text
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_message_status_change ON public.messages;
CREATE TRIGGER trg_notify_on_message_status_change
  AFTER UPDATE OF status ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message_status_change();

-- Guard: keep username consistent between profiles and private.auth_mappings
CREATE OR REPLACE FUNCTION public.sync_profile_username_to_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public
AS $$
BEGIN
  IF NEW.username IS DISTINCT FROM OLD.username THEN
    UPDATE private.auth_mappings
    SET username = lower(NEW.username), updated_at = now()
    WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_username ON public.profiles;
CREATE TRIGGER trg_sync_profile_username
  AFTER UPDATE OF username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_username_to_mapping();

-- -----------------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reactions ENABLE ROW LEVEL SECURITY;

-- Explicit table-level privilege hardening (least privilege)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT ON public.public_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_responses TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blocked_users TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reactions TO service_role;

REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.messages FROM anon;
REVOKE ALL ON public.notifications FROM anon;
REVOKE ALL ON public.reports FROM anon;
REVOKE ALL ON public.blocked_users FROM anon;
REVOKE ALL ON public.reactions FROM anon;
GRANT SELECT ON public.public_profiles TO anon;
GRANT SELECT ON public.shared_responses TO anon;

REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON public.profiles TO authenticated;
REVOKE ALL ON public.messages FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON public.messages TO authenticated;
REVOKE ALL ON public.shared_responses FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_responses TO authenticated;
REVOKE ALL ON public.notifications FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
REVOKE ALL ON public.reports FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO authenticated;
REVOKE ALL ON public.blocked_users FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blocked_users TO authenticated;
REVOKE ALL ON public.reactions FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.reactions TO authenticated;

-- PROFILES policies
-- NOTE: Direct public SELECT on public.profiles is intentionally DISABLED so
-- sensitive columns (such as role) can never be queried directly. Public reads
-- must go exclusively through the safe public.public_profiles view.
DROP POLICY IF EXISTS profiles_select_public_active ON public.profiles;

DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- Direct client INSERT disabled (accounts are created via trusted Edge Function / server)
DROP POLICY IF EXISTS profiles_admin_delete ON public.profiles;
CREATE POLICY profiles_admin_delete
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- MESSAGES policies
-- NOTE: No anon SELECT or INSERT policy! All anonymous message submissions
-- must go through the protected Edge Function / server-side endpoint using service_role.
DROP POLICY IF EXISTS messages_select_recipient_or_admin ON public.messages;
CREATE POLICY messages_select_recipient_or_admin
  ON public.messages FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS messages_update_recipient_or_admin ON public.messages;
CREATE POLICY messages_update_recipient_or_admin
  ON public.messages FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin())
  WITH CHECK (recipient_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS messages_delete_recipient_or_admin ON public.messages;
CREATE POLICY messages_delete_recipient_or_admin
  ON public.messages FOR DELETE
  TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin());

-- SHARED_RESPONSES policies
DROP POLICY IF EXISTS shared_responses_public_select ON public.shared_responses;
CREATE POLICY shared_responses_public_select
  ON public.shared_responses FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS shared_responses_owner_insert ON public.shared_responses;
CREATE POLICY shared_responses_owner_insert
  ON public.shared_responses FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS shared_responses_owner_update ON public.shared_responses;
CREATE POLICY shared_responses_owner_update
  ON public.shared_responses FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS shared_responses_owner_delete ON public.shared_responses;
CREATE POLICY shared_responses_owner_delete
  ON public.shared_responses FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

-- NOTIFICATIONS policies
DROP POLICY IF EXISTS notifications_select_own_or_admin ON public.notifications;
CREATE POLICY notifications_select_own_or_admin
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own
  ON public.notifications FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS notifications_insert_own ON public.notifications;
CREATE POLICY notifications_insert_own
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- REPORTS policies
DROP POLICY IF EXISTS reports_insert_owner ON public.reports;
CREATE POLICY reports_insert_owner
  ON public.reports FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND m.recipient_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS reports_select_own_or_admin ON public.reports;
CREATE POLICY reports_select_own_or_admin
  ON public.reports FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS reports_admin_update ON public.reports;
CREATE POLICY reports_admin_update
  ON public.reports FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS reports_admin_delete ON public.reports;
CREATE POLICY reports_admin_delete
  ON public.reports FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- BLOCKED_USERS policies
DROP POLICY IF EXISTS blocked_users_owner_all ON public.blocked_users;
CREATE POLICY blocked_users_owner_all
  ON public.blocked_users FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- REACTIONS policies
DROP POLICY IF EXISTS reactions_select_owner_or_public_shared ON public.reactions;
CREATE POLICY reactions_select_owner_or_public_shared
  ON public.reactions FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND m.recipient_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS reactions_insert_authenticated ON public.reactions;
CREATE POLICY reactions_insert_authenticated
  ON public.reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      EXISTS (
        SELECT 1 FROM public.messages m
        WHERE m.id = message_id AND m.recipient_id = auth.uid()
      )
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS reactions_delete_own ON public.reactions;
CREATE POLICY reactions_delete_own
  ON public.reactions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- -----------------------------------------------------------------------------
-- 12. REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 13. STORAGE BUCKETS & POLICIES
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp']),
  ('response-cards', 'response-cards', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
CREATE POLICY avatars_public_read
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_owner_upload ON storage.objects;
CREATE POLICY avatars_owner_upload
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_owner_update ON storage.objects;
CREATE POLICY avatars_owner_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_owner_delete ON storage.objects;
CREATE POLICY avatars_owner_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS response_cards_public_read ON storage.objects;
CREATE POLICY response_cards_public_read
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'response-cards');

DROP POLICY IF EXISTS response_cards_owner_upload ON storage.objects;
CREATE POLICY response_cards_owner_upload
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'response-cards'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS response_cards_owner_delete ON storage.objects;
CREATE POLICY response_cards_owner_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'response-cards'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
