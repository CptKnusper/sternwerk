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
    if (!s.q) s.q = newCareer(s, true);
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
    n += fixCareer(s, isO, fin);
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
    gainMerit(s, D.CAREER.merit.dip);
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
      case 'rank': return s.q ? s.q.lvl : 1;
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
    return ok({ relikte: a.r, merit: gainMerit(s, D.CAREER.merit.ach * a.r) });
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
    careerTick(s, now);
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
  /* Energie nach einem Ausbau, für die Anzeige bei den Kosten: wie viel die nächste Stufe braucht (delta < 0) oder bringt (delta > 0) und wie die
     Bilanz des Planeten danach steht. Gerechnet wird wie beim Ratgeber über E.rates, also mit allem, was gerade gilt (Technik, Lage des Planeten,
     Sonneneruption, Auslastung des Meilers). Solange nichts in der Bauschleife steht, ist „danach“ die Zahl aus der Kopfzeile plus delta.
     Was schon in der Schleife steht, zählt als gebaut: Wer drei Minen einreiht, sieht bei der dritten, dass der Strom dafür nicht mehr reicht.
     null für Gebäude, die mit Energie nichts zu tun haben. */
  E.energyAfter = function (s, p, id) {
    if (MINES.indexOf(id) < 0 && POWER.indexOf(id) < 0) return null;
    const bld = {};
    for (const b of D.BLD_ORDER) bld[b] = E.queuedLvl(p, b);
    const rate = b => E.rates(s, Object.assign({}, p, { bld: b }), s.t), bal = r => r.enProd - r.enUse;
    const r0 = rate(bld);
    bld[id]++;
    const r1 = rate(bld);
    return { delta: bal(r1) - bal(r0), before: bal(r0), after: bal(r1), factor: r1.factor };
  };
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
    if (sent) stat(s, 'collects');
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

  /* ================= Schichtbericht: Nachrichten einer Abwesenheit bündeln =================
     Wer morgens zurückkommt, soll nicht ein Dutzend Meldungen einzeln durchgehen. Was während der Abwesenheit geschah und weder eine
     Entscheidung braucht noch einen Verlust meldet, wandert in eine einzige Nachricht, den Schichtbericht:
     Zufallsereignisse (Erzader, Sonneneruption, ein Händler, der schon weitergezogen ist), eine Bossflotte, die schon wieder fort ist,
     und die Erfolgsmeldungen der Daueraufträge. Überfälle, Niederlagen, Entscheidungen und alles, was noch eine Gelegenheit ist, bleiben einzeln stehen.
     Die Oberfläche ruft E.foldAway nach dem Aufholen auf. sinceId: die erste Nummer, die während der Abwesenheit vergeben wurde; from: ihr Beginn. */
  const EVT = Object.create(null);                        // nach Überschrift; ohne Vorfahren, damit eine Nachricht namens „constructor“ aus einem eingespielten Spielstand nichts trifft
  for (const e of D.EVENTS) EVT[e.t] = e.id;
  function routine(s, m) {
    const d = m.data;
    if (!d) return m.type === 'ereignis' && !!EVT[m.title] && !(s.trader && s.trader.mid === m.id && s.trader.until > s.t);      // ein Händler, der noch am Dock liegt, ist eine Gelegenheit
    if (d.kind === 'boss') return !(s.boss && s.boss.born === m.t);            // nur, wenn der Verband nicht mehr da ist
    if (d.order) return d.kind === 'haul' || (d.kind === 'battle' && !!d.r && d.r.winner === 'att' && !d.conq);
    return false;
  }
  /* eigene Schiffe, die ein gewonnener Kampf gekostet hat (was die Feldreparatur zurückgebracht hat, zählt nicht) */
  function shipsLost(d) {
    const a = d && d.r && d.r.att;
    if (!a || !a.before) return 0;
    let n = 0;
    for (const id in a.before) n += Math.max(0, (a.before[id] || 0) - ((a.after && a.after[id]) || 0));
    if (d.fixed) for (const id in d.fixed) n -= d.fixed[id] || 0;
    return Math.max(0, Math.round(n) || 0);
  }
  /* Mehrere Wortlaute derselben Meldung (Erzader auf zwei Planeten) zu einem Text: jeden Satz einmal, erst alle ersten Sätze, dann die zweiten.
     So steht ein gemeinsamer Schlusssatz nur einmal da. Getrennt wird nur an Satzzeichen vor einem Leerraum, also nicht in „1.234“. */
  function sentences(t) {
    const out = [];
    let rest = String(t);
    for (;;) {
      const i = rest.search(/[.!?]\s/);
      if (i < 0) { if (rest) out.push(rest); return out; }
      out.push(rest.slice(0, i + 1)); rest = rest.slice(i + 1).replace(/^\s+/, '');
    }
  }
  function mergeTexts(texts) {
    if (texts.length < 2) return texts[0] || '';
    const parts = texts.map(sentences), out = [], max = parts.reduce((a, p) => Math.max(a, p.length), 0);
    for (let i = 0; i < max; i++) for (const p of parts) if (p[i] && out.indexOf(p[i]) < 0) out.push(p[i]);
    return out.join(' ');
  }
  E.foldAway = function (s, sinceId, from) {
    ensure(s);
    const rt = s.msgs.filter(m => m.id >= sinceId && !m.read && routine(s, m)).sort((a, b) => a.id - b.id);
    if (rt.length < K.foldMin) return { n: 0, digest: null };
    const groups = [], by = Object.create(null);
    for (const m of rt) {                                 // gleiche Meldungen zusammenzählen, in der Reihenfolge, in der sie zuerst kamen
      let g = by[m.title];
      if (!g) { g = by[m.title] = { title: m.title, n: 0, t0: m.t, t1: m.t, texts: [], sum: null, lost: 0, kind: m.data ? m.data.kind : EVT[m.title] }; groups.push(g); }
      g.n++; g.t1 = m.t;
      if (m.data && m.data.kind === 'battle') g.lost += shipsLost(m.data);
      if (m.body && g.texts.indexOf(m.body) < 0) g.texts.push(m.body);      // dieselbe Meldung für verschiedene Planeten: jeden Wortlaut einmal
      const got = m.data && (m.data.got || m.data.loot);
      if (got) { g.sum = g.sum || { erz: 0, sil: 0, he3: 0 }; for (const k of D.RES) g.sum[k] += got[k] || 0; }
    }
    const traderHere = !!(s.trader && s.trader.until > s.t);
    const items = groups.map(g => ({ title: g.title, n: g.n, t0: g.t0, t1: g.t1,
      text: g.kind === 'boss' ? 'Weitergezogen, bevor du zurück warst.'
        : g.kind === 'haendler' && !traderHere ? 'Angedockt und weitergezogen, bevor du zurück warst.'
          : (g.sum && g.n > 1 ? 'Zusammen: ' + W.lootText(g.sum) + '.' : mergeTexts(g.texts.slice(0, 3))) +
            (g.lost ? ' Verloren: ' + fmt(g.lost) + (g.lost === 1 ? ' Schiff.' : ' Schiffe.') : '') }));      // ein Sieg, der Schiffe kostet, soll im Bericht nicht wie ein glatter aussehen
    const drop = {};
    for (const m of rt) drop[m.id] = 1;
    s.msgs = s.msgs.filter(m => !drop[m.id]);
    const d = msg(s, 'ereignis', 'Schichtbericht: ' + rt.length + ' Meldungen', items.map(i => (i.n > 1 ? i.n + '× ' : '') + i.title).join(', ') + '.',
      { kind: 'digest', from: from, to: s.t, n: rt.length, items: items });
    s._dirty = true;
    return { n: rt.length, digest: d };
  };

  /* ================= Galaxiekarte: Zeichen für Lohnendes =================
     Je System, was auf der Karte ein Zeichen bekommt:
     trm    Trümmerfelder ab lohnender Größe (Summe Erz und Silikat)
     beute  bekannte Beute: verlassene Außenposten und ausgespähte Ziele, deren Lager sich lohnen
     welt   die größten freien Welten mit besonderer Eigenschaft (nur solange überhaupt noch eine Kolonie möglich ist)
     alarm  eigene Welten, auf die ein Angriff zuläuft
     Was sich lohnt, wächst mit der eigenen Förderung: Wer 200.000 je Stunde fördert, fliegt für 3.000 nicht mehr los. */
  E.mapMarks = function (s, now) {
    ensure(s);
    const P = W.prodPerHour(s, now), sys = {}, n = { trm: 0, beute: 0, welt: 0, alarm: 0 }, at = k => sys[k] || (sys[k] = {});
    const minT = Math.max(K.markTrmMin, W.niceRound((P.erz + P.sil) * K.markTrmH)), minB = Math.max(K.markLootMin, W.niceRound((P.erz + P.sil + P.he3) * K.markLootH));
    for (const k in s.debris) {
      const d = s.debris[k], v = d.erz + d.sil;
      if (v >= minT) { const o = at(+k.split(':')[0]); o.trm = (o.trm || 0) + v; n.trm++; }
    }
    for (const k in s.npc) {
      const x = s.npc[k];
      if (x.v) continue;
      let v = 0;
      if (x.k === 'wrack') v = sum3(x.r || E.npcTemplate('pirat', E.npcLvl(s, x, now)).res.map(r => r * 1.5));      // niemand zu Hause: alles ist zu holen
      else if (x.spy && Array.isArray(x.spy.res)) v = sum3(x.spy.res) * K.lootShare;
      if (v >= minB) { const o = at(+k.split(':')[0]); o.beute = (o.beute || 0) + Math.floor(v); n.beute++; }
    }
    if (s.planets.length < K.maxPlanets) {
      const best = [];
      for (let y = 1; y <= K.systems; y++) for (let pos = 1; pos <= K.positions; pos++) {
        if (s.npc[W.key(y, pos)] || E.planetAt(s, y, pos)) continue;
        const info = E.slotInfo(s, y, pos);
        if (info.trait && info.trait !== 'weit') best.push({ sys: y, pos: pos, fields: info.fields, trait: info.trait, typeName: info.typeName });
      }
      best.sort((a, b) => b.fields - a.fields || a.sys - b.sys);
      for (const b of best.slice(0, K.markWorlds)) { const o = at(b.sys); if (!o.welt) { o.welt = b; n.welt++; } }
    }
    for (const p of s.planets) if (E.raidsOn(s, p).length) { at(p.sys).alarm = true; n.alarm++; }
    return { sys: sys, n: n, min: { trm: minT, beute: minB } };
  };

  /* ================= Laufbahn, Kontrakte, Wegweiser =================
     Die Laufbahn sammelt Verdienste aus allem, was sich abholen lässt: Hauptaufträge, Tagesaufträge, Kontrakte, Wegweiser,
     Aufträge der Imperien und Erfolge. Jeder Dienstgrad bringt Relikte, einige einen dauerhaften Vorteil (D.CAREER.perks).
     Kontrakte sind Ziele ohne Frist, zugeschnitten auf den Stand des Spiels. Ist einer abgeholt, rückt ein neuer nach.
     Wegweiser sind einmalige Aufträge, die zu Funktionen führen, die man leicht übersieht.
     Gewürfelt wird mit einem eigenen Zufallsgeber aus der Kennzahl des Spielstands und einer laufenden Nummer: So bleibt E.rand
     unberührt (Kämpfe und Ereignisse verlaufen wie ohne Kontrakte), und derselbe Spielstand bekommt dieselben Kontrakte. */
  const CR = D.CAREER;
  const floorXp = l => (l - 1) * CR.base + CR.step * (l - 1) * (l - 2) / 2;      // Verdienste, mit denen Dienstgrad l beginnt
  const gradeOf = xp => { let l = 1; while (l < CR.max && xp >= floorXp(l + 1)) l++; return l; };
  const gradeRelics = l => 2 + Math.floor(l / 5);
  E.gradeTitle = l => CR.titles[Math.min(CR.titles.length - 1, Math.floor((Math.max(1, l) - 1) / 3))];
  E.gradeRelics = gradeRelics;
  E.gradeFloor = floorXp;
  E.perkText = pk => (pk ? CR.perkText[pk[0]].replace('{n}', Math.round(pk[1] * 100)) : '');
  const perkSum = (s, kind) => { let v = 0; const l = s.q ? s.q.lvl : 1; for (const g in CR.perks) if (+g <= l && CR.perks[g][0] === kind) v += CR.perks[g][1]; return v; };
  E.perkSum = perkSum;
  /* Spielstände aus älteren Versionen steigen nicht bei null ein: Erfüllte Hauptaufträge und abgeholte Erfolge zählen nach.
     reward: die Relikte der übersprungenen Dienstgrade gleich auszahlen (nur beim ersten Anlegen, nicht beim Reparieren). */
  function newCareer(s, reward) {
    let xp = (s.mission || 0) * CR.merit.mission;
    for (const a of D.ACH) if (s.ach && s.ach[a.id]) xp += CR.merit.ach * a.r;
    const q = { xp: xp, lvl: gradeOf(xp), honor: 0, slots: [], way: {}, swap: '', nid: 1 };
    let done = 0;                                          // Wegweiser, die ein älterer Spielstand längst erfüllt hat: still vormerken statt jeden einzeln zu melden
    for (const w of D.WAY) { let hit = false; try { hit = !!WAY[w.id][1](s); } catch (e) { hit = false; } if (hit) { q.way[w.id] = 1; done++; } }
    if (reward && q.lvl > 1) {
      let rel = 0;
      for (let l = 2; l <= q.lvl; l++) rel += gradeRelics(l);
      s.relikte = (s.relikte || 0) + rel;
      msg(s, 'system', 'Laufbahn eröffnet: Dienstgrad ' + q.lvl + ', ' + E.gradeTitle(q.lvl),
        'Für deine erfüllten Hauptaufträge und Erfolge steigst du gleich als ' + E.gradeTitle(q.lvl) + ' ein und erhältst ' + rel + ' Relikte. Ab jetzt bringt alles, was du abholst, Verdienste. Unter Mehr, Aufträge stehen dazu Kontrakte und Wegweiser' +
        (done ? ': ' + done + (done === 1 ? ' Wegweiser hast du schon erfüllt, die Belohnung wartet dort.' : ' Wegweiser hast du schon erfüllt, die Belohnungen warten dort.') : '.'), { kind: 'rank' });
    }
    return q;
  }
  function fixCareer(s, isO, fin) {
    const q = s.q;
    if (q == null) return 0;
    if (!isO(q)) { s.q = newCareer(s, false); return 1; }
    let n = 0;
    if (!(fin(q.xp) && q.xp >= 0)) { q.xp = newCareer(s, false).xp; n++; }
    if (q.lvl !== gradeOf(q.xp)) { q.lvl = gradeOf(q.xp); n++; }
    if (!(fin(q.honor) && q.honor >= 0)) { q.honor = 0; n++; }
    if (!(fin(q.nid) && q.nid >= 1)) { q.nid = 1; n++; }
    if (typeof q.swap !== 'string') { q.swap = ''; n++; }
    if (!isO(q.way)) { q.way = {}; n++; }
    for (const id in q.way) if (!(D.WAY.some(w => w.id === id) && (q.way[id] === 1 || q.way[id] === 2))) { delete q.way[id]; n++; }
    if (!Array.isArray(q.slots)) { q.slots = []; n++; }
    const ok1 = c => isO(c) && fin(c.id) && typeof c.cat === 'string' && !!GEN[c.cat] && typeof c.t === 'string' && typeof c.d === 'string' && typeof c.who === 'string' && typeof c.go === 'string' &&
      Array.isArray(c.c) && typeof c.c[0] === 'string' && fin(c.c[2]) &&
      (c.tier === 1 || c.tier === 2 || c.tier === 3) && fin(c.xp) && isO(c.r) && ['erz', 'sil', 'he3', 'relikte'].every(k => c.r[k] == null || (fin(c.r[k]) && c.r[k] >= 0));
    const slots = q.slots.filter(ok1); n += q.slots.length - slots.length; q.slots = slots;
    return n;
  }
  function gainMerit(s, n) {
    const q = ensure(s).q, ups = [];
    n = Math.max(0, Math.round(n || 0));
    q.xp += n;
    while (q.lvl < CR.max && q.xp >= floorXp(q.lvl + 1)) {
      q.lvl++;
      const rel = gradeRelics(q.lvl), pk = CR.perks[q.lvl] || null;
      s.relikte += rel;
      ups.push({ lvl: q.lvl, title: E.gradeTitle(q.lvl), relikte: rel, perk: pk });
      msg(s, 'system', 'Befördert: Dienstgrad ' + q.lvl + ', ' + E.gradeTitle(q.lvl), 'Du erhältst ' + rel + ' Relikte.' + (pk ? ' Neu von jetzt an: ' + E.perkText(pk) + '.' : ''), { kind: 'rank' });
    }
    if (q.lvl >= CR.max) {                               // darüber hinaus: je CR.honor Verdienste ein Ehrenzeichen
      const h = Math.floor((q.xp - floorXp(CR.max)) / CR.honor);
      while (q.honor < h) {
        q.honor++; s.relikte += CR.honorRelics;
        ups.push({ lvl: q.lvl, title: E.gradeTitle(q.lvl), relikte: CR.honorRelics, perk: null, honor: q.honor });
        msg(s, 'system', 'Ehrenzeichen Nr. ' + q.honor, 'Mehr als den höchsten Dienstgrad gibt es nicht, aber deine Verdienste zählen weiter: ' + CR.honorRelics + ' Relikte.', { kind: 'rank' });
      }
    }
    s._dirty = true;
    return { xp: n, ups: ups };
  }
  E.hooks.merit = (s, kind) => gainMerit(s, CR.merit[kind] || 0);
  E.career = function (s) {
    const q = ensure(s).q, top = q.lvl >= CR.max;
    const from = top ? floorXp(CR.max) + q.honor * CR.honor : floorXp(q.lvl), need = top ? CR.honor : floorXp(q.lvl + 1) - floorXp(q.lvl);
    const perks = [];
    for (const g in CR.perks) perks.push({ lvl: +g, text: E.perkText(CR.perks[g]), on: +g <= q.lvl });
    return { lvl: q.lvl, title: E.gradeTitle(q.lvl), xp: q.xp, cur: clamp(q.xp - from, 0, need), need: need, top: top, honor: q.honor, perks: perks,
      next: top ? { lvl: q.lvl, title: E.gradeTitle(q.lvl), relikte: CR.honorRelics, perk: null } : { lvl: q.lvl + 1, title: E.gradeTitle(q.lvl + 1), relikte: gradeRelics(q.lvl + 1), perk: CR.perks[q.lvl + 1] || null } };
  };
  /* Die dauerhaften Vorteile greifen an denselben Stellen ein wie Megaprojekte und Forschung */
  const fleetSlots0 = E.fleetSlots, mod1 = E.hooks.mod, expSlots1 = E.hooks.expSlots;
  E.fleetSlots = s => fleetSlots0(s) + perkSum(s, 'fleet');
  E.hooks.mod = (s, key) => mod1(s, key) * (key === 'mine' ? 1 + perkSum(s, 'mine') : 1);
  E.hooks.expSlots = s => expSlots1(s) + perkSum(s, 'exp');

  /* ---------- Kontrakte ---------- */
  const mxBld = (s, id) => s.planets.reduce((m, p) => Math.max(m, p.bld[id] || 0), 0);
  const ART = { erzmine: 'die Erzmine', silmine: 'das Silikatwerk', he3: 'den He-3-Sammler', solar: 'das Solarfeld', fusion: 'den Fusionsmeiler', erzlager: 'das Erzlager', sillager: 'das Silikatlager', he3tank: 'den He-3-Tank',
    robo: 'die Montagehalle', werft: 'die Raumwerft', labor: 'das Forschungslabor' };
  const PLUR = { wespe: 'Wespen', falke: 'Falken', korvette: 'Korvetten', kreuzer: 'Kreuzer', belagerer: 'Belagerer', dread: 'Dreadnoughts', titan: 'Titanen',
    flak: 'Flakbatterien', pulslaser: 'Pulslaser', railgun: 'Railguns', ionen: 'Ionenwerfer', plasma: 'Plasmabastionen' };
  const NICE = [3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];
  const niceCount = x => { let b = NICE[0]; for (const n of NICE) if (n <= x) b = n; return b; };
  const niceUp = x => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(10, x))) - 2)); return Math.ceil(x / m) * m; };      // auf drei Stellen aufgerundet
  const lvlCost = (def, from, to) => { let v = 0; for (let l = from + 1; l <= to; l++) v += sum3(E.cost(def, l)); return v; };      // was die Stufen from+1 bis to zusammen kosten
  const megaOpen = s => D.MEGA.order.some(id => { const m = s.mega[id]; return m.lvl > 0 || m.end > 0 || s.planets.some(p => !E.reqMissing(s, p, D.MEGA[id].req).length); });
  const unlocked = (s, kind, id) => s.planets.some(p => !E.unitInfo(s, p, kind, id).locked);
  const hourAll = s => { const P = W.prodPerHour(s, s.t); return P.erz + P.sil + P.he3; };
  /* Stückzahl, die in hours Stunden Förderung zu bezahlen ist; das teuerste freigeschaltete Stück, von dem wenigstens drei drin sind */
  function unitGoal(s, kind, order, hours) {
    const budget = hourAll(s) * hours;
    let last = null;
    for (const id of order) {
      if (!unlocked(s, kind, id)) continue;
      last = id;
      const n = budget / sum3(E.unitDef(kind, id).cost);
      if (n >= 3) { const k = niceCount(Math.min(100, n)); return { id: id, n: k, cost: k * sum3(E.unitDef(kind, id).cost) }; }
    }
    return last ? { id: last, n: 3, cost: 3 * sum3(E.unitDef(kind, last).cost) } : null;
  }
  /* Je Art: [Gewicht, Erzeuger]. Der Erzeuger liefert null, wenn das Ziel gerade nicht passt. cost: was das Ziel selbst kostet (begrenzt die Belohnung).
     c = Bedingung: ['bld',id,Stufe,Stand] | ['tech',id,Stufe,Stand] | ['stat',Schlüssel,Wert,Stand] | ['statd',Schlüssel,Zuwachs,Stand] | ['planets',null,Anzahl,Stand] | ['points',null,Wert,Stand] | ['flag',null,Stufe,Stand]
     go: wohin „Zeigen“ in der Oberfläche führt (ui-quest.js). */
  const GEN = {
    mine: [14, (s, R) => {
      const ids = ['erzmine', 'silmine', 'he3'], lv = ids.map(id => mxBld(s, id)), low = Math.min.apply(null, lv);
      const id = R() < 0.6 ? ids[lv.indexOf(low)] : ids[Math.floor(R() * 3)], cur = mxBld(s, id), need = cur + (cur < 6 ? 3 : cur < 14 ? 2 : 1);
      return { tier: cur >= 14 ? 2 : 1, who: 'Schürfergilde', t: D.BLD[id].name + ' auf Stufe ' + need, d: 'Bring ' + ART[id] + ' auf einem deiner Planeten auf Stufe ' + need + '.', c: ['bld', id, need, cur], go: 'gebaeude', cost: lvlCost(D.BLD[id], cur, need) };
    }],
    strom: [6, (s, R) => {
      const id = mxBld(s, 'fusion') > 0 && R() < 0.4 ? 'fusion' : 'solar', cur = mxBld(s, id), need = cur + (cur < 16 ? 2 : 1);
      return { tier: cur >= 16 ? 2 : 1, who: 'Schürfergilde', t: D.BLD[id].name + ' auf Stufe ' + need, d: 'Bring ' + ART[id] + ' auf einem deiner Planeten auf Stufe ' + need + '.', c: ['bld', id, need, cur], go: 'gebaeude', cost: lvlCost(D.BLD[id], cur, need) };
    }],
    lager: [5, (s, R) => {
      const ids = ['erzlager', 'sillager', 'he3tank'], lv = ids.map(id => mxBld(s, id)), id = R() < 0.6 ? ids[lv.indexOf(Math.min.apply(null, lv))] : ids[Math.floor(R() * 3)], cur = mxBld(s, id), need = cur + (cur < 3 ? 2 : 1);
      return { tier: 1, who: 'Schürfergilde', t: D.BLD[id].name + ' auf Stufe ' + need, d: 'Bring ' + ART[id] + ' auf einem deiner Planeten auf Stufe ' + need + '. Volle Lager halten die Förderung an.', c: ['bld', id, need, cur], go: 'gebaeude', cost: lvlCost(D.BLD[id], cur, need) };
    }],
    werk: [8, (s, R) => {
      const ids = ['robo', 'labor', 'werft'].filter(id => mxBld(s, id) >= 1);
      if (!ids.length) return null;
      const id = ids[Math.floor(R() * ids.length)], cur = mxBld(s, id), need = cur + 1;
      return { tier: cur >= 8 ? 2 : 1, who: 'Werftgilde', t: D.BLD[id].name + ' auf Stufe ' + need, d: 'Bring ' + ART[id] + ' auf einem deiner Planeten auf Stufe ' + need + '.', c: ['bld', id, need, cur], go: 'gebaeude', cost: lvlCost(D.BLD[id], cur, need) };
    }],
    tech: [14, (s, R) => {
      const lab = s.planets.reduce((a, p) => ((p.bld.labor || 0) > (a.bld.labor || 0) ? p : a), s.planets[0]);
      const ids = D.TECH_ORDER.filter(id => !E.researchInfo(s, lab, id).locked && !(D.TECH[id].max && (s.tech[id] || 0) >= D.TECH[id].max));
      if (!ids.length) return null;
      const id = ids[Math.floor(R() * ids.length)], cur = s.tech[id] || 0, need = cur + 1;
      return { tier: need >= 8 ? 2 : 1, who: 'Akademie', t: D.TECH[id].name + ' Stufe ' + need, d: 'Erforsche ' + D.TECH[id].name + ' bis Stufe ' + need + '.', c: ['tech', id, need, cur], go: 'forschung', cost: lvlCost(D.TECH[id], cur, need) };
    }],
    schiffe: [12, s => {
      const g = unitGoal(s, 's', ['titan', 'dread', 'belagerer', 'kreuzer', 'korvette', 'falke', 'wespe'], 1.5);
      if (!g) return null;
      return { tier: 2, who: 'Werftgilde', t: g.n + ' ' + PLUR[g.id], d: 'Bau ' + g.n + ' ' + PLUR[g.id] + '. Es zählt, was ab jetzt vom Stapel läuft.', c: ['statd', 'built_' + g.id, g.n, s.stats['built_' + g.id] || 0], go: 'werft', cost: g.cost };
    }],
    abwehr: [6, s => {
      const g = unitGoal(s, 'd', ['plasma', 'ionen', 'railgun', 'pulslaser', 'flak'], 1);
      if (!g) return null;
      return { tier: 1, who: 'Heimatschutz', t: g.n + ' ' + PLUR[g.id], d: 'Bau ' + g.n + ' ' + PLUR[g.id] + '. Es zählt, was ab jetzt fertig wird.', c: ['statd', 'built_' + g.id, g.n, s.stats['built_' + g.id] || 0], go: 'abwehr', cost: g.cost };
    }],
    jagd: [10, s => {
      const mb = s.stats.maxBeaten || 0;
      if (!(s.stats.won >= 1)) return null;
      let top = 0;
      for (const k in s.npc) { const n = s.npc[k]; if (n.k === 'pirat' && !n.v) top = Math.max(top, E.npcLvl(s, n, s.t)); }
      if (top <= mb) return null;
      return { tier: 2, who: 'Kopfgeldbüro', t: 'Piratennest der Stufe ' + (mb + 1), d: 'Besiege ein Piratennest der Stufe ' + (mb + 1) + ' oder höher. Je weiter von deiner Heimatwelt, desto stärker sind sie.', c: ['stat', 'maxBeaten', mb + 1, mb], go: 'galaxie' };
    }],
    beute: [8, s => {
      if (!(s.stats.won >= 1)) return null;
      const need = W.niceRound(Math.max(5000, hourAll(s) * 2));
      return { tier: 2, who: 'Kopfgeldbüro', t: 'Beutezug', d: 'Erbeute bei Angriffen ' + fmt(need) + ' Rohstoffe.', c: ['statd', 'looted', need, s.stats.looted || 0], go: 'galaxie' };
    }],
    bergung: [6, s => {
      if (!(s.stats.recycledRuns >= 1)) return null;
      const P = W.prodPerHour(s, s.t), need = W.niceRound(Math.max(3000, P.erz + P.sil));
      return { tier: 1, who: 'Bergungsring', t: 'Schrott ist Gold', d: 'Birg ' + fmt(need) + ' Rohstoffe aus Trümmerfeldern.', c: ['statd', 'recycled', need, s.stats.recycled || 0], go: 'galaxie' };
    }],
    tiefraum: [6, s => {
      if (!(s.tech.astro >= 1)) return null;
      const n = E.expSlots(s) >= 2 ? 5 : 3;
      return { tier: n > 3 ? 2 : 1, who: 'Kartografen', t: n + ' Expeditionen', d: 'Schick ' + n + ' Expeditionen in den Tiefraum.', c: ['statd', 'expeditions', n, s.stats.expeditions || 0], go: 'galaxie' };
    }],
    welt: [5, s => {
      const n = s.planets.length;
      if (n >= E.maxPlanets(s)) return null;
      return { tier: 3, who: 'Kartografen', t: 'Eine weitere Welt', d: 'Gründe eine Kolonie oder erobere eine Welt, bis dir ' + (n + 1) + ' Planeten gehören.', c: ['planets', null, n + 1, n], go: 'galaxie' };
    }],
    punkte: [8, s => {
      const pts = E.points(s);
      if (pts < 100) return null;
      const need = niceUp(pts + Math.max(40, hourAll(s) * 3 / 1000));
      return { tier: 2, who: 'Schürfergilde', t: 'Wachstum', d: 'Erreiche ' + fmt(need) + ' Punkte. Punkte bringt alles, was du baust und erforschst.', c: ['points', null, need, pts], go: 'gebaeude' };
    }],
    mega: [5, s => {
      if (!megaOpen(s) || D.MEGA.order.every(id => s.mega[id].lvl >= D.MEGA.max)) return null;
      return { tier: 3, who: 'Baumeisterloge', t: 'Eine Etappe', d: 'Stelle eine Etappe eines Megaprojekts fertig.', c: ['statd', 'megaStages', 1, s.stats.megaStages || 0], go: 'mega' };
    }],
    boss: [5, s => {
      if (!s.boss) return null;
      return { tier: 3, who: 'Kopfgeldbüro', t: 'Bossjagd', d: 'Zerschlage eine Bossflotte. Auf der Karte zieht sie als roter Zackenstern den Arm entlang.', c: ['statd', 'bossKills', 1, s.stats.bossKills || 0], go: 'galaxie' };
    }],
    flagg: [5, s => {
      const F = s.flag;
      if (!F || F.st !== 'ok' || F.lvl >= D.FLAG.max) return null;
      return { tier: 2, who: 'Werftgilde', t: 'Flaggschiff Stufe ' + (F.lvl + 1), d: 'Rüste dein Flaggschiff auf Stufe ' + (F.lvl + 1) + ' auf.', c: ['flag', null, F.lvl + 1, F.lvl], go: 'flag', cost: sum3(E.flagCost(F.lvl + 1)) };
    }],
    gunst: [5, s => {
      if (!(s.stats.won >= 5)) return null;
      return { tier: 2, who: 'Gesandtschaft', t: 'Im Auftrag der Imperien', d: 'Erfülle einen Auftrag eines Imperiums. Sie stehen unter Mehr, Diplomatie.', c: ['statd', 'dipJobs', 1, s.stats.dipJobs || 0], go: 'diplomatie' };
    }]
  };
  function conCur(s, c) {
    switch (c[0]) {
      case 'bld': return mxBld(s, c[1]);
      case 'tech': return s.tech[c[1]] || 0;
      case 'stat': return s.stats[c[1]] || 0;
      case 'statd': return (s.stats[c[1]] || 0) - (c[3] || 0);
      case 'planets': return s.planets.length;
      case 'points': return E.points(s);
      case 'flag': return s.flag && s.flag.st !== 'bau' ? s.flag.lvl : 0;
    }
    return 0;
  }
  /* So viele Stunden Förderung, wie die Schwierigkeit hergibt; kostet das Ziel selbst etwas, dann höchstens der Anteil CR.share davon */
  function conReward(s, tier, cost) {
    const P = W.prodPerHour(s, s.t), h = CR.hours[tier];
    const full = [Math.max(600 * tier, P.erz * h), Math.max(400 * tier, P.sil * h), tier >= 2 ? Math.max(150 * tier, P.he3 * h * 0.5) : 0];
    const f = cost == null ? 1 : clamp(CR.share * cost / sum3(full), 0, 1);
    const r = { erz: W.niceRound(Math.max(CR.floor[0], full[0] * f)), sil: W.niceRound(Math.max(CR.floor[1], full[1] * f)) };
    if (tier >= 2) { r.he3 = W.niceRound(full[2] * f); r.relikte = tier - 1; }
    return r;
  }
  const conSlots = s => CR.contracts + perkSum(s, 'slot');
  E.contractSlots = conSlots;
  /* avoid: Arten, die nicht in Frage kommen (die der übrigen Plätze). old: ein Kontrakt, dessen Ziel nicht wiederkommen darf (beim Tauschen);
     dann wird so oft neu gewürfelt, dass ein anderes Ziel derselben Art (eine andere Mine, eine andere Technik) praktisch sicher gefunden wird, wenn es eines gibt. */
  function rollContract(s, avoid, old) {
    const q = s.q;
    for (let k = 0; k < (old ? 24 : 1); k++) {
      const R = I.mulberry((((s.seed | 0) ^ 0x2545f491) + (q.nid + k * 131) * 7919) | 0), cands = [];
      let total = 0;
      for (const cat in GEN) {
        if (avoid.indexOf(cat) >= 0) continue;
        const o = GEN[cat][1](s, R);
        if (o && !(old && o.t === old.t)) { o.cat = cat; cands.push(o); total += GEN[cat][0]; }
      }
      if (!cands.length) continue;
      let x = R() * total, o = cands[cands.length - 1];
      for (const c of cands) { x -= GEN[c.cat][0]; if (x < 0) { o = c; break; } }
      o.id = q.nid++; o.r = conReward(s, o.tier, o.cost); o.xp = CR.merit.tier[o.tier]; delete o.cost;
      for (const c of cands) delete c.cost;
      return o;
    }
    return null;
  }
  const otherCats = (q, idx) => q.slots.filter((x, i) => i !== idx).map(x => x.cat);
  function fillContracts(s) {
    const q = s.q, n = conSlots(s);
    let guard = 0;
    while (q.slots.length < n && guard++ < 8) {
      const c = rollContract(s, q.slots.map(x => x.cat));
      if (!c) break;
      q.slots.push(c); s._dirty = true;
    }
  }
  E.contracts = function (s) {
    return ensure(s).q.slots.map(c => {
      const need = c.c[2], cur = c.ok ? need : conCur(s, c.c), base = c.c[0] === 'statd' ? 0 : (c.c[3] || 0), done = cur >= need;
      return { c: c, cur: clamp(cur, 0, need), need: need, steps: need - base, frac: done ? 1 : clamp((cur - base) / Math.max(1, need - base), 0, 1), done: done };
    });
  };
  E.swapInfo = function (s) {
    const free = ensure(s).q.swap !== W.dayKey(s.t);
    return { free: free, cost: free ? 0 : CR.swapCost, err: !free && s.relikte < CR.swapCost ? 'Dafür fehlt ein Relikt' : null };
  };
  E.contractSwap = function (s, idx) {
    const q = ensure(s).q, i = E.swapInfo(s);
    if (!q.slots[idx]) return fail('Diesen Kontrakt gibt es nicht mehr');
    if (i.err) return fail(i.err);
    const old = q.slots[idx], others = otherCats(q, idx);
    const n = rollContract(s, others.concat(old.cat)) || rollContract(s, others, old);      // lieber eine andere Art, sonst dieselbe mit anderem Ziel
    if (!n) return fail('Gerade gibt es keinen anderen Kontrakt');
    if (i.free) q.swap = W.dayKey(s.t); else s.relikte -= i.cost;
    q.slots[idx] = n; s._dirty = true;
    return ok({ c: n, paid: i.cost });
  };
  E.contractClaim = function (s, p, idx) {
    const st = E.contracts(s)[idx];
    if (!st || !st.done) return fail('Der Kontrakt ist noch nicht erfüllt');
    const q = s.q, c = st.c;
    W.give(s, p, c.r); stat(s, 'contracts');
    const others = otherCats(q, idx);
    const n = rollContract(s, others.concat(c.cat)) || rollContract(s, others);      // nach Möglichkeit nicht gleich wieder dieselbe Art
    if (n) q.slots[idx] = n; else q.slots.splice(idx, 1);
    const m = gainMerit(s, c.xp);
    fillContracts(s);                                         // eine Beförderung kann einen weiteren Platz gebracht haben
    return ok({ r: c.r, merit: m });
  };

  /* ---------- Wegweiser ---------- */
  const offN = s => D.OFFICER_ORDER.reduce((n, id) => n + E.officer(s, id), 0);
  /* je Wegweiser: [wann er erscheint, wann er erfüllt ist] */
  const WAY = {
    flagg:   [s => mxBld(s, 'werft') >= 4 || !!s.flag, s => !!s.flag && s.flag.st !== 'bau'],
    modul:   [s => !!s.flag && s.flag.st !== 'bau', s => !!(s.flag && s.flag.mod && Object.keys(s.flag.mod).length)],
    stab:    [s => s.mission >= 8, s => offN(s) > 0],
    boerse:  [s => s.mission >= 6, s => s.stats.trades > 0],
    merk:    [s => s.mission >= 9, s => !!s.plan],
    vorlage: [s => s.stats.won >= 2, s => s.tpl.length > 0],
    dauer:   [s => s.stats.won >= 4, s => s.stats.orders > 0 || s.orders.length > 0],
    gunst:   [s => s.stats.won >= 5, s => s.stats.pacts > 0 || D.DIP.order.some(f => s.dip[f].gift > 0)],
    holen:   [s => s.planets.length >= 2, s => s.stats.collects > 0],
    flucht:  [s => (s.stats.raidsRepelled || 0) + (s.stats.raidsLost || 0) > 0, s => s.stats.evaded > 0],
    mega:    [s => megaOpen(s), s => s.stats.megaStages > 0 || D.MEGA.order.some(id => s.mega[id].end > 0 || s.mega[id].lvl > 0)],
    tribut:  [s => s.stats.colonies >= 1 && s.stats.won >= 5, s => s.stats.conquered > 0],
    sicher:  [s => s.mission >= 10, s => s.stats.backups > 0]
  };
  /* Alle sichtbaren Wegweiser mit Stand: 0 offen, 1 erfüllt (Belohnung wartet), 2 abgeholt */
  E.wayList = function (s) {
    const q = ensure(s).q, out = [];
    for (const w of D.WAY) {
      const st = q.way[w.id] || (WAY[w.id][1](s) ? 1 : 0);
      if (st || WAY[w.id][0](s)) out.push({ w: w, st: st });
    }
    return out;
  };
  E.wayClaim = function (s, id) {
    const q = ensure(s).q, w = D.WAY.find(x => x.id === id);
    if (!w) return fail('Diesen Wegweiser gibt es nicht');
    if (q.way[id] === 2) return fail('Schon abgeholt');
    if (!(q.way[id] === 1 || WAY[id][1](s))) return fail('Noch nicht erfüllt');
    q.way[id] = 2; s.relikte += w.r; s._dirty = true;
    return ok({ relikte: w.r, merit: gainMerit(s, CR.merit.way) });
  };
  E.noteBackup = function (s) { stat(s, 'backups'); s._dirty = true; };      // die Oberfläche meldet, dass der Spielstand als Text gesichert wurde
  function careerTick(s, now) {
    const q = s.q;
    if ((s._wayT || 0) <= now) {                          // was einmal erfüllt war, bleibt es, auch wenn die Vorlage später gelöscht wird oder eine Welt verloren geht
      s._wayT = now + 5000;
      for (const w of D.WAY) if (!q.way[w.id] && WAY[w.id][1](s)) { q.way[w.id] = 1; s._dirty = true; log(s, 'erfolg', 'Wegweiser erfüllt: ' + w.t); }
      for (const c of q.slots) if (!c.ok && conCur(s, c.c) >= c.c[2]) { c.ok = 1; s._dirty = true; log(s, 'erfolg', 'Kontrakt erfüllt: ' + c.t); }
    }
    if (q.slots.length < conSlots(s) && (s._conT || 0) <= now) { s._conT = now + 30000; fillContracts(s); }
  }
  E.careerCheck = s => { s._wayT = 0; s._conT = 0; careerTick(ensure(s), s.t); };
  const claimable0 = E.claimable;
  E.claimable = s => claimable0(s) + E.contracts(s).filter(x => x.done).length + E.wayList(s).filter(x => x.st === 1).length;

  return E;
});
