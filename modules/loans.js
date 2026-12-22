// ============================================
// LOANS.JS - Leihen in beide Richtungen
// ============================================
// Verleihen: Junge Spieler sammeln woanders Spielpraxis (gameState.loans).
// Ausleihen: Spieler anderer Vereine bis Saisonende im eigenen Kader
// (player.isOnLoan, player.loan). Verhandelt wird ueber Gebuehr, Gehaltsanteil
// und Kaufoption, Kern in negotiation.js.

// ---------- Eigene Spieler verleihen ----------
// Waehrend der Leihe zaehlen sie nicht zum Kader und kosten kein Gehalt.

function ensureLoans(gameState){
  if(!Array.isArray(gameState.loans)) gameState.loans = [];
  return gameState.loans;
}

function canLoanOut(gameState, player){
  if(player.isOnLoan) return `${player.name} ist nur geliehen.`;
  if(!checkTransferWindow(gameState).open) return "Verleihen geht nur, solange das Transferfenster offen ist.";
  if(player.age > LOAN_MAX_AGE) return `Verliehen werden nur Spieler bis ${LOAN_MAX_AGE} Jahre.`;
  if(!canSellFromSquad(gameState.squad)) return `Kader zu klein (Minimum ${MIN_SQUAD_SIZE} Spieler).`;
  return null;
}

function loanOutPlayer(gameState, playerId){
  const idx = gameState.squad.findIndex(p => p.id === playerId);
  if(idx === -1) return { success: false, message: "Spieler nicht gefunden." };
  const player = gameState.squad[idx];
  const sperre = canLoanOut(gameState, player);
  if(sperre) return { success: false, message: sperre };
  const club = findNewClubFor(gameState, player);
  gameState.squad.splice(idx, 1);
  pruneLineup(gameState);
  ensureLoans(gameState).push({ player, club: club ? club.name : "einem anderen Verein", fromMatchday: gameState.matchday });
  gameState.incomingOffers = ensureOffers(gameState).filter(o => o.playerId !== player.id);
  return { success: true, message: `🔁 ${player.name} wird bis Saisonende an ${club ? club.name : "einen anderen Verein"} verliehen.` };
}

// Zum Saisonende: Leihspieler kehren zurueck, mit Entwicklung je nach Leihdauer.
function returnLoans(gameState){
  const zurueck = [];
  ensureLoans(gameState).forEach(l => {
    const p = l.player;
    const anteil = Math.max(0.3, getSeasonShare(gameState, l.fromMatchday || 0));
    const raum = Math.max(0, p.maxStrength - p.strength);
    const gewinn = Math.min(raum, randFloat(LOAN_GAIN_MIN, LOAN_GAIN_MAX) * anteil * (p.age <= 20 ? 1.2 : 1));
    const vorher = Math.round(p.strength);
    if(gewinn > 0){ applyAttributeChange(p, gewinn); refreshPlayerValue(p); }
    setMorale(p, getMorale(p) + 5);
    p.consecutiveStarts = 0;
    p.loanPractice = anteil;   // Spielpraxis zaehlt fuer die Entwicklung (academy.js)
    gameState.squad.push(p);
    zurueck.push({ name: p.name, club: l.club, vorher, nachher: Math.round(p.strength) });
  });
  gameState.loans = [];
  return zurueck;
}

// Anteil der Saison, der ab diesem Spieltag noch bleibt.
function getSeasonShare(gameState, matchday){
  const spieltage = getSeasonMatchdays(gameState);
  return Math.max(0, spieltage - matchday) / spieltage;
}

// ---------- Spieler ausleihen ----------

function getBorrowed(gameState){
  return (gameState.squad || []).filter(p => p.isOnLoan);
}

// Wen geben Vereine her: Talente, die Spielpraxis brauchen, und Spieler aus
// der zweiten Reihe. Leistungstraeger nur fest.
function getBorrowBlock(gameState, player){
  if(!player.clubName) return "Er ist vereinslos.";
  if(player.age > BORROW_MAX_AGE || isContractExpiring(player)) return `${player.clubName} gibt ihn nur fest ab.`;
  const verein = getClubFacts(gameState, player.clubName);
  const jung = player.age <= BORROW_YOUNG_AGE && player.strength <= verein.strength + 1;
  if(!jung && player.strength > verein.strength - BORROW_BELOW_CLUB) return `${player.clubName} gibt ihn nur fest ab.`;
  if(player.strength > getTransferInterestLimit(gameState) - BORROW_INTEREST_GAP) return "Auf Leihbasis kommt er nicht.";
  if(getBorrowed(gameState).length >= BORROW_MAX) return `Mehr als ${BORROW_MAX} Leihspieler lässt der Verband nicht zu.`;
  return null;
}

