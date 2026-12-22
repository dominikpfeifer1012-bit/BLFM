// ============================================
// IDEA.JS - Spielidee und Derbys
// ============================================
// Eine Entscheidung: wie die Mannschaft spielt, was sie trainiert und was das
// kostet. Sie passt mehr oder weniger zum Profil eines Vereins; das merken der
// Vorstand und Vereine, die einen Trainer suchen. Im Sommer ist ein Wechsel
// frei, waehrend der Saison sitzt eine neue Idee erst nach ein paar Spielen.
// Derbys sind enger, emotionaler und wiegen fuer Fans und Vorstand mehr.

// att/def: Staerkepunkte, je nachdem, ob wir mindestens so stark sind wie der
// Gegner (ahead) oder nicht (behind). tactic: Grundausrichtung im Spiel.
// attr: was im Training waechst. Alle Ideen bringen ueber eine Saison aehnlich
// viele Punkte, aber jede bei anderen Vereinen: Ballbesitz oben, Konter und
// Mauern unten, Pressing ueberall, dafuer mit schweren Beinen.
const IDEAS = {
  ballbesitz: { label: "Ballbesitz", text: "Der Ball muss laufen, nicht wir.", tactic: "balanced",
    ahead: { att: 1.3, def: 0.7 }, behind: { att: -0.2, def: -0.4 }, fatigue: 1, injury: 1, youthDev: 1, youthPotential: 0,
    possession: 5, attr: { def: 0.95, pas: 1.3, sho: 1, pac: 0.85 } },
  pressing: { label: "Gegenpressing", text: "Jagen, bis die Lunge brennt.", tactic: "balanced",
    ahead: { att: 0.8, def: 0.4 }, behind: { att: 0.8, def: 0.4 }, fatigue: 1.35, injury: 1.25, youthDev: 1, youthPotential: 0,
    possession: 2, attr: { def: 1, pas: 0.9, sho: 1, pac: 1.25 } },
  konter: { label: "Konter", text: "Hinten dicht, vorne Rakete.", tactic: "defensive",
    ahead: { att: -0.8, def: -0.2 }, behind: { att: 1, def: 0.8 }, fatigue: 1, injury: 1, youthDev: 1, youthPotential: 0,
    possession: -5, attr: { def: 1.05, pas: 0.85, sho: 1.1, pac: 1.15 } },
  mauern: { label: "Mauern", text: "Null zu null ist auch ein Punkt.", tactic: "defensive",
    ahead: { att: -1.4, def: 0.8 }, behind: { att: -1, def: 1.8 }, fatigue: 1, injury: 0.95, youthDev: 1, youthPotential: 0,
    possession: -4, attr: { def: 1.4, pas: 0.95, sho: 0.75, pac: 0.95 } },
  hurra: { label: "Hurra-Fußball", text: "Vier kassieren, fünf schießen.", tactic: "offensive",
    ahead: { att: 2, def: -0.8 }, behind: { att: 2, def: -1.2 }, fatigue: 1.1, injury: 1, youthDev: 1, youthPotential: 0,
    possession: 0, attr: { def: 0.7, pas: 1.1, sho: 1.35, pac: 1 } },
  jugend: { label: "Jugend forscht", text: "Wer gut ist, ist alt genug.", tactic: "balanced",
    ahead: { att: 0, def: 0 }, behind: { att: 0, def: 0 }, fatigue: 1, injury: 1, youthDev: 1.15, youthPotential: 2,
    possession: 0, attr: { def: 1, pas: 1, sho: 1, pac: 1 } }
};
const DEFAULT_IDEA = "pressing";

// Welche Ideen zu welchem Vereinsprofil passen.
const IDEA_FIT = {
  gross: ["ballbesitz", "hurra"], investor: ["ballbesitz", "pressing"], ausbildung: ["jugend", "pressing"],
  tradition: ["pressing", "konter"], kult: ["pressing", "jugend"], solide: ["mauern", "konter"]
};

function getIdea(gameState){
  const gs = gameState || window.gameState;
  return (gs && IDEAS[gs.idea]) || IDEAS[DEFAULT_IDEA];
}

function ideaFitsClub(gameState, clubName){
  return (IDEA_FIT[getClubProfileKey(gameState, clubName)] || []).includes(gameState.idea);
}

