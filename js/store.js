/* Armazenamento local (IndexedDB), bloqueio por PIN/biometria e backup.
   Nenhum dado sai do aparelho: não há requisições de rede para dados financeiros. */
(function () {
  'use strict';
  const DB_NAME = 'saldo-pessoal', STORE = 'kv', STATE_KEY = 'state', SNAP_PREFIX = 'snap-';
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---------- IndexedDB (com reserva em localStorage) ----------
  let dbp = null;
  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('sem IndexedDB'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function kvGet(key) {
    try {
      const db = await openDb();
      return await new Promise((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    } catch (_) { try { const v = localStorage.getItem('sp:' + key); return v ? JSON.parse(v) : undefined; } catch (__) { return undefined; } }
  }
  async function kvSet(key, val) {
    try {
      const db = await openDb();
      await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (_) { try { localStorage.setItem('sp:' + key, JSON.stringify(val)); } catch (__) { /* sem espaço */ } }
  }
  async function kvDel(key) {
    try {
      const db = await openDb();
      await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (_) { try { localStorage.removeItem('sp:' + key); } catch (__) { /* ignora */ } }
  }
  async function kvKeys() {
    try {
      const db = await openDb();
      return await new Promise((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    } catch (_) { return []; }
  }

  // ---------- estado padrão ----------
  const uid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); };
  const DAILY = [['daily-padaria', 'Padaria e lanches', ['Padaria', 'Lanche']], ['daily-cafe', 'Café', []], ['daily-higiene', 'Higiene e limpeza', ['Higiene', 'Limpeza']],
    ['daily-pets', 'Pets', ['Ração', 'Veterinário']], ['daily-roupas', 'Roupas e calçados', []], ['daily-presentes', 'Presentes', []],
    ['daily-pedagio', 'Pedágio e estacionamento', []], ['daily-doacoes', 'Doações', []]];
  const dailyCats = () => DAILY.map(([id, name, subs]) => ({ id, name, type: 'despesa', subs: subs.slice(), essential: false, budget: 0 }));
  function defaultState() {
    const cat = (name, type, subs, essential, budget) => ({ id: uid(), name, type, subs: subs || [], essential: !!essential, budget: budget || 0 });
    return {
      v: 1, createdAt: Date.now(),
      settings: { theme: 'auto', emergencyTarget: 0, emergencyMonths: 6, monthLimit: 0, lock: null },
      accounts: [{ id: uid(), name: 'Carteira', type: 'dinheiro', initial: 0 }],
      categories: [
        cat('Salário', 'receita', ['Salário', '13º', 'Férias']), cat('Renda extra', 'receita', ['Freelance', 'Vendas']), cat('Outras receitas', 'receita'),
        cat('Moradia', 'despesa', ['Aluguel', 'Condomínio', 'Luz', 'Água', 'Internet'], true), cat('Alimentação', 'despesa', ['Restaurantes', 'Delivery'], true),
        cat('Mercado', 'despesa', [], true), cat('Transporte', 'despesa', ['Combustível', 'Aplicativo', 'Transporte público'], true),
        cat('Saúde', 'despesa', ['Plano', 'Farmácia', 'Consultas'], true), cat('Beleza', 'despesa'), cat('Lazer', 'despesa', ['Cinema', 'Viagens']),
        cat('Compras', 'despesa'), cat('Educação', 'despesa', ['Cursos', 'Material'], true), cat('Assinaturas', 'despesa', ['Streaming', 'Apps']),
        cat('Contas fixas', 'despesa', [], true), cat('Dívidas', 'despesa', [], true), cat('Outros', 'despesa'),
        ...dailyCats(),
      ],
      tx: [], cards: [], purchases: [], invoicePaid: {}, debts: [], debtPayments: [],
      investments: [], goals: [], serasa: [],
    };
  }
  function isValidState(s) {
    if (!s || typeof s !== 'object' || s.v !== 1) return false;
    for (const k of ['accounts', 'categories', 'tx', 'cards', 'purchases', 'debts', 'investments', 'goals']) if (!Array.isArray(s[k])) return false;
    return !!s.settings && typeof s.settings === 'object' && typeof s.invoicePaid === 'object';
  }
  function migrate(s) {
    s.debtPayments = s.debtPayments || []; s.serasa = s.serasa || []; s.invoicePaid = s.invoicePaid || {};
    s.settings = Object.assign({ theme: 'auto', emergencyTarget: 0, emergencyMonths: 6, monthLimit: 0, lock: null }, s.settings);
    if (!s.settings.dailyCats) { // categorias de gastos do dia a dia (uma vez; ids fixos para não duplicar entre aparelhos)
      for (const c of dailyCats()) if (!s.categories.some((x) => x.id === c.id || (x.type === 'despesa' && x.name.toLowerCase() === c.name.toLowerCase()))) s.categories.push(c);
      s.settings.dailyCats = true;
    }
    s.sync = s.sync && typeof s.sync === 'object' ? s.sync : {}; // metadados da sincronização (carimbos e exclusões)
    return s;
  }

  const stampNow = () => (window.SyncCore ? window.SyncCore.stamp(Store.state) : 0);

  // ---------- Store ----------
  const Store = {
    state: null, uid,
    async load() {
      let s = await kvGet(STATE_KEY);
      if (s && !isValidState(s)) { await kvSet('corrupt-' + Date.now(), s); s = null; }
      Store.state = migrate(s || defaultState());
      if (window.SyncCore) window.SyncCore.stamp(Store.state); // garante carimbos antes de qualquer exclusão
      if (!s || window.SyncCore) await kvSet(STATE_KEY, Store.state);
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) { /* opcional */ }
      return Store.state;
    },
    _t: null,
    save() { clearTimeout(Store._t); Store._t = setTimeout(Store.flush, 150); },
    async flush() {
      clearTimeout(Store._t);
      const changed = window.SyncCore ? window.SyncCore.stamp(Store.state) : 0; // marca o que mudou, para a sincronização
      await kvSet(STATE_KEY, Store.state);
      await Store.dailySnapshot();
      if (changed && window.Sync) window.Sync.schedule();
    },
    persist() { return kvSet(STATE_KEY, Store.state); },
    async setState(s) { Store.state = migrate(s); stampNow(); await kvSet(STATE_KEY, Store.state); },
    kv: { get: kvGet, set: kvSet, del: kvDel },
    isValidState,
    async dailySnapshot() {
      const today = new Date().toISOString().slice(0, 10);
      const keys = (await kvKeys()).filter((k) => String(k).startsWith(SNAP_PREFIX)).sort();
      if (keys.includes(SNAP_PREFIX + today)) return;
      await kvSet(SNAP_PREFIX + today, Store.state);
      for (const k of keys.slice(0, Math.max(0, keys.length + 1 - 7))) await kvDel(k); // mantém 7
    },
    async listSnapshots() { return (await kvKeys()).filter((k) => String(k).startsWith(SNAP_PREFIX)).sort().reverse().map((k) => String(k).slice(SNAP_PREFIX.length)); },
    async restoreSnapshot(day) {
      const s = await kvGet(SNAP_PREFIX + day);
      if (!isValidState(s)) throw new Error('Cópia interna inválida.');
      await kvSet('before-restore', Store.state);
      Store.state = migrate(s); stampNow(); await kvSet(STATE_KEY, Store.state);
    },
    async replaceState(s) {
      if (!isValidState(s)) throw new Error('Arquivo de backup inválido.');
      await kvSet('before-restore', Store.state); // rede de segurança
      Store.state = migrate(s); stampNow(); await kvSet(STATE_KEY, Store.state);
    },
    async wipe() { await kvSet('before-restore', Store.state); Store.state = migrate(defaultState()); stampNow(); await kvSet(STATE_KEY, Store.state); },
  };

  // ---------- criptografia (WebCrypto: PBKDF2 + AES-GCM) ----------
  const b64 = (buf) => { let s = ''; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const ITER = 310000;
  async function deriveKey(password, salt, usage) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, usage);
  }
  async function encryptText(text, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); // IV novo a cada cifra
    const key = await deriveKey(password, salt, ['encrypt']);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
    return { app: 'saldo-pessoal', enc: true, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) };
  }
  async function decryptText(env, password) {
    const key = await deriveKey(password, unb64(env.salt), ['decrypt']);
    try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.data))); }
    catch (_) { throw new Error('Senha incorreta ou arquivo corrompido.'); }
  }
  async function exportBackup(password) {
    const json = JSON.stringify({ app: 'saldo-pessoal', exportedAt: new Date().toISOString(), state: Store.state });
    if (password) return JSON.stringify(await encryptText(json, password));
    return json;
  }
  async function parseBackup(text, password) {
    if (text.length > 50 * 1024 * 1024) throw new Error('Arquivo grande demais.');
    let obj; try { obj = JSON.parse(text); } catch (_) { throw new Error('Arquivo não é um backup válido.'); }
    if (obj && obj.enc === true) {
      if (!password) { const e = new Error('NEEDS_PASSWORD'); e.needsPassword = true; throw e; }
      try { obj = JSON.parse(await decryptText(obj, password)); } catch (e) { if (e.message.startsWith('Senha')) throw e; throw new Error('Backup corrompido.'); }
    }
    if (!obj || obj.app !== 'saldo-pessoal' || !isValidState(obj.state)) throw new Error('Arquivo não é um backup do Saldo Pessoal.');
    return obj.state;
  }

  // ---------- bloqueio (PIN + biometria opcional) ----------
  async function hashPin(pin, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, 256));
  }
  const Lock = {
    enabled: () => !!(Store.state && Store.state.settings.lock),
    hasBio: () => !!(Store.state.settings.lock && Store.state.settings.lock.credId),
    async setPin(pin) {
      if (!/^\d{4,8}$/.test(pin)) throw new Error('Use de 4 a 8 dígitos.');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const prev = Store.state.settings.lock || {};
      Store.state.settings.lock = { salt: b64(salt), hash: await hashPin(pin, salt), credId: prev.credId || null };
      Store.save();
    },
    async verify(pin) { const l = Store.state.settings.lock; if (!l) return true; const h = await hashPin(pin, unb64(l.salt)); return h === l.hash; },
    remove() { Store.state.settings.lock = null; Store.save(); },
    bioSupported: async () => !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)),
    async enrollBio() {
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Saldo Pessoal' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'eu', displayName: 'Eu' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000,
      } });
      Store.state.settings.lock.credId = b64(cred.rawId); Store.save();
    },
    async unlockBio() {
      const l = Store.state.settings.lock; if (!l || !l.credId) return false;
      try {
        await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: 'public-key', id: unb64(l.credId) }], userVerification: 'required', timeout: 60000 } });
        return true;
      } catch (_) { return false; }
    },
  };

  function downloadFile(name, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/octet-stream' });
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      return navigator.share({ files: [file], title: name }).catch(() => triggerDownload(blob, name));
    }
    return Promise.resolve(triggerDownload(blob, name));
  }
  function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  window.Store = Store; window.Lock = Lock; window.Backup = { exportBackup, parseBackup, downloadFile, encryptText, decryptText };
})();
