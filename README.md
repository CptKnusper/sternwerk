# Sternwerk

Weltraum-Aufbauspiel fürs iPhone, als Homescreen-App (PWA). Einzelspieler, schnelle Echtzeit, Fortschritt läuft auch bei geschlossener App weiter.

Rohstoffe fördern (Erz, Silikat, Helium-3), Gebäude ausbauen, forschen, Schiffe und Abwehr bauen, Piratennester und KI-Imperien angreifen, Kolonien gründen, Trümmerfelder bergen, Expeditionen in den Tiefraum schicken.

Seit Version 1.1: Werksansicht (der Planet von der Oberfläche, alle Gebäude als Panorama), Galaxiekarte mit sichtbaren Flottenbewegungen, Zeitleisten für jede Flotte (Ankunft und Heimkehr) und Kampfberichte, die die Schlacht Runde für Runde abspielen.

Seit Version 1.2: gezeichnete Modelle für alle zwölf Schiffe und sechs Abwehranlagen, zu sehen in Werft, Flottenliste und Schiffsblatt, im Kampf und über der Werksansicht.

Seit Version 1.3:

- Forschungsbaum mit drei Zweigen (Wirtschaft, Raumfahrt, Kampf) und sechs neuen Technologien.
- Offiziere, die man mit Relikten anheuert und befördert.
- Flaggschiff: ein einziges Führungsschiff, das bis Stufe 10 aufgerüstet wird und seine Flotte stärkt.
- Bossflotten, die durch den Sternenarm ziehen und Relikte bringen.
- Systemansicht mit Umlaufbahnen: Planeten kreisen um ihre Sonne, Antippen öffnet das Ziel.
- Töne für Bau, Forschung, Alarm und Kampf (im Gerät erzeugt, abschaltbar).

Seit Version 1.4:

- Diplomatie: Ansehen bei den drei Imperien, Aufträge, Geschenke, Handelsverträge, Waffenruhe.
- Eroberung: Welten mit einem Siedlerschiff als Tributwelt oder Kolonie übernehmen.
- Invasion aus dem Tiefraum: fünf Wellen der Stillen, nachdem die Schwarze Werft gefallen ist.
- Megaprojekte in fünf Etappen: Sprungtor, Dyson-Schwarm, Werftring, Tiefraumohr.
- Daueraufträge (Flotten wiederholen Transport, Bergung oder Angriff von selbst) und Flottenvorlagen.
- Module in drei Steckplätzen des Flaggschiffs, Kampferfahrung und Ränge je Schiffstyp.
- Ereignisse mit Entscheidung, Erfolge mit Relikten als Belohnung, erzeugte Hintergrundmusik.

Seit Version 1.4.1:

- Kopfzeile zeigt die Förderung je Stunde, darunter eine immer sichtbare Statusleiste für Bau, Labor und Werft mit Restzeit und Fortschritt.
- Belohnungen: Ist das Lager des gewählten Planeten zu voll, fragt das Spiel vor dem Abholen, wohin damit.
- Sendeblatt: jeden Rohstoff einzeln bis zur Grenze von Lager und Laderaum laden.

Seit Version 1.5 (neuer Aufbau, deutlich weniger Scrollen):

- Kopfzeile in zwei Zeilen statt drei: Planet, laufende Arbeiten (Bau, Labor, Werft) und Nachrichten oben, darunter Erz, Silikat, Helium-3, Energie und Relikte mit der Förderung je Stunde. Ein Tipp auf einen Vorrat zeigt Förderung, Lagergröße und „voll in“.
- Meldungen erscheinen unten über der Tableiste und lassen Tipps durch. Sie verdecken weder den Planetenwechsel noch Schaltflächen.
- Galaxie: Umschalter und Pfeile zum Systemwechsel stehen in einer Leiste, die beim Scrollen oben bleibt; Wischen wechselt das System. Besetzte Plätze als Zeilen, freie als Felder, der Tiefraum als Knopf.
- Ausbau: zweizeilige Zeilen mit Stufe, Kosten und Dauer. Schiffe und Abwehr baut man gleich in der Liste: „+“ oder „max“ klappt Stückzahl und Bauknopf auf (zwei Tipps wie zuvor). Modell und Werte stehen im Blatt hinter der Zeile, die Zahl am Bild ist der Bestand.
- Bauplan: An gesperrten Schiffen, Abwehranlagen, Gebäuden und Technologien steht „merken“. Ausbau zeigt dann oben, was für dieses Ziel noch fehlt, bis zum Grund aufgelöst. Unter Forschung und Gebäude stehen die fehlenden Stufen gleich mit dem Knopf zum Beginnen, Punkte an den Reitern und gelbe Ecken im Forschungsbaum zeigen, wo. Ohne Raumwerft bleibt die Schiffsliste sichtbar, damit sich schon ein Ziel merken lässt.
- Basis: schmaler Planetenkopf über der Werksansicht, Entscheidung, Invasion und Händler als Hinweiszeilen, Flotten in Kurzform.
- Flotte: Schiffe auf dem Planeten als Raster, Daueraufträge und Vorlagen je eine Zeile mit Blatt dahinter.
- Mehr: Übersicht als Schalttafel in zwei Spalten, Unterseiten mit fester Titelleiste und Zurück. Diplomatie und Erfolge mit Reitern, Spielhilfe zum Aufklappen.

