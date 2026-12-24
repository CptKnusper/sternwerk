/* Robustheit im Browser. Prüft, was der Spielkern-Test nicht sieht:
   1. Leerlauf: Keine Ansicht baut sich von selbst neu auf (sonst gehen am iPhone Tipps verloren und Wischer reißen ab).
   2. Beschädigte Spielstände: Die App startet trotzdem, räumt auf oder lädt eine Sicherung und hebt das Original auf.
   3. Namen mit HTML-Zeichen landen als Text auf dem Schirm, nie als Element.
   4. Ein Fehler im laufenden Spiel wird aufgezeichnet und hält das Spiel nicht an.
   Aufruf: node tools/check.js        (vorher node tools/build.js; braucht Playwright wie shot.js) */
'use strict';
const fs = require('fs'), http = require('http'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const E = require('../src/world2.js');
const D = E.D, HOUR = 3600e3;

/* Ein fortgeschrittener Spielstand, hier erzeugt: zwei Planeten, Flotte, Forschung, Relikte */
function fixture() {
  const s = E.newGame(Date.now() - 60e3, 4242), p = s.planets[0];
  Object.assign(p.bld, { erzmine: 18, silmine: 16, he3: 14, solar: 24, erzlager: 9, sillager: 9, he3tank: 7, robo: 8, werft: 9, labor: 8 });
  for (const id of D.TECH_ORDER) s.tech[id] = 6;
  s.tech.computer = 9; s.tech.astro = 6;
  p.res = { erz: 9e6, sil: 9e6, he3: 4e6 };
  Object.assign(p.ships, { korvette: 120, wespe: 40, frachter: 14, sonde: 6, berger: 4, siedler: 1 });
  const q = E._.makePlanet(s, 'Kolonie 1', p.sys + 1, 3, s.t);
  Object.assign(q.bld, { erzmine: 8, silmine: 7, he3: 5, solar: 10, robo: 2 }); q.res = { erz: 4e4, sil: 3e4, he3: 1e4 }; q.ships = { frachter: 3, kurier: 2 };
  s.planets.push(q);
  s.relikte = 300; s.intro = false; s.mission = 20; s.settings.raids = 'aus'; s.timers.event = s.t + 99 * HOUR; s.timers.protect = false;
  return s;
}

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'preview', 'index.html'));
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));        // über http: Bei file-Seiten liefert Chromium ohne Fenster den Speicher nach dem Neuladen gelegentlich leer
  const URL = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch();
  let failed = 0, total = 0;
  const ok = (name, cond) => { total++; if (!cond) failed++; console.log((cond ? 'ok    ' : 'FEHLT ') + name); };
  const good = E.serialize(fixture());
  const open = async (store) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message.split('\n')[0]));
    await page.addInitScript(st => { if (!sessionStorage.getItem('geladen')) { for (const k in st) if (st[k] != null) localStorage.setItem(k, st[k]); sessionStorage.setItem('geladen', '1'); } }, store);
    await page.goto(URL); await page.waitForTimeout(700);
    return { ctx, page, errs };
  };

  /* ---------- 1. Leerlauf ---------- */
  {
    const { ctx, page, errs } = await open({ 'sternwerk:save': good });
    const lage = await page.evaluate(() => { const U = window.SWUI, E = U.E, S = U.S, p = S.planets[0], q = S.planets[1]; U.ui.sheet = null;
      E.build(S, p, 'silmine'); E.build(S, p, 'erzmine'); E.research(S, p, 'waffen'); E.produce(S, p, 's', 'kreuzer', 300); E.produce(S, p, 'd', 'railgun', 200);
      const far = Object.keys(S.npc).map(k => k.split(':').map(Number)).filter(c => S.npc[c.join(':')].k === 'pirat').sort((a, b) => Math.abs(b[0] - p.sys) - Math.abs(a[0] - p.sys));
      const sent = [E.sendFleet(S, p, { to: far[0], m: 'angriff', ships: { korvette: 30 } }).ok, E.sendFleet(S, p, { to: [p.sys, 9], m: 'expedition', ships: { korvette: 10, frachter: 2 } }).ok,
        E.orderCreate(S, p, { to: [q.sys, q.pos], m: 'transport', ships: { frachter: 2 }, cargo: { erz: 1000, sil: 0, he3: 0 }, pause: 30 }).ok];
      for (const f of S.fleets) if (f.own === 'p') { f.t1 = S.t + 3600e3; f.dur = 3600e3 + (S.t - f.t0); }                       // lange unterwegs: Während der Messung soll sich nichts von selbst ändern
      S.settings.raids = 'normal'; S.timers.raid = S.t + 500; E.advance(S, S.t + 1000);                                         // ein Überfall fliegt an
      const raid = S.fleets.find(f => f.own === 'n'); if (raid) { raid.t0 = S.t - 1800e3; raid.t1 = S.t + 1800e3; } S.timers.raid = S.t + 99 * 3600e3; S.settings.raids = 'aus';
      p.res = { erz: 241238, sil: 190311, he3: 92140 };                                                                          // Lager nicht voll: Die Vorräte laufen
      window.__n = { main: 0, sheet: 0 };
      new MutationObserver(l => { for (const m of l) if (m.target.id === 'main' && m.addedNodes.length) { window.__n.main++; break; } }).observe(document.getElementById('main'), { childList: true });
      new MutationObserver(l => { for (const m of l) if (m.target.id === 'sheet-root' && m.addedNodes.length) { window.__n.sheet++; break; } }).observe(document.getElementById('sheet-root'), { childList: true });
      return { sent: sent, raid: !!raid, home: [p.sys, p.pos], col: [q.sys, q.pos], foe: far[far.length - 1] }; });
    ok('Probelage steht: drei eigene Flüge, ein Überfall im Anflug', lage.sent.every(Boolean) && lage.raid);
    const views = [['Basis', `U.ui.view='basis'`], ['Gebäude', `U.ui.view='ausbau';U.ui.sub='gebaeude'`], ['Forschung', `U.ui.sub='forschung'`], ['Werft', `U.ui.sub='werft'`], ['Abwehr', `U.ui.sub='abwehr'`], ['Flotte', `U.ui.view='flotte'`],
      ['Galaxie Karte', `U.ui.view='galaxie';U.ui.gview='karte'`], ['Galaxie System', `U.ui.gview='system';U.ui.gsys=${lage.home[0]}`], ['Mehr', `U.ui.view='mehr';U.ui.more=null`], ['Nachrichten', `U.ui.more='nachrichten'`], ['Aufträge', `U.ui.more='auftraege';U.ui.qtab='auf'`], ['Aufträge täglich', `U.ui.qtab='tag'`], ['Aufträge Wegweiser', `U.ui.qtab='weg'`],
      ['Handel', `U.ui.more='haendler'`], ['Offiziere', `U.ui.more='offiziere'`], ['Diplomatie', `U.ui.more='diplomatie'`], ['Megaprojekte', `U.ui.more='mega'`], ['Erfolge', `U.ui.more='erfolge'`], ['Imperium', `U.ui.more='imperium'`], ['Rangliste', `U.ui.more='rangliste'`], ['Einstellungen', `U.ui.more='einstellungen'`],
      ['Blatt Planeten', `U.ui.sheet={type:'planets'}`, 1], ['Blatt Förderung', `U.ui.sheet={type:'prod'}`, 1], ['Blatt Daueraufträge', `U.ui.sheet={type:'orders'}`, 1], ['Blatt Ziel', `U.ui.gsys=${lage.home[0]};U.actions.target({s:'${lage.home[0]}',p:'${lage.home[1]}'})`, 1],
      ['Blatt Schiff', `U.actions.info({k:'ship',id:'kreuzer'})`, 1], ['Blatt Gebäude', `U.actions.info({k:'bld',id:'silmine'})`, 1],
      ['Blatt Lagebild', `U.actions.evade({})`, 1], ['Blatt Rohstoffe holen', `U.ui.sheet={type:'collect',pid:U.S.planets[0].id}`, 1], ['Blatt Gebäude der Kolonie', `U.ui.sheet={type:'pbld',pid:U.S.planets[1].id}`, 1],
      ['Blatt Laufbahn', `U.ui.sheet={type:'career'}`, 1], ['Blatt Kontrakt', `U.ui.sheet={type:'contract',id:U.S.q.slots[0].id}`, 1],
      ['Blatt Während du weg warst', `U.ui.sheet={type:'away',away:9*3600e3,diff:{erz:5,sil:5,he3:5},log:[],news:U.S.msgs.slice(0,4).map(m=>m.id)}`, 1]];
    const busy = [];
    for (const [name, code, sheet] of views) {
      await page.evaluate('(() => { const U = window.SWUI; U.ui.sheet = null; ' + code + '; U.renderAll(true); })()');
      const n = await page.evaluate(async sheet => { const U = window.SWUI; await new Promise(r => setTimeout(r, 20)); window.__n.main = 0; window.__n.sheet = 0;      // der erzwungene Aufbau von eben zählt nicht mit
        for (let i = 0; i < 15; i++) { U.E.advance(U.S, U.S.t + 1000); U.renderAll(); await new Promise(r => setTimeout(r, 2)); } return sheet ? window.__n.sheet : window.__n.main; }, sheet);
      if (n > 2) busy.push(name + ' ' + n + '×');                 // ein, zwei Aufbauten sind echte Änderungen (ein Schiff wird fertig); ein Sekundentakt wären 15
    }
    ok('15 Sekunden Leerlauf auf ' + views.length + ' Ansichten und Blättern: nichts baut sich im Takt neu auf' + (busy.length ? ' → ' + busy.join(', ') : ''), !busy.length);
    ok('keine Skriptfehler im Leerlauf' + (errs.length ? ' → ' + errs[0] : ''), !errs.length);
    await ctx.close();
  }

  /* ---------- 2. Beschädigte Spielstände ---------- */
  {
    const mut = fn => { const s = JSON.parse(good); fn(s); return JSON.stringify(s); };
    const cases = [
      ['unbekanntes Schiff in der Werft', mut(s => { s.planets[0].sq = [{ k: 's', id: 'gibtsnicht', n: 3, done: 0, next: s.t + 1000 }]; }), 'fixed'],
      ['unbekanntes Gebäude im Bau', mut(s => { s.planets[0].bq = [{ id: 'gibtsnicht', lvl: 2, cost: [1, 1, 1], end: s.t + 1000 }]; }), 'fixed'],
      ['unbekannte Forschung', mut(s => { s.rq = [{ id: 'gibtsnicht', lvl: 2, pid: 1, cost: [1, 1, 1], end: s.t + 1000 }]; }), 'fixed'],
      ['Flotte mit unbekanntem Schiff', mut(s => { s.fleets.push({ id: 99999, own: 'p', m: 'angriff', pid: s.planets[0].id, from: [1, 1], to: [2, 4], ships: { gibtsnicht: 5 }, cargo: { erz: 0, sil: 0, he3: 0 }, t0: s.t, t1: s.t + 1000, dur: 1000, st: 'hin' }); }), 'fixed'],
      ['Lager eines Planeten fehlt', mut(s => { s.planets[0].res = null; }), 'fixed'],
      ['Nachrichten sind kein Feld', mut(s => { s.msgs = { a: 1 }; }), 'fixed'],
      ['Zeitgeber fehlen', mut(s => { s.timers = {}; }), ''],
      ['Imperien, Megaprojekte und Daueraufträge kaputt', mut(s => { s.dip = { zinnober: 5 }; s.mega = { tor: 7 }; s.orders = [{ id: 1 }]; }), 'fixed'],
      ['Laufbahn und Kontrakte kaputt', mut(s => { s.q = { xp: 'viel', lvl: -3, slots: [7, { id: 1 }, null], way: 'x', nid: null }; }), 'fixed'],
      ['Spielstand aus 1.6 ohne Laufbahn', mut(s => { delete s.q; }), ''],
      ['Auswahl der Kartenzeichen ist Unsinn', mut(s => { s.settings.marks = 'alle'; s.settings.swiped = { a: 1 }; }), ''],
      ['Schichtbericht ohne Inhalt', mut(s => { s.msgs.unshift({ id: s.nextId++, t: s.t, type: 'ereignis', title: 'Schichtbericht: 3 Meldungen', body: 'x', read: false, data: { kind: 'digest', items: 'kaputt' } }, { id: s.nextId++, t: s.t, type: 'ereignis', title: 'B', body: 'y', read: false, seen: 'ja', data: { kind: 'digest' } },
        { id: s.nextId++, t: s.t, type: 'ereignis', title: 'C', body: 'z', read: false, data: { kind: 'digest', from: 'x', items: [null, 7, { n: 'viele' }, { title: 5, n: 2, text: {} }] } }); }), ''],
      ['abgeschnitten, heile Sicherung daneben', good.slice(0, 5000), 'bak', good],
      ['abgeschnitten, nur die ältere Sicherung heil', good.slice(0, 5000), 'bak2', 'kaputt', good],
      ['nichts zu retten', '{"planets":[{"id":1}],"t":"x"}', 'neu'],
      ['zwei Jahre alt', mut(s => { const d = 2 * 365 * 24 * HOUR; s.t -= d; s.planets.forEach(p => { p.t -= d; }); }), ''],
    ];
    for (const [name, save, want, bak, bak2] of cases) {
      const { ctx, page, errs } = await open({ 'sternwerk:save': save, 'sternwerk:backup': bak, 'sternwerk:backup2': bak2 });
      const r = await page.evaluate(() => { const U = window.SWUI, S = U && U.S, n0 = (U.errors || []).length; let tick = '';
        try { for (let i = 0; i < 3; i++) U.tick(); } catch (e) { tick = e.message; }
        try {                                             // auch die Nachrichtenliste und jedes Blatt eines Schichtberichts müssen mit dem Stand zurechtkommen
          const keep = [U.ui.view, U.ui.more, U.ui.sheet];
          U.ui.sheet = null; U.ui.view = 'mehr'; U.ui.more = 'nachrichten'; U.renderAll(true);
          for (const m of S.msgs.filter(x => x.data && x.data.kind === 'digest')) { U.ui.sheet = { type: 'msg', id: m.id }; U.renderAll(true); }
          U.ui.view = keep[0]; U.ui.more = keep[1]; U.ui.sheet = keep[2]; U.renderAll(true);
        } catch (e) { tick = 'Nachrichten: ' + e.message; }
        return { runs: !!S && S.planets.length >= 1 && document.getElementById('main').innerHTML.length > 500 && !tick && (U.errors || []).length === n0, how: U.rescue ? U.rescue.how : '', kept: !!localStorage.getItem('sternwerk:kaputt'), sheet: (document.querySelector('.sheet h2') || {}).textContent || '' }; });
      ok(name + ': App läuft' + (want ? ', Rettung „' + r.how + '“ mit Blatt „' + r.sheet + '“, Original aufgehoben' : ''), r.runs && !errs.length && r.how === want && (!want || r.kept));
      await ctx.close();
    }
    const { ctx, page } = await open({ 'sternwerk:save': good });
    const imp = await page.evaluate(bad => { const U = window.SWUI; U.S.planets[0].name = 'Laufendes Spiel'; U.save(); const res = [];
      for (const t of ['Unsinn', bad.slice(0, 400), btoa('{"planets":[],"t":5}'), btoa('{"planets":[{"id":1}],"t":"x"}')]) { U.ui.sheet = { type: 'restore', value: t }; U.actions.restoreOk(); res.push(U.S.planets[0].name === 'Laufendes Spiel' && JSON.parse(localStorage.getItem('sternwerk:save')).planets[0].name === 'Laufendes Spiel'); }
      for (let i = 0; i < 3; i++) U.tick(); return res.every(Boolean) && U.errors.length === 0; },
    Buffer.from(good, 'utf8').toString('base64'));
    ok('Einspielen einer unbrauchbaren Sicherung lässt das laufende Spiel unberührt', imp);
    await ctx.close();
  }

  /* ---------- 3. Namen mit HTML-Zeichen ---------- */
  {
    const { ctx, page, errs } = await open({ 'sternwerk:save': good });
    let dialog = false; page.on('dialog', d => { dialog = true; d.dismiss(); });
    await page.evaluate(() => { const U = window.SWUI, E = U.E, S = U.S, p = S.planets[0], X = n => '<i id=x' + n + ' onclick=alert(' + n + ')>&"\'<3';
      S.name = X(1); S.planets.forEach((q, i) => { q.name = X(10 + i); }); E.flagBuild(S, p); if (S.flag) { S.flag.name = X(2); S.flag.until = 0; }
      E.tplSave(S, 'a', { korvette: 1 }); S.tpl.forEach((t, i) => { t.name = X(30 + i); });
      E.build(S, p, 'robo'); E.produce(S, p, 's', 'korvette', 2);
      const q = S.planets[1]; E.sendFleet(S, p, { to: [q.sys, q.pos], m: 'stationieren', ships: { frachter: 1 } }); E.orderCreate(S, p, { to: [q.sys, q.pos], m: 'transport', ships: { frachter: 1 }, cargo: { erz: 100, sil: 0, he3: 0 }, pause: 0 });
      for (const k in S.npc) { S.npc[k].n = X(50); break; }
      S.msgs.slice(0, 2).forEach((m, i) => { m.title = X(60 + i); m.body = X(70 + i); });
      E.advance(S, S.t + 2 * 3600e3); U.ui.sheet = null;
      S.q.slots.forEach((c, i) => { c.t = X(80 + i); c.d = X(84 + i); c.who = X(88); c.go = X(89); });          // ein Spielstand lässt sich als Text einspielen: Auch die Texte der Kontrakte sind fremde Eingabe
      const dg = E._.msg(S, 'ereignis', X(91), X(92), { kind: 'digest', from: S.t - 3600e3, to: S.t, n: 2, items: [{ title: X(93), n: 2, t0: S.t - 100, t1: S.t, text: X(94) }, { title: X(95), n: 1, t0: S.t, t1: S.t, text: X(96) }] });
      window.__dg = dg.id;                                                                                       // ein Schichtbericht mit fremden Texten
      U.renderAll(true); U.toast(X(90)); });
    const steps = [`U.ui.view='basis'`, `U.ui.sheet={type:'planets'}`, `U.ui.sheet={type:'prod'}`, `U.ui.view='ausbau';U.ui.sub='gebaeude'`, `U.ui.sub='werft'`, `U.ui.view='flotte'`, `U.ui.sheet={type:'flag'}`, `U.ui.sheet={type:'orders'}`, `U.ui.sheet={type:'tpls'}`,
      `U.actions.sendTo({s:String(U.S.planets[1].sys),p:String(U.S.planets[1].pos),m:'transport'})`, `U.ui.view='galaxie';U.ui.gview='karte'`, `U.ui.gview='system';U.ui.gsys=U.S.planets[0].sys`, `U.ui.gsys=U.S.planets[1].sys;U.actions.target({s:String(U.S.planets[1].sys),p:String(U.S.planets[1].pos)})`,
      `const k=Object.keys(U.S.npc).find(k=>/id=x50/.test(U.S.npc[k].n||'')).split(':');U.ui.gsys=+k[0];U.actions.target({s:k[0],p:k[1]})`, `U.ui.view='mehr';U.ui.more='nachrichten';U.ui.msgAll=true`, `U.ui.sheet={type:'msg',id:U.S.msgs.find(m=>/id=x6/.test(m.title)).id}`,
      `U.ui.more='haendler'`, `U.ui.more='imperium'`, `U.ui.more='rangliste'`, `U.ui.more='einstellungen'`, `U.ui.more='diplomatie'`,
      `U.ui.more='auftraege';U.ui.qtab='auf'`, `U.ui.sheet={type:'contract',id:U.S.q.slots[0].id}`, `U.S.mission=U.D.MISSIONS.length;U.ui.view='basis';U.ui.more=null`, `U.actions.swapCon({id:String(U.S.q.slots[1].id)})`,
      `U.ui.view='mehr';U.ui.more='nachrichten';U.ui.sheet={type:'msg',id:window.__dg}`, `U.ui.sheet={type:'away',away:3600e3,diff:{erz:1,sil:1,he3:1},log:[],news:U.S.msgs.slice(0,3).map(m=>m.id)}`];
    let hit = [], shown = 0;
    for (const code of steps) {
      await page.evaluate('(() => { const U = window.SWUI; U.ui.sheet = null; ' + code + '; U.renderAll(true); })()');
      const r = await page.evaluate(() => ({ el: [...document.querySelectorAll('[id]')].filter(e => /^x\d+$/.test(e.id)).length + document.querySelectorAll('[onclick]').length, txt: (document.body.innerText.match(/<i id=x\d+/g) || []).length }));
      if (r.el) hit.push(code.slice(0, 40)); shown += r.txt;
    }
    ok('Namen mit HTML-Zeichen: auf ' + steps.length + ' Ansichten ' + shown + '-mal als Text gezeigt, nie als Element' + (hit.length ? ' → ' + hit.join(' | ') : ''), !hit.length && shown > 50 && !dialog && !errs.length);
    await ctx.close();
  }

  /* ---------- 4. Fehler im laufenden Spiel ---------- */
  {
    const { ctx, page } = await open({ 'sternwerk:save': good });
    const r = await page.evaluate(() => { const U = window.SWUI, adv = U.E.advance; let n = 0; U.ui.sheet = null;
      U.E.advance = function (s, t) { if (n++ < 4) throw new Error('Probefehler'); return adv(s, t); };
      for (let i = 0; i < 4; i++) U.tick();
      const a = { n: U.errors.length, count: U.errors[0] && U.errors[0].n, where: U.errors[0] && U.errors[0].where, toast: document.querySelectorAll('.toast.bad').length };
      const t0 = U.S.t; U.tick(); a.runs = U.S.t >= t0 && U.errors.length === 1;
      U.ui.view = 'mehr'; U.ui.more = 'einstellungen'; U.renderAll(true); a.row = !!document.querySelector('[data-a="diag"]');
      U.actions.diag(); U.renderAll(true); a.text = /Probefehler/.test((document.getElementById('f-backup') || {}).value || '');
      return a; });
    ok('vier gleiche Fehler im Takt: ein Eintrag mit Zähler 4, eine Meldung, danach läuft das Spiel weiter', r.n === 1 && r.count === 4 && r.where === 'Takt' && r.toast === 1 && r.runs);
    ok('das Fehlerprotokoll steht unter Einstellungen und lässt sich als Text kopieren', r.row && r.text);
    await ctx.close();
  }

  console.log(failed ? failed + ' von ' + total + ' Prüfungen fehlgeschlagen' : 'Alle ' + total + ' Prüfungen bestanden');
  await browser.close(); srv.close();
  process.exit(failed ? 1 : 0);
})();
