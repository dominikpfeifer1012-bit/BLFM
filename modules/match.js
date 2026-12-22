// ============================================
// MATCH.JS - Spielsimulation, Tabelle, Spielplan, Verletzungen, Karten, Entwicklung
// ============================================

function generateFixtures(clubNames){
  const names = [...clubNames];
  const firstLeg = [];
  const n = names.length;
  // Rundenverfahren mit festem Drehpunkt: ohne Korrektur wandert jedes Team
  // in einem Block durch die Heimpositionen und bekommt dadurch Serien von
  // bis zu 17 gleichen Platzwahlen. Das Heimrecht wechselt deshalb mit dem
  // Paarungsindex, die feste Paarung mit dem Drehpunkt zusaetzlich pro Runde.
  for(let round = 0; round < n - 1; round++){
    for(let i = 0; i < n / 2; i++){
      const a = names[i];
      const b = names[n - 1 - i];
      if(a === b) continue;

      let swap = i % 2 === 1;
      if(i === 0 && round % 2 === 1) swap = !swap;

      firstLeg.push(swap
        ? { home: b, away: a, played: false }
        : { home: a, away: b, played: false });
    }
    names.splice(1, 0, names.pop());
  }
  const secondLeg = firstLeg.map(f => ({ home: f.away, away: f.home, played: false }));
  return firstLeg.concat(secondLeg);
}

function poisson(lambda){
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do{
    k++;
    p *= Math.random();
  } while(p > L);
  return k - 1;
}

// Torerwartung zweier Mannschaften aus Angriff und Abwehr. neutral: kein
// Heimvorteil (z.B. Endspiel).
function getBaseLambdas(h, a, neutral){
  const hv = neutral ? 0 : MATCH_ENGINE.homeAdvantage;
  const e = MATCH_ENGINE;
  return {
    home: Math.max(e.minLambda, e.baseGoals * Math.exp((h.attack + hv - a.defence) / e.scale)),
    away: Math.max(e.minLambda, e.baseGoals * Math.exp((a.attack - h.defence - hv) / e.scale))
  };
}

// Ergebnis wuerfeln. Ein kleiner gemeinsamer Anteil (bivariater Poisson)
// koppelt die Tore beider Teams: realistischer Remis-Anteil, gleicher Schnitt.
// anteil: Spielzeitanteil, z.B. eine Halbzeit.
function rollScore(lambdaHome, lambdaAway, anteil){
  const f = anteil != null ? anteil : 1;
  const lh = lambdaHome * f, la = lambdaAway * f;
  const c = Math.min(MATCH_ENGINE.sharedGoals * f, lh * 0.4, la * 0.4);
  const z = poisson(c);
  return { homeGoals: poisson(lh - c) + z, awayGoals: poisson(la - c) + z };
}

function getTeamStrength(gameState, teamName){
  if(teamName === gameState.clubName){
    return teamRating(gameState.squad, gameState.matchday + 1);
  }
  const team = gameState.teams.find(t => t.name === teamName);
  if(team) return team.strength;

  // Im Pokal treten Vereine aus allen Ligen an. Ohne diesen Rueckgriff
  // bekaeme jeder Unterklassige pauschal den Standardwert.
  const club = findClubEverywhere(gameState, teamName);
  return club ? club.strength : 50;
}

function getActiveTactic(gameState){
  const key = activePitch ? activePitch.tactic : getIdea(gameState).tactic;
  return TACTICS[key] || TACTICS[DEFAULT_TACTIC];
}

// Die Grundausrichtung verschiebt beide Torerwartungen: offensiv erhoeht
// eigene UND gegnerische, defensiv senkt beide.
function applyTactic(gameState, lambdaOwn, lambdaOpp){
  const t = getActiveTactic(gameState);
  return {
    own: Math.max(0.25, lambdaOwn + t.own),
    opp: Math.max(0.25, lambdaOpp + t.opp)
  };
}

// Angriff und Abwehr getrennt. Fuer KI-Verene sind beide Werte gleich der
// Vereinsstaerke — dadurch rechnet die Formel fuer KI-Duelle exakt wie vorher,
// und nur die eigenen Spiele bekommen durch die Attribute Struktur.
// Form gilt nur in der Liga (Tabellenzeile mit den letzten Ergebnissen).
function getTeamFormBonus(gameState, teamName){
  const row = gameState.teams ? gameState.teams.find(t => t.name === teamName) : null;
  return getFormBonus(row);
}

