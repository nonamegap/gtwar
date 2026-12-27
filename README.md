# GTWAR – Grand Theft Weil am Rhein

Open-World-Browserspiel in Weil am Rhein mit Gelände, Häusern und Straßen aus amtlichen und offenen Geodaten.

![Weil am Rhein](bilder/M13-01-startbild.jpg)

**Im Browser spielen:** https://nonamegap.github.io/gtwar/ (am besten am Computer mit Tastatur)

## Starten
1. Repository klonen oder als ZIP laden (rund 1 GB, die fertige Karte liegt bei).
2. `python3 start.py` im Ordner ausführen. Es braucht nur Python 3, nichts muss installiert werden.
3. Der Browser öffnet http://localhost:8123 (beenden mit Ctrl+C). Anderer Port: `PORT=8124 python3 start.py`

`index.html` direkt zu öffnen reicht nicht, das Spiel braucht den kleinen Server.

## Weiterentwicklung nur mit Freigabe
Dieses Projekt darf nur mit ausdrücklicher Freigabe des Erstellers **nonamegap** weiterentwickelt werden. Anfragen bitte per E-Mail an [erezserhan@gmail.com](mailto:erezserhan@gmail.com). Einzelheiten stehen in [LICENSE.md](LICENSE.md).

## Neue Kachel hinzufügen
1. In `pipeline/config.json` unter `tiles` eintragen, z. B. `"395_5271"` (UTM-Kilometer Ost_Nord der Südwestecke).
2. `.venv/bin/python pipeline/download.py` lädt fehlende Daten (LGL, OSM).
3. `.venv/bin/python pipeline/build.py` baut alle Kacheln (mit `nav` nur das Wegenetz). Danach `.venv/bin/python pipeline/details.py` ausführen: setzt Läden, Schilder, Ampeln, Kreisverkehr-Inseln, Zoll- und Polizeiautos und Mobiliar (wenige Sekunden). Straßen und Häuser aus Frankreich und der Schweiz gibt es nur in den Kacheln unter `abroad`.
4. `.venv/bin/python pipeline/check.py` prüft die Brückenhöhen, `.venv/bin/python pipeline/check_green.py` sucht grüne Flecken im Straßenraum, `.venv/bin/python pipeline/check_seams.py` misst Höhenstufen zwischen Kacheln, `.venv/bin/python pipeline/check_roads.py` sucht Buckel in Straßen, `.venv/bin/python pipeline/check_houses.py` eingesunkene oder schwebende Häuser.

Das Spiel lädt Kacheln beim Fahren nach. In der Ferne steht die vereinfachte Fassung `far.bin`, in der Nähe die volle `tile.bin`.

Falls `.venv` fehlt: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`. Die Rohdaten (`data/raw/`) liegen nicht im Repository, `download.py` holt sie. Nur zum Spielen ist beides nicht nötig.

## Karte und Wegpunkte
`M` öffnet die Karte: Klick setzt einen Wegpunkt, Klick auf einen Wegpunkt löscht ihn, Mausrad zoomt, Ziehen verschiebt. Bis zu 9 Wegpunkte, sie bleiben im Browser gespeichert und verschwinden bei Ankunft. Zum Wegpunkt führt automatisch die schnellste Fahrroute (Einbahnstraßen und Tempolimits eingerechnet), auf der Karte und der Minikarte. In der Liste links kannst du die Route wechseln oder dich zum Wegpunkt teleportieren.

## Zu Fuß, Verkehr, Musik
- `F` steigt aus und ein. Während der Fahrt purzelst du aus dem Auto, das Auto rollt weiter. Neben einem fremden Auto (geparkt oder langsam fahrend) klaut `F` es.
- `E` spricht Leute in der Nähe an. Von selbst reden sie nur, wenn du direkt bei ihnen stehen bleibst.
- `Umschalt` gedrückt halten sprintet, `Leertaste` springt.
- `E` hupt beim Fahren. `Q` boxt, `R` deckt (nur im Kampf, sonst setzt `R` zurück). Nach drei Beleidigungen bekommt dein Gegenüber einen roten Kopf und will kämpfen.
- `R` setzt dich zurück auf die Straße. Mehrmals gedrückt geht es jedes Mal höher (höchstens 30 m), der Schwung nach vorne bleibt.
- Im Rhein schwimmst du mit einem Wickelfisch in wechselnder Farbe, mit `Umschalt` sehr schnell.
- Schilder, Laternen, Ampeln, Bänke, Mülleimer und kleine Bäume fallen um. Große Bäume bleiben stehen (`SAPLING` in `game/js/world.js`).
- Reifenspuren beim Bremsen und Driften: `game/js/reifen.js`. Tram 8: `game/js/tram.js`.
- `N` oder der ♪-Knopf oben rechts schaltet die Musik, `T` die Geräusche. Die Musikwahl bleibt gespeichert.
- Musik: Datei `game/audio/musik.mp3` ersetzen und die Namensnennung unter „Quellen und Lizenzen“ sowie in `game/index.html` anpassen (fehlt sie, läuft das Spiel ohne Musik), Lautstärke `a.volume` in `game/js/sound.js`.

## Einstellungen
`O` oder der Regler-Knopf oben rechts: Uhrzeit (Sonne am Himmel ziehen), Wetter, Uhrlauf, Lautstärken, Verkehr (auch ganz aus), Passanten, Grafik, Datenquellen. Alles bleibt gespeichert. Menü: `game/js/menu.js`, Wetter und Licht: `game/js/env.js`.

## Autos und Schiffe
- Die vier Automodelle mit Anteil im Verkehr, Fahrwerten, Gängen und Farben: `KINDS` in `game/js/fleet.js`. Karosserie-Baukasten: `game/js/carshape.js`.
- Motorklang mit Schaltung (selbst erzeugt): `game/js/sound.js`.
- Schiffe: `game/js/boats.js`. Die Fahrrinne steht in `data/tiles/rhein.json`; fehlt sie, erzeugt `.venv/bin/python pipeline/rhein.py` sie neu.

## Läden
- `F` vor einer Ladentür: eintreten, `F` an der Tür innen: hinausgehen.
- Namen ändern: `pipeline/gewerbe.tsv` (OSM-Nummer, Art, leere Spalte, Satirename), danach `.venv/bin/python pipeline/details.py`.
- Innenräume, Preistafeln, Begrüßungen: `game/js/interior.js`, Gasthaus und Burgerladen: `game/js/stuben.js`. Ladenfronten, Mobiliar, Plakate, Zoll- und Polizeiautos: `game/js/detail.js`.

## Straßen nach deutschen Regeln
- Markierungen, Schilder, Haltelinien, Ampelstandorte: `pipeline/verkehr.py` und `markings()` in `pipeline/osm.py`. Markierungen brauchen einen neuen Bau (`build.py`), Schilder und Ampeln nur `details.py`.
- Schilderbilder: `game/js/signs.js`, Ampelphasen: `game/js/signals.js`
- Weißer Nebel am Kartenrand: `game/js/border.js`
- Parkplätze samt Behindertenplätzen: `pipeline/parken.py`, Höhenverlauf von Straßen und Brücken: `pipeline/profil.py`, Tiefgaragen und Wege: `pipeline/umbau.py`
- Startpunkt: `start` in `pipeline/config.json`

## Sprüche ändern
Die Texte stehen in `game/dialog/`: `hochdeutsch.txt`, `alemannisch.txt`, `schweizerdeutsch.txt`, `franzoesisch.txt`. Eine Zeile ist ein Spruch, `#` leitet einen Kommentar ein. In den Abschnitten `[antwort.…]` steht links dein Satz und rechts vom `=>` die Reaktion. `{ort}` und `{strasse}` werden ersetzt; `{strasse}` nur dort verwenden, wo „die …straße“ passt. Danach die Seite neu laden. `.venv/bin/python pipeline/check_dialog.py` findet Tippfehler im Aufbau.

