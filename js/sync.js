/* Sincronização entre aparelhos via repositório PRIVADO no GitHub.
   Os dados são criptografados no aparelho (AES-256-GCM, chave derivada da senha de sincronização)
   antes de qualquer envio. O token e a senha ficam só neste aparelho, fora de backups e da própria nuvem. */
(function () {
  'use strict';
  const { h, openModal, closeModal, toast, field, input, fd } = window.UI;
  const D = window.Dom, Core = window.SyncCore, App = window.App;
  const FILE = 'saldo-pessoal.enc.json', API = 'https://api.github.com';
  const NAME_RE = /^[A-Za-z0-9_.-]{1,100}$/, TOKEN_RE = /^[A-Za-z0-9_-]{20,255}$/;
  const st = { status: 'off', error: '', last: 0, busy: false };
  let cfg = null, timer = null, listening = false;

  // ---------- estado visível ----------
  const chipText = () => ({ off: '', idle: '☁ Sincronizar', syncing: '⟳ Sincronizando', ok: '☁ Sincronizado', error: '⚠ Erro de sincronização', offline: '☁ Sem conexão' }[st.status] || '');
  const when = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  function statusText() {
    if (st.status === 'syncing') return 'Sincronizando…';
    if (st.status === 'error') return 'Erro: ' + st.error;
    if (st.status === 'offline') return 'Sem conexão. Vamos tentar de novo quando a internet voltar.';
    return st.last ? 'Última sincronização: ' + when(st.last) : 'Ainda não sincronizado.';
  }
  function paint() {
    const c = document.getElementById('sync-chip'); if (c) { c.textContent = chipText(); c.className = 'icon sm' + (st.status === 'error' ? ' neg' : ''); }
    const s = document.getElementById('sync-status'); if (s) { s.textContent = statusText(); s.className = 'mute' + (st.status === 'error' ? ' neg' : ''); }
  }
  function setStatus(status, error) { st.status = status; st.error = error || ''; paint(); }

  // ---------- GitHub ----------
  async function gh(method, path, body, headers) {
    const url = `${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}${path}`;
    try {
      return await fetch(url, { method, body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: Object.assign({ Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' }, body ? { 'Content-Type': 'application/json' } : {}, headers || {}) });
    } catch (_) { const e = new Error('Sem conexão com o GitHub.'); e.offline = true; throw e; }
  }
  function httpError(res) {
    const msg = {
      401: 'Token inválido ou expirado. Gere outro no GitHub e use "Atualizar token".',
      403: 'Acesso negado. O token precisa da permissão "Contents: Read and write" neste repositório (ou o limite de uso foi atingido; tente mais tarde).',
      404: 'Repositório não encontrado, ou o token não tem acesso a ele.',
      429: 'Muitas requisições ao GitHub. Tente mais tarde.',
    }[res.status] || `Erro do GitHub (${res.status}).`;
    const e = new Error(msg); e.http = res.status; return e;
  }
  async function checkRepo() {
    const res = await gh('GET', ''); if (!res.ok) throw httpError(res);
    const j = await res.json();
    if (!j.private) throw new Error('O repositório precisa ser PRIVADO. Mude em Settings → Danger zone → Change visibility.');
    if (j.permissions && j.permissions.push === false) throw new Error('O token não tem permissão de escrita neste repositório.');
  }
  async function fetchRemote() {
    const res = await gh('GET', `/contents/${FILE}`);
    if (res.status === 404) return null;
    if (!res.ok) throw httpError(res);
    const j = await res.json(); let text;
    if (j.content && j.encoding === 'base64') text = atob(j.content.replace(/\s/g, ''));
    else { const r2 = await gh('GET', `/contents/${FILE}`, null, { Accept: 'application/vnd.github.raw+json' }); if (!r2.ok) throw httpError(r2); text = await r2.text(); }
    let env; try { env = JSON.parse(text); } catch (_) { throw new Error('Arquivo da nuvem ilegível.'); }
    if (!env || env.enc !== true) throw new Error('Arquivo da nuvem não está no formato esperado.');
    let plain; try { plain = await Backup.decryptText(env, cfg.password); } catch (_) { const e = new Error('A senha de sincronização não confere com a dos dados que estão na nuvem.'); e.badPassword = true; throw e; }
    let payload; try { payload = JSON.parse(plain); } catch (_) { throw new Error('Dados da nuvem corrompidos.'); }
    if (!payload || payload.app !== 'saldo-pessoal-sync' || !payload.state) throw new Error('Dados da nuvem não reconhecidos.');
    return { sha: j.sha, state: payload.state };
  }
  function exportable(state) { // nunca envia PIN, biometria nem tema
    const out = { v: state.v, invoicePaid: state.invoicePaid, settings: {}, sync: { t: state.sync.t, su: state.sync.su } };
    for (const k of Core.LISTS) out[k] = state[k];
    for (const k of Core.SETTING_KEYS) out.settings[k] = state.settings[k];
    return out;
  }
  async function push(state, sha) {
    const payload = JSON.stringify({ app: 'saldo-pessoal-sync', v: 1, at: new Date().toISOString(), state: exportable(state) });
    const env = await Backup.encryptText(payload, cfg.password);
    const body = JSON.stringify(Object.assign({ message: 'sync', content: btoa(JSON.stringify(env)) }, sha ? { sha } : {}));
    const res = await gh('PUT', `/contents/${FILE}`, body);
    if (res.status === 409 || res.status === 422) return { conflict: true };
    if (!res.ok) throw httpError(res);
    return { ok: true };
  }

  // ---------- sincronizar ----------
  async function guard(fn) {
    if (!cfg || st.busy) return false;
    st.busy = true; setStatus('syncing');
    try { await fn(); st.last = Date.now(); cfg.last = st.last; await Store.kv.set('sync-config', cfg); setStatus('ok'); return true; }
    catch (e) { setStatus(e.offline ? 'offline' : 'error', e.message); return false; }
    finally { st.busy = false; }
  }
  async function applyLocal(state) { await Store.setState(state); if (App && App.render && document.getElementById('app')) App.render(); }

  function run() {
    return guard(async () => {
      for (let attempt = 0; attempt < 4; attempt++) {
        Core.stamp(Store.state); await Store.persist();
        const local = Store.state, fpLocal = Core.fingerprint(local);
        const remote = await fetchRemote();
        if (!remote) { const r = await push(local, null); if (r.conflict) continue; return; }
        const rs = Core.sanitize(remote.state), merged = Core.merge(local, rs);
        const fpM = Core.fingerprint(merged);
        if (fpM !== Core.fingerprint(rs)) { const r = await push(merged, remote.sha); if (r.conflict) continue; }
        Core.stamp(Store.state);
        if (Core.fingerprint(Store.state) !== fpLocal) continue; // o usuário editou durante a sincronização: refazer
        if (fpM !== fpLocal) await applyLocal(merged);
        return;
      }
      throw new Error('Conflito persistente. Tente sincronizar de novo.');
    });
  }
  function schedule(ms) { if (!cfg) return; clearTimeout(timer); timer = setTimeout(() => { if (!st.busy) run(); else schedule(2000); }, ms == null ? 4000 : ms); }

  async function forceUp() {
    return guard(async () => {
      for (let i = 0; i < 3; i++) {
        Core.stamp(Store.state);
        const remote = await fetchRemote(); const rs = remote ? Core.sanitize(remote.state) : null;
        const up = rs ? Core.forceUp(Store.state, rs) : Store.state;
        const r = await push(up, remote ? remote.sha : null); if (r.conflict) continue;
        await Store.setState(up); return;
      }
      throw new Error('Conflito persistente. Tente de novo.');
    });
  }
  async function forceDown() {
    return guard(async () => {
      const remote = await fetchRemote(); if (!remote) throw new Error('Ainda não há dados na nuvem.');
      await applyLocal(Core.adopt(Store.state, Core.sanitize(remote.state)));
    });
  }

  // ---------- configuração ----------
  async function setup(v) {
    const owner = (v.owner || '').trim(), repo = (v.repo || '').trim().replace(/\.git$/, ''), token = (v.token || '').trim();
    if (!NAME_RE.test(owner)) throw new Error('Usuário do GitHub inválido.');
    if (!NAME_RE.test(repo)) throw new Error('Nome do repositório inválido.');
    if (!TOKEN_RE.test(token)) throw new Error('Token inválido (cole o token inteiro).');
    if ((v.password || '').length < 8) throw new Error('A senha de sincronização precisa ter pelo menos 8 caracteres.');
    if (v.password !== v.password2) throw new Error('As senhas não coincidem.');
    const prev = cfg; cfg = { owner, repo, token, password: v.password, last: 0 };
    try {
      await checkRepo();
      const remote = await fetchRemote(); const local = Store.state; Core.stamp(local);
      if (remote) {
        const rs = Core.sanitize(remote.state);
        if (Core.isPristine(local)) await Store.setState(Core.adopt(local, rs));
        else {
          if (!confirm('Este aparelho e a nuvem já têm dados. Mesclar os dois? Nada será apagado: lançamentos, contas e metas dos dois lados serão juntados.')) { const e = new Error('Configuração cancelada.'); e.cancel = true; throw e; }
          Core.adoptIds(local, rs); Core.stamp(local); await Store.persist();
        }
      }
      await Store.kv.set('sync-config', cfg);
    } catch (e) { cfg = prev; throw e; }
    st.last = 0; setStatus('idle');
    if (!listening) listen();
    await run(); if (App && App.render) App.render();
  }
  function listen() {
    listening = true;
    window.addEventListener('online', () => schedule(500));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cfg && Date.now() - st.last > 60000) schedule(500); });
  }
  async function init() {
    cfg = (await Store.kv.get('sync-config')) || null;
    if (!cfg) return; st.last = cfg.last || 0; setStatus('idle'); listen(); run();
  }

  // ---------- interface ----------
  const chip = () => (cfg ? h('button.icon.sm', { id: 'sync-chip', 'data-act': 'sync-now', 'aria-label': 'Sincronizar agora' }, chipText()) : null);
  function card() {
    if (!cfg) return h('div.card', h('h3', 'Sincronizar entre aparelhos'),
      h('p.mute', 'Use o app no celular e no computador com os mesmos dados. Tudo vai para um repositório PRIVADO seu no GitHub, já criptografado com uma senha que só você sabe. É grátis.'),
      h('button', { 'data-act': 'sync-setup' }, 'Configurar sincronização'));
    return h('div.card', h('h3', 'Sincronização'), h('div.mute', `Repositório privado: ${cfg.owner}/${cfg.repo}`), h('div.mute', { id: 'sync-status' }, statusText()),
      h('div.row.wrap', h('button.grow', { 'data-act': 'sync-now' }, 'Sincronizar agora'), h('button.ghost.grow', { 'data-act': 'sync-token' }, 'Atualizar token')),
      h('div.row.wrap', h('button.ghost.sm.grow', { 'data-act': 'sync-force-up' }, 'Substituir a nuvem por este aparelho'), h('button.ghost.sm.grow', { 'data-act': 'sync-force-down' }, 'Substituir este aparelho pela nuvem')),
      h('button.ghost.sm', { 'data-act': 'sync-off' }, 'Desativar neste aparelho'),
      h('p.mute', 'Sincroniza sozinho depois de cada alteração e ao abrir o app. Conflitos são resolvidos por registro: vale a alteração mais recente de cada item.'));
  }
  function setupModal() {
    const form = h('form', { 'data-form': 'sync-setup' },
      field('Seu usuário do GitHub', input('owner', '', { required: true, maxlength: 100, autocapitalize: 'none' })),
      field('Nome do repositório privado', input('repo', 'saldo-pessoal-dados', { required: true, maxlength: 100, autocapitalize: 'none' })),
      field('Token de acesso', input('token', '', { type: 'password', required: true, maxlength: 255, autocomplete: 'off' })),
      field('Senha de sincronização (nova; use a mesma nos outros aparelhos)', input('password', '', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })),
      field('Repita a senha', input('password2', '', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })),
      h('p.mute', 'Se esquecer a senha de sincronização, os dados da nuvem não podem ser recuperados (os do aparelho continuam). O token e a senha ficam só neste aparelho.'),
      h('div.neg', { id: 'sync-err' }), h('button', { type: 'submit' }, 'Conectar e sincronizar'));
    openModal('Sincronizar entre aparelhos',
      h('div.card', h('h3', 'Passo a passo (uma vez só)'), h('ol',
        h('li', 'Crie uma conta grátis em github.com.'),
        h('li', 'Crie um repositório ', h('b', 'privado'), ' (marque "Add a README").'),
        h('li', 'Abra ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'a página de token'), ': em "Repository access" escolha "Only select repositories" e selecione só esse repositório; em "Permissions → Repository permissions → Contents" escolha "Read and write". Gere e copie o token.'),
        h('li', 'Preencha abaixo. Nos outros aparelhos, repita só este formulário com os mesmos dados.'))),
      form);
  }
  const A = App.A, F = App.F;
  A['sync-setup'] = () => setupModal();
  F['sync-setup'] = async (form) => {
    const err = document.getElementById('sync-err'); if (err) err.textContent = '';
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try { await setup(fd(form)); closeModal(); toast('Sincronização ativada.'); }
    catch (e) { if (err) err.textContent = e.message; if (e.offline) setStatus(cfg ? 'offline' : 'off'); }
    finally { btn.disabled = false; }
  };
  A['sync-now'] = async () => { if (!cfg) return; const ok = await run(); toast(ok ? 'Sincronizado.' : (st.error || 'Não foi possível sincronizar.')); };
  A['sync-token'] = () => openModal('Atualizar token', h('form', { 'data-form': 'sync-token' }, field('Novo token de acesso', input('token', '', { type: 'password', required: true, maxlength: 255 })), h('div.neg', { id: 'sync-err' }), h('button', { type: 'submit' }, 'Salvar')));
  F['sync-token'] = async (form) => {
    const token = (fd(form).token || '').trim(); const err = document.getElementById('sync-err');
    if (!TOKEN_RE.test(token)) { err.textContent = 'Token inválido.'; return; }
    const prev = cfg.token; cfg.token = token;
    try { await checkRepo(); await Store.kv.set('sync-config', cfg); closeModal(); toast('Token atualizado.'); run(); }
    catch (e) { cfg.token = prev; err.textContent = e.message; }
  };
  A['sync-force-up'] = async () => { if (!confirm('Substituir os dados da nuvem pelos deste aparelho? Alterações de outros aparelhos que ainda não chegaram aqui serão perdidas.')) return; const ok = await forceUp(); toast(ok ? 'Nuvem atualizada.' : st.error); };
  A['sync-force-down'] = async () => { if (!confirm('Substituir os dados deste aparelho pelos da nuvem? O que só existe neste aparelho será perdido.')) return; const ok = await forceDown(); toast(ok ? 'Aparelho atualizado.' : st.error); };
  A['sync-off'] = async () => { if (!confirm('Desativar a sincronização neste aparelho? Os dados continuam aqui e na nuvem.')) return; cfg = null; clearTimeout(timer); await Store.kv.del('sync-config'); setStatus('off'); App.render(); toast('Sincronização desativada.'); };

  window.Sync = { init, run, schedule, forceUp, enabled: () => !!cfg, chip, card };
})();
