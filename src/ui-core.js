/* Sternwerk – Oberfläche, Teil 1: Zustand, Helfer, Kopfzeile, Zeichnungen, Takt und Speichern.
   Ansichten stehen in ui-views.js, Blätter und Aktionen in ui-sheets.js. */
(function () {
  'use strict';
  const E = window.SW, D = E.D, K = D.K;
  const U = window.SWUI = { E: E, D: D };
  U.S = null;                                   // Spielstand
  U.ui = { view: 'basis', sub: 'gebaeude', more: null, pid: 0, gsys: K.homeSys, gview: 'karte', werkX: 0, sheet: null, qty: {}, market: { from: 'erz', to: 'sil' }, filter: 'alle', dip: '', ach: '', legend: false, msgAll: false, uopen: null, qtab: 'auf', swOpen: null, fresh: {} };
  /* Spielstand, stündliche Sicherung, ältere Sicherung (etwa ein Tag), deren Zeitstempel, ein Stand, der sich nicht laden ließ, und das Fehlerprotokoll */
  const SAVE_KEY = 'sternwerk:save', BAK_KEY = 'sternwerk:backup', BAK2_KEY = 'sternwerk:backup2', BAK_T = 'sternwerk:backup:t', BROKEN_KEY = 'sternwerk:kaputt', ERR_KEY = 'sternwerk:fehler';

  /* ---------- Helfer ---------- */
  const $ = U.$ = (sel, root) => (root || document).querySelector(sel);
  const esc = U.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => (n < 10 ? '0' : '') + n;
  U.num = function (n) {
    n = Math.floor(n); const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace('.', ',') + ' Mrd';
    if (a >= 1e7) return (n / 1e6).toFixed(1).replace('.', ',') + ' Mio';
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };
  U.short = function (n) {                     // für enge Stellen: 12,4k / 3,2 Mio
    n = Math.floor(n); const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(1).replace('.', ',') + ' Mrd';
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',') + ' Mio';
    if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace('.', ',') + 'k';
    return U.num(n);
  };
  U.dur = function (ms) {
    let s = Math.max(0, Math.ceil(ms / 1000));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60); s %= 60;
    if (m < 60) return m + ':' + pad(s) + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ':' + pad(m % 60) + ' h';
    return Math.floor(h / 24) + ' T ' + (h % 24) + ' h';
  };
  /* Kurzform für die Kopfzeile: 45 s, 12:40, 1,6 h, 13 h, 2,5 T */
  U.durS = function (ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s < 60) return s + ' s';
    if (s < 3600) return Math.floor(s / 60) + ':' + pad(s % 60);
    const h = s / 3600;
    if (h < 9.95) return h.toFixed(1).replace('.', ',') + ' h';
    if (h < 24) return Math.round(h) + ' h';
    const d = h / 24;
    return (d < 9.95 ? d.toFixed(1).replace('.', ',') : String(Math.round(d))) + ' T';
  };
  U.clock = function (ts) {
    const d = new Date(ts), n = new Date();
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return d.toDateString() === n.toDateString() ? hm : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + hm;
  };
  const ic = U.ic = (id, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
  U.cur = () => E.planet(U.S, U.ui.pid) || U.S.planets[0];
  /* Kosten als Reihe kleiner Marken; fehlende Rohstoffe färben sich rot */
  U.cost = function (cost, p, mult) {
    let h = '<span class="cost">';
    D.RES.forEach((r, i) => { const c = cost[i] * (mult || 1); if (c > 0) h += '<span class="c c-' + r + (p && p.res[r] < c ? ' lack' : '') + '">' + ic(r) + U.num(c) + '</span>'; });
    return h + '</span>';
  };
  U.gain = function (r) {                      // Belohnung oder Beute {erz, sil, he3, relikte, ships}
    let h = '<span class="cost">';
    for (const k of ['erz', 'sil', 'he3', 'relikte']) if (r[k] >= 1) h += '<span class="c c-' + k + '">' + ic(k) + U.num(r[k]) + '</span>';
    for (const id in (r.ships || {})) h += '<span class="c">' + ic(id) + r.ships[id] + '× ' + D.SHIP[id].name + '</span>';
    return h + '</span>';
  };
  U.unitList = function (units, table) {      // "12× Wespe, 3× Kurier"
    const order = table === D.DEF ? D.DEF_ORDER : D.SHIP_ORDER, parts = [];
    for (const id of order) if (units[id] >= 1) parts.push(U.num(units[id]) + '× ' + table[id].name);
    return parts.join(', ');
  };
  /* Wie lange die Förderung noch braucht, bis die Kosten gedeckt sind */
  U.eta = function (p, cost) {
    const r = E.rates(U.S, p, U.S.t); let ms = 0;
    for (let i = 0; i < 3; i++) {
      const k = D.RES[i], lack = cost[i] - p.res[k];
      if (lack <= 0) continue;
      if (cost[i] > r.cap[k]) return { cap: k };
      if (r.prod[k] <= 0) return { never: true };
      ms = Math.max(ms, lack / r.prod[k] * 3600e3);
    }
    return { ms: ms };
  };
  U.etaText = function (p, cost) {
    const e = U.eta(p, cost);
    if (e.cap) return D.RES_NAME[e.cap] + '-Lager zu klein';
    if (e.never) return 'Förderung reicht nicht';
    return e.ms > 0 ? 'reicht in ' + U.dur(e.ms) : '';
  };
  U.etaShort = function (p, cost) {             // dasselbe in zwei kurzen Zeilen, für den Platz rechts in einer Werftzeile
    const e = U.eta(p, cost);
    if (e.cap) return 'Lager\nzu klein';
    if (e.never) return 'Förderung\nfehlt';
    return e.ms > 0 ? 'reicht in\n' + U.dur(e.ms) : '';
  };

  /* ---------- Speichern ---------- */
  const store = {
    get: k => { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: k => { try { window.localStorage.removeItem(k); } catch (e) { /* kein Speicher verfügbar */ } }
  };
  U.store = store;
  /* ---------- Fehler: merken, einmal melden, unter Einstellungen zum Kopieren anbieten ----------
     Am iPhone gibt es keine Konsole. Ohne dieses Protokoll bliebe ein Fehler unsichtbar: Das Spiel stünde einfach still. */
  U.errors = (function () { try { const a = JSON.parse(store.get(ERR_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').slice(-12) : []; } catch (e) { return []; } })();
  let errSaved = 0;
  U.fail = function (e, where, quiet) {              // quiet: nur aufzeichnen, weil ohnehin ein Blatt erklärt, was los ist
    const text = String(e && e.message ? e.message : e).slice(0, 200), now = Date.now(), last = U.errors[U.errors.length - 1];
    if (last && last.text === text && last.where === (where || '')) { last.n = (last.n || 1) + 1; last.t = now; if (now - errSaved < 2000) return; }
    else {
      const at = e && e.stack ? String(e.stack).split('\n').slice(1, 4).map(x => x.trim().replace(/^at /, '').replace(/\(?[a-z-]+:\/\/[^\s)]*\/([^\s/)]*)\)?/, '$1')).join(' < ').slice(0, 300) : '';
      U.errors.push({ t: now, v: D.VERSION, where: where || '', text: text, at: at, n: 1 });
      if (U.errors.length > 12) U.errors.shift();
      try { if (!quiet && $('#toasts') && U.toast) U.toast('Da ist etwas schiefgegangen. Einzelheiten unter Mehr, Einstellungen.', true); } catch (x) { /* die Meldung ist Kür */ }
    }
    errSaved = now; store.set(ERR_KEY, JSON.stringify(U.errors));
  };
  window.addEventListener('error', ev => U.fail(ev.error || ev.message, 'Seite'));
  window.addEventListener('unhandledrejection', ev => U.fail(ev.reason, 'Seite'));
  U.brokenSave = () => store.get(BROKEN_KEY);
  /* Bericht zum Kopieren: Fehler und, falls vorhanden, der Spielstand, der sich nicht laden ließ */
  U.diagText = function () {
    const S = U.S, when = t => { const d = new Date(t); return d.getDate() + '.' + (d.getMonth() + 1) + '. ' + U.clock(t); };
    let out = 'Sternwerk ' + D.VERSION + ', ' + when(Date.now()) + '\n' + (navigator.userAgent || '') + '\n';
    if (S) out += 'Spielstand: ' + S.planets.length + ' Planeten, Auftrag ' + (S.mission + 1) + ', ' + E.points(S) + ' Punkte\n';
    out += U.errors.length ? '\nFehler:\n' + U.errors.map(x => '[' + when(x.t) + ', ' + (x.v || '?') + (x.where ? ', ' + x.where : '') + (x.n > 1 ? ', ' + x.n + '-mal' : '') + '] ' + x.text + (x.at ? '\n    ' + x.at : '')).join('\n') + '\n' : '\nKeine Fehler aufgezeichnet.\n';
    const b = U.brokenSave();
    if (b) { let enc = ''; try { enc = btoa(unescape(encodeURIComponent(b))); } catch (e) { enc = '(nicht lesbar)'; } out += '\nSpielstand, der sich nicht laden ließ:\n' + enc + '\n'; }
    return out;
  };
  U.diagClear = function () { U.errors = []; store.del(ERR_KEY); store.del(BROKEN_KEY); };

  U.save = function () {
    if (!U.S) return;
    const json = E.serialize(U.S), now = Date.now();
    U.saveOk = store.set(SAVE_KEY, json);
    /* Zwei Sicherungen gegen einen Stand, der sich nicht mehr laden lässt: eine höchstens eine Stunde alt, eine etwa einen Tag.
       Die Zeitstempel liegen im Speicher und nicht im Arbeitsspeicher, sonst würde jeder App-Start die Sicherung mit dem neuesten Stand überschreiben. */
    const st = (store.get(BAK_T) || '').split(',').map(Number), t1 = st[0] || 0, t2 = st[1] || 0;
    if (now - t1 > 3600e3 || now < t1) {
      const old = store.get(BAK_KEY); let n2 = t2;
      if (old && (now - t2 > 24 * 3600e3 || now < t2)) { store.set(BAK2_KEY, old); n2 = now; }
      store.set(BAK_KEY, json); store.set(BAK_T, now + ',' + n2);
    }
  };
  /* Lädt den ersten Stand, der sich lesen UND bis jetzt nachrechnen lässt: Spielstand, heißer Stand der Vorschau, die beiden Sicherungen.
     Vom selben Spiel gewinnt der jüngste. Scheitert der eigentliche Spielstand, bleibt er liegen (BROKEN_KEY), damit nichts verloren geht,
     und U.rescue hält fest, was stattdessen geladen wurde. */
  function loadGame(hot) {
    const main = store.get(SAVE_KEY), peek = j => { try { const o = JSON.parse(j); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
    const cand = [['save', main], ['hot', hot && hot.save], ['bak', store.get(BAK_KEY)], ['bak2', store.get(BAK2_KEY)]].filter(c => c[1]).map(c => { const o = peek(c[1]); return { src: c[0], j: c[1], t: typeof o.t === 'number' ? o.t : -1, seed: o.seed }; });
    if (!cand.length) return null;
    const lead = cand[0].seed, order = cand.filter(c => c.seed === lead).sort((a, b) => b.t - a.t).concat(cand.filter(c => c.seed !== lead));
    let err = null;
    for (const c of order) {
      try {
        U.S = E.deserialize(c.j); U.ui.sheet = null;
        U.ui.pid = U.S.planets[0].id; U.ui.gsys = U.S.planets[0].sys;
        const fixed = U.S._fixed || 0;
        U.catchUp();
        if (err || fixed) {
          if (main && (err ? c.src !== 'save' : c.src === 'save')) store.set(BROKEN_KEY, main);             // das Original aufheben, bevor der nächste Speichervorgang es überschreibt
          if (err) { U.rescue = { how: c.src === 'hot' ? 'bak' : c.src, t: c.t, err: String(err.message || err).slice(0, 160) }; U.fail(err, 'Laden', true); }
          else U.rescue = { how: 'fixed', n: fixed };
        }
        return c.src;
      } catch (e) { if (!err) err = e; U.S = null; U.ui.sheet = null; }
    }
    if (main) store.set(BROKEN_KEY, main);
    U.rescue = { how: 'neu', err: String((err && err.message) || err).slice(0, 160) }; U.fail(err, 'Laden', true);
    return null;
  }
  U.exportSave = () => btoa(unescape(encodeURIComponent(E.serialize(U.S))));
  U.importSave = function (text) {
    const s = E.deserialize(decodeURIComponent(escape(atob(text.replace(/\s+/g, '')))));
    E.advance(s, Date.now()); s._log = [];             // erst prüfen, ob der Stand läuft. Erst dann ersetzt er das laufende Spiel
    U.S = s; U.ui.pid = s.planets[0].id; U.ui.gsys = s.planets[0].sys;
    U.save();
    return s._fixed || 0;
  };
  U.newGame = function () {
    U.S = E.newGame(Date.now());
    U.S._log = [];
    U.ui.pid = U.S.planets[0].id; U.ui.gsys = K.homeSys; U.ui.view = 'basis'; U.ui.more = null;
    U.save();
  };

  /* ---------- Meldungen ---------- */
  /* msgId: Meldung führt mit „Ansehen“ zu dieser Nachricht. act: { a: Aktion, label: Beschriftung }, etwa „Rückgängig“; so eine Meldung bleibt länger stehen. */
  U.toast = function (text, bad, msgId, act) {
    const box = $('#toasts'), tap = !!(msgId || act);
    while (box.children.length >= 2) box.removeChild(box.firstChild);
    const el = document.createElement(tap ? 'button' : 'div');
    el.className = 'toast' + (bad ? ' bad' : '') + (tap ? ' tap' : '') + (act ? ' long' : ''); el.textContent = text; el.setAttribute('role', 'status');
    if (act) { el.dataset.a = act.a; el.insertAdjacentHTML('beforeend', '<span>' + esc(act.label) + '</span>'); }
    else if (msgId) { el.dataset.a = 'msg'; el.dataset.id = msgId; el.insertAdjacentHTML('beforeend', '<span>Ansehen</span>'); }
    box.appendChild(el);
    U.placeToasts();
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, act ? act.ms || 6000 : msgId ? 4900 : 3000);
    return el;
  };
  /* Meldungen stehen unten: über der Tableiste, bei offenem Blatt über dessen Fußzeile.
     So verdecken sie weder den Planetenwechsel noch die Schaltflächen, um die es gerade geht. Einfache Meldungen lassen Tipps durch. */
  U.placeToasts = function () {
    const box = $('#toasts');
    if (!box || !box.children.length) return;
    const sheet = $('.sheet'), anchor = sheet ? $('.sheet-foot', sheet) : $('#tabs');
    box.style.bottom = anchor ? Math.round($('#app').getBoundingClientRect().bottom - anchor.getBoundingClientRect().top + 8) + 'px' : '';
  };
  function flushLog(quiet) {
    const log = U.S._log || [];
    U.S._log = [];
    if (quiet) return log;
    for (const l of log) {
      if (l.co && l.type === 'kampf' && U.mapFlash) U.mapFlash(l.co[0], /Niederlage|Geplündert/.test(l.text));
      if (l.bld && U.werkDone) U.werkDone(l.pid, l.bld);
    }
    const kindOf = l => { const m = l.id ? U.S.msgs.find(x => x.id === l.id) : null; return m && m.data ? m.data.kind : ''; };
    const sighted = l => l.type === 'ereignis' && kindOf(l) === 'boss', rank = l => kindOf(l) === 'rank';      // Bossflotte gesichtet, Beförderung: Die Meldung führt zur Nachricht
    for (const l of log.slice(-2)) U.toast(l.text, l.type === 'alarm', (l.type === 'kampf' || sighted(l) || rank(l)) && !U.ui.sheet ? l.id : 0);
    const has = t => log.some(l => l.type === t);         // ein Ton je Takt, das Wichtigste zuerst
    if (log.length && U.sfx) U.sfx(has('alarm') ? 'alarm' : has('kampf') ? 'report' : log.some(rank) ? 'rank' : log.some(sighted) ? 'sonar' : has('erfolg') ? 'coin' : has('forschung') ? 'tech' : has('bau') ? 'done' : '');
    return log;
  }

  /* ---------- Kopfzeile ---------- */
  const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  U.hostile = () => U.S.fleets.filter(f => f.own === 'n').sort((a, b) => a.t1 - b.t1);
  U.renderHeader = function () {
    const S = U.S, p = U.cur(), r = E.rates(S, p, S.t);
    setText($('#plName'), p.name);
    const disc = $('#plDisc'), cls = 'pd sm t-' + D.POS[p.pos].type;
    if (disc.className !== cls) disc.className = cls;
    const tight = window.innerWidth < 350;         // sehr schmale Geräte: Millionen gekürzt, sonst passen fünf Anzeigen nicht nebeneinander
    for (const k of D.RES) {
      const g = $('#g-' + k), full = p.res[k] >= r.cap[k], pr = r.prod[k], rt = $('.rt', g);
      setText($('.v', g), tight && p.res[k] >= 1e6 ? U.short(p.res[k]) : U.num(p.res[k]));
      $('.bar b', g).style.width = Math.min(100, p.res[k] / r.cap[k] * 100).toFixed(1) + '%';
      g.classList.toggle('full', full);
      /* Förderung je Stunde; ist das Lager voll, steht sie still */
      setText(rt, full && pr >= 0 ? 'Lager voll' : (pr >= 0 ? '+' : '−') + U.short(Math.abs(pr)) + '/h');
      rt.classList.toggle('bad', full || pr < 0);
    }
    const ge = $('#g-en'), bal = Math.round(r.enProd - r.enUse), ert = $('.rt', ge);
    setText($('.v', ge), (bal >= 0 ? '+' : '−') + U.num(Math.abs(bal)));
    $('.bar b', ge).style.width = (r.enUse > 0 ? Math.min(100, r.enProd / r.enUse * 100) : 100).toFixed(1) + '%';
    ge.classList.toggle('neg', bal < 0);
    setText(ert, r.factor < 1 ? 'nur ' + Math.round(r.factor * 100) + ' %' : 'Energie');      // zu wenig Strom: so viel leisten die Minen noch
    const enLabel = 'Energie ' + (bal >= 0 ? 'plus ' : 'minus ') + U.num(Math.abs(bal)) + (r.factor < 1 ? ', die Minen laufen nur mit ' + Math.round(r.factor * 100) + ' Prozent' : '');
    if (ge.getAttribute('aria-label') !== enLabel) ge.setAttribute('aria-label', enLabel);
    ert.classList.toggle('bad', r.factor < 1);
    U.renderJobs();
    setText($('#relN'), S.relikte >= 1000 ? (S.relikte / 1000).toFixed(1).replace('.', ',') + 'k' : U.num(S.relikte));      // ab tausend gekürzt, sonst drückt die Zahl die Rohstoffe zusammen
    const un = E.unread(S), dot = $('#funkN');
    dot.hidden = un === 0; setText(dot, un > 99 ? '99+' : String(un));
    const hos = U.hostile()[0], bar = $('#alarmBar');
    bar.hidden = !hos;
    if (hos) { const tp = E.planet(S, hos.tpid); setText($('#alarmTxt'), 'Angriff auf ' + (tp ? tp.name : '?') + ' in ' + U.dur(hos.t1 - S.t)); }
  };
  /* Drei kleine Anzeigen neben dem Planetennamen: Bau und Werft des gewählten Planeten, dazu die Forschung.
     Immer sichtbar, auf jedem Reiter. Restzeit und Balken laufen über data-cds und data-pb mit (patchLive). */
  U.renderJobs = function () {
    const S = U.S, p = U.cur(), slots = [];
    /* Für Vorleser steht dabei, was läuft; sichtbar sind Symbol, Restzeit und Balken */
    const slot = (icon, label, sub, what, start, end, more) => '<button class="job' + (end ? '' : ' idle') + '" data-a="jump" data-v="ausbau" data-s="' + sub + '">' + ic(icon) +
      '<span class="vh">' + label + ': ' + (end ? esc(what) + (more > 0 ? ', ' + more + ' weitere in der Schleife' : '') + ', fertig in ' : '') + '</span>' +
      (end ? '<span class="jt" data-cds="' + end + '"></span>' : '<span class="jt">frei</span>') +
      '<i class="pb" aria-hidden="true">' + (end ? '<b data-pb="' + end + '" data-s="' + start + '"></b>' : '') + '</i></button>';
    const b = p.bq[0];
    slots.push(slot('t_ausbau', 'Bau', 'gebaeude', b ? D.BLD[b.id].name + ' Stufe ' + b.lvl : '', b ? b.start : 0, b ? b.end : 0, p.bq.length - 1));
    const t = S.rq[0];
    if (t || S.planets.some(x => x.bld.labor > 0)) slots.push(slot('labor', 'Labor', 'forschung', t ? D.TECH[t.id].name + ' Stufe ' + t.lvl : '', t ? t.start : 0, t ? t.end : 0, S.rq.length - 1));
    const u = p.sq[0];                                // die ganze Serie: vom ersten bis zum letzten Stück
    if (u || p.bld.werft > 0) slots.push(slot('werft', 'Werft', u && u.k === 'd' ? 'abwehr' : 'werft', u ? U.num(u.n) + '× ' + E.unitDef(u.k, u.id).name : '',
      u ? u.next - (u.done + 1) * u.unit : 0, u ? u.next + (u.n - u.done - 1) * u.unit : 0, p.sq.length - 1));
    const html = slots.join('');
    if (html !== U._jobs) { U._jobs = html; $('#jobs').innerHTML = html; }
  };
  U.renderTabs = function () {
    const S = U.S, ui = U.ui, m = E.missionState(S);
    if (S.boss && ui.view === 'galaxie') ui.bossSeen = S.boss.id;                  // neue Bossflotte: Punkt an der Galaxie, bis man hingesehen hat
    const wait = E.claimable(S) - (m && m.done ? 1 : 0);                           // Kontrakte, Tagesaufträge und Wegweiser, die abgeholt werden wollen (der Hauptauftrag zählt zur Basis)
    const pips = { basis: (m && m.done) || S.story || (!m && wait > 0 && E.contracts(S).some(x => x.done)) ? 'ok' : '', flotte: U.hostile().length ? 'bad' : '', galaxie: S.boss && ui.bossSeen !== S.boss.id ? 'ok' : '',
      mehr: (S.trader || wait > 0 || E.achOpen(S)) ? 'ok' : '' };
    const html = [['basis', 'Basis'], ['ausbau', 'Ausbau'], ['flotte', 'Flotte'], ['galaxie', 'Galaxie'], ['mehr', 'Mehr']].map(t =>
      '<button data-a="tab" data-v="' + t[0] + '"' + (ui.view === t[0] ? ' aria-current="page"' : '') + '>' + ic('t_' + t[0]) + t[1] +
      (pips[t[0]] ? '<i class="pip' + (pips[t[0]] === 'bad' ? ' bad' : '') + '"></i>' : '') + '</button>').join('');
    if (html !== U._tabs) { U._tabs = html; $('#tabs').innerHTML = html; }
  };

  /* ---------- Zeichnen: Ansicht, Blatt, laufende Werte ---------- */
  const typing = root => { const a = document.activeElement; return a && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  U.renderMain = function (force) {
    const ui = U.ui, key = [ui.view, ui.sub, ui.more, ui.gview, ui.dip, ui.ach, ui.filter, ui.qtab].join('/');      // gleiche Seite: Scrollstand bleibt, sonst von oben
    if (U._view !== key && ui.uopen) { ui.qty[ui.uopen] = ''; ui.uopen = null; }                           // andere Seite: die offene Werftzeile klappt zu
    if (U._view !== key) { ui.swOpen = null; if (ui.view !== 'mehr' || ui.more !== 'nachrichten') ui.fresh = {}; }      // und eine aufgewischte Nachricht auch; die Punkte für „neu“ gelten für einen Besuch der Liste, über ihre Filter hinweg
    const main = $('#main'), html = U.views[U.ui.view]();
    if (html === U._main && !force) return;
    if (!force && (typing(main) || U.dragging)) return;      // nicht unter den Fingern neu zeichnen
    const top = U._view === key ? main.scrollTop : 0;
    U._main = html; U._view = key;
    main.innerHTML = html;
    U.patchLive();                                   // laufende Werte gleich eintragen, noch bevor der Browser die Seite zum ersten Mal vermisst
    U.fitEnergy();
    main.scrollTop = top;
    U.drawCanvases();
    const werk = $('#werk'); if (werk) werk.scrollLeft = U.ui.werkX;
    const tree = $('#tree'); if (tree) tree.scrollLeft = U.ui.treeX || 0;
  };
  /* Energiezahl in den Gebäudelisten (upRow in ui-views.js): Sie steht klein rechts neben Name und Stufe. Passt sie dort nicht mehr in die Zeile,
     würde sie umbrechen und die Zeile um eine Textzeile höher machen. Dann rückt sie ans Ende der Kosten (Klasse enlow), wo meist ohnehin Platz ist.
     Ob sie passt, zeigt erst die vermessene Zeile, darum nach dem Zeichnen und nach einer Größenänderung; erst alles lesen, dann alles setzen. */
  U.fitEnergy = function () {
    const tags = document.querySelectorAll('.ttl > .enr');
    if (!tags.length) return;
    for (const x of tags) x.parentNode.parentNode.classList.remove('enlow');
    const low = [];
    for (const x of tags) if (x.getBoundingClientRect().top - x.parentNode.getBoundingClientRect().top > 8) low.push(x.parentNode.parentNode);
    for (const g of low) g.classList.add('enlow');
  };
  U.drawCanvases = function () {
    const cv = $('#heroCv'); if (cv) U.drawHero(cv, U.cur());
    const arm = $('#armCv'); if (arm) U.drawArm(arm);
    if (U.drawOrbit) U.drawOrbit();
    if (U.drawMap) U.drawMap();
    if (U.drawWerk) U.drawWerk();
  };
  U.renderSheet = function (force) {
    const root = $('#sheet-root'), sh = U.ui.sheet;
    if (!sh) { if (U._sheet !== '') { U._sheet = ''; root.innerHTML = ''; } return; }
    const o = U.sheets[sh.type](sh);
    if (!o) { U.ui.sheet = null; U._sheet = ''; root.innerHTML = ''; return; }
    const html = '<div class="sheet-back" data-a="closeBack"><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
      '<div class="sheet-head"><h2>' + o.title + '</h2><button class="icon-btn" data-a="close" aria-label="Schließen">' + ic('close') + '</button></div>' +
      '<div class="sheet-body">' + o.body + '</div>' + (o.foot ? '<div class="sheet-foot">' + o.foot + '</div>' : '') + '</div></div>';
    if (html === U._sheet && !force) return;
    if (!force && U._sheet && typing(root)) return;
    const body = $('.sheet-body', root), same = !!body && U._sheetType === sh.type, top = same ? body.scrollTop : 0;
    U._sheet = html; U._sheetType = sh.type; root.innerHTML = html;
    U.patchLive();
    U.fitEnergy();
    if (same) $('.sheet', root).style.animation = 'none';      // hochfahren soll das Blatt nur beim Öffnen, nicht bei jedem Neuzeichnen
    const nb = $('.sheet-body', root); if (nb) nb.scrollTop = top;
    if (U.afterSheet) U.afterSheet(sh);
  };
  U.patchLive = function () {
    const now = U.S.t, p = U.cur();
    document.querySelectorAll('[data-cd]').forEach(el => setText(el, U.dur(+el.dataset.cd - now)));
    document.querySelectorAll('[data-cds]').forEach(el => setText(el, U.durS(+el.dataset.cds - now)));
    document.querySelectorAll('[data-pb]').forEach(el => {
      const a = +el.dataset.s, b = +el.dataset.pb;
      el.style.width = (b > a ? Math.max(0, Math.min(100, (now - a) / (b - a) * 100)) : 100).toFixed(1) + '%';
    });
    document.querySelectorAll('[data-eta]').forEach(el => setText(el, U.etaText(el.dataset.pid ? E.planet(U.S, +el.dataset.pid) || p : p, el.dataset.eta.split(',').map(Number))));      // data-pid: ein anderer als der gewählte Planet
    document.querySelectorAll('[data-etas]').forEach(el => setText(el, U.etaShort(p, el.dataset.etas.split(',').map(Number))));
    document.querySelectorAll('[data-trk]').forEach(el => {
      const f = U.S.fleets.find(x => x.id === +el.dataset.trk);
      if (f) el.style.setProperty('--k', (E.fleetFrac(f, now) * 100).toFixed(2) + '%');
    });
    document.querySelectorAll('[data-mq]').forEach(el => setText(el, U.short(E.marketInfo(U.S, el.dataset.mq, now).max)));          // Börse: was sie von diesem Rohstoff noch abnimmt
    document.querySelectorAll('[data-mqb]').forEach(el => { const mi = E.marketInfo(U.S, 'erz', now); el.style.width = (mi.left / mi.cap * 100).toFixed(1) + '%'; });
    document.querySelectorAll('[data-rs]').forEach(el => {            // Lagerstand eines Planeten: Planet, Rohstoff, Schreibweise (n = ausgeschrieben, s = kurz)
      const a = el.dataset.rs.split(':'), q = E.planet(U.S, +a[0]);
      if (q) setText(el, a[2] === 'n' ? U.num(q.res[a[1]]) : U.short(q.res[a[1]]));
    });
    const evc = {}, clc = {};
    document.querySelectorAll('[data-ev]').forEach(el => {            // Ausweichen: Planet, Auswahl, Feld (total = Fracht an Bord, left = was im Lager bleibt)
      const a = el.dataset.ev.split(':'), q = E.planet(U.S, +a[0]);
      if (!q) return;
      const o = evc[a[0] + a[1]] || (evc[a[0] + a[1]] = E.evadePlan(U.S, q, a[1]));
      setText(el, U.short(a[2] === 'total' ? o.total : o.left.erz + o.left.sil + o.left.he3));
    });
    document.querySelectorAll('[data-cl]').forEach(el => {            // Einsammeln: Zielplanet, dann der Planet der Zeile oder „sum“ für alles zusammen
      const a = el.dataset.cl.split(':'), q = E.planet(U.S, +a[0]);
      if (!q) return;
      const plan = clc[a[0]] || (clc[a[0]] = E.collectPlan(U.S, q)), row = a[1] === 'sum' ? plan : plan.rows.find(r => r.p.id === +a[1]);
      if (row) setText(el, U.short(row.total));
    });
    const full = document.querySelectorAll('[data-full]');
    if (full.length) {
      const r = E.rates(U.S, p, now);
      full.forEach(el => { const k = el.dataset.full; setText(el, p.res[k] >= r.cap[k] ? 'voll' : r.prod[k] > 0 ? U.dur((r.cap[k] - p.res[k]) / r.prod[k] * 3600e3) : 'nie'); });
    }
  };
  /* Gesehen ist gelesen. Vor dem Zeichnen wird vermerkt, was der Spieler jetzt vor sich hat: die Nachrichtenliste (alles, was ihr Filter
     zeigt, auch die älteren hinter „ältere zeigen“) und die Zeilen im Blatt „Während du weg warst“. Jede Zeile sagt, worum es geht, also muss
     niemand eine Nachricht öffnen, nur damit sie als gelesen gilt. Das geschieht hier und nicht in den Ansichten, damit die Zahl am
     Briefumschlag schon im selben Bild stimmt. ui.fresh merkt sich, was in der Liste eben erst gesehen wurde: Diese Zeilen behalten ihren
     Punkt, solange die Liste offen ist. */
  U.markSeen = function () {
    const ui = U.ui, S = U.S, sh = ui.sheet;
    if (ui.view === 'mehr' && ui.more === 'nachrichten') {
      const f = ui.filter, fresh = ui.fresh || (ui.fresh = {});
      for (const m of S.msgs) if (!m.read && !m.seen && (f === 'alle' || U.msgCat(m) === f)) { m.seen = true; fresh[m.id] = 1; S._dirty = true; }
    }
    if (sh && sh.type === 'away' && Array.isArray(sh.news) && sh.news.length) {
      for (const m of S.msgs) if (!m.seen && sh.news.indexOf(m.id) >= 0) { m.seen = true; S._dirty = true; }
    }
  };
  U.renderAll = function (force) {
    U.planCheck(); U.markSeen();
    U.renderHeader(); U.renderTabs(); U.renderMain(force); U.renderSheet(force); U.patchLive(); U.placeToasts();
  };
  /* Bauplan: einmal melden, sobald nichts mehr fehlt */
  U.planCheck = function () {
    const pl = U.S.plan;
    if (!pl || pl.told) return;
    const pi = E.planInfo(U.S, U.cur());
    if (pi && pi.done) { pl.told = true; U.toast('Bauplan erfüllt: ' + pi.name + ' ist jetzt möglich'); if (U.sfx) U.sfx('done'); }
  };
  U.open = function (type, o) { U.ui.sheet = Object.assign({ type: type }, o || {}); U.renderSheet(true); U.patchLive(); U.placeToasts(); };
  U.close = function () { U.ui.sheet = null; U.renderSheet(true); U.placeToasts(); };

  /* ---------- Planetenbild auf der Basis-Seite ---------- */
  const PAL = {
    glut: ['#F2A45C', '#B8431F', '#4A130B'], wueste: ['#EBCF98', '#B07E45', '#4E3219'], fels: ['#D2CEC8', '#7C7773', '#33302F'],
    garten: ['#A8DDB5', '#2F7D7E', '#123A47'], tundra: ['#DCEAE6', '#5D8587', '#22424A'], eis: ['#F4FBFF', '#6C9EBD', '#27475F']
  };
  U.drawHero = function (cv, p) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const R = E._.mulberry(U.S.seed ^ (p.sys * 131 + p.pos * 7));
    for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(240,233,216,' + (0.15 + R() * 0.5).toFixed(2) + ')'; const sz = R() < 0.12 ? 1.6 : 0.9; g.fillRect(R() * w, R() * h, sz, sz); }
    const type = D.POS[p.pos].type, pal = PAL[type], r = h * 0.8, cx = w - r * 0.58, cy = h * 0.68;
    g.lineWidth = 1; g.strokeStyle = 'rgba(240,233,216,.2)';
    g.beginPath(); g.ellipse(cx, cy, r * 1.5, r * 0.34, -0.3, Math.PI, Math.PI * 2); g.stroke();
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    const base = g.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r * 1.05);
    base.addColorStop(0, pal[0]); base.addColorStop(0.55, pal[1]); base.addColorStop(1, pal[2]);
    g.fillStyle = base; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    const blob = (style, n, lo, hi, flat) => { g.fillStyle = style; for (let i = 0; i < n; i++) { g.beginPath(); const a = lo + R() * (hi - lo); g.ellipse(cx + (R() * 2 - 1) * r, cy + (R() * 2 - 1) * r, r * a, r * a * flat * (0.5 + R() * 0.5), R() * 3, 0, Math.PI * 2); g.fill(); } };
    if (type === 'glut') {
      blob('rgba(40,8,4,.28)', 12, 0.1, 0.32, 0.7);
      g.strokeStyle = 'rgba(255,210,122,.6)'; g.lineWidth = 1.4;
      for (let i = 0; i < 7; i++) { let x = cx + (R() * 2 - 1) * r * 0.8, y = cy + (R() * 2 - 1) * r * 0.8; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (R() * 2 - 1) * r * 0.22; y += (R() * 2 - 1) * r * 0.22; g.lineTo(x, y); } g.stroke(); }
    } else if (type === 'fels') {
      blob('rgba(0,0,0,.14)', 10, 0.08, 0.3, 0.8);
      for (let i = 0; i < 9; i++) { const x = cx + (R() * 2 - 1) * r * 0.85, y = cy + (R() * 2 - 1) * r * 0.85, c = r * (0.03 + R() * 0.07); g.fillStyle = 'rgba(20,18,18,.3)'; g.beginPath(); g.arc(x, y, c, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, c, Math.PI * 0.9, Math.PI * 1.9); g.stroke(); }
    } else if (type === 'garten') {
      blob('rgba(18,58,90,.5)', 9, 0.16, 0.42, 0.7); blob('rgba(120,170,110,.35)', 7, 0.08, 0.22, 0.8); blob('rgba(255,255,255,.26)', 9, 0.1, 0.3, 0.22);
    } else if (type === 'wueste') {
      blob('rgba(90,50,20,.2)', 10, 0.2, 0.55, 0.18); blob('rgba(255,240,200,.14)', 8, 0.15, 0.4, 0.16);
    } else {
      blob('rgba(255,255,255,.22)', 10, 0.15, 0.5, 0.2); blob('rgba(20,50,70,.2)', 8, 0.1, 0.3, 0.6);
      g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(cx, cy - r * 0.92, r * 0.6, r * 0.2, 0, 0, Math.PI * 2); g.fill();
    }
    const sh = g.createRadialGradient(cx - r * 0.5, cy - r * 0.55, r * 0.5, cx - r * 0.2, cy - r * 0.2, r * 1.5);
    sh.addColorStop(0, 'rgba(7,22,28,0)'); sh.addColorStop(0.62, 'rgba(7,22,28,.55)'); sh.addColorStop(1, 'rgba(7,22,28,.96)');
    g.fillStyle = sh; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();
    g.strokeStyle = 'rgba(240,233,216,.3)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(240,233,216,.34)'; g.beginPath(); g.ellipse(cx, cy, r * 1.5, r * 0.34, -0.3, 0.15, Math.PI - 0.1); g.stroke();
    if ((p.bld.werft || 0) > 0) {                      // die Werft als Lichtpunkt auf der Umlaufbahn
      const a = 2.2, ox = Math.cos(a) * r * 1.5, oy = Math.sin(a) * r * 0.34, c = Math.cos(-0.3), sn = Math.sin(-0.3);
      g.fillStyle = '#F2B13A'; g.beginPath(); g.arc(cx + ox * c - oy * sn, cy + ox * sn + oy * c, 2.6, 0, Math.PI * 2); g.fill();
    }
    const fade = g.createLinearGradient(0, 0, w * 0.62, 0);
    fade.addColorStop(0, 'rgba(14,34,43,.92)'); fade.addColorStop(1, 'rgba(14,34,43,0)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  };

  /* ---------- Sternenarm: alle 60 Systeme als Leiste über der Galaxieansicht ---------- */
  U.drawArm = function (cv) {
    const S = U.S, w = cv.clientWidth, h = cv.clientHeight;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const n = K.systems, step = w / n, mid = h - 12;
    const kinds = {};
    for (const k in S.npc) { const sys = +k.split(':')[0], x = S.npc[k]; const v = x.cap ? 4 : x.k === 'reich' ? 3 : x.k === 'pirat' ? 2 : 1; kinds[sys] = Math.max(kinds[sys] || 0, v); }
    const own = {}; for (const p of S.planets) own[p.sys] = 1;
    g.strokeStyle = '#2B5565'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(w, mid + 0.5); g.stroke();
    for (let i = 1; i <= n; i++) {
      const x = (i - 0.5) * step, v = kinds[i] || 0;
      g.fillStyle = v >= 3 ? '#F3765A' : v === 2 ? '#B8604F' : '#3F6B7B';
      const hh = v === 4 ? 14 : v === 3 ? 9 : v === 2 ? 6 : 3;
      g.fillRect(Math.round(x) - 1, mid - hh, 2, hh);
      if (own[i]) { g.fillStyle = '#F2B13A'; g.beginPath(); g.arc(x, mid + 6, 2.6, 0, Math.PI * 2); g.fill(); }
    }
    const cx = (U.ui.gsys - 0.5) * step;
    g.strokeStyle = '#F0E9D8'; g.lineWidth = 1.5; g.strokeRect(cx - Math.max(4, step / 2 + 1), 1, Math.max(8, step + 2), h - 2);
  };

  /* ---------- Takt ---------- */
  let ticks = 0;
  U.tick = function () {
    if (!U.S) return;
    try {
      if (Date.now() - U.S.t > 3 * 60e3) { const had = U.ui.sheet; U.catchUp(); U.renderAll(U.ui.sheet !== had); return; }   // Gerät hat geschlafen
      E.advance(U.S, Date.now());
      flushLog();
      U.renderAll();
      if (U.mapTick) U.mapTick();
      if (++ticks % 5 === 0) { U.save(); if (U.drawWerk) U.drawWerk(); }      // Füllstände in der Werksansicht nachziehen
    } catch (e) { U.fail(e, 'Takt'); }
  };
  /* Nach einer Abwesenheit: aufholen, Routine-Meldungen zum Schichtbericht bündeln (world2.js) und alles Neue im Blatt
     „Während du weg warst“ zeigen. Was dort steht, gilt als gesehen (U.markSeen vermerkt es, sobald das Blatt wirklich gezeigt wird):
     Niemand soll morgens ein Dutzend Meldungen einzeln antippen müssen.
     War beim Weggehen ein Blatt offen (ein Bericht, eine halb zusammengestellte Flotte), bleibt es stehen; das Blatt zur Abwesenheit
     kommt dann, sobald es geschlossen wird. Ohne Abwesenheit ist das hier ein gewöhnlicher Rechenschritt. */
  U.catchUp = function () {
    const S = U.S, now = Date.now(), away = now - S.t, wasAway = away > 3 * 60e3;
    const before = {}; for (const k of D.RES) before[k] = S.planets.reduce((a, p) => a + p.res[k], 0);
    const id0 = S.nextId, t0 = S.t;
    if (wasAway) S._hold = true;                    // die Liste darf solange mehr halten: Erst wird gebündelt, dann gekürzt (msg in engine.js)
    try { E.advance(S, now); } finally { S._hold = false; }
    if (wasAway) { E.foldAway(S, id0, t0); E.trimMsgs(S); }
    const log = flushLog(wasAway);
    if (wasAway && !S.intro) {
      const diff = {}; for (const k of D.RES) diff[k] = S.planets.reduce((a, p) => a + p.res[k], 0) - before[k];
      const sheet = { type: 'away', away: away, diff: diff, log: log.filter(l => l.type === 'bau' || l.type === 'forschung').slice(-8), news: S.msgs.filter(m => m.id >= id0 && !m.read && !m.seen).map(m => m.id) };
      const cur = U.ui.sheet;
      if (!cur || cur.type === 'away') U.ui.sheet = sheet;
      else if (!cur.back || cur.back.type === 'away') cur.back = sheet;
    }
  };
  /* Worum es in einer Nachricht geht, für Listen: der erste Satz, bei sehr kurzem ersten Satz auch der zweite */
  U.gist = function (m) {
    const b = String(m.body || '');
    if (m.data && m.data.kind === 'digest') return b;
    let end = 0;
    for (;;) {
      const i = b.slice(end).search(/[.!?](\s|$)/);
      if (i < 0) return b;
      end += i + 1;
      if (end >= 36 || end >= b.length) return b.slice(0, end);
      end++;
    }
  };
  function boot(hot) {
    if (!loadGame(hot || {})) U.newGame();
    if (U.rescue) U.ui.sheet = { type: 'rescue' };
    else if (U.S.intro) U.ui.sheet = { type: 'welcome' };
    U.bind();
    try { U.renderAll(true); } catch (e) { U.fail(e, 'Anzeige'); }
    U.save();
    setInterval(U.tick, 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) U.save();
      else if (U.S) { U.catchUp(); U.renderAll(true); }
    });
    window.addEventListener('pagehide', U.save);
    window.addEventListener('resize', () => { U.drawCanvases(); U.fitEnergy(); });
    document.addEventListener('scroll', e => { const t = e.target; if (t && t.id === 'werk') U.ui.werkX = t.scrollLeft; else if (t && t.id === 'tree') U.ui.treeX = t.scrollLeft; }, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { U.drawCanvases(); U.fitEnergy(); });      // Beschriftung der Karte braucht die Schrift, und mit ihr ändern sich die Breiten in den Zeilen
    try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ save: E.serialize(U.S) })); } catch (e) { /* nur in der Claude-Vorschau vorhanden */ }
    /* Den Browser bitten, den Spielstand nicht von sich aus wegzuräumen, wenn der Gerätespeicher knapp wird. Ob er zusagt, entscheidet er selbst. */
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ältere Browser kennen das nicht */ }
  }
  U.start = function () {
    const hot = window.claude && window.claude.hot;
    if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data ? hot.data : {});
  };
})();
