// ============================================
// TOUCH.JS - Formloch, Ueberflieger und die letzten Noten
// ============================================
// Je Halbserie spielen zwei bis vier eigene Spieler monatelang unter ihrer Zahl
// oder darueber. Das Spiel sagt es nicht: Staerke, Live-Fenster und Co-Trainer
// rechnen stur mit der Zahl. Auf dem Platz, vor dem Tor und in den Noten zeigt
// es sich.

// Zu Saisonbeginn und nach der Winterpause neu verteilen.
function ensureTouches(gs){
  const halb = gs.matchday < Math.floor(getSeasonMatchdays(gs) / 2) ? 1 : 2, key = `${gs.season}-${halb}`;
  if(gs.touchKey === key) return;
  gs.touchKey = key;
  const kader = [...gs.squad].sort((a, b) => b.strength - a.strength).filter(p => !getTouch(gs, p));
  let runter = Math.random() < 0.5;
  for(let i = randInt(...TOUCH_PLAYERS); i > 0; i--){
    // Ins Formloch faellt, wer spielt. Ueberflieger sitzen auch mal auf der Bank.
    const p = randChoice(kader.slice(0, runter ? TOUCH_DOWN_FROM : TOUCH_UP_FROM).filter(x => !getTouch(gs, x, true)));
    if(!p) break;
    const from = gs.matchday + randInt(0, TOUCH_START_SPREAD);
    p.touch = { season: gs.season, from, to: from + randInt(...TOUCH_LENGTH),
      d: Math.round((runter ? -randFloat(...TOUCH_DOWN) : randFloat(...TOUCH_UP)) * 10) / 10 };
    runter = !runter;
  }
}

// bald: auch, was erst noch anfaengt.
function getTouch(gs, p, bald){
  const t = p.touch;
  return t && t.season === gs.season && gs.matchday < t.to && (bald || gs.matchday >= t.from) ? t.d : 0;
}

// Wie viele Punkte ein Spieler heute ueber oder unter seiner Zahl spielt. day:
// der Teil, der nur heute gilt. team: Wirkung auf die Mannschaft; wer neben sich
// steht, zieht die anderen mit runter, wer fliegt, reisst sie mit. grade: Abzug
// oder Bonus in der Note.
function rollShape(gs, p){
  const lange = getTouch(gs, p), heute = rollNormal(PLAYER_DAY_FORM);
  return { own: lange + heute, day: heute, team: lange * TOUCH_TEAM_WEIGHT + heute, grade: -lange / GRADE_PER_TOUCH - heute / GRADE_PER_DAY };
}

// Nach jedem Ligaspiel: Ein paar Spiele auf der Bank beenden das Formloch. Wer
// weiter von Anfang an spielt, schleppt es mit sich herum. starter: IDs.
// seen: Er hat damit schon gespielt, sonst hat es niemand gemerkt.
function restTouches(gs, starter){
  gs.squad.filter(p => getTouch(gs, p) < 0).forEach(p => {
    const t = p.touch, spielt = starter.includes(p.id);
    t.rest = spielt ? 0 : (t.rest || 0) + 1;
    t.seen = t.seen || spielt;
    if(t.rest < TOUCH_REST_GAMES) return;
    t.to = gs.matchday;
    if(!t.seen) return;
    p.lastGrades = [];
    if(!isUnavailable(p, gs.matchday + 1)) ring(gs, "kapitaen", "touchOver", { name: callName(p) },
      { w: 58, ask: p.benched ? ["zurueck", { p: p.id }, gs.matchday + 2] : null });
  });
}

// Wer neben sich steht, trifft seltener.
function getShapeScorerFactor(shape){
  return Math.max(0.25, Math.min(2.2, 1 + shape.own / TOUCH_SCORER));
}

// ---------- Die letzten Noten ----------

// Nach jedem Pflichtspiel. dry: Spiele ohne eigenes Tor, seit dem letzten Treffer.
function noteGrades(squad, bewertung){
  bewertung.grades.forEach(g => {
    const p = squad.find(x => x.id === g.id);
    if(!p) return;
    p.lastGrades = (p.lastGrades || []).concat(g.grade).slice(-LAST_GRADES);
    p.dry = g.goals > 0 ? 0 : (p.dry || 0) + 1;
  });
}

// Schnitt der letzten Spiele, null ohne Einsatz.
function getRecentGrade(p){
  const l = p.lastGrades || [];
  return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;
}

function renderGrade(n){
  return `<span class="gradeNum g${Math.min(6, Math.floor(n))} num">${fmtGrade(n)}</span>`;
}

// "4,5  5,0  3,5", das juengste Spiel zuletzt.
function renderLastGrades(p){ return (p.lastGrades || []).map(renderGrade).join(""); }

function renderRecentGrade(p){
  const n = getRecentGrade(p);
  return n == null ? '<span class="muted">–</span>' : `<span title="Die letzten ${(p.lastGrades || []).length}: ${p.lastGrades.map(fmtGrade).join(", ")}">${renderGrade(n)}</span>`;
}

// Boulevard und Kurve lesen dieselben Noten wie wir. Sie koennen sich irren.
function reportForm(gs){
  const elf = getStartingXIIds(gs.squad, gs.matchday + 1), noten = p => (p.lastGrades || []).length;
  const stamm = gs.squad.filter(p => elf.has(p.id) && noten(p) >= FORM_MIN_GRADES).sort((a, b) => getRecentGrade(b) - getRecentGrade(a));
  const ohneTor = stamm.find(p => SCORER_WEIGHTS[p.pos] >= FORM_STRIKER_WEIGHT && p.dry >= FORM_DRY_GAMES && getRecentGrade(p) >= FORM_DRY_GRADE);
  const schwach = stamm[0] && getRecentGrade(stamm[0]) >= FORM_POOR_GRADE ? stamm[0] : null;
  const p = ohneTor || schwach;
  if(p && mayRingAgain(gs, "poor", FORM_REPORT_GAP)){
    ring(gs, "boulevard", ohneTor ? "formDry" : "formPoor", { name: callName(p), n: chatNumber(p.dry), note: fmtGrade(getRecentGrade(p)) },
      { w: 42, ask: ["formloch", { p: p.id }, gs.matchday] });
    return;
  }
  const joker = gs.squad.filter(x => !elf.has(x.id) && !isUnavailable(x, gs.matchday + 1) && noten(x) >= FORM_JOKER_GRADES && getRecentGrade(x) <= FORM_JOKER_GRADE)
    .sort((a, b) => getRecentGrade(a) - getRecentGrade(b))[0];
  if(joker && mayRingAgain(gs, "joker", FORM_REPORT_GAP)) ring(gs, "kurve", "formJoker", { name: callName(joker) }, { w: 40, ask: ["joker", { p: joker.id }, gs.matchday] });
}
