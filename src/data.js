/* Sternwerk – Spieldaten.
   Reine Definitionen: Gebäude, Forschung, Schiffe, Verteidigung, Planeten, Fraktionen, Aufträge.
   Alle Kosten als [Erz, Silikat, Helium-3]. Balancing hier ändern, Logik liegt in engine.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SW_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = {};

  D.VERSION = '1.7.2';
  D.SAVE_VERSION = 1;

  D.RES = ['erz', 'sil', 'he3'];
  D.RES_NAME = { erz: 'Erz', sil: 'Silikat', he3: 'Helium-3', en: 'Energie', relikte: 'Relikte' };
  D.RES_SHORT = { erz: 'Erz', sil: 'Silikat', he3: 'He-3', en: 'Energie' };

  /* ---------- Tempo & Formeln (Stellschrauben) ---------- */
  D.K = {
    baseProd: { erz: 1200, sil: 600, he3: 150 },   // Grundförderung je Stunde ohne Minen
    mine: { erzmine: 900, silmine: 600, he3: 400 }, // Förderung je Stunde = Basis × Stufe × 1,1^Stufe
    mineUse: { erzmine: 10, silmine: 10, he3: 20 }, // Energiebedarf = Basis × Stufe × 1,1^Stufe
    solar: 20,                                      // Solarfeld: 20 × Stufe × 1,1^Stufe
    fusion: 45, fusionGrow: 1.08, fusionHe3: 90,    // Fusionsmeiler: 45 × Stufe × 1,08^Stufe; He-3-Verbrauch je Stunde
    storageBase: 10000, storageGrow: 1.8,
    timeA: 0.208, timeB: 0.778,                     // Bauzeit (s) = A × Kosten^B / Beschleuniger
    unitTimeA: 0.06,                                // Schiffe & Abwehr je Stück
    queueMax: 5, researchQueueMax: 3,
    maxPlanets: 9,
    lootShare: 0.5, debrisShare: 0.3, defRebuild: 0.7,
    flightBase: 10, flightK: 90,                    // Flugzeit (s) = 10 + 90 × √(Distanz / Tempo)
    expeditionHold: 5 * 60e3,
    marketFee: 0.12,
    marketHours: 6, marketRefillH: 24, marketMin: 20000,   // Börse: Kontingent im Wert von so vielen Stunden Förderung, füllt sich in so vielen Stunden wieder, mindestens so viel (in Erz gerechnet)
    haulers: ['frachter', 'kurier'], collectMin: 2000,     // Leitstand: Diese Schiffe holen Rohstoffe ein; darunter lohnt der Flug nicht
    markTrmMin: 2000, markTrmH: 1 / 6, markLootMin: 5000, markLootH: 0.5, markWorlds: 8,     // Zeichen auf der Karte: Trümmer ab zehn Minuten eigener Förderung, Beute ab einer halben Stunde, die acht größten freien besonderen Welten
    evadeMargin: 90e3, storeWarnH: 8, storeWarnFill: 0.5,  // Ausweichen: so lange nach dem Angriff zurück; Ratgeber: Lager, das weniger Stunden Förderung fasst und mindestens so voll ist, gilt als knapp
    resValue: { erz: 1, sil: 1.6, he3: 3.2 },
    npcResRegenH: 10, npcUnitRegenH: 10,
    systems: 60, positions: 8, deepPos: 9, bossPos: 10, invPos: 11, homeSys: 6, homePos: 4,   // bossPos, invPos: Scheinplätze für Bossflotte und Schwarm der Invasion
    msgMax: 80, msgHold: 1000,                       // Nachrichten in der Liste; so viele darf sie halten, während eine Abwesenheit nachgeholt wird
    foldMin: 3                                                // ab so vielen Routine-Meldungen während einer Abwesenheit entsteht ein Schichtbericht
  };

  /* ---------- Gebäude ---------- */
  D.BLD = {
    erzmine:  { name: 'Erzmine', cost: [50, 12, 0], f: 1.5, grp: 'foerderung',
      desc: 'Fördert Erz aus der Planetenkruste. Erz steckt in jedem Gebäude und jedem Schiffsrumpf.' },
    silmine:  { name: 'Silikatwerk', cost: [40, 22, 0], f: 1.55, grp: 'foerderung',
      desc: 'Schmilzt Silikat für Elektronik, Optik und Panzerglas.' },
    he3:      { name: 'He-3-Sammler', cost: [180, 60, 0], f: 1.5, grp: 'foerderung',
      desc: 'Filtert Helium-3 aus Gestein und Atmosphäre. Treibstoff für Schiffe und Fusionsmeiler. Kalte Welten liefern mehr.' },
    solar:    { name: 'Solarfeld', cost: [60, 24, 0], f: 1.5, grp: 'energie',
      desc: 'Versorgt die Minen mit Energie. Fehlt Strom, fördern alle Minen entsprechend langsamer. Sonnennahe Welten liefern mehr.' },
    fusion:   { name: 'Fusionsmeiler', cost: [800, 320, 160], f: 1.75, grp: 'energie', req: { bld: { he3: 5 }, tech: { energie: 3 } },
      desc: 'Viel Energie auf wenig Fläche, verbrennt dafür laufend Helium-3.' },
    erzlager: { name: 'Erzlager', cost: [800, 0, 0], f: 2, grp: 'lager',
      desc: 'Ist das Lager voll, steht die Förderung. Größere Lager überbrücken längere Pausen.' },
    sillager: { name: 'Silikatlager', cost: [800, 400, 0], f: 2, grp: 'lager',
      desc: 'Mehr Lagerraum für Silikat.' },
    he3tank:  { name: 'He-3-Tank', cost: [800, 800, 0], f: 2, grp: 'lager',
      desc: 'Mehr Tankvolumen für Helium-3.' },
    robo:     { name: 'Montagehalle', cost: [350, 100, 60], f: 2, grp: 'anlagen',
      desc: 'Bauroboter verkürzen die Bauzeit aller Gebäude auf diesem Planeten.' },
    werft:    { name: 'Raumwerft', cost: [400, 200, 80], f: 2, grp: 'anlagen', req: { bld: { robo: 2 } },
      desc: 'Baut Schiffe und Verteidigungsanlagen. Höhere Stufen schalten neue Typen frei und bauen schneller.' },
    labor:    { name: 'Forschungslabor', cost: [200, 400, 120], f: 2, grp: 'anlagen',
      desc: 'Voraussetzung für Forschung. Höhere Stufen forschen schneller und schalten neue Technologien frei.' },
    nani:     { name: 'Nanitenschmiede', cost: [400000, 200000, 50000], f: 2, grp: 'anlagen', req: { bld: { robo: 10 }, tech: { computer: 8 } },
      desc: 'Naniten bauen von innen heraus: Jede Stufe verkürzt Gebäude-, Schiffs- und Abwehrbau um ein Drittel.' },
    terra:    { name: 'Terraformer', cost: [0, 40000, 80000], f: 2, grp: 'anlagen', req: { bld: { nani: 1 }, tech: { energie: 10 } },
      desc: 'Macht unwirtliches Gelände bebaubar: +6 Felder je Stufe.' }
  };
  D.BLD_ORDER = ['erzmine', 'silmine', 'he3', 'solar', 'fusion', 'erzlager', 'sillager', 'he3tank', 'robo', 'werft', 'labor', 'nani', 'terra'];
  D.BLD_GROUPS = [['foerderung', 'Förderung'], ['energie', 'Energie'], ['lager', 'Lager'], ['anlagen', 'Anlagen']];

  /* ---------- Forschung ---------- */
  D.TECH = {
    energie:  { name: 'Energietechnik', cost: [0, 400, 200], f: 2, req: { bld: { labor: 1 } },
      desc: '+3 % Energie aus allen Kraftwerken je Stufe. Grundlage für viele weitere Technologien.' },
    bergbau:  { name: 'Bergbautechnik', cost: [500, 250, 0], f: 2, req: { bld: { labor: 2 }, tech: { energie: 2 } },
      desc: '+3 % Förderung aller Minen je Stufe, auf allen Planeten.' },
    antrieb:  { name: 'Triebwerkstechnik', cost: [300, 0, 200], f: 2, req: { bld: { labor: 1 }, tech: { energie: 1 } },
      desc: '+10 % Fluggeschwindigkeit aller Schiffe je Stufe. Schaltet neue Schiffstypen frei.' },
    computer: { name: 'Leitrechner', cost: [0, 300, 150], f: 2, req: { bld: { labor: 1 } },
      desc: '+1 Flottenslot je Stufe: So viele Flotten können gleichzeitig unterwegs sein.' },
    panzer:   { name: 'Panzerung', cost: [800, 0, 0], f: 2, req: { bld: { labor: 2 } },
      desc: '+10 % Hülle für Schiffe und Verteidigungsanlagen je Stufe.' },
    waffen:   { name: 'Waffentechnik', cost: [600, 250, 0], f: 2, req: { bld: { labor: 3 } },
      desc: '+10 % Angriffskraft für Schiffe und Verteidigungsanlagen je Stufe.' },
    schild:   { name: 'Schildtechnik', cost: [200, 500, 0], f: 2, req: { bld: { labor: 4 }, tech: { energie: 3 } },
      desc: '+10 % Schildstärke je Stufe. Schilde laden sich in jeder Kampfrunde neu auf.' },
    spio:     { name: 'Sensortechnik', cost: [150, 600, 150], f: 2, req: { bld: { labor: 1 } },
      desc: 'Schaltet Spähsonden frei. Höhere Stufen liefern genauere Berichte über Flotte und Abwehr.' },
    astro:    { name: 'Astrokartografie', cost: [3000, 6000, 3000], f: 1.8, req: { bld: { labor: 3 }, tech: { spio: 2, antrieb: 3 } },
      desc: 'Erlaubt Expeditionen in den Tiefraum und Kolonien: 1 weiterer Planet je 2 Stufen, +1 Expedition je 4 Stufen.' },
    hyper:    { name: 'Hyperraumtechnik', cost: [0, 4000, 2000], f: 2, req: { bld: { labor: 6 }, tech: { energie: 5, schild: 4 } },
      desc: '+8 % Laderaum aller Schiffe je Stufe. Voraussetzung für Großkampfschiffe.' },
    logistik: { name: 'Lagerlogistik', cost: [600, 300, 0], f: 2, req: { bld: { labor: 3 }, tech: { bergbau: 3 } },
      desc: '+8 % Fassungsvermögen aller Lager und Tanks je Stufe, auf allen Planeten.' },
    recycling: { name: 'Trümmerverwertung', cost: [2000, 3000, 500], f: 2, max: 10, req: { bld: { labor: 5 }, tech: { logistik: 2 } },
      desc: 'Aus zerstörten Schiffen bleibt mehr zurück: +2 Prozentpunkte Trümmer je Stufe (Grundwert 30 %).' },
    treibstoff: { name: 'Treibstoffeffizienz', cost: [400, 200, 300], f: 2, max: 15, req: { bld: { labor: 2 }, tech: { antrieb: 2 } },
      desc: '−4 % Helium-3-Verbrauch aller Flüge je Stufe.' },
    radar:    { name: 'Tiefenradar', cost: [300, 900, 200], f: 2, max: 10, req: { bld: { labor: 3 }, tech: { spio: 3, computer: 3 } },
      desc: 'Angreifer werden früher entdeckt: +2 Minuten Vorwarnzeit je Stufe vor jedem Überfall.' },
    reparatur: { name: 'Feldreparatur', cost: [1500, 500, 200], f: 2, max: 8, req: { bld: { labor: 4 }, tech: { panzer: 3 } },
      desc: 'Nach einem überstandenen Kampf kehren 3 % der verlorenen Schiffe je Stufe repariert zurück, und 3 Prozentpunkte mehr zerstörte Abwehranlagen werden wieder aufgebaut.' },
    ziel:     { name: 'Zielerfassung', cost: [1200, 1800, 300], f: 2, req: { bld: { labor: 5 }, tech: { waffen: 4, computer: 4 } },
      desc: 'Erstschlag: In der ersten Kampfrunde feuern deine Schiffe und Anlagen mit +6 % Angriffskraft je Stufe.' }
  };
  D.TECH_ORDER = ['energie', 'bergbau', 'logistik', 'recycling', 'antrieb', 'treibstoff', 'spio', 'astro', 'computer', 'radar', 'waffen', 'ziel', 'panzer', 'reparatur', 'schild', 'hyper'];
  /* Forschungsbaum: drei Äste, darin jede Technologie mit Spalte (Tiefe im Baum) und Zeile.
     Die Verbindungen ergeben sich aus den Voraussetzungen; "skip" lässt eine Linie weg, die sich aus einer anderen schon ergibt. */
  D.TREE = {
    bands: [['Wirtschaft', 0, 0], ['Raumfahrt', 1, 3], ['Kampf', 4, 6]],
    at: { energie: [0, 0], bergbau: [1, 0], logistik: [2, 0], recycling: [3, 0],
      antrieb: [1, 1], treibstoff: [2, 1], spio: [0, 2], astro: [2, 2], computer: [0, 3], radar: [1, 3],
      waffen: [0, 4], ziel: [1, 4], panzer: [0, 5], reparatur: [1, 5], schild: [1, 6], hyper: [2, 6] },
    skip: { hyper: { energie: 1 } },
    far: { schild: { energie: 1 } },                    // lange Verbindung: läuft am linken Rand entlang statt quer durch die anderen
    bend: { 'spio>radar': 7, 'computer>ziel': -7 }      // Knicke leicht versetzt, damit Abzweig und Einmündung nicht zusammenfallen
  };

  /* ---------- Schiffe ----------
     a = Angriff, s = Schild, h = Hülle, cargo = Laderaum, speed = Grundtempo, fuel = He-3 je Flug (Grundwert)
     rf = Salven: so viele Schüsse gibt ein Schiff ab, wenn es diesen Zieltyp anvisiert ("_def" = alle Verteidigungsanlagen) */
  D.SHIP = {
    sonde:     { name: 'Spähsonde', cost: [0, 800, 0], a: 0, s: 0, h: 80, cargo: 0, speed: 80000, fuel: 1,
      req: { bld: { werft: 1 }, tech: { spio: 1 } }, desc: 'Schnell und unbewaffnet. Liefert Berichte über Rohstoffe, Flotte und Abwehr eines Ziels.' },
    kurier:    { name: 'Kurier', cost: [1500, 1500, 0], a: 4, s: 8, h: 300, cargo: 4000, speed: 9000, fuel: 8,
      req: { bld: { werft: 1 }, tech: { antrieb: 1 } }, desc: 'Kleiner, flinker Frachter. Trägt die Beute nach Hause.' },
    wespe:     { name: 'Wespe', cost: [2400, 800, 0], a: 45, s: 12, h: 320, cargo: 40, speed: 12000, fuel: 15,
      req: { bld: { werft: 1 }, tech: { antrieb: 1 } }, desc: 'Leichter Jäger. Billig, schnell, in Schwärmen gefährlich.' },
    falke:     { name: 'Falke', cost: [5000, 3500, 0], a: 140, s: 30, h: 900, cargo: 120, speed: 10500, fuel: 60,
      req: { bld: { werft: 3 }, tech: { antrieb: 2, panzer: 2 } }, desc: 'Schwerer Jäger mit dickem Rumpf. Hält deutlich mehr aus als eine Wespe.' },
    berger:    { name: 'Bergungsschiff', cost: [8000, 5000, 1500], a: 1, s: 15, h: 1300, cargo: 18000, speed: 2200, fuel: 250,
      req: { bld: { werft: 3 }, tech: { antrieb: 3 } }, desc: 'Sammelt Trümmerfelder ein. Nach jeder Schlacht bleibt Erz und Silikat im All zurück.' },
    frachter:  { name: 'Schwerfrachter', cost: [5000, 4000, 500], a: 6, s: 30, h: 1000, cargo: 22000, speed: 6000, fuel: 40,
      req: { bld: { werft: 4 }, tech: { antrieb: 4 } }, desc: 'Großer Laderaum für Transporte und fette Beute. Langsamer als der Kurier.' },
    siedler:   { name: 'Siedlerschiff', cost: [9000, 16000, 8000], a: 20, s: 80, h: 2500, cargo: 6000, speed: 2400, fuel: 800,
      req: { bld: { werft: 4 }, tech: { astro: 1 } }, desc: 'Gründet auf einem freien Platz eine Kolonie und wird dabei verbraucht.' },
    korvette:  { name: 'Korvette', cost: [16000, 6000, 1500], a: 360, s: 60, h: 2300, cargo: 700, speed: 14000, fuel: 220,
      rf: { wespe: 3, flak: 2 }, req: { bld: { werft: 5 }, tech: { antrieb: 4, waffen: 3 } },
      desc: 'Schnelles Geleitschiff mit Schnellfeuerkanonen. Räumt Wespenschwärme und Flakstellungen ab.' },
    kreuzer:   { name: 'Kreuzer', cost: [38000, 14000, 2000], a: 950, s: 220, h: 5400, cargo: 1400, speed: 9500, fuel: 420,
      rf: { falke: 2 }, req: { bld: { werft: 7 }, tech: { antrieb: 6, waffen: 5, panzer: 4 } },
      desc: 'Rückgrat jeder Schlachtflotte: starke Geschütze, solide Schilde.' },
    belagerer: { name: 'Belagerer', cost: [44000, 22000, 12000], a: 900, s: 450, h: 6800, cargo: 500, speed: 4500, fuel: 600,
      rf: { _def: 4 }, req: { bld: { werft: 8 }, tech: { waffen: 7, hyper: 2 } },
      desc: 'Fliegende Geschützbatterie gegen Verteidigungsanlagen. Langsam, aber gründlich.' },
    dread:     { name: 'Dreadnought', cost: [70000, 55000, 12000], a: 2300, s: 600, h: 12500, cargo: 2500, speed: 5500, fuel: 900,
      rf: { kreuzer: 2, korvette: 2 }, req: { bld: { werft: 9 }, tech: { hyper: 4, waffen: 8, schild: 6 } },
      desc: 'Großkampfschiff. Zerlegt Kreuzer und Korvetten mit Doppelsalven.' },
    titan:     { name: 'Titan', cost: [1800000, 1400000, 400000], a: 70000, s: 18000, h: 320000, cargo: 300000, speed: 2200, fuel: 12000,
      rf: { wespe: 40, falke: 25, korvette: 8, kreuzer: 4, flak: 40, pulslaser: 30 },
      req: { bld: { werft: 12, nani: 1 }, tech: { hyper: 8, waffen: 11, schild: 9 } },
      desc: 'Mobile Festung. Ein einzelner Titan fegt ganze Jägerschwärme aus dem Orbit.' },
    /* unique: entsteht nicht in der Werftschleife, sondern über die Flaggschiff-Karte, und kommt bei Gegnern nicht vor.
       Die Werte gelten für Stufe 1 und wachsen je Ausbaustufe (siehe D.FLAG). */
    flagg:     { name: 'Flaggschiff', unique: true, cost: [60000, 45000, 15000], a: 3200, s: 900, h: 20000, cargo: 6000, speed: 7000, fuel: 700,
      rf: { wespe: 10, falke: 6, korvette: 4, kreuzer: 2, flak: 10, pulslaser: 8 }, req: { bld: { werft: 5 }, tech: { antrieb: 4, waffen: 3 } },
      desc: 'Das Führungsschiff deines Werks, und es gibt nur eines. Du rüstest es bis Stufe 10 auf, und alle Schiffe, die mit ihm fliegen, treffen härter.' }
  };
  D.SHIP_ORDER = ['sonde', 'kurier', 'wespe', 'falke', 'berger', 'frachter', 'siedler', 'korvette', 'kreuzer', 'belagerer', 'dread', 'titan', 'flagg'];

  /* ---------- Flaggschiff ----------
     stat: Angriff, Schild und Hülle wachsen je Stufe um diesen Faktor. lead: Angriffsbonus je Stufe für alle Schiffe derselben Flotte.
     grow: jede Ausbaustufe kostet das 1,5-Fache der vorigen. repairMin: Bergung nach Verlust dauert [Grundzeit, je Stufe] Minuten. */
  D.FLAG = { max: 10, stat: 1.25, lead: 0.03, grow: 1.5, repairMin: [15, 4],
    names: ['Morgenröte', 'Eisenherz', 'Sternenpflug', 'Unbeirrt', 'Hochofen', 'Glutwind', 'Nordlicht', 'Werkstolz'] };

  /* ---------- Bossflotten ----------
     Starke Piratenverbände, die einzeln durch den Sternenarm ziehen. budget: Anteil am Wert deines Werks (Gebäude und Forschung).
     Sie bleiben lifeH Stunden, ziehen alle moveMin Minuten ein System weiter, und gapH Stunden nach der letzten kommt die nächste. */
  D.BOSS = { lifeH: 6, moveMin: [12, 20], gapH: [3, 6], firstMin: [30, 60], budget: [0.14, 0.22], minBudget: 40000, loot: 0.3,
    names: ['Die Rostflut', 'Vexas Meute', 'Die Eiserne Armada', 'Der Aschenschwarm', 'Die Schwarze Tide', 'Korsar Dreyls Jagd', 'Die Sturmkrähe', 'Das Namenlose Geschwader'] };

  /* ---------- Verteidigung ---------- */
  D.DEF = {
    flak:      { name: 'Flakbatterie', cost: [1800, 0, 0], a: 70, s: 18, h: 180,
      req: { bld: { werft: 1 } }, desc: 'Einfache Kanonen aus reinem Erz. Günstigste Antwort auf Jäger.' },
    pulslaser: { name: 'Pulslaser', cost: [1400, 500, 0], a: 95, s: 22, h: 190,
      req: { bld: { werft: 2 }, tech: { waffen: 1 } }, desc: 'Präziser als Flak und kaum teurer.' },
    railgun:   { name: 'Railgun', cost: [5500, 1800, 0], a: 240, s: 90, h: 730,
      req: { bld: { werft: 4 }, tech: { waffen: 4 } }, desc: 'Schweres Geschütz gegen mittlere Schiffe.' },
    ionen:     { name: 'Ionenwerfer', cost: [2000, 5500, 0], a: 140, s: 480, h: 750,
      req: { bld: { werft: 4 }, tech: { schild: 2 } }, desc: 'Wenig Feuerkraft, enorme Schilde. Fängt Schüsse ab, die sonst deine Geschütze träfen.' },
    plasma:    { name: 'Plasmabastion', cost: [45000, 45000, 28000], a: 2900, s: 280, h: 9000,
      req: { bld: { werft: 8 }, tech: { waffen: 8, energie: 8 } }, desc: 'Stärkstes Bodengeschütz. Ein Treffer knackt einen Kreuzer.' },
    kuppel:    { name: 'Schildkuppel', cost: [9000, 9000, 0], a: 1, s: 2200, h: 1800, max: 1,
      req: { bld: { werft: 6 }, tech: { schild: 5 } }, desc: 'Überspannt die Kolonie. Schwache Waffen prallen wirkungslos ab. Nur eine pro Planet.' }
  };
  D.DEF_ORDER = ['flak', 'pulslaser', 'railgun', 'ionen', 'plasma', 'kuppel'];

  /* ---------- Planetenplätze 1–8 (innen heiß, außen kalt) ---------- */
  D.POS = [null,
    { type: 'glut',   name: 'Glutwelt',   solar: 1.35, he3: 0.65, fields: [95, 125],  temp: 240 },
    { type: 'glut',   name: 'Glutwelt',   solar: 1.25, he3: 0.75, fields: [105, 140], temp: 170 },
    { type: 'wueste', name: 'Wüstenwelt', solar: 1.10, he3: 0.90, fields: [130, 175], temp: 75 },
    { type: 'fels',   name: 'Felswelt',   solar: 1.00, he3: 1.00, fields: [150, 200], temp: 30 },
    { type: 'garten', name: 'Gartenwelt', solar: 1.00, he3: 1.00, fields: [160, 215], temp: 12 },
    { type: 'tundra', name: 'Tundrawelt', solar: 0.90, he3: 1.15, fields: [140, 185], temp: -35 },
    { type: 'eis',    name: 'Eiswelt',    solar: 0.80, he3: 1.30, fields: [110, 150], temp: -95 },
    { type: 'eis',    name: 'Eiswelt',    solar: 0.70, he3: 1.45, fields: [95, 130],  temp: -160 }
  ];
  D.TRAIT = {
    erz:  { name: 'Erzreich',     text: '+15 % Erz' },
    sil:  { name: 'Silikatreich', text: '+15 % Silikat' },
    he3:  { name: 'Gasreich',     text: '+15 % Helium-3' },
    weit: { name: 'Weitläufig',   text: '+25 Felder' }
  };

  /* ---------- Offiziere: für Relikte anheuern und bis Rang 3 befördern, die Wirkung gilt je Rang ---------- */
  D.OFFICER = {
    foerder: { name: 'Ilka Brandt', role: 'Bergwerksdirektorin', text: '+5 % Förderung aller Minen', icon: 'bergbau' },
    forsch:  { name: 'Dr. Nuru Adeyemi', role: 'Forschungsleiter', text: 'Forschung läuft 10 % schneller', icon: 'labor' },
    werft:   { name: 'Halvard Kroll', role: 'Werftmeister', text: 'Schiffe und Abwehr entstehen 10 % schneller', icon: 'werft' },
    navig:   { name: 'Mirela Santos', role: 'Navigatorin', text: '+8 % Fluggeschwindigkeit aller Flotten', icon: 'antrieb' },
    wache:   { name: 'Jaro Lindqvist', role: 'Wachkommandant', text: 'Überfälle erbeuten 15 % weniger', icon: 'schild' }
  };
  D.OFFICER_ORDER = ['foerder', 'forsch', 'werft', 'navig', 'wache'];
  D.OFFICER_COST = [4, 8, 14];                          // Relikte für Rang 1, 2, 3

  /* ---------- Fraktionen ---------- */
  D.FACTION = {
    zinnober: { name: 'Zinnober-Liga', adj: 'der Zinnober-Liga', from: 14, to: 20, cap: [17, 4], capName: 'Zinnoberhof',
      prefix: 'Kontor', names: ['Aurum', 'Sela', 'Miran', 'Vesta', 'Karm', 'Loris', 'Tavi', 'Onda', 'Peri', 'Dukat'],
      text: 'Händleroligarchen. Reich, gut befestigt, nachtragend.' },
    varkane:  { name: 'Haus Varkane', adj: 'von Haus Varkane', from: 28, to: 36, cap: [32, 5], capName: 'Feste Varkane',
      prefix: 'Bastion', names: ['Arx', 'Dravon', 'Kuron', 'Helm', 'Morvan', 'Stahl', 'Torr', 'Varn', 'Zarek', 'Eisenau'],
      text: 'Militäradel mit starken Flotten.' },
    oom:      { name: 'Kollektiv Oom', adj: 'des Kollektivs Oom', from: 42, to: 50, cap: [46, 4], capName: 'Kernknoten Oom',
      prefix: 'Knoten', names: ['Sieben', 'Elf', 'Dreizehn', 'Null-Vier', 'Neun', 'Einundzwanzig', 'Acht-Acht', 'Dreißig', 'Zwei-Eins', 'Fünf'],
      text: 'Maschinenkult. Schwere Schiffe, dichte Abwehr.' },
    feste:    { name: 'Schwarze Werft', adj: 'der Schwarzen Werft', from: 60, to: 60, cap: [60, 4], capName: 'Schwarze Werft',
      prefix: '', names: [], text: 'Heimathafen des Piratenkönigs am Ende des Sternenarms.' }
  };
  D.PIRATE_A = ['Krähen', 'Schädel', 'Rost', 'Geier', 'Nebel', 'Schatten', 'Knochen', 'Sturm', 'Aschen', 'Wolfs', 'Raben', 'Eisen', 'Gift', 'Dorn', 'Schlacken', 'Ruß'];
  D.PIRATE_B = ['horst', 'nest', 'riff', 'loch', 'hafen', 'grube', 'fels', 'klamm', 'bucht', 'wacht', 'kuhle', 'turm'];

  /* NPC-Flottenmix nach Stufe: [bis Stufe, {Typ: Anteil am Budget}] */
  D.NPC_SHIPS = [
    [3,  { wespe: 1 }],
    [7,  { wespe: 0.6, falke: 0.4 }],
    [12, { falke: 0.45, korvette: 0.35, wespe: 0.2 }],
    [18, { korvette: 0.35, kreuzer: 0.4, falke: 0.25 }],
    [25, { kreuzer: 0.5, dread: 0.35, korvette: 0.15 }],
    [99, { dread: 0.5, kreuzer: 0.25, titan: 0.25 }]
  ];
  D.NPC_DEF = [
    [3,  { flak: 1 }],
    [7,  { flak: 0.5, pulslaser: 0.5 }],
    [12, { pulslaser: 0.4, railgun: 0.4, flak: 0.2 }],
    [18, { railgun: 0.5, ionen: 0.3, pulslaser: 0.2 }],
    [25, { railgun: 0.35, ionen: 0.25, plasma: 0.4 }],
    [99, { plasma: 0.6, ionen: 0.2, railgun: 0.2 }]
  ];
  D.NPC = { budget: 6000, budgetGrow: 1.33, res: [8000, 5500, 2200], resGrow: 1.33 };

  /* ---------- Rangliste: KI-Kommandanten (Punkte wachsen mit der Zeit) ---------- */
  D.RIVALS = [   // [Name, Startpunkte, Zuwachs, Exponent, Fraktion deren Hauptwelt ihn schwächt]
    ['Piratenkönig Skarn', 25000, 75, 1.6, 'feste'], ['Einheit Oom-7', 15000, 50, 1.58, 'oom'], ['Vogt Arden Varkane', 9000, 32, 1.56, 'varkane'],
    ['Kommodore Vey', 4000, 20, 1.52, null], ['Syndika Mirelle', 2500, 16, 1.5, 'zinnober'], ['Admiral Kessrin', 1200, 11, 1.5, null],
    ['Der Graue Makler', 600, 8, 1.48, null], ['Prospektorin Hale', 300, 6, 1.46, null], ['Die Zwillinge Marr', 150, 4.5, 1.45, null],
    ['Baronin Teske', 80, 3.2, 1.44, null], ['Kapitänin Rost', 40, 2.4, 1.42, null], ['Schürfer Dobrin', 15, 1.5, 1.4, null]
  ];

  /* ---------- Auftragskette ----------
     c = Bedingung: ['bld',id,stufe] | ['tech',id,stufe] | ['ship',id,anzahl] | ['def',id,anzahl] | ['stat',schlüssel,wert] | ['planets',anzahl]
     r = Belohnung */
  D.MISSIONS = [
    { t: 'Strom fürs Werk', d: 'Ohne Strom steht jede Mine still. Tippe unten auf „Ausbau“ und bau ein Solarfeld.', c: ['bld', 'solar', 1], r: { erz: 100, sil: 50 } },
    { t: 'Die erste Förderung', d: 'Bau die Erzmine auf Stufe 2 aus. Erz steckt in fast allem.', c: ['bld', 'erzmine', 2], r: { erz: 150, sil: 60 } },
    { t: 'Silikat', d: 'Bau das Silikatwerk auf Stufe 2 aus.', c: ['bld', 'silmine', 2], r: { erz: 200, sil: 100 } },
    { t: 'Mehr Strom', d: 'Jede Minenstufe braucht mehr Energie. Steht oben rechts ein Minus, laufen alle Minen langsamer. Bring das Solarfeld auf Stufe 3.', c: ['bld', 'solar', 3], r: { erz: 200, sil: 100 } },
    { t: 'Tiefer graben', d: 'Erzmine auf Stufe 4.', c: ['bld', 'erzmine', 4], r: { erz: 300, sil: 150 } },
    { t: 'Treibstoff', d: 'Bau einen He-3-Sammler. Helium-3 brauchst du für Anlagen, Forschung und jeden Flug.', c: ['bld', 'he3', 1], r: { he3: 300 } },
    { t: 'Montagehalle', d: 'Bau eine Montagehalle. Sie verkürzt alle Bauzeiten auf dem Planeten.', c: ['bld', 'robo', 1], r: { erz: 400, sil: 200 } },
    { t: 'Forschungslabor', d: 'Bau ein Forschungslabor.', c: ['bld', 'labor', 1], r: { sil: 400, he3: 200 } },
    { t: 'Erste Technologie', d: 'Erforsche Energietechnik (Ausbau → Forschung).', c: ['tech', 'energie', 1], r: { sil: 500, he3: 300 } },
    { t: 'Die Werft', d: 'Bring die Montagehalle auf Stufe 2 und bau dann eine Raumwerft.', c: ['bld', 'werft', 1], r: { erz: 1000, sil: 500 } },
    { t: 'Erste Abwehr', d: 'Bau eine Flakbatterie (Ausbau → Abwehr). Früher oder später finden dich Piraten.', c: ['def', 'flak', 1], r: { erz: 2000 } },
    { t: 'Triebwerke', d: 'Erforsche Triebwerkstechnik. Damit werden Kurier und Wespe verfügbar. Zur Belohnung überlässt dir die Schürfergilde zwei gebrauchte Wespen.', c: ['tech', 'antrieb', 1], r: { he3: 500, ships: { wespe: 2 } } },
    { t: 'Jagdstaffel', d: 'Bring deine Staffel auf 4 Wespen (Ausbau → Werft).', c: ['ship', 'wespe', 4], r: { erz: 2000, ships: { kurier: 2 } } },
    { t: 'Augen im All', d: 'Erforsche Sensortechnik, bau eine Spähsonde und spähe ein Piratennest aus (Galaxie → Ziel antippen → Ausspähen).', c: ['stat', 'spied', 1], r: { sil: 2500, relikte: 1 } },
    { t: 'Erster Schlag', d: 'Gewinne einen Kampf gegen ein Piratennest. Schick Wespen und Kuriere gemeinsam los: Die Wespen kämpfen, die Kuriere tragen die Beute.', c: ['stat', 'won', 1], r: { erz: 5000, sil: 3000, he3: 1500, relikte: 1 } },
    { t: 'Laderaum', d: 'Bring deine Frachtflotte auf 4 Kuriere. Ohne Laderaum bleibt die halbe Beute liegen.', c: ['ship', 'kurier', 4], r: { erz: 3000, sil: 3000 } },
    { t: 'Vorrat', d: 'Bau das Erzlager auf Stufe 2 aus. Volle Lager stoppen die Förderung, während du weg bist.', c: ['bld', 'erzlager', 2], r: { erz: 4000 } },
    { t: 'Flottenleitung', d: 'Erforsche Leitrechner Stufe 2, um mehrere Flotten gleichzeitig zu schicken.', c: ['tech', 'computer', 2], r: { sil: 3000, he3: 1500 } },
    { t: 'Schrott ist Gold', d: 'Bau ein Bergungsschiff und baue ein Trümmerfeld ab (Galaxie → Trümmerfeld → Bergen).', c: ['stat', 'recycledRuns', 1], r: { erz: 6000, sil: 4000 } },
    { t: 'Ins Unbekannte', d: 'Erforsche Astrokartografie und schick eine Expedition in den Tiefraum eines beliebigen Systems.', c: ['stat', 'expeditions', 1], r: { he3: 4000, relikte: 2 } },
    { t: 'Zweites Standbein', d: 'Gründe eine Kolonie: Schick ein Siedlerschiff auf einen freien Platz.', c: ['planets', 2], r: { erz: 15000, sil: 10000, he3: 5000 } },
    { t: 'Tiefbau', d: 'Erzmine auf Stufe 12.', c: ['bld', 'erzmine', 12], r: { erz: 25000, relikte: 1 } },
    { t: 'Piratenjäger', d: 'Besiege ein Piratennest der Stufe 8 oder höher. Je weiter draußen, desto stärker und reicher.', c: ['stat', 'maxBeaten', 8], r: { erz: 40000, sil: 25000, relikte: 2 } },
    { t: 'Geleitschutz', d: 'Bau 5 Korvetten.', c: ['ship', 'korvette', 5], r: { erz: 50000, sil: 20000 } },
    { t: 'Handelskrieg', d: 'Besiege einen Planeten der Zinnober-Liga (Systeme 14–20). Rechne mit Vergeltung.', c: ['stat', 'won_zinnober', 1], r: { sil: 60000, he3: 30000, relikte: 3 } },
    { t: 'Drei Welten', d: 'Besitze 3 Planeten.', c: ['planets', 3], r: { erz: 80000, sil: 50000 } },
    { t: 'Schlachtlinie', d: 'Bau 10 Kreuzer.', c: ['ship', 'kreuzer', 10], r: { erz: 200000, sil: 80000 } },
    { t: 'Fall der Liga', d: 'Besiege den Zinnoberhof, die Hauptwelt der Zinnober-Liga in System 17.', c: ['stat', 'cap_zinnober', 1], r: { erz: 300000, sil: 200000, relikte: 5 } },
    { t: 'Haus Varkane', d: 'Besiege die Feste Varkane in System 32.', c: ['stat', 'cap_varkane', 1], r: { erz: 1500000, sil: 1000000, relikte: 8 } },
    { t: 'Großkampfschiffe', d: 'Bau 10 Dreadnoughts.', c: ['ship', 'dread', 10], r: { erz: 1000000, sil: 800000 } },
    { t: 'Das Kollektiv', d: 'Besiege den Kernknoten Oom in System 46.', c: ['stat', 'cap_oom', 1], r: { erz: 8000000, sil: 6000000, relikte: 12 } },
    { t: 'Titan', d: 'Bau einen Titan.', c: ['ship', 'titan', 1], r: { he3: 1000000, relikte: 5 } },
    { t: 'Die Schwarze Werft', d: 'Zerschlage die Flotte der Schwarzen Werft in System 60, am Ende des Sternenarms.', c: ['stat', 'cap_feste', 1], r: { relikte: 30 } }
  ];

  /* ---------- Tagesaufträge (täglich 3 aus diesem Pool) ---------- */
  D.DAILY = [
    { k: 'buildLevels', n: [4, 8],  t: 'Baue {n} Gebäudestufen' },
    { k: 'shipsBuilt',  n: [5, 20], t: 'Baue {n} Schiffe oder Verteidigungsanlagen', need: { bld: { werft: 1 } } },
    { k: 'researchDone', n: [1, 2], t: 'Schließe {n} Forschung(en) ab', need: { bld: { labor: 1 } } },
    { k: 'won',         n: [2, 4],  t: 'Gewinne {n} Kämpfe', need: { stat: { won: 1 } } },
    { k: 'expeditions', n: [2, 3],  t: 'Starte {n} Expeditionen', need: { tech: { astro: 1 } } },
    { k: 'spied',       n: [2, 4],  t: 'Spähe {n} Ziele aus', need: { tech: { spio: 1 } } },
    { k: 'recycledRuns', n: [1, 2], t: 'Baue {n} Trümmerfeld(er) ab', need: { stat: { recycledRuns: 1 } } },
    { k: 'trades',      n: [1, 2],  t: 'Tausche {n}-mal an der Rohstoffbörse' }
  ];

  /* ---------- Zufallsereignisse ---------- */
  D.EVENTS = [
    { id: 'solar',    w: 20, mins: 30, key: 'solar', mult: 1.4, global: true, t: 'Sonneneruption', d: 'Alle Solarfelder liefern 30 Minuten lang 40\u00a0% mehr Energie.' },
    { id: 'erzader',  w: 20, mins: 45, key: 'erz',   mult: 1.3, t: 'Erzader entdeckt', d: 'Die Erzminen auf {p} fördern 45 Minuten lang 30\u00a0% mehr.' },
    { id: 'silfund',  w: 15, mins: 45, key: 'sil',   mult: 1.3, t: 'Reine Silikatschicht', d: 'Das Silikatwerk auf {p} fördert 45 Minuten lang 30\u00a0% mehr.' },
    { id: 'gaswolke', w: 15, mins: 45, key: 'he3',   mult: 1.4, t: 'Heliumwolke', d: 'Die He-3-Sammler auf {p} fördern 45 Minuten lang 40\u00a0% mehr.' },
    { id: 'meteor',   w: 15, t: 'Meteoritenschauer', d: 'Über {p} ist ein Trümmerfeld entstanden. Ein Bergungsschiff kann es einsammeln.' },
    { id: 'haendler', w: 15, t: 'Wanderhändler', d: 'Ein Wanderhändler hat angedockt und bleibt 45 Minuten (Mehr → Händler).' }
  ];

  /* ---------- Expeditionsergebnisse (Gewichte) ---------- */
  D.EXPEDITION = [
    ['fund', 32], ['nichts', 16], ['piraten', 13], ['wrack', 10], ['relikte', 9],
    ['fremde', 5], ['abkuerzung', 5], ['verzoegerung', 5], ['haendler', 3], ['anomalie', 2]
  ];
  D.EXP_NICHTS = [
    'Außer einem ausgebrannten Satelliten war nichts zu finden.',
    'Die Sensoren zeigten stundenlang nur Hintergrundrauschen. Die Crew hat Karten gespielt.',
    'Ein vielversprechendes Signal entpuppte sich als Echo der eigenen Triebwerke.',
    'Ein Nebel hat die Sicht genommen. Die Flotte ist umgekehrt.',
    'Die Flotte hat einen roten Zwerg vermessen. Schön, aber wertlos.'
  ];

  /* =====================================================================================================
     Erweiterungen seit Version 1.4. Die Spielregeln dazu stehen in world2.js.
     ===================================================================================================== */

  /* ---------- Diplomatie: Ansehen bei den drei Imperien (−100 bis +100) ---------- */
  D.DIP = {
    order: ['zinnober', 'varkane', 'oom'],
    rival: { zinnober: 'varkane', varkane: 'oom', oom: 'zinnober' },
    stages: [[60, 'Verbündet'], [20, 'Wohlgesonnen'], [-10, 'Neutral'], [-40, 'Angespannt'], [-100, 'Feindselig']],   // ab diesem Ansehen
    attack: -15, capital: -30, conquer: -30, breach: -25,     // Angriff auf eine ihrer Welten, auf die Hauptwelt, Eroberung, Bruch der Waffenruhe
    pirate: 2, boss: 8,                                       // Piratennest oder Bossflotte in ihrem Gebiet zerschlagen
    pactAt: 20, allyAt: 60, pactCost: 3,                      // Handelsvertrag ab „Wohlgesonnen“ (kostet Relikte), doppelte Wirkung ab „Verbündet“
    giftHours: 1, giftRep: 6, giftGapH: 2,                    // Geschenk: eine Stunde Erz- und Silikatförderung, höchstens alle zwei Stunden
    truceH: 12, truceHours: 1.5,                              // Waffenruhe: Dauer und Preis (Stunden Förderung)
    jobRep: 12, jobH: 6, jobGapMin: [60, 120],
    hostileAt: -40, raidH: [5, 8],                            // feindselige Imperien schicken von sich aus Strafexpeditionen
    pact: {
      zinnober: ['Börsengebühr halbiert', 'Börsengebühr geviertelt'],
      varkane: ['+5 % Angriff für alle deine Schiffe', '+10 % Angriff für alle deine Schiffe'],
      oom: ['Forschung läuft 10 % schneller', 'Forschung läuft 20 % schneller']
    }
  };

  /* ---------- Eroberung: Tributwelten zahlen je Stunde diesen Anteil ihres vollen Lagers an die Heimatwelt ---------- */
  D.CONQ = { tribute: 0.03, vassals: 2, perComputer: 3 };

  /* ---------- Invasion aus dem Tiefraum (beginnt, nachdem die Schwarze Werft gefallen ist) ---------- */
  D.INV = { name: 'Die Stillen', waves: 5, startH: [2, 4], pauseH: [3, 6],
    nodes: [2, 3, 3, 4, 1], budget: [0.2, 0.28, 0.36, 0.48, 1.5], loot: 0.25, raidH: [3, 5], raid: 0.1,
    names: ['Schwarm Alpha', 'Schwarm Beta', 'Schwarm Gamma', 'Schwarm Delta'], last: 'Das Schweigen',
    bonus: 1.1 };                                             // nach dem Sieg fördern alle Minen dauerhaft 10 % mehr

  /* ---------- Megaprojekte: je fünf Etappen, jede kostet das Doppelte der vorigen und dauert 30 Minuten länger ---------- */
  D.MEGA = {
    order: ['tor', 'dyson', 'ring', 'ohr'], max: 5, grow: 2, stepMin: 30,
    tor:   { name: 'Sprungtor', icon: 'hyper', cost: [400000, 300000, 150000], req: { tech: { hyper: 3 } }, per: 0.18,
      desc: 'Ein Ring aus Feldspulen, der Schiffe von Welt zu Welt wirft.', eff: 'Flüge zwischen deinen Welten dauern je Etappe 18 % kürzer.', done: 'Fertig gebaut springen Flotten in 10 Sekunden von Welt zu Welt.' },
    dyson: { name: 'Dyson-Schwarm', icon: 'solar', cost: [500000, 600000, 100000], req: { tech: { energie: 8 } }, per: 0.06,
      desc: 'Tausende Spiegel in enger Bahn um die Sonne der Heimatwelt.', eff: 'Alle Minen fördern je Etappe 6 % mehr.' },
    ring:  { name: 'Werftring', icon: 'werft', cost: [600000, 300000, 100000], req: { bld: { werft: 8 } }, per: 0.12,
      desc: 'Docks rund um den Äquator, in denen ganze Geschwader zugleich auf Kiel liegen.', eff: 'Schiffe und Abwehr entstehen je Etappe 12 % schneller.' },
    ohr:   { name: 'Tiefraumohr', icon: 'radar', cost: [250000, 500000, 150000], req: { tech: { spio: 6, astro: 4 } }, per: 0.1,
      desc: 'Ein Feld aus Antennen, das bis hinter den Rand des Sternenarms lauscht.', eff: 'Expeditionen bringen je Etappe 10 % mehr, Angreifer werden je Etappe 2 Minuten früher entdeckt.', done: 'Ab Etappe 3 ist ein zusätzlicher Expeditionsslot frei.' }
  };

  /* ---------- Daueraufträge und Flottenvorlagen ---------- */
  D.ORDER = { pauses: [[0, 'ohne Pause'], [30, '30 Minuten'], [120, '2 Stunden']], retryMin: 10, tries: 12, minForce: 0.5, tpl: 6,
    dry: 3,                                                   // so viele Flüge hintereinander dürfen weniger einbringen, als sie an Helium-3 kosten
    lossShare: 0.5,                                           // ein Angriffsauftrag endet, wenn er Schiffe im Wert dieses Anteils der Flotte gekostet hat
    minCargo: 0.5 };                                          // Transporte warten, bis dieser Anteil der Fracht im Lager liegt

  /* ---------- Module für das Flaggschiff: Wirkung je Güte ---------- */
  D.MOD = {
    slots: ['waffe', 'schild', 'antrieb'], slotName: { waffe: 'Waffe', schild: 'Schild', antrieb: 'Antrieb' }, max: 12, tiers: 4,
    per: { waffe: 0.2, schild: 0.2, antrieb: 0.06 },
    text: { waffe: 'Angriff des Flaggschiffs', schild: 'Schild und Hülle des Flaggschiffs', antrieb: 'Tempo jeder Flotte, in der es mitfliegt' },
    names: { waffe: ['Lanzenbatterie', 'Plasmawerfer', 'Schienengeschütz'], schild: ['Prallfeld', 'Wabenschild', 'Spiegelpanzer'], antrieb: ['Zwillingsbrenner', 'Faltkern', 'Stromsegel'] },
    scrap: [0, 1, 2, 4, 7],                                   // Relikte fürs Zerlegen je Güte
    drop: [[9, [[1, 80], [2, 20]]], [19, [[1, 40], [2, 45], [3, 15]]], [29, [[2, 45], [3, 40], [4, 15]]], [99, [[3, 55], [4, 45]]]]   // Güte nach Stufe des Gegners
  };

  /* ---------- Veteranen: Kampferfahrung je Schiffstyp ----------
     Erfahrung = Wert der zerstörten Gegner, verteilt nach Feuerkraft. Ein Rang ist erreicht, wenn ein Typ das steps-Fache seines eigenen Preises zerstört hat. */
  D.VET = { max: 5, atk: 0.03, hull: 0.02, steps: [40, 120, 360, 1080, 3240], names: ['Neulinge', 'Erprobte', 'Erfahrene', 'Veteranen', 'Elite', 'Legenden'] };

  /* ---------- Ereignisse mit Entscheidung ----------
     Wirkungen: ['pay'|'gain', Rohstoff, Stunden Förderung]  ['boost', Schlüssel, Faktor, Minuten]  ['relikte', n]  ['rep', Imperium, n]
                ['ships', Typ, Stunden Förderung]  ['raid', Stärke]  ['debris', Stunden Förderung]  ['chance', Wahrscheinlichkeit, Wirkungen bei Glück, bei Pech, Text Glück, Text Pech]
     Schlüssel für boost: mine (alle Minen), erz, sil, he3, solar, research, unit */
  D.STORY = { gapH: [3, 6], firstMin: [40, 90], holdH: 12 };
  D.STORIES = [
    { id: 'streik', t: 'Streik im Bergwerk', d: 'Die Schichtführer auf {p} legen die Arbeit nieder. Sie wollen höhere Zulagen für die Tiefsohle.',
      a: { l: 'Zulagen zahlen', fx: [['pay', 'erz', 0.6], ['boost', 'mine', 1.1, 120]], o: 'Die Zulagen sind bewilligt. Die Schichten fahren mit neuem Schwung ein.' },
      b: { l: 'Hart bleiben', fx: [['boost', 'mine', 0.8, 60]], o: 'Der Streik dauert eine Stunde, dann fahren die Schichten murrend wieder ein.' } },
    { id: 'notruf', t: 'Notruf im Nachbarsystem', d: 'Ein Frachter der Zinnober-Liga treibt mit ausgefallenem Antrieb im Nachbarsystem und funkt um Hilfe.',
      a: { l: 'Schlepper schicken', fx: [['pay', 'he3', 0.5], ['rep', 'zinnober', 8], ['relikte', 1]], o: 'Deine Schlepper bringen den Frachter in Sicherheit. Die Liga bedankt sich mit einem Fundstück aus ihrem Archiv.' },
      b: { l: 'Ladung bergen, Schiff zurücklassen', fx: [['gain', 'sil', 1.2], ['rep', 'zinnober', -10]], o: 'Die Ladung liegt in deinem Lager. In der Liga spricht sich herum, wer geholfen hat und wer nicht.' } },
    { id: 'schmuggler', t: 'Schmuggler am Außendock', d: 'Ein Schmuggler bietet Helium-3 zum halben Preis an. Woher es stammt, sagt er nicht.',
      a: { l: 'Kaufen', fx: [['pay', 'sil', 0.5], ['chance', 0.7, [['gain', 'he3', 1.5]], [['rep', 'varkane', -6]], 'Die Tanks sind voll, niemand hat etwas gesehen.', 'Die Ware war markiert. Eine Patrouille von Haus Varkane beschlagnahmt alles.']] },
      b: { l: 'Bei Haus Varkane melden', fx: [['rep', 'varkane', 6]], o: 'Eine Patrouille nimmt den Schmuggler mit. Haus Varkane merkt sich deinen Namen.' } },
    { id: 'fund', t: 'Etwas im Schacht', d: 'Auf Sohle neun von {p} steckt etwas im Gestein, das nicht dorthin gehört. Es summt.',
      a: { l: 'Freilegen', fx: [['chance', 0.55, [['relikte', 2]], [['boost', 'erz', 0.7, 45]], 'Die Bergleute bergen zwei Relikte.', 'Der Schacht stürzt ein. Die Erzförderung läuft 45 Minuten nur mit 70 %.']] },
      b: { l: 'Schacht versiegeln', fx: [['gain', 'erz', 0.4]], o: 'Der Schacht ist dicht. Das Gestein drumherum war gutes Erz.' } },
    { id: 'ueberlaeufer', t: 'Ein Pirat will die Seiten wechseln', d: 'Ein Piratenkapitän bietet an, mit seinen Schiffen überzulaufen. Seine alten Kameraden werden das nicht mögen.',
      a: { l: 'Aufnehmen', fx: [['ships', 'wespe', 0.8], ['raid', 1.2]], o: 'Die Schiffe stehen in deinem Hangar. Seine alte Bande ist schon unterwegs.' },
      b: { l: 'An Haus Varkane ausliefern', fx: [['rep', 'varkane', 8], ['gain', 'erz', 0.5]], o: 'Haus Varkane zahlt das Kopfgeld.' } },
    { id: 'forscher', t: 'Streit im Labor', d: 'Zwei Arbeitsgruppen wollen dieselbe Anlage: Die eine verspricht schnellere Forschung, die andere will ein Fundstück untersuchen.', need: { bld: { labor: 1 } },
      a: { l: 'Anlage für die Forschung', fx: [['boost', 'research', 1.2, 180]], o: 'Die Forschung läuft drei Stunden lang 20 % schneller.' },
      b: { l: 'Fundstück untersuchen', fx: [['relikte', 1]], o: 'Das Fundstück gibt ein Relikt frei.' } },
    { id: 'brocken', t: 'Brocken im Anflug', d: 'Ein Gesteinsschwarm hält auf {p} zu. Die Abwehr könnte ihn zerschießen, oder du lässt ihn in den Orbit einschwenken.',
      a: { l: 'Zerschießen', fx: [['pay', 'he3', 0.3]], o: 'Die Geschütze zerlegen den Schwarm. Nichts passiert.' },
      b: { l: 'Einschwenken lassen', fx: [['chance', 0.6, [['debris', 1.5]], [['boost', 'solar', 0.7, 60]], 'Der Schwarm bleibt als Trümmerfeld über dem Planeten hängen. Ein Bergungsschiff kann es einsammeln.', 'Splitter treffen die Solarfelder. Sie liefern eine Stunde lang nur 70 %.']] } },
    { id: 'geleit', t: 'Die Gilde sucht Geleit', d: 'Ein Konvoi der Zinnober-Liga will durch Piratengebiet und fragt nach Geleitschutz.',
      a: { l: 'Geleit stellen', fx: [['pay', 'he3', 0.6], ['gain', 'sil', 1], ['rep', 'zinnober', 6]], o: 'Der Konvoi kommt durch. Die Gilde zahlt in Silikat.' },
      b: { l: 'Ablehnen', fx: [], o: 'Der Konvoi sucht sich einen anderen Weg.' } },
    { id: 'sonde', t: 'Fremde Sonde im Orbit', d: 'Eine Sonde des Kollektivs Oom umkreist {p} und vermisst deine Anlagen.',
      a: { l: 'Abschießen', fx: [['gain', 'sil', 0.6], ['rep', 'oom', -8]], o: 'Die Trümmer liefern feines Silikat. Das Kollektiv verzeichnet den Verlust.' },
      b: { l: 'Gewähren lassen', fx: [['rep', 'oom', 6], ['boost', 'research', 1.1, 120]], o: 'Das Kollektiv teilt im Gegenzug Messdaten. Die Forschung läuft zwei Stunden lang 10 % schneller.' } },
    { id: 'dock', t: 'Riss im Dock', d: 'In der Raumwerft von {p} zeigt ein Tragarm Risse.', need: { bld: { werft: 1 } },
      a: { l: 'Sofort tauschen', fx: [['pay', 'erz', 0.5]], o: 'Der Tragarm ist getauscht, die Werft läuft weiter.' },
      b: { l: 'Weiterarbeiten', fx: [['chance', 0.5, [], [['boost', 'unit', 0.7, 90]], 'Der Arm hält.', 'Der Arm bricht. Die Werft baut 90 Minuten lang nur mit 70 % Tempo.']] } },
    { id: 'erfinderin', t: 'Eine Erfinderin klopft an', d: 'Eine Ingenieurin aus dem Außenring will deine Werft umrüsten. Sie verlangt Silikat für ihre Maschinen.', need: { bld: { werft: 1 } },
      a: { l: 'Anstellen', fx: [['pay', 'sil', 0.6], ['boost', 'unit', 1.25, 180]], o: 'Ihre Maschinen laufen. Drei Stunden lang entstehen Schiffe und Abwehr 25 % schneller.' },
      b: { l: 'Wegschicken', fx: [], o: 'Sie zieht weiter.' } },
    { id: 'fest', t: 'Gründungsfest', d: 'Die Belegschaft von {p} will das Gründungsfest feiern und bittet um einen freien Nachmittag.',
      a: { l: 'Freigeben', fx: [['pay', 'sil', 0.3], ['boost', 'mine', 0.5, 30], ['boost', 'mine', 1.12, 240]], o: 'Eine halbe Stunde steht fast alles still. Danach läuft die Förderung für den Rest der vier Stunden 12 % besser.' },
      b: { l: 'Arbeit geht vor', fx: [['gain', 'erz', 0.2]], o: 'Die Schichten fahren durch.' } },
    { id: 'karte', t: 'Karte zu verkaufen', d: 'Ein Prospektor bietet die Karte eines alten Depots im Tiefraum an.',
      a: { l: 'Kaufen', fx: [['pay', 'erz', 0.4], ['chance', 0.65, [['gain', 'erz', 1.2], ['gain', 'sil', 0.8]], [], 'Das Depot gibt es wirklich. Deine Frachter räumen es aus.', 'Die Karte führt ins Leere.']] },
      b: { l: 'Ablehnen', fx: [], o: 'Der Prospektor zuckt die Schultern und geht.' } }
  ];

  /* ---------- Erfolge: [Art, Schlüssel, Zielwert], Belohnung in Relikten ----------
     Arten: stat (Zähler), points, planets, flag (Stufe), mods (eingebaute Module), vet (höchster Rang), officers (Summe der Ränge),
            mega (Etappen), vassals, allies (verbündete Imperien), cap (Hauptwelt geschlagen), won, inv */
  D.ACH = [
    { id: 'p1', g: 'Werk', t: 'Tausend Punkte', d: 'Erreiche 1.000 Punkte.', k: ['points', null, 1000], r: 1 },
    { id: 'p2', g: 'Werk', t: 'Zehntausend Punkte', d: 'Erreiche 10.000 Punkte.', k: ['points', null, 10000], r: 3 },
    { id: 'p3', g: 'Werk', t: 'Hunderttausend Punkte', d: 'Erreiche 100.000 Punkte.', k: ['points', null, 100000], r: 6 },
    { id: 'b1', g: 'Werk', t: 'Baumeister', d: 'Baue 100 Gebäudestufen.', k: ['stat', 'buildLevels', 100], r: 2 },
    { id: 'b2', g: 'Werk', t: 'Großbaumeister', d: 'Baue 300 Gebäudestufen.', k: ['stat', 'buildLevels', 300], r: 4 },
    { id: 'f1', g: 'Werk', t: 'Forschergeist', d: 'Schließe 25 Forschungen ab.', k: ['stat', 'researchDone', 25], r: 2 },
    { id: 'f2', g: 'Werk', t: 'Akademie', d: 'Schließe 75 Forschungen ab.', k: ['stat', 'researchDone', 75], r: 4 },
    { id: 'k1', g: 'Werk', t: 'Drei Welten', d: 'Besitze 3 Planeten.', k: ['planets', null, 3], r: 2 },
    { id: 'k2', g: 'Werk', t: 'Sechs Welten', d: 'Besitze 6 Planeten.', k: ['planets', null, 6], r: 4 },
    { id: 'o1', g: 'Werk', t: 'Voller Stab', d: 'Bringe alle fünf Offiziere auf Rang 3.', k: ['officers', null, 15], r: 5 },
    { id: 'm1', g: 'Werk', t: 'Erste Etappe', d: 'Stelle eine Etappe eines Megaprojekts fertig.', k: ['mega', null, 1], r: 2 },
    { id: 'm2', g: 'Werk', t: 'Sternenbaumeister', d: 'Stelle zehn Etappen von Megaprojekten fertig.', k: ['mega', null, 10], r: 6 },
    { id: 'q1', g: 'Werk', t: 'Unter Vertrag', d: 'Erfülle 10 Kontrakte.', k: ['stat', 'contracts', 10], r: 2 },
    { id: 'q2', g: 'Werk', t: 'Vertragstreu', d: 'Erfülle 50 Kontrakte.', k: ['stat', 'contracts', 50], r: 5 },
    { id: 'n1', g: 'Werk', t: 'Obersteiger', d: 'Erreiche Dienstgrad 10.', k: ['rank', null, 10], r: 3 },
    { id: 'n2', g: 'Werk', t: 'Admiral', d: 'Erreiche Dienstgrad 22.', k: ['rank', null, 22], r: 8 },
    { id: 's1', g: 'Flotte', t: 'Erster Sieg', d: 'Gewinne einen Kampf.', k: ['stat', 'won', 1], r: 1 },
    { id: 's2', g: 'Flotte', t: 'Hundert Siege', d: 'Gewinne 100 Kämpfe.', k: ['stat', 'won', 100], r: 3 },
    { id: 's3', g: 'Flotte', t: 'Tausend Siege', d: 'Gewinne 1.000 Kämpfe.', k: ['stat', 'won', 1000], r: 6 },
    { id: 'w1', g: 'Flotte', t: 'Werftstolz', d: 'Baue 1.000 Schiffe oder Verteidigungsanlagen.', k: ['stat', 'shipsBuilt', 1000], r: 3 },
    { id: 'r1', g: 'Flotte', t: 'Schrottsammler', d: 'Birg 1 Million Rohstoffe aus Trümmerfeldern.', k: ['stat', 'recycled', 1000000], r: 2 },
    { id: 'l1', g: 'Flotte', t: 'Beutezug', d: 'Erbeute 10 Millionen Rohstoffe.', k: ['stat', 'looted', 10000000], r: 3 },
    { id: 'a1', g: 'Flotte', t: 'Wachsam', d: 'Wehre 10 Überfälle ab.', k: ['stat', 'raidsRepelled', 10], r: 3 },
    { id: 'g1', g: 'Flotte', t: 'Bossjäger', d: 'Zerschlage eine Bossflotte.', k: ['stat', 'bossKills', 1], r: 2 },
    { id: 'g2', g: 'Flotte', t: 'Schrecken der Verbände', d: 'Zerschlage 10 Bossflotten.', k: ['stat', 'bossKills', 10], r: 6 },
    { id: 'h1', g: 'Flotte', t: 'Stolz der Flotte', d: 'Rüste das Flaggschiff auf Stufe 5 auf.', k: ['flag', null, 5], r: 3 },
    { id: 'h2', g: 'Flotte', t: 'Vollendet', d: 'Rüste das Flaggschiff auf Stufe 10 auf.', k: ['flag', null, 10], r: 6 },
    { id: 'h3', g: 'Flotte', t: 'Voll bestückt', d: 'Baue in alle drei Steckplätze des Flaggschiffs ein Modul ein.', k: ['mods', null, 3], r: 3 },
    { id: 'v1', g: 'Flotte', t: 'Alte Hasen', d: 'Bringe einen Schiffstyp auf Rang 3.', k: ['vet', null, 3], r: 2 },
    { id: 'v2', g: 'Flotte', t: 'Legenden', d: 'Bringe einen Schiffstyp auf Rang 5.', k: ['vet', null, 5], r: 5 },
    { id: 'e1', g: 'Sternenarm', t: 'Tiefraumfahrer', d: 'Schicke 25 Expeditionen los.', k: ['stat', 'expeditions', 25], r: 2 },
    { id: 'c1', g: 'Sternenarm', t: 'Zinnoberhof gefallen', d: 'Besiege die Hauptwelt der Zinnober-Liga.', k: ['cap', 'zinnober', 1], r: 4 },
    { id: 'c2', g: 'Sternenarm', t: 'Feste Varkane gefallen', d: 'Besiege die Hauptwelt von Haus Varkane.', k: ['cap', 'varkane', 1], r: 5 },
    { id: 'c3', g: 'Sternenarm', t: 'Kernknoten Oom gefallen', d: 'Besiege die Hauptwelt des Kollektivs Oom.', k: ['cap', 'oom', 1], r: 6 },
    { id: 'c4', g: 'Sternenarm', t: 'Die Schwarze Werft', d: 'Besiege den Piratenkönig am Ende des Sternenarms.', k: ['won', null, 1], r: 10 },
    { id: 'd1', g: 'Sternenarm', t: 'Gern gesehen', d: 'Erfülle 10 Aufträge der Imperien.', k: ['stat', 'dipJobs', 10], r: 3 },
    { id: 'd2', g: 'Sternenarm', t: 'Bündnis', d: 'Werde mit einem Imperium verbündet.', k: ['allies', null, 1], r: 4 },
    { id: 't1', g: 'Sternenarm', t: 'Statthalter', d: 'Halte drei Tributwelten zugleich.', k: ['vassals', null, 3], r: 3 },
    { id: 't2', g: 'Sternenarm', t: 'Eroberer', d: 'Erobere fünf Welten.', k: ['stat', 'conquered', 5], r: 4 },
    { id: 'y1', g: 'Sternenarm', t: 'Entscheider', d: 'Triff zehn Entscheidungen.', k: ['stat', 'stories', 10], r: 2 },
    { id: 'i1', g: 'Sternenarm', t: 'Erste Welle', d: 'Schlage eine Welle der Stillen zurück.', k: ['stat', 'invWaves', 1], r: 4 },
    { id: 'i2', g: 'Sternenarm', t: 'Der Sternenarm hält', d: 'Schlage die Invasion aus dem Tiefraum zurück.', k: ['inv', null, 1], r: 15 }
  ];

  /* ---------- Laufbahn: Verdienste, Dienstgrade, Kontrakte ----------
     Für den nächsten Dienstgrad braucht es base + step × (Dienstgrad − 1) Verdienste, nach dem höchsten je honor ein Ehrenzeichen.
     merit: Verdienste je Quelle (ach: je Relikt des Erfolgs, tier: je Schwierigkeit eines Kontrakts).
     perks: dauerhafte Vorteile ab diesem Dienstgrad. hours: Belohnung eines Kontrakts in Stunden Förderung je Schwierigkeit,
     aber nie mehr als der Anteil share dessen, was das Ziel selbst kostet (sonst wäre jeder billige Ausbauschritt ein Geschenk); floor: das Mindeste an Erz und Silikat. */
  D.CAREER = {
    max: 30, base: 100, step: 15, honor: 800, honorRelics: 3, contracts: 3, swapCost: 1,
    titles: ['Schürfer', 'Hauer', 'Steiger', 'Obersteiger', 'Betriebsführer', 'Werksleiter', 'Kommodore', 'Admiral', 'Großadmiral', 'Sternenmarschall'],      // je drei Dienstgrade
    merit: { mission: 30, daily: 8, way: 15, dip: 20, ach: 5, tier: [0, 15, 25, 40] },
    hours: [0, 0.75, 1.5, 3], share: 0.5, floor: [100, 100],
    perks: { 5: ['slot', 1], 8: ['fleet', 1], 12: ['mine', 0.02], 16: ['fleet', 1], 20: ['mine', 0.03], 24: ['exp', 1], 28: ['mine', 0.05] },
    perkText: { slot: 'ein vierter Kontrakt', fleet: 'ein Flottenslot mehr', mine: '{n} % mehr Förderung in allen Minen', exp: 'eine Expedition mehr zugleich' }
  };

  /* ---------- Wegweiser: einmalige Aufträge, die zu leicht übersehenen Funktionen führen ----------
     Wann einer erscheint und wann er erfüllt ist, steht in world2.js (WAY). go: wohin der Knopf „Zeigen“ führt. r: Relikte. */
  D.WAY = [
    { id: 'flagg',   t: 'Ein Flaggschiff',   d: 'Stelle dein Flaggschiff in Dienst. Es gibt nur eines, und es wächst mit dir bis Stufe 10.', r: 3, go: 'flag' },
    { id: 'modul',   t: 'Erstes Modul',      d: 'Bau ein Modul ins Flaggschiff ein. Module liegen in den Trümmern von Bossflotten, bei fremden Wächtern im Tiefraum und bei den Stillen.', r: 2, go: 'flag' },
    { id: 'stab',    t: 'Der Stab',          d: 'Heuere einen Offizier an. Jeder bringt einen dauerhaften Vorteil.', r: 2, go: 'offiziere' },
    { id: 'boerse',  t: 'Rohstoffbörse',     d: 'Tausche an der Börse einen Rohstoff gegen einen anderen.', r: 1, go: 'haendler' },
    { id: 'merk',    t: 'Bauplan merken',    d: 'Merke dir ein Ziel, für das noch etwas fehlt, zum Beispiel ein gesperrtes Schiff. Die fehlenden Schritte stehen dann bei Forschung und Gebäuden.', r: 1, go: 'werft' },
    { id: 'vorlage', t: 'Flottenvorlage',    d: 'Speichere im Sendeblatt eine Auswahl als Vorlage. Beim nächsten Mal genügt ein Tipp.', r: 1, go: 'flotte' },
    { id: 'dauer',   t: 'Dauerauftrag',      d: 'Lass eine Flotte von selbst immer wieder fliegen: im Sendeblatt „Als Dauerauftrag“.', r: 2, go: 'flotte' },
    { id: 'gunst',   t: 'Gute Beziehungen',  d: 'Mach einem Imperium ein Geschenk. Ab „Wohlgesonnen“ kannst du einen Handelsvertrag schließen.', r: 2, go: 'diplomatie' },
    { id: 'holen',   t: 'Leitstand',         d: 'Hol mit „Hierher holen“ die Rohstoffe deiner anderen Welten auf einen Planeten.', r: 1, go: 'imperium' },
    { id: 'flucht',  t: 'Ausweichen',        d: 'Weiche bei einem Angriff mit Schiffen und Fracht aus. Die rote Leiste oben führt hin.', r: 2, go: 'basis' },
    { id: 'mega',    t: 'Großbaustelle',     d: 'Beginne die erste Etappe eines Megaprojekts.', r: 3, go: 'mega' },
    { id: 'tribut',  t: 'Fremde Welten',     d: 'Erobere eine Welt. Als Tributwelt zahlt sie laufend, als Kolonie gehört sie dir.', r: 3, go: 'galaxie' },
    { id: 'sicher',  t: 'Sicherung',         d: 'Sichere deinen Spielstand als Text. Er liegt sonst nur auf diesem Gerät.', r: 2, go: 'einstellungen' }
  ];

  return D;
});
