// ============================================
// GAME-LOOP.JS - Terminplan und Ablauf eines Spieltags
// ============================================
// Teil der aufgeteilten Spiellogik. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

// Bricht ein Spieltag mit einem Fehler ab, gilt wieder der Stand davor.
// Frueher blieb ein halber Spieltag stehen und wurde gespeichert.
let stateBefore = null;

function undoBrokenRun(e){
  console.error("Abgebrochen:", e);
  gameState = JSON.parse(stateBefore);
  phoneQueue = [];
  renderAll(gameState);
  showToast("Da ging etwas schief. Alles steht wieder wie vorher.", "error");
}

function handleSimulateMatchday(){
  if(gameState.board && gameState.board.dismissed){
    showToast("Du bist entlassen.", "error");
    return;
  }
  if(gameState.seasonEnded){
    showToast("Saison beendet.", "info");
    return;
  }

  const btn = document.getElementById("simulateBtn");
  if(btn){
    btn.disabled = true;
    btn.dataset.originalText = btn.textContent;
    btn.textContent = "Läuft …";
  }

  setTimeout(() => {
    // Ohne finally bliebe der Knopf nach einem Fehler dauerhaft gesperrt.
    holdModals();
    let aufgeschoben = false;
    stateBefore = JSON.stringify(gameState);
    try {
      aufgeschoben = runNextEvent() === "deferred";
    } catch(e) {
      undoBrokenRun(e);
    } finally {
      // Im Live-Fenster schliesst completeDeferredMatchday nach dem Abpfiff ab.
      if(!aufgeschoben) completeDeferredMatchday();
    }
  }, 550);
}

function completeDeferredMatchday(){
  stateBefore = null;
  autoSave();
  releaseModals();
  const btn = document.getElementById("simulateBtn");
  if(btn){
    btn.disabled = false;
    btn.textContent = getNextEventLabel();
  }
}

// Pokalrunden liegen zwischen den Ligaspieltagen und werden einzeln
// angestossen, solange der eigene Verein dabei ist. Ein Klick = ein Termin,
// nicht mehrere Spiele auf einmal.
function getNextEvent(gameState){
  if(gameState.seasonEnded) return { type: "seasonEnd" };
  const upcomingDay = gameState.matchday + 1;

  // Supercups eroeffnen die Saison.
  const sc = getPendingOwnSupercup(gameState);
  if(sc) return { type: "supercup", label: sc.name, beforeMatchday: upcomingDay };

  const cup = gameState.cup;
  if(cup && cup.active && getCupTriggerMatchdays(gameState)[cup.round] === upcomingDay && getOwnCupPair(gameState)){
    return { type: "cup", label: CUP_ROUND_LABELS[cup.round] || `Runde ${cup.round + 1}`, beforeMatchday: upcomingDay };
  }

  const euEvent = getUefaEvent(gameState);
  if(euEvent){
    return { type: "europe", label: euEvent.label, comp: euEvent.comp, beforeMatchday: upcomingDay };
  }

  return { type: "league", matchday: upcomingDay };
}

function getNextEventLabel(){
  const evt = getNextEvent(gameState);
  if(evt.type === "supercup") return `${evt.label} spielen`;
  if(evt.type === "cup") return `${getCountryConfig(getOwnCountry(gameState)).cupShort}: ${evt.label} spielen`;
  if(evt.type === "europe") return `${evt.label} spielen`;
  if(evt.type === "seasonEnd") return "Saison beendet";
  return `Spieltag ${evt.matchday} spielen`;
}

