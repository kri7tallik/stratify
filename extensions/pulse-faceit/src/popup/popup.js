// Настройки: автосохранение каждого поля в storage.local.
const ext = globalThis.browser ?? globalThis.chrome;
const { DEFAULTS, PRESETS } = globalThis.PulseConfig;
const ORIGINS = ['https://www.faceit.com/*', 'https://open.faceit.com/*'];

const $ = (id) => document.getElementById(id);
const CHECKS = ['themeEnabled', 'siteRecolor', 'levelBadges', 'bgEnabled','featMatchroom', 'featVeto', 'featProfile', 'autoOpenRoom', 'featQol', 'notifyMatch', 'matchSound', 'autoAccept'];
const TEXTS = ['apiKey', 'myNickname', 'customCss'];

let settings = { ...DEFAULTS };
let savedTimer = 0;

if (new URLSearchParams(location.search).has('full') || window.innerWidth > 500) document.body.classList.add('full');

async function save(patch) {
  Object.assign(settings, patch);
  await ext.storage.local.set(patch);
  const el = $('saved');
  el.classList.add('show');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => el.classList.remove('show'), 1200);
  paintAccent();
}

function currentColors() {
  const p = PRESETS[settings.themePreset] || PRESETS.ember;
  return { a: settings.accent || p.a, b: p.b };
}

function paintAccent() {
  const { a, b } = currentColors();
  document.documentElement.style.setProperty('--pa', a);
  document.documentElement.style.setProperty('--pb', b);
  $('accent').value = a;
  $('ambientOut').textContent = `${settings.ambient}%`;
  for (const btn of document.querySelectorAll('.preset')) btn.classList.toggle('on', btn.dataset.id === settings.themePreset);
  for (const btn of document.querySelectorAll('#surface button')) btn.classList.toggle('on', btn.dataset.v === settings.surface);
}

