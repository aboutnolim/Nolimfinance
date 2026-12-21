/* Núcleo de cálculo: funções puras, sem DOM e sem armazenamento.
   Valores monetários sempre em CENTAVOS (inteiros). Datas em 'AAAA-MM-DD'. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dom = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- datas ----------
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return { y, m, d }; };
  const daysIn = (y, m) => new Date(y, m, 0).getDate();
  const clampDay = (y, m, d) => Math.min(d, daysIn(y, m));
  const keyFromIdx = (i) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
  const keyToIdx = (k) => { const [y, m] = k.split('-').map(Number); return y * 12 + m - 1; };
  const monthKey = (s) => String(s).slice(0, 7);
  const addMonthsKey = (k, n) => keyFromIdx(keyToIdx(k) + n);
  function addMonths(s, n) {
    const p = parse(s); const idx = p.y * 12 + (p.m - 1) + n;
    const y = Math.floor(idx / 12), m = (idx % 12) + 1;
    return ymd(y, m, clampDay(y, m, p.d));
  }
  function addDays(s, n) {
    const p = parse(s); const d = new Date(p.y, p.m - 1, p.d + n);
    return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function todayStr() { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  function diffDays(a, b) { // b - a
    const pa = parse(a), pb = parse(b);
    return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
  }
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const monthLabel = (k) => { const [y, m] = k.split('-').map(Number); return `${MESES[m - 1]} de ${y}`; };
  const monthShort = (k) => { const [, m] = k.split('-').map(Number); return MESES[m - 1].slice(0, 3); };
  const fmtDate = (s) => { const p = parse(s); return `${pad(p.d)}/${pad(p.m)}/${p.y}`; };

  // ---------- dinheiro ----------
  function brl(c) {
    const neg = c < 0;
    const s = (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (neg ? '-' : '') + 'R$\u00a0' + s;
  }
  const numBr = (c) => (c < 0 ? '-' : '') + (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function parseMoney(input) {
    if (typeof input === 'number') return Math.round(input * 100);
    let s = String(input || '').trim().replace(/[R$\s\u00a0]/g, '');
    if (!s) return 0;
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    let ip = s, dec = '';
    if (lc >= 0 && lc > ld) { ip = s.slice(0, lc).replace(/\./g, ''); dec = s.slice(lc + 1); }
    else if (ld >= 0 && ld > lc && lc >= 0) { ip = s.slice(0, ld).replace(/,/g, ''); dec = s.slice(ld + 1); }
    else if (ld >= 0 && lc < 0) {
      const after = s.slice(ld + 1);
      if (after.length <= 2 && s.split('.').length === 2) { ip = s.slice(0, ld); dec = after; }
      else ip = s.replace(/\./g, '');
    }
    ip = ip.replace(/\D/g, ''); dec = dec.replace(/\D/g, '').slice(0, 2).padEnd(2, '0');
    const v = parseInt(ip || '0', 10) * 100 + parseInt(dec || '0', 10);
    return neg ? -v : v;
  }
  const parsePct = (s) => { const n = parseFloat(String(s || '0').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const fmtPct = (n) => (Math.round(n * 100) / 100).toLocaleString('pt-BR') + '%';

  function splitInstallments(total, n) {
    n = Math.max(1, Math.floor(n));
    const base = Math.floor(total / n); const arr = Array(n).fill(base);
    arr[n - 1] += total - base * n; // a última parcela absorve a diferença
    return arr;
  }

  // ---------- cartões ----------
  /** Retorna {closeKey, dueKey} da parcela k (0-based) de uma compra. */
  function installmentInvoice(date, k, card) {
    const p = parse(date);
    const effClose = clampDay(p.y, p.m, card.closeDay);
    const closeIdx = p.y * 12 + (p.m - 1) + (p.d > effClose ? 1 : 0) + k;
    const dueIdx = closeIdx + (card.dueDay > card.closeDay ? 0 : 1);
    return { closeKey: keyFromIdx(closeIdx), dueKey: keyFromIdx(dueIdx) };
  }
  function dateInKey(key, day) { const [y, m] = key.split('-').map(Number); return ymd(y, m, clampDay(y, m, day)); }

  /** Todas as faturas de um cartão, indexadas pelo mês de vencimento. */
  function cardInvoices(state, card) {
    const map = {};
    for (const pu of state.purchases || []) {
      if (pu.cardId !== card.id) continue;
      const parts = splitInstallments(pu.amount, pu.n || 1);
      parts.forEach((val, k) => {
        const { closeKey, dueKey } = installmentInvoice(pu.date, k, card);
        const inv = map[dueKey] || (map[dueKey] = {
          cardId: card.id, key: dueKey, items: [], total: 0,
          closeDate: dateInKey(closeKey, card.closeDay), dueDate: dateInKey(dueKey, card.dueDay),
        });
        inv.items.push({ purchaseId: pu.id, name: pu.name, catId: pu.catId, date: pu.date, no: k + 1, of: pu.n || 1, amount: val });
        inv.total += val;
      });
    }
    const paid = state.invoicePaid || {};
    for (const inv of Object.values(map)) {
      const info = paid[`${card.id}|${inv.key}`];
      inv.paid = !!info; inv.paidInfo = info || null;
    }
    return map;
  }
  function allInvoices(state) {
    const out = [];
    for (const c of state.cards || []) out.push(...Object.values(cardInvoices(state, c)));
    return out;
  }
  /** Limite comprometido = soma das parcelas de todas as faturas ainda não pagas. */
  function cardLimits(state, card) {
    const invs = Object.values(cardInvoices(state, card));
    const committed = invs.filter((i) => !i.paid).reduce((a, i) => a + i.total, 0);
    const open = (state.purchases || []).filter((p) => p.cardId === card.id && (p.n || 1) > 1).length;
    return { committed, available: card.limit - committed, usedPct: card.limit ? committed / card.limit : 0, installmentPurchases: open };
  }
  /** Fatura "atual": a de menor vencimento ainda não paga. */
  function currentInvoice(state, card) {
    const invs = Object.values(cardInvoices(state, card)).filter((i) => !i.paid).sort((a, b) => a.key.localeCompare(b.key));
    return invs[0] || null;
  }

  // ---------- contas e saldos ----------
  function accountBalance(state, accId, asOf) {
    const acc = (state.accounts || []).find((a) => a.id === accId);
    let bal = acc ? acc.initial : 0;
    for (const t of state.tx || []) {
      const done = t.status === 'pago' || t.status === 'recebido';
      if (!done || (asOf && t.date > asOf)) continue;
      if (t.type === 'transferencia') {
        if (t.accountId === accId) bal -= t.amount;
        if (t.toAccountId === accId) bal += t.amount;
      } else if (t.accountId === accId) bal += t.type === 'receita' ? t.amount : -t.amount;
    }
    for (const info of Object.values(state.invoicePaid || {})) if (info.accountId === accId && !(asOf && info.date > asOf)) bal -= info.amount;
    return bal;
  }
  // Benefícios (vale alimentação/refeição) ficam separados do saldo de pagamento.
  const BENEFIT_TYPES = ['vale alimentação', 'vale refeição'];
  const isBenefit = (acc) => !!acc && BENEFIT_TYPES.includes(acc.type);
  const benefitIds = (state) => new Set((state.accounts || []).filter(isBenefit).map((a) => a.id));
  const totalBalance = (state, asOf) => (state.accounts || []).filter((a) => !isBenefit(a)).reduce((a, x) => a + accountBalance(state, x.id, asOf), 0);
  const benefitBalance = (state, asOf) => (state.accounts || []).filter(isBenefit).reduce((a, x) => a + accountBalance(state, x.id, asOf), 0);
  /** Por conta de benefício: saldo atual, quanto entrou e quanto foi gasto no mês. */
  function benefitMonth(state, key, today) {
    return (state.accounts || []).filter(isBenefit).map((a) => {
      let entrou = 0, gasto = 0;
      for (const t of state.tx || []) {
        if (t.accountId !== a.id || t.type === 'transferencia' || monthKey(t.date) !== key) continue;
        if (t.type === 'receita') entrou += t.amount; else gasto += t.amount;
      }
      return { id: a.id, name: a.name, type: a.type, saldo: accountBalance(state, a.id, today), entrou, gasto };
    });
  }

  // ---------- estatísticas mensais ----------
  function monthStats(state, key, invoices) {
    const invs = invoices || allInvoices(state); const ben = benefitIds(state);
    let receitas = 0, despesas = 0, recebidas = 0, pagas = 0, faturas = 0; const byCat = {};
    for (const t of state.tx || []) {
      if (t.type === 'transferencia' || monthKey(t.date) !== key || ben.has(t.accountId)) continue; // benefício não entra no saldo do mês
      if (t.type === 'receita') { receitas += t.amount; if (t.status === 'recebido') recebidas += t.amount; }
      else { despesas += t.amount; byCat[t.catId] = (byCat[t.catId] || 0) + t.amount; if (t.status === 'pago') pagas += t.amount; }
    }
    for (const inv of invs) {
      if (inv.key !== key) continue;
      despesas += inv.total; faturas += inv.total; if (inv.paid) pagas += inv.total;
      for (const it of inv.items) byCat[it.catId] = (byCat[it.catId] || 0) + it.amount;
    }
    return { key, receitas, despesas, saldo: receitas - despesas, recebidas, pagas, faturas, byCat };
  }

  /** Visão anual. Meses futuros: receitas = lançadas ou média dos 3 meses anteriores;
      despesas = o maior entre o lançado e a média. */
  function yearView(state, year, today) {
    today = today || todayStr();
    const curKey = monthKey(today);
    const invs = allInvoices(state);
    const months = [];
    let acum = 0;
    for (let m = 1; m <= 12; m++) {
      const key = `${year}-${pad(m)}`;
      const st = monthStats(state, key, invs);
      let { receitas, despesas } = st; let proj = false;
      if (key > curKey) {
        proj = true;
        const prev = [];
        for (let i = 1; i <= 3; i++) { const s = monthStats(state, addMonthsKey(curKey, -i + 1), invs); if (s.receitas || s.despesas) prev.push(s); }
        // média dos últimos 3 meses (incluindo o atual) com movimento
        const avgR = prev.length ? Math.round(prev.reduce((a, s) => a + s.receitas, 0) / prev.length) : 0;
        const avgD = prev.length ? Math.round(prev.reduce((a, s) => a + s.despesas, 0) / prev.length) : 0;
        receitas = receitas > 0 ? receitas : avgR;
        despesas = Math.max(despesas, avgD);
      }
      const saldo = receitas - despesas; acum += saldo;
      months.push({ key, receitas, despesas, saldo, acum, proj });
    }
    const tot = months.reduce((a, x) => ({ r: a.r + x.receitas, d: a.d + x.despesas }), { r: 0, d: 0 });
    return { months, receitas: tot.r, despesas: tot.d, saldo: tot.r - tot.d };
  }

  // ---------- limite de gastos ----------
  /** Limite do mês: o definido pelo usuário; senão a soma dos orçamentos por categoria; senão as receitas do mês. */
  function spendingLimit(state, key, receitas) {
    const st = (state && state.settings) || {};
    if (st.monthLimit > 0) return { value: st.monthLimit, source: 'limite mensal definido por você' };
    const b = ((state && state.categories) || []).filter((c) => c.type === 'despesa' && c.budget > 0).reduce((a, c) => a + c.budget, 0);
    if (b > 0) return { value: b, source: 'soma dos orçamentos por categoria' };
    if (receitas > 0) return { value: receitas, source: 'receitas do mês' };
    return { value: 0, source: 'sem limite definido' };
  }
  /** 'ok' dentro do limite, 'bad' acima, 'none' sem limite. */
  const limitStatus = (spent, limit) => (limit > 0 ? (spent <= limit ? 'ok' : 'bad') : 'none');
  const isOverdue = (dateStr, today) => dateStr < (today || todayStr());

  // ---------- dívidas ----------
  /** strategy: 'bola-de-neve' | 'avalanche' | 'minimo' (cada uma paga só a sua parcela, sem rolagem).
      debts: [{id,name,balance(c),rate(%a.m.),payment(c)}] ; extra em centavos/mês. */
  function simulateDebts(debts, strategy, extra) {
    extra = extra || 0;
    const ds = debts.filter((d) => d.balance > 0).map((d) => ({ id: d.id, name: d.name, bal: d.balance, rate: d.rate / 100, pay: d.payment, done: null }));
    const order = ds.slice();
    if (strategy === 'bola-de-neve') order.sort((a, b) => a.bal - b.bal);
    else if (strategy === 'avalanche') order.sort((a, b) => b.rate - a.rate || a.bal - b.bal);
    const rollover = strategy !== 'minimo';
    const series = [ds.reduce((a, d) => a + d.bal, 0)];
    let months = 0, interest = 0, paid = 0;
    while (ds.some((d) => d.bal > 0) && months < 600) {
      months++;
      let pool = rollover ? extra : 0;
      for (const d of ds) { if (d.bal > 0) { const i = Math.round(d.bal * d.rate); d.bal += i; interest += i; } }
      for (const d of ds) {
        if (d.bal <= 0) { if (rollover) pool += d.pay; continue; }
        const p = Math.min(d.pay, d.bal); d.bal -= p; paid += p;
        if (d.bal === 0) { d.done = months; if (rollover) pool += d.pay - p; }
      }
      if (rollover) {
        for (const d of order) {
          if (pool <= 0) break;
          if (d.bal > 0) { const p = Math.min(pool, d.bal); d.bal -= p; pool -= p; paid += p; if (d.bal === 0 && d.done === null) d.done = months; }
        }
      }
      series.push(ds.reduce((a, d) => a + d.bal, 0));
    }
    const finished = !ds.some((d) => d.bal > 0);
    return {
      strategy, months: finished ? months : null, finished, interest, totalPaid: paid, series,
      order: order.map((d) => ({ id: d.id, name: d.name, payoffMonth: d.done })),
    };
  }
  function compareDebtStrategies(debts, extra) {
    const snow = simulateDebts(debts, 'bola-de-neve', extra);
    const aval = simulateDebts(debts, 'avalanche', extra);
    const base = simulateDebts(debts, 'minimo', 0);
    return { snow, aval, base,
      savingSnow: base.finished && snow.finished ? base.interest - snow.interest : null,
      savingAval: base.finished && aval.finished ? base.interest - aval.interest : null };
  }

  // ---------- juros compostos / investimentos ----------
  const monthlyRate = (annualPct) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;
  /** Aportes ao FINAL de cada mês. */
  function futureValue(initial, monthly, annualPct, months) {
    const r = monthlyRate(annualPct); let v = initial; const series = [Math.round(v)];
    for (let i = 1; i <= months; i++) { v = v * (1 + r) + monthly; series.push(Math.round(v)); }
    const invested = initial + monthly * months;
    return { final: Math.round(v), invested, interest: Math.round(v) - invested, series };
  }
  function investmentValueAt(inv, date) {
    const g = (amount, from) => {
      const d = diffDays(from, date); if (d < 0) return 0;
      return amount * Math.pow(1 + (inv.rate || 0) / 100, d / 365);
    };
    let v = g(inv.initial || 0, inv.startDate);
    for (const c of inv.contribs || []) v += g(c.amount, c.date);
    return Math.round(v);
  }
  const investmentInvested = (inv) => (inv.initial || 0) + (inv.contribs || []).reduce((a, c) => a + c.amount, 0);

  // ---------- metas ----------
  function goalMonthly(goal, today) {
    today = today || todayStr();
    const remaining = Math.max(0, goal.target - goal.saved);
    if (remaining === 0) return { remaining: 0, months: 0, monthly: 0 };
    const months = Math.max(1, keyToIdx(monthKey(goal.date)) - keyToIdx(monthKey(today)));
    return { remaining, months, monthly: Math.ceil(remaining / months) };
  }

  // ---------- assistente (regras locais) ----------
  function upcomingItems(state, today, days) {
    const limit = addDays(today, days); const out = [];
    for (const t of state.tx || []) {
      if (t.type === 'transferencia') continue;
      const pending = t.status === 'pendente';
      if (pending && t.date <= limit) out.push({ date: t.date, label: t.desc, amount: t.amount, kind: t.type === 'receita' ? 'receber' : 'pagar' });
    }
    for (const inv of allInvoices(state)) {
      if (!inv.paid && inv.dueDate <= limit) {
        const card = state.cards.find((c) => c.id === inv.cardId);
        out.push({ date: inv.dueDate, label: `Fatura ${card ? card.name : ''}`, amount: inv.total, kind: 'fatura' });
      }
    }
    for (const d of state.debts || []) {
      if (d.status === 'quitada' || !d.dueDay) continue;
      const p = parse(today); let dt = ymd(p.y, p.m, clampDay(p.y, p.m, d.dueDay));
      if (dt < today) dt = addMonths(dt, 1);
      if (dt <= limit) out.push({ date: dt, label: `Dívida: ${d.name}`, amount: d.payment, kind: 'divida' });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  function assistant(state, today) {
    today = today || todayStr();
    const tips = []; const key = monthKey(today); const invs = allInvoices(state);
    const cats = Object.fromEntries((state.categories || []).map((c) => [c.id, c]));
    // vencimentos
    const soon = upcomingItems(state, today, 7).filter((i) => i.kind !== 'receber');
    soon.slice(0, 4).forEach((i) => {
      const d = diffDays(today, i.date);
      tips.push({ level: d < 0 ? 'alerta' : 'aviso', text: `${i.label} ${d < 0 ? 'venceu há ' + (-d) + ' dia(s)' : d === 0 ? 'vence hoje' : 'vence em ' + d + ' dia(s)'} (${brl(i.amount)}).` });
    });
    // orçamento
    const cur = monthStats(state, key, invs);
    for (const c of state.categories || []) {
      if (c.budget > 0 && (cur.byCat[c.id] || 0) > c.budget)
        tips.push({ level: 'alerta', text: `Orçamento de ${c.name} ultrapassado: ${brl(cur.byCat[c.id])} de ${brl(c.budget)}.` });
    }
    const lim = spendingLimit(state, key, cur.receitas);
    if (lim.value > 0 && cur.despesas > lim.value)
      tips.push({ level: 'alerta', text: `Gastos do mês acima do limite: ${brl(cur.despesas)} de ${brl(lim.value)} (${lim.source}).` });
    // gastando demais vs média
    const prev = [1, 2, 3].map((i) => monthStats(state, addMonthsKey(key, -i), invs)).filter((s) => s.despesas > 0);
    if (prev.length) {
      for (const [catId, val] of Object.entries(cur.byCat)) {
        const avg = prev.reduce((a, s) => a + (s.byCat[catId] || 0), 0) / prev.length;
        if (avg > 0 && val > avg * 1.3 && val - avg > 5000)
          tips.push({ level: 'aviso', text: `Você está gastando ${Math.round((val / avg - 1) * 100)}% a mais em ${(cats[catId] || {}).name || 'categoria'} do que a média dos últimos meses.` });
      }
    }
    // onde economizar
    const top = Object.entries(cur.byCat).filter(([id]) => cats[id] && !cats[id].essential).sort((a, b) => b[1] - a[1]).slice(0, 2);
    top.forEach(([id, v]) => { if (v > 10000) tips.push({ level: 'dica', text: `Reduzir 10% em ${cats[id].name} economiza ${brl(Math.round(v * 0.1))} por mês.` }); });
    // meses negativos
    const yv = yearView(state, parse(today).y, today);
    const neg = yv.months.filter((m) => m.key > key && m.saldo < 0).slice(0, 3);
    if (neg.length) tips.push({ level: 'alerta', text: `Saldo previsto negativo em: ${neg.map((m) => monthLabel(m.key)).join(', ')}.` });
    // guardar
    if (cur.receitas > 0) {
      const sugerido = Math.max(0, Math.min(Math.round(cur.receitas * 0.2), cur.saldo));
      if (sugerido > 0) tips.push({ level: 'dica', text: `Sugestão: guardar ${brl(sugerido)} este mês (até 20% das receitas, sem comprometer o saldo).` });
      else if (cur.saldo <= 0) tips.push({ level: 'alerta', text: 'As despesas do mês igualam ou superam as receitas. Revise categorias variáveis.' });
    }
    // limite de cartão
    for (const c of state.cards || []) {
      const l = cardLimits(state, c);
      if (l.usedPct >= 0.8) tips.push({ level: 'aviso', text: `Cartão ${c.name}: ${Math.round(l.usedPct * 100)}% do limite comprometido.` });
    }
    // dívidas
    const ativas = (state.debts || []).filter((d) => d.status !== 'quitada' && d.balance > 0);
    if (ativas.length) {
      const hi = ativas.slice().sort((a, b) => b.rate - a.rate)[0];
      tips.push({ level: 'dica', text: `Dívida de maior juros: ${hi.name} (${fmtPct(hi.rate)} a.m.). Pagamentos extras nela reduzem mais os juros (método avalanche).` });
    }
    // reserva
    if (state.settings && state.settings.emergencyTarget > 0) {
      const have = (state.investments || []).filter((i) => i.kind === 'reserva').reduce((a, i) => a + investmentValueAt(i, today), 0);
      if (have < state.settings.emergencyTarget)
        tips.push({ level: 'dica', text: `Faltam ${brl(state.settings.emergencyTarget - have)} para completar sua reserva de emergência.` });
    }
    if (!tips.length) tips.push({ level: 'ok', text: 'Tudo em ordem por enquanto. Continue registrando seus lançamentos.' });
    return tips;
  }


  // ---------- assistente em conversa (regras locais; nada sai do aparelho) ----------
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const has = (t, ...ws) => ws.some((w) => t.includes(w));
  function findAmount(text) {
    const m = String(text).match(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?|\d+\.\d{1,2})/);
    if (!m) return 0;
    const raw = /^\d+\.\d{1,2}$/.test(m[1]) ? m[1].replace('.', ',') : m[1];
    return parseMoney(raw) || 0;
  }
  /** Responde em linguagem simples usando só os dados do usuário. Retorna { text, lines[] }. */
  function ask(state, question, today) {
    today = today || todayStr(); const q = norm(question); const key = monthKey(today); const invs = allInvoices(state);
    const cur = monthStats(state, key, invs); const lim = spendingLimit(state, key, cur.receitas);
    const p = parse(today); const left = daysIn(p.y, p.m) - p.d + 1; const R = (text, lines) => ({ text, lines: lines || [] });
    const catName = (id) => { const c = (state.categories || []).find((x) => x.id === id); return c ? c.name : 'Sem categoria'; };
    const amount = findAmount(question);
    if (has(q, 'posso comprar', 'posso gastar', 'cabe', 'consigo comprar', 'vale comprar') && amount > 0) {
      const room = lim.value > 0 ? lim.value - cur.despesas : null; const bal = totalBalance(state, today);
      const lines = [`Valor: ${brl(amount)}`, `Saldo nas contas: ${brl(bal)}`];
      if (room != null) lines.push(`Espaço no limite do mês: ${brl(Math.max(0, room))}`);
      if (amount > bal) return R(`Hoje o saldo nas contas (${brl(bal)}) não cobre ${brl(amount)}. Se for no cartão, confira o limite disponível antes.`, lines);
      if (room != null && amount > room) return R(`Dá para pagar, mas passaria do limite de gastos do mês em ${brl(amount - room)}. Se não for essencial, considere esperar o próximo mês.`, lines);
      return R(`Cabe: o valor fica dentro do seu saldo${room != null ? ' e do limite do mês' : ''}. Depois dessa compra ${room != null ? 'ainda sobram ' + brl(room - amount) + ' no limite' : 'seu saldo seria ' + brl(bal - amount)}.`, lines);
    }
    if (has(q, 'por dia', 'diario', 'diaria', 'quanto posso gastar', 'quanto sobra')) {
      if (!(lim.value > 0)) return R('Você ainda não tem um limite definido. Informe um em Mais → Configurações → Limite de gastos do mês e eu calculo o valor por dia.');
      const room = lim.value - cur.despesas;
      if (room <= 0) return R(`Os gastos do mês já passaram do limite em ${brl(-room)}. O ideal agora é segurar as despesas variáveis até o fim do mês.`, [`Limite: ${brl(lim.value)}`, `Gasto: ${brl(cur.despesas)}`]);
      return R(`Você pode gastar cerca de ${brl(Math.floor(room / left))} por dia até o fim do mês e continuar dentro do limite.`, [`Limite: ${brl(lim.value)} (${lim.source})`, `Já gasto: ${brl(cur.despesas)}`, `Sobra: ${brl(room)} em ${left} dia(s)`]);
    }
    if (has(q, 'vale', 'beneficio', 'refeicao', 'ticket', 'alimentacao e refeicao', 'cartao alimentacao')) {
      const bm = benefitMonth(state, key, today);
      if (!bm.length) return R('Você ainda não cadastrou nenhum vale. Em Mais → Contas bancárias, crie uma conta do tipo "vale alimentação" ou "vale refeição".');
      return R(`Seus benefícios somam ${brl(bm.reduce((a, b) => a + b.saldo, 0))} e ficam separados do saldo do mês.`, bm.map((b) => `${b.name}: saldo ${brl(b.saldo)} • entrou ${brl(b.entrou)} • gasto ${brl(b.gasto)} no mês`));
    }
    if (has(q, 'saldo', 'quanto tenho', 'dinheiro')) {
      const accs = (state.accounts || []).map((a) => `${a.name}: ${brl(accountBalance(state, a.id, today))}`);
      return R(`Seu saldo total nas contas é ${brl(totalBalance(state, today))}.`, accs.length ? accs : ['Cadastre uma conta em Mais → Contas bancárias para ver o saldo.']);
    }
    if (has(q, 'maiores gastos', 'onde gasto', 'onde estou gastando', 'categoria', 'gastei mais', 'gasto mais')) {
      const top = Object.entries(cur.byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (!top.length) return R('Ainda não há despesas registradas neste mês.');
      return R(`Seu maior gasto do mês é ${catName(top[0][0])}, com ${brl(top[0][1])}.`, top.map(([id, v]) => `${catName(id)}: ${brl(v)} (${Math.round((v / (cur.despesas || 1)) * 100)}%)`));
    }
    if (has(q, 'vence', 'vencer', 'vencimento', 'contas a pagar', 'proximas contas', 'o que pagar', 'pendente')) {
      const up = upcomingItems(state, today, 15).filter((i) => i.kind !== 'receber').slice(0, 6);
      if (!up.length) return R('Nenhuma conta pendente ou a vencer nos próximos 15 dias. Tudo em dia.');
      const total = up.reduce((a, i) => a + i.amount, 0);
      return R(`Você tem ${up.length} conta(s) nos próximos 15 dias, somando ${brl(total)}.`, up.map((i) => `${fmtDate(i.date)}${i.date < today ? ' (atrasada)' : ''} • ${i.label}: ${brl(i.amount)}`));
    }
    if (has(q, 'divida', 'devo', 'quitar', 'juros')) {
      const at = (state.debts || []).filter((d) => d.status !== 'quitada' && d.balance > 0);
      if (!at.length) return R('Você não tem dívidas ativas cadastradas.');
      const hi = at.slice().sort((a, b) => b.rate - a.rate)[0]; const tot = at.reduce((a, d) => a + d.balance, 0);
      return R(`Você deve ${brl(tot)} em ${at.length} dívida(s). Pague primeiro (além do mínimo) a de maior juros: ${hi.name}, ${fmtPct(hi.rate)} ao mês.`, at.map((d) => `${d.name}: ${brl(d.balance)} • juros ${fmtPct(d.rate)} a.m.`));
    }
    if (has(q, 'sonho', 'meta', 'objetivo', 'conquista')) {
      const gs = (state.goals || []).filter((g) => g.saved < g.target);
      if (!gs.length) return R('Nenhum sonho em andamento. Cadastre um em Sonhos para eu calcular quanto guardar por mês.');
      return R(`Você tem ${gs.length} sonho(s) em andamento.`, gs.map((g) => { const m = goalMonthly(g, today); return `${g.name}: faltam ${brl(m.remaining)}; guardando ${brl(m.monthly)} por mês chega em ${m.months} mês(es).`; }));
    }
    if (has(q, 'cartao', 'fatura')) {
      const cs = state.cards || [];
      if (!cs.length) return R('Nenhum cartão cadastrado ainda. Cadastre em Cartões.');
      return R('Situação dos seus cartões:', cs.map((c) => { const l = cardLimits(state, c); const inv = currentInvoice(state, c); return `${c.name}: ${Math.round(l.usedPct * 100)}% do limite usado • fatura atual ${brl(inv ? inv.total : 0)}`; }));
    }
    if (has(q, 'economizar', 'economia', 'cortar', 'reduzir', 'dica', 'guardar')) {
      const tips = assistant(state, today).filter((t) => t.level === 'dica' || t.level === 'alerta').slice(0, 4);
      return R('Algumas ideias com base nos seus números:', tips.map((t) => t.text));
    }
    if (has(q, 'reserva', 'emergencia')) {
      const have = (state.investments || []).filter((i) => i.kind === 'reserva').reduce((a, i) => a + investmentValueAt(i, today), 0); const tg = (state.settings || {}).emergencyTarget || 0;
      return tg > 0 ? R(have >= tg ? 'Sua reserva de emergência já atingiu a meta.' : `Faltam ${brl(tg - have)} para completar a reserva de emergência.`, [`Guardado: ${brl(have)}`, `Meta: ${brl(tg)}`]) : R(`Você tem ${brl(have)} na reserva. Defina uma meta em Poupança e investimentos → Reserva.`);
    }
    if (has(q, 'mes', 'resumo', 'como estou', 'situacao', 'balanco', 'receita', 'despesa')) {
      const st = cur.saldo >= 0 ? 'positivo' : 'negativo';
      const lines = [`Receitas: ${brl(cur.receitas)}`, `Despesas: ${brl(cur.despesas)}`, `Saldo do mês: ${brl(cur.saldo)}`];
      if (lim.value > 0) lines.push(`Limite de gastos: ${brl(lim.value)} (${cur.despesas > lim.value ? 'acima' : 'dentro'})`);
      return R(`Neste mês seu resultado está ${st}.`, lines);
    }
    return R('Ainda não entendi essa pergunta. Posso ajudar com o saldo, o resumo do mês, quanto posso gastar por dia, maiores gastos, contas a vencer, dívidas, sonhos, cartões e dicas de economia. Também pergunto "posso comprar 300?" para ver se cabe.');
  }

  return {
    pad, ymd, parse, daysIn, clampDay, keyFromIdx, keyToIdx, monthKey, addMonthsKey, addMonths, addDays, todayStr, diffDays,
    MESES, monthLabel, monthShort, fmtDate, brl, numBr, parseMoney, parsePct, fmtPct, splitInstallments,
    installmentInvoice, dateInKey, cardInvoices, allInvoices, cardLimits, currentInvoice,
    accountBalance, totalBalance, isBenefit, benefitBalance, benefitMonth, BENEFIT_TYPES, monthStats, yearView,
    simulateDebts, compareDebtStrategies, monthlyRate, futureValue, investmentValueAt, investmentInvested,
    goalMonthly, upcomingItems, assistant, ask, spendingLimit, limitStatus, isOverdue,
  };
});
