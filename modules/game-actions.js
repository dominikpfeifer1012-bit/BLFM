// ============================================
// GAME-ACTIONS.JS - Eingaben des Spielers: Formation, Transfers, Spielstaende
// ============================================
// Teil der aufgeteilten Spiellogik. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function handleFormationChange(name){
  if(!FORMATIONS[name]) return;
  gameState.formation = name;
  // Die Slot-Schluessel unterscheiden sich je Formation, alte Vorgaben passen nicht mehr.
  clearLineup(gameState);
  refreshSquadViews();
}

function handleRenewContract(playerId, jahre){
  const spieler = (gameState.squad || []).find(p => p.id === playerId);
  const result = renewContract(gameState, playerId, jahre);
  if(result.success && spieler) applyRenewalMoraleBoost(spieler);
  showToast(result.message, result.success ? "success" : "error");
  if(result.success){
    // Nur das offene Profil auffrischen; aus der Vertragsliste heraus kein neues Fenster.
    const profil = document.getElementById("playerModalOverlay");
    if(profil && profil.classList.contains("show")) showPlayerDetail(playerId);
    refreshSquadViews();
  }
}

// Der Transfers-Tab ist immer erreichbar. Ob gehandelt werden darf,
// entscheidet die Kauf- bzw. Verkaufslogik.
function openTransferMarket(pos){
  if(pos){
    resetPoolFilters();
    poolFilters.pos = pos;
    document.getElementById("marketList").innerHTML = "";
  }
  switchTab("transfers");
}

// deal: ausgehandelter Vertrag, siehe signPlayerFromPool.
function handleSignPlayer(playerId, deal){
  const result = signPlayerFromPool(gameState, playerId, deal);
  if(result.success) noteSigning(result);
  else showToast(result.message, "error");
  return result;
}

// Nach jedem Zugang (Kauf, Leihe, Kaufoption): Rekorde, Bilanz, Kurve.
function noteSigning(result){
  showToast(result.message, "success");
  if(!result.player.isOnLoan){
    if(result.fee > (gameState.budget + result.fee) * 0.5) unlockAchievement("bigSigning");
    const rekord = gameState.records && gameState.records.mostExpensiveSigning;
    if(result.fee >= getUsualTransferBudget(gameState) * 0.4 && (!rekord || result.fee > rekord.fee)){
      ring(gameState, "kurve", "bigSigning", { name: lastName(result.player.name) });
    }
    updateTransferRecords(gameState, result.player, result.fee);
  }
  gameState.seasonTransferOut = (gameState.seasonTransferOut || 0) + result.fee;
  refreshSquadViews();
}

function autoSave(){
  autoSaveGameState(gameState);
}

// Auch Transfers und Umstellungen zwischen zwei Spieltagen sichern, wenn der
// Tab geschlossen oder auf dem Handy in den Hintergrund geschoben wird.
window.addEventListener("pagehide", autoSave);
document.addEventListener("visibilitychange", () => {
  if(document.visibilityState === "hidden") autoSave();
});

function saveGame(slot){
  const result = saveGameState(gameState, slot != null ? slot : (gameState.saveSlot || 1));
  if(result.success) gameState.saveSlot = slot != null ? slot : (gameState.saveSlot || 1);
  showToast(result.message, result.success ? "success" : "error");
  renderSaveSlots();
}

function handleSaveToSlot(slot){
  saveGame(slot);
}

function handleLoadFromSlot(slot){
  const geladen = loadGameState(slot);
  if(!geladen.found){ showToast("Der Platz ist leer.", "error"); return; }
  applyLoadedState(geladen.state);
  if(slot !== AUTOSAVE_SLOT) gameState.saveSlot = slot;
  closeSaveModal();
  showToast("Geladen.", "success");
}

function handleDeleteSlot(slot){
  deleteSlot(slot);
  showToast(`Platz ${slot} gelöscht.`, "info");
  renderSaveSlots();
}

function handleExportSave(){
  showToast(exportGameState(gameState).message, "info");
}

