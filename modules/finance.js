// ============================================
// FINANCE.JS - Vereinskonto, Abrechnung, Trainingslager, Gehaltsbudget
// ============================================
// Der Trainer hat zwei Toepfe: Transferbudget (gameState.budget) und
// Gehaltsbudget (getSalaryFrame). Zuschauer, Siegpraemien, Gehaelter und
// Unterhalt laufen ueber das Vereinskonto (gameState.clubFlow). Abgerechnet
// wird zweimal im Jahr, vor dem Winterfenster und am Saisonende: Was uebrig
// ist, kommt ins Transferbudget, was fehlt, geht davon ab. Zwischendurch
// aendern nur Transfers und Pokalpraemien das Budget.

// Alles, was pro Saison neu entschieden wird, liegt unter gameState.finance
// und wird beim ersten Zugriff in einer neuen Saison frisch angelegt.
function ensureSeasonFinance(gameState){
  if(!gameState.finance || gameState.finance.season !== gameState.season){
    gameState.finance = { season: gameState.season, camp: null, built: null };
  }
  return gameState.finance;
}

function getFinanceScale(gameState){
  return 0.2 + getOwnRevenueFactor();
}

function roundBudget(x){ return Math.round(x / 50000) * 50000; }

// ---------- Vereinskonto ----------

function getSponsorMoney(gameState){
  return roundBudget(SPONSOR_BASE * getFinanceScale(gameState) * getOwnProfile(gameState).revenue);
}

// Ein Spieltag: Einnahmen und Siegpraemie gegen Gehaelter und Unterhalt.
function bookMatchday(gameState, praemie){
  // Das Stadion hebt nur die Kommerzeinnahmen, nicht das Preisgeld.
  const einnahmen = Math.round(getMatchdayRevenue(getOwnRevenueFactor()) * getStadiumRevenueBonus(gameState) * getOwnProfile(gameState).revenue);
  const kosten = getMatchdaySalaryCost(gameState.squad, gameState.youthSquad) + getFacilityUpkeep(gameState) + getAcademyUpkeep(gameState);
  gameState.clubFlow = (gameState.clubFlow || 0) + einnahmen + praemie - kosten;
}

// Abrechnung mit dem Transferbudget. Ein Minus gleicht zuerst die
// Vereinskasse aus, davon merkt der Trainer nichts.
function settleClubFlow(gameState){
  const saldo = Math.round((gameState.clubFlow || 0) / 10000) * 10000;
  gameState.clubFlow = 0;
  gameState.budget = addToBudget(gameState.budget, saldo);
  coverDebtFromReserve(gameState);
  return saldo;
}

// Uebliches Transferbudget eines Vereins dieser Groesse.
function getUsualTransferBudget(gameState){
  const stature = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  return roundBudget(getClubStartBudget(gameState, gameState.clubName, stature) * getDifficulty(gameState).budget);
}

// Was am Saisonende ueber dem ueblichen Budget liegt, holt sich der Verein zur
// Haelfte. Sonst lagen nach zehn Jahren 150 bis 250 Mio. herum. Aus der
// Vereinskasse (gameState.clubReserve) kommen Bauprojekte, Hilfe bei Schulden
// und das Extra vom Praesidenten.
function sweepToReserve(gameState){
  const ueber = gameState.budget - getUsualTransferBudget(gameState);
  const betrag = ueber > 0 ? Math.floor(ueber * RESERVE_SWEEP_SHARE / 10000) * 10000 : 0;
  gameState.budget -= betrag;
  gameState.clubReserve = (gameState.clubReserve || 0) + betrag;
  return betrag;
}

function coverDebtFromReserve(gameState){
  if(gameState.budget >= 0 || !(gameState.clubReserve > 0)) return 0;
  const betrag = Math.min(-gameState.budget, gameState.clubReserve);
  gameState.budget += betrag;
  gameState.clubReserve -= betrag;
  return betrag;
}

