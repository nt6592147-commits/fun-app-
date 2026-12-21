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
  return 'Online features are not ready yet. Please check back in a little while.';
}

const MISSING_FUNCTION_TTL_MS = 5 * 60 * 1000;
const missingFunctions = new Map<string, number>();

function isFunctionMarkedMissing(name: string): boolean {
  const expiresAt = missingFunctions.get(name);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    missingFunctions.delete(name);
    return false;
  }
  return true;
}

const useSupabaseEdgeFunctions =
  cleanValue(import.meta.env.VITE_USE_SUPABASE_EDGE_FUNCTIONS as string | undefined).toLowerCase() === 'true';

/**
 * Calls the matching Express server route (`/api/*`) directly by default.
 * Only attempts Supabase Edge Functions first when explicitly opted in via
 * `VITE_USE_SUPABASE_EDGE_FUNCTIONS=true`.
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

  // Only call cross-origin Supabase Edge Functions when explicitly enabled
  if (useSupabaseEdgeFunctions && isSupabaseConfigured && !isFunctionMarkedMissing(functionName)) {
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
      missingFunctions.set(functionName, Date.now() + MISSING_FUNCTION_TTL_MS);
    } catch {
      missingFunctions.set(functionName, Date.now() + MISSING_FUNCTION_TTL_MS);
    }
  }

  const res = await fetch(apiPath, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  const text = await res.text().catch(() => '');
  let data = {} as T & { error?: string };
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        data = parsed as T & { error?: string };
      }
    } catch {
      if (!res.ok) {
        data = { error: 'Could not reach the server right now. Please try again.' } as T & { error?: string };
      }
    }
  }
  return { ok: res.ok, status: res.status, data };
}
