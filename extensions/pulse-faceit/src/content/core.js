// Ядро: неймспейс, настройки, события, роутер SPA, хелперы.
(() => {
  const ext = globalThis.browser ?? globalThis.chrome;
  const { DEFAULTS, LEVELS } = globalThis.PulseConfig;
  const P = (globalThis.Pulse = globalThis.Pulse || {});

  P.ext = ext;
  P.settings = { ...DEFAULTS };

  // --- события ---
  const listeners = {};
  P.on = (evt, fn) => (listeners[evt] ||= []).push(fn);
  P.emit = (evt, payload) => {
    for (const fn of listeners[evt] || []) {
      try {
        fn(payload);
      } catch (err) {
        console.error('[Pulse]', evt, err);
      }
    }
  };

  // --- настройки ---
  P.loadSettings = async () => {
    Object.assign(P.settings, await ext.storage.local.get({ ...DEFAULTS }));
  };
  P.saveSetting = (key, value) => ext.storage.local.set({ [key]: value });
  ext.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [k, { newValue }] of Object.entries(changes)) P.settings[k] = newValue ?? DEFAULTS[k];
    P.emit('settings', changes);
  });

  // --- API через фон ---
  P.api = async (path, ttl) => {
    const res = await ext.runtime.sendMessage({ type: 'api', path, ttl });
    if (!res?.ok) {
      const err = new Error(res?.error || 'Ошибка API');
      err.status = res?.status ?? 0;
      throw err;
    }
    return res.data;
  };
  P.notify = (title, message) => ext.runtime.sendMessage({ type: 'notify', title, message });
  P.openOptions = () => ext.runtime.sendMessage({ type: 'openOptions' });

  // --- хелперы ---
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  P.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  P.stat = (obj, ...keys) => {
    if (!obj) return NaN;
    for (const k of keys) {
      const v = obj[k];
      if (v === undefined || v === null || v === '') continue;
      const n = parseFloat(String(v).replace(',', '.'));
      if (Number.isFinite(n)) return n;
    }
    return NaN;
  };
  P.fmt = (n, digits = 2) => (Number.isFinite(n) ? n.toFixed(digits) : '—');
  P.pct = (n) => (Number.isFinite(n) ? `${Math.round(n)}%` : '—');
  P.int = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('ru-RU') : '—');
  P.mean = (arr) => {
    const xs = arr.filter(Number.isFinite);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
  };
  P.clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  P.mapKey = (label) =>
    String(label || '').toLowerCase().replace(/^de_/, '').replace(/[^a-z0-9]/g, '');
  P.mapName = (label) => {
    const k = P.mapKey(label);
    return k ? k[0].toUpperCase() + k.slice(1) : '?';
  };

  P.levelFromElo = (elo) => {
    let lvl = 1;
    for (const [l, min] of LEVELS) if (elo >= min) lvl = l;
    return lvl;
  };
  P.levelProgress = (elo) => {
    const lvl = P.levelFromElo(elo);
    if (lvl >= 10) return { lvl, next: null, toNext: 0, ratio: 1 };
    const cur = LEVELS[lvl - 1][1];
    const nxt = LEVELS[lvl][1];
    return { lvl, next: nxt, toNext: nxt - elo, ratio: P.clamp((elo - cur) / (nxt - cur), 0, 1) };
  };
  P.levelColor = (lvl) => {
    if (lvl >= 10) return '#fe1f00';
    if (lvl >= 8) return '#ff6309';
    if (lvl >= 4) return '#ffc800';
    if (lvl >= 2) return '#1ce400';
    return '#eeeeee';
  };
  // Оценка шанса победы по разнице среднего ELO
  P.winChance = (eloA, eloB) => 1 / (1 + Math.pow(10, (eloB - eloA) / 400));

  // --- роутер (FACEIT — SPA, URL меняется без перезагрузки) ---
  P.parseRoute = (path) => {
    let m = path.match(/\/room\/([^/?#]+)/);
    if (m) return { name: 'room', matchId: decodeURIComponent(m[1]) };
    m = path.match(/\/players\/([^/?#]+)/);
    if (m) return { name: 'profile', nickname: decodeURIComponent(m[1]) };
    return { name: 'other' };
  };
  P.route = { name: 'init' };
  let lastKey = '';
  P.checkRoute = () => {
    const r = P.parseRoute(location.pathname);
    const key = JSON.stringify(r);
    if (key === lastKey) return;
    lastKey = key;
    P.route = r;
    P.emit('route', r);
  };
  P.startRouter = () => {
    P.checkRoute();
    setInterval(P.checkRoute, 400);
    window.addEventListener('popstate', P.checkRoute);
  };
})();
