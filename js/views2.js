/* Telas: Mais, dívidas, investimentos, sonhos, visão anual, contas, calendário, relatórios, assistente, Serasa, configurações. */
(function () {
  'use strict';
  const { h, openModal, closeModal, toast, field, input, money, date, select, check, lineChart, barsChart, bar, limitBar, fd } = window.UI;
  const D = window.Dom;
  const { nav, V, A, F, C, render, go, S, save, catName, accName, num, empty, head, monthNav, statusBadge, txStatus, invStatus, txRow, sum } = window.App;

  // ---------- MAIS ----------
  const MENU = [['year', 'chart', 'Visão anual'], ['debts', 'chain', 'Dívidas'], ['invest', 'sprout', 'Poupança e investimentos'], ['accounts', 'bank', 'Contas bancárias'],
    ['calendar', 'calendar', 'Calendário financeiro'], ['reports', 'receipt', 'Relatórios'], ['assistant', 'sparkle', 'Assistente financeiro'], ['serasa', 'search', 'Consulta de dívidas (Serasa)'], ['settings', 'settings', 'Configurações e backup']];
  V.more = () => h('div', h('h1', 'Mais'), h('div.card', MENU.map(([v, ic, t]) => h('div.item', { 'data-act': 'go', 'data-view': v, role: 'button' }, h('div.dot', Icons.get(ic, 20)), h('div.grow.t', t), h('span.mute', Icons.get('next', 18))))));

  // ---------- CONTAS ----------
  const accRow = (a) => { const b = D.accountBalance(S(), a.id); return h('div.item', { 'data-act': 'acc-detail', 'data-id': a.id, role: 'button' }, h('div.dot' + (D.isBenefit(a) ? '.in' : ''), Icons.get(D.isBenefit(a) ? 'wallet' : 'bank', 20)), h('div.grow', h('div.t', a.name), h('div.mute', a.type)), h('b', { class: b < 0 ? 'neg' : '' }, D.brl(b))); };
  V.accounts = () => {
    const st = S();
    return h('div', head('Contas bancárias', 'more'),
      h('div.card', h('div.row.between', h('span.mute', 'Saldo total'), h('b', D.brl(D.totalBalance(st))))),
      st.accounts.length ? [h('h2', 'Contas (saldo de pagamento)'), h('div.card', st.accounts.filter((a) => !D.isBenefit(a)).map((a) => accRow(a)))] : empty('Nenhuma conta.'),
      st.accounts.some(D.isBenefit) ? [h('h2', 'Vale alimentação e refeição'), h('div.card', st.accounts.filter(D.isBenefit).map((a) => accRow(a)), h('p.mute', 'Estes saldos não entram no "Saldo do mês" nem nas receitas e despesas do pagamento.'))] : null,
      h('div.row.wrap', h('button.grow', { 'data-act': 'new-acc' }, '+ Nova conta'), h('button.ghost.grow', { 'data-act': 'new-transfer' }, [Icons.get('swap', 18), ' Transferir'])));
  };
  const accForm = (a) => { a = a || { type: 'corrente' }; return h('form', { 'data-form': 'acc', 'data-id': a.id || '' },
    field('Nome da conta', input('name', a.name, { required: true, maxlength: 40 })),
    field('Tipo', select('type', ['corrente', 'poupança', 'dinheiro', 'carteira digital', 'vale alimentação', 'vale refeição', 'outra'].map((x) => ({ v: x, t: x })), a.type)),
    field('Saldo inicial (R$)', money('initial', a.initial)),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), a.id ? h('button.danger', { type: 'button', 'data-act': 'del-acc', 'data-id': a.id }, 'Excluir') : null)); };
  A['new-acc'] = () => openModal('Nova conta', accForm());
  F.acc = (form) => {
    const v = fd(form), st = S(), o = { name: v.name.trim().slice(0, 40), type: v.type, initial: D.parseMoney(v.initial) }; if (!o.name) return toast('Informe o nome.');
    if (form.dataset.id) Object.assign(st.accounts.find((a) => a.id === form.dataset.id), o); else st.accounts.push(Object.assign({ id: Store.uid() }, o));
    save(); closeModal(); render();
  };
  A['del-acc'] = (ds) => {
    const st = S(); if (st.tx.some((t) => t.accountId === ds.id || t.toAccountId === ds.id) || Object.values(st.invoicePaid).some((i) => i.accountId === ds.id)) return toast('A conta tem movimentações e não pode ser excluída.');
    if (!confirm('Excluir esta conta?')) return; st.accounts = st.accounts.filter((a) => a.id !== ds.id); save(); closeModal(); render();
  };
  A['acc-detail'] = (ds) => {
    const st = S(), a = st.accounts.find((x) => x.id === ds.id); if (!a) return;
    const list = st.tx.filter((t) => t.accountId === a.id || t.toAccountId === a.id).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 60);
    const paid = Object.entries(st.invoicePaid).filter(([, i]) => i.accountId === a.id);
    openModal(a.name, h('div.card', h('div.row.between', h('span.mute', 'Saldo atual'), h('b', D.brl(D.accountBalance(st, a.id))))),
      h('button.ghost', { 'data-act': 'edit-acc', 'data-id': a.id }, 'Editar conta'), h('h2', 'Histórico de movimentações'),
      h('div.card', list.length || paid.length ? [paid.map(([k, i]) => h('div.item', h('div.grow', h('div.t', 'Pagamento de fatura'), h('div.mute', D.fmtDate(i.date))), h('b.neg', '-' + D.brl(i.amount)))), list.map(txRow)] : h('div.empty', 'Sem movimentações.')));
  };
  A['edit-acc'] = (ds) => openModal('Editar conta', accForm(S().accounts.find((a) => a.id === ds.id)));
  A['new-transfer'] = () => { if (S().accounts.length < 2) return toast('Cadastre pelo menos duas contas.'); openModal('Novo lançamento', window.App.txForm({ type: 'transferencia', date: D.todayStr(), status: 'pago', accountId: S().accounts[0].id, toAccountId: S().accounts[1].id })); };

  // ---------- DÍVIDAS ----------
  const debtOf = (d) => ({ id: d.id, name: d.name, balance: d.balance, rate: d.rate, payment: d.payment });
  V.debts = () => {
    const st = S(), act = st.debts.filter((d) => d.status !== 'quitada' && d.balance > 0), extra = nav.sel.extra || 0;
    const cmp = act.length ? D.compareDebtStrategies(act.map(debtOf), extra) : null;
    const when = (r) => (r.finished ? `${r.months} meses (${D.monthLabel(D.addMonthsKey(D.monthKey(D.todayStr()), r.months))})` : 'não quita (parcela ≤ juros)');
    const best = cmp && cmp.snow.finished && cmp.aval.finished ? (cmp.aval.interest <= cmp.snow.interest ? cmp.aval : cmp.snow) : null;
    const extraIn = input('extra', extra ? (extra / 100).toFixed(2).replace('.', ',') : '', { inputmode: 'decimal', placeholder: '0,00', 'data-change': 'debt-extra' });
    return h('div', head('Controle de dívidas', 'more'),
      h('div.card.kpi', h('div.l', 'Total de dívidas'), h('div.v.neg', D.brl(sum(act, (d) => d.balance))), h('div.l', `${act.length} dívida(s) ativa(s)`)),
      st.debts.length ? h('div.card', st.debts.map((d) => h('div.item', { 'data-act': 'edit-debt', 'data-id': d.id, role: 'button' }, h('div.grow', h('div.t', d.name), h('div.mute', `${d.creditor || ''} • ${D.fmtPct(d.rate)} a.m. • ${d.remaining} parc. restantes`), bar(d.original ? (1 - d.balance / d.original) * 100 : 0)), h('div.right', h('b', D.brl(d.balance)), h('div', statusBadge(d.status === 'quitada' ? 'pago' : 'pendente'))))))
        : empty('Nenhuma dívida cadastrada.'),
      h('button', { 'data-act': 'new-debt' }, '+ Nova dívida'),
      cmp ? [h('h2', 'Simulador de quitação'), h('div.card', field('Pagamento extra por mês (R$)', extraIn),
        h('div.scroll', h('table', h('thead', h('tr', h('th', 'Estratégia'), h('th', 'Prazo'), h('th', 'Juros'), h('th', 'Economia'))),
          h('tbody', [['Bola de neve', cmp.snow, cmp.savingSnow], ['Avalanche', cmp.aval, cmp.savingAval], ['Só o mínimo', cmp.base, null]].map(([n, r, s]) => h('tr', h('td', n), h('td', r.finished ? r.months + ' m' : '—'), h('td', D.brl(Math.round(r.interest))), h('td', { class: 'pos' }, s == null ? '—' : D.brl(Math.round(s)))))))),
        h('p.mute', 'Economia = juros evitados em relação a pagar só as parcelas, sem rolagem. Bola de neve: menor saldo primeiro. Avalanche: maior juros primeiro. As parcelas das dívidas quitadas são redirecionadas para a próxima.')),
      h('h2', 'Ordem recomendada de pagamento'),
      h('div.card', (best || cmp.aval).order.map((o, i) => h('div.item', h('div.dot', String(i + 1)), h('div.grow', h('div.t', o.name), h('div.mute', o.payoffMonth ? `quitada no mês ${o.payoffMonth}` : 'não quita')))),
        h('div.mute', best ? `Método com menos juros neste cenário: ${best.strategy === 'avalanche' ? 'avalanche' : 'bola de neve'}.` : 'Ajuste os valores para que as parcelas superem os juros.')),
      h('h2', 'Previsão de quitação'),
      h('div.card', h('div.row.between', h('span', 'Bola de neve'), h('b', when(cmp.snow))), h('div.row.between', h('span', 'Avalanche'), h('b', when(cmp.aval))), h('div.row.between', h('span', 'Só o mínimo'), h('b', when(cmp.base)))),
      h('h2', 'Evolução do saldo devedor'),
      h('div.card', lineChart([{ values: cmp.aval.series, cls: 'ln', name: 'Avalanche' }, { values: cmp.snow.series, cls: 'ln2', name: 'Bola de neve' }], ['Hoje', 'Quitação'], { pts: cmp.aval.series.map((_, i) => 'Mês ' + i) }), h('div.legend', h('span', h('i.lg-acc'), 'Avalanche'), h('span', h('i.lg-mute'), 'Bola de neve')))] : null);
  };
  C['debt-extra'] = (el) => { nav.sel.extra = Math.max(0, D.parseMoney(el.value)); render(); const e = document.querySelector('input[name=extra]'); if (e) e.focus(); };
  const debtForm = (d) => { d = d || { status: 'ativa', remaining: 12, rate: 2 }; return h('form', { 'data-form': 'debt', 'data-id': d.id || '' },
    field('Nome da dívida', input('name', d.name, { required: true, maxlength: 60 })), field('Instituição credora', input('creditor', d.creditor, { maxlength: 60 })),
    field('Valor original (R$)', money('original', d.original)), field('Saldo devedor atual (R$)', money('balance', d.balance)),
    field('Taxa de juros (% ao mês)', input('rate', String(d.rate).replace('.', ','), { inputmode: 'decimal' })),
    h('div.grid2', field('Quantidade de parcelas', input('installments', d.installments || '', { type: 'number', min: 0, max: 600, inputmode: 'numeric' })), field('Parcelas restantes', input('remaining', d.remaining, { type: 'number', min: 0, max: 600, inputmode: 'numeric' }))),
    field('Valor da parcela (R$)', money('payment', d.payment)), field('Dia do vencimento', input('dueDay', d.dueDay || '', { type: 'number', min: 1, max: 31, inputmode: 'numeric' })),
    field('Status', select('status', [{ v: 'ativa', t: 'Ativa' }, { v: 'negociando', t: 'Em negociação' }, { v: 'quitada', t: 'Quitada' }], d.status)),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), d.id ? h('button.ghost', { type: 'button', 'data-act': 'pay-debt', 'data-id': d.id }, 'Registrar pagamento') : null, d.id ? h('button.danger', { type: 'button', 'data-act': 'del-debt', 'data-id': d.id }, 'Excluir') : null)); };
  A['new-debt'] = () => openModal('Nova dívida', debtForm());
  A['edit-debt'] = (ds) => { const d = S().debts.find((x) => x.id === ds.id); const hist = S().debtPayments.filter((p) => p.debtId === ds.id).sort((a, b) => b.date.localeCompare(a.date)); openModal('Editar dívida', debtForm(d), hist.length ? [h('h2', 'Histórico de pagamentos'), h('div.card', hist.map((p) => h('div.item', h('div.grow', D.fmtDate(p.date)), h('b', D.brl(p.amount)))))] : null); };
  F.debt = (form) => {
    const v = fd(form), st = S();
    const o = { name: v.name.trim().slice(0, 60), creditor: (v.creditor || '').trim().slice(0, 60), original: D.parseMoney(v.original), balance: D.parseMoney(v.balance), rate: Math.max(0, D.parsePct(v.rate)),
      installments: num(v.installments, 0, 600, 0), remaining: num(v.remaining, 0, 600, 0), payment: D.parseMoney(v.payment), dueDay: v.dueDay ? num(v.dueDay, 1, 31, 0) : 0, status: v.status };
    if (!o.name) return toast('Informe o nome.'); if (!o.original) o.original = o.balance;
    if (o.status === 'quitada') o.balance = 0;
    if (form.dataset.id) Object.assign(st.debts.find((d) => d.id === form.dataset.id), o); else st.debts.push(Object.assign({ id: Store.uid() }, o));
    save(); closeModal(); render();
  };
  A['del-debt'] = (ds) => { if (!confirm('Excluir esta dívida?')) return; S().debts = S().debts.filter((d) => d.id !== ds.id); S().debtPayments = S().debtPayments.filter((p) => p.debtId !== ds.id); save(); closeModal(); render(); };
  A['pay-debt'] = (ds) => openModal('Registrar pagamento', h('form', { 'data-form': 'debt-pay', 'data-id': ds.id }, field('Valor pago (R$)', money('amount', S().debts.find((d) => d.id === ds.id).payment)), field('Data', date('date')), check('inst', 'Conta como uma parcela', true), h('button', { type: 'submit' }, 'Registrar')));
  F['debt-pay'] = (form) => {
    const v = fd(form), d = S().debts.find((x) => x.id === form.dataset.id), amount = D.parseMoney(v.amount); if (!d || !(amount > 0)) return toast('Informe o valor.');
    d.balance = Math.max(0, d.balance - amount); if (v.inst && d.remaining > 0) d.remaining -= 1; if (d.balance === 0) d.status = 'quitada';
    S().debtPayments.push({ id: Store.uid(), debtId: d.id, date: v.date, amount }); save(); closeModal(); render(); toast('Pagamento registrado.');
  };

  // ---------- POUPANÇA E INVESTIMENTOS ----------
  const KINDS = [{ v: 'poupanca', t: 'Poupança' }, { v: 'investimento', t: 'Investimento' }, { v: 'reserva', t: 'Reserva de emergência' }];
  const DISCLAIMER = 'Projeção baseada em uma taxa hipotética informada por você. Rendimentos reais variam e não são garantidos.';
  V.invest = () => {
    const tab = nav.sel.itab || 'meus', st = S(), today = D.todayStr();
    const tabs = h('div.seg', [['meus', 'Meus'], ['calc', 'Calculadora'], ['reserva', 'Reserva']].map(([k, t]) => h('button', { 'data-act': 'itab', 'data-v': k, class: tab === k ? 'on' : '' }, t)));
    if (tab === 'calc') return h('div', head('Poupança e investimentos', 'more'), tabs, calcView());
    if (tab === 'reserva') return h('div', head('Poupança e investimentos', 'more'), tabs, reserveView());
    const vals = st.investments.map((i) => ({ i, v: D.investmentValueAt(i, today), inv: D.investmentInvested(i) }));
    const months = []; for (let k = 11; k >= 0; k--) { const key = D.addMonthsKey(D.monthKey(today), -k); const end = D.dateInKey(key, 31); const at = end > today ? today : end; months.push(sum(st.investments, (i) => D.investmentValueAt(i, at))); }
    return h('div', head('Poupança e investimentos', 'more'), tabs,
      h('div.grid2', h('div.card.kpi', h('div.l', 'Patrimônio (valor estimado)'), h('div.v', D.brl(sum(vals, (x) => x.v)))), h('div.card.kpi', h('div.l', 'Total aportado'), h('div.v', D.brl(sum(vals, (x) => x.inv))))),
      vals.length ? h('div.card', vals.map(({ i, v, inv }) => h('div.item', { 'data-act': 'inv-detail', 'data-id': i.id, role: 'button' }, h('div.grow', h('div.t', i.name), h('div.mute', `${i.institution || ''} • ${KINDS.find((k) => k.v === i.kind).t} • ${D.fmtPct(i.rate)} a.a.`)), h('div.right', h('b', D.brl(v)), h('div', { class: 'mute ' + (v >= inv ? 'pos' : 'neg') }, (v >= inv ? '+' : '') + D.brl(v - inv)))))) : empty('Nenhum investimento cadastrado.'),
      h('button', { 'data-act': 'new-inv' }, '+ Novo investimento'),
      vals.length ? [h('h2', 'Evolução do patrimônio (12 meses)'), h('div.card', lineChart([{ values: months, cls: 'ln' }], [D.monthShort(D.addMonthsKey(D.monthKey(today), -11)), 'Hoje'], { pts: months.map((_, i) => D.monthLabel(D.addMonthsKey(D.monthKey(today), i - 11))) }), h('p.mute', 'Valores estimados com a taxa informada em cada aplicação.'))] : null);
  };
  A.itab = (ds) => { nav.sel.itab = ds.v; render(); };
  function calcView() {
    const r = nav.sel.calc; const out = h('div');
    const form = h('form', { 'data-form': 'calc' }, h('div.card', field('Valor inicial (R$)', money('initial', r ? r.initial : 0)), field('Aporte mensal (R$)', money('monthly', r ? r.monthly : 0)), field('Taxa de rendimento (% ao ano)', input('rate', r ? String(r.rate).replace('.', ',') : '10', { inputmode: 'decimal' })), field('Prazo (anos)', input('years', r ? r.years : 5, { type: 'number', min: 1, max: 60, inputmode: 'numeric' })), h('button', { type: 'submit' }, 'Calcular')));
    if (r) { const f = D.futureValue(r.initial, r.monthly, r.rate, r.years * 12);
      out.append(h('div.card', h('div.row.between', h('span', 'Valor final estimado'), h('b', D.brl(f.final))), h('div.row.between', h('span', 'Total investido'), h('span', D.brl(f.invested))), h('div.row.between', h('span', 'Rendimento estimado'), h('b.pos', D.brl(f.interest))), lineChart([{ values: f.series, cls: 'ln' }], ['Hoje', r.years + ' anos']), h('p.mute', `Hipótese: ${D.fmtPct(r.rate)} ao ano, aportes ao fim de cada mês, sem impostos nem taxas. ${DISCLAIMER}`))); }
    return h('div', form, out);
  }
  F.calc = (form) => { const v = fd(form); nav.sel.calc = { initial: D.parseMoney(v.initial), monthly: D.parseMoney(v.monthly), rate: Math.max(0, D.parsePct(v.rate)), years: num(v.years, 1, 60, 5) }; render(); };
  function reserveView() {
    const st = S(), today = D.todayStr(), key = D.monthKey(today), invs = D.allInvoices(st);
    const prev = [1, 2, 3].map((i) => D.monthStats(st, D.addMonthsKey(key, -i), invs)).filter((m) => m.despesas > 0); const avg = prev.length ? Math.round(sum(prev, (m) => m.despesas) / prev.length) : 0;
    const have = sum(st.investments.filter((i) => i.kind === 'reserva'), (i) => D.investmentValueAt(i, today)), target = st.settings.emergencyTarget || 0, miss = Math.max(0, target - have);
    const saldo = D.monthStats(st, key, invs).saldo;
    return h('div', h('div.card', h('h3', 'Reserva de emergência'), target ? [h('div.row.between', h('span', 'Guardado'), h('b', D.brl(have))), h('div.row.between', h('span', 'Meta'), h('b', D.brl(target))), bar((have / target) * 100), h('div.row.between', h('span', 'Falta'), h('b', { class: miss ? 'warn' : 'pos' }, miss ? D.brl(miss) : 'Meta atingida! 🎉')), miss && saldo > 0 ? h('div.mute', `Guardando o saldo positivo deste mês (${D.brl(saldo)}), levaria cerca de ${Math.ceil(miss / saldo)} mês(es).`) : null] : h('div.mute', 'Defina uma meta abaixo.'), h('div.mute', 'A reserva soma as aplicações marcadas como "Reserva de emergência".')),
      h('form', { 'data-form': 'reserve' }, h('div.card', field('Meta da reserva (R$)', money('target', target)),
        h('div.mute', avg ? `Média de despesas dos últimos meses: ${D.brl(avg)}. ${st.settings.emergencyMonths || 6} meses = ${D.brl(avg * (st.settings.emergencyMonths || 6))}.` : 'Registre despesas para sugerirmos um valor.'),
        field('Meses de despesas para a sugestão', input('months', st.settings.emergencyMonths || 6, { type: 'number', min: 1, max: 24, inputmode: 'numeric' })), h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar meta'), avg ? h('button.ghost', { type: 'button', 'data-act': 'reserve-suggest' }, 'Usar sugestão') : null))));
  }
  F.reserve = (form) => { const v = fd(form); S().settings.emergencyTarget = D.parseMoney(v.target); S().settings.emergencyMonths = num(v.months, 1, 24, 6); save(); render(); toast('Meta salva.'); };
  A['reserve-suggest'] = () => { const form = document.querySelector('form[data-form=reserve]'); const st = S(), key = D.monthKey(D.todayStr()), invs = D.allInvoices(st); const prev = [1, 2, 3].map((i) => D.monthStats(st, D.addMonthsKey(key, -i), invs)).filter((m) => m.despesas > 0); const avg = Math.round(sum(prev, (m) => m.despesas) / prev.length); const mo = num(form.elements.months.value, 1, 24, 6); form.elements.target.value = ((avg * mo) / 100).toFixed(2).replace('.', ','); };
  const invForm = (i) => { i = i || { kind: 'investimento', rate: 10, startDate: D.todayStr(), freq: 'mensal' }; return h('form', { 'data-form': 'inv', 'data-id': i.id || '' },
    field('Nome', input('name', i.name, { required: true, maxlength: 60 })), field('Instituição', input('institution', i.institution, { maxlength: 60 })), field('Tipo', select('kind', KINDS, i.kind)),
    field('Valor inicial (R$)', money('initial', i.initial)), field('Taxa de rendimento (% ao ano)', input('rate', String(i.rate).replace('.', ','), { inputmode: 'decimal' })),
    field('Frequência dos aportes', select('freq', [{ v: 'mensal', t: 'Mensal' }, { v: 'semanal', t: 'Semanal' }, { v: 'anual', t: 'Anual' }, { v: 'nenhuma', t: 'Sem aportes fixos' }], i.freq)),
    field('Valor planejado de cada aporte (R$)', money('plan', i.plan)), field('Data de aplicação', date('startDate', i.startDate)),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), i.id ? h('button.danger', { type: 'button', 'data-act': 'del-inv', 'data-id': i.id }, 'Excluir') : null)); };
  A['new-inv'] = () => openModal('Novo investimento', invForm());
  F.inv = (form) => { const v = fd(form), st = S(), o = { name: v.name.trim().slice(0, 60), institution: (v.institution || '').trim().slice(0, 60), kind: v.kind, initial: D.parseMoney(v.initial), rate: Math.max(0, D.parsePct(v.rate)), freq: v.freq, plan: D.parseMoney(v.plan), startDate: v.startDate };
    if (!o.name) return toast('Informe o nome.'); if (form.dataset.id) Object.assign(st.investments.find((i) => i.id === form.dataset.id), o); else st.investments.push(Object.assign({ id: Store.uid(), contribs: [] }, o)); save(); closeModal(); render(); };
  A['del-inv'] = (ds) => { if (!confirm('Excluir este investimento?')) return; S().investments = S().investments.filter((i) => i.id !== ds.id); save(); closeModal(); render(); };
  A['inv-detail'] = (ds) => {
    const i = S().investments.find((x) => x.id === ds.id), today = D.todayStr(); if (!i) return;
    const perMonth = i.freq === 'semanal' ? Math.round((i.plan * 52) / 12) : i.freq === 'anual' ? Math.round(i.plan / 12) : i.freq === 'mensal' ? i.plan : 0;
    const f = D.futureValue(D.investmentValueAt(i, today), perMonth, i.rate, 12);
    openModal(i.name, h('div.card', h('div.row.between', h('span', 'Valor estimado hoje'), h('b', D.brl(D.investmentValueAt(i, today)))), h('div.row.between', h('span', 'Aportado'), h('span', D.brl(D.investmentInvested(i)))),
      h('div.row.between', h('span', 'Projeção em 12 meses'), h('b', D.brl(f.final))), h('p.mute', DISCLAIMER)),
      h('form', { 'data-form': 'contrib', 'data-id': i.id }, h('div.card', h('h3', 'Novo aporte'), field('Valor (R$)', money('amount', i.plan)), field('Data', date('date')), h('button', { type: 'submit' }, 'Registrar aporte'))),
      h('button.ghost', { 'data-act': 'edit-inv', 'data-id': i.id }, 'Editar investimento'), h('h2', 'Histórico de aportes'),
      h('div.card', i.initial ? h('div.item', h('div.grow', `Valor inicial • ${D.fmtDate(i.startDate)}`), h('b', D.brl(i.initial))) : null, i.contribs.length ? i.contribs.slice().sort((a, b) => b.date.localeCompare(a.date)).map((c) => h('div.item', h('div.grow', D.fmtDate(c.date)), h('b', D.brl(c.amount)), h('button.icon.sm', { 'data-act': 'del-contrib', 'data-id': i.id, 'data-cid': c.id, 'aria-label': 'Excluir aporte' }, '✕'))) : h('div.empty', 'Nenhum aporte registrado.')));
  };
  A['edit-inv'] = (ds) => openModal('Editar investimento', invForm(S().investments.find((i) => i.id === ds.id)));
  F.contrib = (form) => { const v = fd(form), i = S().investments.find((x) => x.id === form.dataset.id), amount = D.parseMoney(v.amount); if (!i || !(amount > 0)) return toast('Informe o valor.'); i.contribs.push({ id: Store.uid(), date: v.date, amount }); save(); closeModal(); render(); toast('Aporte registrado.'); };
  A['del-contrib'] = (ds) => { const i = S().investments.find((x) => x.id === ds.id); i.contribs = i.contribs.filter((c) => c.id !== ds.cid); save(); closeModal(); render(); };

  // ---------- SONHOS E CONQUISTAS ----------
  V.goals = () => {
    const st = S(), today = D.todayStr();
    return h('div', h('h1', 'Sonhos e conquistas'),
      st.goals.length ? st.goals.map((g) => { const p = g.target ? Math.min(100, (g.saved / g.target) * 100) : 0, gm = D.goalMonthly(g, today), done = g.saved >= g.target;
        return h('div.card', h('div.row.between', h('b', g.name), done ? h('span.badge.ok', [Icons.get('trophy', 14), ' Conquistado']) : h('span.mute', Math.round(p) + '%')), bar(p, done ? 'ok' : ''),
          h('div.row.between', h('span.mute', 'Guardado'), h('span', `${D.brl(g.saved)} de ${D.brl(g.target)}`)), h('div.row.between', h('span.mute', 'Data prevista'), h('span', D.fmtDate(g.date))),
          done ? null : h('div.row.between', h('span.mute', 'Guardar por mês'), h('b', D.brl(gm.monthly))),
          h('div.row.wrap', h('button.grow', { 'data-act': 'goal-dep', 'data-id': g.id }, '+ Guardar'), h('button.ghost.grow', { 'data-act': 'edit-goal', 'data-id': g.id }, 'Editar / histórico'))); })
        : empty('Cadastre um objetivo: viagem, carro, casa, reserva…'),
      h('button', { 'data-act': 'new-goal' }, '+ Novo sonho'));
  };
  const goalForm = (g) => { g = g || { date: D.addMonths(D.todayStr(), 12), saved: 0 }; return h('form', { 'data-form': 'goal', 'data-id': g.id || '' },
    field('Nome', input('name', g.name, { required: true, maxlength: 60, placeholder: 'Ex.: Viagem' })), field('Valor desejado (R$)', money('target', g.target)), field('Valor já economizado (R$)', money('saved', g.saved)), field('Data prevista', date('date', g.date)),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), g.id ? h('button.danger', { type: 'button', 'data-act': 'del-goal', 'data-id': g.id }, 'Excluir') : null)); };
  A['new-goal'] = () => openModal('Novo sonho', goalForm());
  A['edit-goal'] = (ds) => { const g = S().goals.find((x) => x.id === ds.id); openModal('Editar sonho', goalForm(g), h('h2', 'Histórico de evolução'), h('div.card', (g.history || []).length ? g.history.slice().reverse().map((x) => h('div.item', h('div.grow', D.fmtDate(x.date)), h('b', { class: x.amount < 0 ? 'neg' : 'pos' }, (x.amount < 0 ? '' : '+') + D.brl(x.amount)))) : h('div.empty', 'Sem movimentações.'))); };
  F.goal = (form) => { const v = fd(form), st = S(), o = { name: v.name.trim().slice(0, 60), target: D.parseMoney(v.target), saved: D.parseMoney(v.saved), date: v.date }; if (!o.name || !(o.target > 0)) return toast('Informe nome e valor desejado.');
    if (form.dataset.id) Object.assign(st.goals.find((g) => g.id === form.dataset.id), o); else st.goals.push(Object.assign({ id: Store.uid(), history: o.saved ? [{ date: D.todayStr(), amount: o.saved }] : [] }, o)); save(); closeModal(); render(); };
  A['del-goal'] = (ds) => { if (!confirm('Excluir este sonho?')) return; S().goals = S().goals.filter((g) => g.id !== ds.id); save(); closeModal(); render(); };
  A['goal-dep'] = (ds) => openModal('Guardar para o sonho', h('form', { 'data-form': 'goal-dep', 'data-id': ds.id }, field('Valor (R$, negativo para retirar)', money('amount')), field('Data', date('date')), h('button', { type: 'submit' }, 'Registrar')));
  F['goal-dep'] = (form) => { const v = fd(form), g = S().goals.find((x) => x.id === form.dataset.id), a = D.parseMoney(v.amount); if (!g || !a) return toast('Informe o valor.'); g.saved = Math.max(0, g.saved + a); (g.history = g.history || []).push({ date: v.date, amount: a }); save(); closeModal(); render(); toast(g.saved >= g.target ? 'Meta conquistada! 🎉' : 'Registrado.'); };

  // ---------- VISÃO ANUAL ----------
  V.year = () => {
    const st = S(), y = nav.year, yv = D.yearView(st, y), used = yv.months.filter((m) => !m.proj && (m.receitas || m.despesas)), best = used.slice().sort((a, b) => b.saldo - a.saldo);
    return h('div', head('Visão anual', 'more'),
      h('div.mnav', h('button.icon', { 'data-act': 'year', 'data-d': '-1' }, Icons.get('back', 20)), h('b', String(y)), h('button.icon', { 'data-act': 'year', 'data-d': '1' }, Icons.get('next', 20))),
      h('div.card', barsChart(yv.months.map((m) => ({ label: D.monthShort(m.key), title: D.monthLabel(m.key), a: m.receitas, b: m.despesas, proj: m.proj, status: D.limitStatus(m.despesas, D.spendingLimit(st, m.key, m.receitas).value) }))), h('div.legend', h('span', h('i.lg-n'), 'Receitas'), h('span', h('i.lg-a'), 'Despesas dentro do limite'), h('span', h('i.lg-b'), 'Acima do limite'), h('span', 'Meses esmaecidos = projeção'))),
      h('div.card', h('div.scroll', h('table', h('thead', h('tr', h('th', 'Mês (R$)'), h('th', 'Receitas'), h('th', 'Despesas'), h('th', 'Sobrou'))),
        h('tbody', yv.months.map((m) => h('tr', { class: m.proj ? 'mute' : '' }, h('td', D.monthShort(m.key) + (m.proj ? '*' : '')), h('td', D.numBr(m.receitas)), h('td', D.numBr(m.despesas)), h('td', { class: m.saldo < 0 ? 'neg' : '' }, D.numBr(m.saldo))))),
        h('tfoot', h('tr', h('td.bold', 'Ano'), h('td.bold', D.numBr(yv.receitas)), h('td.bold', D.numBr(yv.despesas)), h('td.bold', D.numBr(yv.saldo)))))),
        h('p.mute', '* Projeção: receitas = lançadas ou média dos últimos 3 meses; despesas = o maior entre o lançado e a média.')),
      h('div.card', h('h3', 'Resumo anual'), h('div.row.between', h('span', 'Melhor mês'), h('b', best.length ? `${D.monthLabel(best[0].key)} (${D.brl(best[0].saldo)})` : '—')), h('div.row.between', h('span', 'Pior mês'), h('b', best.length ? `${D.monthLabel(best[best.length - 1].key)} (${D.brl(best[best.length - 1].saldo)})` : '—')), h('div.row.between', h('span', 'Média mensal de despesas'), h('b', D.brl(used.length ? Math.round(sum(used, (m) => m.despesas) / used.length) : 0)))));
  };
  A.year = (ds) => { nav.year += parseInt(ds.d, 10); render(); };

  // ---------- CALENDÁRIO ----------
  V.calendar = () => {
    const st = S(), key = nav.month, [y, m] = key.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), dim = D.daysIn(y, m), today = D.todayStr(), invs = D.allInvoices(st);
    const itemsOn = (day) => { const ds = D.ymd(y, m, day), out = [];
      for (const t of st.tx) if (t.date === ds && t.type !== 'transferencia') { const late = txStatus(t) === 'atrasado'; out.push({ k: t.type === 'receita' ? (late ? 'o' : 'r') : late ? 'o' : 'p', label: t.desc, amount: t.amount, status: txStatus(t) }); }
      for (const i of invs) if (i.dueDate === ds) out.push({ k: !i.paid && D.isOverdue(i.dueDate) ? 'o' : 'c', label: 'Fatura ' + window.App.cardName(i.cardId), amount: i.total, status: invStatus(i) });
      for (const d of st.debts) if (d.status !== 'quitada' && d.dueDay && D.clampDay(y, m, d.dueDay) === day) out.push({ k: 'p', label: 'Dívida: ' + d.name, amount: d.payment, status: 'pendente' });
      for (const g of st.goals) if (g.date === ds) out.push({ k: 'r', label: 'Meta: ' + g.name, amount: g.target, status: g.saved >= g.target ? 'recebido' : 'pendente' });
      return out; };
    const sel = nav.sel.day && D.monthKey(nav.sel.day) === key ? nav.sel.day : null, cells = [];
    for (let i = 0; i < first; i++) cells.push(h('button.empty', { disabled: true }, ' '));
    for (let d = 1; d <= dim; d++) { const ds = D.ymd(y, m, d), its = itemsOn(d);
      cells.push(h('button', { 'data-act': 'cal-day', 'data-d': ds, class: (ds === today ? 'today ' : '') + (ds === sel ? 'on' : '') }, String(d), h('span.pt', its.slice(0, 3).map((x) => h('i', { class: x.k === 'r' ? 'r' : x.k === 'o' ? 'bad' : '' }))))); }
    const detail = sel ? itemsOn(parseInt(sel.slice(8), 10)) : [];
    return h('div', head('Calendário financeiro', 'more'), monthNav(), h('div.cal', ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => h('div.h', x)), cells),
      h('div.legend', h('span', h('i.lg-acc'), 'A pagar / fatura'), h('span', h('i.lg-a'), 'A receber / meta'), h('span', h('i.lg-b'), 'Atrasado')),
      sel ? h('div.card', h('h3', D.fmtDate(sel)), detail.length ? detail.map((x) => h('div.item', h('div.grow', h('div.t', x.label), statusBadge(x.status)), h('b', { class: x.k === 'r' ? 'pos' : '' }, D.brl(x.amount)))) : h('div.empty', 'Nada neste dia.')) : null);
  };
  A['cal-day'] = (ds) => { nav.sel.day = ds.d; render(); };

  // ---------- RELATÓRIOS ----------
  const REPORTS = [['mensal', 'Mensal'], ['anual', 'Anual'], ['categorias', 'Por categoria'], ['patrimonio', 'Patrimônio'], ['dividas', 'Dívidas'], ['cartoes', 'Por cartão']];
  function buildReport(kind) {
    const st = S(), key = nav.month, invs = D.allInvoices(st), today = D.todayStr(), B = D.brl;
    if (kind === 'mensal') { const rows = st.tx.filter((t) => D.monthKey(t.date) === key && t.type !== 'transferencia').sort((a, b) => a.date.localeCompare(b.date)).map((t) => [D.fmtDate(t.date), t.desc, catName(t.catId), accName(t.accountId), t.type === 'receita' ? B(t.amount) : B(-t.amount), t.status]);
      invs.filter((i) => i.key === key).forEach((i) => rows.push([D.fmtDate(i.dueDate), 'Fatura ' + window.App.cardName(i.cardId), 'Cartão', '—', B(-i.total), i.paid ? 'pago' : 'pendente'])); const m = D.monthStats(st, key, invs);
      rows.push(['', 'TOTAL receitas', '', '', B(m.receitas), '']); rows.push(['', 'TOTAL despesas', '', '', B(-m.despesas), '']); rows.push(['', 'SALDO', '', '', B(m.saldo), '']);
      return { title: 'Relatório mensal — ' + D.monthLabel(key), head: ['Data', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Status'], rows }; }
    if (kind === 'anual') { const yv = D.yearView(st, nav.year); return { title: 'Relatório anual — ' + nav.year, head: ['Mês', 'Receitas', 'Despesas', 'Saldo', 'Acumulado'], rows: [...yv.months.map((m) => [D.monthLabel(m.key) + (m.proj ? ' (proj.)' : ''), B(m.receitas), B(m.despesas), B(m.saldo), B(m.acum)]), ['Total', B(yv.receitas), B(yv.despesas), B(yv.saldo), '']] }; }
    if (kind === 'categorias') { const m = D.monthStats(st, key, invs), tot = m.despesas || 1; return { title: 'Despesas por categoria — ' + D.monthLabel(key), head: ['Categoria', 'Valor', '% do total', 'Orçamento'], rows: Object.entries(m.byCat).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const c = window.App.cat(id); return [catName(id), B(v), Math.round((v / tot) * 100) + '%', c && c.budget ? B(c.budget) : '—']; }) }; }
    if (kind === 'patrimonio') { const rows = []; for (let k = 11; k >= 0; k--) { const mk = D.addMonthsKey(D.monthKey(today), -k), end = D.dateInKey(mk, 31), at = end > today ? today : end; const acc = D.totalBalance(st, at), inv = sum(st.investments, (i) => D.investmentValueAt(i, at)); rows.push([D.monthLabel(mk), B(acc), B(inv), B(acc + inv)]); }
      const debt = sum(st.debts.filter((d) => d.status !== 'quitada'), (d) => d.balance); rows.push(['Dívidas atuais (a descontar)', '', '', B(-debt)]); return { title: 'Evolução do patrimônio', head: ['Mês', 'Contas', 'Investimentos', 'Total'], rows }; }
    if (kind === 'dividas') return { title: 'Histórico de dívidas', head: ['Dívida', 'Credor', 'Original', 'Saldo', 'Juros a.m.', 'Status'], rows: [...st.debts.map((d) => [d.name, d.creditor || '—', B(d.original), B(d.balance), D.fmtPct(d.rate), d.status]), ...st.debtPayments.sort((a, b) => a.date.localeCompare(b.date)).map((p) => [`Pagamento: ${(st.debts.find((d) => d.id === p.debtId) || {}).name || ''}`, '', '', B(p.amount), '', D.fmtDate(p.date)])] };
    const rows = st.cards.map((c) => { const inv = D.cardInvoices(st, c)[key]; const l = D.cardLimits(st, c); return [c.name, B(inv ? inv.total : 0), B(sum(st.purchases.filter((p) => p.cardId === c.id), (p) => p.amount)), B(l.committed), B(l.available)]; });
    return { title: 'Gastos por cartão — fatura de ' + D.monthLabel(key), head: ['Cartão', 'Fatura do mês', 'Total de compras', 'Comprometido', 'Disponível'], rows };
  }
  V.reports = () => {
    const kind = nav.sel.rep || 'mensal', r = buildReport(kind);
    const sel = select('rep', REPORTS.map(([v, t]) => ({ v, t })), kind); sel.setAttribute('data-change', 'rep');
    return h('div', head('Relatórios', 'more'), sel,
      kind === 'anual' ? h('div.mnav', h('button.icon', { 'data-act': 'year', 'data-d': '-1' }, Icons.get('back', 20)), h('b', String(nav.year)), h('button.icon', { 'data-act': 'year', 'data-d': '1' }, Icons.get('next', 20))) : kind === 'patrimonio' || kind === 'dividas' ? null : monthNav(),
      h('div.card', h('h3', r.title), r.rows.length ? h('div.scroll', h('table', h('thead', h('tr', r.head.map((x) => h('th', x)))), h('tbody', r.rows.map((row) => h('tr', row.map((c) => h('td', c))))))) : h('div.empty', 'Sem dados.')),
      h('div.row.wrap.noprint', h('button.grow', { 'data-act': 'export-csv' }, 'Exportar Excel (CSV)'), h('button.ghost.grow', { 'data-act': 'print' }, 'Salvar PDF / Imprimir')));
  };
  C.rep = (el) => { nav.sel.rep = el.value; render(); };
  const csvCell = (c) => { let s = String(c == null ? '' : c); if (/^[=+\-@\t\r]/.test(s) && !/^-?R\$/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  A['export-csv'] = () => { const r = buildReport(nav.sel.rep || 'mensal'); const text = '\ufeff' + [r.head, ...r.rows].map((row) => row.map(csvCell).join(';')).join('\r\n'); Backup.downloadFile(`relatorio-${nav.sel.rep || 'mensal'}.csv`, text, 'text/csv;charset=utf-8'); };
  A.print = () => window.print();

  // ---------- ASSISTENTE ----------
  const CHIPS = ['Como estou este mês?', 'Quanto posso gastar por dia?', 'Quais meus maiores gastos?', 'Contas a vencer', 'Qual dívida pagar primeiro?', 'Como estão meus sonhos?', 'Meus cartões', 'Dicas para economizar'];
  const chatInit = () => {
    const tips = D.assistant(S()).filter((t) => t.level !== 'ok').slice(0, 3).map((t) => t.text);
    return [{ from: 'bot', text: 'Olá! Sou seu assistente financeiro. Respondo com base nos seus próprios dados, aqui no aparelho.', lines: tips.length ? ['Já notei:'].concat(tips) : ['Por enquanto está tudo em ordem.'] }];
  };
  const chatScroll = () => setTimeout(() => { const el = document.getElementById('chat-end'); if (el) el.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, 30);
  function chatSend(text) {
    text = String(text || '').trim().slice(0, 200); if (!text) return;
    if (!nav.chat) nav.chat = chatInit();
    nav.chat.push({ from: 'me', text }, { from: 'bot', typing: true }); render(); chatScroll();
    setTimeout(() => {
      const r = D.ask(S(), text); nav.chat = nav.chat.filter((m) => !m.typing); nav.chat.push({ from: 'bot', text: r.text, lines: r.lines });
      if (nav.chat.length > 60) nav.chat = nav.chat.slice(-60);
      if (nav.view === 'assistant') { render(); chatScroll(); }
    }, 450);
  }
  V.assistant = () => {
    if (!nav.chat) nav.chat = chatInit();
    const bubble = (m) => m.from === 'me' ? h('div.msg.me', h('div.bub', m.text))
      : h('div.msg.bot', h('div.av', Icons.get('sparkle', 16)), m.typing ? h('div.bub.typing', h('i'), h('i'), h('i')) : h('div.bub', h('div', m.text), m.lines && m.lines.length ? h('ul', m.lines.map((l) => h('li', l))) : null));
    const form = h('form.chatbar', { 'data-form': 'chat', autocomplete: 'off' }, h('input', { name: 'q', placeholder: 'Pergunte algo… ex.: posso comprar 300?', maxlength: 200, 'aria-label': 'Sua pergunta' }), h('button.send', { type: 'submit', 'aria-label': 'Enviar' }, Icons.get('send', 20)));
    return h('div', head('Assistente financeiro', 'more'),
      h('p.mute', 'Ele roda no seu aparelho, com regras locais sobre os seus dados. Nada é enviado para fora. Não é uma IA online: responde aos temas das sugestões e a perguntas parecidas.'),
      h('div.chat', nav.chat.map(bubble), h('div#chat-end')),
      h('div.chips', CHIPS.map((c) => h('button.chip', { 'data-act': 'chat-ask', 'data-q': c }, c)), h('button.chip.ghost', { 'data-act': 'chat-clear' }, 'Limpar conversa')),
      form);
  };
  A['chat-ask'] = (d) => chatSend(d.q);
  A['chat-clear'] = () => { nav.chat = null; render(); };
  F.chat = (form) => { const v = fd(form); form.reset(); chatSend(v.q); };

  // ---------- SERASA ----------
  V.serasa = () => {
    const st = S();
    return h('div', head('Consulta de dívidas (Serasa)', 'more'),
      h('div.card', h('p', 'O app não acessa sua conta do Serasa nem guarda senhas. Consulte no site oficial e anote aqui o que encontrar.'), h('a.btn', { href: 'https://www.serasa.com.br/', target: '_blank', rel: 'noopener noreferrer', style: null }, 'Abrir site oficial do Serasa')),
      st.serasa.length ? h('div.card', st.serasa.slice().sort((a, b) => b.date.localeCompare(a.date)).map((r) => h('div.item', { 'data-act': 'edit-serasa', 'data-id': r.id, role: 'button' }, h('div.grow', h('div.t', r.creditor || 'Consulta'), h('div.mute', `${D.fmtDate(r.date)} • ${r.situation}${r.notes ? ' • ' + r.notes : ''}`)), h('div.right', h('b', r.amount ? D.brl(r.amount) : '—'), h('div', statusBadge(r.status === 'paga' || r.status === 'negociada' ? 'pago' : 'pendente')))))) : empty('Nenhum registro.'),
      h('button', { 'data-act': 'new-serasa' }, '+ Novo registro'));
  };
  const serasaForm = (r) => { r = r || { date: D.todayStr(), situation: 'Nome limpo', status: 'em aberto' }; return h('form', { 'data-form': 'serasa', 'data-id': r.id || '' },
    field('Data da consulta', date('date', r.date)), field('Situação', select('situation', ['Nome limpo', 'Com pendências'].map((x) => ({ v: x, t: x })), r.situation)), field('Credor / empresa', input('creditor', r.creditor, { maxlength: 60 })),
    field('Valor (R$)', money('amount', r.amount)), field('Status', select('status', [{ v: 'em aberto', t: 'Em aberto' }, { v: 'negociada', t: 'Negociada' }, { v: 'paga', t: 'Paga' }], r.status)),
    field('Observações', h('textarea', { name: 'notes', maxlength: 200, value: r.notes || '' })),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), r.id ? h('button.danger', { type: 'button', 'data-act': 'del-serasa', 'data-id': r.id }, 'Excluir') : null)); };
  A['new-serasa'] = () => openModal('Novo registro', serasaForm());
  A['edit-serasa'] = (ds) => openModal('Editar registro', serasaForm(S().serasa.find((r) => r.id === ds.id)));
  F.serasa = (form) => { const v = fd(form), st = S(), o = { date: v.date, situation: v.situation, creditor: (v.creditor || '').trim().slice(0, 60), amount: D.parseMoney(v.amount), status: v.status, notes: (v.notes || '').slice(0, 200) };
    if (form.dataset.id) Object.assign(st.serasa.find((r) => r.id === form.dataset.id), o); else st.serasa.push(Object.assign({ id: Store.uid() }, o)); save(); closeModal(); render(); };
  A['del-serasa'] = (ds) => { if (!confirm('Excluir registro?')) return; S().serasa = S().serasa.filter((r) => r.id !== ds.id); save(); closeModal(); render(); };

  // ---------- CONFIGURAÇÕES ----------
  V.settings = () => {
    const st = S(), lock = st.settings.lock;
    const themeSel = select('theme', [{ v: 'auto', t: 'Automático' }, { v: 'light', t: 'Claro' }, { v: 'dark', t: 'Escuro' }], st.settings.theme); themeSel.setAttribute('data-change', 'theme');
    return h('div', head('Configurações', 'more'),
      h('div.card', field('Tema', themeSel), h('button.ghost', { 'data-act': 'manage-cats' }, 'Categorias e orçamentos')),
      h('form', { 'data-form': 'limit' }, h('div.card', h('h3', 'Limite de gastos do mês'), h('p.mute', 'Os gráficos ficam verdes dentro do limite e vermelhos acima. Deixe em branco para usar a soma dos orçamentos por categoria ou, se não houver, as receitas do mês.'), field('Limite mensal (R$)', money('limit', st.settings.monthLimit)), h('button', { type: 'submit' }, 'Salvar limite'))),
      h('div.card', h('h3', 'Segurança'), h('p.mute', lock ? 'Bloqueio por PIN ativado.' : 'Defina um PIN para proteger o app ao abrir.'),
        h('div.row.wrap', h('button.grow', { 'data-act': 'set-pin' }, lock ? 'Trocar PIN' : 'Criar PIN'), lock ? h('button.ghost.grow', { 'data-act': 'rm-pin' }, 'Remover PIN') : null),
        lock ? h('button.ghost', { 'data-act': 'bio' }, lock.credId ? 'Biometria ativada (refazer)' : 'Ativar biometria (Face ID / digital)') : null,
        h('p.mute', 'O PIN bloqueia o acesso ao app. Para proteger também o arquivo de backup, use senha ao exportar.')),
      window.Sync ? window.Sync.card() : null,
      h('div.card', h('h3', 'Backup e restauração'),
        h('div.row.wrap', h('button.grow', { 'data-act': 'backup' }, 'Exportar backup'), h('label.btn.ghost.grow', { style: null }, 'Restaurar…', h('input', { type: 'file', accept: '.json,application/json', 'data-change': 'restore', hidden: true }))),
        h('button.ghost', { 'data-act': 'snaps' }, 'Cópias automáticas do aparelho'),
        h('p.mute', 'Seus dados ficam só neste aparelho. Exporte um backup de vez em quando e guarde no Drive, e-mail ou computador. Se limpar os dados do navegador, só o backup salva você.')),
      h('div.card', h('h3', 'Instalar no celular'), h('p.mute', 'iPhone: abra no Safari → Compartilhar → Adicionar à Tela de Início. Android: menu do Chrome → Instalar app.')),
      h('div.card', h('button.danger', { 'data-act': 'wipe' }, 'Apagar todos os dados')),
      h('p.mute', 'Saldo Pessoal v1.3 • funciona offline • sem rastreamento.'));
  };
  F.limit = (form) => { S().settings.monthLimit = Math.max(0, D.parseMoney(fd(form).limit)); save(); render(); toast('Limite salvo.'); };
  C.theme = (el) => { S().settings.theme = el.value; document.documentElement.dataset.theme = el.value; save(); };
  A['set-pin'] = () => openModal('PIN de acesso', h('form', { 'data-form': 'pin' }, field('Novo PIN (4 a 8 dígitos)', input('pin', '', { type: 'password', inputmode: 'numeric', pattern: '\\d{4,8}', required: true, maxlength: 8 })), field('Repita o PIN', input('pin2', '', { type: 'password', inputmode: 'numeric', pattern: '\\d{4,8}', required: true, maxlength: 8 })), h('button', { type: 'submit' }, 'Salvar')));
  F.pin = async (form) => { const v = fd(form); if (v.pin !== v.pin2) return toast('Os PINs não coincidem.'); try { await Lock.setPin(v.pin); closeModal(); render(); toast('PIN salvo.'); } catch (e) { toast(e.message); } };
  A['rm-pin'] = () => openModal('Remover PIN', h('form', { 'data-form': 'rm-pin' }, field('PIN atual', input('pin', '', { type: 'password', inputmode: 'numeric', required: true, maxlength: 8 })), h('button.danger', { type: 'submit' }, 'Remover bloqueio')));
  F['rm-pin'] = async (form) => { if (!(await Lock.verify(fd(form).pin))) return toast('PIN incorreto.'); Lock.remove(); closeModal(); render(); };
  A.bio = async () => { if (!(await Lock.bioSupported())) return toast('Biometria não disponível neste aparelho/navegador.'); try { await Lock.enrollBio(); render(); toast('Biometria ativada.'); } catch (_) { toast('Não foi possível ativar a biometria.'); } };
  A.backup = () => openModal('Exportar backup', h('form', { 'data-form': 'backup' }, h('p.mute', 'Recomendado: proteger com uma senha. Sem a senha, o arquivo não pode ser aberto — guarde-a bem.'), field('Senha do backup (opcional)', input('pw', '', { type: 'password', autocomplete: 'new-password' })), h('button', { type: 'submit' }, 'Gerar arquivo')));
  F.backup = async (form) => { const pw = fd(form).pw; const text = await Backup.exportBackup(pw || null); await Backup.downloadFile(`saldo-pessoal-backup-${D.todayStr()}${pw ? '-protegido' : ''}.json`, text, 'application/json'); closeModal(); toast('Backup gerado.'); };
  C.restore = (el) => { const file = el.files && el.files[0]; if (!file) return; const rd = new FileReader(); rd.onload = () => tryRestore(String(rd.result), ''); rd.readAsText(file); el.value = ''; };
  async function afterReplace() { if (window.Sync && Sync.enabled() && confirm('A sincronização está ativa. Substituir também os dados da nuvem pelos deste aparelho? (Se escolher Cancelar, os dados da nuvem poderão voltar na próxima sincronização.)')) await Sync.forceUp(); }
  async function tryRestore(text, pw) {
    try { const state = await Backup.parseBackup(text, pw); if (!confirm('Substituir TODOS os dados atuais pelos do backup? (uma cópia de segurança dos dados atuais é mantida)')) return; await Store.replaceState(state); closeModal(); go('home'); toast('Backup restaurado.'); await afterReplace(); }
    catch (e) { if (e.needsPassword || e.message.startsWith('Senha')) { openModal('Backup protegido', h('form', { 'data-form': 'restore-pw' }, h('input', { type: 'hidden', name: 'dummy' }), field('Senha do backup', input('pw', '', { type: 'password' })), h('button', { type: 'submit' }, 'Abrir'))); window.App.pendingRestore = text; if (e.message.startsWith('Senha')) toast(e.message); } else toast(e.message); }
  }
  F['restore-pw'] = (form) => { const t = window.App.pendingRestore; tryRestore(t, fd(form).pw); };
  A.snaps = async () => { const days = await Store.listSnapshots(); openModal('Cópias automáticas', h('p.mute', 'O app guarda uma cópia por dia (até 7) dentro do aparelho.'), h('div.card', days.length ? days.map((d) => h('div.item', h('div.grow', D.fmtDate(d)), h('button.ghost.sm', { 'data-act': 'restore-snap', 'data-d': d }, 'Restaurar'))) : h('div.empty', 'Ainda sem cópias.'))); };
  A['restore-snap'] = async (ds) => { if (!confirm('Restaurar a cópia de ' + D.fmtDate(ds.d) + '?')) return; try { await Store.restoreSnapshot(ds.d); closeModal(); go('home'); toast('Cópia restaurada.'); await afterReplace(); } catch (e) { toast(e.message); } };
  A.wipe = async () => { if (!confirm('Apagar TODOS os dados deste aparelho? Exporte um backup antes.') || !confirm('Tem certeza? Esta ação não pode ser desfeita.')) return; await Store.wipe(); go('home'); toast('Dados apagados.'); await afterReplace(); };

  // categorias
  A['manage-cats'] = () => { const st = S(); const section = (type, title) => [h('h2', title), h('div.card', st.categories.filter((c) => c.type === type).map((c) => h('div.item', { 'data-act': 'edit-cat', 'data-id': c.id, role: 'button' }, h('div.grow', h('div.t', c.name), h('div.mute', c.subs.join(', ') || 'sem subcategorias')), c.budget ? h('span.mute', D.brl(c.budget)) : null)))];
    openModal('Categorias', section('despesa', 'Despesas'), section('receita', 'Receitas'), h('button', { 'data-act': 'new-cat' }, '+ Nova categoria')); };
  const catForm = (c) => { c = c || { type: 'despesa', subs: [] }; return h('form', { 'data-form': 'cat', 'data-id': c.id || '' }, field('Nome', input('name', c.name, { required: true, maxlength: 40 })), field('Tipo', select('type', [{ v: 'despesa', t: 'Despesa' }, { v: 'receita', t: 'Receita' }], c.type)),
    field('Subcategorias (separe por vírgula)', input('subs', c.subs.join(', '), { maxlength: 200 })), field('Orçamento mensal (R$, opcional)', money('budget', c.budget)), check('essential', 'Despesa essencial (não sugerir cortes)', c.essential),
    h('div.row.wrap', h('button.grow', { type: 'submit' }, 'Salvar'), c.id ? h('button.danger', { type: 'button', 'data-act': 'del-cat', 'data-id': c.id }, 'Excluir') : null)); };
  A['new-cat'] = () => openModal('Nova categoria', catForm());
  A['edit-cat'] = (ds) => openModal('Editar categoria', catForm(S().categories.find((c) => c.id === ds.id)));
  F.cat = (form) => { const v = fd(form), st = S(), o = { name: v.name.trim().slice(0, 40), type: v.type, subs: v.subs.split(',').map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 30), budget: D.parseMoney(v.budget), essential: !!v.essential }; if (!o.name) return toast('Informe o nome.');
    if (form.dataset.id) Object.assign(st.categories.find((c) => c.id === form.dataset.id), o); else st.categories.push(Object.assign({ id: Store.uid() }, o)); save(); closeModal(); render(); };
  A['del-cat'] = (ds) => { const st = S(); if (st.tx.some((t) => t.catId === ds.id) || st.purchases.some((p) => p.catId === ds.id)) return toast('Categoria em uso; não pode ser excluída.'); if (!confirm('Excluir categoria?')) return; st.categories = st.categories.filter((c) => c.id !== ds.id); save(); closeModal(); render(); };
})();
