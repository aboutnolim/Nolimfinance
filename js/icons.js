/* Ícones de traço arredondado (SVG montado pelo DOM, sem innerHTML). */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  // Cada ícone: lista de caminhos em grade 24x24.
  const P = {
    home: ['M4 11.2 12 4l8 7.2', 'M6 10v8.2A1.8 1.8 0 0 0 7.8 20H9.5v-5.2h5V20h1.7a1.8 1.8 0 0 0 1.8-1.8V10'],
    receipt: ['M6 3.5h12v17l-2.4-1.6-1.8 1.6-1.8-1.6-1.8 1.6-1.8-1.6L6 20.5z', 'M9 8.5h6', 'M9 12h6'],
    card: ['M3.5 7.5A2.5 2.5 0 0 1 6 5h12a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5z', 'M3.5 10h17', 'M7 15h3'],
    star: ['M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z'],
    grid: ['M5 5h5.5v5.5H5z', 'M13.5 5H19v5.5h-5.5z', 'M5 13.5h5.5V19H5z', 'M13.5 13.5H19V19h-5.5z'],
    calendar: ['M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5z', 'M5 10h14', 'M9 3.5V6.5', 'M15 3.5V6.5'],
    chart: ['M5 19V10', 'M12 19V5', 'M19 19v-7', 'M3.5 19h17'],
    chain: ['M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-.8.8', 'M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l.8-.8'],
    sprout: ['M12 20v-8', 'M12 12c0-3.5-2.5-5.5-6.5-5.5 0 3.6 2.4 5.5 6.5 5.5z', 'M12 14c0-3 2.2-5 6-5 0 3.2-2.2 5-6 5z'],
    bank: ['M3.5 9.5 12 4.5l8.5 5', 'M5.5 10v7', 'M10 10v7', 'M14 10v7', 'M18.5 10v7', 'M4 19.5h16'],
    sparkle: ['M12 4l1.7 4.6L18.3 10.3l-4.6 1.7L12 16.6l-1.7-4.6L5.7 10.3l4.6-1.7z', 'M18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
    search: ['M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13z', 'M15.5 15.5 20 20'],
    settings: ['M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', 'M19 12a7 7 0 0 0-.1-1.2l1.8-1.4-1.8-3.1-2.1.8a7 7 0 0 0-2-1.2L14.4 3h-3.6l-.4 2.9a7 7 0 0 0-2 1.2l-2.1-.8-1.8 3.1 1.8 1.4A7 7 0 0 0 6 12a7 7 0 0 0 .1 1.2l-1.8 1.4 1.8 3.1 2.1-.8a7 7 0 0 0 2 1.2l.4 2.9h3.6l.4-2.9a7 7 0 0 0 2-1.2l2.1.8 1.8-3.1-1.8-1.4c.1-.4.1-.8.1-1.2z'],
    up: ['M12 18.5V6', 'M6.5 11.5 12 6l5.5 5.5'],
    down: ['M12 5.5V18', 'M6.5 12.5 12 18l5.5-5.5'],
    swap: ['M5 9h13.5', 'M15 5.5 18.5 9 15 12.5', 'M19 15H5.5', 'M9 11.5 5.5 15 9 18.5'],
    lock: ['M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z', 'M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11'],
    cloud: ['M7.5 18.5a4 4 0 0 1-.6-7.95 5.2 5.2 0 0 1 10.1-1A4.5 4.5 0 0 1 17 18.5z'],
    close: ['M6.5 6.5 17.5 17.5', 'M17.5 6.5 6.5 17.5'],
    back: ['M14.5 5.5 8 12l6.5 6.5'],
    next: ['M9.5 5.5 16 12l-6.5 6.5'],
    plus: ['M12 5.5v13', 'M5.5 12h13'],
    send: ['M20 4 10.5 13.5', 'M20 4l-6 16-3.5-6.5L4 10z'],
    check: ['M5.5 12.5 10 17l8.5-9.5'],
    alert: ['M12 4.5 3.8 18.5h16.4z', 'M12 10v4', 'M12 16.8v.1'],
    trophy: ['M8 4.5h8v5a4 4 0 0 1-8 0z', 'M8 6.5H5.5a2.5 2.5 0 0 0 2.5 4', 'M16 6.5h2.5a2.5 2.5 0 0 1-2.5 4', 'M12 13.5V17', 'M8.5 19.5h7'],
    wallet: ['M4.5 7.5A2 2 0 0 1 6.5 5.5H17v3', 'M4.5 7.5v10A2 2 0 0 0 6.5 19.5h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 8.5H6.5a2 2 0 0 1-2-1', 'M15 14h.1'],
    bulb: ['M9 17.5h6', 'M10 20h4', 'M12 4a5.5 5.5 0 0 0-3.2 10c.7.6 1.2 1.4 1.2 2.5h4c0-1.1.5-1.9 1.2-2.5A5.5 5.5 0 0 0 12 4z'],
  };
  /** Icons.get('home', 22) -> <svg> */
  function get(name, size) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size || 22)); svg.setAttribute('height', String(size || 22));
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'svgi');
    for (const d of P[name] || P.star) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    return svg;
  }
  window.Icons = { get, names: Object.keys(P) };
})();
