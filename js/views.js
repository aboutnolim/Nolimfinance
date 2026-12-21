/* Telas principais: navegação, painel, lançamentos e cartões. */
(function () {
  'use strict';
  const { h, mount, openModal, closeModal, toast, field, input, money, date, select, check, barsChart, donut, legend, bar, limitBar } = window.UI;
  const D = window.Dom;
  const S = () => Store.state;
  const nav = { view: 'home', month: D.monthKey(D.todayStr()), year: new Date().getFullYear(), sel: {}, f: { type: '', status: '', cat: '', q: '' } };
  const V = {}, A = {}, F = {}, C = {};
  const root = () => document.getElementById('app');
  const save = () => Store.save();

  const cat = (id) => S().categories.find((c) => c.id === id);
  const catName = (id) => (cat(id) ? cat(id).name : 'Sem categoria');
  const accName = (id) => (S().accounts.find((a) => a.id === id) || { name: '—' }).name;
  const cardName = (id) => (S().cards.find((c) => c.id === id) || { name: '—' }).name;
  const num = (v, min, max, dflt) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt; };
  const empty = (txt) => h('div.card.empty', txt);
  const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);

  function render() {
    const page = h('div', V[nav.view](), navBar());
    if (nav.view === 'home' || nav.view === 'movs') page.appendChild(h('button.fab', { 'data-act': 'new-tx', 'aria-label': 'Novo lançamento' }, Icons.get('plus', 26)));
    mount(root(), page);
  }
  function go(view, extra) { nav.view = view; Object.assign(nav, extra || {}); render(); window.scrollTo(0, 0); }
  const TABS = [['home', 'home', 'Início'], ['movs', 'receipt', 'Lançamentos'], ['cards', 'card', 'Cartões'], ['goals', 'star', 'Sonhos'], ['more', 'grid', 'Mais']];
  function navBar() {
    const main = ['home', 'movs', 'cards', 'card', 'goals'];
    const active = nav.view === 'card' ? 'cards' : main.includes(nav.view) ? nav.view : 'more';
    return h('nav.bottom', TABS.map(([v, ic, t]) => h('button', { 'data-act': 'go', 'data-view': v, class: v === active ? 'on' : '' }, h('span.ic', Icons.get(ic, 22)), h('span.lb', t))));
  }
  const head = (title, back) => h('div.row', back ? h('button.icon', { 'data-act': 'go', 'data-view': back, 'aria-label': 'Voltar' }, Icons.get('back', 20)) : null, h('h1.grow', title));
  function monthNav() {
    return h('div.mnav', h('button.icon', { 'data-act': 'month', 'data-d': '-1', 'aria-label': 'Mês anterior' }, Icons.get('back', 20)), h('b', D.monthLabel(nav.month)), h('button.icon', { 'data-act': 'month', 'data-d': '1', 'aria-label': 'Próximo mês' }, Icons.get('next', 20)));
  }
  const statusBadge = (st) => h('span.badge' + (st === 'pago' || st === 'recebido' ? '.ok' : st === 'atrasado' || st === 'atrasada' ? '.bad' : '.wa'), st);
  const txStatus = (t) => (t.status === 'pendente' && D.isOverdue(t.date) ? 'atrasado' : t.status);
  const invStatus = (i) => (i.paid ? 'pago' : D.isOverdue(i.dueDate) ? 'atrasada' : 'pendente');

  function totals() {
    const st = S(), t = D.todayStr(); let inv = 0, sav = 0;
    for (const i of st.investments) { const v = D.investmentValueAt(i, t); if (i.kind === 'investimento') inv += v; else sav += v; }
    return { debt: sum(st.debts.filter((d) => d.status !== 'quitada'), (d) => d.balance), inv, sav };
  }
  const kpi = (l, v, cls, extra) => h('div.card.kpi', h('div.l', l), h('div.v' + (cls ? '.' + cls : ''), v), extra || null);
  const delta = (cur, prev, goodUp) => {
    if (!prev) return h('div.mute', 'sem mês anterior');
    const p = ((cur - prev) / Math.abs(prev)) * 100; const good = goodUp ? p >= 0 : p <= 0;
    return h('div', { class: 'mute ' + (good ? 'pos' : 'neg') }, `${p >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(p))}% vs mês anterior`);
  };

  // ---------- INÍCIO ----------
  const carryDesc = (key) => 'Saldo de ' + D.monthLabel(key);
  function prevTab(key, prev, cur) {
    const pk = D.addMonthsKey(key, -1), done = S().tx.some((t) => D.monthKey(t.date) === key && t.desc === carryDesc(pk));
    return [h('div.card.hero.kpi', h('div.l', 'Sobrou em ' + D.monthLabel(pk)), h('div.v', D.brl(prev.saldo)), h('div.l', `Receitas ${D.brl(prev.receitas)} • Gastos ${D.brl(prev.despesas)}`)),
      h('div.card', h('p.mute', 'O saldo de cada mês é calculado separado: o que sobra não soma sozinho no mês seguinte. Se quiser usar essa sobra agora, some-a ao mês atual.'),
        done ? h('span.badge.ok', 'Já somado em ' + D.monthLabel(key)) : h('button', { 'data-act': 'carry-over', 'data-pk': pk }, 'Somar ao mês atual (' + D.brl(prev.saldo) + ')'),
        h('div.mute', 'Isso cria uma receita "' + carryDesc(pk) + '" neste mês. Você pode excluí-la depois em Lançamentos.'))];
  }
  A['home-tab'] = (ds) => { nav.homeTab = ds.t; render(); };
  A['carry-over'] = (ds) => {
    const st = S(), pk = ds.pk, prev = D.monthStats(st, pk, D.allInvoices(st)); if (prev.saldo <= 0) return;
    const rc = st.categories.find((c) => c.type === 'receita' && c.name === 'Outras receitas') || st.categories.find((c) => c.type === 'receita');
    if (!st.accounts.length) { toast('Cadastre uma conta primeiro.'); return go('accounts'); }
    const key = nav.month; if (key !== D.addMonthsKey(pk, 1)) return;
    if (st.tx.some((t) => D.monthKey(t.date) === key && t.desc === carryDesc(pk))) return toast('Já somado.');
    st.tx.push({ id: Store.uid(), groupId: null, type: 'receita', desc: carryDesc(pk), amount: prev.saldo, date: D.dateInKey(key, 1), accountId: st.accounts[0].id, notes: 'Sobra do mês anterior', toAccountId: null, catId: rc ? rc.id : null, sub: '', method: 'Pix', fixed: false, status: 'recebido' });
    save(); nav.homeTab = 'mes'; toast('Sobra somada ao mês.'); render();
  };
  // gasto rápido (dia a dia)
  const DAILY_IDS = ['Mercado', 'Alimentação', 'Padaria e lanches', 'Café', 'Transporte', 'Higiene e limpeza', 'Saúde', 'Lazer', 'Compras', 'Pets'];
  A['quick-exp'] = () => {
    const st = S(); if (!st.accounts.length) { toast('Cadastre uma conta primeiro.'); return go('accounts'); }
    const cats = DAILY_IDS.map((n) => st.categories.find((c) => c.type === 'despesa' && c.name === n)).filter(Boolean);
    const first = cats[0] || st.categories.find((c) => c.type === 'despesa');
    const form = h('form', { 'data-form': 'quick-exp' },
      field('Valor (R$)', money('amount', 0)),
      h('label', 'Categoria'), h('input', { type: 'hidden', name: 'catId', value: first ? first.id : '' }),
      h('div.chips.wrapchips', cats.map((c, i) => h('button.chip' + (i === 0 ? '.on' : ''), { type: 'button', 'data-act': 'qe-cat', 'data-id': c.id }, c.name))),
      field('Descrição (opcional)', input('desc', '', { maxlength: 80, placeholder: 'Ex.: pão, uber, farmácia' })),
      field('Data', date('date', D.todayStr())),
      field('Conta', select('accountId', st.accounts.map((a) => ({ v: a.id, t: a.name })), st.accounts[0].id)),
      h('button', { type: 'submit' }, 'Salvar gasto'));
    openModal('Gasto do dia a dia', form);
    const a = form.querySelector('input[name=amount]'); if (a) a.focus();
  };
  A['qe-cat'] = (ds, el) => { const f = el.closest('form'); f.elements.catId.value = ds.id; f.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el)); };
  F['quick-exp'] = (form) => {
    const st = S(), v = window.UI.fd(form), amount = D.parseMoney(v.amount);
    if (!(amount > 0)) return toast('Informe um valor maior que zero.');
    const c = st.categories.find((x) => x.id === v.catId); if (!c || !v.date) return toast('Escolha a categoria e a data.');
    st.tx.push({ id: Store.uid(), groupId: null, type: 'despesa', desc: (v.desc || '').trim().slice(0, 80) || c.name, amount, date: v.date, accountId: v.accountId, notes: '', toAccountId: null, catId: c.id, sub: '', method: 'Pix', fixed: false, status: 'pago' });
    save(); closeModal(); toast('Gasto registrado.'); render();
  };

  V.home = () => {
    const st = S(), key = nav.month, invs = D.allInvoices(st);
    const cur = D.monthStats(st, key, invs), prev = D.monthStats(st, D.addMonthsKey(key, -1), invs), T = totals();
    const lim = D.spendingLimit(st, key, cur.receitas), over = lim.value > 0 && cur.despesas > lim.value;
    const six = []; for (let i = 5; i >= 0; i--) { const k = D.addMonthsKey(key, -i), m = D.monthStats(st, k, invs); six.push({ label: D.monthShort(k), title: D.monthLabel(k), a: m.receitas, b: m.despesas, status: D.limitStatus(m.despesas, D.spendingLimit(st, k, m.receitas).value) }); }
    const cats = Object.entries(cur.byCat).sort((a, b) => b[1] - a[1]), maxCat = cats.length ? cats[0][1] : 1;
    const today = D.todayStr();
    const tips = D.assistant(st).filter((t) => t.level !== 'ok').slice(0, 3);
    const up = D.upcomingItems(st, D.todayStr(), 15).filter((i) => i.kind !== 'receber').slice(0, 6);
    const goals = st.goals.filter((g) => g.saved < g.target).slice(0, 3);
    return h('div', h('div.row.between', h('h1', 'Saldo Pessoal'), window.Sync ? window.Sync.chip() : null), monthNav(),
      prev.saldo > 0 ? h('div.seg', h('button', { 'data-act': 'home-tab', 'data-t': 'mes', class: nav.homeTab !== 'anterior' ? 'on' : '' }, 'Este mês'), h('button', { 'data-act': 'home-tab', 'data-t': 'anterior', class: nav.homeTab === 'anterior' ? 'on' : '' }, 'Saldo do mês anterior')) : null,
      nav.homeTab === 'anterior' && prev.saldo > 0 ? prevTab(key, prev, cur) : [
      h('div.card.hero.kpi', h('div.l', 'Saldo do mês (receitas − despesas)'), h('div.v', D.brl(cur.saldo)), h('div.l', `Recebido ${D.brl(cur.recebidas)} • Pago ${D.brl(cur.pagas)} • Disponível agora ${D.brl(cur.recebidas - cur.pagas)}`), h('div.l', `Nas contas: ${D.brl(D.totalBalance(st))}`)),
      h('button.quick', { 'data-act': 'quick-exp' }, Icons.get('plus', 18), ' Gasto do dia a dia')],
      h('div.grid2',
        kpi('Receitas do mês', D.brl(cur.receitas), 'pos', delta(cur.receitas, prev.receitas, true)),
        kpi('Despesas do mês', D.brl(cur.despesas), lim.value > 0 ? (over ? 'neg' : 'pos') : '', delta(cur.despesas, prev.despesas, false)),
        kpi('Sobrou no mês', D.brl(Math.max(0, cur.saldo)), cur.saldo >= 0 ? 'pos' : 'neg', cur.saldo < 0 ? h('div.mute.neg', 'Faltou ' + D.brl(-cur.saldo)) : null),
        kpi('Total de dívidas', D.brl(T.debt), T.debt ? 'neg' : ''),
        kpi('Total investido', D.brl(T.inv)), kpi('Total guardado', D.brl(T.sav))),
      (() => { const bm = D.benefitMonth(st, key, today); return bm.length ? [h('h2', 'Vale alimentação e refeição'),
        h('div.card', bm.map((b) => h('div.crow', h('div.row.between', h('b', b.name), h('b', D.brl(b.saldo))), h('div.mute', `${b.type} • entrou ${D.brl(b.entrou)} • gasto ${D.brl(b.gasto)} no mês`), bar(b.entrou > 0 ? Math.min(100, (b.gasto / b.entrou) * 100) : 0)))
          , h('p.mute', 'Separado do saldo do mês: não entra nas receitas e despesas do pagamento.'))] : null; })(),
      h('h2', 'Gastos do mês'),
      h('div.card', h('div.row.between', h('b', D.brl(cur.despesas)), lim.value > 0 ? h('span.badge' + (over ? '.bad' : '.ok'), over ? 'acima do limite' : 'dentro do limite') : h('span.mute', 'sem limite')),
        limitBar(cur.despesas, lim.value), h('div.mute', lim.value > 0 ? `Limite ${D.brl(lim.value)} (${lim.source})` : 'Defina um limite em Mais → Configurações.')),
      h('h2', 'Receitas e despesas'), h('div.card', barsChart(six), h('div.legend', h('span', h('i.lg-n'), 'Receitas'), h('span', h('i.lg-a'), 'Despesas dentro do limite'), h('span', h('i.lg-b'), 'Despesas acima do limite'))),
      h('h2', 'Despesas por categoria'),
      cats.length ? h('div.card', h('div.row.donutrow', donut(cats.slice(0, 9).map(([id, val]) => ({ label: catName(id), value: val }))), legend(cats.slice(0, 9).map(([id, val]) => ({ label: catName(id), value: val }))))) : null,
      h('div.card', cats.length ? cats.slice(0, 7).map(([id, v]) => { const c = cat(id), b = c && c.budget; return h('div.crow', h('div.row.between', h('span', catName(id)), h('span', { class: 'mute' + (b && v > b ? ' neg' : '') }, b ? `${D.brl(v)} de ${D.brl(b)}` : D.brl(v))), limitBar(v, b, (v / maxCat) * 100)); }) : h('div.empty', 'Sem despesas neste mês.')),
      h('h2', 'Alertas financeiros'),
      tips.length ? tips.map((t) => h('div.tip.' + t.level, t.text)) : h('div.card.empty', 'Nenhum alerta no momento.'),
      h('h2', 'Próximas contas a vencer'),
      h('div.card', up.length ? up.map((i) => { const late = D.isOverdue(i.date, today); return h('div.item', h('div.grow', h('div.t', i.label), h('div', { class: 'mute' + (late ? ' neg' : '') }, D.fmtDate(i.date) + (late ? ' • atrasado' : ''))), h('div', { class: 'bold' + (late ? ' neg' : '') }, D.brl(i.amount))); }) : h('div.empty', 'Nada vencendo nos próximos 15 dias.')),
      h('h2', 'Metas em andamento'),
      h('div.card', goals.length ? goals.map((g) => h('div', { style: null }, h('div.row.between', h('b', g.name), h('span.mute', Math.round((g.saved / g.target) * 100) + '%')), bar((g.saved / g.target) * 100), h('div.mute', `${D.brl(g.saved)} de ${D.brl(g.target)}`), h('div', { class: 'mute' }, ' '))) : h('div.empty', 'Cadastre seus sonhos na aba Sonhos.')));
  };

  // ---------- LANÇAMENTOS ----------
  V.movs = () => {
    const st = S(), f = nav.f, key = nav.month, invs = D.allInvoices(st);
    const q = f.q.trim().toLowerCase();
    let list = st.tx.filter((t) => D.monthKey(t.date) === key);
    if (f.type) list = list.filter((t) => t.type === f.type);
    if (f.status) list = list.filter((t) => t.status === f.status);
    if (f.cat) list = list.filter((t) => t.catId === f.cat);
    if (q) list = list.filter((t) => (t.desc + ' ' + (t.notes || '') + ' ' + catName(t.catId)).toLowerCase().includes(q));
    list.sort((a, b) => b.date.localeCompare(a.date));
    const invRows = (f.type === '' || f.type === 'despesa') && !f.cat && !q ? invs.filter((i) => i.key === key && (!f.status || (f.status === 'pago') === i.paid)) : [];
    const m = D.monthStats(st, key, invs);
    const catSel = select('cat', [{ v: '', t: 'Todas as categorias' }, ...st.categories.map((c) => ({ v: c.id, t: c.name }))], f.cat); catSel.setAttribute('data-change', 'filter');
    const stSel = select('status', [{ v: '', t: 'Todos os status' }, { v: 'pago', t: 'Pago' }, { v: 'recebido', t: 'Recebido' }, { v: 'pendente', t: 'Pendente' }], f.status); stSel.setAttribute('data-change', 'filter');
    const qIn = input('q', f.q, { placeholder: 'Buscar…', type: 'search', 'data-change': 'filter' });
    return h('div', h('h1', 'Lançamentos'), monthNav(),
      h('div.seg', [['', 'Todos'], ['receita', 'Receitas'], ['despesa', 'Despesas'], ['transferencia', 'Transf.']].map(([v, t]) => h('button', { 'data-act': 'ftype', 'data-v': v, class: f.type === v ? 'on' : '' }, t))),
      h('div.grid2', catSel, stSel), h('div', { class: 'noprint' }, qIn),
      h('div.card', h('div.row.between', h('span', 'Receitas ', h('b.pos', D.brl(m.receitas))), h('span', 'Despesas ', h('b.neg', D.brl(m.despesas)))), h('div.row.between', h('span.mute', 'Saldo do mês'), h('b', { class: m.saldo >= 0 ? 'pos' : 'neg' }, D.brl(m.saldo)))),
      h('div.card', list.length || invRows.length ? [
        invRows.map((i) => h('div.item', { 'data-act': 'open-invoice', 'data-card': i.cardId, 'data-key': i.key, role: 'button' }, h('div.dot.neu', Icons.get('card', 20)), h('div.grow', h('div.t', 'Fatura ' + cardName(i.cardId)), h('div.mute', 'Vence ' + D.fmtDate(i.dueDate))), h('div.right', h('div.bold.neg', '-' + D.brl(i.total)), statusBadge(invStatus(i))))),
        list.map(txRow)] : h('div.empty', 'Nenhum lançamento encontrado.')));
  };
  function txRow(t) {
    const isT = t.type === 'transferencia';
    return h('div.item', { 'data-act': 'edit-tx', 'data-id': t.id, role: 'button' }, h('div.dot' + (isT ? '.neu' : t.type === 'receita' ? '.in' : '.out'), Icons.get(isT ? 'swap' : t.type === 'receita' ? 'up' : 'down', 20)),
      h('div.grow', h('div.t', t.desc || '(sem descrição)'), h('div.mute', isT ? `${accName(t.accountId)} → ${accName(t.toAccountId)}` : `${catName(t.catId)}${t.sub ? ' • ' + t.sub : ''} • ${accName(t.accountId)}`)),
      h('div.right', h('div', { class: 'bold ' + (t.type === 'receita' ? 'pos' : isT ? '' : 'neg') }, (t.type === 'receita' ? '+' : isT ? '' : '-') + D.brl(t.amount)), h('div.mute', D.fmtDate(t.date) + ' '), statusBadge(txStatus(t))));
  }
  V.txRow = txRow;

  const METHODS = ['Pix', 'Dinheiro', 'Débito', 'Crédito', 'Boleto', 'Transferência', 'Outro'].map((m) => ({ v: m, t: m }));
  const catOptions = (type) => S().categories.filter((c) => c.type === (type === 'receita' ? 'receita' : 'despesa')).map((c) => ({ v: c.id, t: c.name }));
  function txForm(t) {
    const st = S();
    t = t || { type: 'despesa', date: D.todayStr(), status: 'pago', accountId: (st.accounts[0] || {}).id, method: 'Pix' };
    const isNew = !t.id;
    const form = h('form', { 'data-form': 'tx', 'data-id': t.id || '' },
      h('div', h('label', 'Tipo'), select('type', [{ v: 'despesa', t: 'Despesa' }, { v: 'receita', t: 'Receita' }, { v: 'transferencia', t: 'Transferência entre contas' }], t.type), null),
      field('Descrição', input('desc', t.desc, { required: true, maxlength: 80 })),
      field('Valor (R$)', money('amount', t.amount)), field('Data', date('date', t.date)),
      h('div', { 'data-role': 'cat' }, field('Categoria', select('catId', catOptions(t.type), t.catId)), field('Subcategoria (opcional)', input('sub', t.sub, { maxlength: 40 }))),
      field('Conta', select('accountId', st.accounts.map((a) => ({ v: a.id, t: a.name })), t.accountId)),
      h('div', { 'data-role': 'to' }, field('Conta de destino', select('toAccountId', st.accounts.map((a) => ({ v: a.id, t: a.name })), t.toAccountId))),
      h('div', { 'data-role': 'meth' }, field('Forma de pagamento', select('method', METHODS, t.method || 'Pix'))),
      h('div', { 'data-role': 'stat' }, field('Status', select('status', [], t.status))),
      h('div', { 'data-role': 'fix' }, check('fixed', 'Despesa/receita fixa (não variável)', t.fixed)),
      isNew ? h('div', field('Repetição', select('mode', [{ v: 'unico', t: 'Lançamento único' }, { v: 'recorrente', t: 'Recorrente (mesmo valor todo mês)' }, { v: 'parcelado', t: 'Parcelado (divide o valor total)' }], 'unico')), field('Quantidade de meses/parcelas', input('n', '2', { type: 'number', min: 2, max: 120, inputmode: 'numeric' }))) : null,
      field('Observações', h('textarea', { name: 'notes', maxlength: 300, value: t.notes || '' })),
      h('div.row.wrap', { style: null }, h('button.grow', { type: 'submit' }, 'Salvar'), !isNew ? h('button.danger', { type: 'button', 'data-act': 'del-tx', 'data-id': t.id }, 'Excluir') : null),
      !isNew && t.groupId ? h('button.ghost', { type: 'button', 'data-act': 'del-group', 'data-id': t.id }, 'Excluir toda a série (recorrente/parcelas)') : null);
    form.elements.type.setAttribute('data-change', 'tx-type');
    syncTxForm(form, t.status);
    return form;
  }
  function syncTxForm(form, keepStatus) {
    const type = form.elements.type.value;
    const catSel = form.elements.catId, cur = catSel.value;
    catSel.replaceChildren(...catOptions(type).map((o) => h('option', { value: o.v, selected: o.v === cur }, o.t)));
    const stSel = form.elements.status, wanted = keepStatus || stSel.value;
    const opts = type === 'receita' ? ['recebido', 'pendente'] : ['pago', 'pendente'];
    stSel.replaceChildren(...opts.map((o) => h('option', { value: o, selected: o === wanted }, o)));
    form.querySelector('[data-role=cat]').hidden = type === 'transferencia';
    form.querySelector('[data-role=to]').hidden = type !== 'transferencia';
    form.querySelector('[data-role=meth]').hidden = type === 'transferencia';
    form.querySelector('[data-role=stat]').hidden = type === 'transferencia';
    form.querySelector('[data-role=fix]').hidden = type === 'transferencia';
    form.elements.desc.placeholder = type === 'transferencia' ? 'Ex.: Reserva do mês' : 'Ex.: Supermercado';
  }
  C['tx-type'] = (el) => syncTxForm(el.form);

  A['new-tx'] = () => {
    if (!S().accounts.length) { toast('Cadastre uma conta primeiro.'); return go('accounts'); }
    openModal('Novo lançamento', txForm());
  };
  A['edit-tx'] = (ds) => { const t = S().tx.find((x) => x.id === ds.id); if (t) openModal('Editar lançamento', txForm(t)); };
  F.tx = (form) => {
    const st = S(), v = window.UI.fd(form), id = form.dataset.id;
    const amount = D.parseMoney(v.amount);
    if (!(amount > 0)) return toast('Informe um valor maior que zero.');
    if (!v.date) return toast('Informe a data.');
    const desc = v.desc.trim().slice(0, 80); if (!desc) return toast('Informe a descrição.');
    const type = v.type;
    if (type === 'transferencia' && v.accountId === v.toAccountId) return toast('Escolha contas diferentes.');
    const base = {
      type, desc, date: v.date, accountId: v.accountId, notes: (v.notes || '').slice(0, 300),
      toAccountId: type === 'transferencia' ? v.toAccountId : null, catId: type === 'transferencia' ? null : v.catId,
      sub: type === 'transferencia' ? '' : (v.sub || '').trim().slice(0, 40), method: v.method, fixed: !!v.fixed,
      status: type === 'transferencia' ? 'pago' : v.status,
    };
    if (id) { const t = st.tx.find((x) => x.id === id); if (!t) return; Object.assign(t, base, { amount }); }
    else {
      const mode = v.mode || 'unico', n = mode === 'unico' ? 1 : num(v.n, 2, 120, 2), groupId = n > 1 ? Store.uid() : null;
      const parts = mode === 'parcelado' ? D.splitInstallments(amount, n) : Array(n).fill(amount);
      for (let i = 0; i < n; i++) {
        st.tx.push(Object.assign({ id: Store.uid(), groupId, amount: parts[i] }, base, {
          date: D.addMonths(v.date, i), desc: mode === 'parcelado' ? `${desc} (${i + 1}/${n})` : desc,
          status: i === 0 ? base.status : 'pendente',
        }));
      }
    }
    save(); closeModal(); render(); toast('Salvo!');
  };
  A['del-tx'] = (ds) => { if (!confirm('Excluir este lançamento?')) return; S().tx = S().tx.filter((t) => t.id !== ds.id); save(); closeModal(); render(); };
  A['del-group'] = (ds) => {
    const t = S().tx.find((x) => x.id === ds.id); if (!t || !t.groupId) return;
    if (!confirm('Excluir todos os lançamentos desta série?')) return;
    S().tx = S().tx.filter((x) => x.groupId !== t.groupId); save(); closeModal(); render();
  };

  // ---------- CARTÕES ----------
  const bestDay = (c) => (c.closeDay >= 31 ? 1 : c.closeDay + 1);
  V.cards = () => {
    const st = S();
    return h('div', h('h1', 'Cartões de crédito'),
      st.cards.length ? st.cards.map(cardBlock) : empty('Nenhum cartão cadastrado. Cadastre apenas nome, limite e datas — nunca o número completo.'),
      h('button', { 'data-act': 'new-card' }, '+ Novo cartão'));
  };
  function cardBlock(c) {
    const l = D.cardLimits(S(), c), inv = D.currentInvoice(S(), c);
    return h('div.card',
      h('div.row.between', h('div', h('b', c.name), h('div.mute', (c.bank || '') + (c.last4 ? ' • final ' + c.last4 : ''))), h('button.icon.sm', { 'data-act': 'edit-card', 'data-id': c.id }, 'Editar')),
      h('div', { class: 'row between', 'aria-hidden': 'true' }), limitBar(l.committed, c.limit),
      h('div.grid2', h('div', h('div.mute', 'Limite total'), h('b', D.brl(c.limit))), h('div', h('div.mute', 'Disponível'), h('b', { class: l.available < 0 ? 'neg' : 'pos' }, D.brl(l.available))),
        h('div', h('div.mute', 'Comprometido'), h('b', D.brl(l.committed))), h('div', h('div.mute', 'Melhor dia de compra'), h('b', 'dia ' + bestDay(c)))),
      h('div.mute', `Fecha dia ${c.closeDay} • vence dia ${c.dueDay} • ${l.installmentPurchases} compra(s) parcelada(s)`),
      inv ? h('div.row.between', h('span', 'Fatura em aberto (', D.monthLabel(inv.key), ')'), h('b', { class: D.isOverdue(inv.dueDate) ? 'neg' : '' }, D.brl(inv.total))) : h('div.mute', 'Sem fatura em aberto.'),
      inv && D.isOverdue(inv.dueDate) ? h('div', statusBadge('atrasada'), h('span.mute', ' venceu em ' + D.fmtDate(inv.dueDate))) : null,
      h('div.row.wrap', h('button.grow', { 'data-act': 'open-card', 'data-id': c.id }, 'Faturas'), h('button.ghost.grow', { 'data-act': 'new-purchase', 'data-card': c.id }, '+ Compra')));
  }
  function cardForm(c) {
    c = c || { closeDay: 10, dueDay: 17 };
    return h('form', { 'data-form': 'card', 'data-id': c.id || '' },
      field('Nome do cartão', input('name', c.name, { required: true, maxlength: 40 })), field('Banco / instituição', input('bank', c.bank, { maxlength: 40 })),
      field('Limite total (R$)', money('limit', c.limit)),
      h('div.grid2', field('Dia de fechamento', input('closeDay', c.closeDay, { type: 'number', min: 1, max: 31, required: true, inputmode: 'numeric' })), field('Dia de vencimento', input('dueDay', c.dueDay, { type: 'number', min: 1, max: 31, required: true, inputmode: 'numeric' }))),
      field('Últimos 4 dígitos (opcional)', input('last4', c.last4, { inputmode: 'numeric', maxlength: 4, pattern: '\\d{4}' })),
      h('p.mute', 'O limite disponível e o melhor dia de compra são calculados automaticamente. Não guarde número completo, CVV nem senha.'),
      h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), c.id ? h('button.danger', { type: 'button', 'data-act': 'del-card', 'data-id': c.id }, 'Excluir') : null));
  }
  A['new-card'] = () => openModal('Novo cartão', cardForm());
  A['edit-card'] = (ds) => openModal('Editar cartão', cardForm(S().cards.find((c) => c.id === ds.id)));
  F.card = (form) => {
    const v = window.UI.fd(form), st = S();
    const o = { name: v.name.trim().slice(0, 40), bank: (v.bank || '').trim().slice(0, 40), limit: D.parseMoney(v.limit), closeDay: num(v.closeDay, 1, 31, 10), dueDay: num(v.dueDay, 1, 31, 17), last4: /^\d{4}$/.test(v.last4 || '') ? v.last4 : '' };
    if (!o.name) return toast('Informe o nome.'); if (o.limit <= 0) return toast('Informe o limite.');
    if (form.dataset.id) Object.assign(st.cards.find((c) => c.id === form.dataset.id), o); else st.cards.push(Object.assign({ id: Store.uid() }, o));
    save(); closeModal(); render();
  };
  A['del-card'] = (ds) => {
    if (!confirm('Excluir o cartão e todas as compras dele?')) return;
    const st = S(); st.cards = st.cards.filter((c) => c.id !== ds.id); st.purchases = st.purchases.filter((p) => p.cardId !== ds.id);
    for (const k of Object.keys(st.invoicePaid)) if (k.startsWith(ds.id + '|')) delete st.invoicePaid[k];
    save(); closeModal(); go('cards');
  };
  A['open-card'] = (ds) => go('card', { sel: Object.assign({}, nav.sel, { cardId: ds.id, invKey: null }) });

  function purchaseForm(p, cardId) {
    const st = S(); p = p || { date: D.todayStr(), n: 1, cardId };
    const form = h('form', { 'data-form': 'purchase', 'data-id': p.id || '' },
      field('Nome da compra', input('name', p.name, { required: true, maxlength: 60 })), field('Valor total (R$)', money('amount', p.amount)), field('Data da compra', date('date', p.date)),
      field('Cartão', select('cardId', st.cards.map((c) => ({ v: c.id, t: c.name })), p.cardId)),
      field('Categoria', select('catId', catOptions('despesa'), p.catId)),
      field('Parcelas', input('n', p.n || 1, { type: 'number', min: 1, max: 48, inputmode: 'numeric', 'data-change': 'pu-preview' })),
      h('div.card', { 'data-role': 'preview' }, 'Informe valor e parcelas para ver o valor de cada parcela.'),
      h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), p.id ? h('button.danger', { type: 'button', 'data-act': 'del-purchase', 'data-id': p.id }, 'Excluir') : null));
    form.elements.amount.setAttribute('data-change', 'pu-preview'); form.elements.date.setAttribute('data-change', 'pu-preview'); form.elements.cardId.setAttribute('data-change', 'pu-preview');
    C['pu-preview'](form.elements.n);
    return form;
  }
  C['pu-preview'] = (el) => {
    const f = el.form, amt = D.parseMoney(f.elements.amount.value), n = num(f.elements.n.value, 1, 48, 1), box = f.querySelector('[data-role=preview]');
    if (!(amt > 0)) { box.textContent = 'Informe valor e parcelas para ver o valor de cada parcela.'; return; }
    const parts = D.splitInstallments(amt, n), card = S().cards.find((c) => c.id === f.elements.cardId.value);
    let txt = `${n}x de ${D.brl(parts[0])}` + (parts[n - 1] !== parts[0] ? ` (última ${D.brl(parts[n - 1])})` : '');
    if (card && f.elements.date.value) { const a = D.installmentInvoice(f.elements.date.value, 0, card), b = D.installmentInvoice(f.elements.date.value, n - 1, card); txt += ` — 1ª fatura: venc. ${D.monthLabel(a.dueKey)}${n > 1 ? ', última: ' + D.monthLabel(b.dueKey) : ''}`; }
    box.textContent = txt;
  };
  A['new-purchase'] = (ds) => { if (!S().cards.length) { toast('Cadastre um cartão primeiro.'); return go('cards'); } openModal('Nova compra no cartão', purchaseForm(null, ds.card || (S().cards[0] || {}).id)); };
  A['edit-purchase'] = (ds) => openModal('Editar compra', purchaseForm(S().purchases.find((p) => p.id === ds.id)));
  F.purchase = (form) => {
    const v = window.UI.fd(form), st = S(), amount = D.parseMoney(v.amount);
    if (!(amount > 0)) return toast('Informe um valor maior que zero.'); if (!v.name.trim()) return toast('Informe o nome.');
    const o = { name: v.name.trim().slice(0, 60), amount, date: v.date, cardId: v.cardId, catId: v.catId, n: num(v.n, 1, 48, 1) };
    if (form.dataset.id) Object.assign(st.purchases.find((p) => p.id === form.dataset.id), o); else st.purchases.push(Object.assign({ id: Store.uid() }, o));
    save(); closeModal(); render(); toast('Compra salva!');
  };
  A['del-purchase'] = (ds) => { if (!confirm('Excluir esta compra (todas as parcelas)?')) return; S().purchases = S().purchases.filter((p) => p.id !== ds.id); save(); closeModal(); render(); };

  V.card = () => {
    const st = S(), card = st.cards.find((c) => c.id === nav.sel.cardId);
    if (!card) return h('div', head('Cartão', 'cards'), empty('Cartão não encontrado.'));
    const invs = D.cardInvoices(st, card), keys = Object.keys(invs).sort();
    const curInv = D.currentInvoice(st, card), key = nav.sel.invKey || (curInv ? curInv.key : keys[keys.length - 1] || D.monthKey(D.todayStr()));
    const inv = invs[key]; const l = D.cardLimits(st, card);
    const remaining = {}; for (const i of Object.values(invs)) if (!i.paid) for (const it of i.items) { const r = remaining[it.purchaseId] || (remaining[it.purchaseId] = { left: 0, value: 0 }); r.left++; r.value += it.amount; }
    const open = st.purchases.filter((p) => p.cardId === card.id && (p.n || 1) > 1 && remaining[p.id]);
    const keySel = select('invKey', (keys.includes(key) ? keys : [...keys, key]).sort().map((k) => ({ v: k, t: `${D.monthLabel(k)} — ${invs[k] ? D.brl(invs[k].total) : 'R$ 0,00'}${invs[k] && invs[k].paid ? ' (paga)' : ''}` })), key); keySel.setAttribute('data-change', 'inv-key');
    return h('div', head(card.name, 'cards'),
      h('div.card', h('div.grid2', h('div', h('div.mute', 'Limite disponível'), h('b', D.brl(l.available))), h('div', h('div.mute', 'Limite comprometido'), h('b', D.brl(l.committed)))), limitBar(l.committed, card.limit),
        h('div.mute', `Compras realizadas: ${D.brl(sum(st.purchases.filter((p) => p.cardId === card.id), (p) => p.amount))} • parceladas: ${st.purchases.filter((p) => p.cardId === card.id && p.n > 1).length}`)),
      h('h2', 'Fatura'), keySel,
      inv ? h('div.card', h('div.row.between', h('b', 'Total ' + D.brl(inv.total)), statusBadge(invStatus(inv))), h('div.mute', `Fecha ${D.fmtDate(inv.closeDate)} • vence ${D.fmtDate(inv.dueDate)}`),
        inv.items.sort((a, b) => b.date.localeCompare(a.date)).map((it) => h('div.item', { 'data-act': 'edit-purchase', 'data-id': it.purchaseId, role: 'button' }, h('div.grow', h('div.t', it.name + (it.of > 1 ? ` (${it.no}/${it.of})` : '')), h('div.mute', `${catName(it.catId)} • compra em ${D.fmtDate(it.date)}`)), h('b', D.brl(it.amount)))),
        inv.paid ? h('div', h('div.mute', `Paga em ${D.fmtDate(inv.paidInfo.date)} (${accName(inv.paidInfo.accountId)})`), h('button.ghost', { 'data-act': 'unpay-invoice', 'data-card': card.id, 'data-key': key }, 'Desfazer pagamento')) : h('button', { 'data-act': 'open-invoice', 'data-card': card.id, 'data-key': key }, 'Pagar fatura'))
        : h('div.card.empty', 'Nenhum lançamento nesta fatura.'),
      h('button.ghost', { 'data-act': 'new-purchase', 'data-card': card.id }, '+ Nova compra'),
      h('h2', 'Parcelamentos em aberto'),
      h('div.card', open.length ? open.map((p) => h('div.item', { 'data-act': 'edit-purchase', 'data-id': p.id, role: 'button' }, h('div.grow', h('div.t', p.name), h('div.mute', `${remaining[p.id].left} de ${p.n} parcelas restantes`)), h('b', D.brl(remaining[p.id].value)))) : h('div.empty', 'Nenhum parcelamento em aberto.')),
      h('h2', 'Todas as faturas'),
      h('div.card', keys.length ? keys.map((k) => h('div.item', { 'data-act': 'inv-pick', 'data-key': k, role: 'button' }, h('div.grow', D.monthLabel(k)), h('b', D.brl(invs[k].total)), statusBadge(invStatus(invs[k])))) : h('div.empty', 'Sem faturas.')));
  };
  C['inv-key'] = (el) => { nav.sel.invKey = el.value; render(); };
  A['inv-pick'] = (ds) => { nav.sel.invKey = ds.key; render(); window.scrollTo(0, 0); };

  A['open-invoice'] = (ds) => {
    const st = S(), card = st.cards.find((c) => c.id === ds.card); if (!card) return;
    const inv = D.cardInvoices(st, card)[ds.key]; if (!inv) return toast('Fatura vazia.');
    const form = h('form', { 'data-form': 'pay-invoice', 'data-card': card.id, 'data-key': ds.key },
      h('div.card', h('b', `${card.name} — ${D.monthLabel(ds.key)}`), h('div.mute', `Vence ${D.fmtDate(inv.dueDate)}`), h('div.kpi', h('div.v', D.brl(inv.total)))),
      inv.items.map((it) => h('div.item', h('div.grow', it.name + (it.of > 1 ? ` (${it.no}/${it.of})` : '')), h('span', D.brl(it.amount)))),
      inv.paid ? h('p.pos', 'Fatura já paga.') : [field('Pagar com a conta', select('accountId', st.accounts.map((a) => ({ v: a.id, t: `${a.name} (${D.brl(D.accountBalance(st, a.id))})` })))), field('Data do pagamento', date('date')), h('button', { type: 'submit' }, 'Marcar como paga')]);
    openModal('Fatura', form);
  };
  F['pay-invoice'] = (form) => {
    const st = S(), v = window.UI.fd(form), card = st.cards.find((c) => c.id === form.dataset.card), inv = card && D.cardInvoices(st, card)[form.dataset.key];
    if (!inv || inv.paid) return;
    st.invoicePaid[`${card.id}|${inv.key}`] = { accountId: v.accountId, date: v.date, amount: inv.total };
    if (nav.view === 'card') nav.sel.invKey = inv.key; // continua mostrando a fatura que acabou de ser paga
    save(); closeModal(); render(); toast('Fatura paga!');
  };
  A['unpay-invoice'] = (ds) => { delete S().invoicePaid[`${ds.card}|${ds.key}`]; save(); render(); toast('Pagamento desfeito.'); };

  // ---------- eventos básicos ----------
  A.go = (ds) => { if (ds.view === 'movs' || ds.view === 'home') nav.month = nav.month; go(ds.view); };
  A['close-modal'] = () => closeModal();
  A.month = (ds) => { nav.month = D.addMonthsKey(nav.month, parseInt(ds.d, 10)); render(); };
  A.ftype = (ds) => { nav.f.type = ds.v; render(); };
  C.filter = (el) => { const n = el.name; nav.f[n] = el.value; if (n === 'q') { render(); const q = document.querySelector('input[name=q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } } else render(); };

  window.App = { nav, V, A, F, C, render, go, S, save, cat, catName, accName, cardName, num, empty, head, monthNav, statusBadge, txStatus, invStatus, txRow, txForm, totals, sum, kpi };
})();
