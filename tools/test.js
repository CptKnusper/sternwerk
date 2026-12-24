/* Prüft den Spielkern: node tools/test.js */
'use strict';
const assert = require('assert');
const E = require('../src/world2.js');
const D = E.D, K = D.K, MIN = 60e3, HOUR = 3600e3, I = E._, MINES = ['erzmine', 'silmine', 'he3'], POWER = ['solar', 'fusion'];

let seed = 12345;
E.rand = (function () { let a = seed; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

const seeded = n => { let a = n; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
let passed = 0;
function test(name, fn) { const t0 = Date.now(); try { fn(); passed++; console.log('  ok  ' + name + (Date.now() - t0 > 1500 ? '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)' : '')); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e.stack || e)); process.exitCode = 1; } }
const T0 = Date.UTC(2026, 11, 19, 12, 0, 0);
const rich = (s, n) => { const p = s.planets[0]; p.res = { erz: n, sil: n, he3: n }; s.settings.raids = 'aus'; s.timers.event = 0; return p; };

test('Neues Spiel: Heimatwelt, Galaxie, Aufträge', () => {
  const s = E.newGame(T0, 777);
  assert.strictEqual(s.planets.length, 1);
  assert.strictEqual(s.planets[0].sys, K.homeSys);
  const npcs = Object.values(s.npc);
  assert(npcs.length > 60, 'zu wenige KI-Planeten: ' + npcs.length);
  assert(npcs.filter(n => n.cap).length === 4, 'vier Hauptwelten');
  assert(E.missionState(s).m.t === D.MISSIONS[0].t);
  // Nachbarschaft: mindestens ein Stufe-1-Nest in Reichweite
  let near = 0; for (const k in s.npc) { const sys = +k.split(':')[0]; if (Math.abs(sys - K.homeSys) <= 2 && s.npc[k].k === 'pirat') near++; }
  assert(near >= 1, 'kein Piratennest in der Nähe');
});

test('Förderung läuft und stoppt am Lager', () => {
  const s = E.newGame(T0, 1), p = s.planets[0];
  E.advance(s, T0 + HOUR);
  assert(Math.abs(p.res.erz - (800 + K.baseProd.erz)) < 1, 'Erz nach 1 h: ' + p.res.erz);
  E.advance(s, T0 + 1000 * HOUR);
  assert.strictEqual(p.res.erz, E.storage(0));
});

test('Bauen: Kosten, Schleife, Fertigstellung, Abbruch', () => {
  const s = E.newGame(T0, 2), p = s.planets[0];
  const i = E.buildInfo(s, p, 'erzmine');
  assert.deepStrictEqual(i.cost, [50, 12, 0]);
  assert(E.build(s, p, 'erzmine').ok);
  assert(E.build(s, p, 'erzmine').ok);
  assert.strictEqual(p.bq.length, 2);
  assert.strictEqual(p.bq[1].lvl, 2);
  assert.strictEqual(Math.round(p.res.erz), 800 - 50 - 75);
  E.advance(s, T0 + 5 * MIN);
  assert.strictEqual(p.bld.erzmine, 2);
  assert.strictEqual(p.bq.length, 0);
  const before = p.res.erz;
  assert(E.build(s, p, 'solar').ok); assert(E.build(s, p, 'solar').ok);
  assert(E.cancelBuild(s, p, 0).ok);
  assert.strictEqual(p.bq.length, 0, 'Abbruch entfernt auch Folgestufen');
  assert(Math.abs(p.res.erz - before) < 1e-6, 'volle Rückerstattung');
  assert(!E.build(s, p, 'werft').ok, 'Werft braucht Montagehalle 2');
});

test('Energie drosselt die Minen', () => {
  const s = E.newGame(T0, 3), p = s.planets[0];
  p.bld.erzmine = 10; p.bld.solar = 0;
  let r = E.rates(s, p, T0);
  assert.strictEqual(r.factor, 0);
  assert.strictEqual(r.prod.erz, K.baseProd.erz);
  p.bld.solar = 12;
  r = E.rates(s, p, T0);
  assert.strictEqual(r.factor, 1);
  assert(r.prod.erz > 20000);
});

test('Forschung und Werft', () => {
  const s = E.newGame(T0, 4), p = rich(s, 1e7);
  p.bld.labor = 3; p.bld.robo = 2; p.bld.werft = 2;
  assert(E.research(s, p, 'energie').ok);
  assert(E.research(s, p, 'computer').ok);
  E.advance(s, T0 + HOUR);
  assert.strictEqual(s.tech.energie, 1); assert.strictEqual(s.tech.computer, 1);
  assert(!E.produce(s, p, 's', 'wespe', 3).ok, 'Wespe braucht Triebwerke');
  assert(E.research(s, p, 'antrieb').ok);
  E.advance(s, T0 + 2 * HOUR);
  assert(E.produce(s, p, 's', 'wespe', 5).ok);
  assert(E.produce(s, p, 'd', 'flak', 3).ok);
  E.advance(s, T0 + 3 * HOUR);
  assert.strictEqual(p.ships.wespe, 5); assert.strictEqual(p.def.flak, 3);
  assert.strictEqual(s.stats.built_wespe, 5);
});

test('Kampf: Übermacht gewinnt, Titan fegt Jäger weg, Schildkuppel hält Wespen aus', () => {
  const s = E.newGame(T0, 5);
  let r = E.battle({ ships: { wespe: 50 }, tech: {} }, { ships: { wespe: 5 }, def: { flak: 2 }, tech: {} });
  assert.strictEqual(r.winner, 'att');
  assert(r.att.after.wespe >= 40, 'Verluste zu hoch: ' + r.att.after.wespe);
  r = E.battle({ ships: { wespe: 5 }, tech: {} }, { ships: { wespe: 50 }, def: {}, tech: {} });
  assert.strictEqual(r.winner, 'def');
  r = E.battle({ ships: { titan: 1 }, tech: {} }, { ships: { wespe: 200 }, def: {}, tech: {} });
  assert.strictEqual(r.winner, 'att'); assert.strictEqual(r.att.after.titan, 1);
  r = E.battle({ ships: { wespe: 3 }, tech: {} }, { ships: {}, def: { kuppel: 1 }, tech: {} });
  assert.strictEqual(r.def.def.after.kuppel, 1, 'Wespenschüsse müssen abprallen');
  r = E.battle({ ships: { wespe: 10 }, tech: {} }, { ships: {}, def: {}, tech: {} });
  assert.strictEqual(r.winner, 'att'); assert.strictEqual(r.rounds, 0);
  // Gleich starke Flotten: beide Seiten verlieren Schiffe
  r = E.battle({ ships: { kreuzer: 20 }, tech: {} }, { ships: { kreuzer: 20 }, def: {}, tech: {} });
  assert(r.att.after.kreuzer < 20 && r.def.ships.after.kreuzer < 20);
});

test('Flotte: Angriff auf Piratennest bringt Beute und Trümmer', () => {
  const s = E.newGame(T0, 6), p = rich(s, 1e6);
  s.tech.antrieb = 3; s.tech.computer = 3;
  p.ships = { wespe: 40, kurier: 10 };
  let k = null; for (const kk in s.npc) if (s.npc[kk].k === 'pirat' && s.npc[kk].l <= 2) { k = kk; break; }
  const to = k.split(':').map(Number);
  const plan = E.planFleet(s, p, { to: to, m: 'angriff', ships: { wespe: 40, kurier: 10 } }, T0);
  assert(plan.ok, plan.err);
  assert(plan.dur > 20e3 && plan.dur < 10 * MIN, 'Flugzeit ' + plan.dur);
  const he3 = p.res.he3;
  assert(E.sendFleet(s, p, { to: to, m: 'angriff', ships: { wespe: 40, kurier: 10 } }).ok);
  assert(p.res.he3 < he3, 'Treibstoff abgezogen');
  assert.strictEqual(p.ships.wespe, undefined);
  E.advance(s, T0 + plan.dur + 1000);
  assert.strictEqual(s.fleets[0].st, 'rueck');
  assert(s.fleets[0].cargo.erz > 0, 'Beute an Bord');
  assert.strictEqual(s.stats.won, 1);
  const erz = p.res.erz;
  E.advance(s, T0 + 2 * plan.dur + 2000);
  assert.strictEqual(s.fleets.length, 0);
  assert(p.res.erz > erz, 'Beute entladen');
  assert(p.ships.wespe >= 35);
  assert(s.msgs.some(m => m.type === 'kampf' && m.data && m.data.r));
});

test('Ausspähen, Bergen, Kolonisieren, Transport, Rückruf', () => {
  const s = E.newGame(T0, 7), p = rich(s, 1e6);
  Object.assign(s.tech, { antrieb: 5, computer: 6, spio: 4, astro: 1 });
  p.ships = { sonde: 5, berger: 3, siedler: 1, kurier: 5, wespe: 5 };
  let k = null; for (const kk in s.npc) if (s.npc[kk].k === 'pirat') { k = kk; break; }
  assert(E.sendFleet(s, p, { to: k.split(':').map(Number), m: 'spionage', ships: { sonde: 3 } }).ok);
  assert(!E.sendFleet(s, p, { to: k.split(':').map(Number), m: 'spionage', ships: { wespe: 1 } }).ok);
  const dk = Object.keys(s.debris)[0];
  assert(E.sendFleet(s, p, { to: dk.split(':').map(Number), m: 'bergung', ships: { berger: 3 } }).ok);
  let free = null; for (let pos = 1; pos <= 8 && !free; pos++) if (E.target(s, K.homeSys, pos, T0).kind === 'frei') free = [K.homeSys, pos];
  assert(E.sendFleet(s, p, { to: free, m: 'kolonie', ships: { siedler: 1, kurier: 2 }, cargo: { erz: 3000, sil: 2000 } }).ok);
  const r = E.sendFleet(s, p, { to: [20, 9], m: 'expedition', ships: { wespe: 5, kurier: 3 } });
  assert(r.ok, r.err);
  assert(E.recall(s, r.fleet.id).ok);
  E.advance(s, T0 + 3 * HOUR);
  assert.strictEqual(s.fleets.length, 0, 'alle Flotten zurück');
  assert.strictEqual(s.planets.length, 2, 'Kolonie gegründet');
  assert(s.planets[1].res.erz >= 3500);
  assert.strictEqual(s.planets[1].ships.kurier, 2);
  assert.strictEqual(s.stats.spied, 1);
  assert(s.npc[k].spy && s.npc[k].spy.def, 'voller Spähbericht');
  assert.strictEqual(s.stats.recycledRuns, 1);
  assert.strictEqual(p.ships.wespe, 5, 'zurückgerufene Flotte ist wieder da');
  // Transport zur Kolonie
  const c = s.planets[1];
  assert(E.sendFleet(s, p, { to: [c.sys, c.pos], m: 'transport', ships: { kurier: 3 }, cargo: { erz: 5000 } }).ok);
  const e0 = c.res.erz;
  E.advance(s, T0 + 4 * HOUR);
  assert(c.res.erz >= e0 + 5000);
  // Kolonielimit
  p.ships.siedler = 1;
  assert(!E.planFleet(s, p, { to: [K.homeSys + 1, 3], m: 'kolonie', ships: { siedler: 1 } }, s.t).ok || E.target(s, K.homeSys + 1, 3, s.t).kind !== 'frei');
});

test('Expeditionen liefern alle Ergebnisarten ohne Fehler', () => {
  const s = E.newGame(T0, 8), p = rich(s, 1e9);
  Object.assign(s.tech, { antrieb: 8, computer: 10, astro: 4, waffen: 5, schild: 5, panzer: 5 });
  p.bld.werft = 9; p.bld.erzmine = 15; p.bld.solar = 18;
  let t = T0; const seen = {};
  for (let i = 0; i < 150; i++) {
    p.ships = { kreuzer: 30, frachter: 20, falke: 50 };
    p.res.he3 = 1e9;
    const r = E.sendFleet(s, p, { to: [15 + (i % 30), 9], m: 'expedition', ships: p.ships });
    assert(r.ok, r.err);
    t += 2 * HOUR; E.advance(s, t);
    assert.strictEqual(E.expOut(s), 0);
    const m = s.msgs.find(x => x.type === 'expedition' || (x.data && x.data.exp)); if (m) seen[m.data.kind + (m.data.got ? 'fund' : m.data.relikte ? 'rel' : m.data.ships ? 'wrack' : m.data.lost ? 'anom' : '')] = 1;
  }
  assert(Object.keys(seen).length >= 4, 'Ergebnisse: ' + Object.keys(seen));
  assert.strictEqual(s.stats.expeditions, 150);
});

test('Überfall: Abwehr schlägt ihn zurück, ohne Abwehr geht Beute verloren', () => {
  let s = E.newGame(T0, 9), p = rich(s, 500000);
  s.settings.raids = 'normal';
  p.bld.erzmine = 12; p.bld.silmine = 10; p.bld.solar = 14;
  E.advance(s, T0 + 30000);
  assert.strictEqual(s.timers.protect, false, 'Schonfrist endet bei 60.000 Ausbauwert');
  assert(s.timers.raid > s.t);
  E.advance(s, s.timers.raid + 1000);
  const raid = s.fleets.find(f => f.own === 'n');
  assert(raid, 'Piratenflotte unterwegs');
  const erz = p.res.erz;
  E.advance(s, raid.t1 + 1000);
  assert(p.res.erz < erz, 'geplündert');
  assert.strictEqual(s.stats.raidsLost, 1);
  // mit starker Abwehr
  s = E.newGame(T0, 9); p = rich(s, 500000);
  s.settings.raids = 'normal';
  p.bld.erzmine = 12; p.bld.silmine = 10; p.bld.solar = 14; p.def = { flak: 200, pulslaser: 100 };
  E.advance(s, T0 + 30000); E.advance(s, s.timers.raid + 1000);
  const r2 = s.fleets.find(f => f.own === 'n');
  E.advance(s, r2.t1 + 1000);
  assert.strictEqual(s.stats.raidsRepelled, 1);
  assert(p.def.flak > 150);
});

test('Offline: 3 Tage Abwesenheit werden sauber nachgerechnet', () => {
  const s = E.newGame(T0, 10), p = rich(s, 1e6);
  s.settings.raids = 'normal'; s.timers.event = T0 + 15 * MIN;
  p.bld.erzmine = 14; p.bld.solar = 16; p.bld.robo = 4; p.bld.werft = 3; p.bld.labor = 3; s.tech.antrieb = 2;
  for (let i = 0; i < 5; i++) E.build(s, p, 'silmine');
  E.research(s, p, 'energie'); E.research(s, p, 'energie');
  E.produce(s, p, 's', 'wespe', 50); E.produce(s, p, 'd', 'flak', 30);
  const t0 = Date.now();
  E.advance(s, T0 + 72 * HOUR);
  const ms = Date.now() - t0;
  assert(ms < 2000, 'Nachrechnen zu langsam: ' + ms + ' ms');
  assert.strictEqual(p.bld.silmine, 5); assert.strictEqual(s.tech.energie, 2);
  assert.strictEqual((s.stats.built_wespe || 0), 50);
  assert((s.stats.raidsLost || 0) + (s.stats.raidsRepelled || 0) <= 2, 'höchstens 2 Überfälle je Abwesenheit');
  assert(s.daily && s.daily.tasks.length === 3);
  for (const k of D.RES) assert(isFinite(p.res[k]) && p.res[k] >= 0, k + ' = ' + p.res[k]);
});

test('Speichern, Laden, Migration, Uhr zurückgestellt', () => {
  const s = E.newGame(T0, 11), p = rich(s, 1e6);
  E.build(s, p, 'erzmine'); E.advance(s, T0 + 1000);
  const json = E.serialize(s);
  assert(json.indexOf('_log') < 0 && json.indexOf('_dirty') < 0, 'flüchtige Felder werden nicht gespeichert');
  const s2 = E.deserialize(json);
  assert.strictEqual(s2.planets[0].bq.length, 1);
  delete s2.settings; delete s2.planets[0].bld.terra; delete s2.tech.hyper;
  E.migrate(s2);
  assert.strictEqual(s2.planets[0].bld.terra, 0); assert.strictEqual(s2.tech.hyper, 0); assert(s2.settings);
  const end = s2.planets[0].bq[0].end - s2.t;
  E.advance(s2, s2.t - 5 * HOUR);
  assert.strictEqual(s2.planets[0].bq[0].end - s2.t, end, 'Restzeit bleibt gleich');
  assert.throws(() => E.deserialize('{"foo":1}'));
  assert(json.length < 40000, 'Spielstand ' + json.length + ' Zeichen');
});

test('Händler, Börse, Aufträge, Tagesaufträge, Relikte', () => {
  const s = E.newGame(T0, 12), p = rich(s, 1e6);
  const rate = E.marketRate(s, 'erz', 'he3', T0);
  assert(rate > 0.15 && rate < 0.5, 'Kurs ' + rate);
  const r = E.trade(s, p, 'erz', 'he3', 10000);
  assert(r.ok && r.got === Math.floor(10000 * rate));
  // Hin- und Rücktausch darf sich nie lohnen
  for (let i = 0; i < 200; i++) { const t = T0 + i * 31 * MIN; for (const a of D.RES) for (const b of D.RES) if (a !== b) assert(E.marketRate(s, a, b, t) * E.marketRate(s, b, a, t) < 1); }
  p.bld.solar = 1;
  let ms = E.missionState(s); assert(ms.done);
  assert(E.claimMission(s, p).ok); assert.strictEqual(s.mission, 1);
  assert(!E.claimMission(s, p).ok);
  E.advance(s, T0 + 1000);
  assert.strictEqual(E.dailyState(s).length, 3);
  E.build(s, p, 'labor');
  const cost = E.speedCost(p.bq[0].end - s.t), rel = s.relikte;
  assert(E.speedUp(s, 'bld', p).ok);
  assert.strictEqual(p.bld.labor, 1); assert.strictEqual(s.relikte, rel - cost);
  // Händler
  s.timers.event = s.t + 1000;
  const orig = E.rand; E.rand = () => 0.999;      // letztes Ereignis in der Liste = Wanderhändler
  E.advance(s, s.t + 2000); E.rand = orig;
  assert(s.trader && s.trader.offers.length === 3, 'Händler da');
  s.relikte = 10;
  assert(E.traderBuy(s, p, 3).ok); assert(!E.traderBuy(s, p, 3).ok);
  E.advance(s, s.t + 46 * MIN);
  assert.strictEqual(s.trader, null, 'Händler zieht weiter');
});

test('Rangliste und Punkte', () => {
  const s = E.newGame(T0, 13);
  const rows = E.ranking(s, T0 + 10 * HOUR);
  assert.strictEqual(rows.length, D.RIVALS.length + 1);
  assert(rows.some(r => r.me));
});

test('Alle Voraussetzungen verweisen auf existierende Gebäude und Technologien', () => {
  for (const table of [D.BLD, D.TECH, D.SHIP, D.DEF]) for (const id in table) {
    const req = table[id].req || {};
    for (const b in (req.bld || {})) assert(D.BLD[b], id + ' → ' + b);
    for (const t in (req.tech || {})) assert(D.TECH[t], id + ' → ' + t);
    for (const r in (table[id].rf || {})) assert(r === '_def' || D.SHIP[r] || D.DEF[r], id + ' rf ' + r);
  }
  for (const m of D.MISSIONS) { const c = m.c; if (c[0] === 'bld') assert(D.BLD[c[1]]); if (c[0] === 'tech') assert(D.TECH[c[1]]); if (c[0] === 'ship') assert(D.SHIP[c[1]]); if (c[0] === 'def') assert(D.DEF[c[1]]); }
  for (const t of [D.NPC_SHIPS, D.NPC_DEF]) for (const row of t) { let w = 0; for (const id in row[1]) { assert(D.SHIP[id] || D.DEF[id]); w += row[1][id]; } assert(Math.abs(w - 1) < 1e-9); }
});

test('Kampfrunden werden aufgezeichnet, Flottenzeiten stimmen', () => {
  const r = E.battle({ ships: { kreuzer: 20, wespe: 100 }, tech: {} }, { ships: { kreuzer: 18 }, def: { railgun: 30, flak: 50 }, tech: {} });
  assert.strictEqual(r.steps.length, r.rounds);
  assert.deepStrictEqual(r.steps[r.steps.length - 1].a, r.att.after);
  assert.deepStrictEqual(r.steps[r.steps.length - 1].s, r.def.ships.after);
  assert.deepStrictEqual(r.steps[r.steps.length - 1].d, r.def.def.after);
  for (let i = 1; i < r.steps.length; i++) for (const id in r.steps[i].a) assert(r.steps[i].a[id] <= r.steps[i - 1].a[id]);
  const s = E.newGame(T0, 21), p = rich(s, 1e6);
  s.tech.antrieb = 3; s.tech.computer = 3; s.tech.astro = 1; p.ships = { wespe: 10, kurier: 5 };
  const f = E.sendFleet(s, p, { to: [20, 9], m: 'expedition', ships: { wespe: 10, kurier: 5 } }).fleet;
  let eta = E.fleetEta(f);
  assert.strictEqual(eta.arrive, f.t1); assert.strictEqual(eta.home, f.t1 + K.expeditionHold + f.dur);
  assert.strictEqual(E.fleetFrac(f, f.t0), 0); assert(Math.abs(E.fleetFrac(f, f.t0 + f.dur / 2) - 0.5) < 1e-6);
  E.advance(s, f.t1 + 1000);
  assert.strictEqual(f.st, 'halt'); assert.strictEqual(E.fleetFrac(f, s.t), 1); assert.strictEqual(E.fleetEta(f).leave, f.t2);
  E.advance(s, f.t2 + 1000);
  if (s.fleets.length) { const g = s.fleets[0]; assert(g.rd > 0); assert(E.fleetFrac(g, s.t) > 0.9); assert.strictEqual(E.fleetEta(g).home, g.t3); assert.strictEqual(E.fleetFrac(g, g.t3), 0); }
  // Rückruf auf halber Strecke: Rückweg dauert so lange wie der bisherige Hinweg
  p.ships = { wespe: 5 }; const t1 = s.t;
  const g2 = E.sendFleet(s, p, { to: [30, 9], m: 'expedition', ships: { wespe: 5 } });
  if (g2.ok) { E.advance(s, t1 + g2.fleet.dur / 2); E.recall(s, g2.fleet.id); assert(Math.abs(E.fleetFrac(g2.fleet, s.t) - 0.5) < 0.01); }
  // Überfälle haben einen Startpunkt und stehen in der Meldung
  s.settings.raids = 'normal'; s.timers.protect = false; s.timers.raid = s.t + 1000;
  E.advance(s, s.t + 2000);
  const raid = s.fleets.find(x => x.own === 'n');
  assert(raid && raid.from && raid.from[0] !== p.sys, 'Überfall mit Herkunft');
  assert(s._log.some(l => l.id && l.type === 'alarm'), 'Meldung verweist auf die Nachricht');
});

test('Neue Technologien wirken: Lager, Treibstoff, Trümmer, Erstschlag, Reparatur, Radar, Höchststufe', () => {
  const s = E.newGame(T0, 31), p = rich(s, 1e7);
  p.bld.erzlager = 4; const cap0 = E.rates(s, p, s.t).cap.erz;
  s.tech.logistik = 5; assert(Math.abs(E.rates(s, p, s.t).cap.erz / cap0 - 1.4) < 0.01, 'Lagerlogistik +40 %');
  assert.strictEqual(E.bldEffect(s, p, 'erzlager', 4).cap, E.rates(s, p, s.t).cap.erz);
  const f0 = E.fleetStats(s, { kreuzer: 10 }).fuel; s.tech.treibstoff = 5;
  assert(Math.abs(E.fleetStats(s, { kreuzer: 10 }).fuel / f0 - 0.8) < 1e-9, 'Treibstoff -20 %');
  s.tech.treibstoff = 40; assert(Math.abs(E.fleetStats(s, { kreuzer: 10 }).fuel / f0 - 0.4) < 1e-9, 'Untergrenze 40 %');
  // Höchststufe
  s.tech.radar = 10; p.bld.labor = 10; s.tech.spio = 5; s.tech.computer = 5;
  assert.strictEqual(E.researchInfo(s, p, 'radar').err, 'Höchststufe erreicht');
  assert(!E.research(s, p, 'radar').ok);
  // Erstschlag: mit Zielerfassung fällt in Runde 1 mehr
  const fight = ziel => { E.rand = seeded(7); return E.battle({ ships: { kreuzer: 30 }, tech: { ziel: ziel } }, { ships: { kreuzer: 30 }, def: {}, tech: {} }); };
  const a = fight(0), b = fight(10);
  assert(b.steps[0].s.kreuzer < a.steps[0].s.kreuzer, 'Runde 1 trifft härter');
  const c = (() => { E.rand = seeded(7); return E.battle({ ships: { kreuzer: 30 }, tech: {} }, { ships: { kreuzer: 30 }, def: {}, tech: { ziel: 10 } }); })();
  assert(c.steps[0].a.kreuzer < a.steps[0].a.kreuzer, 'gilt auch für den Verteidiger');
  // Radar verlängert die Vorwarnzeit, Reparatur bringt Schiffe und Abwehr zurück, Verwertung mehr Trümmer
  const run = tech => {
    E.rand = seeded(11);
    const g = E.newGame(T0, 32), q = rich(g, 1e6); Object.assign(g.tech, tech, { waffen: 6, schild: 6, panzer: 6 });
    q.ships = { kreuzer: 60 }; q.def = { railgun: 40 };
    g.settings.raids = 'normal'; g.timers.protect = false; g.timers.raid = g.t + 1000; q.bld.erzmine = 20; q.bld.silmine = 20; q.bld.solar = 30;
    E.advance(g, g.t + 2000);
    const raid = g.fleets.find(x => x.own === 'n'); assert(raid, 'Überfall unterwegs');
    raid.ships = { kreuzer: 45 }; raid.tech = 6;
    const delay = raid.t1 - raid.t0;
    E.advance(g, raid.t1 + 1000);
    const m = g.msgs.find(x => x.data && x.data.defend);
    return { delay: delay, ships: q.ships.kreuzer || 0, def: q.def.railgun || 0, after: m.data.r.def.ships.after.kreuzer || 0, fixed: m.data.fixed, deb: m.data.debris.erz, win: m.data.r.winner };
  };
  const base = run({}), up = run({ radar: 5, reparatur: 8, recycling: 10 });
  assert.strictEqual(up.delay - base.delay, 10 * 60e3, 'Radar: +10 Minuten');
  assert.strictEqual(base.win, 'def'); assert.strictEqual(base.ships, base.after); assert(!base.fixed);
  assert(up.fixed && up.fixed.kreuzer > 0 && up.ships === up.after + up.fixed.kreuzer, 'Feldreparatur bringt Schiffe zurück');
  assert(up.def >= base.def, 'mehr Abwehr wieder aufgebaut');
  assert(Math.abs(up.deb / base.deb - 0.5 / 0.3) < 0.02, 'Trümmerverwertung: 50 statt 30 %');
  // jeder Eintrag im Forschungsbaum hat einen Platz, Verbindungen laufen nach rechts
  for (const id of D.TECH_ORDER) { assert(D.TREE.at[id], 'Platz im Baum: ' + id); for (const r in (D.TECH[id].req.tech || {})) assert(D.TREE.at[r][0] < D.TREE.at[id][0], id + ' steht rechts von ' + r); }
  const seen = {}; for (const id in D.TREE.at) { const k = D.TREE.at[id].join(); assert(!seen[k], 'Platz doppelt: ' + id); seen[k] = 1; }
});

test('Offiziere: anheuern kostet Relikte, Wirkung je Rang, höchster Rang ist Schluss', () => {
  const s = E.newGame(T0, 41), p = rich(s, 1e7);
  p.bld = Object.assign(p.bld, { erzmine: 10, solar: 20, labor: 5, werft: 5 });
  const r0 = E.rates(s, p, s.t).gross.erz, t0 = E.researchInfo(s, p, 'energie').time, u0 = E.unitTime(D.SHIP.wespe, p, s), v0 = E.fleetStats(s, { wespe: 1 }).speed;
  s.relikte = 3; assert(!E.hireOfficer(s, 'foerder').ok, 'zu wenig Relikte');
  s.relikte = 100;
  for (const id of D.OFFICER_ORDER) { assert(E.hireOfficer(s, id).ok); assert(E.hireOfficer(s, id).ok); }
  assert.strictEqual(s.relikte, 100 - 5 * (D.OFFICER_COST[0] + D.OFFICER_COST[1]));
  assert(Math.abs(E.rates(s, p, s.t).gross.erz / r0 - 1.1) < 1e-9, 'Förderung +10 %');
  assert(Math.abs(t0 / E.researchInfo(s, p, 'energie').time - 1.2) < 1e-6, 'Forschung 20 % schneller');
  assert(Math.abs(u0 / E.unitTime(D.SHIP.wespe, p, s) - 1.2) < 1e-6, 'Werft 20 % schneller');
  assert(Math.abs(E.fleetStats(s, { wespe: 1 }).speed / v0 - 1.16) < 1e-9, 'Flotten +16 %');
  assert(E.hireOfficer(s, 'wache').ok); assert(!E.hireOfficer(s, 'wache').ok, 'höchster Rang');
  assert.strictEqual(E.officerInfo(s, 'wache').cost, null);
  const back = E.deserialize(E.serialize(s)); assert.strictEqual(back.officers.wache, 3);
  const old = JSON.parse(E.serialize(s)); delete old.officers; assert.deepStrictEqual(E.deserialize(JSON.stringify(old)).officers, {});
});

test('Bossflotte: erscheint, zieht, wartet auf Angreifer, behält Schäden, bringt Relikte', () => {
  const s = E.newGame(T0, 77), p = rich(s, 1e9);
  E.advance(s, T0 + 3 * HOUR);
  assert(!s.boss && !s.timers.boss, 'ohne Kampferfahrung keine Bossflotte');
  s.stats.won = 3; E.advance(s, s.t + 1000);
  s.tech.antrieb = 8; s.tech.computer = 6; s.tech.spio = 8; s.tech.waffen = 6; s.tech.schild = 6; s.tech.panzer = 6;
  assert(s.timers.boss > s.t && s.timers.boss <= s.t + 60 * MIN, 'erste Bossflotte ist angesetzt');
  E.advance(s, s.timers.boss + 1000);
  const b = s.boss; assert(b, 'Bossflotte ist da');
  assert(b.sys >= 1 && b.sys <= K.systems - 1 && D.BOSS.names.indexOf(b.n) >= 0);
  assert(s.msgs.some(m => m.data && m.data.kind === 'boss' && m.data.sys === b.sys), 'Meldung mit System');
  let t = E.target(s, b.sys, K.bossPos, s.t);
  assert(t.boss && t.kind === 'npc' && t.npc === b);
  assert.deepStrictEqual(E.missionsFor(s, p, t), ['angriff', 'spionage']);
  assert(E.systemView(s, b.sys, s.t).some(x => x.boss), 'steht in der Systemliste');
  assert.strictEqual(E.target(s, b.sys === 1 ? 2 : b.sys - 1, K.bossPos, s.t).kind, 'leer');
  // zieht ein System weiter, solange niemand im Anflug ist
  const sys0 = b.sys; E.advance(s, b.moveAt + 1000);
  assert.strictEqual(Math.abs(s.boss.sys - sys0), 1, 'ein System weiter');
  // Ausspähen
  p.ships = { sonde: 6, wespe: 40, kreuzer: 4000, frachter: 400 };
  assert(E.sendFleet(s, p, { to: [b.sys, K.bossPos], m: 'spionage', ships: { sonde: 6 } }).ok);
  E.advance(s, s.fleets[0].t1 + 1000);
  assert(b.spy && b.spy.ships && b.spy.boss, 'Spähbericht liegt vor');
  assert(E.forecast(s, { kreuzer: 4000 }, b.spy).win === 1, 'Prognose rechnet mit dem Bericht');
  E.advance(s, s.t + 20 * MIN);
  // schwacher Angriff: Schaden bleibt, die Flotte wartet auf den Angreifer
  const v0 = E.bossLeft(b); assert.strictEqual(v0, 1);
  const weak = E.sendFleet(s, p, { to: [b.sys, K.bossPos], m: 'angriff', ships: { wespe: 40 } });
  assert(weak.ok && weak.fleet.boss === b.id);
  b.moveAt = weak.fleet.t1 - 5000; const sys1 = b.sys;
  E.advance(s, weak.fleet.t1 + 1000);
  assert.strictEqual(s.boss.sys, sys1, 'wartet auf die Angreifer');
  let m = s.msgs.find(x => x.data && x.data.boss === b.id && x.data.kind === 'battle');
  assert(m && /Niederlage|Unentschieden/.test(m.title), m && m.title);
  const v1 = E.bossLeft(b); assert(v1 < 1, 'Schaden: ' + v1);
  E.advance(s, s.t + 30 * MIN); assert.strictEqual(E.bossLeft(s.boss), v1, 'wächst nicht nach');
  assert(!s.boss.spy, 'alter Bericht verworfen');
  // starker Angriff: zerschlagen, Relikte, Beute, nächste Flotte ist angesetzt
  const rel = s.relikte, need = E.bossRelics(b);
  const big = E.sendFleet(s, p, { to: [s.boss.sys, K.bossPos], m: 'angriff', ships: { kreuzer: 4000, frachter: 400 } });
  assert(big.ok); const at = s.boss.sys;
  E.advance(s, big.fleet.t1 + 1000);
  assert(!s.boss, 'zerschlagen'); assert.strictEqual(s.relikte, rel + need); assert.strictEqual(s.stats.bossKills, 1);
  m = s.msgs.find(x => x.data && x.data.boss === b.id && x.data.loot);
  assert(m && /^Sieg/.test(m.title) && m.data.loot.erz > 0 && m.data.exp);
  assert(s.debris[m.data.dco[0] + ':' + m.data.dco[1]], 'Trümmerfeld an einem Planetenplatz');
  assert(m.data.dco[0] === at && m.data.dco[1] >= 1 && m.data.dco[1] <= K.positions);
  assert(s.timers.boss >= s.t + D.BOSS.gapH[0] * HOUR - 1000, 'Pause bis zur nächsten');
  assert(!E.planFleet(s, p, { to: [at, K.bossPos], m: 'angriff', ships: { wespe: 1 } }, s.t).ok, 'kein Ziel mehr');
  // unbehelligt verschwindet sie nach ihrer Zeit
  E.advance(s, s.timers.boss + 1000); const c = s.boss; assert(c && c.id !== b.id);
  E.advance(s, c.until + 1000); assert(!s.boss || s.boss.id !== c.id, 'ist weitergezogen');
  // lange Abwesenheit: keine Flut alter Meldungen
  const before = s.msgs.filter(x => x.data && x.data.kind === 'boss').length;
  E.advance(s, s.t + 72 * HOUR);
  assert(s.msgs.filter(x => x.data && x.data.kind === 'boss').length <= before + 1, 'höchstens eine neue Sichtung');
  // speichern und laden, Uhr zurückstellen
  const back = E.deserialize(E.serialize(s));
  assert.deepStrictEqual(back.boss, s.boss);
  if (s.boss) { const u = s.boss.until; E.advance(s, s.t - HOUR); assert.strictEqual(s.boss.until, u - HOUR); }
});

test('Flaggschiff: Indienststellung, Ausbau, Führung, Verlust und Bergung', () => {
  const s = E.newGame(T0, 78), p = rich(s, 1e9);
  let i = E.flagInfo(s, p);
  assert.strictEqual(i.state, 'none'); assert(i.locked && !E.flagBuild(s, p).ok, 'braucht Werft und Forschung');
  p.bld.werft = 5; s.tech.antrieb = 6; s.tech.waffen = 3; s.tech.computer = 4;
  assert(!E.produce(s, p, 's', 'flagg', 1).ok, 'nicht über die Werftschleife');
  const erz = p.res.erz; assert(E.flagBuild(s, p).ok); assert(!E.flagBuild(s, p).ok, 'nur eines');
  assert.strictEqual(p.res.erz, erz - D.SHIP.flagg.cost[0]);
  assert.strictEqual(s.flag.st, 'bau'); assert(!p.ships.flagg);
  assert(!E.flagUpgrade(s, p).ok, 'im Bau nicht aufrüstbar');
  E.advance(s, s.flag.until + 1000);
  assert.strictEqual(s.flag.st, 'ok'); assert.strictEqual(p.ships.flagg, 1); assert.strictEqual(E.flagWhere(s).planet, p);
  // Ausbau
  const c2 = E.flagCost(2); assert.deepStrictEqual(E.flagInfo(s, p).cost, c2);
  const e2 = p.res.erz; assert(E.flagUpgrade(s, p).ok); assert.strictEqual(s.flag.lvl, 2); assert.strictEqual(p.res.erz, e2 - c2[0]);
  assert(Math.abs(E.flagStats(s, 2).a / E.flagStats(s, 1).a - D.FLAG.stat) < 1e-9);
  delete p.ships.flagg; assert.strictEqual(E.flagInfo(s, p).err, 'Liegt nicht auf ' + p.name); assert(!E.flagUpgrade(s, p).ok, 'nur im Dock'); p.ships.flagg = 1;
  while (s.flag.lvl < D.FLAG.max) assert(E.flagUpgrade(s, p).ok);
  assert(!E.flagUpgrade(s, p).ok, 'Höchststufe'); assert.strictEqual(E.flagInfo(s, p).cost, null);
  assert(E.spent(s).mil > E.sum3(D.SHIP.flagg.cost) * 50, 'Ausbau zählt für die Punkte');
  assert(E.flagRename(s, '  Hammerschlag  ').ok); assert.strictEqual(s.flag.name, 'Hammerschlag'); assert(!E.flagRename(s, ' ').ok);
  // Kampfwerte wachsen mit der Stufe, Führung stärkt die Begleiter
  const foe = { ships: { kreuzer: 10 }, def: {}, tech: {} };
  E.rand = seeded(5); const r1 = E.battle({ ships: { flagg: 1 }, tech: {}, flag: 1 }, foe);
  E.rand = seeded(5); const r10 = E.battle({ ships: { flagg: 1 }, tech: {}, flag: 10 }, foe);
  assert.strictEqual(r1.winner, 'def'); assert.strictEqual(r10.att.after.flagg, 1, 'Stufe 10 übersteht, was Stufe 1 zerreißt');
  const wall = { ships: {}, def: { ionen: 4000 }, tech: {} };
  E.rand = seeded(9); const a0 = E.battle({ ships: { kreuzer: 100, flagg: 1 }, tech: {}, flag: 0 }, wall).steps[0].d.ionen;
  E.rand = seeded(9); const a1 = E.battle({ ships: { kreuzer: 100, flagg: 1 }, tech: {}, flag: 10 }, wall).steps[0].d.ionen;
  assert(a1 < a0, 'mit Führung fällt in Runde 1 mehr: ' + a1 + ' statt ' + a0);
  // fliegt mit, fällt, wird geborgen
  E.rand = seeded(12345);
  const k = Object.keys(s.npc).find(x => s.npc[x].k === 'reich' && s.npc[x].cap), to = k.split(':').map(Number);
  const f = E.sendFleet(s, p, { to: to, m: 'angriff', ships: { flagg: 1 } });
  assert(f.ok); assert(E.flagWhere(s).fleet === f.fleet);
  E.advance(s, f.fleet.t1 + 1000);
  if (E.countShips(s, 'flagg') === 0) {
    assert.strictEqual(s.flag.st, 'repair'); assert.strictEqual(s.flag.lvl, D.FLAG.max);
    assert(s.msgs.some(m => /Flaggschiff gefallen/.test(m.title)));
    const mins = D.FLAG.repairMin[0] + D.FLAG.repairMin[1] * D.FLAG.max;
    assert(Math.abs(s.flag.until - f.fleet.t1 - mins * MIN) < 2000, 'Bergung beginnt mit dem Verlust');
    s.relikte = 0; assert(!E.flagSpeed(s).ok, 'ohne Relikte keine Sofortbergung');
    s.relikte = 50; const c = E.speedCost(s.flag.until - s.t); assert(E.flagSpeed(s).ok); assert.strictEqual(s.relikte, 50 - c);
  } else E.advance(s, s.t + HOUR);
  assert.strictEqual(s.flag.st, 'ok'); assert.strictEqual(E.countShips(s, 'flagg'), 1); assert.strictEqual(s.planets[0].ships.flagg, 1);
  // Gegner fliegen keine Flaggschiffe, alte Spielstände laufen weiter
  for (const row of D.NPC_SHIPS) assert(!row[1].flagg);
  const old = JSON.parse(E.serialize(s)); delete old.flag; delete old.boss; delete old.timers.boss;
  const o = E.deserialize(JSON.stringify(old)); E.advance(o, o.t + 1000); assert(!o.flag); assert.strictEqual(E.flagLvl(o), 0);
  const back = E.deserialize(E.serialize(s)); assert.deepStrictEqual(back.flag, s.flag);
});

/* ---------- Version 1.4 ---------- */
const nestNear = (s, max) => Object.keys(s.npc).filter(k => s.npc[k].k === 'pirat' && s.npc[k].l <= (max || 3)).sort((a, b) => Math.abs(+a.split(':')[0] - K.homeSys) - Math.abs(+b.split(':')[0] - K.homeSys))[0];
const strong = s => { s.tech.antrieb = 8; s.tech.computer = 8; s.tech.waffen = 8; s.tech.schild = 8; s.tech.panzer = 8; };
const fly = (s, f) => { assert(f.ok, f.err); E.advance(s, f.fleet.t1 + 1000); return f.fleet; };

test('Diplomatie: Ansehen, Geschenk, Verträge, Waffenruhe, Aufträge, Strafexpedition', () => {
  const s = E.newGame(T0, 91), p = rich(s, 1e9); strong(s);
  Object.assign(p.bld, { erzmine: 10, silmine: 10, solar: 16, labor: 3 });
  let i = E.dipInfo(s, p, 'zinnober');
  assert.strictEqual(i.rep, 0); assert.strictEqual(i.stage, 'Neutral'); assert(i.pactErr && i.truceErr);
  const e0 = p.res.erz; assert(E.dipGift(s, p, 'zinnober').ok);
  assert.strictEqual(s.dip.zinnober.rep, D.DIP.giftRep); assert.strictEqual(p.res.erz, e0 - i.gift.cost[0]);
  assert(!E.dipGift(s, p, 'zinnober').ok, 'Geschenk nur alle zwei Stunden');
  assert(!E.dipPact(s, 'zinnober').ok, 'Vertrag erst ab Wohlgesonnen');
  E.dipAdd(s, 'zinnober', 20); s.relikte = 10;
  const fee0 = E.marketFee(s); assert(E.dipPact(s, 'zinnober').ok); assert.strictEqual(s.relikte, 10 - D.DIP.pactCost);
  assert(Math.abs(E.marketFee(s) / fee0 - 0.5) < 1e-9, 'Börsengebühr halbiert');
  E.dipAdd(s, 'zinnober', 40); assert.strictEqual(E.dipInfo(s, p, 'zinnober').stage, 'Verbündet'); assert(Math.abs(E.marketFee(s) / fee0 - 0.25) < 1e-9);
  const t0 = E.researchInfo(s, p, 'energie').time; E.dipAdd(s, 'oom', 25); assert(E.dipPact(s, 'oom').ok);
  assert(Math.abs(t0 / E.researchInfo(s, p, 'energie').time - 1.1) < 1e-6, 'Forschung 10 % schneller');
  E.dipAdd(s, 'varkane', 25); assert(E.dipPact(s, 'varkane').ok); assert.strictEqual(E.ownSide(s, {}).atk, 1.05);
  // Angriff auf eine Welt der Liga kostet Ansehen, unter „Wohlgesonnen“ ist der Vertrag weg
  p.ships = { kreuzer: 6000, frachter: 100 };
  const k = Object.keys(s.npc).find(x => s.npc[x].f === 'zinnober' && !s.npc[x].cap), to = k.split(':').map(Number), rep0 = s.dip.zinnober.rep;
  fly(s, E.sendFleet(s, p, { to: to, m: 'angriff', ships: { kreuzer: 3000 } }));
  assert.strictEqual(s.dip.zinnober.rep, rep0 + D.DIP.attack); assert.strictEqual(E.pactLvl(s, 'zinnober'), 1, 'nur noch wohlgesonnen');
  E.dipAdd(s, 'zinnober', -40); assert(!s.dip.zinnober.pact); assert(s.msgs.some(m => /Handelsvertrag gekündigt/.test(m.title)));
  assert.strictEqual(E.marketFee(s), fee0);
  // feindselig: Strafexpedition, dann Waffenruhe, dann Wortbruch
  E.advance(s, s.t + HOUR); s.fleets = []; s.settings.raids = 'normal'; s.timers.protect = false; s.timers.raid = 0; s.stats.won = 5; s.hostility = {};
  E.dipAdd(s, 'varkane', -200); assert.strictEqual(E.dipInfo(s, p, 'varkane').stage, 'Feindselig'); assert(!s.dip.varkane.pact);
  assert(E.dipInfo(s, p, 'varkane').gift.err, 'keine Geschenke an Feinde');
  E.advance(s, s.t + 1000); assert(s.timers.dipRaid > s.t, 'Strafexpedition angesetzt');
  E.advance(s, s.timers.dipRaid + 1000); assert(s.fleets.some(f => f.own === 'n' && f.src === 'varkane'), 'Flotte von Haus Varkane im Anflug');
  s.fleets = s.fleets.filter(f => f.own !== 'n');
  assert(E.dipTruce(s, p, 'varkane').ok); assert.strictEqual(s.dip.varkane.rep, D.DIP.hostileAt + 5); assert(E.dipInfo(s, p, 'varkane').truce > s.t);
  s.timers.dipRaid = 0; E.advance(s, s.t + 1000); assert(!s.timers.dipRaid, 'während der Waffenruhe keine Strafexpedition');
  const kv = Object.keys(s.npc).find(x => s.npc[x].f === 'varkane' && !s.npc[x].cap), rv = s.dip.varkane.rep;
  s.settings.raids = 'aus'; p.ships = { kreuzer: 6000 };
  fly(s, E.sendFleet(s, p, { to: kv.split(':').map(Number), m: 'angriff', ships: { kreuzer: 6000 } }));
  assert.strictEqual(s.dip.varkane.rep, rv + D.DIP.attack + D.DIP.breach, 'Wortbruch kostet extra'); assert.strictEqual(s.dip.varkane.truce, 0);
  // Aufträge
  E.advance(s, s.t + HOUR); s.fleets = [];
  assert(D.DIP.order.every(f => s.dip[f].job || s.dip[f].jobAt), 'Aufträge kommen von selbst');
  s.dip.oom.job = { type: 'lief', res: 'sil', amt: 5000, until: s.t + HOUR, r: { relikte: 1 } };
  const ro = s.dip.oom.rep, rel = s.relikte, si = p.res.sil;
  assert(E.dipDeliver(s, p, 'oom').ok); assert.strictEqual(s.dip.oom.rep, ro + D.DIP.jobRep); assert.strictEqual(s.relikte, rel + 1); assert.strictEqual(p.res.sil, si - 5000);
  assert(!s.dip.oom.job && s.dip.oom.jobAt > s.t); assert.strictEqual(s.stats.dipJobs, 1);
  const nest = nestNear(s, 40); s.dip.oom.job = { type: 'kopf', key: nest, name: s.npc[nest].n, until: s.t + HOUR, r: { relikte: 1, erz: 1000, sil: 500 } };
  p.ships = { kreuzer: 6000 }; fly(s, E.sendFleet(s, p, { to: nest.split(':').map(Number), m: 'angriff', ships: { kreuzer: 6000 } }));
  assert(!s.dip.oom.job, 'Kopfgeld erfüllt'); assert.strictEqual(s.stats.dipJobs, 2);
  s.dip.oom.job = { type: 'lief', res: 'erz', amt: 1, until: s.t + 1000, r: { relikte: 1 } }; E.advance(s, s.t + 5000); assert(!s.dip.oom.job, 'Auftrag verfällt');
});

test('Eroberung: Tributwelt zahlt an die Heimatwelt, Kolonie übernimmt Gebäude und Flotte', () => {
  const s = E.newGame(T0, 92), p = rich(s, 1e9); strong(s); s.tech.astro = 2;
  const k = nestNear(s), to = k.split(':').map(Number);
  p.ships = { kreuzer: 3000, siedler: 3, frachter: 50 };
  assert(E.missionsFor(s, p, E.target(s, to[0], to[1], s.t)).indexOf('eroberung') >= 0);
  assert(!E.planFleet(s, p, { to: to, m: 'eroberung', mode: 'tribut', ships: { kreuzer: 10 } }, s.t).ok, 'ohne Siedlerschiff geht es nicht');
  const cap = Object.keys(s.npc).find(x => s.npc[x].cap).split(':').map(Number);
  assert(E.missionsFor(s, p, E.target(s, cap[0], cap[1], s.t)).indexOf('eroberung') < 0, 'Hauptwelten lassen sich nicht erobern');
  const r0 = E.rates(s, p, s.t).prod.erz;
  let f = E.sendFleet(s, p, { to: to, m: 'eroberung', mode: 'tribut', ships: { kreuzer: 1000, siedler: 1 } }); assert(f.ok && f.fleet.mode === 'tribut');
  E.advance(s, f.fleet.t1 + 1000);
  const n = s.npc[k]; assert(n && n.v === 1 && n.tr[0] > 0, 'Tributwelt');
  assert(Math.abs(E.rates(s, p, s.t).prod.erz - r0 - n.tr[0]) < 1e-6, 'Tribut steckt in der Förderung der Heimatwelt');
  assert.deepStrictEqual(n.tr, E.tributeOf('pirat', n.l));
  assert(E.missionsFor(s, p, E.target(s, to[0], to[1], s.t)).indexOf('angriff') < 0, 'Tributwelten greift man nicht an');
  assert.strictEqual(E.vassals(s).length, 1); assert(s.msgs.some(m => /^Unterworfen/.test(m.title) && m.data.conq === 'tribut'));
  E.advance(s, s.t + HOUR); assert.strictEqual(p.ships.siedler, 2, 'ein Siedlerschiff ist verbraucht'); assert.strictEqual(s.stats.conquered, 1);
  p.bld.erzlager = 12; p.res.erz = 0; E.advance(s, s.t + HOUR); assert(Math.abs(p.res.erz - K.baseProd.erz - n.tr[0]) < 2, 'der Tribut kommt an: ' + p.res.erz); p.res.erz = 1e9;
  // Grenze: zwei Tributwelten und je drei Stufen Leitrechner eine weitere
  assert.strictEqual(E.maxVassals(s), D.CONQ.vassals + Math.floor(8 / D.CONQ.perComputer));
  assert(E.vassalFree(s, k).ok); assert(Math.abs(E.rates(s, p, s.t).prod.erz - r0) < 1e-6); assert.strictEqual(E.vassals(s).length, 0);
  // als Kolonie übernehmen
  f = E.sendFleet(s, p, { to: to, m: 'eroberung', mode: 'kolonie', ships: { kreuzer: 1000, siedler: 1, frachter: 50 } });
  E.advance(s, f.fleet.t1 + 1000);
  const c = E.planetAt(s, to[0], to[1]);
  assert(c && !s.npc[k], 'neue Kolonie statt Piratennest'); assert.strictEqual(s.planets.length, 2);
  assert(c.bld.erzmine >= 1 && c.bld.solar >= 1 && E.fieldsUsed(c) <= c.fields * 0.6 + 3, 'Gebäude stehen: ' + JSON.stringify(c.bld));
  assert(c.ships.kreuzer > 900 && c.ships.frachter === 50 && !c.ships.siedler, 'die Flotte bleibt als Besatzung');
  assert(!s.fleets.some(x => x.id === f.fleet.id)); assert(s.msgs.some(m => /^Erobert/.test(m.title)));
  assert(E.rates(s, c, s.t).prod.erz > K.baseProd.erz, 'die Minen laufen');
  // kein Platz mehr für eine zweite eroberte Kolonie (Astrokartografie 2 = zwei Planeten)
  const k2 = Object.keys(s.npc).find(x => s.npc[x].k === 'pirat' && x !== k), to2 = k2.split(':').map(Number);
  assert(!E.planFleet(s, p, { to: to2, m: 'eroberung', mode: 'kolonie', ships: { kreuzer: 100, siedler: 1 } }, s.t).ok);
  assert(E.planFleet(s, p, { to: to2, m: 'eroberung', mode: 'tribut', ships: { kreuzer: 100, siedler: 1 } }, s.t).ok);
});

test('Invasion: Wellen nach dem Fall der Schwarzen Werft, Schwärme, Überfälle, Sieg', () => {
  const s = E.newGame(T0, 93), p = rich(s, 1e9); strong(s); s.tech.computer = 12;
  E.advance(s, s.t + HOUR); assert(!s.inv, 'vorher keine Invasion');
  s.won = true; E.advance(s, s.t + 1000);
  assert(s.inv && s.inv.st === 'wait' && s.timers.inv > s.t); assert(s.msgs.some(m => m.title === 'Signale aus dem Tiefraum'));
  E.advance(s, s.timers.inv + 1000);
  assert.strictEqual(s.inv.wave, 1); assert.strictEqual(s.inv.nodes.length, D.INV.nodes[0]);
  const node = s.inv.nodes[0], t = E.target(s, node.sys, K.invPos, s.t);
  assert(t.kind === 'npc' && t.boss && t.inv && t.npc === node); assert.deepStrictEqual(E.missionsFor(s, p, t), ['angriff', 'spionage']);
  assert(E.systemView(s, node.sys, s.t).some(x => x.inv)); assert.strictEqual(E.invInfo(s).st, 'run');
  // Schwärme schicken Verbände
  s.settings.raids = 'normal'; s.timers.protect = false; s.timers.raid = 0;
  E.advance(s, Math.min.apply(null, s.inv.nodes.map(n => n.raidAt)) + 1000);
  const raid = s.fleets.find(f => f.own === 'n' && f.src === 'inv'); assert(raid, 'Verband der Stillen im Anflug');
  s.fleets = []; s.settings.raids = 'aus';
  // Welle für Welle zerschlagen
  const rel = s.relikte; let mods = 0;
  for (let w = 1; w <= D.INV.waves; w++) {
    assert.strictEqual(s.inv.nodes.length, D.INV.nodes[w - 1], 'Welle ' + w);
    for (let guard = 0; s.inv.nodes.length; guard++) {
      assert(guard < 12, 'Schwarm fällt nicht');
      const n = s.inv.nodes[0]; p.ships = { titan: 3000, frachter: 500 }; p.res.he3 = 1e12;
      const f = E.sendFleet(s, p, { to: [n.sys, K.invPos], m: 'angriff', ships: { titan: 3000, frachter: 500 } }); assert(f.ok, f.err);
      E.advance(s, f.fleet.t1 + f.fleet.dur + 5000);
    }
    if (w < D.INV.waves) { assert.strictEqual(s.inv.st, 'pause'); E.advance(s, s.timers.inv + 1000); assert.strictEqual(s.inv.wave, w + 1); }
  }
  assert.strictEqual(s.inv.st, 'done'); assert.strictEqual(s.stats.invWaves, D.INV.waves); assert.strictEqual(s.stats.invKills, D.INV.nodes.reduce((a, b) => a + b, 0));
  assert(s.relikte > rel + 20); assert(Math.abs(E.mod(s, 'mine') - D.INV.bonus) < 1e-9, 'Förderbonus nach dem Sieg');
  assert(s.msgs.some(m => m.title === 'Der Sternenarm hält'));
  mods = s.mods.length; assert(mods >= 1 && mods <= D.MOD.max, 'Schwärme lassen Module zurück: ' + mods);
  E.advance(s, s.t + 48 * HOUR); assert.strictEqual(s.inv.st, 'done', 'danach ist Ruhe'); assert(!s.inv.nodes.length);
});

test('Megaprojekte: Etappen, Kosten, Wirkung von Dyson-Schwarm, Werftring, Sprungtor, Tiefraumohr', () => {
  const s = E.newGame(T0, 94), p = rich(s, 1e12);
  assert(/^Benötigt/.test(E.megaInfo(s, p, 'dyson').err)); assert(!E.megaBuild(s, p, 'dyson').ok);
  s.tech.energie = 8; s.tech.hyper = 3; s.tech.spio = 6; s.tech.astro = 4; s.tech.antrieb = 5; s.tech.computer = 4;
  Object.assign(p.bld, { werft: 8, erzmine: 10, solar: 20 });
  const g0 = E.rates(s, p, s.t).gross.erz, u0 = E.unitTime(D.SHIP.wespe, p, s), e0 = p.res.erz, eco0 = E.spent(s).eco;
  const r = E.megaBuild(s, p, 'dyson'); assert(r.ok); assert.strictEqual(r.time, D.MEGA.stepMin * MIN);
  assert.strictEqual(p.res.erz, e0 - D.MEGA.dyson.cost[0]); assert(!E.megaBuild(s, p, 'dyson').ok, 'eine Etappe nach der anderen');
  E.advance(s, s.mega.dyson.end + 1000); assert.strictEqual(s.mega.dyson.lvl, 1); assert.strictEqual(s.mega.dyson.end, 0);
  assert(Math.abs(E.rates(s, p, s.t).gross.erz / g0 - 1.06) < 1e-9, '+6 % Förderung');
  assert.deepStrictEqual(E.megaInfo(s, p, 'dyson').cost, D.MEGA.dyson.cost.map(c => c * 2)); assert.strictEqual(E.megaInfo(s, p, 'dyson').time, 2 * D.MEGA.stepMin * MIN);
  assert.strictEqual(E.spent(s).eco - eco0, E.sum3(D.MEGA.dyson.cost), 'zählt für die Punkte');
  const upTo = (id, lvl) => { while (s.mega[id].lvl < lvl) { assert(E.megaBuild(s, p, id).ok); s.relikte = 999; assert(E.megaSpeed(s, id).ok); } };
  upTo('ring', 2); assert(Math.abs(u0 / E.unitTime(D.SHIP.wespe, p, s) - 1.24) < 1e-6, 'Werft 24 % schneller');
  // Sprungtor: nur Flüge zwischen eigenen Welten
  const q = E._.makePlanet(s, 'Zwei', 30, 3, s.t); s.planets.push(q); p.ships = { kurier: 10 };
  const d0 = E.planFleet(s, p, { to: [30, 3], m: 'transport', ships: { kurier: 10 } }, s.t).dur, a0 = E.planFleet(s, p, { to: [30, 9], m: 'expedition', ships: { kurier: 10 } }, s.t).dur;
  upTo('tor', 1); assert.strictEqual(E.planFleet(s, p, { to: [30, 3], m: 'transport', ships: { kurier: 10 } }, s.t).dur, Math.round(d0 * 0.82));
  assert.strictEqual(E.planFleet(s, p, { to: [30, 9], m: 'expedition', ships: { kurier: 10 } }, s.t).dur, a0, 'andere Flüge bleiben gleich');
  upTo('tor', 5); assert.strictEqual(E.planFleet(s, p, { to: [30, 3], m: 'transport', ships: { kurier: 10 } }, s.t).dur, 10000);
  assert.strictEqual(E.megaInfo(s, p, 'tor').cost, null); assert(!E.megaBuild(s, p, 'tor').ok, 'fertig gebaut');
  assert(s.msgs.some(m => m.title === 'Sprungtor vollendet'));
  const f = fly(s, E.sendFleet(s, p, { to: [30, 3], m: 'transport', ships: { kurier: 10 }, cargo: { erz: 500 } })); assert(Math.abs(q.res.erz - 500) < 10); assert.strictEqual(f.dur, 10000);
  // Tiefraumohr
  const x0 = E.expSlots(s); upTo('ohr', 3); assert.strictEqual(E.expSlots(s), x0 + 1); assert(Math.abs(E.mod(s, 'exp') - 1.3) < 1e-9);
  assert.strictEqual(s.stats.megaStages, 1 + 2 + 5 + 3);
  /* drei Etappen warnen sechs Minuten früher: Der Angriff trifft wirklich so viel später ein, und die Meldung nennt dieselbe Frist */
  s.tech.radar = 0; s.fleets = []; const tR = s.t; E._w.spawnRaid(s, tR, { budget: 20000, target: p, delay: 10 * MIN });
  const raid = s.fleets.find(x => x.own === 'n'); assert.strictEqual(raid.t1 - tR, 16 * MIN, 'zehn Minuten Grundfrist plus sechs vom Tiefraumohr');
  assert(/trifft in etwa 16 Minuten ein/.test(s.msgs[0].body), s.msgs[0].body);
});

test('Daueraufträge: Flotten fliegen von selbst weiter, warten, enden bei Verlust oder wenn sie sich nicht tragen', () => {
  const s = E.newGame(T0, 95), p = rich(s, 1e9); strong(s);
  const k = nestNear(s), to = k.split(':').map(Number);
  E._w.touchNpc(s, s.npc[k], s.t);
  const refill = () => { s.npc[k].r = [4e6, 4e6, 4e6]; };          // ein Ziel, das sich lohnt
  p.ships = { kreuzer: 400, frachter: 40, berger: 5, kurier: 30 };
  assert(!E.orderCreate(s, p, { to: [20, 9], m: 'expedition', ships: { kreuzer: 10 } }).ok, 'Expeditionen wiederholen sich nicht');
  let r = E.orderCreate(s, p, { to: to, m: 'angriff', ships: { kreuzer: 200, frachter: 20 }, pause: 0 });
  assert(r.ok && r.fleet.order === r.order.id); let o = s.orders[0];
  assert.strictEqual(p.ships.kreuzer, 200); assert(o.fuel > 0 && o.vRun > 0 && o.v0 === o.vRun, 'Treibstoff und Wert des Flugs sind vermerkt');
  for (let i = 0; i < 30; i++) { refill(); E.advance(s, s.t + MIN); }
  assert(o.runs >= 3, 'fliegt von selbst weiter: ' + o.runs); assert(s.stats.won >= 3); assert.strictEqual(o.dry, 0);
  assert(o.fid ? s.fleets.some(f => f.id === o.fid && f.order === o.id) : o.next > 0);
  assert(!s.msgs.some(m => /Dauerauftrag beendet/.test(m.title)));
  assert(E.orderCancel(s, o.id).ok); E.advance(s, s.t + 30 * MIN);
  assert.strictEqual(s.fleets.length, 0, 'nach dem Beenden kehrt die Flotte heim und bleibt'); assert.strictEqual(p.ships.kreuzer, 400);
  // ein leergeräumtes Ziel: drei magere Flüge, dann ist Schluss, und der Tank bleibt voll
  s.npc[k].r = [0, 0, 0]; const he0 = p.res.he3;
  r = E.orderCreate(s, p, { to: to, m: 'angriff', ships: { kreuzer: 200, frachter: 20 }, pause: 0 }); o = r.order;
  E.advance(s, s.t + 6 * HOUR);
  assert.strictEqual(s.orders.length, 0, 'endet von selbst'); assert.strictEqual(o.runs, D.ORDER.dry); assert.strictEqual(p.ships.kreuzer, 400);
  assert(s.msgs.some(m => /Dauerauftrag beendet/.test(m.title) && /weniger eingebracht/.test(m.body)));
  assert(he0 - p.res.he3 <= o.fuel * D.ORDER.dry + 1, 'mehr als drei Flüge Treibstoff sind nicht weg');
  s.msgs.length = 0;
  // ein zurückgerufener Flug zählt nicht als mager
  refill();
  r = E.orderCreate(s, p, { to: to, m: 'angriff', ships: { kreuzer: 200, frachter: 20 }, pause: 30 }); o = r.order;
  E.advance(s, s.t + 5000); assert(E.recall(s, r.fleet.id).ok); E.advance(s, s.t + 10 * MIN);
  assert.strictEqual(o.runs, 1); assert.strictEqual(o.dry, 0); assert(s.orders.indexOf(o) >= 0);
  // mit Pause
  E.advance(s, o.next + 1000); assert.strictEqual(s.fleets.length, 1); const f1 = s.fleets[0];
  E.advance(s, f1.t1 + f1.dur + 2000);
  assert.strictEqual(s.fleets.length, 0); assert(Math.abs(o.next - (f1.t1 + f1.dur + 30 * MIN)) < 2000, 'nächster Start nach der Pause'); assert.strictEqual(o.runs, 2);
  // Verluste: kostet der Auftrag Schiffe im Wert der halben Flotte, endet er
  o.lost = o.v0 * 0.45; o.fid = 777;
  const back = { id: 777, own: 'p', m: 'angriff', order: o.id, pid: p.id, ships: { kreuzer: 180, frachter: 20 }, cargo: { erz: 5e5, sil: 0, he3: 0 } };
  E.hooks.fleetHome(s, back, s.t, p);
  assert.strictEqual(s.orders.indexOf(o), -1, 'zu teuer: beendet'); assert(s.msgs.some(m => /Wert der halben Flotte/.test(m.body)));
  E.advance(s, s.t + HOUR); s.msgs.length = 0;
  // Transportroute zwischen zwei Welten
  const q = E._.makePlanet(s, 'Zwei', K.homeSys, 7, s.t); s.planets.push(q);
  r = E.orderCreate(s, p, { to: [K.homeSys, 7], m: 'transport', ships: { kurier: 30 }, cargo: { erz: 20000, sil: 5000 }, pause: 0 }); assert(r.ok, r.err);
  E.advance(s, s.t + 20 * MIN);
  assert(r.order.runs >= 2); assert(q.res.erz >= 2 * 20000 && q.res.erz % 20000 < K.baseProd.erz, 'jede Fahrt bringt dieselbe Fracht: ' + q.res.erz);
  // liegt weniger als die halbe Fracht im Lager, wartet der Transport, statt fast leer zu fliegen
  E.advance(s, s.t + 5 * MIN); const got = q.res.erz, runsT = r.order.runs + (r.order.fid ? 1 : 0);
  p.res.erz = 3000; p.res.sil = 100;
  E.advance(s, s.t + 30 * MIN);
  assert(r.order.runs <= runsT && !r.order.fid && r.order.next > s.t, 'wartet auf Fracht'); assert(q.res.erz - got <= 20000 + K.baseProd.erz);
  p.res.erz = 1e9; p.res.sil = 1e9; E.advance(s, s.t + 15 * MIN); assert(r.order.runs > runsT, 'fährt wieder, sobald Fracht da ist');
  E.orderCancel(s, r.order.id); E.advance(s, s.t + HOUR);
  // Bergung wartet auf das nächste Trümmerfeld
  s.debris[K.homeSys + ':2'] = { erz: 30000, sil: 10000 };
  r = E.orderCreate(s, p, { to: [K.homeSys, 2], m: 'bergung', ships: { berger: 5 }, pause: 0 }); assert(r.ok, r.err);
  E.advance(s, s.t + 20 * MIN);
  assert(!s.debris[K.homeSys + ':2'], 'Trümmerfeld abgeräumt'); assert(s.orders.indexOf(r.order) >= 0 && r.order.next > s.t, 'wartet');
  s.debris[K.homeSys + ':2'] = { erz: 5000, sil: 0 }; const runs = r.order.runs;
  E.advance(s, s.t + 30 * MIN); assert(r.order.runs > runs, 'fliegt wieder, sobald etwas da ist');
  E.orderCancel(s, r.order.id); E.advance(s, s.t + HOUR);
  // Grenze und Verlust: fällt die Flotte, endet der Auftrag sofort, und die Reserve bleibt im Hangar
  assert.strictEqual(E.orderSlots(s), 1 + 4);
  const hard = Object.keys(s.npc).find(x => s.npc[x].cap && s.npc[x].f === 'feste').split(':').map(Number);
  p.ships = { wespe: 60 }; s.msgs.length = 0;
  r = E.orderCreate(s, p, { to: hard, m: 'angriff', ships: { wespe: 20 }, pause: 0 }); assert(r.ok);
  E.advance(s, r.fleet.t1 + 3 * HOUR);
  assert.strictEqual(s.orders.length, 0, 'nach dem Verlust endet der Auftrag'); assert(s.msgs.some(m => /Dauerauftrag beendet/.test(m.title) && /gefallen/.test(m.body)));
  assert.strictEqual(p.ships.wespe, 40, 'es fliegt niemand hinterher'); assert.strictEqual(s.fleets.filter(f => f.own === 'p').length, 0);
});

test('Flottenvorlagen, Module und Veteranen', () => {
  const s = E.newGame(T0, 96), p = rich(s, 1e9); strong(s);
  // Vorlagen
  assert(!E.tplSave(s, 'Leer', {}).ok);
  let r = E.tplSave(s, '  Jagdverband  ', { kreuzer: 50, wespe: 0, frachter: 10.7, unsinn: 5 }); assert(r.ok);
  assert.strictEqual(r.tpl.name, 'Jagdverband'); assert.deepStrictEqual(r.tpl.ships, { kreuzer: 50, frachter: 10 });
  assert.strictEqual(E.tplSave(s, '', { wespe: 5 }).tpl.name, 'Vorlage 2'); assert(E.tplRename(s, r.tpl.id, 'Hammer').ok);
  for (let i = 2; i < D.ORDER.tpl; i++) assert(E.tplSave(s, '', { wespe: i }).ok);
  assert(!E.tplSave(s, '', { wespe: 1 }).ok, 'Obergrenze'); E.tplDelete(s, r.tpl.id); assert.strictEqual(s.tpl.length, D.ORDER.tpl - 1);
  // Module: ohne Flaggschiff nicht einbaubar
  const m1 = E.modGive(s, 5); assert(m1.tier >= 1 && m1.tier <= 2 && D.MOD.slots.indexOf(m1.slot) >= 0);
  assert(!E.modEquip(s, m1.id).ok);
  p.bld.werft = 5; assert(E.flagBuild(s, p).ok); E.advance(s, s.flag.until + 1000);
  s.mods = [{ id: 901, slot: 'waffe', tier: 2, name: 'Lanzenbatterie' }, { id: 902, slot: 'schild', tier: 3, name: 'Prallfeld' }, { id: 903, slot: 'antrieb', tier: 4, name: 'Faltkern' }, { id: 904, slot: 'waffe', tier: 4, name: 'Plasmawerfer' }];
  assert.strictEqual(E.modLabel(s.mods[0]), 'Lanzenbatterie, Güte II'); assert.strictEqual(E.modEffect(s.mods[0]), '+40 % Angriff des Flaggschiffs');
  const v0 = E.fleetStats(s, { flagg: 1, kreuzer: 5 }).speed, w0 = E.fleetStats(s, { kreuzer: 5 }).speed;
  for (const id of [901, 902, 903]) assert(E.modEquip(s, id).ok);
  assert.strictEqual(s.mods.length, 1); const side = E.ownSide(s, { flagg: 1 });
  assert(Math.abs(side.fm.a - 1.4) < 1e-9 && Math.abs(side.fm.d - 1.6) < 1e-9);
  assert(Math.abs(E.fleetStats(s, { flagg: 1, kreuzer: 5 }).speed / v0 - 1.24) < 1e-9, 'Antrieb zieht die Flotte mit'); assert.strictEqual(E.fleetStats(s, { kreuzer: 5 }).speed, w0);
  assert(E.modEquip(s, 904).ok); assert.strictEqual(s.flag.mod.waffe.id, 904); assert(s.mods.some(m => m.id === 901), 'das alte Modul wandert ins Lager');
  const rel = s.relikte; assert.strictEqual(E.modScrap(s, 901).relikte, D.MOD.scrap[2]); assert.strictEqual(s.relikte, rel + D.MOD.scrap[2]);
  assert(E.modRemove(s, 'schild').ok); assert(!s.flag.mod.schild); assert(!E.modRemove(s, 'schild').ok);
  // im Kampf: ein Flaggschiff mit Waffe der Güte IV schlägt härter zu
  const foe = { ships: { kreuzer: 12 }, def: {}, tech: {} };
  E.rand = seeded(3); const a = E.battle({ ships: { flagg: 1 }, tech: {}, flag: 1 }, foe);
  E.rand = seeded(3); const b = E.battle({ ships: { flagg: 1 }, tech: {}, flag: 1, fm: { a: 1.8, d: 1.8 } }, foe);
  assert(b.def.ships.after.kreuzer < a.def.ships.after.kreuzer && b.rounds >= a.rounds, 'mit Modulen fällt mehr und es hält länger: ' + b.def.ships.after.kreuzer + ' statt ' + a.def.ships.after.kreuzer);
  // Bossflotte lässt ein Modul zurück
  E.rand = seeded(12345); s.stats.won = 3; s.mods = []; E.advance(s, s.t + 2 * HOUR); assert(s.boss, 'Bossflotte da');
  p.ships = { kreuzer: 9000, frachter: 300 }; const bv = s.boss.v0;
  fly(s, E.sendFleet(s, p, { to: [s.boss.sys, K.bossPos], m: 'angriff', ships: { kreuzer: 9000, frachter: 300 } }));
  const bm = s.msgs.find(m => m.data && m.data.boss && m.data.kind === 'battle');
  assert(bm && bm.data.mod && s.mods.length === 1 && s.mods[0].id === bm.data.mod.id, 'Modul aus den Trümmern'); assert(/Modul fürs Flaggschiff/.test(bm.body));
  // Veteranen: Erfahrung aus zerstörtem Wert, Ränge wirken im Kampf
  assert.strictEqual(E.vetRank(s, 'wespe'), 0); assert(s.vet.kreuzer > bv * 0.95 && s.vet.kreuzer <= bv + 1e-6, 'die Kreuzer haben gelernt: ' + s.vet.kreuzer + ' von ' + bv); assert(!s.vet.frachter);
  assert.strictEqual(E.vetInfo(s, 'sonde'), null); assert.strictEqual(E.vetInfo(s, 'flagg'), null);
  const c = E.sum3(D.SHIP.wespe.cost); s.vet.wespe = D.VET.steps[2] * c;
  let vi = E.vetInfo(s, 'wespe'); assert.strictEqual(vi.rank, 3); assert.strictEqual(vi.name, 'Veteranen'); assert.strictEqual(vi.atk, 9); assert.strictEqual(vi.hull, 6);
  s.vet.wespe = D.VET.steps[4] * c * 10; vi = E.vetInfo(s, 'wespe'); assert.strictEqual(vi.rank, D.VET.max); assert.strictEqual(vi.hi, null);
  assert.strictEqual(E.ownSide(s, {}).vet.wespe, 5);
  E.rand = seeded(8); const n0 = E.battle({ ships: { wespe: 500 }, tech: {} }, { ships: { wespe: 500 }, def: {}, tech: {} });
  E.rand = seeded(8); const n5 = E.battle({ ships: { wespe: 500 }, tech: {}, vet: { wespe: 5 } }, { ships: { wespe: 500 }, def: {}, tech: {} });
  assert(n5.att.after.wespe > (n0.att.after.wespe || 0), 'Legenden verlieren weniger: ' + n5.att.after.wespe + ' statt ' + n0.att.after.wespe);
  // Erfahrung fließt nur an Kampfschiffe und anteilig neben der Abwehr
  const s2 = E.newGame(T0, 97); E.advance(s2, s2.t + 1000);
  E.hooks.afterBattle(s2, { r: { winner: 'def', att: { before: { kreuzer: 10 }, after: { kreuzer: 0 } }, def: { ships: { before: { wespe: 10, kurier: 5 }, after: { wespe: 10, kurier: 5 } }, def: { before: { flak: 90 }, after: { flak: 90 } } } }, side: 'def', data: {} });
  const all = 10 * E.sum3(D.SHIP.kreuzer.cost), share = 10 * D.SHIP.wespe.a / (10 * D.SHIP.wespe.a + 5 * D.SHIP.kurier.a + 90 * D.DEF.flak.a);
  assert(Math.abs(s2.vet.wespe - all * share) < 1e-6); assert(!s2.vet.kurier);
});

test('Ereignisse mit Entscheidung: Vorschau, Wahl, Folgen, Verfall', () => {
  const s = E.newGame(T0, 98), p = rich(s, 1e7);
  Object.assign(p.bld, { erzmine: 12, silmine: 10, he3: 8, solar: 20, werft: 2, labor: 2 });
  E.advance(s, s.t + 3 * HOUR); assert(!s.story && !s.timers.story, 'am Anfang noch keine');
  s.mission = 6; E.advance(s, s.t + 1000); assert(s.timers.story > s.t);
  E.advance(s, s.timers.story + 1000);
  assert(s.story, 'Ereignis wartet'); assert(s.msgs.some(m => m.data && m.data.kind === 'story'));
  // jedes Ereignis: Vorschau stimmt mit der Wirkung überein
  for (const def of D.STORIES) for (const key of ['a', 'b']) {
    const g = E.deserialize(E.serialize(s)); g.story = { id: def.id, pid: g.planets[0].id, t: g.t, until: g.t + HOUR };
    const q = g.planets[0], info = E.storyInfo(g), before = Object.assign({}, q.res), rel = g.relikte, nb = g.boosts.length;
    assert(info && info.text.indexOf('{p}') < 0 && info[key].label === def[key].l, def.id);
    assert(info[key].can, def.id + ' ' + key + ' bezahlbar');
    const r = E.storyChoose(g, key); assert(r.ok, def.id + ': ' + r.err);
    assert(!g.story && g.timers.story > g.t, 'nächstes ist angesetzt'); assert.strictEqual(g.stats.stories, 1);
    assert(g.msgs[0].title === def.t + ': ' + def[key].l && g.msgs[0].body.length > 10, def.id);
    for (const e of def[key].fx) {
      if (e[0] === 'pay' && !def[key].fx.some(x => x[0] === 'chance')) assert(q.res[e[1]] < before[e[1]], def.id + ' zahlt');
      if (e[0] === 'gain' && !def[key].fx.some(x => x[0] === 'pay' && x[1] === e[1])) assert(q.res[e[1]] > before[e[1]], def.id + ' bringt');
      if (e[0] === 'relikte') assert.strictEqual(g.relikte, rel + e[1]);
      if (e[0] === 'boost') assert(g.boosts.length > nb, def.id + ' wirkt eine Weile');
      if (e[0] === 'rep') assert.strictEqual(g.dip[e[1]].rep, e[2]);
      if (e[0] === 'ships') assert(q.ships[e[1]] >= 1);
    }
  }
  // Zahlung, Schub und Text am Beispiel Streik
  s.story = { id: 'streik', pid: p.id, t: s.t, until: s.t + HOUR };
  const info = E.storyInfo(s), e0 = p.res.erz, g0 = E.rates(s, p, s.t).gross.erz;
  assert(/^−[\d.]+ Erz$/.test(info.a.lines[0]) && info.a.lines[1] === '+10 % Förderung für 2 h', info.a.lines.join(' | '));
  assert.strictEqual(info.b.lines[0], '−20 % Förderung für 1 h');
  assert(E.storyChoose(s, 'a').ok); assert(p.res.erz < e0); assert(Math.abs(E.rates(s, p, s.t).gross.erz / g0 - 1.1) < 1e-9);
  E.advance(s, s.t + 121 * MIN); assert(Math.abs(E.rates(s, p, s.t).gross.erz / g0 - 1) < 1e-9, 'Schub läuft aus');
  // Forschung und Werft reagieren auf Schübe
  const t0 = E.researchInfo(s, p, 'energie').time; s.story = { id: 'forscher', pid: p.id, t: s.t, until: s.t + HOUR }; E.storyChoose(s, 'a');
  assert(Math.abs(t0 / E.researchInfo(s, p, 'energie').time - 1.2) < 1e-6);
  // zu wenig im Lager: Wahl gesperrt
  s.story = { id: 'streik', pid: p.id, t: s.t, until: s.t + HOUR }; p.res.erz = 0;
  assert(!E.storyInfo(s).a.can); assert(!E.storyChoose(s, 'a').ok); assert(E.storyChoose(s, 'b').ok);
  // unbeachtet verfällt es, und lange Abwesenheit häuft nichts an
  E.advance(s, s.timers.story + 1000); assert(s.story); const until = s.story.until;
  E.advance(s, until + 1000); assert(!s.story && s.timers.story > s.t);
  const n = s.msgs.filter(m => m.data && m.data.kind === 'story').length;
  E.advance(s, s.t + 96 * HOUR); assert(s.msgs.filter(m => m.data && m.data.kind === 'story').length <= n + 1);
});

test('Erfolge: Fortschritt, Meldung, Belohnung nur einmal', () => {
  const s = E.newGame(T0, 99); E.advance(s, s.t + 1000);
  let a = E.achState(s); assert.strictEqual(a.length, D.ACH.length); assert(a.every(x => !x.done && !x.claimed));
  const ids = {}; for (const x of D.ACH) { assert(!ids[x.id], 'doppelte Kennung ' + x.id); ids[x.id] = 1; assert(x.r >= 1 && x.k[2] >= 1 && x.t && x.d); }
  assert(!E.achClaim(s, 's1').ok, 'noch nicht erreicht');
  s.stats.won = 1; s.stats.bossKills = 10; s.won = true; s.flag = { name: 'X', lvl: 5, st: 'ok', until: 0, mod: { waffe: { id: 1, slot: 'waffe', tier: 1, name: 'x' } } }; s.planets[0].ships.flagg = 1;
  s.officers = { foerder: 3, forsch: 3, werft: 3, navig: 3, wache: 3 }; s.dip.oom.rep = 60;
  E.achCheck(s);
  a = E.achState(s); const by = id => a.find(x => x.a.id === id);
  for (const id of ['p1', 's1', 'g1', 'g2', 'c4', 'h1', 'o1', 'd2']) assert(by(id).done, id + ' erreicht');     // p1: der Ausbau des Flaggschiffs bringt Punkte
  assert(!by('h2').done && by('h2').cur === 5 && !by('h3').done && by('h3').cur === 1);
  assert.strictEqual(E.achOpen(s), 8); assert((s._log || []).some(l => l.type === 'erfolg'));
  const rel = s.relikte; assert.strictEqual(E.achClaim(s, 'g2').relikte, 6); assert.strictEqual(s.relikte, rel + 6); assert(!E.achClaim(s, 'g2').ok, 'nur einmal');
  assert.strictEqual(E.achOpen(s), 7);
  s.dip.oom.rep = 0; E.achCheck(s); assert(E.achState(s).find(x => x.a.id === 'd2').done, 'einmal erreicht bleibt erreicht');
});

test('Version 1.4: Speichern, alte Spielstände, Uhr zurückstellen', () => {
  const s = E.newGame(T0, 100), p = rich(s, 1e9); strong(s);
  s.stats.won = 5; s.mission = 6; s.won = true; p.bld.werft = 8; s.tech.energie = 8;
  E.megaBuild(s, p, 'dyson'); E.tplSave(s, 'A', { wespe: 3 }); E.modGive(s, 20); E.dipAdd(s, 'oom', 30);
  p.ships = { kreuzer: 100 }; assert(E.orderCreate(s, p, { to: nestNear(s).split(':').map(Number), m: 'angriff', ships: { kreuzer: 100 }, pause: 30 }).ok);
  E.advance(s, s.t + 5 * HOUR);
  const back = E.deserialize(E.serialize(s));
  for (const k of ['dip', 'mega', 'orders', 'tpl', 'mods', 'vet', 'ach', 'achSeen', 'story', 'inv']) assert.deepStrictEqual(back[k], JSON.parse(JSON.stringify(s[k])), k);
  E.advance(back, back.t + HOUR);
  // Spielstand aus Version 1.3: alle neuen Felder fehlen
  const old = JSON.parse(E.serialize(s));
  for (const k of ['dip', 'mega', 'orders', 'tpl', 'mods', 'vet', 'ach', 'achSeen', 'story', 'inv', 'dipT', 'lastStory']) delete old[k];
  for (const k of ['dipRaid', 'story', 'inv']) delete old.timers[k];
  old.won = false; old.hostility = { varkane: 3 }; for (const f of old.fleets) delete f.order;
  const o = E.deserialize(JSON.stringify(old));
  assert.strictEqual(o.dip.varkane.rep, -24, 'alter Groll wird zu Ansehen'); assert.strictEqual(o.dip.oom.rep, 0); assert.deepStrictEqual(o.orders, []);
  E.advance(o, o.t + 3 * HOUR); assert(E.achState(o).length);
  // Uhr zurück: alle neuen Zeitpunkte rücken mit
  const g = E.deserialize(E.serialize(s)); g.story = { id: 'fest', pid: g.planets[0].id, t: g.t, until: g.t + HOUR }; g.dip.oom.truce = g.t + HOUR; g.mega.dyson.end = g.t + HOUR;
  const snap = { story: g.story.until, truce: g.dip.oom.truce, mega: g.mega.dyson.end, inv: g.timers.inv, order: g.orders[0] ? g.orders[0].next : 0, node: g.inv && g.inv.nodes[0] ? g.inv.nodes[0].raidAt : 0 };
  E.advance(g, g.t - HOUR);
  assert.strictEqual(g.story.until, snap.story - HOUR); assert.strictEqual(g.dip.oom.truce, snap.truce - HOUR); assert.strictEqual(g.mega.dyson.end, snap.mega - HOUR);
  if (snap.inv) assert.strictEqual(g.timers.inv, snap.inv - HOUR);
  if (snap.order) assert.strictEqual(g.orders[0].next, snap.order - HOUR);
  if (snap.node) assert.strictEqual(g.inv.nodes[0].raidAt, snap.node - HOUR);
});

test('Bauplan: fehlende Voraussetzungen bis zum Grund, in der richtigen Reihenfolge', () => {
  const s = E.newGame(T0, 77), p = rich(s, 5e7);
  assert.strictEqual(E.planInfo(s, p), null, 'ohne Bauplan gibt es nichts zu zeigen');
  assert(!E.planSet(s, 'ship', 'gibtsnicht').ok && !s.plan, 'unbekanntes Ziel wird abgelehnt');
  assert(E.planSet(s, 'ship', 'dread').ok);
  let pi = E.planInfo(s, p);
  assert.strictEqual(pi.name, 'Dreadnought');
  const key = st => st.k + ':' + st.id, keys = pi.steps.map(key);
  for (const want of ['bld:werft', 'tech:hyper', 'tech:waffen', 'tech:schild']) assert(keys.indexOf(want) >= 0, want + ' fehlt im Bauplan');
  assert(keys.indexOf('bld:labor') >= 0 && keys.indexOf('tech:energie') >= 0 && keys.indexOf('bld:robo') >= 0, 'auch was die Voraussetzungen selbst brauchen, steht drin: ' + keys.join(' '));
  assert.strictEqual(new Set(keys).size, keys.length, 'kein Schritt doppelt');
  assert.strictEqual(pi.tech + pi.bld, pi.steps.length);
  assert.strictEqual(pi.steps.find(st => st.id === 'werft').need, 9);
  assert.strictEqual(pi.steps.find(st => st.id === 'hyper').need, 4);
  /* Reihenfolge: Was ein Schritt selbst braucht, steht vor ihm. Und der höchste verlangte Wert zählt. */
  pi.steps.forEach((st, i) => {
    const r = (st.k === 'bld' ? D.BLD : D.TECH)[st.id].req || {};
    for (const b in (r.bld || {})) if ((p.bld[b] || 0) < r.bld[b]) { const j = keys.indexOf('bld:' + b); assert(j >= 0 && j < i, D.BLD[b].name + ' muss vor ' + st.name + ' stehen'); assert(pi.steps[j].need >= r.bld[b]); }
    for (const x in (r.tech || {})) if ((s.tech[x] || 0) < r.tech[x]) { const j = keys.indexOf('tech:' + x); assert(j >= 0 && j < i, D.TECH[x].name + ' muss vor ' + st.name + ' stehen'); assert(pi.steps[j].need >= r.tech[x]); }
    assert.strictEqual(st.open, !E.reqMissing(s, p, (st.k === 'bld' ? D.BLD : D.TECH)[st.id].req).length);
  });
  assert(pi.steps[0].open, 'der erste Schritt lässt sich sofort beginnen');
  assert(!pi.done);
  /* Fortschritt: Schleife zählt als „in Arbeit“, fertige Stufen verschwinden von der Liste */
  const first = pi.steps[0];
  assert((first.k === 'bld' ? E.build(s, p, first.id) : E.research(s, p, first.id)).ok);
  const again = () => E.planInfo(s, p).steps.find(st => key(st) === key(first));
  assert.strictEqual(again().queued, 1);
  assert.strictEqual(again().run, first.have + 1 >= first.need, 'läuft erst, wenn die verlangte Stufe in der Schleife steht');
  for (let n = 0; n < 6 && !again().run; n++) assert((first.k === 'bld' ? E.build(s, p, first.id) : E.research(s, p, first.id)).ok);
  assert(again().run && !again().open, 'die verlangte Stufe ist unterwegs: nichts mehr zu beginnen');
  assert.strictEqual(E.planInfo(s, p).run, 1);
  assert.strictEqual(E.planInfo(s, p).steps.length, pi.steps.length, 'was läuft, fehlt weiterhin, bis es fertig ist');
  for (const st of pi.steps) { if (st.k === 'bld') p.bld[st.id] = st.need; else s.tech[st.id] = st.need; }
  pi = E.planInfo(s, p);
  assert(pi.done && !pi.steps.length, 'alles erreicht: Bauplan erfüllt');
  assert(!E.unitInfo(s, p, 's', 'dread').locked, 'und das Schiff ist wirklich freigeschaltet');
  /* Gebäude zählen je Planet; Technologie und Gebäude als Ziel; speichern und lösen */
  const col = { bld: {}, bq: [] };
  assert(E.planSteps(s, col, D.SHIP.dread.req).some(st => st.id === 'werft' && st.need === 9), 'auf einer Kolonie ohne Werft fehlt sie wieder');
  assert(E.planSet(s, 'bld', 'terra').ok);
  pi = E.planInfo(s, p);
  assert(pi.steps.some(st => st.id === 'nani') && pi.steps.findIndex(st => st.id === 'robo') < pi.steps.findIndex(st => st.id === 'nani'), 'Terraformer: Montagehalle vor Nanitenschmiede');
  const s2 = E.deserialize(E.serialize(s));
  assert.deepStrictEqual(s2.plan, { k: 'bld', id: 'terra' });
  assert(E.planSet(s, 'tech', 'hyper').ok && E.planInfo(s, p).k === 'tech');
  E.planClear(s);
  assert.strictEqual(E.planInfo(s, p), null);
});

test('Laden räumt auf, woran der Spielkern hängen bliebe, und lässt heile Spielstände in Ruhe', () => {
  const s = E.newGame(T0, 77), p = s.planets[0];
  p.res = { erz: 5e6, sil: 5e6, he3: 2e6 }; p.bld.robo = 4; p.bld.werft = 6; p.bld.labor = 4; s.tech.antrieb = 6; s.tech.energie = 4; s.tech.waffen = 4; s.tech.computer = 3; s.tech.spio = 2;
  assert(E.build(s, p, 'erzmine').ok && E.research(s, p, 'panzer').ok && E.produce(s, p, 's', 'wespe', 5).ok);
  p.ships.frachter = 4; p.ships.wespe = 9;
  const npc = Object.keys(s.npc)[0].split(':').map(Number);
  assert(E.sendFleet(s, p, { to: npc, m: 'angriff', ships: { wespe: 3 } }).ok);
  E.advance(s, s.t + 5000);
  const json = E.serialize(s), same = E.deserialize(json);
  assert.strictEqual(same._fixed, undefined, 'heiler Stand: kein Eingriff');
  assert.strictEqual(E.serialize(same), json, 'heiler Stand kommt unverändert zurück');

  const hurt = fn => { const o = JSON.parse(json); fn(o); const r = E.deserialize(JSON.stringify(o)); E.advance(r, r.t + 3 * HOUR); return r; };   // muss sich laden UND weiterrechnen lassen
  let r = hurt(o => { o.planets[0].sq.push({ k: 's', id: 'gibtsnicht', n: 3, done: 0, next: 0 }); o.planets[0].bq.push({ id: 'gibtsnicht', lvl: 2, cost: [1, 1, 1], end: 0 }); o.rq.push({ id: 'gibtsnicht', lvl: 1, pid: 1, cost: [1, 1, 1], end: 0 }); });
  assert.strictEqual(r._fixed, 3, 'drei unbekannte Einträge in den Schleifen');
  assert(r.planets[0].bld.erzmine >= 1 && r.tech.panzer >= 1, 'die bekannten Aufträge laufen fertig');

  r = E.deserialize(JSON.stringify((o => { o.fleets[0].ships.gibtsnicht = 4; return o; })(JSON.parse(json))));
  assert.strictEqual(r._fixed, 1); assert.deepStrictEqual(r.fleets[0].ships, { wespe: 3 }, 'die Flotte fliegt mit den bekannten Schiffen weiter');

  r = E.deserialize(JSON.stringify((o => { o.fleets[0].ships = { gibtsnicht: 4, wespe: 3 }; o.fleets[0].st = 'quatsch'; o.fleets[0].cargo = { erz: 700, sil: 0, he3: 0 }; return o; })(JSON.parse(json))));
  assert.strictEqual(r.fleets.length, 0, 'eine Flotte, die sich nicht mehr fliegen lässt, wird aufgelöst');
  assert.strictEqual(r.planets[0].ships.wespe, JSON.parse(json).planets[0].ships.wespe + 3, 'ihre Schiffe stehen wieder auf dem Startplaneten');
  assert.strictEqual(Math.round(r.planets[0].res.erz - JSON.parse(json).planets[0].res.erz), 700, 'und ihre Fracht liegt im Lager');

  r = hurt(o => { o.planets[0].res = null; o.msgs = { a: 1 }; o.tech.antrieb = '6'; o.trader = { until: 5 }; o.boss = { id: 5 }; o.flag = { lvl: 'x' }; o.daily = { tasks: null }; o.stats.won = 'viel'; o.npc[Object.keys(o.npc)[0]] = 7; delete o.timers.event; });
  assert.deepStrictEqual(r.planets[0].res.erz >= 0 && Array.isArray(r.msgs) && r.tech.antrieb === 6 && r.trader === null && r.flag === null, true);
  assert(r._fixed >= 8, 'jeder Eingriff wird gezählt: ' + r._fixed);

  r = hurt(o => { o.fleets.push({ id: 99, own: 'n', m: 'raid', src: 'pirat', tpid: o.planets[0].id, from: [5, 8], to: [o.planets[0].sys, o.planets[0].pos], ships: { korvette: 2 }, tech: 1, budget: 100, t0: o.t, t1: o.t + 60e3, st: 'hin' }); });
  assert.strictEqual(r._fixed, undefined, 'ein anfliegender Überfall ist ein gültiger Eintrag');

  for (const bad of ['', 'null', '{}', '[]', '{"planets":[]}', '{"planets":[5],"t":1}', '{"planets":[{}],"t":"x"}', json.slice(0, 400)]) assert.throws(() => E.deserialize(bad), undefined, 'kein Spielstand: ' + bad.slice(0, 30));
  assert.strictEqual(E.tplSave(s, 'x', { wespe: Infinity }).tpl.ships.wespe, 9999999, 'Vorlagen nehmen keine unendlichen Stückzahlen');
  assert(isFinite(E.orderCreate(s, p, { to: npc, m: 'angriff', ships: { wespe: 2 }, pause: Infinity }).order.pause), 'Daueraufträge keine unendliche Pause');
});

test('Börse: Kontingent hängt an der Förderung, füllt sich wieder, Hin-und-her-Tauschen vermehrt den Bestand nicht mehr ohne Grenze', () => {
  const s = E.newGame(T0, 5), p = rich(s, 0); s.timers.raid = 0;
  Object.assign(p.bld, { erzmine: 14, silmine: 12, he3: 10, solar: 20, erzlager: 12, sillager: 12, he3tank: 12 });
  const cap = E.marketCap(s, s.t), r = E.rates(s, p, s.t).prod, perH = r.erz * K.resValue.erz + r.sil * K.resValue.sil + r.he3 * K.resValue.he3;
  assert(Math.abs(cap - perH * K.marketHours) <= 1, 'Kontingent = Förderung von ' + K.marketHours + ' Stunden in Erz-Wert');
  assert.strictEqual(E.marketInfo(s, 'he3', s.t).max, Math.floor(cap / K.resValue.he3), 'teurere Rohstoffe: entsprechend weniger Stück');
  p.res = { erz: cap * 3, sil: 0, he3: 0 };
  let x = E.trade(s, p, 'erz', 'sil', cap + 1);
  assert(!x.ok && /nur .* Erz ab/.test(x.err), 'mehr als das Kontingent nimmt die Börse nicht: ' + x.err);
  assert(E.trade(s, p, 'erz', 'sil', Math.floor(cap * 0.75)).ok);
  assert(Math.abs(E.marketInfo(s, 'erz', s.t).left - cap * 0.25) < 2, 'ein Viertel bleibt');
  E.advance(s, s.t + 6 * HOUR);
  assert(Math.abs(E.marketInfo(s, 'erz', s.t).left / E.marketCap(s, s.t) - 0.5) < 0.01, 'nach 6 Stunden ist ein Viertel nachgefüllt');
  E.advance(s, s.t + 48 * HOUR);
  assert.strictEqual(E.marketInfo(s, 'erz', s.t).left, E.marketCap(s, s.t), 'voller wird es nicht');
  assert.strictEqual(E.marketInfo(s, 'erz', s.t).fullIn, 0);
  p.res.erz = 9e9; assert(E.trade(s, p, 'erz', 'he3', E.marketInfo(s, 'erz', s.t).max).ok);
  x = E.trade(s, p, 'erz', 'sil', 5000); assert(!x.ok && /nichts mehr ab/.test(x.err), x.err);
  const back = E.deserialize(E.serialize(s)); assert.strictEqual(back._fixed, undefined); assert(E.marketInfo(back, 'erz', back.t).left < 5000, 'das Kontingent steht im Spielstand');
  E.advance(s, s.t - 5 * HOUR); assert(E.marketInfo(s, 'erz', s.t).left < 5000, 'Uhr zurückstellen füllt nichts auf');

  /* Das alte Schlupfloch: bei jedem guten Kurs alles tauschen. Früher wuchs so der ganze Bestand, jetzt höchstens um einen Bruchteil der Förderung. */
  const g = E.newGame(T0, 9), q = rich(g, 0); g.timers.raid = 0; g.timers.event = 0;
  Object.assign(q.bld, { erzmine: 14, silmine: 12, he3: 10, solar: 20, erzlager: 0, sillager: 0, he3tank: 0 });      // winzige Lager: Die Förderung bleibt stehen, es zählt nur der Handel
  q.res = { erz: 5e7, sil: 0, he3: 0 };
  const total = () => D.RES.reduce((a, k) => a + q.res[k] * K.resValue[k], 0), start = total(), income = E.marketCap(g, g.t) / K.marketHours;
  for (let w = 0; w < 7 * 48; w++) {
    E.advance(g, g.t + 30 * MIN);
    for (const from of D.RES) for (const to of D.RES) if (from !== to && E.marketRate(g, from, to, g.t) * K.resValue[to] / K.resValue[from] >= 1.1) E.trade(g, q, from, to, Math.min(Math.floor(q.res[from]), E.marketInfo(g, from, g.t).max));
  }
  const gain = total() - start;
  assert(gain < income * 24 * 7 * 0.15, 'eine Woche Spekulation bringt weniger als 15 % der Förderung dieser Woche (gebracht: ' + Math.round(gain / (income * 24 * 7) * 100) + ' %)');
  assert(total() < start * 1.2, 'und der Bestand vervielfacht sich nicht mehr (Faktor ' + (total() / start).toFixed(2) + ')');
});

test('Ausbau-Ratgeber: die Stufe, die sich am schnellsten bezahlt macht, samt Energie und knappem Lager', () => {
  const s = E.newGame(T0, 21), p = rich(s, 5e6);
  Object.assign(p.bld, { erzmine: 10, silmine: 10, he3: 8, solar: 30, erzlager: 10, sillager: 10, he3tank: 10 });
  let a = E.advise(s, p);
  assert(['erzmine', 'silmine', 'he3'].indexOf(a.best.id) >= 0 && !a.short, 'genug Strom: eine Mine gewinnt (' + a.best.id + ')');
  const i = E.buildInfo(s, p, a.best.id), before = E.rates(s, p, s.t).prod, val = r => r.erz * K.resValue.erz + r.sil * K.resValue.sil + r.he3 * K.resValue.he3;
  p.bld[a.best.id]++; const after = E.rates(s, p, s.t).prod; p.bld[a.best.id]--;
  const hours = (i.cost[0] * K.resValue.erz + i.cost[1] * K.resValue.sil + i.cost[2] * K.resValue.he3) / (val(after) - val(before));
  assert(Math.abs(a.best.hours - hours) < 1e-6, 'Stunden = Kosten durch Mehrertrag, beides in Erz-Wert');
  for (const id in a.all) assert(a.all[id].hours >= a.best.hours, 'nichts zahlt sich schneller aus als die Empfehlung');
  assert.strictEqual(a.store, null, 'große Lager: kein Hinweis');
  /* was in der Schleife steht, zählt als gebaut */
  const lvl = a.best.lvl; assert(E.build(s, p, a.best.id).ok);
  const b = E.advise(s, p); assert(b.all[a.best.id].lvl === lvl + 1, 'nach dem Auftrag geht es um die nächste Stufe');
  /* zu wenig Strom: Ein Kraftwerk gewinnt von selbst */
  p.bq = []; p.bld.solar = 12; a = E.advise(s, p);
  assert(E.rates(s, p, s.t).factor < 1 && a.short && (a.best.id === 'solar' || a.best.id === 'fusion'), 'Strom fehlt: Empfehlung ist ein Kraftwerk (' + a.best.id + ')');
  /* knappes Lager */
  p.bld.solar = 30; p.bld.erzlager = 0; a = E.advise(s, p);
  assert(a.store && a.store.id === 'erzlager' && a.store.hours < K.storeWarnH, 'ein Lager, das keine ' + K.storeWarnH + ' Stunden fasst, wird genannt');
  p.res.erz = E.rates(s, p, s.t).cap.erz * 0.2; assert.strictEqual(E.advise(s, p).store, null, 'solange es fast leer ist, drängt nichts'); p.res.erz = 5e6;
  /* neues Spiel: es gibt immer eine Empfehlung, gesperrte Gebäude kommen nicht vor */
  const n = E.newGame(T0, 3), np = n.planets[0], c = E.advise(n, np);
  assert(c && c.best.id === 'solar' && MINES.indexOf(c.best.pair) >= 0 && c.best.hours > 0 && !c.short, 'ganz am Anfang: erst Strom, gerechnet zusammen mit der ersten Mine');
  /* Strom reicht gerade noch: Die nächste Mine würde alle drosseln. Empfohlen wird zuerst das Kraftwerk, gerechnet mit der Mine zusammen */
  const g = E.newGame(T0, 4), gp = rich(g, 5e6); Object.assign(gp.bld, { erzmine: 6, silmine: 5, he3: 0, solar: 1 });
  while (E.rates(g, gp, g.t).factor < 1) gp.bld.solar++;                       // so viel Solar, dass es genau reicht
  let d = E.advise(g, gp);
  if (!d.best.pair) { const lone = d.best; gp.bld[lone.id]++; assert(E.rates(g, gp, g.t).factor >= 1, 'eine einzelne Mine wird nur empfohlen, wenn der Strom danach noch reicht (' + lone.id + ')'); d = E.advise(g, gp); }
  for (let k = 0; k < 6 && !d.best.pair; k++) { gp.bld[d.best.id]++; d = E.advise(g, gp); }
  assert(d.best.pair && POWER.indexOf(d.best.id) >= 0 && !d.short, 'irgendwann reicht der Strom nicht mehr für die nächste Mine: dann erst das Kraftwerk (' + d.best.id + ' für ' + d.best.pair + ')');
  const dry = d.all[d.best.pair]; assert(dry && dry.dry && dry.hours > d.best.hours, 'die Mine allein liefe nicht voll und rechnet sich später als das Paar');
  gp.bld[d.best.id]++; const next = E.advise(g, gp);
  assert(MINES.indexOf(next.best.id) >= 0 && !next.best.pair && !next.best.dry && !next.all[d.best.pair].dry, 'steht das Kraftwerk, ist eine Mine dran, und der Strom reicht dafür (' + next.best.id + ')');
  /* dem Rat folgen: Der Strom fällt nie unter 100 %, weil das Kraftwerk immer vor der Mine kommt */
  const h = E.newGame(T0, 5), hp = rich(h, 5e9); let low = 1;
  for (let k = 0; k < 60; k++) { const x = E.advise(h, hp); if (!x || !x.best || x.best.info.err) break; hp.bld[x.best.id]++; low = Math.min(low, E.rates(h, hp, h.t).factor); }
  assert(hp.bld.erzmine >= 8 && low > 0.999, 'sechzig Schritte nach Empfehlung: Erzmine ' + hp.bld.erzmine + ', Strom nie unter ' + Math.round(low * 100) + ' %');
  np.bld.solar = 2; const c2 = E.advise(n, np);
  assert(['erzmine', 'silmine', 'he3'].indexOf(c2.best.id) >= 0 && c2.best.hours > 0 && !c2.all.fusion, 'mit Strom: eine Mine; der gesperrte Fusionsmeiler kommt nicht vor');
});

test('Leitstand: Rohstoffe von den Kolonien einsammeln', () => {
  const s = E.newGame(T0, 14), home = rich(s, 1e5); s.timers.raid = 0;
  assert(/zwei Planeten/.test(E.collect(s, home).err));
  const a = I.makePlanet(s, 'Kolonie 1', home.sys, 2, s.t), b = I.makePlanet(s, 'Kolonie 2', home.sys + 3, 5, s.t), c = I.makePlanet(s, 'Kolonie 3', home.sys + 5, 5, s.t);
  s.planets.push(a, b, c); s.tech.computer = 1;                                   // zwei Flottenslots
  a.res = { erz: 9000, sil: 4000, he3: 2000 }; a.ships = { frachter: 2, wespe: 5 };
  b.res = { erz: 500000, sil: 500000, he3: 100000 }; b.ships = { frachter: 3, kurier: 2 };
  c.res = { erz: 300, sil: 200, he3: 500 }; c.ships = { frachter: 1 };
  let plan = E.collectPlan(s, home);
  const row = id => plan.rows.find(r => r.p.id === id);
  assert.strictEqual(plan.n, 2); assert(/zu wenig im Lager/.test(row(c.id).err));
  assert.deepStrictEqual(row(a.id).ships, { frachter: 2 }, 'nur Frachter und Kuriere fliegen, Kampfschiffe bleiben');
  assert.strictEqual(row(a.id).total, 9000 + 4000 + 2000 - row(a.id).fuel, 'passt alles in den Laderaum, kommt alles mit, bis auf den Treibstoff');
  const capB = E.fleetStats(s, b.ships).cargo; assert(row(b.id).total <= capB && row(b.id).total > capB - 3, 'sonst anteilig bis zum Laderaum');
  assert(Math.abs(row(b.id).cargo.erz / row(b.id).cargo.sil - 1) < 0.01, 'anteilig nach Bestand');
  const r = E.collect(s, home); assert(r.ok && r.sent === 2 && r.total === plan.total);
  assert.strictEqual(s.fleets.filter(f => f.m === 'transport').length, 2);
  assert(/nichts einzusammeln/.test(E.collect(s, home).err), 'Frachter sind unterwegs, Slots belegt');
  const before = home.res.erz + home.res.sil + home.res.he3;
  E.advance(s, s.t + plan.last + 2000);
  assert(Math.abs(home.res.erz + home.res.sil + home.res.he3 - before - plan.total) < 50, 'die Fracht landet im Lager des Ziels');
  E.advance(s, s.t + plan.last + 2000); assert.strictEqual(a.ships.frachter, 2, 'die Frachter stehen wieder auf ihrer Kolonie');
  /* ein Slot: Der größere Transport fliegt, der andere wartet */
  s.tech.computer = 0; a.res = { erz: 9000, sil: 0, he3: 5000 }; b.res = { erz: 90000, sil: 0, he3: 5000 };
  plan = E.collectPlan(s, home); assert.strictEqual(plan.n, 1); assert(/kein freier Flottenslot/.test(plan.rows.find(x => x.p.id === a.id).err));
  b.ships = {}; a.res.he3 = 0; plan = E.collectPlan(s, home);
  assert(/keine Frachter/.test(plan.rows.find(x => x.p.id === b.id).err) && /Helium-3/.test(plan.rows.find(x => x.p.id === a.id).err));
});

test('Hilfe bei Alarm: Schiffe und Fracht weichen aus und kommen kurz nach dem Angriff zurück', () => {
  const s = E.newGame(T0, 23), p = rich(s, 0); s.timers.raid = 0;
  Object.assign(p.bld, { erzmine: 12, silmine: 10, he3: 8, solar: 18, erzlager: 6, sillager: 6, he3tank: 6 }); p.def = { flak: 2 };
  p.ships = { frachter: 4, kurier: 2, wespe: 10 }; p.res = { erz: 60000, sil: 40000, he3: 20000 };
  assert(/Kein Angriff/.test(E.evade(s, p, 'fracht').err));
  s.settings.raids = 'normal'; s.timers.protect = false; s.timers.raid = s.t + 1000; E.advance(s, s.t + 2000); s.settings.raids = 'aus';
  const raid = E.raidsOn(s, p)[0]; assert(raid && raid.t1 > s.t + 60e3, 'ein Überfall fliegt an');
  let plan = E.evadePlan(s, p, 'fracht');
  assert(plan.ok && plan.ships.frachter === 4 && plan.ships.kurier === 2 && !plan.ships.wespe, 'Fracht: nur Frachter und Kuriere');
  /* Prognose: mit einer Übermacht am Boden hält die Verteidigung, ohne alles fällt sie; der Spielstand bleibt dabei unberührt */
  const before = E.serialize(s), weak = { ships: { wespe: 1 }, tech: 0, budget: 40000 }, strong = { ships: { kreuzer: 400 }, tech: 6, budget: 9e6 };
  let fc = E.raidForecast(s, p, weak, null); assert(fc.hold === 1 && fc.any && fc.cap === 20000, 'eine einzelne Wespe scheitert, Beute höchstens das halbe Budget');
  fc = E.raidForecast(s, p, strong, null); assert.strictEqual(fc.hold, 0, 'gegen 400 Kreuzer fällt die Verteidigung');
  const bare = Object.assign({}, p, { def: {} }); fc = E.raidForecast(s, bare, weak, p.ships); assert(fc.hold === 0 && !fc.any, 'sind alle Schiffe weg und steht keine Abwehr, hält nichts');
  assert.strictEqual(E.serialize(s), before, 'die Prognose verändert nichts');
  assert.strictEqual(E.evadePlan(s, p, 'alle').ships.wespe, 10, 'Alle: die Kampfschiffe fliegen mit');
  assert(plan.back >= raid.t1 + K.evadeMargin - 2 && plan.back < raid.t1 + K.evadeMargin + 2000, 'Rückkehr kurz nach dem Einschlag');
  assert(Math.abs(plan.total + plan.left.erz + plan.left.sil + plan.left.he3 + plan.fuel - (p.res.erz + p.res.sil + p.res.he3)) < 3, 'geladen + zurückgelassen + Treibstoff = Bestand');
  const cap = E.fleetStats(s, plan.ships).cargo; assert(plan.total <= cap && (plan.total > cap - 3 || plan.left.erz + plan.left.sil + plan.left.he3 === 0), 'voll bis zum Laderaum');
  const r = E.evade(s, p, 'fracht'); assert(r.ok && r.fleet.m === 'ausweichen');
  assert.strictEqual(p.ships.frachter, undefined); assert.strictEqual(p.ships.wespe, 10);
  const exposed = p.res.erz + p.res.sil + p.res.he3;
  assert(Math.abs(exposed - (plan.left.erz + plan.left.sil + plan.left.he3)) < 3.5, 'im Lager bleibt nur der Rest');
  assert(/Alle Flottenslots belegt/.test(E.evadePlan(s, p, 'alle').err), 'ohne freien Slot geht es nicht');
  E.advance(s, raid.t1 + 1000);
  assert(!E.raidsOn(s, p).length, 'der Angriff ist durch');
  const fl = s.fleets.find(f => f.m === 'ausweichen'); assert(fl && fl.st === 'rueck' && fl.cargo.erz === plan.cargo.erz, 'die Flotte ist auf dem Rückweg, die Fracht unberührt');
  const rep = s.msgs.find(m => m.data && m.data.kind === 'battle' && m.data.defend); assert(rep, 'Kampfbericht der Verteidigung');
  E.advance(s, plan.back + 2000);
  assert(!s.fleets.some(f => f.m === 'ausweichen') && p.ships.frachter === 4 && p.ships.kurier === 2, 'alle Schiffe sind zurück');
  assert(p.res.erz >= plan.cargo.erz && p.res.sil >= plan.cargo.sil, 'und die Fracht liegt wieder im Lager');
  const back = E.deserialize(E.serialize(s)); assert.strictEqual(back._fixed, undefined);
  /* zu wenig Treibstoff */
  s.settings.raids = 'normal'; s.timers.raid = s.t + 1000; E.advance(s, s.t + 2000); s.settings.raids = 'aus'; p.res.he3 = 0;
  assert(/Helium-3/.test(E.evadePlan(s, p, 'alle').err));
  /* alle Schiffe samt Flaggschiff: Unterwegs zählt es weiter als vorhanden, gefallen ist es nicht */
  p.res.he3 = 9000; p.ships.flagg = 1;
  const wasps = p.ships.wespe, all = E.evade(s, p, 'alle');       // einige Wespen sind beim ersten Überfall gefallen
  assert(all.ok && all.fleet.ships.flagg === 1 && wasps >= 1 && all.fleet.ships.wespe === wasps && all.fleet.ships.frachter === 4 && !Object.keys(p.ships).length, 'alles fliegt mit');
  assert.strictEqual(E.countShips(s, 'flagg'), 1); assert.strictEqual(E.flagWhere(s).fleet, all.fleet);
  E.advance(s, all.plan.back + 2000); assert.strictEqual(p.ships.flagg, 1, 'und kommt mit der Flotte zurück');
});

test('Belohnungen: passt sie ins Lager, und Abholen auf einem anderen Planeten', () => {
  const s = E.newGame(T0, 97), p = rich(s, 1000);
  const cap = E.rates(s, p, s.t).cap;
  assert.deepStrictEqual(E.rewardFit(s, p, { erz: 100, relikte: 2 }), { ok: true, over: {} });
  p.res.erz = cap.erz - 50;
  let f = E.rewardFit(s, p, { erz: 200, sil: 10 });
  assert(!f.ok); assert.strictEqual(f.over.erz, 150); assert(!('sil' in f.over));
  p.res.erz = cap.erz + 500; f = E.rewardFit(s, p, { erz: 200 });
  assert.strictEqual(f.over.erz, 200, 'höchstens die Belohnung selbst');
  assert(E.rewardFit(s, p, { sil: 100, relikte: 5, ships: { wespe: 3 } }).ok, 'Relikte und Schiffe brauchen kein Lager');
  // Der Auftrag ist erfüllt, die Heimatwelt ist voll: die Belohnung geht auf den zweiten Planeten
  const q = E._.makePlanet(s, 'Zwei', K.homeSys, 7, s.t); s.planets.push(q); q.res = { erz: 10, sil: 10, he3: 10 };
  p.bld.solar = 1;
  const st = E.missionState(s); assert(st.done); assert(!E.rewardFit(s, p, st.m.r).ok); assert(E.rewardFit(s, q, st.m.r).ok);
  const home = Object.assign({}, p.res);
  assert(E.claimMission(s, q).ok); assert.strictEqual(s.mission, 1);
  assert.strictEqual(q.res.erz, 10 + st.m.r.erz); assert.strictEqual(q.res.sil, 10 + st.m.r.sil); assert.deepStrictEqual(p.res, home, 'die Heimatwelt bleibt unberührt');
  // über dem Lager geht nichts verloren, aber die Förderung steht
  p.res.erz = cap.erz + 5000; E.advance(s, s.t + HOUR); assert.strictEqual(p.res.erz, cap.erz + 5000);
});

/* ================= Version 1.7: Laufbahn, Kontrakte, Wegweiser ================= */
const CR = D.CAREER;
test('Laufbahn: Verdienste, Beförderung mit Relikten, Vorteile der Dienstgrade', () => {
  const s = E.newGame(T0, 31), p = rich(s, 5e6);
  let c = E.career(s);
  assert(c.lvl === 1 && c.title === 'Schürfer' && c.xp === 0 && c.need === CR.base && c.next.lvl === 2 && c.next.relikte === 2, JSON.stringify(c));
  assert.strictEqual(E.gradeFloor(1), 0); assert.strictEqual(E.gradeFloor(2), 100); assert.strictEqual(E.gradeFloor(3), 215); assert.strictEqual(E.gradeFloor(30), 8990);
  assert.strictEqual(E.gradeTitle(3), 'Schürfer'); assert.strictEqual(E.gradeTitle(4), 'Hauer'); assert.strictEqual(E.gradeTitle(30), 'Sternenmarschall');
  /* ein Hauptauftrag bringt 30 Verdienste, der vierte hebt über die Schwelle von 100 */
  Object.assign(p.bld, { solar: 3, erzmine: 2, silmine: 2 }); const r0 = s.relikte, m0 = s.msgs.length;
  let r = E.claimMission(s, p); assert(r.ok && r.merit.xp === 30 && r.merit.ups.length === 0, JSON.stringify(r.merit));
  assert(E.claimMission(s, p).ok && E.claimMission(s, p).ok); assert.strictEqual(E.career(s).lvl, 1); assert.strictEqual(s.msgs.length, m0);
  r = E.claimMission(s, p);
  assert(r.ok && r.merit.ups.length === 1 && r.merit.ups[0].lvl === 2 && r.merit.ups[0].relikte === 2, JSON.stringify(r.merit));
  c = E.career(s); assert(c.lvl === 2 && c.xp === 120 && c.cur === 20 && c.need === 115, JSON.stringify(c));
  assert.strictEqual(s.relikte, r0 + 2); assert(s.msgs.length === m0 + 1 && /Befördert: Dienstgrad 2, Schürfer/.test(s.msgs[0].title) && s.msgs[0].data.kind === 'rank' && s.msgs[0].body === 'Du erhältst 2 Relikte.', s.msgs[0].title + ' / ' + s.msgs[0].body);
  s.q.xp = E.gradeFloor(5) - 1; s.q.lvl = 4; E.hooks.merit(s, 'daily'); assert.strictEqual(s.msgs[0].body, 'Du erhältst 3 Relikte. Neu von jetzt an: ein vierter Kontrakt.'); s.q.xp = 120; s.q.lvl = 2;
  /* Tagesauftrag und Erfolg zählen auch */
  E.advance(s, s.t + 1000); const d = s.daily.tasks[0]; s.stats[d.k] = (s.stats[d.k] || 0) + d.n;
  r = E.claimDaily(s, p, 0); assert(r.ok && r.merit.xp === CR.merit.daily);
  s.stats.won = 1; E.achCheck(s); r = E.achClaim(s, 's1'); assert(r.ok && r.merit.xp === CR.merit.ach * 1);
  assert.strictEqual(E.career(s).xp, 120 + 8 + 5);
  /* Vorteile: vierter Kontrakt ab 5, Flottenslots ab 8 und 16, Förderung ab 12, 20, 28, Expedition ab 24 */
  Object.assign(p.bld, { erzmine: 8, solar: 14 });
  const mine = () => E.rates(s, p, s.t).prod.erz - K.baseProd.erz;                 // der Vorteil gilt den Minen, nicht der Grundförderung
  const slots0 = E.fleetSlots(s), prod0 = mine(); s.tech.astro = 1; const exp0 = E.expSlots(s);
  const at = l => { s.q.xp = E.gradeFloor(l); s.q.lvl = l; };
  at(4); assert.strictEqual(E.contractSlots(s), 3); at(5); assert.strictEqual(E.contractSlots(s), 4);
  at(7); assert.strictEqual(E.fleetSlots(s), slots0); at(8); assert.strictEqual(E.fleetSlots(s), slots0 + 1); at(16); assert.strictEqual(E.fleetSlots(s), slots0 + 2);
  at(11); assert.strictEqual(mine(), prod0); at(12); assert(Math.abs(mine() / prod0 - 1.02) < 1e-9, 'zwei Prozent: ' + mine() / prod0);
  at(28); assert(Math.abs(mine() / prod0 - 1.10) < 1e-9, 'zusammen zehn Prozent');
  at(23); assert.strictEqual(E.expSlots(s), exp0); at(24); assert.strictEqual(E.expSlots(s), exp0 + 1);
  assert.strictEqual(E.career(s).perks.filter(x => x.on).length, 6);
  /* über den höchsten Dienstgrad hinaus: je 800 Verdienste ein Ehrenzeichen */
  at(30); let c30 = E.career(s); assert(c30.top && c30.need === CR.honor && c30.cur === 0 && c30.next.relikte === CR.honorRelics);
  const r1 = s.relikte; const g = E.hooks.merit(s, 'mission'); assert.strictEqual(g.ups.length, 0);
  s.q.xp += 2 * CR.honor; const g2 = E.hooks.merit(s, 'daily'); assert(g2.ups.length === 2 && g2.ups[1].honor === 2 && s.relikte === r1 + 2 * CR.honorRelics, JSON.stringify(g2));
  c30 = E.career(s); assert(c30.lvl === 30 && c30.honor === 2 && c30.cur === 38, JSON.stringify(c30));
  /* Erfolge zur Laufbahn */
  const ach = id => E.achState(s).find(x => x.a.id === id);
  assert(ach('n1').done && ach('n2').done && ach('n1').a.t === E.gradeTitle(10) && ach('n2').a.t === E.gradeTitle(22), 'Dienstgrad 30: beide Erfolge erreicht, benannt nach dem Titel des Dienstgrads');
  assert(!ach('q1').done && ach('q1').cur === 0); s.stats.contracts = 10; assert(ach('q1').done && !ach('q2').done && ach('q2').cur === 10);
  /* was ein Kontrakt bringt, richtet sich nach dem, was sein Ziel kostet: Ein billiger Ausbauschritt ist kein Geschenk */
  const n2 = E.newGame(T0, 41); E.careerCheck(n2);
  for (const x of E.contracts(n2)) {
    const k = x.c.c; let cost = 0; for (let l = k[3] + 1; l <= k[2]; l++) cost += E.sum3(E.cost(D.BLD[k[1]], l));
    assert(k[0] === 'bld' && x.c.r.erz + x.c.r.sil <= Math.max(200, 0.65 * cost) && !x.c.r.relikte && x.c.cost === undefined, 'höchstens die Hälfte der Kosten (' + cost + '): ' + JSON.stringify(x.c));
  }
  const cheap = E.contracts(n2).find(x => x.c.c[1] === 'solar'); assert(cheap && cheap.c.r.erz === 100 && cheap.c.r.sil === 100, 'Solarfeld 2 kostet fast nichts und bringt das Mindeste');
});

test('Laufbahn: Ältere Spielstände steigen mit ihren Aufträgen und Erfolgen ein, einmal und nicht doppelt', () => {
  const s = E.newGame(T0, 32); rich(s, 1e6);
  s.mission = 24; s.achSeen = { s1: 1, b1: 1 }; s.ach = { s1: 1, b1: 1 }; s.relikte = 10;
  const old = JSON.parse(E.serialize(s)); delete old.q;                        // so sah ein Spielstand vor 1.7 aus
  const b = E.deserialize(JSON.stringify(old));
  const xp = 24 * CR.merit.mission + CR.merit.ach * (1 + 2);
  assert.strictEqual(b.q.xp, xp); assert.strictEqual(b.q.lvl, 6, 'mit 735 Verdiensten Dienstgrad 6');
  let rel = 0; for (let l = 2; l <= 6; l++) rel += E.gradeRelics(l);
  assert.strictEqual(rel, 12); assert.strictEqual(b.relikte, 10 + rel); assert(/Laufbahn eröffnet: Dienstgrad 6, Hauer/.test(b.msgs[0].title) && /Kontrakte und Wegweiser\.$/.test(b.msgs[0].body), b.msgs[0].title + ' / ' + b.msgs[0].body);
  /* was der alte Spielstand schon getan hat, ist als Wegweiser erfüllt, ohne einzelne Meldungen */
  const old2 = JSON.parse(E.serialize(s)); delete old2.q; old2.stats.trades = 3; old2.stats.won = 9; old2.tpl = [{ id: 5, name: 'A', ships: { wespe: 1 } }]; old2.officers = { foerder: 1 };
  const b2 = E.deserialize(JSON.stringify(old2)); b2._log = [];
  assert(/3 Wegweiser hast du schon erfüllt/.test(b2.msgs[0].body), b2.msgs[0].body); assert.deepStrictEqual(Object.keys(b2.q.way).sort(), ['boerse', 'stab', 'vorlage']);
  E.advance(b2, b2.t + 30e3); assert(!(b2._log || []).some(l => /Wegweiser erfüllt/.test(l.text)), 'keine Meldung je Wegweiser');
  assert.strictEqual(E.wayList(b2).filter(x => x.st === 1).length, 3); assert(E.wayClaim(b2, 'stab').ok);
  assert.strictEqual(b._fixed, undefined, 'ein fehlendes Feld ist kein Schaden');
  /* noch einmal laden: nichts kommt doppelt */
  const again = E.deserialize(E.serialize(b));
  assert.strictEqual(again.relikte, b.relikte); assert.strictEqual(again.q.xp, xp); assert.strictEqual(again.msgs.length, b.msgs.length); assert.strictEqual(again._fixed, undefined);
  /* beschädigt: wird wieder aufgebaut, aber ohne die Relikte ein zweites Mal */
  const bad = JSON.parse(E.serialize(b)); bad.q = 'kaputt';
  const fx = E.deserialize(JSON.stringify(bad)); assert(fx._fixed >= 1 && fx.q.lvl === 6 && fx.relikte === b.relikte, fx._fixed + ' ' + fx.relikte);
  const bad2 = JSON.parse(E.serialize(b)); bad2.q.xp = 'viel'; bad2.q.lvl = 99; bad2.q.slots = [{ id: 1 }, null, 7]; bad2.q.way = { flagg: 5, gibtsnicht: 1, stab: 2 };
  const fx2 = E.deserialize(JSON.stringify(bad2)); assert(fx2._fixed >= 4 && fx2.q.xp === xp && fx2.q.lvl === 6 && fx2.q.slots.length === 0 && fx2.q.way.stab === 2 && !fx2.q.way.flagg && !fx2.q.way.gibtsnicht, JSON.stringify(fx2.q));
  E.advance(fx2, fx2.t + 60e3); assert(fx2.q.slots.length === 3, 'danach füllen sich die Kontrakte wieder (in diesem kahlen Stand gibt es nur drei Arten)');
  Object.assign(fx2.planets[0].bld, { robo: 2, labor: 2 }); E.careerCheck(fx2); assert(fx2.q.slots.length === 4, 'ab Dienstgrad 5 sind es vier, sobald es genug Arten gibt');
});

test('Kontrakte: drei offene Ziele nach Stand des Spiels, abholen, nachrücken, tauschen', () => {
  const s = E.newGame(T0, 33), p = rich(s, 5e6);
  let calls = 0; const rand0 = E.rand; E.rand = () => { calls++; return rand0(); };
  E.careerCheck(s);
  E.rand = rand0; assert.strictEqual(calls, 0, 'Kontrakte würfeln mit eigenem Zufall, der des Spiels bleibt unberührt');
  let cs = E.contracts(s);
  assert.strictEqual(cs.length, 3); assert.strictEqual(new Set(cs.map(x => x.c.cat)).size, 3, 'drei verschiedene Arten');
  assert(cs.every(x => !x.done && x.cur < x.need && x.frac === 0 && x.c.xp === CR.merit.tier[x.c.tier] && x.c.r.erz > 0 && x.c.t && x.c.d && x.c.who && x.c.go), JSON.stringify(cs));
  assert.deepStrictEqual(cs.map(x => x.c.cat).sort(), ['lager', 'mine', 'strom'], 'ganz am Anfang gibt es nur Ausbauziele');
  /* derselbe Spielstand bekommt dieselben Kontrakte */
  const twin = E.newGame(T0, 33); E.careerCheck(twin); assert.deepStrictEqual(E.contracts(twin).map(x => x.c.t), cs.map(x => x.c.t));
  /* erfüllen und abholen: Belohnung, Verdienste, ein neuer Kontrakt anderer Art rückt nach */
  const i = cs.findIndex(x => x.c.cat === 'mine'), c = cs[i].c, erz0 = p.res.erz, cl0 = E.claimable(s);
  assert(!E.contractClaim(s, p, i).ok, 'unerfüllt gibt es nichts');
  p.bld[c.c[1]] = c.c[2] - 1; assert(E.contracts(s)[i].frac > 0 && E.contracts(s)[i].frac < 1 && !E.contracts(s)[i].done);
  p.bld[c.c[1]] = c.c[2]; assert(E.contracts(s)[i].done); assert.strictEqual(E.claimable(s), cl0 + 1);
  const r = E.contractClaim(s, p, i);
  assert(r.ok && r.merit.xp === c.xp && r.r === c.r); assert.strictEqual(p.res.erz, erz0 + c.r.erz); assert.strictEqual(s.stats.contracts, 1);
  cs = E.contracts(s); assert.strictEqual(cs.length, 3);
  assert(cs[i].c.id !== c.id && cs[i].c.cat === 'mine' && cs[i].c.t !== c.t && !cs[i].done, 'ganz am Anfang gibt es nur drei Arten, also rückt an derselben Stelle ein neues Minenziel nach: ' + cs[i].c.t);
  /* tauschen: einmal am Tag frei, danach ein Relikt. Am Anfang bleibt nur ein anderes Ziel derselben Art */
  s.relikte = 1; let sw = E.swapInfo(s); assert(sw.free && sw.cost === 0);
  const before = cs.map(x => x.c), j = cs.findIndex(x => x.c.cat === 'lager'), o = cs.findIndex(x => x.c.cat === 'strom'); let x = E.contractSwap(s, j);
  assert(x.ok && x.paid === 0, JSON.stringify(x)); cs = E.contracts(s);
  assert(cs[j].c.id !== before[j].id && cs[j].c.cat === 'lager' && cs[j].c.t !== before[j].t && cs[o].c.id === before[o].id, 'ein anderes Lager: ' + cs[j].c.t); assert.strictEqual(s.relikte, 1);
  sw = E.swapInfo(s); assert(!sw.free && sw.cost === 1 && !sw.err);
  /* wo es kein anderes Ziel gibt, kostet der Versuch nichts */
  const nid = s.q.nid; x = E.contractSwap(s, o); assert(!x.ok && /keinen anderen/.test(x.err), 'außer dem Solarfeld gibt es noch kein Kraftwerk'); assert(s.relikte === 1 && s.q.nid === nid);
  x = E.contractSwap(s, j); assert(x.ok && x.paid === 1); assert.strictEqual(s.relikte, 0);
  assert(/Relikt/.test(E.contractSwap(s, j).err)); assert(!E.contractSwap(s, 9).ok);
  /* mit mehr Auswahl bringt der Tausch eine andere Art */
  const w = E.newGame(T0, 39), wp = rich(w, 5e7); Object.assign(wp.bld, { robo: 3, labor: 3, werft: 3, erzmine: 8, silmine: 8, he3: 6, solar: 12 }); w.tech.astro = 1; w.stats.won = 2;
  E.careerCheck(w); const w0 = E.contracts(w).map(y => y.c.cat);
  assert(E.contractSwap(w, 1).ok); const w1 = E.contracts(w).map(y => y.c.cat);
  assert(w1[0] === w0[0] && w1[2] === w0[2] && w0.indexOf(w1[1]) < 0, w0 + ' → ' + w1);
  E.advance(s, s.t + 25 * HOUR); assert(E.swapInfo(s).free, 'am nächsten Tag ist wieder ein Tausch frei');
  /* Zuwachsziele zählen erst ab der Annahme */
  const g = E.newGame(T0, 34), gp = rich(g, 5e7); Object.assign(gp.bld, { robo: 4, werft: 4, labor: 3 }); g.tech.antrieb = 2; g.tech.astro = 1; g.stats.won = 3; g.stats.built_wespe = 40; g.stats.looted = 9e5;
  E.careerCheck(g);
  for (let k = 0; k < 40 && !E.contracts(g).some(y => y.c.c[0] === 'statd'); k++) { g.relikte = 5; g.q.swap = ''; E.contractSwap(g, k % 3); }
  const sd = E.contracts(g).find(y => y.c.c[0] === 'statd'); assert(sd && sd.cur === 0 && !sd.done, 'ein Zuwachsziel gefunden und bei null: ' + JSON.stringify(sd && sd.c));
  g.stats[sd.c.c[1]] = (g.stats[sd.c.c[1]] || 0) + sd.need; assert(E.contracts(g).find(y => y.c.id === sd.c.id).done);
  /* quer durch den Spielverlauf: nie ein Kontrakt, der schon bei der Vergabe erfüllt ist, nie zwei derselben Art, Belohnung wächst mit der Förderung */
  const h = E.newGame(T0, 35), hp = rich(h, 5e9); const seen = {};
  for (let step = 0; step < 300; step++) {
    if (step === 20) Object.assign(hp.bld, { erzmine: 9, silmine: 8, he3: 6, solar: 12, robo: 3, labor: 3, werft: 2 });
    if (step === 60) { Object.assign(hp.bld, { werft: 6, labor: 6 }); Object.assign(h.tech, { antrieb: 4, waffen: 3, astro: 2, spio: 2, computer: 3 }); h.stats.won = 9; h.stats.maxBeaten = 3; h.stats.recycledRuns = 2; h.mission = 20; }
    if (step === 120) { h.flag = { st: 'ok', lvl: 2, name: 'Test', mod: {} }; hp.ships.flagg = 1; Object.assign(h.tech, { hyper: 3, energie: 8 }); hp.bld.erzmine = 22; }
    E.careerCheck(h);
    const list = E.contracts(h); assert(list.length >= 3 && new Set(list.map(y => y.c.cat)).size === list.length, 'Schritt ' + step + ': ' + list.map(y => y.c.cat));
    for (const y of list) { seen[y.c.cat] = 1; assert(!y.done || y.c._old, 'Schritt ' + step + ': schon erfüllt vergeben: ' + JSON.stringify(y.c)); y.c._old = 1; }
    /* den ersten erfüllen wir künstlich und holen ihn ab */
    const y = list[step % list.length].c, k = y.c;
    if (k[0] === 'bld') hp.bld[k[1]] = k[2]; else if (k[0] === 'tech') h.tech[k[1]] = k[2]; else if (k[0] === 'stat') h.stats[k[1]] = k[2]; else if (k[0] === 'statd') h.stats[k[1]] = (k[3] || 0) + k[2];
    else if (k[0] === 'planets') { const np = I.makePlanet(h, 'Welt', 20 + h.planets.length, 3, h.t); h.planets.push(np); h.tech.astro += 2; } else if (k[0] === 'flag') h.flag.lvl = k[2]; else if (k[0] === 'points') hp.bld.erzmine += 3;
    const done = E.contracts(h).findIndex(z => z.c.id === y.id && z.done);
    if (done >= 0) assert(E.contractClaim(h, hp, done).ok);
  }
  assert(Object.keys(seen).length >= 12, 'viele Arten kamen vor: ' + Object.keys(seen).join(', '));
  assert(h.q.lvl >= 10 && E.contractSlots(h) === 4 && E.contracts(h).length === 4, 'mit Dienstgrad ' + h.q.lvl + ' sind es vier Kontrakte');
  const late = E.contracts(h)[0].c.r, early = cs[0].c.r; assert(late.erz > early.erz * 20, 'späte Belohnung ' + late.erz + ' gegen frühe ' + early.erz);
});

test('Wegweiser: erscheinen mit ihrer Funktion, bleiben erfüllt, bringen Relikte und Verdienste', () => {
  const s = E.newGame(T0, 36), p = rich(s, 5e6);
  assert.strictEqual(E.wayList(s).length, 0, 'am Anfang ist keiner zu sehen');
  p.bld.werft = 4; let l = E.wayList(s); assert(l.length === 1 && l[0].w.id === 'flagg' && l[0].st === 0);
  assert(!E.wayClaim(s, 'flagg').ok && !E.wayClaim(s, 'gibtsnicht').ok);
  s.flag = { st: 'bau', lvl: 1, name: 'Probe', mod: {} }; assert.strictEqual(E.wayList(s)[0].st, 0, 'im Bau zählt es noch nicht');
  s.flag.st = 'ok'; l = E.wayList(s); assert(l.find(x => x.w.id === 'flagg').st === 1 && l.some(x => x.w.id === 'modul' && x.st === 0));
  const c0 = E.claimable(s), r0 = s.relikte, xp0 = s.q.xp;
  assert(c0 >= 1);
  const r = E.wayClaim(s, 'flagg'); assert(r.ok && r.relikte === 3 && r.merit.xp === CR.merit.way); assert.strictEqual(s.relikte, r0 + 3 + r.merit.ups.reduce((a, u) => a + u.relikte, 0)); assert.strictEqual(s.q.xp, xp0 + 15);
  assert(/abgeholt/.test(E.wayClaim(s, 'flagg').err)); assert.strictEqual(E.wayList(s).find(x => x.w.id === 'flagg').st, 2); assert.strictEqual(E.claimable(s), c0 - 1);
  /* einmal erfüllt bleibt erfüllt: Vorlage gespeichert und wieder gelöscht */
  s.stats.won = 2; assert(E.wayList(s).some(x => x.w.id === 'vorlage' && x.st === 0));
  s.tpl.push({ id: 1, name: 'A', ships: { wespe: 1 } }); E.careerCheck(s); s.tpl = [];
  assert.strictEqual(E.wayList(s).find(x => x.w.id === 'vorlage').st, 1); assert(E.wayClaim(s, 'vorlage').ok);
  /* die übrigen: jede Bedingung lässt sich erfüllen */
  s.mission = 10; s.stats.won = 5; s.stats.colonies = 1; s.stats.raidsLost = 1; s.tech.hyper = 3; s.planets.push(I.makePlanet(s, 'Zwei', 9, 3, s.t));
  E.advance(s, s.t + 1000);
  l = E.wayList(s); assert.strictEqual(l.length, D.WAY.length, 'jetzt sind alle zu sehen: ' + l.map(x => x.w.id));
  s.flag.mod = { waffe: { tier: 1 } }; s.officers = { foerder: 1 }; s.stats.trades = 1; s.plan = { k: 'ship', id: 'kreuzer' }; s.stats.orders = 1; s.dip.zinnober.gift = s.t; s.stats.collects = 1; s.stats.evaded = 1; s.mega.tor.end = s.t + 5 * HOUR; s.stats.conquered = 1;
  E.noteBackup(s); assert.strictEqual(s.stats.backups, 1);
  E.careerCheck(s);
  l = E.wayList(s); assert(l.every(x => x.st >= 1), 'alle erfüllt: ' + l.filter(x => x.st < 1).map(x => x.w.id));
  for (const x of l) if (x.st === 1) assert(E.wayClaim(s, x.w.id).ok, x.w.id);
  assert(E.wayList(s).every(x => x.st === 2)); assert.strictEqual(Object.keys(s.q.way).length, D.WAY.length);
  /* speichern und laden ändert nichts */
  const j = E.serialize(s), b = E.deserialize(j); assert.strictEqual(b._fixed, undefined); assert.strictEqual(E.serialize(b), j);
  /* Einsammeln zählt mit */
  const g = E.newGame(T0, 37), gp = rich(g, 1e6); const g2 = I.makePlanet(g, 'Zwei', gp.sys, gp.pos + 1, g.t); g.planets.push(g2); g2.res = { erz: 5e4, sil: 5e4, he3: 5e4 }; g2.ships = { frachter: 2 }; g.tech.computer = 3;
  assert(E.collect(g, gp).ok); assert.strictEqual(g.stats.collects, 1);
});

test('Aufträge der Imperien bringen Verdienste, und die Zahl am Auftragsknopf zählt alles Abholbare', () => {
  const s = E.newGame(T0, 38), p = rich(s, 5e6); s.stats.won = 5;
  E.advance(s, s.t + 1000); const xp0 = s.q.xp;
  s.dip.zinnober.job = { type: 'lief', res: 'erz', amt: 1000, until: s.t + HOUR, r: { relikte: 1 } };
  assert(E.dipDeliver(s, p, 'zinnober').ok); assert.strictEqual(s.q.xp, xp0 + CR.merit.dip);
  const c0 = E.claimable(s);
  const c = E.contracts(s)[0].c; if (c.c[0] === 'bld') p.bld[c.c[1]] = c.c[2]; else if (c.c[0] === 'tech') s.tech[c.c[1]] = c.c[2]; else s.stats[c.c[1]] = (c.c[3] || 0) + c.c[2];
  assert.strictEqual(E.claimable(s), c0 + 1);
});

test('Galaxiekarte: Zeichen für lohnende Trümmer, bekannte Beute, die besten freien Welten und Angriffe', () => {
  const s = E.newGame(T0, 777), p = rich(s, 1e5);
  let m = E.mapMarks(s, s.t);
  assert.strictEqual(m.min.trm, K.markTrmMin); assert.strictEqual(m.min.beute, K.markLootMin);
  const deb = Object.keys(s.debris).filter(k => s.debris[k].erz + s.debris[k].sil >= K.markTrmMin);
  assert.strictEqual(m.n.trm, deb.length); assert(m.n.trm >= 5, 'am Anfang liegen einige Trümmerfelder herum: ' + m.n.trm);
  const dk = deb[0], dsys = +dk.split(':')[0]; assert(m.sys[dsys].trm >= s.debris[dk].erz + s.debris[dk].sil);
  /* verlassene Außenposten sind bekannte Beute, auch bevor jemand dort war */
  const wr = Object.keys(s.npc).filter(k => s.npc[k].k === 'wrack');
  assert(wr.length >= 5 && m.n.beute === wr.length, wr.length + ' Außenposten, ' + m.n.beute + ' Zeichen');
  assert(m.sys[+wr[0].split(':')[0]].beute > 10000);
  /* ein Piratennest zählt erst mit Spähbericht, und nur wenn sich das Lager lohnt */
  const nest = Object.keys(s.npc).find(k => s.npc[k].k === 'pirat' && !m.sys[+k.split(':')[0]]), nsys = +nest.split(':')[0];
  s.npc[nest].spy = { t: s.t, lvl: 3, res: [900, 500, 100] }; assert(!(E.mapMarks(s, s.t).sys[nsys] || {}).beute, 'zu wenig zu holen');
  s.npc[nest].spy = { t: s.t, lvl: 3, res: [9000, 5000, 1000] }; m = E.mapMarks(s, s.t);
  assert.strictEqual(m.sys[nsys].beute, 7500, 'die Hälfte des Lagers ist zu holen'); assert.strictEqual(m.n.beute, wr.length + 1);
  /* ein kleines Trümmerfeld bekommt kein Zeichen */
  s.debris['50:2'] = { erz: 900, sil: 900 }; assert(!(E.mapMarks(s, s.t).sys[50] || {}).trm);
  s.debris['50:2'] = { erz: 1500, sil: 900 }; assert.strictEqual(E.mapMarks(s, s.t).sys[50].trm, 2400);
  /* mit der Förderung wächst, was sich lohnt */
  Object.assign(p.bld, { erzmine: 24, silmine: 22, he3: 18, solar: 30, fusion: 14 }); p.res.he3 = 1e6;
  const P = E._w.prodPerHour(s, s.t), m2 = E.mapMarks(s, s.t);
  assert(Math.abs(m2.min.trm / ((P.erz + P.sil) / 6) - 1) < 0.06 && m2.min.trm > 10000 && m2.min.trm % 1000 === 0, 'zehn Minuten Förderung, glatt gerundet: ' + m2.min.trm);
  assert(!(m2.sys[50] || {}).trm && m2.n.trm < m.n.trm && m2.n.beute < m.n.beute, 'Kleinkram fällt weg: ' + m2.n.trm + ' / ' + m2.n.beute);
  /* die acht größten freien Welten mit Eigenschaft, höchstens eine je System, und keine besetzten */
  assert.strictEqual(m.n.welt <= K.markWorlds && m.n.welt >= 5, true, 'Welten: ' + m.n.welt);
  const worlds = Object.keys(m.sys).filter(k => m.sys[k].welt).map(k => m.sys[k].welt);
  for (const w of worlds) { const t = E.target(s, w.sys, w.pos, s.t); assert(t.kind === 'frei' && t.info.trait === w.trait && w.trait !== 'weit' && t.info.fields === w.fields, JSON.stringify(w)); }
  let bigger = 0; const least = Math.min.apply(null, worlds.map(w => w.fields));
  for (let y = 1; y <= K.systems; y++) for (let pos = 1; pos <= K.positions; pos++) { const t = E.target(s, y, pos, s.t); if (t.kind === 'frei' && t.info.trait && t.info.trait !== 'weit' && t.info.fields > least) bigger++; }
  assert(bigger <= K.markWorlds, 'keine größere bleibt außen vor: ' + bigger);
  const w0 = worlds[0]; s.planets.push(I.makePlanet(s, 'Neu', w0.sys, w0.pos, s.t));
  const m3 = E.mapMarks(s, s.t); assert(!Object.keys(m3.sys).some(k => m3.sys[k].welt && m3.sys[k].welt.sys === w0.sys && m3.sys[k].welt.pos === w0.pos), 'besiedelt: kein Zeichen mehr');
  while (s.planets.length < K.maxPlanets) s.planets.push(I.makePlanet(s, 'X', 55, s.planets.length, s.t));
  assert.strictEqual(E.mapMarks(s, s.t).n.welt, 0, 'ist das Reich voll, gibt es nichts mehr zu besiedeln');
  /* Angriff auf eine eigene Welt */
  assert.strictEqual(m.n.alarm, 0);
  E._w.spawnRaid(s, s.t, { budget: 20000, target: s.planets[1], delay: 10 * MIN }); const tgt = s.planets[1];
  const m4 = E.mapMarks(s, s.t); assert(m4.n.alarm === 1 && m4.sys[tgt.sys].alarm === true);
});

/* ================= Version 1.7.1: weniger Nachrichten ================= */
test('Überfall: Die Warnung verschwindet, sobald der Kampfbericht da ist', () => {
  const s = E.newGame(T0, 51), p = rich(s, 1e5); p.def = { flak: 400 };
  E._w.spawnRaid(s, s.t, { budget: 9000, target: p, delay: 10 * MIN });
  const raid = s.fleets.find(f => f.own === 'n'), warn = s.msgs[0];
  assert(warn.type === 'alarm' && warn.data.kind === 'raid' && warn.data.fid === raid.id && warn.data.pid === p.id, JSON.stringify(warn.data));
  /* ein zweiter Verband auf dieselbe Welt, später */
  E._w.spawnRaid(s, s.t, { budget: 9000, target: p, delay: 40 * MIN });
  const warn2 = s.msgs[0]; assert(warn2.id !== warn.id && warn2.data.fid !== raid.id);
  E.advance(s, s.t + 12 * MIN);
  assert(!s.msgs.some(m => m.id === warn.id), 'die erste Warnung ist weg'); assert(s.msgs.some(m => m.id === warn2.id), 'die zweite steht noch: Ihr Verband fliegt noch an');
  assert(/Angriff abgewehrt/.test(s.msgs[0].title) && s.msgs[0].data.kind === 'battle', s.msgs[0].title);
  E.advance(s, s.t + 40 * MIN);
  assert(!s.msgs.some(m => m.data && m.data.kind === 'raid'), 'nach dem zweiten Kampf ist keine Warnung mehr da');
  assert.strictEqual(s.msgs.filter(m => m.data && m.data.kind === 'battle').length, 2);
  /* Warnungen aus älteren Spielständen kennen ihre Flotte nicht: Sie gehen, wenn sonst nichts mehr auf den Planeten zuläuft */
  E._w.spawnRaid(s, s.t, { budget: 9000, target: p, delay: 10 * MIN }); delete s.msgs[0].data.fid;
  E._w.spawnRaid(s, s.t, { budget: 9000, target: p, delay: 30 * MIN }); delete s.msgs[0].data.fid;
  E.advance(s, s.t + 12 * MIN); assert.strictEqual(s.msgs.filter(m => m.data && m.data.kind === 'raid').length, 2, 'noch einer im Anflug: Beide alten Warnungen bleiben');
  E.advance(s, s.t + 30 * MIN); assert.strictEqual(s.msgs.filter(m => m.data && m.data.kind === 'raid').length, 0);
});

test('Schichtbericht: Routine-Meldungen einer Abwesenheit werden zu einer Nachricht, Wichtiges bleibt einzeln', () => {
  const s = E.newGame(T0, 52), p = rich(s, 1e6); s.msgs = [];
  const id0 = s.nextId, t0 = s.t, at = min => { s.t = t0 + min * MIN; };
  const ev = id => D.EVENTS.find(e => e.id === id), say = id => I.msg(s, 'ereignis', ev(id).t, ev(id).d.replace('{p}', p.name));
  at(38); say('meteor'); at(127); say('silfund'); at(197); say('erzader');
  at(239); I.msg(s, 'ereignis', 'Entscheidung: Fremde Sonde im Orbit', 'Über ' + p.name + ' hängt eine Sonde.', { kind: 'story' });
  at(246); I.msg(s, 'kampf', 'Angriff abgewehrt: ' + p.name, 'Piraten sind an deiner Verteidigung gescheitert.', { kind: 'battle', defend: true, co: [p.sys, p.pos], r: { winner: 'def', rounds: 1 } });
  at(285); say('solar'); at(352); say('solar'); at(459); say('silfund'); at(519); say('erzader'); at(530); say('haendler');
  at(560);
  assert.strictEqual(E.unread(s), 10);
  const r = E.foldAway(s, id0, t0);
  assert(r.n === 8 && r.digest === s.msgs[0], JSON.stringify(r.n));
  assert.deepStrictEqual(s.msgs.map(m => m.title), ['Schichtbericht: 8 Meldungen', 'Angriff abgewehrt: ' + p.name, 'Entscheidung: Fremde Sonde im Orbit'], 'der Bericht obenauf, Kampf und Entscheidung einzeln');
  const d = r.digest;
  assert(d.type === 'ereignis' && !d.read && d.t === s.t && d.data.kind === 'digest' && d.data.n === 8 && d.data.from === t0 && d.data.to === s.t);
  assert.strictEqual(d.body, 'Meteoritenschauer, 2× Reine Silikatschicht, 2× Erzader entdeckt, 2× Sonneneruption, Wanderhändler.');
  assert.deepStrictEqual(d.data.items.map(i => i.n + ' ' + i.title), ['1 Meteoritenschauer', '2 Reine Silikatschicht', '2 Erzader entdeckt', '2 Sonneneruption', '1 Wanderhändler']);
  const sil = d.data.items[1]; assert(sil.t0 === t0 + 127 * MIN && sil.t1 === t0 + 459 * MIN && /Silikatwerk auf Heimatwelt/.test(sil.text), JSON.stringify(sil));
  assert(/eitergezogen, bevor du zurück warst\./.test(d.data.items[4].text), 'der Händler ist längst fort: ' + d.data.items[4].text);
  assert.strictEqual(d.data.items[3].text, ev('solar').d, 'zweimal derselbe Wortlaut steht einmal da');
  assert.strictEqual(E.unread(s), 3);
  /* noch einmal aufrufen ändert nichts mehr, und der Spielstand lädt ohne Reparatur */
  assert.strictEqual(E.foldAway(s, id0, t0).n, 0); assert.strictEqual(s.msgs.length, 3);
  const j = E.serialize(s), b = E.deserialize(j); assert.strictEqual(b._fixed, undefined); assert.strictEqual(E.serialize(b), j);
  /* gesehen zählt wie gelesen */
  s.msgs[1].seen = true; assert.strictEqual(E.unread(s), 2); s.msgs[2].read = true; assert.strictEqual(E.unread(s), 1);
});

test('Schichtbericht: Schwelle, Bossflotte, Händler am Dock, Daueraufträge', () => {
  const s = E.newGame(T0, 53), p = rich(s, 1e6); s.msgs = [];
  const ev = id => D.EVENTS.find(e => e.id === id), say = id => I.msg(s, 'ereignis', ev(id).t, ev(id).d.replace('{p}', p.name));
  /* zwei Meldungen sind noch kein Bericht */
  let id0 = s.nextId, t0 = s.t; s.t += HOUR; say('solar'); s.t += HOUR; say('erzader');
  assert.strictEqual(E.foldAway(s, id0, t0).n, 0); assert.strictEqual(s.msgs.length, 2);
  /* Überschriften aus einem eingespielten Spielstand, die wie Eigenschaften jedes Objekts heißen, sind keine Ereignisse und bringen nichts durcheinander */
  for (const t of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) I.msg(s, 'ereignis', t, 'x');
  assert.strictEqual(E.foldAway(s, id0, t0).n, 0, 'fremde Überschriften zählen nicht als Routine'); assert.strictEqual(s.msgs.length, 6);
  say('solar'); const odd = E.foldAway(s, id0, t0); assert(odd.n === 3 && s.msgs.length === 5 && odd.digest.data.items.length === 2, JSON.stringify(odd.digest && odd.digest.data.items));
  s.msgs = [];
  /* was vor der Abwesenheit kam oder schon gelesen ist, bleibt, wo es ist */
  id0 = s.nextId; t0 = s.t; s.t += HOUR; say('solar'); say('gaswolke'); s.msgs[0].read = true;
  assert.strictEqual(E.foldAway(s, id0, t0).n, 0, 'nur eine ungelesene neue: ' + s.msgs.length);
  /* Bossflotte: solange sie da ist, bleibt ihre Meldung einzeln; ist sie fort, wandert sie in den Bericht */
  s.msgs = []; id0 = s.nextId; t0 = s.t; s.t += HOUR;
  s.boss = { id: 9, n: 'Die Rostflut', born: s.t, until: s.t + 6 * HOUR, sys: 19 };
  I.msg(s, 'ereignis', 'Bossflotte gesichtet: Die Rostflut', 'Die Rostflut kreuzt in System 19.', { kind: 'boss', sys: 19 });
  s.t += HOUR; say('solar'); say('erzader'); say('silfund');
  /* ein Händler, der noch am Dock liegt, ist eine Gelegenheit: Auch seine Meldung bleibt einzeln (ein älterer, längst fort, zählt zum Bericht) */
  say('haendler'); s.t += 50 * MIN;
  s.trader = { until: s.t + 20 * MIN, offers: [] }; s.trader.mid = say('haendler').id;
  let r = E.foldAway(s, id0, t0);
  assert.deepStrictEqual(s.msgs.map(m => m.title), ['Schichtbericht: 4 Meldungen', 'Wanderhändler', 'Bossflotte gesichtet: Die Rostflut'], 'Boss und Händler noch da');
  assert(r.n === 4 && r.digest.data.items[3].title === 'Wanderhändler' && r.digest.data.items[3].n === 1, JSON.stringify(r.digest.data.items[3]));
  s.trader.until = s.t - 1; s.msgs.shift();                                        // derselbe Händler, inzwischen fort: Jetzt ist seine Meldung Routine
  say('solar'); say('erzader');
  r = E.foldAway(s, id0, t0);
  assert(r.n === 3 && /eitergezogen, bevor du zurück warst\./.test(r.digest.data.items[0].text), JSON.stringify(r.digest.data.items));
  s.msgs = []; id0 = s.nextId; t0 = s.t; s.t += HOUR;
  I.msg(s, 'ereignis', 'Bossflotte gesichtet: Der Aschenschwarm', 'Der Aschenschwarm kreuzt in System 30.', { kind: 'boss', sys: 30 });
  s.boss = null; s.t += 7 * HOUR; say('solar'); say('erzader');
  I.msg(s, 'ereignis', ev('erzader').t, ev('erzader').d.replace('{p}', 'Kolonie 1'));
  r = E.foldAway(s, id0, t0);
  assert(r.n === 4 && s.msgs.length === 1 && /eitergezogen, bevor du zurück warst\./.test(r.digest.data.items[0].text), JSON.stringify(r.digest.data.items[0]));
  const erz = r.digest.data.items[2]; assert(erz.n === 2 && /auf Heimatwelt/.test(erz.text) && /auf Kolonie 1/.test(erz.text), 'zwei Planeten, beide genannt: ' + erz.text);
  /* Meteoritenschauer über zwei Welten: der gemeinsame Schlusssatz steht nur einmal da, und Zahlen mit Punkt werden nicht zerteilt */
  s.msgs = []; id0 = s.nextId; t0 = s.t; s.t += HOUR; say('meteor');
  I.msg(s, 'ereignis', ev('meteor').t, ev('meteor').d.replace('{p}', 'Kolonie 1')); say('solar');
  I.msg(s, 'flotte', 'Trümmerfeld [1:2] abgebaut', 'Geborgen: 1.234 Erz und 300 Silikat. Es ist noch etwas übrig.', { kind: 'haul', order: 3, got: { erz: 1234, sil: 300, he3: 0 } });
  r = E.foldAway(s, id0, t0);
  assert.strictEqual(r.digest.data.items[0].text, 'Über Heimatwelt ist ein Trümmerfeld entstanden. Über Kolonie 1 ist ein Trümmerfeld entstanden. Ein Bergungsschiff kann es einsammeln.');
  assert.strictEqual(r.digest.data.items[2].text, 'Geborgen: 1.234 Erz und 300 Silikat. Es ist noch etwas übrig.');
  /* Daueraufträge: Siege und Bergungen sind Routine und werden zusammengezählt; eine Niederlage und das Ende des Auftrags bleiben einzeln */
  s.msgs = []; id0 = s.nextId; t0 = s.t;
  const win = loot => I.msg(s, 'kampf', 'Sieg: Rosthorst [1:2]', 'Beute: x.', { kind: 'battle', co: [1, 2], name: 'Rosthorst', r: { winner: 'att', rounds: 2 }, loot: loot, order: 7 });
  s.t += HOUR; win({ erz: 1000, sil: 500, he3: 100 }); s.t += HOUR; win({ erz: 2000, sil: 700, he3: 0 }); s.t += HOUR; win({ erz: 500, sil: 100, he3: 50 });
  s.msgs[1].data.r.att = { before: { korvette: 10, falke: 4 }, after: { korvette: 7, falke: 4 } }; s.msgs[1].data.fixed = { korvette: 1 };      // der zweite Sieg hat drei Korvetten gekostet, eine kam aus der Feldreparatur zurück
  s.msgs[0].data.r.att = { before: { korvette: 8 }, after: { korvette: 8 } };
  I.msg(s, 'flotte', 'Trümmerfeld [1:2] abgebaut', 'Geborgen: 900 Erz und 300 Silikat.', { kind: 'haul', order: 8, got: { erz: 900, sil: 300, he3: 0 } });
  I.msg(s, 'kampf', 'Sieg: Krähennest [2:5]', 'Beute: y.', { kind: 'battle', co: [2, 5], name: 'Krähennest', r: { winner: 'att', rounds: 2 }, loot: { erz: 9, sil: 9, he3: 9 } });      // von Hand geschickt
  I.msg(s, 'kampf', 'Niederlage: Rosthorst [1:2]', 'Deine Flotte wurde vollständig zerstört.', { kind: 'battle', co: [1, 2], name: 'Rosthorst', r: { winner: 'def', rounds: 3 }, order: 7 });
  I.msg(s, 'flotte', 'Dauerauftrag beendet: Angreifen [1:2]', 'Die Flotte ist im Kampf gefallen.');
  r = E.foldAway(s, id0, t0);
  assert.strictEqual(r.n, 4); assert.deepStrictEqual(s.msgs.map(m => m.title), ['Schichtbericht: 4 Meldungen', 'Dauerauftrag beendet: Angreifen [1:2]', 'Niederlage: Rosthorst [1:2]', 'Sieg: Krähennest [2:5]']);
  const it = r.digest.data.items; assert(it.length === 2 && it[0].n === 3 && it[0].title === 'Sieg: Rosthorst [1:2]' && /^Zusammen: /.test(it[0].text) && /3\.500 Erz/.test(it[0].text) && /1\.300 Silikat/.test(it[0].text), JSON.stringify(it[0]));
  assert(/ Verloren: 2 Schiffe\.$/.test(it[0].text), 'Verluste der Siege stehen dabei: ' + it[0].text);
  assert(it[1].n === 1 && it[1].text === 'Geborgen: 900 Erz und 300 Silikat.', JSON.stringify(it[1]));
  assert.strictEqual(r.digest.body, '3× Sieg: Rosthorst [1:2], Trümmerfeld [1:2] abgebaut.');
});

test('Schichtbericht im Spiel: Eine Nacht mit Zufallsereignissen ergibt eine Nachricht statt vieler', () => {
  const s = E.newGame(T0, 54), p = rich(s, 1e6); s.msgs = []; s.timers.story = s.t + 99 * 24 * HOUR; s.timers.event = s.t + 10 * MIN;      // rich() stellt die Zufallsereignisse sonst ab
  const id0 = s.nextId, t0 = s.t;
  E.advance(s, s.t + 9 * HOUR);
  const fresh = s.msgs.filter(m => m.id >= id0), evt = fresh.filter(m => m.type === 'ereignis' && !m.data);
  assert(evt.length >= 4, 'in neun Stunden kommen einige Zufallsereignisse: ' + evt.length);
  const others = fresh.length - evt.length, r = E.foldAway(s, id0, t0);
  assert(r.n >= evt.length && s.msgs.filter(m => m.id >= id0).length === fresh.length - r.n + 1, r.n + ' gefaltet, übrig ' + s.msgs.length);
  assert(s.msgs[0].data.kind === 'digest' && s.msgs[0].data.items.reduce((a, i) => a + i.n, 0) === r.n);
  const single = s.msgs.filter(m => m.id >= id0 && m.type === 'ereignis' && !m.data);
  assert(single.length === 0 || (single.length === 1 && s.trader && s.trader.mid === single[0].id), 'kein einzelnes Zufallsereignis mehr in der Liste, höchstens der Händler am Dock');
  assert(others >= 0 && p.id === s.planets[0].id);
});

test('Schichtbericht im Spiel: Die Siege eines Dauerauftrags stehen zusammengezählt im Bericht, der einzelne Kampf von Hand bleibt stehen', () => {
  const s = E.newGame(T0, 96), p = rich(s, 1e9); strong(s);
  const k = nestNear(s), to = k.split(':').map(Number);
  E._w.touchNpc(s, s.npc[k], s.t);
  p.ships = { kreuzer: 600, frachter: 60 }; s.msgs = [];
  const id0 = s.nextId, t0 = s.t;
  const r = E.orderCreate(s, p, { to: to, m: 'angriff', ships: { kreuzer: 200, frachter: 20 }, pause: 0 }); assert(r.ok, r.err);
  for (let i = 0; i < 30; i++) { s.npc[k].r = [4e6, 4e6, 4e6]; E.advance(s, s.t + MIN); }
  const wins = s.msgs.filter(m => m.data && m.data.kind === 'battle' && m.data.order === r.order.id);
  assert(wins.length >= 3 && wins.every(m => /^Sieg: /.test(m.title) && m.data.loot), 'jeder Flug des Auftrags meldet seinen Sieg und trägt die Nummer des Auftrags: ' + wins.length);
  /* ein Angriff von Hand auf dasselbe Nest: gleiche Überschrift, aber kein Auftrag */
  s.npc[k].r = [4e6, 4e6, 4e6];
  const h = E.sendFleet(s, p, { to: to, m: 'angriff', ships: { kreuzer: 200, frachter: 20 } }); assert(h.ok, h.err);
  E.advance(s, h.fleet.t1 + 1000);
  const hand = s.msgs.find(m => m.data && m.data.kind === 'battle' && !m.data.order); assert(hand && /^Sieg: /.test(hand.title), 'der Kampf von Hand hat seinen Bericht');
  const wins2 = s.msgs.filter(m => m.data && m.data.kind === 'battle' && m.data.order === r.order.id), erz = wins2.reduce((a, m) => a + m.data.loot.erz, 0);
  const f = E.foldAway(s, id0, t0);
  assert.strictEqual(f.n, wins2.length, 'nur die Siege des Auftrags sind Routine');
  const it = f.digest.data.items; assert(it.length === 1 && it[0].n === wins2.length && it[0].title === wins2[0].title, JSON.stringify(it));
  assert(it[0].text.indexOf('Zusammen: ' + E._w.lootText({ erz: erz, sil: 0, he3: 0 }).split(',')[0].split(' und ')[0]) === 0, it[0].text + ' / ' + erz);
  assert(s.msgs.indexOf(hand) >= 0 && !s.msgs.some(m => m.data && m.data.order), 'der Bericht von Hand steht noch einzeln da');
});

test('Energie nach dem Ausbau: Bedarf der Minen, Gewinn der Kraftwerke, Bilanz danach samt Bauschleife', () => {
  const s = E.newGame(T0, 7), p = rich(s, 1e9), near = (x, y, m) => assert(Math.abs(x - y) < 1e-6, (m || 'Zahl') + ': ' + x + ' statt ' + y);
  Object.assign(p.bld, { erzmine: 19, silmine: 16, he3: 15, solar: 18, fusion: 7 }); s.tech.energie = 10; s.boosts = [];
  const bal = () => { const r = E.rates(s, p, s.t); return r.enProd - r.enUse; };
  const use = (id, l) => E.bldEffect(s, p, id, l).use, en = (id, l) => E.bldEffect(s, p, id, l).en;
  for (const id of D.BLD_ORDER) if (MINES.indexOf(id) < 0 && POWER.indexOf(id) < 0) assert.strictEqual(E.energyAfter(s, p, id), null, id + ' hat mit Energie nichts zu tun');
  /* nichts in der Schleife: „danach“ ist die Zahl der Kopfzeile plus das, was die Stufe braucht oder bringt */
  for (const id of MINES) {
    const l = p.bld[id], o = E.energyAfter(s, p, id);
    near(o.delta, -(use(id, l + 1) - use(id, l)), id + ' braucht'); near(o.before, bal()); near(o.after, bal() + o.delta, id + ' danach');
    assert.strictEqual(o.factor < 1, o.after < 0, 'unter null laufen die Minen langsamer');
    assert.strictEqual(E.paybacks(s, p)[id].dry, o.factor < 1, 'der Ratgeber sieht denselben Strommangel: ' + id);
  }
  for (const id of POWER) { const l = p.bld[id], o = E.energyAfter(s, p, id); near(o.delta, en(id, l + 1) - en(id, l), id + ' bringt'); assert(o.delta > 0 && o.factor === 1 && o.after > o.before); }
  /* der Stand vom Bildschirmfoto: Der Überschuss reicht für das Silikatwerk, für Erzmine und He-3-Sammler nicht */
  const b0 = bal(); assert(b0 > 100 && b0 < 250, 'kleiner Überschuss: ' + b0);
  assert(E.energyAfter(s, p, 'silmine').after > 0 && E.energyAfter(s, p, 'erzmine').after < 0 && E.energyAfter(s, p, 'he3').after < 0);
  /* was in der Bauschleife steht, zählt als gebaut */
  const dSil = E.energyAfter(s, p, 'silmine').delta;
  assert(E.build(s, p, 'silmine').ok); near(bal(), b0, 'noch nicht fertig: Die Kopfzeile bleibt');
  let o = E.energyAfter(s, p, 'erzmine'); near(o.before, b0 + dSil, 'die eingereihte Stufe ist mitgerechnet'); near(o.after, b0 + dSil + o.delta);
  o = E.energyAfter(s, p, 'silmine'); near(o.delta, -(use('silmine', 18) - use('silmine', 17)), 'für das Silikatwerk geht es jetzt um die übernächste Stufe'); assert(o.after < 0, 'und für die reicht es nicht mehr');
  E.advance(s, s.t + 3 * HOUR); assert(p.bld.silmine === 17 && !p.bq.length);
  near(bal(), b0 + dSil, 'fertig gebaut: Jetzt steht es in der Kopfzeile'); near(E.energyAfter(s, p, 'erzmine').before, bal());
  /* eine Sonneneruption zählt mit, solange sie läuft: Die Rechnung passt weiter zur Kopfzeile */
  const calm = E.energyAfter(s, p, 'solar').delta;
  s.boosts.push({ key: 'solar', mult: 1.4, until: s.t + 30 * MIN });
  o = E.energyAfter(s, p, 'solar'); near(o.delta, calm * 1.4, 'Solarfeld während der Eruption'); near(o.before, bal()); near(o.after, bal() + o.delta);
  s.t += 31 * MIN; near(E.energyAfter(s, p, 'solar').delta, calm, 'und danach wieder wie zuvor');
  /* ganz am Anfang: ohne Solarfeld reicht der Strom für keine Mine, das Solarfeld bringt welchen */
  const n = E.newGame(T0, 3), np = n.planets[0];
  assert(E.energyAfter(n, np, 'erzmine').after < 0 && E.energyAfter(n, np, 'solar').delta > 0);
});

test('Lange Abwesenheit: Beim Nachholen drängt die Routine nichts aus der Liste, der Schichtbericht zählt alles, danach wird gekürzt', () => {
  const mk = () => { const s = E.newGame(T0, 31); rich(s, 1e7); s.timers.event = s.t + 10 * MIN;
    for (let i = 0; i < 5; i++) I.msg(s, 'kampf', 'Merker ' + i + ': Kampfbericht vom Vorabend', 'x', { kind: 'battle' }).read = true; return s; };
  const marker = s => s.msgs.filter(m => /^Merker/.test(m.title)).length;
  /* Kontrolle, wie es ohne das Halten wäre: Nach sechs Tagen haben die Ereignisse die Berichte vom Vorabend verdrängt */
  const a = mk(); E.advance(a, a.t + 6 * 24 * HOUR);
  assert(a.msgs.length === K.msgMax && marker(a) === 0, 'Kontrolle: ohne Halten sind die alten Berichte weg (' + a.msgs.length + ', ' + marker(a) + ')');
  /* so holt die Oberfläche nach (U.catchUp): halten, bündeln, kürzen */
  const s = mk(), id0 = s.nextId, t0 = s.t;
  s._hold = true; E.advance(s, s.t + 6 * 24 * HOUR); s._hold = false;
  const made = s.msgs.filter(m => m.id >= id0), rout = made.filter(m => m.type === 'ereignis' && !m.data).length;
  assert(made.length > K.msgMax && s.msgs.length === made.length + 6, 'alles aus sechs Tagen steht noch da, davor die fünf Berichte und der Willkommensgruß: ' + made.length + ' / ' + s.msgs.length);
  const r = E.foldAway(s, id0, t0); E.trimMsgs(s);
  assert(r.n >= rout - 1 && r.n > K.msgMax, 'der Schichtbericht zählt alle Ereignisse der sechs Tage, nicht nur die letzten achtzig: ' + r.n + ' von ' + rout);
  assert.strictEqual(r.digest.data.items.reduce((x, i) => x + i.n, 0), r.n);
  assert(s.msgs.length <= K.msgMax && marker(s) === 5, 'die Berichte vom Vorabend sind noch da: ' + marker(s) + ' in ' + s.msgs.length);
  assert(s.msgs[0] === r.digest && s.msgs.every((m, i) => !i || m.id < s.msgs[i - 1].id), 'der Bericht steht oben, die Reihenfolge stimmt');
  assert.strictEqual(JSON.parse(E.serialize(s))._hold, undefined, 'das Halten wird nicht gespeichert');
  /* auch beim Halten gibt es eine Grenze, und das Kürzen danach lässt die neuesten stehen */
  const b = mk(); b._hold = true; for (let i = 0; i < K.msgHold + 50; i++) I.msg(b, 'system', 'Nr. ' + i, 'x'); b._hold = false;
  assert.strictEqual(b.msgs.length, K.msgHold); E.trimMsgs(b);
  assert(b.msgs.length === K.msgMax && b.msgs[0].title === 'Nr. ' + (K.msgHold + 49) && b._dirty, 'gekürzt auf ' + b.msgs.length);
  I.msg(b, 'system', 'danach', 'x'); assert.strictEqual(b.msgs.length, K.msgMax, 'ohne Halten gilt wieder die gewöhnliche Grenze');
});

console.log('\n' + passed + ' Tests bestanden' + (process.exitCode ? ', es gab Fehler' : ''));