function runNextEvent(){
  const evt = getNextEvent(gameState);

  // Ohne diese Sperre laeuft eine beendete Saison in runMatchdaySimulation
  // durch und finishSeason wird ein zweites Mal ausgefuehrt — dabei wird der
  // Auf-/Abstieg erneut abgewickelt und die Ligapools geraten durcheinander.
  if(evt.type === "seasonEnd"){
    showToast("Saison beendet.", "info");
    return;
  }

  ensureTouches(gameState);
  const anstehend = getOwnMatchSpec(gameState, evt);
  // Live-Fenster: abgerechnet wird erst nach dem Abpfiff.
  if(anstehend && isLiveEnabled()){
    startLiveMatch(createOwnMatch(gameState, anstehend), spiel => settleEvent(evt, spiel));
    return "deferred";
  }
  const bericht = settleEvent(evt, anstehend ? playOwnMatch(gameState, anstehend) : null);
  if(bericht) presentMatch(bericht);
}

// Rechnet einen Termin ab. spiel: Ergebnis des eigenen Spiels aus own-match.js,
// null nur nach dem letzten Spieltag. Liefert die Angaben fuer den Spielbericht.
function settleEvent(evt, spiel){
  const bericht = withPhone(() => {
    if(spiel) practiceIdea(gameState);
    const b = evt.type === "supercup" ? settleSupercup(spiel) : evt.type === "cup" ? settleCupRound(spiel)
      : evt.type === "europe" ? settleUefaDate(spiel) : runMatchdaySimulation(spiel);
    if(spiel) noteDuel(gameState, getOpponentName(gameState, spiel), spiel);
    askForClaim(gameState);
    return b;
  });
  if(!isBatchRunning()) renderAll(gameState);
  return bericht;
}

function settleSupercup(spiel){
  const sc = playSupercup(gameState, getPendingOwnSupercup(gameState), spiel);
  playBackgroundSupercups(gameState);
  const grades = applyMatchLoad(spiel);
  return createMatchReport(spiel, { grades, summaryLine: sc.winner === gameState.clubName ? "Titel!" : "" });
}

function settleCupRound(spiel){
  const cupResult = simulateCupRound(gameState, spiel), m = cupResult.ownMatch, weiter = m.winner === gameState.clubName;
  settleClaim(gameState, "cup", getOpponentName(gameState, spiel), weiter ? "win" : "loss");
  processCupResult(cupResult);
  const grades = applyMatchLoad(spiel);
  advanceUefaBackground(gameState);
  return createMatchReport(spiel, { grades,
    summaryLine: (weiter ? (cupResult.champion ? "Pokalsieger!" : "Weiter") : "Ausgeschieden")
      + (m.pens ? ` · i.E. ${m.pens.home}:${m.pens.away}` : m.extraTime ? " · n.V." : "") });
}

// Pokalrunden ohne eigenes Spiel laufen mit dem naechsten Spieltag mit.
function playBackgroundCup(gameState){
  const cup = gameState.cup, tage = getCupTriggerMatchdays(gameState);
  while(cup && cup.active && tage[cup.round] <= gameState.matchday + 1 && !getOwnCupPair(gameState)){
    const r = simulateCupRound(gameState);
    if(r) processCupResult(r);
  }
}

function settleUefaDate(spiel){
  const r = playUefaDate(gameState, spiel);
  advanceUefaBackground(gameState);
  const cfg = UEFA_COMPS[r.comp], tie = r.match.tie;
  const grades = applyMatchLoad(spiel);
  const eigenA = tie && tie.a === gameState.clubName;
  const gesamt = tie && tie.aggA != null ? `Gesamt ${eigenA ? tie.aggA : tie.aggB}:${eigenA ? tie.aggB : tie.aggA}` : "";
  return createMatchReport(spiel, { grades,
    otherResults: r.others, tablePosition: r.tablePosition,
    tableLabel: r.stage.type === "league" ? `${cfg.short}-Ligaphase` : null,
    summaryLine: [tie && tie.winner ? (tie.winner === gameState.clubName ? "Weiter" : "Ausgeschieden") : "", gesamt].filter(Boolean).join(" · ")
  });
}

