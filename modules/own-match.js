// ============================================
// OWN-MATCH.JS - Das eigene Spiel, Minute fuer Minute
// ============================================
// Liga, Pokal, Europapokal und Supercup laufen durch dieselbe Maschine, mit
// und ohne Live-Fenster. Jede Minute wird aus dem aktuellen Stand gewuerfelt:
// wer auf dem Platz steht und wie frisch er ist, Ausrichtung, Unterzahl,
// Spielstand. Ein Eingriff wirkt deshalb ab der naechsten Minute.
//
// Am Spielstand aendert das Spiel selbst nichts. Erst die Abrechnung nach dem
// Abpfiff (game-loop.js) verbucht Ergebnis, Karten, Verletzungen und Einsaetze.

// ---------- Vor dem Anpfiff ----------

function emptyMatchStats(){
  return { shots: 0, onTarget: 0, xg: 0, corners: 0, fouls: 0, yellow: 0, red: 0 };
}

// Bank: die sieben besten Ersatzspieler, sicher ein Torwart, dazu Talente.
function pickMatchBench(gameState, info, day){
  const { bench, reserve } = classifySquad(gameState.squad, day, info);
  const bank = [...bench], rest = [...reserve];
  const nimm = p => { bank.push(p); rest.splice(rest.indexOf(p), 1); };
  const torwart = rest.find(p => p.pos === "TW");
  if(torwart && !bank.some(p => p.pos === "TW")) nimm(torwart);
  const jung = p => p.age <= YOUTH_TEAM_MAX_AGE ? 1 : 0;
  rest.filter(p => p.pos !== "TW").sort((a, b) => jung(b) - jung(a) || b.strength - a.strength)
    .slice(0, Math.max(0, MATCH_BENCH_SIZE - bank.length)).forEach(nimm);
  return bank;
}

// Elf und Bank des Gegners: je Position der Beste. Die Namen dienen dem
// Verlauf und der Torschuetzenliste, gerechnet wird mit der Vereinsstaerke.
function pickOpponentLineup(kader){
  const frei = [...kader].sort((a, b) => b.strength - a.strength);
  const elf = [];
  ["TW", "IV", "IV", "LV", "RV", "DM", "ZM", "LM", "RM", "OM", "ST"].forEach(pos => {
    const i = frei.findIndex(p => p.pos === pos);
    if(i >= 0) elf.push(frei.splice(i, 1)[0]);
  });
  while(elf.length < 11){
    const i = frei.findIndex(p => p.pos !== "TW");
    if(i < 0) break;
    elf.push(frei.splice(i, 1)[0]);
  }
  return { xi: elf, bench: frei.filter(p => p.pos !== "TW") };
}

// Vereine aus Laendern ohne eigene Liga haben keinen Kader im Bestand. Sie
// bekommen feste Namen, abgeleitet aus dem Vereinsnamen.
const GUEST_NATIONS = { SCO: "GB", GR: "RS", UA: "PL", CY: "TR", HU: "HR", IL: "TR", AZ: "TR", RO: "HR", BG: "RS" };
function buildGuestSquad(gameState, club){
  const land = uefaCountryOf(gameState, club);
  const nat = NATIONALITY_BY_CODE[land] || NATIONALITY_BY_CODE[GUEST_NATIONS[land]] || NATIONALITY_BY_CODE.HR;
  const staerke = uefaClubStrength(gameState, club);
  const plaetze = ["TW", "IV", "IV", "LV", "RV", "DM", "ZM", "LM", "RM", "OM", "ST", "ST", "ZM", "LM", "IV", "OM", "DM", "TW"];
  return plaetze.map((pos, i) => {
    const seed = fixtureSeed(club, pos, i * 7 + 3);
    return { id: null, pos, strength: staerke - (i > 10 ? 3 : 0), age: 26, traits: [],
      name: `${nat.first[seed % nat.first.length]} ${nat.last[Math.floor(seed / 7 + i * 5) % nat.last.length]}` };
  });
}

// Beschreibt das eigene Spiel zum naechsten Termin (siehe getNextEvent) oder
// null, z.B. bei einem Freilos.
function getOwnMatchSpec(gameState, evt){
  const me = gameState.clubName;
  if(evt.type === "league"){
    const f = getRoundFixtures(gameState.fixtures, gameState.teams.length, gameState.matchday)
      .find(x => !x.played && (x.home === me || x.away === me));
    return f ? { comp: "league", home: f.home, away: f.away,
      label: `${getDivisionLabel(gameState.division)} · Spieltag ${gameState.matchday + 1}` } : null;
  }
  if(evt.type === "cup"){
    const paar = getOwnCupPair(gameState);
    return paar ? { comp: "cup", home: paar.home, away: paar.away, neutral: isCupFinal(gameState), label: `${getCupName(gameState)} · ${evt.label}`,
      knockout: { extraTime: true } } : null;
  }
  if(evt.type === "supercup"){
    const sc = getPendingOwnSupercup(gameState);
    return sc ? { comp: "supercup", home: sc.a, away: sc.b, neutral: true, label: sc.name, knockout: { extraTime: false } } : null;
  }
  if(evt.type !== "europe") return null;
  const uefa = gameState.uefa, comp = uefa.comps[uefa.own], cfg = UEFA_COMPS[uefa.own];
  const st = getUefaDateStage(comp, uefa.dateIdx);
  const label = `${cfg.name} · ${getUefaDateLabel(comp, uefa.dateIdx)}`;
  if(st.type === "league"){
    const f = comp.fixtures.find(x => x.round === st.round && !x.played && (x.home === me || x.away === me));
    return f ? { comp: "europe", home: f.home, away: f.away, label } : null;
  }
  const t = comp.ties.find(x => x.a === me || x.b === me);
  if(!t) return null;
  if(t.final) return { comp: "europe", home: t.a, away: t.b, neutral: true, label, knockout: { extraTime: true } };
  const spiel = { comp: "europe", home: st.leg === 0 ? t.a : t.b, away: st.leg === 0 ? t.b : t.a, label };
  if(st.leg === 1){
    const hin = t.legs[0], eigenA = t.a === me;
    spiel.knockout = { extraTime: true, firstLeg: { own: eigenA ? hin.homeGoals : hin.awayGoals, opp: eigenA ? hin.awayGoals : hin.homeGoals } };
    // Aus Sicht des heutigen Heimteams, wie der Spielstand daneben.
    spiel.note = `Hinspiel ${hin.awayGoals}:${hin.homeGoals}`;
  }
  return spiel;
}