// ---------- Saisonstart und Winter: der Praesident meldet sich ----------

// Sponsor aufs Konto, dann die Ansage. weg: was der Verein einbehalten hat.
function openSeasonBudget(gameState, art, weg){
  gameState.budget = addToBudget(gameState.budget, getSponsorMoney(gameState));
  const viel = (weg || 0) > gameState.budget * 0.1;
  ring(gameState, "praesident", viel ? "seasonSwept" : art, { club: gameState.clubName, geld: chatMoney(gameState.budget),
    gehalt: chatMoney(getSalaryFrame(gameState)), weg: chatMoney(weg || 0), ziel: gameState.board.goalLabel }, { must: true });
  // Nach ein paar Spieltagen fragt er nicht mehr, gebaut werden kann trotzdem.
  if(!getBuildBlock(gameState)) ring(gameState, "praesident", "build", null, { ask: ["bau", {}, BUILD_ASK_UNTIL] });
  if(canBookCamp(gameState)) ring(gameState, "co", "camp", null, { ask: ["lager", {}, 0] });
}

function openWinterWindow(gameState){
  const saldo = settleClubFlow(gameState), klein = Math.abs(saldo) < getUsualTransferBudget(gameState) * 0.02;
  ring(gameState, "praesident", klein ? "winterZero" : saldo > 0 ? "winterPlus" : "winterMinus", { geld: chatMoney(saldo) }, { must: true });
}

// ---------- Trainingslager ----------

function getCampOffers(gameState){
  const s = getFinanceScale(gameState);
  return CAMP_TIERS.map(t => Object.assign({}, t, { cost: roundBudget(t.costBase * s) }));
}

function canBookCamp(gameState){
  return gameState.matchday === 0 && !gameState.seasonEnded && !ensureSeasonFinance(gameState).camp;
}

function bookCamp(gameState, key){
  const lager = getCampOffers(gameState).find(c => c.key === key);
  if(!lager || !canBookCamp(gameState) || lager.cost > gameState.budget) return false;
  gameState.budget -= lager.cost;
  ensureSeasonFinance(gameState).camp = { key: lager.key, boost: lager.boost, untilMatchday: lager.matchdays };
  gameState.squad.forEach(p => setMorale(p, getMorale(p) + lager.morale));
  return true;
}

// Formschub aus dem Trainingslager fuer die ersten Spieltage.
function getCampBoost(gameState){
  const fin = gameState.finance;
  if(!fin || fin.season !== gameState.season || !fin.camp) return 0;
  return gameState.matchday < fin.camp.untilMatchday ? fin.camp.boost : 0;
}

// ---------- Extra vom Praesidenten ----------
// Einmal je Saison bietet er etwas aus der Vereinskasse an, wenn er zufrieden
// ist. Wer es nimmt, wird strenger beobachtet.

function getSpecialBudget(gameState){
  const roh = Math.min((gameState.clubReserve || 0) * SPECIAL_BUDGET_SHARE,
    getUsualTransferBudget(gameState) * SPECIAL_BUDGET_MAX_SHARE);
  const betrag = Math.floor(roh / 50000) * 50000, board = gameState.board;
  return { amount: betrag, blocked: gameState.seasonEnded || !!ensureSeasonFinance(gameState).extra || betrag < SPECIAL_BUDGET_MIN
    || !board || board.dismissed || board.patience < SPECIAL_BUDGET_PATIENCE || !isTransferWindowOpen(gameState.matchday + 1) };
}

