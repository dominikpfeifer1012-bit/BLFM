// ============================================
// UI-LIVE.JS - Das laufende Spiel: Ticker und Eingriff
// ============================================
// Der Ticker spielt Minute fuer Minute (own-match.js). "Eingreifen" haelt das
// Spiel an: Wechsel, Positionen, Formation und Ausrichtung. Zur Halbzeit, vor
// der Verlaengerung und, ohne Co-Trainer, bei Ausfaellen haelt es von allein.

// Pause nach einem Ereignis bei einfachem Tempo, in Millisekunden.
const LIVE_PAUSES = {
  goal: 1500, red: 1300, yellowRed: 1300, penMiss: 1200, injury: 1000, penShot: 900, shootout: 900, pens: 900,
  chance: 750, save: 750, post: 800, block: 600, yellow: 550, sub: 650, tactic: 650, formation: 400,
  half: 300, extraTime: 400, end: 500, day: 900, video: 2000, videoOk: 900, videoOff: 1500
};
const VIDEO_MIN_PAUSE = 1200;            // die Stille gehoert dazu, auch bei vierfachem Tempo

// Tempo: 1x, 2x, 4x. Bleibt im Spielstand gespeichert.
const LIVE_SPEEDS = [1, 2, 4];
function getLiveSpeed(){
  const v = gameState && gameState.liveSpeed;
  return LIVE_SPEEDS.includes(v) ? v : 1;
}
function getLiveTickMs(){ return LIVE_TICK_MS / getLiveSpeed(); }
function cycleLiveSpeed(){
  gameState.liveSpeed = LIVE_SPEEDS[(LIVE_SPEEDS.indexOf(getLiveSpeed()) + 1) % LIVE_SPEEDS.length];
  const btn = document.getElementById("liveSpeedBtn");
  if(btn) btn.textContent = `⏩ ${gameState.liveSpeed}x`;
  if(liveState.timer) runLiveTimer();
}

function isLiveEnabled(){
  if(isBatchRunning()) return false;
  return gameState && gameState.liveMatches !== false;
}

function toggleLiveMatches(){
  gameState.liveMatches = !isLiveEnabled();
  showToast(isLiveEnabled() ? "Live-Spiele an" : "Live-Spiele aus", "info");
  renderHeader(gameState);
}

// ---------- Ablauf ----------

// m: Spiel aus createOwnMatch. onEnd(ergebnis) rechnet nach dem Abpfiff ab
// und liefert den Spielbericht.
function startLiveMatch(m, onEnd){
  stopLiveTimer();
  Object.assign(liveState, { running: true, match: m, onEnd, queue: [], pause: 0, plan: null, pick: null });
  document.getElementById("liveBox").className = "modalBox liveBox playing";
  renderLiveHead(m);
  document.getElementById("liveGoals").innerHTML = "";
  document.getElementById("liveScore").textContent = "0 : 0";
  document.getElementById("liveFeed").innerHTML = "";
  document.getElementById("liveExtras").innerHTML = "";
  document.getElementById("livePanel").innerHTML = "";
  renderLiveClock(m);
  renderLiveStats(m);
  renderLiveFooter(m);
  document.getElementById("liveOverlay").classList.add("show");
  runLiveTimer();
}

function runLiveTimer(){
  stopLiveTimer();
  liveState.timer = setInterval(liveTick, getLiveTickMs());
}

function stopLiveTimer(){
  if(liveState.timer){ clearInterval(liveState.timer); liveState.timer = null; }
}

