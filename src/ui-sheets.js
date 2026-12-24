/* Sternwerk – Oberfläche, Teil 3: Blätter (Details, Ziel, Flotte senden, Berichte) und alle Aktionen.
   Jede Schaltfläche trägt data-a="aktion"; hier steht, was dann passiert. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, K = D.K, ic = U.ic, esc = U.esc, num = U.num;
  const SH = U.sheets = {}, A = U.actions = {};
  const say = r => { if (r && !r.ok) U.toast(r.err, true); return r && r.ok; };
  const int = v => Math.max(0, Math.floor(Number(v) || 0));

  /* ================= Blätter ================= */
  SH.welcome = function () {
    const line = (icon, t, d) => '<div class="row"><span class="ico">' + ic(icon) + '</span><div class="grow"><div class="ttl">' + t + '</div><div class="sub">' + d + '</div></div></div>';
    return { title: 'Willkommen im Sternwerk',
      body: '<p>Du übernimmst ein kleines Förderwerk am Rand eines Sternenarms mit 60 Systemen. Weiter draußen sitzen Piraten, drei Imperien und am Ende die Schwarze Werft.</p>' +
        line('erzmine', 'Fördern und ausbauen', 'Minen, Kraftwerke und Lager laufen weiter, auch wenn die App zu ist.') +
        line('labor', 'Forschen und Schiffe bauen', 'Neue Technik schaltet Schiffe, Abwehr und Kolonien frei.') +
        line('t_galaxie', 'Nach draußen vorarbeiten', 'Ausspähen, plündern, Trümmer bergen, Expeditionen schicken.') +
        '<p style="margin-top:12px">Die Aufträge auf der Basis-Seite führen dich Schritt für Schritt durch.</p>',
      foot: '<button class="btn wide" data-a="startGame">Werk übernehmen</button>' };
  };
  SH.away = function (sh) {
    let rows = '';
    for (const k of D.RES) rows += '<tr><td><span class="c c-' + k + '">' + ic(k) + D.RES_NAME[k] + '</span></td><td class="' + (sh.diff[k] < 0 ? 'loss' : 'gain') + '">' + (sh.diff[k] < 0 ? '−' : '+') + num(Math.abs(sh.diff[k])) + '</td></tr>';
    return { title: 'Während du weg warst',
      body: '<p>Du warst ' + U.dur(sh.away) + ' weg. So hat sich dein Lager verändert:</p><table class="tbl"><tbody>' + rows + '</tbody></table>' +
        (sh.log.length ? '<h3>Fertig geworden</h3>' + sh.log.map(l => '<div class="row" style="min-height:0;padding:8px 0">' + ic('check') + '<span class="grow">' + esc(l.text) + '</span></div>').join('') : '') + awayNews(sh),
      foot: '<button class="btn wide" data-a="close">Weiter</button>' };
  };
  /* Was eingegangen ist, steht gleich hier, mit Kurzfassung: Wer das Blatt gelesen hat, muss nichts mehr einzeln öffnen.
     Antippen öffnet eine Nachricht trotzdem; Schließen führt dann hierher zurück. */
  const AWAY_MAX = 8;
  function awayNews(sh) {
    const ids = Array.isArray(sh.news) ? sh.news : [], list = U.S.msgs.filter(m => ids.indexOf(m.id) >= 0);
    if (!list.length) return '';
    return '<h3>Eingegangen</h3><div class="flush away-n">' + list.slice(0, AWAY_MAX).map(m => U.msgRow(m, false, ' data-back="1"')).join('') + '</div>' +
      (list.length > AWAY_MAX ? '<p class="note" style="margin-top:8px">Dazu ' + (list.length - AWAY_MAX) + ' weitere unter Mehr, Nachrichten.</p>' : '');
  }
  SH.text = function (sh) {
    return { title: sh.title, body: '<div class="field"><label for="f-text">' + sh.label + '</label><input id="f-text" data-f="value" maxlength="22" autocomplete="off" value="' + esc(sh.value || '') + '"></div>',
      foot: '<button class="btn wide" data-a="textOk">Übernehmen</button>' };
  };
  SH.confirm = function (sh) {
    return { title: sh.title, body: '<p>' + sh.text + '</p>', foot: '<button class="btn ' + (sh.danger ? 'danger' : '') + ' wide" data-a="' + sh.yes + '">' + sh.label + '</button><button class="btn ghost wide" data-a="close">Abbrechen</button>' };
  };
  SH.backup = function (sh) {
    return { title: 'Sicherung', body: '<p>Kopiere diesen Text und bewahre ihn auf, zum Beispiel in einer Notiz. Unter „Sicherung einspielen“ wird daraus wieder dein Spielstand.</p><textarea id="f-backup" readonly aria-label="Sicherung als Text">' + esc(sh.text) + '</textarea>',
      foot: '<button class="btn wide" data-a="copyBackup">In die Zwischenablage kopieren</button>' };
  };
  /* Beim Start ging etwas mit dem Spielstand schief: sagen, was geladen wurde und wo der alte Stand liegt */
  SH.rescue = function () {
    const r = U.rescue || {};
    const keep = '<p>Der alte Stand ist nicht weg. Unter Mehr, Einstellungen, Fehlerprotokoll kannst du ihn kopieren, damit er sich reparieren lässt.</p>';
    if (r.how === 'fixed') return { title: 'Spielstand aufgeräumt', body: '<p>Im Spielstand ' + (r.n === 1 ? 'stand ein Eintrag' : 'standen ' + r.n + ' Einträge') + ', mit denen das Spiel nichts anfangen kann. ' + (r.n === 1 ? 'Er wurde' : 'Sie wurden') + ' entfernt, alles andere läuft weiter.</p>' + keep,
      foot: '<button class="btn wide" data-a="rescueOk">Verstanden</button>' };
    if (r.how === 'neu') return { title: 'Spielstand beschädigt', body: '<p>Dein Spielstand ließ sich nicht laden, und eine brauchbare Sicherung gab es nicht. Deshalb beginnt hier ein neues Spiel.</p>' + keep +
      '<p>Hast du selbst eine Sicherung als Text aufbewahrt, spielst du sie unter Mehr, Einstellungen wieder ein.</p>' + (r.err ? '<p class="note">Fehler: ' + esc(r.err) + '</p>' : ''), foot: '<button class="btn wide" data-a="rescueOk">Verstanden</button>' };
    return { title: 'Sicherung geladen', body: '<p>Der letzte Spielstand ließ sich nicht laden. Geladen wurde die ' + (r.how === 'bak2' ? 'ältere ' : '') + 'Sicherung von ' + U.clock(r.t || 0) + ' Uhr. Was danach kam, fehlt.</p>' + keep +
      (r.err ? '<p class="note">Fehler: ' + esc(r.err) + '</p>' : ''), foot: '<button class="btn wide" data-a="rescueOk">Verstanden</button>' };
  };
  SH.diag = function (sh) {
    return { title: 'Fehlerprotokoll', body: '<p>Hier steht, was im Spiel schiefgegangen ist' + (U.brokenSave() ? ', dazu der Spielstand, der sich nicht laden ließ' : '') + '. Kopiere den Text und gib ihn weiter, wenn etwas repariert werden soll.</p><textarea id="f-backup" readonly aria-label="Fehlerprotokoll als Text">' + esc(sh.text) + '</textarea>',
      foot: '<button class="btn ghost wide" data-a="diagAskClear">Protokoll leeren</button><button class="btn wide" data-a="copyBackup">In die Zwischenablage kopieren</button>' };
  };
  SH.restore = function (sh) {
    return { title: 'Sicherung einspielen', body: '<p>Füge hier den Text einer Sicherung ein. Dein jetziger Spielstand wird damit ersetzt.</p><textarea id="f-restore" data-f="value" aria-label="Sicherung einfügen" placeholder="Sicherung hier einfügen">' + esc(sh.value || '') + '</textarea>',
      foot: '<button class="btn wide" data-a="restoreOk">Einspielen</button>' };
  };
  SH.planets = function () {
    const S = U.S;
    return { title: 'Deine Planeten', body: S.planets.map(p => {
      const r = E.rates(S, p, S.t);
      return '<button class="row tap" data-a="planet" data-id="' + p.id + '"><span class="pd t-' + D.POS[p.pos].type + (p.id === U.cur().id ? ' o-own' : '') + '"></span><span class="grow"><span class="ttl">' + esc(p.name) + ' <span class="lv">' + p.sys + ':' + p.pos + '</span></span>' +
        '<span class="sub" style="display:block">' + D.POS[p.pos].name + (p.bq.length ? ', baut ' + D.BLD[p.bq[0].id].name : ', Bauschleife leer') + (r.factor < 1 ? ', zu wenig Energie' : '') + '</span>' +
        '<span class="cost" style="margin-top:2px">' + D.RES.map(k => '<span class="c c-' + k + (p.res[k] >= r.cap[k] ? ' lack' : '') + '">' + ic(k) + '<span data-rs="' + p.id + ':' + k + ':s"></span></span>').join('') + '</span></span></button>';
    }).join('') + (S.planets.length < E.maxPlanets(S) ? '<p style="margin-top:12px">Du kannst noch ' + (E.maxPlanets(S) - S.planets.length) + ' Kolonie(n) gründen: Siedlerschiff auf einen freien Platz in der Galaxie schicken.</p>'
      : '<p style="margin-top:12px">Für weitere Kolonien brauchst du mehr Astrokartografie.</p>') };
  };

  /* ---------- Leitstand: Gebäude eines Planeten, ohne ihn zu wählen ---------- */
  SH.pbld = function (sh) {
    const p = E.planet(U.S, sh.pid);
    return p ? { title: 'Gebäude auf ' + esc(p.name), body: '<div class="flush">' + U.buildings(p, p.id) + '</div>' } : null;
  };
  /* ---------- Leitstand: Rohstoffe der anderen Planeten hierher holen. Die Mengen laufen mit (data-cl). ---------- */
  SH.collect = function (sh) {
    const S = U.S, t = E.planet(S, sh.pid);
    if (!t) return null;
    const plan = E.collectPlan(S, t);
    let h = '<p>Frachter und Kuriere der anderen Planeten laden, was hineinpasst, liefern auf ' + esc(t.name) + ' ab und kehren leer zurück.</p><div class="flush">';
    for (const r of plan.rows) h += '<div class="row cmp"><span class="pd sm t-' + D.POS[r.p.pos].type + '"></span><div class="grow"><div class="ttl">' + esc(r.p.name) + ' <span class="lv">' + r.p.sys + ':' + r.p.pos + '</span></div>' +
      '<div class="sub">' + (r.err ? r.err.charAt(0).toUpperCase() + r.err.slice(1) : U.unitList(r.ships, D.SHIP) + ', Flug ' + U.dur(r.dur)) + '</div></div>' +
      (r.err ? '' : '<span class="when"><span data-cl="' + t.id + ':' + r.p.id + '"></span></span>') + '</div>';
    h += '</div>';
    const foot = plan.n ? '<div class="meta"><span>' + (plan.n === 1 ? 'Ein Transport bringt ' : plan.n + ' Transporte bringen zusammen ') + '<b data-cl="' + t.id + ':sum"></b>' + (plan.n === 1 ? ', Ankunft in ' : ', der letzte kommt in ') + U.dur(plan.last) + (plan.n === 1 ? '' : ' an') + '.</span></div>'
      : '<div class="eta">' + (S.planets.length < 2 ? 'Dafür brauchst du mindestens zwei Planeten.' : 'Gerade gibt es nichts einzusammeln.') + '</div>';
    return { title: 'Rohstoffe holen', body: h, foot: foot + '<button class="btn wide" data-a="collectGo" data-pid="' + t.id + '"' + (plan.n ? '' : ' disabled') + '>Losschicken</button>' };
  };
  /* ---------- Hilfe bei Alarm: Lagebild und Ausweichen. Die Prognose rechnet A.evade einmal beim Öffnen (sh.fc), Fracht und Rest laufen mit (data-ev). ---------- */
  const holdText = fc => !fc.any ? ['err', 'kein Widerstand'] : fc.hold >= 0.99 ? ['okay', 'Verteidigung hält'] : fc.hold >= 0.5 ? ['', 'knapp'] : ['err', 'Verteidigung fällt'];
  SH.evade = function (sh) {
    const S = U.S, p = E.planet(S, sh.pid);
    if (!p) return null;
    const raids = E.raidsOn(S, p), f = raids[0], out = S.fleets.filter(x => x.own === 'p' && x.m === 'ausweichen' && x.pid === p.id);
    const gone = out.length ? '<p>Schon ausgewichen: ' + out.map(x => U.unitList(x.ships, D.SHIP)).join(', ') + '. Die Schiffe kehren von selbst zurück.</p>' : '';
    if (!f) return { title: 'Kein Angriff mehr', body: '<p>Auf ' + esc(p.name) + ' fliegt gerade niemand zu.</p>' + gone, foot: '<button class="btn wide" data-a="close">Schließen</button>' };
    const o = E.evadePlan(S, p, sh.mode), n = Object.keys(f.ships).reduce((a, id) => a + f.ships[id], 0), see = (S.tech.spio || 0) >= 2 && !!sh.fc, any = Object.keys(o.ships).length > 0, some = Object.keys(p.ships).some(id => p.ships[id] > 0);
    const more = '<div class="btn-row two-b"><button class="btn ghost" data-a="evadeDef" data-pid="' + p.id + '">Abwehr verstärken</button><button class="btn ghost" data-a="jump" data-v="galaxie" data-g="karte">Auf der Karte</button></div>';
    const who = D.FACTION[f.src] ? D.FACTION[f.src].name : f.src === 'inv' ? D.INV.name : 'Piraten';
    let h = '<p>' + who + ' mit ' + (see ? U.unitList(f.ships, D.SHIP) : num(n) + (n === 1 ? ' Schiff' : ' Schiffen')) + ', Einschlag in <span class="num" data-cd="' + f.t1 + '"></span>.' +
      (raids.length > 1 ? ' Danach ' + (raids.length === 2 ? 'folgt ein weiterer Angriff' : 'folgen ' + (raids.length - 1) + ' weitere Angriffe') + '.' : '') + '</p>' + gone;
    if (see) {
      const a = holdText(sh.fc.stay), b = holdText(sh.fc[o.mode]);
      h += '<div class="sum one" style="margin-top:0"><div><span>' + (some ? 'Bleiben alle Schiffe' : 'Die Abwehr allein') + '</span><span class="' + a[0] + '">' + a[1] + '</span></div>' +
        (any ? '<div><span>Nach dem Ausweichen</span><span class="' + b[0] + '">' + b[1] + '</span></div>' : '') +
        '<div><span>Beute bei Niederlage</span><span>halbes Lager, höchstens ' + U.short(sh.fc.stay.cap) + '</span></div></div>';
    } else h += '<p>Fällt die Verteidigung, nehmen sie bis zur Hälfte des Lagers mit. Ab Sensortechnik 2 siehst du hier die Schiffstypen und eine Prognose für den Kampf.</p>';
    if (!some) return { title: 'Angriff auf ' + esc(p.name), body: h + (out.length ? '' : '<p>Auf ' + esc(p.name) + ' stehen keine Schiffe, die ausweichen könnten. Gib Rohstoffe aus, bevor der Angriff einschlägt, oder verstärke die Abwehr.</p>'), foot: more };
    h += '<h3>Ausweichen</h3><p>Schiffe starten mit so viel Fracht wie möglich in den Tiefraum und sind kurz nach dem Angriff wieder da. Was nicht da ist, kann weder zerstört noch geplündert werden. Die Abwehr am Boden kämpft weiter.</p>' +
      '<div class="chips">' + [['fracht', 'Nur Frachter'], ['alle', 'Alle Schiffe']].map(c => '<button class="chip" data-a="evadeMode" data-v="' + c[0] + '" aria-pressed="' + (o.mode === c[0]) + '">' + c[1] + '</button>').join('') + '</div>';
    if (any) h += '<div class="sum one"><div><span>Schiffe</span><span>' + U.unitList(o.ships, D.SHIP) + '</span></div>' +
      '<div><span>Fracht an Bord</span><span><span data-ev="' + p.id + ':' + o.mode + ':total"></span> von ' + U.short(o.cap) + ' Laderaum</span></div>' +
      '<div><span>Bleibt im Lager</span><span data-ev="' + p.id + ':' + o.mode + ':left"></span></div>' +
      '<div><span>Helium-3 für den Start</span><span>' + num(o.fuel) + '</span></div>' +
      '<div><span>Wieder zu Hause in</span><span class="num" data-cd="' + (o.hit + K.evadeMargin) + '"></span></div></div>';
    return { title: 'Angriff auf ' + esc(p.name), body: h, foot: (o.err ? '<div class="eta">' + esc(o.err) + '</div>' : '') +
      '<button class="btn wide" data-a="evadeGo"' + (o.ok ? '' : ' disabled') + '>Jetzt ausweichen</button>' + more };
  };

  /* ---------- Details zu Gebäude, Forschung, Schiff, Abwehr ---------- */
  function reqLine(p, req) {
    if (!req) return '';
    const S = U.S, parts = [];
    for (const id in (req.bld || {})) parts.push('<span class="' + ((p.bld[id] || 0) >= req.bld[id] ? 'okay' : 'err') + '">' + D.BLD[id].name + ' ' + req.bld[id] + '</span>');
    for (const id in (req.tech || {})) parts.push('<span class="' + ((S.tech[id] || 0) >= req.tech[id] ? 'okay' : 'err') + '">' + D.TECH[id].name + ' ' + req.tech[id] + '</span>');
    return '<h3>Voraussetzungen</h3><p>' + parts.join(', ') + '</p>';
  }
  const planFoot = (k, id) => { const pl = U.S.plan, on = !!pl && pl.k === k && pl.id === id;
    return '<button class="btn ghost wide" data-a="planSet" data-k="' + k + '" data-id="' + id + '">' + ic('merk') + (on ? 'Bauplan lösen' : 'Als Bauplan merken') + '</button>'; };
  SH.info = function (sh) {
    const S = U.S, p = U.cur(), id = sh.id;
    if (sh.k === 'bld') {
      const def = D.BLD[id], lvl = p.bld[id] || 0;
      let rows = '';
      for (let l = Math.max(1, lvl); l <= lvl + 5; l++) {
        const e = E.bldEffect(S, p, id, l), c = E.cost(def, l);
        const eff = e.prod != null ? num(e.prod) + ' je Std.' : e.en != null ? num(e.en) + ' Energie' : e.cap != null ? num(e.cap) : e.fields != null ? '+' + e.fields + ' Felder' : e.speed != null ? '×' + e.speed.toFixed(2).replace('.', ',') + ' Tempo' : '';
        rows += '<tr' + (l === lvl ? ' class="me"' : '') + '><td>Stufe ' + l + '</td><td>' + eff + '</td><td>' + U.short(c[0] + c[1] + c[2]) + '</td></tr>';
      }
      const i = E.buildInfo(S, p, id), queued = i.lvl - 1 - lvl, pay = i.locked ? null : E.paybacks(S, p)[id];
      const foot = i.locked ? planFoot('bld', id) : '<div class="meta">' + U.cost(i.cost, p) + '<span class="t">' + ic('uhr') + U.dur(i.time) + '</span>' + U.energyTag(p, id) + '</div>' +
        (i.err === 'Rohstoffe fehlen' ? '<div class="eta" data-eta="' + i.cost.join(',') + '"></div>' : i.err ? '<div class="eta">' + i.err + '</div>' : '') +
        '<button class="btn wide" data-a="build" data-id="' + id + '"' + (i.err ? ' disabled' : '') + '>' + (lvl || queued ? 'Ausbauen auf Stufe ' + i.lvl : 'Bauen') + '</button>';
      return { title: def.name, body: '<p>' + def.desc + '</p><p>' + (lvl ? 'Aktuell Stufe ' + lvl : 'Noch nicht gebaut') + (queued ? ', ' + (queued === 1 ? 'eine Stufe' : queued + ' Stufen') + ' in der Bauschleife' : '') + '. ' +
        (i.locked ? '' : 'Stufe ' + i.lvl + ': ' + U.effectText(p, id, i.lvl).replace(/\.$/, '') + '.' + (pay ? (pay.dry ? ' Dafür reicht der Strom nicht: Allein rechnet sich das erst nach ' : ' Rechnet sich nach ') + U.spanText(pay.hours) + '.' : '')) + '</p>' + reqLine(p, def.req) +
        '<h3>Stufen</h3><table class="tbl"><thead><tr><th></th><th>Leistung</th><th>Kosten gesamt</th></tr></thead><tbody>' + rows + '</tbody></table>', foot: foot };
    }
    if (sh.k === 'tech') {
      const def = D.TECH[id], lvl = S.tech[id] || 0, i = E.researchInfo(S, p, id), queued = i.lvl - 1 - lvl, maxed = !!def.max && i.lvl > def.max;
      const opens = [];                                 // was diese Technologie freischaltet, nach Stufe
      for (const tb of [D.TECH, D.BLD, D.SHIP, D.DEF]) for (const k in tb) { const need = tb[k].req && tb[k].req.tech && tb[k].req.tech[id]; if (need) opens.push([need, tb[k].name]); }
      opens.sort((a, b) => a[0] - b[0]);
      const list = opens.length ? '<h3>Schaltet frei</h3><p>' + opens.map(o => '<span class="' + (lvl >= o[0] ? 'okay' : '') + '">' + o[1] + ' (Stufe ' + o[0] + ')</span>').join(', ') + '</p>' : '';
      const foot = i.locked ? planFoot('tech', id) : maxed ? '' : '<div class="meta">' + U.cost(i.cost, p) + '<span class="t">' + ic('uhr') + U.dur(i.time) + '</span></div>' +
        (i.err === 'Rohstoffe fehlen' ? '<div class="eta" data-eta="' + i.cost.join(',') + '"></div>' : i.err ? '<div class="eta">' + i.err + '</div>' : '') +
        '<button class="btn wide" data-a="research" data-id="' + id + '"' + (i.err ? ' disabled' : '') + '>Erforschen: Stufe ' + i.lvl + '</button>';
      return { title: def.name, body: '<p>' + def.desc + '</p><p>' + (lvl ? 'Aktuell Stufe ' + lvl : 'Noch nicht erforscht') + (queued ? ', ' + (queued === 1 ? 'eine Stufe' : queued + ' Stufen') + ' in der Forschungsschleife' : '') +
        (def.max ? '. Höchststufe ' + def.max : '') + '.</p>' + reqLine(p, def.req) + list, foot: foot };
    }
    const ship = sh.k === 'ship', def = ship ? D.SHIP[id] : D.DEF[id], T = S.tech;
    const row = (a, b) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>';
    let t = row('Angriff', num(def.a * (1 + 0.1 * (T.waffen || 0)))) + row('Schild', num(def.s * (1 + 0.1 * (T.schild || 0)))) + row('Hülle', num(def.h * (1 + 0.1 * (T.panzer || 0))));
    if (ship) t += row('Laderaum', num(def.cargo * (1 + 0.08 * (T.hyper || 0)))) + row('Tempo', num(def.speed * (1 + 0.1 * (T.antrieb || 0)))) + row('He-3 je Flug (Grundwert)', num(def.fuel));
    let rf = '';
    if (def.rf) rf = '<h3>Salven</h3><p>' + Object.keys(def.rf).map(k => def.rf[k] + ' Schüsse gegen ' + (k === '_def' ? 'Verteidigungsanlagen' : (D.SHIP[k] || D.DEF[k]).name)).join(', ') + '. Gegen alles andere ein Schuss je Runde.</p>';
    /* Fußzeile: Stückzahl wählen und bauen. Die Summe darunter rechnet beim Tippen mit (patchUnit). */
    const kind = ship ? 's' : 'd', k = kind + ':' + id, ui = E.unitInfo(S, p, kind, id), have = (ship ? p.ships[id] : p.def[id]) || 0, q = int(U.ui.qty[k]);
    let foot = '';
    if (!(p.bld.werft > 0)) foot = '<div class="eta">Auf ' + esc(p.name) + ' steht keine Raumwerft.</div>' + (ui.locked ? planFoot(sh.k, id) : '');
    else if (ui.locked) foot = planFoot(sh.k, id);
    else foot = (ui.err && ui.err !== 'Rohstoffe fehlen' ? '<div class="eta">' + ui.err + '</div>' : '<div class="unit-ctl">' + U.qtyCtl(k) +
        '<button class="chip" data-a="qty" data-k="' + k + '" data-d="10"' + (ui.max < 1 ? ' disabled' : '') + '>+10</button>' +
        '<button class="chip" data-a="qty" data-k="' + k + '" data-d="max"' + (ui.max < 1 ? ' disabled' : '') + '>max. ' + num(ui.max) + '</button></div>' +
        '<div class="meta" id="unitSum">' + U.cost(def.cost, p, Math.max(1, q)) + '<span class="t">' + ic('uhr') + U.dur(ui.time * Math.max(1, q)) + '</span></div>' +
        (ui.max < 1 ? '<div class="eta" data-eta="' + def.cost.join(',') + '"></div>' : '')) +
      '<button class="btn wide" id="unitBtn" data-a="produce" data-k="' + kind + '" data-id="' + id + '"' + (ui.err || q < 1 || q > ui.max ? ' disabled' : '') + '>' + (q > 1 ? num(q) + ' Stück bauen' : 'Bauen') + '</button>';
    return { title: def.name, body: U.mstage(id, def.name) + '<p>' + def.desc + '</p><p>' + (have ? 'Auf ' + esc(p.name) + ': ' + num(have) + ' Stück.' : 'Auf ' + esc(p.name) + ' ist keines vorhanden.') + '</p>' + reqLine(p, def.req) +
      '<h3>Werte mit deiner Forschung</h3><table class="tbl"><tbody>' + t + '</tbody></table>' + rf + (ship ? U.x.vetBlock(id) : '') +
      '<h3>Kosten je Stück</h3><div class="meta">' + U.cost(def.cost, p) + '<span class="t">' + ic('uhr') + U.dur(E.unitTime(def, p, S)) + '</span></div>', foot: foot };
  };
  /* Förderung des gewählten Planeten: öffnet sich bei einem Tipp auf die Vorräte in der Kopfzeile */
  SH.prod = function () {
    const S = U.S, p = U.cur(), r = E.rates(S, p, S.t);
    let h = '<table class="tbl"><thead><tr><th></th><th>je Stunde</th><th>Lager fasst</th><th>voll in</th></tr></thead><tbody>';
    for (const k of D.RES) h += '<tr><td><span class="c c-' + k + '">' + ic(k) + D.RES_NAME[k] + '</span></td><td>' + (r.prod[k] >= 0 ? '+' : '−') + num(Math.abs(r.prod[k])) + '</td><td>' + num(r.cap[k]) + '</td><td data-full="' + k + '"></td></tr>';
    h += '<tr><td><span class="c c-en">' + ic('en') + 'Energie</span></td><td colspan="3">' + num(r.enProd) + ' erzeugt, ' + num(r.enUse) + ' gebraucht</td></tr></tbody></table>';
    if (r.extra) h += '<p style="margin-top:10px">Darin steckt der Tribut von ' + (r.extra.n === 1 ? 'einer Tributwelt' : r.extra.n + ' Tributwelten') + ': ' + E.lootText(r.extra) + ' je Stunde.</p>';
    if (r.factor < 1) h += '<p class="err" style="margin-top:10px">Zu wenig Energie: Die Minen laufen nur mit ' + Math.round(r.factor * 100) + ' %. Bau das Solarfeld aus.</p>';
    const full = D.RES.filter(k => p.res[k] >= r.cap[k]);
    if (full.length) h += '<p class="err" style="margin-top:10px">' + full.map(k => D.RES_NAME[k]).join(' und ') + ': Das Lager ist voll, die Förderung steht. Gib Rohstoffe aus oder bau das Lager aus.</p>';
    return { title: 'Förderung auf ' + esc(p.name), body: h, foot: '<button class="btn ghost wide" data-a="jump" data-v="ausbau" data-s="gebaeude">Zu Minen und Lagern</button>' };
  };

  /* ---------- Flaggschiff ---------- */
  SH.flag = function () {
    const S = U.S, p = U.cur(), i = E.flagInfo(S, p), def = D.SHIP.flagg, none = i.state === 'none';
    const lvl = none ? 1 : i.lvl, fm = U.x.flagMult(), withMods = o => o && { a: o.a * fm.a, s: o.s * fm.d, h: o.h * fm.d, lead: o.lead };
    const cur = withMods(E.flagStats(S, lvl)), nx = !none && lvl < D.FLAG.max ? withMods(E.flagStats(S, lvl + 1)) : null;
    const row = (a, b, c) => '<tr><td>' + a + '</td><td>' + b + '</td>' + (nx ? '<td class="okay">' + c + '</td>' : '') + '</tr>';
    const w = i.where, cd = x => '<span class="num" data-cd="' + x + '"></span>';
    const st = none ? '' : i.state === 'bau' ? 'Im Bau, fertig in ' + cd(i.until) + '.' : i.state === 'repair' ? 'Das Wrack wird geborgen. Einsatzbereit in ' + cd(i.until) + '.'
      : w && w.planet ? 'Liegt auf ' + esc(w.planet.name) + '.' : w && w.fleet ? 'Unterwegs: ' + E.MISSION[w.fleet.m] + '.' : 'Unterwegs.';
    let body = U.mstage('flagg', none ? def.name : i.name) + '<p>' + def.desc + '</p>' + (st ? '<p>Stufe ' + lvl + ' von ' + D.FLAG.max + '. ' + st + '</p>' : reqLine(p, def.req)) +
      '<h3>Werte ' + (none ? 'auf Stufe 1' : fm.a > 1 || fm.d > 1 ? 'mit Forschung und Modulen' : 'mit deiner Forschung') + '</h3><table class="tbl">' + (nx ? '<thead><tr><th></th><th>Stufe ' + lvl + '</th><th>Stufe ' + (lvl + 1) + '</th></tr></thead>' : '') + '<tbody>' +
      row('Angriff', num(cur.a), nx && num(nx.a)) + row('Schild', num(cur.s), nx && num(nx.s)) + row('Hülle', num(cur.h), nx && num(nx.h)) +
      row('Führung: Angriff der Flotte', '+' + cur.lead + ' %', nx && '+' + nx.lead + ' %') + '</tbody></table>' +
      '<p style="margin-top:8px">Die Führung gilt für alle Schiffe, die mit dem Flaggschiff fliegen oder neben ihm verteidigen, solange es im Gefecht steht. Fällt es, wird es geborgen und steht nach kurzer Zeit wieder auf der Heimatwelt. Die Stufe bleibt.</p>' +
      (none && !(S.mods && S.mods.length) ? '' : U.x.flagMods()) +
      '<h3>Salven</h3><p>' + Object.keys(def.rf).map(k => def.rf[k] + ' Schüsse gegen ' + (D.SHIP[k] || D.DEF[k]).name).join(', ') + '. Gegen alles andere ein Schuss je Runde.</p>';
    let foot = '';
    if (none) foot = (i.locked ? '' : '<div class="meta">' + U.cost(i.cost, p) + '<span class="t">' + ic('uhr') + U.dur(i.time) + '</span></div>' + (i.err ? '<div class="eta" data-eta="' + i.cost.join(',') + '"></div>' : '')) +
      '<button class="btn wide" data-a="flagBuild"' + (i.err ? ' disabled' : '') + '>In Dienst stellen</button>';
    else {
      const left = i.until - S.t, c = left > 20000 ? E.speedCost(left) : 0;
      if (c) foot = '<button class="btn ghost wide" data-a="flagSpeed"' + (S.relikte < c ? ' disabled' : '') + '>' + (i.state === 'bau' ? 'Sofort fertigstellen' : 'Sofort bergen') + ' <span class="c c-relikte">' + ic('relikte') + c + '</span></button>';
      else if (i.cost) foot = '<div class="meta">' + U.cost(i.cost, p) + '</div>' + (i.err === 'Rohstoffe fehlen' ? '<div class="eta" data-eta="' + i.cost.join(',') + '"></div>' : i.err ? '<div class="eta">' + esc(i.err) + '</div>' : '') +
        '<button class="btn wide" data-a="flagUp"' + (i.err ? ' disabled' : '') + '>Aufrüsten: Stufe ' + (lvl + 1) + '</button>';
      else body += '<p class="okay" style="margin-top:8px">Höchststufe erreicht.</p>';
      foot += '<button class="btn ghost wide" data-a="flagName">Umbenennen</button>';
    }
    return { title: none ? def.name : esc(i.name), body: body, foot: foot };
  };

  /* ---------- Ziel in der Galaxie ---------- */
  function unitTable(units, table, empty) {
    const order = table === D.DEF ? D.DEF_ORDER : D.SHIP_ORDER, rows = order.filter(id => units[id] >= 1).map(id => '<tr><td>' + table[id].name + '</td><td>' + num(units[id]) + '</td></tr>').join('');
    return rows ? '<table class="tbl"><tbody>' + rows + '</tbody></table>' : '<p>' + empty + '</p>';
  }
  function spyBlock(rep) {
    const S = U.S, tot = rep.res[0] + rep.res[1] + rep.res[2];
    return '<h3>Spähbericht von ' + U.clock(rep.t) + '</h3><table class="tbl"><tbody>' +
      D.RES.map((k, i) => '<tr><td><span class="c c-' + k + '">' + ic(k) + D.RES_NAME[k] + '</span></td><td>' + num(rep.res[i]) + '</td></tr>').join('') +
      '<tr><td>' + (rep.boss ? 'Beute bei Sieg (die ganze Ladung)' : 'Beute bei Sieg (die Hälfte)') + '</td><td>' + num(rep.boss ? tot : tot / 2) + '</td></tr></tbody></table>' +
      '<h3>Flotte</h3>' + (rep.ships ? unitTable(rep.ships, D.SHIP, 'Keine Schiffe gesichtet.') : '<p>Unbekannt. Schick mehr Sonden oder verbessere die Sensortechnik.</p>') +
      (rep.boss ? '' : '<h3>Abwehr</h3>' + (rep.def ? unitTable(rep.def, D.DEF, 'Keine Verteidigungsanlagen.') : '<p>Unbekannt. Schick mehr Sonden oder verbessere die Sensortechnik.</p>') +
      (S.t - rep.t > 30 * 60e3 ? '<p style="margin-top:8px">Der Bericht ist älter als eine halbe Stunde. Truppen und Lager wachsen nach.</p>' : ''));
  }
  SH.target = function (sh) {
    const S = U.S, p = U.cur(), t = E.target(S, sh.sys, sh.pos, S.t), ms = E.missionsFor(S, p, t), co = sh.sys + ':' + sh.pos;
    const btn = (m, label, need, cls) => '<button class="btn ' + (cls || '') + ' wide" data-a="sendOpen" data-m="' + m + '"' + (need ? ' disabled' : '') + '>' + label + (need ? ' (' + need + ')' : '') + '</button>';
    const noShips = !Object.keys(p.ships).some(id => p.ships[id] >= 1) ? 'keine Schiffe auf ' + esc(p.name) : '';
    let title, body = '', foot = '';
    const flight = sp => U.dur(E.flightMs(E.dist([p.sys, p.pos], [sh.sys, sh.pos]), sp * (1 + 0.1 * (S.tech.antrieb || 0))));
    if (t.kind === 'tief') {
      title = 'Tiefraum, System ' + sh.sys;
      body = '<p>Expeditionen erkunden fünf Minuten lang den Raum zwischen den Sternen. Sie finden Rohstoffe, Wracks oder Relikte, manchmal aber auch Piraten. Je weiter draußen, desto größer Fund und Risiko.</p>' +
        ((S.tech.astro || 0) < 1 ? '<p class="err">Dafür brauchst du Astrokartografie 1.</p>' : '<p>' + E.expOut(S) + ' von ' + E.expSlots(S) + ' Expeditionen unterwegs.</p>');
      foot = btn('expedition', 'Expedition schicken', (S.tech.astro || 0) < 1 ? 'Astrokartografie fehlt' : noShips);
    } else if (t.kind === 'own') {
      title = esc(t.planet.name) + ' ' + co;
      body = '<p>' + t.info.typeName + ', deine Welt.</p>';
      if (t.planet.id !== p.id) foot = btn('transport', 'Rohstoffe hinbringen', noShips) + btn('stationieren', 'Schiffe verlegen', noShips, 'ghost') + '<button class="btn ghost wide" data-a="planet" data-id="' + t.planet.id + '">Zu diesem Planeten wechseln</button>';
      else body += '<p>Du steuerst gerade diesen Planeten.</p>';
    } else if (t.kind === 'leer') {
      title = sh.pos === K.bossPos ? 'Bossflotte' : 'Schwarm der Stillen';
      body = '<p>Hier ist niemand mehr. Der Verband ist weitergezogen oder zerschlagen.</p>';
      if (S.boss && sh.pos === K.bossPos) foot = '<button class="btn wide" data-a="bossGo">' + esc(S.boss.n) + ' in System ' + S.boss.sys + ' zeigen</button>';
    } else if (t.boss) {
      const b = t.npc, th = U.bossThreat(b), cd = x => '<span class="num" data-cd="' + x + '"></span>', probes = p.ships.sonde || 0;
      title = esc(b.n);
      body = '<p>' + (t.inv ? 'Schwarm der Stillen' : 'Bossflotte') + ' in System ' + sh.sys + ', Stufe ' + t.lvl + '. ' +
        (th === 'none' ? 'Auf ' + esc(p.name) + ' stehen gerade keine Kampfschiffe.' : th === 'easy' ? 'Für die Kampfschiffe auf ' + esc(p.name) + ' zu schaffen.' : th === 'mid' ? 'Etwa so stark wie die Kampfschiffe auf ' + esc(p.name) + '.' : 'Deutlich stärker als die Kampfschiffe auf ' + esc(p.name) + '.') + '</p>' +
        '<table class="tbl"><tbody>' + (t.inv ? '' : '<tr><td>Zieht weiter in</td><td>' + cd(b.moveAt) + '</td></tr><tr><td>Verlässt den Sternenarm in</td><td>' + cd(b.until) + '</td></tr>') +
        '<tr><td>Noch kampffähig</td><td>' + Math.round(E.bossLeft(b) * 100) + ' %</td></tr><tr><td>Belohnung</td><td>Ladung, ein Modul, ' + (t.inv ? b.rel : E.bossRelics(b)) + ' Relikte</td></tr></tbody></table>' +
        '<p style="margin-top:10px">Schäden bleiben zwischen deinen Angriffen bestehen. ' + (t.inv ? 'Der Schwarm bleibt, wo er ist, und schickt Verbände gegen deine Welten, bis du ihn zerschlägst.' : 'Solange eine Flotte von dir im Anflug ist, wartet der Verband auf sie.') + '</p>' +
        (b.spy ? spyBlock(b.spy) : '<p>Noch kein Spähbericht. Ohne ihn fliegst du blind.</p>');
      foot = btn('angriff', 'Angreifen', noShips) +
        '<button class="btn ghost wide" data-a="spyNow" data-n="1"' + (probes < 1 ? ' disabled' : '') + '>' + (probes < 1 ? 'Ausspähen (keine Spähsonde auf ' + esc(p.name) + ')' : 'Ausspähen mit 1 Sonde, ' + flight(D.SHIP.sonde.speed)) + '</button>' +
        (probes >= 3 ? '<button class="btn ghost wide" data-a="spyNow" data-n="3">Ausspähen mit 3 Sonden (genauer)</button>' : '');
    } else if (t.kind === 'npc' && t.npc.v) {
      const x = U.x.vassal(t);
      title = esc(t.npc.n) + ' ' + co; body = x.body; foot = x.foot;
    } else if (t.kind === 'npc') {
      const n = t.npc, th = U.threat(n.k, t.lvl);
      title = esc(n.n) + ' ' + co;
      if (n.k === 'wrack') { body = '<p>Ein verlassener Außenposten. Niemand verteidigt ihn, die Lager sind noch voll. Schick Frachter hin und räum ihn aus.</p>'; foot = btn('angriff', 'Ausräumen', noShips); }
      else {
        body = '<p>' + (n.k === 'pirat' ? 'Piratennest' : n.cap ? 'Hauptwelt, ' + D.FACTION[n.f].name : D.FACTION[n.f].name + '. ' + D.FACTION[n.f].text) + ', Stufe ' + t.lvl + '. ' +
          (th === 'none' ? 'Auf ' + esc(p.name) + ' stehen gerade keine Kampfschiffe.' : th === 'easy' ? 'Für die Kampfschiffe auf ' + esc(p.name) + ' ein leichtes Ziel.' : th === 'mid' ? 'Etwa so stark wie die Kampfschiffe auf ' + esc(p.name) + '.' : 'Deutlich stärker als die Kampfschiffe auf ' + esc(p.name) + '.') + '</p>' +
          (n.f && S.settings.raids !== 'aus' ? '<p>Imperien schlagen nach einem Angriff gern zurück.</p>' : '') + U.x.repNote(n.f) +
          (n.spy ? spyBlock(n.spy) : '<p>Noch kein Spähbericht. Ohne ihn fliegst du blind.</p>');
        const probes = p.ships.sonde || 0;
        foot = btn('angriff', 'Angreifen', noShips) +
          '<button class="btn ghost wide" data-a="spyNow" data-n="1"' + (probes < 1 ? ' disabled' : '') + '>' + (probes < 1 ? 'Ausspähen (keine Spähsonde auf ' + esc(p.name) + ')' : 'Ausspähen mit 1 Sonde, ' + flight(D.SHIP.sonde.speed)) + '</button>' +
          (probes >= 3 ? '<button class="btn ghost wide" data-a="spyNow" data-n="3">Ausspähen mit 3 Sonden (genauer)</button>' : '') +
          (ms.indexOf('eroberung') >= 0 ? btn('eroberung', 'Erobern', noShips || (!(p.ships.siedler >= 1) ? 'kein Siedlerschiff auf ' + esc(p.name) : ''), 'ghost') : '');
      }
    } else {
      title = 'Freier Platz ' + co;
      const P = D.POS[sh.pos], can = S.planets.length < E.maxPlanets(S);
      body = '<p>' + t.info.typeName + ' mit ' + t.info.fields + ' Feldern' + (t.info.trait === 'weit' ? ', besonders weitläufig' : t.info.trait ? ', ' + D.TRAIT[t.info.trait].name.toLowerCase() + ' (' + D.TRAIT[t.info.trait].text + ')' : '') + '.</p>' +
        '<table class="tbl"><tbody><tr><td>Solarenergie</td><td>' + Math.round(P.solar * 100) + ' %</td></tr><tr><td>Helium-3</td><td>' + Math.round(P.he3 * 100) + ' %</td></tr><tr><td>Temperatur</td><td>' + (P.temp > 0 ? '+' : '−') + Math.abs(P.temp) + ' °C</td></tr></tbody></table>' +
        '<p style="margin-top:10px">' + (can ? 'Du kannst hier eine Kolonie gründen. Das Siedlerschiff wird dabei verbraucht.' : 'Für eine weitere Kolonie fehlt Astrokartografie: ' + S.planets.length + ' von ' + E.maxPlanets(S) + ' Planeten ' + (S.planets.length === 1 ? 'ist' : 'sind') + ' belegt.') + '</p>';
      foot = btn('kolonie', 'Kolonie gründen', !can ? 'Astrokartografie fehlt' : !(p.ships.siedler >= 1) ? 'kein Siedlerschiff auf ' + esc(p.name) : '');
    }
    if (t.debris) {
      body += '<h3>Trümmerfeld</h3><p>' + num(t.debris.erz) + ' Erz und ' + num(t.debris.sil) + ' Silikat treiben hier im All.</p>';
      foot += btn('bergung', 'Trümmer bergen', !(p.ships.berger >= 1) ? 'kein Bergungsschiff auf ' + esc(p.name) : '', 'ghost');
    }
    return { title: title, body: body, foot: foot };
  };

  /* ---------- Flotte senden ---------- */
  const CARGO_OK = { transport: 1, stationieren: 1, kolonie: 1 };
  function sendPlan(sh) {
    const S = U.S, p = U.cur(), ships = {}, cargo = {};
    for (const id of D.SHIP_ORDER) { const n = Math.min(p.ships[id] || 0, int(U.ui.qty['f:' + id])); if (n > 0) ships[id] = n; }
    for (const k of D.RES) cargo[k] = int(U.ui.qty['c:' + k]);
    return E.planFleet(S, p, { to: sh.to, m: sh.m, ships: ships, cargo: CARGO_OK[sh.m] ? cargo : null, mode: sh.mode || 'tribut' }, S.t);
  }
  function sendSum(sh, plan) {
    const S = U.S, t = plan.target;
    let h = '';
    if (plan.st && plan.st.count) {
      const total = plan.dur * 2 + (sh.m === 'expedition' ? K.expeditionHold : 0);
      h += '<div class="sum"><div><span>Flugzeit</span><span>' + U.dur(plan.dur) + '</span></div><div><span>Ankunft</span><span>' + U.clock(S.t + plan.dur) + '</span></div>' +
        '<div><span>He-3-Verbrauch</span><span>' + num(plan.fuel) + '</span></div><div><span>' + (sh.m === 'stationieren' || sh.m === 'kolonie' ? 'Laderaum' : 'Zurück um') + '</span><span>' + (sh.m === 'stationieren' || sh.m === 'kolonie' ? num(plan.cap) : U.clock(S.t + total)) + '</span></div>' +
        (sh.m !== 'stationieren' && sh.m !== 'kolonie' ? '<div><span>Laderaum</span><span>' + num(sh.m === 'bergung' ? plan.st.bergCargo : plan.cap) + '</span></div>' : '') + '</div>';
      if (sh.m === 'angriff' && t && t.kind === 'npc' && t.npc.k !== 'wrack') {
        const rep = t.npc.spy;
        if (rep) {
          const loot = (rep.res[0] + rep.res[1] + rep.res[2]) / (rep.boss ? 1 : 2);
          h += '<p style="margin-top:10px">Beute laut Bericht: bis zu ' + num(loot) + (plan.cap < loot ? '. Dein Laderaum fasst davon nur ' + num(plan.cap) + '.' : '.') + '</p>';
          const fc = E.forecast(S, plan.ships, rep);
          if (fc) h += '<p class="' + (fc.win >= 0.99 ? 'okay' : fc.win >= 0.5 ? '' : 'err') + '">Prognose: ' +
            (fc.win >= 0.99 ? 'Sieg, Verluste etwa ' + Math.round(fc.loss * 100) + ' % der Flotte.' : fc.win >= 0.5 ? 'knapp. Sieg in ' + Math.round(fc.win * 7) + ' von 7 Probeläufen.' : fc.win > 0 ? 'Niederlage wahrscheinlich.' : 'Niederlage. Diese Flotte reicht nicht.') + '</p>';
          else h += '<p style="margin-top:6px">Für eine Prognose fehlen Flotte oder Abwehr im Bericht.</p>';
        } else h += '<p style="margin-top:10px">Ohne Spähbericht gibt es keine Prognose.</p>';
      }
      if (sh.m === 'bergung' && t && t.debris) { const tot = t.debris.erz + t.debris.sil; h += '<p style="margin-top:10px">Im Trümmerfeld liegen ' + num(tot) + '. ' + (plan.st.bergCargo >= tot ? 'Das passt in einem Flug.' : 'Die Bergungsschiffe schaffen davon ' + num(plan.st.bergCargo) + '.') + '</p>'; }
    }
    if (!plan.ok) h += '<p class="err" style="margin-top:10px">' + plan.err + '</p>';
    return h;
  }
  U.sendPatch = function () {
    const sh = U.ui.sheet; if (!sh || sh.type !== 'send') return;
    const plan = sendPlan(sh), sum = U.$('#sendSum'), b = U.$('#sendBtn');
    if (sum) sum.innerHTML = sendSum(sh, plan);
    if (b) b.disabled = !plan.ok;
  };
  SH.send = function (sh) {
    const S = U.S, p = U.cur(), t = E.target(S, sh.to[0], sh.to[1], S.t), ms = E.missionsFor(S, p, t);
    if (ms.indexOf(sh.m) < 0) { if (!ms.length) return null; sh.m = ms[0]; }
    const name = t.kind === 'tief' ? 'Tiefraum' : t.kind === 'own' ? esc(t.planet.name) : t.kind === 'npc' ? esc(t.npc.n) : 'Freier Platz';
    let h = '<p>Von ' + esc(p.name) + (t.boss ? ' zu ' + name + ' in System ' + sh.to[0] : ' nach ' + name + ' ' + sh.to[0] + ':' + sh.to[1]) + '.</p>';
    if (ms.length > 1) h += '<div class="chips">' + ms.map(m => '<button class="chip" data-a="sendMission" data-m="' + m + '" aria-pressed="' + (m === sh.m) + '">' + E.MISSION[m] + '</button>').join('') + '</div>';
    const ids = D.SHIP_ORDER.filter(id => p.ships[id] >= 1 && (sh.m !== 'spionage' || id === 'sonde'));
    h += '<h3>Schiffe</h3>';
    if (!ids.length) h += '<p>Auf ' + esc(p.name) + ' steht kein passendes Schiff.</p>';
    for (const id of ids) h += '<div class="row" style="min-height:0;padding:8px 0"><span class="mtile sm">' + U.mthumb(id) + '</span><div class="grow"><div class="ttl" style="font-weight:500">' + D.SHIP[id].name + '</div><div class="sub">' + num(p.ships[id]) + ' vorhanden</div></div>' +
      U.qtyCtl('f:' + id, p.ships[id]) + '</div>';
    if (ids.length > 1) h += '<div class="chips" style="margin-top:10px"><button class="chip" data-a="sendPick" data-v="alle">Alle</button><button class="chip" data-a="sendPick" data-v="kampf">Kampfschiffe und Frachter</button><button class="chip" data-a="sendPick" data-v="keine">Keine</button></div>';
    if (ids.length > 1 && sh.m !== 'spionage') h += U.x.sendTpl();
    h += U.x.sendExtra(sh, t);
    if (CARGO_OK[sh.m]) {
      h += '<h3>Fracht</h3><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + D.RES.map(k =>
        '<div class="field"><label for="q-c-' + k + '"><span class="c c-' + k + '">' + ic(k) + D.RES_SHORT[k] + '</span></label><input id="q-c-' + k + '" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-q="c:' + k + '" value="' + esc(U.ui.qty['c:' + k] || '') + '" placeholder="0"></div>').join('') +
        '</div><div class="cargo-max">' + D.RES.map(k => '<button class="chip" data-a="cargoMax" data-k="' + k + '" aria-label="So viel ' + D.RES_NAME[k] + ' wie möglich laden">max</button>').join('') + '</div>' +
        '<div class="chips" style="margin-top:10px"><button class="chip" data-a="cargoAll">Alles: so viel wie möglich</button><button class="chip" data-a="cargoNone">Leer</button></div>';
    }
    const plan = sendPlan(sh);
    h += '<div id="sendSum">' + sendSum(sh, plan) + '</div>';
    return { title: E.MISSION[sh.m], body: h, foot: '<button id="sendBtn" class="btn wide" data-a="sendGo"' + (plan.ok ? '' : ' disabled') + '>' + (sh.rep && U.x.canRepeat(sh) ? 'Dauerauftrag starten' : 'Flotte starten') + '</button>' };
  };
  function presetFleet(m, to) {
    const S = U.S, p = U.cur(), q = U.ui.qty;
    for (const k in q) if (k.indexOf('f:') === 0 || k.indexOf('c:') === 0) delete q[k];
    const set = (id, n) => { n = Math.min(p.ships[id] || 0, n); if (n > 0) q['f:' + id] = String(n); };
    const combat = () => { for (const id of D.SHIP_ORDER) if (D.SHIP[id].a >= 40 && id !== 'siedler') set(id, 1e9); };
    const haul = () => { set('kurier', 1e9); set('frachter', 1e9); };
    if (m === 'angriff') { combat(); haul(); }
    else if (m === 'eroberung') { combat(); haul(); set('siedler', 1); }
    else if (m === 'spionage') set('sonde', 1);
    else if (m === 'kolonie') set('siedler', 1);
    else if (m === 'bergung') { const d = S.debris[to[0] + ':' + to[1]], one = D.SHIP.berger.cargo * (1 + 0.08 * (S.tech.hyper || 0)); set('berger', d ? Math.ceil((d.erz + d.sil) / one) : 1); }
    else if (m === 'expedition') { combat(); haul(); }
    else if (m === 'transport') haul();
  }

  /* ---------- Nachricht mit Kampf- oder Spähbericht ---------- */
  function battleBlock(d) {
    const r = d.r, mine = d.defend ? 'def' : 'att';
    const tbl = (before, after, table) => {
      const order = table === D.DEF ? D.DEF_ORDER : D.SHIP_ORDER, rows = order.filter(id => before[id] >= 1).map(id => {
        const a = after[id] || 0, lost = before[id] - a;
        return '<tr><td>' + table[id].name + '</td><td>' + num(before[id]) + '</td><td' + (lost > 0 ? ' class="loss"' : '') + '>' + num(a) + '</td></tr>';
      }).join('');
      return rows ? '<table class="tbl"><thead><tr><th></th><th>vorher</th><th>danach</th></tr></thead><tbody>' + rows + '</tbody></table>' : '';
    };
    const attT = tbl(r.att.before, r.att.after, D.SHIP), defS = tbl(r.def.ships.before, r.def.ships.after, D.SHIP), defD = tbl(r.def.def.before, r.def.def.after, D.DEF);
    let h = '<h3>' + (mine === 'att' ? 'Deine Flotte' : 'Angreifer: ' + esc(d.name)) + '</h3>' + attT;
    h += '<h3>' + (mine === 'def' ? 'Deine Verteidigung' : 'Verteidiger: ' + esc(d.name)) + '</h3>' + (defS || defD ? defS + defD : '<p>Niemand hat sich gewehrt.</p>');
    if (defD) h += '<p style="margin-top:6px">Ein Teil der zerstörten Anlagen wurde nach dem Kampf repariert.</p>';
    if (d.fixed) h += '<p style="margin-top:6px" class="okay">Feldreparatur: ' + U.unitList(d.fixed, D.SHIP) + ' wieder einsatzbereit.</p>';
    if (r.rounds) h += '<p style="margin-top:6px">Der Kampf ging über ' + r.rounds + (r.rounds === 1 ? ' Runde.' : ' Runden.') + '</p>';
    if (d.loot) h += '<h3>' + (d.defend ? 'Verlorene Rohstoffe' : 'Beute') + '</h3><div class="meta">' + U.gain(d.loot) + '</div>';
    if (d.relikte) h += '<div class="meta" style="margin-top:6px"><span class="c c-relikte">' + ic('relikte') + d.relikte + (d.relikte === 1 ? ' Relikt gefunden' : ' Relikte gefunden') + '</span></div>';
    const dc = d.dco || d.co;
    if (d.debris && d.debris.erz + d.debris.sil > 0) h += '<h3>Trümmerfeld</h3><p>' + num(d.debris.erz) + ' Erz und ' + num(d.debris.sil) + ' Silikat treiben jetzt bei ' + dc[0] + ':' + dc[1] + '.</p>';
    return h;
  }
  SH.msg = function (sh) {
    const S = U.S, m = S.msgs.find(x => x.id === sh.id);
    if (!m) return null;
    const d = m.data || {}, p = U.cur();
    let body = (m.body ? '<p>' + esc(m.body) + '</p>' : '') + '<p class="num">' + U.clock(m.t) + '</p>', foot = '';
    if (d.kind === 'digest' && Array.isArray(d.items)) {      // Schichtbericht: was während der Abwesenheit ohne Folgen geschah, gleiche Meldungen zusammengezählt
      const fin = x => typeof x === 'number' && isFinite(x);
      const when = i => (!fin(i.t0) || !fin(i.t1) ? '' : i.n > 2 ? U.clock(i.t0) + ' bis ' + U.clock(i.t1) : i.n === 2 ? U.clock(i.t0) + ', ' + U.clock(i.t1) : U.clock(i.t0));
      body = '<p>Das geschah, während du weg warst' + (fin(d.from) && fin(d.to) ? ', von ' + U.clock(d.from) + ' bis ' + U.clock(d.to) + ' Uhr' : '') + '. Nichts davon braucht eine Entscheidung.</p><div class="dg">' +
        d.items.filter(i => i && typeof i === 'object').map(i => '<div class="dg-i"><span class="dg-n num">' + (i.n > 1 ? esc(i.n) + '×' : '') + '</span><div class="grow"><div class="ttl">' + esc(i.title || '') + '</div>' +
          (i.text ? '<div class="sub">' + esc(i.text) + '</div>' : '') + '<div class="when">' + when(i) + '</div></div></div>').join('') + '</div>';
    } else if (d.kind === 'battle') {
      body = U.kampfHtml(m) + body + battleBlock(d) + U.x.msgBody(d);
      if (!d.exp && !d.defend && S.npc[d.co[0] + ':' + d.co[1]] && !S.npc[d.co[0] + ':' + d.co[1]].v) foot += '<button class="btn wide" data-a="sendTo" data-s="' + d.co[0] + '" data-p="' + d.co[1] + '" data-m="angriff">Erneut angreifen</button>';
      const bossHere = d.boss && S.boss && S.boss.id === d.boss, dc = d.dco || (d.exp ? null : d.co);
      if (bossHere) foot += '<button class="btn wide" data-a="sendTo" data-s="' + S.boss.sys + '" data-p="' + K.bossPos + '" data-m="angriff">Erneut angreifen</button>';
      if (dc && S.debris[dc[0] + ':' + dc[1]]) foot += '<button class="btn ghost wide" data-a="sendTo" data-s="' + dc[0] + '" data-p="' + dc[1] + '" data-m="bergung"' + (p.ships.berger >= 1 ? '' : ' disabled') + '>Trümmer bergen' + (p.ships.berger >= 1 ? '' : ' (kein Bergungsschiff)') + '</button>';
    } else if (d.kind === 'spy') {
      body += spyBlock(d.rep);
      if (d.boss ? S.boss && S.boss.id === d.boss : S.npc[d.co[0] + ':' + d.co[1]]) foot += '<button class="btn wide" data-a="sendTo" data-s="' + (d.boss ? S.boss.sys : d.co[0]) + '" data-p="' + d.co[1] + '" data-m="angriff">Angreifen</button>';
    } else if (d.kind === 'raid') {                    // Warnung vor einem Angriff: solange er noch anfliegt, führt sie zum Lagebild
      const q = E.planet(S, d.pid);
      if (q && E.raidsOn(S, q).length) foot += '<button class="btn wide" data-a="evade" data-pid="' + q.id + '">Lage ansehen</button>';
    } else if (d.kind === 'boss') {
      if (S.boss) foot += '<button class="btn wide" data-a="bossGo">' + esc(S.boss.n) + ' in System ' + S.boss.sys + ' zeigen</button>';
    } else if (d.kind === 'exp') {
      if (d.got) body += '<h3>Fund</h3><div class="meta">' + U.gain(d.got) + '</div>';
      if (d.ships) body += '<h3>Geborgene Schiffe</h3><p>' + U.unitList(d.ships, D.SHIP) + '</p>';
      if (d.lost && Object.keys(d.lost).length) body += '<h3>Verluste</h3><p class="err">' + U.unitList(d.lost, D.SHIP) + '</p>';
      if (d.relikte) body += '<div class="meta"><span class="c c-relikte">' + ic('relikte') + d.relikte + (d.relikte === 1 ? ' Relikt' : ' Relikte') + '</span></div>';
    }
    foot += U.x.msgFoot(d);
    foot += '<button class="btn ghost wide" data-a="delMsg" data-id="' + m.id + '">Nachricht löschen</button>';
    return { title: esc(m.title), body: '<div class="textblock">' + body + '</div>', foot: foot };
  };

  /* ================= Aktionen ================= */
  const go = (view, more) => { U.ui.view = view; if (more !== undefined) U.ui.more = more; };
  A.tab = d => {
    if (U.ui.view === d.v) { if (d.v === 'mehr') U.ui.more = null; U._view = ''; }       // noch einmal auf denselben Reiter: zurück nach oben
    U.ui.view = d.v; U.ui.sheet = null;
  };
  A.sub = d => { U.ui.sub = d.v; };
  A.more = d => { U.ui.more = d.v || null; U.ui.msgAll = false; };
  A.go = d => { go('mehr', d.v); U.ui.sheet = null; };
  /* Schließen führt zum Blatt davor zurück, wenn es eines gab (Nachricht aus „Während du weg warst“ geöffnet) */
  A.close = () => { const sh = U.ui.sheet; if (sh && sh.type === 'welcome') U.S.intro = false; U.ui.sheet = sh && sh.back ? sh.back : null; };
  A.closeBack = A.close;
  A.startGame = () => { U.S.intro = false; U.ui.sheet = null; U.save(); };
  A.planets = () => { U.ui.sheet = { type: 'planets' }; };
  /* Vom Leitstand aus (Mehr, Imperium) bleibt man beim Wechsel über die Kopfzeile dort; ein Tipp auf den Kartenkopf (data-go) führt zum Planeten */
  A.planet = d => { U.ui.pid = +d.id; U.ui.sheet = null; if (U.ui.uopen) { U.ui.qty[U.ui.uopen] = ''; U.ui.uopen = null; } if (U.ui.view === 'mehr' && (d.go || U.ui.more !== 'imperium')) go('basis', null); };
  A.rename = () => { const p = U.cur(); U.ui.sheet = { type: 'text', title: 'Planet umbenennen', label: 'Name des Planeten', value: p.name, what: 'planet' }; };
  A.renameMe = () => { U.ui.sheet = { type: 'text', title: 'Kommandant', label: 'Dein Name in der Rangliste', value: U.S.name, what: 'me' }; };
  A.textOk = () => {
    const sh = U.ui.sheet, v = String(sh.value || '').trim().slice(0, 22);
    if (v) { if (sh.what === 'planet') U.cur().name = v; else if (sh.what === 'flag') E.flagRename(U.S, v); else U.S.name = v; }
    U.ui.sheet = sh.what === 'flag' ? { type: 'flag' } : null; U.save();
  };
  /* Flaggschiff */
  A.flagOpen = () => { U.ui.sheet = { type: 'flag' }; };
  A.flagBuild = () => { const r = E.flagBuild(U.S, U.cur()); if (say(r)) { U.toast('Flaggschiff im Bau, fertig in ' + U.dur(r.time)); U.sfx('tap'); U.save(); } };
  A.flagUp = () => { const r = E.flagUpgrade(U.S, U.cur()); if (say(r)) { U.toast(U.S.flag.name + ' ist jetzt Stufe ' + r.lvl); U.sfx('done'); U.save(); } };
  A.flagSpeed = () => { if (say(E.flagSpeed(U.S))) { U.sfx('coin'); U.save(); } };
  A.flagName = () => { U.ui.sheet = { type: 'text', title: 'Flaggschiff umbenennen', label: 'Name des Flaggschiffs', value: U.S.flag.name, what: 'flag' }; };
  /* Bossflotte: zeigt sie auf der Karte und öffnet sie als Ziel */
  A.foeGo = d => { U.ui.view = 'galaxie'; U.ui.more = null; U.ui.gsys = +d.s; U.ui.sheet = { type: 'target', sys: +d.s, pos: +d.p }; };
  A.music = d => { U.S.settings.music = d.v === 'an'; U.save(); if (U.musicSync) U.musicSync(); };
  A.bossGo = () => { const b = U.S.boss; if (!b) { U.ui.sheet = null; return; } U.ui.view = 'galaxie'; U.ui.more = null; U.ui.gsys = b.sys; U.ui.sheet = { type: 'target', sys: b.sys, pos: K.bossPos }; };

  /* Bauplan: ein Ziel merken, für das noch Voraussetzungen fehlen. Wird das Ziel selbst gebaut, ist der Plan erledigt. */
  const planHit = (k, id) => { const pl = U.S.plan; if (pl && pl.k === k && pl.id === id) E.planClear(U.S); };
  A.planSet = d => {
    const S = U.S, on = S.plan && S.plan.k === d.k && S.plan.id === d.id;
    if (on) { E.planClear(S); U.toast('Bauplan gelöst'); }
    else if (say(E.planSet(S, d.k, d.id))) { const pi = E.planInfo(S, U.cur()); U.toast(pi.done ? 'Bauplan gemerkt. Dafür fehlt nichts mehr.' : 'Bauplan gemerkt: ' + (pi.steps.length === 1 ? 'es fehlt ' : 'es fehlen ') + U.planWhat(pi)); U.sfx('tap'); }
    if (U.ui.sheet && U.ui.sheet.type === 'info') U.ui.sheet = null;
    U.save();
  };
  A.planClear = () => { E.planClear(U.S); U.save(); };
  A.planGo = () => {                                    // dorthin, wo es weitergeht: zum ersten Schritt, der sich beginnen lässt, sonst zum Ziel
    const pi = E.planInfo(U.S, U.cur()); if (!pi) return;
    const next = pi.steps.find(st => st.open) || pi.steps.find(st => !st.run) || pi.steps[0];
    U.ui.view = 'ausbau'; U.ui.sub = next ? (next.k === 'tech' ? 'forschung' : 'gebaeude') : U.PLAN_TAB[pi.k]; U.ui.more = null; U.ui.sheet = null;
  };
  /* data-pid: die Aktion gilt für diesen Planeten statt für den gewählten (Leitstand) */
  const at = d => (d.pid && E.planet(U.S, +d.pid)) || U.cur();
  A.build = d => { const p = at(d); if (say(E.build(U.S, p, d.id))) { if (p === U.cur()) planHit('bld', d.id); U.sfx('tap'); } };
  A.cancelBuild = d => { say(E.cancelBuild(U.S, at(d), +d.i)); };
  A.pbld = d => { U.ui.sheet = { type: 'pbld', pid: +d.pid }; };
  A.collect = d => { U.ui.sheet = { type: 'collect', pid: +d.pid }; };
  A.collectGo = d => {
    const t = E.planet(U.S, +d.pid), r = t && E.collect(U.S, t);
    if (say(r)) { U.toast((r.sent === 1 ? 'Ein Transport ist' : r.sent + ' Transporte sind') + ' unterwegs nach ' + t.name); U.ui.sheet = null; U.sfx('launch'); U.save(); }
  };
  /* Lagebild öffnen: ohne data-pid für den Planeten, den der nächste Angriff trifft (Alarmleiste). Die Prognose wird hier einmal gerechnet,
     nicht bei jedem Zeichnen: Probeläufe würfeln, und ein wechselndes Ergebnis ließe das Blatt flackern. */
  A.evade = d => {
    const S = U.S, p = E.planet(S, d.pid ? +d.pid : (U.hostile()[0] || {}).tpid);
    if (!p) return;
    const f = E.raidsOn(S, p)[0], haul = E.evadePlan(S, p, 'fracht').ships, sh = { type: 'evade', pid: p.id, mode: 'alle', fc: null };
    if (f && (S.tech.spio || 0) >= 2) sh.fc = { stay: E.raidForecast(S, p, f, null), fracht: E.raidForecast(S, p, f, haul), alle: E.raidForecast(S, p, f, p.ships) };
    if (sh.fc && sh.fc.stay.hold >= 0.5 && Object.keys(haul).length) sh.mode = 'fracht';        // hält die Verteidigung, reicht es, die Fracht in Sicherheit zu bringen
    U.ui.sheet = sh;
  };
  A.evadeMode = d => { if (U.ui.sheet) U.ui.sheet.mode = d.v; };
  A.evadeDef = d => { A.planet({ id: d.pid, go: 1 }); U.ui.view = 'ausbau'; U.ui.sub = 'abwehr'; U.ui.more = null; };      // zum angegriffenen Planeten wechseln, dort in die Abwehr
  A.evadeGo = () => {
    const sh = U.ui.sheet, p = sh && E.planet(U.S, sh.pid), r = p && E.evade(U.S, p, sh.mode);
    if (say(r)) { const n = Object.keys(r.plan.ships).reduce((a, id) => a + r.plan.ships[id], 0); U.toast((n === 1 ? 'Ein Schiff weicht' : num(n) + ' Schiffe weichen') + ' aus, zurück in ' + U.dur(2 * r.plan.dur)); U.ui.sheet = null; U.sfx('launch'); U.save(); }
  };
  A.research = d => { if (say(E.research(U.S, U.cur(), d.id))) { planHit('tech', d.id); U.sfx('tap'); } };
  A.cancelResearch = d => { say(E.cancelResearch(U.S, +d.i)); };
  A.cancelUnit = d => { say(E.cancelProduce(U.S, U.cur(), +d.i)); };
  A.speed = d => { say(E.speedUp(U.S, d.k, at(d))); };
  A.qty = d => {
    const p = U.cur(), k = d.k, q = U.ui.qty;
    let max = 9999;
    if (k.indexOf('f:') === 0) max = p.ships[k.slice(2)] || 0;
    else if (k.indexOf('s:') === 0 || k.indexOf('d:') === 0) max = E.unitInfo(U.S, p, k[0], k.slice(2)).max;
    const v = d.d === 'max' ? max : Math.max(0, Math.min(max, int(q[k]) + Number(d.d)));
    q[k] = v ? String(v) : '';
    if (!v && U.ui.uopen === k && !U.ui.sheet) U.ui.uopen = null;       // in der Liste bis auf null heruntergezählt: Zeile klappt zu
  };
  /* Werft und Abwehr: gleich in der Liste bauen. „+“ und „max“ öffnen die Zeile mit Stückzahl und Bauknopf; offen ist immer nur eine. */
  const unitOpen = k => {
    const ui = U.ui;
    if (ui.uopen !== k) { if (ui.uopen) ui.qty[ui.uopen] = ''; ui.qty[k] = ''; }
    ui.uopen = k; U._reveal = '.row.unit.open';
    return E.unitInfo(U.S, U.cur(), k[0], k.slice(2)).max;
  };
  A.uadd = d => { const max = unitOpen(d.k), v = Math.min(max, int(U.ui.qty[d.k]) + 1); U.ui.qty[d.k] = v ? String(v) : ''; if (!v) U.ui.uopen = null; };
  A.umax = d => { const max = unitOpen(d.k); U.ui.qty[d.k] = max >= 1 ? String(max) : ''; if (max < 1) U.ui.uopen = null; };
  A.produce = d => {
    const k = d.k + ':' + d.id, n = int(U.ui.qty[k]);
    if (say(E.produce(U.S, U.cur(), d.k, d.id, n))) { U.ui.qty[k] = ''; U.ui.uopen = null; U.ui.sheet = null; planHit(d.k === 's' ? 'ship' : 'def', d.id); U.toast(num(n) + '× ' + E.unitDef(d.k, d.id).name + ' in Auftrag'); U.sfx('tap'); }
  };
  A.prodOpen = () => { U.ui.sheet = { type: 'prod' }; };
  A.legend = () => { U.ui.legend = !U.ui.legend; };
  A.mapMark = d => {                                  // Zeichen der Karte ein- und ausblenden; die Wahl bleibt im Spielstand
    const S = U.S, m = S.settings.marks && typeof S.settings.marks === 'object' ? S.settings.marks : (S.settings.marks = {});
    if (['trm', 'beute', 'welt'].indexOf(d.v) >= 0) { m[d.v] = !U.markOn(d.v); U.save(); }
  };
  A.msgAll = () => { U.ui.msgAll = true; };
  /* Belohnung abholen: Sie geht ins Lager des gewählten Planeten. Passt sie dort nicht hinein, fragt ein Blatt, wohin damit. */
  /* what: 'mission', 'daily' (i = Platz in der Liste) oder 'con' (i = Nummer des Kontrakts) */
  const conIdx = id => E.contracts(U.S).findIndex(x => x.c.id === id);
  const rewardOf = sh => {
    if (sh.what === 'daily') { const d = E.dailyState(U.S)[sh.i]; return d && d.done && !d.t.claimed ? d.r : null; }
    if (sh.what === 'con') { const x = E.contracts(U.S)[conIdx(sh.i)]; return x && x.done ? x.c.r : null; }
    const m = E.missionState(U.S); return m && m.done ? m.m.r : null;
  };
  function claimAt(what, i, p) {
    const r = what === 'daily' ? E.claimDaily(U.S, p, i) : what === 'con' ? E.contractClaim(U.S, p, conIdx(i)) : E.claimMission(U.S, p);
    if (say(r)) { U.toast('Belohnung im Lager von ' + p.name + U.meritText(r.merit)); U.meritSfx(r.merit); U.save(); }
    return !!(r && r.ok);
  }
  function claimAsk(what, i) {
    const r = rewardOf({ what: what, i: i }), p = U.cur();
    if (r && !E.rewardFit(U.S, p, r).ok) U.ui.sheet = { type: 'claim', what: what, i: i };
    else claimAt(what, i, p);
  }
  U.claimAsk = claimAsk;
  A.claim = () => claimAsk('mission', 0);
  A.claimDaily = d => claimAsk('daily', +d.i);
  A.claimAt = d => { const sh = U.ui.sheet, p = E.planet(U.S, +d.pid); if (sh && sh.type === 'claim' && p && claimAt(sh.what, sh.i, p)) U.ui.sheet = null; };
  U.overText = o => D.RES.filter(k => o[k]).map(k => num(o[k]) + ' ' + D.RES_NAME[k]).join(', ');
  SH.claim = function (sh) {
    const S = U.S, r = rewardOf(sh), cur = U.cur();
    if (!r) return null;
    const here = E.rewardFit(S, cur, r);
    const rows = S.planets.map(p => ({ p: p, f: E.rewardFit(S, p, r) })).sort((a, b) => (b.f.ok ? 1 : 0) - (a.f.ok ? 1 : 0));      // wo sie passt, zuerst
    let h = '<p>Die Belohnung passt nicht ganz ins Lager von ' + esc(cur.name) + '. Zu viel wären ' + U.overText(here.over) + '.</p>' +
      '<div class="meta" style="margin-top:8px">' + U.gain(r) + '</div>' +
      '<p class="note" style="margin-top:8px">Was über das Lager hinausgeht, bleibt erhalten. Die Förderung dieses Rohstoffs steht dort aber still, bis wieder Platz ist.' +
      (r.ships ? ' Die Schiffe aus der Belohnung landen auf demselben Planeten.' : '') + '</p><h3>' + (rows.length > 1 ? 'Wohin damit?' : 'Trotzdem abholen?') + '</h3>';
    for (const x of rows) h += '<button class="row tap" data-a="claimAt" data-pid="' + x.p.id + '"><span class="pd t-' + D.POS[x.p.pos].type + (x.p.id === cur.id ? ' o-own' : '') + '"></span><span class="grow"><span class="ttl">' + esc(x.p.name) +
      ' <span class="lv">' + x.p.sys + ':' + x.p.pos + (x.p.id === cur.id ? ', gewählt' : '') + '</span></span>' +
      '<span class="sub ' + (x.f.ok ? 'fit' : 'warn') + '" style="display:block">' + (x.f.ok ? 'Passt ins Lager' : 'Zu voll für ' + U.overText(x.f.over)) + '</span></span>' + ic('chev', 'go') + '</button>';
    h += '<p class="note" style="margin-top:12px">' + (sh.what === 'daily' ? 'Tagesaufträge verfallen um Mitternacht, hol die Belohnung also vorher ab.' : 'Die Belohnung läuft nicht weg: Du kannst auch erst Rohstoffe ausgeben oder das Lager ausbauen.') + '</p>';
    return { title: 'Lager zu voll', body: h };
  };
  A.info = d => {
    U.ui.sheet = d.id === 'flagg' ? { type: 'flag' } : { type: 'info', k: d.k, id: d.id };
    if (d.id !== 'flagg' && (d.k === 'ship' || d.k === 'def')) {         // Stückzahl im Blatt: die aus der Liste übernehmen, sonst mit einem Stück anfangen, wenn es dafür reicht
      const kind = d.k === 'ship' ? 's' : 'd', k = kind + ':' + d.id, i = E.unitInfo(U.S, U.cur(), kind, d.id), keep = U.ui.uopen === k && int(U.ui.qty[k]) > 0;
      if (U.ui.uopen && U.ui.uopen !== k) U.ui.qty[U.ui.uopen] = '';
      if (!keep) U.ui.qty[k] = !i.err && i.max >= 1 ? '1' : '';
    }
    U.ui.uopen = null;                                                    // die Liste darunter klappt zu, es gibt die Stückzahl nur einmal
  };
  A.missionGo = () => { const m = E.missionState(U.S); if (!m) return; const g = U.MGO[m.m.c[0]]; U.ui.view = g[0]; if (g[1]) U.ui.sub = g[1]; U.ui.more = null; if (g[0] === 'galaxie') U.ui.gview = 'system'; };

  A.gsys = d => { U.ui.gsys = d.v ? +d.v : Math.max(1, Math.min(K.systems, U.ui.gsys + Number(d.d))); };
  A.target = d => { U.ui.sheet = { type: 'target', sys: +d.s, pos: +d.p }; };
  A.sendOpen = d => { const sh = U.ui.sheet, to = [sh.sys, sh.pos]; presetFleet(d.m, to); U.ui.sheet = { type: 'send', to: to, m: d.m }; };
  A.sendTo = d => { const to = [+d.s, +d.p]; presetFleet(d.m, to); U.ui.sheet = { type: 'send', to: to, m: d.m }; };
  A.sendMission = d => { const sh = U.ui.sheet; sh.m = d.m; presetFleet(d.m, sh.to); };
  A.sendPick = d => {
    const p = U.cur(), q = U.ui.qty, sh = U.ui.sheet;
    for (const id of D.SHIP_ORDER) {
      const have = p.ships[id] || 0; let n = 0;
      if (d.v === 'alle') n = have;
      else if (d.v === 'kampf') n = (D.SHIP[id].a >= 40 && id !== 'siedler') || id === 'kurier' || id === 'frachter' ? have : 0;
      if (sh.m === 'spionage' && id !== 'sonde') n = 0;
      q['f:' + id] = n ? String(n) : '';
    }
  };
  A.cargoAll = () => {
    const p = U.cur(), q = U.ui.qty, sh = U.ui.sheet;
    for (const k of D.RES) q['c:' + k] = '';
    const plan = sendPlan(sh);
    let room = plan.cap || 0;
    const he3Free = Math.max(0, Math.floor(p.res.he3) - (plan.fuel || 0));
    for (const k of D.RES) { const n = Math.min(room, k === 'he3' ? he3Free : Math.floor(p.res[k])); q['c:' + k] = n > 0 ? String(n) : ''; room -= n; }
  };
  A.cargoNone = () => { for (const k of D.RES) U.ui.qty['c:' + k] = ''; };
  /* Einen Rohstoff auffüllen: so viel, wie im Lager liegt und neben der übrigen Fracht noch in den Laderaum passt */
  A.cargoMax = d => {
    const p = U.cur(), q = U.ui.qty, sh = U.ui.sheet, k = d.k;
    q['c:' + k] = '';
    const plan = sendPlan(sh), used = D.RES.reduce((a, r) => a + (r === k ? 0 : int(q['c:' + r])), 0), room = Math.max(0, (plan.cap || 0) - used);
    const have = k === 'he3' ? Math.max(0, Math.floor(p.res.he3) - (plan.fuel || 0)) : Math.floor(p.res[k]);
    const n = Math.min(room, have);
    q['c:' + k] = n > 0 ? String(n) : '';
    if (!n) U.toast(!(plan.cap > 0) ? 'Wähle zuerst Schiffe mit Laderaum' : room <= 0 ? 'Der Laderaum ist schon voll. Leere erst ein anderes Feld.' : 'Davon liegt nichts frei im Lager von ' + p.name, true);
  };
  A.sendGo = () => {
    const sh = U.ui.sheet, plan = sendPlan(sh);
    if (!plan.ok) { U.toast(plan.err, true); return; }
    const rep = sh.rep && U.x.canRepeat(sh), o = { to: sh.to, m: sh.m, ships: plan.ships, cargo: plan.cargo, mode: sh.mode || 'tribut', pause: sh.pause || 0 };
    const r = rep ? E.orderCreate(U.S, U.cur(), o) : E.sendFleet(U.S, U.cur(), o);
    if (say(r)) { U.toast(E.MISSION[sh.m] + ': ' + (rep ? 'Dauerauftrag läuft' : 'Flotte gestartet') + ', Ankunft in ' + U.dur(plan.dur)); U.ui.sheet = null; U.sfx('launch'); U.save(); }
  };
  A.spyNow = d => {
    const sh = U.ui.sheet, r = E.sendFleet(U.S, U.cur(), { to: [sh.sys, sh.pos], m: 'spionage', ships: { sonde: +d.n } });
    if (say(r)) { U.toast('Sonde unterwegs, Bericht in ' + U.dur(r.fleet.dur)); U.ui.sheet = null; U.sfx('launch'); }
  };
  A.recall = d => { if (say(E.recall(U.S, +d.id))) U.toast('Flotte kehrt um'); };

  A.msg = d => {
    const m = U.S.msgs.find(x => x.id === +d.id), from = d.back && U.ui.sheet && U.ui.sheet.type === 'away' ? U.ui.sheet : null;
    if (m) { U.kampfOpen(m, !m.read); m.read = true; U.ui.sheet = { type: 'msg', id: m.id }; if (from) U.ui.sheet.back = from; }
  };
  A.kampfPlay = () => { U.kampfStart(); };
  A.kampfSkip = () => { U.kampfSkip(); };
  A.gview = d => { U.ui.gview = d.v; };
  A.techView = d => { U.S.settings.forschung = d.v; U.save(); };
  A.sound = d => { U.S.settings.sound = d.v === 'an'; U.save(); if (d.v === 'an') U.sfx('done'); else U.sfxStop(); };
  A.orbitTap = (d, el, e) => { const pos = U.orbitTap(el, e); if (pos) U.ui.sheet = { type: 'target', sys: U.ui.gsys, pos: pos }; };
  A.hire = d => { const r = E.hireOfficer(U.S, d.id); if (say(r)) { U.sfx('coin'); U.toast(D.OFFICER[d.id].name + (r.rank === 1 ? ' ist jetzt im Dienst' : ' ist jetzt Rang ' + r.rank)); U.save(); } };
  A.mapTap = (d, el, e) => { U.mapTap(el, e); };
  A.jump = d => { U.ui.view = d.v; U.ui.more = null; U.ui.sheet = null; if (d.s) U.ui.sub = d.s; if (d.g) U.ui.gview = d.g; };
  A.filter = d => { U.ui.filter = d.v; };
  /* Nachrichten löschen, mit kurzer Frist zum Zurückholen: Wer wischt, löscht auch einmal die falsche. Ein Eintrag hält eine oder viele Nachrichten. */
  U.undos = [];
  let undoNo = 0;
  function drop(ids, text) {
    const S = U.S, now = Date.now(), hit = {}, gone = [];
    for (const id of ids) hit[id] = 1;
    S.msgs = S.msgs.filter(m => (hit[m.id] ? (gone.push(m), false) : true));
    if (!gone.length) return 0;
    const key = ++undoNo;
    U.undos = U.undos.filter(u => now - u.t < 20000).slice(-5); U.undos.push({ key: key, ms: gone, t: now });
    if (hit[U.ui.swOpen]) U.ui.swOpen = null;
    U.toast(text(gone.length), false, 0, { a: 'undoMsg', label: 'Rückgängig', ms: gone.length > 1 ? 10000 : 6000 }).dataset.id = key;      // wer alles auf einmal löscht, bekommt mehr Zeit, es sich anders zu überlegen
    return gone.length;
  }
  U.delMsg = id => drop([id], () => 'Nachricht gelöscht') > 0;
  A.delMsg = d => { const sh = U.ui.sheet; U.delMsg(+d.id); U.ui.sheet = sh && sh.back ? sh.back : null; };
  /* „Leeren“ in der Kopfzeile: alles, was die Liste mit dem gewählten Filter zeigt */
  const FILTER_N = { kampf: ['Kampfbericht', 'Kampfberichte'], flotte: ['Flottenmeldung', 'Flottenmeldungen'], ereignis: ['Ereignis', 'Ereignisse'] };
  A.delAll = () => {
    const f = U.ui.filter, w = FILTER_N[f] || ['Nachricht', 'Nachrichten'];
    drop(U.S.msgs.filter(m => f === 'alle' || U.msgCat(m) === f).map(m => m.id), n => n + ' ' + w[n === 1 ? 0 : 1] + ' gelöscht');
    U.ui.msgAll = false; U.sfx('tap');
  };
  A.undoMsg = (d, el) => {
    const S = U.S, k = U.undos.findIndex(u => u.key === +d.id), u = k >= 0 ? U.undos.splice(k, 1)[0] : null;
    if (u) {                                              // zurück an ihren Platz: Die Liste ist nach Nummer geordnet, die neueste zuerst
      const have = {};
      for (const m of S.msgs) have[m.id] = 1;
      S.msgs = S.msgs.concat(u.ms.filter(m => !have[m.id])).sort((a, b) => b.id - a.id);
    }
    if (el && el.parentNode) el.parentNode.removeChild(el);
  };

  A.market = d => { U.ui.market[d.w] = d.v; if (d.w === 'from') U.ui.qty.market = ''; };
  A.marketPct = d => { const p = U.cur(), from = U.ui.market.from; U.ui.qty.market = String(Math.min(Math.floor(p.res[from] * Number(d.v) / 100), E.marketInfo(U.S, from, U.S.t).max)) || ''; };   // nie mehr, als die Börse gerade abnimmt
  A.trade = () => {
    const mk = U.ui.market, r = E.trade(U.S, U.cur(), mk.from, mk.to, int(U.ui.qty.market));
    if (say(r)) { U.toast(num(r.got) + ' ' + D.RES_NAME[mk.to] + ' erhalten'); U.ui.qty.market = ''; }
  };
  A.traderBuy = d => { if (say(E.traderBuy(U.S, U.cur(), +d.id))) { U.toast('Gekauft. Lieferung an ' + U.cur().name); U.sfx('coin'); } };

  A.raids = d => { U.S.settings.raids = d.v; U.save(); };
  A.backup = () => { U.ui.sheet = { type: 'backup', text: U.exportSave() }; };
  A.copyBackup = () => {
    const ta = U.$('#f-backup'), text = U.ui.sheet.text;
    const fallback = () => { if (ta) { ta.focus(); ta.select(); } U.toast('Text ist markiert. Jetzt kopieren.'); };
    try { navigator.clipboard.writeText(text).then(() => U.toast('Sicherung kopiert'), fallback); } catch (e) { fallback(); }
    E.noteBackup(U.S);                               // zählt für den Wegweiser „Sicherung“
  };
  A.restore = () => { U.ui.sheet = { type: 'restore', value: '' }; };
  A.rescueOk = () => { U.rescue = null; U.ui.sheet = U.S.intro ? { type: 'welcome' } : null; };
  A.diag = () => { U.ui.sheet = { type: 'diag', text: U.diagText() }; };
  A.diagAskClear = () => {
    if (!U.brokenSave()) { U.diagClear(); U.ui.sheet = null; U.toast('Protokoll geleert'); return; }
    U.ui.sheet = { type: 'confirm', title: 'Auch den alten Spielstand verwerfen?', text: 'Im Protokoll liegt ein Spielstand, der sich nicht laden ließ. Mit dem Leeren ist er endgültig weg. Kopiere ihn vorher, wenn er noch repariert werden soll.', yes: 'diagClearDo', label: 'Leeren', danger: true };
  };
  A.diagClearDo = () => { U.diagClear(); U.ui.sheet = null; U.toast('Protokoll geleert'); };
  A.restoreOk = () => {
    try { const fixed = U.importSave(String(U.ui.sheet.value || '')); U.ui.sheet = null; go('basis', null); U.toast(fixed ? 'Sicherung eingespielt, ' + fixed + ' beschädigte Einträge aufgeräumt' : 'Sicherung eingespielt'); }
    catch (e) { U.toast('Das ist keine gültige Sicherung. Dein Spiel läuft unverändert weiter.', true); }
  };
  A.askReset = () => { U.ui.sheet = { type: 'confirm', title: 'Wirklich neu anfangen?', text: 'Alle Planeten, Schiffe und Forschungen gehen verloren. Das lässt sich nicht rückgängig machen, außer du hast vorher eine Sicherung kopiert.', yes: 'doReset', label: 'Spielstand löschen', danger: true }; };
  A.doReset = () => { U.newGame(); U.ui.sheet = { type: 'welcome' }; };

  /* ================= Eingaben verdrahten ================= */
  function patchUnit(k) {                       // Kosten, Zeit und Knopf an die getippte Stückzahl anpassen: im Blatt einer Einheit oder in der offenen Zeile der Liste
    const S = U.S, p = U.cur(), kind = k[0], id = k.slice(2), def = E.unitDef(kind, id), i = E.unitInfo(S, p, kind, id), q = int(U.ui.qty[k]), n = Math.max(1, q);
    const cost = U.cost(def.cost, p, n), time = ic('uhr') + U.dur(i.time * n);
    const row = U.ui.sheet ? null : U.$('.row.unit.open'), meta = U.$('#unitSum'), b = row ? U.$('[data-a="produce"]', row) : U.$('#unitBtn');
    if (row) { const c = U.$('[data-uc]', row), t = U.$('[data-ut]', row); if (c) c.innerHTML = cost; if (t) t.innerHTML = time; }
    else if (meta) meta.innerHTML = cost + '<span class="t">' + time + '</span>';
    if (b) { b.disabled = !!i.err || q < 1 || q > i.max; b.textContent = q > 1 ? num(q) + ' Stück bauen' : 'Bauen'; }
  }
  U.bind = function () {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-a]');
      if (U.noClick) { U.noClick = false; return; }               // dieser Tipp gehört zu einem Wischer über eine Nachricht oder hat nur eine aufgewischte Zeile zugeklappt
      if (!el || el.disabled) return;
      if (U.swiped && Date.now() - U.swiped < 350) return;       // der Tipp am Ende eines Wischers zählt nicht
      const a = el.dataset.a;
      if (a === 'closeBack' && e.target !== el) return;
      if (!A[a]) return;
      try { E.advance(U.S, Date.now()); A[a](el.dataset, el, e); } catch (err) { U.fail(err, 'Aktion ' + a); }
      try { U.renderAll(true); } catch (err) { U.fail(err, 'Anzeige'); }
      if (U._reveal) {                              // was gerade aufgeklappt wurde, soll ganz zu sehen sein
        const o = document.querySelector(U._reveal), m = U.$('#main'); U._reveal = null;
        if (o && m) { const over = o.getBoundingClientRect().bottom - m.getBoundingClientRect().bottom + 12; if (over > 0) m.scrollTop += over; }
      }
    });
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.q) {
        const v = el.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
        if (v !== el.value) el.value = v;
        U.ui.qty[el.dataset.q] = v;
        const k = el.dataset.q;
        if (k.indexOf('f:') === 0 || k.indexOf('c:') === 0) U.sendPatch();
        else if (k === 'market') U.marketPatch();
        else patchUnit(k);
      } else if (el.dataset.f && U.ui.sheet) U.ui.sheet[el.dataset.f] = el.value;
    });
    document.addEventListener('focusout', e => { if (e.target && e.target.dataset && e.target.dataset.q) setTimeout(() => U.renderAll(), 0); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && U.ui.sheet && U.ui.sheet.type !== 'welcome') { U.close(); }
      if (e.key === 'Enter' && e.target && e.target.id === 'f-text') { A.textOk(); U.renderAll(true); }
    });
    /* Sternenarm: tippen oder ziehen springt zum System */
    let drag = false;
    const pickSys = e => {
      const arm = U.$('#arm'); if (!arm) return;
      const r = arm.getBoundingClientRect(), sys = Math.max(1, Math.min(K.systems, Math.ceil((e.clientX - r.left) / r.width * K.systems)));
      if (sys !== U.ui.gsys) { U.ui.gsys = sys; U.renderMain(true); }
    };
    /* Nachrichten: nach links wischen. Kurz gezogen bleibt „Löschen“ stehen, weit gezogen wird beim Loslassen gelöscht.
       Die Zeile folgt dem Finger, deshalb zeichnet die Seite währenddessen nicht neu (U.dragging). Senkrecht scrollt die Liste wie immer. */
    const SW_OPEN = 92, SW_FAR = 0.55;
    let sr = null;
    const swReset = () => { if (sr && sr.lock) { sr.row.style.transform = ''; sr.w.classList.remove('drag', 'far'); } sr = null; U.dragging = false; };
    const swDown = e => {
      const open = U.$('.swr.open'), t = e.target.closest ? e.target : null;
      U.noClick = false; U.dragging = false; sr = null;                          // jede neue Berührung zählt wieder; nur der Tipp, der zu dieser hier gehört, kann entfallen
      if (open && !(t && t.closest('.swr-del') && open.contains(t))) {            // woanders hingetippt: Die offene Zeile klappt zu. In der Liste passiert sonst nichts, Tableiste und Kopf reagieren wie immer.
        open.classList.remove('open'); U.ui.swOpen = null; U.noClick = !!(t && t.closest('#main')); return;
      }
      const w = !U.ui.sheet && !open && t ? t.closest('.swr') : null;
      if (w && e.isPrimary !== false) sr = { w: w, row: w.lastElementChild, x: e.clientX, y: e.clientY, lock: false, id: +w.dataset.sw, pos: 0, width: 0 };
    };
    const swMove = e => {
      if (!sr) return;
      const dx = e.clientX - sr.x, dy = e.clientY - sr.y;
      if (!sr.lock) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { sr = null; return; }
        if (dx > -8 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
        sr.lock = true; sr.width = sr.w.offsetWidth; sr.w.classList.add('drag'); U.dragging = true;
      }
      sr.pos = Math.max(-sr.width, Math.min(0, dx));
      sr.row.style.transform = 'translateX(' + sr.pos + 'px)';
      sr.w.classList.toggle('far', sr.pos < -SW_FAR * sr.width);
    };
    const swUp = () => {
      const s0 = sr; sr = null;
      if (!s0 || !s0.lock) return;
      U.noClick = true;                                                          // der Tipp, den manche Geräte am Ende eines Zugs melden, zählt nicht
      s0.w.classList.remove('drag');
      if (s0.pos < -SW_OPEN / 2 && !U.S.settings.swiped) { U.S.settings.swiped = true; U.save(); }      // der Hinweis über der Liste hat seinen Dienst getan
      if (s0.pos < -SW_FAR * s0.width) {                                         // weit gezogen: Zeile fährt hinaus, die Lücke schließt sich, dann ist die Nachricht weg
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const done = () => { U.dragging = false; try { U.delMsg(s0.id); U.sfx('tap'); U.renderAll(true); } catch (err) { U.fail(err, 'Wischen'); } };
        if (calm) { done(); return; }
        s0.w.style.height = s0.w.offsetHeight + 'px'; s0.w.classList.add('gone'); s0.row.style.transform = 'translateX(-100%)';
        requestAnimationFrame(() => { s0.w.style.height = '0px'; });
        setTimeout(done, 190);
        return;
      }
      const open = s0.pos < -SW_OPEN / 2;
      s0.row.style.transform = ''; s0.w.classList.remove('far'); s0.w.classList.toggle('open', open);
      U.ui.swOpen = open ? s0.id : null; U.dragging = false;
    };
    /* Systemansicht: waagrecht wischen wechselt zum Nachbarsystem (nur klar waagrechte, zügige Züge; senkrecht scrollt wie immer) */
    let sw = null;
    document.addEventListener('pointerdown', e => {
      swDown(e);
      if (e.target.closest && e.target.closest('#arm')) { drag = true; pickSys(e); return; }
      sw = !U.ui.sheet && e.target.closest && e.target.closest('.swp') ? { x: e.clientX, y: e.clientY, t: Date.now() } : null;
    });
    document.addEventListener('pointermove', e => { if (drag) pickSys(e); swMove(e); });
    document.addEventListener('pointerup', e => {
      drag = false;
      swUp();
      if (!sw) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y, quick = Date.now() - sw.t < 700;
      sw = null;
      if (quick && Math.abs(dx) > 64 && Math.abs(dx) > 2.4 * Math.abs(dy)) {
        const sys = Math.max(1, Math.min(K.systems, U.ui.gsys + (dx < 0 ? 1 : -1)));
        if (sys !== U.ui.gsys) { U.ui.gsys = sys; U.swiped = Date.now(); U.renderAll(true); }
      }
    });
    document.addEventListener('pointercancel', () => { drag = false; sw = null; swReset(); });
  };
})();