function renderPresets() {
  $('presets').innerHTML = '';
  for (const [id, p] of Object.entries(PRESETS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset';
    btn.dataset.id = id;
    const sw = document.createElement('i');
    sw.style.background = `linear-gradient(135deg, ${p.a}, ${p.b})`;
    btn.append(sw, document.createTextNode(p.name));
    btn.addEventListener('click', () => save({ themePreset: id, accent: '' }));
    $('presets').append(btn);
  }
}

function debounce(fn, ms) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

async function checkPermissions() {
  if (!ext.permissions?.contains) return;
  try {
    const ok = await ext.permissions.contains({ origins: ORIGINS });
    $('permBanner').hidden = ok;
  } catch {
    $('permBanner').hidden = true;
  }
}

async function testKey() {
  const out = $('testOut');
  const apiKey = $('apiKey').value.trim();
  const nick = $('myNickname').value.trim() || 's1mple';
  out.className = 'test';
  if (!apiKey) {
    out.textContent = 'Сначала вставь ключ';
    out.classList.add('err');
    return;
  }
  out.textContent = 'Проверяю…';
  const res = await ext.runtime.sendMessage({ type: 'api', path: `/players?nickname=${encodeURIComponent(nick)}`, apiKey });
  if (res?.ok) {
    const elo = res.data?.games?.cs2?.faceit_elo;
    out.textContent = `Работает: ${res.data.nickname}${elo ? ` · ${elo} ELO` : ''}`;
    out.classList.add('ok');
  } else {
    out.textContent = res?.status === 404 ? 'Ключ рабочий, но такого ника нет' : res?.error || 'Ошибка';
    out.classList.add(res?.status === 404 ? 'ok' : 'err');
  }
}

// ---------- Обои ----------
const MAX_BYTES = 25 * 1024 * 1024;
const RANGES = { bgDim: '%', bgBlur: ' px', bgUiAlpha: '%' };
const EXT_TYPES = { gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm' };

function wallNote(text, err = false) {
  const n = $('bgNote');
  n.textContent = text;
  n.classList.toggle('err', err);
}

function renderWall() {
  const box = $('wallPreview');
  box.textContent = '';
  for (const btn of document.querySelectorAll('#bgPos button')) btn.classList.toggle('on', btn.dataset.v === settings.bgPos);
  if (!settings.bgSource) {
    const s = document.createElement('span');
    s.className = 'wall-empty';
    s.textContent = 'Фон не выбран';
    box.append(s);
    return;
  }
  let el;
  if (settings.bgKind === 'video') {
    el = document.createElement('video');
    Object.assign(el, { muted: true, loop: true, autoplay: true, playsInline: true });
  } else {
    el = document.createElement('img');
    el.alt = '';
  }
  el.src = settings.bgSource;
  box.append(el);
  if (settings.bgName) {
    const n = document.createElement('span');
    n.className = 'wall-name';
    n.textContent = settings.bgName;
    box.append(n);
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function setWallpaper(blob, name) {
  const type = blob.type || '';
  if (!/^(image|video)\//.test(type)) throw new Error('Это не картинка и не видео');
  if (blob.size > MAX_BYTES) throw new Error(`Файл ${(blob.size / 1048576).toFixed(1)} МБ, а максимум 25 МБ`);
  const dataUrl = await blobToDataUrl(blob);
  await save({ bgSource: dataUrl, bgKind: type.startsWith('video/') ? 'video' : 'image', bgName: name, bgEnabled: true });
  $('bgEnabled').checked = true;
  renderWall();
  wallNote(`Готово: ${name} (${(blob.size / 1048576).toFixed(1)} МБ). Открой faceit.com.`);
}

async function withBusy(fn) {
  const box = $('wallPreview');
  box.classList.add('busy');
  try {
    await fn();
  } catch (err) {
    wallNote(err.message || String(err), true);
  } finally {
    box.classList.remove('busy');
  }
}

async function downloadWallpaper() {
  const url = $('bgUrl').value.trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('Нужна ссылка, которая начинается с https://');
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('Сайт не отдаёт файл расширениям. Скачай его к себе и нажми «Загрузить файл».');
  }
  if (!res.ok) throw new Error(`Не скачалось: HTTP ${res.status}`);
  let blob = await res.blob();
  const file = decodeURIComponent(new URL(url).pathname.split('/').pop() || '') || 'по ссылке';
  if (!/^(image|video)\//.test(blob.type)) {
    const guess = EXT_TYPES[file.split('.').pop().toLowerCase()];
    if (guess) blob = new Blob([blob], { type: guess });
  }
  await setWallpaper(blob, file);
  $('bgUrl').value = '';
}

function initWallpaper() {
  for (const [id, unit] of Object.entries(RANGES)) {
    const inp = $(id);
    const out = $(`${id}Out`);
    inp.value = settings[id];
    out.textContent = `${settings[id]}${unit}`;
    inp.addEventListener('input', () => (out.textContent = `${inp.value}${unit}`));
    inp.addEventListener('change', () => save({ [id]: Number(inp.value) }));
  }
  $('bgFileBtn').addEventListener('click', () => {
    // В маленьком попапе Firefox/Zen окно закрывается при выборе файла — поэтому открываем настройки во вкладке
    if (!document.body.classList.contains('full')) {
      ext.runtime.openOptionsPage();
      window.close();
      return;
    }
    $('bgFile').click();
  });
  $('bgFile').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) withBusy(() => setWallpaper(f, f.name));
    e.target.value = '';
  });
  $('bgUrlBtn').addEventListener('click', () => withBusy(downloadWallpaper));
  $('bgClear').addEventListener('click', async () => {
    await save({ bgSource: '', bgName: '', bgEnabled: false });
    $('bgEnabled').checked = false;
    renderWall();
    wallNote('Фон убран');
  });
  for (const btn of document.querySelectorAll('#bgPos button')) {
    btn.addEventListener('click', async () => {
      await save({ bgPos: btn.dataset.v });
      renderWall();
    });
  }
  renderWall();
}

async function init() {
  settings = { ...DEFAULTS, ...(await ext.storage.local.get({ ...DEFAULTS })) };
  renderPresets();

  for (const id of CHECKS) {
    $(id).checked = !!settings[id];
    $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  }
  for (const id of TEXTS) {
    $(id).value = settings[id] || '';
    $(id).addEventListener('input', debounce((e) => save({ [id]: id === 'customCss' ? e.target.value : e.target.value.trim() }), 400));
  }
  $('ambient').value = settings.ambient;
  $('ambient').addEventListener('input', (e) => {
    settings.ambient = Number(e.target.value);
    $('ambientOut').textContent = `${settings.ambient}%`;
  });
  $('ambient').addEventListener('change', (e) => save({ ambient: Number(e.target.value) }));
  $('accent').addEventListener('input', debounce((e) => save({ accent: e.target.value }), 150));
  $('resetAccent').addEventListener('click', () => save({ accent: '' }));
  for (const btn of document.querySelectorAll('#surface button')) {
    btn.addEventListener('click', () => save({ surface: btn.dataset.v }));
  }
  $('statsDepth').value = String(settings.statsDepth);
  $('statsDepth').addEventListener('change', (e) => save({ statsDepth: Number(e.target.value) }));

  $('toggleKey').addEventListener('click', () => {
    const inp = $('apiKey');
    inp.type = inp.type === 'password' ? 'text' : 'password';
  });
  $('testBtn').addEventListener('click', testKey);
  $('grantBtn').addEventListener('click', async () => {
    // Вызов без await перед ним — иначе браузер потеряет жест пользователя
    const granted = await ext.permissions.request({ origins: ORIGINS });
    if (granted) $('permBanner').hidden = true;
  });

  paintAccent();
  initWallpaper();
  checkPermissions();
}

init();
