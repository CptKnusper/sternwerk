/* Sternwerk – Töne. Alles entsteht im Gerät aus Schwingungen und Rauschen (Web Audio), es gibt keine Tondateien.
   Der Browser gibt erst nach einer Berührung Ton frei; bis dahin bleibt es still. Abschaltbar in den Einstellungen. */
(function () {
  'use strict';
  const U = window.SWUI;
  let ctx = null, master = null, hiss = null, group = null;
  const wanted = () => !(U.S && U.S.settings && U.S.settings.sound === false);
  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume();          // auch nach einem Anruf oder dem Wechsel in eine andere App
      if (U.musicSync) setTimeout(U.musicSync, 80);       // die Musik hängt am selben Tonkontext
    } catch (e) { ctx = null; }
  }
  U.audioCtx = () => ctx;
  /* Safari am iPhone zählt erst das Loslassen als Berührung, andere Browser schon das Aufsetzen */
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlock, true);

  /* Bausteine: ein Ton mit Hüllkurve (f bis f2), ein gefiltertes Rauschen */
  function tone(t, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    osc.connect(g); g.connect(o.out || master); osc.start(t); osc.stop(t + o.d + 0.03);
  }
  function rush(t, o) {
    if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const n = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = hiss; flt.type = o.type || 'lowpass'; flt.Q.value = o.q || 0.7; flt.frequency.setValueAtTime(o.f, t);
    if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    n.connect(flt); flt.connect(g); g.connect(o.out || master); n.start(t); n.stop(t + o.d + 0.03);
  }
  const chord = (t, out, notes, step, d, v, type) => notes.forEach((f, i) => tone(t + i * step, { f: f, d: d, v: v, type: type || 'triangle', out: out }));
  const S = {
    tap: (t, out) => tone(t, { f: 620, f2: 880, d: 0.07, type: 'triangle', v: 0.35, out: out }),                 // Auftrag angenommen
    done: (t, out) => chord(t, out, [523, 784], 0.13, 0.26, 0.45),                                              // Bau fertig
    tech: (t, out) => chord(t, out, [659, 784, 1047], 0.1, 0.24, 0.4, 'sine'),                                  // Forschung fertig
    coin: (t, out) => chord(t, out, [1319, 1760], 0.07, 0.18, 0.3, 'sine'),                                     // Belohnung
    rank: (t, out) => { chord(t, out, [392, 523, 659, 784], 0.09, 0.3, 0.36); tone(t + 0.4, { f: 1047, d: 0.6, type: 'triangle', v: 0.34, out: out }); },   // Beförderung: Aufgang mit gehaltenem Schlusston
    launch: (t, out) => { rush(t, { d: 0.7, f: 260, f2: 2400, q: 1.2, type: 'bandpass', v: 0.5, a: 0.15, out: out }); tone(t, { f: 70, f2: 140, d: 0.6, type: 'sawtooth', v: 0.12, a: 0.1, out: out }); },
    alarm: (t, out) => { for (let i = 0; i < 2; i++) { tone(t + i * 0.36, { f: 587, d: 0.16, type: 'square', v: 0.16, out: out }); tone(t + i * 0.36 + 0.17, { f: 440, d: 0.16, type: 'square', v: 0.16, out: out }); } },
    sonar: (t, out) => { tone(t, { f: 932, d: 0.55, v: 0.3, out: out }); tone(t + 0.3, { f: 932, d: 0.6, v: 0.1, out: out }); },                                  // Bossflotte gesichtet: Echolot mit Nachhall
    report: (t, out) => { rush(t, { d: 0.3, f: 500, f2: 90, v: 0.4, out: out }); tone(t + 0.05, { f: 392, d: 0.2, type: 'triangle', v: 0.25, out: out }); },   // Kampfbericht eingetroffen
    laser: (t, out) => tone(t, { f: 1500, f2: 260, d: 0.13, type: 'sawtooth', v: 0.13, out: out }),
    beam: (t, out) => tone(t, { f: 420, f2: 170, d: 0.3, type: 'sawtooth', v: 0.15, out: out }),
    boom: (t, out) => { rush(t, { d: 0.45, f: 900, f2: 70, v: 0.55, out: out }); tone(t, { f: 110, f2: 40, d: 0.35, v: 0.3, out: out }); },
    win: (t, out) => chord(t, out, [523, 659, 784, 1047], 0.11, 0.32, 0.4),
    lose: (t, out) => chord(t, out, [392, 330, 262], 0.16, 0.38, 0.35),
    even: (t, out) => chord(t, out, [440, 440], 0.18, 0.25, 0.3)
  };
  const ready = () => ctx && ctx.state === 'running' && wanted() && !document.hidden;
  U.sfx = function (name) { if (ready() && S[name]) { try { S[name](ctx.currentTime + 0.01); } catch (e) { /* Ton ist Beiwerk */ } } };

  /* Kampf: Schüsse, Treffer und Schlussakkord werden beim Start für den ganzen Ablauf eingeplant.
     Überspringen oder Schließen schaltet die Gruppe stumm. */
  U.sfxBattle = function (s) {
    U.sfxStop();
    if (!ready()) return;
    try {
      group = ctx.createGain(); group.connect(master);
      const t0 = ctx.currentTime + 0.02;
      let last = -1, n = 0;
      for (const sh of s.shots.slice().sort((a, b) => a.t - b.t)) { if (sh.t - last < 0.1 || n >= 70) continue; last = sh.t; n++; (sh.big ? S.beam : S.laser)(t0 + sh.t, group); }
      last = -1;
      for (const f of s.fig.filter(f => isFinite(f.die)).sort((a, b) => a.die - b.die)) { if (f.die - last < 0.12) continue; last = f.die; S.boom(t0 + f.die, group); }
      (s.word === 'Unentschieden' ? S.even : s.good ? S.win : S.lose)(t0 + s.end, group);
    } catch (e) { group = null; }
  };
  U.sfxStop = function () { if (group) { try { group.gain.setValueAtTime(0, ctx.currentTime); group.disconnect(); } catch (e) { /* schon weg */ } group = null; } };
})();
