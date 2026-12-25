import { supabase, isSupabaseConfigured } from './supabaseClient';

/**
 * All site content lives in one Supabase table:
 *
 *   public.app_state (key text primary key, data jsonb, updated_at timestamptz)
 *
 * Storing each section as a JSON document means the admin panel can add or
 * rename fields freely without requiring a database migration for every input.
 *
 * Design principles:
 * 1. Supabase `app_state` is the SINGLE SOURCE OF TRUTH for all public visitors
 *    and across devices.
 * 2. Public visitors NEVER passively push state back to Supabase. Only explicit
 *    admin mutations (and explicit customer form submissions) write to Supabase.
 * 3. Initial load is staged: lightweight keys (~130 KB) load first in <300ms so
 *    the storefront renders live data immediately, while heavy keys (e.g.
 *    base64-rich `services` or `pricing_cms_config`) load in parallel right after.
 * 4. Realtime updates use BOTH Supabase Realtime (`postgres_changes`) AND a
 *    lightweight 1 KB metadata poll (`SELECT key, updated_at`) so live changes
 *    propagate to every open browser within seconds even if Realtime replication
 *    is not toggled on in the Supabase dashboard.
 */
export type CloudSnapshot = Record<string, { data: any; updatedAt: number }>;
export type CloudMetaMap = Record<string, number>;

export interface PushResult {
  ok: boolean;
  updatedAt?: number;
  error?: string;
}

/** Keys that may contain large base64 images and should not block fast initial load. */
export const HEAVY_CLOUD_KEYS = new Set([
  'services',
  'what_is_your_project',
  'products',
  'pricing_cms_config',
  'activity_logs',
]);

const warnedMissingTable = new Set<string>();
const inFlightCounts = new Map<string, number>();
const pendingRetries = new Map<string, any>();

function reportError(context: string, error: any) {
  if (!error) return;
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

/** True while THIS browser tab is currently pushing `key` to Supabase. */
export function isKeyPushInFlight(key: string): boolean {
  return (inFlightCounts.get(key) || 0) > 0;
}

/** True when an explicit write for `key` failed (e.g. offline) and awaits retry. */
export function hasPendingRetry(key: string): boolean {
  return pendingRetries.has(key);
}

/**
 * Lightweight metadata query (~1 KB total).
 * Returns a map of `key -> updatedAt (epoch ms)` for every row in `app_state`.
 */
export async function pullRemoteMeta(): Promise<CloudMetaMap | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('key,updated_at');

    if (error) {
      reportError('meta-read', error);
      return null;
    }

    const meta: CloudMetaMap = {};
    for (const row of data || []) {
      if (!row || typeof row.key !== 'string') continue;
      meta[row.key] = row.updated_at ? Date.parse(row.updated_at) || 0 : 0;
    }
    return meta;
  } catch (error) {
    reportError('meta-read', error);
    return null;
  }
}

/** Pull a specific subset of keys in one request. */
export async function pullRemoteKeys(keys: string[]): Promise<CloudSnapshot | null> {
  if (!isSupabaseConfigured || keys.length === 0) return {};
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('key,data,updated_at')
      .in('key', keys);

    if (error) {
      reportError('batch-read', error);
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
    reportError('batch-read', error);
    return null;
  }
}

/** Pull a single section. */
export async function pullRemoteKey(
  key: string
): Promise<{ data: any; updatedAt: number } | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('data,updated_at')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      reportError(`read:${key}`, error);
      return null;
    }
    if (!data) return null;
    return {
      data: data.data,
      updatedAt: data.updated_at ? Date.parse(data.updated_at) || 0 : 0,
    };
  } catch (error) {
    reportError(`read:${key}`, error);
    return null;
  }
}

/**
 * Pull every section from Supabase using staged parallel requests so heavy rows
 * do not cause a single giant query timeout.
 */
