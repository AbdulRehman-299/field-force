// Tiny offline queue: actions that failed only because the network was down are kept in
// localStorage and replayed when the connection returns. Used for punch-in and visit submit.
const KEY = "ff_offline_queue";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
function write(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage unavailable: nothing more we can do
  }
}

/** True when the request never reached the server (no HTTP response at all). */
export function isNetworkError(err) {
  return !err?.response && (err?.code === "ERR_NETWORK" || err?.message === "Network Error" || !navigator.onLine);
}

export function enqueue(item) {
  const items = read();
  items.push({ ...item, queuedAt: new Date().toISOString(), id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
  write(items);
}

export function pendingCount() {
  return read().length;
}

/** Replays queued requests in order. Returns { sent, dropped, left }. Rejected (4xx) items are dropped. */
export async function flushQueue(api) {
  let items = read();
  let sent = 0;
  let dropped = 0;
  const remaining = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    try {
      await api.post(it.url, it.payload);
      sent++;
    } catch (err) {
      if (isNetworkError(err) || err?.response?.status >= 500) {
        remaining.push(...items.slice(i));
        break;
      }
      dropped++;
    }
  }
  write(remaining);
  return { sent, dropped, left: remaining.length };
}