// Wo der Videobeweis sitzt. null: Hier gilt noch, was der Schiedsrichter sieht.
function getVideoRoom(gameState, spiel){
  if(spiel.comp === "league" && !getDivisionConfig(gameState.division).video) return null;
  if(spiel.comp === "cup" && gameState.cup.round < VIDEO_CUP_ROUND) return null;
  return spiel.comp === "league" || spiel.comp === "cup" ? VIDEO_ROOMS[getOwnCountry(gameState)] || VIDEO_DEFAULT : VIDEO_DEFAULT;
}

// spiel: { comp, home, away, neutral, label, note, knockout } mit knockout =
// { extraTime, firstLeg: { own, opp } } fuer Spiele, die einen Sieger brauchen.
function createOwnMatch(gameState, spiel){
  const day = gameState.matchday + 1;
  const info = getStartingXIInfo(gameState.squad, day);
  const werte = getTeamRatingBreakdown(gameState.squad, day);
  const bank = pickMatchBench(gameState, info, day);
  const gegner = spiel.home === gameState.clubName ? spiel.away : spiel.home;
  const europa = spiel.comp === "europe" || spiel.comp === "supercup";
  const kader = getClubRoster(gameState.pool, gegner);
  const oppStaerke = europa ? uefaClubStrength(gameState, gegner) : getTeamStrength(gameState, gegner);
  // Dieselbe Rechnung wie in der Vorschau: Die angekuendigte Ausrichtung gilt.
  const oppTaktik = getAiTactic(oppStaerke, werte.rating, gameState.matchday, gegner, gameState.clubName);

  const players = {}, fresh = {}, on = {}, shape = {};
  [...info.xi, ...bank].forEach(p => {
    players[p.id] = p;
    fresh[p.id] = 100;   // Ermuedung aus den letzten Wochen steckt schon in der Staerke
    shape[p.id] = rollShape(gameState, p);   // was er heute ueber oder unter seiner Zahl spielt
  });
  const lage = spiel.comp === "league" ? getOwnRunIn(gameState)[gegner] : null, tagesform = rollDayForm();
  info.xi.forEach(p => { on[p.id] = 0; });

  const m = Object.assign({}, spiel, {
    clubName: gameState.clubName, opponent: gegner, ownIsHome: spiel.home === gameState.clubName, europa,
    video: getVideoRoom(gameState, spiel), tellAt: randInt(6, 14),
    minute: 0, inBreak: null, stop: null, done: false,
    ownGoals: 0, oppGoals: 0, etOwn: 0, etOpp: 0, extraTime: false, pens: null,
    formation: getActiveFormationName(), tactic: getIdea(gameState).tactic,
    slots: info.allSlots.map(s => ({ slotKey: s.slotKey, slotPos: s.slotPos, id: s.player ? s.player.id : null })),
    starters: info.xi.map(p => p.id), bench: bank.map(p => p.id),
    players, fresh, shape, base: {}, on, off: {}, hurt: [], booked: {},
    subsUsed: 0, windowsUsed: 0, windowMinute: null, userSubs: false, autopilot: false,
    coachPlan: COACH_SUB_WINDOWS.map(([a, b]) => randInt(a, b)),
    strength: { own: werte.rating, opp: oppStaerke },
    opp: Object.assign(pickOpponentLineup(kader.length ? kader : buildGuestSquad(gameState, gegner)), {
      reds: 0, booked: {}, baseTactic: oppTaktik, tactic: oppTaktik, changes: 0, subs: 0, cameOn: [],
      day: tagesform, extra: tagesform + (lage ? lage.d : 0), star: getSpellScorer(gameState, gegner),
      plan: [randInt(54, 66), randInt(67, 76), randInt(77, 87)]
    }),
    lam: null, answer: null, goals: [], incidents: [], cards: [], events: [], neu: [],
    stats: { own: emptyMatchStats(), opp: emptyMatchStats(), possession: 0, minutes: 0 }
  });
  m.kickWorth = getPitchWorthAverage(m);
  m.kickRating = werte.xiAvg * TEAM_RATING_XI_WEIGHT + werte.benchAvg * TEAM_RATING_BENCH_WEIGHT;
  return m;
}

// ---------- Elf auf dem Platz ----------

// Frische, die ein Spieler auf diesem Platz je Minute verliert.
function getFreshDrain(p, slotPos){
  return FRESH_DRAIN * (FRESH_POSITION[slotPos] || 1) * (hasTrait(p, "robust") ? FRESH_ROBUST : 1)
    * (1 + Math.max(0, p.age - FRESH_AGE_START) * FRESH_AGE_STEP);
}

function getTiredness(frische){
  return Math.pow(Math.max(0, FRESH_LIMIT - frische), 2) * FRESH_COST;
}

// Wert eines Spielers auf diesem Platz ohne Ermuedung; bleibt im Spiel gleich.
function getPitchBase(m, id, slotPos){
  const k = id + slotPos;
  if(m.base[k] == null) m.base[k] = getStrengthOnSlot(m.players[id], slotPos);
  return m.base[k];
}

// Was ein Spieler jetzt auf diesem Platz bringt (Anzeige).
function getPitchValue(m, id, slotPos){
  return Math.max(30, getPitchBase(m, id, slotPos) - getTiredness(m.fresh[id]));
}

