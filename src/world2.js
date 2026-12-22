/* Sternwerk – Erweiterungen seit Version 1.4:
   Diplomatie, Eroberung, Invasion aus dem Tiefraum, Megaprojekte, Daueraufträge, Flottenvorlagen,
   Module fürs Flaggschiff, Veteranen, Ereignisse mit Entscheidung, Erfolge.
   Die Zahlen dazu stehen am Ende von data.js. Eingehängt wird alles über E.hooks in engine.js und world.js. Kein DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.SW);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const D = E.D, K = D.K, I = E._, W = E._w;
  const rnd = I.rnd, rint = I.rint, pick = I.pick, clamp = I.clamp, weighted = I.weighted, msg = I.msg, log = I.log, stat = I.stat, ok = I.ok, fail = I.fail;
  const HOUR = I.HOUR, MIN = I.MIN, sum3 = E.sum3, fmt = W.fmt, coord = W.coord, copy = W.copy, nonZero = W.nonZero, niceRound = W.niceRound;
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const res3 = a => ({ erz: a[0], sil: a[1], he3: a[2] });
  const avgTech = s => Math.floor(((s.tech.waffen || 0) + (s.tech.schild || 0) + (s.tech.panzer || 0)) / 3);
  const richest = s => { let tgt = s.planets[0], best = -1; for (const p of s.planets) { const v = p.res.erz + p.res.sil * 1.6 + p.res.he3 * 3.2; if (v > best) { best = v; tgt = p; } } return tgt; };
  const raidsOn = s => s.settings.raids !== 'aus' && !(s._catch && s._catch.raids >= s._catch.limit);
  const countRaid = s => { if (s._catch) s._catch.raids++; };

  /* Fehlende Felder ergänzen: neue Spiele und Spielstände aus älteren Versionen */
  function ensure(s) {
    if (!s.dip) s.dip = {};
    for (const f of D.DIP.order) if (!s.dip[f]) s.dip[f] = { rep: -8 * ((s.hostility && s.hostility[f]) || 0) || 0, pact: false, truce: 0, gift: 0, job: null, jobAt: 0 };
    if (!s.mega) s.mega = {};
    for (const id of D.MEGA.order) if (!s.mega[id]) s.mega[id] = { lvl: 0, end: 0 };
    if (!s.orders) s.orders = [];
    if (!s.tpl) s.tpl = [];
    if (!s.mods) s.mods = [];
    if (!s.vet) s.vet = {};
    if (!s.ach) s.ach = {};
    if (!s.achSeen) s.achSeen = {};
    if (s.story === undefined) s.story = null;
    if (s.inv === undefined) s.inv = null;
    if (!s.dipT) s.dipT = s.t;
    return s;
  }
  E.hooks.ensure = ensure;
  /* Beim Laden: die Felder dieser Datei in Form bringen (siehe repair in engine.js). Liefert, wie oft eingegriffen wurde. */
  E.hooks.fix = function (s) {
    let n = 0;
    const isO = x => !!x && typeof x === 'object' && !Array.isArray(x), fin = x => typeof x === 'number' && isFinite(x);
    for (const f of D.DIP.order) if (!(isO(s.dip[f]) && fin(s.dip[f].rep))) { delete s.dip[f]; n++; }
    for (const id of D.MEGA.order) if (!(isO(s.mega[id]) && fin(s.mega[id].lvl) && fin(s.mega[id].end))) { delete s.mega[id]; n++; }
    for (const k of ['orders', 'tpl', 'mods']) if (!Array.isArray(s[k])) { s[k] = []; n++; }
    for (const k of ['vet', 'ach', 'achSeen']) if (!isO(s[k])) { s[k] = {}; n++; }
    const orders = s.orders.filter(o => isO(o) && fin(o.id) && Array.isArray(o.to) && typeof o.m === 'string' && isO(o.ships) && isO(o.cargo) && fin(o.pause)); n += s.orders.length - orders.length; s.orders = orders;
    for (const o of orders) for (const id in o.ships) if (!D.SHIP[id]) { delete o.ships[id]; n++; }
    const tpl = s.tpl.filter(x => isO(x) && fin(x.id) && isO(x.ships)); n += s.tpl.length - tpl.length; s.tpl = tpl;
    for (const x of tpl) { for (const id in x.ships) if (!D.SHIP[id] || !(fin(x.ships[id]) && x.ships[id] >= 1)) { delete x.ships[id]; n++; } if (typeof x.name !== 'string') { x.name = 'Vorlage'; n++; } }
    const mods = s.mods.filter(m => isO(m) && fin(m.id)); n += s.mods.length - mods.length; s.mods = mods;
    if (s.story != null && !(isO(s.story) && D.STORIES.some(x => x.id === s.story.id) && fin(s.story.until))) { s.story = null; n++; }
    if (s.inv != null && !(isO(s.inv) && Array.isArray(s.inv.nodes) && typeof s.inv.st === 'string')) { s.inv = null; n++; }
    if (s.plan != null && !(isO(s.plan) && typeof s.plan.k === 'string' && typeof s.plan.id === 'string')) { delete s.plan; n++; }
    ensure(s);
    return n;
  };

  /* ================= Stellgrößen für den Spielkern ================= */
  const megaLvl = (s, id) => (s.mega && s.mega[id] ? s.mega[id].lvl : 0);
  E.megaLvl = megaLvl;
  function pactLvl(s, f) { const d = s.dip && s.dip[f]; return d && d.pact ? (d.rep >= D.DIP.allyAt ? 2 : d.rep >= D.DIP.pactAt ? 1 : 0) : 0; }
  E.pactLvl = pactLvl;
  const boostOf = (s, key) => { let m = 1; for (const b of s.boosts) if (b.key === key && b.until > s.t) m *= b.mult; return m; };
  E.hooks.mod = function (s, key) {
    switch (key) {
      case 'mine': return (1 + D.MEGA.dyson.per * megaLvl(s, 'dyson')) * (s.inv && s.inv.st === 'done' ? D.INV.bonus : 1);
      case 'research': return (1 + 0.1 * pactLvl(s, 'oom')) * boostOf(s, 'research');
      case 'unit': return (1 + D.MEGA.ring.per * megaLvl(s, 'ring')) * boostOf(s, 'unit');
      case 'fee': return [1, 0.5, 0.25][pactLvl(s, 'zinnober')];
      case 'exp': return 1 + D.MEGA.ohr.per * megaLvl(s, 'ohr');
      case 'flagSpeed': { const m = s.flag && s.flag.mod && s.flag.mod.antrieb; return m ? 1 + D.MOD.per.antrieb * m.tier : 1; }
    }
    return 1;
  };
  /* Eigene Seite im Kampf: Ränge der Veteranen, Bündnis mit Haus Varkane, Module des Flaggschiffs */
  E.hooks.own = function (s, o) {
    o.vet = E.vetRanks(s);
    const a = 1 + 0.05 * pactLvl(s, 'varkane');
    if (a > 1) o.atk = a;
    const m = s.flag && s.flag.mod;
    if (m) o.fm = { a: 1 + D.MOD.per.waffe * (m.waffe ? m.waffe.tier : 0), d: 1 + D.MOD.per.schild * (m.schild ? m.schild.tier : 0) };
    return o;
  };
  E.hooks.expSlots = s => (megaLvl(s, 'ohr') >= 3 ? 1 : 0);
  E.hooks.raidDelay = s => megaLvl(s, 'ohr') * 2 * MIN;
  E.hooks.flight = function (s, p, t, dur) {             // Sprungtor: nur zwischen eigenen Welten
    const l = megaLvl(s, 'tor');
    if (!l || t.kind !== 'own') return dur;
    return l >= D.MEGA.max ? Math.min(dur, 10000) : Math.round(dur * (1 - D.MEGA.tor.per * l));
  };

  /* ================= Veteranen ================= */
  const VET_IDS = D.SHIP_ORDER.filter(id => D.SHIP[id].a >= 40 && !D.SHIP[id].unique && id !== 'siedler');
  E.vetIds = VET_IDS;
  E.vetRank = function (s, id) {
    const xp = (s.vet && s.vet[id]) || 0, c = sum3(D.SHIP[id].cost);
    let r = 0;
    while (r < D.VET.max && xp >= D.VET.steps[r] * c) r++;
    return r;
  };
  E.vetRanks = function (s) { const o = {}; for (const id of VET_IDS) { const r = E.vetRank(s, id); if (r) o[id] = r; } return o; };
  E.vetInfo = function (s, id) {
    if (VET_IDS.indexOf(id) < 0) return null;
    const c = sum3(D.SHIP[id].cost), xp = (s.vet && s.vet[id]) || 0, r = E.vetRank(s, id);
    const lo = r ? D.VET.steps[r - 1] * c : 0, hi = r < D.VET.max ? D.VET.steps[r] * c : null;
    return { rank: r, max: D.VET.max, name: D.VET.names[r], xp: xp, lo: lo, hi: hi, frac: hi ? clamp((xp - lo) / (hi - lo), 0, 1) : 1, atk: Math.round(D.VET.atk * r * 100), hull: Math.round(D.VET.hull * r * 100) };
  };
  /* Erfahrung nach einem Kampf: der Wert der zerstörten Gegner, verteilt nach Feuerkraft. Abwehr und Flaggschiff feuern mit, lernen aber nichts. */
  function gainXp(s, r, side, data) {
    const mine = side === 'att' ? r.att : r.def.ships, foes = side === 'att' ? [[r.def.ships, D.SHIP], [r.def.def, D.DEF]] : [[r.att, D.SHIP]];
    let V = 0, pow = 0;
    for (const x of foes) for (const id in x[0].before) V += (x[0].before[id] - (x[0].after[id] || 0)) * sum3(x[1][id].cost);
    if (V <= 0) return;
    for (const id in mine.before) pow += mine.before[id] * D.SHIP[id].a;
    if (side === 'def') for (const id in r.def.def.before) pow += r.def.def.before[id] * D.DEF[id].a;
    if (pow <= 0) return;
    const up = [];
    for (const id in mine.before) {
      if (VET_IDS.indexOf(id) < 0) continue;
      const before = E.vetRank(s, id);
      s.vet[id] = (s.vet[id] || 0) + V * mine.before[id] * D.SHIP[id].a / pow;
      const after = E.vetRank(s, id);
      if (after > before) up.push([id, after]);
    }
    if (up.length) { data.vet = up; for (const u of up) log(s, 'flotte', D.SHIP[u[0]].name + ': jetzt ' + D.VET.names[u[1]] + ' (Rang ' + u[1] + ')'); }
  }

  /* ================= Module fürs Flaggschiff ================= */
  E.modLabel = m => m.name + ', Güte ' + ROMAN[m.tier];
  E.modEffect = m => '+' + Math.round(D.MOD.per[m.slot] * m.tier * 100) + ' % ' + D.MOD.text[m.slot];
  function rollModule(s, lvl) {
    const row = D.MOD.drop.find(x => lvl <= x[0]) || D.MOD.drop[D.MOD.drop.length - 1], slot = pick(D.MOD.slots);
    return { id: s.nextId++, slot: slot, tier: weighted(row[1]), name: pick(D.MOD.names[slot]) };
  }
  function dropModule(s, lvl, data, chance) {
    if (E.rand() >= chance) return;
    const m = rollModule(s, lvl);
    if (s.mods.length >= D.MOD.max) {
      const rel = D.MOD.scrap[m.tier]; s.relikte += rel;
      data.note = 'In den Trümmern lag ein Modul, aber dein Modullager ist voll: Es wurde für ' + rel + (rel === 1 ? ' Relikt' : ' Relikte') + ' zerlegt.';
      return;
    }
    s.mods.push(m); data.mod = m; stat(s, 'modsFound');
    data.note = 'In den Trümmern lag ein Modul fürs Flaggschiff: ' + E.modLabel(m) + '.';
  }
  E.modGive = (s, lvl) => { const m = rollModule(ensure(s), lvl); s.mods.push(m); return m; };      // für Tests und Belohnungen
  E.modEquip = function (s, id) {
    if (!s.flag) return fail('Du hast noch kein Flaggschiff');
    const i = s.mods.findIndex(m => m.id === id);
    if (i < 0) return fail('Modul nicht gefunden');
    const m = s.mods[i], eq = s.flag.mod || (s.flag.mod = {});
    s.mods.splice(i, 1);
    if (eq[m.slot]) s.mods.push(eq[m.slot]);
    eq[m.slot] = m; s._dirty = true;
    return ok({ mod: m });
  };
  E.modRemove = function (s, slot) {
    const eq = s.flag && s.flag.mod;
    if (!eq || !eq[slot]) return fail('Der Steckplatz ist leer');
    if (s.mods.length >= D.MOD.max) return fail('Das Modullager ist voll');
    s.mods.push(eq[slot]); delete eq[slot]; s._dirty = true;
    return ok();
  };
  E.modScrap = function (s, id) {
    const i = s.mods.findIndex(m => m.id === id);
    if (i < 0) return fail('Modul nicht gefunden');
    const rel = D.MOD.scrap[s.mods[i].tier];
    s.mods.splice(i, 1); s.relikte += rel; s._dirty = true;
    return ok({ relikte: rel });
  };

  /* ================= Diplomatie ================= */
  E.dipStage = rep => D.DIP.stages.find(x => rep >= x[0]) || D.DIP.stages[D.DIP.stages.length - 1];      // [ab Ansehen, Name]
  function addRep(s, f, n) {
    const d = ensure(s).dip[f];
    if (!d || !n) return;
    const before = E.dipStage(d.rep)[1];
    d.rep = clamp(Math.round(d.rep + n), -100, 100);
    if (d.pact && d.rep < D.DIP.pactAt) { d.pact = false; msg(s, 'ereignis', 'Handelsvertrag gekündigt: ' + D.FACTION[f].name, D.FACTION[f].name + ' hat den Handelsvertrag aufgekündigt. Ab „Wohlgesonnen“ kannst du einen neuen schließen.'); }
    const after = E.dipStage(d.rep)[1];
    if (after !== before) log(s, 'ereignis', D.FACTION[f].name + ' ist jetzt: ' + after);
    s._dirty = true;
  }
  E.dipAdd = addRep;
  const hoursCost = (s, h) => { const P = W.prodPerHour(s, s.t); return [niceRound(Math.max(1500, P.erz * h)), niceRound(Math.max(900, P.sil * h)), 0]; };
  function nearestNest(s, F) {                           // Piratennest in oder nahe ihrem Gebiet, das in Reichweite deiner Flotten liegt
    const top = (s.stats.maxBeaten || 0) + 6;
    let best = null, bd = 99;
    for (const k in s.npc) {
      const n = s.npc[k];
      if (n.k !== 'pirat' || n.v || n.l > top) continue;
      const sys = +k.split(':')[0], dist = sys < F.from ? F.from - sys : sys > F.to ? sys - F.to : 0;
      if (dist <= 6 && dist < bd) { bd = dist; best = { key: k, npc: n }; }
    }
    return best;
  }
  function rollJob(s, f, T) {
    const d = s.dip[f], F = D.FACTION[f], P = W.prodPerHour(s, T), nest = nearestNest(s, F), types = [['lief', 45]];
    if (nest) types.push(['kopf', 40]);
    if (d.rep >= 0) types.push(['schlag', 15]);
    const type = weighted(types), until = T + D.DIP.jobH * HOUR;
    if (type === 'lief') { const res = pick(D.RES); d.job = { type: type, res: res, amt: niceRound(Math.max(2000, P[res] * 0.8)), until: until, r: { relikte: 1 } }; }
    else if (type === 'kopf') d.job = { type: type, key: nest.key, name: nest.npc.n, until: until, r: { relikte: 1, erz: niceRound(Math.max(2000, P.erz * 0.5)), sil: niceRound(Math.max(1200, P.sil * 0.5)) } };
    else d.job = { type: type, foe: D.DIP.rival[f], until: until, r: { relikte: 2 } };
    log(s, 'ereignis', 'Neuer Auftrag: ' + F.name);
    s._dirty = true;
  }
  function jobDone(s, f, T) {
    const d = s.dip[f], j = d.job, F = D.FACTION[f];
    if (!j) return;
    W.give(s, s.planets[0], j.r);
    d.job = null; d.jobAt = T + rnd(D.DIP.jobGapMin[0], D.DIP.jobGapMin[1]) * MIN;
    stat(s, 'dipJobs');
    addRep(s, f, D.DIP.jobRep);
    msg(s, 'ereignis', 'Auftrag erfüllt: ' + F.name, F.name + ' ist zufrieden. Ansehen +' + D.DIP.jobRep + ', dazu ' + (j.r.relikte === 1 ? '1 Relikt' : j.r.relikte + ' Relikte') +
      (j.r.erz ? ' und ' + W.lootText({ erz: j.r.erz, sil: j.r.sil || 0, he3: 0 }) + ' für die Heimatwelt' : '') + '.');
  }
  /* Auskunft für die Oberfläche: Stand, was geht, was es kostet */
  E.dipInfo = function (s, p, f) {
    const d = ensure(s).dip[f], F = D.FACTION[f], T = s.t, st = E.dipStage(d.rep), lvl = pactLvl(s, f);
    const o = { f: f, name: F.name, rep: d.rep, stage: st[1], hostile: d.rep <= D.DIP.hostileAt, pact: lvl, pactText: D.DIP.pact[f], truce: d.truce > T ? d.truce : 0, job: d.job, jobAt: d.jobAt };
    o.gift = { cost: hoursCost(s, D.DIP.giftHours), rep: D.DIP.giftRep };
    o.gift.err = o.hostile ? 'Feindselige Imperien nehmen keine Geschenke an' : d.gift && T - d.gift < D.DIP.giftGapH * HOUR ? 'Erst wieder in ' + Math.ceil((d.gift + D.DIP.giftGapH * HOUR - T) / MIN) + ' Minuten' : d.rep >= 100 ? 'Mehr Ansehen geht nicht' : !E.afford(p, o.gift.cost) ? 'Rohstoffe fehlen' : null;
    o.pactErr = d.pact ? 'Vertrag läuft' : d.rep < D.DIP.pactAt ? 'Erst ab „Wohlgesonnen“ (Ansehen ' + D.DIP.pactAt + ')' : s.relikte < D.DIP.pactCost ? 'Zu wenig Relikte' : null;
    o.truceCost = hoursCost(s, D.DIP.truceHours);
    o.truceErr = o.truce ? 'Waffenruhe läuft' : d.rep >= -10 ? 'Nicht nötig' : !E.afford(p, o.truceCost) ? 'Rohstoffe fehlen' : null;
    if (d.job && d.job.type === 'lief') o.deliverErr = p.res[d.job.res] >= d.job.amt ? null : 'Auf ' + p.name + ' liegt zu wenig ' + D.RES_NAME[d.job.res];
    return o;
  };
  E.dipGift = function (s, p, f) {
    const i = E.dipInfo(s, p, f);
    if (i.gift.err) return fail(i.gift.err);
    I.pay(p, i.gift.cost); s.dip[f].gift = s.t; addRep(s, f, D.DIP.giftRep);
    return ok();
  };
  E.dipPact = function (s, f) {
    const i = E.dipInfo(s, s.planets[0], f);
    if (i.pactErr) return fail(i.pactErr);
    s.relikte -= D.DIP.pactCost; s.dip[f].pact = true; stat(s, 'pacts'); s._dirty = true;
    return ok();
  };
  E.dipTruce = function (s, p, f) {
    const i = E.dipInfo(s, p, f), d = s.dip[f];
    if (i.truceErr) return fail(i.truceErr);
    I.pay(p, i.truceCost);
    d.truce = s.t + D.DIP.truceH * HOUR; s.hostility[f] = 0;
    if (d.rep < D.DIP.hostileAt + 5) addRep(s, f, D.DIP.hostileAt + 5 - d.rep);
    s._dirty = true;
    return ok();
  };
  E.dipDeliver = function (s, p, f) {
    const d = ensure(s).dip[f], j = d.job;
    if (!j || j.type !== 'lief') return fail('Dieser Auftrag ist keine Lieferung');
    if (p.res[j.res] < j.amt) return fail('Auf ' + p.name + ' liegt zu wenig ' + D.RES_NAME[j.res]);
    p.res[j.res] -= j.amt;
    jobDone(s, f, s.t);
    return ok();
  };
  function dipAfterAttack(s, c) {
    const n = c.npc, T = c.T, won = c.r.winner === 'att';
    if (n.f && s.dip[n.f]) {
      const d = s.dip[n.f];
      let delta = c.conq ? D.DIP.conquer : n.cap ? D.DIP.capital : D.DIP.attack;
      if (d.truce > T) { delta += D.DIP.breach; d.truce = 0; c.data.breach = n.f; }
      addRep(s, n.f, delta);
    }
    if (!won) return;
    const sys = +c.key.split(':')[0];
    if (n.k === 'pirat' && n.b === 1) for (const f of D.DIP.order) { const F = D.FACTION[f]; if (sys >= F.from - 2 && sys <= F.to + 2) addRep(s, f, D.DIP.pirate); }
    for (const f of D.DIP.order) {
      const j = s.dip[f].job;
      if (j && ((j.type === 'kopf' && j.key === c.key) || (j.type === 'schlag' && n.f === j.foe))) jobDone(s, f, T);
    }
  }
  function dipTick(s, now) {
    if ((s.stats.won || 0) < 5) return;                  // die Imperien bemerken dich erst, wenn du dir einen Namen gemacht hast
    for (const f of D.DIP.order) {
      const d = s.dip[f];
      if (d.job && d.job.until <= now) { d.job = null; d.jobAt = now + rnd(D.DIP.jobGapMin[0], D.DIP.jobGapMin[1]) * MIN; s._dirty = true; }
      if (!d.job) { if (!d.jobAt) d.jobAt = now + rnd(15, 45) * MIN; else if (now >= d.jobAt) rollJob(s, f, now); }
    }
    if (now - s.dipT > 6 * HOUR) {                       // Groll verblasst: alle sechs Stunden ein Punkt
      const n = Math.floor((now - s.dipT) / (6 * HOUR));
      for (const f of D.DIP.order) if (s.dip[f].rep < 0) s.dip[f].rep = Math.min(0, s.dip[f].rep + n);
      s.dipT += n * 6 * HOUR;
    }
    const hostile = D.DIP.order.some(f => s.dip[f].rep <= D.DIP.hostileAt && s.dip[f].truce <= now);
    if (hostile && !s.timers.dipRaid && s.settings.raids !== 'aus') s.timers.dipRaid = now + rnd(D.DIP.raidH[0], D.DIP.raidH[1]) * HOUR;
  }
  function dipRaid(s, T) {                               // Strafexpedition eines feindseligen Imperiums
    s.timers.dipRaid = 0;
    const foes = D.DIP.order.filter(f => s.dip[f].rep <= D.DIP.hostileAt && s.dip[f].truce <= T);
    if (!foes.length || !raidsOn(s)) return;
    const f = pick(foes), F = D.FACTION[f];
    if (s.fleets.some(x => x.own === 'n' && x.src === f)) return;
    countRaid(s);
    W.spawnRaid(s, T, { budget: Math.max(8000, E.spent(s).eco * 0.12), src: f, from: [F.cap[0], F.cap[1]], target: richest(s), delay: rnd(10, 15) * MIN });
  }

  /* ================= Eroberung ================= */
  E.maxVassals = s => D.CONQ.vassals + Math.floor((s.tech.computer || 0) / D.CONQ.perComputer);
  E.vassals = function (s) { const o = []; for (const k in s.npc) if (s.npc[k].v) o.push({ key: k, co: k.split(':').map(Number), npc: s.npc[k] }); return o; };
  E.tributeOf = (kind, lvl) => E.npcTemplate(kind, lvl).res.map(x => Math.round(x * D.CONQ.tribute));
  const under = (s, mode) => s.fleets.filter(f => f.own === 'p' && f.st === 'hin' && ((mode === 'kolonie' && f.m === 'kolonie') || (f.m === 'eroberung' && f.mode === mode))).length;
  E.hooks.conquerCheck = function (s, t, mode) {
    if (t.kind !== 'npc' || t.boss || t.npc.cap || t.npc.k === 'wrack' || t.npc.v) return 'Diese Welt lässt sich nicht erobern';
    if (mode === 'kolonie') { if (s.planets.length + under(s, 'kolonie') >= E.maxPlanets(s)) return 'Für eine weitere Kolonie fehlt Astrokartografie'; }
    else if (E.vassals(s).length + under(s, 'tribut') >= E.maxVassals(s)) return 'Mehr Tributwelten kannst du nicht halten. Der Leitrechner bringt weitere.';
    return null;
  };
  /* Nach einem gewonnenen Angriff mit dem Auftrag "Erobern": Die Besatzung des Siedlerschiffs übernimmt die Welt. */
  E.hooks.conquer = function (s, f, n, k, T, data, lvl) {
    const co = k.split(':').map(Number);
    let mode = f.mode;
    if (mode === 'kolonie' && s.planets.length >= E.maxPlanets(s)) mode = 'tribut';
    if (mode === 'tribut' && E.vassals(s).length >= E.maxVassals(s)) return null;      // kein Platz mehr: es bleibt bei einem gewöhnlichen Sieg
    f.ships.siedler -= 1; if (f.ships.siedler <= 0) delete f.ships.siedler;
    stat(s, 'conquered'); data.conq = mode;
    if (mode === 'tribut') {
      n.v = 1; n.tr = E.tributeOf(n.k, lvl); n.spy = null; s._trib = null;
      return { title: 'Unterworfen: ' + n.n + ' ' + coord(co), body: n.n + ' zahlt ab jetzt Tribut an deine Heimatwelt: ' + W.lootText(res3(n.tr)) + ' je Stunde. Beute: ' + W.lootText(data.loot) + '.' };
    }
    const p = I.makePlanet(s, n.n, co[0], co[1], T), L = clamp(Math.round(lvl * 0.5), 2, 14);
    const want = { erzmine: L, silmine: L - 1, he3: Math.max(1, L - 2), solar: L + 1, erzlager: Math.ceil(L / 3), sillager: Math.ceil(L / 3), he3tank: Math.ceil(L / 4), robo: Math.floor(L / 4), werft: Math.floor(L / 5) };
    let sum = 0; for (const id in want) sum += want[id];
    const scale = Math.min(1, p.fields * 0.6 / sum);       // höchstens 60 % der Felder sind schon bebaut
    for (const id in want) p.bld[id] = Math.max(id === 'erzmine' || id === 'silmine' || id === 'solar' ? 1 : 0, Math.floor(want[id] * scale));
    const cap = E.rates(s, p, T).cap;
    D.RES.forEach((r, i) => { p.res[r] = Math.min(cap[r], Math.floor(n.r[i]) + f.cargo[r]); });
    I.addUnits(p.ships, nonZero(f.ships));
    s.planets.push(p); stat(s, 'colonies'); delete s.npc[k];
    return { stay: true, title: 'Erobert: ' + p.name + ' ' + coord(co), body: p.name + ' gehört jetzt dir: ' + D.POS[p.pos].name + ' mit ' + p.fields + ' Feldern, die Minen laufen schon. Deine Flotte bleibt als Besatzung dort. Tippe oben links auf den Planetennamen, um zu wechseln.' };
  };
  E.vassalFree = function (s, k) {
    const n = s.npc[k];
    if (!n || !n.v) return fail('Das ist keine Tributwelt');
    delete n.v; delete n.tr; s._trib = null; s._dirty = true;
    return ok();
  };
  E.tribute = function (s) {                             // Summe aller Tribute je Stunde
    if (!s._trib) { const t = { erz: 0, sil: 0, he3: 0, n: 0 }; for (const k in s.npc) { const n = s.npc[k]; if (n.v && n.tr) { t.erz += n.tr[0]; t.sil += n.tr[1]; t.he3 += n.tr[2]; t.n++; } } s._trib = t; }
    return s._trib;
  };
  E.hooks.income = (s, p) => (p === s.planets[0] && E.tribute(s).n ? s._trib : null);

  /* ================= Invasion aus dem Tiefraum ================= */
  E.hooks.foeIn = (s, sys, pos) => (pos === K.invPos && s.inv ? s.inv.nodes.find(n => n.sys === sys) || null : null);
  function invWave(s, T) {
    const V = s.inv, B = D.INV, eco = E.spent(s).eco, used = {};
    V.wave++; V.st = 'run'; V.nodes = [];
    const last = V.wave >= B.waves, count = B.nodes[V.wave - 1];
    for (let i = 0; i < count; i++) {
      let sys = 2;
      for (let k = 0; k < 60; k++) { sys = rint(2, K.systems - 1); if (!used[sys]) break; }
      used[sys] = 1;
      const budget = Math.max(150000, eco * B.budget[V.wave - 1]), fl = W.fleetForBudget(budget);
      const cheap = Object.keys(fl.ships).sort((a, b) => sum3(D.SHIP[a].cost) - sum3(D.SHIP[b].cost))[0];
      fl.ships[cheap] += Math.max(0, Math.floor((budget - E.fleetStats(s, fl.ships).value) / sum3(D.SHIP[cheap].cost)));
      const value = E.fleetStats(s, fl.ships).value;
      V.nodes.push({ id: s.nextId++, k: 'inv', n: last ? B.last : B.names[i], l: fl.lvl, sys: sys, s: fl.ships, v0: value, tech: Math.min(fl.tech + 1, avgTech(s) + 3),
        r: [0.5, 0.35, 0.15].map(x => Math.round(value * B.loot * x)), rel: last ? 10 : 2 + V.wave, spy: null, raidAt: T + rnd(B.raidH[0], B.raidH[1]) * HOUR });
    }
    s._dirty = true;
    msg(s, 'alarm', 'Invasion: Welle ' + V.wave + ' von ' + B.waves,
      last ? B.last + ' ist in System ' + V.nodes[0].sys + ' aus dem Tiefraum gekommen: das Mutterschiff der Stillen. Schäden bleiben zwischen deinen Angriffen bestehen. Fällt es, ist die Invasion vorbei.'
        : B.name + ' sind mit ' + count + ' Schwärmen in den Sternenarm eingefallen: ' + V.nodes.map(n => n.n + ' in System ' + n.sys).join(', ') + '. Die Karte zeigt sie in Violett. Jeder Schwarm schickt Verbände gegen deine Welten, bis du ihn zerschlägst. Schäden bleiben zwischen deinen Angriffen bestehen.',
      { kind: 'inv', sys: V.nodes[0].sys });
  }
  E.hooks.foeDead = function (s, node, T, data) {
    const V = s.inv, B = D.INV;
    V.nodes = V.nodes.filter(n => n !== node); s._dirty = true;
    if (V.nodes.length) return;
    stat(s, 'invWaves');
    if (V.wave < B.waves) {
      const rel = 3 + 2 * V.wave; s.relikte += rel;
      V.st = 'pause'; s.timers.inv = T + rnd(B.pauseH[0], B.pauseH[1]) * HOUR;
      msg(s, 'system', 'Welle ' + V.wave + ' zurückgeschlagen', 'Der letzte Schwarm dieser Welle ist zerschlagen. Die Werften des Sternenarms schicken dir ' + rel + ' Relikte. Im Tiefraum sammelt sich schon die nächste Welle.');
    } else {
      s.relikte += 20; V.st = 'done'; s.timers.inv = 0;
      msg(s, 'system', 'Der Sternenarm hält', B.last + ' ist gefallen, die Stillen ziehen sich in den Tiefraum zurück. Du bekommst 20 Relikte, und aus den Trümmern des Mutterschiffs entsteht neue Fördertechnik: Alle Minen fördern von nun an 10 % mehr.');
    }
  };
  function invRaid(s, node, T) {
    node.raidAt = T + rnd(D.INV.raidH[0], D.INV.raidH[1]) * HOUR; s._dirty = true;
    if (!raidsOn(s) || s.fleets.some(x => x.own === 'n' && x.src === 'inv')) return;
    countRaid(s);
    W.spawnRaid(s, T, { budget: Math.max(10000, E.spent(s).eco * D.INV.raid * (1 + 0.25 * s.inv.wave)), src: 'inv', from: [node.sys, 1], target: richest(s), delay: rnd(10, 14) * MIN });
  }
  E.invInfo = function (s) {
    const V = s.inv;
    if (!V) return null;
    return { wave: V.wave, waves: D.INV.waves, st: V.st, nodes: V.nodes, next: V.st === 'pause' || V.st === 'wait' ? s.timers.inv : 0 };
  };

  /* ================= Megaprojekte ================= */
  E.megaCost = (id, lvl) => D.MEGA[id].cost.map(c => c * Math.pow(D.MEGA.grow, lvl - 1));
  E.megaInfo = function (s, p, id) {
    const def = D.MEGA[id], m = ensure(s).mega[id], next = m.lvl + 1, miss = E.reqMissing(s, p, def.req);
    const o = { id: id, lvl: m.lvl, max: D.MEGA.max, end: m.end, miss: miss, cost: null, time: 0, err: null };
    if (m.lvl >= D.MEGA.max) return o;
    o.cost = E.megaCost(id, next); o.time = D.MEGA.stepMin * next * MIN;
    o.err = m.end ? 'Etappe ' + next + ' ist im Bau' : miss.length ? 'Benötigt ' + miss.join(', ') : !E.afford(p, o.cost) ? 'Rohstoffe fehlen' : null;
    return o;
  };
  E.megaBuild = function (s, p, id) {
    const i = E.megaInfo(s, p, id);
    if (!i.cost) return fail('Fertig gebaut');
    if (i.err) return fail(i.err);
    I.pay(p, i.cost); s.mega[id].end = s.t + i.time; s._dirty = true;
    return ok({ time: i.time });
  };
  E.megaSpeed = function (s, id) {
    const m = ensure(s).mega[id];
    if (!m.end || m.end <= s.t) return fail('Nichts in Arbeit');
    const c = E.speedCost(m.end - s.t);
    if (s.relikte < c) return fail('Zu wenig Relikte');
    s.relikte -= c; m.end = s.t;
    E.advance(s, s.t + 1);
    return ok();
  };
  function megaDone(s, id) {
    const m = s.mega[id], def = D.MEGA[id];
    m.lvl++; m.end = 0; stat(s, 'megaStages'); s._dirty = true;
    log(s, 'bau', def.name + ': Etappe ' + m.lvl + ' fertig');
    if (m.lvl >= D.MEGA.max) msg(s, 'system', def.name + ' vollendet', 'Alle fünf Etappen stehen. ' + def.eff + (def.done ? ' ' + def.done : ''));
  }
  const megaSpent = s => { let v = 0; for (const id of D.MEGA.order) for (let l = 1; l <= megaLvl(s, id); l++) v += sum3(E.megaCost(id, l)); return v; };
  const spent0 = E.spent;
  E.spent = function (s) { const x = spent0(s); x.eco += megaSpent(s); return x; };

  /* ================= Daueraufträge ================= */
  E.orderSlots = s => 1 + Math.floor((s.tech.computer || 0) / 2);
  E.orderCreate = function (s, p, o) {                   // o: { to, m, ships, cargo, pause in Minuten }
    ensure(s);
    if (['transport', 'bergung', 'angriff'].indexOf(o.m) < 0 || o.to[1] >= K.bossPos) return fail('Dieser Auftrag lässt sich nicht wiederholen');
    if (s.orders.length >= E.orderSlots(s)) return fail('Alle Daueraufträge sind belegt. Der Leitrechner bringt weitere.');
    const ord = { id: s.nextId++, pid: p.id, to: [o.to[0], o.to[1]], m: o.m, ships: {}, cargo: { erz: 0, sil: 0, he3: 0 }, pause: Math.min(24 * 60, Math.max(0, Number(o.pause) || 0)) * MIN, next: 0, fid: 0, runs: 0, tries: 0, v0: 0,
      fuel: 0, vRun: 0, dry: 0, lost: 0 };                // Treibstoff und Wert des laufenden Flugs, magere Flüge in Folge, bisher verlorener Schiffswert
    const r = launch(s, p, ord, o.ships, o.cargo);
    if (!r.ok) return r;
    ord.ships = copy(r.fleet.ships); ord.cargo = copy(r.fleet.cargo); ord.v0 = ord.vRun;
    s.orders.push(ord); stat(s, 'orders');
    return ok({ fleet: r.fleet, order: ord });
  };
  function launch(s, p, o, ships, cargo) {               // ein Flug des Auftrags: merkt sich, was er kostet und was er wert ist
    const plan = E.planFleet(s, p, { to: o.to, m: o.m, ships: ships, cargo: cargo }, s.t);
    const r = E.sendFleet(s, p, { to: o.to, m: o.m, ships: ships, cargo: cargo, order: o.id });
    if (r.ok) { o.fid = r.fleet.id; o.fuel = plan.fuel || 0; o.vRun = E.fleetStats(s, r.fleet.ships).value; }
    return r;
  }
  const orderDrop = (s, o, why) => { s.orders = s.orders.filter(x => x !== o); s._dirty = true; msg(s, 'flotte', 'Dauerauftrag beendet: ' + E.MISSION[o.m] + ' ' + coord(o.to), why); };
  E.orderCancel = function (s, id) {
    const n = ensure(s).orders.length;
    s.orders = s.orders.filter(o => o.id !== id); s._dirty = true;
    return s.orders.length < n ? ok() : fail('Dauerauftrag nicht gefunden');
  };
  E.hooks.fleetHome = function (s, f, T) {
    const o = f.order && s.orders ? s.orders.find(x => x.id === f.order) : null;
    if (!o) return;
    o.fid = 0; o.runs++; o.tries = 0; o.next = T + o.pause; s._dirty = true;
    if (o.m === 'transport' || f.recalled) return;
    /* Plünderzüge und Bergungen müssen sich tragen, sonst leeren sie unbemerkt den Tank oder die Hangars */
    o.lost = (o.lost || 0) + Math.max(0, (o.vRun || 0) - E.fleetStats(s, f.ships).value);
    o.dry = W.cargoSum(f) < (o.fuel || 0) ? (o.dry || 0) + 1 : 0;
    if (o.m === 'angriff' && o.lost >= o.v0 * D.ORDER.lossShare)
      return orderDrop(s, o, 'Der Auftrag hat nach ' + o.runs + ' Flügen Schiffe im Wert der halben Flotte gekostet. Das Ziel wehrt sich zu gut. Späh es aus, bevor du ihn neu einrichtest.');
    if (o.dry >= D.ORDER.dry)
      return orderDrop(s, o, D.ORDER.dry + ' Flüge hintereinander haben weniger eingebracht, als sie an Helium-3 gekostet haben. ' +
        (o.m === 'angriff' ? 'Das Ziel ist leergeräumt. Mit einer längeren Pause füllen sich seine Lager wieder.' : 'Am Ziel treibt zu wenig. Mit einer längeren Pause sammelt sich wieder etwas an.'));
  };
  function orderRun(s, o, T) {
    const p = E.planet(s, o.pid);
    const drop = why => orderDrop(s, o, why);
    const wait = () => { o.next = T + D.ORDER.retryMin * MIN; s._dirty = true; };
    if (o.gone) {                                        // der letzte Flug kam nicht zurück
      o.gone = 0;
      if (o.m === 'angriff') return drop('Die Flotte ist im Kampf gefallen. Der Auftrag endet, damit keine weiteren Schiffe hinterherfliegen.');
    }
    const retry = why => { if (++o.tries > D.ORDER.tries) return drop(why); wait(); };
    if (!p) return drop('Der Startplanet gehört dir nicht mehr.');
    const t = E.target(s, o.to[0], o.to[1], T);
    if (E.missionsFor(s, p, t).indexOf(o.m) < 0) {
      if (o.m === 'bergung') return wait();              // kein Trümmerfeld da: warten, bis wieder eines entsteht
      return drop('Das Ziel gibt es so nicht mehr.');
    }
    const ships = {}; let any = false;
    for (const id in o.ships) { const n = Math.min(o.ships[id], p.ships[id] || 0); if (n > 0) { ships[id] = n; any = true; } }
    if (!any) return o.m === 'angriff' ? drop('Die Flotte ist nicht zurückgekehrt, und auf ' + p.name + ' steht kein Ersatz.') : retry('Auf ' + p.name + ' stehen die Schiffe dafür nicht mehr.');
    if (o.m === 'angriff' && E.fleetStats(s, ships).value < o.v0 * D.ORDER.minForce) return drop('Von der Flotte ist weniger als die Hälfte übrig. Stell sie neu zusammen und richte den Auftrag wieder ein.');
    if (o.m === 'bergung' && !ships.berger) return retry('Auf ' + p.name + ' stehen keine Bergungsschiffe mehr.');
    let cargo = null;
    if (o.m === 'transport') {
      const plan = E.planFleet(s, p, { to: o.to, m: o.m, ships: ships }, T);
      cargo = { erz: Math.min(o.cargo.erz, Math.floor(p.res.erz)), sil: Math.min(o.cargo.sil, Math.floor(p.res.sil)), he3: Math.min(o.cargo.he3, Math.max(0, Math.floor(p.res.he3) - (plan.fuel || 0))) };
      const tot = cargo.erz + cargo.sil + cargo.he3, want = o.cargo.erz + o.cargo.sil + o.cargo.he3;
      if (tot < Math.max(1, want * D.ORDER.minCargo)) return wait();                            // zu wenig im Lager: später wieder, statt fast leer zu fliegen
      if (tot > plan.cap) { const k = plan.cap / tot; for (const r of D.RES) cargo[r] = Math.floor(cargo[r] * k); }
    }
    const r = launch(s, p, o, ships, cargo);
    if (!r.ok) return retry('Die Flotte konnte mehrmals nicht starten: ' + r.err + '.');
    o.next = 0; o.tries = 0; s._dirty = true;
  }

  /* ================= Flottenvorlagen ================= */
  E.tplSave = function (s, name, ships) {
    const clean = {};
    for (const id in (ships || {})) if (D.SHIP[id] && ships[id] >= 1) clean[id] = Math.min(9999999, Math.floor(ships[id]));
    if (!Object.keys(clean).length) return fail('Wähle zuerst Schiffe aus');
    if (ensure(s).tpl.length >= D.ORDER.tpl) return fail('Mehr als ' + D.ORDER.tpl + ' Vorlagen gehen nicht. Lösch zuerst eine.');
    let n = s.tpl.length + 1; while (s.tpl.some(t => t.name === 'Vorlage ' + n)) n++;
    const t = { id: s.nextId++, name: String(name || '').trim().slice(0, 22) || 'Vorlage ' + n, ships: clean };
    s.tpl.push(t); s._dirty = true;
    return ok({ tpl: t });
  };
  E.tplDelete = function (s, id) { s.tpl = ensure(s).tpl.filter(t => t.id !== id); s._dirty = true; return ok(); };
  E.tplRename = function (s, id, name) {
    const t = ensure(s).tpl.find(x => x.id === id), v = String(name || '').trim().slice(0, 22);
    if (!t || !v) return fail('Name fehlt');
    t.name = v; s._dirty = true;
    return ok();
  };

  /* ================= Ereignisse mit Entscheidung ================= */
  const BOOST_NAME = { mine: 'Förderung', erz: 'Erzförderung', sil: 'Silikatförderung', he3: 'He-3-Förderung', solar: 'Solarenergie', research: 'Forschungstempo', unit: 'Werfttempo' };
  const needOk = (s, need) => { for (const id in ((need && need.bld) || {})) if (!s.planets.some(p => (p.bld[id] || 0) >= need.bld[id])) return false; return true; };
  const storyDef = s => (s.story ? D.STORIES.find(x => x.id === s.story.id) : null);
  const storyPlanet = s => E.planet(s, s.story.pid) || s.planets[0];
  const mins = m => (m >= 60 ? (m % 60 ? (m / 60).toFixed(1).replace('.', ',') : m / 60) + ' h' : m + ' min');
  function amount(s, p, res, hours) { const r = E.rates(s, p, s.t).prod[res]; return niceRound(Math.max(res === 'he3' ? 300 : 1000, r * hours)); }
  /* Wirkungen in Worte fassen (für die Vorschau) oder ausführen (apply). Liefert die Zeilen und ob alles bezahlbar ist. */
  function runFx(s, p, fx, apply) {
    const lines = []; let can = true, text = '';
    for (const e of fx) {
      switch (e[0]) {
        case 'pay': { const a = amount(s, p, e[1], e[2]); if (p.res[e[1]] < a) can = false; if (apply) p.res[e[1]] = Math.max(0, p.res[e[1]] - a); lines.push('−' + fmt(a) + ' ' + D.RES_NAME[e[1]]); break; }
        case 'gain': { const a = amount(s, p, e[1], e[2]); if (apply) p.res[e[1]] += a; lines.push('+' + fmt(a) + ' ' + D.RES_NAME[e[1]]); break; }
        case 'boost': {
          if (apply) for (const key of (e[1] === 'mine' ? D.RES : [e[1]])) s.boosts.push({ key: key, mult: e[2], pid: e[1] === 'research' || e[1] === 'unit' ? null : p.id, until: s.t + e[3] * MIN, t: storyDef(s) ? storyDef(s).t : 'Ereignis' });
          lines.push((e[2] >= 1 ? '+' : '−') + Math.round(Math.abs(e[2] - 1) * 100) + ' % ' + BOOST_NAME[e[1]] + ' für ' + mins(e[3])); break;
        }
        case 'relikte': if (apply) s.relikte += e[1]; lines.push('+' + e[1] + (e[1] === 1 ? ' Relikt' : ' Relikte')); break;
        case 'rep': if (apply) addRep(s, e[1], e[2]); lines.push('Ansehen ' + (e[2] > 0 ? '+' : '−') + Math.abs(e[2]) + ' bei ' + D.FACTION[e[1]].name); break;
        case 'ships': {
          const r = E.rates(s, p, s.t).prod, n = Math.max(1, Math.floor((r.erz + r.sil) * e[2] / sum3(D.SHIP[e[1]].cost)));
          if (apply) p.ships[e[1]] = (p.ships[e[1]] || 0) + n;
          lines.push('+' + fmt(n) + '× ' + D.SHIP[e[1]].name); break;
        }
        case 'raid':
          if (apply && raidsOn(s) && !s.fleets.some(x => x.own === 'n' && x.src === 'pirat')) W.spawnRaid(s, s.t, { budget: Math.max(6000, E.spent(s).eco * 0.08 * e[1]), target: p, delay: rnd(8, 12) * MIN });
          lines.push('Piraten greifen an'); break;
        case 'debris': {
          const a = amount(s, p, 'erz', e[1]), b = amount(s, p, 'sil', e[1] * 0.6);
          if (apply) { const k = W.key(p.sys, p.pos), d = s.debris[k] || (s.debris[k] = { erz: 0, sil: 0 }); d.erz += a; d.sil += b; }
          lines.push('Trümmerfeld mit ' + fmt(a + b) + ' Rohstoffen'); break;
        }
        case 'chance': {
          if (!apply) { lines.push('Glückssache: ' + Math.round(e[1] * 100) + ' % ' + (runFx(s, p, e[2], false).lines.join(', ') || 'geht gut') + ', sonst ' + (runFx(s, p, e[3], false).lines.join(', ') || 'nichts')); break; }
          const win = E.rand() < e[1], sub = runFx(s, p, win ? e[2] : e[3], true);
          text = win ? e[4] : e[5]; for (const l of sub.lines) lines.push(l); break;
        }
      }
    }
    return { lines: lines, can: can, text: text };
  }
  E.storyInfo = function (s) {
    const def = storyDef(s);
    if (!def) return null;
    const p = storyPlanet(s), opt = k => { const r = runFx(s, p, def[k].fx, false); return { key: k, label: def[k].l, lines: r.lines, can: r.can }; };
    return { def: def, planet: p, text: def.d.replace('{p}', p.name), until: s.story.until, a: opt('a'), b: opt('b') };
  };
  function storyNext(s, T) { s.story = null; s.timers.story = T + rnd(D.STORY.gapH[0], D.STORY.gapH[1]) * HOUR; s._dirty = true; }
  E.storyChoose = function (s, k) {
    const def = storyDef(s);
    if (!def || !def[k]) return fail('Es steht keine Entscheidung an');
    const p = storyPlanet(s), pre = runFx(s, p, def[k].fx, false);
    if (!pre.can) return fail('Dafür fehlen auf ' + p.name + ' die Rohstoffe');
    const r = runFx(s, p, def[k].fx, true), text = (def[k].o || r.text || '').replace('{p}', p.name);
    stat(s, 'stories');
    const m = msg(s, 'ereignis', def.t + ': ' + def[k].l, text + (r.lines.length ? ' ' + r.lines.join(', ') + '.' : ''));
    storyNext(s, s.t);
    return ok({ text: text, lines: r.lines, msg: m.id });
  };
  function storyStart(s, T) {
    s.timers.story = 0;
    if (s.story) return;
    if (s._catch && s._catch.now - T > D.STORY.holdH * HOUR) { s.timers.story = T + rnd(D.STORY.gapH[0], D.STORY.gapH[1]) * HOUR; return; }   // wäre bei der Rückkehr längst verfallen
    const def = pick(D.STORIES.filter(x => x.id !== s.lastStory && needOk(s, x.need))), p = pick(s.planets);
    s.story = { id: def.id, pid: p.id, t: T, until: T + D.STORY.holdH * HOUR }; s.lastStory = def.id; s._dirty = true;
    msg(s, 'ereignis', 'Entscheidung: ' + def.t, def.d.replace('{p}', p.name), { kind: 'story' });
  }

  /* ================= Erfolge ================= */
  function achCur(s, a) {
    const k = a.k;
    switch (k[0]) {
      case 'stat': return s.stats[k[1]] || 0;
      case 'points': return E.points(s);
      case 'planets': return s.planets.length;
      case 'flag': return s.flag ? s.flag.lvl : 0;
      case 'mods': return s.flag && s.flag.mod ? Object.keys(s.flag.mod).length : 0;
      case 'vet': return VET_IDS.reduce((m, id) => Math.max(m, E.vetRank(s, id)), 0);
      case 'officers': return D.OFFICER_ORDER.reduce((n, id) => n + E.officer(s, id), 0);
      case 'mega': return D.MEGA.order.reduce((n, id) => n + megaLvl(s, id), 0);
      case 'vassals': return E.vassals(s).length;
      case 'allies': return D.DIP.order.filter(f => s.dip[f].rep >= D.DIP.allyAt).length;
      case 'cap': return s.stats['cap_' + k[1]] ? 1 : 0;
      case 'won': return s.won ? 1 : 0;
      case 'inv': return s.inv && s.inv.st === 'done' ? 1 : 0;
    }
    return 0;
  }
  E.achState = function (s) {
    ensure(s);
    return D.ACH.map(a => { const cur = achCur(s, a), need = a.k[2], done = cur >= need || !!s.achSeen[a.id]; return { a: a, cur: done ? need : Math.min(cur, need), need: need, done: done, claimed: !!s.ach[a.id] }; });
  };
  E.achOpen = s => { let n = 0; for (const id in ensure(s).achSeen) if (!s.ach[id]) n++; return n; };      // erreicht, Belohnung noch nicht abgeholt
  E.achClaim = function (s, id) {
    const a = D.ACH.find(x => x.id === id);
    if (!a || !ensure(s).achSeen[id]) return fail('Noch nicht erreicht');
    if (s.ach[id]) return fail('Schon abgeholt');
    s.ach[id] = 1; s.relikte += a.r; s._dirty = true;
    return ok({ relikte: a.r });
  };
  function achTick(s, now) {
    if ((s._achT || 0) > now) return;
    s._achT = now + 15000;
    for (const a of D.ACH) if (!s.achSeen[a.id] && achCur(s, a) >= a.k[2]) { s.achSeen[a.id] = 1; s._dirty = true; log(s, 'erfolg', 'Erfolg: ' + a.t); }
  }
  E.achCheck = s => { s._achT = 0; achTick(ensure(s), s.t); };

  /* ================= Nach jedem Kampf mit eigener Beteiligung ================= */
  E.hooks.afterBattle = function (s, c) {
    ensure(s);
    gainXp(s, c.r, c.side, c.data);
    if (c.side !== 'att') return;
    if (c.npc) dipAfterAttack(s, c);
    if (c.r.winner !== 'att') return;
    if (c.foe) {
      dropModule(s, c.foe.l, c.data, 1);
      if (c.foe.k === 'boss') for (const f of D.DIP.order) { const F = D.FACTION[f]; if (c.foe.sys >= F.from && c.foe.sys <= F.to) addRep(s, f, D.DIP.boss); }
    } else if (c.exp === 'fremde') dropModule(s, 12 + c.depth / 2, c.data, 0.35);
  };

  /* ================= Zeitrechnung: zusätzliche Zeitpunkte, laufende Pflege, Uhr verstellen ================= */
  const events0 = E.hooks.events;
  E.hooks.events = function (s, cand) {
    events0(s, cand);
    if (!s.dip) ensure(s);
    for (const id of D.MEGA.order) { const m = s.mega[id]; if (m.end) cand(m.end, () => megaDone(s, id)); }
    for (const o of s.orders) {
      if (o.fid && !s.fleets.some(f => f.id === o.fid)) { o.fid = 0; o.gone = 1; o.next = s.t + (o.m === 'angriff' ? 0 : Math.max(o.pause, MIN)); s._dirty = true; }      // die Flotte ging verloren
      if (o.next) cand(o.next, T => orderRun(s, o, T));
    }
    if (s.timers.dipRaid) cand(s.timers.dipRaid, T => dipRaid(s, T));
    if (s.timers.story) cand(s.timers.story, T => storyStart(s, T));
    if (s.story) cand(s.story.until, T => { log(s, 'ereignis', 'Die Sache hat sich ohne dich erledigt'); storyNext(s, T); });
    if (s.timers.inv) cand(s.timers.inv, T => { s.timers.inv = 0; invWave(s, T); });
    if (s.inv) for (const n of s.inv.nodes) cand(n.raidAt, T => invRaid(s, n, T));
  };
  const house0 = E.hooks.housekeeping;
  E.hooks.housekeeping = function (s, now) {
    house0(s, now);
    ensure(s);
    dipTick(s, now);
    if (!s.story && !s.timers.story && s.mission >= 6) s.timers.story = now + rnd(D.STORY.firstMin[0], D.STORY.firstMin[1]) * MIN;
    if (s.won && !s.inv) {
      s.inv = { wave: 0, st: 'wait', nodes: [] }; s.timers.inv = now + rnd(D.INV.startH[0], D.INV.startH[1]) * HOUR; s._dirty = true;
      msg(s, 'system', 'Signale aus dem Tiefraum', 'Seit die Schwarze Werft gefallen ist, fangen deine Antennen etwas auf, das keine Sprache ist. Es kommt von jenseits des Sternenarms, und es kommt näher.');
    }
    achTick(s, now);
  };
  E.hooks.shift = function (s, d) {
    if (!s.dip) return;
    for (const f of D.DIP.order) { const x = s.dip[f]; for (const k of ['truce', 'gift', 'jobAt']) if (x[k]) x[k] += d; if (x.job) x.job.until += d; }
    s.dipT += d;
    for (const id of D.MEGA.order) if (s.mega[id].end) s.mega[id].end += d;
    for (const o of s.orders) if (o.next) o.next += d;
    if (s.story) { s.story.t += d; s.story.until += d; }
    if (s.inv) for (const n of s.inv.nodes) { n.raidAt += d; if (n.spy) n.spy.t += d; }
  };

  /* ================= Bauplan ================= */
  /* Ein gemerktes Ziel (Schiff, Abwehranlage, Gebäude oder Technologie) und alles, was dafür noch fehlt.
     Die Voraussetzungen werden bis zum Grund aufgelöst: Braucht eine fehlende Technologie selbst ein höheres Labor,
     steht das Labor mit auf der Liste. Reihenfolge: zuerst, was anderes freischaltet. Gebäude zählen auf dem Planeten p. */
  const PLAN_TB = { ship: D.SHIP, def: D.DEF, bld: D.BLD, tech: D.TECH };
  E.planSteps = function (s, p, req) {
    const need = {}, order = [];
    const visit = function (k, id, lvl) {
      const key = k + ':' + id, have = k === 'bld' ? (p.bld[id] || 0) : (s.tech[id] || 0);
      if (have >= lvl) return;
      if (need[key]) { need[key].need = Math.max(need[key].need, lvl); return; }
      const st = need[key] = { k: k, id: id, need: lvl, have: have }, r = (k === 'bld' ? D.BLD : D.TECH)[id].req || {};
      for (const b in (r.bld || {})) visit('bld', b, r.bld[b]);
      for (const t in (r.tech || {})) visit('tech', t, r.tech[t]);
      order.push(st);                                       // erst nach den eigenen Voraussetzungen
    };
    for (const b in ((req || {}).bld || {})) visit('bld', b, req.bld[b]);
    for (const t in ((req || {}).tech || {})) visit('tech', t, req.tech[t]);
    return order;
  };
  E.planInfo = function (s, p) {
    const pl = s.plan;
    if (!pl || !PLAN_TB[pl.k] || !PLAN_TB[pl.k][pl.id]) return null;
    const def = PLAN_TB[pl.k][pl.id], steps = E.planSteps(s, p, def.req);
    for (const st of steps) {
      const d = (st.k === 'bld' ? D.BLD : D.TECH)[st.id];
      st.name = d.name;
      st.queued = st.k === 'bld' ? p.bq.filter(q => q.id === st.id).length : s.rq.filter(q => q.id === st.id).length;   // Stufen, die schon in der Schleife stehen
      st.run = st.have + st.queued >= st.need;                                                                          // die fehlende Stufe ist schon unterwegs
      st.open = !st.run && !E.reqMissing(s, p, d.req).length;                                                           // lässt sich jetzt beginnen
    }
    return { k: pl.k, id: pl.id, name: def.name, steps: steps, tech: steps.filter(x => x.k === 'tech').length, bld: steps.filter(x => x.k === 'bld').length,
      run: steps.filter(x => x.run).length, done: !steps.length };
  };
  E.planSet = function (s, k, id) {
    if (!PLAN_TB[k] || !PLAN_TB[k][id]) return fail('Unbekanntes Ziel');
    s.plan = { k: k, id: id };
    s._dirty = true;
    return ok();
  };
  E.planClear = function (s) { s.plan = null; s._dirty = true; return ok(); };

  /* ================= Ausbau-Ratgeber =================
     Welche Stufe macht sich auf diesem Planeten am schnellsten bezahlt? Verglichen wird die ganze Förderung vor und nach dem Ausbau,
     in Erz-Wert und samt Energie: Fehlt Strom, bringt eine Mine wenig, und das Kraftwerk gewinnt von selbst. Was schon in der Schleife steht, zählt als gebaut.
     Reicht der Strom gerade noch, würde die nächste Mine alle Minen drosseln. Dann wird sie zusammen mit einem Kraftwerk gerechnet,
     und empfohlen wird zuerst das Kraftwerk (pair nennt die Mine, für die es gedacht ist). */
  const MINES = ['erzmine', 'silmine', 'he3'], POWER = ['solar', 'fusion'], STORE = { erz: 'erzlager', sil: 'sillager', he3: 'he3tank' };
  const worth = c => c[0] * K.resValue.erz + c[1] * K.resValue.sil + c[2] * K.resValue.he3;
  function advCalc(s, p) {
    const bld = {}, info = {}, one = {}, pairs = [];
    for (const id of D.BLD_ORDER) bld[id] = E.queuedLvl(p, id);
    const rate = b => E.rates(s, Object.assign({}, p, { bld: b }), s.t), val = r => r.prod.erz * K.resValue.erz + r.prod.sil * K.resValue.sil + r.prod.he3 * K.resValue.he3;
    const plus = ids => { const b = Object.assign({}, bld); for (const id of ids) b[id]++; return rate(b); }, base = val(rate(bld));
    for (const id of MINES.concat(POWER)) { const i = E.buildInfo(s, p, id); if (!i.locked) info[id] = i; }
    for (const id in info) {
      const r = plus([id]), gain = val(r) - base;
      if (gain > 0.5) one[id] = { id: id, lvl: info[id].lvl, gain: gain, hours: worth(info[id].cost) / gain, info: info[id], dry: MINES.indexOf(id) >= 0 && r.factor < 1 };      // dry: Danach fehlt Strom
    }
    for (const m of MINES) if (info[m]) for (const e of POWER) if (info[e]) {
      const gain = val(plus([m, e])) - base;
      if (gain > 0.5) pairs.push({ id: e, lvl: info[e].lvl, gain: gain, hours: (worth(info[m].cost) + worth(info[e].cost)) / gain, info: info[e], pair: m, pairLvl: info[m].lvl });
    }
    return { one: one, pairs: pairs };
  }
  E.paybacks = (s, p) => advCalc(s, p).one;
  E.advise = function (s, p) {
    const c = advCalc(s, p), all = c.one, r = E.rates(s, p, s.t);
    let best = null;
    for (const id in all) if (!best || all[id].hours < best.hours) best = all[id];
    for (const x of c.pairs) if (!best || x.hours < best.hours * 0.999) best = x;
    /* Die beste Mine würde den Strom knapp machen: Dann kommt ihr Kraftwerk zuerst. Am Ende steht dasselbe, nur ohne die Drosselung dazwischen. */
    if (best && !best.pair && best.dry) { let alt = null; for (const x of c.pairs) if (x.pair === best.id && (!alt || x.hours < alt.hours)) alt = x; if (alt) best = alt; }
    if (best && best.pair && all[best.id]) best = all[best.id];             // das Kraftwerk lohnt schon für sich (Strom fehlt jetzt): dann gilt seine eigene Rechnung
    /* Bringt gar nichts mehr Ertrag, fehlt der Strom: Ohne ihn läuft keine weitere Mine */
    if (!best) { const i = E.buildInfo(s, p, 'solar'); if (!i.locked) best = { id: 'solar', lvl: i.lvl, gain: 0, hours: null, info: i }; }
    /* Lager, das nicht einmal eine Nacht Förderung fasst und schon halb voll ist: das knappste nennen. Solange es fast leer ist, drängt nichts. */
    let store = null;
    for (const k of D.RES) if (r.prod[k] > 0 && p.res[k] >= r.cap[k] * K.storeWarnFill) { const h = r.cap[k] / r.prod[k]; if (h < K.storeWarnH && (!store || h < store.hours)) store = { id: STORE[k], res: k, hours: h, info: E.buildInfo(s, p, STORE[k]) }; }
    if (!best && !store) return null;
    return { best: best, store: store, short: !!best && !best.pair && POWER.indexOf(best.id) >= 0 && (r.factor < 1 || best.hours == null), all: all };
  };

  /* ================= Leitstand: Rohstoffe einsammeln =================
     Von jedem anderen Planeten fliegen die Frachter und Kuriere, die dort stehen, voll beladen als Transport zum Zielplaneten und kehren leer zurück. */
  E.collectPlan = function (s, target) {
    const rows = []; let free = E.fleetSlots(s) - E.fleetsOut(s);
    for (const p of s.planets) {
      if (p.id === target.id) continue;
      const ships = {}; for (const id of K.haulers) if (p.ships[id] > 0) ships[id] = p.ships[id];
      const row = { p: p, ships: ships, cargo: { erz: 0, sil: 0, he3: 0 }, total: 0, fuel: 0, dur: 0, err: null };
      rows.push(row);
      if (!Object.keys(ships).length) { row.err = 'keine Frachter oder Kuriere'; continue; }
      const st = E.fleetStats(s, ships), dist = E.dist([p.sys, p.pos], [target.sys, target.pos]);
      row.fuel = E.fuelFor(st.fuel, dist); row.dur = E.flightMs(dist, st.speed);
      if (E.hooks.flight) row.dur = E.hooks.flight(s, p, E.target(s, target.sys, target.pos, s.t), row.dur);
      if (p.res.he3 < row.fuel) { row.err = 'zu wenig Helium-3 für den Flug'; continue; }
      const have = { erz: Math.floor(p.res.erz), sil: Math.floor(p.res.sil), he3: Math.floor(p.res.he3 - row.fuel) }, sum = have.erz + have.sil + have.he3, k = sum > st.cargo ? st.cargo / sum : 1;
      for (const r of D.RES) { row.cargo[r] = Math.floor(have[r] * k); row.total += row.cargo[r]; }
      if (row.total < K.collectMin) row.err = 'zu wenig im Lager';
    }
    const good = rows.filter(r => !r.err).sort((a, b) => b.total - a.total);
    for (const r of good) { if (free > 0) free--; else r.err = 'kein freier Flottenslot'; }
    const go = rows.filter(r => !r.err);
    return { rows: rows, n: go.length, total: go.reduce((a, r) => a + r.total, 0), last: go.reduce((a, r) => Math.max(a, r.dur), 0) };
  };
  E.collect = function (s, target) {
    const plan = E.collectPlan(s, target); let sent = 0, total = 0;
    if (!plan.n) return fail(s.planets.length < 2 ? 'Dafür brauchst du mindestens zwei Planeten' : 'Gerade gibt es nichts einzusammeln');
    for (const r of plan.rows) if (!r.err) {
      const res = E.sendFleet(s, r.p, { to: [target.sys, target.pos], m: 'transport', ships: r.ships, cargo: r.cargo });
      if (res.ok) { sent++; total += r.total; }
    }
    return sent ? ok({ sent: sent, total: total, last: plan.last }) : fail('Die Transporte konnten nicht starten');
  };

  /* ================= Hilfe bei Alarm: ausweichen =================
     Naht ein Angriff, starten Schiffe mit so viel Fracht wie möglich in den Tiefraum des eigenen Systems und kehren kurz nach dem Einschlag zurück.
     Was nicht da ist, kann weder zerstört noch geplündert werden. Die Abwehr am Boden kämpft dann allein. mode: 'fracht' (nur Frachter und Kuriere) oder 'alle'. */
  E.raidsOn = (s, p) => s.fleets.filter(f => f.own === 'n' && f.st === 'hin' && f.tpid === p.id).sort((a, b) => a.t1 - b.t1);
  E.evadePlan = function (s, p, mode) {
    const raids = E.raidsOn(s, p), o = { ok: false, mode: mode === 'alle' ? 'alle' : 'fracht', ships: {}, cargo: { erz: 0, sil: 0, he3: 0 }, total: 0, left: { erz: 0, sil: 0, he3: 0 }, fuel: 0, dur: 0, back: 0, hit: 0, cap: 0 };
    const bad = err => { o.err = err; return o; };
    for (const id in p.ships) if (p.ships[id] > 0 && (o.mode === 'alle' || K.haulers.indexOf(id) >= 0)) o.ships[id] = p.ships[id];
    for (const r of D.RES) o.left[r] = Math.floor(p.res[r]);
    if (!raids.length) return bad('Kein Angriff im Anflug');
    o.hit = raids[raids.length - 1].t1; o.back = o.hit + K.evadeMargin;
    if (!Object.keys(o.ships).length) return bad(o.mode === 'alle' ? 'Auf ' + p.name + ' stehen keine Schiffe' : 'Auf ' + p.name + ' stehen keine Frachter oder Kuriere');
    const st = E.fleetStats(s, o.ships), dist = E.dist([p.sys, p.pos], [p.sys, K.deepPos]);
    o.cap = st.cargo; o.fuel = E.fuelFor(st.fuel, dist); o.dur = Math.max(30e3, Math.ceil((o.back - s.t) / 2)); o.back = s.t + 2 * o.dur;
    if (E.fleetsOut(s) >= E.fleetSlots(s)) return bad('Alle Flottenslots belegt');
    if (p.res.he3 < o.fuel) return bad('Zu wenig Helium-3 für den Start: ' + fmt(o.fuel));
    const have = { erz: Math.floor(p.res.erz), sil: Math.floor(p.res.sil), he3: Math.floor(p.res.he3 - o.fuel) }, sum = have.erz + have.sil + have.he3, k = sum > st.cargo ? st.cargo / sum : 1;
    for (const r of D.RES) { o.cargo[r] = Math.floor(have[r] * k); o.total += o.cargo[r]; o.left[r] = have[r] - o.cargo[r]; }
    o.ok = true;
    return o;
  };
  E.evade = function (s, p, mode) {
    const o = E.evadePlan(s, p, mode);
    if (!o.ok) return fail(o.err);
    for (const id in o.ships) { p.ships[id] -= o.ships[id]; if (p.ships[id] <= 0) delete p.ships[id]; }
    p.res.he3 -= o.fuel + o.cargo.he3; p.res.erz -= o.cargo.erz; p.res.sil -= o.cargo.sil;
    const f = { id: s.nextId++, own: 'p', m: 'ausweichen', pid: p.id, from: [p.sys, p.pos], to: [p.sys, K.deepPos], ships: o.ships, cargo: o.cargo, t0: s.t, t1: s.t + o.dur, dur: o.dur, st: 'hin' };
    s.fleets.push(f); stat(s, 'evaded'); s._dirty = true;
    return ok({ fleet: f, plan: o });
  };

  return E;
});
