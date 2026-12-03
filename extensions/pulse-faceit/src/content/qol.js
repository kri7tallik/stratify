// QoL: «матч найден» (уведомление, звук, мигающий заголовок, автопринятие) и connect к серверу.
(() => {
  const P = globalThis.Pulse;

  const ACCEPT_RE = /^\s*(accept|принять|прийняти|akzeptieren|aceptar|accepter|aceitar|kabul et|zaakceptuj|accetta)\s*!?\s*$/i;
  const CONNECT_RE = /connect\s+([a-z0-9.-]+:\d{2,5})(\s*;\s*password\s+[^\s;"']+)?/i;

  let observer = null;
  let scanQueued = false;
  let acceptVisible = false;
  let lastFire = 0;
  let lastConnectScan = 0;
  let titleTimer = 0;

  const qol = (P.qol = { connect: '' });

  function isVisible(el) {
    if (!el.isConnected || el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
  }

  function findAcceptButton() {
    for (const el of document.querySelectorAll('button, [role="button"]')) {
      if (el.closest('pulse-root')) continue;
      const text = el.textContent || '';
      if (text.length > 24 || !ACCEPT_RE.test(text)) continue;
      if (isVisible(el)) return el;
    }
    return null;
  }

  function chime() {
    try {
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      [880, 1175, 1568].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        const t = now + i * 0.14;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.5);
      });
      setTimeout(() => ctx.close(), 1500);
    } catch (err) {
      console.warn('[Pulse] sound failed', err);
    }
  }

  function flashTitle() {
    clearInterval(titleTimer);
    const orig = document.title;
    let on = false;
    let n = 0;
    titleTimer = setInterval(() => {
      on = !on;
      document.title = on ? '⚡ МАТЧ НАЙДЕН' : orig;
      if (++n > 20 || !acceptVisible) {
        clearInterval(titleTimer);
        document.title = orig;
      }
    }, 600);
  }

  function onMatchFound(btn) {
    if (Date.now() - lastFire < 20000) return;
    lastFire = Date.now();
    if (P.settings.notifyMatch) {
      P.notify('Матч найден!', P.settings.autoAccept ? 'Pulse принимает матч…' : 'Зайди на вкладку FACEIT и прими матч');
      flashTitle();
    }
    if (P.settings.matchSound) chime();
    if (P.settings.autoAccept) {
      const delay = 700 + Math.random() * 900;
      setTimeout(() => {
        if (isVisible(btn)) {
          btn.click();
          P.ui.toast('Матч принят автоматически');
        }
      }, delay);
    }
  }

  function scanConnect() {
    if (P.route.name !== 'room') {
      if (qol.connect) {
        qol.connect = '';
        P.ui.update();
      }
      return;
    }
    if (Date.now() - lastConnectScan < 1500) return;
    lastConnectScan = Date.now();
    let found = '';
    for (const inp of document.querySelectorAll('input[readonly], input[type="text"], textarea')) {
      const m = (inp.value || '').match(CONNECT_RE);
      if (m) {
        found = m[0];
        break;
      }
    }
    if (!found) {
      const m = (document.body?.innerText || '').match(CONNECT_RE);
      if (m) found = m[0];
    }
    if (found && found !== qol.connect) {
      qol.connect = found.trim();
      P.ui.toast('Сервер готов — connect можно скопировать в панели');
      P.ui.update();
    }
  }

  function scan() {
    scanQueued = false;
    if (!P.settings.featQol) return;
    const btn = findAcceptButton();
    const nowVisible = !!btn;
    if (nowVisible && !acceptVisible) onMatchFound(btn);
    acceptVisible = nowVisible;
    scanConnect();
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(scan, 300);
  }

  qol.start = () => {
    if (observer) return;
    observer = new MutationObserver(queueScan);
    observer.observe(document.body, { childList: true, subtree: true });
    P.on('route', queueScan);
    queueScan();
  };
})();
