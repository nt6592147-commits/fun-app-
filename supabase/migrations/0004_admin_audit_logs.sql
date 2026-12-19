-- =============================================================================
-- Hushdrop Migration 0004: Admin Audit Logs (Append-Only, Admin-Read Only)
-- Safe, idempotent, non-destructive migration (no tables dropped, no data lost).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_audit_logs_action_len CHECK (char_length(action) BETWEEN 1 AND 64),
  CONSTRAINT admin_audit_logs_target_type_check CHECK (target_type IN ('user', 'message', 'report', 'system')),
  CONSTRAINT admin_audit_logs_target_id_len CHECK (char_length(target_id) BETWEEN 1 AND 128)
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_idx
  ON public.admin_audit_logs (actor_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Zero client INSERT/UPDATE/DELETE — only trusted server/Edge Function (service_role) writes audit logs.
REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.admin_audit_logs FROM authenticated;
GRANT SELECT ON public.admin_audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_audit_logs TO service_role;

DROP POLICY IF EXISTS admin_audit_logs_admin_select ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_select
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

NOTIFY pgrst, 'reload schema';
