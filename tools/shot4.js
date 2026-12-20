/* Randfälle zu Version 1.1: Spielstand aus 1.0 (ohne Kampfrunden, ohne Herkunft der Überfälle), "Bewegung reduzieren",
   schmale und breite Fenster. Bilder landen in /tmp/shots (Präfix d). Aufruf: node tools/shot4.js spielstand.json */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const url = 'file://' + path.join(__dirname, '..', 'dist', 'preview', 'index.html');
const saveFile = process.argv[2] || '/tmp/save-mid.json', outDir = '/tmp/shots';
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [], checks = [];
  const check = (name, ok, info) => { checks.push((ok ? 'ok   ' : 'FEHLT ') + name + (info ? '  (' + info + ')' : '')); if (!ok) errors.push('Prüfung: ' + name); };
  /* Spielstand auf den Stand von 1.0 zurückstutzen */
  const old = JSON.parse(fs.readFileSync(saveFile, 'utf8'));
  for (const m of old.msgs) if (m.data && m.data.r) delete m.data.r.steps;
  for (const f of old.fleets) { delete f.rd; if (f.own === 'n') delete f.from; }
  const now = Date.now();
  old.fleets.push({ id: old.nextId++, own: 'n', m: 'raid', src: 'pirat', tpid: old.planets[0].id, to: [old.planets[0].sys, old.planets[0].pos], ships: { wespe: 12 }, tech: 0, budget: 9000, t0: now - 60e3, t1: now + 400e3, st: 'hin' });
  old.fleets.push({ id: old.nextId++, own: 'p', m: 'angriff', pid: old.planets[0].id, from: [old.planets[0].sys, old.planets[0].pos], to: [old.planets[0].sys + 4, 2], ships: { wespe: 5 }, cargo: { erz: 100, sil: 0, he3: 0 }, t0: now - 300e3, t1: now - 100e3, dur: 200e3, t3: now + 100e3, st: 'rueck' });
  old.t = now - 30e3; old.settings.raids = 'aus';
  const json = JSON.stringify(old);

  const run = async (label, opts, body) => {
    const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' }, opts));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(label + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
    page.on('console', m => { if (m.type() === 'error') errors.push(label + ' console: ' + m.text()); });
    await page.addInitScript(j => { try { if (!localStorage.getItem('sternwerk:save')) localStorage.setItem('sternwerk:save', j); } catch (e) {} }, json);
    await page.goto(url);
    await page.waitForTimeout(500);
    if (await page.locator('.sheet [data-a="close"]').count()) await page.locator('.sheet [data-a="close"]').first().click();
    await body(page, async name => { await page.waitForTimeout(250); await page.evaluate(() => document.querySelectorAll('.toast').forEach(e => e.remove())); await page.screenshot({ path: path.join(outDir, 'd-' + label + '-' + name + '.png') }); });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || document.querySelector('#main').scrollWidth > document.querySelector('#main').clientWidth + 1);
    check(label + ': kein seitliches Scrollen der Seite', !wide);
    await ctx.close();
  };
  const tab = (page, v) => page.locator('#tabs [data-v="' + v + '"]').click();
  const tour = async (page, shot, label) => {
    await shot('basis');
    await tab(page, 'flotte'); await shot('flotte');
    check(label + ': Strecken für alte Flotten', (await page.locator('.trk').count()) >= 2);
    await tab(page, 'galaxie'); await shot('karte');
    check(label + ': Karte mit Flotten', await page.evaluate(() => !!document.querySelector('#mapFx') && SWUI.S.fleets.length >= 2));
    await tab(page, 'mehr'); await page.locator('[data-a="more"][data-v="nachrichten"]').click();
    const id = await page.evaluate(() => { const old = SWUI.S.msgs.filter(x => x.data && x.data.kind === 'battle' && !x.data.r.steps), m = old.find(x => x.data.r.rounds >= 2) || old.find(x => x.data.r.rounds >= 1); return m ? m.id : 0; });
    check(label + ': Kampfbericht vorhanden', !!id);
    if (!id) return;
    await page.evaluate(id => { const m = SWUI.S.msgs.find(x => x.id === id); m.read = false; SWUI.actions.msg({ id: String(id) }); SWUI.renderAll(true); }, id);
    await page.waitForTimeout(1400);
    await shot('kampf');
    check(label + ': Bühne im alten Bericht', await page.evaluate(() => !!document.querySelector('#kampfCv') && !!SWUI.kampf && SWUI.kampf.s.N >= 1 && !SWUI.S.msgs.find(x => x.id === SWUI.kampf.id).data.r.steps));
    return page.evaluate(() => !!(SWUI.kampf && SWUI.kampf.t0));
  };

  await run('alt', { viewport: { width: 390, height: 844 } }, async (page, shot) => {
    const playing = await tour(page, shot, 'alt');
    check('alt: ungelesener Bericht spielt von selbst', playing === true);
  });
  await run('ruhig', { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, async (page, shot) => {
    const playing = await tour(page, shot, 'ruhig');
    check('ruhig: kein Selbstlauf bei reduzierter Bewegung', playing === false);
    await page.locator('[data-a="kampfPlay"]').click(); await page.waitForTimeout(300);
    check('ruhig: Abspielen auf Wunsch geht trotzdem', await page.evaluate(() => !!(SWUI.kampf && SWUI.kampf.t0)));
  });
  await run('schmal', { viewport: { width: 320, height: 568 } }, async (page, shot) => { await tour(page, shot, 'schmal'); });
  await run('breit', { viewport: { width: 820, height: 1100 }, isMobile: false, hasTouch: false }, async (page, shot) => { await tour(page, shot, 'breit'); });

  console.log(checks.join('\n'));
  console.log(errors.length ? '\nFEHLER:\n' + errors.join('\n') : '\nKeine Skriptfehler.');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
