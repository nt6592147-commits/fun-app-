-- =============================================================================
-- HushDrop Migration 0010: Email-First Auth, Verification, Password Reset,
-- Email Preferences & Truth-or-Dare Invitations
-- Safe, idempotent, non-destructive migration (preserves all existing accounts,
-- anonymous messages, Circles, and data).
-- =============================================================================

-- 1. Extend private.auth_mappings with real user email & hashed one-time tokens
ALTER TABLE private.auth_mappings
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_token_hash text,
  ADD COLUMN IF NOT EXISTS verification_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS reset_token_hash text,
  ADD COLUMN IF NOT EXISTS reset_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS auth_mappings_email_unique_idx
  ON private.auth_mappings (lower(email))
  WHERE email IS NOT NULL AND trim(email) <> '';

-- 2. Service-role-only RPCs for email verification, email login, and password reset
CREATE OR REPLACE FUNCTION public.get_auth_mapping_by_email(
  p_email text
)
RETURNS TABLE (
  user_id uuid,
  username text,
  internal_email text,
  email text,
  email_verified_at timestamptz,
  recovery_code_hash text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.user_id,
    m.username,
    m.internal_email,
    COALESCE(m.email, ''),
    m.email_verified_at,
    m.recovery_code_hash
  FROM private.auth_mappings m
  WHERE m.email IS NOT NULL
    AND lower(m.email) = lower(trim(p_email))
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_auth_mapping_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_mapping_by_email(text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_user_email_and_verification(
  p_user_id uuid,
  p_email text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_reset_verified boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  UPDATE private.auth_mappings
  SET
    email = NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
    backup_email = NULLIF(lower(trim(COALESCE(p_email, ''))), ''),
    email_verified_at = CASE WHEN p_reset_verified THEN NULL ELSE email_verified_at END,
    verification_token_hash = p_token_hash,
    verification_expires_at = p_expires_at,
    updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_email_and_verification(uuid, text, text, timestamptz, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_email_and_verification(uuid, text, text, timestamptz, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.verify_email_by_token_hash(
  p_token_hash text
)
RETURNS TABLE (
  user_id uuid,
  username text,
  email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT m.user_id INTO v_user_id
  FROM private.auth_mappings m
  WHERE m.verification_token_hash = p_token_hash
    AND m.verification_expires_at IS NOT NULL
    AND m.verification_expires_at > now()
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE private.auth_mappings
  SET
    email_verified_at = now(),
    verification_token_hash = NULL,
    verification_expires_at = NULL,
    updated_at = now()
  WHERE private.auth_mappings.user_id = v_user_id;

  RETURN QUERY
  SELECT
    m.user_id,
    m.username,
    COALESCE(m.email, '')
  FROM private.auth_mappings m
  WHERE m.user_id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_email_by_token_hash(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_email_by_token_hash(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_user_email_status(
  p_user_id uuid
)
RETURNS TABLE (
  email text,
  email_verified_at timestamptz,
  has_recovery_code boolean,
  backup_email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(m.email, ''),
    m.email_verified_at,
    (m.recovery_code_hash IS NOT NULL AND m.recovery_code_hash <> ''),
    COALESCE(m.backup_email, '')
  FROM private.auth_mappings m
  WHERE m.user_id = p_user_id
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_user_email_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_email_status(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.set_password_reset_token(
  p_user_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  UPDATE private.auth_mappings
  SET
    reset_token_hash = p_token_hash,
    reset_expires_at = p_expires_at,
    updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_password_reset_token(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_password_reset_token(uuid, text, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_password_reset_token(
  p_token_hash text
)
RETURNS TABLE (
  user_id uuid,
  username text,
  email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT m.user_id INTO v_user_id
  FROM private.auth_mappings m
  WHERE m.reset_token_hash = p_token_hash
    AND m.reset_expires_at IS NOT NULL
    AND m.reset_expires_at > now()
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE private.auth_mappings
  SET
    reset_token_hash = NULL,
    reset_expires_at = NULL,
    updated_at = now()
  WHERE private.auth_mappings.user_id = v_user_id;

  RETURN QUERY
  SELECT
    m.user_id,
    m.username,
    COALESCE(m.email, '')
  FROM private.auth_mappings m
  WHERE m.user_id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_password_reset_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_password_reset_token(text) TO service_role;

-- 3. Email preferences & marketing opt-in / unsubscribe foundation
CREATE TABLE IF NOT EXISTS public.email_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_alerts boolean NOT NULL DEFAULT true,
  game_invites boolean NOT NULL DEFAULT true,
  product_updates boolean NOT NULL DEFAULT false,
  release_announcements boolean NOT NULL DEFAULT false,
  marketing_opt_in_at timestamptz,
  unsubscribe_token text UNIQUE NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "email_preferences_select_own" ON public.email_preferences;
CREATE POLICY "email_preferences_select_own"
  ON public.email_preferences FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "email_preferences_update_own" ON public.email_preferences;
CREATE POLICY "email_preferences_update_own"
  ON public.email_preferences FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, UPDATE ON public.email_preferences TO authenticated;
GRANT ALL ON public.email_preferences TO service_role;

-- 4. Shareable Circle invite tokens & deduplicated expiring invitations
ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS invite_token text;

ALTER TABLE public.circle_invitations
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS circle_invitations_pending_unique_idx
  ON public.circle_invitations (circle_id, invitee_id)
  WHERE status = 'pending' AND invitee_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS circle_invitations_invitee_pending_idx
  ON public.circle_invitations (invitee_id, status, created_at DESC);

-- 5. Expand notifications_type_check to allow 'circle_invite'
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('new_message', 'reaction', 'response', 'account', 'moderation', 'circle_invite'));
