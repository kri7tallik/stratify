// Обои FACEIT: своя картинка, GIF или видео на фоне сайта.
// Файл хранится в storage.local как data: URL — CSP FACEIT блокирует внешние ссылки, а data: пропускает.
(() => {
  const P = globalThis.Pulse;

  const STYLE_ID = 'pulse-wallpaper-style';
  const KEYS = ['bgEnabled', 'bgSource', 'bgKind', 'bgDim', 'bgBlur', 'bgUiAlpha', 'bgPos',
    'themeEnabled', 'surface', 'themePreset', 'accent'];

  let layer = null;
  let media = null;
  let shade = null;
  let shownSrc = '';

  const safeSrc = (s) => (/^data:(image|video)\//i.test(s || '') ? s : '');
  const isVideo = (src, kind) => kind === 'video' || /^data:video\//i.test(src);

  function buildCss() {
    const t = P.clamp(Number(P.settings.bgUiAlpha) || 0, 0, 90);
    const keep = 100 - t;
    const { levels, grays } = P.theme.surfaceBase();
    const see = (c) => `color-mix(in srgb, ${c} ${keep}%, transparent)`;
    return `
html[data-pulse-wall]:root{
  ${levels.map((c, i) => `--f-surface-level-${i}:${see(c)};`).join('\n  ')}
  ${Object.entries(grays).map(([k, c]) => `--f-palette-gray-${k}:${see(c)};`).join('\n  ')}
}
html[data-pulse-wall]{background:#000!important}
html[data-pulse-wall] body{background:transparent!important}
html[data-pulse-wall] [data-pulse-see]{background-color:transparent!important}
html[data-pulse-wall] [data-pulse-bar]{background-color:rgba(8,8,10,${(0.35 + keep / 250).toFixed(2)})!important;
  backdrop-filter:blur(16px) saturate(1.4)!important;-webkit-backdrop-filter:blur(16px) saturate(1.4)!important}`;
  }

  // --- Поиск сплошных слоёв, которые закрывают обои ---
  // Часть обёрток FACEIT залита цветом прямо в коде, мимо токенов. Ищем их по сетке точек экрана:
  // крупные тёмные однотонные слои делаем прозрачными, широкие полосы сверху (шапку) — стеклянными.
  let scanQueued = false;

  function isSolidDark(color) {
    const m = color.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
    if (!m) return false;
    const [r, g, b] = [+m[1], +m[2], +m[3]];
    const a = m[4] === undefined ? 1 : +m[4];
    return a > 0.95 && Math.max(r, g, b) <= 45 && Math.max(r, g, b) - Math.min(r, g, b) <= 14;
  }

  function scanLayers() {
    scanQueued = false;
    if (!document.documentElement.hasAttribute('data-pulse-wall')) return;
    const vw = innerWidth;
    const vh = innerHeight;
    const points = [];
    for (let gx = 1; gx <= 4; gx++) {
      points.push([(vw * gx) / 5, 24]); // полоса шапки
      for (let gy = 1; gy <= 3; gy++) points.push([(vw * gx) / 5, (vh * gy) / 4]);
    }
    for (const [x, y] of points) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (el === document.documentElement || el === document.body) continue;
        if (el.hasAttribute('data-pulse-see') || el.hasAttribute('data-pulse-bar') || el.closest('pulse-root, pulse-wallpaper')) continue;
        if (!isSolidDark(getComputedStyle(el).backgroundColor)) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= vw * 0.9 && r.height <= 140 && r.top <= 4) el.setAttribute('data-pulse-bar', '');
        else if (r.width * r.height >= vw * vh * 0.3) el.setAttribute('data-pulse-see', '');
      }
    }
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(() => requestAnimationFrame(scanLayers), 500);
  }

  new MutationObserver(queueScan).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('resize', queueScan, { passive: true });
  addEventListener('scroll', queueScan, { passive: true });

  function ensureLayer() {
    if (layer?.isConnected) return;
    layer = document.createElement('pulse-wallpaper');
    layer.setAttribute('aria-hidden', 'true');
    // z-index:-1 в корневом контексте — под всем содержимым страницы, но над фоном холста
    layer.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;display:block;background:#000';
    document.documentElement.appendChild(layer);
    shownSrc = '';
  }

  function mountMedia(src, video) {
    layer.textContent = '';
    if (video) {
      media = document.createElement('video');
      Object.assign(media, { muted: true, loop: true, autoplay: true, playsInline: true, src });
      media.setAttribute('muted', '');
      media.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
      media.play?.().catch(() => {});
    } else {
      media = document.createElement('div');
      media.style.cssText = 'position:absolute;inset:0;background-size:cover;background-repeat:no-repeat';
      media.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
    }
    shade = document.createElement('div');
    shade.style.cssText = 'position:absolute;inset:0';
    layer.append(media, shade);
    shownSrc = src;
  }

  function render() {
    const s = P.settings;
    const src = safeSrc(s.bgSource);
    const on = !!(s.bgEnabled && src);
    document.documentElement.toggleAttribute('data-pulse-wall', on);

    let st = document.getElementById(STYLE_ID);
    if (!on) {
      st?.remove();
      layer?.remove();
      layer = null;
      shownSrc = '';
      return;
    }
    if (!st) {
      st = document.createElement('style');
      st.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(st);
    }
    st.textContent = buildCss();

    ensureLayer();
    const video = isVideo(src, s.bgKind);
    if (src !== shownSrc) mountMedia(src, video);

    const pos = s.bgPos || 'center';
    if (video) media.style.objectPosition = pos;
    else media.style.backgroundPosition = pos;

    const blur = P.clamp(Number(s.bgBlur) || 0, 0, 30);
    media.style.filter = blur ? `blur(${blur}px)` : '';
    media.style.transform = blur ? 'scale(1.08)' : '';

    const dim = P.clamp(Number(s.bgDim) || 0, 0, 95) / 100;
    shade.style.background = `radial-gradient(130% 100% at 50% 35%, rgba(0,0,0,${(dim * 0.75).toFixed(3)}), rgba(0,0,0,${Math.min(1, dim * 1.2).toFixed(3)}))`;
    queueScan();
  }

  // Видео не крутится в фоновой вкладке — экономим CPU
  document.addEventListener('visibilitychange', () => {
    if (!(media instanceof HTMLVideoElement)) return;
    if (document.hidden) media.pause();
    else media.play().catch(() => {});
  });

  P.wallpaper = { render, KEYS };
})();