function handleImportSave(input){
  const datei = input && input.files && input.files[0];
  if(!datei) return;
  const leser = new FileReader();
  leser.onload = function(){
    const ergebnis = parseImportedSave(String(leser.result));
    if(!ergebnis.success){ showToast(ergebnis.message, "error"); return; }
    applyLoadedState(ergebnis.state);
    closeSaveModal();
    showToast("Geladen.", "success");
  };
  leser.onerror = function(){ showToast("Die Datei lässt sich nicht lesen.", "error"); };
  leser.readAsText(datei);
  input.value = "";
}

// Passen Seite und Module nicht zusammen (alte Datei aus dem Browserspeicher),
// laeuft das Spiel nur halb: dann lieber sauber neu laden lassen.
function checkGameBuild(){
  const seite = window.BLFM_BUILD;
  const module = typeof GAME_BUILD !== "undefined" ? GAME_BUILD : null;
  const vollstaendig = typeof renderAcademyTab === "function";
  if(seite && module === seite && vollstaendig) return true;
  showUpdateNotice();
  return false;
}

function showUpdateNotice(){
  if(document.getElementById("updateNotice")) return;
  const box = document.createElement("div");
  box.id = "updateNotice";
  box.className = "modalOverlay show";
  box.innerHTML = `<div class="modalBox" style="max-width:420px; text-align:center;">
    <h3 style="margin:6px 0 10px;">Neue Version</h3>
    <p class="muted" style="margin:0 0 16px;">Einmal neu laden. Deine Spielstände bleiben.</p>
    <button onclick="reloadFresh()">Neu laden</button>
  </div>`;
  document.body.appendChild(box);
}

// Neu laden mit geaenderter Adresse, damit auch die Seite selbst frisch kommt.
function reloadFresh(){
  const url = location.pathname + "?neu=" + Date.now() + location.hash;
  location.replace(url);
}

window.onload = function(){
  if(!checkGameBuild()) return;
  migrateLegacySave();
  const belegt = listSaveSlots().filter(p => p.belegt);
  const auto = readAutoSaveInfo();
  if(auto) belegt.push(auto);
  if(belegt.length === 0) return;

  // Zuletzt gespeicherter Platz wird vorgeschlagen.
  const juengster = belegt.slice().sort((a, b) =>
    String(b.savedAt || "").localeCompare(String(a.savedAt || "")))[0];
  const geladen = loadGameState(juengster.slot);
  if(!geladen.found) return;
  // Fuer eine neue Karriere steht der Name vom letzten Mal schon da.
  document.getElementById("managerName").value = juengster.manager || "";

  pendingLoad = geladen;
  const info = document.getElementById("loadConfirmInfo");
  if(info) info.textContent = `${juengster.label} (${juengster.slot === AUTOSAVE_SLOT ? "automatisch gespeichert" : "Platz " + juengster.slot})`;
  document.getElementById("loadConfirmOverlay").classList.add("show");
};

