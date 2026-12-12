/**
 * Legacy API compatibility shim.
 *
 * The application no longer talks to a separate .NET backend. All persistence
 * is handled by Supabase through `src/services/remoteStore.ts` and the
 * local-first DataContext. These helpers remain only so older page code that
 * still imports them compiles and resolves instantly instead of timing out.
 */
export const getAuthToken = (): string | null => {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem('ms_token') || localStorage.getItem('ic_token');
};

export async function apiRequest<T = any>(
  _endpoint: string,
  _options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  return { success: true } as T;
}