// Gegenwert, den der Verein fuer die Leihe sehen will: Gebuehr plus Gehalt.
function getBorrowStance(gameState, player){
  const wurf = z => dealRoll(player.id, getWindowKey(gameState), z);
  const rest = getSeasonShare(gameState, gameState.matchday);
  const satz = (player.age <= BORROW_YOUNG_AGE ? BORROW_FEE_YOUNG : BORROW_FEE) + (wurf("leihe") * 2 - 1) * BORROW_FEE_SPREAD;
  const ask = player.value * satz * rest + getBorrowSalary(gameState, player);
  return { ask, limit: ask * dealBetween(BORROW_LIMIT, wurf("leihgrenze")),
    patience: DEAL_PATIENCE + DEAL_PROFILES[getClubFacts(gameState, player.clubName).profile].patience,
    option: roundFee(player.value * dealBetween(BORROW_OPTION_PRICE, wurf("option"))
      * (1 + Math.max(0, player.maxStrength - player.strength) * BORROW_OPTION_TALENT), 1) };
}

// Sein Gehalt bis Saisonende.
function getBorrowSalary(gameState, player){
  return getTermsSalary(player, player.salaryFactor || 1) * getSeasonShare(gameState, gameState.matchday);
}

// paket: { fee, pct, option }
function getBorrowWorth(gameState, player, paket){
  return paket.fee + getBorrowSalary(gameState, player) * paket.pct / 100 - (paket.option ? player.value * BORROW_OPTION_COST : 0);
}

function getBorrowFee(gameState, player, wert, paket){
  return roundFee(Math.max(0, wert - getBorrowWorth(gameState, player, Object.assign({}, paket, { fee: 0 }))), 1);
}

function startBorrowTalk(gameState, playerId){
  const player = getPoolPlayer(gameState.pool, playerId);
  if(!player || getBorrowBlock(gameState, player)) return null;
  const vorhanden = getTalk(gameState, playerId, "leihe");
  if(vorhanden) return vorhanden;
  const t = Object.assign({ id: playerId, seed: "l" + playerId + getWindowKey(gameState), round: 0, phase: "verein" },
    getBorrowStance(gameState, player));
  ensureTalks(gameState)["leihe:" + playerId] = t;
  sayDeal(t, player.age <= BORROW_YOUNG_AGE ? "loanYoung" : "loan");
  return t;
}

function bidForLoan(gameState, playerId, paket, letztes){
  const player = getPoolPlayer(gameState.pool, playerId), t = getTalk(gameState, playerId, "leihe");
  if(!player || !t || t.phase !== "verein") return { success: false, message: "Kein offenes Gespräch." };
  const gehalt = Math.round(getTermsSalary(player, player.salaryFactor || 1) * paket.pct / 100);
  const sperre = getTalkBlock(gameState, player) || getBorrowBlock(gameState, player)
    || (paket.fee > gameState.budget ? `Budget reicht nicht (${fmtMoney(paket.fee)}).` : null)
    || (gehalt > getSalaryRoom(gameState) ? `Gehaltsrahmen: Frei sind ${fmtMoney(Math.max(0, getSalaryRoom(gameState)))}.` : null);
  if(sperre) return { success: false, message: sperre };

  const r = haggle(t, getBorrowWorth(gameState, player, paket), 1, letztes);
  t.last = Object.assign({}, paket);
  if(r.status === "ja"){
    sayDeal(t, "loanYes");
    return Object.assign({ status: "ja", say: t.say }, borrowPlayer(gameState, player, Object.assign({}, paket, { option: paket.option ? t.option : null })));
  }
  if(r.status === "aus"){ t.phase = "aus"; sayDeal(t, "loanOut"); }
  else sayDeal(t, r.stur ? "same" : r.fehlt > DEAL_NEAR ? "loanLow" : "loanNear", { f: fmtMoney(getBorrowFee(gameState, player, t.ask, paket)) });
  return { success: true, status: r.status, say: t.say };
}

