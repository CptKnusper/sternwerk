/* Sternwerk – Welt: Galaxie, KI-Gegner, Flotten, Kampf, Expeditionen, Ereignisse, Händler, Aufträge.
   Erweitert den Spielkern aus engine.js. Kein DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else factory(root.SW);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const D = E.D, K = D.K, I = E._;
  const rnd = I.rnd, rint = I.rint, pick = I.pick, clamp = I.clamp, weighted = I.weighted, hash = I.hash, mulberry = I.mulberry;
  const makePlanet = I.makePlanet, addRes = I.addRes, addUnits = I.addUnits, msg = I.msg, log = I.log, stat = I.stat, ok = I.ok, fail = I.fail;
  const HOUR = I.HOUR, MIN = I.MIN, sum3 = E.sum3;

  const key = (sys, pos) => sys + ':' + pos;
  const coord = c => '[' + c[0] + ':' + c[1] + ']';
  const copy = o => Object.assign({}, o);
  const nonZero = o => { const r = {}; for (const k in o) if (o[k] >= 1) r[k] = Math.floor(o[k]); return r; };
  const fmt = n => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  E.fmt = fmt;
  function lootText(r) {
    const parts = [];
    if (r.erz >= 1) parts.push(fmt(r.erz) + ' Erz');
    if (r.sil >= 1) parts.push(fmt(r.sil) + ' Silikat');
    if (r.he3 >= 1) parts.push(fmt(r.he3) + ' Helium-3');
    return parts.length ? parts.join(', ') : 'nichts';
  }
  E.lootText = lootText;
  E.MISSION = { ausweichen: 'Ausweichen', angriff: 'Angreifen', spionage: 'Ausspähen', transport: 'Transport', stationieren: 'Stationieren', kolonie: 'Kolonisieren', bergung: 'Bergen', expedition: 'Expedition', raid: 'Überfall', eroberung: 'Erobern' };

  /* ================= Galaxie ================= */
  function levelFor(sys, R) {
    const d = Math.abs(sys - K.homeSys);
    if (d <= 1) return 1;
    return clamp(Math.round(1 + 0.62 * d + (R() * 2.4 - 0.8)), 1, 40);
  }
  E.hooks.genGalaxy = function (s) {
    const R = mulberry(s.seed ^ 0x5bd1e995);
    const used = {}; used[key(K.homeSys, K.homePos)] = 1;
    const free = sys => { const c = []; for (let p = 1; p <= K.positions; p++) if (!used[key(sys, p)]) c.push(p); return c; };
    const take = (sys, pos) => { used[key(sys, pos)] = 1; return key(sys, pos); };
    const factions = Object.keys(D.FACTION).map(id => D.FACTION[id]);
    for (const fid in D.FACTION) {
      const F = D.FACTION[fid]; let ni = 0;
      for (let sys = F.from; sys <= F.to; sys++) {
        if (sys === F.cap[0]) s.npc[take(sys, F.cap[1])] = { k: fid === 'feste' ? 'feste' : 'reich', f: fid, l: levelFor(sys, R) + 4, n: F.capName, cap: 1, t: s.created };
        if (fid === 'feste') continue;
        const n = R() < 0.5 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const c = free(sys); if (!c.length) break;
          s.npc[take(sys, c[Math.floor(R() * c.length)])] = { k: 'reich', f: fid, l: levelFor(sys, R) + 2, n: F.prefix + ' ' + F.names[ni++ % F.names.length], cap: 0, t: s.created };
        }
      }
    }
    const usedNames = {};
    const pname = () => {
      for (let i = 0; i < 30; i++) {
        const n = D.PIRATE_A[Math.floor(R() * D.PIRATE_A.length)] + D.PIRATE_B[Math.floor(R() * D.PIRATE_B.length)];
        if (!usedNames[n]) { usedNames[n] = 1; return n; }
      }
      return 'Piratennest';
    };
    for (let sys = 1; sys <= K.systems; sys++) {
      const inEmpire = factions.some(F => sys >= F.from && sys <= F.to);
      let n = R() < 0.2 ? 0 : R() < 0.6 ? 1 : 2;
      if (inEmpire) n = Math.min(n, 1);
      if (Math.abs(sys - K.homeSys) <= 2) n = Math.max(n, 1);   // in der Nachbarschaft gibt es immer ein erstes Ziel
      if (sys === K.systems) n = 0;
      for (let i = 0; i < n; i++) {
        const c = free(sys); if (!c.length) break;
        s.npc[take(sys, c[Math.floor(R() * c.length)])] = { k: 'pirat', f: null, l: levelFor(sys, R), n: pname(), cap: 0, t: s.created };
      }
      if (R() < 0.2 && sys !== K.homeSys && sys !== K.systems) {
        const c = free(sys);
        if (c.length) s.npc[take(sys, c[Math.floor(R() * c.length)])] = { k: 'wrack', f: null, l: levelFor(sys, R), n: 'Verlassener Außenposten', cap: 0, t: s.created };
      }
      if (R() < 0.3) {
        const pos = 1 + Math.floor(R() * K.positions), m = Math.pow(1.3, levelFor(sys, R));
        s.debris[key(sys, pos)] = { erz: Math.round(3000 * m * (0.5 + R())), sil: Math.round(1800 * m * (0.5 + R())) };
      }
    }
    if (!s.debris[key(K.homeSys, 7)]) s.debris[key(K.homeSys, 7)] = { erz: 6000, sil: 3500 };
  };

  /* ================= KI-Planeten ================= */
  E.npcLvl = function (s, n, now) {
    return n.k === 'reich' ? n.l + Math.min(6, Math.floor(Math.max(0, now - s.created) / (36 * HOUR))) : n.l;
  };
  const mixFor = (table, lvl) => table.find(x => lvl <= x[0])[1];
  function allocate(budget, mix, defs, min1) {
    const o = {}; let any = false;
    for (const id in mix) { const n = Math.floor(budget * mix[id] / sum3(defs[id].cost)); if (n > 0) { o[id] = n; any = true; } }
    if (!any && min1) o[Object.keys(mix)[0]] = 1;
    return o;
  }
  E.npcTemplate = function (kind, lvl) {
    const mult = kind === 'feste' ? 2 : kind === 'reich' ? 1.3 : 1;
    const B = D.NPC.budget * Math.pow(D.NPC.budgetGrow, lvl) * mult;
    const share = kind === 'pirat' ? 0.7 : 0.5;
    const ships = allocate(B * share, mixFor(D.NPC_SHIPS, lvl), D.SHIP, true);
    const def = allocate(B * (1 - share), mixFor(D.NPC_DEF, lvl), D.DEF, false);
    if (lvl >= 19) def.kuppel = 1;
    const rm = Math.pow(D.NPC.resGrow, lvl) * (kind === 'reich' ? 1.6 : kind === 'feste' ? 3 : 1);
    return { ships: ships, def: def, res: D.NPC.res.map(x => Math.round(x * rm)), tech: Math.floor(lvl / 3), budget: B };
  };
  /* Bringt einen KI-Planeten auf den Stand von now: Rohstoffe und Truppen wachsen langsam nach. */
  function touchNpc(s, n, now) {
    const lvl = E.npcLvl(s, n, now), tpl = E.npcTemplate(n.k === 'wrack' ? 'pirat' : n.k, lvl);
    if (n.k === 'wrack') {
      if (!n.r) n.r = tpl.res.map(x => Math.round(x * 1.5));
      n.s = {}; n.d = {}; n.t = now;
      return tpl;
    }
    if (!n.r) { n.r = tpl.res.slice(); n.s = copy(tpl.ships); n.d = copy(tpl.def); n.t = now; return tpl; }
    const dt = Math.max(0, now - n.t) / HOUR;
    if (dt > 0) {
      for (let i = 0; i < 3; i++) if (n.r[i] < tpl.res[i]) n.r[i] = Math.min(tpl.res[i], n.r[i] + tpl.res[i] * dt / K.npcResRegenH);
      for (const pair of [[n.s, tpl.ships], [n.d, tpl.def]]) {
        const cur = pair[0], full = pair[1];
        for (const id in full) { const c = cur[id] || 0; if (c < full[id]) cur[id] = Math.min(full[id], c + full[id] * dt / K.npcUnitRegenH); }
      }
      n.t = now;
    }
    return tpl;
  }
  E.touchNpc = touchNpc;

  E.target = function (s, sys, pos, now) {
    const k = key(sys, pos);
    if (pos === K.deepPos) return { kind: 'tief', sys: sys, pos: pos, debris: null };
    if (pos >= K.bossPos) {                               // Bossflotte oder Schwarm der Invasion: Gegner ohne Planet
      const b = pos === K.bossPos ? (s.boss && s.boss.sys === sys ? s.boss : null) : E.hooks.foeIn ? E.hooks.foeIn(s, sys, pos) : null;
      return b ? { kind: 'npc', boss: true, inv: b.k === 'inv', sys: sys, pos: pos, npc: b, lvl: b.l, debris: null, info: null } : { kind: 'leer', sys: sys, pos: pos, debris: null, info: null };
    }
    const info = E.slotInfo(s, sys, pos), deb = s.debris[k] || null;
    const p = E.planetAt(s, sys, pos);
    if (p) return { kind: 'own', sys: sys, pos: pos, planet: p, debris: deb, info: info };
    const n = s.npc[k];
    if (n) return { kind: 'npc', sys: sys, pos: pos, npc: n, lvl: E.npcLvl(s, n, now), debris: deb, info: info };
    return { kind: 'frei', sys: sys, pos: pos, debris: deb, info: info };
  };
  E.systemView = function (s, sys, now) {
    const rows = [];
    for (let p = 1; p <= K.positions; p++) rows.push(E.target(s, sys, p, now));
    rows.push(E.target(s, sys, K.deepPos, now));
    for (let p = K.bossPos; p <= K.invPos; p++) { const t = E.target(s, sys, p, now); if (t.kind === 'npc') rows.push(t); }
    return rows;
  };
  E.missionsFor = function (s, from, t) {
    const m = [];
    if (t.kind === 'tief') m.push('expedition');
    if (t.kind === 'npc' && !t.npc.v) {                   // Tributwelten greift man nicht an
      m.push('angriff'); if (t.npc.k !== 'wrack') m.push('spionage');
      if (!t.boss && t.npc.k !== 'wrack' && !t.npc.cap) m.push('eroberung');
    }
    if (t.kind === 'own' && t.planet.id !== from.id) m.push('transport', 'stationieren');
    if (t.kind === 'frei') m.push('kolonie');
    if (t.debris) m.push('bergung');
    return m;
  };

  /* ================= Flotten ================= */
  E.fleetSlots = s => 1 + (s.tech.computer || 0);
  E.fleetsOut = s => s.fleets.filter(f => f.own === 'p').length;
  E.expSlots = s => (s.tech.astro || 0) >= 1 ? 1 + Math.floor(s.tech.astro / 4) + (E.hooks.expSlots ? E.hooks.expSlots(s) : 0) : 0;
  E.expOut = s => s.fleets.filter(f => f.own === 'p' && f.m === 'expedition').length;
  E.maxPlanets = s => Math.min(K.maxPlanets, 1 + Math.ceil((s.tech.astro || 0) / 2));
  E.countShips = function (s, id) {
    let n = 0;
    for (const p of s.planets) n += p.ships[id] || 0;
    for (const f of s.fleets) if (f.own === 'p') n += f.ships[id] || 0;
    return n;
  };
  E.fleetStats = function (s, ships) {
    let speed = Infinity, cargo = 0, fuel = 0, count = 0, value = 0, attack = 0, berg = 0;
    const sp = (1 + 0.1 * (s.tech.antrieb || 0)) * (1 + 0.08 * E.officer(s, 'navig')), cg = 1 + 0.08 * (s.tech.hyper || 0);
    for (const id in ships) {
      const n = ships[id]; if (!(n > 0)) continue;
      const d = D.SHIP[id];
      speed = Math.min(speed, d.speed * sp); cargo += d.cargo * cg * n; fuel += d.fuel * n; count += n;
      value += sum3(d.cost) * n; attack += d.a * n;
      if (id === 'berger') berg += d.cargo * cg * n;
    }
    fuel *= Math.max(0.4, 1 - 0.04 * (s.tech.treibstoff || 0));                                               // Treibstoffeffizienz
    if (ships.flagg >= 1) speed *= E.mod(s, 'flagSpeed');                                                     // Antriebsmodul des Flaggschiffs zieht die Flotte mit
    return { speed: count ? speed : 0, cargo: Math.floor(cargo), fuel: fuel, count: count, value: value, attack: attack, bergCargo: Math.floor(berg) };
  };
  E.dist = (a, b) => a[0] === b[0] ? 500 + 100 * Math.abs(a[1] - b[1]) : 2000 + 1000 * Math.abs(a[0] - b[0]);
  E.flightMs = (dist, speed) => Math.round((K.flightBase + K.flightK * Math.sqrt(dist / speed)) * 1000);
  E.fuelFor = (fuelBase, dist) => Math.ceil(fuelBase * (0.3 + dist / 15000));

  /* Prüft einen Flottenauftrag und rechnet Flugzeit, Verbrauch und Laderaum aus. Verändert nichts. */
  E.planFleet = function (s, p, o, now) {
    const ships = {}; let any = false;
    const res = { ok: true, ships: ships, cargo: { erz: 0, sil: 0, he3: 0 } };
    const bad = err => { res.ok = false; res.err = err; return res; };
    for (const id in (o.ships || {})) {
      const n = Math.floor(Number(o.ships[id]) || 0);
      if (n > 0) { if (!D.SHIP[id] || n > (p.ships[id] || 0)) return bad('So viele Schiffe stehen hier nicht'); ships[id] = n; any = true; }
    }
    const to = o.to;
    if (!(to && to[0] >= 1 && to[0] <= K.systems && to[1] >= 1 && to[1] <= K.invPos)) return bad('Das Ziel liegt außerhalb der Karte');
    const t = E.target(s, to[0], to[1], now), st = E.fleetStats(s, ships), dist = E.dist([p.sys, p.pos], to);
    if (to[1] >= K.bossPos && t.kind !== 'npc') return bad(to[1] === K.bossPos ? 'Die Bossflotte ist weitergezogen' : 'Dieser Schwarm ist zerschlagen');
    res.target = t; res.st = st; res.dist = dist; res.cap = st.cargo;
    res.dur = any ? E.flightMs(dist, st.speed) : 0; res.fuel = E.fuelFor(st.fuel, dist);
    if (any && E.hooks.flight) res.dur = E.hooks.flight(s, p, t, res.dur);     // Sprungtor
    if (o.cargo) for (const k of D.RES) res.cargo[k] = Math.max(0, Math.floor(Number(o.cargo[k]) || 0));
    if (E.missionsFor(s, p, t).indexOf(o.m) < 0) return bad('Dieser Auftrag ist für das Ziel nicht möglich');
    if (!any) return bad('Wähle mindestens ein Schiff');
    if (E.fleetsOut(s) >= E.fleetSlots(s)) return bad('Alle Flottenslots belegt. Leitrechner erforschen bringt mehr.');
    if (o.m === 'spionage') {
      if (!ships.sonde) return bad('Zum Ausspähen brauchst du Spähsonden');
      if (Object.keys(ships).length > 1) return bad('Beim Ausspähen fliegen nur Spähsonden');
    }
    if (o.m === 'kolonie') {
      if (!ships.siedler) return bad('Dafür brauchst du ein Siedlerschiff');
      const under = s.fleets.filter(f => f.own === 'p' && f.m === 'kolonie' && f.st === 'hin').length;
      if (s.planets.length + under >= E.maxPlanets(s)) return bad('Für eine weitere Kolonie fehlt Astrokartografie');
    }
    if (o.m === 'bergung' && !ships.berger) return bad('Dafür brauchst du Bergungsschiffe');
    if (o.m === 'eroberung') {
      if (!ships.siedler) return bad('Zum Erobern brauchst du ein Siedlerschiff für die Besatzung');
      const err = E.hooks.conquerCheck ? E.hooks.conquerCheck(s, t, o.mode) : 'Eroberung ist nicht möglich';
      if (err) return bad(err);
    }
    if (o.m === 'expedition') {
      if (!((s.tech.astro || 0) >= 1)) return bad('Benötigt Astrokartografie 1');
      if (E.expOut(s) >= E.expSlots(s)) return bad('Es ist schon eine Expedition unterwegs');
    }
    const c = res.cargo, total = c.erz + c.sil + c.he3;
    if (total > 0 && ['transport', 'stationieren', 'kolonie'].indexOf(o.m) < 0) return bad('Fracht geht nur bei Transport, Stationieren und Kolonisieren mit');
    if (total > st.cargo) return bad('Zu viel Fracht für den Laderaum');
    if (c.erz > p.res.erz || c.sil > p.res.sil) return bad('So viel liegt nicht im Lager');
    if (res.fuel + c.he3 > p.res.he3) return bad('Zu wenig Helium-3: Der Flug braucht ' + fmt(res.fuel));
    return res;
  };
  E.sendFleet = function (s, p, o) {
    const now = s.t, r = E.planFleet(s, p, o, now);
    if (!r.ok) return r;
    for (const id in r.ships) { p.ships[id] -= r.ships[id]; if (p.ships[id] <= 0) delete p.ships[id]; }
    p.res.he3 -= r.fuel + r.cargo.he3; p.res.erz -= r.cargo.erz; p.res.sil -= r.cargo.sil;
    const f = { id: s.nextId++, own: 'p', m: o.m, pid: p.id, from: [p.sys, p.pos], to: [o.to[0], o.to[1]], ships: r.ships, cargo: r.cargo, t0: now, t1: now + r.dur, dur: r.dur, st: 'hin' };
    if (r.target.boss) f.boss = r.target.npc.id;          // gilt genau dieser Bossflotte: Sie wartet, bis die Flotte da ist
    if (o.m === 'eroberung') f.mode = o.mode === 'kolonie' ? 'kolonie' : 'tribut';
    if (o.order) f.order = o.order;                       // Dauerauftrag, zu dem dieser Flug gehört
    s.fleets.push(f);
    if (o.m === 'expedition') stat(s, 'expeditions');
    s._dirty = true;
    return ok({ fleet: f });
  };
  E.recall = function (s, id) {
    const f = s.fleets.find(x => x.id === id && x.own === 'p');
    if (!f) return fail('Flotte nicht gefunden');
    if (f.st === 'rueck') return fail('Die Flotte ist schon auf dem Rückweg');
    f.t3 = f.st === 'hin' ? s.t + (s.t - f.t0) : s.t + f.dur;
    f.st = 'rueck'; f.rd = f.dur; f.recalled = 1; s._dirty = true;
    return ok();
  };

  function removeFleet(s, f) { s.fleets = s.fleets.filter(x => x !== f); s._dirty = true; }
  function back(s, f, T, dur) { f.st = 'rueck'; f.rd = Math.round(dur || f.dur); f.t3 = T + f.rd; s._dirty = true; }
  /* Wo eine Flotte gerade ist: 0 = am Startplaneten, 1 = am Ziel */
  E.fleetFrac = function (f, now) {
    if (f.st === 'hin') return clamp((now - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1);
    if (f.st === 'halt') return 1;
    return clamp((f.t3 - now) / Math.max(1, f.rd || f.dur), 0, 1);
  };
  /* Zeitpunkte einer Flotte: Ankunft am Ziel, Ende der Erkundung, Rückkehr (0 = kommt nicht zurück) */
  E.fleetEta = function (f) {
    if (f.own !== 'p') return { arrive: f.t1, home: 0 };
    const stays = f.m === 'stationieren' || f.m === 'kolonie';
    if (f.st === 'hin') return { arrive: f.t1, home: stays ? 0 : f.t1 + (f.m === 'expedition' ? K.expeditionHold : 0) + f.dur };
    if (f.st === 'halt') return { leave: f.t2, home: f.t2 + f.dur };
    return { home: f.t3 };
  };
  function cargoSum(f) { return f.cargo.erz + f.cargo.sil + f.cargo.he3; }
  function trimCargo(s, f) {
    const cap = E.fleetStats(s, f.ships).cargo, tot = cargoSum(f);
    if (tot > cap && tot > 0) { const k = cap / tot; for (const r of D.RES) f.cargo[r] = Math.floor(f.cargo[r] * k); }
  }
  function takeLoot(s, f, arr, share) {
    const room = Math.max(0, E.fleetStats(s, f.ships).cargo - cargoSum(f));
    const want = arr.map(x => Math.floor(x * share)), tot = want[0] + want[1] + want[2];
    const k = tot > room ? room / Math.max(1, tot) : 1, got = {};
    D.RES.forEach((r, i) => { const n = Math.floor(want[i] * k); got[r] = n; arr[i] -= n; f.cargo[r] += n; });
    return got;
  }
  function rebuildDef(before, after, share) {
    const o = {};
    for (const id in before) {
      const lost = before[id] - (after[id] || 0);
      const back2 = clamp(Math.round(lost * (share || K.defRebuild) + (E.rand() - 0.5)), 0, lost);
      o[id] = (after[id] || 0) + back2;
    }
    return o;
  }
  /* Feldreparatur: Hat die eigene Seite den Kampf überstanden, kehrt ein Teil der verlorenen Schiffe zurück.
     Ändert "after" und liefert, was repariert wurde (für den Bericht). */
  function fieldRepair(s, before, after) {
    const rate = Math.min(0.3, 0.03 * (s.tech.reparatur || 0)), got = {};
    if (!rate) return null;
    for (const id in before) {
      const lost = before[id] - (after[id] || 0), n = clamp(Math.floor(lost * rate + E.rand()), 0, lost);
      if (n > 0) { after[id] = (after[id] || 0) + n; got[id] = n; }
    }
    return Object.keys(got).length ? got : null;
  }
  E.defShare = s => Math.min(0.94, K.defRebuild + 0.03 * (s.tech.reparatur || 0));
  function addDebris(s, k, r) {
    let erz = 0, sil = 0;
    const share = Math.min(0.5, K.debrisShare + 0.02 * (s.tech.recycling || 0));                                // Trümmerverwertung
    for (const side of [r.att, r.def.ships]) for (const id in side.before) {
      const lost = side.before[id] - (side.after[id] || 0);
      if (lost > 0) { erz += D.SHIP[id].cost[0] * lost * share; sil += D.SHIP[id].cost[1] * lost * share; }
    }
    erz = Math.floor(erz); sil = Math.floor(sil);
    if (erz + sil > 0 && k) { const d = s.debris[k] || (s.debris[k] = { erz: 0, sil: 0 }); d.erz += erz; d.sil += sil; }
    return { erz: erz, sil: sil };
  }

  E.hooks.fleetEvent = function (s, f, T) {
    if (f.own === 'n') raidArrive(s, f, T);
    else if (f.st === 'hin') arrive(s, f, T);
    else if (f.st === 'halt') expedition(s, f, T);
    else home(s, f, T);
    flagCheck(s, T);
  };
  function home(s, f, T) {
    const p = E.planet(s, f.pid) || s.planets[0], tot = cargoSum(f);
    addUnits(p.ships, f.ships); addRes(p, f.cargo);
    if (!f.order) log(s, 'flotte', 'Flotte zurück auf ' + p.name + (tot >= 1 ? ' mit ' + fmt(tot) + ' Rohstoffen' : ''));
    removeFleet(s, f);
    if (E.hooks.fleetHome) E.hooks.fleetHome(s, f, T, p);
  }
  function arrive(s, f, T) {
    const tp = E.planetAt(s, f.to[0], f.to[1]);
    switch (f.m) {
      case 'transport':
        if (tp) { addRes(tp, f.cargo); log(s, 'flotte', 'Transport hat ' + tp.name + ' erreicht'); f.cargo = { erz: 0, sil: 0, he3: 0 }; }
        return back(s, f, T);
      case 'stationieren':
        if (!tp) return back(s, f, T);
        addRes(tp, f.cargo); addUnits(tp.ships, f.ships);
        log(s, 'flotte', 'Flotte auf ' + tp.name + ' stationiert');
        return removeFleet(s, f);
      case 'kolonie': return colonize(s, f, T);
      case 'spionage': return spy(s, f, T);
      case 'bergung': return salvage(s, f, T);
      case 'angriff': case 'eroberung': return attack(s, f, T);
      case 'expedition': f.st = 'halt'; f.t2 = T + K.expeditionHold; s._dirty = true; return;
    }
    back(s, f, T);
  }

  function colonize(s, f, T) {
    const t = E.target(s, f.to[0], f.to[1], T);
    if (t.kind !== 'frei' || s.planets.length >= E.maxPlanets(s) || !f.ships.siedler) {
      msg(s, 'flotte', 'Kolonisierung gescheitert', 'Der Platz ' + coord(f.to) + ' ist nicht mehr frei oder deine Astrokartografie reicht nicht für eine weitere Kolonie. Die Flotte kehrt um.');
      return back(s, f, T);
    }
    const p = makePlanet(s, 'Kolonie ' + s.planets.length, f.to[0], f.to[1], T);
    p.res = { erz: 500 + f.cargo.erz, sil: 500 + f.cargo.sil, he3: f.cargo.he3 };
    f.ships.siedler -= 1;
    addUnits(p.ships, nonZero(f.ships));
    s.planets.push(p); stat(s, 'colonies');
    msg(s, 'flotte', 'Kolonie gegründet: ' + p.name,
      'Auf ' + coord(f.to) + ' steht jetzt deine neue Kolonie: ' + t.info.typeName + ', ' + p.fields + ' Felder' + (p.trait ? ', ' + D.TRAIT[p.trait].name + ' (' + D.TRAIT[p.trait].text + ')' : '') + '. Tippe oben links auf den Planetennamen, um zu wechseln.');
    removeFleet(s, f);
  }

  function spy(s, f, T) {
    if (f.to[1] >= K.bossPos) return spyBoss(s, f, T);
    const n = s.npc[key(f.to[0], f.to[1])];
    if (!n || n.k === 'wrack') { log(s, 'flotte', 'Ausspähen ' + coord(f.to) + ': kein Ziel mehr'); return back(s, f, T); }
    touchNpc(s, n, T);
    const lvl = E.npcLvl(s, n, T), probes = f.ships.sonde || 0, npcSpio = Math.floor(lvl / 4);
    const depth = probes + (s.tech.spio || 0) - npcSpio;
    const rep = { t: T, lvl: lvl, res: n.r.map(Math.floor) };
    if (depth >= 2) rep.ships = nonZero(n.s);
    if (depth >= 3) rep.def = nonZero(n.d);
    n.spy = rep; stat(s, 'spied');
    const guarded = Object.keys(nonZero(n.s)).length > 0;
    const lost = guarded && E.rand() < clamp(0.08 * (npcSpio - (s.tech.spio || 0) + 1), 0, 0.6);
    let body = '';
    if (lost) body = 'Die Sonden wurden entdeckt und abgeschossen. Der Bericht kam noch durch.';
    else if (depth < 2) body = 'Zu Flotte und Abwehr liegen keine Daten vor. Schick mehr Sonden oder verbessere die Sensortechnik.';
    else if (depth < 3) body = 'Die Abwehr blieb verborgen. Schick mehr Sonden oder verbessere die Sensortechnik.';
    msg(s, 'spio', 'Spähbericht: ' + n.n + ' ' + coord(f.to), body, { kind: 'spy', co: f.to, name: n.n, rep: rep });
    if (lost) return removeFleet(s, f);
    back(s, f, T);
  }

  function salvage(s, f, T) {
    const k = key(f.to[0], f.to[1]), d = s.debris[k];
    const room = Math.max(0, E.fleetStats(s, f.ships).bergCargo - cargoSum(f));
    if (!d || room <= 0) { log(s, 'flotte', 'Bergung ' + coord(f.to) + ': nichts zu holen'); return back(s, f, T); }
    const tot = d.erz + d.sil, share = Math.min(1, room / Math.max(1, tot));
    const e = Math.floor(d.erz * share), si = Math.floor(d.sil * share);
    f.cargo.erz += e; f.cargo.sil += si; d.erz -= e; d.sil -= si;
    const rest = d.erz + d.sil >= 2;
    if (!rest) delete s.debris[k];
    stat(s, 'recycledRuns'); stat(s, 'recycled', e + si);
    msg(s, 'flotte', 'Trümmerfeld ' + coord(f.to) + ' abgebaut', 'Geborgen: ' + fmt(e) + ' Erz und ' + fmt(si) + ' Silikat.' + (rest ? ' Es ist noch etwas übrig.' : ''),
      f.order ? { kind: 'haul', order: f.order, got: { erz: e, sil: si, he3: 0 } } : undefined);
    back(s, f, T);
  }

  function attack(s, f, T) {
    if (f.to[1] >= K.bossPos) return attackBoss(s, f, T);
    const k = key(f.to[0], f.to[1]), n = s.npc[k], co = coord(f.to);
    if (!n || n.v) { log(s, 'flotte', 'Angriff ' + co + ': Das Ziel gibt es nicht mehr'); return back(s, f, T); }
    const tpl = touchNpc(s, n, T), lvl = E.npcLvl(s, n, T);
    if (n.k === 'wrack') {
      const got = takeLoot(s, f, n.r, 1), left = n.r[0] + n.r[1] + n.r[2];
      stat(s, 'looted', got.erz + got.sil + got.he3);
      msg(s, 'flotte', 'Außenposten geplündert ' + co, 'Niemand zu Hause. Mitgenommen: ' + lootText(got) + '.' + (left >= 3 ? ' Es liegt noch mehr dort. Bring beim nächsten Mal mehr Laderaum mit.' : ''),
        f.order ? { kind: 'haul', order: f.order, got: got } : undefined);
      if (left < 3) delete s.npc[k];
      return back(s, f, T);
    }
    const r = E.battle(own(s, f.ships), { ships: nonZero(n.s), def: nonZero(n.d), tech: { waffen: tpl.tech, schild: tpl.tech, panzer: tpl.tech } });
    const deb = addDebris(s, k, r), mine = copy(r.att.after);
    const fixed = r.winner !== 'def' ? fieldRepair(s, r.att.before, mine) : null;
    f.ships = nonZero(mine);
    n.s = copy(r.def.ships.after);
    n.d = rebuildDef(r.def.def.before, r.def.def.after);
    n.spy = null;
    const data = { kind: 'battle', co: f.to, name: n.n, lvl: lvl, r: r, debris: deb };
    if (fixed) data.fixed = fixed;
    if (f.order) data.order = f.order;                    // Flug eines Dauerauftrags (für den Schichtbericht, world2.js)
    if (r.winner === 'att') {
      data.loot = takeLoot(s, f, n.r, K.lootShare);
      n.b = (n.b || 0) + 1;
      stat(s, 'won'); stat(s, 'looted', data.loot.erz + data.loot.sil + data.loot.he3);
      s.stats.maxBeaten = Math.max(s.stats.maxBeaten || 0, lvl);
      if (n.f) { stat(s, 'won_' + n.f); if (n.cap) stat(s, 'cap_' + n.f); }
      if (lvl >= 4 && E.rand() < 0.1) { s.relikte += 1; data.relikte = 1; }
    }
    /* Eroberung: nach einem Sieg übernimmt die Besatzung des Siedlerschiffs die Welt (world2.js) */
    const conq = r.winner === 'att' && f.m === 'eroberung' && f.ships.siedler && E.hooks.conquer ? E.hooks.conquer(s, f, n, k, T, data, lvl) : null;
    if (E.hooks.afterBattle) E.hooks.afterBattle(s, { r: r, side: 'att', npc: n, key: k, f: f, T: T, data: data, lvl: lvl, conq: conq });
    const head = r.winner === 'att' ? 'Sieg: ' : r.winner === 'def' ? 'Niederlage: ' : 'Unentschieden: ';
    const body = r.winner === 'att' ? 'Beute: ' + lootText(data.loot) + '.'
      : r.winner === 'def' ? 'Deine Flotte wurde vollständig zerstört.'
      : 'Nach sechs Runden stand keine Seite als Sieger fest. Deine Flotte hat sich zurückgezogen.';
    msg(s, 'kampf', conq ? conq.title : head + n.n + ' ' + co, conq ? conq.body : body, data);
    if (n.f) retaliate(s, n, f, T, lvl);
    if (conq && conq.stay) return removeFleet(s, f);      // die Flotte bleibt auf der neuen Kolonie
    if (n.cap && n.f === 'feste' && r.winner === 'att' && !s.won) {
      s.won = true;
      msg(s, 'system', 'Die Schwarze Werft ist gefallen',
        'Der Piratenkönig ist geschlagen, der Sternenarm gehört dir. Dein Werk läuft weiter: Die Rangliste, die Imperien und der Tiefraum warten.');
    }
    if (!Object.keys(f.ships).length) return removeFleet(s, f);
    trimCargo(s, f);
    back(s, f, T);
  }

  /* ================= Kampf =================
     Bis zu 6 Runden. Jede Einheit feuert je Runde auf ein zufälliges Ziel (verteilt nach Stückzahl).
     Schilde laden jede Runde neu, ein Schuss kann höchstens ein Ziel zerstören, Salven (rf) geben Mehrfachschüsse.
     Gerechnet wird je Einheitentyp statt je Einzelschiff, damit auch Flotten mit Zehntausenden Schiffen sofort ausgewertet sind. */
  E.battle = function (att, def) {
    const side = (ships, defs, P) => {
      const list = [], t = P.tech || {}, flag = P.flag;
      const add = (src, table, isDef) => {
        for (const id in src) {
          const n = Math.floor(src[id]); if (!(n > 0)) continue;
          const d = table[id], m = d.unique && flag > 1 ? Math.pow(D.FLAG.stat, flag - 1) : 1;                 // Ausbaustufe des Flaggschiffs
          const rk = !isDef && P.vet ? P.vet[id] || 0 : 0;                                                    // Rang der Veteranen
          const ma = m * (d.unique && P.fm ? P.fm.a : 1) * (1 + D.VET.atk * rk) * (isDef ? 1 : P.atk || 1), md = m * (d.unique && P.fm ? P.fm.d : 1);
          list.push({ id: id, isDef: isDef, n0: n, n: n, A: d.a * ma * (1 + 0.1 * (t.waffen || 0)), S: d.s * md * (1 + 0.1 * (t.schild || 0)), H: d.h * md * (1 + D.VET.hull * rk) * (1 + 0.1 * (t.panzer || 0)), rf: d.rf || null, hp: 0, lead: d.unique ? 1 : 0 });
        }
      };
      add(ships || {}, D.SHIP, false);
      if (defs) add(defs, D.DEF, true);
      for (const u of list) u.hp = u.n * u.H;
      return list;
    };
    const A = side(att.ships, null, att), B = side(def.ships, def.def || {}, def);
    const alive = L => { let a = 0; for (const u of L) a += u.n; return a; };
    const lead = (L, lvl) => lvl > 0 && L.some(u => u.lead && u.n > 0) ? 1 + D.FLAG.lead * lvl : 1;         // Führung wirkt, solange das Flaggschiff steht
    const fire = (X, Y, boost) => {
      const M = alive(Y), dmg = Y.map(() => 0), shots = Y.map(() => 0);
      for (const x of X) {
        if (!x.n || x.A <= 0) continue;
        const d = x.A * boost * (0.9 + 0.2 * E.rand());
        for (let j = 0; j < Y.length; j++) {
          const y = Y[j]; if (!y.n) continue;
          if (d < 0.01 * y.S) continue;                                   // prallt am Schild ab
          const rf = x.rf ? (x.rf[y.id] || (y.isDef && x.rf._def) || 1) : 1;
          const sh = x.n * (y.n / M) * rf;
          dmg[j] += sh * Math.min(d, y.H + y.S); shots[j] += sh;
        }
      }
      return { dmg: dmg, shots: shots };
    };
    const apply = (Y, r) => {
      for (let j = 0; j < Y.length; j++) {
        const y = Y[j]; if (!y.n || !r.dmg[j]) continue;
        const hit = 1 - Math.exp(-r.shots[j] / y.n);
        const absorbed = Math.min(r.dmg[j], y.n * y.S * hit);
        y.hp -= r.dmg[j] - absorbed;
        y.n = y.hp <= 0 ? 0 : Math.min(y.n, Math.ceil(y.hp / y.H - 1e-9));
      }
    };
    const out = (L, isDef, field) => { const o = {}; for (const u of L) if (u.isDef === isDef) o[u.id] = u[field]; return o; };
    let rounds = 0;
    const steps = [];                                                   // Stand nach jeder Runde, für die Kampfanimation
    while (rounds < 6 && alive(A) > 0 && alive(B) > 0) {
      rounds++;
      const first = rounds === 1;                                         // Zielerfassung wirkt nur in der ersten Runde
      const ra = fire(A, B, (first ? 1 + 0.06 * ((att.tech || {}).ziel || 0) : 1) * lead(A, att.flag)), rb = fire(B, A, (first ? 1 + 0.06 * ((def.tech || {}).ziel || 0) : 1) * lead(B, def.flag));
      apply(B, ra); apply(A, rb);
      steps.push({ a: out(A, false, 'n'), s: out(B, false, 'n'), d: out(B, true, 'n') });
    }
    const a = alive(A), b = alive(B);
    return {
      rounds: rounds, steps: steps, winner: b === 0 ? (a > 0 ? 'att' : 'draw') : a === 0 ? 'def' : 'draw',
      att: { before: out(A, false, 'n0'), after: out(A, false, 'n') },
      def: { ships: { before: out(B, false, 'n0'), after: out(B, false, 'n') }, def: { before: out(B, true, 'n0'), after: out(B, true, 'n') } }
    };
  };
  /* Prognose aus einem Spähbericht: mehrere Probeläufe, Anteil der Siege und mittlere Verluste (in Rohstoffwert). */
  E.forecast = function (s, ships, rep) {
    if (!rep || !rep.ships || !rep.def) return null;
    const t = rep.tech != null ? rep.tech : Math.floor(rep.lvl / 3), runs = 7;
    let wins = 0, lost = 0;
    const value = E.fleetStats(s, ships).value;
    for (let i = 0; i < runs; i++) {
      const r = E.battle(own(s, ships), { ships: rep.ships, def: rep.def, tech: { waffen: t, schild: t, panzer: t } });
      if (r.winner === 'att') wins++;
      for (const id in r.att.before) lost += (r.att.before[id] - (r.att.after[id] || 0)) * sum3(D.SHIP[id].cost);
    }
    return { win: wins / runs, loss: value > 0 ? lost / runs / value : 0 };
  };

  /* Prognose für einen Angriff auf einen eigenen Planeten: Probeläufe mit dem, was beim Einschlag am Boden steht.
     away: Schiffe, die vorher ausweichen. hold: Anteil der Läufe, in denen die Verteidigung hält; cap: was der Angreifer höchstens fortträgt. */
  E.raidForecast = function (s, p, f, away) {
    const ships = {}, runs = 7;
    for (const id in p.ships) { const n = p.ships[id] - ((away && away[id]) || 0); if (n > 0) ships[id] = n; }
    let held = 0;
    for (let i = 0; i < runs; i++) if (E.battle({ ships: f.ships, tech: { waffen: f.tech, schild: f.tech, panzer: f.tech } }, own(s, ships, p.def)).winner !== 'att') held++;
    return { hold: held / runs, any: Object.keys(ships).length + Object.keys(nonZero(p.def)).length > 0, cap: Math.floor(f.budget * 0.5 * (1 - 0.15 * E.officer(s, 'wache'))) };
  };

  /* ================= Bossflotten =================
     Eine Bossflotte ist ein starker Verband ohne Heimatwelt. Sie steht auf dem Scheinplatz K.bossPos ihres Systems,
     wächst nicht nach (Schäden bleiben zwischen den Angriffen bestehen) und greift selbst niemanden an. */
  function spawnBoss(s, T) {
    const B = D.BOSS, eco = E.spent(s).eco, budget = Math.max(B.minBudget, eco * rnd(B.budget[0], B.budget[1])), fl = fleetForBudget(budget);
    const cheap = Object.keys(fl.ships).sort((a, b) => sum3(D.SHIP[a].cost) - sum3(D.SHIP[b].cost))[0];          // was der Mix übrig lässt, füllen die kleinsten Schiffe auf
    fl.ships[cheap] += Math.max(0, Math.floor((budget - E.fleetStats(s, fl.ships).value) / sum3(D.SHIP[cheap].cost)));
    const avg = Math.floor(((s.tech.waffen || 0) + (s.tech.schild || 0) + (s.tech.panzer || 0)) / 3);
    const base = pick(s.planets).sys, far = rint(4, 10);
    let dir = E.rand() < 0.75 ? 1 : -1;
    if (base + dir * far > K.systems - 1 || base + dir * far < 1) dir = -dir;
    const value = E.fleetStats(s, fl.ships).value, n = (s.stats.bossSeen || 0);
    stat(s, 'bossSeen');
    const b = s.boss = { id: s.nextId++, k: 'boss', n: B.names[(s.seed + n) % B.names.length], l: fl.lvl, sys: clamp(base + dir * far, 1, K.systems - 1), dir: dir,
      s: fl.ships, v0: value, tech: Math.min(fl.tech, avg + 2), r: [0.5, 0.35, 0.15].map(x => Math.round(value * B.loot * x)),
      born: T, until: T + B.lifeH * HOUR, moveAt: T + rnd(B.moveMin[0], B.moveMin[1]) * MIN, spy: null };
    s._dirty = true;
    msg(s, 'ereignis', 'Bossflotte gesichtet: ' + b.n,
      b.n + ' kreuzt in System ' + b.sys + ', Stufe ' + b.l + '. Der Verband zieht alle paar Minuten ein System weiter und verschwindet nach etwa ' + B.lifeH + ' Stunden. Wer ihn zerschlägt, erbeutet seine Ladung und ' + bossRelics(b) + ' Relikte. Schäden bleiben zwischen deinen Angriffen bestehen.',
      { kind: 'boss', sys: b.sys });
  }
  const bossRelics = b => 3 + Math.floor(b.l / 8);
  E.bossRelics = bossRelics;
  E.bossLeft = b => { let v = 0; for (const id in b.s) v += sum3(D.SHIP[id].cost) * b.s[id]; return b.v0 > 0 ? clamp(v / b.v0, 0, 1) : 0; };   // Anteil der Flotte, der noch steht
  function bossGone(s, T) { s.boss = null; s.timers.boss = T + rnd(D.BOSS.gapH[0], D.BOSS.gapH[1]) * HOUR; s._dirty = true; }
  function bossEvent(s, T) {
    const b = s.boss;
    if (!b) return;
    const inbound = s.fleets.filter(f => f.own === 'p' && f.boss === b.id && f.st === 'hin');
    if (inbound.length) {                                 // stellt sich dem Kampf: bleibt, bis die Angreifer da sind
      const hold = Math.max.apply(null, inbound.map(f => f.t1)) + 2 * MIN;
      if (b.moveAt <= T) b.moveAt = hold;
      if (b.until <= T) b.until = hold;
      s._dirty = true; return;
    }
    if (b.until <= T) { log(s, 'ereignis', b.n + ' hat den Sternenarm verlassen'); return bossGone(s, T); }
    if (E.rand() < 0.2) b.dir = -b.dir;
    if (b.sys + b.dir < 1 || b.sys + b.dir > K.systems - 1) b.dir = -b.dir;
    b.sys += b.dir; b.moveAt = T + rnd(D.BOSS.moveMin[0], D.BOSS.moveMin[1]) * MIN; b.spy = null; s._dirty = true;
  }
  /* Der Verband, dem eine Flotte gilt: Bossflotte oder Schwarm der Invasion (null = nicht mehr da) */
  function foeOf(s, f) {
    const b = f.to[1] === K.bossPos ? s.boss : E.hooks.foeIn ? E.hooks.foeIn(s, f.to[0], f.to[1]) : null;
    return b && b.id === f.boss && b.sys === f.to[0] ? b : null;
  }
  function spyBoss(s, f, T) {
    const b = foeOf(s, f);
    if (!b) { log(s, 'flotte', 'Ausspähen in System ' + f.to[0] + ': Der Verband ist fort'); return back(s, f, T); }
    const probes = f.ships.sonde || 0, npcSpio = Math.floor(b.l / 4), depth = probes + (s.tech.spio || 0) - npcSpio;
    const rep = { t: T, lvl: b.l, tech: b.tech, res: b.r.map(Math.floor), boss: true };
    if (depth >= 2) { rep.ships = nonZero(b.s); rep.def = {}; }
    b.spy = rep; stat(s, 'spied');
    const lost = E.rand() < clamp(0.08 * (npcSpio - (s.tech.spio || 0) + 1), 0, 0.6);
    msg(s, 'spio', 'Spähbericht: ' + b.n, lost ? 'Die Sonden wurden entdeckt und abgeschossen. Der Bericht kam noch durch.' : depth < 2 ? 'Zur Stärke des Verbands liegen keine Daten vor. Schick mehr Sonden oder verbessere die Sensortechnik.' : '',
      { kind: 'spy', co: [b.sys, f.to[1]], boss: b.id, name: b.n, rep: rep });
    if (lost) return removeFleet(s, f);
    back(s, f, T);
  }
  function attackBoss(s, f, T) {
    const b = foeOf(s, f);
    if (!b) { log(s, 'flotte', 'Angriff in System ' + f.to[0] + ': Der Verband ist fort'); return back(s, f, T); }
    const r = E.battle(own(s, f.ships), { ships: nonZero(b.s), def: {}, tech: { waffen: b.tech, schild: b.tech, panzer: b.tech } });
    const dco = [b.sys, 1 + (b.id + b.sys) % K.positions];              // die Trümmer treiben zu einem Planetenplatz des Systems
    const deb = addDebris(s, key(dco[0], dco[1]), r), mine = copy(r.att.after);
    const fixed = r.winner !== 'def' ? fieldRepair(s, r.att.before, mine) : null;
    f.ships = nonZero(mine); b.s = nonZero(r.def.ships.after); b.spy = null;
    const data = { kind: 'battle', exp: true, boss: b.id, co: [b.sys, f.to[1]], dco: dco, name: b.n, lvl: b.l, r: r, debris: deb };
    if (fixed) data.fixed = fixed;
    if (b.k === 'inv') data.inv = true;
    let body;
    if (r.winner === 'att') {
      data.loot = takeLoot(s, f, b.r, 1); data.relikte = b.k === 'inv' ? b.rel : bossRelics(b); s.relikte += data.relikte;
      stat(s, 'won'); stat(s, b.k === 'inv' ? 'invKills' : 'bossKills'); stat(s, 'looted', data.loot.erz + data.loot.sil + data.loot.he3);
      body = 'Der Verband ist zerschlagen. Beute: ' + lootText(data.loot) + ' und ' + data.relikte + ' Relikte.';
      if (b.k === 'inv') E.hooks.foeDead(s, b, T, data); else bossGone(s, T);
    } else {
      const left = Math.round(E.bossLeft(b) * 100);
      body = (r.winner === 'def' ? 'Deine Flotte wurde vollständig zerstört.' : 'Nach sechs Runden hat sich deine Flotte zurückgezogen.') + ' Vom Verband stehen noch ' + left + ' %, und der Schaden bleibt bestehen.';
    }
    if (E.hooks.afterBattle) E.hooks.afterBattle(s, { r: r, side: 'att', f: f, T: T, data: data, foe: b, lvl: b.l });
    msg(s, 'kampf', (r.winner === 'att' ? 'Sieg: ' : r.winner === 'def' ? 'Niederlage: ' : 'Unentschieden: ') + b.n, data.note ? body + ' ' + data.note : body, data);
    if (!Object.keys(f.ships).length) return removeFleet(s, f);
    trimCargo(s, f);
    back(s, f, T);
  }

  /* ================= Flaggschiff =================
     Ein einziges Schiff des Typs "flagg". s.flag hält Namen, Stufe und Zustand: bau (entsteht), ok, repair (wird geborgen). */
  const own = (s, ships, defs) => {                      // eigene Seite im Kampf: Forschung, Flaggschiff und was die Erweiterungen beisteuern
    const o = { ships: ships, tech: s.tech, flag: E.flagLvl(s) };
    if (defs) o.def = defs;
    return E.hooks.own ? E.hooks.own(s, o) : o;
  };
  E.ownSide = own;
  E.flagLvl = s => s.flag ? s.flag.lvl : 0;
  E.flagStats = function (s, lvl) {
    const d = D.SHIP.flagg, m = Math.pow(D.FLAG.stat, Math.max(0, lvl - 1)), t = s.tech;
    return { a: d.a * m * (1 + 0.1 * (t.waffen || 0)), s: d.s * m * (1 + 0.1 * (t.schild || 0)), h: d.h * m * (1 + 0.1 * (t.panzer || 0)), lead: Math.round(D.FLAG.lead * lvl * 100) };
  };
  E.flagWhere = function (s) {
    for (const p of s.planets) if (p.ships.flagg >= 1) return { planet: p };
    for (const f of s.fleets) if (f.own === 'p' && f.ships.flagg >= 1) return { fleet: f };
    return null;
  };
  E.flagBuildTime = (s, p) => Math.max(5 * MIN, Math.round(E.unitTime(D.SHIP.flagg, p, s) * 3));
  /* Zustand für die Oberfläche: was als Nächstes geht, was es kostet und was dem im Weg steht */
  E.flagInfo = function (s, p) {
    const F = s.flag, def = D.SHIP.flagg;
    if (!F) {
      const miss = E.reqMissing(s, p, def.req);
      return { state: 'none', cost: def.cost, time: E.flagBuildTime(s, p), miss: miss, locked: miss.length > 0, err: miss.length ? 'Benötigt ' + miss.join(', ') : !E.afford(p, def.cost) ? 'Rohstoffe fehlen' : null };
    }
    const o = { state: F.st, name: F.name, lvl: F.lvl, max: D.FLAG.max, until: F.until || 0, where: F.st === 'ok' ? E.flagWhere(s) : null, cost: null, err: null };
    if (F.lvl < D.FLAG.max) {
      o.cost = E.flagCost(F.lvl + 1);
      o.err = F.st === 'bau' ? 'Noch im Bau' : F.st === 'repair' ? 'Wird gerade geborgen' : !(p.ships.flagg >= 1) ? 'Liegt nicht auf ' + p.name
        : (p.bld.werft || 0) < def.req.bld.werft ? 'Benötigt Raumwerft ' + def.req.bld.werft + ' auf ' + p.name : !E.afford(p, o.cost) ? 'Rohstoffe fehlen' : null;
    }
    return o;
  };
  E.flagBuild = function (s, p) {
    if (s.flag) return fail('Du hast schon ein Flaggschiff');
    const i = E.flagInfo(s, p);
    if (i.err) return fail(i.err);
    I.pay(p, i.cost);
    s.flag = { name: D.FLAG.names[s.seed % D.FLAG.names.length], lvl: 1, st: 'bau', until: s.t + i.time, pid: p.id };
    s._dirty = true;
    return ok({ time: i.time });
  };
  E.flagUpgrade = function (s, p) {
    const F = s.flag;
    if (!F) return fail('Du hast noch kein Flaggschiff');
    if (F.lvl >= D.FLAG.max) return fail('Höchststufe erreicht');
    const i = E.flagInfo(s, p);
    if (i.err) return fail(i.err);
    I.pay(p, i.cost); F.lvl++; s._dirty = true;
    return ok({ lvl: F.lvl });
  };
  /* Bau oder Bergung für Relikte sofort abschließen (derselbe Preis wie bei Gebäuden und Forschung) */
  E.flagSpeed = function (s) {
    const F = s.flag;
    if (!F || !F.until || F.until <= s.t) return fail('Nichts in Arbeit');
    const c = E.speedCost(F.until - s.t);
    if (s.relikte < c) return fail('Zu wenig Relikte');
    s.relikte -= c; F.until = s.t;
    E.advance(s, s.t + 1);
    return ok();
  };
  E.flagRename = function (s, name) {
    const v = String(name || '').trim().slice(0, 22);
    if (!s.flag || !v) return fail('Name fehlt');
    s.flag.name = v; s._dirty = true;
    return ok();
  };
  /* Steht das Flaggschiff nirgends mehr, ist es gefallen: Das Wrack wird geborgen und auf der Heimatwelt wieder aufgebaut. */
  function flagCheck(s, T) {
    const F = s.flag;
    if (!F || F.st !== 'ok' || E.countShips(s, 'flagg') >= 1) return;
    const mins = D.FLAG.repairMin[0] + D.FLAG.repairMin[1] * F.lvl;
    F.st = 'repair'; F.until = T + mins * MIN; s._dirty = true;
    msg(s, 'flotte', 'Flaggschiff gefallen: ' + F.name,
      'Die ' + F.name + ' ist im Gefecht gefallen. Bergungstrupps schleppen das Wrack zur Heimatwelt, in ' + mins + ' Minuten ist sie wieder einsatzbereit. Ihre Ausbaustufe bleibt erhalten.');
  }
  function flagReady(s, T) {
    const F = s.flag;
    if (!F) return;
    const built = F.st === 'bau', p = (built && E.planet(s, F.pid)) || s.planets[0];
    p.ships.flagg = 1; F.st = 'ok'; F.until = 0; delete F.pid; s._dirty = true;
    if (built) { stat(s, 'built_flagg'); log(s, 'bau', 'Flaggschiff ' + F.name + ' in Dienst gestellt' + (s.planets.length > 1 ? ' (' + p.name + ')' : '')); }
    else log(s, 'flotte', 'Flaggschiff ' + F.name + ' ist wieder einsatzbereit');
  }
  /* Zusätzliche Zeitpunkte für die Zeitrechnung in engine.js */
  E.hooks.events = function (s, cand) {
    if (s.timers.boss) cand(s.timers.boss, T => E.hooks.timer(s, 'boss', T));
    if (s.boss) cand(Math.min(s.boss.moveAt, s.boss.until), T => bossEvent(s, T));
    if (s.flag && s.flag.until) cand(s.flag.until, T => flagReady(s, T));
  };

  /* ================= Überfälle auf den Spieler ================= */
  function fleetForBudget(budget) {
    const lvl = clamp(Math.round(Math.log(Math.max(1, budget / (D.NPC.budget * 0.7))) / Math.log(D.NPC.budgetGrow)), 1, 32);
    const mix = mixFor(D.NPC_SHIPS, lvl), ships = {};
    let any = false;
    for (const id in mix) { const c = Math.floor(budget * mix[id] / sum3(D.SHIP[id].cost)); if (c > 0) { ships[id] = c; any = true; } }
    if (!any) ships.wespe = Math.max(1, Math.floor(budget / sum3(D.SHIP.wespe.cost)));
    return { ships: ships, lvl: lvl, tech: Math.floor(lvl / 3) };
  }
  E.fleetForBudget = fleetForBudget;
  function raidOrigin(s, p) {            // das nächstgelegene Piratennest in einem anderen System
    let best = null, bd = 1e9;
    for (const k in s.npc) {
      if (s.npc[k].k !== 'pirat' || s.npc[k].v) continue;
      const c = k.split(':').map(Number), d = Math.abs(c[0] - p.sys);
      if (d > 0 && d < bd) { bd = d; best = c; }
    }
    return best || [Math.min(K.systems, p.sys + 3), 1];
  }
  function spawnRaid(s, T, o) {
    const fl = fleetForBudget(o.budget), p = o.target, from = o.from || raidOrigin(s, p);
    o.delay += Math.min(10, s.tech.radar || 0) * 2 * MIN;                 // Tiefenradar: Angreifer werden früher entdeckt
    o.delay += E.hooks.raidDelay ? E.hooks.raidDelay(s) : 0;              // Tiefraumohr. Muss vor dem Start der Flotte stehen: Sonst nennt die Meldung eine Frist, die der Angriff nicht einhält.
    const fid = s.nextId++;
    s.fleets.push({ id: fid, own: 'n', m: 'raid', src: o.src || 'pirat', tpid: p.id, from: from, to: [p.sys, p.pos], ships: fl.ships, tech: fl.tech, budget: o.budget, t0: T, t1: T + Math.round(o.delay), st: 'hin' });
    const who = D.FACTION[o.src] ? 'Eine Flotte ' + D.FACTION[o.src].adj : o.src === 'inv' ? 'Ein Verband der Stillen' : 'Eine Piratenflotte';
    msg(s, 'alarm', 'Angriff auf ' + p.name + ' im Anflug',
      who + ' aus System ' + from[0] + ' hält auf ' + p.name + ' ' + coord([p.sys, p.pos]) + ' zu und trifft in etwa ' + Math.round(o.delay / MIN) + ' Minuten ein. Angreifer erbeuten bis zur Hälfte der Rohstoffe im Lager. Die rote Leiste oben zeigt die Lage: Dort kannst du mit Schiffen und Fracht ausweichen. Sonst gib die Rohstoffe vorher aus oder verstärke die Abwehr.', { kind: 'raid', pid: p.id, fid: fid });
  }
  function retaliate(s, n, f, T, lvl) {
    s.hostility[n.f] = Math.min(5, (s.hostility[n.f] || 0) + 1);
    if (s.settings.raids === 'aus') return;
    if (E.rand() > 0.35 + 0.1 * s.hostility[n.f]) return;
    if (s.fleets.some(x => x.own === 'n' && x.src === n.f)) return;
    const eco = E.spent(s).eco;
    const budget = Math.min(E.npcTemplate(n.k, lvl).budget * 0.4, Math.max(6000, eco * 0.12 * (1 + 0.15 * s.hostility[n.f])));
    spawnRaid(s, T, { budget: budget, src: n.f, from: [f.to[0], f.to[1]], target: E.planet(s, f.pid) || s.planets[0], delay: rnd(15, 30) * MIN });
  }
  function raidArrive(s, f, T) {
    const p = E.planet(s, f.tpid);
    removeFleet(s, f);
    if (!p) return;
    const who = D.FACTION[f.src] ? D.FACTION[f.src].name : f.src === 'inv' ? D.INV.name : 'Piraten';
    const r = E.battle({ ships: f.ships, tech: { waffen: f.tech, schild: f.tech, panzer: f.tech } }, own(s, p.ships, p.def));
    const fought = Object.keys(r.def.ships.before).length + Object.keys(r.def.def.before).length > 0;
    const deb = addDebris(s, key(p.sys, p.pos), r), mine = copy(r.def.ships.after);
    const fixed = r.winner !== 'att' ? fieldRepair(s, r.def.ships.before, mine) : null;
    p.ships = nonZero(mine);
    p.def = nonZero(rebuildDef(r.def.def.before, r.def.def.after, E.defShare(s)));
    const data = { kind: 'battle', defend: true, co: [p.sys, p.pos], name: who, r: r, debris: deb };
    if (fixed) data.fixed = fixed;
    if (f.src === 'inv') data.inv = true;
    if (E.hooks.afterBattle) E.hooks.afterBattle(s, { r: r, side: 'def', f: f, T: T, data: data, planet: p });
    let title, body;
    if (r.winner === 'att') {
      const want = D.RES.map(k => p.res[k] * K.lootShare), tot = want[0] + want[1] + want[2];
      const k = (tot > f.budget * 0.5 ? f.budget * 0.5 / tot : 1) * (1 - 0.15 * E.officer(s, 'wache')), loot = {};      // Wachkommandant drückt die Beute
      D.RES.forEach((res, i) => { loot[res] = Math.floor(want[i] * k); p.res[res] -= loot[res]; });
      data.loot = loot; stat(s, 'raidsLost');
      title = 'Geplündert: ' + p.name;
      body = (fought ? 'Deine Verteidiger wurden überrannt. ' : 'Niemand hat sich gewehrt. ') + who + ' erbeuten ' + lootText(loot) + '. Zerstörte Anlagen werden zum Teil automatisch repariert.';
    } else {
      stat(s, 'raidsRepelled');
      title = 'Angriff abgewehrt: ' + p.name;
      body = who + ' sind an deiner Verteidigung gescheitert.' + (data.debris.erz + data.debris.sil > 0 ? ' Über dem Planeten treibt jetzt ein Trümmerfeld.' : '');
    }
    /* Die Warnung „im Anflug“ hat ausgedient, sobald der Bericht da ist: Zwei Nachrichten für einen Überfall sind eine zu viel.
       Warnungen aus älteren Spielständen kennen ihre Flotte nicht; sie gehen, wenn auf den Planeten sonst nichts mehr zuläuft. */
    const more = s.fleets.some(x => x.own === 'n' && x.st === 'hin' && x.tpid === p.id);
    s.msgs = s.msgs.filter(m => !(m.data && m.data.kind === 'raid' && (m.data.fid === f.id || (m.data.fid == null && m.data.pid === p.id && !more))));
    msg(s, 'kampf', title, body, data);
  }

  /* ================= Expeditionen ================= */
  function prodPerHour(s, T) {
    const o = { erz: 0, sil: 0, he3: 0, sum: 0 };
    for (const p of s.planets) { const r = E.rates(s, p, T); o.erz += r.prod.erz; o.sil += r.prod.sil; o.he3 += Math.max(0, r.prod.he3); }
    o.sum = o.erz + o.sil + o.he3;
    return o;
  }
  E.prodPerHour = prodPerHour;
  /* Gegner im Tiefraum fliegen dieselben Schiffsklassen wie die Expedition, nur weniger davon.
     So bleibt ein Hinterhalt auf jeder Ausbaustufe ein Kampf auf Augenhöhe. */
  function ambushFleet(ships, value, factor) {
    const o = {}; let any = false;
    for (const id in ships) if (D.SHIP[id].a >= 40 && id !== 'siedler' && !D.SHIP[id].unique) { const n = Math.round(ships[id] * factor); if (n > 0) { o[id] = n; any = true; } }
    if (!any) o.wespe = Math.max(1, Math.round(value * factor * 0.25 / sum3(D.SHIP.wespe.cost)));
    return o;
  }
  function expedition(s, f, T) {
    const co = coord(f.to), st = E.fleetStats(s, f.ships), depth = Math.abs(f.to[0] - K.homeSys);
    const X = Math.max(4000, prodPerHour(s, T).sum * 0.6) * (1 + depth / 25) * E.mod(s, 'exp');
    const o = weighted(D.EXPEDITION.filter(x => !(x[0] === 'haendler' && s.trader)));
    const room = () => Math.max(0, E.fleetStats(s, f.ships).cargo - cargoSum(f));
    const data = { kind: 'exp', co: f.to };
    let title = 'Expedition ' + co, body = '', ret = f.dur, type = 'expedition';
    switch (o) {
      case 'fund': {
        const amt = Math.min(room(), X * rnd(0.6, 2));
        const w = [rnd(0.3, 0.6), rnd(0.2, 0.4), rnd(0.05, 0.2)], ws = w[0] + w[1] + w[2];
        const got = { erz: Math.floor(amt * w[0] / ws), sil: Math.floor(amt * w[1] / ws), he3: Math.floor(amt * w[2] / ws) };
        for (const r of D.RES) f.cargo[r] += got[r];
        data.got = got;
        body = amt < 1 ? 'Die Flotte hat ein altes Depot gefunden, hatte aber keinen Laderaum frei. Nimm beim nächsten Mal Frachter mit.'
          : 'Die Flotte hat ein altes Depot aufgespürt und verladen: ' + lootText(got) + '.';
        break;
      }
      case 'relikte': {
        const n = 1 + (E.rand() < 0.4 ? 1 : 0) + (depth > 20 && E.rand() < 0.5 ? 1 : 0);
        s.relikte += n; data.relikte = n;
        body = 'In einer Ruine lag etwas, das nicht von Menschen stammt: ' + n + (n === 1 ? ' Relikt.' : ' Relikte.');
        break;
      }
      case 'wrack': {
        const origin = E.planet(s, f.pid) || s.planets[0];
        const cands = D.SHIP_ORDER.filter(id => ['siedler', 'titan', 'sonde'].indexOf(id) < 0 && !D.SHIP[id].unique && E.reqMissing(s, origin, D.SHIP[id].req).length === 0);
        const id = cands.length ? pick(cands) : 'kurier';
        const n = Math.max(1, Math.floor(X * rnd(0.4, 0.9) / sum3(D.SHIP[id].cost)));
        f.ships[id] = (f.ships[id] || 0) + n; data.ships = {}; data.ships[id] = n;
        body = 'Verlassene Schiffe trieben im Dunkeln. Die Crew hat ' + n + '× ' + D.SHIP[id].name + ' wieder flottgemacht.';
        break;
      }
      case 'nichts': body = pick(D.EXP_NICHTS); break;
      case 'piraten': case 'fremde': {
        const strong = o === 'fremde';
        const enemy = ambushFleet(f.ships, st.value, strong ? rnd(0.7, 1.1) : rnd(0.25, 0.55));
        const avg = Math.floor(((s.tech.waffen || 0) + (s.tech.schild || 0) + (s.tech.panzer || 0)) / 3);
        const tech = Math.max(0, avg - 1) + (strong ? 2 : 0);
        const r = E.battle(own(s, f.ships), { ships: enemy, def: {}, tech: { waffen: tech, schild: tech, panzer: tech } });
        f.ships = nonZero(r.att.after);
        data.kind = 'battle'; data.r = r; data.exp = true; data.name = strong ? 'Fremde Wächter' : 'Piratenhinterhalt';
        if (E.hooks.afterBattle) E.hooks.afterBattle(s, { r: r, side: 'att', f: f, T: T, data: data, exp: strong ? 'fremde' : 'piraten', depth: depth });
        type = 'kampf';
        title = (strong ? 'Fremde Wächter' : 'Hinterhalt') + ' bei Expedition ' + co;
        if (r.winner === 'att') {
          const amt = Math.min(room(), X * rnd(0.3, 0.7));
          const got = { erz: Math.floor(amt * 0.55), sil: Math.floor(amt * 0.35), he3: Math.floor(amt * 0.1) };
          for (const k of D.RES) f.cargo[k] += got[k];
          data.loot = got; stat(s, 'won');
          if (strong && E.rand() < 0.5) { s.relikte += 2; data.relikte = 2; }
          body = (strong ? 'Fremde Schiffe haben die Flotte gestellt und verloren.' : 'Piraten haben der Flotte aufgelauert und den Kürzeren gezogen.') + ' Aus den Wracks geborgen: ' + lootText(got) + '.';
        } else if (r.winner === 'def') body = strong ? 'Fremde Schiffe haben die Flotte gestellt. Niemand ist zurückgekehrt.' : 'Piraten haben der Flotte aufgelauert. Niemand ist zurückgekehrt.';
        else body = 'Nach hartem Gefecht konnte sich die Flotte absetzen.';
        break;
      }
      case 'abkuerzung': ret = f.dur * 0.4; body = 'Nichts gefunden, aber ein Gravitationsstrom trägt die Flotte deutlich schneller heim.'; break;
      case 'verzoegerung': ret = f.dur * 1.8; body = 'Ein Ionensturm hat die Navigation lahmgelegt. Der Rückflug dauert deutlich länger.'; break;
      case 'haendler': spawnTrader(s, T); body = 'Die Flotte ist einem Wanderhändler begegnet. Er hat angedockt und bleibt 45 Minuten (Mehr → Händler).'; break;
      case 'anomalie': {
        const lost = {};
        for (const id in f.ships) { const n = Math.floor(f.ships[id] * rnd(0.2, 0.35)); if (n > 0) { lost[id] = n; f.ships[id] -= n; } }
        f.ships = nonZero(f.ships); data.lost = lost;
        body = Object.keys(lost).length ? 'Eine Gravitationsanomalie hat einen Teil der Flotte zerrissen.' : 'Eine Gravitationsanomalie hat die Flotte durchgeschüttelt. Alle Schiffe sind heil geblieben.';
        break;
      }
    }
    msg(s, type, title, body, data);
    if (!Object.keys(f.ships).length) return removeFleet(s, f);
    trimCargo(s, f);
    back(s, f, T, ret);
  }

  /* ================= Zufallsereignisse & Händler ================= */
  function niceRound(x) { const m = Math.pow(10, Math.max(2, Math.floor(Math.log10(Math.max(1, x))) - 1)); return Math.max(m, Math.round(x / m) * m); }
  function spawnTrader(s, T) {
    const P = prodPerHour(s, T), offers = [];
    offers.push({ id: 1, t: '2 Relikte', d: 'Fundstücke aus dem Tiefraum.', pay: { erz: niceRound(Math.max(4000, P.erz * 1.2)) }, get: { relikte: 2 } });
    let best = null, yard = s.planets[0];
    for (const p of s.planets) if ((p.bld.werft || 0) > (yard.bld.werft || 0)) yard = p;
    for (const id of ['dread', 'kreuzer', 'korvette', 'falke', 'wespe']) if (!E.reqMissing(s, yard, D.SHIP[id].req).length) { best = id; break; }
    if (best) {
      const d = D.SHIP[best], n = clamp(Math.round(P.sum * 1.2 / sum3(d.cost)), 2, 80), get = { ships: {} };
      get.ships[best] = n;
      offers.push({ id: 2, t: n + '× ' + d.name, d: 'Gebrauchte Schiffe, ein Drittel unter Werftpreis. Sofort einsatzbereit.',
        pay: { erz: niceRound(d.cost[0] * n * 0.65), sil: niceRound(d.cost[1] * n * 0.65) }, get: get });
    } else {
      const a = niceRound(Math.max(1500, P.sil * 1.5));
      offers.push({ id: 2, t: fmt(a * 2.2) + ' Erz', d: 'Der Händler braucht dringend Silikat und zahlt gut.', pay: { sil: a }, get: { erz: Math.round(a * 2.2) } });
    }
    offers.push({ id: 3, t: 'Rohstoffkiste', d: 'Volle Container gegen Relikte.', pay: { relikte: 3 },
      get: { erz: niceRound(Math.max(6000, P.erz * 2.5)), sil: niceRound(Math.max(4000, P.sil * 2.5)), he3: niceRound(Math.max(1500, P.he3 * 2.5)) } });
    s.trader = { until: T + 45 * MIN, offers: offers };
    s._dirty = true;
  }
  E.traderBuy = function (s, p, id) {
    const t = s.trader;
    if (!t || t.until <= s.t) return fail('Der Händler ist weitergezogen');
    const o = t.offers.find(x => x.id === id);
    if (!o || o.used) return fail('Das Angebot gibt es nicht mehr');
    if ((o.pay.relikte || 0) > s.relikte) return fail('Zu wenig Relikte');
    for (const k of D.RES) if ((o.pay[k] || 0) > p.res[k]) return fail('Auf ' + p.name + ' fehlen Rohstoffe');
    for (const k of D.RES) p.res[k] -= o.pay[k] || 0;
    s.relikte -= o.pay.relikte || 0;
    give(s, p, o.get);
    o.used = true; stat(s, 'traderDeals'); s._dirty = true;
    return ok();
  };
  function give(s, p, r) {
    addRes(p, r);
    if (r.relikte) s.relikte += r.relikte;
    if (r.ships) addUnits(p.ships, r.ships);
  }
  function randomEvent(s, T) {
    const e = weighted(D.EVENTS.filter(x => !(x.id === 'haendler' && s.trader)).map(x => [x, x.w]));
    const p = pick(s.planets);
    if (e.key) {
      s.boosts.push({ key: e.key, mult: e.mult, pid: e.global ? null : p.id, until: T + e.mins * MIN, t: e.t });
      msg(s, 'ereignis', e.t, e.d.replace('{p}', p.name));
    } else if (e.id === 'meteor') {
      const r = E.rates(s, p, T), k = key(p.sys, p.pos), d = s.debris[k] || (s.debris[k] = { erz: 0, sil: 0 });
      d.erz += Math.round(Math.max(1500, r.prod.erz * rnd(0.8, 1.6)));
      d.sil += Math.round(Math.max(900, r.prod.sil * rnd(0.8, 1.6)));
      msg(s, 'ereignis', e.t, e.d.replace('{p}', p.name));
    } else if (e.id === 'haendler') {
      spawnTrader(s, T);
      s.trader.mid = msg(s, 'ereignis', e.t, e.d).id;      // solange er am Dock liegt, bleibt seine Meldung einzeln stehen (Schichtbericht, world2.js)
    }
  }
  E.hooks.timer = function (s, name, T) {
    if (name === 'event') { s.timers.event = T + rnd(50, 110) * MIN; randomEvent(s, T); return; }
    if (name === 'boss') {
      s.timers.boss = 0;
      if (s.boss) return;
      if (s._catch && s._catch.now - T > D.BOSS.lifeH * HOUR) { s.timers.boss = T + rnd(D.BOSS.gapH[0], D.BOSS.gapH[1]) * HOUR; return; }   // wäre bei der Rückkehr längst wieder fort
      return spawnBoss(s, T);
    }
    if (name === 'raid') {
      const hard = s.settings.raids === 'hart';
      s.timers.raid = T + (hard ? rnd(2, 4) : rnd(4, 8)) * HOUR;
      if (s.settings.raids === 'aus') return;
      if (s._catch) { if (s._catch.raids >= s._catch.limit) return; s._catch.raids++; }
      const budget = Math.max(6000, E.spent(s).eco * 0.08 * rnd(0.7, 1.3) * (hard ? 1.8 : 1));
      let tgt = s.planets[0], best = -1;
      for (const p of s.planets) { const v = p.res.erz + p.res.sil * 1.6 + p.res.he3 * 3.2; if (v > best) { best = v; tgt = p; } }
      spawnRaid(s, T, { budget: budget, target: tgt, delay: rnd(8, 12) * MIN });
    }
  };

  /* ================= Rohstoffbörse ================= */
  E.marketMult = function (s, res, now) { return 0.8 + 0.45 * hash(s.seed, Math.floor(now / (30 * MIN)), D.RES.indexOf(res), 7); };
  E.marketFee = s => K.marketFee * E.mod(s, 'fee');      // Handelsvertrag mit der Zinnober-Liga senkt die Gebühr
  E.marketRate = function (s, from, to, now) {
    const v = K.resValue;
    return (v[from] * E.marketMult(s, from, now)) / (v[to] * E.marketMult(s, to, now)) * (1 - E.marketFee(s));
  };
  /* Die Börse nimmt nur begrenzt ab: ein Kontingent im Wert der Förderung einiger Stunden, das sich über den Tag wieder füllt.
     Zum Tauschen von Überschüssen reicht das immer. Aber wer bei guten Kursen hin- und hertauscht, vermehrt seinen Bestand nicht mehr ohne Grenze:
     Der Gewinn hängt jetzt an der Förderung und nicht am Lagerbestand. Gerechnet wird in Erz-Wert (K.resValue). */
  E.marketCap = function (s, now) {
    let v = 0;
    for (const p of s.planets) { const r = E.rates(s, p, now).prod; for (const k of D.RES) v += Math.max(0, r[k]) * K.resValue[k]; }
    return Math.max(K.marketMin, Math.floor(v * K.marketHours));
  };
  E.marketInfo = function (s, from, now) {
    const cap = E.marketCap(s, now), m = s.mkt, left = !m ? cap : clamp(m.v + cap * Math.max(0, now - m.t) / (K.marketRefillH * HOUR), 0, cap), v = K.resValue[from] || 1;
    return { cap: cap, left: left, max: Math.floor(left / v), capRes: Math.floor(cap / v), fullIn: left >= cap ? 0 : (cap - left) / cap * K.marketRefillH * HOUR };
  };
  E.trade = function (s, p, from, to, amt) {
    amt = Math.floor(Number(amt) || 0);
    if (from === to || D.RES.indexOf(from) < 0 || D.RES.indexOf(to) < 0) return fail('Wähle zwei verschiedene Rohstoffe');
    if (amt < 1) return fail('Menge fehlt');
    if (amt > p.res[from]) return fail('So viel ' + D.RES_NAME[from] + ' liegt nicht im Lager');
    const mi = E.marketInfo(s, from, s.t);
    if (amt > mi.max) return fail(mi.max < 1 ? 'Die Börse nimmt gerade nichts mehr ab. Das Kontingent füllt sich laufend wieder.' : 'Die Börse nimmt gerade nur ' + fmt(mi.max) + ' ' + D.RES_NAME[from] + ' ab');
    const got = Math.floor(amt * E.marketRate(s, from, to, s.t));
    if (got < 1) return fail('Die Menge ist zu klein');
    p.res[from] -= amt; p.res[to] += got; stat(s, 'trades'); s._dirty = true;
    s.mkt = { v: Math.max(0, mi.left - amt * K.resValue[from]), t: s.t };
    return ok({ got: got });
  };

  /* ================= Aufträge ================= */
  E.missionState = function (s) {
    const m = D.MISSIONS[s.mission];
    if (!m) return null;
    const c = m.c;
    let cur = 0, need = c[0] === 'planets' ? c[1] : c[2];
    switch (c[0]) {
      case 'bld': cur = Math.max.apply(null, s.planets.map(p => p.bld[c[1]] || 0)); break;
      case 'tech': cur = s.tech[c[1]] || 0; break;
      case 'ship': cur = Math.max(E.countShips(s, c[1]), s.stats['built_' + c[1]] || 0); break;
      case 'def': cur = Math.max(s.planets.reduce((a, p) => a + (p.def[c[1]] || 0), 0), s.stats['built_' + c[1]] || 0); break;
      case 'stat': cur = s.stats[c[1]] || 0; break;
      case 'planets': cur = s.planets.length; break;
    }
    return { m: m, idx: s.mission, total: D.MISSIONS.length, cur: Math.min(cur, need), need: need, done: cur >= need };
  };
  /* Passt eine Belohnung ins Lager von p? over: was je Rohstoff darüber hinausginge. Verloren geht nichts,
     aber über dem Lager steht die Förderung still. Die Oberfläche fragt deshalb vorher nach. */
  E.rewardFit = function (s, p, r) {
    const cap = E.rates(s, p, s.t).cap, over = {}; let ok = true;
    for (const k of D.RES) {
      const add = r[k] || 0, o = Math.floor(p.res[k] + add - cap[k]);
      if (add > 0 && o > 0) { over[k] = Math.min(o, add); ok = false; }
    }
    return { ok: ok, over: over };
  };
  E.claimMission = function (s, p) {
    const st = E.missionState(s);
    if (!st || !st.done) return fail('Der Auftrag ist noch nicht erfüllt');
    give(s, p, st.m.r); s.mission++; s._dirty = true;
    return ok({ r: st.m.r, merit: E.hooks.merit ? E.hooks.merit(s, 'mission') : null });
  };
  function dayKey(now) { const d = new Date(now); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function needOk(s, need) {
    if (!need) return true;
    for (const id in (need.bld || {})) if (!s.planets.some(p => (p.bld[id] || 0) >= need.bld[id])) return false;
    for (const id in (need.tech || {})) if ((s.tech[id] || 0) < need.tech[id]) return false;
    for (const id in (need.stat || {})) if ((s.stats[id] || 0) < need.stat[id]) return false;
    return true;
  }
  function rollDaily(s, now) {
    const tasks = [];
    let cands = D.DAILY.filter(t => needOk(s, t.need));
    if (cands.length < 3) cands = cands.concat(D.DAILY.filter(t => cands.indexOf(t) < 0).slice(0, 3 - cands.length));   // am Anfang mit dem Nächstliegenden auffüllen
    while (tasks.length < 3 && cands.length) {
      const t = cands.splice(Math.floor(E.rand() * cands.length), 1)[0], n = rint(t.n[0], t.n[1]);
      tasks.push({ k: t.k, n: n, base: s.stats[t.k] || 0, t: t.t.replace('{n}', n), claimed: false });
    }
    s.daily = { day: dayKey(now), tasks: tasks };
  }
  /* Belohnung richtet sich nach der Förderung im Moment des Abholens: eine halbe Stunde Erz und Silikat plus 1 Relikt */
  E.dailyReward = function (s) {
    const P = prodPerHour(s, s.t);
    return { erz: niceRound(Math.max(1000, P.erz * 0.5)), sil: niceRound(Math.max(600, P.sil * 0.5)), relikte: 1 };
  };
  E.dailyState = function (s) {
    if (!s.daily) return [];
    const r = E.dailyReward(s);
    return s.daily.tasks.map(t => { const cur = clamp((s.stats[t.k] || 0) - t.base, 0, t.n); return { t: t, cur: cur, done: cur >= t.n, r: r }; });
  };
  E.claimDaily = function (s, p, idx) {
    const st = E.dailyState(s)[idx];
    if (!st || !st.done || st.t.claimed) return fail('Noch nicht erfüllt');
    give(s, p, st.r); st.t.claimed = true; s._dirty = true;
    return ok({ r: st.r, merit: E.hooks.merit ? E.hooks.merit(s, 'daily') : null });
  };
  E.claimable = function (s) {
    const m = E.missionState(s);
    return (m && m.done ? 1 : 0) + E.dailyState(s).filter(x => x.done && !x.t.claimed).length;
  };

  /* Interna für die Erweiterungen in world2.js */
  E._w = { key: key, coord: coord, copy: copy, nonZero: nonZero, fmt: fmt, lootText: lootText, back: back, removeFleet: removeFleet, takeLoot: takeLoot, trimCargo: trimCargo,
    cargoSum: cargoSum, spawnRaid: spawnRaid, fleetForBudget: fleetForBudget, prodPerHour: prodPerHour, niceRound: niceRound, give: give, touchNpc: touchNpc, dayKey: dayKey };

  /* ================= Laufende Pflege (nach jedem Zeitschritt) ================= */
  E.hooks.housekeeping = function (s, now) {
    if (!s.daily || s.daily.day !== dayKey(now)) rollDaily(s, now);
    if (s.timers.protect && (s._ecoCheck || 0) <= now) {
      s._ecoCheck = now + 20000;
      if (E.spent(s).eco >= 60000) {
        s.timers.protect = false; s.timers.raid = now + rnd(40, 80) * MIN;
        if (s.settings.raids !== 'aus') msg(s, 'alarm', 'Piraten haben dein Werk bemerkt',
          'Dein Werk ist groß genug, um Piraten anzulocken. Ab jetzt kommen gelegentlich Überfälle. Flakbatterien und Pulslaser halten kleine Trupps auf, und abgewehrte Angreifer hinterlassen ein Trümmerfeld. In den Einstellungen kannst du Überfälle abschalten.');
      }
    }
    if (!s.boss && !s.timers.boss && (!s.timers.protect || (s.stats.won || 0) >= 3)) s.timers.boss = now + rnd(D.BOSS.firstMin[0], D.BOSS.firstMin[1]) * MIN;
    flagCheck(s, now);
    if (now - s.hostT > 12 * HOUR) {
      const n = Math.floor((now - s.hostT) / (12 * HOUR));
      for (const k in s.hostility) s.hostility[k] = Math.max(0, s.hostility[k] - n);
      s.hostT += n * 12 * HOUR;
    }
  };

  return E;
});