// Angaben fuer den Spielbericht (ui-match.js).
function createMatchReport(spiel, extra){
  return Object.assign({ clubName: gameState.clubName, label: spiel.label, note: spiel.note, home: spiel.home, away: spiel.away,
    homeGoals: spiel.homeGoals, awayGoals: spiel.awayGoals, extraTime: spiel.extraTime, pens: spiel.pens, video: spiel.video,
    events: spiel.events, stats: spiel.stats, subs: spiel.subs }, extra);
}

function getOwnTablePosition(gameState){
  if(!gameState.teams) return null;
  const idx = getSortedStandings(gameState.teams).findIndex(t => t.name === gameState.clubName);
  return idx >= 0 ? idx + 1 : null;
}

// Pokalspiele zaehlen zur Belastung: Verletzungen, Platzverweise und die
// Ermuedung wirken weiter. Liefert die Noten fuer den Bericht; in die
// Saisonstatistik gehen nur Ligaspiele ein.
function applyMatchLoad(spiel){
  const day = gameState.matchday + 1;
  const grades = rateOwnPlayers(gameState.squad, spiel, teamRating(gameState.squad, day));
  noteGrades(gameState.squad, grades);
  reportInjuries(processInjuries(gameState, day, CUP_INJURY_FACTOR, spiel));
  reportCards(processCards(gameState, gameState.matchday, spiel));
  updateFatigue(gameState.squad, spiel.minutes);
  return grades;
}

// ---------- Was die Kabine meldet ----------

function reportInjuries(verletzte){
  if(!verletzte.length) return;
  const teile = verletzte.map(v => ({ name: callName(v.player), was: randChoice(DIAGNOSES[Math.min(5, v.duration)]), dauer: chatWeeks(v.duration) }));
  const w = verletzte.some(v => v.wasStarter) ? 75 : 45;
  if(teile.length === 1) ring(gameState, "doc", "injury", teile[0], { w });
  else ring(gameState, "doc", "injuries", { liste: teile.map(x => `${x.name} (${x.was}, ${x.dauer})`).join(", ") }, { w });
}

// Gelb-Rot und Rot im Pokal kosten ein Spiel, dort steht keine Sperre dabei.
function reportCards(karten){
  karten.forEach(c => {
    const werte = { name: callName(c.player), spiele: chatGames(c.ban || 1) };
    if(c.type === "red") ring(gameState, "co", "red", werte, { w: 60 });
    else if(c.type === "yellowRed") ring(gameState, "co", "yellowRed", werte, { w: 50 });
    else if(c.type === "banAccumulated") ring(gameState, "co", "fifthYellow", werte, { w: 40 });
  });
}

// Wer naechstes Spiel wieder in der Startelf steht, nachdem er verletzt war.
function reportRecovered(){
  const heute = gameState.matchday, elf = getStartingXIIds(gameState.squad, heute + 1);
  const p = gameState.squad.find(x => x.injuredUntilMatchday === heute && elf.has(x.id));
  if(p) ring(gameState, "doc", "fit", { name: callName(p) }, { w: 25 });
}

function reportTiredPlayers(){
  const muede = getStartingXI(gameState.squad, gameState.matchday + 1).filter(p => getFatiguePenalty(p) >= 1)
    .sort((a, b) => getFatiguePenalty(b) - getFatiguePenalty(a));
  if(muede.length < TIRED_MIN_PLAYERS || !mayRingAgain(gameState, "tired", TIRED_REPORT_GAP)) return;
  ring(gameState, "co", "tired", { liste: chatList(chatNames(muede.slice(0, 3))) }, { ask: ["muede", {}, gameState.matchday] });
}

