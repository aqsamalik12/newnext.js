import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase is the only backend for this application.
 *
 * The public project URL + publishable key are safe to ship in the browser
 * bundle (security is enforced by RLS), so they are also used as fallbacks.
 * Vercel environment variables still override them when set:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 */
const FALLBACK_SUPABASE_URL = 'https://qggycchsazqgllierbzx.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable_fEA3_ZCLv3RUiw7Mxoi6dA_co-OPLB-';

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_SUPABASE_URL).trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_ANON_KEY).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// The client always has a usable project configuration. Local-first storage
// still keeps the UI responsive when the network or Supabase is unavailable.
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  }
);

export const supabaseProjectUrl = supabaseUrl;

export default supabase;
