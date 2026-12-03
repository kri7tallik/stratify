// Значки уровней Pulse, стиль «Аура»: тёмный полупрозрачный диск, тонкое неоновое кольцо
// и мягкое свечение вокруг (у 8–10 пульсирует, у 10 быстрее).
// Плюс подмена значков уровней на сайте FACEIT (svg.SkillIcon) через CSS-фон — без вмешательства в React.
(() => {
  const P = globalThis.Pulse;

  const STYLE_ID = 'pulse-levels';
  const SEL = 'svg[class*="SkillIcon"]';

  function tierOf(lvl) {
    if (lvl >= 10) return 4;
    if (lvl >= 8) return 3;
    if (lvl >= 4) return 2;
    return 1;
  }

  // Возвращает SVG-строку значка. animated — пульсация свечения у 8–10.
  function svg(level, { animated = true } = {}) {
    const lvl = Math.max(0, Math.min(10, Math.round(Number(level) || 0)));
    const c = P.levelColor(lvl || 1);
    const tier = tierOf(lvl);
    const id = `pl${lvl}`;
    const label = lvl || '?';
    const ten = lvl >= 10;
    const hot = tier >= 3;
    const pulse = hot && animated
      ? `<animate attributeName="opacity" values="1;.45;1" dur="${ten ? 1.4 : 2.4}s" repeatCount="indefinite"/>`
      : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" class="plvl" aria-label="Уровень ${label}">
  <defs>
    <radialGradient id="${id}a" cx=".5" cy=".5" r=".5">
      <stop offset=".6" stop-color="${c}" stop-opacity="${hot ? 0.5 : 0.4}"/>
      <stop offset="1" stop-color="${c}" stop-opacity="0"/>
    </radialGradient>
    <filter id="${id}g" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="1" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <circle cx="16" cy="16" r="${hot ? 16 : 14.5}" fill="url(#${id}a)">${pulse}</circle>
  <circle cx="16" cy="16" r="10.8" fill="#0e0e12" fill-opacity=".55"/>
  <circle cx="16" cy="16" r="10.8" fill="none" stroke="${c}" stroke-width="1.1" filter="url(#${id}g)"/>
  <text x="16" y="20.4" text-anchor="middle" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-weight="900" font-size="${ten ? 9.6 : 12}" letter-spacing="${ten ? -0.5 : 0}" fill="#fff" filter="url(#${id}g)">${label}</text>
</svg>`;
  }

  const dataUri = (lvl) => `url("data:image/svg+xml,${encodeURIComponent(svg(lvl))}")`;

  // --- подмена на сайте ---
  let queued = false;

  function buildCss() {
    let css = `
html[data-pulse-levels] ${SEL}[data-pulse-lvl]{background:center/contain no-repeat;overflow:visible}
html[data-pulse-levels] ${SEL}[data-pulse-lvl] > *{visibility:hidden}`;
    for (let l = 1; l <= 10; l++) {
      css += `\nhtml[data-pulse-levels] ${SEL}[data-pulse-lvl="${l}"]{background-image:${dataUri(l)}}`;
    }
    return css;
  }

  function scan() {
    queued = false;
    for (const el of document.querySelectorAll(`${SEL}:not([data-pulse-lvl])`)) {
      const title = el.querySelector('title')?.textContent || el.getAttribute('aria-label') || '';
      const m = title.match(/\d+/);
      // «?» / без уровня — оставляем оригинал, но помечаем, чтобы не сканировать снова
      el.setAttribute('data-pulse-lvl', m ? String(Math.min(10, Number(m[0]))) : 'x');
    }
  }

  function queue() {
    if (queued) return;
    queued = true;
    setTimeout(() => requestAnimationFrame(scan), 250);
  }

  function apply() {
    const on = !!P.settings.levelBadges;
    document.documentElement.toggleAttribute('data-pulse-levels', on);
    if (on && !document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = buildCss();
      (document.head || document.documentElement).appendChild(st);
    }
    if (on) queue();
  }

  function start() {
    apply();
    new MutationObserver((muts) => {
      for (const m of muts) {
        // React переиспользует svg с другим уровнем — сбрасываем пометку
        if (m.type === 'characterData' || m.type === 'attributes') {
          const svgEl = (m.target.parentElement || m.target).closest?.(SEL);
          svgEl?.removeAttribute('data-pulse-lvl');
        }
      }
      if (P.settings.levelBadges) queue();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  P.levels = { svg, dataUri, apply, start, KEYS: ['levelBadges'] };
})();
