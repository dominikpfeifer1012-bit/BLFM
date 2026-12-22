// ============================================
// GAME-SEASON.JS - Saisonabschluss, Kaderwechsel, Vorstand und Erfolge
// ============================================
// Teil der aufgeteilten Spiellogik. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function runBoardCheckpoint(){
  if(!isBoardCheckpoint(gameState.matchday)) return;
  const e = evaluateBoard(gameState);
  if(!e) return;
  if(e.dismissed){
    changeReputation(gameState, -10);
    queueModal(() => showDismissalModal(e));
    return;
  }
  const art = e.reward > 0 ? "checkReward" : e.position <= e.target ? "checkGood" : e.swing >= 0 ? "checkOkay" : gameState.board.patience < BOARD_WARN_THRESHOLD ? "checkWarn" : "checkBad";
  ring(gameState, "praesident", art, { platz: e.position, soll: e.target, geld: chatMoney(e.reward) }, { must: true });
}

// Nach einer Entlassung geht die Karriere bei einem anderen Verein weiter.
// Erhalten bleiben Trainername, Erfolge, Vereinsgeschichte und Rekorde —
// alles Vereinsgebundene wird neu aufgesetzt.
function acceptJobOffer(clubName){
  const alle = getAllLeagueClubs(gameState);
  const club = alle.find(c => c.name === clubName);
  if(!club){ showToast("Die Stelle ist weg.", "error"); return; }

  const division = getClubDivision(gameState, clubName) || 1;

  // Der bisherige Kader wandert in den Bestand des alten Vereins, damit die
  // Spieler nicht einfach verschwinden und der Verein weiter Spieler hat.
  const alterVerein = gameState.clubName;
  const alteLiga = getClubDivision(gameState, alterVerein);
  // Der alte Verein behaelt die Staerke des Kaders, den der Trainer hinterlaesst.
  returnBorrowedPlayers(gameState);
  syncOwnClubStrength(gameState);
  changeCareerClub(gameState, clubName);
  resetTransferBook(gameState);
  (gameState.loans || []).forEach(l => gameState.squad.push(l.player));
  // Bilanz der Spieler beim alten Verein festhalten; die engsten Vertrauten
  // wollen dem Trainer folgen.
  closeClubLegends(gameState);
  const folgerIds = pickFollowers(gameState.squad).map(p => p.id);
  if(gameState.pool && gameState.pool.players){
    (gameState.squad || []).forEach(p => {
      p.clubName = alterVerein;
      p.clubTier = alteLiga ? "div" + alteLiga : "frei";
      p.transferListed = false;
      p.consecutiveStarts = 0;
      gameState.pool.players.push(p);
    });
  }

  gameState.clubName = clubName;
  gameState.division = division;
  gameState.clubStature = club.strength;
  gameState.clubAmbition = getInitialAmbition(club);
  gameState.clubReserve = 0;
  gameState.clubFlow = 0;
  gameState.finance = null;
  // Der neue Verein hat sein eigenes System und einen Kader mit Eigenheiten.
  ensureClubFormations(gameState);
  const plan = buildSquadPlan(getClubFormation(gameState, clubName));
  gameState.squad = takeCustomRosterOnJobChange(gameState, clubName, club.strength)
    || withHomeNationality(getCountryConfig(getDivisionCountry(division)).nat, () => generateSquad(club.strength, plan));
  ensureSquadMorale(gameState.squad);
  gameState.budget = Math.round(getClubStartBudget(gameState, clubName, club.strength) * getDifficulty(gameState).budget / 50000) * 50000;
  gameState.captainId = null;
  gameState.lineup = {};
  gameState.formation = plan.formation;
  gameState.ideaGames = null;
  gameState.board = createFreshBoard(getBoardReferenceStrength(gameState), division);
  const heimkehr = applyHomecoming(gameState, clubName);
  gameState.youth = createFreshYouthTeam();
  gameState.youthSquad = [];
  gameState.pendingYouthCandidates = null;
  closeYouthIntakeModal();
  // Anlagen und Akademie gehoeren dem Verein, nicht dem Trainer.
  gameState.facilities = createFreshFacilities();
  resetAcademyForClub(gameState); createStartingYouthSquad(gameState);
  gameState.incomingOffers = [];
  gameState.loans = [];
  gameState.currentWinStreak = 0;
  gameState.lastTopFour = [];
  gameState.lastSeasonWasDivision1 = isTopDivision(division);
  gameState.seasonEnded = false;
  gameState.lastSeasonSummary = null;

  gameState.season += 1;
  gameState.matchday = 0;
  const pool = getOwnLeaguePool(gameState);
  gameState.teams = pool.map(c => ({
    name: c.name, strength: c.strength,
    played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0
  }));
  gameState.fixtures = generateFixtures(gameState.teams.map(t => t.name));
  gameState.shadowLeagues = createShadowLeagues(gameState);
  gameState.cup = createFreshCup(gameState);
  if(gameState.pool) advancePool(gameState);
  const folger = markFollowers(gameState, folgerIds, clubName);

  gameState.clubHistory = gameState.clubHistory || [];
  gameState.clubHistory.push({ club: clubName, seit: gameState.season });

  // Das Handy bleibt, die Leute sind neu.
  gameState.phone = null;
  withPhone(() => {
    if(heimkehr) ring(gameState, "kurve", heimkehr.key, null, { w: 90 });
    if(folger.length) ring(gameState, "berater", "followers", { liste: chatList(chatNames(folger)) }, { w: 80 });
    openSeasonBudget(gameState, "welcome");
    startUefaSeasonForClub(gameState);
  });

  gameState.successOffers = [];
  ensureCoaches(gameState);
  delete gameState.coaches[clubName];
  markSeasonStart(gameState);
  closeDismissalModal();
  hideSeasonSummary();
  renderAll(gameState);
  switchTab("spieltag");
  autoSave();
}

