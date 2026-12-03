// Подмена API расширения для демо-стенда: storage в памяти + фейковый FACEIT API.
(() => {
  const NICKS_A = ['kRiStAl', 'ziplock', 'm0nk3y', 'b4rsik', 'Dendi4ik'];
  const NICKS_B = ['xX_sn1per_Xx', 'gorilla', 'Fr0st', 'nOOb_master', 'acekiller'];
  const MAPS = ['de_ancient', 'de_anubis', 'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke', 'de_train'];

  function rng(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const idOf = (nick) => `pid-${nick.toLowerCase()}`;
  const nickOf = (id) => [...NICKS_A, ...NICKS_B].find((n) => idOf(n) === id) || id.replace('pid-', '');

  function player(id) {
    const r = rng(id);
    const elo = Math.round(700 + r() * 2000);
    const lvl = [[2001, 10], [1751, 9], [1531, 8], [1351, 7], [1201, 6], [1051, 5], [901, 4], [751, 3], [501, 2]].find(([m]) => elo >= m)?.[1] || 1;
    return { player_id: id, nickname: nickOf(id), avatar: '', country: ['ua', 'ru', 'pl', 'de', 'kz'][Math.floor(r() * 5)], games: { cs2: { faceit_elo: elo, skill_level: lvl, region: 'EU' } } };
  }

  function lifetime(id) {
    const r = rng(id + 'L');
    const matches = Math.round(r() < 0.15 ? 60 + r() * 80 : 300 + r() * 2500);
    const segments = MAPS.map((m) => {
      const mm = Math.round(matches * (0.03 + r() * 0.25));
      const wr = 35 + r() * 30;
      return { type: 'Map', mode: '5v5', label: m, img_small: '', stats: { Matches: String(mm), Wins: String(Math.round((mm * wr) / 100)), 'Win Rate %': String(Math.round(wr)), 'Average K/D Ratio': (0.75 + r() * 0.7).toFixed(2), ADR: (60 + r() * 40).toFixed(1) } };
    });
    return { lifetime: { Matches: String(matches), 'Win Rate %': String(Math.round(44 + r() * 14)), 'Average K/D Ratio': (0.8 + r() * 0.6).toFixed(2), 'Average Headshots %': String(Math.round(35 + r() * 30)), 'Current Win Streak': String(Math.floor(r() * 5)), 'Longest Win Streak': String(4 + Math.floor(r() * 10)), 'Recent Results': ['1', '0', '1', '1', '0'] }, segments };
  }

  function recent(id, n) {
    const r = rng(id + 'R');
    const skill = 0.75 + r() * 0.7;
    const items = Array.from({ length: n }, (_, i) => {
      const win = r() < 0.5 + (skill - 1) * 0.5;
      const kills = Math.round(10 + r() * 18 * skill);
      const deaths = Math.round(12 + r() * 10);
      const a = 13;
      const b = Math.floor(r() * 12);
      return { stats: { 'Match Id': `1-hist-${id}-${i}`, Map: MAPS[Math.floor(r() * MAPS.length)], Result: win ? '1' : '0', Score: win ? `${a} / ${b}` : `${b} / ${a}`, Kills: String(kills), Deaths: String(deaths), Assists: String(Math.round(r() * 8)), 'K/D Ratio': (kills / deaths).toFixed(2), 'K/R Ratio': (kills / 22).toFixed(2), ADR: (55 + r() * 50 * skill).toFixed(1), 'Headshots %': String(Math.round(30 + r() * 40)), 'Match Finished At': Date.now() - (i + 1) * 3.6e6 * (2 + r() * 10) } };
    });
    return { items };
  }

  function match(id) {
    const roster = (nicks) => nicks.map((n) => { const p = player(idOf(n)); return { player_id: p.player_id, nickname: n, avatar: '', game_skill_level: p.games.cs2.skill_level }; });
    return {
      match_id: id, competition_name: '5v5 RANKED', status: 'VOTING',
      teams: { faction1: { name: 'team_kRiStAl', roster: roster(NICKS_A) }, faction2: { name: 'team_xX_sn1per', roster: roster(NICKS_B) } },
      voting: { map: { entities: MAPS.map((m) => ({ name: m.replace('de_', '').replace(/^./, (c) => c.toUpperCase()), game_map_id: m, guid: m, image_sm: '' })), pick: [] } },
    };
  }

  async function api(path) {
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 700));
    const u = new URL(path, 'http://x');
    let m;
    if ((m = u.pathname.match(/^\/matches\/(.+)$/))) return match(m[1]);
    if (u.pathname === '/players') {
      const nick = u.searchParams.get('nickname');
      if (nick === 'nobody') throw Object.assign(new Error('Не найдено'), { status: 404 });
      return player(idOf(nick));
    }
    if ((m = u.pathname.match(/^\/players\/([^/]+)\/stats\/cs2$/))) return lifetime(m[1]);
    if ((m = u.pathname.match(/^\/players\/([^/]+)\/games\/cs2\/stats$/))) return recent(m[1], Number(u.searchParams.get('limit')) || 20);
    if ((m = u.pathname.match(/^\/players\/([^/]+)$/))) return player(m[1]);
    throw Object.assign(new Error('mock: unknown ' + path), { status: 404 });
  }

  const store = { apiKey: 'demo', myNickname: 'kRiStAl', drawerOpen: true };
  const listeners = [];

  globalThis.browser = {
    storage: {
      local: {
        async get(defs) { return { ...defs, ...store }; },
        async set(obj) {
          const changes = {};
          for (const [k, v] of Object.entries(obj)) { changes[k] = { oldValue: store[k], newValue: v }; store[k] = v; }
          listeners.forEach((f) => f(changes, 'local'));
        },
      },
      onChanged: { addListener: (f) => listeners.push(f) },
    },
    runtime: {
      getURL: (p) => '/' + p,
      getManifest: () => ({ version: 'demo' }),
      async sendMessage(msg) {
        if (msg.type === 'api') {
          try { return { ok: true, data: await api(msg.path) }; } catch (e) { return { ok: false, error: e.message, status: e.status }; }
        }
        if (msg.type === 'notify') console.log('[mock notify]', msg.title, msg.message);
        return { ok: true };
      },
    },
  };
  globalThis.__pulseStore = globalThis.browser.storage.local;
})();