// Zwei Sorten Aerger: Einer ist richtig sauer, oder ein guter Mann sitzt zu
// oft auf der Bank. Die Klage des vierten Torwarts hoert der Kapitaen allein an.
function reportUnhappyPlayers(){
  const tag = gameState.matchday, team = teamRating(gameState.squad, tag + 1);
  const moeglich = gameState.squad.filter(p => p.vow == null && !p.isOnLoan && !isUnavailable(p, tag + 1)).sort((a, b) => b.strength - a.strength);
  const melden = (p, art) => ring(gameState, "kapitaen", art, { name: callName(p) }, { ask: ["sauer", { p: p.id }, tag + 1] });
  const sauer = moeglich.find(p => getMorale(p) < MORALE_UNHAPPY_THRESHOLD && p.strength >= team - UNHAPPY_MAX_BELOW_TEAM);
  if(sauer && mayRingAgain(gameState, "unhappy", UNHAPPY_REPORT_GAP)){ melden(sauer, "unhappy"); return; }
  if(sauer || tag < BENCH_REPORT_GAP) return;
  const elf = getStartingXIIds(gameState.squad, tag + 1);
  const bank = moeglich.find(p => !elf.has(p.id) && p.pos !== "TW" && p.strength >= team - BENCH_MAX_BELOW_TEAM
    && getMorale(p) < MORALE_NEUTRAL && (p.consecutiveStarts || 0) === 0 && (p.starts || 0) < tag * BENCH_MAX_START_SHARE);
  if(bank && mayRingAgain(gameState, "bench", BENCH_REPORT_GAP)) melden(bank, "benched");
}

function reportYouthReady(){
  const p = (gameState.youthSquad || []).filter(x => x.readyAsked !== gameState.season && isReadyForPromotion(gameState, x))
    .sort((a, b) => b.strength - a.strength)[0];
  if(!p || !mayRingAgain(gameState, "youthReady", YOUTH_READY_GAP)) return;
  p.readyAsked = gameState.season;
  ring(gameState, "jugend", "youthReady", { name: callName(p), alter: p.age }, { ask: ["profi", { p: p.id }, gameState.matchday + 4] });
}

// Serien, Kantersiege und Klatschen. Zu einem normalen Ergebnis schreibt die
// Kurve nur manchmal.
function reportResult(evt){
  const tore = evt.home === gameState.clubName ? [evt.homeGoals, evt.awayGoals] : [evt.awayGoals, evt.homeGoals];
  const erg = `${tore[0]}:${tore[1]}`, gegner = evt.home === gameState.clubName ? evt.away : evt.home;
  const serie = gameState.currentWinStreak || 0, alltag = Math.random() < PLAIN_RESULT_CHANCE;
  // Ein aberkanntes Tor, das den Ausschlag gab.
  const kassiert = side => evt.match.events.some(e => e.type === "videoOff" && e.side === side);
  if(evt.result !== "win" && tore[1] - tore[0] <= 1 && kassiert("own")){ ring(gameState, "kurve", "videoRobbed", null, { w: 50 }); return; }
  if(evt.result !== "loss" && tore[0] - tore[1] <= 1 && kassiert("opp")){ ring(gameState, "kurve", "videoLucky", null, { w: 48 }); return; }
  if(evt.result === "win"){
    if(serie >= 5 && serie % 3 === 2) ring(gameState, "kurve", "winStreak", { n: chatNumber(serie) }, { w: 55 });
    else if(evt.opponentStrength - evt.ownStrength >= CLAIM_TOP_GAP + 3) ring(gameState, "kurve", "giantKilled", { gegner }, { w: 55 });
    else if(tore[0] - tore[1] >= 4) ring(gameState, "kurve", "bigWin", { erg }, { w: 45 });
    else if(alltag) ring(gameState, "kurve", "plainWin", null, { w: 12 });
    return;
  }
  if(evt.result === "draw"){
    if(alltag) ring(gameState, "kurve", "plainDraw", null, { w: 10 });
    return;
  }
  const pleiten = countLossesInARow(gameState);
  if(pleiten >= 3 && pleiten % 2 === 1) ring(gameState, "kapitaen", "losing", { n: chatNumber(pleiten) }, { w: 60 });
  else if(tore[1] - tore[0] >= 4) ring(gameState, "kurve", "bigLoss", { erg }, { w: 65 });
  else if(alltag) ring(gameState, "kurve", "plainLoss", null, { w: 14 });
}