function borrowPlayer(gameState, player, paket){
  const club = player.clubName, tier = player.clubTier;
  gameState.budget = addToBudget(gameState.budget, -paket.fee);
  gameState.pool.players = gameState.pool.players.filter(p => p.id !== player.id);
  ["clubName", "clubTier", "transferListed", "followCoach", "followSeason", "promise", "sellOn"].forEach(k => delete player[k]);
  Object.assign(player, { isOnLoan: true, loan: { club, tier, pct: paket.pct, option: paket.option || null },
    joinedSeason: gameState.season, consecutiveStarts: 0,
    clubApps: 0, clubGoals: 0, clubSeasons: 0, clubSince: gameState.season, seasonStartStrength: player.strength });
  gameState.squad.push(player);
  return { success: true, player, fee: paket.fee,
    message: `🔁 ${player.name} (${player.pos}, ${Math.round(player.strength)}) kommt bis Saisonende von ${club}`
      + `${paket.fee > 0 ? `, Leihgebühr ${fmtMoney(paket.fee)}` : ""}${paket.option ? `, Kaufoption ${fmtMoney(paket.option)}` : ""}.` };
}

function getOptionSalaryFactor(player){
  return Math.max(player.salaryFactor || 1, TERMS_BASE);
}

// Kaufoption: feststehender Preis, jederzeit bis Saisonende.
function buyBorrowedPlayer(gameState, playerId){
  const player = (gameState.squad || []).find(p => p.id === playerId && p.isOnLoan);
  if(!player || !player.loan.option) return { success: false, message: "Keine Kaufoption." };
  const fee = player.loan.option;
  if(fee > gameState.budget) return { success: false, message: `Budget reicht nicht (${fmtMoney(fee)}).` };
  const wunsch = getOptionSalaryFactor(player);
  if(getTermsSalary(player, wunsch) - getPlayerSalary(player) > getSalaryRoom(gameState)){
    return { success: false, message: `Gehaltsrahmen: Frei sind ${fmtMoney(Math.max(0, getSalaryRoom(gameState)))}.` };
  }
  gameState.budget -= fee;
  const club = player.loan.club;
  delete player.isOnLoan; delete player.loan;
  Object.assign(player, { salaryFactor: wunsch, contractYears: getWishYears(player), joinedSeason: gameState.season, purchaseFee: fee });
  return { success: true, player, fee, message: `✅ Kaufoption gezogen: ${player.name} bleibt, ${fmtMoney(fee)} an ${club}.` };
}

// Saisonende oder Trainerwechsel: Leihspieler gehen zurueck.
function returnBorrowedPlayers(gameState){
  const weg = getBorrowed(gameState);
  if(!weg.length) return [];
  gameState.squad = gameState.squad.filter(p => !p.isOnLoan);
  weg.forEach(p => {
    const nr = getClubDivision(gameState, p.loan.club);
    p.clubName = p.loan.club;
    p.clubTier = nr ? "div" + nr : p.loan.tier;
    p.transferListed = false; p.consecutiveStarts = 0; p.injuredUntilMatchday = 0;
    p.formerCoachApps = Math.max(p.formerCoachApps || 0, p.clubApps || 0);
    p.formerClub = gameState.clubName;
    ["isOnLoan", "loan", "promise"].forEach(k => delete p[k]);
    gameState.pool.players.push(p);
  });
  pruneLineup(gameState);
  return weg;
}

// ---------- Oberflaeche ----------

function handleLoanOut(playerId){
  const r = loanOutPlayer(gameState, playerId);
  showToast(r.message, r.success ? "success" : "error");
  if(r.success){ addLogEntry(gameState, r.message); closePlayerModal(); refreshSquadViews(); renderMarket(gameState); renderLoanPanel(gameState); }
}

function renderLoanPanel(gameState){
  const el = document.getElementById("loanPanel");
  if(!el) return;
  const raus = ensureLoans(gameState), rein = getBorrowed(gameState);
  // Ohne Leihspieler braucht es die Karte nicht.
  const karte = document.getElementById("loanCard");
  if(karte) karte.style.display = raus.length + rein.length ? "" : "none";
  const zeile = (p, rechts) => `<div class="contractRow"><span><b>${p.pos}</b> ${p.name} <span class="muted">· ${Math.round(p.strength)} · ${p.age} J.</span></span>${rechts}</div>`;
  el.innerHTML = rein.map(p => zeile(p, `<span class="muted">von ${p.loan.club}</span>`
      + (p.loan.option ? `<button class="ghost" onclick="openLoanOption('${p.id}')"${p.loan.option > gameState.budget ? " disabled" : ""}>Kaufen · ${fmtMoney(p.loan.option)}</button>` : ""))).join("")
    + raus.map(l => zeile(l.player, `<span class="muted">bei ${l.club}</span>`)).join("");
}
