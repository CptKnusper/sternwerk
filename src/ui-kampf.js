/* Sternwerk – Kampfanimation: spielt einen Kampfbericht Runde für Runde ab.
   Links die Angreifer, rechts die Verteidiger, Geschütze sitzen auf dem Planetenrand.
   Der Ablauf wird einmal aus dem Bericht berechnet (wer schießt wann auf wen, wer fällt wann) und danach
   nur noch als Funktion der Zeit gezeichnet. So übersteht er jedes Neuzeichnen des Berichts. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, TAU = Math.PI * 2;
  const HH = 196, TOP = 40, T_IN = 0.9, T_END = 1.3;
  const SIZE = { sonde: 4, kurier: 7, wespe: 6, falke: 8, berger: 10, frachter: 11, siedler: 12, korvette: 11, kreuzer: 15, belagerer: 16, dread: 21, titan: 30,
    flak: 5, pulslaser: 5, railgun: 7, ionen: 6, plasma: 10, kuppel: 0 };
  const MINE = '240,233,216', FOE = '243,118,90', AMBER = '242,177,58', GO = '134,214,176';
  const PAL = { glut: '#B8431F', wueste: '#B07E45', fels: '#7C7773', garten: '#2F7D7E', tundra: '#5D8587', eis: '#6C9EBD' };
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = k => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
  U.kampf = null;                                       // { id, s: Ablauf, t0: Startzeit oder 0, done }

  function stepsOf(r) {                                 // ältere Berichte kennen nur vorher und nachher
    if (r.steps && r.steps.length) return r.steps;
    const n = Math.max(1, r.rounds || 1), out = [];
    const mix = (b, a, k) => { const o = {}; for (const id in b) o[id] = Math.round(b[id] + ((a[id] || 0) - b[id]) * k); return o; };
    for (let i = 1; i <= n; i++) out.push({ a: mix(r.att.before, r.att.after, i / n), s: mix(r.def.ships.before, r.def.ships.after, i / n), d: mix(r.def.def.before, r.def.def.after, i / n) });
    return out;
  }
  const glyphs0 = (n, cap) => n <= 0 ? 0 : n <= 4 ? Math.min(n, cap) : Math.min(cap, 2 + Math.round(Math.log2(n)));

  /* Ablauf aus dem Bericht: Figuren mit Todeszeitpunkt, Schüsse mit Start, Ziel und Dauer, Stärke je Runde */
  function script(d, seed) {
    const r = d.r, steps = stepsOf(r), N = steps.length, R = E._.mulberry(seed * 2654435761 >>> 0);
    const RD = N > 4 ? 1.2 : N > 2 ? 1.4 : 1.6;
    const groups = [];                                  // { side, id, n0, g0, first }
    const fig = [];                                     // { side, id, gi, k, die, ph }
    const add = (side, before, order, table, cap) => {
      for (const id of order) {
        const n0 = before[id] || 0;
        if (n0 < 1) continue;
        const g0 = id === 'kuppel' ? 1 : glyphs0(n0, cap), first = fig.length;
        groups.push({ side: side, id: id, n0: n0, g0: g0, first: first, w: (table[id].h + table[id].s), a: table[id].a });
        const rank = []; for (let i = 0; i < g0; i++) rank.push(i);
        for (let i = g0 - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = rank[i]; rank[i] = rank[j]; rank[j] = t; }
        for (let i = 0; i < g0; i++) fig.push({ side: side, id: id, gi: groups.length - 1, k: i, rank: rank[i], die: Infinity, ph: R() * TAU });
      }
    };
    const bySize = D.SHIP_ORDER.slice().sort((a, b) => SIZE[b] - SIZE[a]);
    add('a', r.att.before, bySize, D.SHIP, 7); add('s', r.def.ships.before, bySize, D.SHIP, 7); add('d', r.def.def.before, D.DEF_ORDER, D.DEF, 3);
    const shots = [], power = { l: [1], r: [1] }, tot = { l: 0, r: 0 }, units = { l: [0], r: [0] };
    for (const gr of groups) { const sd = gr.side === 'a' ? 'l' : 'r'; tot[sd] += gr.n0 * gr.w; units[sd][0] += gr.n0; }
    const alive = new Array(fig.length).fill(true);
    for (let i = 0; i < N; i++) {
      const ts = T_IN + i * RD, st = steps[i], cur = { l: 0, r: 0 }, cnt = { l: 0, r: 0 }, dying = [];
      const liveL = [], liveR = [];
      fig.forEach((f, j) => { if (alive[j] && f.id !== 'kuppel') (f.side === 'a' ? liveL : liveR).push(j); });
      for (const gr of groups) {
        const n = (gr.side === 'a' ? st.a : gr.side === 's' ? st.s : st.d)[gr.id] || 0;
        cur[gr.side === 'a' ? 'l' : 'r'] += n * gr.w; cnt[gr.side === 'a' ? 'l' : 'r'] += n;
        const keep = n <= 0 ? 0 : Math.max(1, Math.ceil(gr.g0 * n / gr.n0));
        for (let k = 0; k < gr.g0; k++) { const j = gr.first + k; if (alive[j] && fig[j].rank >= keep) { alive[j] = false; fig[j].die = ts + RD * (0.5 + 0.4 * R()); dying.push(j); } }
      }
      power.l.push(tot.l ? cur.l / tot.l : 0); power.r.push(tot.r ? cur.r / tot.r : 0); units.l.push(cnt.l); units.r.push(cnt.r);
      const volley = (from, to, n) => {
        const armed = from.filter(j => groups[fig[j].gi].a > 1);
        if (!armed.length || !to.length) return;
        for (let q = 0; q < n; q++) {
          const a = armed[Math.floor(R() * armed.length)], b = to[Math.floor(R() * to.length)];
          shots.push({ t: ts + 0.05 + R() * RD * 0.6, d: 0.16 + R() * 0.14, a: a, b: b, big: SIZE[fig[a].id] >= 14 || fig[a].id === 'plasma', ox: R() - 0.5, oy: R() - 0.5 });
        }
      };
      volley(liveL, liveR, Math.max(4, Math.min(26, Math.round(liveL.length * 1.8))));
      volley(liveR, liveL, Math.max(4, Math.min(26, Math.round(liveR.length * 1.8))));
      for (const j of dying) {                          // jeder Abschuss bekommt den Treffer, der ihn auslöst
        const foes = (fig[j].side === 'a' ? liveR : liveL).filter(x => groups[fig[x].gi].a > 1);
        if (foes.length) { const a = foes[Math.floor(R() * foes.length)], dur = 0.18 + R() * 0.1; shots.push({ t: fig[j].die - dur, d: dur, a: a, b: j, big: SIZE[fig[a].id] >= 14 || fig[a].id === 'plasma', ox: 0, oy: 0, kill: 1 }); }
      }
    }
    const mine = d.defend ? 'r' : 'l';
    const word = r.winner === 'draw' ? 'Unentschieden' : d.defend ? (r.winner === 'def' ? 'Abgewehrt' : 'Überrannt') : (r.winner === 'att' ? 'Sieg' : 'Niederlage');
    const good = r.winner !== 'draw' && ((r.winner === 'att') === !d.defend);
    return { groups: groups, fig: fig, shots: shots, power: power, units: units, N: N, RD: RD, total: T_IN + N * RD + T_END, mine: mine, win: r.winner === 'att' ? 'a' : r.winner === 'def' ? 'd' : '',
      names: { l: d.defend ? d.name : 'Deine Flotte', r: d.defend ? 'Deine Verteidigung' : d.name }, word: word, tone: r.winner === 'draw' ? MINE : good ? GO : FOE,
      planet: d.exp ? null : (D.POS[d.co[1]] || {}).type || 'fels', seed: seed };
  }

  /* Wo jede Figur steht: Schiffe in Spalten (die Großen hinten), Geschütze auf dem Planetenrand */
  function layout(s, w) {
    const pos = new Array(s.fig.length), fieldH = HH - TOP - 10, midY = TOP + fieldH / 2, planet = !!s.planet;
    const P = { cx: w + 100, cy: TOP + fieldH * 0.5, R: 152 };
    const cols = side => s.groups.map((gr, gi) => ({ gr: gr, gi: gi })).filter(o => o.gr.side === side);
    /* Die Kleinen stehen vorn an der Mitte, die Großen dahinter. Gezeichnet wird so groß, wie der Platz es erlaubt. */
    const guns = []; for (const o of cols('d')) for (let k = 0; k < o.gr.g0; k++) guns.push(o.gr.first + k);
    const right = w - (planet ? (guns.length ? 78 : 60) : guns.length ? 30 : 8), mid = (8 + right) / 2, gap = Math.max(30, (right - 8) * 0.12), room = mid - gap - 8;
    const place = (list, left) => {
      if (!list.length) return;
      list = list.slice().reverse();                                       // vorn beginnen
      const fit = z => list.reduce((a, o) => a + SIZE[o.gr.id] * z + 9, 0);
      let z = 1.9; while (z > 0.7 && fit(z) > room) z -= 0.1;
      const squeeze = Math.min(1, room / fit(z));                            // sehr viele Typen: Spalten rücken zusammen
      let x = left ? mid - gap : mid + gap;
      for (const o of list) {
        const len = SIZE[o.gr.id] * z, cw = (len + 9) * squeeze, cx = left ? x - cw / 2 : x + cw / 2, g0 = o.gr.g0, sp = Math.min(len * 0.8 + 9, fieldH / g0);
        for (let k = 0; k < g0; k++) {
          const off = k - (g0 - 1) / 2;
          pos[o.gr.first + k] = { x: cx - (left ? 1 : -1) * Math.abs(off) * 2.6, y: midY + off * sp, s: len / 2, dir: left ? 1 : -1 };
        }
        x += left ? -cw : cw;
      }
    };
    place(cols('a'), true); place(cols('s'), false);
    guns.forEach((j, i) => {
      const dome = s.fig[j].id === 'kuppel', span = 0.4, th = Math.PI + (guns.length === 1 || dome ? 0 : (i / (guns.length - 1) - 0.5) * 2 * span);
      pos[j] = planet ? { x: P.cx + Math.cos(th) * (P.R + 4), y: P.cy + Math.sin(th) * (P.R + 4), s: SIZE[s.fig[j].id] * 0.7, dir: -1, th: th, dome: dome }
        : { x: w - 14, y: TOP + 14 + i * (fieldH - 28) / Math.max(1, guns.length - 1), s: SIZE[s.fig[j].id] * 0.7, dir: -1, th: Math.PI, dome: dome };
    });
    return { pos: pos, P: P };
  }

  function hull(g, id, s) {                             // Umriss mit der Nase nach rechts, halbe Länge s
    const p = (pts) => { g.beginPath(); g.moveTo(pts[0] * s, pts[1] * s); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] * s, pts[i + 1] * s); g.closePath(); g.fill(); };
    switch (id) {
      case 'sonde': p([1, 0, 0, -0.7, -1, 0, 0, 0.7]); break;
      case 'wespe': p([1, 0, -0.8, -0.75, -0.35, 0, -0.8, 0.75]); break;
      case 'falke': p([1, 0, -0.2, -0.35, -1, -0.9, -0.6, 0, -1, 0.9, -0.2, 0.35]); break;
      case 'korvette': p([1, 0, -0.2, -0.3, -1, -0.52, -0.75, 0, -1, 0.52, -0.2, 0.3]); break;
      case 'kreuzer': p([1, 0, 0.45, -0.3, -0.7, -0.36, -1, -0.2, -1, 0.2, -0.7, 0.36, 0.45, 0.3]); break;
      case 'belagerer': p([0.55, -0.38, -1, -0.38, -1, 0.38, 0.55, 0.38]); g.fillRect(0.5 * s, -0.07 * s, 0.7 * s, 0.14 * s); break;
      case 'dread': p([1, 0, 0.3, -0.4, -0.8, -0.5, -1, -0.25, -1, 0.25, -0.8, 0.5, 0.3, 0.4]); break;
      case 'titan': p([1, 0, 0.6, -0.22, 0.1, -0.3, -0.5, -0.5, -1, -0.42, -1, 0.42, -0.5, 0.5, 0.1, 0.3, 0.6, 0.22]); break;
      default: p([1, 0, 0.5, -0.42, -1, -0.42, -1, 0.42, 0.5, 0.42]);      // Frachter, Kurier, Bergungs- und Siedlerschiff
    }
  }
  function gun(g, id, s) {                              // Geschütz, Rohr zeigt nach rechts (wird gedreht)
    g.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    const len = id === 'railgun' ? 2.6 : id === 'plasma' ? 1.9 : id === 'ionen' ? 1.2 : 2, th = id === 'plasma' ? 0.5 : 0.22;
    g.fillRect(0, -s * th, s * len, s * th * 2);
    if (id === 'flak') g.fillRect(0, s * 0.35, s * len, s * 0.3);
  }

  function draw(cv, k, t) {
    const s = k.s, w = cv.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(HH * dpr); k.lay = null; }
    if (!k.lay || k.layW !== w) { k.lay = layout(s, w); k.layW = w; }
    const g = cv.getContext('2d'), pos = k.lay.pos, P = k.lay.P;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, HH);
    const col = side => (side === 'a') === (s.mine === 'l') ? MINE : FOE;
    const end = T_IN + s.N * s.RD, over = t >= end, round = Math.max(0, Math.min(s.N - 1, Math.floor((t - T_IN) / s.RD)));

    let shake = 0;                                      // große Explosionen lassen das Bild kurz zittern
    for (const f of s.fig) { const dt = t - f.die; if (dt >= 0 && dt < 0.3 && (SIZE[f.id] || 14) >= 10) shake = Math.max(shake, (1 - dt / 0.3) * Math.min(3, (SIZE[f.id] || 14) / 7)); }
    if (shake) g.translate(Math.sin(t * 91) * shake, Math.cos(t * 77) * shake);

    /* Hintergrund: Sterne, Planetenrand */
    const R = E._.mulberry(s.seed ^ 0x9e37);
    for (let i = 0; i < 46; i++) { g.fillStyle = 'rgba(' + MINE + ',' + (0.12 + R() * 0.4).toFixed(2) + ')'; const z = R() < 0.12 ? 1.5 : 0.9; g.fillRect(R() * w, TOP - 6 + R() * (HH - TOP), z, z); }
    if (s.planet) {
      const gr = g.createRadialGradient(P.cx - 60, P.cy - 50, 20, P.cx, P.cy, P.R);
      gr.addColorStop(0, PAL[s.planet] || PAL.fels); gr.addColorStop(1, '#0B1D25');
      g.fillStyle = gr; g.beginPath(); g.arc(P.cx, P.cy, P.R, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(' + MINE + ',.3)'; g.lineWidth = 1; g.beginPath(); g.arc(P.cx, P.cy, P.R, 0, TAU); g.stroke();
    }

    /* Figuren */
    const inK = ease(t / T_IN), adv = over ? ease((t - end) / 1.1) * 16 : 0;
    const at = j => {
      const p = pos[j], f = s.fig[j];
      if (f.side === 'd') return [p.x, p.y];
      const won = s.win && (f.side === 'a') === (s.win === 'a');
      return [p.x - p.dir * (1 - inK) * 170 + (won ? p.dir * adv : 0) + Math.sin(t * 1.3 + f.ph) * 0.9, p.y + Math.cos(t * 1.1 + f.ph) * 1.3];
    };

    s.fig.forEach((f, j) => {
      if (t >= f.die) return;
      const p = pos[j], c = col(f.side), q = at(j);
      if (p.dome) {
        g.strokeStyle = 'rgba(155,216,238,.8)'; g.lineWidth = 1.4; g.beginPath(); g.arc(P.cx, P.cy, P.R + 13, Math.PI - 0.5, Math.PI + 0.5); g.stroke();
        g.fillStyle = 'rgba(155,216,238,.08)'; g.beginPath(); g.arc(P.cx, P.cy, P.R + 13, Math.PI - 0.5, Math.PI + 0.5); g.arc(P.cx, P.cy, P.R, Math.PI + 0.5, Math.PI - 0.5, true); g.fill();
        return;
      }
      g.save(); g.translate(q[0], q[1]); g.fillStyle = 'rgb(' + c + ')';
      if (f.side === 'd') { g.rotate(p.th); gun(g, f.id, p.s); }
      else {
        if (p.dir < 0) g.scale(-1, 1);
        hull(g, f.id, p.s);
        const fl = 2 + p.s * 0.25 + Math.abs(Math.sin(t * 9 + f.ph)) * (1.5 + p.s * 0.12);                              // Triebwerk
        g.fillStyle = 'rgba(' + c + ',.45)'; g.fillRect(-p.s - 1.5 - fl, -Math.max(0.6, p.s * 0.09), fl, Math.max(1.2, p.s * 0.18));
      }
      g.restore();
    });

    /* Schüsse und Einschläge */
    g.lineCap = 'round';
    for (const sh of s.shots) {
      if (t < sh.t || t > sh.t + sh.d + 0.2) continue;
      const a = at(sh.a), b = at(sh.b), bx = b[0] + sh.ox * 6, by = b[1] + sh.oy * 6, c = col(s.fig[sh.a].side), kk = (t - sh.t) / sh.d;
      if (kk <= 1) {
        const k0 = Math.max(0, kk - (sh.big ? 0.6 : 0.3)), x0 = a[0] + (bx - a[0]) * k0, y0 = a[1] + (by - a[1]) * k0, x1 = a[0] + (bx - a[0]) * kk, y1 = a[1] + (by - a[1]) * kk;
        if (sh.big) { g.strokeStyle = 'rgba(' + c + ',.25)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
        g.strokeStyle = 'rgba(' + c + ',' + (sh.big ? 1 : 0.9) + ')'; g.lineWidth = sh.big ? 2.2 : 1.3;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      } else {
        const f = (kk - 1) * sh.d / 0.2;
        g.fillStyle = 'rgba(255,244,214,' + (0.9 * (1 - f)).toFixed(2) + ')'; g.beginPath(); g.arc(bx, by, 1 + f * (sh.big ? 6 : 3.5), 0, TAU); g.fill();
        if (!sh.kill && t < s.fig[sh.b].die) {                             // Schild fängt den Treffer ab
          const an = Math.atan2(a[1] - by, a[0] - bx), rr = (pos[sh.b].s || 4) + 4;
          g.strokeStyle = 'rgba(155,216,238,' + (0.85 * (1 - f)).toFixed(2) + ')'; g.lineWidth = 1.4; g.beginPath(); g.arc(b[0], b[1], rr, an - 0.7, an + 0.7); g.stroke();
        }
      }
    }

    /* Explosionen */
    s.fig.forEach((f, j) => {
      const dt = t - f.die;
      if (dt < 0 || dt > 0.7) return;
      const q = at(j), z = Math.max(5, SIZE[f.id] || 14), e = dt / 0.7, Rr = E._.mulberry(j * 7919 + 11);
      const rad = z * (0.6 + 1.5 * e), fire = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], rad), al = Math.pow(1 - e, 1.5);
      fire.addColorStop(0, 'rgba(255,250,232,' + al.toFixed(2) + ')'); fire.addColorStop(0.45, 'rgba(' + AMBER + ',' + (al * 0.85).toFixed(2) + ')'); fire.addColorStop(1, 'rgba(' + FOE + ',0)');
      g.fillStyle = fire; g.beginPath(); g.arc(q[0], q[1], rad, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(' + AMBER + ',' + (0.8 * (1 - e)).toFixed(2) + ')'; g.lineWidth = 1.4; g.beginPath(); g.arc(q[0], q[1], z * (0.8 + 2.4 * e), 0, TAU); g.stroke();
      for (let i = 0; i < 6; i++) { const an = Rr() * TAU, sp = (0.8 + Rr() * 1.8) * z; g.fillStyle = 'rgba(' + (i % 2 ? AMBER : FOE) + ',' + (1 - e).toFixed(2) + ')'; g.fillRect(q[0] + Math.cos(an) * sp * e * 1.6, q[1] + Math.sin(an) * sp * e * 1.6, 1.6, 1.6); }
    });

    /* Kopf: Namen, Stärkebalken, Runde */
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pw = side => {
      const arr = s.power[side];
      if (t < T_IN) return 1;
      if (over) return arr[s.N];
      const k0 = ((t - T_IN) - round * s.RD) / s.RD;
      return arr[round] + (arr[round + 1] - arr[round]) * ease((k0 - 0.5) / 0.4);
    };
    const bw = w / 2 - 46;
    g.textBaseline = 'alphabetic'; g.font = '600 13.5px "Barlow Semi Condensed", sans-serif';
    const clip = (txt, max) => { if (g.measureText(txt).width <= max) return txt; while (txt.length > 3 && g.measureText(txt + '…').width > max) txt = txt.slice(0, -1); return txt + '…'; };
    for (const side of ['l', 'r']) {
      const c = side === s.mine ? MINE : FOE, x0 = side === 'l' ? 0 : w - bw, v = pw(side);
      g.fillStyle = 'rgb(' + c + ')'; g.textAlign = side === 'l' ? 'left' : 'right';
      g.fillText(clip(s.names[side], bw), side === 'l' ? 0 : w, 13);
      g.fillStyle = 'rgba(' + MINE + ',.14)'; g.fillRect(x0, 20, bw, 4);
      g.fillStyle = 'rgb(' + c + ')'; if (side === 'l') g.fillRect(x0, 20, bw * v, 4); else g.fillRect(x0 + bw * (1 - v), 20, bw * v, 4);
      g.font = '500 12px "Barlow Semi Condensed", sans-serif'; g.fillStyle = 'rgba(' + MINE + ',.7)';
      const un = s.units[side][t < T_IN + (round + 0.72) * s.RD && !over ? round : Math.min(s.N, round + 1)];
      g.fillText(U.num(un) + (un === 1 ? ' Einheit' : ' Einheiten'), side === 'l' ? 0 : w, 37);
      g.font = '600 13.5px "Barlow Semi Condensed", sans-serif';
    }
    g.textAlign = 'center'; g.fillStyle = 'rgba(' + MINE + ',.75)'; g.font = '500 12.5px "Barlow Semi Condensed", sans-serif';
    g.fillText(t < T_IN ? 'Anflug' : over ? (s.N === 1 ? '1 Runde' : s.N + ' Runden') : 'Runde ' + (round + 1) + ' von ' + s.N, w / 2, 25);

    /* Ergebnis */
    if (over) {
      const a = ease((t - end) / 0.45);
      g.fillStyle = 'rgba(14,34,43,' + (0.62 * a).toFixed(2) + ')'; g.fillRect(0, HH / 2 - 14, w, 50);
      g.fillStyle = 'rgba(' + s.tone + ',' + a.toFixed(2) + ')'; g.font = '700 34px "Barlow Condensed", sans-serif';
      g.fillText(s.word, w / 2, HH / 2 + 22 + (1 - a) * 8);
    }
  }

  let raf = 0;
  function loop() {
    raf = 0;
    const k = U.kampf, cv = U.$('#kampfCv');
    if (!k || !cv) return;
    const t = (performance.now() - k.t0) / 1000;
    if (!k.t0 || t >= k.s.total) { k.t0 = 0; k.done = true; draw(cv, k, 1e6); U.renderSheet(); return; }
    draw(cv, k, t);
    raf = requestAnimationFrame(loop);
  }
  /* Für den Bericht: gibt es etwas zu zeigen? Dann die Bühne samt Knopf */
  U.kampfHtml = function (m) {
    const d = m.data;
    if (!d || d.kind !== 'battle' || !d.r || !(d.r.rounds >= 1)) return '';
    const playing = U.kampf && U.kampf.id === m.id && U.kampf.t0;
    return '<div class="kampf"><canvas id="kampfCv" data-id="' + m.id + '" role="img" aria-label="Kampfverlauf: ' + (d.r.rounds === 1 ? 'eine Runde' : d.r.rounds + ' Runden') + '"></canvas>' +
      '<button class="btn ghost sm" data-a="' + (playing ? 'kampfSkip' : 'kampfPlay') + '">' + U.ic(playing ? 'skip' : 'play') + (playing ? 'Überspringen' : 'Kampf abspielen') + '</button></div>';
  };
  /* Beim Öffnen eines Berichts: Ablauf berechnen. Ein ungelesener Bericht läuft von selbst an,
     außer das Gerät wünscht weniger Bewegung. */
  U.kampfOpen = function (m, play) {
    const d = m.data, go = !!play && !calm();
    if (!d || d.kind !== 'battle' || !d.r || !(d.r.rounds >= 1)) { U.kampf = null; return; }
    U.kampf = { id: m.id, s: script(d, m.id), t0: go ? performance.now() : 0, done: !go };
  };
  U.kampfStart = function () { if (U.kampf) { U.kampf.t0 = performance.now(); U.kampf.done = false; } };
  U.kampfSkip = function () { if (U.kampf) { U.kampf.t0 = 0; U.kampf.done = true; } };
  U.afterSheet = function (sh) {
    const cv = U.$('#kampfCv');
    if (!cv || sh.type !== 'msg') { if (!cv) U.kampf = null; return; }
    const m = U.S.msgs.find(x => x.id === sh.id);
    if (!m) return;
    if (!U.kampf || U.kampf.id !== m.id) U.kampfOpen(m, false);
    if (!U.kampf) return;
    if (U.kampf.t0) { draw(cv, U.kampf, (performance.now() - U.kampf.t0) / 1000); if (!raf) raf = requestAnimationFrame(loop); }
    else draw(cv, U.kampf, 1e6);
  };
  U.kampfScript = script;                               // für Tests
  U.kampfFrame = function (t) { const cv = U.$('#kampfCv'); if (cv && U.kampf) draw(cv, U.kampf, t); };
})();