function countLossesInARow(gs){
  const spiele = getOwnResults(gs);
  let n = 0;
  while(n < spiele.length && spiele[spiele.length - 1 - n].result === "loss") n++;
  return n;
}

// Ticker: die groesste Ueberraschung des Spieltags und der neue Erste.
function reportLeague(ergebnisse, ersterVorher){
  const staerke = Object.fromEntries(gameState.teams.map(t => [t.name, t.strength]));
  const wunder = ergebnisse.filter(e => e.homeGoals !== e.awayGoals).map(e => {
    const heim = e.homeGoals > e.awayGoals, s = heim ? e.home : e.away, v = heim ? e.away : e.home;
    return { s, v, erg: `${Math.max(e.homeGoals, e.awayGoals)}:${Math.min(e.homeGoals, e.awayGoals)}`, d: staerke[v] - staerke[s] };
  }).sort((a, b) => b.d - a.d)[0];
  if(wunder && wunder.d >= UPSET_GAP) ring(gameState, "ticker", "upset", wunder, { w: 15 + wunder.d });
  const erster = getSortedStandings(gameState.teams)[0].name;
  if(gameState.matchday > 5 && erster !== ersterVorher && erster !== gameState.clubName) ring(gameState, "ticker", "newLeader", { name: erster }, { w: 24 });
}

// spiel: Ergebnis des eigenen Ligaspiels aus own-match.js.
function runMatchdaySimulation(spiel){
  playBackgroundCup(gameState);

  // Die Jugend spielt VOR der Entwicklung, damit ihre Einsaetze in der
  // Entwicklung des Spieltags beruecksichtigt werden.
  const youthResult = gameState.youth ? simulateYouthMatchday(gameState) : null;
  const jugendSpieler = youthResult ? youthResult.appearances : new Set();
  gameState.pendingYouthAppearances = jugendSpieler;

  const platzVorher = getOwnTablePosition(gameState), ersterVorher = getSortedStandings(gameState.teams)[0].name;
  const result = simulateMatchday(gameState, spiel);
  gameState.pendingYouthAppearances = null;

  // Die anderen Ligen spielen denselben Spieltag mit.
  simulateShadowMatchday(gameState);
  // Europapokal-Termine ohne eigenes Spiel laufen im Hintergrund mit.
  if(!result.finished) advanceUefaBackground(gameState);

  developYouthSquad(gameState, gameState.matchday, jugendSpieler);
  // Akademie: Scouts, Probetrainings, Warnungen der Talente.
  advanceAcademyMatchday(gameState);

  const evt = result.events[0];
  if(!evt){
    if(result.finished) finishSeasonSafely();
    return null;
  }

  // Konferenz: die anderen Partien des Spieltags und der neue Tabellenplatz.
  evt.otherResults = getRoundFixtures(gameState.fixtures, gameState.teams.length, evt.matchday - 1)
    .filter(f => f.played && f.home !== gameState.clubName && f.away !== gameState.clubName)
    .map(f => ({ home: f.home, away: f.away, homeGoals: f.homeGoals, awayGoals: f.awayGoals }));
  evt.tablePosition = getOwnTablePosition(gameState);
  evt.tableDelta = platzVorher && evt.tablePosition && evt.matchday > 1 ? platzVorher - evt.tablePosition : 0;

  bookMatchday(gameState, getMatchBonus(evt.result, evt.ownStrength, evt.opponentStrength));
  updateMatchRecords(gameState, evt);
  gameState.currentWinStreak = evt.result === "win" ? (gameState.currentWinStreak || 0) + 1 : 0;
  if(evt.result === "win") unlockAchievement("firstWin");
  if(gameState.currentWinStreak >= 5) unlockAchievement("winStreak5");

  settleClaim(gameState, "league", getOpponentName(gameState, evt), evt.result);
  if(!applyDerbyResult(gameState, evt)) reportResult(evt);
  reportLeague(evt.otherResults, ersterVorher);

  handleDebt();
  remindExpiringContracts();
  advanceTalks(gameState).forEach(w => ring(gameState, "sportchef", w.club ? "talkRival" : "talkLate",
    { name: callName(w.player), verein: w.club }, { w: 80 }));
  const angebot = updateIncomingOffers(gameState);
  if(angebot) announceOffer(gameState, angebot);

  reportInjuries(result.injuries || []);
  reportCards(result.cards || []);
  updateSquadMorale(gameState, { result: evt.result, match: evt.match, youthAppearances: jugendSpieler });
  checkVows(gameState, evt.match.minutes);
  restTouches(gameState, evt.match.starters);
  checkYouthStarAchievement();

  if(!result.finished){
    reportRecovered();
    reportTiredPlayers();
    reportUnhappyPlayers();
    reportYouthReady();
    reportForm(gameState);
    reportRunIn(gameState);
    reportSpells(gameState);
    reportHalfSeason(gameState);
  }
  runBoardCheckpoint();
  checkCoachChanges(gameState);
  simulateAiTransfers(gameState);
  handleWindowChange();

  if(result.finished) finishSeasonSafely();

  return createMatchReport(evt.match, {
    grades: evt.grades, otherResults: evt.otherResults, tablePosition: evt.tablePosition, tableDelta: evt.tableDelta
  });
}