// ohneForm: im Europapokal zaehlt die Form der Liga nicht.
function getTeamSides(gameState, teamName, ohneForm){
  if(teamName === gameState.clubName){
    const ad = getTeamAttackDefence(gameState.squad, gameState.matchday + 1);
    // Trainingslager, oder zwei freie Tage ohne Abschlusstraining.
    const lager = getCampBoost(gameState) + getRestMalus(gameState);
    const form = ohneForm ? 0 : getTeamFormBonus(gameState, teamName);
    // Die Formation gibt der Mannschaft ihre Spielweise.
    const stil = getActiveFormation().style || { att: 0, def: 0 };
    // Fuehrungsspieler und Standardschuetzen der Startelf.
    const xi = getStartingXI(gameState.squad, gameState.matchday + 1);
    const fuehrung = getLeadershipBonus(gameState, xi);
    const standards = getSetPieceBonus(gameState, xi);
    return { attack: ad.attack + stil.att + lager + form + fuehrung + standards,
             defence: ad.defence + stil.def + lager + form + fuehrung };
  }
  const strength = getTeamStrength(gameState, teamName) + getTeamFormBonus(gameState, teamName) + getSpellPoints(gameState, teamName);
  return { attack: strength, defence: strength };
}

function addPoints(sides, n){
  return n ? { attack: sides.attack + n, defence: sides.defence + n } : sides;
}

// Torerwartung beider Teams. Getrennt vom Wuerfeln: Das eigene Spiel rechnet
// sie waehrend der Partie immer wieder neu. heute: Punkte je Verein, die nur
// in diesem Spiel gelten (Tagesform, Endspurt, Angstgegner).
function getMatchLambdas(gameState, home, away, neutral, heute){
  let h = addPoints(getTeamSides(gameState, home), heute && heute[home]);
  let a = addPoints(getTeamSides(gameState, away), heute && heute[away]);
  // Spielidee, abhaengig vom Kraefteverhaeltnis.
  if(home === gameState.clubName) h = applyIdea(gameState, h, a);
  else if(away === gameState.clubName) a = applyIdea(gameState, a, h);
  const basis = getBaseLambdas(h, a, neutral);
  let lambdaHome = basis.home;
  let lambdaAway = basis.away;

  // Grundausrichtung der eigenen Mannschaft
  if(home === gameState.clubName){
    const t = applyTactic(gameState, lambdaHome, lambdaAway);
    lambdaHome = t.own; lambdaAway = t.opp;
  } else if(away === gameState.clubName){
    const t = applyTactic(gameState, lambdaAway, lambdaHome);
    lambdaAway = t.own; lambdaHome = t.opp;
  }

  // Taktische Konter: wie die beiden Ausrichtungen aufeinander wirken.
  const heimTaktik = getTeamTactic(gameState, home, away, h.attack, a.attack);
  const gastTaktik = getTeamTactic(gameState, away, home, a.attack, h.attack);
  const konter = getTacticMatchup(heimTaktik, gastTaktik);
  lambdaHome = Math.max(0.25, lambdaHome + konter.own);
  lambdaAway = Math.max(0.25, lambdaAway + konter.opp);

  // Derbys sind enger.
  return applyDerbyEqualizer(home, away, lambdaHome, lambdaAway);
}

// lage: Endspurt der Liga (getRunIn).
function simulateMatch(gameState, home, away, neutral, lage){
  const punkte = name => rollDayForm() + (lage && lage[name] ? lage[name].d : 0);
  const l = getMatchLambdas(gameState, home, away, neutral, { [home]: punkte(home), [away]: punkte(away) });
  return rollScore(l.home, l.away);
}

function updateStandings(teams, home, away, homeGoals, awayGoals){
  const h = teams.find(t => t.name === home);
  const a = teams.find(t => t.name === away);

  h.played++; a.played++;
  h.gf += homeGoals; h.ga += awayGoals;
  a.gf += awayGoals; a.ga += homeGoals;

  if(homeGoals > awayGoals){
    h.won++; h.points += 3; a.lost++;
  } else if(homeGoals < awayGoals){
    a.won++; a.points += 3; h.lost++;
  } else {
    h.drawn++; a.drawn++; h.points++; a.points++;
  }
  pushForm(h, homeGoals > awayGoals ? 3 : homeGoals === awayGoals ? 1 : 0);
  pushForm(a, awayGoals > homeGoals ? 3 : homeGoals === awayGoals ? 1 : 0);
}

function getResultForClub(clubName, home, away, homeGoals, awayGoals){
  const isHome = home === clubName;
  const ownGoals = isHome ? homeGoals : awayGoals;
  const oppGoals = isHome ? awayGoals : homeGoals;

  if(ownGoals > oppGoals) return "win";
  if(ownGoals < oppGoals) return "loss";
  return "draw";
}

