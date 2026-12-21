/* Zweiter Durchlauf: seltene Wege prüfen (Abwesenheit, Überfall, Händler, Kolonie, Expedition, Bergung, Transport, Sicherung).
   Aufruf: node tools/shot2.js spielstand.json */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const E = require('../src/world2.js');
const url = process.env.PAGE_URL || 'file://' + path.join(__dirname, '..', 'dist', 'preview', 'index.html');
const outDir = '/tmp/shots';
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const s = E.deserialize(fs.readFileSync(process.argv[2], 'utf8'));
  E.advance(s, s.t - 2 * 3600e3);                       // Uhr zwei Stunden zurück: der Spieler war "zwei Stunden weg"
  const p0 = s.planets[0];
  Object.assign(p0.ships, { wespe: 80, falke: 30, kurier: 40, frachter: 10, sonde: 5, siedler: 1, berger: 6 });
  s.tech.computer = 9; s.settings.raids = 'aus'; s.intro = false;
  const json = E.serialize(s);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  const page = await ctx.newPage();
  const errors = [], notes = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(j => { try { if (!localStorage.getItem('sternwerk:save')) localStorage.setItem('sternwerk:save', j); } catch (e) {} }, json);
  await page.goto(url);
  await page.waitForTimeout(700);
  let n = 0;
  const shot = async name => { await page.waitForTimeout(450); await page.screenshot({ path: path.join(outDir, 'c' + String(++n).padStart(2, '0') + '-' + name + '.png') }); };
  /* Meldungen mit „Ansehen“ liegen kurz über dem Kopf und sind antippbar; für die Prüfung räumen wir sie vorher weg */
  const tap = async sel => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(e => e.remove())); const el = page.locator(sel).first(); if (!(await el.count())) { errors.push('nicht gefunden: ' + sel); return false; } await el.click({ timeout: 3000 }).catch(e => errors.push('Klick fehlgeschlagen: ' + sel + ' ' + e.message.split('\n')[0])); await page.waitForTimeout(150); return true; };
  const tab = v => tap('#tabs [data-v="' + v + '"]');
  const check = (ok, text) => { notes.push((ok ? '  ok  ' : 'FAIL  ') + text); if (!ok) errors.push('Prüfung: ' + text); };
  const ev = fn => page.evaluate(fn);

  // Abwesenheit
  check(await page.locator('.sheet h2:has-text("Während du weg warst")').count() === 1, 'Zusammenfassung nach Abwesenheit erscheint');
  await shot('weg');
  await tap('.sheet [data-a="close"]');

  // Überfall im Anflug
  await ev(() => { const S = SWUI.S; S.settings.raids = 'normal'; S.timers.protect = false; S.timers.raid = Date.now() + 300; });
  await page.waitForTimeout(1600);
  check(await ev(() => SWUI.S.fleets.some(f => f.own === 'n')), 'Piratenflotte ist unterwegs');
  check(await page.locator('#alarmBar:visible').count() === 1, 'Alarmleiste im Kopf sichtbar');
  await tab('basis'); await shot('alarm');
  await ev(() => { const f = SWUI.S.fleets.find(x => x.own === 'n'); f.t1 = Date.now() + 300; });
  await page.waitForTimeout(1600);
  check(await ev(() => !SWUI.S.fleets.some(f => f.own === 'n') && SWUI.S.msgs.some(m => /abgewehrt|Geplündert/.test(m.title))), 'Überfall ausgewertet, Bericht da');
  await ev(() => { SWUI.S.settings.raids = 'aus'; });

  // Händler
  await ev(() => { window._r = SW.rand; SW.rand = () => 0.999; SWUI.S.timers.event = Date.now() + 200; });
  await page.waitForTimeout(1500);
  await ev(() => { SW.rand = window._r; });
  check(await ev(() => !!SWUI.S.trader), 'Wanderhändler ist da');
  await tap('#top [data-a="go"][data-v="haendler"]'); await shot('haendler');
  const rel0 = await ev(() => SWUI.S.relikte);
  await tap('[data-a="traderBuy"][data-id="1"]');
  check(await ev(() => SWUI.S.relikte) === rel0 + 2, 'Händlerangebot gekauft (2 Relikte)');

  // Kolonie gründen
  await tab('galaxie'); await tap('[data-a="gview"][data-v="system"]');
  const planets0 = await ev(() => SWUI.S.planets.length);
  await page.locator('button.fp').first().click();                  // freie Plätze stehen als Felder unter der Liste
  await page.waitForTimeout(200); await shot('freier-platz');
  await tap('[data-a="sendOpen"][data-m="kolonie"]'); await shot('kolonie-senden');
  await tap('#sendBtn');
  await ev(() => { const f = SWUI.S.fleets.find(x => x.m === 'kolonie'); if (f) f.t1 = Date.now() + 200; });
  await page.waitForTimeout(1500);
  check(await ev(() => SWUI.S.planets.length) === planets0 + 1, 'Kolonie gegründet');

  // Expedition
  await page.locator('.act-row [data-a="target"]').first().click();   // Tiefraum: der Knopf unter der Liste
  await page.waitForTimeout(200);
  await tap('[data-a="sendOpen"][data-m="expedition"]'); await shot('expedition-senden');
  await tap('#sendBtn');
  check(await ev(() => SWUI.S.fleets.some(f => f.m === 'expedition' && f.st === 'hin')), 'Expedition gestartet');
  await ev(() => { for (const f of SWUI.S.fleets) if (f.m === 'expedition') { f.t1 = Date.now() + 200; } });
  await page.waitForTimeout(1400);
  await ev(() => { for (const f of SWUI.S.fleets) if (f.m === 'expedition' && f.st === 'halt') f.t2 = Date.now() + 200; });
  await page.waitForTimeout(1400);
  await ev(() => { for (const f of SWUI.S.fleets) if (f.own === 'p' && f.st === 'rueck') f.t3 = Date.now() + 200; });
  await page.waitForTimeout(1400);
  check(await ev(() => SWUI.S.fleets.filter(f => f.m === 'expedition').length <= 1), 'Expedition ausgewertet');
  await tap('#top [data-a="go"][data-v="nachrichten"]');
  await tap('button.row.tap[data-a="msg"]'); await shot('letzte-nachricht');
  await tap('.sheet [data-a="close"]');

  // Bergung am eigenen Planeten
  await ev(() => { const S = SWUI.S, p = S.planets[0]; S.debris[p.sys + ':' + p.pos] = { erz: 50000, sil: 30000 }; SWUI.ui.gsys = p.sys; });
  await tab('galaxie'); await tap('[data-a="gview"][data-v="system"]');
  const home = await ev(() => { const p = SWUI.S.planets[0]; return { sys: p.sys, pos: p.pos }; });
  const runs0 = await ev(() => SWUI.S.stats.recycledRuns || 0);
  await tap('button.row.tap[data-s="' + home.sys + '"][data-p="' + home.pos + '"]');
  await tap('[data-a="sendOpen"][data-m="bergung"]'); await shot('bergung-senden');
  await tap('#sendBtn');
  await ev(() => { for (const f of SWUI.S.fleets) if (f.m === 'bergung') f.t1 = Date.now() + 200; });
  await page.waitForTimeout(1400);
  check(await ev(() => SWUI.S.stats.recycledRuns || 0) === runs0 + 1, 'Trümmerfeld abgebaut');

  // Transport zur Kolonie mit voller Ladung
  const col = await ev(() => { const c = SWUI.S.planets[1]; SWUI.ui.gsys = c.sys; return { sys: c.sys, pos: c.pos, erz: c.res.erz }; });
  await tab('galaxie'); await tap('[data-a="gview"][data-v="system"]');
  await tap('button.row.tap[data-s="' + col.sys + '"][data-p="' + col.pos + '"]');
  await tap('[data-a="sendOpen"][data-m="transport"]');
  await tap('[data-a="cargoAll"]'); await shot('transport-senden');
  await tap('#sendBtn');
  await ev(() => { for (const f of SWUI.S.fleets) if (f.m === 'transport') f.t1 = Date.now() + 200; });
  await page.waitForTimeout(1400);
  check(await ev(() => SWUI.S.planets[1].res.erz) > col.erz + 1000, 'Transport hat geliefert');

  // Planet wechseln und umbenennen
  await tap('.planet-btn'); await page.locator('.sheet button.row.tap[data-a="planet"]').nth(1).click(); await page.waitForTimeout(200);
  await tab('basis'); await tap('[data-a="rename"]');
  await page.locator('#f-text').fill('Neu-Favoriten'); await tap('[data-a="textOk"]');
  check(await ev(() => SWUI.cur().name) === 'Neu-Favoriten', 'Planet umbenannt');
  await shot('kolonie-basis');

  // Sicherung: exportieren, neu anfangen, wieder einspielen
  const exp = await ev(() => ({ text: SWUI.exportSave(), seed: SWUI.S.seed, n: SWUI.S.planets.length }));
  await ev(() => { SWUI.ui.view = 'mehr'; SWUI.ui.more = 'einstellungen'; SWUI.renderAll(true); });
  await tap('[data-a="askReset"]'); await shot('neu-anfangen'); await tap('[data-a="doReset"]');
  check(await ev(() => SWUI.S.planets.length) === 1 && await page.locator('.sheet h2:has-text("Willkommen")').count() === 1, 'Neues Spiel gestartet');
  await tap('[data-a="startGame"]');
  await ev(() => { SWUI.ui.view = 'mehr'; SWUI.ui.more = 'einstellungen'; SWUI.renderAll(true); });
  await tap('[data-a="restore"]');
  await page.locator('#f-restore').fill(exp.text); await tap('[data-a="restoreOk"]');
  check(await ev(() => SWUI.S.seed) === exp.seed && await ev(() => SWUI.S.planets.length) === exp.n, 'Sicherung wieder eingespielt');

  // Neu laden: Spielstand bleibt
  await ev(() => SWUI.save());
  await page.reload(); await page.waitForTimeout(700);
  check(await ev(() => SWUI.S.seed) === exp.seed, 'Spielstand übersteht das Neuladen');
  check(!(await ev(() => document.documentElement.scrollWidth > window.innerWidth)), 'kein seitliches Scrollen');

  console.log(notes.join('\n'));
  console.log(errors.length ? '\nFEHLER:\n' + errors.join('\n') : '\nKeine Fehler, ' + n + ' Bilder');
  await browser.close();
})();
