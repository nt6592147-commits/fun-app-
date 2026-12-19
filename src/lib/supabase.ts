import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function cleanValue(v: string | undefined): string {
  return (v || '').trim().replace(/^["']|["']$/g, '').trim();
}

function normalizeClientSupabaseUrl(raw: string | undefined): string {
  const trimmed = cleanValue(raw).replace(/\/+$/, '');
  const dashboardMatch = trimmed.match(
    /^https?:\/\/(?:app\.)?supabase\.(?:com|io)\/(?:dashboard\/)?project\/([a-z0-9]+)/i
  );
  if (dashboardMatch?.[1]) {
    return `https://${dashboardMatch[1].toLowerCase()}.supabase.co`;
  }
  return trimmed.replace(/\/(rest|auth|storage|functions)\/v1$/i, '');
}

const rawUrl = normalizeClientSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const rawAnonKey = cleanValue(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

export const isSupabaseConfigured = Boolean(
  rawUrl &&
    rawAnonKey &&
    /^https?:\/\//i.test(rawUrl) &&
    !/^(YOUR_|MY_|<)/i.test(rawUrl) &&
    !/^(YOUR_|MY_|<)/i.test(rawAnonKey) &&
    !rawUrl.includes('YOUR_SUPABASE') &&
    !rawAnonKey.includes('YOUR_SUPABASE')
);

// Use a harmless non-routable placeholder when credentials are not configured yet
// so the UI renders setup messaging cleanly instead of crashing at module load.
const clientUrl = isSupabaseConfigured ? rawUrl : 'http://127.0.0.1:54321';
const clientAnonKey = isSupabaseConfigured ? rawAnonKey : 'unconfigured-supabase-anon-key';

export const supabase: SupabaseClient = createClient(clientUrl, clientAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function getSupabaseConfigMessage(): string {
  return 'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables (and SUPABASE_SERVICE_ROLE_KEY on the server) to connect live data.';
}

/**
 * Calls a Supabase Edge Function first when configured, falling back to the
 * matching Express server route (`/api/*`) when running in Node full-stack mode.
 */
export async function callTrustedBackend<T>(input: {
  functionName: string;
  apiPath: string;
  body: Record<string, unknown>;
  method?: 'POST' | 'GET';
}): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const { functionName, apiPath, body, method = 'POST' } = input;
  const sessionData = isSupabaseConfigured ? (await supabase.auth.getSession()).data.session : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (sessionData?.access_token) {
    headers.Authorization = `Bearer ${sessionData.access_token}`;
  }

  // Prefer Supabase Edge Function when deployed and configured
  if (isSupabaseConfigured) {
    try {
      const fnUrl = `${rawUrl.replace(/\/+$/, '')}/functions/v1/${functionName}`;
      const res = await fetch(fnUrl, {
        method,
        headers: {
          ...headers,
          apikey: rawAnonKey,
        },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      });
      if (res.status !== 404) {
        const data = (await res.json().catch(() => ({}))) as T & { error?: string };
        return { ok: res.ok, status: res.status, data };
      }
    } catch {
      // Fall through to local/Vercel Express API route
    }
  }

  const res = await fetch(apiPath, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, data };
}
