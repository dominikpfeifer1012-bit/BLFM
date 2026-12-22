// ============================================
// GAME-LOOP.JS - Terminplan und Ablauf eines Spieltags
// ============================================
// Teil der aufgeteilten Spiellogik. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function handleSimulateMatchday(){
  if(gameState.board && gameState.board.dismissed){
    showToast("Du wurdest entlassen.", "error");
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
    btn.textContent = "⏳ Simulation läuft...";
  }

  setTimeout(() => {
    // Ohne finally bliebe der Knopf nach einem Fehler dauerhaft gesperrt.
    holdModals();
    let aufgeschoben = false;
    try {
      aufgeschoben = runNextEvent() === "deferred";
    } catch(e) {
      console.error("Simulation fehlgeschlagen:", e);
      showToast("Simulation fehlgeschlagen (Details in der Konsole).", "error");
    } finally {
      // Im Live-Fenster schliesst completeDeferredMatchday nach dem Abpfiff ab.
      if(!aufgeschoben) completeDeferredMatchday();
    }
  }, 550);
}

function completeDeferredMatchday(){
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
  return `Spieltag ${evt.matchday} ${isLiveEnabled() ? "spielen" : "simulieren"}`;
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
  if(evt.type === "supercup") return settleSupercup(spiel);
  if(evt.type === "cup") return settleCupRound(spiel);
  if(evt.type === "europe") return settleUefaDate(spiel);
  return runMatchdaySimulation(spiel);
}

function settleSupercup(spiel){
  const sc = playSupercup(gameState, getPendingOwnSupercup(gameState), spiel);
  playBackgroundSupercups(gameState);
  const grades = applyMatchLoad(sc.name, spiel);
  renderAll(gameState);
  return createMatchReport(spiel, { grades, summaryLine: sc.winner === gameState.clubName ? "🏆 Titel" : "" });
}