// Verletzungen verbuchen: aus dem Spiel mit Minute, dazu Trainings-
// verletzungen bei allen ohne Einsatz. spiel: Ergebnis aus own-match.js.
function processInjuries(gameState, matchdayJustPlayed, faktor, spiel){
  const newlyInjured = [];
  const eintragen = (player, duration, extra) => {
    player.injuredUntilMatchday = matchdayJustPlayed + duration;
    newlyInjured.push(Object.assign({ player, duration }, extra));
  };
  spiel.incidents.filter(i => i.type === "injury" && i.side === "own").forEach(i => {
    const player = gameState.squad.find(p => p.id === i.playerId);
    if(player) eintragen(player, i.duration, { wasStarter: spiel.starters.includes(player.id), minute: i.minute });
  });

  const chance = INJURY_CHANCE_BENCH * faktor * getIdea(gameState).injury * getMedicalInjuryFactor(gameState);
  gameState.squad.forEach(player => {
    if(isInjured(player, matchdayJustPlayed) || spiel.minutes[player.id] != null) return;
    if(Math.random() < chance * getTraitInjuryFactor(player)){
      eintragen(player, randInt(INJURY_MIN_DURATION, INJURY_MAX_DURATION), { wasStarter: false });
    }
  });
  return newlyInjured;
}

// Karten verbuchen. In der Liga zaehlen Gelbe fuer die Sperre nach der
// fuenften; Rot sperrt zwei Spiele, Gelb-Rot eins. In Pokal und Europapokal
// kostet ein Platzverweis das naechste Spiel, Gelbe bleiben ohne Folge.
function processCards(gameState, matchdayJustPlayed, spiel){
  const liga = spiel.comp === "league";
  const ereignisse = [];
  const vomPlatz = new Set(spiel.cards.filter(c => c.type !== "yellow").map(c => c.playerId));
  spiel.cards.forEach(c => {
    const player = gameState.squad.find(p => p.id === c.playerId);
    if(!player || (c.type === "yellow" && vomPlatz.has(c.playerId))) return;
    if(c.type !== "yellow"){
      const sperre = liga && c.type === "red" ? RED_CARD_BAN_MATCHES : 1;
      player.suspendedUntilMatchday = Math.max(player.suspendedUntilMatchday || 0, matchdayJustPlayed + sperre);
      ereignisse.push({ player, type: c.type, minute: c.minute, ban: sperre });
    } else if(liga){
      player.yellowCards = (player.yellowCards || 0) + 1;
      if(player.yellowCards < YELLOW_CARDS_FOR_BAN){ ereignisse.push({ player, type: "yellow", minute: c.minute }); return; }
      player.yellowCards = 0;
      player.suspendedUntilMatchday = matchdayJustPlayed + YELLOW_ACCUMULATION_BAN_MATCHES;
      ereignisse.push({ player, type: "banAccumulated", minute: c.minute, ban: YELLOW_ACCUMULATION_BAN_MATCHES });
    }
  });
  return ereignisse;
}

// Torschuetzen aus dem Spielverlauf gutschreiben.
function creditScorersById(spieler, ids){
  return ids.map(id => {
    const p = spieler.find(x => x.id === id);
    if(!p) return null;
    p.goalsSeason = (p.goalsSeason || 0) + 1;
    return p.name;
  }).filter(Boolean);
}

// Gewichteter Torschuetze aus einer Spielerliste (ohne Zaehlung).
function pickScorer(spieler, faktor){
  const gewicht = p => getScorerWeight(p) * (faktor ? faktor(p) : 1);
  const liste = (spieler || []).filter(p => gewicht(p) > 0);
  const summe = liste.reduce((s, p) => s + gewicht(p), 0);
  if(!summe) return null;
  let r = Math.random() * summe;
  for(const p of liste){ r -= gewicht(p); if(r <= 0) return p; }
  return liste[liste.length - 1];
}

