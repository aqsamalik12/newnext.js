const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5263';

export const getAuthToken = (): string | null => {
  return localStorage.getItem('ms_token') || localStorage.getItem('ic_token');
};

export async function apiRequest(endpoint: string, options: RequestInit & { timeoutMs?: number } = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  const { timeoutMs = 6000, ...fetchOptions } = options;
  
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  if (!(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
      signal: fetchOptions.signal || controller.signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `Request failed with status ${response.status}`);
    }

    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}
