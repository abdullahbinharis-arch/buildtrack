/**
 * Wraps fetch() to automatically include the API key from sessionStorage.
 * Falls back to regular fetch if no key is stored (dev mode).
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const key =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('buildtrack_key')
      : null;

  const headers = new Headers(init?.headers);

  if (key) {
    headers.set('x-api-key', key);
  }

  // Who is making this change (chosen at login). Used by the audit log.
  const person =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('buildtrack_person')
      : null;
  if (person) {
    headers.set('x-person-name', person);
  }

  return fetch(input, { ...init, headers });
}

export async function apiMutation(input: RequestInfo | URL, init?: RequestInit) {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    let data: { error?: string } = {};
    try {
      data = await res.json();
    } catch {
      // Use the readable fallback when an upstream response is not JSON.
    }
    throw new Error(data.error || 'Request failed');
  }
  return res;
}
