/* Zufallstest: tippt wild durch die App und prüft, dass nichts abstürzt und der Spielstand gültig bleibt.
   Aufruf: node tools/monkey.js spielstand.json [Schritte] [Seed] */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const E = require('../src/world2.js');
const STEPS = Number(process.argv[3] || 400), SEED = Number(process.argv[4] || 1);
let a = SEED; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
(async () => {
  const s = E.deserialize(fs.readFileSync(process.argv[2], 'utf8'));
  Object.assign(s.planets[0].ships, { wespe: 80, falke: 30, kurier: 40, frachter: 10, sonde: 6, siedler: 2, berger: 6, korvette: 20 });
  s.tech.computer = 6; s.intro = false; s.relikte = 40;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(j => { try { if (!localStorage.getItem('sternwerk:save')) localStorage.setItem('sternwerk:save', j); } catch (e) {} }, E.serialize(s));
  await p.goto('file://' + path.join(__dirname, '..', 'dist', 'preview', 'index.html')); await p.waitForTimeout(500);
  const counts = {};
  for (let i = 0; i < STEPS && !errs.length; i++) {
    const r1 = rnd(), r2 = rnd(), r3 = rnd();
    const did = await p.evaluate(([r1, r2, r3, i]) => {
      const S = SWUI.S;
      if (i % 25 === 24) {                                   // Zeit vorspulen: alle laufenden Dinge kommen an
        const d = [5, 60, 600, 7200][Math.floor(r1 * 4)] * 1000;
        SW.advance(S, S.t - d);                              // Uhr zurück = alles rückt um d näher
        return 'zeit';
      }
      if (r3 < 0.12) { const inputs = [...document.querySelectorAll('input[data-q]')].filter(e => e.offsetParent); if (inputs.length) { const el = inputs[Math.floor(r1 * inputs.length)]; el.value = String(Math.floor(r2 * 60)); el.dispatchEvent(new Event('input', { bubbles: true })); return 'eingabe'; } }
      const root = document.querySelector('.sheet') || document.getElementById('app');
      const els = [...root.querySelectorAll('[data-a]')].filter(e => e.offsetParent && !e.disabled && !/^(askReset|doReset|restore|restoreOk|backup|copyBackup|delMsg)$/.test(e.dataset.a));
      if (!els.length) return 'nichts';
      const el = els[Math.floor(r1 * els.length)];
      el.click();
      return el.dataset.a;
    }, [r1, r2, r3, i]);
    counts[did] = (counts[did] || 0) + 1;
    if (i % 40 === 39) await p.waitForTimeout(1100);         // Sekundentakt mitlaufen lassen
  }
  const state = await p.evaluate(() => {
    const S = SWUI.S, bad = [];
    for (const pl of S.planets) { for (const k of ['erz', 'sil', 'he3']) if (!isFinite(pl.res[k]) || pl.res[k] < -0.001) bad.push(pl.name + ' ' + k + '=' + pl.res[k]);
      for (const id in pl.ships) if (!(pl.ships[id] >= 0) || pl.ships[id] % 1) bad.push(pl.name + ' Schiffe ' + id + '=' + pl.ships[id]);
      for (const id in pl.def) if (!(pl.def[id] >= 0) || pl.def[id] % 1) bad.push(pl.name + ' Abwehr ' + id + '=' + pl.def[id]); }
    if (!isFinite(S.relikte) || S.relikte < 0) bad.push('Relikte=' + S.relikte);
    const flags = SW.countShips(S, 'flagg');                 // höchstens ein Flaggschiff, und genau eines, wenn es als einsatzbereit gilt
    if (flags > 1 || (S.flag && S.flag.st === 'ok' && flags !== 1) || (!S.flag && flags)) bad.push('Flaggschiffe=' + flags + ' Zustand=' + (S.flag ? S.flag.st : 'keines'));
    if (S.boss && !(S.boss.sys >= 1 && S.boss.sys < SW.D.K.systems)) bad.push('Bossflotte in System ' + S.boss.sys);
    for (const f of SW.D.DIP.order) if (!(S.dip[f].rep >= -100 && S.dip[f].rep <= 100)) bad.push('Ansehen ' + f + '=' + S.dip[f].rep);
    if (S.mods.length > SW.D.MOD.max) bad.push('Module=' + S.mods.length);
    if (S.orders.length > SW.orderSlots(S)) bad.push('Daueraufträge=' + S.orders.length);
    if (S.planets.length > SW.maxPlanets(S) + 1) bad.push('Planeten=' + S.planets.length);
    for (const id of SW.D.MEGA.order) if (!(S.mega[id].lvl >= 0 && S.mega[id].lvl <= SW.D.MEGA.max)) bad.push('Megaprojekt ' + id + '=' + S.mega[id].lvl);
    for (const pl of S.planets) if (pl.ships.flagg > 1) bad.push('zwei Flaggschiffe');
    for (const f of S.fleets) for (const k of ['erz', 'sil', 'he3']) if (f.cargo && (!isFinite(f.cargo[k]) || f.cargo[k] < 0)) bad.push('Fracht ' + k);
    JSON.parse(SW.serialize(S));
    return { bad, planets: S.planets.length, fleets: S.fleets.length, msgs: S.msgs.length, mission: S.mission, relikte: S.relikte, overflow: document.documentElement.scrollWidth > window.innerWidth };
  });
  console.log('Seed ' + SEED + ': ' + Object.keys(counts).length + ' verschiedene Aktionen, Zustand ' + JSON.stringify(state));
  if (process.env.VERBOSE) console.log(Object.keys(counts).sort().map(k => k + ' ' + counts[k]).join(', '));
  if (errs.length || state.bad.length) { console.log('FEHLER: ' + errs.concat(state.bad).join(' | ')); process.exitCode = 1; }
  await b.close();
})();