// So viele Spiele, bis eine neue Idee sitzt. 0: eingespielt.
function getIdeaGamesLeft(gameState){
  return gameState.ideaGames == null ? 0 : Math.max(0, IDEA_SETTLE_GAMES - gameState.ideaGames);
}

function setIdea(gameState, key){
  if(!IDEAS[key] || key === gameState.idea) return false;
  gameState.idea = key;
  gameState.ideaGames = gameState.matchday === 0 || gameState.seasonEnded ? null : 0;
  return true;
}

// Nach jedem eigenen Spiel.
function practiceIdea(gameState){
  if(gameState.ideaGames == null) return;
  gameState.ideaGames++;
  if(getIdeaGamesLeft(gameState) > 0) return;
  gameState.ideaGames = null;
  ring(gameState, "co", "ideaDone", { idee: getIdea(gameState).label }, { w: 35 });
}

// Wirkung im Spiel, abhaengig vom Kraefteverhaeltnis.
function applyIdea(gameState, own, opp){
  const idee = getIdea(gameState);
  const wert = getIdeaGamesLeft(gameState) > 0 ? IDEA_UNSETTLED
    : own.attack + own.defence >= opp.attack + opp.defence ? idee.ahead : idee.behind;
  return Object.assign({}, own, { attack: own.attack + wert.att, defence: own.defence + wert.def });
}

// Aeltere Spielstaende hatten drei Regler: Philosophie, Ausrichtung, Training.
function migrateIdea(gs){
  if(!IDEAS[gs.idea]){
    const alt = { ballbesitz: "ballbesitz", pressing: "pressing", konter: "konter", defensive: "mauern", jugend: "jugend" };
    gs.idea = alt[gs.philosophy] || (gs.tactic === "offensive" ? "hurra" : gs.tactic === "defensive" ? "mauern" : DEFAULT_IDEA);
  }
  delete gs.philosophy; delete gs.tactic; delete gs.training;
}

function handleIdeaChange(key){
  if(!setIdea(gameState, key)) return;
  refreshSquadViews();
}

// ---------- Derbys ----------

const DERBIES = [
  // Deutschland
  ["Borussia Dortmund", "FC Schalke 04", "Revierderby"], ["FC Bayern München", "Borussia Dortmund", "Der Klassiker"],
  ["Hamburger SV", "Werder Bremen", "Nordderby"], ["Hamburger SV", "FC St. Pauli", "Hamburger Stadtderby"],
  ["1. FC Köln", "Borussia Mönchengladbach", "Rheinisches Derby"], ["1. FC Köln", "Fortuna Düsseldorf", "Rheinderby"],
  ["FC Bayern München", "TSV 1860 München", "Münchner Stadtderby"], ["1. FC Union Berlin", "Hertha BSC", "Berliner Stadtderby"],
  ["Eintracht Frankfurt", "Kickers Offenbach", "Mainderby"], ["VfB Stuttgart", "Karlsruher SC", "Baden-Württemberg-Derby"],
  ["1. FC Nürnberg", "SpVgg Greuther Fürth", "Frankenderby"], ["Hannover 96", "Eintracht Braunschweig", "Niedersachsenderby"],
  ["VfL Bochum", "FC Schalke 04", "Revierderby"], ["1. FC Kaiserslautern", "1. FC Saarbrücken", "Südwestderby"],
  ["Arminia Bielefeld", "SC Paderborn 07", "OWL-Derby"], ["1. FC Magdeburg", "Hallescher FC", "Sachsen-Anhalt-Derby"],
  ["Dynamo Dresden", "1. FC Lokomotive Leipzig", "Sachsenderby"], ["Rot-Weiss Essen", "Rot-Weiß Oberhausen", "Revierderby"],
  ["Hansa Rostock", "Dynamo Dresden", "Ostderby"], ["MSV Duisburg", "Rot-Weiss Essen", "Revierderby"],
  // England
  ["FC Arsenal", "Tottenham Hotspur", "North London Derby"], ["FC Liverpool", "FC Everton", "Merseyside Derby"],
  ["Manchester United", "Manchester City", "Manchester Derby"], ["FC Liverpool", "Manchester United", "North West Derby"],
  ["Newcastle United", "AFC Sunderland", "Tyne-Wear Derby"], ["Aston Villa", "Birmingham City", "Second City Derby"],
  ["Sheffield United", "Sheffield Wednesday", "Steel City Derby"], ["West Ham United", "FC Millwall", "Dockers Derby"],
  ["Nottingham Forest", "Derby County", "East Midlands Derby"], ["FC Southampton", "FC Portsmouth", "South Coast Derby"],
  ["Brighton & Hove Albion", "Crystal Palace", "M23 Derby"], ["West Bromwich Albion", "Wolverhampton Wanderers", "Black Country Derby"],
  ["Ipswich Town", "Norwich City", "East Anglian Derby"], ["FC Chelsea", "FC Arsenal", "London Derby"],
  // Spanien
  ["Real Madrid", "FC Barcelona", "El Clásico"], ["Real Madrid", "Atlético Madrid", "Derbi madrileño"],
  ["FC Sevilla", "Real Betis Sevilla", "Gran Derbi"], ["FC Barcelona", "Espanyol Barcelona", "Derbi barceloní"],
  ["Athletic Bilbao", "Real Sociedad", "Derbi vasco"], ["Celta Vigo", "Deportivo La Coruña", "Derbi gallego"],
  ["Sporting Gijón", "Real Oviedo", "Derbi asturiano"], ["UD Las Palmas", "CD Teneriffa", "Derbi canario"],
  ["FC Valencia", "FC Villarreal", "Derbi valenciano"],
  // Italien
  ["Inter Mailand", "AC Mailand", "Derby della Madonnina"], ["AS Rom", "Lazio Rom", "Derby della Capitale"],
  ["Juventus Turin", "FC Turin", "Derby della Mole"], ["Juventus Turin", "Inter Mailand", "Derby d'Italia"],
  ["CFC Genua", "Sampdoria Genua", "Derby della Lanterna"], ["US Palermo", "Catania FC", "Derby di Sicilia"],
  ["AC Florenz", "FC Bologna", "Derby dell'Appennino"], ["SSC Neapel", "AS Rom", "Derby del Sole"],
  // Frankreich
  ["Paris Saint-Germain", "Olympique Marseille", "Le Classique"], ["Olympique Lyon", "AS Saint-Étienne", "Derby du Rhône"],
  ["OGC Nizza", "AS Monaco", "Derby de la Côte d'Azur"], ["RC Lens", "OSC Lille", "Derby du Nord"],
  ["FC Nantes", "Stade Rennes", "Derby breton"], ["Paris Saint-Germain", "Paris FC", "Derby parisien"],
  ["FC Metz", "AS Nancy", "Derby lorrain"]
];

