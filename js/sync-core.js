/* Núcleo da sincronização: funções puras (sem rede, sem DOM).
   Cada registro carrega `_u` (última alteração, em ms). Exclusões viram "lápides" (tombstones).
   A junção escolhe, registro a registro, a versão mais recente; exclusão mais nova que a edição vence. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SyncCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LISTS = ['accounts', 'categories', 'tx', 'cards', 'purchases', 'debts', 'debtPayments', 'investments', 'goals', 'serasa'];
  const ALL = LISTS.concat(['invoicePaid']);
  const SETTING_KEYS = ['emergencyTarget', 'emergencyMonths', 'monthLimit']; // o resto (tema, PIN) é de cada aparelho
  const SAFE_ID = /^[A-Za-z0-9_.|:-]{1,100}$/;
  const BAD = new Set(['__proto__', 'constructor', 'prototype']);
  const okId = (id) => typeof id === 'string' && SAFE_ID.test(id) && !BAD.has(id);
  const TOMB_TTL = 365 * 86400000;
  const MAX_RECORDS = 200000;

  function hashStr(str) { // cyrb53
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const recHash = (rec) => hashStr(JSON.stringify(rec, (k, v) => (k === '_u' ? undefined : v)));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const deepClean = (o) => JSON.parse(JSON.stringify(o), (k, v) => (BAD.has(k) ? undefined : v));

  function entries(state, coll) {
    if (coll === 'invoicePaid') { const o = state.invoicePaid || {}; return Object.keys(o).map((k) => [k, o[k]]); }
    return (state[coll] || []).map((r) => [r.id, r]);
  }
  function meta(state) {
    const m = state.sync || (state.sync = {});
    m.h = m.h || {}; m.t = m.t || {}; m.su = m.su || 0; return m;
  }
  const settingsSub = (state) => { const o = {}; for (const k of SETTING_KEYS) o[k] = (state.settings || {})[k]; return o; };
  const subHash = (state) => hashStr(JSON.stringify(settingsSub(state)));

  /** Carimba registros novos/alterados e cria lápides para os removidos. Devolve o nº de mudanças. */
  function stamp(state, now) {
    now = now || Date.now();
    const m = meta(state); let changes = 0;
    for (const coll of ALL) {
      const h = m.h[coll] || (m.h[coll] = {}), t = m.t[coll] || (m.t[coll] = {}), seen = new Set();
      for (const [id, rec] of entries(state, coll)) {
        seen.add(id); const hash = recHash(rec);
        if (!rec._u) { rec._u = now; h[id] = hash; changes++; }
        else if (h[id] === undefined) h[id] = hash; // adotado de fora (junção): não conta como edição
        else if (h[id] !== hash) { rec._u = now; h[id] = hash; changes++; }
        if (t[id] !== undefined && t[id] <= rec._u) delete t[id];
      }
      for (const id of Object.keys(h)) if (!seen.has(id)) { delete h[id]; t[id] = now; changes++; }
      for (const id of Object.keys(t)) if (now - t[id] > TOMB_TTL) delete t[id];
    }
    const sh = subHash(state);
    if (m.sh === undefined) m.sh = sh; else if (m.sh !== sh) { m.sh = sh; m.su = now; changes++; }
    return changes;
  }

  /** Registra a "foto" atual de cada registro, para que exclusões feitas logo depois sejam percebidas. */
  function rehash(state) {
    const m = meta(state); m.h = {};
    for (const coll of ALL) { const h = m.h[coll] = {}; for (const [id, rec] of entries(state, coll)) h[id] = recHash(rec); }
  }

  /** Impressão digital baseada só em ids, carimbos e lápides: iguais = mesmo conteúdo lógico. */
  function fingerprint(state) {
    const m = meta(state), parts = [];
    for (const coll of ALL) {
      const ids = entries(state, coll).map(([id, r]) => id + '@' + (r._u || 0)).sort();
      const t = m.t[coll] || {}; const tids = Object.keys(t).sort().map((id) => id + '#' + t[id]);
      parts.push(coll + ':' + ids.join(',') + '|' + tids.join(','));
    }
    parts.push('su' + m.su);
    return hashStr(parts.join(';'));
  }

  /** Valida e limpa um estado vindo da nuvem. */
  function sanitize(remote) {
    if (!remote || typeof remote !== 'object') throw new Error('Dados da nuvem inválidos.');
    const out = { sync: { t: {}, su: 0, h: {} }, settings: {} }; let n = 0;
    for (const coll of LISTS) {
      const arr = Array.isArray(remote[coll]) ? remote[coll] : [];
      out[coll] = arr.filter((r) => r && typeof r === 'object' && okId(r.id)).map(deepClean);
      n += out[coll].length;
    }
    out.invoicePaid = {};
    const ip = remote.invoicePaid && typeof remote.invoicePaid === 'object' ? remote.invoicePaid : {};
    for (const k of Object.keys(ip)) if (okId(k) && ip[k] && typeof ip[k] === 'object') { out.invoicePaid[k] = deepClean(ip[k]); n++; }
    if (n > MAX_RECORDS) throw new Error('Dados da nuvem grandes demais.');
    const rt = remote.sync && remote.sync.t && typeof remote.sync.t === 'object' ? remote.sync.t : {};
    for (const coll of ALL) {
      out.sync.t[coll] = {};
      const src = rt[coll] && typeof rt[coll] === 'object' ? rt[coll] : {};
      for (const id of Object.keys(src)) if (okId(id) && Number.isFinite(src[id])) out.sync.t[coll][id] = src[id];
    }
    out.sync.su = remote.sync && Number.isFinite(remote.sync.su) ? remote.sync.su : 0;
    for (const k of SETTING_KEYS) { const v = remote.settings && remote.settings[k]; if (Number.isFinite(v)) out.settings[k] = v; }
    return out;
  }

  function mergeColl(lEntries, rEntries, TL, TR) {
    const L = new Map(lEntries), R = new Map(rEntries);
    const ids = []; const seen = new Set();
    for (const id of [...L.keys(), ...R.keys(), ...Object.keys(TL), ...Object.keys(TR)]) if (!seen.has(id)) { seen.add(id); ids.push(id); }
    const kept = [], tomb = {};
    for (const id of ids) {
      const lr = L.get(id), rr = R.get(id), tmax = Math.max(TL[id] || 0, TR[id] || 0);
      let best = null;
      if (lr && rr) {
        const lu = lr._u || 0, ru = rr._u || 0;
        if (ru > lu) best = rr; else if (lu > ru) best = lr; else best = recHash(rr) > recHash(lr) ? rr : lr; // desempate igual nos dois aparelhos
      } else best = lr || rr || null;
      if (best && (best._u || 0) >= tmax) kept.push([id, best]); else if (tmax > 0) tomb[id] = tmax;
    }
    return { kept, tomb };
  }

  /** Junta o estado local com o da nuvem (já sanitizado). Não altera os argumentos. */
  function merge(local, rs) {
    const out = clone(local); const lm = meta(clone(local)); const rm = rs.sync;
    out.sync = { h: {}, t: {}, su: 0 };
    for (const coll of ALL) {
      const TL = lm.t[coll] || {}, TR = (rm.t && rm.t[coll]) || {};
      const lEntries = entries(out, coll);
      const rEntries = entries(rs, coll);
      const { kept, tomb } = mergeColl(lEntries, rEntries, TL, TR);
      out.sync.t[coll] = tomb;
      if (coll === 'invoicePaid') { out.invoicePaid = {}; for (const [id, rec] of kept) out.invoicePaid[id] = clone(rec); }
      else {
        const order = new Map(kept.map(([id, rec]) => [id, rec]));
        const list = []; const used = new Set();
        for (const r of out[coll] || []) if (order.has(r.id)) { list.push(clone(order.get(r.id))); used.add(r.id); }
        for (const [id, rec] of kept) if (!used.has(id)) list.push(clone(rec));
        out[coll] = list;
      }
    }
    const lsu = lm.su || 0, rsu = rm.su || 0;
    out.settings = Object.assign({}, local.settings);
    if (rsu > lsu) { for (const k of SETTING_KEYS) if (rs.settings[k] !== undefined) out.settings[k] = rs.settings[k]; out.sync.su = rsu; } else out.sync.su = lsu;
    out.sync.sh = subHash(out);
    rehash(out);
    return out;
  }

  /** Aparelho novo: assume integralmente o conteúdo da nuvem (mantém só configurações do próprio aparelho). */
  function adopt(local, rs) {
    const out = clone(local);
    for (const coll of LISTS) out[coll] = clone(rs[coll]);
    out.invoicePaid = clone(rs.invoicePaid);
    out.settings = Object.assign({}, local.settings);
    for (const k of SETTING_KEYS) if (rs.settings[k] !== undefined) out.settings[k] = rs.settings[k];
    out.sync = { h: {}, t: clone(rs.sync.t), su: rs.sync.su, sh: undefined };
    out.sync.sh = subHash(out);
    rehash(out);
    return out;
  }

  /** "Substituir a nuvem por este aparelho": tudo local recebe carimbo novo e o que só existe na nuvem vira exclusão. */
  function forceUp(local, rs, now) {
    now = now || Date.now();
    const out = clone(local); const m = meta(out);
    for (const coll of ALL) {
      const ids = new Set(entries(out, coll).map(([id]) => id));
      for (const [, rec] of entries(out, coll)) rec._u = now;
      const t = m.t[coll] || (m.t[coll] = {});
      for (const id of Object.keys(t)) if (ids.has(id)) delete t[id];
      for (const [id] of entries(rs, coll)) if (!ids.has(id)) t[id] = now;
    }
    m.su = now; m.sh = subHash(out);
    rehash(out);
    return out;
  }

  const CAT_KEY = (c) => String(c.type) + '|' + String(c.name).trim().toLowerCase();
  const ACC_KEY = (a) => String(a.name).trim().toLowerCase();
  /** Antes de mesclar dois aparelhos com dados: categorias e contas com o mesmo nome passam a usar o id da nuvem. */
  function adoptIds(local, rs) {
    const remap = (coll, keyFn) => {
      const byKey = new Map(rs[coll].map((r) => [keyFn(r), r.id])); const rids = new Set(rs[coll].map((r) => r.id)); const map = {};
      local[coll] = (local[coll] || []).filter((l) => {
        if (rids.has(l.id)) return true;
        const rid = byKey.get(keyFn(l)); if (rid) { map[l.id] = rid; return false; } return true;
      });
      return map;
    };
    const cm = remap('categories', CAT_KEY), am = remap('accounts', ACC_KEY);
    let n = Object.keys(cm).length + Object.keys(am).length;
    for (const t of local.tx || []) {
      if (cm[t.catId]) t.catId = cm[t.catId]; if (am[t.accountId]) t.accountId = am[t.accountId]; if (am[t.toAccountId]) t.toAccountId = am[t.toAccountId];
    }
    for (const p of local.purchases || []) if (cm[p.catId]) p.catId = cm[p.catId];
    for (const k of Object.keys(local.invoicePaid || {})) { const i = local.invoicePaid[k]; if (am[i.accountId]) i.accountId = am[i.accountId]; }
    return n;
  }

  function isPristine(state) {
    const empty = ['tx', 'cards', 'purchases', 'debts', 'debtPayments', 'investments', 'goals', 'serasa'].every((k) => !(state[k] || []).length);
    return empty && !Object.keys(state.invoicePaid || {}).length && (state.accounts || []).length <= 1 && (state.accounts || []).every((a) => !a.initial);
  }

  return { LISTS, ALL, SETTING_KEYS, hashStr, recHash, rehash, stamp, fingerprint, sanitize, merge, adopt, forceUp, adoptIds, isPristine, meta };
});
