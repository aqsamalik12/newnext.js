import { supabase, isSupabaseConfigured } from './supabaseClient';

/**
 * All site content lives in one Supabase table:
 *
 *   public.app_state (key text primary key, data jsonb, updated_at timestamptz)
 *
 * Storing each section as a JSON document means the admin panel can add or
 * rename fields freely without requiring a database migration for every input.
 */
export type CloudSnapshot = Record<string, { data: any; updatedAt: number }>;

const LOCAL_TS_PREFIX = 'mfg_cloud_updated_';
const warnedMissingTable = new Set<string>();

const readTimestamp = (key: string): number => {
  if (typeof window === 'undefined') return 0;
  try {
    return Number(localStorage.getItem(LOCAL_TS_PREFIX + key) || 0) || 0;
  } catch {
    return 0;
  }
};

export function getLocalCloudTimestamp(key: string): number {
  return readTimestamp(key);
}

export function markCloudLocalChange(key: string): number {
  const now = Date.now();
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_TS_PREFIX + key, String(now));
    } catch {}
  }
  return now;
}

function reportError(context: string, error: any) {
  if (!error) return;
  // 42P01 = table missing. Show one actionable message instead of spamming.
  if (error.code === '42P01' || String(error.message || '').includes('app_state')) {
    if (!warnedMissingTable.has(context)) {
      warnedMissingTable.add(context);
      console.warn(
        'Supabase table "app_state" is missing. Run MughalSteelNextApplication/supabase/schema.sql in the Supabase SQL Editor.'
      );
    }
    return;
  }
  console.warn(`Supabase ${context} notice:`, error.message || error);
}

/** Pull every section from Supabase. Returns null when the cloud is unreachable. */
export async function pullRemoteState(): Promise<CloudSnapshot | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('key,data,updated_at');

    if (error) {
      reportError('read', error);
      return null;
    }

    const snapshot: CloudSnapshot = {};
    for (const row of data || []) {
      if (!row || typeof row.key !== 'string') continue;
      snapshot[row.key] = {
        data: row.data,
        updatedAt: row.updated_at ? Date.parse(row.updated_at) || 0 : 0,
      };
    }
    return snapshot;
  } catch (error) {
    reportError('read', error);
    return null;
  }
}

/** Pull a single section (used by the admin refresh buttons). */
export async function pullRemoteKey(key: string): Promise<{ data: any; updatedAt: number } | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('data,updated_at')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      reportError('read', error);
      return null;
    }
    if (!data) return null;
    return {
      data: data.data,
      updatedAt: data.updated_at ? Date.parse(data.updated_at) || 0 : 0,
    };
  } catch (error) {
    reportError('read', error);
    return null;
  }
}

/** Write one section immediately. */
export async function pushRemoteState(key: string, data: any): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { error } = await supabase
      .from('app_state')
      .upsert(
        { key, data, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );

    if (error) {
      reportError('write', error);
      return false;
    }
    return true;
  } catch (error) {
    reportError('write', error);
    return false;
  }
}

const pendingPushes = new Map<string, ReturnType<typeof setTimeout>>();
const pendingPayloads = new Map<string, any>();

/**
 * Debounced push. The latest value for a key wins, which keeps rapid admin
 * edits (typing in a text field, dragging a colour picker) from flooding the
 * database with requests.
 */
export function scheduleRemotePush(key: string, data: any, delay = 700) {
  if (!isSupabaseConfigured) return;
  markCloudLocalChange(key);
  pendingPayloads.set(key, data);

  const existing = pendingPushes.get(key);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    pendingPushes.delete(key);
    const payload = pendingPayloads.get(key);
    pendingPayloads.delete(key);
    void pushRemoteState(key, payload);
  }, delay);

  pendingPushes.set(key, timer);
}

/** Push any queued edits immediately (used before page unload). */
export function flushRemotePushes() {
  for (const [key, timer] of pendingPushes.entries()) {
    clearTimeout(timer);
    const payload = pendingPayloads.get(key);
    pendingPayloads.delete(key);
    pendingPushes.delete(key);
    void pushRemoteState(key, payload);
  }
}