export async function pullRemoteState(): Promise<CloudSnapshot | null> {
  const meta = await pullRemoteMeta();
  if (!meta) return null;

  const allKeys = Object.keys(meta);
  const fastKeys = allKeys.filter((k) => !HEAVY_CLOUD_KEYS.has(k));
  const heavyKeys = allKeys.filter((k) => HEAVY_CLOUD_KEYS.has(k));

  const snapshot: CloudSnapshot = {};

  const [fastRes, ...heavyResults] = await Promise.all([
    fastKeys.length > 0 ? pullRemoteKeys(fastKeys) : Promise.resolve({}),
    ...heavyKeys.map((k) => pullRemoteKey(k).then((entry) => ({ key: k, entry }))),
  ]);

  if (fastRes) {
    Object.assign(snapshot, fastRes);
  }
  for (const item of heavyResults) {
    if (item.entry) {
      snapshot[item.key] = item.entry;
    }
  }

  return snapshot;
}

/**
 * Explicitly write one section to Supabase immediately.
 * Only call this from real user/admin mutations — never from passive mount effects.
 */
export async function pushRemoteState(key: string, data: any): Promise<PushResult> {
  if (!isSupabaseConfigured) return { ok: false };

  inFlightCounts.set(key, (inFlightCounts.get(key) || 0) + 1);
  // Keep latest payload queued until Supabase confirms
  pendingRetries.set(key, data);

  try {
    const nowIso = new Date().toISOString();
    const { data: savedRow, error } = await supabase
      .from('app_state')
      .upsert({ key, data, updated_at: nowIso }, { onConflict: 'key' })
      .select('updated_at')
      .maybeSingle();

    if (error) {
      reportError(`write:${key}`, error);
      return { ok: false, error: error.message || `Failed to save ${key} to Supabase` };
    }

    // Only clear pending retry if no newer write replaced the payload while in-flight
    if (pendingRetries.get(key) === data) {
      pendingRetries.delete(key);
    }

    const updatedAt = savedRow?.updated_at
      ? Date.parse(savedRow.updated_at) || Date.parse(nowIso)
      : Date.parse(nowIso);

    return { ok: true, updatedAt };
  } catch (error: any) {
    reportError(`write:${key}`, error);
    return { ok: false, error: error?.message || `Network error saving ${key} to Supabase` };
  } finally {
    const next = Math.max(0, (inFlightCounts.get(key) || 1) - 1);
    if (next === 0) inFlightCounts.delete(key);
    else inFlightCounts.set(key, next);
  }
}

/** Retry any explicit admin/customer writes that failed while offline. */
export async function flushPendingRetries(): Promise<Array<{ key: string; updatedAt: number }>> {
  if (!isSupabaseConfigured || pendingRetries.size === 0) return [];
  const entries = Array.from(pendingRetries.entries());
  const succeeded: Array<{ key: string; updatedAt: number }> = [];

  for (const [key, payload] of entries) {
    if (isKeyPushInFlight(key)) continue;
    const res = await pushRemoteState(key, payload);
    if (res.ok && res.updatedAt) {
      succeeded.push({ key, updatedAt: res.updatedAt });
    }
  }

  return succeeded;
}

/** Alias kept for beforeunload compatibility. */
export function flushRemotePushes() {
  void flushPendingRetries();
}

/**
 * Subscribe to Supabase Realtime `postgres_changes` on `public.app_state`.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeToRemoteChanges(
  onChange: (key: string, data: any, updatedAt: number) => void
): () => void {
  if (!isSupabaseConfigured || typeof window === 'undefined') return () => {};

  try {
    const channel = supabase
      .channel('mfg_app_state_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_state' },
        (payload: any) => {
          const row = payload?.new;
          if (!row || typeof row.key !== 'string') return;
          if (isKeyPushInFlight(row.key) || hasPendingRetry(row.key)) return;
          const updatedAt = row.updated_at ? Date.parse(row.updated_at) || Date.now() : Date.now();
          onChange(row.key, row.data, updatedAt);
        }
      )
      .subscribe();

    return () => {
      try {
        void supabase.removeChannel(channel);
      } catch {}
    };
  } catch {
    return () => {};
  }
}
