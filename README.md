# Bundesliga Karrieremodus

Ein Fussballmanager, der komplett im Browser laeuft. Kein Server, kein Build,
keine Abhaengigkeiten zur Laufzeit: HTML oeffnen und spielen.

## Starten

**Empfohlen — ueber GitHub Pages:** In den Repository-Einstellungen unter
*Pages* den Branch `main` und den Ordner `/ (root)` waehlen. Danach laeuft das
Spiel unter `https://<name>.github.io/<repository>/` und alle Speicher-
funktionen arbeiten. Auf dem Handy laesst es sich zum Startbildschirm
hinzufuegen und startet dann ohne Browserleiste.

**Direkt oeffnen:** `index.html` doppelklicken. Manche Browser blockieren dabei
den lokalen Speicher. Dann funktionieren die drei Speicherplaetze nicht, der
Export als Datei aber schon.

**Lokaler Server:**

```bash
python3 -m http.server 8000
# dann http://localhost:8000/
```

## Aufbau

Nach jeder Aenderung an `modules/` die Versionskennung erhoehen: `window.BLFM_BUILD`
in `index.html`, das `?v=` an allen Modulen und `GAME_BUILD` in `modules/config.js`.
Sonst mischt der Browser nach einem Update alte und neue Dateien aus seinem
Speicher. `tests/test_build.js` prueft, dass alle drei zusammenpassen.

```
index.html                      Oberflaeche und Einstiegspunkt
manifest.json                   Angaben fuer den Startbildschirm
modules/                        61 Module, klassische Skripte ohne Bundler
  config.js                     Alle Konstanten, Laender und Ligadefinitionen
  clubs-intl.js                 Vereine in England, Spanien, Italien, Frankreich
  players.js  squad.js          Spieler, Attribute, Kader, Aufstellung
  development.js  morale.js     Entwicklung und Zufriedenheit
  pool.js  transfermarkt.js     Weltbestand und Transferfenster
  negotiation.js  offers.js     Verhandlungen, Raten, Beteiligungen, Angebote
  loans.js  ui-negotiation.js   Leihen, Verhandlungstisch
  match.js  match-events.js     Torformel, Spieltag, Form, Noten, Elfmeter
  own-match.js  ui-live.js      Eigenes Spiel Minute fuer Minute, Live-Fenster mit Eingriff
  league.js  cup.js             Ligen, Auf- und Abstieg je Land, Pokale
  uefa.js  ui-uefa.js           CL, EL, Conference League, Wertung, Supercups
  phone.js  phone-lines.js      Trainerhandy: Zustellung und alle Saetze
  phone-asks.js  ui-phone.js    Fragen mit Antworten und Folgen, Chats
  claims.js  idea.js            Ansagen an die Presse, Spielidee und Derbys
  spells.js  nerves.js          Lauf und Seuche der Gegner, Endspurt, Angstgegner
  touch.js                      Formloch und Ueberflieger im Kader, letzte Noten
  board.js  finance.js          Vorstand, Trainer-Ruf, Transfer- und Gehaltsbudget
  youth.js  facilities.js       Jugendkader, Ausbau
  academy.js  scouting.js       Akademie, Scouts, Talentsichtung
  youth-comps.js                Jugendliga und UEFA Youth League
  records.js                    Bestmarken
  ui-*.js                       Oberflaeche, nach Bereichen getrennt
  game-*.js                     Spielablauf, Zustand, Eingaben
  fonts.css                     Schriften lokal eingebettet
tests/                          25 Testsuiten fuer Node
.claude/skills/spieltexte/      Textregel fuer alles, was im Spiel zu lesen ist
```

Die Module werden als klassische Skripte geladen, nicht als ES-Module. Das ist
Absicht: ES-Module werden beim direkten Oeffnen einer Datei vom Browser
blockiert, das Spiel liesse sich dann nicht mehr per Doppelklick starten.

## Tests

```bash
npm install
npm test
```

Die Suiten laufen in Node gegen eine simulierte Seite (jsdom) und pruefen
Spiellogik, Balance und Oberflaeche. Sie spielen dabei komplette Saisons durch,
ein Durchlauf dauert daher einige Minuten.

## Was drin ist

