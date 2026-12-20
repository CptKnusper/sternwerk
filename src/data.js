/* Sternwerk – Spieldaten.
   Reine Definitionen: Gebäude, Forschung, Schiffe, Verteidigung, Planeten, Fraktionen, Aufträge.
   Alle Kosten als [Erz, Silikat, Helium-3]. Balancing hier ändern, Logik liegt in engine.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SW_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = {};

  D.VERSION = '1.3.0';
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
    resValue: { erz: 1, sil: 1.6, he3: 3.2 },
    npcResRegenH: 10, npcUnitRegenH: 10,
    systems: 60, positions: 8, deepPos: 9, bossPos: 10, homeSys: 6, homePos: 4,   // bossPos: Scheinplatz, an dem eine Bossflotte im System kreuzt
    msgMax: 80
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
    { id: 'solar',    w: 20, mins: 30, key: 'solar', mult: 1.4, global: true, t: 'Sonneneruption', d: 'Alle Solarfelder liefern 30 Minuten lang 40 % mehr Energie.' },
    { id: 'erzader',  w: 20, mins: 45, key: 'erz',   mult: 1.3, t: 'Erzader entdeckt', d: 'Die Erzminen auf {p} fördern 45 Minuten lang 30 % mehr.' },
    { id: 'silfund',  w: 15, mins: 45, key: 'sil',   mult: 1.3, t: 'Reine Silikatschicht', d: 'Das Silikatwerk auf {p} fördert 45 Minuten lang 30 % mehr.' },
    { id: 'gaswolke', w: 15, mins: 45, key: 'he3',   mult: 1.4, t: 'Heliumwolke', d: 'Die He-3-Sammler auf {p} fördern 45 Minuten lang 40 % mehr.' },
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

  return D;
});