function settleCupRound(spiel){
  const cupResult = simulateCupRound(gameState, spiel);
  processCupResult(cupResult);
  const grades = applyMatchLoad(getCupName(gameState), spiel);
  advanceUefaBackground(gameState);
  renderAll(gameState);
  const m = cupResult.ownMatch;
  return createMatchReport(spiel, { grades,
    summaryLine: (m.winner === gameState.clubName ? (cupResult.champion ? "🏆 Pokalsieg" : "Weiter") : "Ausgeschieden")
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
  const cfg = UEFA_COMPS[r.comp], m = r.match, tie = m.tie;
  const grades = applyMatchLoad(cfg.name, spiel);
  const eigenA = tie && tie.a === gameState.clubName;
  const gesamt = tie && tie.aggA != null ? ` · Gesamt ${eigenA ? tie.aggA : tie.aggB}:${eigenA ? tie.aggB : tie.aggA}` : "";
  const ergebnis = getResultForClub(gameState.clubName, m.home, m.away, m.homeGoals, m.awayGoals);
  addLogEntry(gameState, `${cfg.icon} ${cfg.name} · ${r.label}: ${m.home} ${m.homeGoals}:${m.awayGoals} ${m.away}${m.extraTime ? ` (${knockoutSuffix(m)})` : ""}${gesamt}`, ergebnis, true);
  renderAll(gameState);
  return createMatchReport(spiel, { grades,
    otherResults: r.others, tablePosition: r.tablePosition,
    tableLabel: r.stage.type === "league" ? `${cfg.short}-Ligaphase` : null,
    summaryLine: (tie && tie.winner ? (tie.winner === gameState.clubName ? "Weiter" : "Ausgeschieden") : "") + gesamt
  });
}

// Angaben fuer den Spielbericht (ui-match.js).
function createMatchReport(spiel, extra){
  return Object.assign({ clubName: gameState.clubName, label: spiel.label, note: spiel.note, home: spiel.home, away: spiel.away,
    homeGoals: spiel.homeGoals, awayGoals: spiel.awayGoals, extraTime: spiel.extraTime, pens: spiel.pens,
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
function applyMatchLoad(wettbewerb, spiel){
  const day = gameState.matchday + 1;
  const grades = rateOwnPlayers(gameState.squad, spiel, teamRating(gameState.squad, day));

  const injuries = processInjuries(gameState, day, CUP_INJURY_FACTOR, spiel);
  injuries.forEach(inj => {
    addLogEntry(gameState, `🩹 ${wettbewerb}: ${inj.player.name} (${inj.player.pos}) fällt ${inj.duration} Spieltage aus (zurück ab Spieltag ${inj.player.injuredUntilMatchday + 1}).`);
  });
  if(injuries.length > 0){
    showToast(`🩹 ${wettbewerb}: ${injuries.length} ${injuries.length === 1 ? "Verletzung" : "Verletzungen"}`, "error");
  }
  processCards(gameState, gameState.matchday, spiel).forEach(c => {
    addLogEntry(gameState, `🟥 ${wettbewerb}: ${c.player.name} · ${c.type === "red" ? "Rot" : "Gelb-Rot"}, nächstes Spiel gesperrt`);
  });

  updateFatigue(gameState.squad, spiel.minutes);
  return grades;
}

// spiel: Ergebnis des eigenen Ligaspiels aus own-match.js.
function runMatchdaySimulation(spiel){
  playBackgroundCup(gameState);

  // Die Jugend spielt VOR der Entwicklung, damit ihre Einsaetze in der
  // Entwicklung des Spieltags beruecksichtigt werden.
  const youthResult = gameState.youth ? simulateYouthMatchday(gameState) : null;
  gameState.pendingYouthAppearances = youthResult ? youthResult.appearances : new Set();

  const platzVorher = getOwnTablePosition(gameState);
  const result = simulateMatchday(gameState, spiel);
  gameState.pendingYouthAppearances = null;

  // Die andere Liga spielt denselben Spieltag mit.
  simulateShadowMatchday(gameState);
  // Europapokal-Termine ohne eigenes Spiel laufen im Hintergrund mit.
  if(!result.finished) advanceUefaBackground(gameState);

  developYouthSquad(gameState, gameState.matchday,
    youthResult ? youthResult.appearances : new Set());
  // Akademie: Scouts, Probetrainings, Warnungen der Talente.
  advanceAcademyMatchday(gameState);

  if(result.events.length === 0 && result.finished){
    finishSeasonSafely();
    renderAll(gameState);
    return null;
  }

  let ownEvt = null, ownBonus = 0;

  // Konferenz: die anderen Partien des Spieltags und der neue Tabellenplatz.
  result.events.forEach(evt => {
    evt.otherResults = getRoundFixtures(gameState.fixtures, gameState.teams.length, evt.matchday - 1)
      .filter(f => f.played && f.home !== gameState.clubName && f.away !== gameState.clubName)
      .map(f => ({ home: f.home, away: f.away, homeGoals: f.homeGoals, awayGoals: f.awayGoals }));
    evt.tablePosition = getOwnTablePosition(gameState);
    evt.tableDelta = platzVorher && evt.tablePosition && evt.matchday > 1 ? platzVorher - evt.tablePosition : 0;
    if(evt.grades && evt.grades.motm){
      addLogEntry(gameState, `⭐ Spieler des Spiels: ${evt.grades.motm.name} (Note ${fmtGrade(evt.grades.motm.grade)})`);
    }
  });

  // Ohne Wahl gilt der Festbetrag; der Sponsor zahlt dann vor dem ersten Spiel.
  if(!ensureSeasonFinance(gameState).sponsor){
    const auto = chooseSponsor(gameState, "fix", true);
    if(auto.success) addLogEntry(gameState, auto.message);
  }

  const revenueFactor = getOwnRevenueFactor();
  // Das Stadion hebt nur die Kommerzeinnahmen, nicht das Preisgeld.
  const baseRevenue = Math.round(getMatchdayRevenue(revenueFactor) * getStadiumRevenueBonus(gameState)
    * getOwnProfile(gameState).revenue);
  gameState.budget = addToBudget(gameState.budget, baseRevenue);

  result.events.forEach((evt, idx) => {
    const bonus = getMatchBonus(evt.result, evt.ownStrength, evt.opponentStrength)
      + (evt.result === "win" ? getSponsorWinBonus(gameState) : 0);
    gameState.budget = addToBudget(gameState.budget, bonus);
    const bonusText = bonus > 0 ? ` (+${fmtMoney(bonus)} Prämie)` : "";
    const scorerText = (evt.scorers && evt.scorers.length > 0) ? ` (⚽ ${evt.scorers.join(", ")})` : "";
    const msg = `Spieltag ${evt.matchday}: ${evt.home} ${evt.homeGoals}:${evt.awayGoals} ${evt.away}${bonusText}${scorerText}`;
    addLogEntry(gameState, msg, evt.result, idx === 0);

    ownEvt = evt;
    ownBonus = bonus;
    updateMatchRecords(gameState, evt);
    applyDerbyResult(gameState, evt);

    if(evt.result === "win"){
      gameState.currentWinStreak = (gameState.currentWinStreak || 0) + 1;
      unlockAchievement("firstWin");
      if(gameState.currentWinStreak >= 5) unlockAchievement("winStreak5");
    } else {
      gameState.currentWinStreak = 0;
    }
  });

  const salaryCost = getMatchdaySalaryCost(gameState.squad, gameState.youthSquad);
  const upkeep = getFacilityUpkeep(gameState) + getAcademyUpkeep(gameState);
  const budgetBeforeSalary = gameState.budget;
  gameState.budget -= salaryCost + upkeep;
  addLogEntry(gameState, `💰 Einnahmen: +${fmtMoney(baseRevenue + ownBonus)} · 💸 Gehälter: -${fmtMoney(salaryCost)}${upkeep ? ` · 🏗 Unterhalt: -${fmtMoney(upkeep)}` : ""} · Kontostand ${fmtMoney(gameState.budget)}`);
  if(budgetBeforeSalary >= 0 && gameState.budget < 0){
    addLogEntry(gameState, "⚠️ Konto im Minus · Transfersperre bis zum Ausgleich", "loss", false);
    showToast("⚠️ Konto im Minus", "error");
  }
  handleDebt();
  remindExpiringContracts();
  advanceTalks(gameState).forEach(w => {
    const text = w.club ? `📵 ${w.player.name} hat sich für ${w.club} entschieden.` : `📠 Frist verpasst: Das Fax mit dem Vertrag von ${w.player.name} kam zu spät.`;
    addLogEntry(gameState, text, "loss");
    showToast(text, "error");
  });
  const neuesAngebot = updateIncomingOffers(gameState);
  if(neuesAngebot){
    const text = `📨 ${neuesAngebot.club} bietet ${describeOffer(neuesAngebot)} für ${neuesAngebot.playerName}.`;
    addLogEntry(gameState, text);
    showToast(text, "info");
  }

  if(result.injuries && result.injuries.length > 0){
    result.injuries.forEach(inj => {
      const roleLabel = inj.minute ? (inj.wasStarter ? "Startelf" : "eingewechselt") : "Training";
      addLogEntry(gameState, `🩹 Verletzung: ${inj.player.name} (${inj.player.pos}, ${roleLabel}) fällt ${inj.duration} Spieltage aus (zurück ab Spieltag ${inj.player.injuredUntilMatchday + 1}).`);
    });
  }

  if(result.cards && result.cards.length > 0){
    result.cards.forEach(c => {
      if(c.type === "red"){
        addLogEntry(gameState, `🟥 ${c.player.name} · Rote Karte, ${c.ban} Spiele gesperrt`);
      } else if(c.type === "yellowRed"){
        addLogEntry(gameState, `🟨🟥 ${c.player.name} · Gelb-Rot, 1 Spiel gesperrt`);
      } else if(c.type === "banAccumulated"){
        addLogEntry(gameState, `🟨 ${c.player.name} · ${YELLOW_CARDS_FOR_BAN}. Gelbe Karte, 1 Spiel gesperrt`);
      }
      // Einzelne Gelbe stehen im Spielerprofil, nicht im Protokoll.
    });
  }

  gameState.ratingHistory = gameState.ratingHistory || [];
  gameState.budgetHistory = gameState.budgetHistory || [];
  gameState.ratingHistory.push(teamRating(gameState.squad, gameState.matchday + 1));
  gameState.budgetHistory.push(gameState.budget);
  if(gameState.ratingHistory.length > 60) gameState.ratingHistory = gameState.ratingHistory.slice(-60);
  if(gameState.budgetHistory.length > 60) gameState.budgetHistory = gameState.budgetHistory.slice(-60);

  updateSquadMorale(gameState, {
    result: ownEvt ? ownEvt.result : null,
    match: ownEvt ? ownEvt.match : null,
    youthAppearances: youthResult ? youthResult.appearances : new Set()
  });
  reportUnhappyPlayers();

  if(youthResult && !youthResult.skipped){
    const y = youthResult;
    const torText = y.scorers.length > 0 ? ` (⚽ ${y.scorers.join(", ")})` : "";
    addLogEntry(gameState,
      `\u{1F331} Jugend: ${y.ownGoals}:${y.oppGoals} ${y.opponent ? `gegen ${y.opponent}` : "im Testspiel"} (Stärke ${Math.round(y.opponentStrength)})${torText}`);
  }

  checkYouthStarAchievement();
  runBoardCheckpoint();
  checkCoachChanges(gameState);
  simulateAiTransfers(gameState);
  maybeOpenPressConference();
  announceTransferWindowChange();

  if(result.finished){
    finishSeasonSafely();
  }

  renderAll(gameState);

  if(!ownEvt) return null;
  return createMatchReport(ownEvt.match, {
    grades: ownEvt.grades, otherResults: ownEvt.otherResults,
    tablePosition: ownEvt.tablePosition, tableDelta: ownEvt.tableDelta,
    summaryLine: `Einnahmen ${fmtMoney(ownBonus + baseRevenue)} · Gehälter ${fmtMoney(salaryCost)}`
  });
}

// Hinweis auf Wechselwuensche — hoechstens einmal alle paar Spieltage,
// damit die Meldung nicht bei jedem Klick erscheint.

function announceTransferWindowChange(){
  const currentDay = gameState.matchday + 1;
  const isOpen = isTransferWindowOpen(currentDay);
  const wasOpenBefore = isTransferWindowOpen(currentDay - 1);

  if(isOpen && !wasOpenBefore){
    const end = getCurrentWindowEnd(currentDay);
    addLogEntry(gameState, `📢 Transferfenster geöffnet bis Spieltag ${end}.`);
  } else if(!isOpen && wasOpenBefore){
    const nextStart = getNextWindowStart(currentDay);
    const msg = nextStart
      ? `📢 Transferfenster geschlossen bis Spieltag ${nextStart}.`
      : `📢 Transferfenster geschlossen (Saisonende).`;
    addLogEntry(gameState, msg);
  }
}

// Der Transfers-Tab ist immer erreichbar. Ob gehandelt werden darf,
// entscheidet die Kauf- bzw. Verkaufslogik.

// Schulden haben Folgen: der Vorstand verliert pro Spieltag im Minus Geduld,
// und haelt das Minus an, verkauft er selbst den wertvollsten Spieler.
function handleDebt(){
  const ausKasse = coverDebtFromReserve(gameState);
  if(ausKasse > 0) addLogEntry(gameState, `🏦 Die Vereinskasse gleicht ${fmtMoney(ausKasse)} Schulden aus.`);
  if(gameState.budget >= 0){ gameState.debtMatchdays = 0; return; }
  gameState.debtMatchdays = (gameState.debtMatchdays || 0) + 1;
  if(gameState.board && !gameState.board.dismissed){
    gameState.board.patience = Math.max(0, gameState.board.patience - DEBT_PATIENCE_PER_MATCHDAY);
  }
  if(gameState.debtMatchdays < DEBT_FORCED_SALE_AFTER || !canSellFromSquad(gameState.squad)) return;

  const spieler = gameState.squad.filter(p => !p.isOnLoan).reduce((best, p) => p.value > best.value ? p : best);
  const verkauf = sellPlayerToPool(gameState, gameState.squad.indexOf(spieler), true);
  gameState.debtMatchdays = 0;
  const text = `🏦 Zwangsverkauf: Der Vorstand gibt ${spieler.name} (${Math.round(spieler.strength)}) für ${fmtMoney(verkauf.erloes)} an ${spieler.clubName || "einen anderen Verein"} ab, um die Schulden zu decken.`;
  addLogEntry(gameState, text, "loss", false);
  showToast(text, "error");
}

// Rechtzeitig vor dem Sommer an auslaufende Vertraege erinnern.
function remindExpiringContracts(){
  if(!getContractReminderMatchdays(gameState).includes(gameState.matchday)) return;
  getBorrowed(gameState).filter(p => p.loan.option).forEach(p => {
    const text = `🔁 Kaufoption für ${p.name}: ${fmtMoney(p.loan.option)}, nur noch bis Saisonende.`;
    addLogEntry(gameState, text);
    showToast(text, "info");
  });
  const n = (gameState.squad || []).filter(p => !p.isOnLoan && isContractExpiring(p) && p.age < RETIREMENT_FORCED_AGE - 1).length;
  if(n === 0) return;
  const text = `📝 ${n} Vertrag${n === 1 ? " läuft" : "e laufen"} zum Saisonende aus — Übersicht im Kader-Tab.`;
  addLogEntry(gameState, text, null, false);
  showToast(text, "info");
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
  if(naechsterCheck && naechsterCheck < ende && naechsterCheck !== winter) ziele.push({ ziel: naechsterCheck, titel: "Bis zur Vorstandsbewertung", sub: `bis Spieltag ${naechsterCheck}` });
  ziele.push({ ziel: ende, titel: "Bis zum Saisonende", sub: `alle ${ende - jetzt} restlichen Spieltage` });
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
  let termine = 0;
  try {
    while(termine++ < 120){
      if(gameState.seasonEnded || (gameState.board && gameState.board.dismissed)) break;
      if(gameState.matchday >= ziel) break;
      runNextEvent();
    }
  } catch(e){
    console.error("Vorspulen fehlgeschlagen:", e);
    showToast("Vorspulen fehlgeschlagen (Details in der Konsole).", "error");
  } finally {
    batchRun = null;
  }

  const bilanz = { win: 0, draw: 0, loss: 0 };
  gameState.fixtures.forEach((f, idx) => {
    const tag = getFixtureMatchday(idx, gameState.teams.length);
    if(!f.played || tag <= startTag || (f.home !== gameState.clubName && f.away !== gameState.clubName)) return;
    bilanz[getResultForClub(gameState.clubName, f.home, f.away, f.homeGoals, f.awayGoals)]++;
  });
  const platz = getOwnTablePosition(gameState);
  const text = `⏭ ${gameState.matchday - startTag} Spieltage: ${bilanz.win} S · ${bilanz.draw} U · ${bilanz.loss} N`
    + (platz ? ` · Platz ${platz}${platzVorher && platzVorher !== platz ? ` (vorher ${platzVorher})` : ""}` : "");
  addLogEntry(gameState, text, bilanz.win >= bilanz.loss ? "win" : "loss", true);
  showToast(text, "info");
  renderAll(gameState);
  autoSave();
  releaseModals();
}
