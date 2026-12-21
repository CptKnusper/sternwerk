/* Prüft die Ansichten aus Version 1.1 im iPhone-Format: Werksansicht, Galaxiekarte, Flottenstrecken, Kampfanimation.
   Bilder landen in /tmp/shots (Präfix c). Aufruf: node tools/shot3.js spielstand.json */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const url = 'file://' + path.join(__dirname, '..', 'dist', 'preview', 'index.html');
const saveFile = process.argv[2] || '/tmp/save-mid.json', outDir = '/tmp/shots';
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  const page = await ctx.newPage();
  const errors = [], checks = [];
  const check = (name, ok, info) => { checks.push((ok ? 'ok   ' : 'FEHLT ') + name + (info ? '  (' + info + ')' : '')); if (!ok) errors.push('Prüfung: ' + name); };
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const json = fs.readFileSync(saveFile, 'utf8');
  await page.addInitScript(j => { try { if (!localStorage.getItem('sternwerk:save')) localStorage.setItem('sternwerk:save', j); } catch (e) {} }, json);
  await page.goto(url);
  await page.waitForTimeout(500);
  let n = 0;
  const shot = async (name, clip) => { await page.waitForTimeout(200); await page.screenshot({ path: path.join(outDir, 'c' + String(++n).padStart(2, '0') + '-' + name + '.png'), clip: clip }); };
  const tap = async sel => { const el = page.locator(sel).first(); if (!(await el.count())) { errors.push('nicht gefunden: ' + sel); return false; } await el.click({ timeout: 3000 }).catch(e => errors.push('Klick fehlgeschlagen: ' + sel + ' ' + e.message.split('\n')[0])); return true; };
  const tab = v => tap('#tabs [data-v="' + v + '"]');
  const closeSheet = async () => { if (await page.locator('.sheet [data-a="close"]').count()) await tap('.sheet [data-a="close"]'); };
  await closeSheet();

  /* --- Werksansicht --- */
  await shot('basis');
  check('Werksansicht gezeichnet', await page.evaluate(() => { const c = document.querySelector('#werkCv'); return !!c && c.width > 2000 && (SWUI._werkFx || []).length > 3; }));
  check('Bauplätze als Schaltflächen', (await page.locator('.plot').count()) === 14);
  await page.evaluate(() => { document.querySelector('#werk').scrollLeft = 380; });
  await shot('werk-2', { x: 0, y: 280, width: 390, height: 215 });
  await page.evaluate(() => { document.querySelector('#werk').scrollLeft = 760; });
  await shot('werk-3', { x: 0, y: 280, width: 390, height: 215 });
  await page.evaluate(() => { document.querySelector('#werk').scrollLeft = 1100; });
  await shot('werk-4', { x: 0, y: 280, width: 390, height: 215 });
  const x1 = await page.evaluate(() => SWUI.ui.werkX);
  check('Wischposition gemerkt', x1 > 1000, String(x1));
  await tap('.plot[data-id="robo"]');
  await shot('gebaeude-blatt');
  const before = await page.evaluate(() => SWUI.cur().bq.length);
  await tap('.sheet-foot [data-a="build"]');
  check('Ausbau aus dem Gebäudeblatt', (await page.evaluate(() => SWUI.cur().bq.length)) === before + 1);
  await closeSheet();
  check('Wischposition bleibt nach Neuzeichnen', (await page.evaluate(() => document.querySelector('#werk').scrollLeft)) > 1000);
  await shot('werk-baustelle', { x: 0, y: 280, width: 390, height: 215 });

  /* --- Flotten und Karte --- */
  await page.evaluate(() => {
    const S = SWUI.S, E = SWUI.E, p = S.planets[0];
    S.tech.computer = 9; S.tech.astro = Math.max(2, S.tech.astro || 0);
    Object.assign(p.ships, { wespe: 80, falke: 30, kurier: 30, sonde: 6, korvette: 20, kreuzer: 12 }); p.res.he3 += 4e5;
    const npc = Object.keys(S.npc).map(k => k.split(':').map(Number)).filter(c => S.npc[c.join(':')].k === 'pirat').sort((a, b) => Math.abs(a[0] - p.sys) - Math.abs(b[0] - p.sys));
    window._r = [];
    window._r.push(E.sendFleet(S, p, { to: npc[0], m: 'angriff', ships: { wespe: 20, falke: 10, kurier: 5 } }).ok);
    window._r.push(E.sendFleet(S, p, { to: npc[6] || npc[1], m: 'angriff', ships: { korvette: 10, kreuzer: 6 } }).ok);
    window._r.push(E.sendFleet(S, p, { to: [p.sys + 14, 9], m: 'expedition', ships: { wespe: 20, kurier: 10 } }).ok);
    window._r.push(E.sendFleet(S, p, { to: npc[2], m: 'spionage', ships: { sonde: 1 } }).ok);
    S.settings.raids = 'normal'; S.timers.protect = false; S.timers.raid = S.t + 500;
  });
  check('Testflotten gestartet', (await page.evaluate(() => window._r.join())) === 'true,true,true,true');
  await page.waitForTimeout(2500);
  await tab('flotte');
  await shot('flotte');
  check('Strecken in der Flottenliste', (await page.locator('.fl .trk').count()) >= 4);
  const k1 = await page.evaluate(() => getComputedStyle(document.querySelector('.fl .trk.hin')).getPropertyValue('--k'));
  await page.waitForTimeout(3200);
  const k2 = await page.evaluate(() => getComputedStyle(document.querySelector('.fl .trk.hin')).getPropertyValue('--k'));
  check('Marker wandert', k1 !== k2, k1 + ' -> ' + k2);
  await tab('galaxie');
  await shot('karte');
  check('Karte gezeichnet', await page.evaluate(() => { const c = document.querySelector('#mapCv'); return !!c && c.width > 500; }));
  const sys0 = await page.evaluate(() => SWUI.ui.gsys);
  const box = await page.locator('#gmap').boundingBox();
  const core = await page.evaluate(() => { const c = document.querySelector('#mapCv'), r = c.getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.5]; });
  await page.touchscreen.tap(core[0], core[1]);
  await page.waitForTimeout(200);
  const sys1 = await page.evaluate(() => SWUI.ui.gsys);
  check('Antippen der Karte wählt ein System', sys1 !== sys0 && sys1 > 40, sys0 + ' -> ' + sys1);
  await shot('karte-kern');
  await page.touchscreen.tap(core[0], core[1]);
  await page.waitForTimeout(200);
  check('Zweiter Tipp öffnet das System', (await page.evaluate(() => SWUI.ui.gview)) === 'system' && (await page.locator('.gbar').count()) === 1 && (await page.locator('.arm-row').count()) === 1 && !(await page.evaluate(() => !!SWUI.ui.sheet)));
  await shot('system');
  await tap('[data-a="gview"][data-v="karte"]');
  await tap('[data-a="gview"][data-v="system"]');
  check('Systemliste nach Wechsel', (await page.locator('.gbar').count()) === 1 && (await page.locator('.arm-row').count()) === 1);
  await tap('[data-a="gview"][data-v="karte"]');
  await page.locator('#main').evaluate(el => { el.scrollTop = 420; });
  await shot('karte-unten');

  /* --- Kampf: Flotten ankommen lassen, Bericht öffnen --- */
  await page.evaluate(() => { const S = SWUI.S; for (const f of S.fleets) if (f.own === 'p' && f.m === 'angriff') { const d = f.t1 - S.t - 1500; f.t0 -= d; f.t1 -= d; } });
  await page.waitForTimeout(3200);
  await shot('meldung');
  const toast = await page.locator('.toast.tap').count();
  check('Meldung führt zum Bericht', toast >= 1);
  if (toast) await tap('.toast.tap');
  else { await tab('mehr'); await tap('[data-a="more"][data-v="funk"]'); await tap('.row[data-a="msg"]'); }
  await page.waitForTimeout(350);
  check('Kampf läuft von selbst an', await page.evaluate(() => !!(SWUI.kampf && SWUI.kampf.t0)));
  for (const [name, ms] of [['kampf-anflug', 0], ['kampf-runde1', 900], ['kampf-mitte', 900], ['kampf-spaet', 1500]]) { await page.waitForTimeout(ms); await shot(name, { x: 0, y: 60, width: 390, height: 420 }); }
  await page.waitForTimeout(9000);
  check('Kampf endet von selbst', await page.evaluate(() => !!(SWUI.kampf && SWUI.kampf.done && !SWUI.kampf.t0)));
  await shot('kampf-ende');
  await tap('[data-a="kampfPlay"]');
  await page.waitForTimeout(1500);
  check('Nochmal abspielen', await page.evaluate(() => !!(SWUI.kampf && SWUI.kampf.t0)));
  await tap('[data-a="kampfSkip"]');
  check('Überspringen', await page.evaluate(() => !!(SWUI.kampf && !SWUI.kampf.t0)));
  await closeSheet();

  /* --- Überfall: rote Strecke, Karte --- */
  await page.waitForTimeout(600);
  await tab('flotte'); await shot('flotte-ueberfall');
  check('Überfall mit Strecke', (await page.locator('.card.warn .trk.foe').count()) >= 1);
  await tab('galaxie'); await page.locator('#main').evaluate(el => { el.scrollTop = 0; }); await shot('karte-ueberfall');

  console.log(checks.join('\n'));
  console.log(errors.length ? '\nFEHLER:\n' + errors.join('\n') : '\nKeine Skriptfehler.');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