// Ein Takt: erst offene Ereignisse zeigen, dann die naechste Minute spielen.
function liveTick(){
  const l = liveState, m = l.match;
  if(!m){ stopLiveTimer(); return; }
  if(l.pause > 0){ l.pause -= getLiveTickMs(); return; }
  if(l.queue.length){
    const evt = l.queue.shift();
    showLiveEvent(evt);
    l.pause = (LIVE_PAUSES[evt.type] || 500) / getLiveSpeed() * (evt.side === "opp" && evt.type === "sub" ? 0.6 : 1);
    if(evt.type === "video") l.pause = Math.max(VIDEO_MIN_PAUSE, l.pause);
    if(!l.queue.length) renderLiveStats(m);
    return;
  }
  if(m.done){ endLiveMatch(); return; }
  if(m.stop){ openLivePanel(); return; }
  l.queue.push(...stepOwnMatch(gameState, m));
  renderLiveClock(m);
  if(m.minute === 46 || m.done) renderLiveFooter(m);
  if(!l.queue.length && m.minute % 3 === 0) renderLiveStats(m);
}

function showLiveEvent(evt){
  const m = liveState.match, feed = document.getElementById("liveFeed");
  feed.insertAdjacentHTML("beforeend", renderLiveEvent(evt, m));
  feed.scrollTop = feed.scrollHeight;
  const el = document.getElementById("liveScore");
  // Zwei Sekunden Stille: Der Spielstand wartet mit.
  el.classList.toggle("pending", evt.type === "video");
  if(evt.type !== "goal" && evt.type !== "videoOff") return;
  renderLiveGoals(m, m.events.slice(0, m.events.indexOf(evt) + 1));
  el.textContent = `${evt.homeScore} : ${evt.awayScore}`;
  el.style.transform = "scale(1.14)";
  setTimeout(() => { el.style.transform = "scale(1)"; }, 220);
}

function renderLiveClock(m){
  const ende = m.extraTime ? 120 : MATCH_MINUTES;
  document.getElementById("liveClock").textContent = m.minute + "'";
  document.getElementById("liveProgress").style.width = Math.min(100, m.minute / ende * 100) + "%";
}

function getLiveStats(m){
  return { own: m.stats.own, opp: m.stats.opp, possession: getMatchPossession(m) };
}
function renderLiveStats(m){
  document.getElementById("liveStats").innerHTML = renderMatchStats(m, getLiveStats(m));
}

function renderLiveFooter(m){
  document.getElementById("liveFooter").innerHTML = `
    ${m.done ? "" : `<button onclick="interveneLive()">✋ Eingreifen</button>`}
    <button class="ghost" id="liveSpeedBtn" onclick="cycleLiveSpeed()" title="Tempo">⏩ ${getLiveSpeed()}x</button>
    <button class="ghost" onclick="fastForwardLive()">${m.minute < 45 ? "Zur Pause" : "Zum Ende"} ⏭</button>`;
}

function flushLiveQueue(){
  while(liveState.queue.length) showLiveEvent(liveState.queue.shift());
  liveState.pause = 0;
}

// Ohne Warten bis zum naechsten Halt oder bis zum Abpfiff.
function fastForwardLive(){
  const m = liveState.match;
  if(!m) return;
  stopLiveTimer();
  flushLiveQueue();
  while(!m.done && !m.stop){ stepOwnMatch(gameState, m).forEach(showLiveEvent); }
  renderLiveClock(m);
  renderLiveStats(m);
  if(m.done) endLiveMatch(); else openLivePanel();
}

// Direkt zum Ergebnis; der Co-Trainer uebernimmt den Rest.
function skipLiveMatch(){
  const m = liveState.match;
  if(!m) return;
  stopLiveTimer();
  flushLiveQueue();
  finishOwnMatch(gameState, m);
  endLiveMatch();
}

function endLiveMatch(){
  stopLiveTimer();
  const { match, onEnd } = liveState;
  if(!match) return;
  Object.assign(liveState, { match: null, onEnd: null, queue: [], plan: null, pick: null });
  let bericht = null;
  try {
    bericht = onEnd(getMatchResult(match));
  } catch(e){
    undoBrokenRun(e);
  }
  completeDeferredMatchday();
  if(bericht) renderMatchReport(bericht); else closeLiveMatch();
}

// ---------- Eingriff ----------
// Alles laeuft auf einem Entwurf (liveState.plan). Erst "Weiter" uebernimmt ihn.
// pick: angetippter Platz ({ slotKey }) oder angetippter Bankspieler ({ id }).

