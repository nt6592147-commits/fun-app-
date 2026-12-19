-- =============================================================================
-- Hushdrop Migration 0003: Lock Down public.profiles RLS & Harden Public View
-- Safe, idempotent, non-destructive migration (no tables dropped, no data lost).
-- Run this in Supabase SQL Editor on existing databases created with 0001.
-- =============================================================================

-- 1. Remove overly broad public SELECT policy on public.profiles
DROP POLICY IF EXISTS profiles_select_public_active ON public.profiles;

-- 2. Ensure own/admin SELECT policy remains intact
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

-- 3. Harden table-level privileges on public.profiles and public.messages
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.profiles FROM anon;
REVOKE INSERT ON public.profiles FROM authenticated;
REVOKE ALL ON public.messages FROM anon;
REVOKE INSERT ON public.messages FROM authenticated;

-- 4. Recreate public.public_profiles with security_barrier and ONLY the 11 safe columns.
--    Note: security_invoker remains false (default view-owner rights) intentionally so
--    anon/authenticated can read ONLY these projected columns without direct SELECT on public.profiles.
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

-- 5. Defense-in-depth: enable RLS with zero client policies on private tables (if present)
DO $$
BEGIN
  IF to_regclass('private.auth_mappings') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE private.auth_mappings ENABLE ROW LEVEL SECURITY';
  END IF;
  IF to_regclass('private.rate_limits') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE private.rate_limits ENABLE ROW LEVEL SECURITY';
  END IF;
END;
$$;

-- 6. Tighten reactions insert policy so users can only react to their own messages (or admins)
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

NOTIFY pgrst, 'reload schema';