function handleWindowChange(){
  const morgen = gameState.matchday + 1, offen = isTransferWindowOpen(morgen), vorher = isTransferWindowOpen(gameState.matchday);
  if(offen && !vorher) openWinterWindow(gameState);
  if(!offen && vorher && gameState.matchday < getSeasonMatchdays(gameState)) ring(gameState, "sportchef", "windowClosed", null, { w: 30 });
  if(offen) maybeOfferSpecialBudget(gameState);
}

// Schulden haben Folgen: Der Vorstand verliert pro Spieltag im Minus Geduld,
// und haelt das Minus an, verkauft er selbst den wertvollsten Spieler.
function handleDebt(){
  coverDebtFromReserve(gameState);
  if(gameState.budget >= 0){ gameState.debtMatchdays = 0; return; }
  gameState.debtMatchdays = (gameState.debtMatchdays || 0) + 1;
  if(gameState.debtMatchdays === 1) ring(gameState, "praesident", "debt", { geld: chatMoney(gameState.budget) }, { must: true });
  if(gameState.board && !gameState.board.dismissed){
    gameState.board.patience = Math.max(0, gameState.board.patience - DEBT_PATIENCE_PER_MATCHDAY);
  }
  if(gameState.debtMatchdays < DEBT_FORCED_SALE_AFTER || !canSellFromSquad(gameState.squad)) return;

  const spieler = gameState.squad.filter(p => !p.isOnLoan).reduce((best, p) => p.value > best.value ? p : best);
  const verkauf = sellPlayerToPool(gameState, gameState.squad.indexOf(spieler), true);
  gameState.debtMatchdays = 0;
  ring(gameState, "praesident", "forcedSale", { name: callName(spieler), geld: chatMoney(verkauf.erloes),
    verein: spieler.clubName || "irgendwem im Ausland" }, { must: true });
}

// Rechtzeitig vor dem Sommer an auslaufende Vertraege und Kaufoptionen erinnern.
function remindExpiringContracts(){
  if(!getContractReminderMatchdays(gameState).includes(gameState.matchday)) return;
  getBorrowed(gameState).filter(p => p.loan.option).forEach(p => ring(gameState, "sportchef", "loanOption",
    { name: callName(p), geld: chatMoney(p.loan.option) }, { ask: ["kaufoption", { p: p.id }], id: "option:" + p.id }));
  const liste = getExpiringPlayers(gameState);
  if(!liste.length) return;
  ring(gameState, "sportchef", liste.length === 1 ? "contractOne" : "contracts",
    { n: chatNumber(liste.length), name: callName(liste[0]) }, { ask: ["vertrag", {}, gameState.matchday + 3] });
}

