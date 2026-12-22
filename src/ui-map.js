/* Sternwerk – Galaxiekarte: der Sternenarm als Spirale vom Rand (System 1) zum Kern (System 60).
   Unten liegt ein Bild mit Sternenstaub, Arm und Systemen, darüber eine zweite Ebene,
   auf der Flotten ihre Bahn ziehen und Gefechte aufblitzen. Antippen wählt das nächste System. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, K = D.K, N = K.systems, TAU = Math.PI * 2;
  const C = { ivory: '240,233,216', amber: '242,177,58', red: '243,118,90', mute: '156,180,186', violet: '200,182,246', green: '134,214,176' };
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  U.mapFlashes = [];                                    // {sys, t, bad}: kurzes Aufblitzen, wenn irgendwo gekämpft wurde

  /* Spirale, gleichmäßig nach Bogenlänge unterteilt, damit die Systeme gleich weit auseinanderliegen */
  const FINE = 900, raw = [], cum = [0], BOX = [9, 9, -9, -9];        // Umriss der Spirale: links, oben, rechts, unten
  (function () {
    const turns = 2.2, r0 = 1, r1 = 0.14, th0 = Math.PI * 0.72;
    for (let i = 0; i <= FINE; i++) {
      const u = i / FINE, r = r0 + (r1 - r0) * u, th = th0 + turns * TAU * u;
      raw.push([Math.cos(th) * r, Math.sin(th) * r]);
      BOX[0] = Math.min(BOX[0], raw[i][0]); BOX[1] = Math.min(BOX[1], raw[i][1]); BOX[2] = Math.max(BOX[2], raw[i][0]); BOX[3] = Math.max(BOX[3], raw[i][1]);
      if (i) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    }
  })();
  function unit(f) {                                    // f = Systemnummer, auch gebrochen (Flotte zwischen zwei Systemen)
    const L = cum[FINE] * Math.max(0, Math.min(1, (f - 1) / (N - 1)));
    let lo = 0, hi = FINE;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= L) lo = mid; else hi = mid; }
    const seg = cum[hi] - cum[lo], k = seg > 0 ? (L - cum[lo]) / seg : 0;
    return [raw[lo][0] + (raw[hi][0] - raw[lo][0]) * k, raw[lo][1] + (raw[hi][1] - raw[lo][1]) * k];
  }
  /* Die Spirale füllt die Fläche bis auf einen Rand für die Beschriftung */
  const proj = (w, h) => {
    const mx = 22, my = 24, sc = Math.min((w - 2 * mx) / (BOX[2] - BOX[0]), (h - 2 * my) / (BOX[3] - BOX[1]));
    const ox = (w - (BOX[2] - BOX[0]) * sc) / 2 - BOX[0] * sc, oy = (h - (BOX[3] - BOX[1]) * sc) / 2 - BOX[1] * sc;
    return f => { const u = unit(f); return [ox + u[0] * sc, oy + u[1] * sc]; };
  };
  function prep(cv) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    return { g: g, w: w, h: h, P: proj(w, h) };
  }
  function trace(g, P, a, b) {                          // Bahn entlang des Arms von System a bis b
    const lo = Math.min(a, b), hi = Math.max(a, b);
    g.beginPath();
    for (let f = lo; f < hi; f += 0.25) { const q = P(f); if (f === lo) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); }
    const e = P(hi); g.lineTo(e[0], e[1]);
  }

  /* Zeichen für Lohnendes neben einem System. Dieselben Formen gibt U.markSvg für die Auswahl unter der Karte und die Erklärung aus,
     damit dort genau das steht, was auf der Karte zu sehen ist. Maße um den Mittelpunkt, etwa 10 Punkt groß. */
  const SHARDS = [[-4.6, -1.4, -1.6, -4.6, 0.7, -1.9, -2.3, 1], [1.9, -4.1, 4.9, -2.3, 3.5, 0.8, 1.1, -0.9], [-1.7, 2.3, 1.6, 1.2, 3.3, 4.3, -0.5, 4.7]];      // drei Bruchstücke
  const CRATE = [-4.2, -3.4, 8.4, 6.8], LID = [-4.2, -1.1, 8.4, 1.1], LATCH = [-0.9, -1.1, 1.8, 2.6];                                                    // Kiste mit Deckel und Schloss
  const GLYPH = ['trm', 'beute', 'welt'];
  function glyph(g, kind, x, y) {
    g.fillStyle = 'rgba(14,34,43,.9)'; g.beginPath(); g.arc(x, y, 7.2, 0, TAU); g.fill();
    if (kind === 'trm') {
      g.fillStyle = 'rgb(' + C.ivory + ')';
      for (const s of SHARDS) { g.beginPath(); g.moveTo(x + s[0], y + s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(x + s[i], y + s[i + 1]); g.closePath(); g.fill(); }
    } else if (kind === 'beute') {
      g.fillStyle = 'rgb(' + C.amber + ')'; g.fillRect(x + CRATE[0], y + CRATE[1], CRATE[2], CRATE[3]);
      g.fillStyle = '#0E222B'; g.fillRect(x + LID[0], y + LID[1], LID[2], LID[3]); g.fillRect(x + LATCH[0], y + LATCH[1], LATCH[2], LATCH[3]);
    } else {
      g.fillStyle = 'rgb(' + C.green + ')'; g.beginPath(); g.arc(x, y, 2.9, 0, TAU); g.fill();
      g.strokeStyle = 'rgb(' + C.green + ')'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, 5.9, 1.9, -0.4, 0, TAU); g.stroke();
    }
  }
  U.markSvg = function (kind) {
    const pts = s => { let o = ''; for (let i = 0; i < s.length; i += 2) o += (i ? ' ' : '') + s[i] + ',' + s[i + 1]; return o; };
    const rect = (r, cls) => '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '"' + (cls ? ' class="' + cls + '"' : '') + '/>';
    return '<svg class="mk mk-' + kind + '" viewBox="-7 -7 14 14" aria-hidden="true">' +
      (kind === 'trm' ? SHARDS.map(s => '<polygon points="' + pts(s) + '"/>').join('')
        : kind === 'beute' ? rect(CRATE) + rect(LID, 'cut') + rect(LATCH, 'cut')
          : '<circle r="2.9"/><ellipse rx="5.9" ry="1.9" transform="rotate(-23)" class="ring"/>') + '</svg>';
  };

  let labels = [], markBoxes = [];                      // Flächen der Gebietsnamen und der Zeichen, damit andere Beschriftung ausweicht
  function drawBase(cv) {
    const S = U.S, c = prep(cv);
    if (!c) return;
    const g = c.g, w = c.w, h = c.h, P = c.P;
    const core = P(N), glow = g.createRadialGradient(core[0], core[1], 0, core[0], core[1], w * 0.24);
    glow.addColorStop(0, 'rgba(' + C.ivory + ',.17)'); glow.addColorStop(1, 'rgba(' + C.ivory + ',0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    const R = E._.mulberry(S.seed ^ 0x51ab7);
    for (let i = 0; i < 760; i++) {                     // Sternenstaub, dichter am Arm
      const q = P(1 + R() * (N - 1)), a = R() * TAU, d = Math.pow(R(), 1.5) * w * 0.075, sz = R() < 0.1 ? 1.5 : 0.9;
      g.fillStyle = 'rgba(' + C.ivory + ',' + (0.06 + R() * 0.26).toFixed(2) + ')';
      g.fillRect(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d * 0.85, sz, sz);
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    trace(g, P, 1, N); g.strokeStyle = 'rgba(43,85,101,.42)'; g.lineWidth = 15; g.stroke();
    for (const id in D.FACTION) {                       // Gebiete der Imperien als rötlicher Abschnitt
      const F = D.FACTION[id];
      if (id === 'feste') continue;
      trace(g, P, F.from - 0.4, F.to + 0.4); g.strokeStyle = 'rgba(' + C.red + ',.2)'; g.lineWidth = 15; g.stroke();
    }
    trace(g, P, 1, N); g.strokeStyle = 'rgba(' + C.mute + ',.32)'; g.lineWidth = 1; g.stroke();

    const kinds = {}, own = {};
    for (const k in S.npc) { const sys = +k.split(':')[0], x = S.npc[k], v = x.cap ? 4 : x.k === 'reich' ? 3 : x.k === 'pirat' ? 2 : 1; kinds[sys] = Math.max(kinds[sys] || 0, v); }
    for (const p of S.planets) own[p.sys] = 1;
    for (let i = 1; i <= N; i++) {
      const q = P(i), v = kinds[i] || 0;
      if (v === 4) { g.fillStyle = 'rgb(' + C.red + ')'; g.beginPath(); g.moveTo(q[0], q[1] - 5.5); g.lineTo(q[0] + 5.5, q[1]); g.lineTo(q[0], q[1] + 5.5); g.lineTo(q[0] - 5.5, q[1]); g.closePath(); g.fill(); }
      else if (v === 3) { g.strokeStyle = 'rgb(' + C.red + ')'; g.lineWidth = 1.7; g.beginPath(); g.arc(q[0], q[1], 3.3, 0, TAU); g.stroke(); }
      else if (v === 2) { g.fillStyle = '#C9684F'; g.beginPath(); g.arc(q[0], q[1], 2.3, 0, TAU); g.fill(); }
      else { g.fillStyle = 'rgba(' + C.ivory + ',.5)'; g.beginPath(); g.arc(q[0], q[1], 1.5, 0, TAU); g.fill(); }
      if (own[i]) {
        g.fillStyle = '#0E222B'; g.beginPath(); g.arc(q[0], q[1], 6.4, 0, TAU); g.fill();
        g.fillStyle = 'rgb(' + C.amber + ')'; g.beginPath(); g.arc(q[0], q[1], 4.6, 0, TAU); g.fill();
      }
    }
    /* Beschriftung: Gebietsnamen über oder unter ihrem Abschnitt, jede zehnte Systemnummer innen am Arm */
    const out = (f, d) => { const q = P(f), dx = q[0] - core[0], dy = q[1] - core[1], l = Math.hypot(dx, dy) || 1; return [q[0] + dx / l * d, q[1] + dy / l * d]; };
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.font = '600 12px "Barlow Semi Condensed", sans-serif';
    labels = [];
    for (const id in D.FACTION) {
      const F = D.FACTION[id], q = P(id === 'feste' ? F.from : (F.from + F.to) / 2), tw = g.measureText(F.name).width;
      let x = q[0], y = q[1] + (id !== 'feste' && q[1] < core[1] ? -17 : 18);
      const dx = q[0] - core[0], dy = q[1] - core[1];
      if (id !== 'feste' && Math.abs(dx) > Math.abs(dy) * 0.6 && Math.hypot(dx, dy) > w * 0.3) {      // seitlich am äußeren Arm: Text läuft vom Arm weg
        const o = out((F.from + F.to) / 2, 19); x = o[0] + (dx > 0 ? tw / 2 : -tw / 2); y = o[1];
      }
      if (id === 'feste' && P(N - 1)[1] > q[1]) y = q[1] - 18;      // der Arm läuft von unten in den Kern: der Name steht darüber
      x = Math.max(tw / 2 + 4, Math.min(w - tw / 2 - 4, x));
      labels.push([x - tw / 2 - 3, y - 8, tw + 6, 16]);
      g.fillStyle = 'rgba(14,34,43,.78)'; g.fillRect(x - tw / 2 - 3, y - 8, tw + 6, 16);
      g.fillStyle = 'rgb(' + C.red + ')'; g.fillText(F.name, x, y);
    }
    labels.push([core[0] - 10, core[1] - 10, 20, 20]);  // auch der Kern selbst bleibt frei von fremder Beschriftung
    g.font = '500 10.5px "Barlow Semi Condensed", sans-serif'; g.fillStyle = 'rgba(' + C.mute + ',.85)';
    const NUMBERED = [1, 10, 20, 30, 40, 50];
    for (const i of NUMBERED) { const q = out(i, -13); g.fillText(String(i), q[0], q[1]); }
    /* Zeichen für Lohnendes: außen am Arm neben dem System, mehrere hintereinander. Stünde eines auf einem Gebietsnamen oder über dem Rand, wandern alle nach innen. */
    const M = U.marks ? U.marks().sys : {};
    markBoxes = [];
    for (const k in M) {
      const sy = +k, kinds = GLYPH.filter(m => M[k][m] && U.markOn(m));
      if (!kinds.length) continue;
      const bad = at => at[0] < 8 || at[0] > w - 8 || at[1] < 8 || at[1] > h - 8 || labels.some(r => at[0] + 7 > r[0] && at[0] - 7 < r[0] + r[2] && at[1] + 7 > r[1] && at[1] - 7 < r[1] + r[3]);
      const spot = (j, side) => out(sy, side * (14 + j * 11.5 + (side < 0 && NUMBERED.indexOf(sy) >= 0 ? 13 : 0)));
      const side = kinds.some((m, j) => bad(spot(j, 1))) ? -1 : 1;
      kinds.forEach((m, j) => { const at = spot(j, side); glyph(g, m, at[0], at[1]); markBoxes.push([at[0] - 6, at[1] - 6, 12, 12]); });
    }
    const s = P(U.ui.gsys);                             // gewähltes System
    g.strokeStyle = 'rgb(' + C.ivory + ')'; g.lineWidth = 1.6; g.beginPath(); g.arc(s[0], s[1], 9.5, 0, TAU); g.stroke();
  }

  const spike = (g, x, y, R, r) => {                    // vierzackiger Stern
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, d = i % 2 ? r : R; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath();
  };
  U.spike = spike;
  const pad = n => (n < 10 ? '0' : '') + n;
  const brief = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 3600 ? Math.floor(s / 60) + ':' + pad(s % 60) : Math.floor(s / 3600) + ':' + pad(Math.floor(s % 3600 / 60)) + ' h'; };
  function drawFx(cv, now) {
    const S = U.S, c = prep(cv);
    if (!c) return;
    const g = c.g, P = c.P, core = P(N), still = calm();
    g.lineCap = 'round';
    const tags = [], hit = {};
    for (const f of S.fleets) if (f.own === 'n' && f.st === 'hin' && f.tpid != null) hit[f.to[0]] = 1;
    for (const k in hit) {                              // eigene Welt, auf die ein Angriff zuläuft: roter Ring, der sich zusammenzieht
      const q = P(+k), u = still ? 0.5 : 1 - (now % 1400) / 1400;
      g.strokeStyle = 'rgba(' + C.red + ',' + (0.35 + 0.6 * (1 - u)).toFixed(2) + ')'; g.lineWidth = 2;
      g.beginPath(); g.arc(q[0], q[1], 9 + u * 9, 0, TAU); g.stroke();
    }
    for (const f of S.fleets) {
      const hostile = f.own === 'n', b = f.to[0], a = f.from ? f.from[0] : Math.min(N, b + 3);
      const col = hostile ? (f.src === 'inv' ? C.violet : C.red) : f.st === 'rueck' ? C.ivory : C.amber;
      const pos = a + (b - a) * E.fleetFrac(f, now), q = P(pos);
      if (a !== b) {                                    // Bahn: die Striche laufen in Flugrichtung
        const dir = (f.st === 'rueck' ? a - b : b - a) > 0 ? -1 : 1;
        trace(g, P, a, b); g.setLineDash([2, 5]); g.lineDashOffset = still ? 0 : dir * ((now / 70) % 7);
        g.strokeStyle = 'rgba(' + col + ',.65)'; g.lineWidth = 1.7; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      }
      if (a === b || f.st === 'halt') {                 // Flug im selben System oder Erkundung: pulsierender Ring
        const k = still ? 0.4 : (now % 1600) / 1600;
        g.strokeStyle = 'rgba(' + col + ',' + (0.8 * (1 - k)).toFixed(2) + ')'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(q[0], q[1], 5 + k * 10, 0, TAU); g.stroke();
      }
      g.shadowColor = 'rgb(' + col + ')'; g.shadowBlur = 9; g.fillStyle = 'rgb(' + col + ')';
      g.beginPath(); g.arc(q[0], q[1], hostile ? 4.2 : 3.6, 0, TAU); g.fill();
      g.shadowBlur = 0;
      tags.push({ q: q, col: col, t: f.st === 'hin' ? f.t1 : f.st === 'halt' ? f.t2 : f.t3 });
    }
    /* Verbände ohne Heimatwelt: Bossflotte als roter, Schwärme der Stillen als violette Zackensterne mit Namen, innen am Arm */
    const foes = (S.boss ? [[S.boss, C.red, S.boss.n]] : []).concat(S.inv ? S.inv.nodes.map(n => [n, C.violet, n.n.replace('Schwarm ', '')]) : []);
    const many = {}, nth = {}, used = [], marks = [];
    for (const fo of foes) many[fo[0].sys] = (many[fo[0].sys] || 0) + 1;
    for (const fo of foes) {                            // erst alle Zeichen, dann alle Namen, damit kein Zeichen einen Namen verdeckt
      const sy = fo[0].sys, fc = fo[1], i = nth[sy] = (nth[sy] || 0) + 1;
      const q = P(Math.max(1, Math.min(N, sy + (i - (many[sy] + 1) / 2) * 0.85)));              // mehrere Verbände im selben System stehen nebeneinander am Arm
      const k = still ? 0.35 : ((now + fo[0].id * 370) % 2200) / 2200;
      g.strokeStyle = 'rgba(' + fc + ',' + (0.75 * (1 - k)).toFixed(2) + ')'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(q[0], q[1], 8 + k * 13, 0, TAU); g.stroke();
      spike(g, q[0], q[1], 11.5, 5); g.fillStyle = '#0E222B'; g.fill();
      spike(g, q[0], q[1], 9, 3.3); g.fillStyle = 'rgb(' + fc + ')'; g.fill();
      g.fillStyle = '#0E222B'; g.beginPath(); g.arc(q[0], q[1], 1.5, 0, TAU); g.fill();
      marks.push({ q: q, fc: fc, n: fo[2] }); used.push([q[0] - 11, q[1] - 11, 22, 22]);
    }
    g.font = '600 11.5px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const mk of marks) {
      const q = mk.q, tw = g.measureText(mk.n).width + 8, hw = tw / 2;
      const cx = Math.max(hw + 2, Math.min(c.w - hw - 2, q[0])), side = q[1] > core[1] ? -24 : 24, beside = (q[0] > core[0] ? -1 : 1) * (hw + 15);
      const free = at => at[0] >= hw + 2 && at[0] <= c.w - hw - 2 && at[1] > 9 && at[1] < c.h - 9 &&
        !labels.concat(markBoxes, used).some(r => at[0] - hw < r[0] + r[2] && at[0] + hw > r[0] && at[1] - 8 < r[1] + r[3] && at[1] + 8 > r[1]);
      // zuerst zur Mitte hin (die Flugzeiten stehen außen), dann gegenüber, dann daneben, dann weiter weg
      const at = [[cx, q[1] + side], [cx, q[1] - side], [q[0] + beside, q[1]], [q[0] - beside, q[1]], [cx, q[1] + side * 1.8], [cx, q[1] - side * 1.8]].find(free) ||
        [cx, Math.max(9, Math.min(c.h - 9, q[1] + side))];
      const x = at[0], y = at[1];
      used.push([x - hw, y - 8, tw, 16]);
      g.fillStyle = 'rgba(14,34,43,.88)'; g.fillRect(x - tw / 2, y - 8, tw, 16);
      g.fillStyle = 'rgb(' + mk.fc + ')'; g.fillText(mk.n, x, y + 0.5);
    }
    /* Restzeit neben jeder Flotte, außen am Arm (bei vielen Flotten nur die nächsten sechs) */
    tags.sort((x, y) => x.t - y.t);
    g.font = '600 11px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const tg of tags.slice(0, 6)) {
      const dx = tg.q[0] - core[0], dy = tg.q[1] - core[1], l = Math.hypot(dx, dy) || 1, txt = brief(tg.t - now), tw = g.measureText(txt).width + 8;
      const x = Math.max(tw / 2 + 2, Math.min(c.w - tw / 2 - 2, tg.q[0] + dx / l * 19)), y = Math.max(9, Math.min(c.h - 9, tg.q[1] + dy / l * 15));
      g.fillStyle = 'rgba(14,34,43,.86)'; g.fillRect(x - tw / 2, y - 7.5, tw, 15);
      g.fillStyle = 'rgb(' + tg.col + ')'; g.fillText(txt, x, y + 0.5);
    }
    U.mapFlashes = U.mapFlashes.filter(x => now - x.t < 1800);
    for (const x of U.mapFlashes) {
      const k = (now - x.t) / 1800, q = P(x.sys);
      g.strokeStyle = 'rgba(' + (x.bad ? C.red : C.ivory) + ',' + (1 - k).toFixed(2) + ')'; g.lineWidth = 2.2;
      g.beginPath(); g.arc(q[0], q[1], 4 + k * 26, 0, TAU); g.stroke();
      g.beginPath(); g.arc(q[0], q[1], 2 + k * 13, 0, TAU); g.stroke();
    }
  }

  /* Bewegung läuft nur, solange die Karte sichtbar ist und es etwas zu sehen gibt */
  let raf = 0, frame = 0;
  const busy = () => U.S && (U.S.fleets.length > 0 || U.mapFlashes.length > 0 || !!U.S.boss || !!(U.S.inv && U.S.inv.nodes.length));
  function loop() {
    raf = 0;
    const fx = U.$('#mapFx');
    if (!fx || !U.S) return;
    if (!document.hidden && ++frame % 2 === 0) drawFx(fx, Date.now());
    if (busy()) raf = requestAnimationFrame(loop);
  }
  U.drawMap = function () {
    const base = U.$('#mapCv'), fx = U.$('#mapFx');
    if (!base || !fx) return;
    drawBase(base); drawFx(fx, Date.now());
    if (!raf && !calm() && busy()) raf = requestAnimationFrame(loop);
  };
  U.mapTick = function () {                             // im Sekundentakt: neu gestartete Flotten aufnehmen
    const fx = U.$('#mapFx');
    if (!fx) return;
    if (calm()) drawFx(fx, Date.now());
    else if (!raf) { drawFx(fx, Date.now()); if (busy()) raf = requestAnimationFrame(loop); }
  };
  U.mapFlash = function (sys, bad) { U.mapFlashes.push({ sys: sys, t: Date.now(), bad: !!bad }); if (U.mapFlashes.length > 8) U.mapFlashes.shift(); };

  /* Antippen: Die Karte ist eine Schaltfläche (siehe ui-views.js), damit der Tipp auf jedem Gerät ankommt.
     Gewählt wird das nächstgelegene System; ein zweiter Tipp auf das gewählte System öffnet seine Planeten. */
  U.mapTap = function (box, e) {
    if (!e || e.clientX == null || (e.clientX === 0 && e.clientY === 0)) { U.ui.gview = 'system'; return; }      // Tastatur: direkt zur Liste
    const r = box.getBoundingClientRect(), P = proj(r.width, r.height), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = 0, bd = 34 * 34;
    for (let i = 1; i <= N; i++) { const q = P(i), d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y); if (d < bd) { bd = d; best = i; } }
    if (!best) return;
    if (best === U.ui.gsys) U.ui.gview = 'system'; else U.ui.gsys = best;
  };
})();
