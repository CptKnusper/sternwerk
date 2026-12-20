/* Prüft den Spielkern: node tools/test.js */
'use strict';
const assert = require('assert');
const E = require('../src/world.js');
const D = E.D, K = D.K, MIN = 60e3, HOUR = 3600e3;

let seed = 12345;
E.rand = (function () { let a = seed; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

const seeded = n => { let a = n; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e.stack || e)); process.exitCode = 1; } }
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

console.log('\n' + passed + ' Tests bestanden' + (process.exitCode ? ', es gab Fehler' : ''));