Im Spiel antwortest du mit `1` bis `4`; der Ton deiner Antwort bestimmt, ob die Leute freundlich, normal oder frech reagieren. Welche Sprache wo wie häufig ist, steht in `MIX` in `game/js/talk.js`, die Häufigkeit der Sprüche in `TALK`.

## Wo stelle ich was ein?
- Kompass, Minikarte, Karte: `game/js/hud.js`
- Stadtteile: `pipeline/districts.py`
- Verkehr: `game/js/traffic.js` (`TRAFFIC`), Passanten: `game/js/people.js` (`PEOPLE`), Figur: `game/js/figure.js`, Route: `game/js/route.js`
- Straßenbreiten, Beläge, Brücken, Geländer, Mauern: `pipeline/rules.json` (danach neu bauen)
- Fahrgefühl: `game/js/physics.js`, Werte je Auto in `game/js/fleet.js`
- Fassaden, Boden, Himmel: `game/js/materials.js`
- Automodelle: `game/js/fleet.js`, Kennzeichen: `game/js/plates.js`
- Kamerafahrt im Startbild: `game/js/film.js`, Wahrzeichen: `game/js/wahrzeichen.js` und `game/js/orte.js` (Zoll, Kesselhaus, Stapflehus, Ötlingen, Dreiländerbrücke, Gasthaus in Märkt, Bulette-Drive)
- Weinreben: `pipeline/reben.py` (Lage) und `game/js/reben.js` (Aussehen), Berge am Horizont: `game/js/berge.js`

## Wenn keine 3D-Grafik kommt
Meldet das Spiel, dass der Browser keine 3D-Grafik freigibt, liegt es am Browser und nicht am Server. Beende den Browser ganz (Cmd+Q) und starte ihn neu, oder öffne http://localhost:8123 in einem anderen Browser.

## Quellen und Lizenzen
- Gebäude (LoD2) und Gelände (DGM1): Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0, Daten bearbeitet
- Schweiz: Gelände swissALTI3D und Gebäude swissBUILDINGS3D 3.0, © swisstopo
- Frankreich: Gelände RGE ALTI und Gebäude BD TOPO, © IGN, Licence Ouverte 2.0
- Straßen, Brücken, Flächen, übrige Gebäude: © OpenStreetMap-Mitwirkende, ODbL 1.0. Die daraus gebauten Kacheln in `data/tiles` stehen bei Weitergabe ebenfalls unter der ODbL.
- Musik in `game/audio/musik.mp3`: [„West Coast“](https://freemusicarchive.org/music/Ketsa/cc-by-free-to-use-for-anything/west-coast-1) von Ketsa, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), unverändert
- Three.js: MIT, siehe `game/lib/three-LICENSE.txt`
- Inspiration: „Grand Theft Aromat“ von Maximilian Janisch. Code und Dateien daraus sind nicht enthalten.
- Firmennamen im Spiel sind verfremdet, es besteht keine Verbindung zu echten Betrieben.