function interveneLive(){
  if(!liveState.match) return;
  stopLiveTimer();
  flushLiveQueue();
  if(liveState.match.done){ endLiveMatch(); return; }
  openLivePanel();
}

function openLivePanel(){
  const m = liveState.match;
  stopLiveTimer();
  renderLiveStats(m);
  resetLivePlan();
  document.getElementById("liveBox").className = "modalBox liveBox deciding";
  document.getElementById("liveBody").scrollTop = 0;
}

function resetLivePlan(){
  const m = liveState.match;
  liveState.plan = { slots: m.slots.map(s => Object.assign({}, s)), formation: m.formation, tactic: m.tactic };
  pickNextHurt();
}

// Verletzte Spieler sind gleich angewaehlt, bis alle ersetzt sind.
function pickNextHurt(){
  const platz = liveState.plan.slots.find(s => liveState.match.hurt.includes(s.id));
  liveState.pick = platz ? { slotKey: platz.slotKey } : null;
  renderLivePanel();
}

function getLiveStopTitle(m){
  if(m.hurt.length) return `🩹 ${m.hurt.map(id => m.players[id].name).join(", ")} ${m.hurt.length > 1 ? "müssen" : "muss"} raus`;
  if(m.stop === "red" || m.stop === "injury") return `Unterzahl ab Minute ${m.minute}`;
  if(m.inBreak === "half") return "Halbzeit";
  if(m.inBreak === "extraTime") return "Vor der Verlängerung";
  return `${m.minute}. Minute`;
}

function lastName(name){ return name.split(" ").slice(-1)[0]; }

