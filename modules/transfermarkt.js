// ============================================
// TRANSFERMARKT.JS - Transferfenster und Vereinsstaerke
// ============================================
// Kaeufe und Verkaeufe laufen ueber den Weltpool (pool.js).

// Aktuelle Vereinsstaerke aus dem Ligapool, nicht der eingefrorene
// Startwert in CLUBS.
function getOwnClubStrength(gameState){
  const pool = getAllLeagueClubs(gameState);
  const club = pool.find(c => c.name === gameState.clubName);
  if(club) return club.strength;
  const fallback = CLUBS.find(c => c.name === gameState.clubName);
  return fallback ? fallback.strength : 70;
}

function isTransferWindowOpen(currentMatchday1Based){
  return getTransferWindows().some(([start, end]) =>
    currentMatchday1Based >= start && currentMatchday1Based <= end
  );
}

function getNextWindowStart(currentMatchday1Based){
  for(const [start] of getTransferWindows()){
    if(currentMatchday1Based < start) return start;
  }
  return null;
}

function getCurrentWindowEnd(currentMatchday1Based){
  const win = getTransferWindows().find(([start, end]) =>
    currentMatchday1Based >= start && currentMatchday1Based <= end
  );
  return win ? win[1] : null;
}

// Eine Stelle fuer die Fensterpruefung, damit sie nicht umgangen werden kann,
// wenn ein Tab oder Dialog den Markt auf einem anderen Weg erreichbar macht.
function checkTransferWindow(gameState){
  const currentDay = gameState.matchday + 1;
  if(isTransferWindowOpen(currentDay)) return { open: true };

  const nextStart = getNextWindowStart(currentDay);
  return {
    open: false,
    message: nextStart
      ? `Transferfenster geschlossen bis Spieltag ${nextStart}`
      : "Transferfenster geschlossen bis Saisonende"
  };
}