// spiel: Ergebnis des eigenen Spiels (own-match.js), wenn es schon live
// gespielt ist. Sonst laeuft es hier.
function simulateMatchday(gameState, spiel){
  const day = gameState.matchday;
  const roundFixtures = getRoundFixtures(gameState.fixtures, gameState.teams.length, day)
    .filter(f => !f.played);

  if(roundFixtures.length === 0){
    return { finished: true, events: [], injuries: [], cards: [] };
  }

  const events = [];
  let injuries = [];
  let cards = [];
  const lage = getOwnRunIn(gameState);

  roundFixtures.forEach(f => {
    const isHome = f.home === gameState.clubName;
    const eigenes = isHome || f.away === gameState.clubName;
    if(eigenes && !(spiel && spiel.home === f.home && spiel.away === f.away)){
      spiel = playOwnMatch(gameState, { comp: "league", home: f.home, away: f.away });
    }
    const { homeGoals, awayGoals } = eigenes ? spiel : simulateMatch(gameState, f.home, f.away, false, lage);
    updateStandings(gameState.teams, f.home, f.away, homeGoals, awayGoals);
    f.played = true;
    // Ergebnis am Spiel festhalten: Grundlage fuer Formkurve und Spielplanansicht.
    f.homeGoals = homeGoals;
    f.awayGoals = awayGoals;

    if(!eigenes){
      // Tore den Spielern zuordnen: Grundlage der ligaweiten Torschuetzenliste.
      assignPoolScorers(gameState, f.home, homeGoals);
      assignPoolScorers(gameState, f.away, awayGoals);
      return;
    }

    const opponentName = isHome ? f.away : f.home;
    const ownStrength = teamRating(gameState.squad, day + 1);
    creditScorersById(gameState.squad, spiel.ownScorerIds);
    creditScorersById(gameState.pool ? gameState.pool.players : [], spiel.oppScorerIds);
    injuries = processInjuries(gameState, day + 1, 1, spiel);
    cards = processCards(gameState, day + 1, spiel);
    const grades = rateOwnPlayers(gameState.squad, spiel, ownStrength);
    recordGrades(gameState.squad, grades);

    events.push({
      match: spiel, grades,
      matchday: day + 1,
      home: f.home,
      away: f.away,
      homeGoals,
      awayGoals,
      result: getResultForClub(gameState.clubName, f.home, f.away, homeGoals, awayGoals),
      ownStrength,
      opponentStrength: getTeamStrength(gameState, opponentName),
      scorers: spiel.goals.filter(g => g.side === "own" && g.scorer).map(g => g.scorer)
    });

    updateFatigue(gameState.squad, spiel.minutes);
    developSquad(gameState.squad, day + 1, gameState.pendingYouthAppearances, spiel.minutes);
  });

  gameState.matchday++;
  const seasonFinished = gameState.matchday >= getSeasonMatchdays(gameState);

  return { finished: seasonFinished, events, injuries, cards };
}

function getSortedStandings(teams){
  return [...teams].sort((a, b) =>
    b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga)
  );
}

function getNextOpponentInfo(gameState){
  const day = gameState.matchday;
  const roundFixtures = getRoundFixtures(gameState.fixtures, gameState.teams.length, day)
    .filter(f => !f.played);
  const ownFixture = roundFixtures.find(f => f.home === gameState.clubName || f.away === gameState.clubName);
  if(!ownFixture) return null;

  const isHome = ownFixture.home === gameState.clubName;
  const opponentName = isHome ? ownFixture.away : ownFixture.home;

  const ownStrength = teamRating(gameState.squad, day + 1);
  const opponentStrength = getTeamStrength(gameState, opponentName);

  return {
    opponentName,
    isHome,
    ownStrength,
    opponentStrength,
    // Deterministisch, deshalb stimmt die Vorschau mit dem Spiel ueberein.
    opponentTactic: getAiTactic(opponentStrength, ownStrength, day, opponentName, gameState.clubName),
    ownTactic: getIdea(gameState).tactic
  };
}

// ============================================
// Ausrichtung der KI-Vereine und taktische Konter
// ============================================

// Deterministisch aus der Paarung abgeleitet, damit die Vorschau nicht luegt:
// was angekuendigt wird, wird auch gespielt.
function fixtureSeed(home, away, matchday){
  const text = home + "|" + away + "|" + matchday;
  let h = 0;
  for(let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 100000;
  return h;
}

function getAiTactic(ownStrength, opponentStrength, matchday, ownName, opponentName){
  const diff = ownStrength - opponentStrength;
  if(diff <= -AI_TACTIC_UNDERDOG_GAP) return "defensive";
  if(diff >= AI_TACTIC_FAVOURITE_GAP) return "offensive";

  // Ausgeglichene Paarungen: der Spielplan entscheidet, aber reproduzierbar.
  const seed = fixtureSeed(ownName, opponentName || "", matchday) % 10;
  if(seed < 3) return "defensive";
  if(seed < 6) return "offensive";
  return "balanced";
}

function getTacticMatchup(eigene, gegnerische){
  const zeile = TACTIC_COUNTER[eigene] || TACTIC_COUNTER.balanced;
  return zeile[gegnerische] || { own: 0, opp: 0 };
}

// Ausrichtung einer Mannschaft in einem konkreten Spiel.
function getTeamTactic(gameState, teamName, gegnerName, ownStrength, oppStrength){
  if(teamName === gameState.clubName) return activePitch ? activePitch.tactic : getIdea(gameState).tactic;
  if(activePitch) return activePitch.oppTactic;
  return getAiTactic(ownStrength, oppStrength, gameState.matchday, teamName, gegnerName);
}
