/* Sternwerk – Oberfläche, Teil 2: die fünf Ansichten (Basis, Ausbau, Flotte, Galaxie, Mehr).
   Jede Ansicht gibt HTML als Text zurück; ui-core.js zeichnet nur neu, wenn sich der Text ändert.
   Laufende Werte (Countdowns, Balken) stehen als data-Attribute drin und werden im Sekundentakt nachgetragen. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, K = D.K, ic = U.ic, esc = U.esc, num = U.num;
  const V = U.views = {};
  const MICON = { angriff: 'waffen', spionage: 'spio', transport: 'frachter', stationieren: 'frachter', kolonie: 'siedler', bergung: 'berger', expedition: 'tief', raid: 'alarm', eroberung: 'flagg', ausweichen: 'weich' };
  const TECH_SHORT = { energie: '+3 % Energie je Stufe', bergbau: '+3 % Förderung je Stufe', antrieb: '+10 % Fluggeschwindigkeit je Stufe', computer: '+1 Flottenslot je Stufe', panzer: '+10 % Hülle je Stufe',
    waffen: '+10 % Angriff je Stufe', schild: '+10 % Schilde je Stufe', spio: 'Genauere Spähberichte', astro: 'Kolonien und Expeditionen', hyper: '+8 % Laderaum je Stufe',
    logistik: '+8 % Lagerraum je Stufe', recycling: '+2 Prozentpunkte Trümmer je Stufe', treibstoff: '−4 % He-3-Verbrauch je Stufe', radar: '+2 Minuten Vorwarnzeit je Stufe',
    reparatur: 'Verlorene Schiffe und Abwehr kehren teils zurück', ziel: '+6 % Angriff in Runde 1 je Stufe' };
  U.TECH_SHORT = TECH_SHORT;
  U.MICON = MICON;

  /* ---------- gemeinsame Bausteine ---------- */
  function speedBtn(kind, q, at) {
    const S = U.S, left = q.end - S.t;
    if (left < 20000) return '';
    const c = E.speedCost(left);
    return '<button class="btn ghost sm" data-a="speed" data-k="' + kind + '"' + (at || '') + (S.relikte < c ? ' disabled' : '') + ' aria-label="Sofort fertigstellen für ' + c + ' Relikte">Sofort <span class="c c-relikte">' + ic('relikte') + c + '</span></button>';
  }
  /* pid: Die Knöpfe gelten für diesen Planeten statt für den gewählten (Blatt im Leitstand) */
  function queueRows(p, kinds, pid) {
    const S = U.S, at = pid ? ' data-pid="' + pid + '"' : ''; let h = '';
    const line = (icon, title, lv, i, q, running, cancel, kind) =>
      '<div class="row cmp q"><span class="ico sm">' + ic(icon) + '</span><div class="grow"><div class="ttl">' + title + ' <span class="lv">' + lv + (running ? ', noch <span class="num" data-cd="' + q.end + '"></span>' : ', wartet') + '</span></div>' +
      (running ? '<div class="pb"><b data-pb="' + q.end + '" data-s="' + q.start + '"></b></div>' : '') +
      '</div>' + (running && kind ? speedBtn(kind, q, at) : '') + '<button class="icon-btn" data-a="' + cancel + '" data-i="' + i + '"' + at + ' aria-label="' + title + ' abbrechen">' + ic('close') + '</button></div>';
    if (kinds.indexOf('bld') >= 0) p.bq.forEach((q, i) => { h += line(q.id, D.BLD[q.id].name, 'Stufe ' + q.lvl, i, q, i === 0, 'cancelBuild', 'bld'); });
    if (kinds.indexOf('tech') >= 0) S.rq.forEach((q, i) => { h += line(q.id, D.TECH[q.id].name, 'Stufe ' + q.lvl, i, q, i === 0, 'cancelResearch', 'tech'); });
    if (kinds.indexOf('unit') >= 0) p.sq.forEach((q, i) => {
      const def = E.unitDef(q.k, q.id), end = q.next + (q.n - q.done - 1) * q.unit;       // die ganze Serie, wie in der Kopfzeile
      h += '<div class="row cmp q"><span class="mtile sm">' + U.mthumb(q.id) + '</span><div class="grow"><div class="ttl">' + num(q.n) + '× ' + def.name + ' <span class="lv">' +
        (i === 0 ? q.done + ' fertig, alle in <span class="num" data-cd="' + end + '"></span>' : 'wartet') + '</span></div>' +
        (i === 0 ? '<div class="pb"><b data-pb="' + end + '" data-s="' + (q.next - (q.done + 1) * q.unit) + '"></b></div>' : '') +
        '</div><button class="icon-btn" data-a="cancelUnit" data-i="' + i + '" aria-label="' + def.name + ' abbrechen">' + ic('close') + '</button></div>';
    });
    return h;
  }
  /* Strecke einer Flotte: links der Start, rechts das Ziel, der Marker wandert mit.
     Wo er steht, trägt patchLive ein. Stünde der Stand im Text der Seite, würde sie mit jeder Sekunde neu aufgebaut, und Tipps gingen dabei verloren. */
  function track(f, a, b, cls) {
    return '<div class="trk ' + cls + '" data-trk="' + f.id + '"><i></i><b></b></div>' +
      '<div class="trk-l"><span>' + a + '</span><span>' + b + '</span></div>';
  }
  const cd = t => '<span class="num" data-cd="' + t + '"></span>';
  function destName(f, t) {
    if (f.to[1] >= K.bossPos) return t.kind === 'npc' ? t.npc.n : f.to[1] === K.bossPos ? 'Bossflotte' : 'Schwarm der Stillen';
    return f.to[1] === K.deepPos ? 'Tiefraum' : t.kind === 'own' ? t.planet.name : t.kind === 'npc' ? t.npc.n : 'freier Platz';
  }
  function fleetRow(f) {
    const S = U.S, t = E.target(S, f.to[0], f.to[1], S.t), home = E.planet(S, f.pid), eta = E.fleetEta(f), boss = f.to[1] >= K.bossPos;
    const cargo = f.cargo.erz + f.cargo.sil + f.cargo.he3;
    const left = f.st === 'hin' ? (f.m === 'ausweichen' ? 'Kehrt um in ' : 'Ankunft in ') + cd(eta.arrive) : f.st === 'halt' ? 'Erkundet noch ' + cd(eta.leave) : 'Auf dem Rückweg';
    const right = eta.home ? 'zu Hause in ' + cd(eta.home) : 'bleibt dort';
    return '<div class="fl"><div class="fl-h"><span class="ico sm">' + ic(MICON[f.m]) + '</span><div class="grow"><div class="ttl">' + E.MISSION[f.m] + ' <span class="lv">' + esc(destName(f, t)) + ' ' + (boss ? 'in System ' + f.to[0] : f.to[0] + ':' + f.to[1]) + '</span></div>' +
      '<div class="sub c2">' + (S.planets.length > 1 ? 'von ' + esc(home ? home.name : 'der Heimatwelt') + ', ' : '') + (f.order ? 'Dauerauftrag, ' : '') + U.unitList(f.ships, D.SHIP) + (cargo >= 1 ? ', Fracht ' + num(cargo) : '') + '</div></div>' +
      (f.st !== 'rueck' ? '<button class="btn ghost sm" data-a="recall" data-id="' + f.id + '">Zurückrufen</button>' : '') + '</div>' +
      track(f, left, right, f.st) + '</div>';
  }
  /* Kurzform: Auftrag, Ziel und die nächste Zeit, darunter ein Strich für die Strecke. Ein Tipp führt zum Reiter Flotte. */
  function fleetMini(f) {
    const S = U.S, t = E.target(S, f.to[0], f.to[1], S.t), eta = E.fleetEta(f);
    const when = f.st === 'hin' ? 'Ankunft ' + cd(eta.arrive) : f.st === 'halt' ? 'erkundet ' + cd(eta.leave) : eta.home ? 'zurück ' + cd(eta.home) : 'unterwegs';
    return '<button class="row tap cmp q" data-a="jump" data-v="flotte"><span class="ico sm">' + ic(MICON[f.m]) + '</span><span class="grow"><span class="ttl">' + E.MISSION[f.m] + ' <span class="lv">' + esc(destName(f, t)) + '</span></span>' +
      '<span class="trk mini ' + f.st + '" data-trk="' + f.id + '"><i></i></span></span><span class="when">' + when + '</span></button>';
  }
  U.fleetRow = fleetRow;
  function raidCard(f) {
    const S = U.S, tp = E.planet(S, f.tpid), n = Object.keys(f.ships).reduce((a, id) => a + f.ships[id], 0);
    const who = D.FACTION[f.src] ? D.FACTION[f.src].name : f.src === 'inv' ? D.INV.name : 'Piraten';
    const away = !!tp && S.fleets.some(x => x.own === 'p' && x.m === 'ausweichen' && x.pid === tp.id);
    return '<div class="card warn"><h3>Angriff auf ' + esc(tp ? tp.name : '?') + ' in <span class="num" data-cd="' + f.t1 + '"></span></h3>' +
      track(f, f.from ? 'aus System ' + f.from[0] : 'im Anflug', esc(tp ? tp.name : '?') + ' ' + f.to[0] + ':' + f.to[1], 'foe') + '<p>' + who + ' mit ' +
      ((S.tech.spio || 0) >= 2 ? U.unitList(f.ships, D.SHIP) : num(n) + (n === 1 ? ' Schiff' : ' Schiffen') + ' (Sensortechnik 2 zeigt die Typen)') +
      '. Angreifer erbeuten bis zur Hälfte der Rohstoffe im Lager.</p>' +
      (tp ? '<div class="foot"><button class="btn sm" data-a="evade" data-pid="' + tp.id + '">' + (away ? 'Lage ansehen' : 'Ausweichen') + '</button><span class="k grow">' +
        (away ? 'Schiffe sind ausgewichen und kehren nach dem Angriff zurück.' : 'Lage ansehen, Schiffe und Fracht in Sicherheit bringen.') + '</span></div>' : '') + '</div>';
  }
  function missionCard() {
    const S = U.S, m = E.missionState(S);
    if (!m) return U.qx.topCard();                    // die Auftragskette ist durch: Dann steht hier der Kontrakt, der am weitesten ist
    return '<div class="card' + (m.done ? ' act' : '') + '"><div class="card-h"><h3>' + m.m.t + '</h3><span class="k">Auftrag ' + (m.idx + 1) + ' von ' + m.total + '</span></div><p>' + m.m.d + '</p>' +
      (m.need > 1 ? '<div class="pb go"><b style="width:' + Math.round(m.cur / m.need * 100) + '%"></b></div>' : '') +
      '<div class="foot">' + U.gain(m.m.r) + (m.done ? '<button class="btn" data-a="claim">Belohnung abholen</button>'
        : (m.need > 1 ? '<span class="mute num">' + num(m.cur) + ' von ' + num(m.need) + '</span>' : '') + '<button class="btn ghost sm" data-a="missionGo">' + MGO[m.m.c[0]][2] + '</button>') + '</div>' +
      (m.done ? destNote(m.m.r) : '') + '</div>';
  }
  /* Wohin eine Belohnung geht: steht dabei, sobald es mehr als einen Planeten gibt oder das Lager dafür zu voll ist */
  function destNote(r) {
    const S = U.S, p = U.cur();
    if (!(r.erz || r.sil || r.he3 || r.ships)) return '';
    const fit = E.rewardFit(S, p, r);
    if (!fit.ok) return '<p class="err">Das Lager von ' + esc(p.name) + ' ist dafür zu voll. ' + (S.planets.length > 1 ? 'Beim Abholen kannst du einen anderen Planeten wählen.' : 'Gib erst Rohstoffe aus oder bau das Lager aus.') + '</p>';
    return S.planets.length > 1 ? '<p>Geht ins Lager von ' + esc(p.name) + '.</p>' : '';
  }
  /* Wohin ein Auftrag führt: [Ansicht, Unterseite, Beschriftung] */
  const MGO = { bld: ['ausbau', 'gebaeude', 'Zu den Gebäuden'], tech: ['ausbau', 'forschung', 'Zur Forschung'], ship: ['ausbau', 'werft', 'Zur Werft'], def: ['ausbau', 'abwehr', 'Zur Abwehr'],
    stat: ['galaxie', null, 'Zur Galaxie'], planets: ['galaxie', null, 'Zur Galaxie'] };
  U.MGO = MGO;
  U.missionCard = missionCard;

  /* ================= Basis ================= */
  /* Werksansicht: das Bild zeichnet ui-werk.js, hier liegen die Bauplätze als Schaltflächen darüber */
  function werk(p) {
    const S = U.S, W = U.WERK;
    let x = W.pad, plots = '';
    for (const [id, w] of W.plots) {
      let name, sub, act;
      if (id === 'abwehr') {
        const n = D.DEF_ORDER.reduce((a, k) => a + (p.def[k] || 0), 0);
        name = 'Abwehr'; sub = n ? num(n) + (n === 1 ? ' Anlage' : ' Anlagen') : 'keine Anlagen'; act = 'data-a="jump" data-v="ausbau" data-s="abwehr"';
      } else {
        const lvl = p.bld[id] || 0, qi = p.bq.findIndex(q => q.id === id), n = p.bq.filter(q => q.id === id).length;
        name = D.BLD[id].name; act = 'data-a="info" data-k="bld" data-id="' + id + '"';
        sub = qi === 0 ? 'Stufe ' + (lvl + 1) + ' in <span class="num" data-cd="' + p.bq[0].end + '"></span>' : n ? 'Stufe ' + (lvl + n) + ' geplant'
          : lvl ? 'Stufe ' + lvl : E.buildInfo(S, p, id).locked ? 'gesperrt' : 'Bauplatz';
      }
      plots += '<button class="plot" style="left:' + x + 'px;width:' + w + 'px" ' + act + '><b>' + name + '</b><span>' + sub + '</span></button>';
      x += w;
    }
    return '<section class="werk" id="werk" aria-label="Werksansicht von ' + esc(p.name) + '"><div class="werk-in" style="width:' + W.width + 'px">' +
      '<canvas id="werkCv" style="height:' + W.height + 'px"></canvas><canvas id="werkFx" style="height:' + W.height + 'px"></canvas>' + plots + '</div></section>';
  }
  /* Hinweiszeile: Symbol, zwei kurze Zeilen, ein Tipp führt hin. Für alles, was auf der Basis kurz gemeldet wird. */
  function notice(cls, icon, title, sub, attrs, label) {
    return '<button class="row tap cmp ntc' + (cls ? ' ' + cls : '') + '" ' + attrs + '><span class="ico sm">' + ic(icon) + '</span><span class="grow"><span class="ttl">' + title + '</span><span class="sub">' + sub + '</span></span>' +
      (label ? '<span class="go-l">' + label + '</span>' : '') + ic('chev', 'go') + '</button>';
  }
  U.notice = notice;
  V.basis = function () {
    const S = U.S, p = U.cur(), pos = D.POS[p.pos], r = E.rates(S, p, S.t);
    let h = '<section class="hero"><canvas id="heroCv"></canvas><div class="txt">' +
      '<button class="hero-name" data-a="rename" aria-label="Planet umbenennen">' + esc(p.name) + ic('stift') + '</button>' +
      '<p>' + pos.name + ' ' + p.sys + ':' + p.pos + ', ' + E.fieldsUsed(p) + ' von ' + E.fieldsMax(p) + ' Feldern bebaut' + (p.trait && p.trait !== 'weit' ? ', ' + D.TRAIT[p.trait].text : '') + '</p></div></section>';
    h += werk(p);
    for (const f of U.hostile()) h += raidCard(f);
    if (U.saveOk === false) h += notice('warn', 'alarm', 'Speichern klappt gerade nicht', 'Der Speicher des Geräts nimmt den Spielstand nicht an. Sichere ihn als Text, bevor du die App schließt.', 'data-a="backup"', 'Sichern');
    if (r.factor < 1) h += notice('warn', 'en', 'Zu wenig Energie', 'Die Minen laufen nur mit ' + Math.round(r.factor * 100) + ' %.', 'data-a="info" data-k="bld" data-id="solar"', 'Solarfeld');
    h += U.x.basis();
    const pi = E.planInfo(S, p);
    if (pi) h += notice(pi.done ? '' : 'plain', 'merk', 'Bauplan: ' + pi.name, U.planText(pi, p), 'data-a="planGo"', '');
    h += missionCard() + U.qx.basis();
    const fr = flagRow(p);                             // das Flaggschiff gehört auf die Basis: Vorher fand man es nur unter „Flotte“ zwischen den Schiffen
    if (fr) h += '<div class="grp">Flaggschiff</div>' + fr;
    if (S.trader) h += notice('', 'haendler', 'Wanderhändler angedockt', 'Er bleibt noch ' + cd(S.trader.until) + '.', 'data-a="go" data-v="haendler"', 'Angebote');
    const q = queueRows(p, ['bld', 'tech', 'unit']);
    if (q) h += '<div class="grp">In Arbeit</div>' + q;
    const fl = S.fleets.filter(f => f.own === 'p');
    if (fl.length) h += '<div class="grp">Flotten unterwegs</div>' + fl.slice(0, 4).map(fleetMini).join('') +
      (fl.length > 4 ? '<button class="row tap cmp q" data-a="jump" data-v="flotte"><span class="grow mute">' + (fl.length - 4) + (fl.length === 5 ? ' weitere Flotte' : ' weitere Flotten') + '</span>' + ic('chev', 'go') + '</button>' : '');
    const boosts = S.boosts.filter(b => b.until > S.t && (b.pid == null || b.pid === p.id)), BOOST = { solar: 'Solarenergie', research: 'Forschungstempo', unit: 'Werfttempo' }, BICON = { solar: 'en', research: 'labor', unit: 'werft' };
    if (boosts.length) h += '<div class="grp">Ereignisse</div>' + boosts.map(b => '<div class="row cmp q"><span class="ico sm">' + ic(BICON[b.key] || b.key) + '</span><div class="grow"><div class="ttl">' + b.t + '</div><div class="sub">' + (b.mult >= 1 ? '+' : '−') + Math.round(Math.abs(b.mult - 1) * 100) + ' % ' + (BOOST[b.key] || D.RES_NAME[b.key]) + ', noch <span class="num" data-cd="' + b.until + '"></span></div></div></div>').join('');
    return h;
  };

  /* ================= Ausbau ================= */
  function effectText(p, id, lvl) {
    const S = U.S, a = E.bldEffect(S, p, id, lvl - 1), b = E.bldEffect(S, p, id, lvl);
    const faster = (x, y) => Math.round((1 - x / y) * 100);
    switch (id) {
      case 'erzmine': case 'silmine': case 'he3': return '+' + num(b.prod - a.prod) + ' ' + D.RES_SHORT[b.res] + ' je Std., −' + num(b.use - a.use) + ' Energie';
      case 'solar': return '+' + num(b.en - a.en) + ' Energie';
      case 'fusion': return '+' + num(b.en - a.en) + ' Energie, −' + num(b.he3 - a.he3) + ' He-3 je Std.';
      case 'erzlager': case 'sillager': case 'he3tank': return 'Fasst dann ' + num(b.cap) + ' statt ' + num(a.cap);
      case 'robo': return 'Gebäude bauen ' + faster(a.speed, b.speed) + ' % schneller';
      case 'werft': return 'Schiffe und Abwehr bauen ' + faster(a.speed, b.speed) + ' % schneller';
      case 'labor': return 'Forschung läuft ' + faster(a.speed, b.speed) + ' % schneller';
      case 'nani': return 'Gebäude, Schiffe und Abwehr bauen ein Drittel schneller';
      case 'terra': return '+6 Felder';
    }
    return '';
  }
  U.effectText = effectText;
  function lockLine(miss) { return '<span class="sub">' + ic('schloss') + ' <span class="vh">Benötigt </span>' + miss.join(', ') + '</span>'; }
  function whyNot(i, pid) {
    if (i.err === 'Rohstoffe fehlen') return '<span class="eta" data-eta="' + i.cost.join(',') + '"' + (pid ? ' data-pid="' + pid + '"' : '') + '></span>';
    return i.err ? '<span class="eta">' + i.err + '</span>' : '';
  }
  function lvText(lvl, queued, none) {
    if (!queued) return lvl ? 'Stufe ' + lvl : none;
    return lvl ? 'Stufe ' + lvl + ', +' + queued + ' in Arbeit' : 'Stufe ' + queued + ' in Arbeit';
  }
  /* Energie einer Ausbaustufe: was die nächste Stufe einer Mine braucht (−) oder die eines Kraftwerks bringt (+). Rot, wenn der Strom dann nicht
     reicht (dann laufen alle Minen langsamer); dabei zählt mit, was schon in der Bauschleife steht.
     In den Listen steht nur die Zahl, klein und rechts in der Zeile mit dem Namen, damit die Zeile nicht höher wird (short).
     Im Blatt des Gebäudes steht sie bei den Kosten, mit der Bilanz danach.
     Die Zahlen ändern sich nur, wenn etwas fertig wird oder eine Sonneneruption beginnt oder endet; sie laufen nicht mit. */
  const signed = v => (v >= 0 ? '+' : '−') + num(Math.abs(v));
  function energyTag(p, id, short) {
    const o = E.energyAfter(U.S, p, id);
    if (!o) return '';
    const d = Math.round(o.delta), a = Math.round(o.before) + d;      // gerundet wie die Kopfzeile: Ihre Zahl plus die Marke ergibt genau „danach“, solange nichts in der Schleife steht
    if (!d) return '';
    const dry = a < 0 ? '<span class="vh">, der Strom reicht dann nicht</span>' : '';
    if (short) return '<span class="enr' + (a < 0 ? ' lack' : '') + '">' + ic('en') + '<span class="vh">Energie </span>' + signed(d) + dry + '</span>';
    return '<span class="enx"><span class="c c-en' + (d < 0 && a < 0 ? ' lack' : '') + '">' + ic('en') + '<span class="vh">Energie </span>' + signed(d) + '</span>' +
      '<span class="af' + (a < 0 ? ' lack' : '') + '"><span class="vh">, </span>danach ' + signed(a) + dry + '</span></span>';
  }
  U.energyTag = energyTag;
  /* Zeile in den Listen: links Symbol, Name mit Stufe, darunter Kosten und Dauer (ein Tipp öffnet die Details), rechts der Knopf */
  /* pid: Zeile für einen anderen als den gewählten Planeten (Blatt im Leitstand). Der Knopf baut dann dort, die Zeile selbst öffnet nichts. */
  function upRow(k, id, name, lv, i, p, act, label, sub, inPlan, pid) {
    /* Die Energiezahl steht rechts in der Zeile mit dem Namen. Passt sie dort nicht mehr hinein (langer Titel wie „Stufe 16, +1 in Arbeit“,
       schmales Gerät), würde sie eine eigene Zeile aufmachen; dann zeigt U.fitEnergy stattdessen die zweite Stelle am Ende der Kosten.
       Darum steht sie zweimal im Text der Zeile, zu sehen ist immer nur eine (style.css). */
    const en = k === 'bld' && !i.locked ? energyTag(p, id, true) : '';
    const body = i.locked ? lockLine(i.miss) : (sub ? '<span class="sub">' + sub + '</span>' : '') + '<span class="meta">' + U.cost(i.cost, p) + '<span class="t">' + ic('uhr') + U.dur(i.time) + '</span>' + en + whyNot(i, pid) + '</span>';
    const left = '<span class="ico">' + ic(id) + '</span><span class="grow"><span class="ttl">' + name + ' <span class="lv">' + lv + '</span>' + en + '</span>' + body + '</span>';
    return '<div class="row cmp' + (i.locked ? ' locked' : '') + '">' + (pid ? '<div class="rowb">' + left + '</div>' : '<button class="rowb" data-a="info" data-k="' + k + '" data-id="' + id + '">' + left + '</button>') +
      (i.locked ? (inPlan || pid ? '' : planBtn(k, id)) : '<button class="btn sm" data-a="' + act + '" data-id="' + id + '"' + (pid ? ' data-pid="' + pid + '"' : '') + (i.err ? ' disabled' : '') + '>' + label + '</button>') + '</div>';
  }
  /* ---------- Ausbau-Ratgeber: die Stufe, die ihre Kosten am schnellsten wieder einspielt, und das Lager, das zu knapp wird ---------- */
  /* Zeitspanne in der Schreibweise des Spiels, aber ohne Sekunden: 16 min, 3:20 h, 2,5 Tagen, 12 Tagen (steht hinter „nach“) */
  const spanText = h => { const m = Math.round(h * 60); return m < 60 ? Math.max(1, m) + ' min' : m < 1440 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' h' : h < 240 ? String(Math.round(h / 2.4) / 10).replace('.', ',') + ' Tagen' : num(Math.round(h / 24)) + ' Tagen'; };
  U.spanText = spanText;
  U.adviceText = adv => { const b = adv.best;
    if (b.hours == null) return 'Ohne Strom läuft keine weitere Mine.';
    if (b.pair) return 'Liefert den Strom für ' + D.BLD[b.pair].name + ' ' + b.pairLvl + '. Zusammen rechnet sich das nach ' + spanText(b.hours) + '.';
    return (adv.short ? 'Behebt den Strommangel. ' : '') + 'Rechnet sich nach ' + spanText(b.hours) + '.'; };
  U.storeText = st => { const t = Math.round(st.hours * 10); return 'Fasst nur ' + (t < 10 ? Math.max(1, Math.round(st.hours * 60)) + ' Minuten' : String(t / 10).replace('.', ',') + (t === 10 ? ' Stunde' : ' Stunden')) + ' Förderung.'; };
  function adviceRows(p, pid) {
    const adv = E.advise(U.S, p), rows = [];
    if (!adv) return '';
    if (adv.best) rows.push([adv.best, U.adviceText(adv)]);
    if (adv.store && !adv.store.info.locked && !(adv.best && adv.best.id === adv.store.id)) rows.push([adv.store, U.storeText(adv.store)]);
    return rows.length ? '<div class="grp">Empfehlung</div>' + rows.map(x => buildRow(p, x[0].id, pid, x[1], 'auf Stufe ' + x[0].info.lvl)).join('') : '';
  }
  /* ---------- Bauplan: ein gemerktes Ziel, für das noch etwas fehlt. Ausbau zeigt oben, was fehlt, mit den Knöpfen dazu. ---------- */
  const PLAN_TAB = { tech: 'forschung', bld: 'gebaeude', ship: 'werft', def: 'abwehr' }, TAB_NAME = { forschung: 'Forschung', gebaeude: 'Gebäude', werft: 'Werft', abwehr: 'Abwehr' };
  const TAB_GO = { forschung: 'Zur Forschung', gebaeude: 'Zu den Gebäuden', werft: 'Zur Werft', abwehr: 'Zur Abwehr' };
  U.PLAN_TAB = PLAN_TAB;
  function planBtn(k, id) {                               // an gesperrten Zeilen: als Ziel merken oder wieder lösen
    const pl = U.S.plan, on = !!pl && pl.k === k && pl.id === id;
    return '<button class="qb pin' + (on ? ' on' : '') + '" data-a="planSet" data-k="' + k + '" data-id="' + id + '" aria-pressed="' + on + '">' + ic('merk') + (on ? 'gemerkt' : 'merken') + '</button>';
  }
  U.planWhat = pi => [pi.tech ? (pi.tech === 1 ? 'eine Forschung' : pi.tech + ' Forschungen') : '', pi.bld ? (pi.bld === 1 ? 'ein Gebäude' : pi.bld + ' Gebäude') : ''].filter(Boolean).join(' und ');
  U.planText = (pi, p) => pi.done ? 'Alle Voraussetzungen sind erfüllt.' : (pi.steps.length === 1 ? 'Es fehlt noch ' : 'Es fehlen noch ') + U.planWhat(pi) + (pi.bld && U.S.planets.length > 1 ? ' auf ' + esc(p.name) : '') + '.' +
    (!pi.run ? '' : pi.steps.length === 1 ? ' Schon in Arbeit.' : pi.run === pi.steps.length ? ' Alles davon ist in Arbeit.' : pi.run === 1 ? ' Eines davon ist in Arbeit.' : ' ' + pi.run + ' davon sind in Arbeit.');
  function planBlock(p, sub) {
    const S = U.S, pi = E.planInfo(S, p);
    if (!pi) return '';
    const home = PLAN_TAB[pi.k];
    const head = extra => '<div class="plan-h"><span class="ico sm">' + ic('merk') + '</span><div class="grow"><div class="ttl">Bauplan: ' + pi.name + '</div><div class="sub">' + U.planText(pi, p) + '</div></div>' + extra +
      '<button class="icon-btn" data-a="planClear" aria-label="Bauplan lösen">' + ic('close') + '</button></div>';
    if (pi.done) return '<div class="plan done">' + head(sub === home ? '' : '<button class="btn sm" data-a="planGo">' + TAB_GO[home] + '</button>') + '</div>';
    /* Hier stehen nur die Schritte, die noch zu beginnen sind. Was schon läuft, steht darunter in der Schleife und im Satz oben. */
    const kind = sub === 'forschung' ? 'tech' : sub === 'gebaeude' ? 'bld' : '', mine = pi.steps.filter(st => st.k === kind && !st.run);
    if (sub !== home && !pi.steps.some(st => st.k === kind)) return '';      // hier fehlt nichts dafür: Die Punkte an den Reitern zeigen, wo
    let h = '<div class="plan">' + head('');
    for (const st of mine) {
      const bld = st.k === 'bld', i = bld ? E.buildInfo(S, p, st.id) : E.researchInfo(S, p, st.id);
      h += upRow(st.k, st.id, st.name, '<span class="nx">Stufe </span>' + st.have + ' von ' + st.need + (st.queued ? ', +' + st.queued + ' in Arbeit' : ''), i, p, bld ? 'build' : 'research', bld ? (st.have || st.queued ? 'Ausbauen' : 'Bauen') : 'Erforschen', '', true);
    }
    const other = [['forschung', pi.tech], ['gebaeude', pi.bld]].filter(o => o[1] && o[0] !== sub);
    if (other.length) h += '<div class="plan-f">' + (mine.length ? '<span>Außerdem</span>' : '') + other.map(o => '<button class="chip sm" data-a="sub" data-v="' + o[0] + '">' + TAB_NAME[o[0]] + ' <b>' + o[1] + '</b></button>').join('') + '</div>';
    return h + '</div>';
  }
  function buildRow(p, id, pid, sub, lv) {
    const i = E.buildInfo(U.S, p, id), lvl = p.bld[id] || 0, queued = i.lvl - 1 - lvl;
    return upRow('bld', id, D.BLD[id].name, lv || lvText(lvl, queued, 'neu'), i, p, 'build', lvl || queued ? 'Ausbauen' : 'Bauen', sub, !!sub, pid);
  }
  function buildings(p, pid) {
    let h = '<div class="stat"><span>' + E.fieldsUsed(p) + ' von ' + E.fieldsMax(p) + ' Feldern bebaut</span><span>Bauschleife ' + p.bq.length + ' von ' + K.queueMax + '</span></div>' + queueRows(p, ['bld'], pid) + adviceRows(p, pid);
    for (const g of D.BLD_GROUPS) {
      h += '<div class="grp">' + g[1] + '</div>';
      for (const id of D.BLD_ORDER) if (D.BLD[id].grp === g[0]) h += buildRow(p, id, pid);
    }
    return h;
  }
  U.buildings = buildings;
  /* Forschungsbaum: Kacheln in Spalten (Tiefe) und Zeilen (Äste), dazwischen Linien für die Voraussetzungen */
  const TN = { w: 164, h: 46, gx: 40, gy: 8, left: 14, band: 21 };
  function techTree(p) {
    const S = U.S, T = D.TREE, rowY = [];
    let y = 0;
    for (let r = 0; r <= 6; r++) { if (T.bands.some(b => b[1] === r)) y += TN.band; rowY[r] = y; y += TN.h + TN.gy; }
    const H = y, X = c => TN.left + c * (TN.w + TN.gx), W = X(3) + TN.w + 14, R = 7;
    const pi = E.planInfo(S, p), goal = {};               // Bauplan: diese Technologien fehlen noch, mit der nötigen Stufe
    if (pi) { for (const st of pi.steps) if (st.k === 'tech') goal[st.id] = st.need; if (pi.k === 'tech' && !pi.done) goal[pi.id] = goal[pi.id] || 1; }
    let nodes = '', off = '', on = '';
    for (const id of D.TECH_ORDER) {
      const at = T.at[id], x = X(at[0]), ny = rowY[at[1]], def = D.TECH[id], i = E.researchInfo(S, p, id), lvl = S.tech[id] || 0, qi = S.rq.findIndex(q => q.id === id);
      const maxed = !!def.max && lvl >= def.max;
      const cls = (qi >= 0 ? ' run' : i.locked ? ' lock' : maxed ? ' max' : !i.err ? ' can' : '') + (goal[id] ? ' goal' : '');
      const sub = qi === 0 ? 'Stufe ' + S.rq[0].lvl + ' in <span class="num" data-cd="' + S.rq[0].end + '"></span>' : qi > 0 ? 'Stufe ' + S.rq[qi].lvl + ' geplant'
        : i.locked ? ic('schloss') + i.miss[0] : maxed ? 'Stufe ' + lvl + ', Höchststufe' : goal[id] ? 'Stufe ' + lvl + ' von ' + goal[id] : lvl ? 'Stufe ' + lvl : 'unerforscht';
      nodes += '<button class="tn' + cls + '" style="left:' + x + 'px;top:' + ny + 'px" data-a="info" data-k="tech" data-id="' + id + '">' + ic(id) + '<span><b>' + def.name + (goal[id] ? '<span class="vh">, im Bauplan</span>' : '') + '</b><i>' + sub + '</i></span>' +
        (qi === 0 ? '<u><s data-pb="' + S.rq[0].end + '" data-s="' + S.rq[0].start + '"></s></u>' : '') + '</button>';
      for (const from in (def.req.tech || {})) {
        if (T.skip[id] && T.skip[id][from]) continue;
        const f = T.at[from], y1 = rowY[f[1]] + TN.h / 2, y2 = ny + TN.h / 2, x1 = X(f[0]) + TN.w, d1 = y2 > y1 ? 1 : -1;
        let d;
        if (T.far[id] && T.far[id][from]) d = 'M' + X(f[0]) + ' ' + y1 + 'H' + (5 + R) + 'Q5 ' + y1 + ' 5 ' + (y1 + R) + 'V' + (y2 - R) + 'Q5 ' + y2 + ' ' + (5 + R) + ' ' + y2 + 'H' + x;
        else if (y1 === y2) d = 'M' + x1 + ' ' + y1 + 'H' + x;
        else { const mx = x - TN.gx / 2 + (T.bend[from + '>' + id] || 0); d = 'M' + x1 + ' ' + y1 + 'H' + (mx - R) + 'Q' + mx + ' ' + y1 + ' ' + mx + ' ' + (y1 + d1 * R) + 'V' + (y2 - d1 * R) + 'Q' + mx + ' ' + y2 + ' ' + (mx + R) + ' ' + y2 + 'H' + x; }
        if ((S.tech[from] || 0) >= def.req.tech[from]) on += '<path class="on" d="' + d + '"/>'; else off += '<path d="' + d + '"/>';
      }
    }
    const bands = T.bands.map(b => '<span style="top:' + (rowY[b[1]] - TN.band + 1) + 'px">' + b[0] + '</span>').join('');
    return '<section class="tree" id="tree" aria-label="Forschungsbaum"><div class="tree-in" style="width:' + W + 'px;height:' + H + 'px"><div class="tree-b">' + bands + '</div>' +
      '<svg width="' + W + '" height="' + H + '" aria-hidden="true">' + off + on + '</svg>' + nodes + '</div></section>';
  }
  function research(p) {
    const S = U.S;
    if (!(p.bld.labor > 0)) return queueRows(p, ['tech']) + '<div class="card"><h3>Kein Forschungslabor auf ' + esc(p.name) + '</h3><p>Geforscht wird dort, wo ein Labor steht. Bau eines unter Gebäude, Abschnitt Anlagen.</p><div class="foot"><button class="btn ghost sm" data-a="sub" data-v="gebaeude">Zu den Gebäuden</button></div></div>';
    const tree = S.settings.forschung !== 'liste';
    let h = '<div class="stat"><span>Labor Stufe ' + p.bld.labor + ' auf ' + esc(p.name) + '</span><button class="chip sm" data-a="techView" data-v="' + (tree ? 'liste' : 'baum') + '">' + (tree ? 'Als Liste zeigen' : 'Als Baum zeigen') + '</button></div>' + queueRows(p, ['tech']);
    if (tree) return h + techTree(p) + '<div class="sec"><p class="note">Seitlich wischen zeigt den ganzen Baum. Gelb umrandet ist sofort erforschbar, Antippen öffnet die Technologie.</p></div>';
    for (const id of D.TECH_ORDER) {
      const i = E.researchInfo(S, p, id), lvl = S.tech[id] || 0, queued = i.lvl - 1 - lvl;
      h += upRow('tech', id, D.TECH[id].name, lvText(lvl, queued, 'neu'), i, p, 'research', 'Erforschen', TECH_SHORT[id]);
    }
    return h;
  }
  function qtyCtl(k) {
    const v = U.ui.qty[k] || '';
    return '<span class="qty"><button data-a="qty" data-k="' + k + '" data-d="-1" aria-label="Weniger">' + ic('minus') + '</button>' +
      '<input id="q-' + k.replace(':', '-') + '" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-q="' + k + '" value="' + esc(v) + '" placeholder="0" aria-label="Anzahl">' +
      '<button data-a="qty" data-k="' + k + '" data-d="1" aria-label="Mehr">' + ic('plus') + '</button></span>';
  }
  U.qtyCtl = qtyCtl;
  /* Schiff oder Abwehranlage. Links öffnet ein Tipp das Blatt mit Bild und Werten, rechts wird gleich gebaut:
     „+“ zählt ein Stück dazu, „max“ nimmt alles, was das Lager hergibt. Dann klappt die Zeile auf und zeigt Stückzahl,
     Summe und den Knopf zum Bauen. Offen ist immer nur eine Zeile (U.ui.uopen). Die Zahl am Bild ist der Bestand. */
  function unitRow(p, kind, id) {
    const S = U.S, def = E.unitDef(kind, id), i = E.unitInfo(S, p, kind, id), have = (kind === 's' ? p.ships[id] : p.def[id]) || 0, k = kind + ':' + id;
    const open = U.ui.uopen === k && !i.err, q = open ? Math.max(0, Math.floor(Number(U.ui.qty[k]) || 0)) : 0, n = Math.max(1, q);
    const body = i.locked ? lockLine(i.miss) : '<span class="meta" data-uc>' + U.cost(def.cost, p, n) + (i.err && i.err !== 'Rohstoffe fehlen' ? '<span class="eta">' + i.err + '</span>' : '') + '</span>';
    const info = '<button class="rowb" data-a="info" data-k="' + (kind === 's' ? 'ship' : 'def') + '" data-id="' + id + '"><span class="mtile sm">' + U.mthumb(id) + (have ? '<i class="cnt" aria-hidden="true">' + (have >= 1e4 ? U.short(have) : num(have)) + '</i>' : '') + '</span>' +
      '<span class="grow"><span class="ttl">' + def.name + (have ? '<span class="vh">, ' + num(have) + ' vorhanden</span>' : '') + (i.locked ? '' : ' <span class="lv t" data-ut>' + ic('uhr') + U.dur(i.time * n) + '</span>') + '</span>' + body + '</span></button>';
    const quick = i.locked ? planBtn(kind === 's' ? 'ship' : 'def', id) : i.err === 'Rohstoffe fehlen' ? '<span class="uw eta" data-etas="' + def.cost.join(',') + '"></span>' : i.err ? '' :
      '<span class="uq"><button class="qb" data-a="uadd" data-k="' + k + '" aria-label="' + def.name + ': ein Stück mehr">' + ic('plus') + '</button>' +
      '<button class="qb" data-a="umax" data-k="' + k + '" aria-label="' + def.name + ': so viele wie möglich">max</button></span>';
    const ctl = open ? '<span class="uctl">' + qtyCtl(k) + '<button class="chip" data-a="qty" data-k="' + k + '" data-d="10">+10</button>' +
      '<button class="btn" data-a="produce" data-k="' + kind + '" data-id="' + id + '"' + (q < 1 || q > i.max ? ' disabled' : '') + '>' + (q > 1 ? num(q) + ' Stück bauen' : 'Bauen') + '</button></span>' : '';
    return '<div class="row cmp unit' + (i.locked ? ' locked' : '') + (open ? ' open' : '') + '">' + info + quick + ctl + '</div>';
  }
  function units(p, kind) {
    /* Ohne Werft bleibt die Liste stehen: So lässt sich schon ein Schiff als Bauplan merken. */
    let h = p.bld.werft > 0 ? queueRows(p, ['unit']) : '<div class="card" style="margin-bottom:10px"><h3>Keine Raumwerft auf ' + esc(p.name) + '</h3><p>Schiffe und Verteidigungsanlagen entstehen in der Raumwerft. Sie braucht eine Montagehalle der Stufe 2.</p><div class="foot"><button class="btn ghost sm" data-a="sub" data-v="gebaeude">Zu den Gebäuden</button></div></div>';
    for (const id of (kind === 's' ? D.SHIP_ORDER.filter(x => !D.SHIP[x].unique) : D.DEF_ORDER)) h += unitRow(p, kind, id);
    return h;
  }
  V.ausbau = function () {
    const ui = U.ui, p = U.cur(), pi = E.planInfo(U.S, p);
    const dot = t => {                                    // Punkt am Reiter: Dort fehlt noch etwas für den Bauplan (gelb: lässt sich jetzt beginnen)
      if (!pi) return '';
      if (pi.done) return t === PLAN_TAB[pi.k] ? '<i class="st easy"></i><span class="vh">, Bauplan erfüllt</span>' : '';
      const mine = pi.steps.filter(st => st.k === (t === 'forschung' ? 'tech' : t === 'gebaeude' ? 'bld' : ''));
      return mine.length ? '<i class="st' + (mine.some(st => st.open) ? ' mid' : '') + '"></i><span class="vh">, ' + (mine.every(st => st.run) ? 'für den Bauplan in Arbeit' : 'fehlt für den Bauplan') + '</span>' : '';
    };
    let h = '<div class="seg nw" role="tablist">' + [['gebaeude', 'Gebäude'], ['forschung', 'Forschung'], ['werft', 'Werft'], ['abwehr', 'Abwehr']].map(t =>
      '<button role="tab" data-a="sub" data-v="' + t[0] + '" aria-selected="' + (ui.sub === t[0]) + '">' + t[1] + dot(t[0]) + '</button>').join('') + '</div>';
    h += planBlock(p, ui.sub);
    if (ui.sub === 'gebaeude') h += buildings(p);
    else if (ui.sub === 'forschung') h += research(p);
    else h += units(p, ui.sub === 'werft' ? 's' : 'd');
    return h;
  };

  /* ================= Flotte ================= */
  /* Flaggschiff: eine Zeile mit Namen, Stufe und Standort. Preis und Indienststellung stehen im Blatt dahinter. */
  function flagRow(p) {
    const S = U.S, i = E.flagInfo(S, p);
    if (i.state === 'none') {
      if (i.locked && !((p.bld.werft || 0) >= 3)) return '';                 // ganz am Anfang noch kein Thema
      return '<button class="row tap cmp" data-a="flagOpen"><span class="mtile sm">' + U.mthumb('flagg') + '</span><span class="grow"><span class="ttl">Flaggschiff</span>' +
        (i.locked ? lockLine(i.miss) : '<span class="sub">' + (i.err ? 'Noch nicht in Dienst gestellt' : 'Du kannst es jetzt in Dienst stellen') + '</span>') + '</span>' + (!i.locked && !i.err ? '<span class="tag mid">bereit</span>' : '') + ic('chev', 'go') + '</button>';
    }
    const w = i.where;
    const st = i.state === 'bau' ? 'Im Bau, fertig in ' + cd(i.until) : i.state === 'repair' ? 'Wird geborgen, einsatzbereit in ' + cd(i.until)
      : w && w.planet ? 'Liegt auf ' + esc(w.planet.name) + (w.planet.id === p.id && i.cost && !i.err ? ', Ausbau möglich' : '') : w && w.fleet ? 'Unterwegs: ' + E.MISSION[w.fleet.m] : 'Unterwegs';
    return '<button class="row tap cmp" data-a="flagOpen"><span class="mtile sm">' + U.mthumb('flagg') + '</span><span class="grow"><span class="ttl">' + esc(i.name) + ' <span class="lv">Flaggschiff, Stufe ' + i.lvl + '</span></span>' +
      '<span class="sub">' + st + '</span></span>' + ic('chev', 'go') + '</button>';
  }
  V.flotte = function () {
    const S = U.S, p = U.cur();
    let h = '';
    for (const f of U.hostile()) h += raidCard(f);
    const fl = S.fleets.filter(f => f.own === 'p');
    h += '<div class="stat"><span>' + E.fleetsOut(S) + ' von ' + E.fleetSlots(S) + ' Flotten unterwegs' + (E.expSlots(S) ? ', ' + E.expOut(S) + ' von ' + E.expSlots(S) + ' Expeditionen' : '') + '</span>' +
      (fl.length ? '<button class="chip sm" data-a="jump" data-v="galaxie" data-g="karte">' + ic('t_galaxie') + 'Karte</button>' : '') + '</div>';
    h += fl.map(fleetRow).join('');
    h += '<div class="grp">Auf ' + esc(p.name) + '</div>';
    const ids = D.SHIP_ORDER.filter(id => p.ships[id] >= 1 && id !== 'flagg');
    if (ids.length) h += '<div class="hangar">' + ids.map(id => '<button class="hg" data-a="info" data-k="ship" data-id="' + id + '"><span class="mtile sm">' + U.mthumb(id) + '</span><span class="grow"><b>' + D.SHIP[id].name + '</b>' +
      '<span class="n">' + num(p.ships[id]) + U.x.vetTag(id).replace(' <span class="lv vet">', ', <span class="vet">') + '</span></span></button>').join('') + (ids.length % 2 ? '<span class="hg"></span>' : '') + '</div>';
    else if (!(p.ships.flagg >= 1)) h += '<p class="empty" style="padding-bottom:10px">Hier stehen keine Schiffe. Gebaut werden sie unter Ausbau, Werft.</p>';
    if (ids.length || p.ships.flagg >= 1) h += '<div class="act-row"><button class="btn" data-a="jump" data-v="galaxie" data-g="system">Ziel in der Galaxie wählen</button></div>';
    h += flagRow(p) + U.x.fleet();
    const defs = D.DEF_ORDER.filter(id => p.def[id] >= 1);
    h += '<button class="row tap cmp" data-a="jump" data-v="ausbau" data-s="abwehr"><span class="ico sm">' + ic('flak') + '</span><span class="grow"><span class="ttl">Abwehr</span><span class="sub">' + (defs.length ? U.unitList(p.def, D.DEF) : 'Dieser Planet hat keine Verteidigungsanlagen.') + '</span></span>' + ic('chev', 'go') + '</button>';
    return h;
  };

  /* ================= Galaxie ================= */
  function zone(sys) {
    for (const id in D.FACTION) { const F = D.FACTION[id]; if (sys >= F.from && sys <= F.to) return id === 'feste' ? 'Ende des Sternenarms' : 'Gebiet ' + F.adj; }
    const d = Math.abs(sys - K.homeSys);
    return d === 0 ? 'Heimatsystem' : 'Freier Raum';
  }
  function threatBy(budget, tech) {                     // Kampfschiffe auf dem gewählten Planeten gegen den Wert des Gegners
    const S = U.S, p = U.cur();
    let mine = 0;
    for (const id in p.ships) if (D.SHIP[id].a >= 40) mine += E.sum3(D.SHIP[id].cost) * p.ships[id];
    if (!mine) return 'none';
    mine *= 1 + 0.12 * ((S.tech.waffen || 0) + (S.tech.schild || 0) + (S.tech.panzer || 0)) / 3 - 0.12 * tech;
    return mine >= budget * 1.6 ? 'easy' : mine >= budget * 0.7 ? 'mid' : 'hard';
  }
  U.threat = (kind, lvl) => threatBy(E.npcTemplate(kind, lvl).budget, Math.floor(lvl / 3));
  U.bossThreat = b => { let v = 0; for (const id in b.s) v += E.sum3(D.SHIP[id].cost) * b.s[id]; return threatBy(v, b.tech); };
  function bossRow(b, onMap) {                          // Bossflotte oder Schwarm der Stillen
    const inv = b.k === 'inv';
    return '<button class="row tap cmp bossr" data-a="' + (onMap ? 'foeGo' : 'target') + '" data-s="' + b.sys + '" data-p="' + (inv ? K.invPos : K.bossPos) + '">' + (onMap ? '' : '<span class="pos"></span>') + '<span class="pd t-boss' + (inv ? ' inv' : '') + '">' + ic('boss') + '</span>' +
      '<span class="grow"><span class="ttl">' + esc(b.n) + '</span><span class="sub">' + (inv ? 'Schwarm der Stillen' + (onMap ? ' in System ' + b.sys : '') + ', noch ' + Math.round(E.bossLeft(b) * 100) + ' % kampffähig'
        : 'Bossflotte' + (onMap ? ' in System ' + b.sys : '') + ', zieht in ' + cd(b.moveAt) + ' weiter') + '</span></span>' +
      '<span class="tags-col"><span class="tag ' + U.bossThreat(b) + '">Stufe ' + b.l + '</span>' + (b.spy ? '<span class="tag">' + ic('spio') + 'Bericht</span>' : '') + '</span></button>';
  }
  /* Besetzter Platz als Zeile. Freie Plätze stehen darunter als Felder (freeCell), der Tiefraum als Knopf. */
  function systemRow(t) {
    if (t.boss) return bossRow(t.npc, false);
    const info = t.info;
    let disc, title, sub, tags = '';
    if (t.kind === 'own') { disc = 't-' + info.type + ' o-own'; title = esc(t.planet.name); sub = info.typeName + ', deine Welt'; }
    else {
      const n = t.npc;
      disc = 't-' + info.type + (n.v ? ' o-vas' : n.k === 'wrack' ? '' : ' o-' + n.k);
      title = esc(n.n);
      sub = n.v ? 'Tributwelt, zahlt an deine Heimatwelt' : n.k === 'pirat' ? 'Piratennest' : n.k === 'wrack' ? 'Niemand zu Hause, Lager voll' : n.cap ? 'Hauptwelt, ' + D.FACTION[n.f].name : D.FACTION[n.f].name;
      if (n.v) tags += '<span class="tag mid">Tribut</span>';
      else if (n.k !== 'wrack') tags += '<span class="tag ' + U.threat(n.k, t.lvl) + '">Stufe ' + t.lvl + '</span>';
      if (n.spy) tags += '<span class="tag">' + ic('spio') + 'Bericht</span>';
    }
    if (t.debris) tags += '<span class="tag">' + ic('truemmer') + U.short(t.debris.erz + t.debris.sil) + '</span>';
    return '<button class="row tap cmp" data-a="target" data-s="' + t.sys + '" data-p="' + t.pos + '"><span class="pos">' + t.pos + '</span><span class="pd ' + disc + '"></span>' +
      '<span class="grow"><span class="ttl">' + title + '</span><span class="sub">' + sub + '</span></span><span class="btn-row" style="justify-content:flex-end">' + tags + '</span></button>';
  }
  function freeCell(t) {
    const info = t.info, tr = info.trait && info.trait !== 'weit';
    return '<button class="fp' + (tr ? ' tr' : '') + '" data-a="target" data-s="' + t.sys + '" data-p="' + t.pos + '" aria-label="Freier Platz ' + t.pos + ', ' + info.typeName + ', ' + info.fields + ' Felder' +
      (tr ? ', ' + D.TRAIT[info.trait].name : '') + (t.debris ? ', Trümmerfeld' : '') + '"><b><i class="pd xs t-' + info.type + '"></i>' + t.pos + '</b><span>' + (t.debris ? ic('truemmer') : '') + info.fields + ' Felder</span></button>';
  }
  function systemSummary(sys) {
    const rows = E.systemView(U.S, sys, U.S.t), c = { own: 0, foe: 0, wrack: 0, free: 0, deb: 0 };
    for (const t of rows) {
      if (t.kind === 'own') c.own++; else if (t.kind === 'npc') { if (t.npc.k === 'wrack') c.wrack++; else c.foe++; } else if (t.kind !== 'tief') c.free++;
      if (t.debris) c.deb++;
    }
    const out = [];
    if (c.own) out.push(c.own === 1 ? 'deine Welt' : c.own + ' deiner Welten');
    if (c.foe) out.push(c.foe + (c.foe === 1 ? ' Gegner' : ' Gegner'));
    if (c.wrack) out.push(c.wrack + (c.wrack === 1 ? ' verlassene Welt' : ' verlassene Welten'));
    if (c.free) out.push(c.free + (c.free === 1 ? ' freier Platz' : ' freie Plätze'));
    if (c.deb) out.push(c.deb + (c.deb === 1 ? ' Trümmerfeld' : ' Trümmerfelder'));
    return out.join(', ');
  }
  /* Leiste über der Galaxie: Karte oder System, daneben der Systemwechsel. Sie bleibt beim Scrollen stehen. */
  function galBar(sys, gv) {
    return '<div class="gbar"><div class="tgl" role="tablist">' + [['karte', 'Karte'], ['system', 'System']].map(t =>
      '<button role="tab" data-a="gview" data-v="' + t[0] + '" aria-selected="' + (gv === t[0]) + '">' + t[1] + '</button>').join('') + '</div>' +
      '<button class="nav-b" data-a="gsys" data-d="-1" aria-label="Vorheriges System"' + (sys <= 1 ? ' disabled' : '') + '>' + ic('back') + '</button>' +
      '<div class="sys"><b>System ' + sys + '</b><small>' + zone(sys) + '</small></div>' +
      '<button class="nav-b" data-a="gsys" data-d="1" aria-label="Nächstes System"' + (sys >= K.systems ? ' disabled' : '') + '>' + ic('chev') + '</button></div>';
  }
  /* Zeichen der Karte für Lohnendes: Welche zu sehen sind, wählt man unter der Karte. Die Wahl steht im Spielstand.
     Freie Welten sind von selbst nur zu sehen, solange gerade eine Kolonie möglich ist. */
  const MARKS = [['trm', 'Trümmer', 'Trümmerfelder, für die sich der Flug lohnt'], ['beute', 'Beute', 'bekannte Beute: verlassene Außenposten und ausgespähte Lager'], ['welt', 'Freie Welten', 'die größten freien Welten mit Bonus']];
  U.markOn = function (kind) {
    const S = U.S, m = S.settings.marks;
    if (m && typeof m === 'object' && typeof m[kind] === 'boolean') return m[kind];
    return kind === 'welt' ? S.planets.length < E.maxPlanets(S) : true;
  };
  U.marks = function () {                               // je Stand des Spiels einmal rechnen: Seite und Karte fragen im selben Takt
    const S = U.S;
    if (!U._marks || U._marks.s !== S || U._marks.t !== S.t) U._marks = { s: S, t: S.t, v: E.mapMarks(S, S.t) };
    return U._marks.v;
  };
  function markLine(sys) {                              // was die Zeichen am gewählten System bedeuten
    const mk = U.marks().sys[sys] || {}, out = [];
    if (mk.trm && U.markOn('trm')) out.push('Trümmer mit ' + num(mk.trm) + ' Rohstoffen');
    if (mk.beute && U.markOn('beute')) out.push('Beute bis ' + num(mk.beute));
    if (mk.welt && U.markOn('welt')) out.push(mk.welt.typeName + ' auf Platz ' + mk.welt.pos + ' mit ' + mk.welt.fields + ' Feldern, ' + D.TRAIT[mk.welt.trait].text);
    return out.length ? '<span class="sub fit">Lohnt sich: ' + out.join(', ') + '</span>' : '';
  }
  function mapView() {
    const S = U.S, sys = U.ui.gsys, own = S.fleets.filter(f => f.own === 'p'), foes = U.hostile(), M = U.marks();
    let h = '<button class="gmap" id="gmap" data-a="mapTap" aria-label="Karte des Sternenarms mit 60 Systemen. Gewählt ist System ' + sys + '. Antippen wählt ein System."><canvas id="mapCv"></canvas><canvas id="mapFx"></canvas></button>' +
      '<div class="chips mkf" role="group" aria-label="Zeichen auf der Karte">' + MARKS.filter(c => c[0] !== 'welt' || S.planets.length < K.maxPlanets).map(c =>
        '<button class="chip sm" data-a="mapMark" data-v="' + c[0] + '" aria-pressed="' + U.markOn(c[0]) + '" aria-label="' + c[1] + ' zeigen: ' + c[2] + ', ' + M.n[c[0]] + ' auf der Karte">' + U.markSvg(c[0]) + c[1] +
        (M.n[c[0]] ? '<b class="num">' + M.n[c[0]] + '</b>' : '') + '</button>').join('') + '</div>' +
      '<button class="row tap cmp" data-a="gview" data-v="system"><span class="pos num">' + sys + '</span><span class="grow"><span class="ttl">Planeten in System ' + sys + '</span>' +
      '<span class="sub">' + systemSummary(sys) + '</span>' + markLine(sys) + '</span>' + ic('chev', 'go') + '</button>';
    if (S.boss) h += bossRow(S.boss, true);
    if (S.inv) for (const n of S.inv.nodes) h += bossRow(n, true);
    for (const f of foes) h += raidCard(f);
    if (own.length) h += '<div class="grp">Unterwegs</div>' + own.map(fleetRow).join('');
    h += '<div class="sec" style="padding-top:12px"><button class="chip sm" data-a="legend" aria-expanded="' + !!U.ui.legend + '">' + (U.ui.legend ? 'Zeichen ausblenden' : 'Zeichen der Karte erklären') + '</button>' +
      (U.ui.legend ? '<ul class="lg" style="margin-top:10px"><li><i class="d own"></i>deine Welten</li><li><i class="d pir"></i>Piraten</li><li><i class="d emp"></i>Imperium</li><li><i class="d cap"></i>Hauptwelt</li>' +
      '<li><i class="d f1"></i>Hinflug</li><li><i class="d f2"></i>Rückflug</li><li><i class="d f3"></i>Angriff auf dich</li><li><i class="d ring"></i>deine Welt wird angegriffen</li><li><i class="d boss"></i>Bossflotte</li>' +
      (S.inv && S.inv.nodes.length ? '<li><i class="d boss inv"></i>Schwarm der Stillen</li>' : '') +
      '<li>' + U.markSvg('trm') + 'Trümmerfeld, das den Flug lohnt</li><li>' + U.markSvg('beute') + 'bekannte Beute</li><li>' + U.markSvg('welt') + 'große freie Welt mit Bonus</li></ul>' +
      '<p class="note" style="margin-top:8px">Was sich lohnt, wächst mit deiner Förderung: Trümmer ab ' + num(M.min.trm) + ', Beute ab ' + num(M.min.beute) + ' Rohstoffen.</p>' : '') + '</div>';
    return h;
  }
  V.galaxie = function () {
    const S = U.S, sys = U.ui.gsys, p = U.cur(), gv = U.ui.gview;
    if (gv === 'karte') return galBar(sys, gv) + mapView();
    let h = galBar(sys, gv) + '<div class="arm-row"><div class="arm" id="arm" role="slider" aria-label="System wählen" aria-valuemin="1" aria-valuemax="' + K.systems + '" aria-valuenow="' + sys + '"><canvas id="armCv"></canvas></div>' +
      '<button class="nav-b" data-a="gsys" data-v="' + p.sys + '" aria-label="Zu ' + esc(p.name) + ' in System ' + p.sys + '"' + (sys === p.sys ? ' disabled' : '') + '>' + ic('heim') + '</button></div>';
    h += '<div class="swp"><button class="orbit" id="orbit" data-a="orbitTap" aria-label="System ' + sys + ' von oben: Planeten kreisen um die Sonne. Antippen öffnet ein Ziel, dieselben Ziele stehen in der Liste darunter."><canvas id="orbitCv" style="height:' + U.ORBIT_H + 'px"></canvas></button>';
    const rows = E.systemView(S, sys, S.t), occ = rows.filter(t => t.boss).concat(rows.filter(t => !t.boss && (t.kind === 'own' || t.kind === 'npc'))), free = rows.filter(t => t.kind === 'frei');
    h += occ.map(systemRow).join('');
    if (free.length) h += '<div class="grp">' + (free.length === 1 ? 'Freier Platz' : 'Freie Plätze') + (free.some(t => t.info.trait && t.info.trait !== 'weit') ? ', grüner Punkt: besondere Welt' : '') + '</div><div class="free">' + free.map(freeCell).join('') +
      '<span class="fp void" style="grid-column:span ' + ((4 - free.length % 4) % 4 || 1) + (free.length % 4 ? '' : ';display:none') + '"></span></div>';
    h += '<div class="act-row"><button class="btn ghost" data-a="target" data-s="' + sys + '" data-p="' + K.deepPos + '">' + ic('tief') + 'Expedition in den Tiefraum</button></div>';
    const here = S.fleets.filter(f => f.own === 'p' && (f.to[0] === sys || f.from[0] === sys));
    if (here.length) h += '<div class="grp">Unterwegs in diesem System</div>' + here.map(fleetRow).join('');
    return h + '</div>';
  };

  /* ================= Mehr ================= */
  const MORE = {};
  const CAT = { kampf: 'kampf', alarm: 'kampf', spio: 'flotte', flotte: 'flotte', expedition: 'flotte', ereignis: 'ereignis', system: 'ereignis' };
  U.msgCat = m => CAT[m.type];
  const MSG_ICON = { kampf: 'waffen', alarm: 'alarm', spio: 'spio', flotte: 't_flotte', expedition: 'tief', ereignis: 'en', system: 'funk' };
  /* Unterseiten geben entweder HTML zurück oder { head, body }: head bleibt mit der Titelleiste oben stehen. */
  MORE.nachrichten = function () {
    const S = U.S, f = U.ui.filter;
    const head = '<div class="chips fbar">' +
      [['alle', 'Alle'], ['kampf', 'Kämpfe'], ['flotte', 'Flotten'], ['ereignis', 'Ereignisse']].map(c => '<button class="chip" data-a="filter" data-v="' + c[0] + '" aria-pressed="' + (f === c[0]) + '">' + c[1] + '</button>').join('') + '</div>';
    const list = S.msgs.filter(m => f === 'alle' || CAT[m.type] === f);
    if (!list.length) return { head: head, body: '<p class="empty">' + (f === 'alle' || !S.msgs.length ? 'Keine Nachrichten.' : 'Keine Nachrichten in dieser Auswahl.') + '</p>' };
    const cap = U.ui.msgAll ? list.length : 40, fresh = U.ui.fresh || {};      // was eben erst gesehen wurde, trägt für diesen Besuch einen Punkt (U.markSeen, ui-core.js)
    const act = '<button class="btn ghost sm" data-a="delAll" aria-label="' + (list.length === 1 ? 'Die angezeigte Nachricht löschen' : 'Alle ' + list.length + ' angezeigten Nachrichten löschen') + '">' + ic('loeschen') + 'Leeren</button>';
    let h = '';
    /* Jede Zeile lässt sich nach links wischen (ui-sheets.js): Dahinter liegt „Löschen“. Solange die Zeile zu ist, bleibt der Knopf dahinter auch für Vorleser verborgen;
       „Nachricht löschen“ steht für alle, die nicht wischen, im geöffneten Blatt. */
    for (const m of list.slice(0, cap)) h += '<div class="swr' + (U.ui.swOpen === m.id ? ' open' : '') + '" data-sw="' + m.id + '">' +
      '<button class="swr-del" data-a="delMsg" data-id="' + m.id + '" tabindex="-1" aria-hidden="' + (U.ui.swOpen !== m.id) + '" aria-label="Nachricht löschen: ' + esc(m.title) + '"><span>' + ic('loeschen') + 'Löschen</span></button>' +
      U.msgRow(m, !m.read && !!fresh[m.id]) + '</div>';
    if (list.length > cap) h += '<div class="act-row"><button class="btn ghost" data-a="msgAll">' + (list.length - cap) + ' ältere zeigen</button></div>';
    return { head: head, act: act, body: (S.settings.swiped ? '' : '<p class="tip">' + ic('loeschen') + 'Nach links wischen löscht eine Nachricht.</p>') + h };
  };
  /* Zeile einer Nachricht: Symbol, Titel, Kurzfassung, Uhrzeit. Auch das Blatt „Während du weg warst“ benutzt sie. */
  U.msgRow = function (m, dot, attrs) {
    const g = U.gist(m);
    return '<button class="row tap cmp q' + (dot ? ' msg-unread' : '') + '" data-a="msg" data-id="' + m.id + '"' + (attrs || '') + '><span class="ico sm">' + ic(m.data && m.data.kind === 'digest' ? 'bericht' : MSG_ICON[m.type] || 'funk') + '</span>' +
      '<span class="grow"><span class="ttl">' + esc(m.title) + '</span>' + (g ? '<span class="sub c2">' + esc(g) + '</span>' : '') + '</span><span class="when">' + U.clock(m.t) + '</span></button>';
  };
  /* Die Seite „Aufträge“ (Laufbahn, Kontrakte, Tagesaufträge, Wegweiser) steht in ui-quest.js */
  MORE.haendler = function () {
    const S = U.S, p = U.cur(), mk = U.ui.market;
    let h = '<div class="grp">Wanderhändler</div><div class="sec" style="padding-top:8px">';
    if (!S.trader) h += '<p class="note">Gerade ist keiner da. Er kommt alle paar Stunden vorbei, manchmal folgt er auch einer Expedition nach Hause.</p></div>';
    else {
      h += '<p class="note" style="padding-bottom:8px">Angedockt an ' + esc(p.name) + ', bleibt noch <span class="num" data-cd="' + S.trader.until + '"></span>. Jedes Angebot gilt einmal.</p></div>';
      for (const o of S.trader.offers) {
        const can = !o.used && (o.pay.relikte || 0) <= S.relikte && D.RES.every(k => (o.pay[k] || 0) <= p.res[k]);
        h += '<div class="row cmp"><div class="grow"><div class="ttl">' + o.t + '</div><div class="sub">' + o.d + '</div>' +
          '<div class="meta"><span class="mute">Du bekommst</span>' + U.gain(o.get) + '</div><div class="meta"><span class="mute">Preis</span>' + U.gain(o.pay) + '</div>' +
          (!o.used && !E.rewardFit(S, p, o.get).ok ? '<div class="sub warn">Passt nicht ganz ins Lager von ' + esc(p.name) + '.</div>' : '') + '</div>' +
          '<button class="btn sm" data-a="traderBuy" data-id="' + o.id + '"' + (can ? '' : ' disabled') + '>' + (o.used ? 'Gekauft' : 'Kaufen') + '</button></div>';
      }
    }
    const ms = U.marketSum();
    const chips = (which, sel) => D.RES.map(k => '<button class="chip" data-a="market" data-w="' + which + '" data-v="' + k + '" aria-pressed="' + (sel === k) + '">' + ic(k) + D.RES_SHORT[k] + '</button>').join('');
    /* Kontingent: Der Stand läuft mit (patchLive), im Text der Seite steht nur, wann es wieder voll ist. So baut sich die Seite nicht im Sekundentakt neu auf. */
    const mi = E.marketInfo(S, mk.from, S.t), fullAt = Math.round((S.t + mi.fullIn) / 1000) * 1000;
    h += '<div class="grp">Rohstoffbörse</div><div class="sec" style="padding-top:8px"><p class="note">Die Kurse schwanken alle 30 Minuten, die Börse behält 12 % ein. Getauscht wird im Lager von ' + esc(p.name) + '.</p>' +
      '<div class="mq"><div class="mq-l"><span>Kontingent</span><span>noch <b data-mq="' + mk.from + '"></b> ' + D.RES_NAME[mk.from] + (mi.fullIn > 0 ? ', voll in <span class="num" data-cd="' + fullAt + '"></span>' : '') + '</span></div>' +
      '<div class="pb"><b data-mqb="1"></b></div><p class="note">Die Börse nimmt höchstens den Wert von ' + K.marketHours + ' Stunden deiner Förderung ab. Das Kontingent füllt sich binnen eines Tages wieder.</p></div>' +
      '<div class="field" style="margin-top:10px"><label>Ich gebe</label><div class="chips">' + chips('from', mk.from) + '</div></div>' +
      '<div class="field" style="margin-top:10px"><label>Ich bekomme</label><div class="chips">' + chips('to', mk.to) + '</div></div>' +
      '<div class="field" style="margin-top:10px"><label for="q-market">Menge ' + D.RES_NAME[mk.from] + ' (im Lager: <span data-rs="' + p.id + ':' + mk.from + ':n"></span>)</label>' +
      '<div class="unit-ctl" style="margin-top:0"><input id="q-market" style="width:130px;flex:none" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-q="market" value="' + esc(U.ui.qty.market || '') + '" placeholder="0">' +
      [10, 50, 100].map(x => '<button class="chip" data-a="marketPct" data-v="' + x + '">' + (x === 100 ? 'alles' : x + ' %') + '</button>').join('') + '</div></div>' +
      '<div class="sum" id="mkSum" style="grid-template-columns:1fr">' + ms.html + '</div>' +
      '<div style="margin-top:12px"><button class="btn wide" id="mkBtn" data-a="trade"' + (ms.ok ? '' : ' disabled') + '>Tauschen</button></div></div>';
    return h;
  };
  U.marketSum = function () {
    const S = U.S, p = U.cur(), mk = U.ui.market, same = mk.from === mk.to;
    const rate = same ? 0 : E.marketRate(S, mk.from, mk.to, S.t), amt = Math.max(0, Math.floor(Number(U.ui.qty.market) || 0)), over = amt > p.res[mk.from], much = !over && amt > E.marketInfo(S, mk.from, S.t).max;
    return { ok: !same && amt >= 1 && !over && !much && amt * rate >= 1,
      html: (same ? '<div><span>Kurs</span><span>Wähle zwei verschiedene Rohstoffe</span></div>'
        : '<div><span>Kurs</span><span>100 ' + D.RES_SHORT[mk.from] + ' für ' + num(100 * rate) + ' ' + D.RES_SHORT[mk.to] + '</span></div>' +
          '<div><span>Du bekommst</span><span' + (over || much ? ' class="err"' : '') + '>' + (over ? 'So viel liegt nicht im Lager' : much ? 'Mehr als das Kontingent' : num(amt * rate) + ' ' + D.RES_NAME[mk.to]) + '</span></div>') };
  };
  U.marketPatch = function () {
    const ms = U.marketSum(), sum = U.$('#mkSum'), b = U.$('#mkBtn');
    if (sum) sum.innerHTML = ms.html;
    if (b) b.disabled = !ms.ok;
  };
  MORE.offiziere = function () {
    const S = U.S;
    let h = '<div class="stat"><span>Jeder Rang wirkt dauerhaft und für alle Planeten.</span></div>';
    for (const id of D.OFFICER_ORDER) {
      const o = D.OFFICER[id], i = E.officerInfo(S, id);
      const pips = '<span class="pips" aria-label="Rang ' + i.rank + ' von ' + i.max + '">' + Array.from({ length: i.max }, (x, k) => '<i' + (k < i.rank ? ' class="on"' : '') + '></i>').join('') + '</span>';
      h += '<div class="row cmp" style="align-items:flex-start"><span class="ico">' + ic(o.icon) + '</span><div class="grow"><div class="ttl">' + o.name + ' ' + pips + '</div><div class="sub">' + o.role + '</div>' +
        '<div class="sub" style="color:var(--ivory)">' + o.text + ' je Rang' + (i.rank ? ' (jetzt ' + i.rank + '×)' : '') + '</div></div>' +
        (i.cost == null ? '<span class="tag">Höchster Rang</span>' : '<button class="btn sm" data-a="hire" data-id="' + id + '"' + (i.can ? '' : ' disabled') + '>' + (i.rank ? 'Befördern' : 'Anheuern') +
          ' <span class="c c-relikte">' + ic('relikte') + i.cost + '</span></button>') + '</div>';
    }
    return h + '<div class="sec"><p class="note">Relikte bekommst du für Aufträge und Tagesaufträge, auf Expeditionen und bei Siegen über starke Gegner.</p></div>';
  };
  /* Leitstand: je Planet eine Karte mit Lager, Bauschleife und Empfehlung. Die Knöpfe gelten für den Planeten der Karte,
     gewechselt wird dafür nicht. Lagerstände und Restzeiten laufen über data-rs und data-cd mit. */
  MORE.imperium = function () {
    const S = U.S, sp = E.spent(S), cur = U.cur(), many = S.planets.length > 1;
    let h = '<div class="stat"><span>' + S.planets.length + ' von ' + E.maxPlanets(S) + ' möglichen Planeten</span><span>' + num((sp.eco + sp.mil) / 1000) + ' Punkte</span></div>';
    const tot = { erz: 0, sil: 0, he3: 0 };
    for (const p of S.planets) {
      const r = E.rates(S, p, S.t), raid = E.raidsOn(S, p)[0], adv = E.advise(S, p), q = p.bq[0], at = ' data-pid="' + p.id + '"';
      for (const k of D.RES) tot[k] += r.prod[k];
      h += '<section class="lp' + (raid ? ' warn' : '') + '" aria-label="' + esc(p.name) + '">' +
        '<button class="lp-h" data-a="planet" data-id="' + p.id + '" data-go="1"><span class="pd sm t-' + D.POS[p.pos].type + (p.id === cur.id ? ' o-own' : '') + '"></span><span class="grow"><span class="ttl">' + esc(p.name) +
          ' <span class="lv">' + p.sys + ':' + p.pos + ', ' + E.fieldsUsed(p) + ' von ' + E.fieldsMax(p) + ' Feldern</span></span></span>' + ic('chev', 'go') + '</button>' +
        (raid ? '<div class="lp-l warn">' + ic('alarm') + '<span class="grow">Angriff in ' + cd(raid.t1) + '</span><button class="chip sm" data-a="evade"' + at + '>Ausweichen</button></div>' : '') +
        '<div class="lp-l"><span class="cost grow">' + D.RES.map(k => '<span class="c c-' + k + (p.res[k] >= r.cap[k] ? ' lack' : '') + '">' + ic(k) + '<span data-rs="' + p.id + ':' + k + ':s"></span>' + (p.res[k] >= r.cap[k] ? '<span class="vh"> Lager voll</span>' : '') + '</span>').join('') + '</span>' +
          (many ? '<button class="chip sm" data-a="collect"' + at + '>Hierher holen</button>' : '') + '</div>' +
        '<div class="lp-l">' + ic('robo') + '<span class="grow">' + (q ? D.BLD[q.id].name + ' ' + q.lvl + ', noch ' + cd(q.end) + (p.bq.length > 1 ? ', ' + (p.bq.length - 1) + ' in der Schleife' : '') : 'Bauschleife leer') + '</span>' +
          '<button class="chip sm" data-a="pbld"' + at + '>Gebäude</button></div>' +
        (adv && adv.best ? '<div class="lp-l">' + ic(adv.best.id) + '<span class="grow"><b>' + D.BLD[adv.best.id].name + ' auf Stufe ' + adv.best.info.lvl + '</b><span class="sub">' + U.adviceText(adv) + '</span>' + whyNot(adv.best.info, p.id) + '</span>' +
          '<button class="btn sm" data-a="build" data-id="' + adv.best.id + '"' + at + (adv.best.info.err ? ' disabled' : '') + '>' + (adv.best.info.lvl > 1 ? 'Ausbauen' : 'Bauen') + '</button></div>' : '') +
        '</section>';
    }
    h += '<div class="grp">Förderung aller Planeten je Stunde</div><div class="two">' + D.RES.map(k => '<div><span class="c c-' + k + '">' + ic(k) + D.RES_NAME[k] + '</span><span>+' + U.short(tot[k]) + '</span></div>').join('') +
      '<div><span>Ausbau, Forschung</span><span>' + U.short(sp.eco / 1000) + '</span></div><div><span>Flotte, Abwehr</span><span>' + U.short(sp.mil / 1000) + '</span></div><div><span>Punkte gesamt</span><span>' + U.short((sp.eco + sp.mil) / 1000) + '</span></div></div>';
    h += '<div class="grp">Forschung</div><div class="two">' + D.TECH_ORDER.map(id => '<div><span>' + D.TECH[id].name + '</span><span>' + (S.tech[id] || 0) + '</span></div>').join('') + '</div>';
    return h;
  };
  MORE.rangliste = function () {
    const S = U.S, rows = E.ranking(S, Math.floor(S.t / 60e3) * 60e3);      // die Punkte der anderen wachsen stetig: einmal je Minute reicht, sonst baut sich die Seite im Sekundentakt neu auf
    return '<div class="sec" style="padding-top:10px"><p class="note">1 Punkt je 1.000 verbaute Rohstoffe. Die anderen Kommandanten des Sternenarms schlafen nicht.</p><table class="tbl" style="margin-top:6px"><tbody>' +
      rows.map((r, i) => '<tr' + (r.me ? ' class="me"' : '') + '><td>' + (i + 1) + '. ' + esc(r.name) + '</td><td>' + num(r.pts) + '</td></tr>').join('') + '</tbody></table></div>';
  };
  MORE.einstellungen = function () {
    const S = U.S;
    return '<div class="row"><div class="grow"><div class="ttl">Kommandant</div><div class="sub">' + esc(S.name) + '</div></div><button class="btn ghost sm" data-a="renameMe">Ändern</button></div>' +
      '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Überfälle</div><div class="sub">Wie oft Piraten deine Planeten angreifen. Vergeltung nach eigenen Angriffen auf Imperien gibt es nur, wenn Überfälle an sind.</div>' +
      '<div class="chips" style="margin-top:8px">' + [['aus', 'Aus'], ['normal', 'Normal'], ['hart', 'Hart']].map(c => '<button class="chip" data-a="raids" data-v="' + c[0] + '" aria-pressed="' + (S.settings.raids === c[0]) + '">' + c[1] + '</button>').join('') + '</div></div></div>' +
      '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Töne</div><div class="sub">Kurze Töne für fertige Bauten, Forschung, Alarm und Kämpfe. Am iPhone bleiben sie stumm, solange der Stummschalter an ist.</div>' +
      '<div class="chips" style="margin-top:8px">' + [['an', 'An'], ['aus', 'Aus']].map(c => '<button class="chip" data-a="sound" data-v="' + c[0] + '" aria-pressed="' + ((S.settings.sound !== false) === (c[0] === 'an')) + '">' + c[1] + '</button>').join('') + '</div></div></div>' +
      '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Musik</div><div class="sub">Ruhiger Klangteppich, im Gerät erzeugt. Naht ein Angreifer, kommt ein Puls dazu, der mit der Nähe schneller wird. Im Kampfbericht treibt eine schnelle Figur.</div>' +
      '<div class="chips" style="margin-top:8px">' + [['an', 'An'], ['aus', 'Aus']].map(c => '<button class="chip" data-a="music" data-v="' + c[0] + '" aria-pressed="' + ((S.settings.music !== false) === (c[0] === 'an')) + '">' + c[1] + '</button>').join('') + '</div></div></div>' +
      '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Spielstand sichern</div><div class="sub">Der Spielstand liegt nur auf diesem Gerät' + (U.saveOk === false ? ' und kann hier gerade nicht dauerhaft gespeichert werden' : '') + '. Mit einer Sicherung als Text kannst du ihn aufbewahren oder auf ein anderes Gerät mitnehmen.</div>' +
      '<div class="btn-row" style="margin-top:8px"><button class="btn ghost sm" data-a="backup">Sicherung anzeigen</button><button class="btn ghost sm" data-a="restore">Sicherung einspielen</button></div></div></div>' +
      (U.errors.length || U.brokenSave() ? '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Fehlerprotokoll</div><div class="sub">' + (U.errors.length ? (U.errors.length === 1 ? 'Ein Fehler wurde' : U.errors.length + ' Fehler wurden') + ' aufgezeichnet.' : '') +
        (U.brokenSave() ? (U.errors.length ? ' ' : '') + 'Ein Spielstand, der sich nicht laden ließ, liegt bei.' : '') + '</div><div class="btn-row" style="margin-top:8px"><button class="btn ghost sm" data-a="diag">Ansehen und kopieren</button></div></div></div>' : '') +
      '<div class="row" style="align-items:flex-start"><div class="grow"><div class="ttl">Neu anfangen</div><div class="sub">Löscht das Werk und startet in einem neu gewürfelten Sternenarm.</div><div class="btn-row" style="margin-top:8px"><button class="btn danger sm" data-a="askReset">Spielstand löschen</button></div></div></div>' +
      '<div class="sec"><p class="note">Sternwerk ' + D.VERSION + '</p></div>';
  };
  MORE.hilfe = function () {
    const sec = U.helpSec;
    return sec('So läuft das Werk', 'Minen fördern Erz, Silikat und Helium-3, auch wenn die App zu ist. Ist ein Lager voll, steht die Förderung für diesen Rohstoff. Vor längeren Pausen lohnt sich ein größeres Lager.') +
      sec('Kopfzeile', 'Oben links steht der gewählte Planet, ein Tipp wechselt ihn. Daneben siehst du, was dort gerade gebaut, im Labor erforscht und in der Werft gefertigt wird, jeweils mit Restzeit und Fortschritt; ein Tipp führt zur Schleife. Darunter stehen Erz, Silikat, Helium-3, Energie und Relikte, bei den Rohstoffen mit der Förderung je Stunde. Ein Tipp auf einen Vorrat zeigt Förderung, Lagergröße und wann das Lager voll ist. Die Kopfzeile bleibt auf jeder Seite stehen. Belohnungen gehen ins Lager des gewählten Planeten. Passt eine nicht hinein, fragt das Spiel vorher, wohin damit.') +
      sec('Energie', 'Jede Mine braucht Strom. Steht bei der Energie ein Minus, laufen alle Minen nur noch anteilig. Solarfelder liefern nah an der Sonne mehr, He-3-Sammler auf kalten Außenplätzen. In der Gebäudeliste steht bei Minen und Kraftwerken rechts neben der Stufe ein kleiner Blitz: wie viel Energie die nächste Stufe braucht oder bringt. Rot heißt: Der Strom reicht dann nicht; was schon in der Bauschleife ist, zählt dabei mit. Ein Tipp auf die Zeile zeigt bei den Kosten auch, wie die Energie danach steht.') +
      sec('Werksansicht', 'Auf der Basis-Seite siehst du dein Werk von der Oberfläche aus. Wisch seitlich durch die Anlage. Jedes Gebäude wächst mit seiner Stufe, Lager zeigen ihren Füllstand, Baustellen tragen ein Gerüst. Antippen öffnet das Gebäude zum Ausbauen.') +
      sec('Forschung', 'Forschung gilt für alle Planeten. Bezahlt wird aus dem Lager des gewählten Planeten, das Tempo bestimmt das Labor dort. Der Baum hat drei Äste: Wirtschaft, Raumfahrt und Kampf. Linien zeigen, was worauf aufbaut. Durchgezogen heißt erfüllt, gestrichelt fehlt noch etwas. Eine gelb umrandete Technologie kannst du sofort erforschen. Wer lieber eine Liste hat, schaltet über dem Baum um.') +
      sec('Ausbau, Werft und Abwehr', 'In den Listen stehen je Zeile Stufe, Kosten und Dauer. Ein Tipp auf die Zeile öffnet die Einzelheiten: bei Gebäuden und Technologien, was die nächste Stufe bringt, bei Schiffen und Abwehranlagen das Modell mit allen Werten. Schiffe und Abwehr baust du gleich in der Liste: „+“ zählt ein Stück dazu, „max“ nimmt alles, was das Lager hergibt, darunter erscheinen Stückzahl, Summe und der Knopf zum Bauen. Die kleine Zahl am Bild ist dein Bestand. Abwehr bleibt am Boden und schützt nur ihren Planeten. Nach einem Kampf werden etwa 70 % der zerstörten Anlagen von selbst repariert.') +
      sec('Offiziere', 'Unter Mehr, Offiziere heuerst du fünf Fachleute mit Relikten an und beförderst sie bis Rang 3. Ihre Boni gelten dauerhaft und für alle Planeten.') +
      sec('Flaggschiff', 'Auf der Basis und unter Flotte steht ab Raumwerft 3 die Zeile „Flaggschiff“ mit dem, was dafür noch fehlt. Ab Raumwerft 5 stellst du ein einziges Flaggschiff in Dienst und rüstest es bis Stufe ' + D.FLAG.max + ' auf. Jede Stufe hebt Angriff, Schild und Hülle um ein Viertel, und alle Schiffe derselben Flotte schießen je Stufe 3 % stärker, solange es im Gefecht steht. Fällt es, wird es geborgen und steht nach kurzer Zeit wieder auf der Heimatwelt, die Stufe bleibt.') +
      sec('Bossflotten', 'Ab und zu zieht ein starker Piratenverband durch den Sternenarm. Die Karte zeigt ihn als roten Stern. Er wandert alle paar Minuten ein System weiter und verschwindet nach etwa ' + D.BOSS.lifeH + ' Stunden. Schäden bleiben zwischen deinen Angriffen bestehen, du kannst ihn also in mehreren Wellen zermürben. Wer ihn zerschlägt, bekommt seine Ladung und Relikte.') +
      sec('Bauplan', 'Fehlt dir für ein Schiff, eine Abwehranlage, ein Gebäude oder eine Technologie noch etwas, tippe an der gesperrten Zeile auf „merken“. Im Forschungsbaum tippst du die Technologie an und wählst „Als Bauplan merken“. Unter Ausbau steht dann oben dein Bauplan mit allem, was dafür fehlt, bis zum Grund aufgelöst: Braucht eine fehlende Technologie selbst ein höheres Labor, steht das Labor mit drin. Unter Forschung und Gebäude stehen die fehlenden Stufen mit dem Knopf zum Beginnen; was schon läuft, findest du in der Schleife darunter. Ein Punkt am Reiter zeigt, wo noch etwas fehlt (gelb: lässt sich jetzt beginnen), und im Forschungsbaum tragen die betroffenen Technologien eine gelbe Ecke. Gebäude zählen auf dem Planeten, den du gerade gewählt hast. Ist alles erreicht, meldet sich das Spiel. Gemerkt wird immer ein Ziel; ein neues ersetzt das alte, das Kreuz löst es.') +
      sec('Flotten', 'Tippe in der Galaxie ein Ziel an und wähle den Auftrag. Jeder Flug kostet Helium-3. Die langsamste Einheit bestimmt das Tempo, der Leitrechner die Zahl gleichzeitiger Flotten. Unterwegs zeigt jede Flotte ihre Strecke mit der Zeit bis zur Ankunft und bis sie wieder zu Hause ist. Unter Flotte stehen oben die Flotten unterwegs, darunter die Schiffe auf dem gewählten Planeten.') +
      sec('Schiffe und Abwehr ansehen', 'Jedes Schiff und jede Abwehranlage hat ein eigenes Modell. Tippe in der Werft, in der Abwehr oder unter Flotte auf die Zeile, dann öffnet sich das Blatt mit großer Ansicht, Länge und allen Werten. Im Kampf und über der Werksansicht siehst du dieselben Umrisse wieder.') +
      sec('Galaxie', 'Die Karte zeigt den ganzen Sternenarm vom Rand bis zum Kern. Tippe ein System an, um es zu wählen, und ein zweites Mal, um seine Planeten zu öffnen. Dort kreisen sie um ihre Sonne, und ein Tipp auf einen Planeten öffnet ihn als Ziel. Die Leiste mit den Pfeilen bleibt beim Scrollen oben stehen: Die Pfeile wechseln zum Nachbarsystem, Wischen nach links oder rechts tut dasselbe. Der Streifen darunter ist der ganze Sternenarm, Striche sind Gegner, gelbe Punkte deine Welten; Tippen oder Ziehen springt dorthin, das Haus daneben zurück zum gewählten Planeten. Besetzte Plätze stehen als Zeilen in der Liste, freie als kleine Felder mit Platz und Feldzahl. Flotten ziehen als Lichtpunkte ihre Bahn: gelb auf dem Hinflug, hell auf dem Rückweg, rot bei einem Angriff auf dich.') +
      sec('Zeichen auf der Karte', 'Neben manchen Systemen stehen kleine Zeichen für das, was sich dort lohnt: helle Bruchstücke für ein Trümmerfeld, eine gelbe Kiste für bekannte Beute (verlassene Außenposten und Lager, die du ausgespäht hast), ein grüner Planet für eine der ' + K.markWorlds + ' größten freien Welten mit Bonus. Was sich lohnt, wächst mit deiner Förderung: Kleinkram verschwindet von der Karte. Unter der Karte blendest du jede Sorte ein und aus, die Zahl daneben sagt, wie viele es gibt. Freie Welten erscheinen von selbst, solange du eine Kolonie gründen kannst. Tippe ein System an, dann steht in der Zeile darunter, was genau dort lohnt. Ein roter Ring um eine deiner Welten heißt: Dort läuft ein Angriff an.') +
      sec('Kampf', 'Bis zu sechs Runden. Jede Einheit feuert pro Runde auf ein zufälliges Ziel, Schilde laden sich jede Runde neu auf. Gewinnt der Angreifer, nimmt er bis zur Hälfte der Rohstoffe mit, soweit der Laderaum reicht. 30 % der zerstörten Schiffe bleiben als Trümmerfeld zurück. Jeder Kampfbericht spielt die Schlacht Runde für Runde ab.') +
      sec('Ausspähen', 'Eine Spähsonde zeigt die Rohstoffe eines Ziels. Mit mehr Sonden oder besserer Sensortechnik siehst du auch Flotte und Abwehr, und vor dem Angriff gibt es eine Prognose.') +
      sec('Kolonien', 'Astrokartografie erlaubt weitere Planeten. Schick ein Siedlerschiff auf einen freien Platz. Innen ist es heiß (viel Solarenergie), außen kalt (viel Helium-3), in der Mitte gibt es die meisten Felder.') +
      sec('Expeditionen', 'Der Tiefraum jedes Systems ist ein Ziel für Expeditionen. Je weiter draußen, desto größer Funde und Gefahr. Nimm Frachter für die Funde und Kampfschiffe für Hinterhalte mit.') +
      sec('Überfälle', 'Ab einer gewissen Größe locken deine Lager Piraten an. Eine Warnung kommt rund zehn Minuten vorher. Verteidigungsanlagen sind günstiger als Schiffe und reparieren sich nach dem Kampf größtenteils selbst. Die rote Leiste oben und der Knopf „Ausweichen“ an der Warnung öffnen das Lagebild: Ab Sensortechnik 2 steht dort eine Prognose, ob deine Verteidigung hält. Schiffe, die ausweichen, starten mit so viel Fracht wie möglich in den Tiefraum und sind kurz nach dem Angriff wieder zu Hause. Was nicht da ist, kann weder zerstört noch geplündert werden; die Abwehr am Boden kämpft dann allein.') +
      sec('Empfehlung beim Ausbau', 'Unter Ausbau, Gebäude steht oben die Stufe, die ihre Kosten am schnellsten wieder einspielt. Gerechnet wird mit der ganzen Förderung des Planeten, also auch mit dem Strom, den eine Mine braucht oder ein Kraftwerk liefert. Würde die nächste Mine den Strom knapp machen, steht zuerst das Kraftwerk da, gerechnet mit der Mine zusammen. Wer der Empfehlung folgt, hat nie zu wenig Energie. Ist ein Lager halb voll und fasst weniger als acht Stunden Förderung, steht es als zweite Zeile dabei. Im Blatt jeder Mine und jedes Kraftwerks steht die Rechnung für die nächste Stufe.') +
      sec('Imperium', 'Unter Mehr, Imperium hat jeder Planet eine Karte mit Lager, Bauschleife und Empfehlung. „Ausbauen“ beginnt die empfohlene Stufe gleich dort, „Gebäude“ öffnet die ganze Liste des Planeten, ohne dass du ihn wechselst. „Hierher holen“ schickt von allen anderen Planeten die Frachter und Kuriere voll beladen los; sie liefern ab und kehren leer zurück. Ein Tipp auf den Namen wechselt zum Planeten.') +
      sec('Handel', 'Unter Mehr, Handel tauschst du an der Rohstoffbörse einen Rohstoff gegen einen anderen. Die Kurse schwanken alle 30 Minuten, die Börse behält 12 % ein. Sie nimmt höchstens den Wert von ' + K.marketHours + ' Stunden deiner Förderung ab; das Kontingent füllt sich binnen eines Tages wieder. Der Wanderhändler kommt alle paar Stunden vorbei und bietet feste Geschäfte an, jedes einmal.') +
      sec('Laufbahn', 'Alles, was du abholst, bringt Verdienste: Hauptaufträge, Kontrakte, Tagesaufträge, Wegweiser, Aufträge der Imperien und Erfolge. Mit genug Verdiensten steigst du einen Dienstgrad auf, vom Schürfer bis zum Sternenmarschall, ' + D.CAREER.max + ' Stufen. Jeder Dienstgrad bringt Relikte, einige einen bleibenden Vorteil: einen vierten Kontrakt, weitere Flottenslots, mehr Förderung, eine Expedition mehr. Der Streifen auf der Basis zeigt, wie weit es bis zum nächsten ist. Unter Mehr, Aufträge öffnet ein Tipp darauf die ganze Laufbahn.') +
      sec('Kontrakte', 'Unter Mehr, Aufträge stehen immer drei Kontrakte, ab Dienstgrad 5 vier. Sie richten sich nach deinem Stand: eine Mine ausbauen, forschen, Schiffe bauen, ein stärkeres Piratennest schlagen, Trümmer bergen. Eine Frist gibt es nicht. Für jeden abgeholten rückt ein neuer nach. Die Belohnung wächst mit deiner Förderung, ist aber nie höher als die Hälfte dessen, was das Ziel selbst kostet. Passt dir ein Kontrakt nicht, tippe ihn an und tausche ihn: einmal am Tag frei, danach für ein Relikt. Ist die Auftragskette durch, steht auf der Basis der Kontrakt, der am weitesten ist.') +
      sec('Wegweiser', 'Der dritte Reiter unter Mehr, Aufträge. Wegweiser sind einmalige Aufgaben, die zu Dingen führen, die man leicht übersieht: Flaggschiff, Module, Offiziere, Flottenvorlagen, Daueraufträge, Diplomatie, Megaprojekte, die Sicherung des Spielstands. Sie erscheinen, sobald dein Werk so weit ist. „Zeigen“ führt an die richtige Stelle. Hast du etwas davon schon getan, wartet die Belohnung bereits.') +
      sec('Meldungen', 'Kurze Meldungen erscheinen unten über der Tableiste und verschwinden von selbst. Sie verdecken keine Schaltfläche: Was darunter liegt, lässt sich weiter antippen. Nur Meldungen mit „Ansehen“ oder „Rückgängig“ sind selbst ein Knopf.') +
      sec('Nachrichten', 'Jede Zeile der Liste sagt gleich, worum es geht. Öffnen musst du eine Nachricht nur, wenn du mehr wissen willst, etwa den Kampfverlauf. Was du in der Liste oder im Blatt „Während du weg warst“ gesehen hast, gilt als gelesen: Die Zahl am Briefumschlag verschwindet von selbst. Der gelbe Punkt zeigt, was seit deinem letzten Blick neu ist.') +
      sec('Schichtbericht', 'Warst du länger weg, fasst das Spiel alles zusammen, was keine Entscheidung braucht und keinen Verlust meldet: Erzadern, Sonneneruptionen, einen Wanderhändler oder eine Bossflotte, die schon wieder fort sind, und die Erfolgsmeldungen deiner Daueraufträge. Daraus wird eine einzige Nachricht, gleiche Meldungen zusammengezählt. Überfälle, Niederlagen und Entscheidungen bleiben einzeln stehen. Die Warnung vor einem Angriff verschwindet, sobald der Kampfbericht da ist.') +
      sec('Nachrichten löschen', 'Wisch eine Nachricht in der Liste nach links: Ein kurzer Zug legt „Löschen“ frei, ein weiter Zug löscht beim Loslassen sofort. „Leeren“ oben rechts löscht alles, was die Liste gerade zeigt, mit einem Filter also nur diese Sorte. Ein paar Sekunden lang holt „Rückgängig“ das Gelöschte zurück. Wer nicht wischen mag, findet „Nachricht löschen“ auch im geöffneten Bericht.') +
      sec('Relikte', 'Relikte findest du auf Expeditionen und bekommst sie für Aufträge, Kontrakte und jeden neuen Dienstgrad. Damit schließt du laufende Bauten und Forschungen sofort ab, heuerst Offiziere an oder kaufst beim Wanderhändler ein.');
  };
  U.MORE = MORE;
  U.helpSec = (t, d) => '<details class="hlp"><summary>' + t + '</summary><p class="note textblock">' + d + '</p></details>';
  const TITLE = { nachrichten: 'Nachrichten', auftraege: 'Aufträge', haendler: 'Handel', offiziere: 'Offiziere', diplomatie: 'Diplomatie', mega: 'Megaprojekte', erfolge: 'Erfolge', imperium: 'Imperium', rangliste: 'Rangliste', hilfe: 'Spielhilfe', einstellungen: 'Einstellungen' };
  V.mehr = function () {
    const S = U.S, ui = U.ui;
    if (ui.more && MORE[ui.more]) {                     // Unterseite: Titelleiste mit Zurück bleibt oben stehen
      const r = MORE[ui.more](), head = r && r.head ? r.head : '', body = r && r.body != null ? r.body : r;
      return '<div class="sticky"><div class="pbar"><button class="nav-b" data-a="more" data-v="" aria-label="Zurück zur Übersicht">' + ic('back') + '</button><h2>' + TITLE[ui.more] + '</h2>' + (r && r.act ? r.act : '') + '</div>' + head + '</div>' + body;
    }
    const un = E.unread(S), cl = E.claimable(S), ach = E.achOpen(S);
    /* Marke an der Kachel: eine Zahl, wenn etwas zu zählen ist, sonst ein Punkt. Was sie bedeutet, steht für Vorleser im Namen der Kachel. */
    const item = (v, icon, sub, n, what) => '<button class="tile" data-a="more" data-v="' + v + '" aria-label="' + TITLE[v] + ': ' + sub + (what ? '. ' + what : '') + '">' + ic(icon) + '<span>' + TITLE[v] + '</span>' +
      (n === true ? '<i class="pip"></i>' : n ? '<span class="tag mid">' + n + '</span>' : '') + '</button>';
    return '<div class="tiles">' +
      item('nachrichten', 'funk', 'Kampf- und Spähberichte, Ereignisse', un ? (un > 99 ? '99+' : un) : 0, un + ' ungelesen') +
      item('auftraege', 'auftrag', 'Laufbahn, Auftragskette, Kontrakte, Tagesaufträge und Wegweiser', cl, cl + ' Belohnungen abholbereit') +
      item('haendler', 'haendler', 'Rohstoffe tauschen, Angebote des Wanderhändlers', !!S.trader, 'Der Wanderhändler ist da') +
      item('offiziere', 'offizier', 'Für Relikte anheuern: dauerhafte Boni', D.OFFICER_ORDER.some(id => E.officerInfo(S, id).can), 'Du kannst jemanden anheuern oder befördern') +
      item('diplomatie', 'diplomatie', 'Ansehen, Aufträge und Verträge mit den drei Imperien', D.DIP.order.some(f => S.dip && S.dip[f] && S.dip[f].job), 'Ein Auftrag wartet') +
      item('mega', 'mega', 'Sprungtor, Dyson-Schwarm, Werftring, Tiefraumohr', 0, '') +
      item('erfolge', 'erfolg', 'Ziele mit Relikten als Belohnung', ach, ach + ' Erfolge abholbereit') +
      item('imperium', 'imperium', 'Leitstand für alle Planeten: Lager, Bauschleife, Ausbau', 0, '') +
      item('rangliste', 'rang', 'Dein Platz unter den Kommandanten des Sternenarms', 0, '') +
      item('hilfe', 'hilfe', 'Energie, Kampf, Kolonien und Expeditionen kurz erklärt', 0, '') +
      item('einstellungen', 'zahnrad', 'Name, Überfälle, Töne, Spielstand sichern', 0, '') +
      '<span class="tile void">Sternwerk ' + D.VERSION + '</span></div>';
  };
})();
