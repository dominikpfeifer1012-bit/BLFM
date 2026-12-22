// ============================================
// MATCH-EVENTS.JS - Form, Noten, Verlaengerung, Elfmeterschiessen
// ============================================

// Anteil der Torerwartung zwischen Minute von (exklusiv) und bis (inklusiv).
// In der zweiten Halbzeit fallen mehr Tore.
function minuteShare(von, bis){
  const h1 = HALFTIME_FIRST_SHARE / 45, h2 = (1 - HALFTIME_FIRST_SHARE) / 45;
  const erste = Math.max(0, Math.min(45, bis) - Math.min(45, von));
  const zweite = Math.max(0, Math.max(45, bis) - Math.max(45, von));
  return erste * h1 + zweite * h2;
}

function getStarterInjuryChance(gameState, faktor){
  const medizin = getMedicalInjuryFactor(gameState);
  return INJURY_CHANCE_STARTER * (faktor != null ? faktor : 1) * medizin * getIdea(gameState).injury;
}

// ============================================
// Formkurve
// ============================================

function pushForm(row, punkte){
  row.form = (row.form || []).concat(punkte).slice(-FORM_WINDOW);
}

// Staerkebonus aus den letzten Spielen: Serien geben Rueckenwind.
function getFormBonus(row){
  if(!row || !row.form || row.form.length < 2) return 0;
  const schnitt = row.form.reduce((s, x) => s + x, 0) / row.form.length;
  const bonus = (schnitt - FORM_NEUTRAL_POINTS) * FORM_FACTOR;
  return Math.max(-FORM_MAX_BONUS, Math.min(FORM_MAX_BONUS, bonus));
}

// Letzte Ergebnisse als kleine Marken: S, U, N.
function renderFormMarks(row){
  return ((row && row.form) || []).map(p => p === 3 ? '<span class="badge win">S</span>' : p === 1 ? '<span class="badge draw">U</span>' : '<span class="badge loss">N</span>').join("");
}

// ============================================
// Spielernoten (Schulnoten wie im Kicker: 1 = Weltklasse, 6 = Totalausfall)
// ============================================

// Noten fuer alle mit genug Einsatzzeit. spiel: Ergebnis aus own-match.js.
function rateOwnPlayers(squad, spiel, teamRatingValue){
  const heim = spiel.home === gameState.clubName;
  const ownGoals = heim ? spiel.homeGoals : spiel.awayGoals, oppGoals = heim ? spiel.awayGoals : spiel.homeGoals;
  const ergebnis = ownGoals > oppGoals ? -0.4 : ownGoals < oppGoals ? 0.4 : 0;
  const grades = squad.filter(p => (spiel.minutes[p.id] || 0) >= APPEARANCE_MIN_MINUTES).map(p => {
    const minuten = spiel.minutes[p.id], von = spiel.on[p.id], bis = von + minuten;
    // Die Note folgt dem, was er heute gezeigt hat (touch.js).
    let n = 3.5 + ergebnis + randInt(-3, 3) / 10 + (spiel.shape[p.id] ? spiel.shape[p.id].grade : 0);
    n -= ((p.strength || 60) - (teamRatingValue || 60)) / 20;
    const tore = spiel.goals.filter(g => g.side === "own" && g.scorerId === p.id).length;
    n -= tore * 0.9;
    if(["TW", "IV", "LV", "RV"].includes(p.pos)){
      // Es zaehlen die Gegentore, bei denen er auf dem Platz stand.
      const gegentore = spiel.goals.filter(g => g.side === "opp" && g.minute > von && g.minute <= bis).length;
      n += gegentore > 0 ? (gegentore - 1) * 0.3 : minuten >= FULL_LOAD_MINUTES ? -0.6 : -0.2;
    }
    const karte = spiel.cards.find(c => c.playerId === p.id && c.type !== "yellow");
    if(karte) n = Math.max(n, karte.type === "red" ? 5.5 : 5);
    return { id: p.id, name: p.name, pos: p.pos, grade: Math.round(Math.max(1, Math.min(6, n)) * 2) / 2,
      goals: tore, minutes: minuten, sub: von > 0, red: !!karte };
  });
  const besterWert = Math.min(...grades.map(n => n.grade));
  const motm = grades.filter(n => n.grade === besterWert && !n.red).sort((a, b) => b.goals - a.goals || b.minutes - a.minutes)[0] || null;
  return { grades, motm };
}

