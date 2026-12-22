// ============================================
// NERVES.JS - Endspurt und Angstgegner
// ============================================
// An den letzten Spieltagen zittert, wer etwas zu verlieren hat, und wer unten
// drinsteht, waechst ueber sich hinaus. Beim eigenen Verein nehmen Leitwoelfe
// und Routiniers auf dem Platz das Zittern raus.
//
// Angstgegner entstehen aus der eigenen Bilanz: fuenf Spiele ohne Sieg gegen
// einen Verein, der nicht viel staerker ist, und die Beine werden schwer.

// ---------- Endspurt ----------

// Vereinsname -> { art, d } fuer den naechsten Spieltag. art: spitze oder keller.
// Was schon entschieden ist, laesst alle kalt.
function getRunIn(teams, gespielt, runden){
  const rest = runden - gespielt, lage = {};
  if(rest > RUN_IN_MATCHDAYS || rest < 1) return lage;
  const tab = getSortedStandings(teams), rettung = tab[tab.length - RUN_IN_BOTTOM - 1];
  const offen = (a, b) => Math.abs(a.points - b.points) <= 3 * rest;
  if(offen(tab[0], tab[1])) lage[tab[0].name] = { art: "spitze", d: -NERVES_LEADER };
  tab.slice(-RUN_IN_BOTTOM).filter(t => offen(t, rettung)).forEach(t => { lage[t.name] = { art: "keller", d: NERVES_FIGHT }; });
  return lage;
}

function getOwnRunIn(gs){
  return getRunIn(gs.teams, gs.matchday, getSeasonMatchdays(gs));
}

// Worum es fuer uns noch geht: titel, aufstieg, europa, keller oder nichts.
function getOwnStake(gs){
  const rest = getSeasonMatchdays(gs) - gs.matchday, lage = getOwnRunIn(gs)[gs.clubName];
  if(lage) return lage.art === "keller" ? "keller" : "titel";
  if(rest > RUN_IN_MATCHDAYS || rest < 1) return null;
  const tab = getSortedStandings(gs.teams), platz = tab.findIndex(t => t.name === gs.clubName) + 1;
  const oben = isTopDivision(gs.division), plaetze = oben ? getUefaSlotsForCountry(gs, getOwnCountry(gs)).cl : getPromotionPlaces(gs.division);
  if(platz > plaetze || tab[platz - 1].points - tab[plaetze].points > 3 * rest) return null;
  return oben ? "europa" : "aufstieg";
}

// Direkte Aufsteiger und der Platz fuer die Relegation.
function getPromotionPlaces(nr){
  const ligen = getCountryDivisions(getDivisionCountry(nr)), oben = ligen[ligen.findIndex(d => d.nr === nr) - 1];
  if(!oben || !oben.seam) return 0;
  return oben.seam.directUp + (oben.seam.playoff && oben.seam.playoff.type === "relegation" ? 1 : 0);
}

// Koepfe, die so etwas kennen.
function countCalmHeads(spieler){
  return spieler.filter(p => p.age >= NERVES_AGE || hasTrait(p, "fuehrung")).length;
}

// Wie ruhig diese Elf bleibt: 0 bis 1.
function getCalm(spieler){
  return Math.min(1, countCalmHeads(spieler) / NERVES_HEADS);
}

// Punkte fuer die eigene Mannschaft. spieler: wer auf dem Platz steht.
function getOwnNerves(gs, spieler){
  const lage = getOwnStake(gs);
  if(!lage) return 0;
  if(lage === "keller") return NERVES_FIGHT;
  return -NERVES_OWN * (lage === "europa" ? NERVES_EUROPE : 1) * (1 - getCalm(spieler));
}

// Zum Auftakt des Endspurts, wenn es noch um etwas geht.
function reportRunIn(gs){
  if(getSeasonMatchdays(gs) - gs.matchday !== RUN_IN_MATCHDAYS) return;
  const lage = getOwnStake(gs);
  if(lage) ring(gs, "kapitaen", lage === "keller" ? "runInFight" : getCalm(getStartingXI(gs.squad, gs.matchday + 1)) >= 1 ? "runInCalm" : "runInShaky",
    { ziel: { titel: "den Titel", aufstieg: "den Aufstieg", europa: "Europa", keller: "" }[lage] }, { w: 70 });
}

