// ============================================
// FACILITIES.JS - Ausbau des Vereins
// ============================================
// Eine Baustelle je Sommer, bezahlt vom Verein. Vier Bereiche mit je fuenf
// Stufen, die dauerhaft wirken. "academy" hebt Infrastruktur und Jugendtrainer
// der Akademie zusammen (academy.js).

function createFreshFacilities(){
  return { stadium: 0, coaching: 0, medical: 0 };
}

function ensureFacilities(gameState){
  gameState.facilities = Object.assign(createFreshFacilities(), gameState.facilities);
  return gameState.facilities;
}

function getFacilityLevel(gameState, key){
  if(key === "academy"){
    const a = ensureAcademy(gameState);
    return Math.floor((a.infra + a.coaches) / 2);
  }
  return (gameState && gameState.facilities && gameState.facilities[key]) || 0;
}

function canBuild(gameState, key){
  if(key !== "academy") return getFacilityLevel(gameState, key) < FACILITY_LEVELS;
  const a = ensureAcademy(gameState);
  return a.infra < FACILITY_LEVELS || a.coaches < FACILITY_LEVELS;
}

// Diese Saison schon gebaut, oder nichts mehr zu bauen?
function getBuildBlock(gameState){
  if(gameState.seasonEnded) return "Nächsten Sommer wieder.";
  const gebaut = ensureSeasonFinance(gameState).built;
  if(gebaut) return `Diesen Sommer: ${FACILITIES[gebaut].label}.`;
  return Object.keys(FACILITIES).some(k => canBuild(gameState, k)) ? null : "Alles fertig.";
}

// Ein Grossklub baut groesser: Kosten nach Finanzkraft (Wurzel). Sie gehen
// von der Vereinskasse ab, soweit sie reicht.
function buildFacility(gameState, key){
  if(!FACILITIES[key] || getBuildBlock(gameState) || !canBuild(gameState, key)) return false;
  const kosten = roundBudget(FACILITY_COSTS[getFacilityLevel(gameState, key)] * Math.sqrt(getFinanceScale(gameState)));
  gameState.clubReserve = Math.max(0, (gameState.clubReserve || 0) - kosten);
  if(key === "academy"){
    const a = ensureAcademy(gameState);
    a.infra = Math.min(FACILITY_LEVELS, a.infra + 1);
    a.coaches = Math.min(FACILITY_LEVELS, a.coaches + 1);
  } else ensureFacilities(gameState)[key]++;
  ensureSeasonFinance(gameState).built = key;
  return true;
}

// ---------- Wirkungen ----------
// Jede Wirkung wird an genau einer Stelle abgefragt, damit sie nachvollziehbar
// bleibt und nicht versehentlich doppelt zaehlt.

function getStadiumRevenueBonus(gameState){
  return 1 + getFacilityLevel(gameState, "stadium") * FACILITIES.stadium.perLevel;
}

function getCoachingDevBonus(gameState){
  return 1 + getFacilityLevel(gameState, "coaching") * FACILITIES.coaching.perLevel;
}

function getMedicalInjuryFactor(gameState){
  return Math.max(0.2, 1 - getFacilityLevel(gameState, "medical") * FACILITIES.medical.perLevel);
}