// Im Sommer mal so, mal so; wer da nichts hoerte, bekommt das Angebot im Winter.
function maybeOfferSpecialBudget(gameState){
  const fin = ensureSeasonFinance(gameState), s = getSpecialBudget(gameState);
  // Einmal je Saison gewuerfelt, sonst kaeme das Angebot irgendwann sicher.
  if(fin.extraInSummer == null) fin.extraInSummer = Math.random() < SPECIAL_BUDGET_SUMMER_CHANCE;
  const sommer = gameState.matchday < getSeasonMatchdays(gameState) / 3;
  if(s.blocked || fin.extraAsked || (sommer && !fin.extraInSummer)) return;
  fin.extraAsked = true;
  ring(gameState, "praesident", "extra", { geld: chatMoney(s.amount) }, { ask: ["extra"], id: "extra" });
}

function grantSpecialBudget(gameState){
  const s = getSpecialBudget(gameState);
  if(s.blocked) return 0;
  gameState.clubReserve -= s.amount;
  gameState.budget = addToBudget(gameState.budget, s.amount);
  gameState.board.patience -= SPECIAL_BUDGET_COST;
  ensureSeasonFinance(gameState).extra = s.amount;
  return s.amount;
}

function declineSpecialBudget(gameState){
  ensureSeasonFinance(gameState).extra = -1;
  gameState.board.patience = Math.min(BOARD_MAX_PATIENCE, gameState.board.patience + SPECIAL_BUDGET_DECLINED);
}

// ---------- Gehaltsbudget ----------
// Wird je Saison einmal festgelegt: nach Standing oder Kaderstaerke, aber nie
// unter dem, was der Kader schon kostet. Er begrenzt Verpflichtungen, nicht
// Vertraege. Ein Aufsteiger waechst damit um etwa fuenf Punkte je Saison.

function getSalaryFrame(gameState){
  const fin = ensureSeasonFinance(gameState);
  if(fin.salaryFrame == null){
    const stature = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
    const niveau = Math.max(stature, teamRating(gameState.squad, gameState.matchday + 1)) + SALARY_FRAME_MARGIN;
    const nachNiveau = SALARY_FRAME_PLAYERS * calculatePlayerSalary(niveau, SALARY_FULL_AGE + 1);
    const laufend = getSquadSalaryTotal(gameState.squad) * SALARY_FRAME_MIN_ROOM;
    fin.salaryFrame = roundBudget(Math.max(nachNiveau, laufend));
  }
  return fin.salaryFrame;
}

function getSalaryRoom(gameState){
  return getSalaryFrame(gameState) - getSquadSalaryTotal(gameState.squad);
}

function sayTooExpensive(wert){ return `${fmtMoney(wert)} haben wir nicht.`; }

function saySalaryLimit(gameState){
  const frei = getSalaryRoom(gameState);
  return frei > 0 ? `Das Gehalt sprengt den Rahmen. Frei sind ${fmtMoney(frei)}.` : "Für neue Gehälter ist kein Geld mehr da.";
}

// Gehalt, das ein Spieler vom Markt bei uns verlangt.
function getOfferedSalary(player){
  return getTermsSalary(player, getTermsStance(gameState, player).ask);
}

// Balken fuer den Transfermarkt.
function renderSalaryFrame(gameState){
  const rahmen = getSalaryFrame(gameState), stand = getSquadSalaryTotal(gameState.squad);
  const pct = Math.min(100, stand / rahmen * 100);
  const farbe = stand > rahmen ? "var(--loss)" : pct > 92 ? "#FCA311" : "var(--win)";
  return `<div class="salaryFrame"><span>Gehälter <b class="num">${fmtMoney(stand)}</b> von <b class="num">${fmtMoney(rahmen)}</b></span>
    <span class="bar"><i style="width:${pct}%; background:${farbe};"></i></span></div>`;
}

// Unterhalt aller ausgebauten Anlagen pro Spieltag.
function getFacilityUpkeep(gameState){
  if(!gameState.facilities) return 0;
  const stufen = Object.values(gameState.facilities).reduce((s, v) => s + (v || 0), 0);
  return Math.round(stufen * FACILITY_UPKEEP_PER_LEVEL * Math.sqrt(getFinanceScale(gameState) + 0.05) / 1000) * 1000;
}