function unlockAchievement(key){
  if(!gameState.achievements) gameState.achievements = [];
  if(gameState.achievements.includes(key)) return;
  gameState.achievements.push(key);
  const def = ACHIEVEMENTS.find(a => a.key === key);
  if(def) showToast(`Erfolg: ${def.label}. ${def.desc}`, "success");
  renderAchievements(gameState);
}

// Jahreswechsel im Kader: Abgaenge durch Karriereende, danach Nachwuchs
// auf genau den Positionen, wo jetzt jemand fehlt.
function processSquadTurnover(){
  const contracts = processContracts(gameState.squad);
  gameState.squad = contracts.remaining;
  contracts.leaving.forEach(p => {
    noteDeparture(gameState, p, "Vertragsende");
    // Der Spieler verschwindet nicht, sondern taucht wieder im Bestand auf.
    if(gameState.pool){
      p.clubName = null;
      p.clubTier = "frei";
      p.transferListed = false;
      // Merken, damit die Notverpflichtung ihn nicht sofort zurueckholt.
      p.leftClub = gameState.clubName;
      p.leftSeason = gameState.season;
      p.contractYears = 1;
      p.consecutiveStarts = 0;
      gameState.pool.players.push(p);
    }
  });
  if(contracts.leaving.length > 0) pruneLineup(gameState);
  reportNames("gone", contracts.leaving, 60);

  const { retired, remaining } = processRetirements(gameState.squad);
  gameState.squad = remaining;

  retired.forEach(p => {
    noteDeparture(gameState, p, "Karriereende");
    releasePlayerName(p.name);
  });
  if(retired.length > 0) pruneLineup(gameState);
  retired.slice().sort((a, b) => (b.clubApps || 0) - (a.clubApps || 0)).slice(0, 1).forEach(p => ring(gameState, "kurve",
    p.clubApps >= HERO_MIN_APPS ? "heroRetires" : "retires", { name: callName(p), alter: p.age, spiele: p.clubApps || 0 }, { w: p.clubApps >= HERO_MIN_APPS ? 70 : 35 }));

  // Der Nachwuchs kommt nicht mehr automatisch in den Profikader, sondern
  // wird am Saisonende ausgewaehlt und landet im eigenen Jugendkader.
  advanceYouthSquad(gameState);

  // Nach allen Abgaengen pruefen, ob der Kader noch spielfaehig ist.
  const neu = ensureMinimumSquad(gameState).verpflichtet;
  if(neu.length > 0) ring(gameState, "sportchef", "refill", { liste: chatList(chatNames(neu)) }, { must: true });

  gameState.pendingYouthCandidates = createYouthCandidates(gameState);
}

