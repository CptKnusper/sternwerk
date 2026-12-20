/* Sternwerk – Werksansicht: der Planet von der Oberfläche aus, als nächtlicher Aufriss des Werks.
   Jedes Gebäude hat seinen festen Bauplatz und wächst mit der Stufe. Lager zeigen ihren Füllstand,
   Baustellen tragen ein Gerüst. Unten liegt ein ruhendes Bild, darüber eine Ebene für alles, was sich bewegt.
   Die Bauplätze selbst sind Schaltflächen im HTML (siehe ui-views.js), gezeichnet wird hier nur. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, TAU = Math.PI * 2;
  const H = 158, G = 126;                               // Bildhöhe und Bodenlinie
  const PLOTS = [['solar', 118], ['fusion', 96], ['erzmine', 108], ['erzlager', 92], ['silmine', 104], ['sillager', 92], ['he3', 100],
    ['he3tank', 92], ['robo', 110], ['werft', 124], ['labor', 112], ['nani', 110], ['terra', 96], ['abwehr', 128]];
  const PAD = 10;
  U.WERK = { plots: PLOTS, pad: PAD, height: H, width: PLOTS.reduce((a, p) => a + p[1], 0) + PAD * 2 };

  const INK = 'rgba(240,233,216,.62)', FAINT = 'rgba(240,233,216,.26)', LIGHT = '240,233,216';
  const B1 = '#1D4352', B2 = '#173A48', B3 = '#0F2A35';
  const RES = { erz: '221,149,102', sil: '155,216,238', he3: '200,182,246', go: '134,214,176', amber: '242,177,58', red: '243,118,90' };
  const LAND = {
    glut:   { sky: '#2E1712', far: '#3B1D16', ground: '#22110E', edge: '#8A4327' },
    wueste: { sky: '#2D2518', far: '#3D301D', ground: '#282015', edge: '#8A6E3E' },
    fels:   { sky: '#18282E', far: '#26363D', ground: '#19252A', edge: '#5E6F76' },
    garten: { sky: '#12323B', far: '#183F3F', ground: '#112A29', edge: '#3F7C6E' },
    tundra: { sky: '#17323C', far: '#23444C', ground: '#193239', edge: '#648E90' },
    eis:    { sky: '#183848', far: '#2A4D66', ground: '#1F3C4C', edge: '#9AC2D6' }
  };
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const grow = (lvl, full) => 1 - Math.pow(1 - Math.min(1, lvl / full), 1.7);    // frühe Stufen wachsen sichtbar, späte langsam

  /* ---------- Zeichenhilfen ---------- */
  let g = null;
  function box(x, y, w, h, fill) { g.fillStyle = fill || B1; g.fillRect(x, y, w, h); g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1); }
  function poly(pts, fill, open) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (!open) g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    g.stroke();
  }
  function line(x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function lamp(c, x, y, r) {                           // Arbeitslicht mit weichem Schein
    const a = c.lit;
    const gl = g.createRadialGradient(x, y, 0, x, y, (r || 1.3) * 5);
    gl.addColorStop(0, 'rgba(' + LIGHT + ',' + (0.5 * a).toFixed(2) + ')'); gl.addColorStop(1, 'rgba(' + LIGHT + ',0)');
    g.fillStyle = gl; g.fillRect(x - 8, y - 8, 16, 16);
    g.fillStyle = 'rgba(' + LIGHT + ',' + (0.35 + 0.65 * a).toFixed(2) + ')'; g.beginPath(); g.arc(x, y, r || 1.3, 0, TAU); g.fill();
  }
  function panes(c, x, y, cols, rows, dx, dy, w, h) {   // beleuchtete Fenster
    g.fillStyle = 'rgba(' + LIGHT + ',' + (0.25 + 0.6 * c.lit).toFixed(2) + ')';
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) g.fillRect(x + i * dx, y + j * dy, w || 2.5, h || 2.5);
  }
  function lattice(x, top, w, step) {                   // Gitterturm bis zum Boden
    line(x, G, x, top); line(x + w, G, x + w, top);
    for (let y = G, i = 0; y - step >= top - 0.5; y -= step, i++) {
      line(x, y - step, x + w, y - step);
      if (i % 2) line(x, y, x + w, y - step); else line(x + w, y, x, y - step);
    }
  }
  function gauge(x, bottom, h, ratio, col) {            // Füllstandsanzeiger in der Farbe des Rohstoffs
    g.fillStyle = 'rgba(7,22,28,.85)'; g.fillRect(x - 0.5, bottom - h - 0.5, 4, h + 1);
    const f = Math.max(1, h * clamp(ratio, 0, 1));
    g.fillStyle = 'rgb(' + col + ')'; g.fillRect(x, bottom - f, 3, f);
    g.fillStyle = 'rgba(' + col + ',.25)'; g.fillRect(x - 2, bottom - f, 7, f);
  }
  function mast(c, x, top, col) { line(x, top + 5, x, top); c.fx.push({ t: 'beacon', x: x, y: top - 1.5, c: col || RES.red, ph: (x * 7) % 5 }); }

  /* ---------- Gebäude: jedes zeichnet sich in seinen Bauplatz und meldet seine Oberkante ---------- */
  const DRAW = {};
  DRAW.solar = function (c, x0, w, lvl) {
    const n = clamp(2 + Math.floor(lvl / 2), 2, 8), step = (w - 30) / n;
    const panel = (x, base, wd, hh, dim) => {
      g.strokeStyle = FAINT; line(x + wd * 0.35, base, x + wd * 0.35, base - 4); line(x + wd * 0.85, base, x + wd * 0.85, base - hh * 0.6);
      const gr = g.createLinearGradient(0, base - hh, 0, base - 3);
      gr.addColorStop(0, dim ? '#2A5F7A' : '#3A86A8'); gr.addColorStop(1, dim ? '#1B4257' : '#1F506A');
      g.strokeStyle = dim ? FAINT : INK;
      poly([[x, base - 3], [x + wd, base - 3], [x + wd + hh * 0.42, base - hh], [x + hh * 0.42, base - hh]], gr);
      g.strokeStyle = 'rgba(240,233,216,.2)'; line(x + wd / 2, base - 3, x + wd / 2 + hh * 0.42, base - hh);
    };
    if (lvl >= 10) for (let i = 0; i < n - 1; i++) panel(x0 + 16 + step * (i + 0.5), G - 13, Math.min(10, step - 3), 9, true);
    for (let i = 0; i < n; i++) panel(x0 + 6 + step * i, G, Math.min(13, step - 2.5), 12, false);
    g.strokeStyle = INK; box(x0 + w - 19, G - 12, 12, 12, B2); lamp(c, x0 + w - 13, G - 15);
    return G - (lvl >= 10 ? 24 : 14);
  };
  DRAW.fusion = function (c, x0, w, lvl) {
    const k = grow(lvl, 14), cx = x0 + w / 2 - 6, r = 17 + 10 * k, by = G - 7, ry = r * 0.88;
    const fins = clamp(2 + Math.floor(lvl / 4), 2, 5);
    for (let i = 0; i < fins; i++) { const fx = cx + r + 4 + i * 5.5, fh = 26 + 14 * k - i * 5; box(fx, G - fh, 3.5, fh, B3); }
    box(cx - r - 5, by, 2 * r + 10, 7, B3);
    g.beginPath(); g.ellipse(cx, by, r, ry, 0, Math.PI, 0); g.closePath(); g.fillStyle = B1; g.fill(); g.stroke();
    g.save(); g.beginPath(); g.ellipse(cx, by, r, ry, 0, Math.PI, 0); g.closePath(); g.clip();
    g.strokeStyle = FAINT; line(cx - r, by - ry * 0.34, cx + r, by - ry * 0.34); line(cx - r, by - ry * 0.4, cx + r, by - ry * 0.4);
    g.beginPath(); g.ellipse(cx, by, r * 0.45, ry, 0, Math.PI, 0); g.stroke();
    g.restore(); g.strokeStyle = INK;
    c.fx.push({ t: 'pulse', x: cx, y: by - ry * 0.68, r: 3 + 2.5 * k, c: RES.he3 });
    mast(c, cx, by - ry - 6);
    return by - ry - 8;
  };
  DRAW.erzmine = function (c, x0, w, lvl) {
    const k = grow(lvl, 26), th = 40 + 40 * k, tx = x0 + 42, top = G - th;
    box(x0 + 6, G - 15, 20, 15, B2); panes(c, x0 + 10, G - 10, 2, 1, 6, 0);
    g.strokeStyle = FAINT; line(tx - 4, top + 1, x0 + 17, G - 15);                 // Förderseil zur Maschine
    g.strokeStyle = INK;
    line(tx - 10, G, tx - 3, top + 5); line(tx + 10, G, tx + 3, top + 5);          // Fördergerüst
    g.strokeStyle = FAINT;
    for (let y = G - 11, i = 0; y > top + 8; y -= 11, i++) {
      const a = 3 + 7 * (y - top - 5) / (th - 5), b = 3 + 7 * (y + 11 - top - 5) / (th - 5);
      line(tx - a, y, tx + a, y); if (i % 2) line(tx - b, y + 11, tx + a, y); else line(tx + b, y + 11, tx - a, y);
    }
    g.strokeStyle = INK; box(tx - 8, top + 2, 16, 4, B2);
    for (const dx of [-4.5, 4.5]) { g.beginPath(); g.arc(tx + dx, top, 4.2, 0, TAU); g.fillStyle = B3; g.fill(); g.stroke(); c.fx.push({ t: 'wheel', x: tx + dx, y: top, r: 4.2, d: dx < 0 ? 1 : -1 }); }
    const ex = x0 + w - 24, ey = G - 24 - 8 * k;                                   // Förderband zur Halde
    g.lineWidth = 2; line(tx + 9, G - 12, ex, ey); g.lineWidth = 1;
    g.strokeStyle = FAINT; for (let i = 1; i <= 2; i++) { const px = tx + 9 + (ex - tx - 9) * i / 3, py = G - 12 + (ey - G + 12) * i / 3; line(px, py, px, G); }
    g.strokeStyle = INK; c.fx.push({ t: 'belt', x1: tx + 9, y1: G - 13.5, x2: ex, y2: ey - 1.5, c: RES.erz });
    const heaps = 1 + Math.min(2, Math.floor(lvl / 6));
    for (let i = heaps - 1; i >= 0; i--) {
      const hx = ex + 6 - i * 13, hh = 14 + 7 * k - i * 3;
      g.strokeStyle = 'rgba(' + RES.erz + ',.75)'; poly([[hx - hh * 1.05, G], [hx, G - hh], [hx + hh * 1.05, G]], '#7A4D34');
    }
    g.strokeStyle = INK; mast(c, tx, top - 6);
    return top - 10;
  };
  DRAW.erzlager = function (c, x0, w, lvl) {
    const n = clamp(1 + Math.floor(lvl / 3), 1, 4), k = grow(lvl, 12), bw = Math.min(19, (w - 14) / n - 3), bh = 20 + 16 * k;
    const xs = x0 + (w - n * (bw + 3) + 3) / 2;
    for (let i = 0; i < n; i++) {
      const x = xs + i * (bw + 3), ty = G - 7 - bh;
      g.strokeStyle = FAINT; line(x + 2, G, x + 2, G - 7); line(x + bw - 2, G, x + bw - 2, G - 7);
      g.strokeStyle = INK; box(x, ty, bw, bh, B2);
      poly([[x - 1, ty], [x + bw / 2, ty - 6], [x + bw + 1, ty]], B1);
      gauge(x + bw / 2 - 1.5, G - 10, bh - 6, c.fill.erz, RES.erz);
    }
    return G - 7 - bh - 6;
  };
  DRAW.silmine = function (c, x0, w, lvl) {
    const k = grow(lvl, 26), bw = 42 + 10 * k, bh = 20 + 8 * k, bx = x0 + 22, sh = 46 + 38 * k;
    const stack = (sx, hh) => {
      poly([[sx - 4, G], [sx - 2.6, G - hh], [sx + 2.6, G - hh], [sx + 4, G]], B3);
      g.strokeStyle = FAINT; line(sx - 3, G - hh * 0.66, sx + 3, G - hh * 0.66); line(sx - 2.8, G - hh + 4, sx + 2.8, G - hh + 4); g.strokeStyle = INK;
      c.fx.push({ t: 'smoke', x: sx, y: G - hh - 1, c: LIGHT });
    };
    if (lvl >= 12) stack(bx + bw + 9, sh * 0.76);
    stack(bx + bw - 9, sh);
    poly([[bx, G], [bx, G - bh], [bx + bw, G - bh - 8], [bx + bw, G]], B1);
    panes(c, bx + 6, G - bh + 5, Math.max(2, Math.round(bw / 11) - 1), 1, 8, 0);
    const mx = bx + bw * 0.5;                                                       // Ofenmaul
    const gl = g.createRadialGradient(mx, G - 4, 0, mx, G - 4, 13);
    gl.addColorStop(0, 'rgba(' + RES.sil + ',.75)'); gl.addColorStop(1, 'rgba(' + RES.sil + ',0)');
    g.fillStyle = gl; g.fillRect(mx - 13, G - 17, 26, 17);
    g.fillStyle = 'rgb(' + RES.sil + ')'; g.fillRect(mx - 5, G - 7, 10, 7);
    c.fx.push({ t: 'pulse', x: mx, y: G - 4, r: 5, c: RES.sil });
    g.strokeStyle = 'rgba(' + RES.sil + ',.8)';                                     // Scherbenhalde
    const sn = 2 + Math.min(3, Math.floor(lvl / 5));
    for (let i = 0; i < sn; i++) { const sx = x0 + 5 + i * 4.2, hh = 6 + ((i * 5) % 7) + 3 * k; poly([[sx, G], [sx + 2.2, G - hh], [sx + 5, G]], 'rgba(' + RES.sil + ',.3)'); }
    g.strokeStyle = INK;
    return G - sh - 8;
  };
  DRAW.sillager = function (c, x0, w, lvl) {
    const n = clamp(1 + Math.floor(lvl / 4), 1, 3), k = grow(lvl, 12), hw = Math.min(30, (w - 12) / n - 2), hh = 20 + 12 * k;
    const xs = x0 + (w - n * (hw + 2) + 2) / 2;
    for (let i = 0; i < n; i++) {
      const x = xs + i * (hw + 2), wall = hh * 0.42;
      g.beginPath(); g.moveTo(x, G); g.lineTo(x, G - wall); g.ellipse(x + hw / 2, G - wall, hw / 2, hh - wall, 0, Math.PI, 0); g.lineTo(x + hw, G); g.closePath();
      g.fillStyle = B2; g.fill(); g.stroke();
      g.strokeStyle = FAINT; g.beginPath(); g.ellipse(x + hw / 2, G - wall, hw / 2 - 4, hh - wall - 4, 0, Math.PI, 0); g.stroke(); g.strokeStyle = INK;
      gauge(x + hw / 2 - 1.5, G - 3, hh - 8, c.fill.sil, RES.sil);
    }
    return G - hh - 4;
  };
  DRAW.he3 = function (c, x0, w, lvl) {
    const n = clamp(1 + Math.floor(lvl / 5), 1, 4), k = grow(lvl, 26);
    g.lineWidth = 2; g.strokeStyle = FAINT; line(x0 + 8, G - 3.5, x0 + w - 4, G - 3.5); g.lineWidth = 1; g.strokeStyle = INK;   // Sammelrohr
    let top = G;
    for (let i = 0; i < n; i++) {
      const tx = x0 + 18 + (n === 1 ? (w - 36) / 2 : i * (w - 40) / (n - 1)), h = (44 + 40 * k) * (1 - (i % 2) * 0.16), ty = G - h;
      box(tx - 2, ty, 4, h, B2);
      g.strokeStyle = FAINT; for (let y = G - 13; y > ty + 10; y -= 14) line(tx - 5.5, y, tx + 5.5, y);
      g.strokeStyle = 'rgba(' + RES.he3 + ',.85)'; poly([[tx - 8, ty - 8], [tx + 8, ty - 8], [tx + 2.5, ty], [tx - 2.5, ty]], '#2A2B4A');
      g.strokeStyle = INK; c.fx.push({ t: 'smoke', x: tx, y: ty - 10, c: RES.he3, slow: 1 });
      top = Math.min(top, ty - 10);
    }
    box(x0 + w - 16, G - 10, 10, 10, B2);
    return top;
  };
  DRAW.he3tank = function (c, x0, w, lvl) {
    const n = clamp(1 + Math.floor(lvl / 4), 1, 3), k = grow(lvl, 12), r = Math.min(11 + 5 * k, (w - 12) / n / 2 - 1.5);
    const xs = x0 + (w - n * (2 * r + 3) + 3) / 2;
    for (let i = 0; i < n; i++) {
      const cx = xs + r + i * (2 * r + 3), cy = G - 7 - r;
      g.strokeStyle = FAINT; line(cx - r * 0.6, G, cx - r * 0.5, cy + r * 0.8); line(cx + r * 0.6, G, cx + r * 0.5, cy + r * 0.8); g.strokeStyle = INK;
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = B2; g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, r - 1.5, 0, TAU); g.clip();
      const f = 2 * (r - 1.5) * clamp(c.fill.he3, 0, 1);
      g.fillStyle = 'rgba(' + RES.he3 + ',.7)'; g.fillRect(cx - r, cy + r - 1.5 - f, 2 * r, f);
      g.restore();
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
      g.strokeStyle = FAINT; g.beginPath(); g.ellipse(cx, cy, r, r * 0.22, 0, 0, Math.PI); g.stroke(); g.strokeStyle = INK;
    }
    return G - 7 - 2 * r - 3;
  };
  DRAW.robo = function (c, x0, w, lvl) {
    const k = grow(lvl, 14), bw = 50 + 22 * k, bh = 18 + 8 * k, bx = x0 + 7, teeth = 3 + Math.round(2 * k), tw = bw / teeth;
    box(bx, G - bh, bw, bh, B1);
    for (let i = 0; i < teeth; i++) {
      const x = bx + i * tw;
      poly([[x, G - bh], [x, G - bh - 8], [x + tw, G - bh]], B2);
      g.fillStyle = 'rgba(' + LIGHT + ',' + (0.2 + 0.55 * c.lit).toFixed(2) + ')'; g.fillRect(x + 1, G - bh - 6, 1.8, 5);
    }
    g.fillStyle = B3; g.fillRect(bx + bw * 0.5 - 7, G - 12, 14, 12); g.strokeRect(bx + bw * 0.5 - 6.5, G - 11.5, 13, 12);
    panes(c, bx + 5, G - bh + 5, 2, 1, 6, 0); panes(c, bx + bw - 14, G - bh + 5, 2, 1, 6, 0);
    const px = bx + bw + 6, pw = Math.max(14, x0 + w - 8 - px), py = G - bh - 5;      // Portalkran im Hof
    line(px, G, px, py); line(px + pw, G, px + pw, py); g.lineWidth = 2; line(px - 3, py, px + pw + 3, py); g.lineWidth = 1;
    c.fx.push({ t: 'hook', x1: px + 3, x2: px + pw - 3, y: py + 1.5, len: (G - py) * 0.5 });
    return G - bh - 10;
  };
  DRAW.werft = function (c, x0, w, lvl, st) {
    const k = grow(lvl, 12), th = 54 + 32 * k, lx = x0 + 22, rx = x0 + w - 32, cx = (lx + rx + 8) / 2, top = G - th;
    g.strokeStyle = FAINT; lattice(lx, top, 8, 9); lattice(rx, top, 8, 9);
    g.strokeStyle = INK; line(lx, G, lx, top); line(lx + 8, G, lx + 8, top); line(rx, G, rx, top); line(rx + 8, G, rx + 8, top);
    g.lineWidth = 2; line(lx - 3, top, rx + 11, top); g.lineWidth = 1;
    g.strokeStyle = FAINT; for (let x = lx + 8, i = 0; x < rx; x += 8, i++) { line(x, top, x + 4, top + 5); line(x + 4, top + 5, Math.min(rx, x + 8), top); }
    g.strokeStyle = INK; line(lx + 8, top + 5, rx, top + 5);
    const hh = th * 0.72, hw = 7 + 2 * k, base = G - 6;                               // Rumpf auf der Helling
    box(cx - hw - 6, base, 2 * hw + 12, 6, B3);
    poly([[cx - hw, base], [cx - hw, base - hh * 0.72], [cx, base - hh], [cx + hw, base - hh * 0.72], [cx + hw, base]], B1);
    poly([[cx - hw, base], [cx - hw - 6, base], [cx - hw, base - 12]], B2); poly([[cx + hw, base], [cx + hw + 6, base], [cx + hw, base - 12]], B2);
    g.strokeStyle = FAINT; line(cx - hw, base - hh * 0.72, cx + hw, base - hh * 0.72); line(cx - hw, base - hh * 0.3, cx + hw, base - hh * 0.3);
    line(lx + 8, base - hh * 0.5, cx - hw, base - hh * 0.5); line(rx, base - hh * 0.62, cx + hw, base - hh * 0.62); g.strokeStyle = INK;
    panes(c, cx - 1.2, base - hh * 0.66, 1, 3, 0, 6);
    lamp(c, lx + 4, top - 3); lamp(c, rx + 4, top - 3);
    mast(c, lx + 4, top - 9); mast(c, rx + 4, top - 9);
    if (st.yard) c.fx.push({ t: 'spark', x: cx - hw - 3, y: base - hh * 0.75, w: 2 * hw + 6, h: hh * 0.7 });
    c.fx.push({ t: 'shuttle', x: cx, y: base - hh - 2 });
    return top - 12;
  };
  DRAW.labor = function (c, x0, w, lvl, st) {
    const k = grow(lvl, 12), r = 15 + 8 * k, cx = x0 + 12 + r, ah = 16 + 7 * k, ax = cx + r - 5, aw = Math.max(20, x0 + w - 24 - ax);
    box(ax, G - ah, aw, ah, B2);
    panes(c, ax + 7, G - ah + 4, Math.max(2, Math.floor((aw - 8) / 6)), Math.max(1, Math.floor((ah - 6) / 6)), 6, 6);
    if (st.lab) c.fx.push({ t: 'flicker', x: ax + 7, y: G - ah + 4, cols: Math.max(2, Math.floor((aw - 8) / 6)), rows: Math.max(1, Math.floor((ah - 6) / 6)) });
    g.beginPath(); g.arc(cx, G, r, Math.PI, 0); g.closePath(); g.fillStyle = B1; g.fill(); g.stroke();
    g.strokeStyle = FAINT; g.beginPath(); g.ellipse(cx, G, r * 0.5, r, 0, Math.PI, 0); g.stroke();
    g.fillStyle = 'rgba(' + LIGHT + ',' + (0.3 + 0.5 * c.lit).toFixed(2) + ')'; g.fillRect(cx - 1.2, G - r + 2, 2.4, r * 0.55);
    g.strokeStyle = INK;
    const mx = x0 + w - 14, mh = 24 + 16 * k;                                        // Antennenschüssel
    line(mx, G, mx, G - mh);
    g.beginPath(); g.ellipse(mx - 1, G - mh - 2, 9, 4, -0.7, 0.1, Math.PI - 0.1); g.fillStyle = B2; g.fill(); g.stroke();
    line(mx - 1, G - mh - 2, mx - 7, G - mh - 10);
    c.fx.push({ t: 'beacon', x: mx - 7, y: G - mh - 11, c: st.lab ? RES.go : RES.red, ph: 1 });
    if (st.lab) c.fx.push({ t: 'ping', x: mx - 7, y: G - mh - 11 });
    return Math.min(G - r, G - mh - 12) - 2;
  };
  DRAW.nani = function (c, x0, w, lvl) {
    const rows = clamp(1 + Math.floor(lvl / 2), 1, 4), cols = lvl >= 3 ? 4 : 3, s = 9, hx = s * 1.5, hy = s * 0.866 * 2, cells = [];
    const cx = x0 + w / 2, left = cx - (cols - 1) * hx / 2;
    box(left - s - 2, G - 5, (cols - 1) * hx + 2 * s + 4, 5, B3);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = left + i * hx, y = G - 5 - s * 0.866 - j * hy - (i % 2 ? hy / 2 : 0);
      if (j === rows - 1 && i % 2 && rows > 1) continue;
      const pts = []; for (let a = 0; a < 6; a++) pts.push([x + Math.cos(a * TAU / 6) * s, y + Math.sin(a * TAU / 6) * s]);
      poly(pts, (i + j) % 2 ? B1 : B2);
      cells.push([x, y]);
    }
    c.fx.push({ t: 'cells', cells: cells, s: s * 0.5, c: RES.go });
    return G - 5 - rows * hy - 4;
  };
  DRAW.terra = function (c, x0, w, lvl) {
    const k = grow(lvl, 8), th = 58 + 34 * k, cx = x0 + w / 2, top = G - th;
    g.strokeStyle = FAINT; line(cx - 22, G, cx - 5, G - th * 0.42); line(cx + 22, G, cx + 5, G - th * 0.42); g.strokeStyle = INK;
    poly([[cx - 9, G], [cx - 2.6, top], [cx + 2.6, top], [cx + 9, G]], B1);
    g.strokeStyle = FAINT; for (let y = G - 12; y > top + 10; y -= 12) { const a = 2.6 + 6.4 * (y - top) / th; line(cx - a, y, cx + a, y); } g.strokeStyle = INK;
    for (const [f, rx] of [[0.78, 15], [0.9, 10]]) { const y = G - th * f; g.beginPath(); g.ellipse(cx, y, rx, rx * 0.24, 0, 0, TAU); g.strokeStyle = 'rgba(' + RES.go + ',.8)'; g.stroke(); }
    g.strokeStyle = INK; box(cx - 14, G - 6, 28, 6, B3);
    c.fx.push({ t: 'rise', x: cx, y: top, c: RES.go }); mast(c, cx, top - 6);
    return top - 10;
  };
  DRAW.abwehr = function (c, x0, w) {
    const p = c.p, d = p.def, ids = D.DEF_ORDER.filter(id => id !== 'kuppel' && d[id] >= 1), bx = x0 + 6, bw = w - 14, by = G - 8;
    poly([[bx, G], [bx + 7, by], [bx + bw - 7, by], [bx + bw, G]], B3);
    if (!ids.length && !(d.kuppel >= 1)) return null;
    const SH = { flak: [4, 6, -1.0, 1], pulslaser: [4, 9, -0.75, 1], railgun: [5, 13, -0.35, 1.6], ionen: [5, 5, -1.2, 1], plasma: [8, 11, -0.6, 3] };
    const guns = [];
    for (const id of ids) for (let i = 0, n = Math.min(3, Math.ceil(Math.log2(d[id] + 1))); i < n; i++) guns.push(id);
    const step = Math.min(15, (bw - 26) / Math.max(1, guns.length));
    guns.forEach((id, i) => {
      const s = SH[id], gx = bx + 16 + (bw - 32 - step * (guns.length - 1)) / 2 + i * step;
      g.lineWidth = s[3]; line(gx, by - s[0], gx + Math.cos(s[2]) * s[1], by - s[0] + Math.sin(s[2]) * s[1]); g.lineWidth = 1;
      if (id === 'flak') line(gx + 2, by - s[0], gx + 2 + Math.cos(s[2]) * s[1], by - s[0] + Math.sin(s[2]) * s[1]);
      if (id === 'ionen') { g.beginPath(); g.arc(gx, by - s[0] - 3, 3.2, 0, TAU); g.stroke(); }
      box(gx - s[0] / 2 - 1, by - s[0], s[0] + 2, s[0], id === 'plasma' ? B1 : B2);
    });
    if (d.kuppel >= 1) {
      g.strokeStyle = 'rgba(' + RES.sil + ',.75)'; g.beginPath(); g.ellipse(bx + bw / 2, G, bw / 2 + 2, 44, 0, Math.PI, 0); g.stroke();
      g.fillStyle = 'rgba(' + RES.sil + ',.07)'; g.fill(); g.strokeStyle = INK;
      c.fx.push({ t: 'dome', x: bx + bw / 2, rx: bw / 2 + 2, ry: 44 });
    }
    return d.kuppel >= 1 ? G - 46 : by - 14;
  };

  function site(x0, w, locked) {                        // abgesteckter Bauplatz
    g.save(); g.globalAlpha = locked ? 0.32 : 0.6; g.strokeStyle = INK;
    const a = x0 + 18, b = x0 + w - 18;
    for (const x of [a, b]) { line(x, G, x, G - 10); g.fillStyle = 'rgba(' + LIGHT + ',.8)'; g.fillRect(x, G - 10, 4, 2.5); }
    g.setLineDash([3, 4]); line(a, G - 6, b, G - 6); g.setLineDash([]);
    g.restore();
  }
  function scaffold(c, x0, w, top, active) {            // Gerüst und Kran für alles, was in der Bauschleife steht
    const a = x0 + 6, b = x0 + w - 16, t = Math.min(top, G - 26);
    g.save(); g.strokeStyle = 'rgba(240,233,216,.22)';
    for (let x = a; x <= b + 0.5; x += (b - a) / Math.round((b - a) / 10)) line(x, G, x, t);
    for (let y = G - 10; y >= t - 0.5; y -= 10) line(a, y, b, y);
    g.restore();
    const kx = x0 + w - 9, kt = t - 14;
    g.strokeStyle = INK; line(kx, G, kx, kt); line(kx - Math.min(46, w * 0.5), kt + 4, kx + 9, kt + 4); line(kx, kt, kx - 16, kt + 4); line(kx, kt, kx + 9, kt + 4);
    g.strokeStyle = FAINT; line(kx - Math.min(34, w * 0.36), kt + 4, kx - Math.min(34, w * 0.36), kt + 18);
    g.strokeStyle = INK;
    if (active) c.fx.push({ t: 'beacon', x: kx, y: kt - 2, c: RES.amber, ph: 0, fast: 1 });
  }

  /* ---------- Landschaft ---------- */
  function land(c, W) {
    const p = c.p, type = D.POS[p.pos].type, L = LAND[type] || LAND.fels, R = E._.mulberry(U.S.seed ^ (p.sys * 977 + p.pos * 31));
    const sky = g.createLinearGradient(0, 0, 0, G);
    sky.addColorStop(0, '#07171E'); sky.addColorStop(1, L.sky);
    g.fillStyle = sky; g.fillRect(0, 0, W, G);
    for (let i = 0; i < 150; i++) { g.fillStyle = 'rgba(' + LIGHT + ',' + (0.1 + R() * 0.45).toFixed(2) + ')'; const s = R() < 0.1 ? 1.5 : 0.9; g.fillRect(R() * W, R() * (G - 34), s, s); }
    const sx = 64, sr = 20 - p.pos * 1.5, sy = G - 30;                                 // die Sonne des Systems, tief über dem Solarfeld
    const sg = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 4.5);
    sg.addColorStop(0, 'rgba(245,218,107,.3)'); sg.addColorStop(1, 'rgba(245,218,107,0)');
    g.fillStyle = sg; g.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
    g.fillStyle = '#F6E3A1'; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
    g.fillStyle = L.far; g.beginPath(); g.moveTo(0, G);                                // ferner Höhenzug
    if (type === 'wueste' || type === 'garten' || type === 'tundra') {
      const a1 = 8 + R() * 8, a2 = 4 + R() * 5, f1 = 0.011 + R() * 0.006, f2 = 0.031 + R() * 0.01, o = R() * 9;
      for (let x = 0; x <= W; x += 6) g.lineTo(x, G - 14 - a1 * Math.sin(x * f1 + o) - a2 * Math.sin(x * f2 + o * 2));
    } else {
      let y = G - 18;
      for (let x = 0; x <= W; x += 9 + R() * 16) { y = clamp(y + (R() - 0.5) * (type === 'eis' ? 30 : 20), G - 40, G - 8); g.lineTo(x, y); }
    }
    g.lineTo(W, G); g.closePath(); g.fill();
    if (type === 'garten') { g.fillStyle = '#0E2423'; for (let i = 0; i < 34; i++) { const x = R() * W, s = 3 + R() * 4; g.beginPath(); g.arc(x, G - s * 0.6, s, 0, TAU); g.fill(); } }
    if (type === 'fels') { g.fillStyle = '#131D21'; for (let i = 0; i < 26; i++) { const x = R() * W, s = 2 + R() * 5; g.beginPath(); g.moveTo(x - s, G); g.lineTo(x - s * 0.3, G - s); g.lineTo(x + s * 0.7, G - s * 0.7); g.lineTo(x + s, G); g.fill(); } }
    g.fillStyle = L.ground; g.fillRect(0, G, W, H - G);
    if (type === 'glut') {
      g.strokeStyle = 'rgba(255,170,90,.55)';
      for (let i = 0; i < 22; i++) { let x = R() * W, y = G + 5 + R() * 20; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += 5 + R() * 12; y = clamp(y + (R() - 0.5) * 8, G + 3, H - 2); g.lineTo(x, y); } g.stroke(); }
    }
    if (type === 'eis' || type === 'tundra') { g.fillStyle = 'rgba(240,250,255,.2)'; for (let i = 0; i < 30; i++) g.fillRect(R() * W, G + 1 + R() * 3, 10 + R() * 34, 1.5); }
    g.strokeStyle = L.edge; g.globalAlpha = 0.85; line(0, G + 0.5, W, G + 0.5); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(240,233,216,.12)'; g.setLineDash([10, 9]); line(0, G + 12.5, W, G + 12.5); g.setLineDash([]);    // Werksstraße
  }

  /* ---------- Ruhendes Bild ---------- */
  function drawBase(cv, p) {
    const S = U.S, W = U.WERK.width, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.lineWidth = 1; g.lineJoin = 'round'; g.lineCap = 'butt';
    const r = E.rates(S, p, S.t), cap = k => Math.max(1, r.cap[k]);
    const c = { p: p, fx: [], lit: clamp(r.factor == null ? 1 : r.factor, 0.15, 1), fill: { erz: p.res.erz / cap('erz'), sil: p.res.sil / cap('sil'), he3: p.res.he3 / cap('he3') } };
    const st = { yard: p.sq.length > 0, lab: S.rq.length > 0 };
    land(c, W);
    const spot = U._werkSpot = {};
    let x = PAD;
    for (const [id, w] of PLOTS) {
      g.strokeStyle = INK; g.lineWidth = 1;
      if (id === 'abwehr') { if (DRAW.abwehr(c, x, w) == null) site(x + 8, w - 16, false); }
      else {
        const lvl = p.bld[id] || 0, qi = p.bq.findIndex(q => q.id === id);
        let top = G - 30;
        if (lvl > 0) top = DRAW[id](c, x, w, lvl, st);
        else if (qi < 0) site(x, w, E.buildInfo(S, p, id).locked);
        if (qi >= 0) scaffold(c, x, w, top, qi === 0);
        spot[id] = { x: x + w / 2, top: top };
      }
      x += w;
    }
    const ships = Object.keys(p.ships).reduce((a, id) => a + p.ships[id], 0);
    if (ships >= 1) c.fx.push({ t: 'orbit', n: clamp(Math.ceil(Math.log2(ships + 1)), 1, 9) });
    if ((p.bld.erzmine || 0) > 0 || (p.bld.silmine || 0) > 0) c.fx.push({ t: 'crawl', n: 3 });
    U._werkFx = c.fx;
    g = null;
  }

  /* ---------- Bewegte Ebene ---------- */
  function drawFx(cv, now) {
    const W = U.WERK.width, dpr = Math.min(window.devicePixelRatio || 1, 2), still = calm();
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const t = still ? 0 : now / 1000;
    const dot = (px, py, r, col, a) => { x.fillStyle = 'rgba(' + col + ',' + a.toFixed(2) + ')'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); };
    const dn = U._werkDone, sp = dn && U._werkSpot && U._werkSpot[dn.id];
    if (sp && now - dn.t < 2200 && !still) {                              // gerade fertig geworden: Lichtsäule und Funken
      const k = (now - dn.t) / 2200, R = E._.mulberry(dn.t & 0xffff);
      const beam = x.createLinearGradient(0, 0, 0, G);
      beam.addColorStop(0, 'rgba(' + RES.amber + ',0)'); beam.addColorStop(1, 'rgba(' + RES.amber + ',' + (0.45 * (1 - k)).toFixed(2) + ')');
      x.fillStyle = beam; x.fillRect(sp.x - 16 - k * 10, 0, 32 + k * 20, G);
      x.strokeStyle = 'rgba(' + RES.amber + ',' + (1 - k).toFixed(2) + ')'; x.lineWidth = 2;
      x.beginPath(); x.ellipse(sp.x, G, 12 + k * 46, 3 + k * 9, 0, 0, TAU); x.stroke();
      for (let i = 0; i < 14; i++) { const px = sp.x + (R() - 0.5) * 70, sy = G - R() * (G - sp.top + 14), up = k * (30 + R() * 50); dot(px, sy - up, 1 + R() * 1.2, i % 3 ? RES.amber : LIGHT, Math.max(0, 1 - k * (0.8 + R() * 0.6))); }
    }
    for (const a of U._werkFx || []) {
      if (a.t === 'beacon') {
        const on = still || Math.floor(t * (a.fast ? 2.2 : 1.1) + a.ph * 0.37) % 2 === 0;
        if (on) { dot(a.x, a.y, 5.5, a.c, 0.2); dot(a.x, a.y, 1.7, a.c, 1); } else dot(a.x, a.y, 1.2, a.c, 0.35);
      } else if (a.t === 'wheel') {
        x.strokeStyle = INK; x.lineWidth = 1;
        for (let i = 0; i < 3; i++) { const an = t * 2.4 * a.d + i * Math.PI / 3; x.beginPath(); x.moveTo(a.x - Math.cos(an) * a.r, a.y - Math.sin(an) * a.r); x.lineTo(a.x + Math.cos(an) * a.r, a.y + Math.sin(an) * a.r); x.stroke(); }
      } else if (a.t === 'belt') {
        for (let i = 0; i < 4; i++) { const k = (t * 0.22 + i / 4) % 1; dot(a.x1 + (a.x2 - a.x1) * k, a.y1 + (a.y2 - a.y1) * k, 1.5, a.c, 0.95); }
      } else if (a.t === 'smoke') {
        for (let i = 0; i < 4; i++) { const k = (t * (a.slow ? 0.12 : 0.2) + i / 4) % 1; dot(a.x + Math.sin(k * 5 + i) * 3 + k * 7, a.y - k * 24, 1.5 + k * 5, a.c, 0.2 * (1 - k)); }
      } else if (a.t === 'pulse') {
        const k = 0.5 + 0.5 * Math.sin(t * 2.6 + a.x);
        dot(a.x, a.y, a.r * (2.2 + k), a.c, 0.1 + 0.1 * k); dot(a.x, a.y, a.r * 0.6, a.c, 0.6 + 0.4 * k);
      } else if (a.t === 'spark') {
        if (still) continue;
        const R = E._.mulberry(Math.floor(now / 90) * 7919 + 13);
        for (let i = 0; i < 3; i++) if (R() < 0.6) dot(a.x + R() * a.w, a.y + R() * a.h, 0.8 + R() * 1.2, RES.amber, 0.95);
      } else if (a.t === 'shuttle') {
        const k = (t % 14) / 3.2;
        if (!still && k < 1) { const y = a.y - k * k * (a.y + 6); dot(a.x + k * 26, y, 1.6, LIGHT, 1 - k * 0.5); x.strokeStyle = 'rgba(' + LIGHT + ',.3)'; x.beginPath(); x.moveTo(a.x + k * 26, y); x.lineTo(a.x + k * 21, y + 12 * k + 4); x.stroke(); }
      } else if (a.t === 'hook') {
        const k = 0.5 + 0.5 * Math.sin(t * 0.5), hx = a.x1 + (a.x2 - a.x1) * k, len = a.len * (0.6 + 0.4 * Math.sin(t * 0.8 + 1));
        x.strokeStyle = INK; x.lineWidth = 1; x.fillStyle = INK; x.fillRect(hx - 3, a.y - 1, 6, 3);
        x.beginPath(); x.moveTo(hx, a.y + 2); x.lineTo(hx, a.y + 2 + len); x.stroke(); x.fillRect(hx - 2.5, a.y + 2 + len, 5, 4);
      } else if (a.t === 'flicker') {
        if (still) continue;
        const R = E._.mulberry(Math.floor(now / 260) * 31 + 7);
        for (let i = 0; i < 2; i++) { const cx = Math.floor(R() * a.cols), cy = Math.floor(R() * a.rows); x.fillStyle = 'rgba(' + RES.go + ',.95)'; x.fillRect(a.x + cx * 6, a.y + cy * 6, 2.5, 2.5); }
      } else if (a.t === 'ping') {
        if (still) continue;
        const k = (t * 0.5) % 1; x.strokeStyle = 'rgba(' + RES.go + ',' + (0.7 * (1 - k)).toFixed(2) + ')'; x.lineWidth = 1.2;
        x.beginPath(); x.arc(a.x, a.y, 3 + k * 16, Math.PI * 1.05, Math.PI * 1.55); x.stroke();
      } else if (a.t === 'cells') {
        const R = E._.mulberry(Math.floor((still ? 0 : now) / 420) * 53 + 5);
        for (let i = 0; i < Math.ceil(a.cells.length / 3); i++) { const cl = a.cells[Math.floor(R() * a.cells.length)]; dot(cl[0], cl[1], a.s, a.c, 0.5 + R() * 0.4); }
      } else if (a.t === 'rise') {
        x.strokeStyle = 'rgba(' + a.c + ',.16)'; x.lineWidth = 3; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(a.x, 0); x.stroke();
        for (let i = 0; i < 3; i++) { const k = (t * 0.3 + i / 3) % 1; x.strokeStyle = 'rgba(' + a.c + ',' + (0.75 * (1 - k)).toFixed(2) + ')'; x.lineWidth = 1.2; x.beginPath(); x.ellipse(a.x, a.y - k * a.y, 5 + k * 12, 1.6 + k * 3, 0, 0, TAU); x.stroke(); }
      } else if (a.t === 'dome') {
        const k = (t * 0.25) % 1, an = Math.PI * (1 + k);
        dot(a.x + Math.cos(an) * a.rx, G + Math.sin(an) * a.ry, 2, RES.sil, 0.9);
      } else if (a.t === 'orbit') {
        for (let i = 0; i < a.n; i++) {
          const k = ((t * 0.012 * (1 + (i % 3) * 0.3) + i * 0.137) % 1), px = k * (W + 40) - 20, py = 12 + (i * 37 % 34);
          x.fillStyle = 'rgba(' + LIGHT + ',.85)'; x.beginPath(); x.moveTo(px + 5, py); x.lineTo(px - 3, py - 2.2); x.lineTo(px - 1.5, py); x.lineTo(px - 3, py + 2.2); x.closePath(); x.fill();
        }
      } else if (a.t === 'crawl') {
        for (let i = 0; i < a.n; i++) { const k = (t * 0.02 + i / a.n) % 1, px = i % 2 ? W - k * W : k * W; dot(px, G + 12.5, 1.5, LIGHT, 0.9); dot(px, G + 12.5, 4, LIGHT, 0.15); }
      }
    }
  }

  let raf = 0, frame = 0, seen = true;
  function loop() {
    raf = 0;
    const fx = U.$('#werkFx');
    if (!fx || !U.S) return;
    frame++;
    if (frame % 40 === 0) { const r = fx.getBoundingClientRect(); seen = r.bottom > 0 && r.top < window.innerHeight; }
    if (!document.hidden && seen && frame % 3 === 0) drawFx(fx, Date.now());
    raf = requestAnimationFrame(loop);
  }
  U.werkDone = function (pid, id) { if (U.cur().id === pid) U._werkDone = { id: id, t: Date.now() }; };
  U.drawWerk = function () {
    const base = U.$('#werkCv'), fx = U.$('#werkFx');
    if (!base || !fx) return;
    drawBase(base, U.cur()); drawFx(fx, Date.now());
    if (!raf && !calm()) raf = requestAnimationFrame(loop);
  };
})();
