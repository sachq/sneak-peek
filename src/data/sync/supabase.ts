import type { SupabaseClient } from '@supabase/supabase-js';

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

/** Whether this build was given a Supabase project. Without one there is no account and no sync. */
export const syncConfigured = Boolean(URL && KEY);

let client: Promise<SupabaseClient> | null = null;

/** The Supabase client, loaded on first use so the rest of the app does not carry it. */
export function getClient(): Promise<SupabaseClient> {
  if (!URL || !KEY) return Promise.reject(new Error('Sync is not set up'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL, KEY, {
      // The sign-in link comes back as ?code=..., which leaves the #/ routes alone.
      auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
    }),
  );
  return client;
}
