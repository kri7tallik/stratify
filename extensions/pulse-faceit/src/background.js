// Фон: прокси к FACEIT Data API (ключ, кэш, очередь, ретраи) + уведомления.
// Работает как service worker в Chrome и как event page в Firefox/Zen.
const ext = globalThis.browser ?? globalThis.chrome;

const API_BASE = 'https://open.faceit.com/data/v4';
const MAX_PARALLEL = 6;
const DEFAULT_TTL = 5 * 60 * 1000;

// Кэш в памяти — это просто кэш: если воркер усыпят, данные перезапросятся.
const cache = new Map(); // path -> { at, ttl, data }
const inflight = new Map(); // path -> Promise
const queue = [];
let active = 0;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function schedule(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    pump();
  });
}

function pump() {
  while (active < MAX_PARALLEL && queue.length) {
    const { task, resolve, reject } = queue.shift();
    active++;
    (async () => {
      try {
        resolve(await task());
      } catch (err) {
        reject(err);
      } finally {
        active--;
        pump();
      }
    })();
  }
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function rawFetch(path, apiKey) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(API_BASE + path, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      });
    } catch {
      throw new ApiError('Нет соединения с FACEIT API', 0);
    }
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      await sleep(800 * (attempt + 1));
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new ApiError('Неверный API-ключ', res.status);
    if (res.status === 404) throw new ApiError('Не найдено', 404);
    throw new ApiError(`FACEIT API: HTTP ${res.status}`, res.status);
  }
  throw new ApiError('FACEIT API перегружен, попробуй позже', 429);
}

async function apiGet(path, ttl = DEFAULT_TTL, keyOverride) {
  const hit = cache.get(path);
  if (!keyOverride && hit && Date.now() - hit.at < hit.ttl) return hit.data;
  if (!keyOverride && inflight.has(path)) return inflight.get(path);

  const promise = (async () => {
    const apiKey = keyOverride || (await ext.storage.local.get({ apiKey: '' })).apiKey;
    if (!apiKey) throw new ApiError('Нужен API-ключ FACEIT', 401);
    const data = await schedule(() => rawFetch(path, apiKey));
    if (!keyOverride) cache.set(path, { at: Date.now(), ttl, data });
    return data;
  })();

  if (keyOverride) return promise;
  inflight.set(path, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(path);
  }
}

async function notify(msg, sender) {
  const tab = sender.tab;
  const id = tab ? `pulse|${tab.id}|${tab.windowId}|${Date.now()}` : `pulse|x|x|${Date.now()}`;
  await ext.notifications.create(id, {
    type: 'basic',
    iconUrl: ext.runtime.getURL('icons/icon-128.png'),
    title: msg.title || 'Pulse',
    message: msg.message || '',
    priority: 2,
  });
}

ext.notifications.onClicked.addListener(async (id) => {
  const [, tabId, windowId] = id.split('|');
  try {
    if (tabId !== 'x') await ext.tabs.update(Number(tabId), { active: true });
    if (windowId !== 'x') await ext.windows.update(Number(windowId), { focused: true });
    await ext.notifications.clear(id);
  } catch (err) {
    console.warn('[Pulse] notification focus failed', err);
  }
});

ext.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg?.type) {
        case 'api':
          sendResponse({ ok: true, data: await apiGet(msg.path, msg.ttl, msg.apiKey) });
          break;
        case 'notify':
          await notify(msg, sender);
          sendResponse({ ok: true });
          break;
        case 'openOptions':
          await ext.runtime.openOptionsPage();
          sendResponse({ ok: true });
          break;
        case 'clearCache':
          cache.clear();
          sendResponse({ ok: true });
          break;
        default:
          sendResponse({ ok: false, error: 'unknown message' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err.message, status: err.status ?? 0 });
    }
  })();
  return true;
});

ext.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.apiKey) cache.clear();
});
