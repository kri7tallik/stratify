// Профиль игрока: ELO-прогресс, форма, график K/D, карты, последние матчи.
(() => {
  const P = globalThis.Pulse;
  const { esc, fmt, pct, int, ui } = P;

  let state = null;
  let token = 0;

  async function show(nickname, opts = {}) {
    const my = ++token;
    state = { nickname, bundle: null, err: null, back: opts.back || null };
    render();
    try {
      const p = await P.data.playerByNick(nickname);
      if (my !== token) return;
      const bundle = await P.data.playerBundle(p.player_id, P.settings.statsDepth);
      if (my !== token) return;
      state.bundle = bundle;
    } catch (err) {
      if (my !== token) return;
      state.err = err;
    }
    render();
  }

  function ago(ts) {
    if (!ts) return '';
    const ms = ts < 1e12 ? ts * 1000 : ts;
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 60) return `${Math.max(m, 1)} мин`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h} ч`;
    return `${Math.round(h / 24)} дн`;
  }

  function ring(prog, lvl) {
    const R = 30;
    const C = 2 * Math.PI * R;
    const color = P.levelColor(lvl);
    return `<div class="ringwrap" style="--lc:${color}">
      <svg class="ring" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r="${R}" class="ring-bg"/>
        <circle cx="36" cy="36" r="${R}" class="ring-fg" style="stroke:${color};stroke-dasharray:${C};stroke-dashoffset:${C * (1 - prog.ratio)}"/>
      </svg>
      <span class="ring-badge">${P.levels.svg(lvl)}</span>
    </div>`;
  }

  function kdChart(games) {
    const gs = [...games].reverse(); // старые слева
    if (!gs.length) return '';
    const W = 372;
    const H = 120;
    const pad = 4;
    const max = Math.max(2, ...gs.map((g) => g.kd || 0));
    const bw = (W - pad * 2) / gs.length;
    const y = (v) => H - 14 - (v / max) * (H - 24);
    const bars = gs
      .map((g, i) => {
        const v = Number.isFinite(g.kd) ? g.kd : 0;
        const x = pad + i * bw + bw * 0.15;
        const top = y(v);
        return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${(H - 14 - top).toFixed(1)}" rx="2" class="${g.win ? 'bw' : 'bl'}"><title>${esc(P.mapName(g.map))} ${esc(g.score)} · K/D ${fmt(g.kd)}</title></rect>`;
      })
      .join('');
    const avg = P.mean(gs.map((g) => g.kd));
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="0" x2="${W}" y1="${y(1)}" y2="${y(1)}" class="ref"/>
      <text x="${W - 2}" y="${y(1) - 3}" text-anchor="end" class="ref-t">1.0</text>
      ${bars}
      ${Number.isFinite(avg) ? `<line x1="0" x2="${W}" y1="${y(avg)}" y2="${y(avg)}" class="avg"/><text x="2" y="${y(avg) - 3}" class="avg-t">ср. ${fmt(avg)}</text>` : ''}
      <text x="2" y="${H - 2}" class="axis-t">← старее</text>
      <text x="${W - 2}" y="${H - 2}" text-anchor="end" class="axis-t">новее →</text>
    </svg>`;
  }

  function statTile(label, value, cls = '') {
    return `<div class="tile ${cls}"><div class="tile-v">${value}</div><div class="tile-l">${esc(label)}</div></div>`;
  }

  function renderBody() {
    if (state.err) return ui.errorBox(state.err);
    if (!state.bundle) return ui.loading(`Ищу ${state.nickname}…`);
    const { profile: pr, lifetime: L, recent: r, tags } = state.bundle;
    const prog = P.levelProgress(pr.elo);
    const lang = location.pathname.split('/')[1] || 'ru';
    const back = state.back ? `<button class="back" data-act="pf:back">← Назад</button>` : '';

    const hero = `<div class="hero">
      ${ui.avatar(pr.avatar, pr.nickname, 'lg')}
      <div class="hero-main">
        <div class="hero-nick">${esc(pr.nickname)} ${pr.country ? `<span class="country">${esc(pr.country.toUpperCase())}</span>` : ''}</div>
        <div class="hero-elo"><b>${int(pr.elo)}</b> ELO</div>
        <div class="hero-next">${prog.next ? `до ${prog.lvl + 1} уровня: <b>${int(prog.toNext)}</b>` : 'максимальный уровень'}</div>
        <div class="tags">${(tags || []).map((t) => `<span class="tag ${t.c}" title="${esc(t.tip)}">${esc(t.t)}</span>`).join('')}</div>
      </div>
      ${ring(prog, pr.level)}
    </div>`;

    const life = L
      ? `<h3>За всё время</h3><div class="tiles">
          ${statTile('матчей', int(L.matches))}
          ${statTile('винрейт', pct(L.wr))}
          ${statTile('K/D', fmt(L.kd), ui.kdClass(L.kd))}
          ${statTile('HS', pct(L.hs))}
          ${statTile('серия', int(L.streak))}
          ${statTile('рекорд серии', int(L.longest))}
        </div>`
      : '';

    const form = r?.n
      ? `<h3>Форма · последние ${r.n}</h3>
        <div class="tiles">
          ${statTile('K/D', fmt(r.kd), ui.kdClass(r.kd))}
          ${statTile('ADR', fmt(r.adr, 0))}
          ${statTile('HS', pct(r.hs))}
          ${statTile('винрейт', pct(r.wr))}
          ${statTile('килов', fmt(r.avgKills, 1))}
          ${statTile('K/R', fmt(r.kr))}
        </div>
        <div class="card">${kdChart(r.games)}</div>`
      : '';

    const maps = L?.maps?.length
      ? `<h3>Карты</h3><div class="card maplist">${L.maps
          .slice(0, 9)
          .map((m) => `<div class="ml-row">
            <span class="ml-name">${esc(P.mapName(m.label))}</span>
            <span class="ml-n">${int(m.matches)}</span>
            <span class="ml-bar"><i style="width:${P.clamp(m.wr || 0, 0, 100)}%" class="${m.wr >= 52 ? 'good' : m.wr < 48 ? 'bad' : ''}"></i></span>
            <span class="ml-wr">${pct(m.wr)}</span>
            <span class="ml-kd ${ui.kdClass(m.kd)}">${fmt(m.kd)}</span>
          </div>`)
          .join('')}</div>`
      : '';

    const matches = r?.games?.length
      ? `<h3>Последние матчи</h3><div class="card mlist">${r.games
          .slice(0, 10)
          .map((g) => `<a class="mrow ${g.win ? 'w' : 'l'}" href="/${esc(lang)}/cs2/room/${encodeURIComponent(g.matchId)}" target="_top">
            <span class="mrow-map">${esc(P.mapName(g.map))}</span>
            <span class="mrow-score">${esc(g.score)}</span>
            <span class="mrow-kda">${int(g.kills)}-${int(g.deaths)}-${int(g.assists)}</span>
            <span class="mrow-kd ${ui.kdClass(g.kd)}">${fmt(g.kd)}</span>
            <span class="mrow-adr">${fmt(g.adr, 0)}</span>
            <span class="mrow-ago">${ago(g.at)}</span>
          </a>`)
          .join('')}</div>`
      : '';

    return `${back}${hero}${form}${life}${maps}${matches}`;
  }

  function render() {
    ui.show({
      kind: 'profile',
      title: 'Профиль',
      sub: state.nickname,
      render: renderBody,
      onRefresh: () => show(state.nickname, { back: state.back }),
      actions: { 'pf:back': () => state.back?.() },
    });
  }

  P.profile = { show };
})();
