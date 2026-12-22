/* Spieltempo prüfen: Ein einfacher Bot spielt durch und protokolliert, wann welche Meilensteine fallen.
   Aufruf: node tools/sim.js [Stunden] [Seed] [aktiv|locker]
   "aktiv" schaut alle paar Sekunden rein, "locker" nur alle 20 Minuten für 3 Minuten (wie ein Gelegenheitsspieler). */
'use strict';
const E = require('../src/world2.js');
const D = E.D, K = D.K, MIN = 60e3, HOUR = 3600e3;
const HOURS = Number(process.argv[2] || 48), SEED = Number(process.argv[3] || 4242), MODE = process.argv[4] || 'aktiv';
E.rand = (function () { let a = SEED; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

const T0 = process.env.SIM_NOW ? Date.now() - HOURS * HOUR : Date.UTC(2026, 11, 19, 8, 0, 0);   // SIM_NOW=1: Spielstand endet in der Gegenwart
const s = E.newGame(T0, SEED);
let t = T0;
const marks = [], hms = ms => { const m = Math.round(ms / MIN); return (m >= 60 ? Math.floor(m / 60) + ' h ' : '') + (m % 60) + ' min'; };
const mark = text => marks.push(hms(t - T0).padStart(11) + '  ' + text);
const sum3 = E.sum3;
const val = c => c[0] + c[1] * 1.6 + c[2] * 3.2;

let reserve = [0, 0, 0];             // darauf spart der Bot gerade; Ausbau darf diese Rücklage nicht anfassen
const save = cost => { reserve = reserve.map((x, i) => Math.max(x, cost[i])); };
const free = (p, cost) => p.res.erz - cost[0] >= reserve[0] && p.res.sil - cost[1] >= reserve[1] && p.res.he3 - cost[2] >= reserve[2];
function mBuild(p, id) { const i = E.buildInfo(s, p, id); if (i.err === 'Rohstoffe fehlen') save(i.cost); else if (!i.err) E.build(s, p, id); }
function mResearch(p, id) { const i = E.researchInfo(s, p, id); if (i.err === 'Rohstoffe fehlen') save(i.cost); else if (!i.err) E.research(s, p, id); }
function ensure(p, req) {           // arbeitet auf Voraussetzungen hin; true = etwas angestoßen oder noch in Arbeit
  if (!req) return false;
  for (const id in (req.bld || {})) if ((p.bld[id] || 0) < req.bld[id]) { if (E.queuedLvl(p, id) < req.bld[id]) { if (!ensure(p, D.BLD[id].req)) mBuild(p, id); } return true; }
  for (const id in (req.tech || {})) if ((s.tech[id] || 0) < req.tech[id]) {
    const q = s.tech[id] + s.rq.filter(x => x.id === id).length;
    if (q < req.tech[id]) { if (!ensure(p, D.TECH[id].req)) mResearch(p, id); }
    return true;
  }
  return false;
}
function energyOk(p, extraUse) {
  const r = E.rates(s, p, t);
  return r.enProd - r.enUse - (extraUse || 0) >= 0;
}
function eco(p) {
  if (p.bq.length >= 2) return;
  const r = E.rates(s, p, t);
  if (r.enProd < r.enUse && !p.bq.some(q => q.id === 'solar' || q.id === 'fusion')) { E.build(s, p, 'solar'); return; }
  for (const pair of [['erz', 'erzlager'], ['sil', 'sillager'], ['he3', 'he3tank']]) if (p.res[pair[0]] > 0.85 * r.cap[pair[0]] && !p.bq.some(q => q.id === pair[1])) { E.build(s, p, pair[1]); }
  const m = p.bld.erzmine;
  const want = [];
  if (p.bld.robo < Math.floor(m / 2.5)) want.push('robo');
  if (m >= 4 && p.bld.he3 < Math.max(1, m - 3)) want.push('he3');
  if (p.bld.silmine < m - 1) want.push('silmine');
  want.push('erzmine');
  for (const id of want) {
    const info = E.buildInfo(s, p, id);
    if (info.locked) continue;
    const use = ['erzmine', 'silmine', 'he3'].indexOf(id) >= 0 ? E.bldEffect(s, p, id, info.lvl).use - E.bldEffect(s, p, id, info.lvl - 1).use : 0;
    if (use && r.enProd - r.enUse - use < 0) { if (!p.bq.some(q => q.id === 'solar')) E.build(s, p, 'solar'); return; }
    if (!info.err && free(p, info.cost)) { E.build(s, p, id); return; }
    return;   // auf das Wichtigste sparen
  }
}
function research(p) {
  if (s.rq.length || !p.bld.labor) return;
  const m = p.bld.erzmine;
  const goals = [['energie', Math.min(8, Math.floor(m / 2))], ['computer', Math.min(8, Math.floor(m / 3))], ['bergbau', Math.floor(m / 2.5)], ['antrieb', Math.min(8, Math.floor(m / 3))],
    ['panzer', Math.floor(m / 4)], ['waffen', Math.floor(m / 3.5)], ['schild', Math.floor(m / 4)], ['spio', Math.min(6, Math.floor(m / 4))], ['astro', Math.floor((m - 8) / 2)]];
  for (const g of goals) if ((s.tech[g[0]] || 0) < g[1]) { const i = E.researchInfo(s, p, g[0]); if (i.locked) { continue; } if (!i.err && free(p, i.cost)) E.research(s, p, g[0]); return; }
}
function facilities(p) {
  const m = p.bld.erzmine;
  if (p.bq.length) return;
  for (const id of [p.bld.labor < Math.floor(m / 3) ? 'labor' : null, p.bld.robo >= 2 && p.bld.werft < Math.floor(m / 3) ? 'werft' : null]) {
    if (!id) continue;
    const i = E.buildInfo(s, p, id); if (!i.err && free(p, i.cost)) E.build(s, p, id);
    return;
  }
}
function nearest(filter) {
  const home = s.planets[0]; let best = null, bd = 1e9;
  for (const k in s.npc) { const n = s.npc[k], c = k.split(':').map(Number); if (!filter(n, c)) continue; const d = E.dist([home.sys, home.pos], c); if (d < bd) { bd = d; best = c; } }
  return best;
}
function unit(p, kind, id, n) {
  const def = E.unitDef(kind, id);
  if (ensure(p, def.req)) return false;
  const have = kind === 's' ? E.countShips(s, id) : (p.def[id] || 0);
  const queued = p.sq.filter(q => q.id === id).reduce((a, q) => a + q.n - q.done, 0);
  const need = n - have - queued;
  if (need <= 0) return have >= n;
  const i = E.unitInfo(s, p, kind, id);
  if (!i.err && i.max >= 1) E.produce(s, p, kind, id, Math.min(need, i.max));
  if (i.max < need) save(i.cost);
  return false;
}
let lastRaid = 0, raidLoot = 0;
function raid(p) {
  if (t - lastRaid < 4 * MIN || E.fleetsOut(s) >= E.fleetSlots(s)) return;
  const combat = {}; for (const id of ['wespe', 'falke', 'korvette', 'kreuzer', 'dread']) if (p.ships[id]) combat[id] = p.ships[id];
  if (!Object.keys(combat).length) return;
  let best = null, bv = 0;
  for (const k in s.npc) {
    const n = s.npc[k]; if (n.k !== 'pirat') continue;
    const c = k.split(':').map(Number); if (Math.abs(c[0] - K.homeSys) > 25) continue;
    E.touchNpc(s, n, t);
    const lvl = E.npcLvl(s, n, t);
    const fc = E.forecast(s, combat, { lvl: lvl, ships: n.s, def: n.d });
    if (!fc || fc.win < 0.99 || fc.loss > 0.08) continue;
    const loot = (n.r[0] + n.r[1] + n.r[2]) * 0.5 - fc.loss * E.fleetStats(s, combat).value;
    if (loot > bv) { bv = loot; best = c; }
  }
  if (!best || bv < 3000) return;
  const ships = Object.assign({}, combat);
  for (const id of ['frachter', 'kurier']) if (p.ships[id]) ships[id] = p.ships[id];
  const r = E.sendFleet(s, p, { to: best, m: 'angriff', ships: ships });
  if (r.ok) lastRaid = t;
}
function military(p) {
  if (!p.bld.werft || p.sq.length) return;
  const eco = E.spent(s), income = E.prodPerHour(s, t).sum;
  // Abwehr bei rund 6 % des Ausbauwerts halten
  let defVal = 0; for (const id in p.def) defVal += sum3(D.DEF[id].cost) * p.def[id];
  if (defVal < eco.eco * 0.06) { const id = !E.unitInfo(s, p, 'd', 'railgun').locked ? 'railgun' : !E.unitInfo(s, p, 'd', 'pulslaser').locked ? 'pulslaser' : 'flak'; const i = E.unitInfo(s, p, 'd', id); if (!i.err) E.produce(s, p, 'd', id, Math.max(1, Math.min(i.max, Math.ceil(eco.eco * 0.01 / sum3(i.cost))))); return; }
  // Flotte bei rund 35 % des Ausbauwerts halten
  if (s.mission >= 14 && eco.mil - defVal < eco.eco * 0.35) {
    const pickShip = ['kreuzer', 'korvette', 'falke', 'wespe'].find(id => !E.unitInfo(s, p, 's', id).locked);
    const cargoNeed = E.fleetStats(s, p.ships).attack > 0 && E.fleetStats(s, p.ships).cargo < income * 0.5;
    const id = cargoNeed ? (!E.unitInfo(s, p, 's', 'frachter').locked ? 'frachter' : 'kurier') : pickShip;
    if (id) { const i = E.unitInfo(s, p, 's', id); if (!i.err) E.produce(s, p, 's', id, Math.max(1, Math.min(i.max, Math.ceil(income * 0.15 / sum3(i.cost))))); }
  }
}
function missionStep(p) {            // true = Bot spart gerade auf den Auftrag
  const ms = E.missionState(s);
  if (!ms) return false;
  if (ms.done) { E.claimMission(s, p); mark('Auftrag ' + (ms.idx + 1) + ' erledigt: ' + ms.m.t); return false; }
  const c = ms.m.c;
  switch (c[0]) {
    case 'bld': if (E.queuedLvl(p, c[1]) < c[2]) { if (!ensure(p, D.BLD[c[1]].req)) { if (['erzmine', 'silmine', 'he3'].indexOf(c[1]) >= 0 && !energyOk(p, 5)) { if (!p.bq.some(q => q.id === 'solar')) E.build(s, p, 'solar'); } else if (c[2] <= 6) mBuild(p, c[1]); else E.build(s, p, c[1]); } } return false;
    case 'tech': { const q = s.tech[c[1]] + s.rq.filter(x => x.id === c[1]).length; if (q < c[2]) { if (!ensure(p, D.TECH[c[1]].req)) mResearch(p, c[1]); } return false; }
    case 'ship': unit(p, 's', c[1], c[2]); return false;
    case 'def': unit(p, 'd', c[1], c[2]); return false;
    case 'planets': {
      if (E.maxPlanets(s) < c[1]) { ensure(p, { tech: { astro: (c[1] - 1) * 2 - 1 } }); return false; }
      if (s.fleets.some(f => f.m === 'kolonie')) return false;
      if (unit(p, 's', 'siedler', 1) && p.ships.siedler) {
        for (let d = 0; d < 5; d++) for (const sys of [K.homeSys + d, K.homeSys - d]) for (let pos = 4; pos <= 6; pos++) {
          if (sys >= 1 && E.target(s, sys, pos, t).kind === 'frei') { const r = E.sendFleet(s, p, { to: [sys, pos], m: 'kolonie', ships: { siedler: 1 } }); if (r.ok) return false; }
        }
      }
      return false;
    }
    case 'stat':
      if (c[1] === 'spied') { if (unit(p, 's', 'sonde', 1) && p.ships.sonde) { const to = nearest(n => n.k === 'pirat'); E.sendFleet(s, p, { to: to, m: 'spionage', ships: { sonde: 1 } }); } return false; }
      if (c[1] === 'won') { const a = unit(p, 's', 'wespe', 6), b = unit(p, 's', 'kurier', 2); if (a && b) raid(p); return false; }
      if (c[1] === 'recycledRuns') { if (unit(p, 's', 'berger', 1) && p.ships.berger) { let best = null, bd = 1e9; for (const k in s.debris) { const co = k.split(':').map(Number), d = E.dist([p.sys, p.pos], co); if (d < bd) { bd = d; best = co; } } if (best) E.sendFleet(s, p, { to: best, m: 'bergung', ships: { berger: p.ships.berger } }); } return false; }
      if (c[1] === 'expeditions') { if (!ensure(p, { tech: { astro: 1 } })) { const sh = {}; for (const id of ['wespe', 'falke', 'kurier']) if (p.ships[id]) sh[id] = p.ships[id]; E.sendFleet(s, p, { to: [K.homeSys + 2, 9], m: 'expedition', ships: sh }); } return false; }
      return false;
  }
  return false;
}
function expeditions(p) {
  if (E.expSlots(s) <= E.expOut(s) || E.fleetsOut(s) >= E.fleetSlots(s) - 1) return;
  const sh = {}; for (const id of ['kurier', 'frachter']) if (p.ships[id]) sh[id] = p.ships[id];
  if (Object.keys(sh).length) E.sendFleet(s, p, { to: [K.homeSys + 3, 9], m: 'expedition', ships: sh });
}
/* Laufbahn: Der Bot holt ab, was nebenbei fertig wird (Kontrakte, Tagesaufträge, Wegweiser, Erfolge), verfolgt Kontrakte aber nicht eigens.
   Einmal am Tag tauscht er den Kontrakt, an dem sich am wenigsten getan hat. So zeigt das Protokoll das Tempo ohne besonderen Eifer. */
let conLog = {}, lastGrade = 1;
function career(p) {
  let x;
  while ((x = E.contracts(s).findIndex(c => c.done)) >= 0) { const c = E.contracts(s)[x].c; conLog[c.cat] = (conLog[c.cat] || 0) + 1; if (!E.contractClaim(s, p, x).ok) break; }
  E.dailyState(s).forEach((d, i) => { if (d.done && !d.t.claimed) E.claimDaily(s, p, i); });
  for (const w of E.wayList(s)) if (w.st === 1) E.wayClaim(s, w.w.id);
  for (const a of E.achState(s)) if (a.done && !a.claimed) E.achClaim(s, a.a.id);
  if (E.swapInfo(s).free) { const cs = E.contracts(s); let worst = -1; cs.forEach((c, i) => { if (c.frac === 0 && (worst < 0 || c.c.id < cs[worst].c.id)) worst = i; }); if (worst >= 0 && cs[worst].c.id < s.q.nid - 6) E.contractSwap(s, worst); }
  const g = E.career(s);
  if (g.lvl !== lastGrade) { lastGrade = g.lvl; if (g.lvl <= 6 || g.lvl % 2 === 0) mark('Dienstgrad ' + g.lvl + ', ' + g.title); }
}
function play() {
  career(s.planets[0]);
  for (const p of s.planets) {
    if (p === s.planets[0]) {
      reserve = [0, 0, 0];
      const saving = missionStep(p);
      if (s.mission >= 14) { raid(p); if (s.mission >= 19) expeditions(p); }
      military(p);
      if (!saving) { eco(p); research(p); facilities(p); }
      else if (p.bq.length === 0) { const r = E.rates(s, p, t); if (r.enProd < r.enUse) E.build(s, p, 'solar'); else eco(p); }
    } else { eco(p); if (p.bq.length === 0 && p.bld.robo < 3) E.build(s, p, 'robo'); }
  }
}

const checkpoints = [0.25, 0.5, 1, 2, 4, 8, 12, 24, 48, 72, 120, 168, 240].filter(h => h <= HOURS);
let cp = 0, lootStat = 0;
const snapshot = h => {
  const p = s.planets[0], r = E.prodPerHour(s, t), sp = E.spent(s);
  console.log((h + ' h').padStart(6) + ' | Minen ' + [p.bld.erzmine, p.bld.silmine, p.bld.he3, p.bld.solar].join('/') + ' | Robo ' + p.bld.robo + ' Werft ' + p.bld.werft + ' Labor ' + p.bld.labor +
    ' | Förderung/h ' + E.fmt(r.sum) + ' | Punkte ' + E.points(s) + ' (Flotte ' + E.fmt(sp.mil / 1000) + ') | Planeten ' + s.planets.length + ' | Auftrag ' + (s.mission + 1) +
    ' | Beute ges. ' + E.fmt(s.stats.looted || 0) + ' | Siege ' + (s.stats.won || 0) + ' | Überfälle ab/verl. ' + (s.stats.raidsRepelled || 0) + '/' + (s.stats.raidsLost || 0) + ' | Relikte ' + s.relikte +
    ' | Dienstgrad ' + s.q.lvl + ' (' + s.q.xp + ' Verd., ' + (s.stats.contracts || 0) + ' Kontrakte)');
};
while (t - T0 < HOURS * HOUR) {
  if (MODE === 'locker') {
    // 3 Minuten aktiv, dann 20 Minuten weg; nachts (23–7 Uhr) 8 Stunden weg
    for (let i = 0; i < 36; i++) { t += 5000; E.advance(s, t); play(); }
    const hour = new Date(t).getUTCHours();
    t += (hour >= 23 || hour < 7) ? 8 * HOUR : 20 * MIN; E.advance(s, t); play();
  } else {
    t += (t - T0 < 2 * HOUR) ? 5000 : 20000; E.advance(s, t); play();
  }
  while (cp < checkpoints.length && t - T0 >= checkpoints[cp] * HOUR) snapshot(checkpoints[cp++]);
}
console.log('\nMeilensteine (' + MODE + '):\n' + marks.join('\n'));
const p = s.planets[0];
console.log('\nHeimatwelt:', JSON.stringify(p.bld), '\nForschung:', JSON.stringify(s.tech), '\nSchiffe:', JSON.stringify(p.ships), 'Abwehr:', JSON.stringify(p.def));
console.log('Nachrichten:', s.msgs.slice(0, 12).map(m => m.title).join(' | '));
console.log('Kontrakte nach Art:', JSON.stringify(conLog), '| offen:', E.contracts(s).map(c => c.c.t + ' ' + Math.round(c.frac * 100) + ' %').join(', '));
console.log('Rangliste:', E.ranking(s, t).map((r, i) => (i + 1) + '. ' + r.name + ' ' + r.pts).join(', '));
if (process.env.SAVE_OUT) { require('fs').writeFileSync(process.env.SAVE_OUT, E.serialize(s)); console.log('Spielstand geschrieben: ' + process.env.SAVE_OUT); }
