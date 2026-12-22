/* Klickt die App im iPhone-Format durch, speichert Bildschirmfotos nach /tmp/shots und meldet Skriptfehler.
   Aufruf: node tools/shot.js [spielstand.json]   (ohne Spielstand: neues Spiel) */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const page_url = 'file://' + path.join(__dirname, '..', 'dist', 'preview', 'index.html');
const saveFile = process.argv[2], prefix = process.argv[3] || 'a';
const outDir = '/tmp/shots';
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (saveFile) {
    const json = fs.readFileSync(saveFile, 'utf8');
    await page.addInitScript(j => { try { if (!localStorage.getItem('sternwerk:save')) localStorage.setItem('sternwerk:save', j); } catch (e) {} }, json);
  }
  await page.goto(page_url);
  await page.waitForTimeout(600);
  let n = 0;
  const shot = async name => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(outDir, prefix + String(++n).padStart(2, '0') + '-' + name + '.png') }); };
  const tap = async sel => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(e => e.remove())); const el = page.locator(sel).first(); if (!(await el.count())) { errors.push('nicht gefunden: ' + sel); return false; } await el.click({ timeout: 3000 }).catch(e => errors.push('Klick fehlgeschlagen: ' + sel + ' ' + e.message.split('\n')[0])); await page.waitForTimeout(150); return true; };
  const tab = v => tap('#tabs [data-v="' + v + '"]');
  const closeSheet = async () => { if (await page.locator('.sheet [data-a="close"]').count()) await tap('.sheet [data-a="close"]'); };

  if (!saveFile) {
    await shot('willkommen');
    await tap('[data-a="startGame"]');
    await shot('basis-neu');
    await tab('ausbau');
    await tap('[data-a="build"][data-id="erzmine"]');
    await tap('[data-a="build"][data-id="erzmine"]');
    await tap('[data-a="build"][data-id="solar"]');
    await shot('ausbau-neu');
    await tap('[data-a="info"][data-id="erzmine"]');
    await shot('info-erzmine');
    await closeSheet();
    await tab('basis');
    await page.waitForTimeout(9000);
    await shot('basis-nach-9s');
    await tab('galaxie'); await tap('[data-a="gview"][data-v="system"]');
    await shot('galaxie-neu');
    await tab('mehr');
    await tap('[data-a="more"][data-v="auftraege"]');
    await shot('auftraege-neu');
    await tab('mehr'); await tap('[data-a="more"][data-v="hilfe"]');
    await shot('hilfe');
  } else {
    await closeSheet();
    await page.evaluate(() => { const p = SWUI.S.planets[0]; Object.assign(p.ships, { wespe: 60, falke: 20, kurier: 25, sonde: 5, siedler: 1 }); SWUI.S.tech.computer = 9; });
    await shot('basis');
    await page.locator('#main').evaluate(el => { el.scrollTop = 520; });
    await shot('basis-unten');
    await tab('ausbau'); await shot('gebaeude');
    await page.locator('#main').evaluate(el => { el.scrollTop = 700; });
    await shot('gebaeude-unten');
    await tap('[data-a="sub"][data-v="forschung"]'); await shot('forschung');
    await tap('[data-a="sub"][data-v="werft"]');
    await shot('werft');
    await tap('[data-a="uadd"][data-k="s:wespe"]');                   // „+“ klappt die Zeile auf, die Stückzahl lässt sich auch tippen
    await page.locator('#main [data-q="s:wespe"]').fill('12').catch(() => errors.push('Eingabe Wespe fehlgeschlagen'));
    await shot('werft-offen');
    await tap('#main .row.unit.open [data-a="produce"]');
    if (await page.locator('#main .row.unit.open').count()) errors.push('Zeile der Wespe bleibt nach dem Bauen offen');
    if (!(await page.evaluate(() => SWUI.cur().sq.some(q => q.id === 'wespe' && q.n === 12)))) errors.push('12 Wespen sind nicht in der Werftschleife');
    await tap('[data-a="sub"][data-v="abwehr"]'); await shot('abwehr');
    await tab('flotte'); await shot('flotte');
    await tab('galaxie'); await tap('[data-a="gview"][data-v="system"]'); await shot('galaxie');
    // erstes Piratennest im System oder Nachbarsystem antippen
    for (let i = 0; i < 6; i++) { if (await page.locator('.pd.o-pirat').count()) break; await tap('[data-a="gsys"][data-d="1"]'); }
    await page.locator('button.row.tap:has(.pd.o-pirat)').first().click().catch(() => errors.push('kein Piratennest gefunden'));
    await page.waitForTimeout(200); await shot('ziel');
    await tap('[data-a="sendOpen"][data-m="angriff"]'); await shot('senden');
    await page.locator('.sheet-body').evaluate(el => { el.scrollTop = 9999; }); await shot('senden-unten');
    await tap('#sendBtn'); await shot('nach-start');
    await tab('mehr'); await shot('mehr');
    await tap('[data-a="more"][data-v="nachrichten"]'); await shot('nachrichten');
    await page.locator('button.row.tap[data-a="msg"]:has-text("Sieg")').first().click().catch(() => errors.push('kein Siegbericht'));
    await page.waitForTimeout(200); await shot('kampfbericht');
    await closeSheet();
    await page.locator('button.row.tap[data-a="msg"]:has-text("Spähbericht")').first().click().catch(() => errors.push('kein Spähbericht'));
    await page.waitForTimeout(200); await shot('spaehbericht');
    await closeSheet();
    await tab('mehr'); await tap('[data-a="more"][data-v="auftraege"]'); await shot('auftraege');
    await tab('mehr'); await tap('[data-a="more"][data-v="haendler"]');
    await page.locator('[data-q="market"]').fill('5000').catch(() => errors.push('Eingabe Börse fehlgeschlagen'));
    await shot('haendler');
    await tab('mehr'); await tap('[data-a="more"][data-v="imperium"]'); await shot('imperium');
    await tab('mehr'); await tap('[data-a="more"][data-v="rangliste"]'); await shot('rangliste');
    await tab('mehr'); await tap('[data-a="more"][data-v="einstellungen"]'); await shot('einstellungen');
    await tap('[data-a="backup"]'); await shot('sicherung'); await closeSheet();
    await tap('.planet-btn'); await shot('planeten'); await closeSheet();
    await tab('ausbau'); await tap('[data-a="sub"][data-v="werft"]'); await tap('[data-a="info"][data-id="korvette"]'); await shot('info-korvette'); await closeSheet();
  }
  const state = await page.evaluate(() => ({ t: SWUI.S.t, fleets: SWUI.S.fleets.length, planets: SWUI.S.planets.length, saved: !!localStorage.getItem('sternwerk:save'), overflow: document.documentElement.scrollWidth > window.innerWidth }));
  console.log('Zustand:', JSON.stringify(state));
  console.log(errors.length ? 'FEHLER:\n' + errors.join('\n') : 'Keine Skriptfehler, ' + n + ' Bilder in ' + outDir);
  await browser.close();
})();
