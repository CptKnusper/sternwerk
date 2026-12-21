/* Sternwerk – Systemansicht: die Plätze eines Systems als Umlaufbahnen um die Sonne, leicht schräg von oben.
   Planeten ziehen langsam ihre Bahn (innen schneller), Antippen öffnet das Ziel wie in der Liste darunter.
   Wo ein Planet gerade steht, folgt allein aus Spielstand und Uhrzeit, deshalb trifft der Tipp dieselbe Stelle wie das Bild. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, K = D.K, TAU = Math.PI * 2;
  const PAL = { glut: ['#F2A45C', '#8E2F16'], wueste: ['#EBCF98', '#8A6032'], fels: ['#D2CEC8', '#5A5653'], garten: ['#A8DDB5', '#1F5F66'], tundra: ['#DCEAE6', '#3F6466'], eis: ['#F4FBFF', '#4A7A99'] };
  const IVORY = '240,233,216', TILT = 0.37, H = 178;
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = {};
  function spot(sys, pos, now, w) {                     // Ort eines Platzes zur Zeit now
    const key = U.S.seed + ':' + sys + ':' + pos;
    if (base[key] == null) base[key] = E._.mulberry((U.S.seed ^ (sys * 131 + pos * 17)) >>> 0)() * TAU;
    const rx = 34 + (w / 2 - 52) * (pos - 1) / (K.positions - 1), th = base[key] + (calm() ? 0 : now / 1000 * TAU / (60 + pos * 24));
    return { x: w / 2 + Math.cos(th) * rx, y: H / 2 + Math.sin(th) * rx * TILT, rx: rx };
  }
  function draw(cv, now) {
    const S = U.S, w = cv.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'), sys = U.ui.gsys, cx = w / 2, cy = H / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, H);
    const R = E._.mulberry((S.seed ^ (sys * 7919)) >>> 0);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(' + IVORY + ',' + (0.1 + R() * 0.35).toFixed(2) + ')'; g.fillRect(R() * w, R() * H, 1, 1); }
    const rows = E.systemView(S, sys, S.t).filter(t => t.pos <= K.positions), items = rows.map(t => ({ t: t, p: spot(sys, t.pos, now, w) }));
    g.lineWidth = 1;
    for (const it of items) { g.strokeStyle = 'rgba(' + IVORY + ',' + (it.t.kind === 'frei' ? 0.1 : 0.2) + ')'; g.beginPath(); g.ellipse(cx, cy, it.p.rx, it.p.rx * TILT, 0, 0, TAU); g.stroke(); }
    g.setLineDash([3, 6]); g.strokeStyle = 'rgba(' + IVORY + ',.16)'; g.beginPath(); g.ellipse(cx, cy, w / 2 - 6, (w / 2 - 6) * TILT + 4, 0, 0, TAU); g.stroke(); g.setLineDash([]);     // Tiefraum
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 34);
    glow.addColorStop(0, 'rgba(246,227,161,.55)'); glow.addColorStop(1, 'rgba(246,227,161,0)');
    g.fillStyle = glow; g.fillRect(cx - 34, cy - 34, 68, 68);
    g.fillStyle = '#F6E3A1'; g.beginPath(); g.arc(cx, cy, 9, 0, TAU); g.fill();
    g.font = '500 10.5px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const it of items.slice().sort((a, b) => a.p.y - b.p.y)) {
      const t = it.t, x = it.p.x, y = it.p.y;
      if (t.kind === 'frei') { g.fillStyle = 'rgba(' + IVORY + ',.4)'; g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); }
      else {
        const pal = PAL[t.info.type] || PAL.fels, r = t.kind === 'own' ? 7.5 : 6.5, gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r);
        gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[1]);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        const n = t.npc, col = t.kind === 'own' || n.v ? '#F2B13A' : n.k === 'wrack' ? 'rgba(156,180,186,.8)' : n.k === 'pirat' ? '#C9684F' : '#F3765A';
        g.strokeStyle = col; g.lineWidth = 1.8;
        if (n && (n.k === 'wrack' || n.v)) g.setLineDash([2, 3]);
        g.beginPath(); g.arc(x, y, r + 3, 0, TAU); g.stroke(); g.setLineDash([]);
        if (n && n.cap) { g.beginPath(); g.arc(x, y, r + 6.5, 0, TAU); g.stroke(); }
      }
      if (t.debris) { g.fillStyle = 'rgba(' + IVORY + ',.85)'; for (const o of [[10, -7], [13, 2], [8, 8]]) g.fillRect(x + o[0], y + o[1], 1.6, 1.6); }
      g.fillStyle = 'rgba(156,180,186,.9)'; g.fillText(String(t.pos), x, y + (t.kind === 'frei' ? 10 : 17));
    }
    const boss = S.boss && S.boss.sys === sys ? S.boss : null;
    if (boss) {                                           // Bossflotte: kreuzt links oben am Rand des Systems
      const q = bossSpot(w), big = Object.keys(boss.s).sort((a, b) => U.MSIZE[b] - U.MSIZE[a])[0] || 'kreuzer', bob = calm() ? 0 : Math.sin(now / 900) * 1.5;
      for (const o of [[-13, -9, 0.72], [-15, 9, 0.72], [4, 0, 1]]) U.mdraw(g, big, q.x + o[0], q.y + o[1] + bob * o[2], 30 * o[2], 'rgb(243,118,90)', false);
      g.font = '600 11.5px "Barlow Semi Condensed", sans-serif'; g.fillStyle = 'rgb(243,118,90)'; g.textAlign = 'left';
      g.fillText(boss.n, Math.max(4, q.x - 26), q.y + 24);
      g.font = '500 10.5px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center';
    }
    const swarm = S.inv ? S.inv.nodes.find(n => n.sys === sys) : null;
    if (swarm) {                                          // Schwarm der Stillen: rechts oben, violett
      const q = invSpot(w), big = Object.keys(swarm.s).sort((a, b) => U.MSIZE[b] - U.MSIZE[a])[0] || 'kreuzer', bob = calm() ? 0 : Math.sin(now / 1100 + 2) * 1.5;
      for (const o of [[13, -9, 0.72], [15, 9, 0.72], [-4, 0, 1]]) U.mdraw(g, big, q.x + o[0], q.y + o[1] + bob * o[2], 30 * o[2], 'rgb(200,182,246)', true);
      g.font = '600 11.5px "Barlow Semi Condensed", sans-serif'; g.fillStyle = 'rgb(200,182,246)'; g.textAlign = 'right';
      g.fillText(swarm.n, Math.min(w - 4, q.x + 26), q.y + 24);
      g.font = '500 10.5px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center';
    }
    for (const f of S.fleets) {                           // Flotten, die dieses System ansteuern oder verlassen
      if (f.to[0] !== sys || f.to[1] > K.positions) continue;
      const q = spot(sys, f.to[1], now, w), k = E.fleetFrac(f, S.t), ex = f.from && f.from[0] === sys && f.from[1] <= K.positions ? spot(sys, f.from[1], now, w) : { x: q.x < cx ? 0 : w, y: q.y < cy ? 14 : H - 14 };
      g.fillStyle = f.own === 'n' ? '#F3765A' : f.st === 'rueck' ? 'rgb(' + IVORY + ')' : '#F2B13A';
      g.beginPath(); g.arc(ex.x + (q.x - ex.x) * k, ex.y + (q.y - ex.y) * k, 3, 0, TAU); g.fill();
    }
  }
  const bossSpot = w => ({ x: Math.min(58, w * 0.16), y: 22 });
  const invSpot = w => ({ x: w - Math.min(58, w * 0.16), y: 22 });
  let raf = 0, last = 0;
  function loop() {
    raf = 0;
    const cv = U.$('#orbitCv'), now = Date.now();
    if (!cv || !U.S) return;
    if (!document.hidden && now - last >= 60) { last = now; draw(cv, now); }     // die Planeten ziehen langsam, 16 Bilder je Sekunde genügen
    raf = requestAnimationFrame(loop);
  }
  U.drawOrbit = function () {
    const cv = U.$('#orbitCv');
    if (!cv) return;
    draw(cv, Date.now());
    if (!raf && !calm()) raf = requestAnimationFrame(loop);
  };
  /* Tipp: der nächstgelegene Platz (höchstens 30 px entfernt) wird zum Ziel */
  U.orbitTap = function (el, e) {
    if (!e || e.clientX == null) return null;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = Date.now();
    if (U.S.boss && U.S.boss.sys === U.ui.gsys) { const q = bossSpot(r.width); if (Math.abs(x - q.x) < 44 && Math.abs(y - q.y) < 30) return K.bossPos; }
    if (U.S.inv && U.S.inv.nodes.some(n => n.sys === U.ui.gsys)) { const q = invSpot(r.width); if (Math.abs(x - q.x) < 44 && Math.abs(y - q.y) < 30) return K.invPos; }
    let best = 0, bd = 30 * 30;
    for (let pos = 1; pos <= K.positions; pos++) { const q = spot(U.ui.gsys, pos, now, r.width), d = (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y); if (d < bd) { bd = d; best = pos; } }
    return best || null;
  };
  U.ORBIT_H = H;
})();
