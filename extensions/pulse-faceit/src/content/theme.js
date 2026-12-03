// Тема сайта. FACEIT построен на дизайн-токенах --f-* в :root — переопределяем их,
// поэтому перекрашивается весь интерфейс: кнопки, ссылки, вкладки, поверхности.
(() => {
  const P = globalThis.Pulse;
  const { PRESETS } = globalThis.PulseConfig;

  const STYLE_ID = 'pulse-theme';
  const R = 'html:root'; // специфичность выше, чем у :root сайта

  // Исходные поверхности FACEIT (уровни 0..4 и серые 60..100)
  const SURFACES = ['#060606', '#121212', '#1d1d1d', '#242424', '#2e2e2e'];
  const GRAYS = { 60: '#2e2e2e', 70: '#242424', 80: '#1d1d1d', 90: '#121212', 100: '#060606' };
  const OLED = ['#000000', '#08080a', '#0f0f12', '#16161a', '#1e1e23'];
  const OLED_GRAYS = { 60: '#1e1e23', 70: '#16161a', 80: '#0f0f12', 90: '#08080a', 100: '#000000' };

  const mix = (c, pct, base) => `color-mix(in srgb, ${c} ${pct}%, ${base})`;

  function hexA(hex, alpha) {
    const h = String(hex).replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
    const n = parseInt(full, 16);
    if (!Number.isFinite(n)) return `rgba(255,85,0,${alpha})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  function colors() {
    const preset = PRESETS[P.settings.themePreset] || PRESETS.ember;
    const a = /^#[0-9a-f]{6}$/i.test(P.settings.accent) ? P.settings.accent : preset.a;
    return { a, b: preset.b };
  }

  function recolorTokens(a) {
    const scale = {
      0: mix(a, 10, '#fff'), 10: mix(a, 22, '#fff'), 20: mix(a, 42, '#fff'), 30: mix(a, 62, '#fff'),
      40: mix(a, 82, '#fff'), 50: a, 60: mix(a, 88, '#000'), 70: mix(a, 76, '#000'),
      80: mix(a, 64, '#000'), 90: mix(a, 52, '#000'), 100: mix(a, 40, '#000'),
    };
    return `
  --f-core-primary-enabled:${a};
  --f-core-primary-active:${a};
  --f-core-primary-hover:${mix(a, 82, '#fff')};
  --f-core-primary-focused:${mix(a, 82, '#fff')};
  --f-core-primary-high:${mix(a, 24, 'transparent')};
  --f-core-primary-medium:${mix(a, 16, 'transparent')};
  --f-core-primary-low:${mix(a, 8, 'transparent')};
  --f-common-playing:${a};
  --f-focus-visible-outline:1px solid ${a};
  ${Object.entries(scale).map(([k, v]) => `--f-palette-orange-${k}:${v};`).join('\n  ')}`;
  }

  function surfaceTokens(a, mode) {
    if (mode === 'stock') return { css: '', body: '' };
    const oled = mode === 'oled';
    const lv = oled ? OLED : SURFACES;
    const gr = oled ? OLED_GRAYS : GRAYS;
    const tint = (c, i) => (oled ? c : mix(a, 3 + i, c)); // чем выше уровень, тем заметнее оттенок
    const css = `
  ${lv.map((c, i) => `--f-surface-level-${i}:${tint(c, i)};`).join('\n  ')}
  ${Object.entries(gr).map(([k, c], i) => `--f-palette-gray-${k}:${tint(c, 4 - i)};`).join('\n  ')}
  --f-interaction-hover:${mix(a, 10, 'rgba(241,241,241,.12)')};
  --f-interaction-focused:${mix(a, 8, 'rgba(241,241,241,.08)')};`;
    const body = oled ? '#000' : mix(a, 4, '#161616');
    return { css, body };
  }

  // Цвета поверхностей с учётом режима фона — нужны обоям, чтобы сделать их полупрозрачными
  function surfaceBase() {
    const { a } = colors();
    const mode = P.settings.themeEnabled ? P.settings.surface : 'stock';
    const oled = mode === 'oled';
    const lv = oled ? OLED : SURFACES;
    const gr = oled ? OLED_GRAYS : GRAYS;
    const tint = (c, i) => (mode === 'tinted' ? mix(a, 3 + i, c) : c);
    return {
      levels: lv.map((c, i) => tint(c, i)),
      grays: Object.fromEntries(Object.entries(gr).map(([k, c], i) => [k, tint(c, 4 - i)])),
    };
  }

  function buildCss() {
    const { a, b } = colors();
    const amb = P.clamp(Number(P.settings.ambient) || 0, 0, 100) / 100;
    const s = P.settings;
    const surf = surfaceTokens(a, s.surface);
    return `
${R}{
  --pulse-a:${a};--pulse-b:${b};accent-color:${a};
  ${s.siteRecolor ? recolorTokens(a) : ''}
  ${surf.css}
}
${surf.body ? `html body{background-color:${surf.body}!important}` : ''}
html{scrollbar-color:${hexA(a, 0.7)} transparent}
::selection{background:${hexA(a, 0.45)};color:#fff}
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:linear-gradient(180deg,${a},${b});border-radius:99px;border:3px solid transparent;background-clip:padding-box}
:focus-visible{outline:2px solid ${a}!important;outline-offset:2px}
html::before{content:"";position:fixed;left:0;right:0;top:0;height:2px;z-index:2147482001;pointer-events:none;
  background:linear-gradient(90deg,transparent,${a} 25%,${b} 75%,transparent);opacity:.9;
  box-shadow:0 0 12px ${hexA(a, 0.8)}}
html::after{content:"";position:fixed;inset:-10%;pointer-events:none;z-index:2147482000;mix-blend-mode:screen;
  opacity:${amb};will-change:transform;
  background:
    radial-gradient(40% 35% at 8% 0%,${hexA(a, 0.22)},transparent 70%),
    radial-gradient(35% 30% at 96% 100%,${hexA(b, 0.18)},transparent 70%),
    radial-gradient(28% 22% at 70% 18%,${hexA(a, 0.08)},transparent 70%);
  animation:pulse-aurora 24s ease-in-out infinite alternate}
@keyframes pulse-aurora{
  0%{transform:translate3d(0,0,0) scale(1)}
  50%{transform:translate3d(-2%,2%,0) scale(1.06)}
  100%{transform:translate3d(2%,-1%,0) scale(1)}}
@media (prefers-reduced-motion:reduce){html::after{animation:none}}
`;
  }

  function apply() {
    let el = document.getElementById(STYLE_ID);
    const css = (P.settings.themeEnabled ? buildCss() : '') + '\n/* custom */\n' + (P.settings.customCss || '');
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
    }
    // Держим наш стиль последним в <head>, чтобы он перебивал стили сайта
    const parent = document.head || document.documentElement;
    if (el.parentNode !== parent || el.nextElementSibling) parent.appendChild(el);
    el.textContent = css + LEGACY_CSS;
    document.documentElement.toggleAttribute('data-pulse-recolor', !!(P.settings.themeEnabled && P.settings.siteRecolor));
    queueHunt();
    const { a, b } = colors();
    P.ui.setAccent(a, b);
  }

  // --- «Охотник за оранжевым» ---
  // Часть старых компонентов FACEIT (styled-components) держит #ff4b00 прямо в коде, мимо токенов.
  // Находим такие элементы и помечаем атрибутом — CSS ниже перекрашивает их в акцент.
  const ORANGE = new Set(['rgb(255, 75, 0)', 'rgb(255, 85, 0)', 'rgb(255, 97, 43)', 'rgb(224, 66, 0)']);
  const HUNT_SEL = 'button, a, [role="button"], [class*="Button"], [class*="Badge"], [class*="Tag"], [class*="Tab"], [class*="Chip"], [class*="Progress"], [class*="Highlight"], [class*="Indicator"], [class*="Underline"], [class*="Popover"], [class*="Modal"], [class*="Card"]';
  const seen = new WeakSet();
  let huntQueued = false;

  const LEGACY_CSS = `
html[data-pulse-recolor] [data-pulse-a~="bg"]{background-color:var(--pulse-a)!important}
html[data-pulse-recolor] [data-pulse-a~="bg"]:hover{background-color:color-mix(in srgb,var(--pulse-a) 82%,#fff)!important}
html[data-pulse-recolor] [data-pulse-a~="fg"]{color:var(--pulse-a)!important}
html[data-pulse-recolor] [data-pulse-a~="bd"]{border-color:var(--pulse-a)!important}`;

  function hunt() {
    huntQueued = false;
    if (!P.settings.themeEnabled || !P.settings.siteRecolor) return;
    for (const el of document.querySelectorAll(HUNT_SEL)) {
      if (seen.has(el) || el.closest('pulse-root')) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      const marks = [];
      if (ORANGE.has(cs.backgroundColor)) marks.push('bg');
      if (ORANGE.has(cs.color)) marks.push('fg');
      if (ORANGE.has(cs.borderTopColor) && cs.borderTopWidth !== '0px') marks.push('bd');
      if (marks.length) el.setAttribute('data-pulse-a', marks.join(' '));
    }
  }

  function queueHunt() {
    if (huntQueued) return;
    huntQueued = true;
    setTimeout(() => requestAnimationFrame(hunt), 400);
  }

  // SPA может досоздать <style> после нашего — возвращаем свой в конец
  function guard() {
    const head = document.head;
    if (head) {
      new MutationObserver(() => {
        const el = document.getElementById(STYLE_ID);
        if (el && el.nextElementSibling) head.appendChild(el);
      }).observe(head, { childList: true });
    }
    new MutationObserver((muts) => {
      for (const m of muts) {
        // Компонент сменил состояние (класс) — проверим его заново
        if (m.type === 'attributes' && seen.has(m.target)) {
          seen.delete(m.target);
          m.target.removeAttribute('data-pulse-a');
        }
      }
      queueHunt();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    queueHunt();
  }

  P.theme = {
    apply,
    guard,
    colors,
    surfaceBase,
    KEYS: ['themeEnabled', 'themePreset', 'accent', 'ambient', 'customCss', 'siteRecolor', 'surface'],
  };
})();