// "Ablösefrei weg: Kunz, Moretti und drei andere"
function reportNames(key, spieler, w){
  if(!spieler.length) return;
  const namen = chatNames(spieler.slice().sort((a, b) => b.strength - a.strength));
  const rest = namen.length - 3;
  ring(gameState, "sportchef", key, { liste: chatList(rest > 1 ? namen.slice(0, 3).concat(`${chatNumber(rest)} andere`) : namen) }, { w });
}

function checkYouthStarAchievement(){
  const star = (gameState.squad || []).some(p => p.isYouthProduct && p.strength >= YOUTH_STAR_ACHIEVEMENT_RATING);
  if(star) unlockAchievement("youthStar");
}

// Aeltere Spielstaende kennen exitRound noch nicht, dann bleibt nur der Rundenzaehler.
function describeCupExit(cup){
  const runde = cup.exitRound || cup.round;
  const label = CUP_ROUND_LABELS[Math.max(0, runde - 1)] || `Runde ${runde}`;
  return label;
}

// Das Saisonende veraendert viel auf einmal (Alter, Vertraege, Auf- und
// Abstieg). Bricht es mit einem Fehler ab, wird alles auf den Stand davor
// zurueckgesetzt. Frueher blieb ein halbes Saisonende stehen, wurde
// gespeichert und lief bei jedem weiteren Klick erneut an.
function finishSeasonSafely(){
  const sicherung = JSON.stringify(gameState);
  try {
    finishSeason();
  } catch(e) {
    gameState = JSON.parse(sicherung);
    throw e;
  }
}

// Reparatur fuer Spielstaende, in denen das Saisonende abgebrochen ist und
// mehrfach angelaufen war (Update mit alten Dateien im Browserspeicher).
// Jeder Anlauf hat die Spieler altern lassen, Vertraege verkuerzt, Spieler
// verabschiedet und den Kader mit Vereinslosen aufgefuellt. Wie oft ein
// Spieler betroffen war, steht in seinem Zaehler der Saisons im Verein.
function repairInterruptedSeasonEnd(gs){
  if(!gs || gs.seasonEnded || !Array.isArray(gs.teams) || !gs.teams.length) return null;
  if(gs.matchday < getSeasonMatchdays(gs)) return null;
  const saison = gs.season;
  const zuviel = p => Math.max(0, (p.clubSeasons || 0) - (p.clubSince != null ? Math.max(0, saison - p.clubSince) : 0));
  const pool = gs.pool && Array.isArray(gs.pool.players) ? gs.pool.players : [];
  const gegangen = pool.filter(p => !p.clubName && p.leftClub === gs.clubName && p.leftSeason === saison);
  const anlaeufe = Math.max(0, ...(gs.squad || []).map(zuviel), ...gegangen.map(zuviel));
  if(anlaeufe <= 0) return null;

  const bericht = { anlaeufe, zurueck: 0, abgegeben: 0 };
  const verjuengen = (p, n) => { p.age = Math.max(15, p.age - n); refreshPlayerValue(p); };
  const zurJugend = [];

  // Jugendkader: jeder Anlauf hat ihn ein Jahr altern lassen.
  (gs.youthSquad || []).forEach(p => {
    verjuengen(p, anlaeufe);
    if(p.hasProContract) p.contractYears = getContractYears(p) + anlaeufe;
  });

  // Profikader: Stammspieler zurueckdrehen, waehrend der Anlaeufe Dazugekommene aussortieren.
  const bleibt = [];
  (gs.squad || []).forEach(p => {
    const n = zuviel(p);
    p.clubSeasons = Math.max(0, (p.clubSeasons || 0) - n);
    const stammspieler = p.seasonStartStrength != null || p.joinedSeason === saison;
    if((n >= anlaeufe || p.joinedSeason === saison) && stammspieler){
      verjuengen(p, n);
      p.contractYears = getContractYears(p) + n;
      bleibt.push(p);
    } else if(p.isYouthProduct){
      // Aus der Jugend hochgerutscht, weil er durch die Anlaeufe zu alt wurde.
      verjuengen(p, anlaeufe);
      zurJugend.push(p);
    } else {
      // Notverpflichtung waehrend der Anlaeufe: zurueck in den Bestand.
      verjuengen(p, n);
      Object.assign(p, { clubName: null, clubTier: "frei", transferListed: false, contractYears: 1 });
      pool.push(p);
      bericht.abgegeben++;
    }
  });
  gs.squad = bleibt;

  // Bei den Anlaeufen Abgewanderte zurueckholen. Wer erst als Notverpflichtung
  // kam (kein Saisonstart bei uns, nicht gekauft), bleibt vereinslos.
  gegangen.forEach(p => {
    const n = zuviel(p);
    if(p.seasonStartStrength == null && p.joinedSeason !== saison && !p.isYouthProduct){
      verjuengen(p, n);
      p.clubSeasons = Math.max(0, (p.clubSeasons || 0) - n);
      delete p.leftClub; delete p.leftSeason;
      return;
    }
    gs.pool.players = gs.pool.players.filter(x => x.id !== p.id);
    delete p.clubName; delete p.clubTier; delete p.leftClub; delete p.leftSeason;
    p.transferListed = false;
    if(n > 0){
      verjuengen(p, n);
      p.clubSeasons = Math.max(0, (p.clubSeasons || 0) - n);
      p.contractYears = n;
      gs.squad.push(p);
    } else {
      // Ohne Zaehler (kam aus der Jugend): ein Jahr zurueck, wieder in die Jugend.
      verjuengen(p, 1);
      p.contractYears = 1;
      zurJugend.push(p);
    }
    bericht.zurueck++;
  });
  zurJugend.forEach(p => { p.isYouthSquad = true; gs.youthSquad.push(p); });

  gs.lineup = {};
  return bericht;
}