// Nimmt einen geladenen Zustand entgegen, ergaenzt fehlende Felder und
// zeigt das Spiel an. Wird von Ladedialog, Platzauswahl und Import genutzt.
function applyLoadedState(state){
  gameState = state;

    gameState.seasonHistory = gameState.seasonHistory || [];
    gameState.achievements = gameState.achievements || [];
    gameState.currentWinStreak = gameState.currentWinStreak || 0;
    gameState.lineup = gameState.lineup || {};
    if(!FORMATIONS[gameState.formation]) gameState.formation = DEFAULT_FORMATION;
    dropOldFields(gameState);
    ensureFacilities(gameState);
    if(!Array.isArray(gameState.youthSquad)) gameState.youthSquad = [];
    ensureAcademy(gameState);
    registerExistingNames(gameState.academy.prospects.map(x => x.player).concat(gameState.academy.scouts));
    // Abgebrochenes, mehrfach angelaufenes Saisonende zurueckdrehen. Vor dem
    // Aufraeumen des Bestands, sonst waeren die Abgewanderten schon verteilt.
    const reparatur = repairInterruptedSeasonEnd(gameState);
    if(reparatur) setTimeout(() => showToast(`Repariert: ${reparatur.zurueck} Spieler sind zurück im Kader.`, "success"), 300);
    ensureSquadAttributes(gameState.youthSquad);
    ensureSquadMorale(gameState.youthSquad);
    registerExistingNames(gameState.youthSquad);
    if(gameState.clubStature == null) gameState.clubStature = getOwnClubStrength(gameState);
    ensureClubAmbition(gameState);
    if(gameState.clubReserve == null) gameState.clubReserve = 0;
    if(gameState.liveMatches == null) gameState.liveMatches = true;
    if(gameState.autoSubs == null) gameState.autoSubs = true;
    mergeCareerGoals(gameState);
    ensureLeaguePools(gameState);
    if(!gameState.shadowLeagues){
      gameState.shadowLeagues = createShadowLeagues(gameState);
    }
    if(!gameState.youth) gameState.youth = createFreshYouthTeam();
    ensureSquadMorale(gameState.squad);
    if(gameState.pool) ensureSquadMorale(gameState.pool.players);
    if(!gameState.board) gameState.board = createFreshBoard(getOwnClubStrength(gameState), gameState.division);
    gameState.division = gameState.division || 1;
    ensureLeaguePools(gameState);
    gameState.leagueOnePool = gameState.leaguePools[0];
    gameState.leagueTwoPool = gameState.leaguePools[1];
    getAllLeagueClubs(gameState).forEach(c => {
      if(c.baseStrength == null) c.baseStrength = c.strength;
    });
    gameState.lastSeasonWasDivision1 = gameState.lastSeasonWasDivision1 != null ? gameState.lastSeasonWasDivision1 : true;
    if(!gameState.cup || !Array.isArray(gameState.cup.teamsRemaining)) gameState.cup = createFreshCup(gameState);
    gameState.lastTopFour = gameState.lastTopFour || [];
    // Altstände ohne Gruppenphase laufen ohne Europapokal weiter.


    registerExistingNames(gameState.squad);
    registerExistingNames((gameState.loans || []).map(l => l.player));

    // Spielstaende ohne Weltpool bekommen einen frisch erzeugten.
    if(!gameState.pool || !Array.isArray(gameState.pool.players)){
      gameState.pool = createWorldPool(gameState);
    } else {
      ensureSquadAttributes(gameState.pool.players);
      registerExistingNames(gameState.pool.players);
      gameState.pool.players.forEach(p => {
        if(p.contractYears == null) p.contractYears = randInt(CONTRACT_MIN_YEARS, CONTRACT_MAX_YEARS);
      });
      detachOwnClubFromPool(gameState);
      // Neue Ligen (aeltere Spielstaende): Bestand anpassen und auffuellen.
      gameState.pool.players.forEach(p => {
        const nr = p.clubName ? getClubDivision(gameState, p.clubName) : null;
        if(nr) p.clubTier = "div" + nr;
      });
      syncPoolWithLeagues(gameState);
      // Aeltere Staende: zu viele Vereinslose und eine zu lange Transferliste.
      // Auch Stars ohne Verein unterbringen, die nach alten Regeln frei blieben.
      const freie = gameState.pool.players.filter(p => !p.clubName).length;
      placeSurplusFreeAgents(gameState, gameState.pool.players, buildPoolClubList(gameState));
      const gelistet = gameState.pool.players.filter(p => p.transferListed).length;
      if(freie > POOL_FREE_AGENT_MAX || gelistet > gameState.pool.players.length * TRANSFER_LIST_SHARE * 1.5){
        drawTransferList(gameState.pool);
      }
    }
    ensureCareer(gameState);
    ensureHonourAttribution(gameState);
    ensureClubProfiles(gameState);
    ensureClubFormations(gameState);
    ensurePlayerTraits(gameState.squad);
    ensurePlayerTraits(gameState.youthSquad);
    if(gameState.pool) ensurePlayerTraits(gameState.pool.players);
    if(gameState.board && !gameState.board.sideGoals) setupSideGoals(gameState);
    repairExClubStrengths(gameState);
    delete gameState.strengthProfiles;   // ersetzt durch divisionProfiles
    // Fehlende Parallelligen anlegen und auf den aktuellen Spieltag bringen.
    for(let nr = 1; nr <= gameState.leaguePools.length; nr++){
      if(nr === gameState.division || gameState.shadowLeagues[nr]) continue;
      gameState.shadowLeagues[nr] = createShadowLeague(getLeaguePool(gameState, nr));
    }
    simulateShadowMatchday(gameState);
    ensureCoaches(gameState);
    // Neue Europapokal-Wettbewerbe fuer aeltere Spielstaende.
    ensureUefaState(gameState);
    // Jugendliga und Youth League fuer aeltere Spielstaende.
    if(gameState.youthLeague === undefined) createYouthCompetitions(gameState);

    (gameState.squad || []).forEach(p => {
      if(p.goalsSeason == null) p.goalsSeason = 0;
      if(p.yellowCards == null) p.yellowCards = 0;
      if(p.suspendedUntilMatchday == null) p.suspendedUntilMatchday = 0;
      if(p.consecutiveStarts == null) p.consecutiveStarts = 0;
      if(p.contractYears == null) p.contractYears = randInt(CONTRACT_MIN_YEARS, CONTRACT_MAX_YEARS);
      ensurePlayerAttributes(p);   // Attribute aus der alten Gesamtstaerke ableiten
    });

    
  document.getElementById("setup").style.display = "none";
  document.getElementById("stickyBar").style.display = "block";
  document.getElementById("game").style.display = "block";
  // Erster Start mit dem neuen Handy: Der Co-Trainer meldet sich.
  if(!gameState.phone) ring(gameState, "co", "newPhone", null);
  phoneQueue = [];
  renderAll(gameState);
}

