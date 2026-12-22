// ============================================
// CLAIMS.JS - Ansagen an die Presse
// ============================================
// Drei, vier Mal je Saison will der Boulevard etwas hoeren. Wer gross redet,
// wird daran gemessen: am naechsten Spiel oder am Saisonende. Wer ausweicht,
// hat seine Ruhe.

// when: passt die Lage? Liefert die Angaben fuer die Frage oder null.
// match: am naechsten Spiel gemessen, sonst am Saisonende. ok: Ergebnisse, die
// als gehalten zaehlen.
const CLAIMS = {
  pokal: { ask: "askPokal", bold: "Wir holen das Ding.", tame: "Erst mal die nächste Runde.", match: "cup", ok: ["win"],
    when: (gs, evt, spiel) => evt.type === "cup" && gs.cup.round >= CLAIM_CUP_ROUND ? { runde: evt.label, gegner: getOpponentName(gs, spiel) } : null },
  derby: { ask: "askDerby", bold: "Das Derby gewinnen wir.", tame: "Wir wissen, worum es geht.", match: "league", ok: ["win"],
    when: (gs, evt, spiel) => { const d = evt.type === "league" ? getDerby(spiel.home, spiel.away) : null; return d ? { derby: d.name, gegner: getOpponentName(gs, spiel) } : null; } },
  fluch: { ask: "askFluch", bold: "Damit ist jetzt Schluss.", tame: "Statistik schießt keine Tore.", match: "league", ok: ["win"],
    when: (gs, evt, spiel) => { const gegner = getOpponentName(gs, spiel);
      return evt.type === "league" && isBogey(gs, gegner) ? { gegner, n: chatNumber(getWinless(gs, gegner)) } : null; } },
  keller: { ask: "askKeller", bold: "Wir bleiben drin. Punkt.", tame: "Fragen Sie mich im Mai.",
    when: gs => { const platz = getOwnPosition(gs), unten = getDivisionBelow(gs);
      return unten && gs.matchday >= CLAIM_FROM_MATCHDAY && platz > gs.teams.length - 4 ? { platz, liga: unten } : null; } },
  spitze: { ask: "askSpitze", bold: "Ja. Wir wollen ganz nach oben.", tame: "Wir schauen von Spiel zu Spiel.",
    when: gs => { const platz = getOwnPosition(gs), soll = gs.board.targetPosition;
      return gs.matchday >= CLAIM_FROM_MATCHDAY && platz <= 4 && soll > 1 && platz <= soll ? { platz } : null; } },
  top: { ask: "askTop", bold: "Wir holen da was.", tame: "Mal sehen, was geht.", match: "league", ok: ["win", "draw"],
    when: (gs, evt, spiel) => { const i = evt.type === "league" && Math.random() < CLAIM_TOP_CHANCE ? getNextOpponentInfo(gs) : null;
      return i && i.opponentStrength >= i.ownStrength + CLAIM_TOP_GAP ? { gegner: getOpponentName(gs, spiel) } : null; } }
};

function ensureClaims(gs){
  if(!gs.claims || gs.claims.season !== gs.season) gs.claims = { season: gs.season, n: 0, last: -99, used: [], live: null, open: null, long: null };
  return gs.claims;
}

function getOpponentName(gs, spiel){
  return spiel.home === gs.clubName ? spiel.away : spiel.home;
}

// Name der naechsttieferen Liga oder des Reservekreises darunter.
function getDivisionBelow(gs){
  const land = getOwnCountry(gs), ligen = getCountryDivisions(land), idx = ligen.findIndex(d => d.nr === gs.division);
  if(ligen[idx + 1]) return ligen[idx + 1].label;
  const reserve = getCountryConfig(land).reserve;
  return reserve ? reserve.label : null;
}

// Nach dem Spieltag: Gibt es gerade etwas zu fragen?
function askForClaim(gs){
  const c = ensureClaims(gs);
  if(gs.seasonEnded || (gs.board && gs.board.dismissed) || c.n >= CLAIMS_PER_SEASON || gs.matchday - c.last < CLAIM_GAP) return;
  const evt = getNextEvent(gs), spiel = getOwnMatchSpec(gs, evt);
  if(!spiel) return;
  for(const [key, def] of Object.entries(CLAIMS)){
    if(c.used.includes(key) && key !== "derby") continue;
    const lage = def.when(gs, evt, spiel);
    if(!lage) continue;
    c.n++; c.last = gs.matchday; c.used.push(key); c.live = c.n;
    ring(gs, "boulevard", def.ask, lage, { ask: ["ansage", { key, nr: c.n, gegner: lage.gegner || null }, gs.matchday] });
    return;
  }
}

function changeMood(gs, stimmung, vorstand){
  gs.squad.forEach(p => setMorale(p, getMorale(p) + stimmung));
  if(gs.board && !gs.board.dismissed) gs.board.patience = Math.max(1, Math.min(BOARD_MAX_PATIENCE, gs.board.patience + vorstand));
}

// Grosse Klappe: sofort Schwung in der Kabine, abgerechnet wird spaeter.
function makeClaim(gs, d){
  const c = ensureClaims(gs), def = CLAIMS[d.key];
  changeMood(gs, CLAIM_BOLD_MORALE, 0);
  if(def.match) c.open = { key: d.key, gegner: d.gegner };
  else {
    c.long = d.key;
    if(d.key === "spitze" && gs.board){
      gs.board.targetPosition = Math.max(1, Math.min(gs.board.targetPosition - 1, getOwnPosition(gs)));
      ring(gs, "praesident", "raisedGoal", { soll: gs.board.targetPosition });
    }
  }
  return phoneLine(gs, "claimBold");
}

// Nach jedem eigenen Spiel. result: win | draw | loss, im Pokal zaehlt das
// Weiterkommen. Eine unbeantwortete Frage hat sich damit erledigt.
function settleClaim(gs, comp, gegner, result){
  const c = ensureClaims(gs), offen = c.open;
  c.live = null;
  if(!offen || CLAIMS[offen.key].match !== comp || offen.gegner !== gegner) return;
  c.open = null;
  judgeClaim(gs, offen.key, CLAIMS[offen.key].ok.includes(result));
}

function judgeClaim(gs, key, gehalten){
  changeMood(gs, gehalten ? CLAIM_KEPT_MORALE : -CLAIM_BROKEN_MORALE, gehalten ? CLAIM_KEPT_PATIENCE : -CLAIM_BROKEN_PATIENCE);
  ring(gs, "boulevard", gehalten ? "claimKept" : "claimBroken", { zitat: CLAIMS[key].bold }, { w: gehalten ? 60 : 85 });
}

// Saisonende: "Wir bleiben drin" und Verwandte.
function settleSeasonClaim(gs, abgestiegen, platz){
  const c = ensureClaims(gs);
  if(c.long === "keller") judgeClaim(gs, "keller", !abgestiegen);
  if(c.long === "spitze" && gs.board) judgeClaim(gs, "spitze", platz <= gs.board.targetPosition);
  c.long = null;
}
