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

Seit Version 1.5.1 (Ergebnis einer Durchsicht des Codes):

- Ruhigere Oberfläche: Mit einer Flotte unterwegs bauten sich Basis, Flotte und Galaxie im Sekundentakt neu auf, ebenso Handel und Rangliste. Dabei können am iPhone Tipps verloren gehen und Wischer abreißen. Laufende Werte (Flottenmarker, Lagerstände) werden jetzt an Ort und Stelle nachgetragen.
- Rettungsschirm für den Spielstand: Beim Laden räumt das Spiel weg, womit es nichts anfangen kann (etwa nach einem Update, das etwas umbenennt), und hebt das Original auf. Lässt sich der Spielstand gar nicht laden, springt die stündliche oder die etwa einen Tag alte Sicherung ein. Vorher blieb die App in solchen Fällen beim Start stehen.
- Sicherung einspielen prüft den Stand, bevor er das laufende Spiel ersetzt.
- Fehlerprotokoll unter Mehr, Einstellungen: Geht im Spiel etwas schief, steht es dort zum Kopieren. Die Zeile erscheint nur, wenn es etwas zu zeigen gibt.

Seit Version 1.6:

- Rohstoffbörse mit Kontingent: Sie nimmt höchstens den Wert von sechs Stunden Förderung ab, das Kontingent füllt sich binnen eines Tages wieder. Vorher ließ sich mit den schwankenden Kursen der ganze Bestand beliebig oft hin und her tauschen und dabei vermehren.
- Empfehlung beim Ausbau: Über der Gebäudeliste steht die Stufe, die ihre Kosten am schnellsten wieder einspielt, gerechnet mit der ganzen Förderung des Planeten samt Strom. Wird ein Lager knapp, steht es dabei. Dieselbe Rechnung steht im Blatt jeder Mine und jedes Kraftwerks.
- Imperium als Leitstand: je Planet eine Karte mit Lager, Bauschleife und Empfehlung. Ausbauen und die ganze Gebäudeliste gehen von dort, ohne den Planeten zu wechseln. „Hierher holen“ schickt die Frachter und Kuriere aller anderen Planeten voll beladen los.
- Hilfe bei Alarm: Die rote Leiste und die Warnung auf der Basis öffnen ein Lagebild mit Prognose (ab Sensortechnik 2). Schiffe können mit so viel Fracht wie möglich in den Tiefraum ausweichen und kehren kurz nach dem Angriff von selbst zurück.

Seit Version 1.7:

- Laufbahn: Alles, was sich abholen lässt, bringt Verdienste (Hauptaufträge, Kontrakte, Tagesaufträge, Wegweiser, Aufträge der Imperien, Erfolge). 30 Dienstgrade vom Schürfer bis zum Sternenmarschall, jeder mit Relikten, einige mit bleibendem Vorteil (vierter Kontrakt, Flottenslots, Förderung, Expedition). Spielstände aus älteren Versionen steigen mit ihren erfüllten Aufträgen und Erfolgen ein.
- Kontrakte: immer drei offene Ziele ohne Frist, zugeschnitten auf den Stand des Spiels (ab Dienstgrad 5 vier). Für jeden abgeholten rückt ein neuer nach. Die Belohnung wächst mit der Förderung, ist aber höchstens halb so groß wie die Kosten des Ziels. Tauschen: einmal am Tag frei, danach ein Relikt.
- Wegweiser: einmalige Aufgaben, die zu leicht übersehenen Funktionen führen (Flaggschiff, Module, Offiziere, Vorlagen, Daueraufträge, Diplomatie, Megaprojekte, Sicherung). Sie erscheinen, sobald das Werk so weit ist.
- Flaggschiff auf der Basis: eigene Zeile mit dem, was noch fehlt, später mit Stufe und Liegeplatz.
- Galaxiekarte mit Zeichen für Lohnendes: Trümmerfelder, bekannte Beute, die größten freien Welten mit Bonus, dazu ein roter Ring um eine eigene Welt unter Angriff. Die Schwelle wächst mit der eigenen Förderung; jede Sorte lässt sich unter der Karte ein- und ausblenden.
- Nachrichten: nach links wischen löscht, „Rückgängig“ holt zurück.
- Vier neue Erfolge für erfüllte Kontrakte und erreichte Dienstgrade.

Seit Version 1.7.1:

- Schichtbericht: Was während einer Abwesenheit geschieht und weder eine Entscheidung braucht noch einen Verlust meldet (Zufallsereignisse, ein Händler oder eine Bossflotte, die schon wieder fort sind, Erfolgsmeldungen der Daueraufträge), wird zu einer einzigen Nachricht gebündelt (`E.foldAway`, ab drei Meldungen; gleiche Meldungen zusammengezählt, Beute und Verluste summiert). Überfälle, Niederlagen, Entscheidungen und alles, was noch eine Gelegenheit ist, bleiben einzeln. Die Warnung vor einem Angriff verschwindet, sobald der Kampfbericht da ist.
- Nachrichtenliste: Kurzfassung in jeder Zeile; gesehen gilt als gelesen (`seen` neben `read`, vermerkt von `U.markSeen` vor dem Zeichnen); „Leeren“ löscht alles, was der Filter zeigt, mit „Rückgängig“.
- Das Blatt „Während du weg warst“ zeigt gleich, was eingegangen ist. War beim Weggehen ein anderes Blatt offen, bleibt es stehen, und das Blatt zur Abwesenheit kommt beim Schließen.

Seit Version 1.7.2:

