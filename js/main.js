/* Inicialização, tela de bloqueio e eventos globais. */
(function () {
  'use strict';
  const { h, toast, closeModal } = window.UI;
  const App = window.App;
  let lockedAt = 0, failures = 0, blockedUntil = 0;

  function applyTheme() { document.documentElement.dataset.theme = Store.state.settings.theme || 'auto'; }

  function showLock(onOk) {
    if (document.getElementById('lock')) return;
    const msg = h('div.mute', ' ');
    const pin = h('input', { type: 'password', inputmode: 'numeric', maxlength: 8, autocomplete: 'off', 'aria-label': 'PIN' });
    const done = () => { el.remove(); failures = 0; if (onOk) onOk(); };
    const tryPin = async () => {
      if (Date.now() < blockedUntil) { msg.textContent = `Aguarde ${Math.ceil((blockedUntil - Date.now()) / 1000)}s para tentar de novo.`; return; }
      if (await Lock.verify(pin.value)) return done();
      failures++; pin.value = ''; msg.textContent = 'PIN incorreto.';
      if (failures >= 5) { blockedUntil = Date.now() + 30000; failures = 0; msg.textContent = 'Muitas tentativas. Aguarde 30s.'; }
    };
    const ok = h('button', { type: 'button' }, 'Entrar');
    ok.addEventListener('click', tryPin); pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryPin(); });
    const bio = Lock.hasBio() ? h('button.ghost', { type: 'button' }, 'Usar biometria') : null;
    if (bio) bio.addEventListener('click', async () => { if (await Lock.unlockBio()) done(); else msg.textContent = 'Biometria não reconhecida.'; });
    const el = h('div.lock', { id: 'lock' }, h('div', { class: 'dot' }, Icons.get('lock', 22)), h('h1', 'Saldo Pessoal'), h('div.mute', 'Digite seu PIN'), pin, ok, bio, msg);
    document.body.appendChild(el); pin.focus();
  }

  function safeRender() {
    try { App.render(); } catch (e) { console.error(e); document.getElementById('app').textContent = 'Ocorreu um erro ao exibir esta tela. Volte ao início.'; App.nav.view = 'home'; }
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      if (e.target.id === 'modal') return closeModal();
      const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'A') return;
      const fn = App.A[el.dataset.act]; if (!fn) return;
      e.preventDefault();
      Promise.resolve().then(() => fn(el.dataset, el, e)).catch((err) => { console.error(err); toast('Algo deu errado.'); });
    });
    document.addEventListener('submit', (e) => {
      const form = e.target.closest('form[data-form]'); if (!form) return; e.preventDefault();
      const fn = App.F[form.dataset.form]; if (!fn) return;
      Promise.resolve().then(() => fn(form, e)).catch((err) => { console.error(err); toast('Algo deu errado.'); });
    });
    let t;
    document.addEventListener('input', (e) => {
      const el = e.target.closest('[data-change]'); if (!el) return;
      if (el.type === 'search') { clearTimeout(t); t = setTimeout(() => App.C[el.dataset.change](el), 250); }
      else if (el.dataset.change === 'pu-preview') App.C['pu-preview'](el);
    });
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change]'); if (!el || el.type === 'search') return;
      const fn = App.C[el.dataset.change]; if (fn) fn(el);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { lockedAt = Date.now(); Store.flush(); }
      else if (Lock.enabled() && lockedAt && Date.now() - lockedAt > 60000) showLock();
    });
    window.addEventListener('pagehide', () => Store.flush());
  }

  async function start() {
    bindEvents(); safeRender();
    if (window.Sync) Sync.init();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* offline opcional */ });
  }

  (async function boot() {
    try { await Store.load(); }
    catch (e) { console.error(e); document.getElementById('app').textContent = 'Não foi possível abrir o armazenamento deste navegador.'; return; }
    applyTheme();
    if (Lock.enabled()) { showLock(() => {}); }
    await start();
  })();
})();
