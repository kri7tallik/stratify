// Слой данных: запросы к FACEIT Data API v4 и сведение их в удобные структуры.
(() => {
  const P = globalThis.Pulse;
  const { stat, mean, mapKey } = P;
  const GAME = 'cs2';
  const MIN = 60 * 1000;

  const D = (P.data = {});

  D.match = (id) => P.api(`/matches/${encodeURIComponent(id)}`, 20 * 1000);
  D.playerById = (id) => P.api(`/players/${encodeURIComponent(id)}`, 10 * MIN);
  D.playerByNick = (nick) => P.api(`/players?nickname=${encodeURIComponent(nick)}`, 10 * MIN);
  D.lifetimeRaw = (id) => P.api(`/players/${encodeURIComponent(id)}/stats/${GAME}`, 10 * MIN);
  D.recentRaw = (id, n) =>
    P.api(`/players/${encodeURIComponent(id)}/games/${GAME}/stats?limit=${n}`, 5 * MIN);

  D.summarizeProfile = (p) => {
    const g = p?.games?.[GAME] || {};
    return {
      id: p?.player_id,
      nickname: p?.nickname || '?',
      avatar: p?.avatar || '',
      country: p?.country || '',
      elo: stat(g, 'faceit_elo'),
      level: stat(g, 'skill_level'),
      region: g.region || '',
    };
  };

  D.summarizeLifetime = (resp) => {
    const L = resp?.lifetime || {};
    const byKey = new Map();
    for (const s of resp?.segments || []) {
      if (s.type !== 'Map') continue;
      if (s.mode && s.mode !== '5v5') continue;
      const key = mapKey(s.label);
      if (!key) continue;
      const matches = stat(s.stats, 'Matches') || 0;
      const wr = stat(s.stats, 'Win Rate %');
      let wins = stat(s.stats, 'Wins');
      if (!Number.isFinite(wins)) wins = Number.isFinite(wr) ? (matches * wr) / 100 : 0;
      const prev = byKey.get(key);
      const entry = {
        key,
        label: s.label,
        img: s.img_small || s.img_regular || '',
        matches: (prev?.matches || 0) + matches,
        wins: (prev?.wins || 0) + wins,
        kd: stat(s.stats, 'Average K/D Ratio', 'K/D Ratio'),
        adr: stat(s.stats, 'ADR', 'Average ADR'),
      };
      entry.wr = entry.matches ? (entry.wins / entry.matches) * 100 : NaN;
      byKey.set(key, entry);
    }
    const recent = (L['Recent Results'] || []).map((r) => String(r) === '1');
    return {
      matches: stat(L, 'Matches', 'Total Matches'),
      wr: stat(L, 'Win Rate %'),
      kd: stat(L, 'Average K/D Ratio', 'K/D Ratio'),
      hs: stat(L, 'Average Headshots %', 'Total Headshots %'),
      adr: stat(L, 'ADR', 'Average ADR'),
      streak: stat(L, 'Current Win Streak'),
      longest: stat(L, 'Longest Win Streak'),
      recent,
      maps: [...byKey.values()].sort((a, b) => b.matches - a.matches),
    };
  };

  D.summarizeRecent = (resp) => {
    const games = (resp?.items || []).map((it) => {
      const s = it.stats || {};
      const at = Number(s['Match Finished At']) || Date.parse(s['Updated At'] || s['Created At'] || '') || 0;
      return {
        matchId: s['Match Id'] || '',
        map: s['Map'] || '',
        win: String(s['Result']) === '1',
        score: s['Score'] || '',
        kills: stat(s, 'Kills'),
        deaths: stat(s, 'Deaths'),
        assists: stat(s, 'Assists'),
        kd: stat(s, 'K/D Ratio'),
        kr: stat(s, 'K/R Ratio'),
        adr: stat(s, 'ADR'),
        hs: stat(s, 'Headshots %'),
        at,
      };
    });
    const kills = games.reduce((a, g) => a + (g.kills || 0), 0);
    const deaths = games.reduce((a, g) => a + (g.deaths || 0), 0);
    return {
      games,
      n: games.length,
      kd: deaths ? kills / deaths : mean(games.map((g) => g.kd)),
      adr: mean(games.map((g) => g.adr)),
      hs: mean(games.map((g) => g.hs)),
      kr: mean(games.map((g) => g.kr)),
      avgKills: mean(games.map((g) => g.kills)),
      wr: games.length ? (games.filter((g) => g.win).length / games.length) * 100 : NaN,
    };
  };

  // Теги-ярлыки для игрока
  D.tagsFor = (b) => {
    const tags = [];
    const r = b.recent;
    const L = b.lifetime;
    if (!r || !L) return tags;
    const form = r.games.slice(0, 4);
    if (Number.isFinite(L.matches) && L.matches < 150 && r.kd >= 1.3 && b.profile.level >= 5)
      tags.push({ t: 'SMURF?', c: 'bad', tip: 'Мало матчей и высокий K/D' });
    if (form.length === 4 && form.every((g) => g.win)) tags.push({ t: 'HOT', c: 'good', tip: '4 победы подряд' });
    if (form.length === 4 && form.every((g) => !g.win)) tags.push({ t: 'TILT', c: 'warn', tip: '4 поражения подряд' });
    if (r.hs >= 60) tags.push({ t: 'ONE-TAP', c: 'info', tip: 'HS% выше 60' });
    if (r.adr >= 95) tags.push({ t: 'DMG', c: 'info', tip: 'ADR выше 95' });
    return tags;
  };

  // Всё про одного игрока одним объектом. Ошибки частей не роняют целое.
  D.playerBundle = async (playerId, depth) => {
    const [p, l, r] = await Promise.allSettled([
      D.playerById(playerId),
      D.lifetimeRaw(playerId),
      D.recentRaw(playerId, depth),
    ]);
    if (p.status === 'rejected') throw p.reason;
    const bundle = {
      profile: D.summarizeProfile(p.value),
      lifetime: l.status === 'fulfilled' ? D.summarizeLifetime(l.value) : null,
      recent: r.status === 'fulfilled' ? D.summarizeRecent(r.value) : null,
    };
    bundle.tags = D.tagsFor(bundle);
    return bundle;
  };

  // --- анализ карт для вето ---
  const PRIOR = 10; // сглаживание: 10 «виртуальных» матчей с WR 50%

  D.teamMapStats = (bundles, pool) => {
    const out = {};
    for (const key of pool) out[key] = { key, matches: 0, wins: 0, kdSum: 0, kdN: 0, players: 0 };
    for (const b of bundles) {
      for (const m of b?.lifetime?.maps || []) {
        const t = out[m.key];
        if (!t) continue;
        t.matches += m.matches;
        t.wins += m.wins;
        if (m.matches > 0) t.players++;
        if (Number.isFinite(m.kd)) {
          t.kdSum += m.kd * m.matches;
          t.kdN += m.matches;
        }
      }
    }
    for (const t of Object.values(out)) {
      t.wr = t.matches ? (t.wins / t.matches) * 100 : NaN;
      t.smooth = ((t.wins + PRIOR * 0.5) / (t.matches + PRIOR)) * 100;
      t.kd = t.kdN ? t.kdSum / t.kdN : NaN;
    }
    return out;
  };

  D.vetoAnalysis = (ours, theirs, pool) => {
    const us = D.teamMapStats(ours, pool);
    const them = D.teamMapStats(theirs, pool);
    const rows = pool.map((key) => ({
      key,
      us: us[key],
      them: them[key],
      delta: us[key].smooth - them[key].smooth,
    }));
    rows.sort((a, b) => b.delta - a.delta);
    const picks = rows.filter((r) => r.delta > 2).slice(0, 2).map((r) => r.key);
    const bans = rows.filter((r) => r.delta < -2).slice(-2).reverse().map((r) => r.key);
    // Карта, на которой соперник почти не играет, — вероятный пермабан
    const theirBan = [...rows].sort((a, b) => a.them.matches - b.them.matches)[0]?.key;
    for (const r of rows) {
      r.verdict = picks.includes(r.key) ? 'pick' : bans.includes(r.key) ? 'ban' : 'neutral';
    }
    return { rows, picks, bans, theirBan };
  };
})();
