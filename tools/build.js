/* Baut aus den Quelldateien in src/ die fertige App:
     ./index.html, ./sw.js, ./manifest.webmanifest, ./icons/  – Homescreen-App, so wie GitHub Pages sie ausliefert
     dist/preview/index.html                                  – dieselbe Seite ohne Homescreen-Zusätze (zum schnellen Ansehen)
   Aufruf: npm install (einmalig, holt die Schrift), dann node tools/build.js
   Nichts wird verkleinert, der Code bleibt lesbar. Geändert wird nur in src/ und pwa/, nie in der fertigen index.html. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const out = (first, ...p) => first === 'pwa' ? path.join(root, ...p) : path.join(root, 'dist', first, ...p);

const fontDir = path.join(root, 'node_modules', '@fontsource');
const font = (pkg, file, family, weight) => "@font-face{font-family:'" + family + "';font-style:normal;font-weight:" + weight + ";font-display:swap;src:url(data:font/woff2;base64," +
  fs.readFileSync(path.join(fontDir, pkg, 'files', file)).toString('base64') + ") format('woff2')}";
const fonts = [
  font('barlow-semi-condensed', 'barlow-semi-condensed-latin-400-normal.woff2', 'Barlow Semi Condensed', 400),
  font('barlow-semi-condensed', 'barlow-semi-condensed-latin-500-normal.woff2', 'Barlow Semi Condensed', 500),
  font('barlow-semi-condensed', 'barlow-semi-condensed-latin-600-normal.woff2', 'Barlow Semi Condensed', 600),
  font('barlow-condensed', 'barlow-condensed-latin-600-normal.woff2', 'Barlow Condensed', 600),
  font('barlow-condensed', 'barlow-condensed-latin-700-normal.woff2', 'Barlow Condensed', 700)
].join('\n');

const js = ['data.js', 'engine.js', 'world.js', 'world2.js', 'models.js', 'ui-core.js', 'ui-sound.js', 'ui-models.js', 'ui-map.js', 'ui-orbit.js', 'ui-werk.js', 'ui-kampf.js', 'ui-views.js', 'ui-sheets.js', 'ui-more.js', 'ui-quest.js', 'ui-music.js'].map(f => '/* ===== ' + f + ' ===== */\n' + src(f)).join('\n');
if (js.indexOf('</script') >= 0) throw new Error('Quelltext enthält </script');
/* Symbole aus icons.js als festes SVG-Sprite am Seitenanfang (Safari löst <use> so am zuverlässigsten auf) */
const iconBox = {}; new Function('self', src('icons.js'))(iconBox);
const modelBox = {}; new Function('self', src('models.js'))(modelBox);      // Schiffs- und Abwehrmodelle als <symbol id="m-…">
const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>\n' +
  Object.keys(iconBox.SW_ICONS).map(k => '<symbol id="i-' + k + '" viewBox="0 0 24 24">' + iconBox.SW_ICONS[k] + '</symbol>').join('\n') + '\n' +
  modelBox.SW_MODELS.symbols() + '\n</defs></svg>';
const page = src('index.template.html').replace('<!--SPRITE-->', () => sprite).replace('/*FONTS*/', () => fonts).replace('/*CSS*/', () => src('style.css')).replace('/*JS*/', () => js);

const pwaHead = [
  '<link rel="manifest" href="manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
  '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  /* Bewusst KEIN apple-mobile-web-app-status-bar-style=black-translucent: Seit iOS 26 legt das System damit
     einen Weichzeichner über Statusleiste und Seitenkopf und rechnet die Seitenhöhe um die Statusleiste zu kurz. */
  '<meta name="apple-mobile-web-app-title" content="Sternwerk">'
].join('\n');
const pwaSw = "<script>if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });</script>";

fs.mkdirSync(out('pwa', 'icons'), { recursive: true });
fs.mkdirSync(out('preview'), { recursive: true });
const pwaPage = page.replace('<!--PWA_HEAD-->', pwaHead).replace('<!--PWA_SW-->', pwaSw);
fs.writeFileSync(out('pwa', 'index.html'), pwaPage);
fs.writeFileSync(out('preview', 'index.html'), page.replace('<!--PWA_HEAD-->\n', '').replace('<!--PWA_SW-->\n', ''));
const build = crypto.createHash('sha1').update(pwaPage).digest('hex').slice(0, 10);
fs.writeFileSync(out('pwa', 'sw.js'), fs.readFileSync(path.join(root, 'pwa', 'sw.js'), 'utf8').replace('__BUILD__', build));
fs.copyFileSync(path.join(root, 'pwa', 'manifest.webmanifest'), out('pwa', 'manifest.webmanifest'));
fs.writeFileSync(out('pwa', '.nojekyll'), '');

/* Icons aus pwa/icon.svg (braucht rsvg-convert; fehlt es, bleiben vorhandene Icons stehen) */
const svg = path.join(root, 'pwa', 'icon.svg');
try {
  for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]])
    execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), svg, '-o', out('pwa', 'icons', name)]);
} catch (e) { console.warn('Icons nicht neu erzeugt: ' + e.message); }

const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';
console.log('index.html ' + kb(out('pwa', 'index.html')) + ', dist/preview/index.html ' + kb(out('preview', 'index.html')) + ', Build ' + build);
