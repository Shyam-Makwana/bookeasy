export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

// Last time we talked to the server; the idle warning counts from here.
export let lastActive = Date.now();
export const touch = () => { lastActive = Date.now(); };
let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (f: () => void) => { onSignedOut = f; };

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const headers: Record<string, string> = { 'x-requested-with': 'fetch' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch('/api' + path, { method: method ?? (body !== undefined ? 'POST' : 'GET'), headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'NETWORK', 'We could not reach BookEasy. Check your connection and try again.');
  }
  touch();
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error ?? {};
    if (res.status === 401 && path !== '/auth/me') onSignedOut?.();
    throw new ApiError(res.status, e.code ?? 'SERVER', e.message ?? 'Something went wrong. Please try again.', e.fields ?? {});
  }
  return data as T;
}