function renderLivePanel(){
  const m = liveState.match, plan = liveState.plan, pick = liveState.pick || {};
  const wechsel = getPlanChanges(m, plan.slots);
  const jetzt = getPitchRating(m), dann = getPitchRating(m, plan.slots);
  const komma = x => x.toFixed(1).replace(".", ",");
  const geaendert = wechsel.in.length || plan.tactic !== m.tactic || plan.formation !== m.formation
    || plan.slots.some(s => !m.slots.some(x => x.slotKey === s.slotKey && x.id === s.id));

  // Im Endspurt zaehlt, wie viele Routiniers auf dem Platz stehen.
  const lage = m.comp === "league" ? getOwnStake(gameState) : null;
  const koepfe = lage && lage !== "keller" ? `<span>Alte Hasen <b class="num">${countCalmHeads(plan.slots.filter(s => s.id).map(s => m.players[s.id]))}/${NERVES_HEADS}</b></span>` : "";

  const frische = id => {
    const f = Math.round(m.fresh[id]);
    return `<i class="fresh ${f >= 70 ? "good" : f >= FRESH_TIRED ? "mid" : "low"}"><i style="width:${f}%"></i></i>`;
  };
  const platz = s => {
    const auswahl = pick.slotKey === s.slotKey ? " picked" : "";
    if(!s.id) return `<button class="planSlot empty${auswahl}" onclick="pickLiveSlot('${s.slotKey}')"><span class="planPos">${s.slotPos}</span><span class="planName">frei</span></button>`;
    const p = m.players[s.id], neu = wechsel.in.includes(s.id), verletzt = m.hurt.includes(s.id);
    return `<button class="planSlot${auswahl}${neu ? " in" : ""}${verletzt ? " hurt" : ""}" onclick="pickLiveSlot('${s.slotKey}')" title="${p.name} · Frische ${Math.round(m.fresh[s.id])} %">
      <span class="planPos">${s.slotPos}${m.booked[s.id] != null ? " 🟨" : ""}${verletzt ? " 🩹" : ""}${neu ? " ▲" : ""}</span>
      <span class="planName">${lastName(p.name)}</span>
      <span class="planVal num">${Math.round(getPitchValue(m, s.id, s.slotPos))}</span>${frische(s.id)}</button>`;
  };
  const feld = FORMATIONS[plan.formation].rows.map(reihe => {
    const inReihe = reihe.flatMap(pos => plan.slots.filter(s => s.slotPos === pos));
    return inReihe.length ? `<div class="pitchRow">${inReihe.map(platz).join("")}</div>` : "";
  }).join("");

  // Bank: nach dem Wert auf dem angetippten Platz, sonst nach Position.
  const ziel = pick.slotKey ? plan.slots.find(s => s.slotKey === pick.slotKey) : null;
  const wert = id => getPitchValue(m, id, ziel ? ziel.slotPos : m.players[id].pos);
  const aufDemPlatz = new Set(plan.slots.map(s => s.id));
  const bank = getAvailableBench(m).filter(id => !aufDemPlatz.has(id))
    .sort((a, b) => ziel ? wert(b) - wert(a) : POSITION_ORDER.indexOf(m.players[a].pos) - POSITION_ORDER.indexOf(m.players[b].pos) || wert(b) - wert(a));
  const karte = (id, zurueck) => {
    // Wirkung auf die Teamstaerke, wenn er auf den angetippten Platz kommt.
    const p = m.players[id], diff = ziel && ziel.id
      ? Math.round((getPitchRating(m, plan.slots.map(s => s === ziel ? { slotPos: s.slotPos, id } : s)) - dann) * 10) / 10 : null;
    return `<button class="benchCard${pick.id === id ? " picked" : ""}${zurueck ? " out" : ""}" onclick="pickLiveBench('${id}')" title="${p.name}, ${p.age} J.">
      <span class="planPos">${p.pos}</span><span class="planName">${lastName(p.name)}</span>
      <span class="planVal num">${Math.round(wert(id))}</span>${diff == null ? "" : `<span class="planDiff num ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${diff > 0 ? "+" : diff < 0 ? "−" : ""}${komma(Math.abs(diff))}</span>`}</button>`;
  };

  document.getElementById("livePanel").innerHTML = `
    <div class="planHead"><b>${getLiveStopTitle(m)}</b>
      <span class="muted">Gegner: ${TACTICS[m.opp.tactic].label}${m.opp.reds ? ` · ${11 - m.opp.reds} Mann` : ""}</span></div>
    <div class="planTactics">${Object.keys(TACTICS).map(k =>
      `<button class="${k === plan.tactic ? "" : "ghost"}" onclick="setLiveTactic('${k}')">${TACTICS[k].label}</button>`).join("")}</div>
    <div class="planRow">
      <select onchange="setLiveFormation(this.value)" aria-label="Formation">${FORMATION_GROUPS.map(g => `<optgroup label="${g.label}">${g.names.map(n =>
        `<option${n === plan.formation ? " selected" : ""}>${n}</option>`).join("")}</optgroup>`).join("")}</select>
      <label class="planAuto"><input type="checkbox"${isAutoSubs(gameState) ? " checked" : ""} onchange="setAutoSubs(this.checked)"> Co-Trainer wechselt</label>
    </div>
    <div class="planCols">
      <div class="pitch plan">${feld}</div>
      <div class="planBench">
        <p class="planInfo"><span>Wechsel <b class="num">${m.subsUsed + wechsel.in.length}/${m.subsUsed + getSubsLeft(m)}</b></span>
          <span>Unterbrechungen <b class="num">${m.windowsUsed}/${m.windowsUsed + getWindowsLeft(m)}</b></span>
          <span>Stärke <b class="num">${komma(jetzt)}${Math.abs(dann - jetzt) >= 0.05 ? ` → ${komma(dann)}` : ""}</b></span>${koepfe}</p>
        <div class="benchGrid">${bank.map(id => karte(id)).join("")}${wechsel.out.filter(id => !m.hurt.includes(id)).map(id => karte(id, true)).join("")}</div>
        <div class="planStats">${renderMatchStats(m, getLiveStats(m), true)}</div>
      </div>
    </div>`;

  document.getElementById("liveFooter").innerHTML = `
    <button onclick="confirmLivePanel()">Weiter ▶︎</button>
    ${geaendert ? `<button class="ghost" onclick="resetLivePlan()">Verwerfen</button>` : ""}
    <button class="ghost" onclick="askLiveCoach()">Vorschlag</button>
    <button class="ghost" onclick="confirmLivePanel(true)">Ende ⏭</button>`;
}