- Energie einer Ausbaustufe: In der Gebäudeliste steht klein rechts neben Name und Stufe, wie viel Energie die nächste Stufe einer Mine braucht oder die eines Kraftwerks bringt (`E.energyAfter`, gerechnet über `E.rates` wie der Ratgeber). Rot, wenn der Strom dann nicht reicht; was in der Bauschleife steht, zählt als gebaut. Im Blatt des Gebäudes steht die Zahl bei den Kosten, mit der Bilanz danach. Passt sie in der Liste nicht mehr neben den Namen, zeigt `U.fitEnergy` sie am Ende der Kosten, damit die Zeile nicht höher wird.
- Lange Abwesenheit: Während die Oberfläche nachholt, darf die Nachrichtenliste vorübergehend bis zu 1.000 Einträge halten (`s._hold`, `K.msgHold`), damit Routine nichts verdrängt, bevor der Schichtbericht sie bündelt. Danach wird auf 80 gekürzt (`E.trimMsgs`).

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
| `src/world2.js` | Erweiterungen seit 1.4: Diplomatie, Eroberung, Invasion, Megaprojekte, Daueraufträge, Module, Veteranen, Ereignisse, Erfolge, seit 1.7 Laufbahn, Kontrakte, Wegweiser und die Zeichen der Karte. Hängt sich über `E.hooks` ein. |
| `src/ui-core.js`, `src/ui-views.js`, `src/ui-sheets.js` | Oberfläche: Grundgerüst, Seiten, Blätter und Aktionen. |
| `src/ui-werk.js` | Werksansicht: zeichnet Landschaft und Gebäude je nach Stufe, dazu alles, was sich bewegt. |
| `src/ui-map.js` | Galaxiekarte: Sternenarm als Spirale, Flotten als bewegte Punkte, Bossflotte als roter Stern, Zeichen für Lohnendes. |
| `src/ui-orbit.js` | Systemansicht: Planeten auf Umlaufbahnen um ihre Sonne. |
| `src/ui-sound.js` | Töne, im Browser erzeugt (keine Audiodateien). |
| `src/ui-music.js` | Hintergrundmusik, ebenfalls im Browser erzeugt: Akkorde, Glockentöne, Grundton, bei Alarm und Kampf dichter. |
| `src/ui-more.js` | Oberfläche der Erweiterungen seit 1.4: Seiten für Diplomatie, Megaprojekte und Erfolge, Blätter für Entscheidungen und Module. |
| `src/ui-quest.js` | Oberfläche für Laufbahn, Kontrakte und Wegweiser: die Seite „Aufträge“, die Blätter dazu, der Streifen auf der Basis. Die Regeln stehen am Ende von `world2.js`. |
| `src/ui-kampf.js` | Kampfanimation: berechnet aus einem Kampfbericht den Ablauf und spielt ihn ab. |
| `src/models.js` | Modelle der Schiffe und Abwehranlagen als Vektorzeichnungen (eine Liste von Teilen je Modell). |
| `src/ui-models.js` | Zeigt die Modelle: kleines Bild für Listen, große Ansicht im Blatt, Figuren für Kampf und Werksansicht. |
| `src/style.css`, `src/icons.js` | Gestaltung und Symbole. |
| `pwa/` | Vorlagen für Service Worker und Manifest, App-Icon als SVG. |
| `tools/` | Bauen, Tests, Tempo-Simulation, Zufallsbeschuss des Spielkerns (`fuzz.js`), Prüfungen im Browser (`check.js`, `shot*.js`, `monkey.js`, brauchen Playwright). |

## Ändern und neu bauen

```
npm install            # einmalig, holt die Schrift (Barlow, OFL-Lizenz)
node tools/test.js     # prüft den Spielkern
node tools/fuzz.js     # 20.000 zufällige Spielzüge mit gültigen und unsinnigen Eingaben: keine Ausnahme, keine kaputten Zahlen
node tools/sim.js 48   # ein Bot spielt 48 Stunden und zeigt, wann welche Meilensteine fallen
node tools/build.js    # schreibt index.html, sw.js und Icons neu
node tools/check.js    # im Browser: kein Neuaufbau im Leerlauf, beschädigte Spielstände, Namen mit HTML-Zeichen, Fehlerprotokoll
```

Balancing-Wünsche („Schiffe billiger“, „Minen schneller“) sind fast immer eine Zahl in `src/data.js`. Danach Tests und Simulation laufen lassen, bauen, hochladen.

Spielstände älterer Versionen bleiben gültig: `E.migrate` in `src/engine.js` ergänzt fehlende Felder. Wer neue Felder im Spielstand einführt, trägt dort den Startwert ein. Dieselbe Stelle räumt beim Laden auf (`repair`, in `src/world2.js` `E.hooks.fix`): Kennungen, die es nicht mehr gibt, fliegen aus Schleifen und Flotten, statt das Spiel anzuhalten. Wer etwas umbenennt oder entfernt, muss deshalb nichts weiter tun, sollte den Fall aber in `tools/test.js` nachstellen.

Laufende Werte gehören nicht in den Text einer Ansicht. Jede Ansicht liefert ihren Inhalt als Text, und die Seite wird nur neu aufgebaut, wenn sich dieser Text ändert. Was sich jede Sekunde ändert (Restzeiten, Flottenmarker, Lagerstände, das Kontingent der Börse, Frachtmengen beim Ausweichen und Einsammeln), bekommt ein `data-`Attribut und wird von `U.patchLive` in `src/ui-core.js` nachgetragen. `tools/check.js` schlägt an, wenn eine Ansicht im Leerlauf trotzdem neu aufgebaut wird.

## Schrift

In der App steckt die Schrift Barlow (Jeremy Tribby), lizenziert unter der SIL Open Font License 1.1. Der Lizenztext liegt in `pwa/OFL-Barlow.txt`.