// ---------- Angstgegner ----------

// Spiele ohne Sieg in Folge, je eigenem Verein.
function getDuels(gs){
  gs.duels = gs.duels || {};
  return gs.duels[gs.clubName] = gs.duels[gs.clubName] || {};
}

function getWinless(gs, gegner){ return getDuels(gs)[gegner] || 0; }

// Hoechstens zwei zugleich, die laengsten Serien. Wer in einer anderen Liga
// spielt und uns auch in Europa nicht begegnet, zaehlt nicht.
function getBogeys(gs){
  const u = gs.uefa, europa = u && u.own ? u.comps[u.own].teams : [];
  const da = new Set(gs.teams.concat(europa).map(t => t.name));
  return Object.entries(getDuels(gs)).filter(([name, n]) => n >= BOGEY_GAMES && da.has(name)).sort((a, b) => b[1] - a[1])
    .slice(0, BOGEY_MAX).map(([name]) => name);
}

function isBogey(gs, gegner){ return getBogeys(gs).includes(gegner); }

// Nach jedem eigenen Spiel. Gegen einen haushohen Favoriten zu verlieren ist
// kein Fluch, das zaehlt nicht mit.
function noteDuel(gs, gegner, spiel){
  const duelle = getDuels(gs), fluch = isBogey(gs, gegner), n = getWinless(gs, gegner);
  if(spiel.pens ? spiel.ownWins : getResultForClub(gs.clubName, spiel.home, spiel.away, spiel.homeGoals, spiel.awayGoals) === "win"){
    delete duelle[gegner];
    if(!fluch) return;
    changeMood(gs, BOGEY_BROKEN_MORALE, BOGEY_BROKEN_PATIENCE);
    ring(gs, "kurve", "bogeyBroken", { gegner, n: chatNumber(n) }, { must: true, w: 90 });
  } else if(spiel.strength.opp <= spiel.strength.own + BOGEY_MAX_GAP){
    duelle[gegner] = n + 1;
    if(!fluch && isBogey(gs, gegner)) ring(gs, "kapitaen", "bogeyBorn", { gegner, n: chatNumber(n + 1) }, { w: 72 });
  }
}

// ---------- Anzeige beim naechsten Spiel ----------

function renderBogeyTag(gs, gegner){
  return isBogey(gs, gegner) ? `<span class="matchupTag underdog">Angstgegner, ${getWinless(gs, gegner)} Spiele ohne Sieg</span>` : "";
}

function renderRunInTag(gs, gegner){
  const lage = getOwnRunIn(gs)[gegner];
  return lage ? `<span class="matchupTag ${lage.art === "spitze" ? "cold" : "hot"}">${lage.art === "spitze" ? "Zittert um Platz eins" : "Kämpft ums Überleben"}</span>` : "";
}

// Der Kapitaen zaehlt die Koepfe in der geplanten Elf. Wer umstellt, liest es
// sofort.
function renderNervesHint(gs){
  const lage = getOwnStake(gs);
  if(!lage) return "";
  const fehlen = NERVES_HEADS - countCalmHeads(getStartingXI(gs.squad, gs.matchday + 1));
  const satz = lage === "keller" ? "Es geht ums Überleben. Heute rennt jeder für zwei."
    : fehlen <= 0 ? "Hier zittert keiner. Genug alte Hasen in der Elf."
    : fehlen === 1 ? "Ein alter Hase mehr in der Elf, und keiner zittert."
    : `Den Jungs schlottern die Knie. ${capFirst(chatNumber(fehlen))} alte Hasen mehr in der Elf, und es ist Ruhe.`;
  return `<p class="coachHint"><b>Kapitän</b> ${satz}</p>`;
}
