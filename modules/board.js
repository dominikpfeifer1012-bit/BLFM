// ============================================
// BOARD.JS - Vorstand, Saisonziel und Geduld
// ============================================

// Rang 1 = staerkster Verein der Liga. Gleich starke Vereine teilen sich den Rang.
function getStrengthRankInDivision(clubStrength, division){
  if(!gameState) return null;
  const pool = getLeaguePool(gameState, division) || [];
  if(pool.length === 0) return null;
  return 1 + pool.filter(c => c.strength > clubStrength).length;
}

function getSeasonGoal(clubStrength, division){
  const konfig = getDivisionConfig(division);
  const list = (konfig && konfig.goals) || BOARD_GOALS_DIV1;
  const rang = getStrengthRankInDivision(clubStrength, division);
  if(rang != null) return list.find(g => rang <= g.maxRank) || list[list.length - 1];
  return list.find(g => clubStrength >= g.minStrength) || list[list.length - 1];
}

// Der Vorstand misst am Kader und am Anspruch des Vereins: Wer aufruestet,
// soll mehr liefern, und wer den Kader verfallen laesst, wird trotzdem an der
// Groesse des Vereins gemessen.
function getBoardReferenceStrength(gameState){
  const kader = (gameState.squad || []).length ? teamRating(gameState.squad, 1) : 0;
  return Math.max(getOwnClubStrength(gameState), kader, getClubAmbition(gameState));
}

// ---------- Anspruch des Vereins ----------

function getClubAmbition(gameState){
  if(gameState.clubAmbition != null) return gameState.clubAmbition;
  return gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
}

// Beim Antritt: ein gefallener Grosser will zurueck (Fundament des Vereins).
function getInitialAmbition(club){
  return Math.round(Math.max(club.strength, club.baseStrength || 0) * 10) / 10;
}

// Aeltere Spielstaende: das beste Standing der letzten Jahre beim selben
// Verein, je Jahr um den ueblichen Rueckgang vermindert.
function ensureClubAmbition(gameState){
  if(gameState.clubAmbition != null) return gameState.clubAmbition;
  let anspruch = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  (gameState.seasonHistory || []).slice(-8).forEach(h => {
    if(h.club === gameState.clubName && h.stature != null){
      anspruch = Math.max(anspruch, h.stature - AMBITION_MAX_FALL * Math.max(0, gameState.season - h.season));
    }
  });
  gameState.clubAmbition = Math.round(anspruch * 10) / 10;
  return gameState.clubAmbition;
}

function updateClubAmbition(gameState){
  const vorher = ensureClubAmbition(gameState);
  const abstand = gameState.clubStature - vorher;
  let neu = vorher;
  if(abstand > 0) neu += Math.min(AMBITION_MAX_RISE, abstand * AMBITION_RISE_SHARE);
  else if(gameState.budget < getUsualTransferBudget(gameState)) neu += Math.max(-AMBITION_MAX_FALL, abstand);
  gameState.clubAmbition = Math.round(neu * 10) / 10;
  return gameState.clubAmbition;
}

function createFreshBoard(clubStrength, division, carryPatience){
  const goal = getSeasonGoal(clubStrength, division);
  // Das Vereinsprofil verschiebt den Anspruch um einen Platz.
  // Nur Bereichsziele verschieben: Meister, Aufstieg, Relegation und
  // Klassenerhalt haengen an festen Plaetzen.
  const profil = getOwnProfile();
  let verschiebung = profil ? profil.target : 0;
  if(verschiebung < 0 && goal.target < 4) verschiebung = 0;
  if(verschiebung > 0 && (goal.maxRank >= 99 || goal.target < 4)) verschiebung = 0;
  const ziel = Math.max(1, goal.target + verschiebung);
  return {
    patience: carryPatience != null ? carryPatience : BOARD_START_PATIENCE,
    goalLabel: goal.label,
    targetPosition: ziel,
    checkpointsDone: 0,
    dismissed: false,
    credit: 0,
    history: []
  };
}

// Pokalerfolge zaehlen mit: eine gute Pokalsaison federt eine maue Liga ab.
function addBoardCredit(gameState, amount){
  if(!gameState.board) return;
  gameState.board.credit = (gameState.board.credit || 0) + amount;
}

// Die letzte Bewertung faellt auf den letzten Spieltag der eigenen Liga
// (34 oder 38), die ersten beiden bleiben nach der Hin- bzw. Rueckrunde fest.
function getBoardCheckpoints(gameState){
  const gs = gameState || window.gameState;
  return [scaleMatchday(BOARD_CHECKPOINTS[0], gs), scaleMatchday(BOARD_CHECKPOINTS[1], gs), getSeasonMatchdays(gs)];
}

function isBoardCheckpoint(matchday){
  return getBoardCheckpoints().includes(matchday);
}