// Auf kleinen Bildschirmen zur Bank blaettern, sobald ein Platz angetippt ist.
function showLiveBench(){
  const bank = document.querySelector("#livePanel .benchGrid");
  if(liveState.pick && liveState.pick.slotKey && bank && bank.scrollIntoView) bank.scrollIntoView({ block: "nearest" });
}

function pickLiveSlot(slotKey){
  const l = liveState, pick = l.pick || {};
  if(pick.id){ placeLivePlayer(slotKey, pick.id); return; }
  if(pick.slotKey && pick.slotKey !== slotKey){
    const a = l.plan.slots.find(s => s.slotKey === pick.slotKey), b = l.plan.slots.find(s => s.slotKey === slotKey);
    [a.id, b.id] = [b.id, a.id];
    l.pick = null;
  } else l.pick = pick.slotKey === slotKey ? null : { slotKey };
  renderLivePanel();
  showLiveBench();
}

function pickLiveBench(id){
  const pick = liveState.pick || {};
  if(pick.slotKey){ placeLivePlayer(pick.slotKey, id); return; }
  liveState.pick = pick.id === id ? null : { id };
  renderLivePanel();
}

function placeLivePlayer(slotKey, id){
  const m = liveState.match, slots = liveState.plan.slots.map(s => Object.assign({}, s));
  const platz = slots.find(s => s.slotKey === slotKey);
  if(!platz.id){ showToast("Erst antippen, wer raus soll.", "info"); return; }
  platz.id = id;
  const rein = getPlanChanges(m, slots).in.length;
  if(rein > getSubsLeft(m)){ showToast(saySubsLeft(m), "error"); return; }
  if(rein && !canSubNow(m)){ showToast("Keine Wechselpause mehr übrig.", "error"); return; }
  liveState.plan.slots = slots;
  pickNextHurt();
}

function setLiveTactic(key){
  liveState.plan.tactic = key;
  renderLivePanel();
}

function setLiveFormation(name){
  const plan = liveState.plan;
  plan.slots = arrangeFormation(liveState.match, plan.slots, name);
  plan.formation = name;
  liveState.pick = null;
  renderLivePanel();
}

function setAutoSubs(an){
  gameState.autoSubs = !!an;
  showToast(an ? "Der Co-Trainer wechselt ab der 60." : "Du wechselst selbst.", "info");
}

// Der Co-Trainer traegt seine Wechsel in den Entwurf ein.
function askLiveCoach(){
  const m = liveState.match, plan = liveState.plan;
  const frei = getSubsLeft(m) - getPlanChanges(m, plan.slots).in.length;
  const v = canSubNow(m) ? suggestSubs(gameState, m, Math.min(3, frei), COACH_TIP_GAIN, plan.slots) : { list: [] };
  if(!v.list.length){ showToast("Co-Trainer: „Ich würde nichts anfassen.“", "info"); return; }
  plan.slots = v.slots;
  liveState.pick = null;
  renderLivePanel();
}

// Entwurf uebernehmen und weiterspielen, auf Wunsch direkt bis zum Ergebnis.
function confirmLivePanel(bisZumEnde){
  const m = liveState.match, plan = liveState.plan;
  m.neu = [];
  plan.slots = dropUnreplaceable(m, plan.slots);
  const r = applyPitchPlan(gameState, m, plan, true);
  if(!r.success){ showToast(r.message, "error"); renderLivePanel(); return; }
  liveState.queue.push(...m.neu);
  m.stop = null;
  liveState.plan = null;
  document.getElementById("livePanel").innerHTML = "";
  document.getElementById("liveBox").className = "modalBox liveBox playing";
  if(bisZumEnde){ skipLiveMatch(); return; }
  renderLiveFooter(m);
  document.getElementById("liveFeed").scrollTop = document.getElementById("liveFeed").scrollHeight;
  runLiveTimer();
}
