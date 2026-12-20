/* Sternwerk – Musik: ein ruhiger Klangteppich, der im Gerät entsteht (Web Audio, keine Tondateien).
   Drei Schichten: lange Akkorde (alle acht Sekunden ein neuer), vereinzelte Glockentöne mit Nachhall, ein tiefer Grundton.
   Bei einem Angriff im Anflug kommt ein Puls dazu, während ein Kampfbericht abläuft eine schnelle Figur mit Schlag.
   Abschaltbar in den Einstellungen, getrennt von den Tönen. Der Tonkontext gehört ui-sound.js.
   Der kleine Lautsprecher eines Telefons gibt unter etwa 250 Hz kaum etwas wieder. Deshalb tragen die Mittellage und
   obertonreiche, gefilterte Stimmen (deren Grundton das Ohr ergänzt); reine Tiefen sind die Zugabe für Kopfhörer. */
(function () {
  'use strict';
  const U = window.SWUI;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  /* Weite Lagen ohne Halbtonreibung in derselben Oktave: Zwei Sinustöne im Halbtonabstand schweben rau, das wäre kein ruhiger Teppich. */
  const CHORDS = [[50, 57, 65, 69, 76], [46, 53, 58, 62, 69], [53, 60, 64, 69, 72], [48, 55, 64, 67, 74]];    // Dm add9, B-Dur maj7, F-Dur maj7, C add9
  const PROGS = [[0, 1, 2, 3], [0, 2, 1, 3], [1, 2, 3, 0]];                                     // drei Folgen derselben vier Akkorde, je Durchgang wird neu gewählt
  const SCALE = [62, 65, 67, 69, 72, 74, 77, 79];                                               // d-Moll-Pentatonik über zwei Oktaven
  const BAR = 8, BEAT = 2, STEP = 0.2273;                                                       // STEP: Achtel bei 132 Schlägen
  let ctx = null, out = null, bus = null, bed = null, drone = null, timer = 0, on = false;
  const BED = { ruhe: 1, alarm: 0.8, kampf: 0.55 };       // der Akkordteppich tritt zurück, wenn Puls oder Kampffigur dazukommen (und die Kampftöne laut werden)
  let bar = 0, tBar = 0, tBeat = 0, tPulse = 0, tArp = 0, arp = 0, prog = PROGS[0], cur = CHORDS[0], nPulse = 0;
  const wanted = () => !!(U.S && U.S.settings && U.S.settings.music !== false);
  const mode = () => (U.kampf && U.kampf.t0 && !U.kampf.done && document.getElementById('kampfCv') ? 'kampf' : U.S && U.hostile().length ? 'alarm' : 'ruhe');
  /* Wie nah ist der nächste Angreifer? Weit weg schlägt der Puls alle zwei Sekunden und leise, in den letzten drei Minuten
     jede Sekunde, in der letzten halben Minute doppelt so schnell. */
  const urgency = () => { const h = U.S ? U.hostile()[0] : null, eta = h ? h.t1 - Date.now() : 1e9; return eta < 30e3 ? 2 : eta < 180e3 ? 1 : 0; };
  const GAP = [2, 1, 0.5], PV = [0.6, 1, 0.85];

  /* Alle Stimmen laufen über einen Bus: sanfter Tiefpass, dazu ein Echo mit Rückkopplung als Raum */
  function build() {
    out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = 0.7;
    const lp = ctx.createBiquadFilter(), dl = ctx.createDelay(1.5), fb = ctx.createGain(), wet = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.3;
    dl.delayTime.value = 0.46; fb.gain.value = 0.36; wet.gain.value = 0.45;
    bus.connect(lp); lp.connect(out); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out);
    bed = ctx.createGain(); bed.gain.value = 1; bed.connect(bus);
  }
  /* Eine Stimme: anschwellen (a), halten (hold), ausklingen (d); lp: eigener Tiefpass für obertonreiche Wellenformen */
  function voice(t, f, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain(), end = t + o.a + (o.hold || 0) + o.d;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, end);
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v, t + o.a);
    if (o.hold) g.gain.setValueAtTime(o.v, t + o.a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; fl.Q.value = 0.7; osc.connect(fl); fl.connect(g); } else osc.connect(g);
    g.connect(o.bed ? bed : bus); osc.start(t); osc.stop(end + 0.05);
  }
  const pad = (t, chord) => {
    for (const m of chord) {
      const k = m < 55 ? 0.72 : m >= 72 ? 0.65 : m >= 67 ? 0.82 : 1;      // Bass und Spitze leiser, die Mittellage trägt; hohe Sinustöne stechen sonst heraus
      voice(t, hz(m), { bed: 1, v: 0.05 * k, a: 2.6, hold: 3.4, d: 4.6 });
      voice(t, hz(m), { bed: 1, type: 'triangle', det: 6, v: (m < 55 ? 0.022 : 0.03) * k, a: 3.2, hold: 2.8, d: 4.6 });
    }
  };
  const bell = t => { const m = SCALE[Math.floor(Math.random() * SCALE.length)]; voice(t, hz(m), { v: 0.11, a: 0.012, d: 1.9 }); voice(t, hz(m + 12), { v: 0.03, a: 0.012, d: 0.9 }); };
  /* Alarm: ein Schlag, abwechselnd A und D: gefilterter Sägezahn (trägt auch am Telefon), darunter ein Sinus für Kopfhörer */
  const pulse = (t, i, k) => {
    const m = i % 2 ? 45 : 50;
    voice(t, hz(m), { type: 'sawtooth', lp: 900, v: 0.28 * k, a: 0.012, hold: 0.1, d: 0.45 });
    voice(t, hz(m - 12), { v: 0.09 * k, a: 0.02, d: 0.5 });
    voice(t, hz(m + 24), { v: 0.04 * k, a: 0.006, d: 0.18 });
  };
  /* Kampf: Achtelfigur über den oberen vier Akkordtönen, jede zweite Gruppe eine Oktave höher, dazu ein Schlag auf jedem Viertel */
  const figure = (t, i, chord) => {
    const m = chord[1 + i % 4], up = Math.floor(i / 4) % 2 && m + 12 <= 81 ? 12 : 0;                 // nicht höher als das zweigestrichene A, sonst wird es spitz
    voice(t, hz(m + up), { type: 'triangle', v: 0.13, a: 0.008, hold: 0.07, d: 0.15 });
    if (i % 2 === 0) { voice(t, 96, { f2: 42, v: 0.09, a: 0.004, d: 0.2 }); voice(t, 147, { f2: 73, type: 'sawtooth', lp: 700, v: 0.18, a: 0.003, hold: 0.02, d: 0.12 }); }
  };
  function startDrone(t) {
    const osc = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    osc.frequency.value = hz(38); g.gain.value = 0.06; lfo.frequency.value = 0.07; depth.gain.value = 0.024;
    lfo.connect(depth); depth.connect(g.gain); osc.connect(g); g.connect(bed); osc.start(t); lfo.start(t);
    drone = { osc: osc, lfo: lfo };
  }
  /* Plant alles ein, was bis "until" beginnt */
  function plan(now, until, m, solo, urg) {             // solo: nur die Schicht der Stimmung (für die Pegelprüfung); urg: Dringlichkeit 0 bis 2
    while (tBar < until) {
      if (bar % 4 === 0) prog = PROGS[Math.floor(Math.random() * PROGS.length)];
      cur = CHORDS[prog[bar % 4]];
      if (!solo) pad(Math.max(tBar, now), cur);
      bar++; tBar += BAR;
    }
    while (tBeat < until) { if (!solo && m !== 'kampf' && Math.random() < (m === 'alarm' ? 0.2 : 0.42)) bell(Math.max(now, tBeat + (Math.random() < 0.3 ? BEAT / 2 : 0))); tBeat += BEAT; }
    if (m === 'alarm') { const u = urg === undefined ? 1 : urg; if (tPulse < now) tPulse = now + 0.05; while (tPulse < until) { pulse(tPulse, nPulse++, PV[u]); tPulse += GAP[u]; } }
    if (m === 'kampf') { if (tArp < now) { tArp = now + 0.05; arp = 0; } while (tArp < until) { figure(tArp, arp++, cur); tArp += STEP; } }
  }
  function tick() {
    if (!on) return;
    try {
      const m = mode(), now = ctx.currentTime;
      bed.gain.setTargetAtTime(BED[m], now, m === 'ruhe' ? 0.8 : 0.2);
      plan(now, now + 0.7, m, false, urgency());
    } catch (e) { /* Musik ist Beiwerk */ }
  }
  function start() {
    const t = ctx.currentTime + 0.1;
    on = true; bar = 0; tBar = t; tBeat = t + 3; tPulse = 0; tArp = 0;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t); out.gain.linearRampToValueAtTime(1, t + 2.5);
    startDrone(t);
    timer = setInterval(tick, 250); tick();
  }
  function stop() {
    const t = ctx.currentTime;
    on = false; clearInterval(timer);
    try { out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.8); } catch (e) { /* Kontext ruht */ }
    if (drone) { try { drone.osc.stop(t + 1); drone.lfo.stop(t + 1); } catch (e) { /* schon aus */ } drone = null; }
  }
  /* Abgleich: läuft, wenn Musik gewünscht ist, der Tonkontext freigegeben wurde und die App sichtbar ist */
  U.musicSync = function () {
    try {
      const c = U.audioCtx && U.audioCtx();
      if (!c) return;
      if (c !== ctx) { ctx = c; out = null; on = false; }
      if (!out) build();
      const should = wanted() && ctx.state === 'running' && !document.hidden;
      if (should && !on) start(); else if (!should && on) stop();
    } catch (e) { on = false; }
  };
  document.addEventListener('visibilitychange', U.musicSync);
  setInterval(U.musicSync, 2000);
  /* Für die Pegelprüfung (tools): plant len Sekunden einer Stimmung in einen Rechenpuffer ein */
  U.musicPlan = function (c, from, len, m, solo, urg) {
    if (c !== ctx) { ctx = c; out = null; drone = null; }
    if (!out) build();
    bed.gain.setValueAtTime(BED[m] || 1, 0);
    out.gain.setValueAtTime(1, from); bar = 0; tBar = from; tBeat = from + 1; tPulse = 0; tArp = 0; nPulse = 0;
    if (!drone && !solo) startDrone(0);
    plan(from, from + len, m, solo, urg);
  };
  /* Für Hörprobe und Pegelprüfung (tools): spielt einen Ablauf [[Sekunde, Stimmung, Dringlichkeit], …] so ein, wie es der Taktgeber im Spiel täte */
  U.musicDemo = function (c, steps, total) {
    if (c !== ctx) { ctx = c; out = null; drone = null; }
    if (!out) build();
    out.gain.setValueAtTime(0.0001, 0); out.gain.linearRampToValueAtTime(1, 2.5);
    bar = 0; tBar = 0.1; tBeat = 3.1; tPulse = 0; tArp = 0; nPulse = 0;
    startDrone(0.1);
    for (let t = 0; t < total - 1; t += 0.25) {
      let st = steps[0];
      for (const s of steps) if (s[0] <= t) st = s;
      bed.gain.setTargetAtTime(BED[st[1]], t, st[1] === 'ruhe' ? 0.8 : 0.2);
      plan(t, t + 0.7, st[1], false, st[2] || 0);
    }
    out.gain.setValueAtTime(1, total - 2.5); out.gain.linearRampToValueAtTime(0.0001, total - 0.2);
  };
})();