function evaluateBoard(gameState){
  const board = gameState.board;
  if(!board || board.dismissed) return null;

  const sorted = getSortedStandings(gameState.teams);
  const position = sorted.findIndex(t => t.name === gameState.clubName) + 1;
  if(position === 0) return null;

  const rankDelta = board.targetPosition - position;
  const credit = board.credit || 0;

  // Erst den Ligaanteil deckeln, DANN den Pokalbonus draufrechnen. Andernfalls
  // waere der Bonus bei einer sehr schlechten Platzierung komplett unsichtbar,
  // weil der Ausschlag schon am unteren Anschlag klebt.
  // Ziel genau erreicht zaehlt als Erfolg, nicht als Stillstand.
  const ligaAnteil = Math.max(-BOARD_MAX_SWING, Math.min(BOARD_MAX_SWING,
    Math.max(rankDelta * BOARD_PATIENCE_PER_RANK, rankDelta >= 0 ? BOARD_GOAL_MET_BONUS : -Infinity)));
  let swing = Math.max(-BOARD_MAX_SWING, Math.min(BOARD_MAX_SWING, ligaAnteil + credit));
  // Schwierigkeit: wie hart Rueckschlaege den Vorstand treffen
  if(swing < 0) swing = Math.round(swing * getDifficulty(gameState).patienceLoss);
  // Vereinsprofil: ein Grossklub verzeiht weniger als ein Kultklub.
  if(swing < 0) swing = Math.round(swing * getOwnProfile(gameState).patience);
  // Eine Spielweise, die zum Verein passt, kommt beim Vorstand an.
  if(ideaFitsClub(gameState, gameState.clubName)) swing += IDEA_FIT_PATIENCE;

  // Der Bonus soll spuerbar bleiben, auch wenn der Ligaanteil am Anschlag ist.
  if(credit > 0 && swing <= ligaAnteil) swing = Math.min(BOARD_MAX_SWING, ligaAnteil + Math.round(credit / 2));

  const before = board.patience;
  board.patience = Math.min(BOARD_MAX_PATIENCE, Math.round(board.patience + swing));
  board.checkpointsDone += 1;
  board.credit = 0;

  // Uebererfuellung wird belohnt: zusaetzliches Transferbudget, sobald der
  // Verein deutlich besser dasteht als gefordert.
  let reward = 0;
  const ueber = board.targetPosition - position;
  if(ueber >= BOARD_REWARD_MIN_RANKS){
    const faktor = getOwnRevenueFactor();
    reward = Math.min(BOARD_REWARD_MAX,
      Math.round(ueber * BOARD_REWARD_PER_RANK * faktor / 50000) * 50000);
    gameState.budget = addToBudget(gameState.budget, reward);
  }

  const entry = {
    matchday: gameState.matchday,
    position: position,
    target: board.targetPosition,
    swing: swing,
    reward: reward,
    patienceBefore: before,
    patienceAfter: board.patience
  };
  board.history.push(entry);

  if(board.patience <= 0){
    board.patience = 0;
    board.dismissed = true;
    entry.dismissed = true;
  }

  return entry;
}

function getBoardMood(board){
  if(!board) return { label: "—", tone: "info" };
  if(board.dismissed) return { label: "Entlassen", tone: "loss" };
  if(board.patience >= 75) return { label: "Er mag dich", tone: "win" };
  if(board.patience >= 50) return { label: "Er lässt dich machen", tone: "win" };
  if(board.patience >= BOARD_WARN_THRESHOLD) return { label: "Er wird nervös", tone: "draw" };
  return { label: "Er telefoniert schon mit anderen", tone: "loss" };
}

function getNextBoardCheckpoint(matchday){
  return getBoardCheckpoints().find(cp => cp > matchday) || null;
}


// ============================================
// Angebote nach einer Entlassung
// ============================================
// Statt nur neu anfangen zu koennen, bekommt der Trainer Angebote von
// kleineren Vereinen. Die Karriere laeuft weiter, nur eben woanders.
function generateJobOffers(gameState){
  const letzteStaerke = gameState.clubStature != null
    ? gameState.clubStature : getOwnClubStrength(gameState);

  ensureLeaguePools(gameState);
  const alle = gameState.leaguePools.flatMap((pool, idx) =>
    pool.map(c => ({ name: c.name, strength: c.strength, division: idx + 1 }))
  ).filter(c => c.name !== gameState.clubName);

  const passend = alle.filter(c =>
    c.strength <= letzteStaerke - JOB_OFFER_MIN_STRENGTH_DROP &&
    c.strength >= letzteStaerke - JOB_OFFER_MAX_STRENGTH_DROP);

  // Falls das Feld zu duenn ist, mit den naechstschwaecheren auffuellen.
  const pool = passend.length >= JOB_OFFER_COUNT ? passend
    : alle.filter(c => c.strength < letzteStaerke)
          .sort((a, b) => b.strength - a.strength)
          .slice(0, JOB_OFFER_COUNT * 2);

  // Wer schon beim schwaechsten Verein war, bekommt Angebote der schwaechsten
  // Vereine — nicht zufaellige aus allen Ligen (vorher kamen dann HSV & Co.).
  const rueckfall = [...alle].sort((a, b) => a.strength - b.strength).slice(0, JOB_OFFER_COUNT * 2);
  const auswahl = shuffleArray(pool.length > 0 ? pool : rueckfall).slice(0, JOB_OFFER_COUNT);

  return auswahl.map(c => describeJobOffer(gameState, c));
}