// Beitrag zur Teambewertung: Qualitaet mit dem Gewicht der Startelf, Ermuedung
// staerker, weil muede Beine das ganze Teamspiel stoeren.
function getPitchWorth(m, id, slotPos, frische){
  return getPitchBase(m, id, slotPos) * TEAM_RATING_XI_WEIGHT
    - getTiredness(frische != null ? frische : m.fresh[id]) * FRESH_TEAM_WEIGHT;
}

// Stuetzpunkte linear verbinden.
function getFreshReference(minute){
  const k = FRESH_REFERENCE;
  if(minute <= k[0][0]) return k[0][1];
  for(let i = 1; i < k.length; i++){
    if(minute <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * (minute - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
  }
  return k[k.length - 1][1];
}

// Schnitt der Spieler auf dem Platz (Unterzahl wirkt getrennt davon).
function getPitchWorthAverage(m, slots){
  const besetzt = (slots || m.slots).filter(s => s.id);
  return besetzt.reduce((s, x) => s + getPitchWorth(m, x.id, x.slotPos), 0) / Math.max(1, besetzt.length);
}

// Teambewertung im laufenden Spiel: Wert beim Anpfiff plus Veraenderung der
// Elf auf dem Platz, gemessen am ueblichen Verlauf. slots: Entwurf im Fenster.
function getPitchRating(m, slots){
  return m.kickRating + getPitchWorthAverage(m, slots) - m.kickWorth + getFreshReference(m.minute);
}

// Tagesform und Formloecher der Leute auf dem Platz, im Schnitt. Steht in
// keiner Anzeige, nur nachher in den Noten. teil: team oder day (touch.js).
function getPitchShape(m, teil){
  const ids = m.slots.filter(s => s.id).map(s => s.id);
  return ids.reduce((s, id) => s + m.shape[id][teil], 0) / Math.max(1, ids.length) * TEAM_RATING_XI_WEIGHT;
}

// Was nur heute gilt, in Staerkepunkten je Verein.
function getMatchPoints(gameState, m){
  const elf = getSidePlayers(m, "own");
  return { [m.opponent]: m.opp.extra,
    [m.clubName]: (m.comp === "league" ? getOwnNerves(gameState, elf) : 0) - (isBogey(gameState, m.opponent) ? BOGEY_POINTS : 0) };
}

// Kontext fuer withPitch (squad.js).
function getPitch(m){
  const slots = m.slots.filter(s => s.id).map(s => {
    const player = m.players[s.id], penalty = getPlayerSlotPenalty(player, s.slotPos);
    return { slotKey: s.slotKey, slotPos: s.slotPos, player, penalty, isEmergency: penalty > 0, isManual: false };
  });
  const tired = {};
  slots.forEach(s => { tired[s.player.id] = getTiredness(m.fresh[s.player.id]) - m.shape[s.player.id].own; });
  return {
    formation: m.formation, tactic: m.tactic, oppTactic: m.opp.tactic, tired,
    info: { slots, allSlots: slots, xi: slots.map(s => s.player), emergencyPenalties: new Map(), manualIds: new Set(), droppedManual: [] },
    rating: getPitchRating(m) + getPitchShape(m, "team")
  };
}

// Torerwartung beider Seiten (auf 90 Minuten) aus dem aktuellen Stand.
function updateMatchLambdas(gameState, m){
  const heute = getMatchPoints(gameState, m);
  const l = withPitch(getPitch(m), () => m.europa
    ? uefaLambdas(gameState, m.home, m.away, m.neutral, heute)
    : getMatchLambdas(gameState, m.home, m.away, m.neutral, heute));
  let own = m.ownIsHome ? l.home : l.away, opp = m.ownIsHome ? l.away : l.home;

  // Stellt der Gegner im Spiel um, oeffnet oder schliesst er es.
  const wende = m.opp.tactic !== m.opp.baseTactic ? OPPONENT_SHIFT[m.opp.tactic] : null;
  if(wende){ own *= wende.own; opp *= wende.opp; }

  m.slots.filter(s => !s.id).forEach(s => {
    const [tore, gegentore] = SHORTHANDED[(POSITION_LAYOUT[s.slotPos] || {}).line] || SHORTHANDED[3];
    own *= tore; opp *= gegentore;
  });
  for(let i = 0; i < m.opp.reds; i++){ opp *= RED_CARD_ATTACK_FACTOR; own *= RED_CARD_CONCEDE_FACTOR; }

  m.lam = { own: Math.max(0.1, own), opp: Math.max(0.1, opp) };
}

// Vorsprung aus eigener Sicht, im Rueckspiel samt Hinspiel.
function getMatchLead(m){
  const hin = m.knockout && m.knockout.firstLeg;
  return m.ownGoals - m.oppGoals + (hin ? hin.own - hin.opp : 0);
}

// ---------- Ablauf ----------

function getMinuteWeight(minute){
  return minute > MATCH_MINUTES ? EXTRA_TIME_SHARE / 30 : minuteShare(minute - 1, minute);
}

function emitMatchEvent(m, ereignis){
  const e = Object.assign({ minute: m.minute, v: randInt(0, 999),
    homeScore: m.ownIsHome ? m.ownGoals : m.oppGoals, awayScore: m.ownIsHome ? m.oppGoals : m.ownGoals }, ereignis);
  m.events.push(e);
  m.neu.push(e);
  return e;
}

// Spielt eine Minute und gibt die neuen Ereignisse zurueck. m.stop nennt den
// Grund, wenn der Trainer gefragt ist: half, extraTime, injury, red.
function stepOwnMatch(gameState, m){
  m.neu = [];
  if(m.done) return m.neu;
  m.stop = null;
  m.inBreak = null;
  m.minute++;
  if(!m.lam || m.minute % 5 === 1) updateMatchLambdas(gameState, m);
  m.slots.forEach(s => { if(s.id) m.fresh[s.id] = Math.max(0, m.fresh[s.id] - getFreshDrain(m.players[s.id], s.slotPos)); });
  if(m.minute === m.tellAt) tellDayForm(m);
  playAttacks(gameState, m, getMinuteWeight(m.minute));
  playFouls(gameState, m);
  playInjuries(gameState, m);
  actOpponent(gameState, m);
  if(m.coachPlan.includes(m.minute)) actCoach(gameState, m, m.minute === m.coachPlan[2] ? 3 : 2);
  countPossession(gameState, m);
  closePeriod(gameState, m);
  return m.neu;
}

// Nach ein paar Minuten sieht man, wer heute einen guten oder schlechten Tag hat.
function tellDayForm(m){
  const wir = getPitchShape(m, "day");
  if(Math.abs(m.opp.day) >= DAY_FORM_SHOW) emitMatchEvent(m, { type: "day", side: "opp", good: m.opp.day > 0 });
  else if(Math.abs(wir) >= OWN_FORM_SHOW) emitMatchEvent(m, { type: "day", side: "own", good: wir > 0 });
}

// Ohne Halt bis zum Abpfiff. Der Co-Trainer uebernimmt Wechsel und Ausfaelle.
function finishOwnMatch(gameState, m){
  const neu = [];
  m.autopilot = true;
  if(m.hurt.length){ m.neu = []; replaceInjured(gameState, m); neu.push(...m.neu); }
  while(!m.done) neu.push(...stepOwnMatch(gameState, m));
  return neu;
}

function playOwnMatch(gameState, spiel){
  const m = createOwnMatch(gameState, spiel);
  finishOwnMatch(gameState, m);
  return getMatchResult(m);
}

function closePeriod(gameState, m){
  if(m.minute === 45){
    emitMatchEvent(m, { type: "half" });
    m.inBreak = "half";
    m.stop = "half";
  } else if(m.minute === MATCH_MINUTES){
    if(needsDecision(m) && m.knockout.extraTime){
      emitMatchEvent(m, { type: "extraTime" });
      m.extraTime = true;
      startExtraBreak(gameState, m, "extraTime");
      m.stop = "extraTime";
    } else endMatch(m);
  } else if(m.minute === 105){
    startExtraBreak(gameState, m, "etHalf");
  } else if(m.minute === 120) endMatch(m);
}

function startExtraBreak(gameState, m, pause){
  m.inBreak = pause;
  actCoach(gameState, m, 2);
}

function needsDecision(m){
  return !!m.knockout && getMatchLead(m) === 0;
}

function endMatch(m){
  if(needsDecision(m)) playShootout(m);
  emitMatchEvent(m, { type: "end" });
  m.done = true;
  m.stop = null;
}

// Elfmeterschiessen: jeder Schuss mit Namen, die besten Schuetzen zuerst.
function playShootout(m){
  const heim = m.ownIsHome ? m.strength.own : m.strength.opp, gast = m.ownIsHome ? m.strength.opp : m.strength.own;
  const p = penaltyShootout(heim, gast);
  const reihe = spieler => spieler.filter(x => x.pos !== "TW").sort((a, b) => getSetPieceScore(b, "penalty") - getSetPieceScore(a, "penalty"));
  const eigene = reihe(m.slots.filter(s => s.id).map(s => m.players[s.id])), fremde = reihe(m.opp.xi);
  const ownSeq = m.ownIsHome ? p.seqHome : p.seqAway, oppSeq = m.ownIsHome ? p.seqAway : p.seqHome;
  m.pens = p;
  emitMatchEvent(m, { type: "shootout" });
  let own = 0, opp = 0;
  const schuss = (side, liste, seq, i) => {
    if(i >= seq.length) return;
    if(seq[i]){ if(side === "own") own++; else opp++; }
    const s = liste.length ? liste[i % liste.length] : null;
    emitMatchEvent(m, { type: "penShot", side, player: s ? s.name : null, scored: seq[i], ownPens: own, oppPens: opp });
  };
  const erste = m.ownIsHome ? ["own", eigene, ownSeq] : ["opp", fremde, oppSeq];
  const zweite = m.ownIsHome ? ["opp", fremde, oppSeq] : ["own", eigene, ownSeq];
  for(let i = 0; i < Math.max(ownSeq.length, oppSeq.length); i++){ schuss(...erste, i); schuss(...zweite, i); }
  emitMatchEvent(m, { type: "pens", ownSeq, oppSeq,
    ownPens: m.ownIsHome ? p.home : p.away, oppPens: m.ownIsHome ? p.away : p.home });
}

// ---------- Angriffe ----------

function getSidePlayers(m, side){
  return side === "own" ? m.slots.filter(s => s.id).map(s => m.players[s.id]) : m.opp.xi;
}

function getSideKeeper(m, side){
  if(side === "opp"){ const tw = m.opp.xi.find(p => p.pos === "TW"); return tw ? tw.name : null; }
  const platz = m.slots.find(s => s.slotPos === "TW" && s.id);
  return platz ? m.players[platz.id].name : null;
}

function playAttacks(gameState, m, gewicht){
  // Wie rollScore: ein gemeinsamer Anteil, dazu eigene Tore jeder Seite.
  const lamOwn = m.lam.own, lamOpp = m.lam.opp;   // ein Tor setzt m.lam zurueck
  const paar = Math.min(MATCH_ENGINE.sharedGoals, lamOwn * 0.4, lamOpp * 0.4);
  if(m.answer && m.minute >= m.answer.minute){ scoreGoal(gameState, m, m.answer.side); m.answer = null; }
  else if(!m.answer && Math.random() < paar * gewicht){
    const erst = Math.random() < 0.5 ? "own" : "opp", antwort = erst === "own" ? "opp" : "own";
    const halbzeit = [45, MATCH_MINUTES, 105, 120].find(t => t >= m.minute);
    scoreGoal(gameState, m, erst);
    if(m.minute === halbzeit) scoreGoal(gameState, m, antwort);
    else m.answer = { side: antwort, minute: Math.min(halbzeit, m.minute + randInt(1, ANSWER_GOAL_MINUTES)) };
    return;
  }
  [["own", lamOwn], ["opp", lamOpp]].forEach(([side, lam]) => {
    if(Math.random() < 1 - Math.exp(-(lam - paar) * gewicht)) scoreGoal(gameState, m, side);
    else if(Math.random() < (SHOTS_BASE + SHOTS_PER_GOAL * lam) * gewicht) missShot(m, side, lam);
    else if(Math.random() < lam * gewicht * SET_PIECE_PENALTY_SHARE * (1 / PENALTY_CONVERSION - 1)) missPenalty(gameState, m, side);
    // Nur wenn in dieser Minute noch kein Tor gefallen ist (m.lam steht noch).
    if(m.video && m.lam && Math.random() < lam * gewicht * VIDEO_OFF_SHARE) annulGoal(m, side);
  });
}

// Frische Beine gegen muede Abwehrspieler: Eingewechselte treffen haeufiger,
// eigene Spieler im Formloch seltener. Beim Gegner zaehlt der Mann, der hinter
// einem Lauf oder einer Seuche steckt.
function getScorerFactor(m, side, p){
  if(side === "own") return (m.on[p.id] > 0 ? JOKER_FACTOR : 1) * getShapeScorerFactor(m.shape[p.id]);
  return (m.opp.cameOn.includes(p) ? JOKER_FACTOR : 1) * (p.id && p.id === m.opp.star.id ? m.opp.star.factor : 1);
}

function scoreGoal(gameState, m, side){
  const feld = getSidePlayers(m, side).filter(p => p.pos !== "TW");
  const tor = pickGoalScorerWithType(feld, side === "own" ? gameState.roles : null, p => getScorerFactor(m, side, p));
  const p = tor.player, st = m.stats[side];
  if(side === "own") m.ownGoals++; else m.oppGoals++;
  if(m.minute > MATCH_MINUTES){ if(side === "own") m.etOwn++; else m.etOpp++; }
  st.shots++; st.onTarget++;
  st.xg += tor.type === "Elfmeter" ? PENALTY_CONVERSION : tor.type ? 0.07 : 0.08 + Math.random() * 0.5;
  m.goals.push({ minute: m.minute, side, scorerId: p ? p.id : null,
    scorer: p ? p.name + (tor.type ? ` (${tor.type})` : "") : null });
  emitMatchEvent(m, { type: "goal", side, player: p ? p.name : null, kind: tor.type });
  if(m.video && Math.random() < VIDEO_OK_SHARE){
    emitMatchEvent(m, { type: "video", side });
    emitMatchEvent(m, { type: "videoOk", side });
  }
  m.lam = null;   // neuer Spielstand
}

// Alle jubeln, das Tor steht schon auf der Anzeige. Dann meldet sich der
// Videobeweis, und es zaehlt nicht. off: taucht in keiner Torliste auf.
function annulGoal(m, side){
  const p = pickScorer(getSidePlayers(m, side).filter(x => x.pos !== "TW"), x => getScorerFactor(m, side, x));
  const tor = emitMatchEvent(m, { type: "goal", side, player: p ? p.name : null, kind: null, off: true });
  if((side === "own") === m.ownIsHome) tor.homeScore++; else tor.awayScore++;
  emitMatchEvent(m, { type: "video", side });
  emitMatchEvent(m, { type: "videoOff", side });
}

function missShot(m, side, lam){
  const st = m.stats[side], s = pickScorer(getSidePlayers(m, side).filter(p => p.pos !== "TW"));
  const xg = (0.02 + 0.28 * Math.pow(Math.random(), 3.4)) * (0.55 + 0.3 * lam);
  const r = Math.random();
  const type = r < 0.04 ? "post" : r < 0.3 ? "save" : r < 0.54 ? "block" : "chance";
  st.shots++;
  st.xg += xg;
  if(type === "save") st.onTarget++;
  if(Math.random() < (type === "block" ? 0.65 : type === "save" ? 0.55 : 0.2)) st.corners++;
  if(xg >= SHOT_SHOW_XG || type === "post"){
    emitMatchEvent(m, { type, side, player: s ? s.name : null, keeper: getSideKeeper(m, side === "own" ? "opp" : "own"), big: xg >= 0.25 });
  }
}

function missPenalty(gameState, m, side){
  const p = getSetPieceTaker(getSidePlayers(m, side), "penalty", side === "own" ? getOwnRole(gameState, "penalty") : null);
  const gehalten = Math.random() < 0.7, st = m.stats[side];
  st.shots++; st.xg += PENALTY_CONVERSION;
  if(gehalten) st.onTarget++;
  emitMatchEvent(m, { type: "penMiss", side, player: p ? p.name : null, saved: gehalten, keeper: getSideKeeper(m, side === "own" ? "opp" : "own") });
}

// ---------- Fouls, Karten, Verletzungen ----------

function pickFouler(spieler){
  const summe = spieler.reduce((s, p) => s + (FOUL_WEIGHTS[p.pos] || 1), 0);
  let r = Math.random() * summe;
  for(const p of spieler){ r -= FOUL_WEIGHTS[p.pos] || 1; if(r <= 0) return p; }
  return spieler[spieler.length - 1] || null;
}

function playFouls(gameState, m){
  const gelb = YELLOW_CARD_CHANCE_STARTER * 11 / FOULS_PER_TEAM;
  const rot = RED_CARD_CHANCE * 11 * STRAIGHT_RED_SHARE / FOULS_PER_TEAM;
  ["own", "opp"].forEach(side => {
    if(Math.random() >= FOULS_PER_TEAM / MATCH_MINUTES) return;
    const p = pickFouler(getSidePlayers(m, side));
    const st = m.stats[side], verwarnt = side === "own" ? m.booked : m.opp.booked;
    st.fouls++;
    if(!p) return;
    const kennung = p.id || p.name, r = Math.random();
    if(r < rot){ sendOff(gameState, m, side, p, "red"); return; }
    if(verwarnt[kennung]){
      if(r < rot + gelb * SECOND_YELLOW_FACTOR) sendOff(gameState, m, side, p, "yellowRed");
    } else if(r < rot + gelb){
      verwarnt[kennung] = m.minute;
      st.yellow++;
      if(side === "own") m.cards.push({ type: "yellow", playerId: p.id, minute: m.minute });
      emitMatchEvent(m, { type: "yellow", side, player: p.name,
        count: side === "own" && m.comp === "league" ? (p.yellowCards || 0) + 1 : null });
    }
  });
}

function sendOff(gameState, m, side, p, type){
  m.stats[side].red++;
  if(side === "own"){
    m.cards.push({ type, playerId: p.id, minute: m.minute });
    leavePitch(m, p.id);
  } else {
    m.opp.reds++;
    m.opp.xi = m.opp.xi.filter(x => x !== p);
  }
  m.incidents.push({ type: "red", side, minute: m.minute, playerId: p.id, player: p.name });
  emitMatchEvent(m, { type, side, player: p.name });
  m.lam = null;
  if(side !== "own") return;
  ensureKeeper(gameState, m);
  if(!isCoachActive(gameState, m)) m.stop = "red";
}

function leavePitch(m, id){
  const platz = m.slots.find(s => s.id === id);
  if(platz) platz.id = null;
  m.off[id] = m.minute;
  m.hurt = m.hurt.filter(x => x !== id);
}

function playInjuries(gameState, m){
  const faktor = m.comp === "league" ? 1 : CUP_INJURY_FACTOR;
  const chance = getStarterInjuryChance(gameState, faktor) / MATCH_MINUTES;
  m.slots.filter(s => s.id && !m.hurt.includes(s.id)).forEach(s => {
    const p = m.players[s.id];
    if(Math.random() >= chance * getTraitInjuryFactor(p) * (m.fresh[s.id] < FRESH_TIRED ? FRESH_TIRED_INJURY : 1)) return;
    m.hurt.push(p.id);
    m.incidents.push({ type: "injury", side: "own", minute: m.minute, playerId: p.id, player: p.name,
      duration: randInt(INJURY_MIN_DURATION, INJURY_MAX_DURATION) });
    emitMatchEvent(m, { type: "injury", side: "own", player: p.name, duration: m.incidents[m.incidents.length - 1].duration });
  });
  if(m.hurt.length){
    if(isCoachActive(gameState, m) || !canReplaceMore(m, 0)) replaceInjured(gameState, m);
    if(!isCoachActive(gameState, m)) m.stop = "injury";
  }
  // Beim Gegner geht nur ein Wechsel drauf.
  if(m.opp.subs < SUBS_MAX && Math.random() < INJURY_CHANCE_STARTER * 11 * faktor / MATCH_MINUTES) swapOpponent(m, 1, true);
}

// ---------- Wechsel ----------

function isAutoSubs(gameState){ return gameState.autoSubs !== false; }
function isCoachActive(gameState, m){ return m.autopilot || isAutoSubs(gameState); }

function saySubsLeft(m){ const n = getSubsLeft(m); return n > 0 ? `Du darfst nur noch ${chatNumber(n)}${n === 1 ? "n" : ""} bringen.` : "Du hast schon alle Wechsel verbraucht."; }

function getSubsLeft(m){
  return Math.max(0, SUBS_MAX + (m.extraTime ? SUBS_EXTRA_TIME : 0) - m.subsUsed);
}

function getWindowsLeft(m){
  return Math.max(0, SUBS_WINDOWS + (m.extraTime ? SUBS_EXTRA_TIME : 0) - m.windowsUsed);
}

// In der Pause oder in derselben Unterbrechung kostet ein Wechsel nichts extra.
function canSubNow(m){
  return getSubsLeft(m) > 0 && (!!m.inBreak || m.windowMinute === m.minute || getWindowsLeft(m) > 0);
}

// Wer noch eingewechselt werden kann.
function getAvailableBench(m){
  return m.bench.filter(id => m.on[id] == null);
}

function getPlanChanges(m, slots){
  const jetzt = m.slots.filter(s => s.id).map(s => s.id), neu = slots.filter(s => s.id).map(s => s.id);
  return { out: jetzt.filter(id => !neu.includes(id)), in: neu.filter(id => !jetzt.includes(id)) };
}

// Kann ueber die geplanten Wechsel hinaus noch jemand kommen?
function canReplaceMore(m, geplant){
  return canSubNow(m) && geplant < getSubsLeft(m) && getAvailableBench(m).length > geplant;
}

// Verletzte, fuer die kein Wechsel mehr moeglich ist, gehen ohne Ersatz raus.
function dropUnreplaceable(m, slots){
  if(canReplaceMore(m, getPlanChanges(m, slots).in.length)) return slots;
  return slots.map(s => m.hurt.includes(s.id) ? Object.assign({}, s, { id: null }) : s);
}

// plan: { slots, formation, tactic }. Prueft die Regeln und liefert den Grund,
// wenn etwas nicht geht.
function checkPitchPlan(m, plan){
  const { out, in: rein } = getPlanChanges(m, plan.slots);
  const ids = plan.slots.filter(s => s.id).map(s => s.id);
  if(new Set(ids).size !== ids.length) return "Ein Spieler steht doppelt auf dem Platz.";
  if(rein.some(id => !getAvailableBench(m).includes(id))) return "Der darf nicht rein.";
  if(rein.length > getSubsLeft(m)) return saySubsLeft(m);
  if(rein.length && !canSubNow(m)) return "Keine Wechselpause mehr übrig.";
  const keeper = plan.slots.find(s => s.slotPos === "TW");
  if(keeper && !keeper.id) return "Im Tor muss jemand stehen.";
  const verletzt = m.hurt.filter(id => ids.includes(id));
  if(verletzt.length) return `${m.players[verletzt[0]].name} kann nicht weiter. Erst ihn auswechseln.`;
  // Ohne Ersatz darf nur ein Verletzter gehen, wenn kein Wechsel mehr moeglich ist.
  const erlaubt = canReplaceMore(m, rein.length) ? 0 : out.filter(id => m.hurt.includes(id)).length;
  if(out.length - rein.length > erlaubt) return "Jeder Platz braucht einen Spieler.";
  return null;
}

// Wechsel, Positionen, Formation und Ausrichtung uebernehmen.
function applyPitchPlan(gameState, m, plan, vonHand){
  const grund = checkPitchPlan(m, plan);
  if(grund) return { success: false, message: grund };
  const { out, in: rein } = getPlanChanges(m, plan.slots);
  if(rein.length){
    if(!m.inBreak && m.windowMinute !== m.minute){ m.windowsUsed++; m.windowMinute = m.minute; }
    m.subsUsed += rein.length;
    if(vonHand) m.userSubs = true;
  }
  if(plan.tactic !== m.tactic) emitMatchEvent(m, { type: "tactic", side: "own", tactic: plan.tactic });
  if(plan.formation !== m.formation) emitMatchEvent(m, { type: "formation", side: "own", formation: plan.formation });

  // Paare fuer den Verlauf: moeglichst der bisherige Mann auf demselben Platz.
  const offen = [...out], paare = [];
  rein.forEach(id => {
    const platz = plan.slots.find(s => s.id === id);
    const alt = m.slots.find(s => s.slotKey === platz.slotKey && s.slotPos === platz.slotPos);
    let i = alt ? offen.indexOf(alt.id) : -1;
    if(i < 0) i = offen.findIndex(x => m.players[x].pos === m.players[id].pos);
    const raus = offen.splice(Math.max(0, i), 1)[0];
    m.on[id] = m.minute;
    paare.push({ in: m.players[id].name, out: raus ? m.players[raus].name : null });
  });
  if(paare.length) emitMatchEvent(m, { type: "sub", side: "own", pairs: paare });
  out.forEach(id => { m.off[id] = m.minute; });
  m.hurt = m.hurt.filter(id => !out.includes(id));
  m.slots = plan.slots.map(s => ({ slotKey: s.slotKey, slotPos: s.slotPos, id: s.id || null }));
  m.formation = plan.formation;
  m.tactic = plan.tactic;
  m.lam = null;
  return { success: true, subs: rein.length };
}

// Plaetze einer anderen Formation, bestmoeglich besetzt. Bei Unterzahl bleibt
// der Platz frei, der am wenigsten bringt, nie das Tor.
function arrangeFormation(m, slots, formation){
  const plaetze = withFormation(formation, getLineupSlotDefs);
  const ids = slots.filter(s => s.id).map(s => s.id);
  const wert = (id, platz) => getPitchValue(m, id, platz.slotPos)
    + (m.players[id].pos === platz.slotPos ? AUTO_LINEUP_NATURAL_BONUS : 0) + (platz.slotPos === "TW" ? 200 : 0);
  const zuordnung = solveBestAssignment(plaetze, ids, wert);
  return plaetze.map((p, i) => ({ slotKey: p.slotKey, slotPos: p.slotPos, id: zuordnung[i] != null ? ids[zuordnung[i]] : null }));
}

// Vorschlag des Co-Trainers: wer hilft der Mannschaft bis zum Schluss mehr als
// der Mann auf dem Platz? Gerechnet mit der Frische in der Mitte der Restzeit,
// gain in Punkten der Teambewertung. slots: Entwurf im Live-Fenster.
function suggestSubs(gameState, m, max, mindestens, slots){
  const stand = (slots || m.slots).map(s => Object.assign({}, s));
  const halb = Math.max(0, (m.extraTime ? 120 : MATCH_MINUTES) - m.minute) / 2;
  const wert = (id, pos) => getPitchWorth(m, id, pos, m.fresh[id] - halb * getFreshDrain(m.players[id], pos)) / 11;
  const aufDemPlatz = new Set(stand.map(s => s.id));
  const frei = getAvailableBench(m).filter(id => !aufDemPlatz.has(id) && m.players[id].pos !== "TW");
  const schonDrin = new Set(getPlanChanges(m, stand).in);
  const liste = [];
  while(liste.length < max){
    let best = null;
    stand.forEach(s => {
      if(!s.id || s.slotPos === "TW" || schonDrin.has(s.id)) return;
      const jetzt = wert(s.id, s.slotPos) - (m.booked[s.id] != null ? COACH_BOOKED_BONUS : 0);
      frei.forEach(id => {
        const gain = wert(id, s.slotPos) - jetzt;
        if(!best || gain > best.gain) best = { platz: s, id, gain };
      });
    });
    if(!best || best.gain < mindestens) break;
    liste.push({ slotKey: best.platz.slotKey, out: best.platz.id, in: best.id, gain: best.gain });
    best.platz.id = best.id;
    schonDrin.add(best.id);
    frei.splice(frei.indexOf(best.id), 1);
  }
  return { slots: stand, list: liste };
}

// Geplante Wechsel des Co-Trainers. Hat der Trainer selbst gewechselt, haelt
// er sich zurueck.
function actCoach(gameState, m, anzahl){
  if(!isCoachActive(gameState, m) || (m.userSubs && !m.autopilot) || !canSubNow(m)) return;
  const v = suggestSubs(gameState, m, Math.min(anzahl, getSubsLeft(m)), COACH_MIN_GAIN);
  if(v.list.length) applyPitchPlan(gameState, m, { slots: v.slots, formation: m.formation, tactic: m.tactic });
}

// Ersatz fuer Verletzte: der beste Mann fuer den Platz, sonst in Unterzahl weiter.
function replaceInjured(gameState, m){
  [...m.hurt].forEach(id => {
    const slots = m.slots.map(s => Object.assign({}, s));
    const platz = slots.find(s => s.id === id);
    const ersatz = canSubNow(m) ? getAvailableBench(m)
      .sort((a, b) => getPitchValue(m, b, platz.slotPos) - getPitchValue(m, a, platz.slotPos))[0] : null;
    if(!ersatz){ leavePitch(m, id); m.lam = null; ensureKeeper(gameState, m); return; }
    platz.id = ersatz;
    // Weitere Verletzte bleiben fuer den naechsten Durchgang stehen.
    const andere = m.hurt.filter(x => x !== id);
    m.hurt = [id];
    applyPitchPlan(gameState, m, { slots, formation: m.formation, tactic: m.tactic });
    m.hurt = andere;
  });
}

// Ohne Torwart geht es nicht: Ersatzkeeper fuer den schwaechsten Angreifer,
// sonst stellt sich ein Feldspieler ins Tor.
function ensureKeeper(gameState, m){
  const tor = m.slots.find(s => s.slotPos === "TW");
  if(!tor || tor.id) return;
  const feld = m.slots.filter(s => s.id).sort((a, b) =>
    (POSITION_LAYOUT[b.slotPos].line - POSITION_LAYOUT[a.slotPos].line) || getPitchValue(m, a.id, a.slotPos) - getPitchValue(m, b.id, b.slotPos));
  if(!feld.length) return;
  const keeper = canSubNow(m) ? getAvailableBench(m).find(id => m.players[id].pos === "TW") : null;
  if(!keeper){ tor.id = feld[0].id; feld[0].id = null; m.lam = null; return; }
  const slots = m.slots.map(s => Object.assign({}, s, s === tor ? { id: keeper } : s === feld[0] ? { id: null } : {}));
  applyPitchPlan(gameState, m, { slots, formation: m.formation, tactic: m.tactic });
}

// ---------- Gegner ----------

function swapOpponent(m, anzahl, verletzt){
  const o = m.opp, paare = [];
  while(paare.length < anzahl && o.bench.length && o.subs < SUBS_MAX){
    const feld = o.xi.filter(p => p.pos !== "TW" && !o.cameOn.includes(p));
    if(!feld.length) break;
    const raus = randChoice(feld);
    const passend = o.bench.findIndex(p => p.pos === raus.pos);
    const rein = o.bench.splice(passend >= 0 ? passend : 0, 1)[0];
    o.xi = o.xi.map(p => p === raus ? rein : p);
    o.cameOn.push(rein);
    o.subs++;
    paare.push({ in: rein.name, out: raus.name });
  }
  if(!paare.length) return;
  if(verletzt) emitMatchEvent(m, { type: "injury", side: "opp", player: paare[0].out });
  emitMatchEvent(m, { type: "sub", side: "opp", pairs: paare });
}

function actOpponent(gameState, m){
  const o = m.opp;
  const k = o.plan.indexOf(m.minute);
  if(k >= 0) swapOpponent(m, k === 2 ? 1 : 2, false);

  if(m.minute < OPPONENT_REACT_FROM || o.changes >= 3) return;
  const stand = -getMatchLead(m);
  const spaet = m.minute >= OPPONENT_REACT_FROM + 10;
  const ziel = stand < 0 ? "offensive" : stand > 0 && spaet ? "defensive" : stand === 0 ? o.baseTactic : o.tactic;
  if(ziel === o.tactic || Math.random() >= OPPONENT_REACT_CHANCE) return;
  o.tactic = ziel;
  o.changes++;
  m.lam = null;
  emitMatchEvent(m, { type: "tactic", side: "opp", tactic: ziel });
}

// ---------- Statistik und Ergebnis ----------

const POSSESSION_TACTIC = { offensive: 3, balanced: 0, defensive: -5 };

function countPossession(gameState, m){
  const p = 50 + (m.strength.own - m.strength.opp) * 0.8 + getIdea(gameState).possession
    + POSSESSION_TACTIC[m.tactic] - POSSESSION_TACTIC[m.opp.tactic]
    + (m.opp.reds - m.slots.filter(s => !s.id).length) * 9;
  m.stats.possession += Math.max(24, Math.min(76, p)) + randInt(-10, 10);
  m.stats.minutes++;
}

function getMatchPossession(m){
  const s = m.stats;
  return s.minutes ? Math.round(Math.max(15, Math.min(85, s.possession / s.minutes))) : 50;
}

// Einsatzminuten aller eingesetzten Spieler.
function getMatchMinutes(m){
  const minuten = {};
  Object.keys(m.on).forEach(id => { minuten[id] = (m.off[id] != null ? m.off[id] : m.minute) - m.on[id]; });
  return minuten;
}

// Alles, was die Abrechnung nach dem Abpfiff braucht.
function getMatchResult(m){
  const schuetzen = side => m.goals.filter(g => g.side === side).map(g => g.scorerId).filter(Boolean);
  const heim = (own, opp) => m.ownIsHome ? own : opp, gast = (own, opp) => m.ownIsHome ? opp : own;
  return {
    comp: m.comp, home: m.home, away: m.away, label: m.label, note: m.note, video: m.video,
    strength: m.strength, homeGoals: heim(m.ownGoals, m.oppGoals), awayGoals: gast(m.ownGoals, m.oppGoals),
    extraTime: m.extraTime, etHome: heim(m.etOwn, m.etOpp), etAway: gast(m.etOwn, m.etOpp), pens: m.pens,
    ownWins: m.pens ? heim(m.pens.home, m.pens.away) > heim(m.pens.away, m.pens.home) : getMatchLead(m) > 0,
    goals: m.goals, incidents: m.incidents, cards: m.cards,
    ownScorerIds: schuetzen("own"), oppScorerIds: schuetzen("opp"),
    starters: m.starters, shape: m.shape, minutes: getMatchMinutes(m), on: Object.assign({}, m.on), off: Object.assign({}, m.off),
    subs: m.subsUsed, events: m.events,
    stats: { own: m.stats.own, opp: m.stats.opp, possession: getMatchPossession(m) }
  };
}
