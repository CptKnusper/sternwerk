/* Sternwerk – Oberfläche für die Erweiterungen seit Version 1.4:
   Seiten unter „Mehr“ (Diplomatie, Megaprojekte, Erfolge), Blätter (Entscheidung, Module) und die Bausteine,
   die Basis, Flotte, Ziel- und Sendeblatt einsetzen (U.x). Die Regeln stehen in world2.js. */
(function () {
  'use strict';
  const U = window.SWUI, E = U.E, D = U.D, K = D.K, ic = U.ic, esc = U.esc, num = U.num, MORE = U.MORE, SH = U.sheets, A = U.actions, X = U.x = {};
  const say = r => { if (r && !r.ok) U.toast(r.err, true); return r && r.ok; };
  const cd = t => '<span class="num" data-cd="' + t + '"></span>';
  const relic = n => '<span class="c c-relikte">' + ic('relikte') + n + '</span>';
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const res3 = a => ({ erz: a[0], sil: a[1], he3: a[2] });

  /* ================= Diplomatie ================= */
  const STAGE_CLS = { 'Verbündet': 'easy', 'Wohlgesonnen': 'easy', 'Neutral': '', 'Angespannt': 'mid', 'Feindselig': 'hard' };
  function jobBlock(f, i) {
    const S = U.S, j = i.job;
    if (!j) return '<div class="dip-b"><div class="k">Auftrag</div><p>' + ((S.stats.won || 0) < 5 ? 'Aufträge gibt es, sobald du fünf Kämpfe gewonnen hast.' : i.jobAt > S.t ? 'Der nächste kommt in ' + cd(i.jobAt) + '.' : 'Der nächste ist unterwegs.') + '</p></div>';
    let t, d, btn = '';
    if (j.type === 'lief') {
      t = 'Lieferung'; d = num(j.amt) + ' ' + D.RES_NAME[j.res] + ' vom gewählten Planeten liefern.';
      btn = '<button class="btn sm" data-a="dipDeliver" data-f="' + f + '"' + (i.deliverErr ? ' disabled' : '') + '>Liefern</button>';
    } else if (j.type === 'kopf') {
      const c = j.key.split(':');
      t = 'Kopfgeld'; d = 'Das Piratennest ' + esc(j.name) + ' ' + c[0] + ':' + c[1] + ' besiegen.';
      btn = '<button class="btn ghost sm" data-a="jumpTarget" data-s="' + c[0] + '" data-p="' + c[1] + '">Ziel zeigen</button>';
    } else { t = 'Schlag gegen ' + D.FACTION[j.foe].name; d = 'Einen Kampf gegen eine Welt ' + D.FACTION[j.foe].adj + ' gewinnen. Dort kostet dich das Ansehen.'; }
    return '<div class="dip-b"><div class="k">Auftrag: ' + t + '</div><p>' + d + ' Noch ' + cd(j.until) + '.</p><div class="foot">' + U.gain(j.r) + '<span class="mute">Ansehen +' + D.DIP.jobRep + '</span>' + btn + '</div>' +
      (i.deliverErr ? '<div class="eta">' + esc(i.deliverErr) + '</div>' : '') + '</div>';
  }
  MORE.diplomatie = function () {
    const S = U.S, p = U.cur(), order = D.DIP.order, f = order.indexOf(U.ui.dip) >= 0 ? U.ui.dip : order[0];
    const head = '<div class="seg" role="tablist">' + order.map(k => { const st = E.dipInfo(S, p, k).stage;
      return '<button role="tab" data-a="dipTab" data-v="' + k + '" aria-selected="' + (k === f) + '" aria-label="' + D.FACTION[k].name + ', ' + st + '">' + D.FACTION[k].name + '<i class="st ' + STAGE_CLS[st] + '"></i></button>'; }).join('') + '</div>';
    const i = E.dipInfo(S, p, f), F = D.FACTION[f], pt = i.pactText;
    let h = '<div class="card dip' + (i.hostile && !i.truce ? ' warn' : i.pact ? ' act' : '') + '"><div class="dip-h"><h3>' + F.name + '</h3><span class="tag ' + STAGE_CLS[i.stage] + '">' + i.stage + '</span></div>' +
      '<p>' + F.text + ' Systeme ' + F.from + ' bis ' + F.to + '.</p>' +
      '<div class="rep" role="img" aria-label="Ansehen ' + i.rep + ' auf einer Skala von minus 100 bis plus 100"><b style="left:' + (D.DIP.pactAt + 100) / 2 + '%"></b><b style="left:' + (D.DIP.allyAt + 100) / 2 + '%"></b><i style="left:' + (i.rep + 100) / 2 + '%"></i></div>' +
      '<div class="rep-l"><span>−100</span><span>Ansehen ' + (i.rep > 0 ? '+' : i.rep < 0 ? '−' : '') + Math.abs(i.rep) + '</span><span>+100</span></div>';
    if (i.hostile && !i.truce) h += '<p class="err">' + F.name + ' schickt von sich aus Strafexpeditionen gegen deine Welten.</p>';
    h += i.pact ? '<div class="dip-b"><div class="k">Handelsvertrag</div><p class="okay">' + pt[i.pact - 1] + '.</p>' + (i.pact === 1 ? '<p>Als Verbündete (Ansehen ' + D.DIP.allyAt + '): ' + pt[1] + '.</p>' : '') + '</div>'
      : '<div class="dip-b"><div class="k">Handelsvertrag</div><p>' + pt[0] + '. Als Verbündete: ' + pt[1] + '.</p><div class="foot"><button class="btn sm" data-a="dipPact" data-f="' + f + '"' + (i.pactErr ? ' disabled' : '') + '>Vertrag schließen ' + relic(D.DIP.pactCost) + '</button>' +
        (i.pactErr ? '<span class="mute">' + esc(i.pactErr) + '</span>' : '') + '</div></div>';
    h += jobBlock(f, i);
    h += '<div class="dip-b"><div class="foot"><button class="btn ghost sm" data-a="dipGift" data-f="' + f + '"' + (i.gift.err ? ' disabled' : '') + '>Geschenk senden</button>' + U.cost(i.gift.cost, p) + '<span class="mute">Ansehen +' + i.gift.rep + '</span></div>' +
      (i.gift.err && i.gift.err !== 'Rohstoffe fehlen' ? '<p>' + esc(i.gift.err) + '.</p>' : '');
    if (i.truce) h += '<p class="okay">Waffenruhe, noch ' + cd(i.truce) + '.</p>';
    else if (!i.truceErr || i.truceErr === 'Rohstoffe fehlen') h += '<div class="foot"><button class="btn ghost sm" data-a="dipTruce" data-f="' + f + '"' + (i.truceErr ? ' disabled' : '') + '>Waffenruhe aushandeln</button>' + U.cost(i.truceCost, p) + '</div>' +
      '<p>' + D.DIP.truceH + ' Stunden ohne Strafexpeditionen, und das Ansehen steigt mindestens auf „Angespannt“.</p>';
    h += '</div></div>';
    return { head: head, body: h + '<div class="sec"><p class="note">Aufträge und Geschenke heben das Ansehen, Angriffe senken es. Ab „Wohlgesonnen“ kannst du einen Handelsvertrag schließen.</p></div>' };
  };
  A.dipTab = d => { U.ui.dip = d.v; };
  X.repNote = function (f) {                             // im Zielblatt einer Welt, die einem Imperium gehört
    if (!f || !U.S.dip || !U.S.dip[f]) return '';
    const i = E.dipInfo(U.S, U.cur(), f);
    return '<p>Ansehen bei ' + D.FACTION[f].name + ': ' + i.stage + '. Ein Angriff kostet ' + Math.abs(D.DIP.attack) + ' Ansehen' + (i.truce ? ' und bricht die Waffenruhe' : i.pact ? ' und kann den Handelsvertrag kosten' : '') + '.</p>';
  };
  A.dipGift = d => { if (say(E.dipGift(U.S, U.cur(), d.f))) { U.toast(D.FACTION[d.f].name + ': Ansehen +' + D.DIP.giftRep); U.sfx('coin'); U.save(); } };
  A.dipPact = d => { if (say(E.dipPact(U.S, d.f))) { U.toast('Handelsvertrag mit ' + D.FACTION[d.f].name + ' geschlossen'); U.sfx('done'); U.save(); } };
  A.dipTruce = d => { if (say(E.dipTruce(U.S, U.cur(), d.f))) { U.toast('Waffenruhe mit ' + D.FACTION[d.f].name); U.sfx('done'); U.save(); } };
  A.dipDeliver = d => { if (say(E.dipDeliver(U.S, U.cur(), d.f))) { U.sfx('coin'); U.save(); } };
  A.jumpTarget = d => { U.ui.view = 'galaxie'; U.ui.more = null; U.ui.gsys = +d.s; U.ui.gview = 'system'; U.ui.sheet = { type: 'target', sys: +d.s, pos: +d.p }; };

  /* ================= Megaprojekte ================= */
  const arc = (cx, cy, rx, ry, a0, a1) => { const q = a => (cx + Math.cos(a) * rx).toFixed(1) + ' ' + (cy + Math.sin(a) * ry).toFixed(1); return 'M' + q(a0) + 'A' + rx + ' ' + ry + ' 0 0 1 ' + q(a1); };
  /* Kleine Zeichnung je Projekt: fünf Teile, fertige hell, das im Bau gelb */
  function megaArt(id, lvl, building) {
    const TAU = Math.PI * 2, seg = (i, d) => '<path class="mg' + (i < lvl ? ' on' : i === lvl && building ? ' now' : '') + '" d="' + d + '"/>';
    let h = '';
    if (id === 'tor') {
      h += '<circle class="mg-core' + (lvl >= D.MEGA.max ? ' on' : '') + '" cx="60" cy="36" r="13"/>';
      for (let i = 0; i < 5; i++) h += seg(i, arc(60, 36, 24, 30, -Math.PI / 2 + i * TAU / 5 + 0.1, -Math.PI / 2 + (i + 1) * TAU / 5 - 0.1));
    } else if (id === 'dyson') {
      h += '<circle class="mg-sun" cx="60" cy="36" r="9"/>';
      for (let i = 0; i < 5; i++) h += seg(i, arc(60, 36, 28 + i * 5, 10 + i * 5, i * 1.9 + 0.3, i * 1.9 + 1.7));
    } else if (id === 'ring') {
      h += '<path class="mg-back" d="' + arc(60, 36, 46, 11, Math.PI, TAU) + '"/><circle class="mg-pl" cx="60" cy="36" r="15"/>';
      for (let i = 0; i < 5; i++) h += seg(i, arc(60, 36, 46, 11, Math.PI * (0.97 - (i + 1) * 0.188), Math.PI * (0.97 - i * 0.188 - 0.03)));
    } else {
      h += '<path class="mg-back" d="M8 60H112"/>';
      for (let i = 0; i < 5; i++) { const x = 20 + i * 20; h += seg(i, 'M' + x + ' 60V46M' + (x - 8) + ' 34Q' + x + ' 52 ' + (x + 8) + ' 34M' + x + ' 43L' + (x + 4) + ' 30'); }
    }
    return '<svg class="mega-art" viewBox="0 0 120 72" aria-hidden="true">' + h + '</svg>';
  }
  MORE.mega = function () {
    const S = U.S, p = U.cur();
    let h = '<div class="stat"><span>Fünf Etappen je Bau, bezahlt aus dem Lager von ' + esc(p.name) + '</span></div>';
    for (const id of D.MEGA.order) {
      const def = D.MEGA[id], i = E.megaInfo(S, p, id), next = i.lvl + 1, full = i.lvl >= i.max;
      h += '<div class="card mega' + (i.end ? ' act' : '') + '"><div class="mega-h">' + megaArt(id, i.lvl, !!i.end) + '<div class="grow"><h3>' + def.name + '</h3><div class="k">' + (full ? 'Vollendet' : i.end ? 'Etappe ' + (i.lvl + 1) + ' von ' + i.max + ' im Bau' : i.lvl ? i.lvl + ' von ' + i.max + ' Etappen fertig' : 'Noch nicht begonnen') + '</div><p>' + def.eff + (def.done ? ' ' + def.done : '') + '</p></div></div>';
      if (i.end) {
        const left = i.end - S.t, c = left > 20000 ? E.speedCost(left) : 0;
        h += '<div class="pb"><b data-pb="' + i.end + '" data-s="' + (i.end - i.time) + '"></b></div><div class="foot"><span class="grow">Etappe ' + next + ' fertig in ' + cd(i.end) + '</span>' +
          (c ? '<button class="btn ghost sm" data-a="megaSpeed" data-id="' + id + '"' + (S.relikte < c ? ' disabled' : '') + ' aria-label="Sofort fertigstellen für ' + c + ' Relikte">Sofort ' + relic(c) + '</button>' : '') + '</div>';
      } else if (!full) {
        h += i.miss.length ? '<div class="sub">' + ic('schloss') + ' Benötigt ' + i.miss.join(', ') + (/Raumwerft/.test(i.miss.join()) ? ' auf ' + esc(p.name) : '') + '</div>'
          : '<div class="meta">' + U.cost(i.cost, p) + '<span class="t">' + ic('uhr') + U.dur(i.time) + '</span></div>' + (i.err === 'Rohstoffe fehlen' ? '<div class="eta" data-eta="' + i.cost.join(',') + '"></div>' : '');
        h += '<div class="foot"><button class="btn sm" data-a="megaBuild" data-id="' + id + '"' + (i.err ? ' disabled' : '') + '>Etappe ' + next + ' bauen</button><button class="btn ghost sm" data-a="megaInfo" data-id="' + id + '">Worum geht es?</button></div>';
      }
      h += '</div>';
    }
    return h;
  };
  A.megaBuild = d => { const r = E.megaBuild(U.S, U.cur(), d.id); if (say(r)) { U.toast(D.MEGA[d.id].name + ': Etappe im Bau, fertig in ' + U.dur(r.time)); U.sfx('tap'); U.save(); } };
  A.megaSpeed = d => { if (say(E.megaSpeed(U.S, d.id))) { U.sfx('coin'); U.save(); } };
  A.megaInfo = d => { const def = D.MEGA[d.id]; U.ui.sheet = { type: 'note', title: def.name, text: def.desc + ' ' + def.eff + (def.done ? ' ' + def.done : '') + ' Jede Etappe kostet das Doppelte der vorigen.' }; };
  SH.note = sh => ({ title: sh.title, body: '<p>' + sh.text + '</p>', foot: '<button class="btn ghost wide" data-a="close">Schließen</button>' });

  /* ================= Erfolge ================= */
  const ACH_G = ['Werk', 'Flotte', 'Sternenarm'];
  MORE.erfolge = function () {
    const S = U.S, st = E.achState(S), done = st.filter(x => x.done).length, g = ACH_G.indexOf(U.ui.ach) >= 0 ? U.ui.ach : ACH_G[0];
    const row = x => '<div class="row cmp ach' + (x.claimed ? ' got' : '') + '"><span class="ico sm">' + ic(x.claimed ? 'check' : 'erfolg') + '</span><div class="grow"><div class="ttl">' + x.a.t + '</div><div class="sub">' + x.a.d + '</div>' +
      (x.done ? '' : '<div class="pb go"><b style="width:' + Math.round(x.cur / x.need * 100) + '%"></b></div>') + '</div>' +
      (x.claimed ? '<span class="mute">abgeholt</span>' : x.done ? '<button class="btn sm" data-a="achClaim" data-id="' + x.a.id + '">Abholen ' + relic(x.a.r) + '</button>'
        : '<span class="tags-col"><span class="mute num">' + U.short(x.cur) + ' von ' + U.short(x.need) + '</span>' + relic(x.a.r) + '</span>') + '</div>';
    const head = '<div class="seg" role="tablist">' + ACH_G.map(k => { const all = st.filter(x => x.a.g === k);
      return '<button role="tab" data-a="achTab" data-v="' + k + '" aria-selected="' + (k === g) + '">' + k + ' <span class="mute num">' + all.filter(x => x.done).length + '/' + all.length + '</span></button>'; }).join('') + '</div>';
    const open = st.filter(x => x.done && !x.claimed);
    let h = '';
    if (open.length) h += '<div class="grp">Abholbereit</div>' + open.map(row).join('') + '<div class="grp">' + g + '</div>';
    h += st.filter(x => x.a.g === g && !(x.done && !x.claimed)).sort((a, b) => (a.claimed ? 1 : 0) - (b.claimed ? 1 : 0)).map(row).join('');
    return { head: head, body: h + '<div class="sec"><p class="note">' + done + ' von ' + st.length + ' Erfolgen erreicht. Jeder bringt Relikte.</p></div>' };
  };
  A.achTab = d => { U.ui.ach = d.v; };
  A.achClaim = d => { const r = E.achClaim(U.S, d.id); if (say(r)) { U.toast('+' + r.relikte + (r.relikte === 1 ? ' Relikt' : ' Relikte') + U.meritText(r.merit)); U.meritSfx(r.merit); U.save(); } };

  /* ================= Ereignisse mit Entscheidung ================= */
  SH.story = function () {
    const i = E.storyInfo(U.S);
    if (!i) return null;
    const opt = o => '<div class="opt"><button class="btn ghost wide" data-a="storyPick" data-k="' + o.key + '"' + (o.can ? '' : ' disabled') + '>' + esc(o.label) + '</button>' +
      '<p>' + (o.lines.length ? o.lines.map(esc).join(', ') : 'Keine Folgen') + '.' + (o.can ? '' : ' Dafür fehlen auf ' + esc(i.planet.name) + ' die Rohstoffe.') + '</p></div>';
    return { title: i.def.t, body: '<p>' + esc(i.text) + '</p>' + opt(i.a) + opt(i.b) + '<p class="mute" style="margin-top:14px">Die Sache wartet noch ' + cd(i.until) + ' auf dich.</p>' };
  };
  A.storyOpen = () => { if (U.S.story) U.ui.sheet = { type: 'story' }; };
  A.storyPick = d => {
    const r = E.storyChoose(U.S, d.k);
    if (!say(r)) return;
    const m = U.S.msgs.find(x => x.id === r.msg);
    if (m) { m.read = true; U.ui.sheet = { type: 'msg', id: m.id }; } else U.ui.sheet = null;
    U.sfx('tap'); U.save();
  };
  /* Karten auf der Basis-Seite: offene Entscheidung, laufende Invasion */
  X.basis = function () {
    const S = U.S; let h = '';
    const i = E.storyInfo(S);
    if (i) h += U.notice('', 'auftrag', i.def.t, 'Entscheidung auf ' + esc(i.planet.name) + ', wartet noch ' + cd(i.until), 'data-a="storyOpen"', '');
    const v = E.invInfo(S);
    if (v && v.st === 'run') h += U.notice('warn', 'boss', 'Invasion: Welle ' + v.wave + ' von ' + v.waves, (v.nodes.length === 1 ? 'Ein Schwarm der Stillen' : v.nodes.length + ' Schwärme der Stillen') + ' in System ' + v.nodes.map(n => n.sys).join(' und '), 'data-a="jump" data-v="galaxie" data-g="karte"', 'Karte');
    else if (v && v.st === 'pause') h += U.notice('plain', 'boss', 'Invasion: Welle ' + v.wave + ' zurückgeschlagen', 'Die nächste trifft in etwa ' + cd(v.next) + ' ein.', 'data-a="jump" data-v="galaxie" data-g="karte"', '');
    return h;
  };

  /* ================= Module fürs Flaggschiff ================= */
  const modRow = (m, eq) => '<div class="row modr"><span class="ico sm">' + ic('modul') + '</span><div class="grow"><div class="ttl">' + esc(m.name) + ' <span class="lv">Güte ' + ROMAN[m.tier] + '</span>' + (eq ? '<span class="tag easy">eingebaut</span>' : '') + '</div><div class="sub">' + E.modEffect(m) + '</div></div>' +
    '<span class="tags-col">' + (eq ? '<button class="btn ghost sm" data-a="modRemove" data-slot="' + m.slot + '">Ausbauen</button>'
      : (U.S.flag ? '<button class="btn sm" data-a="modEquip" data-id="' + m.id + '">Einbauen</button>' : '') + '<button class="btn ghost sm" data-a="modScrap" data-id="' + m.id + '" aria-label="Zerlegen für ' + D.MOD.scrap[m.tier] + ' Relikte">Zerlegen ' + relic(D.MOD.scrap[m.tier]) + '</button>') + '</span></div>';
  SH.mods = function (sh) {
    const S = U.S, eq = (S.flag && S.flag.mod) || {};
    let h = '';
    for (const slot of D.MOD.slots) {
      if (sh.slot && sh.slot !== slot) continue;
      const list = S.mods.filter(m => m.slot === slot).sort((a, b) => b.tier - a.tier);
      h += '<h3>' + D.MOD.slotName[slot] + '</h3>' + (eq[slot] ? modRow(eq[slot], true) : '') + list.map(m => modRow(m, false)).join('') + (!eq[slot] && !list.length ? '<p>Kein Modul für diesen Steckplatz.</p>' : '');
    }
    return { title: sh.slot ? 'Steckplatz ' + D.MOD.slotName[sh.slot] : 'Module', body: h + '<p style="margin-top:14px">Im Lager liegen ' + S.mods.length + ' von ' + D.MOD.max + ' Modulen. Du findest sie in den Trümmern von Bossflotten, bei fremden Wächtern im Tiefraum und bei den Stillen. Höhere Güte wirkt stärker.</p>',
      foot: S.flag ? '<button class="btn ghost wide" data-a="flagOpen">Zum Flaggschiff</button>' : '' };
  };
  /* Block im Blatt des Flaggschiffs: die drei Steckplätze */
  X.flagMods = function () {
    const S = U.S, eq = (S.flag && S.flag.mod) || {};
    let h = '<h3>Module</h3>';
    for (const slot of D.MOD.slots) {
      const m = eq[slot], n = S.mods.filter(x => x.slot === slot).length;
      h += '<button class="row tap modslot" data-a="modsOpen" data-slot="' + slot + '"><span class="ico sm">' + ic('modul') + '</span><span class="grow"><span class="ttl">' + D.MOD.slotName[slot] + (m ? ' <span class="lv">' + esc(E.modLabel(m)) + '</span>' : '') + '</span>' +
        '<span class="sub" style="display:block">' + (m ? E.modEffect(m) : n ? 'Leer, ' + n + (n === 1 ? ' Modul' : ' Module') + ' im Lager' : 'Leer') + '</span></span>' + (!m && n ? '<span class="tag mid">einbauen</span>' : '') + ic('chev', 'go') + '</button>';
    }
    return h;
  };
  X.flagMult = function () { const o = E.ownSide(U.S, {}); return o.fm || { a: 1, d: 1 }; };
  A.modsOpen = d => { U.ui.sheet = { type: 'mods', slot: d.slot || '' }; };
  A.modEquip = d => { const r = E.modEquip(U.S, +d.id); if (say(r)) { U.toast(E.modLabel(r.mod) + ' eingebaut'); U.sfx('done'); U.save(); } };
  A.modRemove = d => { if (say(E.modRemove(U.S, d.slot))) U.save(); };
  A.modScrap = d => { const r = E.modScrap(U.S, +d.id); if (say(r)) { U.toast('Zerlegt: +' + r.relikte + (r.relikte === 1 ? ' Relikt' : ' Relikte')); U.sfx('coin'); U.save(); } };

  /* ================= Veteranen ================= */
  X.vetTag = function (id) { const v = E.vetInfo(U.S, id); return v && v.rank ? ' <span class="lv vet">' + v.name + '</span>' : ''; };
  X.vetBlock = function (id) {
    const v = E.vetInfo(U.S, id);
    if (!v) return '';
    return '<h3>Kampferfahrung</h3><p>' + v.name + (v.rank ? ' (Rang ' + v.rank + ' von ' + v.max + '): +' + v.atk + ' % Angriff, +' + v.hull + ' % Hülle für alle Schiffe dieses Typs.' : '. Jeder Rang bringt +' + Math.round(D.VET.atk * 100) + ' % Angriff und +' + Math.round(D.VET.hull * 100) + ' % Hülle.') + '</p>' +
      (v.hi ? '<div class="pb go"><b style="width:' + Math.round(v.frac * 100) + '%"></b></div><p class="mute" style="margin-top:4px">Bis zum nächsten Rang: noch Gegner im Wert von ' + U.short(v.hi - v.xp) + ' zerstören.</p>' : '<p class="okay">Höchster Rang erreicht.</p>');
  };

  /* ================= Daueraufträge und Flottenvorlagen ================= */
  function orderRow(o) {
    const S = U.S, p = E.planet(S, o.pid), t = E.target(S, o.to[0], o.to[1], S.t);
    const name = t.kind === 'own' ? t.planet.name : t.kind === 'npc' ? t.npc.n : 'Trümmerfeld';
    const st = o.fid ? 'Flotte ist unterwegs' : o.next > S.t ? 'nächster Start in ' + cd(o.next) : 'startet gleich';
    return '<div class="row"><span class="ico sm">' + ic('dauer') + '</span><div class="grow"><div class="ttl">' + E.MISSION[o.m] + ' <span class="lv">' + esc(name) + ' ' + o.to[0] + ':' + o.to[1] + '</span></div>' +
      '<div class="sub">Von ' + esc(p ? p.name : '?') + ', ' + (o.pause ? 'Pause ' + Math.round(o.pause / 60000) + ' min' : 'ohne Pause') + ', ' + o.runs + (o.runs === 1 ? ' Flug' : ' Flüge') + '. ' + st + '.</div>' +
      (o.dry > 0 ? '<div class="sub warn">' + (o.dry === 1 ? 'Der letzte Flug hat' : 'Die letzten ' + o.dry + ' Flüge haben') + ' weniger eingebracht als gekostet. Nach ' + D.ORDER.dry + ' solchen Flügen in Folge endet der Auftrag.</div>' : '') +
      '<div class="sub">' + U.unitList(o.ships, D.SHIP) + '</div></div><button class="btn ghost sm" data-a="orderStop" data-id="' + o.id + '">Beenden</button></div>';
  }
  X.fleet = function () {                                // Zeilen im Reiter Flotte, die Einzelheiten stehen im Blatt dahinter
    const S = U.S, od = S.orders || [], tp = S.tpl || []; let h = '';
    if (od.length) {
      const dry = od.filter(o => o.dry > 0).length, out = od.filter(o => o.fid).length;
      h += '<button class="row tap cmp" data-a="ordersOpen"><span class="ico sm">' + ic('dauer') + '</span><span class="grow"><span class="ttl">Daueraufträge <span class="lv">' + od.length + ' von ' + E.orderSlots(S) + '</span></span>' +
        '<span class="sub' + (dry ? ' warn' : '') + '">' + (dry ? (dry === 1 ? 'Einer bringt' : dry + ' bringen') + ' weniger ein, als ' + (dry === 1 ? 'er kostet' : 'sie kosten') : out + (out === 1 ? ' Flotte' : ' Flotten') + ' unterwegs, ' + od.map(o => E.MISSION[o.m]).join(', ')) + '</span></span>' + ic('chev', 'go') + '</button>';
    }
    if (tp.length) h += '<button class="row tap cmp" data-a="tplsOpen"><span class="ico sm">' + ic('vorlage') + '</span><span class="grow"><span class="ttl">Vorlagen <span class="lv">' + tp.length + '</span></span>' +
      '<span class="sub">' + tp.map(x => esc(x.name)).join(', ') + '</span></span>' + ic('chev', 'go') + '</button>';
    return h;
  };
  SH.orders = function () {
    const S = U.S, od = S.orders || [];
    if (!od.length) return null;
    return { title: 'Daueraufträge', body: '<p>' + od.length + ' von ' + E.orderSlots(S) + ' belegt. Sie laufen auch weiter, wenn die App zu ist.</p>' + od.map(orderRow).join('') };
  };
  SH.tpls = function () {
    const tp = U.S.tpl || [];
    if (!tp.length) return null;
    return { title: 'Vorlagen', body: '<p>Im Sendeblatt füllt ein Tipp auf die Vorlage die Stückzahlen aus. Ein Tipp auf den Namen benennt sie um.</p>' + tp.map(x =>
      '<div class="row"><span class="ico sm">' + ic('vorlage') + '</span><button class="grow linklike" data-a="tplName" data-id="' + x.id + '" aria-label="Vorlage ' + esc(x.name) + ' umbenennen"><span class="ttl">' + esc(x.name) + '</span><span class="sub">' + U.unitList(x.ships, D.SHIP) + '</span></button>' +
      '<button class="icon-btn" data-a="tplDel" data-id="' + x.id + '" aria-label="Vorlage ' + esc(x.name) + ' löschen">' + ic('close') + '</button></div>').join('') };
  };
  A.ordersOpen = () => { U.ui.sheet = { type: 'orders' }; };
  A.tplsOpen = () => { U.ui.sheet = { type: 'tpls' }; };
  /* Zusatz im Sendeblatt: Vorlagen, Eroberungsart, Dauerauftrag */
  const REPEAT = { transport: 1, bergung: 1, angriff: 1 };
  X.canRepeat = sh => !!REPEAT[sh.m] && sh.to[1] < K.bossPos;
  X.sendTpl = function () {
    const S = U.S;
    return '<div class="chips" style="margin-top:10px">' + (S.tpl || []).map(t => '<button class="chip" data-a="tplUse" data-id="' + t.id + '">' + esc(t.name) + '</button>').join('') +
      '<button class="chip" data-a="tplSave">Auswahl als Vorlage speichern</button></div>';
  };
  const taken = (n, max, what) => n + ' von ' + max + ' ' + what + (n === 1 ? ' ist' : ' sind') + ' belegt.';
  X.sendExtra = function (sh, t) {
    const S = U.S; let h = '';
    if (sh.m === 'eroberung' && t.kind === 'npc') {
      const tr = E.tributeOf(t.npc.k, t.lvl);
      h += '<h3>Nach dem Sieg</h3><div class="chips">' + [['tribut', 'Als Tributwelt halten'], ['kolonie', 'Als Kolonie übernehmen']].map(c => '<button class="chip" data-a="sendMode" data-v="' + c[0] + '" aria-pressed="' + ((sh.mode || 'tribut') === c[0]) + '">' + c[1] + '</button>').join('') + '</div>' +
        '<p class="note" style="margin-top:8px">' + (sh.mode === 'kolonie' ? 'Die Welt wird dein Planet, die Minen laufen schon, und die Flotte bleibt als Besatzung dort. ' + taken(S.planets.length, E.maxPlanets(S), 'Planeten')
          : 'Die Welt zahlt je Stunde ' + E.lootText(res3(tr)) + ' an deine Heimatwelt. ' + taken(E.vassals(S).length, E.maxVassals(S), 'Tributwelten')) + ' Du musst den Kampf gewinnen, das Siedlerschiff wird dabei verbraucht.</p>';
    }
    if (X.canRepeat(sh)) {
      h += '<h3>Wiederholen</h3><div class="chips">' + [['0', 'Einmal fliegen'], ['1', 'Als Dauerauftrag']].map(c => '<button class="chip" data-a="sendRep" data-v="' + c[0] + '" aria-pressed="' + (!!sh.rep === (c[0] === '1')) + '">' + c[1] + '</button>').join('') + '</div>';
      if (sh.rep) h += '<div class="chips" style="margin-top:8px">' + D.ORDER.pauses.map(x => '<button class="chip" data-a="sendPause" data-v="' + x[0] + '" aria-pressed="' + ((sh.pause || 0) === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
        '<p class="note" style="margin-top:8px">Nach jeder Rückkehr startet die Flotte von selbst wieder, auch wenn die App zu ist' +
        (sh.m === 'transport' ? ', mit derselben Fracht. Liegt weniger als die Hälfte davon im Lager, wartet sie.'
          : sh.m === 'bergung' ? ', sobald am Ziel Trümmer treiben. Bringen drei Flüge hintereinander weniger ein, als sie an Helium-3 kosten, endet der Auftrag.'
          : '. Der Auftrag endet, wenn die Flotte fällt, wenn er Schiffe im Wert der halben Flotte gekostet hat oder wenn drei Flüge hintereinander weniger Beute bringen, als sie an Helium-3 kosten.') + ' ' +
        taken((S.orders || []).length, E.orderSlots(S), 'Daueraufträgen') + '</p>';
    }
    return h;
  };
  A.sendMode = d => { U.ui.sheet.mode = d.v; };
  A.sendRep = d => { U.ui.sheet.rep = d.v === '1'; };
  A.sendPause = d => { U.ui.sheet.pause = +d.v; };
  A.orderStop = d => { if (say(E.orderCancel(U.S, +d.id))) { U.toast('Dauerauftrag beendet. Eine Flotte, die noch unterwegs ist, kehrt heim.'); U.save(); } };
  const picked = () => { const p = U.cur(), o = {}; for (const id of D.SHIP_ORDER) { const n = Math.min(p.ships[id] || 0, Math.max(0, Math.floor(Number(U.ui.qty['f:' + id]) || 0))); if (n > 0) o[id] = n; } return o; };
  A.tplSave = () => { const r = E.tplSave(U.S, '', picked()); if (say(r)) { U.toast('Gespeichert als „' + r.tpl.name + '“. Umbenennen geht unter Flotte, Vorlagen.'); U.save(); } };
  A.tplUse = d => {
    const t = (U.S.tpl || []).find(x => x.id === +d.id), p = U.cur(), sh = U.ui.sheet;
    if (!t) return;
    let short = false;
    for (const id of D.SHIP_ORDER) {
      let want = sh && sh.m === 'spionage' && id !== 'sonde' ? 0 : t.ships[id] || 0;
      if (id === 'siedler' && sh && (sh.m === 'eroberung' || sh.m === 'kolonie')) want = Math.max(want, 1);        // ohne Siedlerschiff gäbe es nichts zu erobern oder zu gründen
      const n = Math.min(want, p.ships[id] || 0);
      if (n < want) short = true;
      U.ui.qty['f:' + id] = n ? String(n) : '';
    }
    if (short) U.toast('Auf ' + p.name + ' stehen nicht alle Schiffe der Vorlage');
  };
  A.tplDel = d => { E.tplDelete(U.S, +d.id); U.save(); };
  A.tplName = d => { const t = (U.S.tpl || []).find(x => x.id === +d.id); if (t) U.ui.sheet = { type: 'text', title: 'Vorlage umbenennen', label: 'Name der Vorlage', value: t.name, what: 'tpl', id: t.id }; };
  const textOk0 = A.textOk;
  A.textOk = () => { const sh = U.ui.sheet; if (sh && sh.what === 'tpl') { E.tplRename(U.S, sh.id, sh.value); U.ui.sheet = { type: 'tpls' }; U.save(); return; } textOk0(); };

  /* ================= Eroberung: Tributwelten ================= */
  X.vassal = function (t) {                              // Zielblatt einer Tributwelt
    const n = t.npc, tr = n.tr || [0, 0, 0];
    return { body: '<p>Tributwelt. Sie zahlt je Stunde ' + E.lootText(res3(tr)) + ' an deine Heimatwelt. Angreifen kannst du sie nicht, solange sie zahlt.</p>',
      foot: '<button class="btn ghost wide" data-a="vassalAsk" data-k="' + t.sys + ':' + t.pos + '">Freigeben</button>' };
  };
  A.vassalAsk = d => { const n = U.S.npc[d.k]; if (n) U.ui.sheet = { type: 'confirm', title: 'Tributwelt freigeben?', text: esc(n.n) + ' zahlt dann nichts mehr und ist wieder ein gewöhnliches Ziel.', yes: 'vassalFree', label: 'Freigeben', key: d.k }; };
  A.vassalFree = () => { const sh = U.ui.sheet; if (say(E.vassalFree(U.S, sh.key))) U.save(); U.ui.sheet = null; };
  const imp0 = MORE.imperium;
  MORE.imperium = function () {
    const S = U.S, v = E.vassals(S), t = E.tribute(S);
    let h = imp0();
    h += '<div class="grp">Tributwelten</div><div class="sec" style="padding-top:8px;padding-bottom:8px"><p class="note">' + v.length + ' von ' + E.maxVassals(S) + ' möglichen. ' + (v.length ? 'Zusammen zahlen sie je Stunde ' + E.lootText(t) + ' an ' + esc(S.planets[0].name) + '.' : 'Schick eine Flotte mit Siedlerschiff und dem Auftrag „Erobern“ zu einem Piratennest oder einer Welt der Imperien.') + '</p></div>';
    for (const x of v) h += '<button class="row tap cmp" data-a="jumpTarget" data-s="' + x.co[0] + '" data-p="' + x.co[1] + '"><span class="pd t-' + D.POS[x.co[1]].type + ' o-vas"></span><span class="grow"><span class="ttl">' + esc(x.npc.n) + ' <span class="lv">' + x.co[0] + ':' + x.co[1] + '</span></span>' +
      '<span class="sub" style="display:block">' + E.lootText(res3(x.npc.tr || [0, 0, 0])) + ' je Stunde</span></span>' + ic('chev', 'go') + '</button>';
    return h;
  };

  /* ================= Nachrichten: Zusätze zu Kampf- und Ereignismeldungen ================= */
  X.msgBody = function (d) {
    let h = '';
    if (d.conq) h += '<p class="okay" style="margin-top:6px">' + (d.conq === 'tribut' ? 'Die Welt ist jetzt tributpflichtig.' : 'Die Welt ist jetzt deine Kolonie.') + '</p>';
    if (d.breach) h += '<p class="err" style="margin-top:6px">Du hast die Waffenruhe mit ' + D.FACTION[d.breach].name + ' gebrochen.</p>';
    if (d.vet) h += '<p class="okay" style="margin-top:6px">Kampferfahrung: ' + d.vet.map(u => D.SHIP[u[0]].name + ' sind jetzt ' + D.VET.names[u[1]] + ' (Rang ' + u[1] + ')').join(', ') + '.</p>';
    if (d.mod) h += '<h3>Modul gefunden</h3><div class="row modr" style="padding:8px 0;min-height:0"><span class="ico sm">' + ic('modul') + '</span><div class="grow"><div class="ttl">' + esc(d.mod.name) + ' <span class="lv">Güte ' + ROMAN[d.mod.tier] + '</span></div><div class="sub">' + E.modEffect(d.mod) + '</div></div></div>';
    return h;
  };
  X.msgFoot = function (d) {
    const S = U.S; let h = '';
    if (d.mod && S.mods.some(m => m.id === d.mod.id)) h += '<button class="btn ghost wide" data-a="modsOpen" data-slot="' + d.mod.slot + '">Zu den Modulen</button>';
    if (d.kind === 'story' && S.story) h += '<button class="btn wide" data-a="storyOpen">Entscheiden</button>';
    if (d.kind === 'inv' && S.inv && S.inv.nodes.length) h += '<button class="btn wide" data-a="jump" data-v="galaxie" data-g="karte">Auf der Karte zeigen</button>';
    return h;
  };

  /* ================= Spielhilfe ================= */
  const help0 = MORE.hilfe;
  MORE.hilfe = function () {
    const sec = U.helpSec;
    return help0() +
      sec('Diplomatie', 'Unter Mehr, Diplomatie siehst du dein Ansehen bei den drei Imperien. Aufträge und Geschenke heben es, Angriffe senken es. Ab „Wohlgesonnen“ kannst du für Relikte einen Handelsvertrag schließen: Die Zinnober-Liga senkt die Börsengebühr, Haus Varkane stärkt deine Schiffe, das Kollektiv Oom beschleunigt die Forschung. Als Verbündete wirkt jeder Vertrag doppelt. Feindselige Imperien schicken Strafexpeditionen, eine Waffenruhe hält sie zwölf Stunden fern.') +
      sec('Erobern', 'Mit einem Siedlerschiff in der Flotte kannst du Piratennester und Welten der Imperien erobern, Hauptwelten ausgenommen. Nach dem Sieg wird die Welt entweder zur Tributwelt, die stündlich an deine Heimatwelt zahlt, oder zur Kolonie mit fertigen Minen. Wie viele Tributwelten du halten kannst, hängt am Leitrechner.') +
      sec('Megaprojekte', 'Unter Mehr, Megaprojekte stehen vier Großbauten mit je fünf Etappen: Das Sprungtor verkürzt Flüge zwischen deinen Welten, der Dyson-Schwarm hebt die Förderung, der Werftring beschleunigt den Schiffbau, das Tiefraumohr verbessert Expeditionen und warnt früher vor Angriffen.') +
      sec('Daueraufträge und Vorlagen', 'Transporte, Bergungen und Angriffe kannst du im Sendeblatt als Dauerauftrag starten: Die Flotte fliegt nach jeder Rückkehr von selbst wieder los, auch wenn die App zu ist. Ein Auftrag endet von selbst, wenn die Flotte fällt, wenn er zu viele Schiffe kostet oder wenn drei Flüge hintereinander weniger einbringen, als sie an Helium-3 kosten. Unter Flotte, Daueraufträge beendest du ihn selbst. Vorlagen merken sich eine Zusammenstellung, ein Tipp füllt die Stückzahlen aus; umbenennen und löschen kannst du sie unter Flotte, Vorlagen.') +
      sec('Module und Veteranen', 'Bossflotten, fremde Wächter im Tiefraum und die Stillen hinterlassen Module für das Flaggschiff. Es hat drei Steckplätze: Waffe, Schild und Antrieb. Kampfschiffe sammeln je Typ Erfahrung aus dem Wert der Gegner, die sie zerstören, und steigen bis Rang 5 auf. Jeder Rang bringt 3 % Angriff und 2 % Hülle.') +
      sec('Entscheidungen', 'Alle paar Stunden will jemand im Werk etwas von dir wissen. Auf der Basis-Seite erscheint dann eine Karte mit zwei Antworten. Die Folgen stehen dabei, manche sind Glückssache. Unbeantwortet erledigt sich die Sache nach zwölf Stunden von selbst.') +
      sec('Invasion', 'Wenn die Schwarze Werft gefallen ist, fallen die Stillen in fünf Wellen aus dem Tiefraum ein. Ihre Schwärme stehen in Violett auf der Karte, schicken Verbände gegen deine Welten und behalten Schäden wie Bossflotten. Nach der letzten Welle fördern alle Minen dauerhaft 10 % mehr.') +
      sec('Erfolge und Musik', 'Unter Mehr, Erfolge holst du Relikte für erreichte Ziele ab. Die Musik entsteht im Gerät. Naht ein Angreifer, kommt ein Puls dazu, der mit der Nähe schneller wird; läuft ein Kampfbericht, treibt eine schnelle Figur. In den Einstellungen schaltest du sie getrennt von den Tönen ab. Am iPhone bleibt beides stumm, solange der Stummschalter an ist.');
  };
})();
