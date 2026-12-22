// ============================================
// PHONE-LINES.JS - Was die Leute schreiben
// ============================================
// Je Anlass ein paar Saetze, {name} wird ersetzt. Jeder Kontakt redet anders:
// der Doc in Diagnosen, der Praesident in Geld, die Kurve laut, der Boulevard
// in Schlagzeilen. Regeln fuer neue Saetze: .claude/skills/spieltexte/SKILL.md

const PHONE_LINES = {
  // ---------- Praesident ----------
  welcome: [
    "Willkommen bei {club}. {geld} für Transfers, {gehalt} für Gehälter. Ziel: {ziel}.",
    "Dein Büro ist gestrichen, dein Parkplatz auch. {geld} für Transfers. Ziel: {ziel}.",
    "Schön, dass du da bist. {geld} zum Einkaufen, Ziel: {ziel}. Den Rest regelt der Fußball."
  ],
  seasonStart: [
    "Budget steht: {geld} für Transfers, {gehalt} für Gehälter. Ziel: {ziel}.",
    "Neue Saison, neues Glück. {geld} zum Einkaufen. Ziel: {ziel}.",
    "{geld} für Transfers, mehr ist nicht. Ziel: {ziel}.",
    "Ich komme gerade aus der Bank. {geld} für dich. Ziel: {ziel}."
  ],
  seasonSwept: [
    "Budget steht: {geld}. {weg} hab ich einkassiert, du hast ja nichts gebraucht. Ziel: {ziel}.",
    "{geld} für Transfers. {weg} hab ich mir geholt, die lagen bei dir ja nur rum. Ziel: {ziel}."
  ],
  winterPlus: [
    "Winterpause. Die Hinrunde hat {geld} abgeworfen. Deins.",
    "{geld} extra für den Winter. Kauf nichts, was du nicht brauchst.",
    "Der Fanshop läuft. {geld} für dich, das Fenster ist auf."
  ],
  winterZero: [
    "Fenster ist auf, im Topf ist nichts Neues. Mach was draus.",
    "Für den Winter gibt es nichts obendrauf. Wer kaufen will, muss verkaufen."
  ],
  winterMinus: [
    "Wir geben mehr aus, als reinkommt. {geld} fehlen, die gehen von deinem Budget ab.",
    "Die Gehälter fressen uns auf. {geld} muss ich dir für den Winter abziehen."
  ],
  build: [
    "Ein Bauprojekt ist drin diesen Sommer. Welches?",
    "Der Bagger steht bereit. Wohin damit?",
    "Die Baufirma will eine Antwort. Was bauen wir?"
  ],
  buildDone: [
    "Genehmigt. Ich halte das Band, du die Rede.",
    "Geht los. Bis zur Winterpause riecht es überall nach Farbe.",
    "Gut. Der Oberbürgermeister will aufs Foto."
  ],
  checkGood: [
    "Platz {platz}. Genau so war's abgemacht.",
    "Platz {platz}. Ich schlafe wieder durch.",
    "Platz {platz}. Weiter so, dann reden wir auch mal über deinen Vertrag.",
    "Platz {platz}. Der Stammtisch hat nichts zu meckern, das heißt was."
  ],
  checkOkay: [
    "Platz {platz}. Abgemacht war {soll}, aber noch bin ich ruhig.",
    "Platz {platz}. {soll} wäre mir lieber. Das wird noch, oder?",
    "Platz {platz}. Ich drücke ein Auge zu. Soll war {soll}."
  ],
  checkBad: [
    "Platz {platz}. Abgemacht war {soll}. Erklär mir das.",
    "Platz {platz}? Dafür habe ich dich nicht geholt.",
    "Ich habe die Tabelle gedreht, wir stehen immer noch auf {platz}. Soll war {soll}."
  ],
  checkWarn: [
    "Platz {platz}. Noch so ein Monat und ich suche einen Neuen.",
    "Platz {platz}. Im Vorstand fällt dein Name. Nicht im Guten.",
    "Platz {platz} statt {soll}. Ich kann dich nicht ewig halten."
  ],
  checkReward: [
    "Platz {platz}! {geld} extra. Hol mir einen Stürmer.",
    "Platz {platz}, das gefällt mir. {geld} obendrauf, kauf was Schönes.",
    "Platz {platz}. Dafür mache ich die Schatulle auf: {geld}."
  ],
  extra: [
    "Ich hätte da noch {geld}. Aber dann will ich auch was sehen.",
    "In der Vereinskasse liegen {geld}. Wenn du sie nimmst, schaue ich genauer hin.",
    "{geld} könnte ich lockermachen. Gefallen gegen Gefallen."
  ],
  extraYes: [
    "Überwiesen. Jetzt liefer.",
    "Ist raus. Ich erwarte Tore.",
    "Gut. Enttäusch mich nicht."
  ],
  extraNo: [
    "Respekt. Andere nehmen immer.",
    "Einer, der rechnen kann. Selten."
  ],
  debt: [
    "Wir sind {geld} im Minus. Verkauf einen, sonst mach ich das.",
    "Die Bank hat angerufen: {geld} im Minus. Du verkaufst oder ich verkaufe."
  ],
  forcedSale: [
    "Ich habe {name} verkauft. {geld} von {verein}. Einer muss hier rechnen können.",
    "{name} spielt ab jetzt bei {verein}. {geld}, und wir sind das Minus los."
  ],
  euroStart: [
    "{wettbewerb}! {geld} Startgeld, kannst du haben. {ziel}",
    "Wir spielen {wettbewerb}. {geld} sind schon da. {ziel}"
  ],
  euroStage: [
    "{runde}! {geld} extra für dich.",
    "{runde} in Europa! {geld}, und mein Telefon steht nicht mehr still."
  ],
  euroGoalMet: [
    "Mehr wollte ich in Europa gar nicht. Alles ab jetzt ist Zugabe.",
    "Ziel in Europa erreicht. Gut gemacht."
  ],
  euroGoalMissed: [
    "Von Europa hatte ich mir mehr versprochen.",
    "Das war Europa? Ich hatte mir gerade einen Anzug gekauft."
  ],
  investorIn: [
    "Ich habe Anteile verkauft. Ab heute zahlt ein Investor: {geld} für dich. Er mag keine Niederlagen."
  ],
  investorOut: [
    "Der Investor ist raus. Wir sind wieder {profil}, und das Geld wird knapper."
  ],
  neglect: [
    "Geld ist da und die Mannschaft wird trotzdem schlechter. Das merke ich mir.",
    "Du sitzt auf dem Budget wie ein Huhn auf dem Ei. Ich will eine bessere Mannschaft."
  ],
  ambition: [
    "Wir sind größer geworden. Meine Ansprüche auch.",
    "Früher war ich mit weniger zufrieden. Früher ist vorbei."
  ],
  raisedGoal: [
    "Ich hab's gelesen. Dann ist das Ziel ab heute Platz {soll}.",
    "Starke Worte. Platz {soll}, ich nehm dich beim Wort."
  ],

  jobLeak: [
    "Du hast dich bei {verein} beworben? Ich lese das im Internet?!",
    "{verein}, soso. Meine Laune ist im Keller, nur dass du es weißt."
  ],

  // ---------- Sportchef ----------
  offer: [
    "{verein} will {name}. Sie bieten {geld}.",
    "{geld} für {name}, sagt {verein}. Was sagst du?",
    "Anruf von {verein}: {geld} für {name}. Zeit bis Spieltag {bis}.",
    "{verein} meint es ernst mit {name}: {geld}.",
    "Hab {verein} in der Leitung. {geld} für {name}. Soll ich auflegen?"
  ],
  offerPoach: [
    "{verein} will uns {name} wegschnappen. {geld} liegen auf dem Tisch.",
    "Die Großen kreisen: {verein} bietet {geld} für {name}."
  ],
  offerYes: [
    "Erledigt. {name} packt schon.",
    "Verkauft. {name} ist weg, das Geld ist da."
  ],
  offerNo: [
    "Lass ich abblitzen.",
    "Gut. Ich sag's ihnen freundlich.",
    "Hab ich mir gedacht. Abgesagt."
  ],
  talkRival: [
    "{name} ist weg. {verein} war schneller.",
    "Zu lange gewartet: {name} unterschreibt bei {verein}."
  ],
  talkLate: [
    "Das Fax für {name} kam vierzehn Minuten zu spät. Kein Witz.",
    "Frist verpasst, {name} bleibt, wo er ist. Ich könnte schreien."
  ],
  contracts: [
    "{n} Verträge laufen aus. Der wichtigste: {name}.",
    "Tun wir nichts, sind im Sommer {n} Mann weg. Allen voran {name}."
  ],
  contractOne: [
    "{name} hat nur noch bis zum Sommer Vertrag.",
    "Nach der Saison ist {name} ablösefrei. Wollen wir das?"
  ],
  loanOption: [
    "Kaufoption für {name}: {geld}. Gilt nur bis Saisonende.",
    "Wenn wir {name} behalten wollen, dann jetzt: {geld}."
  ],
  windowClosed: [
    "Fenster ist zu. Was jetzt da ist, muss reichen.",
    "Markt ist dicht. Ab jetzt wird trainiert."
  ],
  gone: [
    "Ablösefrei weg: {liste}.",
    "Verträge ausgelaufen, Spinde leer: {liste}."
  ],
  loansBack: [
    "Aus der Leihe zurück: {liste}.",
    "{liste}: wieder da, Koffer stehen noch im Flur."
  ],
  refill: [
    "Der Kader war zu klein für ein Trainingsspiel. Hab ablösefrei geholt: {liste}.",
    "Wir hatten keine 20 Mann mehr. Neu da, ablösefrei: {liste}."
  ],
  sellOn: [
    "Geld aus dem Nichts: {verein} holt {name} für {geld}. {anteil} davon sind unsere.",
    "Weißt du noch, {name}? Geht für {geld} zu {verein}, wir kassieren {anteil} mit."
  ],

  // ---------- Co-Trainer ----------
  ideaDone: [
    "{idee} sitzt. Endlich laufen sie die richtigen Wege.",
    "Im Training hat es klick gemacht. {idee} sitzt."
  ],
  red: [
    "{name} fliegt vom Platz und fehlt {spiele}. Runden läuft er trotzdem.",
    "Rot für {name}, {spiele} Pause. Die Mannschaftskasse freut sich.",
    "{name} sieht glatt Rot, {spiele} weg. Das kläre ich mit ihm unter vier Augen."
  ],
  yellowRed: [
    "Gelb-Rot für {name}. Nächstes Spiel: Tribüne.",
    "{name} holt sich die dümmste Gelb-Rote des Jahres. Beim nächsten Mal schaut er zu."
  ],
  fifthYellow: [
    "Fünfte Gelbe für {name}. Nächstes Spiel ohne ihn.",
    "{name} hat die fünfte Gelbe. Immerhin mal ein freies Wochenende.",
    "{name} hat's geschafft: Gelb Nummer fünf. Einmal aussetzen.",
    "Nächstes Mal ohne {name}, fünfte Gelbe. Meckern lohnt sich nicht."
  ],
  tired: [
    "{liste} laufen auf dem Zahnfleisch.",
    "{liste} sind platt. Die stehen im Training nur noch rum.",
    "Schwere Beine bei {liste}. Die brauchen eine Pause.",
    "{liste} haben nach dem Abpfiff Eis bestellt. Viel Eis."
  ],
  tiredRotate: [
    "Gut, ich wechsle durch. Die Bank brennt eh.",
    "Mach ich. Wer müde ist, sitzt."
  ],
  tiredRest: [
    "Zwei Tage frei sind raus. Fürs nächste Spiel fehlt uns dafür das Abschlusstraining.",
    "Die Jungs jubeln. Taktik fällt diese Woche aus."
  ],
  camp: [
    "Vorbereitung steht an. Wohin mit der Bande?",
    "Trainingslager? Die Jungs fragen schon."
  ],
  campDone: [
    "Gebucht. Laufschuhe sind Pflicht, Badehose ist Privatsache.",
    "Alles klar. Zwei Einheiten am Tag, keine Klagen."
  ],
  campHome: [
    "Dann eben Waldlauf.",
    "Auch recht. Hier ist der Rasen am schönsten."
  ],
  retrained: [
    "{name} kann jetzt auch {pos}.",
    "{name} als {pos}? Sieht aus, als hätte er nie was anderes gespielt."
  ],
  cupDraw: [
    "{runde}: {gegner}, {ort}.",
    "Los ist da. {runde} gegen {gegner}, {ort}.",
    "Nächster Halt {runde}: {gegner}, {ort}."
  ],
  cupDrawHard: [
    "Ausgerechnet {gegner}. {runde}, {ort}.",
    "{runde}: {gegner}, {ort}. Schlimmer ging's nicht."
  ],
  cupDrawEasy: [
    "{runde}: {gegner}, {ort}. Alles andere als Weiterkommen wäre peinlich.",
    "{gegner} {imRunde}, {ort}. Bitte noch keine Interviews zum Finale."
  ],

  newPhone: [
    "Neues Handy, neue Zeiten. Ab jetzt melden wir uns alle hier."
  ],

  // ---------- Kapitaen ----------
  runInCalm: [
    "Fünf Spiele noch. Es geht um {ziel}, und hier schläft jeder gut.",
    "Endspurt um {ziel}. Die Alten haben die Kabine im Griff."
  ],
  runInShaky: [
    "Es geht um {ziel}, und ein paar Jungs kriegen nichts mehr runter. Stell die Routiniers auf.",
    "Fünf Spiele noch, und den Jungen zittern die Knie. Wir brauchen welche, die das kennen."
  ],
  runInFight: [
    "Fünf Spiele ums Überleben. Ab jetzt rennt jeder für zwei.",
    "Keiner will runter. Heute haben alle freiwillig eine Einheit drangehängt."
  ],
  touchOver: [
    "{name} lacht wieder im Training. Die Pause hat ihm gutgetan.",
    "Stell {name} wieder auf. Der Kopf ist frei.",
    "{name} hat heute im Training dreimal getroffen und nicht mal gejubelt. Der ist wieder da."
  ],
  touchBack: [
    "Sag ich ihm. Er grinst schon.",
    "Auf den Satz wartet er seit drei Spielen."
  ],
  touchWait: [
    "Okay. Er sitzt schon in der ersten Reihe und zappelt.",
    "Verstanden. Ich halte ihn bei Laune."
  ],
  bogeyBorn: [
    "{n} Spiele gegen {gegner}, kein Sieg. Den Jungs werden schon im Bus die Beine schwer.",
    "Schon wieder {gegner}. {n} Mal nicht gewonnen, langsam glaubt die Kabine an einen Fluch."
  ],
  unhappy: [
    "{name} redet mit keinem mehr.",
    "{name} sitzt in der Kabine und starrt die Wand an. Der will spielen.",
    "Kümmer dich um {name}. Der zieht die anderen runter.",
    "{name} hat gestern seinen Spind getreten. Dreimal."
  ],
  benched: [
    "{name} fragt, warum er nie spielt. Ich hatte keine Antwort.",
    "{name} sagt, er ist zu gut für die Bank. Halb recht hat er.",
    "{name} zählt laut mit, wie oft er sitzt. Nervt langsam alle.",
    "{name} kommt als Erster und geht als Letzter. Gib ihm mal ein Spiel."
  ],
  unhappyPlay: [
    "Sag ich ihm. Aber halt dich dran.",
    "Das wollte er hören."
  ],
  unhappyWork: [
    "Richte ich aus. Begeistert wird er nicht sein.",
    "Okay. Dann schmollt er eben beim Laufen."
  ],
  unhappyGo: [
    "Autsch. Ich sag's ihm schonend.",
    "Dann war's das wohl. Schade eigentlich."
  ],
  vowKept: [
    "{name} grüßt wieder. Gut gemacht.",
    "{name} hat heute sogar die Bälle eingesammelt. Freiwillig."
  ],
  losing: [
    "{n} Pleiten am Stück. In der Kabine hörst du die Dusche tropfen.",
    "Wir müssen reden, Trainer. {n} Niederlagen, und keiner macht mehr Witze."
  ],

  // ---------- Spieler ----------
  promiseStamm: [
    "Stammplatz, hast du gesagt.",
    "Ich sitze öfter als unser Zeugwart. Das war anders abgemacht."
  ],
  promiseOther: [
    "So war das nicht abgemacht.",
    "Mein Berater fragt, wo die versprochenen Minuten bleiben."
  ],
  vowBroken: [
    "Nächstes Spiel, hast du gesagt. Welches denn?",
    "Hab verstanden. Dein Wort gilt bis Freitag."
  ],
  moveDenied: [
    "{verein} ruft nur einmal an. Danke für nichts.",
    "Du hättest mich wenigstens fragen können. {verein}!"
  ],

  // ---------- Doc ----------
  injury: [
    "{name}, {was}. {dauer}.",
    "MRT ist da: {was} bei {name}. {dauer} Pause.",
    "{was} bei {name}. {dauer}, vorher fass ich mit ihm nichts an.",
    "Schlechte Nachricht: {name}, {was}. {dauer}.",
    "{name} liegt auf meiner Bank. {was}, {dauer}.",
    "Ich hab {name} nach Hause geschickt. {was}. {dauer}."
  ],
  injuries: [
    "Volles Wartezimmer: {liste}.",
    "Mein Bus ist voll: {liste}.",
    "Kein guter Tag. {liste}.",
    "Ich brauche mehr Eis. {liste}."
  ],
  fit: [
    "{name} ist wieder fit. Nicht gleich übertreiben, ja?",
    "Grünes Licht für {name}.",
    "{name} kann wieder. Und er will auch.",
    "{name} ist raus aus der Reha. Viel Spaß mit ihm."
  ],

  // ---------- Jugendtrainer ----------
  youthReady: [
    "{name} ist zu gut für uns. Nimm ihn hoch.",
    "{name} ({alter}) hat heute allein die halbe Abwehr stehen lassen. Der gehört zu dir."
  ],
  youthWants: [
    "{name} ({alter}) will einen Profivertrag. Sonst ist er im Sommer weg.",
    "Bei {name} klingelt dauernd das Telefon. Gib ihm einen Profivertrag oder er geht."
  ],
  youthUp: [
    "Er weint. Vor Freude.",
    "Endlich. Seine Mutter hat schon dreimal angerufen."
  ],
  youthWait: [
    "Sag ich ihm. Ewig wartet der nicht.",
    "Okay. Leicht wird das Gespräch nicht."
  ],
  youthLeft: [
    "{name} ist weg, {verein} gibt ihm den Profivertrag. Uns bleiben {geld}.",
    "{name} hat bei {verein} unterschrieben. {geld} Entschädigung, mehr nicht."
  ],
  youthBoom: [
    "{name} hat einen Sprung gemacht. Merk dir den Namen.",
    "Über den Sommer ist {name} explodiert. Den will bald jeder."
  ],
  youthStall: [
    "{name} tritt auf der Stelle. Das große Versprechen war das wohl nicht.",
    "Bei {name} geht es nicht weiter. Tut mir weh, das zu schreiben."
  ],
  youthTitle: [
    "MEISTER! {liga}! Die Kabine steht unter Wasser.",
    "Wir haben die {liga} gewonnen. {geld} Prämie, der Döner geht auf dich."
  ],
  youthCup: [
    "Youth League, {runde}: {erg} gegen {gegner}. Weiter!",
    "{erg} gegen {gegner}, {imRunde} durch. Die Jungs singen noch."
  ],
  youthCupOut: [
    "Youth League, {runde}: {erg} gegen {gegner}. Raus. Ein paar haben geheult.",
    "Schluss {imRunde}, {erg} gegen {gegner}. Kopf hoch, sag ich."
  ],
  trial: [
    "{name} war zum Probetraining da: {eindruck}. Potenzial {lo} bis {hi}.",
    "Probetraining {name}: {eindruck}. Ich sehe ihn bei {lo} bis {hi}."
  ],

  // ---------- Scout ----------
  talent: [
    "{name}, {alter}, {pos}. Den musst du sehen.",
    "Regen, 30 Zuschauer, ein Talent: {name}, {alter}.",
    "Hab einen gefunden. {name}, {alter}, {pos}. Sag keinem was."
  ],

  // ---------- Kurve ----------
  bogeyBroken: [
    "DER FLUCH IST WEG! {n} Spiele nichts gegen {gegner}, und dann das.",
    "{gegner} geschlagen! Nach {n} Spielen! Ich singe seit einer Stunde."
  ],
  videoRobbed: [
    "Das war ein Tor. Da kann der Keller zehn Linien ziehen.",
    "Ich habe gejubelt, umarmt, Bier verschüttet. Und dann war es Abseits. Eine Schuhspitze!",
    "Der Schiri fasst sich ans Ohr, und ich weiß, der Tag ist gelaufen."
  ],
  videoLucky: [
    "Die lagen sich schon in den Armen. Danke, Keller, heute mag ich dich.",
    "Deren Tor zählt nicht. Nächstes Mal trifft es wieder uns.",
    "Ab heute bin ich für den Videobeweis. Bis Samstag."
  ],
  formJoker: [
    "Wann spielt {name} endlich von Anfang an?",
    "{name} kommt rein und alles wird gut. Stell ihn auf!",
    "Der ganze Block hat {name} gerufen. Hast du's gehört?"
  ],
  jokerYes: [
    "Ich hole mir gleich das Trikot mit seinem Namen.",
    "Geht doch. Ich sag's dem Block."
  ],
  jokerNo: [
    "Dann rufen wir eben noch lauter.",
    "Schade. Wir haben schon ein Lied für ihn."
  ],
  derbyWin: [
    "DERBYSIEGER! Heute zahlt keiner sein Bier selbst.",
    "{derby} gewonnen. Wir sind heiser und glücklich.",
    "{gegner} geschlagen. Montag gehe ich mit Schal ins Büro."
  ],
  derbyLoss: [
    "Im Derby. Gegen {gegner}. Schämt euch.",
    "{derby} verloren. Montag im Büro wird die Hölle.",
    "Wir haben 90 Minuten gesungen. Und ihr?"
  ],
  derbyDraw: [
    "Unentschieden im Derby. Fühlt sich an wie Tee ohne Rum.",
    "Punkt gegen {gegner}. Freuen kann sich da keiner."
  ],
  winStreak: [
    "{n} Siege am Stück! Sogar der Wurstverkäufer lächelt.",
    "{n} Siege in Folge. Keiner wäscht mehr seine Glückssocken.",
    "{n} Siege nacheinander. Wer das getippt hat, ist jetzt reich."
  ],
  plainWin: [
    "Drei Punkte. Mehr will ich samstags gar nicht.",
    "Gewonnen, Sonne, Bier. Läuft.",
    "Schön war's nicht. Fragt am Montag keiner mehr.",
    "Heimweg mit Dauergrinsen.",
    "Drei Punkte im Sack. Weiter geht's.",
    "Für solche Tage stehe ich im Regen.",
    "Keine Stimme mehr. War's wert.",
    "Siehst du, geht doch."
  ],
  plainDraw: [
    "Ein Punkt. Weder Fisch noch Fleisch.",
    "Remis. Meine Bratwurst war besser als das Spiel.",
    "Unentschieden. Ich hatte mehr erwartet. Du hoffentlich auch."
  ],
  plainLoss: [
    "Verloren. Ich rede erst morgen wieder.",
    "Nullkommanull Punkte, dafür nasse Füße.",
    "Kopf hoch. Nächstes Mal sind wir wieder da. Ihr hoffentlich auch.",
    "Dafür bin ich früh aufgestanden."
  ],
  bigWin: [
    "{erg}! Das Ergebnis lass ich mir rahmen.",
    "{erg}! Kann das bitte jede Woche so sein?",
    "{erg}. Die waren froh, als es vorbei war."
  ],
  bigLoss: [
    "{erg}. Wer zahlt uns die Fahrkarte zurück?",
    "{erg}. Wir standen noch eine Stunde da und haben geschwiegen."
  ],
  giantKilled: [
    "{gegner} geschlagen! Das glaubt mir zu Hause keiner.",
    "Wir haben {gegner} weggehauen. Wir!"
  ],
  cupShame: [
    "Raus gegen {gegner}. Gegen {gegner}!",
    "Pokal-Aus gegen {gegner}. Ich schalte mein Handy bis Montag aus."
  ],
  cupOut: [
    "Raus {imRunde}. Bleibt die Liga.",
    "Pokal ist vorbei. {gegner} war besser. So, jetzt ist es raus.",
    "Aus {imRunde}. Das Bier war schon bezahlt."
  ],
  cupFinalLost: [
    "Finale verloren. {gegner} hat den Pott, wir haben den Kater.",
    "Bis ins Finale, und dann das. {gegner} feiert, wir falten die Fahnen."
  ],
  euroFinalLost: [
    "Finale verloren, gegen {gegner}. Ich war noch nie so stolz und so traurig.",
    "Zweiter in Europa. Der Flug nach Hause war sehr still."
  ],
  euroOut: [
    "Aus gegen {gegner}. Europa, wir kommen wieder.",
    "Schluss in Europa. Die Flüge waren trotzdem jeden Cent wert."
  ],
  euroOutLeague: [
    "Platz {platz} in der Ligaphase, Europa ist vorbei. Schade um die Urlaubstage."
  ],
  legend: [
    "{name} kriegt ein eigenes Banner. {spiele} Spiele für uns, den vergisst hier keiner.",
    "{spiele} Spiele, {tore} Tore: {name} gehört in die Ruhmeshalle."
  ],
  heroSold: [
    "{name} verkauft? Ernsthaft? Das war unser Mann.",
    "Ohne {name} ist das nicht mein Verein. Bis Samstag bin ich beleidigt."
  ],
  bigSigning: [
    "{name}! Endlich einer, für den man sich ein Trikot kauft.",
    "{name} zu uns? Ich hab zweimal nachgelesen."
  ],
  heroRetires: [
    "{name} hört auf. {spiele} Spiele für uns. Ich hab was im Auge.",
    "Karriereende von {name}. {spiele} Mal hat er sich für uns zerrissen."
  ],
  retires: [
    "{name} hängt mit {alter} die Schuhe an den Nagel. Mach's gut!",
    "{name} hört auf. {alter} ist ja auch ein Alter."
  ],
  homeHero: [
    "DU BIST WIEDER DA! Wir haben dein altes Banner gebügelt."
  ],
  homeSkeptic: [
    "Du schon wieder. Letztes Mal ging das nicht gut aus."
  ],
  homeBack: [
    "Willkommen zurück. Dein Stammplatz an der Bande ist noch warm."
  ],
  championLow: [
    "MEISTER der {liga}! Und nächstes Jahr kommen die Großen zu uns!"
  ],
  champion: [
    "MEISTER! Heute schläft hier keiner.",
    "MEISTER! MEISTER! MEISTER! Sorry, Feststelltaste."
  ],
  cupWin: [
    "POKALSIEGER! Der Pott ist da, das Bier ist alle.",
    "Wir haben den Pokal. Wir haben den verdammten Pokal!"
  ],
  superWin: [
    "{name} gewonnen. Zählt eigentlich nicht. Uns doch egal.",
    "Der erste Pott der Saison. {name}, nehmen wir."
  ],
  superLoss: [
    "{name} verloren. War eh nur ein besseres Testspiel.",
  ],
  euroWin: [
    "{wettbewerb}. Gewonnen. Wir. Ich brauche einen Stuhl."
  ],
  promoted: [
    "AUFSTIEG! Rathausbalkon, sofort!",
    "Nie mehr {liga}! Der Zaun hat nicht gehalten, sorry."
  ],
  relegated: [
    "Abgestiegen. Wir kommen trotzdem. Verdient habt ihr es nicht.",
    "{liga}. Zum Glück kennen wir die Kneipen da noch."
  ],

  // ---------- Ticker ----------
  halfSeason: [
    "Halbzeit der Saison: {oben} auf Platz {x}, {unten} auf Platz {y}. Getippt hat das keiner.",
    "Verkehrte Welt zur Winterpause: {oben} auf Platz {x}, {unten} auf Platz {y}."
  ],
  halfSeasonUp: [
    "{oben} überwintert auf Platz {x}. Getippt hat das keiner.",
    "Winterpause, und {oben} steht auf Platz {x}. Nein, die Tabelle hängt richtig herum."
  ],
  halfSeasonDown: [
    "{unten} überwintert auf Platz {y}. Geplant war das anders.",
    "Winterpause, und {unten} steht auf Platz {y}. Die Weihnachtsfeier fällt klein aus."
  ],
  // Lauf und Seuche (spells.js)
  spell_trainer: [
    "{verein} rennt wieder. Der neue Trainer {trainer} lässt keinen stehen.",
    "Neuer Trainer, neue Mannschaft: {verein} ist unter {trainer} nicht wiederzuerkennen.",
    "Seit {trainer} da ist, gewinnt {verein} sogar die Zweikämpfe im Training."
  ],
  spell_teenager: [
    "{name} ist {alter} und schießt {verein} gerade durch die Liga.",
    "{verein} hat {name}, {alter} Jahre alt. Die Abwehrreihen müssen noch googeln."
  ],
  spell_torwart: [
    "{name} hält bei {verein} gerade alles. Vermutlich auch die Tür auf.",
    "An {name} kommt keiner vorbei. {verein} reicht ein Tor zum Sieg."
  ],
  spell_eingespielt: [
    "{verein} spielt immer mit derselben Elf. Die finden sich im Dunkeln.",
    "Bei {verein} sitzt jeder Laufweg. Umbauen müssen da nur die Gegner."
  ],
  spell_ausgeruht: [
    "{verein} hat unter der Woche frei, und das sieht man am Samstag.",
    "Kein Europapokal, frische Beine: {verein} rennt gerade allen davon."
  ],
  spell_praemien: [
    "Der Investor von {verein} hat die Prämien verdoppelt. Seitdem wird gerannt.",
    "Bei {verein} gibt es neuerdings doppelte Prämien. Die Tabelle hat es gemerkt."
  ],
  spell_europa: [
    "{verein} spielt alle drei Tage, und so sehen die Beine auch aus.",
    "Drei Wettbewerbe, eine Mannschaft: {verein} geht die Luft aus."
  ],
  spell_investor: [
    "Der Investor von {verein} will die Aufstellung mitbestimmen. So spielen sie auch.",
    "Der Investor von {verein} redet mit der Zeitung, aber nicht mit dem Trainer."
  ],
  spell_kabine: [
    "Bei {verein} wird in zwei Schichten geduscht. Die Kabine ist gespalten.",
    "Krach bei {verein}: Trainer und Kapitän reden nur noch per Zettel."
  ],
  spell_lazarett: [
    "{verein} hat acht Verletzte. Der Zeugwart macht sich schon warm.",
    "Acht Mann im Lazarett: {verein} kriegt die Bank nicht mehr voll."
  ],
  spell_sturm: [
    "{name} trifft für {verein} gerade nicht mal das Stadion.",
    "{verein} hat das Toreschießen verlernt, allen voran {name}."
  ],
  spell_umbruch: [
    "Halbe Mannschaft neu: Bei {verein} spielen sie noch mit Namensschildern.",
    "{verein} hat im Sommer alles umgekrempelt. Jetzt sucht jeder seinen Nebenmann."
  ],
  spell_abgang: [
    "{name} will weg, und bei {verein} redet keiner mehr über Fußball.",
    "Wechseltheater um {name}: {verein} spielt, als wäre er schon fort."
  ],
  spellUpOver: [
    "Der Lauf von {verein} ist vorbei.",
    "{verein} kann doch noch verlieren.",
    "Bei {verein} ist die Luft raus."
  ],
  spellDownOver: [
    "{verein} kann wieder gewinnen.",
    "Aufatmen bei {verein}: Die Seuche ist vorbei.",
    "{verein} hat sich gefangen."
  ],
  upset: [
    "{s} schlägt {v} {erg}.",
    "Überraschung: {s} gewinnt {erg} gegen {v}.",
    "{v} blamiert sich. {s} gewinnt {erg}.",
    "{s} ärgert {v}: {erg}.",
    "Damit hat keiner gerechnet: {s} schlägt {v} {erg}."
  ],
  newLeader: [
    "{name} ist neuer Tabellenführer.",
    "Wechsel an der Spitze: {name} ist Erster."
  ],

  // ---------- Boulevard ----------
  formDry: [
    "{name}: {n} Spiele, kein Tor. Wie lange schauen Sie sich das an?",
    "{n} Spiele ohne Treffer. Kennt {name} den Weg zum Tor noch?",
    "{name} trifft seit {n} Spielen nur noch die Bande. Bleibt er drin?"
  ],
  formPoor: [
    "Note {note} im Schnitt. {name} bettelt um eine Pause, sehen Sie das auch?",
    "{name} spielt, als hätte er links und rechts vertauscht. Note {note} im Schnitt.",
    "Wir geben {name} im Schnitt eine {note}. Und Sie?"
  ],
  formTrust: [
    "Treu wie ein alter Vereinsschal. Das drucken wir.",
    "Mutig. Nächstes Spiel schauen wir ganz genau hin."
  ],
  formBenched: [
    "Klare Kante. Das wird die Überschrift.",
    "Auf die Bank, ohne Umweg. Notiert."
  ],
  askFluch: [
    "{n} Spiele ohne Sieg gegen {gegner}. Ist das ein Fluch?",
    "{gegner} liegt Ihnen nicht. Haben Sie Angst?"
  ],
  askDerby: [
    "Derby gegen {gegner}. Ihre Ansage an die Fans?",
    "{derby}. Wer gewinnt?"
  ],
  askTop: [
    "Nächster Gegner: {gegner}. Zittern Ihnen die Knie?",
    "{gegner} ist Favorit, sagen alle. Sie auch?"
  ],
  askPokal: [
    "{runde} gegen {gegner}. Riechen Sie schon das Finale?",
    "Pokal, {runde}, {gegner}. Ist da mehr drin?"
  ],
  askSpitze: [
    "Platz {platz}. Reden wir jetzt über ganz oben?",
    "Platz {platz}, und keiner redet vom Titel. Sie?"
  ],
  askKeller: [
    "Platz {platz}. Steigen Sie ab?",
    "Platz {platz}. Haben Sie schon einen Plan für die {liga}?"
  ],
  claimBold: [
    "Das drucken wir. Groß.",
    "Danke. Seite eins ist voll.",
    "Schön laut. Wir kommen darauf zurück."
  ],
  claimBoring: [
    "Er redet wie ein Steuerberater.",
    "Mein Diktiergerät ist eingeschlafen.",
    "Kommt auf Seite 14, unter das Wetter."
  ],
  claimKept: [
    "„{zitat}“ Und dann macht er das auch noch. Hut ab.",
    "Große Klappe, große Leistung."
  ],
  claimBroken: [
    "„{zitat}“ Der Lacher des Wochenendes.",
    "Große Klappe, nichts dahinter. Danke für die Schlagzeile."
  ],

  // ---------- Berater ----------
  jobCalls: [
    "Mein Telefon glüht: {liste}. Hör sie dir an.",
    "{liste} wollen dich. Ich würde wenigstens rangehen."
  ],
  jobCall: [
    "{verein} will dich. Ich würde zuhören.",
    "Anruf von {verein}. Die meinen es ernst."
  ],
  followers: [
    "{liste} würden mit dir gehen. Stehen auf dem Transfermarkt, für dich billiger."
  ],
  repUp: [
    "Dein Name zieht. Beim nächsten Vertrag reden wir anders.",
    "Man redet über dich. Zum ersten Mal nur Gutes."
  ],
  repDown: [
    "Deine Aktien fallen. Ein paar Siege wären gut.",
    "Bei mir ruft gerade keiner an. Nur dass du es weißt."
  ]
};

// Was der Doc feststellt, nach Ausfallzeit in Spieltagen.
const DIAGNOSES = {
  1: ["Pferdekuss", "Prellung"],
  2: ["Zerrung", "Knöchel umgeknickt", "Pferdekuss", "Magen-Darm"],
  3: ["Muskelfaser", "Adduktoren", "Kapsel"],
  4: ["Muskelbündel", "Innenband", "Gehirnerschütterung"],
  5: ["Außenband", "Mittelhand gebrochen", "Rippe gebrochen"]
};