// Auslaufende Vertraege, die man noch verlaengern kann, die Staerksten zuerst.
function getExpiringPlayers(gameState){
  return gameState.squad.filter(p => !p.isOnLoan && isContractExpiring(p) && p.age < RETIREMENT_FORCED_AGE - 1)
    .sort((a, b) => b.strength - a.strength);
}

// ============================================
// Vorspulen: mehrere Termine am Stueck
// ============================================

let batchRun = null;

function isBatchRunning(){ return !!batchRun; }

function getFastForwardTargets(gameState){
  const ende = getSeasonMatchdays(gameState);
  const winter = Math.floor(ende / 2);
  const ziele = [];
  const jetzt = gameState.matchday;
  if(jetzt + 5 < ende) ziele.push({ ziel: jetzt + 5, titel: "5 Spieltage", sub: `bis Spieltag ${jetzt + 5}` });
  if(jetzt < winter) ziele.push({ ziel: winter, titel: "Bis zur Winterpause", sub: `bis Spieltag ${winter}` });
  const naechsterCheck = getNextBoardCheckpoint(jetzt);
  if(naechsterCheck && naechsterCheck < ende && naechsterCheck !== winter) ziele.push({ ziel: naechsterCheck, titel: "Bis der Präsident Bilanz zieht", sub: `bis Spieltag ${naechsterCheck}` });
  ziele.push({ ziel: ende, titel: "Bis zum Saisonende", sub: `noch ${ende - jetzt} Spieltage` });
  return ziele;
}

function openFastForward(){
  if(gameState.board && gameState.board.dismissed){ showToast("Du bist entlassen.", "error"); return; }
  if(gameState.seasonEnded){ showToast("Saison beendet.", "info"); return; }
  document.getElementById("fastForwardChoices").innerHTML = getFastForwardTargets(gameState).map(z => `
    <button class="ghost choiceBtn" onclick="simulateUntil(${z.ziel})">
      <span class="choiceTitle">${z.titel}</span><span class="choiceSub">${z.sub}</span></button>`).join("");
  document.getElementById("fastForwardOverlay").classList.add("show");
}

function closeFastForward(){
  document.getElementById("fastForwardOverlay").classList.remove("show");
}

// Spielt alle Termine (Liga, Pokal, Europapokal) bis zum Zielspieltag.
function simulateUntil(ziel){
  closeFastForward();
  const startTag = gameState.matchday;
  const platzVorher = getOwnTablePosition(gameState);
  batchRun = { ziel };
  holdModals();
  stateBefore = JSON.stringify(gameState);
  let termine = 0, bilanzZeigen = true;
  try {
    withPhone(() => {
      while(termine++ < 120){
        if(gameState.seasonEnded || (gameState.board && gameState.board.dismissed)) break;
        if(gameState.matchday >= ziel) break;
        runNextEvent();
      }
    }, PHONE_PER_BATCH);
  } catch(e){
    batchRun = null;
    bilanzZeigen = false;
    undoBrokenRun(e);
  }
  batchRun = null;
  stateBefore = null;

  const bilanz = { win: 0, draw: 0, loss: 0 };
  gameState.fixtures.forEach((f, idx) => {
    const tag = getFixtureMatchday(idx, gameState.teams.length);
    if(!f.played || tag <= startTag || (f.home !== gameState.clubName && f.away !== gameState.clubName)) return;
    bilanz[getResultForClub(gameState.clubName, f.home, f.away, f.homeGoals, f.awayGoals)]++;
  });
  const platz = getOwnTablePosition(gameState), z = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
  if(bilanzZeigen) showToast(`${z(bilanz.win, "Sieg", "Siege")}, ${bilanz.draw} Remis, ${z(bilanz.loss, "Niederlage", "Niederlagen")}.`
    + (platz ? ` Platz ${platz}${platzVorher && platzVorher !== platz ? `, vorher ${platzVorher}` : ""}.` : ""), "info");
  renderAll(gameState);
  autoSave();
  releaseModals();
}