Elf Ligen in fuenf Laendern (Deutschland mit drei Ligen, England, Spanien,
Italien und Frankreich mit je zwei) mit den Auf- und Abstiegsregeln des
jeweiligen Landes inklusive Relegation, Play-offs und Barrage. Dazu die
nationalen Pokale (DFB-Pokal, FA Cup, Copa del Rey, Coppa Italia, Coupe de
France), Champions League, Europa League und Conference League im Format
mit Ligaphase (36 Teams), K.o.-Play-offs und Hin- und Rueckspiel,
UEFA-Fuenfjahreswertung mit Zusatz-CL-Plaetzen, Supercups, Ehrentafel,
Rotationshilfe, eine Ligen-Ansicht
mit allen Tabellen und Vereinskadern, Weltbestand mit rund 3800 Spielern, vier Spielerattribute, Vertraege,
Gehaelter, Transferverhandlungen mit Raten, Weiterverkaufsbeteiligung und
Mitbietern, Leihen mit Kaufoption, Vorstand mit Saisonziel und Entlassung, Jugendkader mit eigener
Mannschaft, Moral, taktische Konter, Live-Spiele mit Wechseln und
Umstellungen, Spielstatistik, Statistiken ueber mehrere Saisons.

Alles, was jemand vom Trainer will, landet auf seinem **Handy**: Der Kapitaen
meldet dicke Luft, der Doc Diagnosen, der Sportchef Angebote, der Praesident
rechnet ab. Man antwortet kurz oder laesst es liegen, beides hat Folgen. Drei,
vier Mal je Saison will der Boulevard eine Ansage und misst einen daran.
Eine **Spielidee** legt fest, wie die Mannschaft spielt und was sie trainiert.
Geld gibt es in zwei Toepfen, Transfers und Gehaelter, gebaut wird eine
Baustelle je Sommer.

### Das Unerwartete

Nicht immer gewinnt die groessere Zahl. Jede Ueberraschung hat einen Grund, den
man sehen kann:

- **Lauf und Seuche.** Ein Fuenftel der Gegner erwischt je Saison einen Lauf,
  ein Fuenftel eine Seuche, ueber Monate und mit Grund: neuer Trainer,
  Dreifachbelastung, Krach mit dem Investor. Der Ticker meldet es, Tabelle und
  Spielkarte zeigen es. Der eigene Verein bekommt nichts davon ab.
- **Formloch und Ueberflieger.** Ein paar eigene Spieler spielen monatelang unter
  oder ueber ihrer Zahl. Staerke, Live-Fenster und Co-Trainer verraten es nicht,
  die Noten schon. Drei Spiele auf der Bank, und der Kopf ist wieder frei. Wer
  nach Noten aufstellt, holt im Schnitt gut drei Punkte mehr je Saison.
- **Endspurt.** An den letzten fuenf Spieltagen zittert, wer etwas zu verlieren
  hat, und wer unten steht, waechst. Leitwoelfe und Routiniers beruhigen.
- **Angstgegner.** Fuenf Spiele ohne Sieg gegen denselben Verein, und die Beine
  werden schwer. Ein Sieg bricht den Fluch.
- **Koeln prueft.** Im Live-Spiel zaehlt nicht jedes Tor. Der Schnitt bleibt gleich.

Mit den Startstaerken der Bundesliga wird der Beste so in rund 61 von 100
Saisons Meister (vorher 90), ein Verein aus der unteren Haelfte kommt in rund 34
von 100 in die Top 6 (vorher 3). Die Stellschrauben stehen in `modules/config.js`
unter "Das Unerwartete".

## Eigene Kaderdatei (echte Spieler und Trainer)

Das Spiel liefert keine echten Spielernamen mit. Wer mit echten Kadern spielen
möchte, lädt im Startbildschirm unter „Eigene Kaderdatei“ eine JSON-Datei. Sie
bleibt nur im eigenen Browser und gilt für neue Karrieren. Über „Vorlage
herunterladen“ gibt es eine Datei mit allen Vereinen zum Ausfüllen:

```json
{ "version": 1,
  "clubs": {
    "FC Bayern München": {
      "coach": "Name des Trainers",
      "strength": 92,
      "players": [ { "name": "Vorname Nachname", "pos": "ST", "age": 27, "strength": 90, "nat": "DE" } ]
    } } }
```

Positionen: TW, RV, IV, LV, DM, ZM, LM, RM, OM, ST. Fehlende Positionen werden
mit erzeugten Spielern aufgefüllt. Bitte eine solche Datei nicht öffentlich ins
Repository legen.

## Hinweise

Spielstaende liegen im Speicher des jeweiligen Browsers. Ein Stand vom Handy
ist am Rechner also nicht sichtbar. Dafuer gibt es den Export als Datei.

Vereinsnamen und Staerkewerte sind Schaetzungen und veralten mit jeder Saison.
Sie stehen gesammelt in `modules/config.js` und lassen sich dort anpassen.

Die eingebetteten Schriften (Barlow, Barlow Condensed, IBM Plex Mono) stehen
unter der SIL Open Font License.
