import type { Session } from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

/**
 * The session lives in sessionStorage so every browser tab is its own player (handy for testing with two tabs);
 * a copy in localStorage lets a returning player continue as themselves in a new tab.
 */
const KEY = 'lol.session';
const LAST = 'lol.last';
export function getSession(): Session | null {
  try { const r = sessionStorage.getItem(KEY); return r ? (JSON.parse(r) as Session) : null; } catch { return null; }
}
export function getLastSession(): Session | null {
  try { const r = localStorage.getItem(LAST); return r ? (JSON.parse(r) as Session) : null; } catch { return null; }
}
export function saveSession(s: Session) {
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem(LAST, JSON.stringify(s)); } catch { /* storage blocked */ }
}
export function clearSession() {
  try { sessionStorage.removeItem(KEY); } catch { /* noop */ }
}

export class ApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', "Can't reach the server. Check your connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'ERROR', data?.error?.message ?? 'Something went wrong');
  return data as T;
}
