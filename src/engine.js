/* Sternwerk – Spielkern.
   Formeln, Spielstand, Bauschleifen und die ereignisgesteuerte Zeitrechnung (auch für Offline-Fortschritt).
   Kein DOM: läuft im Browser und in Node (Tests, Simulation). Flotten, Kampf und Galaxie liegen in world.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.SW = factory(root.SW_DATA);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';
  const E = { D: D, hooks: {} };
  const K = D.K, HOUR = 3600e3, MIN = 60e3;

  /* ---------- Zufall & Helfer ---------- */
  E.rand = Math.random;
  const rnd = (a, b) => a + (b - a) * E.rand();
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = a => a[Math.floor(E.rand() * a.length)];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sum3 = c => c[0] + c[1] + c[2];
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(seed, a, b, c) {
    let h = (seed ^ 0x9E3779B9) >>> 0;
    for (const x of [a, b, c || 0]) {
      h = Math.imul(h ^ (x + 0x7F4A7C15), 0x85EBCA6B) >>> 0; h ^= h >>> 13;
      h = Math.imul(h, 0xC2B2AE35) >>> 0; h ^= h >>> 16;
    }
    return (h >>> 0) / 4294967296;
  }
  function weighted(list) {
    let tot = 0; for (const x of list) tot += x[1];
    let r = E.rand() * tot;
    for (const x of list) { r -= x[1]; if (r < 0) return x[0]; }
    return list[list.length - 1][0];
  }
  const ok = extra => Object.assign({ ok: true }, extra || {});
  const fail = err => ({ ok: false, err: err });

  /* ---------- Formeln ---------- */
  E.cost = function (def, lvl) { const m = Math.pow(def.f, lvl - 1); return def.cost.map(c => Math.floor(c * m)); };
  E.sum3 = sum3;
  function accel(p, kind) {
    const b = p.bld;
    if (kind === 'bld') return (1 + 0.25 * (b.robo || 0)) * Math.pow(1.5, b.nani || 0);
    if (kind === 'unit') return (1 + 0.25 * (b.werft || 0)) * Math.pow(1.5, b.nani || 0);
    return 1 + 0.25 * (b.labor || 0);
  }
  E.buildTime = (cost, p) => Math.max(3, K.timeA * Math.pow(sum3(cost), K.timeB) / accel(p, 'bld')) * 1000;
  const off = (s, id) => (s && s.officers && s.officers[id]) || 0;      // Rang eines Offiziers (0 = nicht angeheuert)
  E.officer = off;
  /* Stellgröße aus den Erweiterungen (Verträge, Megaprojekte, Ereignisse …): 1 = unverändert. Siehe world2.js. */
  E.mod = (s, key) => (s && E.hooks.mod ? E.hooks.mod(s, key) : 1);
  E.researchTime = (cost, p, s) => Math.max(5, K.timeA * Math.pow(sum3(cost), K.timeB) / accel(p, 'tech') / (1 + 0.1 * off(s, 'forsch')) / E.mod(s, 'research')) * 1000;
  E.unitTime = (def, p, s) => Math.max(2, K.unitTimeA * Math.pow(sum3(def.cost), K.timeB) / accel(p, 'unit') / (1 + 0.1 * off(s, 'werft')) / E.mod(s, 'unit')) * 1000;
  E.storage = lvl => Math.floor(K.storageBase * Math.pow(K.storageGrow, lvl) / 100) * 100;
  E.capOf = (s, lvl) => Math.floor(E.storage(lvl) * (1 + 0.08 * (s.tech.logistik || 0)) / 100) * 100;      // mit Lagerlogistik
  const grow = (base, L) => L > 0 ? base * L * Math.pow(1.1, L) : 0;

  /* Förderung, Energie und Lager eines Planeten zum Zeitpunkt now (Werte je Stunde) */
  E.rates = function (s, p, now) {
    const T = s.tech, b = p.bld, pos = D.POS[p.pos];
    const boost = key => { let m = 1; for (const x of s.boosts) if (x.until > now && x.key === key && (x.pid == null || x.pid === p.id)) m *= x.mult; return m; };
    const mineM = (1 + 0.03 * (T.bergbau || 0)) * (1 + 0.05 * off(s, 'foerder')) * E.mod(s, 'mine'), enM = 1 + 0.03 * (T.energie || 0);
    const trait = k => p.trait === k ? 1.15 : 1;
    const use = grow(K.mineUse.erzmine, b.erzmine) + grow(K.mineUse.silmine, b.silmine) + grow(K.mineUse.he3, b.he3);
    const solar = grow(K.solar, b.solar) * pos.solar * enM * boost('solar');
    const fL = b.fusion || 0;
    const fusionMax = fL ? K.fusion * fL * Math.pow(K.fusionGrow, fL) * enM : 0;
    const fusionUse = grow(K.fusionHe3, fL);
    const gross = {
      erz: grow(K.mine.erzmine, b.erzmine) * mineM * trait('erz') * boost('erz'),
      sil: grow(K.mine.silmine, b.silmine) * mineM * trait('sil') * boost('sil'),
      he3: grow(K.mine.he3, b.he3) * mineM * pos.he3 * trait('he3') * boost('he3')
    };
    let ff = fL ? 1 : 0;   // Auslastung des Fusionsmeilers (ohne He-3 läuft er nur mit dem, was nachkommt)
    if (fL && p.res.he3 <= 0) { const f0 = use > 0 ? Math.min(1, solar / use) : 1; ff = Math.min(1, gross.he3 * f0 / fusionUse); }
    const enProd = solar + fusionMax * ff;
    const factor = use > 0 ? Math.min(1, enProd / use) : 1;
    const prod = {
      erz: K.baseProd.erz + gross.erz * factor,
      sil: K.baseProd.sil + gross.sil * factor,
      he3: K.baseProd.he3 + gross.he3 * factor - fusionUse * ff
    };
    const extra = E.hooks.income ? E.hooks.income(s, p) : null;          // Tribut eroberter Welten, landet auf der Heimatwelt
    if (extra) for (const k of D.RES) prod[k] += extra[k];
    const cap = { erz: E.capOf(s, b.erzlager || 0), sil: E.capOf(s, b.sillager || 0), he3: E.capOf(s, b.he3tank || 0) };
    return { prod: prod, gross: gross, cap: cap, extra: extra, enProd: enProd, enUse: use, factor: factor, solar: solar, fusion: fusionMax * ff, fusionUse: fusionUse * ff };
  };
  /* Was eine einzelne Gebäudestufe bringt (für die Anzeige) */
  E.bldEffect = function (s, p, id, lvl) {
    const pos = D.POS[p.pos], T = s.tech, mineM = 1 + 0.03 * (T.bergbau || 0), enM = 1 + 0.03 * (T.energie || 0);
    const tr = k => p.trait === k ? 1.15 : 1;
    switch (id) {
      case 'erzmine': return { prod: grow(K.mine.erzmine, lvl) * mineM * tr('erz'), res: 'erz', use: grow(K.mineUse.erzmine, lvl) };
      case 'silmine': return { prod: grow(K.mine.silmine, lvl) * mineM * tr('sil'), res: 'sil', use: grow(K.mineUse.silmine, lvl) };
      case 'he3': return { prod: grow(K.mine.he3, lvl) * mineM * pos.he3 * tr('he3'), res: 'he3', use: grow(K.mineUse.he3, lvl) };
      case 'solar': return { en: grow(K.solar, lvl) * pos.solar * enM };
      case 'fusion': return { en: lvl ? K.fusion * lvl * Math.pow(K.fusionGrow, lvl) * enM : 0, he3: grow(K.fusionHe3, lvl) };
      case 'erzlager': case 'sillager': case 'he3tank': return { cap: E.capOf(s, lvl) };
      case 'robo': return { speed: 1 + 0.25 * lvl };
      case 'werft': return { speed: 1 + 0.25 * lvl };
      case 'labor': return { speed: 1 + 0.25 * lvl };
      case 'nani': return { speed: Math.pow(1.5, lvl) };
      case 'terra': return { fields: 6 * lvl };
    }
    return {};
  };

  function accrue(s, p, T) {
    if (T <= p.t) return;
    const r = E.rates(s, p, p.t), dt = (T - p.t) / HOUR;
    for (const k of D.RES) {
      const rate = r.prod[k], have = p.res[k];
      if (rate >= 0) { if (have < r.cap[k]) p.res[k] = Math.min(r.cap[k], have + rate * dt); }
      else p.res[k] = Math.max(0, have + rate * dt);
    }
    p.t = T;
  }
  function accrueAll(s, T) { for (const p of s.planets) accrue(s, p, T); }

  /* ---------- Planeten ---------- */
  E.slotInfo = function (s, sys, pos) {
    const P = D.POS[pos], h1 = hash(s.seed, sys, pos, 1), h2 = hash(s.seed, sys, pos, 2);
    let trait = null;
    if (h2 < 0.14) trait = 'erz'; else if (h2 < 0.28) trait = 'sil'; else if (h2 < 0.42) trait = 'he3'; else if (h2 < 0.52) trait = 'weit';
    let fields = Math.round(P.fields[0] + (P.fields[1] - P.fields[0]) * h1);
    if (trait === 'weit') fields += 25;
    return { fields: fields, trait: trait, type: P.type, typeName: P.name, temp: P.temp };
  };
  function makePlanet(s, name, sys, pos, now, o) {
    const info = E.slotInfo(s, sys, pos);
    const p = {
      id: s.nextId++, name: name, sys: sys, pos: pos,
      fields: o && o.fields ? o.fields : info.fields, trait: o && 'trait' in o ? o.trait : info.trait,
      res: { erz: 0, sil: 0, he3: 0 }, bld: {}, ships: {}, def: {}, bq: [], sq: [], t: now
    };
    for (const id of D.BLD_ORDER) p.bld[id] = 0;
    return p;
  }
  E.planet = (s, id) => s.planets.find(p => p.id === id) || null;
  E.planetAt = (s, sys, pos) => s.planets.find(p => p.sys === sys && p.pos === pos) || null;
  E.fieldsUsed = p => D.BLD_ORDER.reduce((a, id) => a + (p.bld[id] || 0), 0);
  E.fieldsMax = p => p.fields + 6 * (p.bld.terra || 0);
  E.afford = (p, cost) => p.res.erz >= cost[0] && p.res.sil >= cost[1] && p.res.he3 >= cost[2];
  function pay(p, cost) { p.res.erz -= cost[0]; p.res.sil -= cost[1]; p.res.he3 -= cost[2]; }
  function refund(p, cost) { p.res.erz += cost[0]; p.res.sil += cost[1]; p.res.he3 += cost[2]; }
  function addRes(p, r) { p.res.erz += r.erz || 0; p.res.sil += r.sil || 0; p.res.he3 += r.he3 || 0; }
  function addUnits(target, units) { for (const id in units) if (units[id] > 0) target[id] = (target[id] || 0) + units[id]; }

  E.reqMissing = function (s, p, req) {
    const miss = [];
    if (!req) return miss;
    for (const id in (req.bld || {})) if ((p.bld[id] || 0) < req.bld[id]) miss.push(D.BLD[id].name + ' ' + req.bld[id]);
    for (const id in (req.tech || {})) if ((s.tech[id] || 0) < req.tech[id]) miss.push(D.TECH[id].name + ' ' + req.tech[id]);
    return miss;
  };

  /* ---------- Neues Spiel ---------- */
  E.newGame = function (now, seed) {
    seed = seed || Math.floor(E.rand() * 2147483647) + 1;
    const s = {
      v: D.SAVE_VERSION, created: now, t: now, seed: seed, name: 'Kommandant',
      relikte: 3, tech: {}, rq: [], planets: [], fleets: [], nextId: 1, officers: {}, flag: null, boss: null,
      npc: {}, debris: {}, boosts: [],
      hostility: {}, hostT: now,
      msgs: [], stats: {}, mission: 0, daily: null, trader: null,
      timers: { event: now + rnd(12, 20) * MIN, raid: 0, boss: 0, protect: true },
      settings: { raids: 'normal' }, won: false, intro: true
    };
    for (const id of D.TECH_ORDER) s.tech[id] = 0;
    if (E.hooks.genGalaxy) E.hooks.genGalaxy(s);
    const home = makePlanet(s, 'Heimatwelt', K.homeSys, K.homePos, now, { fields: 185, trait: null });
    home.res = { erz: 800, sil: 500, he3: 100 };
    s.planets.push(home);
    if (E.hooks.ensure) E.hooks.ensure(s);
    msg(s, 'system', 'Willkommen im Sternwerk',
      'Du übernimmst ein kleines Förderwerk am Rand des Sternenarms. Bau Minen aus, forsche, bau Schiffe – und arbeite dich System für System nach draußen vor. Die Aufträge auf der Basis-Seite zeigen dir den Weg.');
    return s;
  };

  /* ---------- Nachrichten & Meldungen ---------- */
  function msg(s, type, title, body, data) {
    const m = { id: s.nextId++, t: s.t, type: type, title: title, body: body || '', read: false };
    if (data) m.data = data;
    s.msgs.unshift(m);
    /* Die Liste fasst K.msgMax Nachrichten, die älteste fällt heraus. Holt die Oberfläche eine längere Abwesenheit nach (s._hold), darf sie
       vorübergehend weit mehr halten: Sonst drängen nach ein paar Tagen achtzig Erzadern und Siege der Daueraufträge alles andere hinaus,
       bevor der Schichtbericht sie zusammenfassen kann, und er zählte nur noch den Rest. Danach kürzt E.trimMsgs. */
    const cap = s._hold ? K.msgHold : K.msgMax;
    if (s.msgs.length > cap) s.msgs.length = cap;
    log(s, type, title, m);
    return m;
  }
  E.trimMsgs = function (s) { if (s.msgs.length > K.msgMax) { s.msgs.length = K.msgMax; s._dirty = true; } };
  /* Flüchtiges Protokoll für die Oberfläche (Meldungen am Bildschirmrand, Blitze auf der Karte); wird nicht gespeichert */
  function log(s, type, text, m, extra) {
    const e = { type: type, text: text, t: s.t };
    if (extra) Object.assign(e, extra);
    if (m) { e.id = m.id; if (m.data && m.data.co) e.co = m.data.co; }
    (s._log || (s._log = [])).push(e); s._dirty = true;
  }
  function stat(s, key, n) { s.stats[key] = (s.stats[key] || 0) + (n == null ? 1 : n); }
  /* read: geöffnet. seen: in der Liste oder im Bericht nach der Abwesenheit gesehen, ohne sie zu öffnen. Beides zählt als erledigt. */
  E.unread = s => s.msgs.reduce((a, m) => a + (m.read || m.seen ? 0 : 1), 0);

  /* ---------- Gebäude ---------- */
  E.queuedLvl = (p, id) => (p.bld[id] || 0) + p.bq.filter(q => q.id === id).length;
  E.buildInfo = function (s, p, id) {
    const def = D.BLD[id], lvl = E.queuedLvl(p, id) + 1, cost = E.cost(def, lvl);
    const miss = E.reqMissing(s, p, def.req);
    let err = null;
    if (miss.length) err = 'Benötigt ' + miss.join(', ');
    else if (p.bq.length >= K.queueMax) err = 'Bauschleife voll';
    else if (E.fieldsUsed(p) + p.bq.length >= E.fieldsMax(p)) err = 'Keine freien Felder';
    else if (!E.afford(p, cost)) err = 'Rohstoffe fehlen';
    return { id: id, lvl: lvl, cost: cost, time: E.buildTime(cost, p), err: err, locked: miss.length > 0, miss: miss };
  };
  function startBuild(p, T) {
    const q = p.bq[0];
    if (q && !q.end) { q.dur = E.buildTime(q.cost, p); q.start = T; q.end = T + q.dur; }
  }
  E.build = function (s, p, id) {
    const i = E.buildInfo(s, p, id);
    if (i.err) return fail(i.err);
    pay(p, i.cost);
    p.bq.push({ id: id, lvl: i.lvl, cost: i.cost, end: 0 });
    startBuild(p, s.t);
    s._dirty = true;
    return ok();
  };
  E.cancelBuild = function (s, p, idx) {
    const q = p.bq[idx];
    if (!q) return fail('Nicht gefunden');
    for (let j = p.bq.length - 1; j >= idx; j--) if (p.bq[j].id === q.id) { refund(p, p.bq[j].cost); p.bq.splice(j, 1); }
    startBuild(p, s.t);
    s._dirty = true;
    return ok();
  };

  /* ---------- Forschung ---------- */
  E.researchInfo = function (s, p, id) {
    const def = D.TECH[id], lvl = (s.tech[id] || 0) + s.rq.filter(q => q.id === id).length + 1, cost = E.cost(def, lvl);
    const miss = E.reqMissing(s, p, def.req);
    let err = null;
    if (miss.length) err = 'Benötigt ' + miss.join(', ');
    else if (def.max && lvl > def.max) err = 'Höchststufe erreicht';
    else if (s.rq.length >= K.researchQueueMax) err = 'Forschungsschleife voll';
    else if (!E.afford(p, cost)) err = 'Rohstoffe fehlen';
    return { id: id, lvl: lvl, cost: cost, time: E.researchTime(cost, p, s), err: err, locked: miss.length > 0, miss: miss };
  };
  function startResearch(s, T) {
    const q = s.rq[0];
    if (q && !q.end) { const p = E.planet(s, q.pid) || s.planets[0]; q.dur = E.researchTime(q.cost, p, s); q.start = T; q.end = T + q.dur; }
  }
  E.research = function (s, p, id) {
    const i = E.researchInfo(s, p, id);
    if (i.err) return fail(i.err);
    pay(p, i.cost);
    s.rq.push({ id: id, lvl: i.lvl, pid: p.id, cost: i.cost, end: 0 });
    startResearch(s, s.t);
    s._dirty = true;
    return ok();
  };
  E.cancelResearch = function (s, idx) {
    const q = s.rq[idx];
    if (!q) return fail('Nicht gefunden');
    for (let j = s.rq.length - 1; j >= idx; j--) if (s.rq[j].id === q.id) {
      const p = E.planet(s, s.rq[j].pid) || s.planets[0];
      refund(p, s.rq[j].cost); s.rq.splice(j, 1);
    }
    startResearch(s, s.t);
    s._dirty = true;
    return ok();
  };

  /* ---------- Werft: Schiffe ('s') und Verteidigung ('d') ---------- */
  E.unitDef = (kind, id) => kind === 's' ? D.SHIP[id] : D.DEF[id];
  E.unitInfo = function (s, p, kind, id) {
    const def = E.unitDef(kind, id), miss = E.reqMissing(s, p, def.req);
    let max = Infinity;
    for (let i = 0; i < 3; i++) if (def.cost[i] > 0) max = Math.min(max, Math.floor(p.res[D.RES[i]] / def.cost[i]));
    if (def.max) {
      const have = (p.def[id] || 0) + p.sq.filter(q => q.k === kind && q.id === id).reduce((a, q) => a + q.n - q.done, 0);
      max = Math.min(max, def.max - have);
    }
    max = clamp(max, 0, 9999);
    let err = null;
    if (miss.length) err = 'Benötigt ' + miss.join(', ');
    else if (p.sq.length >= K.queueMax) err = 'Werftschleife voll';
    else if (def.max && max <= 0 && (p.def[id] || 0) >= def.max) err = 'Bereits gebaut';
    else if (max <= 0) err = 'Rohstoffe fehlen';
    return { id: id, kind: kind, cost: def.cost, time: E.unitTime(def, p, s), max: max, err: err, locked: miss.length > 0, miss: miss };
  };
  function startUnit(p, T, s) {
    const q = p.sq[0];
    if (q && !q.next) { q.unit = E.unitTime(E.unitDef(q.k, q.id), p, s); q.next = T + q.unit; }
  }
  E.produce = function (s, p, kind, id, n) {
    n = Math.floor(Number(n) || 0);
    if (E.unitDef(kind, id).unique) return fail('Das Flaggschiff stellst du unter Flotte in Dienst');
    const i = E.unitInfo(s, p, kind, id);
    if (i.err) return fail(i.err);
    if (n < 1) return fail('Anzahl fehlt');
    if (n > i.max) return fail('Dafür reichen die Rohstoffe nicht');
    pay(p, i.cost.map(c => c * n));
    p.sq.push({ k: kind, id: id, n: n, done: 0, next: 0 });
    startUnit(p, s.t, s);
    s._dirty = true;
    return ok();
  };
  E.cancelProduce = function (s, p, idx) {
    const q = p.sq[idx];
    if (!q) return fail('Nicht gefunden');
    refund(p, E.unitDef(q.k, q.id).cost.map(c => c * (q.n - q.done)));
    p.sq.splice(idx, 1);
    if (idx === 0) startUnit(p, s.t, s);
    s._dirty = true;
    return ok();
  };

  /* ---------- Relikte: laufenden Bau oder laufende Forschung sofort abschließen ---------- */
  E.speedCost = ms => Math.max(1, Math.ceil(ms / (10 * MIN)));
  E.speedUp = function (s, kind, p) {
    const q = kind === 'tech' ? s.rq[0] : p.bq[0];
    if (!q || !q.end) return fail('Nichts in Arbeit');
    const c = E.speedCost(q.end - s.t);
    if (s.relikte < c) return fail('Zu wenig Relikte');
    s.relikte -= c; q.end = s.t;
    E.advance(s, s.t + 1);
    return ok();
  };

  /* ---------- Zeitrechnung ---------- */
  function nextEvent(s) {
    let t = Infinity, run = null;
    const cand = (when, fn) => { if (when && when < t) { t = when; run = fn; } };
    for (const p of s.planets) {
      if (p.bq.length) cand(p.bq[0].end, T => {
        const q = p.bq.shift();
        p.bld[q.id] = q.lvl; stat(s, 'buildLevels');
        log(s, 'bau', D.BLD[q.id].name + ' Stufe ' + q.lvl + ' fertig' + (s.planets.length > 1 ? ' (' + p.name + ')' : ''), null, { bld: q.id, pid: p.id });
        startBuild(p, T);
      });
      if (p.sq.length) cand(p.sq[0].next, T => {
        const q = p.sq[0];
        const tgt = q.k === 's' ? p.ships : p.def;
        tgt[q.id] = (tgt[q.id] || 0) + 1; q.done++; stat(s, 'shipsBuilt'); stat(s, 'built_' + q.id); s._dirty = true;
        if (q.done >= q.n) {
          p.sq.shift();
          log(s, 'bau', q.n + '× ' + E.unitDef(q.k, q.id).name + ' fertig' + (s.planets.length > 1 ? ' (' + p.name + ')' : ''));
          startUnit(p, T, s);
        } else q.next = T + q.unit;
      });
    }
    if (s.rq.length) cand(s.rq[0].end, T => {
      const q = s.rq.shift();
      s.tech[q.id] = q.lvl; stat(s, 'researchDone');
      log(s, 'forschung', D.TECH[q.id].name + ' Stufe ' + q.lvl + ' erforscht');
      startResearch(s, T);
    });
    for (const f of s.fleets) cand(f.st === 'hin' ? f.t1 : f.st === 'halt' ? f.t2 : f.t3, T => E.hooks.fleetEvent(s, f, T));
    for (const b of s.boosts) cand(b.until, () => { s.boosts = s.boosts.filter(x => x !== b); s._dirty = true; });
    cand(s.timers.event, T => E.hooks.timer(s, 'event', T));
    cand(s.timers.raid, T => E.hooks.timer(s, 'raid', T));
    if (s.trader) cand(s.trader.until, () => { s.trader = null; s._dirty = true; });
    if (E.hooks.events) E.hooks.events(s, cand);            // Bossflotten und Flaggschiff (world.js)
    return run ? { t: t, run: run } : null;
  }

  /* Spielt alle Ereignisse bis now ab. Dieselbe Funktion deckt Sekundentakt und Tage der Abwesenheit ab. */
  E.advance = function (s, now) {
    if (now < s.t) { shiftTime(s, now - s.t); return; }   // Uhr wurde zurückgestellt: keine Zeit vergangen
    s._catch = { raids: 0, limit: now - s.t > 30 * MIN ? 2 : Infinity, now: now };   // nach längerer Abwesenheit höchstens zwei Überfälle nachholen
    let guard = 0;
    for (;;) {
      const ev = nextEvent(s);
      if (!ev || ev.t > now || ++guard > 400000) break;
      const T = Math.max(ev.t, s.t);
      accrueAll(s, T); s.t = T; ev.run(T);
    }
    accrueAll(s, now); s.t = now;
    if (E.hooks.housekeeping) E.hooks.housekeeping(s, now);
  };
  function shiftTime(s, d) {
    s.t += d; s.created += d; s.hostT += d;
    for (const p of s.planets) {
      p.t += d;
      for (const q of p.bq) if (q.end) { q.end += d; q.start += d; }
      for (const q of p.sq) if (q.next) q.next += d;
    }
    for (const q of s.rq) if (q.end) { q.end += d; q.start += d; }
    for (const f of s.fleets) for (const k of ['t0', 't1', 't2', 't3']) if (f[k]) f[k] += d;
    for (const b of s.boosts) b.until += d;
    for (const k in s.timers) if (typeof s.timers[k] === 'number' && s.timers[k]) s.timers[k] += d;
    if (s.trader) s.trader.until += d;
    for (const k in s.npc) { const n = s.npc[k]; n.t += d; if (n.spy) n.spy.t += d; }
    if (s.boss) { for (const k of ['born', 'until', 'moveAt']) s.boss[k] += d; if (s.boss.spy) s.boss.spy.t += d; }
    if (s.flag && s.flag.until) s.flag.until += d;
    if (s.mkt) s.mkt.t += d;
    if (E.hooks.shift) E.hooks.shift(s, d);
  }

  /* ---------- Punkte ---------- */
  function levelSum(def, lvl) { let t = 0; for (let i = 1; i <= lvl; i++) t += sum3(E.cost(def, i)); return t; }
  /* Offiziere: Rang, Preis des nächsten Rangs in Relikten (null = höchster Rang) */
  E.officerInfo = function (s, id) {
    const rank = off(s, id), cost = rank < D.OFFICER_COST.length ? D.OFFICER_COST[rank] : null;
    return { rank: rank, max: D.OFFICER_COST.length, cost: cost, can: cost != null && s.relikte >= cost };
  };
  E.hireOfficer = function (s, id) {
    if (!D.OFFICER[id]) return fail('Unbekannter Offizier');
    const i = E.officerInfo(s, id);
    if (i.cost == null) return fail('Höchster Rang erreicht');
    if (!i.can) return fail('Dafür fehlen Relikte');
    s.relikte -= i.cost; (s.officers || (s.officers = {}))[id] = i.rank + 1; s._dirty = true;
    return ok({ rank: i.rank + 1 });
  };
  /* Flaggschiff: Preis der Ausbaustufe lvl (Stufe 1 = Indienststellung) */
  E.flagCost = lvl => D.SHIP.flagg.cost.map(c => Math.round(c * Math.pow(D.FLAG.grow, lvl - 1) / 100) * 100);
  E.spent = function (s) {
    let eco = 0, mil = 0;
    if (s.flag) for (let l = 2; l <= s.flag.lvl; l++) mil += sum3(E.flagCost(l));
    for (const p of s.planets) {
      for (const id of D.BLD_ORDER) eco += levelSum(D.BLD[id], p.bld[id] || 0);
      for (const id in p.ships) mil += sum3(D.SHIP[id].cost) * p.ships[id];
      for (const id in p.def) mil += sum3(D.DEF[id].cost) * p.def[id];
    }
    for (const id of D.TECH_ORDER) eco += levelSum(D.TECH[id], s.tech[id] || 0);
    for (const f of s.fleets) if (f.own === 'p') for (const id in f.ships) mil += sum3(D.SHIP[id].cost) * f.ships[id];
    return { eco: eco, mil: mil };
  };
  E.points = function (s) { const x = E.spent(s); return Math.floor((x.eco + x.mil) / 1000); };
  E.ranking = function (s, now) {
    const h = Math.max(0, now - s.created) / HOUR;
    /* Wer seine Hauptwelt an dich verliert, büßt die Hälfte seiner Punkte ein */
    const rows = D.RIVALS.map(r => ({ name: r[0], pts: Math.floor((r[1] + r[2] * Math.pow(h, r[3])) * (r[4] && s.stats['cap_' + r[4]] ? 0.5 : 1)), me: false }));
    rows.push({ name: s.name, pts: E.points(s), me: true });
    rows.sort((a, b) => b.pts - a.pts);
    return rows;
  };

  /* ---------- Speichern & Laden ---------- */
  E.serialize = s => JSON.stringify(s, (k, v) => (k && k[0] === '_') ? undefined : v);
  E.deserialize = function (json) { return E.migrate(JSON.parse(json)); };
  /* Räumt beim Laden weg, woran der Spielkern hängen bliebe: Kennungen, die es nicht (mehr) gibt, fehlende Felder, Zahlen, die keine sind.
     So übersteht ein Spielstand auch ein Update, das etwas umbenennt, und ein beschädigter Eintrag legt nicht das ganze Spiel lahm.
     Ein heiler Spielstand geht unverändert durch. s._fixed zählt, was weg oder ersetzt werden musste. */
  function repair(s) {
    let n = 0;
    const isO = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const fin = x => typeof x === 'number' && isFinite(x);
    const obj = (o, k) => { if (!isO(o[k])) { if (o[k] != null) n++; o[k] = {}; } return o[k]; };
    const arr = (o, k) => { if (!Array.isArray(o[k])) { if (o[k] != null) n++; o[k] = []; } return o[k]; };
    const num = (o, k, d) => { if (!fin(o[k])) { const v = Number(o[k]); if (o[k] != null) n++; o[k] = o[k] != null && o[k] !== '' && isFinite(v) ? v : d; } return o[k]; };
    const cost3 = c => Array.isArray(c) && c.length === 3 && c.every(x => fin(x) && x >= 0);
    const units = (o, defs) => { for (const id in o) { if (!defs[id] || !isFinite(Number(o[id])) || Number(o[id]) < 0) { delete o[id]; n++; } else if (!fin(o[id])) { o[id] = Math.floor(Number(o[id])); n++; } } return o; };
    const res3 = (o, k) => { const r = obj(o, k); for (const x of D.RES) if (!fin(r[x]) || r[x] < 0) { if (r[x] != null) n++; r[x] = 0; } return r; };
    const str = (o, k, d) => { if (typeof o[k] !== 'string') { if (o[k] != null) n++; o[k] = o[k] == null ? d : String(o[k]); } };

    num(s, 'seed', 1); num(s, 'relikte', 0); if (s.relikte < 0) { s.relikte = 0; n++; }
    num(s, 'mission', 0); num(s, 'created', s.t); num(s, 'hostT', s.t); num(s, 'nextId', 1000); str(s, 'name', 'Kommandant');
    for (const k of ['tech', 'npc', 'debris', 'hostility', 'stats', 'officers', 'settings', 'timers']) obj(s, k);
    for (const k of ['rq', 'fleets', 'boosts', 'msgs']) arr(s, k);
    for (const id of D.TECH_ORDER) { num(s.tech, id, 0); if (s.tech[id] < 0 || s.tech[id] % 1) { s.tech[id] = Math.max(0, Math.floor(s.tech[id])); n++; } }
    for (const k in s.stats) if (!fin(s.stats[k])) { delete s.stats[k]; n++; }
    num(s.timers, 'event', s.t + 15 * MIN); num(s.timers, 'raid', 0); if (s.timers.boss != null) num(s.timers, 'boss', 0);

    const before = s.planets.length;
    s.planets = s.planets.filter(isO); n += before - s.planets.length;
    if (!s.planets.length) throw new Error('Kein gültiger Sternwerk-Spielstand');
    for (const p of s.planets) {
      if (!fin(p.id)) { p.id = s.nextId++; n++; }
      str(p, 'name', 'Planet'); num(p, 'sys', K.homeSys); num(p, 'pos', K.homePos); num(p, 't', s.t);
      if (!D.POS[p.pos]) { p.pos = K.homePos; n++; }
      if (!(p.sys >= 1 && p.sys <= K.systems)) { p.sys = K.homeSys; n++; }
      num(p, 'fields', E.slotInfo(s, p.sys, p.pos).fields);
      if (p.res == null || p.bld == null) n++;                                                   // ein Planet ohne Lager oder Gebäudeliste ist beschädigt, auch wenn er sich ersetzen lässt
      res3(p, 'res'); obj(p, 'bld'); units(obj(p, 'ships'), D.SHIP); units(obj(p, 'def'), D.DEF);
      for (const id of D.BLD_ORDER) { num(p.bld, id, 0); if (p.bld[id] < 0 || p.bld[id] % 1) { p.bld[id] = Math.max(0, Math.floor(p.bld[id])); n++; } }
      const bq = arr(p, 'bq').filter(q => isO(q) && D.BLD[q.id] && cost3(q.cost) && fin(q.lvl)), sq = arr(p, 'sq').filter(q => isO(q) && (q.k === 's' ? D.SHIP : q.k === 'd' ? D.DEF : {})[q.id] && fin(q.n) && q.n >= 1 && fin(q.done));
      n += p.bq.length - bq.length + p.sq.length - sq.length; p.bq = bq; p.sq = sq;
      if (bq[0] && bq[0].end && !(fin(bq[0].end) && fin(bq[0].start))) { bq[0].end = 0; n++; }             // läuft beim nächsten Schritt neu an
      if (sq[0] && sq[0].next && !(fin(sq[0].next) && fin(sq[0].unit))) { sq[0].next = 0; n++; }
    }
    const rq = s.rq.filter(q => isO(q) && D.TECH[q.id] && cost3(q.cost) && fin(q.lvl)); n += s.rq.length - rq.length; s.rq = rq;
    if (rq[0] && rq[0].end && !(fin(rq[0].end) && fin(rq[0].start))) { rq[0].end = 0; n++; }

    /* Flotten: Was sich nicht mehr fliegen lässt, landet mit allem Brauchbaren wieder auf dem Startplaneten */
    const fleets = [];
    for (const f of s.fleets) {
      const own = isO(f) && f.own === 'p', home = own ? (s.planets.find(p => p.id === f.pid) || s.planets[0]) : null;
      if (isO(f)) { units(obj(f, 'ships'), D.SHIP); if (own) res3(f, 'cargo'); }
      const sound = isO(f) && ['hin', 'halt', 'rueck'].indexOf(f.st) >= 0 && Array.isArray(f.to) && fin(f.to[0]) && fin(f.to[1]) && fin(f.st === 'hin' ? f.t1 : f.st === 'halt' ? f.t2 : f.t3) &&
        Object.keys(f.ships).some(id => f.ships[id] > 0) && (!own || (Array.isArray(f.from) && typeof f.m === 'string' && fin(f.dur)));
      if (sound) { fleets.push(f); continue; }
      n++;
      if (home) { addUnits(home.ships, f.ships); addRes(home, f.cargo); }
    }
    s.fleets = fleets;

    const boosts = s.boosts.filter(b => isO(b) && fin(b.until) && fin(b.mult) && typeof b.key === 'string'); n += s.boosts.length - boosts.length; s.boosts = boosts;
    const msgs = s.msgs.filter(isO); n += s.msgs.length - msgs.length; s.msgs = msgs;
    for (const m of msgs) { if (!fin(m.id)) { m.id = s.nextId++; n++; } num(m, 't', s.t); str(m, 'title', ''); str(m, 'body', ''); str(m, 'type', 'system'); }
    for (const k in s.npc) {
      const x = s.npc[k];
      if (!isO(x)) { delete s.npc[k]; n++; continue; }
      num(x, 't', s.t);
      if (x.s != null) units(obj(x, 's'), D.SHIP);
      if (x.d != null) units(obj(x, 'd'), D.DEF);
      if (x.r != null && !cost3(x.r)) { delete x.r; n++; }
    }
    for (const k in s.debris) if (!isO(s.debris[k]) || !fin(s.debris[k].erz) || !fin(s.debris[k].sil)) { delete s.debris[k]; n++; }
    if (s.trader != null && !(isO(s.trader) && fin(s.trader.until) && Array.isArray(s.trader.offers))) { s.trader = null; n++; }
    if (s.boss != null && !(isO(s.boss) && isO(s.boss.s) && ['sys', 'until', 'moveAt', 'born', 'l'].every(k => fin(s.boss[k])))) { s.boss = null; n++; }
    if (s.boss) units(s.boss.s, D.SHIP);
    if (s.flag != null) {
      const l = isO(s.flag) ? Math.floor(Number(s.flag.lvl)) : 0;
      if (!(l >= 1)) { s.flag = null; n++; }
      else { if (s.flag.lvl !== l) { s.flag.lvl = l; n++; } str(s.flag, 'name', 'Flaggschiff'); if (s.flag.until != null) num(s.flag, 'until', 0); }
    }
    if (s.daily != null && !(isO(s.daily) && Array.isArray(s.daily.tasks))) { s.daily = null; n++; }
    if (s.mkt != null && !(isO(s.mkt) && fin(s.mkt.v) && fin(s.mkt.t))) { delete s.mkt; n++; }
    return n;
  }

  /* Ergänzt fehlende Felder, damit Spielstände älterer Versionen nach einem Update weiterlaufen. */
  E.migrate = function (s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.planets) || !s.planets.length || typeof s.t !== 'number' || !isFinite(s.t)) throw new Error('Kein gültiger Sternwerk-Spielstand');
    const base = { relikte: 0, tech: {}, rq: [], fleets: [], npc: {}, debris: {}, boosts: [], hostility: {}, msgs: [], stats: {}, mission: 0, daily: null, trader: null, won: false, intro: false, name: 'Kommandant', officers: {} };
    for (const k in base) if (s[k] == null && base[k] !== null) s[k] = base[k];
    if (!s.timers) s.timers = { event: s.t + 15 * MIN, raid: 0, protect: true };
    if (!s.settings) s.settings = { raids: 'normal' };
    if (!s.hostT) s.hostT = s.t;
    if (!s.nextId) s.nextId = 1000;
    for (const id of D.TECH_ORDER) if (s.tech[id] == null) s.tech[id] = 0;
    for (const p of s.planets) {
      if (!p || typeof p !== 'object') continue;
      if (p.bld && typeof p.bld === 'object') for (const id of D.BLD_ORDER) if (p.bld[id] == null) p.bld[id] = 0;
      p.bq = p.bq || []; p.sq = p.sq || []; p.ships = p.ships || {}; p.def = p.def || {};
      if (!p.t) p.t = s.t;
    }
    let fixed = repair(s);
    s.v = D.SAVE_VERSION;
    if (E.hooks.ensure) E.hooks.ensure(s);
    if (E.hooks.fix) fixed += E.hooks.fix(s);              // die Felder der Erweiterungen (world2.js)
    if (fixed) s._fixed = fixed;
    return s;
  };

  /* Interna für world.js und Tests */
  E._ = { rnd, rint, pick, clamp, weighted, hash, mulberry, accrue, accrueAll, makePlanet, pay, refund, addRes, addUnits, msg, log, stat, ok, fail, grow, levelSum, HOUR, MIN };
  return E;
});
