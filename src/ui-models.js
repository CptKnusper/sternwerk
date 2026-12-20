/* Sternwerk – Modelle in der Oberfläche: kleines Bild für Listen, große Ansicht fürs Schiffsblatt,
   und fertig gezeichnete Figuren für die Zeichenfläche (Kampf, Werksansicht). Die Zeichnungen selbst stehen in models.js. */
(function () {
  'use strict';
  const U = window.SWUI, M = window.SW_MODELS;
  /* Wie groß eine Einheit als Figur erscheint (Kampf, Umlaufbahn): keine Meter, nur das Größenverhältnis fürs Auge */
  U.MSIZE = { sonde: 4, kurier: 7, wespe: 6, falke: 8, berger: 10, frachter: 11, siedler: 12, korvette: 11, kreuzer: 15, belagerer: 16, dread: 21, titan: 30, flagg: 24,
    flak: 5, pulslaser: 5, railgun: 7, ionen: 6, plasma: 10, kuppel: 0 };
  const box = (id, min, pad) => {                       // Ausschnitt um das Modell: kleine Schiffe füllen ihr Bild trotzdem
    const m = M[id], w = Math.max(m.x[1] - m.x[0] + pad, min), cx = (m.x[0] + m.x[1]) / 2;
    return { x: cx - w / 2, w: w };
  };
  U.hasModel = id => !!(M[id] && M[id].parts);
  U.mthumb = function (id) {
    const b = box(id, 84, 12);
    return '<svg class="mdl" viewBox="' + b.x.toFixed(1) + ' 0 ' + b.w.toFixed(1) + ' 64" aria-hidden="true"><use href="#m-' + id + '" width="200" height="64"/></svg>';
  };
  /* Große Ansicht: das Modell mit laufenden Triebwerken, darunter bei Schiffen das Längenmaß */
  U.mstage = function (id, name) {
    const m = M[id], b = box(id, 112, 30);
    const dim = m.len ? '<div class="mdim" style="margin-left:' + ((m.x[0] - b.x) / b.w * 100).toFixed(2) + '%;width:' + ((m.x[1] - m.x[0]) / b.w * 100).toFixed(2) + '%"><span>Länge ' + U.num(m.len) + ' m</span></div>' : '';
    const high = 86 + U.MSIZE[id] * 2.2;                 // kleine Einheiten erscheinen kleiner als große
    return '<div class="mstage' + (m.ground ? ' gnd' : '') + '"><div class="mfit" style="max-width:' + Math.round(high * b.w / 64) + 'px"><svg class="mdl" viewBox="' + b.x.toFixed(1) + ' 0 ' + b.w.toFixed(1) +
      ' 64" role="img" aria-label="Seitenansicht: ' + U.esc(name) + '">' + M.inline(id) + '</svg>' + dim + '</div></div>';
  };

  /* Figur für die Zeichenfläche: einmal in ein kleines Bild gezeichnet und dann wiederverwendet.
     col gesetzt: einfarbiger Umriss (Kampf). Ohne col: in den Farben der Zeichnung (Werksansicht). */
  const FILL = { h1: '#23566A', h2: '#1A4050', h3: '#0F2C38', en: '#07171D', gl: 'rgba(155,216,238,.62)', c1: '#9A6444', c2: '#5B93A6', c3: '#8473B8',
    li: '#F0E9D8', ac: 'rgba(240,233,216,.82)', gr: 'rgba(134,214,176,.8)', bl: '#F3765A' };
  let cache = {}, count = 0;
  const paths = {};
  const pathOf = id => paths[id] || (paths[id] = M[id].parts.map(p => [p[0], new Path2D(p[1])]));
  U.msprite = function (id, len, col) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), key = id + '|' + Math.round(len * 2) + '|' + (col || '') + '|' + dpr;
    if (cache[key]) return cache[key];
    if (++count > 400) { cache = {}; count = 0; }
    const m = M[id], k = len / (m.x[1] - m.x[0]), pad = 3, w = Math.ceil(len + pad * 2), h = Math.ceil(64 * k + pad * 2);
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr); g.translate(pad - m.x[0] * k, pad); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
    const parts = pathOf(id);
    if (col) {
      const fat = k < 0.22 ? 1.1 / k : 0;               // sehr kleine Figuren bekommen einen kräftigeren Umriss
      for (const [c, p] of parts) {
        if (M.SOLID[c]) { g.fillStyle = col; g.fill(p); if (fat) { g.strokeStyle = col; g.lineWidth = fat; g.stroke(p); } }
        else if (c === 'gn' || c === 'ar') { g.strokeStyle = col; g.lineWidth = Math.max(1.2 / k, c === 'ar' ? 3 : 1.5); g.stroke(p); }
      }
      g.fillStyle = 'rgba(8,24,30,.3)';                 // etwas Tiefe: dunkle Platten und Düsen
      for (const [c, p] of parts) if (c === 'h3' || c === 'en') g.fill(p);
      if (k > 0.2) { g.fillStyle = 'rgba(8,24,30,.5)'; for (const [c, p] of parts) if (c === 'li') g.fill(p); }
    } else {
      for (const [c, p] of parts) {
        if (c === 'ex') continue;
        if (c === 'ln') { g.strokeStyle = 'rgba(240,233,216,.3)'; g.lineWidth = 0.7; g.stroke(p); }
        else if (c === 'gn' || c === 'ar') { g.strokeStyle = 'rgba(240,233,216,.9)'; g.lineWidth = Math.max(1 / k, c === 'ar' ? 3 : 1.5); g.stroke(p); }
        else if (c === 'sh') { g.strokeStyle = 'rgba(155,216,238,.8)'; g.lineWidth = 1 / k; g.stroke(p); }
        else {
          g.fillStyle = FILL[c] || FILL.h1; g.fill(p);
          if (M.SOLID[c]) { g.strokeStyle = 'rgba(240,233,216,.62)'; g.lineWidth = 1 / k; g.stroke(p); }
        }
      }
    }
    return (cache[key] = { cv: cv, w: w, h: h, ax: pad + ((m.ground ? 100 : (m.x[0] + m.x[1]) / 2) - m.x[0]) * k, ay: pad + (m.ground ? 56 : 32) * k });
  };
  /* Figur an (x, y) zeichnen; flip spiegelt sie (Bug nach links), rot dreht sie um ihren Ankerpunkt */
  U.mdraw = function (g, id, x, y, len, col, flip, rot) {
    const sp = U.msprite(id, len, col);
    g.save(); g.translate(x, y);
    if (rot) g.rotate(rot);
    if (flip) g.scale(-1, 1);
    g.drawImage(sp.cv, -sp.ax, -sp.ay, sp.w, sp.h);
    g.restore();
  };
})();
