/* Spielkern unter Zufallsbeschuss: Tausende zufällige Spielzüge mit gültigen und unsinnig getippten Eingaben, dazwischen vergeht Zeit (auch rückwärts).
   Nach jedem Schritt: keine Ausnahme, keine kaputten Zahlen, nichts im Minus; Speichern und Laden verändert nichts, und das Aufräumen beim Laden lässt heile Stände in Ruhe.
   Aufruf: node tools/fuzz.js [Seed] [Schritte] [spielstand.json]   (ohne Spielstand: neues Spiel) */
'use strict';
const fs = require('fs');
const E = require('../src/world2.js');
const D = E.D, K = D.K;
const SEED = Number(process.argv[2] || 1), STEPS = Number(process.argv[3] || 20000), SAVE = process.argv[4] || '';
let rs = SEED * 2654435761 >>> 0; const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
E.rand = rnd;
const pick = a => a[Math.floor(rnd() * a.length)];
const junkNum = () => pick([0, 1, 2, 3, 5, 10, 50, 100, 1000, 1e6, 1e12, -1, -100, 0.5, 2.7, NaN, Infinity, -Infinity, '7', '1e3', 'abc', '', null, undefined, true, {}, []]);
const junkId = pool => pick(pool);
let s = SAVE ? E.deserialize(fs.readFileSync(SAVE, 'utf8')) : E.newGame(1.8e12, SEED);
if (!SAVE) { const p = s.planets[0]; p.res = { erz: 5e5, sil: 5e5, he3: 2e5 }; }
const problems = {}, count = {}; let now = s.t, okCalls = 0, failCalls = 0;
const note = (k, d) => { if (!problems[k]) problems[k] = { n: 0, first: d }; problems[k].n++; };
const P = () => pick(s.planets);
const ships = () => { const o = {}; const p = pick(s.planets); const ids = rnd() < 0.9 ? Object.keys(p.ships) : D.SHIP_ORDER; for (let i = 0; i < 1 + Math.floor(rnd() * 3); i++) { const id = pick(ids.length ? ids : D.SHIP_ORDER); o[id] = rnd() < 0.8 ? Math.max(1, Math.floor(rnd() * ((p.ships[id] || 3) + 1))) : junkNum(); } return o; };
const coord = () => [1 + Math.floor(rnd() * K.systems), 1 + Math.floor(rnd() * K.invPos)];
const npcCoord = () => { const ks = Object.keys(s.npc); return ks.length && rnd() < 0.7 ? pick(ks).split(':').map(Number) : coord(); };
const ownCoord = () => { const p = pick(s.planets); return [p.sys, p.pos]; };
const missions = Object.keys(E.MISSION);
const acts = {
  build: () => E.build(s, P(), junkId(D.BLD_ORDER)), cancelBuild: () => E.cancelBuild(s, P(), junkNum()), research: () => E.research(s, P(), junkId(D.TECH_ORDER)), cancelResearch: () => E.cancelResearch(s, junkNum()),
  produce: () => { const k = pick(['s', 'd']); return E.produce(s, P(), k, pick(k === 's' ? D.SHIP_ORDER : D.DEF_ORDER), rnd() < 0.7 ? 1 + Math.floor(rnd() * 20) : junkNum()); }, cancelProduce: () => E.cancelProduce(s, P(), junkNum()),
  speedUp: () => E.speedUp(s, pick(['bld', 'tech']), P()),
  sendFleet: () => E.sendFleet(s, P(), { to: rnd() < 0.5 ? npcCoord() : rnd() < 0.5 ? ownCoord() : coord(), m: junkId(missions), ships: ships(), cargo: rnd() < 0.5 ? undefined : { erz: junkNum(), sil: junkNum(), he3: junkNum() }, mode: pick(['tribut', 'kolonie', undefined]) }),
  recall: () => E.recall(s, s.fleets.length && rnd() < 0.9 ? pick(s.fleets).id : junkNum()),
  trade: () => E.trade(s, P(), junkId(D.RES), junkId(D.RES), rnd() < 0.6 ? Math.floor(rnd() * 5000) : junkNum()),
  traderBuy: () => E.traderBuy(s, P(), s.trader && s.trader.offers && s.trader.offers.length ? pick(s.trader.offers).id : 1),
  claimMission: () => E.claimMission(s, P()), claimDaily: () => E.claimDaily(s, P(), junkNum()), hireOfficer: () => E.hireOfficer(s, junkId(D.OFFICER_ORDER)),
  flagBuild: () => E.flagBuild(s, P()), flagUpgrade: () => E.flagUpgrade(s, P()), flagSpeed: () => E.flagSpeed(s), flagRename: () => E.flagRename(s, pick(['A', '', '<b>x</b>', 'x'.repeat(500), '  ', '0'])),
  tplSave: () => E.tplSave(s, pick(['T', '', '<i>', 'x'.repeat(99)]), ships()), tplRename: () => E.tplRename(s, s.tpl && s.tpl.length ? pick(s.tpl).id : 1, pick(['N', '', '  '])), tplDelete: () => E.tplDelete(s, s.tpl && s.tpl.length && rnd() < 0.8 ? pick(s.tpl).id : junkNum()),
  orderCreate: () => E.orderCreate(s, P(), { to: rnd() < 0.6 ? npcCoord() : ownCoord(), m: junkId(missions), ships: ships(), cargo: rnd() < 0.5 ? undefined : { erz: junkNum(), sil: junkNum(), he3: junkNum() }, pause: junkNum() }),
  orderCancel: () => E.orderCancel(s, s.orders && s.orders.length && rnd() < 0.8 ? pick(s.orders).id : junkNum()),
  modEquip: () => E.modEquip(s, s.mods && s.mods.length && rnd() < 0.8 ? pick(s.mods).id : junkNum()), modRemove: () => E.modRemove(s, pick(D.MOD.slots)), modScrap: () => E.modScrap(s, s.mods && s.mods.length && rnd() < 0.8 ? pick(s.mods).id : junkNum()),
  megaBuild: () => E.megaBuild(s, P(), junkId(D.MEGA.order)), megaSpeed: () => E.megaSpeed(s, junkId(D.MEGA.order)),
  dipGift: () => E.dipGift(s, P(), pick(Object.keys(s.dip))), dipPact: () => E.dipPact(s, pick(Object.keys(s.dip))), dipTruce: () => E.dipTruce(s, P(), pick(Object.keys(s.dip))), dipDeliver: () => E.dipDeliver(s, P(), pick(Object.keys(s.dip))),
  storyChoose: () => E.storyChoose(s, pick(['a', 'b', 'c'])), achClaim: () => E.achClaim(s, pick(E.achState(s)).a.id), vassalFree: () => E.vassalFree(s, pick(Object.keys(s.npc))),
  planSet: () => { const k = pick(['ship', 'def', 'bld', 'tech']); return E.planSet(s, k, pick({ ship: D.SHIP_ORDER, def: D.DEF_ORDER, bld: D.BLD_ORDER, tech: D.TECH_ORDER }[k])); }, planClear: () => E.planClear(s),
  views: () => { const p = pick(s.planets); E.rates(s, p, s.t); E.planInfo(s, p); E.missionState(s); E.dailyState(s); E.ranking(s, s.t); E.points(s); for (const id of D.BLD_ORDER) E.buildInfo(s, p, id); for (const id of D.TECH_ORDER) E.researchInfo(s, p, id); for (const id of D.SHIP_ORDER) E.unitInfo(s, p, 's', id); E.systemView(s, 1 + Math.floor(rnd() * K.systems), s.t); return { ok: true }; },
  collect: () => E.collect(s, pick(s.planets)), evade: () => E.evade(s, pick(s.planets), pick(['fracht', 'alle', 'x', undefined])),
  views16: () => { const p = pick(s.planets), f = s.fleets.find(x => x.own === 'n'); E.advise(s, p); E.paybacks(s, p); E.collectPlan(s, p); E.evadePlan(s, p, pick(['fracht', 'alle'])); E.marketInfo(s, pick(D.RES), s.t); E.raidsOn(s, p);
    if (f) { const r = E.raidForecast(s, E.planet(s, f.tpid) || p, f, rnd() < 0.5 ? null : p.ships); if (!(r.hold >= 0 && r.hold <= 1 && r.cap >= 0)) throw new Error('Prognose außerhalb: ' + JSON.stringify(r)); } return { ok: true }; },
  conClaim: () => E.contractClaim(s, P(), rnd() < 0.8 ? Math.floor(rnd() * 5) : junkNum()), conSwap: () => E.contractSwap(s, rnd() < 0.8 ? Math.floor(rnd() * 5) : junkNum()),
  wayClaim: () => E.wayClaim(s, rnd() < 0.9 ? pick(D.WAY).id : junkNum()), backup: () => { E.noteBackup(s); return { ok: true }; },
  views17: () => { const c = E.career(s), q = s.q, cs = E.contracts(s), m = E.mapMarks(s, s.t), CR = D.CAREER;
    if (!(c.lvl >= 1 && c.lvl <= CR.max && c.cur >= 0 && c.cur <= c.need && c.need > 0)) throw new Error('Laufbahn außerhalb: ' + JSON.stringify(c));
    if (!(E.gradeFloor(q.lvl) <= q.xp && (q.lvl === CR.max || q.xp < E.gradeFloor(q.lvl + 1)))) throw new Error('Dienstgrad passt nicht zu den Verdiensten: ' + q.lvl + ' / ' + q.xp);
    if (cs.length > E.contractSlots(s) || new Set(cs.map(x => x.c.cat)).size !== cs.length) throw new Error('Kontrakte: ' + cs.map(x => x.c.cat).join(','));
    for (const x of cs) if (!(x.frac >= 0 && x.frac <= 1 && x.need >= 1 && x.c.r.erz >= 100 && x.c.r.sil >= 100 && x.c.xp > 0 && typeof x.c.t === 'string' && x.c.cost === undefined)) throw new Error('Kontrakt kaputt: ' + JSON.stringify(x));
    for (const k in m.sys) { const o = m.sys[k]; if (!(+k >= 1 && +k <= K.systems) || (o.trm != null && !(o.trm > 0)) || (o.beute != null && !(o.beute > 0)) || (o.welt && !(o.welt.fields > 0))) throw new Error('Kartenzeichen kaputt: ' + k + ' ' + JSON.stringify(o)); }
    if (!(m.n.welt <= K.markWorlds && m.min.trm >= K.markTrmMin && m.min.beute >= K.markLootMin)) throw new Error('Kartenzeichen: ' + JSON.stringify(m.n) + JSON.stringify(m.min));
    const w = E.wayList(s); for (const x of w) if ([0, 1, 2].indexOf(x.st) < 0) throw new Error('Wegweiser: ' + x.w.id + ' ' + x.st);
    E.swapInfo(s); if (!(E.claimable(s) >= 0)) throw new Error('claimable'); return { ok: true }; },
  fold: () => { const n0 = s.msgs.length, r = E.foldAway(s, rnd() < 0.7 ? s.nextId - Math.floor(rnd() * 60) : junkNum(), s.t - 3600e3);      // Schichtbericht über die letzten Meldungen
    if (r.n && (s.msgs.length !== n0 - r.n + 1 || s.msgs[0] !== r.digest || r.digest.data.items.reduce((a, i) => a + i.n, 0) !== r.n)) throw new Error('Schichtbericht zählt falsch: ' + r.n + ' / ' + n0 + ' → ' + s.msgs.length);
    for (let i = 1; i < s.msgs.length; i++) if (s.msgs[i].id >= s.msgs[i - 1].id) throw new Error('Nachrichten nicht mehr nach Nummer geordnet bei ' + i);
    if (!(E.unread(s) >= 0 && E.unread(s) <= s.msgs.length)) throw new Error('unread'); return { ok: true }; },
  energy: () => { const p = pick(s.planets), r = E.rates(s, p, s.t);                                                                         // Energie nach dem Ausbau, für jedes Gebäude
    for (const id of D.BLD_ORDER) { const o = E.energyAfter(s, p, id), en = ['erzmine', 'silmine', 'he3', 'solar', 'fusion'].indexOf(id) >= 0;
      if (!en) { if (o !== null) throw new Error('Energie für ' + id); continue; }
      if (!o || ![o.delta, o.before, o.after, o.factor].every(Number.isFinite) || Math.abs(o.before + o.delta - o.after) > 1e-6 || o.factor < 0 || o.factor > 1 || (o.after < -1e-9) !== (o.factor < 1 - 1e-12)) throw new Error('Energie nach dem Ausbau, ' + id + ': ' + JSON.stringify(o));
      if (!p.bq.length && Math.abs(o.before - (r.enProd - r.enUse)) > 1e-6) throw new Error('ohne Bauschleife muss „vorher“ die Bilanz von jetzt sein: ' + id); }
    return { ok: true }; },
  gift: () => { const p = pick(s.planets); p.res.erz += 2e5; p.res.sil += 2e5; p.res.he3 += 1e5; s.relikte += 3; return { ok: true }; },       // damit das Spiel vorankommt
};
const names = Object.keys(acts);
function check(step, what) {
  const bad = [];
  (function scan(o, path, depth) { if (depth > 9) return; if (o && typeof o === 'object') { for (const k in o) { if (k[0] === '_') continue; scan(o[k], path + '.' + k, depth + 1); } } else if (typeof o === 'number' && !Number.isFinite(o)) bad.push('nicht endlich: ' + path); else if (o === undefined) bad.push('undefined: ' + path); })(s, 's', 0);
  for (const p of s.planets) { for (const k of D.RES) if (!(p.res[k] >= -1e-6)) bad.push('Rohstoff im Minus: ' + p.name + '.' + k + ' = ' + p.res[k]);
    for (const id in p.ships) if (!(Number.isInteger(p.ships[id]) && p.ships[id] >= 0) || !D.SHIP[id]) bad.push('Schiffe: ' + id + ' = ' + p.ships[id]);
    for (const id in p.def) if (!(Number.isInteger(p.def[id]) && p.def[id] >= 0) || !D.DEF[id]) bad.push('Abwehr: ' + id + ' = ' + p.def[id]);
    for (const id in p.bld) if (!D.BLD[id] || !(Number.isInteger(p.bld[id]) && p.bld[id] >= 0)) bad.push('Gebäude: ' + id + ' = ' + p.bld[id]);
    if (p.bq.length > K.queueMax) bad.push('Bauschleife zu lang'); if (p.sq.length > K.queueMax) bad.push('Werftschleife zu lang'); }
  if (!(s.relikte >= 0)) bad.push('Relikte im Minus: ' + s.relikte);
  for (const id in s.tech) if (!D.TECH[id] || !(Number.isInteger(s.tech[id]) && s.tech[id] >= 0)) bad.push('Forschung: ' + id + ' = ' + s.tech[id]);
  for (const f of s.fleets) { for (const id in f.ships) if (!D.SHIP[id] || !(f.ships[id] >= 0)) bad.push('Flotte mit ' + id + ' = ' + f.ships[id]); if (f.own === 'p' && !f.cargo) bad.push('Flotte ohne Fracht'); if (f.cargo) for (const k of D.RES) if (!(f.cargo[k] >= 0)) bad.push('Fracht im Minus ' + k + ' = ' + f.cargo[k]); }
  if (s.planets.length > K.maxPlanets) bad.push('zu viele Planeten');
  for (const b of bad.slice(0, 3)) note(b.replace(/[-0-9.e+]+$/, '#').replace(/\(.*\)/, ''), 'Schritt ' + step + ' nach ' + what + ': ' + b);
  return bad.length;
}
let lastOk = E.serialize(s);
for (let step = 1; step <= STEPS; step++) {
  const name = pick(names); count[name] = (count[name] || 0) + 1;
  let r;
  try { r = acts[name](); if (r && r.ok) okCalls++; else failCalls++; }
  catch (e) { note('AUSNAHME in ' + name + ': ' + String(e.message).slice(0, 70), 'Schritt ' + step + ': ' + (e.stack || '').split('\n').slice(0, 3).join(' | ').slice(0, 300)); }
  if (rnd() < 0.5) { now += pick([1000, 5000, 60e3, 10 * 60e3, 3600e3, 8 * 3600e3, -5000, -3600e3]); try { E.advance(s, now); now = Math.max(now, s.t); } catch (e) { note('AUSNAHME in advance: ' + String(e.message).slice(0, 70), 'Schritt ' + step + ' nach ' + name + ': ' + (e.stack || '').split('\n').slice(0, 4).join(' | ').slice(0, 400)); s = E.deserialize(lastOk); now = s.t; continue; } }
  if (check(step, name)) { s = E.deserialize(lastOk); now = s.t; continue; }
  if (step % 50 === 0) { try { const j = E.serialize(s); const s2 = E.deserialize(j); if (s2._fixed) note('Aufräumen greift in einen heilen Stand ein', 'Schritt ' + step + ': ' + s2._fixed + ' Eingriffe'); if (E.serialize(s2) !== j) { const a = JSON.parse(j), b = JSON.parse(E.serialize(s2)), d = []; (function cmp(x, y, path) { if (x === y) return; if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) cmp(x[k], y[k], path + '.' + k); } else d.push(path + ': ' + JSON.stringify(x) + ' → ' + JSON.stringify(y)); })(a, b, 's'); note('Speichern und Laden verändert den Stand', 'Schritt ' + step + ': ' + d.slice(0, 3).join(' | ').slice(0, 300)); } lastOk = j; } catch (e) { note('AUSNAHME beim Speichern/Laden: ' + e.message.slice(0, 80), 'Schritt ' + step); } }
}
const keys = Object.keys(problems);
console.log('Seed ' + SEED + ': ' + STEPS + ' Schritte, ' + okCalls + ' Aktionen gelungen, ' + failCalls + ' abgelehnt; Stand: ' + s.planets.length + ' Planeten, ' + Object.keys(s.tech).reduce((a, k) => a + s.tech[k], 0) + ' Forschungsstufen, Auftrag ' + s.mission + '; ' + (keys.length ? keys.length + ' ARTEN VON BEFUNDEN' : 'kein Befund'));
for (const k of keys.sort((a, b) => problems[b].n - problems[a].n).slice(0, 14)) console.log('  ' + problems[k].n + '× ' + k + '\n      ' + problems[k].first);
process.exit(keys.length ? 1 : 0);
