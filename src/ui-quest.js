/* Sternwerk – Oberfläche für Laufbahn, Kontrakte und Wegweiser (seit Version 1.7):
   die Seite „Aufträge“ unter „Mehr“, die Blätter dazu und die Bausteine für die Basis (U.qx). Die Regeln stehen in world2.js. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, ic = U.ic, esc = U.esc, num = U.num, MORE = U.MORE, SH = U.sheets, A = U.actions, Q = U.qx = {};
  const CR = D.CAREER, hasIcon = id => !!document.getElementById('i-' + id);      // die Symbole stehen als Sprite im Dokument
  const say = r => { if (r && !r.ok) U.toast(r.err, true); return r && r.ok; };
  const relic = n => '<span class="c c-relikte">' + ic('relikte') + n + '</span>';
  const merit = n => '<span class="c mer" title="Verdienste">' + ic('laufbahn') + '+' + n + '<span class="vh"> Verdienste</span></span>';
  const pct = f => Math.round(Math.max(0, Math.min(1, f)) * 100);
  const relText = n => n + (n === 1 ? ' Relikt' : ' Relikte');
  U.meritText = m => (m && m.xp ? ', +' + m.xp + ' Verdienste' : '');
  U.meritSfx = () => U.sfx('coin');                    // eine Beförderung meldet sich im nächsten Takt selbst, mit eigener Meldung und eigenem Ton

  /* ---------- Wohin „Zeigen“ führt ---------- */
  const jump = (view, sub) => () => { U.ui.view = view; U.ui.more = null; if (sub) U.ui.sub = sub; };
  const more = v => () => { U.ui.view = 'mehr'; U.ui.more = v; };
  const GO = {
    gebaeude: ['Zu den Gebäuden', jump('ausbau', 'gebaeude')], forschung: ['Zur Forschung', jump('ausbau', 'forschung')], werft: ['Zur Werft', jump('ausbau', 'werft')], abwehr: ['Zur Abwehr', jump('ausbau', 'abwehr')],
    galaxie: ['Zur Karte', () => { U.ui.view = 'galaxie'; U.ui.more = null; U.ui.gview = 'karte'; }], flotte: ['Zur Flotte', jump('flotte')], basis: ['Zur Basis', jump('basis')],
    flag: ['Zum Flaggschiff', () => { U.ui.view = 'flotte'; U.ui.more = null; U.ui.sheet = { type: 'flag' }; }],
    mega: ['Zu den Megaprojekten', more('mega')], diplomatie: ['Zur Diplomatie', more('diplomatie')], offiziere: ['Zu den Offizieren', more('offiziere')], haendler: ['Zur Börse', more('haendler')],
    imperium: ['Zum Leitstand', more('imperium')], einstellungen: ['Zu den Einstellungen', more('einstellungen')]
  };
  const goOf = key => GO[key] || GO.basis;
  A.questGo = d => { U.ui.sheet = null; goOf(d.v)[1](); };

  /* ---------- Laufbahn ---------- */
  /* Der Streifen: Abzeichen mit dem Dienstgrad, Titel, Balken bis zum nächsten. Auf der Basis führt er zur Seite „Aufträge“, dort zum Blatt mit allen Dienstgraden.
     what: für Vorleser, was der Tipp tut (der Streifen selbst nennt den Stand). */
  function strip(act, what, extra) {
    const c = E.career(U.S);
    return '<button class="row tap cmp lb" ' + act + '><span class="lb-g num" aria-hidden="true">' + c.lvl + '</span><span class="grow"><span class="ttl">' + c.title + ' <span class="lv">Dienstgrad ' + c.lvl + (c.honor ? ', ' + c.honor + ' Ehrenzeichen' : '') + '</span></span>' +
      '<span class="pb go"><b style="width:' + pct(c.cur / c.need) + '%"></b></span><span class="sub num">' + num(c.cur) + ' von ' + num(c.need) + ' Verdiensten' + (c.top ? ' bis zum nächsten Ehrenzeichen' : '') + '<span class="vh">. ' + what + '</span></span></span>' + (extra || '') + ic('chev', 'go') + '</button>';
  }
  Q.basis = function () {
    const S = U.S, m = E.missionState(S), n = E.claimable(S) - (m && m.done ? 1 : 0);       // der Hauptauftrag hat auf der Basis seine eigene Karte
    return strip('data-a="go" data-v="auftraege"', 'Aufträge öffnen', n > 0 ? '<span class="tag mid">' + n + (n === 1 ? ' Belohnung' : ' Belohnungen') + '</span>' : '');
  };
  const perkRow = p => '<li class="' + (p.on ? 'on' : '') + '"><span class="num">' + p.lvl + '</span>' + p.text + (p.on ? ic('check') : '') + '</li>';
  SH.career = function () {
    const S = U.S, c = E.career(S), M = CR.merit;
    let h = '<div class="lb-head"><span class="lb-g big num" aria-hidden="true">' + c.lvl + '</span><div class="grow"><div class="ttl">' + c.title + '</div><div class="mute">Dienstgrad ' + c.lvl + ' von ' + CR.max + (c.honor ? ', ' + c.honor + ' Ehrenzeichen' : '') + '</div></div></div>' +
      '<div class="pb go"><b style="width:' + pct(c.cur / c.need) + '%"></b></div><p class="num" style="margin-top:6px">' + num(c.cur) + ' von ' + num(c.need) + ' Verdiensten</p>';
    h += '<h3>' + (c.top ? 'Nächstes Ehrenzeichen' : 'Dienstgrad ' + c.next.lvl + (c.next.title !== c.title ? ': ' + c.next.title : '')) + '</h3><div class="meta">' + relic(c.next.relikte) + (c.next.perk ? '<span>' + E.perkText(c.next.perk) + '</span>' : '') + '</div>' +
      (c.top ? '<p class="note" style="margin-top:6px">Höher geht es nicht. Deine Verdienste zählen weiter: alle ' + num(CR.honor) + ' gibt es ein Ehrenzeichen.</p>' : '');
    h += '<h3>Vorteile der Laufbahn</h3><ul class="lb-perks">' + c.perks.map(perkRow).join('') + '</ul>';
    h += '<h3>Verdienste gibt es für</h3><div class="sum one">' +
      [['Hauptauftrag', M.mission], ['Kontrakt, je nach Aufwand', M.tier[1] + ' bis ' + M.tier[3]], ['Auftrag eines Imperiums', M.dip], ['Wegweiser', M.way], ['Tagesauftrag', M.daily], ['Erfolg, je Relikt der Belohnung', M.ach]]
        .map(r => '<div><span>' + r[0] + '</span><span>' + r[1] + '</span></div>').join('') + '</div>';
    h += '<h3>Dienstgrade</h3><p class="note">' + CR.titles.map((t, i) => t + ' ab ' + (i * 3 + 1)).join(', ') + '. Jeder Dienstgrad bringt Relikte, mit der Zeit mehr.</p>';
    return { title: 'Laufbahn', body: h };
  };
  A.career = () => { U.ui.sheet = { type: 'career' }; };

  /* ---------- Kontrakte ---------- */
  const CICON = { jagd: 'ziel', beute: 'beute', bergung: 'truemmer', tiefraum: 'tief', welt: 'siedler', punkte: 'rang', mega: 'mega', boss: 'boss', flagg: 'flagg', gunst: 'diplomatie' };
  function conIcon(c) {
    const k = c.c, id = k[0] === 'bld' || k[0] === 'tech' ? k[1] : k[0] === 'statd' && String(k[1]).indexOf('built_') === 0 ? String(k[1]).slice(6) : '';
    return id && /^[a-z0-9_]+$/.test(id) && hasIcon(id) ? id : CICON[c.cat] || 'kontrakt';
  }
  /* Balken und Zähler nur, wo es etwas zu zählen gibt: Ein Ziel, das mit einem Schritt erreicht ist (eine Stufe, ein Sieg), ist offen oder erfüllt. */
  const counts = x => x.steps > 1;
  const progress = x => (counts(x) ? '<span class="pb go"><b style="width:' + pct(x.frac) + '%"></b></span>' : '');
  const lvlNow = x => (x.cur > 0 ? 'jetzt Stufe ' + x.cur : x.c.c[0] === 'bld' ? 'noch nicht gebaut' : 'noch nicht erforscht');
  const count = x => (!counts(x) ? '' : '<span class="t num">' + (x.c.c[0] === 'bld' || x.c.c[0] === 'tech' ? lvlNow(x) : U.short(x.cur) + ' von ' + U.short(x.need)) + '</span>');
  function conRow(x) {
    const c = x.c;
    return '<div class="row cmp con' + (x.done ? ' rdy' : '') + '"><button class="rowb" data-a="contract" data-id="' + c.id + '"><span class="ico sm">' + ic(conIcon(c)) + '</span><span class="grow"><span class="ttl">' + esc(c.t) + '</span>' +
      '<span class="sub">' + esc(c.d) + '</span><span class="meta">' + U.gain(c.r) + merit(c.xp) + (x.done ? '' : count(x)) + '</span>' + (x.done ? '' : progress(x)) + '</span></button>' +
      (x.done ? '<button class="btn sm" data-a="claimCon" data-id="' + c.id + '">Abholen</button>' : '<button class="btn ghost sm" data-a="questGo" data-v="' + esc(c.go) + '" aria-label="' + goOf(c.go)[0] + '">Zeigen</button>') + '</div>';
  }
  /* Karte für die Basis, wenn die Auftragskette durch ist: der Kontrakt, der am weitesten ist */
  Q.topCard = function () {
    const list = E.contracts(U.S).slice().sort((a, b) => (b.done ? 2 : b.frac) - (a.done ? 2 : a.frac)), x = list[0];
    if (!x) return '';
    const c = x.c;
    return '<div class="card' + (x.done ? ' act' : '') + '"><div class="card-h"><h3>' + esc(c.t) + '</h3><span class="k">Kontrakt</span></div><p>' + esc(c.d) + '</p>' + (x.done || !counts(x) ? '' : '<div class="pb go"><b style="width:' + pct(x.frac) + '%"></b></div>') +
      '<div class="foot">' + U.gain(c.r) + merit(c.xp) + (x.done ? '<button class="btn" data-a="claimCon" data-id="' + c.id + '">Belohnung abholen</button>'
        : count(x).replace('class="t num"', 'class="mute num"') + '<button class="btn ghost sm" data-a="questGo" data-v="' + esc(c.go) + '">' + goOf(c.go)[0] + '</button>') + '</div></div>';
  };
  SH.contract = function (sh) {
    const S = U.S, x = E.contracts(S).find(y => y.c.id === sh.id);
    if (!x) return null;
    const c = x.c, sw = E.swapInfo(S);
    const body = '<p>' + esc(c.d) + '</p><p class="note" style="margin-top:4px">Auftraggeber: ' + esc(c.who) + '</p>' +
      (x.done ? '<p class="fit" style="margin-top:10px">Erfüllt. Die Belohnung wartet.</p>' : !counts(x) ? ''
        : '<div class="pb go" style="margin-top:12px"><b style="width:' + pct(x.frac) + '%"></b></div><p class="num" style="margin-top:6px">' + (c.c[0] === 'bld' || c.c[0] === 'tech' ? (x.cur > 0 ? 'Jetzt Stufe ' + x.cur : c.c[0] === 'bld' ? 'Noch nicht gebaut' : 'Noch nicht erforscht') + ', Ziel ist Stufe ' + x.need : num(x.cur) + ' von ' + num(x.need)) + '</p>') +
      '<h3>Belohnung</h3><div class="meta">' + U.gain(c.r) + merit(c.xp) + '</div>' +
      (x.done ? '' : '<p class="note" style="margin-top:14px">Passt dir der Kontrakt nicht, tausch ihn gegen einen anderen. ' + (sw.free ? 'Ein Tausch am Tag ist frei.' : 'Der freie Tausch für heute ist verbraucht, jeder weitere kostet ' + relText(CR.swapCost) + '.') + '</p>');
    const foot = x.done ? '<button class="btn wide" data-a="claimCon" data-id="' + c.id + '">Belohnung abholen</button>'
      : '<button class="btn wide" data-a="questGo" data-v="' + esc(c.go) + '">' + goOf(c.go)[0] + '</button>' +
        '<button class="btn ghost wide" data-a="swapCon" data-id="' + c.id + '"' + (sw.err ? ' disabled' : '') + '>' + ic('tausch') + (sw.free ? 'Tauschen' : 'Tauschen für ' + relText(sw.cost)) + '</button>';
    return { title: esc(c.t), body: body, foot: foot };
  };
  const idx = id => E.contracts(U.S).findIndex(x => x.c.id === +id);
  A.contract = d => { U.ui.sheet = { type: 'contract', id: +d.id }; };
  A.claimCon = d => { U.ui.sheet = null; U.claimAsk('con', +d.id); };
  A.swapCon = d => {
    const i = idx(d.id), r = i >= 0 ? E.contractSwap(U.S, i) : { ok: false, err: 'Diesen Kontrakt gibt es nicht mehr' };
    if (say(r)) { U.ui.sheet = { type: 'contract', id: r.c.id }; U.toast('Neuer Kontrakt: ' + r.c.t); U.sfx('tap'); U.save(); }
  };

  /* ---------- Wegweiser ---------- */
  const WICON = { flagg: 'flagg', modul: 'modul', stab: 'offizier', boerse: 'haendler', merk: 'merk', vorlage: 'vorlage', dauer: 'dauer', gunst: 'diplomatie', holen: 'imperium', flucht: 'weich', mega: 'mega', tribut: 'ziel', sicher: 'zahnrad' };
  function wayRow(x) {
    const w = x.w;
    if (x.st === 2) return '<div class="row cmp q ach got"><span class="ico sm">' + ic('check') + '</span><div class="grow"><div class="ttl">' + w.t + '</div></div><span class="mute">erledigt</span></div>';
    return '<div class="row cmp con' + (x.st === 1 ? ' rdy' : '') + '"><span class="ico sm">' + ic(WICON[w.id] || 'weg') + '</span><div class="grow"><div class="ttl">' + w.t + '</div><div class="sub">' + w.d + '</div>' +
      '<div class="meta">' + relic(w.r) + merit(CR.merit.way) + '</div></div>' +
      (x.st === 1 ? '<button class="btn sm" data-a="claimWay" data-id="' + w.id + '">Abholen</button>' : '<button class="btn ghost sm" data-a="questGo" data-v="' + w.go + '" aria-label="' + goOf(w.go)[0] + '">Zeigen</button>') + '</div>';
  }
  A.claimWay = d => {
    const r = E.wayClaim(U.S, d.id);
    if (say(r)) { U.toast('+' + relText(r.relikte) + U.meritText(r.merit)); U.meritSfx(r.merit); U.save(); }
  };

  /* ---------- Seite „Aufträge“ ---------- */
  const TABS = [['auf', 'Aufträge'], ['tag', 'Täglich'], ['weg', 'Wegweiser']];
  function dailyRows() {
    const S = U.S;
    let h = '';
    E.dailyState(S).forEach((d, i) => {
      h += '<div class="row cmp"><span class="ico sm">' + ic(d.t.claimed ? 'check' : 'auftrag') + '</span><div class="grow"><div class="ttl">' + d.t.t + '</div>' +
        (d.t.claimed ? '<div class="sub">Belohnung abgeholt</div>' : '<div class="meta">' + U.gain(d.r) + merit(CR.merit.daily) + '<span class="t num">' + d.cur + ' von ' + d.t.n + '</span></div><div class="pb go"><b style="width:' + Math.round(d.cur / d.t.n * 100) + '%"></b></div>') + '</div>' +
        (d.done && !d.t.claimed ? '<button class="btn sm" data-a="claimDaily" data-i="' + i + '">Abholen</button>' : '') + '</div>';
    });
    return h;
  }
  MORE.auftraege = function () {
    const S = U.S, tab = TABS.some(t => t[0] === U.ui.qtab) ? U.ui.qtab : 'auf', ms = E.missionState(S), cs = E.contracts(S), ways = E.wayList(S), daily = E.dailyState(S);
    const open = { auf: (ms && ms.done ? 1 : 0) + cs.filter(x => x.done).length, tag: daily.filter(d => d.done && !d.t.claimed).length, weg: ways.filter(x => x.st === 1).length };
    const head = '<div class="seg nw" role="tablist">' + TABS.map(t => '<button role="tab" data-a="qtab" data-v="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"' + (open[t[0]] ? ' aria-label="' + t[1] + ', ' + open[t[0]] + ' abholbereit"' : '') + '>' + t[1] +
      (open[t[0]] ? '<span class="tag mid">' + open[t[0]] + '</span>' : '') + '</button>').join('') + '</div>';
    const dest = S.planets.length > 1 ? '<div class="sec"><p class="note">Rohstoffe gehen ins Lager von ' + esc(U.cur().name) + '.</p></div>' : '';
    let h = strip('data-a="career"', 'Laufbahn ansehen');
    if (tab === 'auf') {
      h += (ms ? U.missionCard() : '') + '<div class="grp">Kontrakte' + (cs.length ? ', ' + cs.length + ' offen' : '') + '</div>' +
        (cs.length ? cs.map(conRow).join('') : '<p class="empty">Gleich kommen neue herein.</p>') +
        '<div class="sec"><p class="note">Für jeden abgeholten Kontrakt rückt ein neuer nach. Antippen zeigt Einzelheiten, dort lässt er sich auch tauschen. Die grünen Winkel sind Verdienste für deine Laufbahn.</p></div>' + dest;
    } else if (tab === 'tag') {
      h += '<div class="grp">Tagesaufträge, um Mitternacht gibt es drei neue</div>' + dailyRows() + dest;
    } else {
      const rdy = ways.filter(x => x.st === 1), todo = ways.filter(x => x.st === 0), got = ways.filter(x => x.st === 2);
      if (rdy.length) h += '<div class="grp">Erfüllt, Belohnung wartet</div>' + rdy.map(wayRow).join('');
      if (todo.length) h += '<div class="grp">Schon ausprobiert?</div>' + todo.map(wayRow).join('');
      if (!rdy.length && !todo.length) h += '<p class="empty">' + (got.length ? 'Alle Wegweiser bis hierher sind erledigt.' : 'Noch ist keiner da.') + ' Neue erscheinen, sobald dein Werk so weit ist.</p>';
      if (got.length) h += '<div class="grp">Erledigt, ' + got.length + ' von ' + D.WAY.length + '</div>' + got.map(wayRow).join('');
      h += '<div class="sec"><p class="note">Wegweiser führen zu Dingen, die man leicht übersieht. Jeder zählt einmal.</p></div>';
    }
    return { head: head, body: h };
  };
  A.qtab = d => { U.ui.qtab = d.v; };

  /* Nachricht über eine Beförderung: führt zur Laufbahn */
  const foot0 = U.x.msgFoot;
  U.x.msgFoot = d => foot0(d) + (d && d.kind === 'rank' ? '<button class="btn wide" data-a="career">Laufbahn ansehen</button>' : '');
})();