// Saisonschnitt fortschreiben.
function recordGrades(squad, bewertung){
  if(!bewertung) return;
  noteGrades(squad, bewertung);
  bewertung.grades.forEach(g => {
    const p = squad.find(x => x.id === g.id);
    if(!p) return;
    p.gradeSum = (p.gradeSum || 0) + g.grade;
    p.gradeCount = (p.gradeCount || 0) + 1;
    countCoachAppearance(p);
  });
  if(bewertung.motm){
    const p = squad.find(x => x.id === bewertung.motm.id);
    if(p) p.motmCount = (p.motmCount || 0) + 1;
  }
}

function getAverageGrade(p){
  return p && p.gradeCount ? p.gradeSum / p.gradeCount : null;
}

function fmtGrade(n){
  return n == null ? "–" : n.toFixed(1).replace(".", ",");
}

// ============================================
// Verlaengerung und Elfmeterschiessen
// ============================================

// Fuer K.o.-Spiele: bei Remis 30 Minuten Verlaengerung, danach Elfmeter.
function resolveKnockoutDraw(lambdaHome, lambdaAway, homeStrength, awayStrength){
  const v = rollScore(lambdaHome, lambdaAway, EXTRA_TIME_SHARE);
  const res = { etHome: v.homeGoals, etAway: v.awayGoals, pens: null };
  if(v.homeGoals === v.awayGoals) res.pens = penaltyShootout(homeStrength, awayStrength);
  if(v.homeGoals !== v.awayGoals) res.homeWins = v.homeGoals > v.awayGoals;
  else res.homeWins = res.pens.home > res.pens.away;
  return res;
}

// Fuenf Schuetzen je Team, danach K.o. Staerke wirkt nur leicht.
function penaltyShootout(homeStrength, awayStrength){
  const diff = ((homeStrength || 60) - (awayStrength || 60)) / 400;
  const pH = Math.max(0.6, Math.min(0.88, PENALTY_CONVERSION + diff));
  const pA = Math.max(0.6, Math.min(0.88, PENALTY_CONVERSION - diff));
  const seqHome = [], seqAway = [];
  let h = 0, a = 0;
  // Abbruch, sobald eine Seite uneinholbar vorne liegt.
  const entschieden = (restH, restA) => h > a + restA || a > h + restH;
  for(let i = 0; i < 5; i++){
    if(Math.random() < pH){ h++; seqHome.push(true); } else seqHome.push(false);
    if(entschieden(4 - i, 5 - i)) break;
    if(Math.random() < pA){ a++; seqAway.push(true); } else seqAway.push(false);
    if(entschieden(4 - i, 4 - i)) break;
  }
  let runde = 0;
  while(h === a && runde++ < 20){
    const th = Math.random() < pH, ta = Math.random() < pA;
    seqHome.push(th); seqAway.push(ta);
    if(th) h++;
    if(ta) a++;
  }
  if(h === a){ if(Math.random() < 0.5) h++; else a++; }
  return { home: h, away: a, seqHome, seqAway };
}

function fmtPenSeq(seq){
  return (seq || []).map(x => x ? "●" : "○").join("");
}

// Ergebniszusatz: "n.V." oder "i.E. 5:4".
function knockoutSuffix(m){
  if(m && m.pens) return `i.E. ${m.pens.home}:${m.pens.away}`;
  if(m && m.extraTime) return "n.V.";
  return "";
}
