// ============================================
// GAME-COMPETITIONS.JS - Auswertung von Pokal und Europapokal
// ============================================
// Teil der aufgeteilten Spiellogik. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function processCupResult(cupResult){
  const m = cupResult.ownMatch;
  if(m){
    const gegner = m.home === gameState.clubName ? m.away : m.home, runde = CUP_ROUND_LABELS[cupResult.round - 1];
    if(m.winner === gameState.clubName){
      gameState.budget = addToBudget(gameState.budget, CUP_ROUND_BONUS);
      addBoardCredit(gameState, BOARD_CUP_ROUND_CREDIT);
      if(m.upset) ring(gameState, "kurve", "giantKilled", { gegner }, { w: 60 });
      announceCupDraw();
    } else if(m.upset && cupResult.round < CUP_ROUND_LABELS.length) ring(gameState, "kurve", "cupShame", { gegner }, { w: 80 });
    else if(cupResult.round === CUP_ROUND_LABELS.length) ring(gameState, "kurve", "cupFinalLost", { gegner }, { w: 80 });
    else ring(gameState, "kurve", "cupOut", { gegner, imRunde: inRound(runde) }, { w: 55 });
  }

  if(cupResult.champion === gameState.clubName){
    gameState.budget = addToBudget(gameState.budget, CUP_CHAMPION_BONUS);
    unlockAchievement("cupWinner");
    ring(gameState, "kurve", "cupWin", null, { must: true });
  } else if(cupResult.champion) tick(gameState, `${cupResult.champion} holt den ${getCupName(gameState)}.`, 40);

}

// Naechste Runde: ein Brocken, ein Zwerg oder etwas dazwischen.
function announceCupDraw(){
  const paar = getOwnCupPair(gameState);
  if(!paar) return;
  const daheim = paar.home === gameState.clubName, gegner = daheim ? paar.away : paar.home;
  const d = getTeamStrength(gameState, gegner) - getTeamStrength(gameState, gameState.clubName);
  ring(gameState, "co", d >= CLAIM_TOP_GAP ? "cupDrawHard" : d <= -12 ? "cupDrawEasy" : "cupDraw",
    { runde: CUP_ROUND_LABELS[gameState.cup.round], imRunde: inRound(CUP_ROUND_LABELS[gameState.cup.round]), gegner, ort: isCupFinal(gameState) ? "neutraler Platz" : daheim ? "daheim" : "auswärts" }, { w: 50 });
}