// Felder, die es nicht mehr gibt: Protokoll und Liga-News (jetzt Handy),
// Pressekonferenzen, Sponsorwahl, Verlaufskurven der Saison.
function dropOldFields(gs){
  migrateIdea(gs);
  ["log", "news", "pressConferences", "lastPressMatchday", "pressHistory", "ratingHistory", "budgetHistory",
    "marketRefreshedOnMatchday", "lastUnhappyReport"].forEach(k => delete gs[k]);
  if(gs.finance) ["sponsor", "sponsorWins", "specialBudget"].forEach(k => delete gs.finance[k]);
}

function confirmLoadGame(accepted){
  document.getElementById("loadConfirmOverlay").classList.remove("show");
  if(accepted && pendingLoad) applyLoadedState(pendingLoad.state);
  pendingLoad = null;
}

// Rotation: in englischen Wochen muede Stammspieler automatisch schonen.
function toggleAutoRotate(){
  gameState.autoRotate = !gameState.autoRotate;
  refreshSquadViews();
}

// --- Jugendkader ---

function handlePromoteYouth(playerId){
  const result = promoteYouthPlayer(gameState, playerId);
  showToast(result.message, result.success ? "success" : "error");
  if(result.success){
    closePlayerModal();
    refreshSquadViews();
  }
}

function handleDemoteToYouth(playerId){
  const result = demoteToYouthSquad(gameState, playerId);
  showToast(result.message, result.success ? "success" : "error");
  if(result.success){
    closePlayerModal();
    refreshSquadViews();
  }
}

function handlePickYouthCandidate(index){
  const kandidaten = gameState.pendingYouthCandidates || [];
  const spieler = kandidaten[index];
  if(!spieler || spieler.__gewaehlt) return;

  const gewaehlt = kandidaten.filter(k => k.__gewaehlt).length;
  if(gewaehlt >= YOUTH_INTAKE_MAX_PICK){
    showToast(`Mehr als ${chatNumber(YOUTH_INTAKE_MAX_PICK)} gehen nicht.`, "info");
    return;
  }

  const result = addToYouthSquad(gameState, spieler);
  if(!result.success){ showToast(result.message, "error"); return; }

  spieler.__gewaehlt = true;
  renderYouthIntakeModal();
}

function finishYouthIntake(){
  const kandidaten = gameState.pendingYouthCandidates || [];
  kandidaten.forEach(k => { if(!k.__gewaehlt) releasePlayerName(k.name); });

  gameState.pendingYouthCandidates = null;
  closeYouthIntakeModal();
  refreshSquadViews();
}

// --- Ausbau ---

function handleBuild(key){
  if(!buildFacility(gameState, key)) return;
  showToast(`${FACILITIES[key].label}: Es wird gebaut.`, "success");
  renderAll(gameState);
}