## Aufs iPhone bringen

1. Dieses Repository auf GitHub veröffentlichen und unter **Settings → Pages** als Quelle den Branch `main`, Ordner `/ (root)` wählen.
2. Die Adresse `https://<benutzername>.github.io/<repo>/` am iPhone in Safari öffnen.
3. Teilen-Symbol → **Zum Home-Bildschirm**. Danach startet Sternwerk im Vollbild mit eigenem Icon und funktioniert auch ohne Netz.

Der Spielstand liegt nur auf dem Gerät (localStorage, Schlüssel `sternwerk:save`). Updates der App lassen ihn unangetastet. Unter **Mehr → Einstellungen → Spielstand sichern** gibt es eine Sicherung als Text, etwa für ein neues Gerät.

## Aufbau

| Ordner / Datei | Inhalt |
| --- | --- |
| `index.html`, `sw.js`, `manifest.webmanifest`, `icons/` | Die fertige App. Wird gebaut, nicht von Hand bearbeiten. |
| `src/data.js` | Alle Spieldaten und Stellschrauben: Kosten, Werte, Tempo, Aufträge, Fraktionen. |
| `src/engine.js` | Spielkern: Formeln, Bauschleifen, Zeitrechnung (auch Offline-Fortschritt), Speichern. |
| `src/world.js` | Galaxie, KI-Gegner, Flotten, Kampf, Expeditionen, Händler, Aufträge. |
| `src/world2.js` | Erweiterungen seit 1.4: Diplomatie, Eroberung, Invasion, Megaprojekte, Daueraufträge, Module, Veteranen, Ereignisse, Erfolge. Hängt sich über `E.hooks` ein. |
| `src/ui-core.js`, `src/ui-views.js`, `src/ui-sheets.js` | Oberfläche: Grundgerüst, Seiten, Blätter und Aktionen. |
| `src/ui-werk.js` | Werksansicht: zeichnet Landschaft und Gebäude je nach Stufe, dazu alles, was sich bewegt. |
| `src/ui-map.js` | Galaxiekarte: Sternenarm als Spirale, Flotten als bewegte Punkte, Bossflotte als roter Stern. |
| `src/ui-orbit.js` | Systemansicht: Planeten auf Umlaufbahnen um ihre Sonne. |
| `src/ui-sound.js` | Töne, im Browser erzeugt (keine Audiodateien). |
| `src/ui-music.js` | Hintergrundmusik, ebenfalls im Browser erzeugt: Akkorde, Glockentöne, Grundton, bei Alarm und Kampf dichter. |
| `src/ui-more.js` | Oberfläche der Erweiterungen seit 1.4: Seiten für Diplomatie, Megaprojekte und Erfolge, Blätter für Entscheidungen und Module. |
| `src/ui-kampf.js` | Kampfanimation: berechnet aus einem Kampfbericht den Ablauf und spielt ihn ab. |
| `src/models.js` | Modelle der Schiffe und Abwehranlagen als Vektorzeichnungen (eine Liste von Teilen je Modell). |
| `src/ui-models.js` | Zeigt die Modelle: kleines Bild für Listen, große Ansicht im Blatt, Figuren für Kampf und Werksansicht. |
| `src/style.css`, `src/icons.js` | Gestaltung und Symbole. |
| `pwa/` | Vorlagen für Service Worker und Manifest, App-Icon als SVG. |
| `tools/` | Bauen, Tests, Tempo-Simulation, Klickprüfungen im iPhone-Format (`shot*.js`, `monkey.js`, brauchen Playwright). |

## Ändern und neu bauen

```
npm install            # einmalig, holt die Schrift (Barlow, OFL-Lizenz)
node tools/test.js     # prüft den Spielkern
node tools/sim.js 48   # ein Bot spielt 48 Stunden und zeigt, wann welche Meilensteine fallen
node tools/build.js    # schreibt index.html, sw.js und Icons neu
```

Balancing-Wünsche („Schiffe billiger“, „Minen schneller“) sind fast immer eine Zahl in `src/data.js`. Danach Tests und Simulation laufen lassen, bauen, hochladen.

Spielstände älterer Versionen bleiben gültig: `E.migrate` in `src/engine.js` ergänzt fehlende Felder. Wer neue Felder im Spielstand einführt, trägt dort den Startwert ein.

## Schrift

In der App steckt die Schrift Barlow (Jeremy Tribby), lizenziert unter der SIL Open Font License 1.1. Der Lizenztext liegt in `pwa/OFL-Barlow.txt`.