function getDerby(a, b){
  const d = DERBIES.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return d ? { name: d[2] } : null;
}

function getOwnDerbyOpponents(gameState){
  const imLiga = new Set((gameState.teams || []).map(t => t.name));
  return DERBIES.filter(([x, y]) => (x === gameState.clubName && imLiga.has(y)) || (y === gameState.clubName && imLiga.has(x)))
    .map(([x, y]) => x === gameState.clubName ? y : x);
}

// Derbys sind enger: beide Torerwartungen ruecken zusammen.
function applyDerbyEqualizer(home, away, lambdaHome, lambdaAway){
  if(!getDerby(home, away)) return { home: lambdaHome, away: lambdaAway };
  const mittel = (lambdaHome + lambdaAway) / 2;
  return { home: lambdaHome + (mittel - lambdaHome) * DERBY_EQUALIZER, away: lambdaAway + (mittel - lambdaAway) * DERBY_EQUALIZER };
}

// Nach einem eigenen Derby: Stimmung und Vorstand reagieren staerker.
function applyDerbyResult(gameState, evt){
  const gegner = evt.home === gameState.clubName ? evt.away : evt.home;
  const derby = getDerby(gameState.clubName, gegner);
  if(!derby) return null;
  const stimmung = evt.result === "win" ? DERBY_MORALE : evt.result === "loss" ? -DERBY_MORALE : 0;
  if(stimmung) (gameState.squad || []).forEach(p => setMorale(p, getMorale(p) + stimmung));
  const vorstand = evt.result === "win" ? DERBY_PATIENCE : evt.result === "loss" ? -DERBY_PATIENCE : 0;
  if(gameState.board && !gameState.board.dismissed && vorstand){
    gameState.board.patience = Math.max(1, Math.min(BOARD_MAX_PATIENCE, gameState.board.patience + vorstand));
  }
  ring(gameState, "kurve", evt.result === "win" ? "derbyWin" : evt.result === "loss" ? "derbyLoss" : "derbyDraw",
    { derby: derby.name, gegner }, { w: evt.result === "draw" ? 35 : 80 });
  return derby;
}