// ---------- Trainer-Ruf und Angebote bei Erfolg ----------
// Bisher kamen Jobangebote nur nach einer Entlassung, und zwar immer von
// schwaecheren Vereinen. Jetzt waechst mit dem Erfolg der Ruf, und nach
// guten Saisons melden sich groessere Vereine.

function getReputation(gameState){
  return gameState.reputation != null ? gameState.reputation : REPUTATION_START;
}

function changeReputation(gameState, delta){
  gameState.reputation = Math.max(0, Math.min(100, Math.round((getReputation(gameState) + delta) * 10) / 10));
  return gameState.reputation;
}

function getReputationLabel(wert){
  return wert >= 85 ? "Weltklasse" : wert >= 70 ? "Gefragt" : wert >= 55 ? "Anerkannt"
       : wert >= 40 ? "Solide" : wert >= 25 ? "Umstritten" : "Angeschlagen";
}

// Welchen Ruf eine Platzierung wert ist: so viel, wie der Verein verlangt,
// der seiner Staerke nach auf diesem Platz stuende.
function getPerformanceLevel(gameState, position, division){
  const staerken = (getLeaguePool(gameState, division) || []).map(c => c.strength).sort((a, b) => b - a);
  if(!staerken.length) return getReputation(gameState);
  return getJobRequirement(staerken[Math.max(0, Math.min(staerken.length, position) - 1)]);
}

// Saisonbilanz in Ruf umrechnen. teile: die Gruende fuer Protokoll und Anzeige.
// Europapokal-Titel zaehlen schon beim Gewinn (uefa.js), hier nicht doppelt.
function updateReputationForSeason(gameState, info){
  const teile = [];
  const plus = (text, wert) => { const w = Math.round(wert * 10) / 10; if(Math.abs(w) >= 0.5) teile.push({ text, wert: w }); };
  const ruf = getReputation(gameState), erreicht = info.position <= info.target;
  let eindruck = 1;
  if(info.level != null){
    const zug = (info.level - ruf) * REPUTATION_LEVEL_SHARE;
    plus("Niveau", erreicht && zug < 0 ? zug * REPUTATION_MET_PULL : zug);
    // Ein leichtes Ziel zu uebertreffen macht keinen Weltklassetrainer.
    eindruck = Math.max(0, Math.min(1, (info.level + REPUTATION_IMPRESS_GAP - ruf) / REPUTATION_IMPRESS_GAP));
  }
  const raenge = Math.max(REPUTATION_RANK_MIN, Math.min(REPUTATION_RANK_MAX, (info.target - info.position) * REPUTATION_PER_RANK));
  plus(erreicht ? "über Ziel" : "unter Ziel", raenge > 0 ? raenge * eindruck : raenge);
  if(info.champion) plus("Meister", REPUTATION_CHAMPION);
  if(info.cupWinner) plus("Pokalsieg", REPUTATION_CUP);
  if(info.promoted) plus("Aufstieg", REPUTATION_PROMOTION);
  if(info.relegated) plus("Abstieg", -REPUTATION_RELEGATION);
  if(info.growth > 0) plus("Verein entwickelt", Math.min(REPUTATION_GROWTH_MAX, info.growth));
  const delta = Math.max(-14, Math.min(18, teile.reduce((s, t) => s + t.wert, 0)));
  return { delta, teile, neu: changeReputation(gameState, delta) };
}

function generateSuccessOffers(gameState, position, target){
  if(position > target) return [];
  const ruf = getReputation(gameState);
  const chance = Math.min(0.9, 0.2 + (target - position) * 0.12 + (ruf - 40) / 100);
  if(Math.random() > chance) return [];
  const eigene = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  const land = getOwnCountry(gameState), star = ruf >= JOB_STAR_REPUTATION;
  ensureLeaguePools(gameState);
  // Groessere Vereine, soweit der Ruf traegt. Um einen Startrainer werben auch
  // gleich grosse Vereine aus dem Ausland.
  const alle = gameState.leaguePools.flatMap((pool, idx) => pool.map(c => ({ name: c.name, strength: c.strength, division: idx + 1 })))
    .filter(c => c.name !== gameState.clubName && getJobRequirement(c.strength) <= ruf + JOB_SUCCESS_REP_MARGIN
      && (c.strength >= eigene + 3 || (star && c.strength >= eigene - 3 && getDivisionCountry(c.division) !== land)));
  return shuffleArray(alle).slice(0, randInt(1, 3)).map(c => describeJobOffer(gameState, c));
}
