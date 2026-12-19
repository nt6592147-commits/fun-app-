GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT ON public.public_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_responses TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blocked_users TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reactions TO service_role;

DO $$
BEGIN
  IF to_regclass('public.admin_audit_logs') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_audit_logs TO service_role';
  END IF;
END;
$$;

REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.messages FROM anon;
REVOKE ALL ON public.notifications FROM anon;
REVOKE ALL ON public.reports FROM anon;
REVOKE ALL ON public.blocked_users FROM anon;
REVOKE ALL ON public.reactions FROM anon;
GRANT SELECT ON public.public_profiles TO anon;
GRANT SELECT ON public.shared_responses TO anon;

DO $$
BEGIN
  IF to_regclass('public.admin_audit_logs') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.admin_audit_logs FROM anon';
  END IF;
END;
$$;

REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.public_profiles TO authenticated;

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

DO $$
BEGIN
  IF to_regclass('public.admin_audit_logs') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, authenticated';
    EXECUTE 'GRANT SELECT ON public.admin_audit_logs TO authenticated';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';