// Матч-рум: статы всех 10 игроков + анализ карт для вето.
(() => {
  const P = globalThis.Pulse;
  const { esc, fmt, pct, int, mean, ui } = P;

  let state = null;
  let token = 0;

  P.cssUrl = (url) => {
    if (!/^https:\/\//i.test(url || '')) return 'none';
    return `url("${String(url).replace(/["'()\\\s<>]/g, (c) => encodeURIComponent(c))}")`;
  };

  function poolFrom(match) {
    const ents = match?.voting?.map?.entities;
    let pool;
    if (Array.isArray(ents) && ents.length) {
      pool = ents.map((e) => ({
        key: P.mapKey(e.game_map_id || e.class_name || e.name),
        name: e.name || P.mapName(e.game_map_id),
        img: e.image_sm || e.image_lg || '',
        guid: e.guid || e.game_map_id || e.name,
      }));
    } else {
      pool = globalThis.PulseConfig.DEFAULT_POOL.map((id) => ({ key: P.mapKey(id), name: P.mapName(id), img: '', guid: id }));
    }
    const picks = match?.voting?.map?.pick || [];
    const picked = pool.filter((m) => picks.includes(m.guid) || picks.includes(m.name)).map((m) => m.key);
    return { maps: pool.filter((m) => m.key), picked };
  }

  function detectMine() {
    const me = (P.settings.myNickname || '').trim().toLowerCase();
    if (me) {
      for (const t of state.teams) {
        if (t.roster.some((p) => (p.nickname || '').toLowerCase() === me)) return { fid: t.fid, auto: true };
      }
    }
    return { fid: 'faction1', auto: false };
  }

  async function load(matchId) {
    const my = ++token;
    state = { matchId, match: null, err: null, teams: [], bundles: {}, failed: {}, mine: null, pool: null };
    show();
    try {
      const match = await P.data.match(matchId);
      if (my !== token) return;
      state.match = match;
      state.teams = ['faction1', 'faction2'].map((fid, i) => {
        const t = match?.teams?.[fid] || {};
        return {
          fid,
          name: t.name || `Team ${i ? 'B' : 'A'}`,
          roster: (t.roster || t.players || []).map((p) => ({
            id: p.player_id,
            nickname: p.nickname,
            avatar: p.avatar,
            level: Number(p.game_skill_level),
          })),
        };
      });
      state.pool = poolFrom(match);
      state.mine = detectMine();
      show();

      const ids = state.teams.flatMap((t) => t.roster.map((p) => p.id)).filter(Boolean);
      await Promise.all(
        ids.map(async (id) => {
          try {
            const b = await P.data.playerBundle(id, P.settings.statsDepth);
            if (my !== token) return;
            state.bundles[id] = b;
          } catch (err) {
            if (my !== token) return;
            state.failed[id] = err.message;
          }
          ui.update();
        }),
      );
    } catch (err) {
      if (my !== token) return;
      state.err = err;
      show();
    }
  }

  function loadedCount() {
    const total = state.teams.reduce((a, t) => a + t.roster.length, 0);
    const done = Object.keys(state.bundles).length + Object.keys(state.failed).length;
    return { done, total };
  }

  function teamBundles(team) {
    return team.roster.map((p) => state.bundles[p.id]).filter(Boolean);
  }

  function teamAvg(team) {
    const bs = teamBundles(team);
    return {
      elo: mean(bs.map((b) => b.profile.elo)),
      kd: mean(bs.map((b) => b.recent?.kd)),
      adr: mean(bs.map((b) => b.recent?.adr)),
    };
  }

  // ---------- вкладка «Составы» ----------
  function playerRow(p, isCarry, idx) {
    const b = state.bundles[p.id];
    const failed = state.failed[p.id];
    const lvl = b?.profile.level ?? p.level;
    const r = b?.recent;
    const L = b?.lifetime;
    const tags = [...(b?.tags || [])];
    if (isCarry) tags.unshift({ t: 'CARRY', c: 'accent', tip: 'Лучший K/D команды за последние матчи' });

    const chips = b
      ? `<span class="chip ${ui.kdClass(r?.kd)}"><b>${fmt(r?.kd)}</b>K/D</span>
         <span class="chip"><b>${fmt(r?.adr, 0)}</b>ADR</span>
         <span class="chip"><b>${pct(r?.hs)}</b>HS</span>
         <span class="chip"><b>${pct(r?.wr)}</b>WR</span>
         <span class="chip dim" title="Всего матчей"><b>${int(L?.matches)}</b>игр</span>`
      : failed
        ? `<span class="chip bad">${esc(failed)}</span>`
        : `<span class="skel w60"></span><span class="skel w40"></span>`;

    return `<div class="prow ${isCarry ? 'carry' : ''}" style="--i:${idx}">
      <div class="prow-ava">${ui.avatar(b?.profile.avatar || p.avatar, p.nickname)}${ui.levelBadge(lvl, 'sm', b?.profile.elo)}</div>
      <div class="prow-main">
        <div class="prow-top">
          <button class="nick" data-act="mr:peek" data-nick="${esc(p.nickname)}">${esc(p.nickname)}</button>
          ${tags.map((t) => `<span class="tag ${t.c}" title="${esc(t.tip)}">${esc(t.t)}</span>`).join('')}
          <span class="elo">${b ? `${int(b.profile.elo)}${ui.eloBar(b.profile.elo)}` : ''}</span>
        </div>
        <div class="chips">${chips}</div>
      </div>
      <div class="prow-form">${r ? ui.formDots(r.games) : ''}</div>
    </div>`;
  }

  function teamBlock(team, side) {
    const bs = teamBundles(team);
    let carryId = null;
    let best = 1.1;
    for (const p of team.roster) {
      const kd = state.bundles[p.id]?.recent?.kd;
      if (kd > best) {
        best = kd;
        carryId = p.id;
      }
    }
    const avg = teamAvg(team);
    const isMine = state.mine?.fid === team.fid;
    const offset = side === 'a' ? 0 : 5;
    return `<section class="team ${side} ${isMine ? 'mine' : 'theirs'}">
      <div class="team-head">
        <div class="team-name">${esc(team.name)}${isMine ? '<span class="tag accent">МЫ</span>' : ''}</div>
        <div class="team-meta">${bs.length ? `<span>ELO <b>${int(avg.elo)}</b></span><span>K/D <b>${fmt(avg.kd)}</b></span><span>ADR <b>${fmt(avg.adr, 0)}</b></span>` : ''}</div>
      </div>
      ${team.roster.map((p, i) => playerRow(p, p.id === carryId, offset + i)).join('')}
    </section>`;
  }

  function versusCard() {
    const [a, b] = state.teams;
    const ea = teamAvg(a).elo;
    const eb = teamAvg(b).elo;
    const ok = Number.isFinite(ea) && Number.isFinite(eb);
    const chance = ok ? P.winChance(ea, eb) : 0.5;
    const pA = Math.round(chance * 100);
    const mineA = state.mine?.fid === a.fid;
    return `<div class="vs ${mineA ? 'mine-a' : 'mine-b'}">
      <div class="vs-side"><div class="vs-name">${esc(a.name)}</div><div class="vs-elo">${ok ? int(ea) : '…'}</div></div>
      <div class="vs-mid">
        <div class="vs-label">шанс по ELO</div>
        <div class="vs-bar"><i style="width:${pA}%"></i></div>
        <div class="vs-pct"><span>${ok ? pA + '%' : '—'}</span><span>${ok ? 100 - pA + '%' : '—'}</span></div>
      </div>
      <div class="vs-side r"><div class="vs-name">${esc(b.name)}</div><div class="vs-elo">${ok ? int(eb) : '…'}</div></div>
    </div>`;
  }

  function connectBox() {
    const c = P.qol?.connect;
    if (!c) return '';
    return `<div class="connect">
      <code>${esc(c)}</code>
      <button class="btn sm" data-act="mr:copy">Скопировать</button>
    </div>`;
  }

  function renderTeams() {
    const { done, total } = loadedCount();
    const progress = done < total ? `<div class="progress"><i style="width:${(done / total) * 100}%"></i></div>` : '';
    return `${progress}${connectBox()}${versusCard()}${teamBlock(state.teams[0], 'a')}${teamBlock(state.teams[1], 'b')}`;
  }

  // ---------- вкладка «Вето» ----------
  function deltaBar(d) {
    const w = (P.clamp(Math.abs(d), 0, 25) / 25) * 50;
    const r = Math.round(d);
    const side = r > 0 ? 'pos' : r < 0 ? 'neg' : 'zero';
    return `<div class="delta ${side}">
      <div class="delta-track"><i style="width:${w}%"></i></div>
      <span>${r > 0 ? '+' : ''}${r}</span>
    </div>`;
  }

  function sideStat(t) {
    return `<b>${t.matches ? pct(t.wr) : '—'}</b><small>${int(t.matches)} игр${Number.isFinite(t.kd) ? ` · K/D ${fmt(t.kd)}` : ''}</small>`;
  }

  function renderVeto() {
    const { done, total } = loadedCount();
    if (!total) return ui.loading();
    const mine = state.teams.find((t) => t.fid === state.mine.fid);
    const other = state.teams.find((t) => t.fid !== state.mine.fid);
    const pool = state.pool.maps;
    const an = P.data.vetoAnalysis(teamBundles(mine), teamBundles(other), pool.map((m) => m.key));
    const byKey = Object.fromEntries(pool.map((m) => [m.key, m]));
    const name = (k) => esc(byKey[k]?.name || P.mapName(k));

    const persp = `<div class="seg">
      <span class="seg-label">Мы играем за</span>
      ${state.teams
        .map((t) => `<button class="seg-btn ${t.fid === state.mine.fid ? 'on' : ''}" data-act="mr:persp" data-fid="${t.fid}">${esc(t.name)}</button>`)
        .join('')}
    </div>
    ${!state.mine.auto ? `<p class="hint">Укажи свой ник в настройках — команда определится сама.</p>` : ''}`;

    const summary = `<div class="advice">
      <div><span class="tag good">ПИК</span> ${an.picks.length ? an.picks.map(name).join(', ') : 'явного нет'}</div>
      <div><span class="tag bad">БАН</span> ${an.bans.length ? an.bans.map(name).join(', ') : 'явного нет'}</div>
      ${an.theirBan ? `<div><span class="tag dim">ИХ ПЕРМАБАН?</span> ${name(an.theirBan)} — меньше всего игр у соперника</div>` : ''}
    </div>`;

    const rows = an.rows
      .map((r, i) => {
        const m = byKey[r.key];
        const picked = state.pool.picked.includes(r.key);
        const verdict = { pick: 'ПИК', ban: 'БАН', neutral: '' }[r.verdict];
        const mapHue = [...r.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
        return `<div class="maprow v-${r.verdict} ${picked ? 'picked' : ''} ${m?.img ? '' : 'noimg'}" style="--img:${P.cssUrl(m?.img || '')};--mh:${mapHue};--i:${i}">
          <div class="map-head">
            <span class="map-name">${name(r.key)}</span>
            ${picked ? '<span class="tag accent">ВЫБРАНА</span>' : ''}
            ${verdict ? `<span class="verdict">${verdict}</span>` : ''}
          </div>
          <div class="map-cols">
            <div class="side us">${sideStat(r.us)}</div>
            ${deltaBar(r.delta)}
            <div class="side them">${sideStat(r.them)}</div>
          </div>
        </div>`;
      })
      .join('');

    const partial = done < total ? `<p class="hint">Данные ещё догружаются: ${done}/${total} игроков.</p>` : '';
    return `${persp}${partial}${summary}
      <div class="map-legend"><span>${esc(mine.name)}</span><span>разница</span><span>${esc(other.name)}</span></div>
      <div class="maps">${rows}</div>
      <p class="hint">Винрейт команды = сумма побед игроков на карте / сумма их матчей. Разница сглажена, чтобы 3 случайных матча не решали вето.</p>`;
  }

  function show() {
    const tabs = [{ id: 'teams', label: 'Составы' }];
    if (P.settings.featVeto) tabs.push({ id: 'veto', label: 'Вето' });
    const m = state.match;
    const sub = m
      ? [m.competition_name, m.status && String(m.status).toLowerCase()].filter(Boolean).join(' · ')
      : 'Загрузка матча…';
    ui.show({
      kind: 'room',
      title: 'Матч-рум',
      sub,
      tabs,
      tab: undefined,
      render(tab) {
        if (state.err) return ui.errorBox(state.err);
        if (!state.match) return ui.loading('Загружаю матч…');
        if (tab === 'veto' && P.settings.featVeto) return renderVeto();
        return renderTeams();
      },
      onRefresh: () => load(state.matchId),
      actions: {
        'mr:persp': (el) => {
          state.mine = { fid: el.dataset.fid, auto: state.mine.auto };
          ui.update();
        },
        'mr:peek': (el) => P.profile.show(el.dataset.nick, { back: () => show() }),
        'mr:copy': async () => {
          try {
            await navigator.clipboard.writeText(P.qol.connect);
            ui.toast('connect скопирован — вставь в консоль CS2');
          } catch {
            ui.toast('Не удалось скопировать');
          }
        },
      },
    });
  }

  P.matchroom = {
    load,
    reshow: () => state && show(),
    refreshMine: () => {
      if (!state?.teams?.length) return;
      state.mine = detectMine();
      ui.update();
    },
  };
})();
