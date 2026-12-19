-- =============================================================================
-- Hushdrop Migration 0002: Service-Role-Only Auth Mapping RPC Functions
-- Keeps `private.auth_mappings` completely unexposed via PostgREST while
-- allowing the trusted server / Edge Function (`service_role`) to read and
-- manage username <-> internal auth mappings without changing Exposed schemas.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.create_auth_mapping(
  p_user_id uuid,
  p_username text,
  p_internal_email text,
  p_recovery_code_hash text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  INSERT INTO private.auth_mappings (
    user_id,
    username,
    internal_email,
    recovery_code_hash
  )
  VALUES (
    p_user_id,
    lower(trim(p_username)),
    lower(trim(p_internal_email)),
    p_recovery_code_hash
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_auth_mapping(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_auth_mapping(uuid, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_auth_mapping_by_username(
  p_username text
)
RETURNS TABLE (
  user_id uuid,
  username text,
  internal_email text,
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
    m.recovery_code_hash
  FROM private.auth_mappings m
  WHERE lower(m.username) = lower(trim(p_username))
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_auth_mapping_by_username(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_mapping_by_username(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_recovery_status(
  p_user_id uuid
)
RETURNS TABLE (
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
    (m.recovery_code_hash IS NOT NULL AND m.recovery_code_hash <> ''),
    COALESCE(m.backup_email, '')
  FROM private.auth_mappings m
  WHERE m.user_id = p_user_id
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_recovery_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recovery_status(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.update_recovery_code_hash(
  p_user_id uuid,
  p_recovery_code_hash text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  UPDATE private.auth_mappings
  SET
    recovery_code_hash = p_recovery_code_hash,
    updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_recovery_code_hash(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_recovery_code_hash(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.update_backup_email(
  p_user_id uuid,
  p_backup_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
BEGIN
  UPDATE private.auth_mappings
  SET
    backup_email = NULLIF(trim(COALESCE(p_backup_email, '')), ''),
    updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_backup_email(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_backup_email(uuid, text) TO service_role;
