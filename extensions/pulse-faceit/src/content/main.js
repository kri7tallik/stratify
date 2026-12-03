// Точка входа: грузим настройки, включаем тему, панель, QoL и роутер.
(() => {
  const P = globalThis.Pulse;
  const { esc, ui } = P;

  function home() {
    const noKey = !P.settings.apiKey;
    ui.show({
      kind: 'home',
      title: 'Pulse',
      sub: 'FACEIT, но лучше',
      render: () => `
        ${noKey ? `<div class="state err"><div class="state-title">Добавь API-ключ</div>
          <div>Без него статистика не загрузится. Ключ бесплатный: developers.faceit.com → App Studio → API Keys.</div>
          <button class="btn" data-act="ui:settings">Открыть настройки</button></div>` : ''}
        <form class="search" data-act="home:search">
          <input name="nick" placeholder="Ник игрока" autocomplete="off" spellcheck="false" value="${esc(P.settings.myNickname)}">
          <button class="btn">Найти</button>
        </form>
        <div class="card how">
          <div><b>Матч-рум</b> — статы всех 10 игроков, шанс по ELO и подсказки для вето.</div>
          <div><b>Профиль</b> — форма, график K/D, карты и последние матчи.</div>
          <div><b>Alt+P</b> — показать / скрыть панель.</div>
        </div>`,
      actions: {
        'home:search': (form) => {
          const nick = new FormData(form).get('nick')?.toString().trim();
          if (nick) P.profile.show(nick, { back: home });
        },
      },
    });
  }

  function onRoute(r) {
    if (r.name === 'room' && P.settings.featMatchroom) {
      P.matchroom.load(r.matchId);
      if (P.settings.autoOpenRoom && !P.settings.drawerOpen) ui.setOpen(true);
    } else if (r.name === 'profile' && P.settings.featProfile) {
      P.profile.show(r.nickname);
    } else {
      home();
    }
  }

  async function boot() {
    await P.loadSettings();
    ui.mount();
    P.theme.apply();
    P.theme.guard();
    P.levels.start();
    P.wallpaper.render();
    P.qol.start();

    P.on('route', onRoute);
    P.on('settings', (changes) => {
      const keys = Object.keys(changes);
      if (keys.some((k) => P.theme.KEYS.includes(k))) P.theme.apply();
      if (keys.some((k) => P.levels.KEYS.includes(k))) P.levels.apply();
      if (keys.some((k) => P.wallpaper.KEYS.includes(k))) P.wallpaper.render();
      if (keys.includes('drawerOpen')) ui.applyOpen();
      if (keys.includes('myNickname')) P.matchroom.refreshMine();
      if (keys.some((k) => k.startsWith('feat') || k === 'apiKey' || k === 'statsDepth')) onRoute(P.route);
    });

    P.startRouter();
  }

  boot().catch((err) => console.error('[Pulse] boot failed', err));
})();