function finishSeason(){
  const playedDivision = gameState.division;
  const sorted = getSortedStandings(gameState.teams);
  const finalPosition = sorted.findIndex(t => t.name === gameState.clubName) + 1;
  const totalTeams = gameState.teams.length;
  const bonus = calculateSeasonEndBonus(finalPosition, totalTeams, playedDivision);

  // Nebenziele des Vorstands, bevor Kader und Alter sich aendern.
  const nebenziele = evaluateSideGoals(gameState);

  // Auszeichnungen vor dem Saisonwechsel (Tore und Entwicklung zaehlen noch).
  gameState.lastAwards = computeSeasonAwards(gameState);
  const tabelle = getSortedStandings(gameState.teams);
  const wir = gameState.clubName;
  if(tabelle[0].name === wir) ring(gameState, "kurve", isTopDivision(playedDivision) ? "champion" : "championLow", { liga: getDivisionLabel(playedDivision) }, { must: true });
  else tick(gameState, `${tabelle[0].name} ist Meister.`, 40);
  // Die Pokale der anderen Laender werden im Hintergrund ausgespielt.
  gameState.cupWinners = { [getOwnCountry(gameState)]: gameState.cup ? gameState.cup.champion : null };
  COUNTRIES.filter(l => l.key !== getOwnCountry(gameState)).forEach(l => {
    const sieger = simulateForeignCup(gameState, l.key);
    if(sieger){ gameState.cupWinners[l.key] = sieger; tick(gameState, `${sieger} holt den ${l.cup}.`, 12); }
  });

  // Leihspieler kehren vor dem Altern und den Vertragslaeufen zurueck.
  const zurueck = returnLoans(gameState);
  if(zurueck.length) ring(gameState, "sportchef", "loansBack", { liste: chatList(zurueck.map(r => `${lastName(r.name)} (${r.vorher} auf ${r.nachher})`)) }, { w: 45 });
  returnBorrowedPlayers(gameState);

  updateLegendsAtSeasonEnd(gameState);
  // Akademie: Jugendtitel, Durchbruch/Stagnation, Perspektive, Ruf, Scouting.
  runAcademySeasonEnd(gameState);
  ageSquadOneYear(gameState.squad);
  processSquadTurnover();
  healAllInjuries(gameState.squad);
  resetSeasonalPlayerState(gameState.squad);
  // Preisgeld und Vereinskonto abrechnen, dann die faelligen Raten.
  gameState.clubFlow = (gameState.clubFlow || 0) + bonus;
  settleClubFlow(gameState);
  settleInstalments(gameState);

  // Standing fortschreiben, bevor Auf-/Abstieg die Liga wechselt.
  const statureBefore = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  const statureTarget = getStatureTarget(
    teamRating(gameState.squad, 1), finalPosition, totalTeams, playedDivision);
  gameState.clubStature = advanceClubStature(statureBefore, statureTarget);
  // Niveau der Platzierung, bevor Auf- und Abstieg die Liga veraendern.
  const leistungsNiveau = getPerformanceLevel(gameState, finalPosition, playedDivision);

  const anspruchVorher = ensureClubAmbition(gameState);
  updateClubAmbition(gameState);
  // Geld da, aber der Kader verfaellt: das nimmt der Vorstand uebel.
  const luecke = gameState.clubAmbition - teamRating(gameState.squad, 1);
  const vernachlaessigt = luecke >= NEGLECT_MIN_GAP && gameState.budget >= getUsualTransferBudget(gameState)
    && gameState.board && !gameState.board.dismissed;
  if(vernachlaessigt) gameState.board.patience = Math.max(1, gameState.board.patience - NEGLECT_PATIENCE);
  // Was ueber dem Ueblichen liegt, holt sich der Verein zur Haelfte.
  gameState.sweptLast = sweepToReserve(gameState);
  coverDebtFromReserve(gameState);

  // Europapokal abschliessen, bevor sich Ligen und Vereine aendern.
  finishUefaSeason(gameState);
  const uefaHolders = getUefaHolders(gameState);

  const promoRelResult = processPromotionRelegation(gameState);

  gameState.seasonEnded = true;
  gameState.lastSeasonSummary = { finalPosition, totalTeams, bonus, season: gameState.season, sideGoals: nebenziele, budget: gameState.budget };
  // Eigentuemerwechsel beim eigenen Verein (Investor steigt ein oder aus).
  const eigentum = rollOwnClubOwnership(gameState);
  if(eigentum) ring(gameState, "praesident", eigentum.type === "einstieg" ? "investorIn" : "investorOut",
    { geld: chatMoney(eigentum.geld || 0), profil: `ein ${getOwnProfile(gameState).label}` }, { must: true });
  gameState.lastTopFour = sorted.slice(0, 4).map(t => t.name);
  gameState.lastSeasonWasDivision1 = isTopDivision(playedDivision);
  // Ehrentafel: Meister aller Ligen und alle Pokalsieger.
  DIVISIONS.forEach(d => {
    const meister = (promoRelResult.standings[d.nr] || [])[0];
    if(meister) addHonour(gameState, "league-" + d.nr, d.label, meister.name);
  });
  COUNTRIES.forEach(l => {
    const sieger = gameState.cupWinners && gameState.cupWinners[l.key];
    if(sieger) addHonour(gameState, "cup-" + l.key, l.cup, sieger);
  });
  // Startplaetze fuer die naechste Europapokal-Saison.
  gameState.lastTopTables = {};
  COUNTRIES.forEach(l => {
    const top = getCountryDivisions(l.key)[0];
    gameState.lastTopTables[l.key] = (promoRelResult.standings[top.nr] || []).map(t => t.name);
  });
  gameState.lastCupWinners = Object.assign({}, gameState.cupWinners || {});
  gameState.lastUefaHolders = uefaHolders;
  gameState.uefaQualification = computeUefaQualification(gameState, gameState.lastTopTables, gameState.lastCupWinners, uefaHolders);
  // Meister der anderen Ligen fuer die Nachrichten.
  DIVISIONS.filter(d => d.nr !== playedDivision && d.tier === 1).forEach(d => {
    const meister = (promoRelResult.standings[d.nr] || [])[0];
    if(meister) tick(gameState, `${d.label}: ${meister.name} ist Meister.`, 12);
  });

  let movement = "stayed";
  if(promoRelResult.ownWasPromoted) movement = "promoted";
  else if(promoRelResult.ownWasRelegated || promoRelResult.ownRelegatedToRegional) movement = "relegated";

  gameState.seasonHistory = gameState.seasonHistory || [];
  const cup = gameState.cup || {};
  const uefaErgebnis = describeOwnUefaResult(gameState);

  const saisonEintrag = {
    season: gameState.season, finalPosition, totalTeams, bonus,
    division: playedDivision, movement,
    club: gameState.clubName,
    cupResult: cup.champion === gameState.clubName ? "Sieger"
      : cup.eliminated ? describeCupExit(cup)
      : "—",
    europeResult: uefaErgebnis,
    boardPatience: gameState.board ? Math.round(gameState.board.patience) : null,
    goalsFor: sorted[finalPosition - 1] ? sorted[finalPosition - 1].gf : null,
    goalsAgainst: sorted[finalPosition - 1] ? sorted[finalPosition - 1].ga : null,
    points: sorted[finalPosition - 1] ? sorted[finalPosition - 1].points : null,
    // Kennzahlen fuer die Mehrsaison-Analyse. Sie entstehen ohnehin im
    // Spielverlauf und werden hier nur festgehalten.
    stature: gameState.clubStature != null ? Math.round(gameState.clubStature * 10) / 10 : null,
    teamRating: teamRating(gameState.squad, getSeasonMatchdays(gameState)),
    squadSize: gameState.squad.length,
    squadValue: getSquadValue(gameState.squad),
    salaryTotal: getSquadSalaryTotal(gameState.squad),
    budget: gameState.budget,
    youthProducts: gameState.squad.filter(p => p.isYouthProduct).length,
    avgAge: Math.round(gameState.squad.reduce((sum, p) => sum + p.age, 0) / gameState.squad.length * 10) / 10,
    morale: Math.round(getSquadMoraleAverage(gameState.squad)),
    transferIn: gameState.seasonTransferIn || 0,
    transferOut: gameState.seasonTransferOut || 0
  };
  updateSeasonRecords(gameState, saisonEintrag);
  gameState.seasonHistory.push(saisonEintrag);

  if(vernachlaessigt) ring(gameState, "praesident", "neglect", null, { must: true });
  else if(gameState.clubAmbition - anspruchVorher >= 1) ring(gameState, "praesident", "ambition", null, { w: 40 });

  const neueLiga = getDivisionLabel(promoRelResult.ownDivisionNow);
  const reserveName = promoRelResult.reserveLabel || "Regionalliga";
  const abgestiegen = promoRelResult.ownWasRelegated || promoRelResult.ownRelegatedToRegional;
  settleSeasonClaim(gameState, abgestiegen, finalPosition);
  if(abgestiegen) ring(gameState, "kurve", "relegated", { liga: promoRelResult.ownRelegatedToRegional ? reserveName : neueLiga }, { must: true });
  if(promoRelResult.ownWasPromoted){
    ring(gameState, "kurve", "promoted", { liga: getDivisionLabel(playedDivision) }, { must: true });
    unlockAchievement("promotion");
  }
  if(promoRelResult.promotedNames.length) tick(gameState, `Aufsteiger: ${promoRelResult.promotedNames.join(", ")}. Absteiger: ${promoRelResult.relegatedNames.join(", ")}.`, 20);
  if(promoRelResult.regionalUp && promoRelResult.regionalUp.length) tick(gameState, `Neu aus der ${reserveName}: ${promoRelResult.regionalUp.join(", ")}.`, 10);
  announceClubEvents(promoRelResult.driftChanges);

  if(isTopDivision(playedDivision) && finalPosition === 1) unlockAchievement("champion");
  if(isTopDivision(playedDivision) && finalPosition <= 4) unlockAchievement("topFour");

  // Trainer-Ruf und Anfragen groesserer Vereine
  const ziel = gameState.board ? gameState.board.targetPosition : finalPosition;
  const ruf = updateReputationForSeason(gameState, {
    position: finalPosition, target: ziel, level: leistungsNiveau,
    growth: gameState.clubStature - statureBefore,
    champion: isTopDivision(playedDivision) && finalPosition === 1,
    cupWinner: cup.champion === gameState.clubName,
    europeWinner: !!(uefaErgebnis && uefaErgebnis.endsWith("Sieger")),
    promoted: promoRelResult.ownWasPromoted, relegated: abgestiegen
  });
  if(Math.abs(ruf.delta) >= 4) ring(gameState, "berater", ruf.delta > 0 ? "repUp" : "repDown", null, { w: 35 });
  // Zusagen vom Stellenmarkt stehen neben den Anfragen.
  const zusagen = getAcceptedJobOffers(gameState);
  gameState.successOffers = zusagen.concat(generateSuccessOffers(gameState, finalPosition, ziel)
    .filter(o => !zusagen.some(z => z.name === o.name)));
  if(gameState.successOffers.length > 0 && !promoRelResult.ownRelegatedToRegional){
    const namen = gameState.successOffers.map(o => o.name);
    ring(gameState, "berater", namen.length === 1 ? "jobCall" : "jobCalls", { verein: namen[0], liste: chatList(namen) }, { must: true });
  }

  if(promoRelResult.ownRelegatedToRegional){
    // Mit dem Verein geht es nicht weiter: wie eine Entlassung, mit Angeboten.
    gameState.successOffers = [];
    gameState.pendingYouthCandidates = null;
    if(gameState.board){ gameState.board.dismissed = true; gameState.board.dismissedRegional = true; gameState.board.reserveLabel = reserveName; }
    changeReputation(gameState, -6);
    renderSeasonSummary(gameState);
    renderSeasonHistory(gameState);
    queueModal(() => showDismissalModal({ matchday: getSeasonMatchdays(gameState), position: finalPosition, regional: true, reserveLabel: reserveName }));
    return;
  }

  renderSeasonSummary(gameState);
  queueModal(showYouthIntakeModal);
  renderSeasonHistory(gameState);
}

