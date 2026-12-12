// The hub's leaderboard: prakhar.alwaysdata.net/game, or a hub on this machine while
// developing. Every call has a timeout and sends no cookies and no referrer; when the hub
// is asleep or offline the game carries on with your own ghosts.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const BASE = LOCAL ? 'http://127.0.0.1:8080/game' : 'https://prakhar.alwaysdata.net/game';

async function call(path, { method = 'GET', body, timeout = 8000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(BASE + path, {
      method,
      body: body && JSON.stringify(body),
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data.error || `the board said ${res.status}`, status: res.status };
    return data;
  } catch {
    return { error: 'the board is offline', offline: true };
  } finally {
    clearTimeout(timer);
  }
}

export const board = (track) => call(`/board?track=${encodeURIComponent(track)}`);

export async function ghost(id) {
  const g = await call(`/ghost/${Number(id)}`);
  if (g.error) return g;
  const ok = Array.isArray(g.ghost) && g.ghost.length > 10 && g.ghost.every((s) => Array.isArray(s) && s.length === 3 && s.every(Number.isFinite));
  return ok ? g : { error: 'that ghost is broken' };
}

export const submit = (lap) => call('/laps', { method: 'POST', body: lap, timeout: 12000 });
