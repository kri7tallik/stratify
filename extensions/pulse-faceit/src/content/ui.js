// Выдвижная панель Pulse. Живёт в Shadow DOM, поэтому стили FACEIT её не ломают и наоборот.
(() => {
  const P = globalThis.Pulse;
  const { esc } = P;

  const LOGO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="ecg" pathLength="100" d="M2 12h4l2.5-6 4 13 3-9 1.5 2H22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICON = {
    refresh: `<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    gear: `<svg viewBox="0 0 24 24"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
    close: `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  };
  P.ICON = ICON;

  let host, root, panel, bodyEl, titleEl, subEl, tabsEl, toastEl;
  let view = null;
  let renderQueued = false;
  let toastTimer = 0;
  let enterTimer = 0;

  function mount() {
    if (host?.isConnected) return;
    host = document.createElement('pulse-root');
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>:host{all:initial}.wrap{visibility:hidden}</style>
      <link rel="stylesheet" href="${P.ext.runtime.getURL('src/content/panel.css')}?v=${P.ext.runtime.getManifest?.().version || 'dev'}-${Date.now()}">
      <div class="wrap">
        <button class="handle" data-act="ui:toggle" title="Pulse (Alt+P)">
          <span class="handle-logo">${LOGO}</span><span class="handle-text">PULSE</span>
        </button>
        <aside class="panel" aria-label="Pulse">
          <div class="glow"></div><div class="noise"></div>
          <header class="head">
            <div class="brand"><span class="brand-logo">${LOGO}</span></div>
            <div class="head-text"><div class="title"></div><div class="sub"></div></div>
            <div class="head-btns">
              <button class="ibtn" data-act="ui:refresh" title="Обновить">${ICON.refresh}</button>
              <button class="ibtn" data-act="ui:settings" title="Настройки">${ICON.gear}</button>
              <button class="ibtn" data-act="ui:toggle" title="Скрыть (Alt+P)">${ICON.close}</button>
            </div>
          </header>
          <nav class="tabs"></nav>
          <div class="body"></div>
        </aside>
        <div class="toast" role="status"></div>
      </div>`;
    root.querySelector('link').addEventListener('load', () => {
      root.querySelector('.wrap').style.visibility = 'visible';
    });
    panel = root.querySelector('.panel');
    bodyEl = root.querySelector('.body');
    titleEl = root.querySelector('.title');
    subEl = root.querySelector('.sub');
    tabsEl = root.querySelector('.tabs');
    toastEl = root.querySelector('.toast');
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    (document.documentElement || document.body).appendChild(host);
    applyOpen();
  }

  function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    e.preventDefault();
    if (act === 'ui:toggle') return toggle();
    if (act === 'ui:settings') return P.openOptions();
    if (act === 'ui:refresh') {
      P.ext.runtime.sendMessage({ type: 'clearCache' });
      return view?.onRefresh?.();
    }
    if (act === 'ui:tab') {
      if (!view) return;
      view.tab = el.dataset.tab;
      return update();
    }
    view?.actions?.[act]?.(el, e);
  }

  function onSubmit(e) {
    const form = e.target.closest('form[data-act]');
    if (!form) return;
    e.preventDefault();
    view?.actions?.[form.dataset.act]?.(form, e);
  }

  function applyOpen() {
    host?.classList.toggle('open', !!P.settings.drawerOpen);
    panel?.classList.toggle('open', !!P.settings.drawerOpen);
    root?.querySelector('.handle')?.classList.toggle('hidden', !!P.settings.drawerOpen);
  }

  function setOpen(v) {
    P.settings.drawerOpen = v;
    P.saveSetting('drawerOpen', v);
    applyOpen();
  }
  const toggle = () => setOpen(!P.settings.drawerOpen);

  function renderNow() {
    renderQueued = false;
    if (!view || !bodyEl) return;
    titleEl.textContent = view.title || 'Pulse';
    subEl.textContent = view.sub || '';
    const tabs = view.tabs || [];
    tabsEl.hidden = !tabs.length;
    tabsEl.innerHTML = tabs
      .map((t) => `<button class="tab ${t.id === view.tab ? 'on' : ''}" data-act="ui:tab" data-tab="${esc(t.id)}">${esc(t.label)}</button>`)
      .join('');
    const scroll = bodyEl.scrollTop;
    bodyEl.innerHTML = view.render(view.tab);
    bodyEl.scrollTop = scroll;
  }

  function update() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(renderNow);
  }

  function show(v) {
    mount();
    const sameKind = view && v.kind && view.kind === v.kind;
    if (!v.tab) v.tab = (sameKind ? view.tab : null) || v.tabs?.[0]?.id;
    view = v;
    if (bodyEl && !sameKind) {
      bodyEl.scrollTop = 0;
      // Анимация появления только при смене экрана, а не на каждом перерендере
      bodyEl.classList.add('enter');
      clearTimeout(enterTimer);
      enterTimer = setTimeout(() => bodyEl.classList.remove('enter'), 900);
    }
    update();
  }

  function setAccent(a, b) {
    mount();
    host.style.setProperty('--pa', a);
    host.style.setProperty('--pb', b);
  }

  function toast(text) {
    mount();
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // Общие блоки разметки
  const loading = (text = 'Загружаю статистику…') =>
    `<div class="state"><div class="spinner"></div><div>${esc(text)}</div></div>`;

  const errorBox = (err) => {
    const needKey = err?.status === 401 || err?.status === 403;
    return `<div class="state err">
      <div class="state-title">${needKey ? 'Нужен API-ключ' : 'Что-то пошло не так'}</div>
      <div>${esc(err?.message || err)}</div>
      ${needKey
        ? `<p class="muted">Ключ бесплатный: developers.faceit.com → App Studio → API Keys → Server-side.</p>
           <button class="btn" data-act="ui:settings">Открыть настройки</button>`
        : `<button class="btn" data-act="ui:refresh">Попробовать снова</button>`}
    </div>`;
  };

  // Значок уровня Pulse (шестигранник)
  const levelBadge = (lvl, size = '', elo) => {
    const l = Number.isFinite(lvl) ? lvl : 0;
    const tip = Number.isFinite(elo) ? `Уровень ${l} · ${Math.round(elo)} ELO` : `Уровень ${l || '?'}`;
    return `<span class="lvl ${size}" style="--lc:${P.levelColor(l)}" title="${tip}">${P.levels.svg(l)}</span>`;
  };

  // Тонкая полоска прогресса ELO до следующего уровня
  const eloBar = (elo) => {
    if (!Number.isFinite(elo)) return '';
    const pr = P.levelProgress(elo);
    const tip = pr.next ? `до ${pr.lvl + 1} уровня: ${Math.round(pr.toNext)} ELO` : 'максимальный уровень';
    return `<span class="elobar" title="${tip}" style="--lc:${P.levelColor(pr.lvl)}"><i style="width:${(pr.ratio * 100).toFixed(1)}%"></i></span>`;
  };

  const hue = (s) => {
    let h = 0;
    for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return h;
  };

  const avatar = (url, nick, size = '') =>
    url
      ? `<img class="ava ${size}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="ava ${size} ava-empty" style="--h:${hue(nick)}">${esc((nick || '?')[0].toUpperCase())}</span>`;

  const formDots = (games, n = 5) =>
    `<span class="form">${games
      .slice(0, n)
      .map((g) => `<i class="${g.win ? 'w' : 'l'}" title="${esc(P.mapName(g.map))} ${esc(g.score)}"></i>`)
      .join('')}</span>`;

  const kdClass = (kd) => (!Number.isFinite(kd) ? '' : kd >= 1.15 ? 'good' : kd < 0.9 ? 'bad' : '');

  P.ui = { mount, show, update, toggle, setOpen, applyOpen, setAccent, toast, loading, errorBox, levelBadge, eloBar, avatar, formDots, kdClass, LOGO };

  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') {
      e.preventDefault();
      toggle();
    }
  });
})();