// Investor, Sparkurs, Umbruch: was bei den anderen Vereinen passiert.
function announceClubEvents(changes){
  const land = getOwnCountry(gameState), texte = {
    investor: n => `${n}: Ein Investor steigt ein.`,
    krise: n => `${n} muss sparen und gibt Leistungsträger ab.`,
    umbruch: n => `Umbruch bei ${n}: Die halbe Meistermannschaft geht.`
  };
  ((changes && changes.events) || []).filter(e => e.division && (isTopDivision(e.division) || getDivisionCountry(e.division) === land))
    .forEach(e => tick(gameState, texte[e.type](e.name), 30));
}

function startNextSeason(){
  if(gameState.board && gameState.board.dismissed){
    showDismissalModal({ matchday: gameState.matchday, position: getOwnTeamRow(gameState).position, regional: !!gameState.board.dismissedRegional, reserveLabel: gameState.board.reserveLabel });
    return;
  }
  gameState.season += 1;
  gameState.matchday = 0;
  gameState.seasonEnded = false;
  gameState.lastSeasonSummary = null;

  const currentPool = getOwnLeaguePool(gameState);
  gameState.teams = currentPool.map(c => ({
    name: c.name, strength: c.strength,
    played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0
  }));
  gameState.fixtures = generateFixtures(gameState.teams.map(t => t.name));
  gameState.shadowLeagues = createShadowLeagues(gameState);
  gameState.cup = createFreshCup(gameState);
  gameState.board = createFreshBoard(getBoardReferenceStrength(gameState), gameState.division,
    gameState.board ? gameState.board.patience : null);

  gameState.youth = createFreshYouthTeam();
  resetMoraleForNewSeason(gameState.squad);
  gameState.seasonTransferIn = 0;
  gameState.seasonTransferOut = 0;
  resetPoolSeasonStats(gameState.pool);
  advancePool(gameState);
  withPhone(() => {
    openSeasonBudget(gameState, "seasonStart", gameState.sweptLast);
    startUefaSeasonForClub(gameState);
    maybeOfferSpecialBudget(gameState);
    simulateAiTransfers(gameState);
  });
  delete gameState.sweptLast;

  gameState.successOffers = [];
  ensureCoaches(gameState);
  markSeasonStart(gameState);
  renderAll(gameState);
  hideSeasonSummary();
  autoSave();
}

// Europapokal und Supercups einer neuen Saison anlegen (Saisonstart,
// Vereinswechsel, neue Karriere). Youth League und Nebenziele richten sich
// danach, wo der Verein europaeisch spielt, deshalb erst am Schluss.
function startUefaSeasonForClub(gameState){
  createUefaSeason(gameState, gameState.uefaQualification);
  createSupercups(gameState);
  playBackgroundSupercups(gameState);
  advanceUefaBackground(gameState);
  if(gameState.uefa && gameState.uefa.own) queueUefaDrawModal(gameState, gameState.uefa.own, -1);
  createYouthCompetitions(gameState);
  setupSideGoals(gameState);
}
