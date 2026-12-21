/* Ferramentas de interface. Todo conteúdo é montado com a API do DOM (textContent),
   nunca com innerHTML, para impedir injeção de HTML a partir de dados digitados. */
(function () {
  'use strict';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const D = window.Dom;

  function apply(el, attrs) {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (/^on/i.test(k)) continue; // sem handlers inline
      if (k === 'value' && 'value' in el) el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') el[k] = !!v;
      else if (k === 'w') el.setAttribute('data-w', String(v)); // largura dinâmica (aplicada via CSSOM)
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function add(el, kids) {
    for (const k of kids) {
      if (k == null || k === false) continue;
      if (Array.isArray(k)) add(el, k);
      else if (k instanceof Node) el.appendChild(k);
      else el.appendChild(document.createTextNode(String(k)));
    }
  }
  function h(spec, attrs, ...kids) {
    if (attrs instanceof Node || typeof attrs === 'string' || Array.isArray(attrs) || typeof attrs === 'number') { kids.unshift(attrs); attrs = null; }
    const [tag, ...cls] = spec.split('.');
    const el = document.createElement(tag || 'div');
    if (cls.length) el.className = cls.join(' ');
    apply(el, attrs); add(el, kids); return el;
  }
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && !/^on/i.test(k)) el.setAttribute(k, String(v));
    add(el, kids); return el;
  }
  function applyDynamic(root) {
    root.querySelectorAll('[data-w]').forEach((el) => { const v = Math.max(0, Math.min(100, parseFloat(el.getAttribute('data-w')) || 0)); el.style.width = v + '%'; });
  }
  function mount(root, node) { root.replaceChildren(node); applyDynamic(root); }

  // ---------- modal / toast ----------
  const modalEl = () => document.getElementById('modal');
  function openModal(title, ...body) {
    const m = modalEl();
    const sheet = h('div.sheet', { role: 'dialog', 'aria-modal': 'true' },
      h('div.head', h('h1', title), h('button.icon', { 'data-act': 'close-modal', 'aria-label': 'Fechar' }, '✕')), ...body);
    m.replaceChildren(sheet); m.hidden = false; applyDynamic(m);
    const first = sheet.querySelector('input,select,textarea'); if (first && matchMedia('(pointer:fine)').matches) first.focus();
  }
  function closeModal() { const m = modalEl(); m.hidden = true; m.replaceChildren(); }
  let toastT;
  function toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ---------- formulário ----------
  const field = (label, control) => h('div', h('label', label), control);
  const input = (name, value, attrs) => h('input', Object.assign({ name, value: value == null ? '' : value, autocomplete: 'off' }, attrs));
  const money = (name, cents) => input(name, cents ? (cents / 100).toFixed(2).replace('.', ',') : '', { inputmode: 'decimal', placeholder: '0,00' });
  const date = (name, value) => input(name, value || D.todayStr(), { type: 'date', required: true });
  const select = (name, opts, value) => {
    const el = h('select', { name });
    for (const o of opts) el.appendChild(h('option', { value: o.v, selected: o.v === value }, o.t));
    return el;
  };
  const check = (name, label, on) => h('label.check', h('input', { type: 'checkbox', name, checked: !!on }), label);
  const fd = (form) => {
    const out = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    }
    return out;
  };

  // ---------- gráficos SVG ----------
  const short = (c) => { const a = Math.abs(c) / 100; const t = a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : String(Math.round(a)); return (c < 0 ? '-' : '') + t; };
  function barsChart(data) { // [{label,a,b,proj}]
    const W = 320, H = 150, pb = 18, pt = 8, n = data.length; const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b]));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Receitas e despesas por mês' });
    svg.appendChild(s('line', { x1: 0, x2: W, y1: H - pb, y2: H - pb, class: 'ax' }));
    const gw = W / n, bw = Math.min(14, gw / 2.6);
    data.forEach((d, i) => {
      const cx = gw * i + gw / 2, ha = ((H - pb - pt) * d.a) / max, hb = ((H - pb - pt) * d.b) / max;
      const op = d.proj ? 0.45 : 1;
      const cls = d.status === 'ok' ? 'gok' : d.status === 'bad' ? 'gb' : 'gm'; // verde = dentro do limite, vermelho = acima
      svg.appendChild(s('rect', { x: cx - bw - 1, y: H - pb - ha, width: bw, height: Math.max(0, ha), rx: 3, class: 'gn', opacity: op }));
      svg.appendChild(s('rect', { x: cx + 1, y: H - pb - hb, width: bw, height: Math.max(0, hb), rx: 3, class: cls, opacity: op }));
      svg.appendChild(s('text', { x: cx, y: H - 5, 'text-anchor': 'middle' }, d.label));
    });
    return svg;
  }
  function lineChart(lines, labels) { // lines: [{values, cls}]
    const W = 320, H = 130, p = 6; const all = lines.flatMap((l) => l.values); const min = Math.min(0, ...all), max = Math.max(1, ...all);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H + 14}`, class: 'chart', role: 'img', 'aria-label': 'Evolução' });
    const y = (v) => H - p - ((H - 2 * p) * (v - min)) / (max - min || 1);
    svg.appendChild(s('line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'ax' }));
    for (const l of lines) {
      const n = l.values.length; if (n < 2) continue;
      const pts = l.values.map((v, i) => `${((W - 2 * p) * i) / (n - 1) + p},${y(v)}`).join(' ');
      svg.appendChild(s('polyline', { points: pts, class: l.cls || 'ln' }));
    }
    if (labels) { svg.appendChild(s('text', { x: p, y: H + 11 }, labels[0])); svg.appendChild(s('text', { x: W - p, y: H + 11, 'text-anchor': 'end' }, labels[1])); }
    return svg;
  }
  function donut(slices) { // [{label,value}]
    const total = slices.reduce((a, x) => a + x.value, 0); const R = 52, r = 32, cx = 60, cy = 60;
    const svg = s('svg', { viewBox: '0 0 120 120', class: 'chart ring', width: 150, height: 150, role: 'img', 'aria-label': 'Despesas por categoria' });
    if (!total) { svg.appendChild(s('circle', { cx, cy, r: (R + r) / 2, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.15, 'stroke-width': R - r })); return svg; }
    let a0 = -Math.PI / 2;
    slices.forEach((sl, i) => {
      const frac = sl.value / total; if (frac <= 0) return;
      const a1 = a0 + Math.min(frac, 0.9999) * 2 * Math.PI; const big = a1 - a0 > Math.PI ? 1 : 0;
      const P = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
      svg.appendChild(s('path', { d: `M ${P(R, a0)} A ${R} ${R} 0 ${big} 1 ${P(R, a1)} L ${P(r, a1)} A ${r} ${r} 0 ${big} 0 ${P(r, a0)} Z`, class: 'p' + (i % 9) }));
      a0 = a1;
    });
    return svg;
  }
  function legend(slices) {
    const total = slices.reduce((a, x) => a + x.value, 0) || 1;
    return h('div.legend', slices.map((sl, i) => h('span', h('i', { class: 'p' + (i % 9) }), `${sl.label} ${Math.round((sl.value / total) * 100)}%`)));
  }
  function bar(pct, cls) { return h('div.bar' + (cls ? '.' + cls : ''), h('i', { w: pct })); }
  /** Barra de gasto contra limite: verde dentro do limite, vermelha acima; sem limite = neutra (rel = largura relativa). */
  function limitBar(spent, limit, rel) {
    const st = D.limitStatus(spent, limit);
    if (st === 'none') return bar(rel || 0, '');
    return bar(Math.min(100, (spent / limit) * 100), st);
  }

  window.UI = { h, s, mount, applyDynamic, openModal, closeModal, toast, field, input, money, date, select, check, fd, barsChart, lineChart, donut, legend, bar, limitBar, short };
})();
