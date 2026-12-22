// ============================================
// UI-SQUAD.JS - Kader: Tabelle, Filter, Spielfeld, Aufstellung, Spielerprofil
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

let squadSortState = { key: "pos", dir: "asc" };

let squadFilterState = { pos: "ALL", search: "" };

function handleSquadFilterChange(){
  const posEl = document.getElementById("squadFilterPos");
  const searchEl = document.getElementById("squadFilterSearch");
  squadFilterState.pos = posEl ? posEl.value : "ALL";
  squadFilterState.search = searchEl ? searchEl.value.trim().toLowerCase() : "";
  renderSquad(gameState);
}

function filterSquad(squad){
  return squad.filter(p => {
    if(squadFilterState.pos !== "ALL" && p.pos !== squadFilterState.pos) return false;
    if(squadFilterState.search && !p.name.toLowerCase().includes(squadFilterState.search)) return false;
    return true;
  });
}

function sortSquadForDisplay(squad){
  const arr = filterSquad(squad);
  const { key, dir } = squadSortState;
  const mult = dir === "asc" ? 1 : -1;
  arr.sort((a, b) => {
    let cmp = 0;
    if(key === "pos"){
      cmp = POSITION_ORDER.indexOf(a.pos) - POSITION_ORDER.indexOf(b.pos);
      if(cmp === 0) cmp = b.strength - a.strength;
      return cmp;
    } else if(key === "name"){
      cmp = a.name.localeCompare(b.name);
    } else if(key === "strength"){
      cmp = a.strength - b.strength;
    } else if(key === "age"){
      cmp = a.age - b.age;
    } else if(key === "value"){
      cmp = a.value - b.value;
    } else if(key === "salary"){
      cmp = getPlayerSalary(a) - getPlayerSalary(b);
    } else if(key === "contract"){
      cmp = getContractYears(a) - getContractYears(b);
    } else if(key === "goals"){
      cmp = (a.goalsSeason || 0) - (b.goalsSeason || 0);
    } else if(key === "grade"){
      // Gute Noten sind kleine Zahlen; wer nicht gespielt hat, steht hinten.
      cmp = (getRecentGrade(b) || 9) - (getRecentGrade(a) || 9);
    }
    return cmp * mult;
  });
  return arr;
}

function sortArrow(key){
  if(squadSortState.key !== key) return "";
  return squadSortState.dir === "asc" ? " ▲" : " ▼";
}

function handleSquadSort(key){
  if(squadSortState.key === key){
    squadSortState.dir = squadSortState.dir === "asc" ? "desc" : "asc";
  } else {
    squadSortState.key = key;
    squadSortState.dir = (key === "pos" || key === "name") ? "asc" : "desc";
  }
  renderSquad(gameState);
}

function renderSquad(gameState){
  const kapitaenId = (getCaptain(gameState) || {}).id;
  const currentDay = gameState.matchday + 1;
  const sortedSquad = sortSquadForDisplay(gameState.squad);
  const info = getStartingXIInfo(gameState.squad, currentDay);
  const startingIds = new Set(info.xi.map(p => p.id));
  const emergencyMap = info.emergencyPenalties;
  const roles = classifySquad(gameState.squad, currentDay, info).roles;

  let html = `<tr>
    <th class="sortable" onclick="handleSquadSort('pos')">Pos${sortArrow('pos')}</th>
    <th class="sortable" onclick="handleSquadSort('name')">Name${sortArrow('name')}</th>
    <th class="sortable" onclick="handleSquadSort('strength')">GES${sortArrow('strength')}</th>
    <th class="sortable" onclick="handleSquadSort('age')">Alter${sortArrow('age')}</th>
    <th class="sortable" onclick="handleSquadSort('grade')" title="Schnitt der letzten fünf Noten">Form${sortArrow('grade')}</th>
    <th class="sortable hideMobile" onclick="handleSquadSort('goals')">Tore${sortArrow('goals')}</th>
    <th class="sortable hideMobile" onclick="handleSquadSort('value')">Marktwert${sortArrow('value')}</th>
    <th class="sortable hideMobile" onclick="handleSquadSort('salary')">Gehalt${sortArrow('salary')}</th>
    <th class="sortable hideMobile" onclick="handleSquadSort('contract')">Vertrag${sortArrow('contract')}</th>
    <th>Status</th>
  </tr>`;

  if(sortedSquad.length === 0){
    html += `<tr><td colspan="10" class="muted" style="text-align:center;">So einen haben wir nicht.</td></tr>`;
  }

  sortedSquad.forEach(p => {
    let statusBadge, rowClass;
    if(isInjured(p, currentDay)){
      statusBadge = `<span class="badge loss">Verletzt bis ${p.injuredUntilMatchday}.</span>`;
      rowClass = "";
    } else if(isSuspended(p, currentDay)){
      statusBadge = `<span class="tag suspended">Gesperrt bis ${p.suspendedUntilMatchday}.</span>`;
      rowClass = "";
    } else if(startingIds.has(p.id)){
      statusBadge = '<span class="badge win">Startelf</span>';
      rowClass = "highlight";
    } else if(roles.get(p.id) === "bench"){
      statusBadge = '<span class="badge draw">Bank</span>';
      rowClass = "";
    } else {
      statusBadge = '<span class="badge reserve">Tribüne</span>';
      rowClass = "dim";
    }

    // Zusatzinfos nur als Symbol mit Tooltip: sonst waechst die Zeile
    // auf zwei Zeilen und die Tabelle wird unruhig.
    if(info.manualIds && info.manualIds.has(p.id) && !emergencyMap.has(p.id)){
      statusBadge += '<span class="tagIcon manual" title="Von dir aufgestellt">📌</span>';
    }

    if(p.benched) statusBadge += '<span class="tagIcon manual" title="Von dir auf die Bank gesetzt">📌</span>';

    if(emergencyMap.has(p.id)){
      const em = emergencyMap.get(p.id);
      const why = em.isManual
        ? `Von dir umgestellt: ${p.pos} spielt als ${em.playedAs} (-${em.penalty})`
        : `Notlösung: ${p.pos} spielt als ${em.playedAs} (-${em.penalty})`;
      statusBadge += `<span class="tagIcon emergency wide" title="${why}">${em.isManual ? "📌" : "⚠"}−${Math.round(em.penalty)}</span>`;
    }

    const fatigue = getFatiguePenalty(p);
    if(fatigue > 0){
      statusBadge += `<span class="tagIcon" title="Müde: ${p.consecutiveStarts} Spiele am Stück, −${fmtNum(fatigue)}">🥵</span>`;
    }

    const stimmung = getMoraleLabel(p);
    const moralWert = getMoraleStrengthEffect(p);
    statusBadge += `<span class="tagIcon" title="${stimmung.text} (${Math.round(getMorale(p))})${
      Math.abs(moralWert) >= 0.1 ? ` · ${moralWert > 0 ? "+" : ""}${fmtNum(moralWert)} auf die Leistung` : ""
    }">${stimmung.icon}</span>`;

    const diff = p.strength - p.baseStrength;
    let trend = "";
    if(diff > 0.3) trend = ' <span style="color:#2a9d8f;">▲</span>';
    else if(diff < -0.3) trend = ' <span style="color:#e63946;">▼</span>';

    const icon = POSITION_ICONS[p.pos] || "";
    const youthTag = (p.isYouthProduct ? ' <span title="Eigengewächs">🌱</span>' : "")
      + (p.isOnLoan ? ` <span class="badge reserve" title="Von ${p.loan.club}">Leihe</span>` : "")
      + (p.id === kapitaenId ? ' <span class="badge" style="background:var(--gold); color:#10202C;" title="Kapitän">C</span>' : "");
    const flag = getFlag(p) ? `<span title="${getNationality(p).name}">${getFlag(p)}</span> ` : "";
    const ageStyle = p.age >= RETIREMENT_MIN_AGE ? ' style="color:#fca311;" title="Denkt ans Aufhören"' : "";
    html += `<tr class="rowLink ${rowClass}" onclick="showPlayerDetail('${p.id}')"><td><b><span class="posIcon">${icon} </span>${p.pos}</b>${(p.altPos || []).length ? `<span class="muted" style="font-size:var(--fs-xs);" title="Zweitposition">/${p.altPos.join("/")}</span>` : ""}${p.retrain ? ` <span title="Lernt ${POSITION_NAMES[p.retrain.pos]}: ${Math.round(p.retrain.progress * 100)} %">🔄</span>` : ""}</td><td>${flag}${p.name}${youthTag}${renderTraitIcons(p)}</td><td class="n">${Math.round(p.strength)}${trend}</td><td class="n"${ageStyle}>${p.age}</td><td class="n">${renderRecentGrade(p)}</td><td class="n hideMobile">${p.goalsSeason || 0}</td><td class="n hideMobile">${fmtMoney(p.value)}</td><td class="n hideMobile">${fmtMoney(getPlayerSalary(p))}</td><td class="n hideMobile"${isContractExpiring(p) ? ' style="color:#FCA311;" title="Vertrag läuft aus"' : ""}>${getContractEnd(p)}</td><td class="status">${statusBadge}</td></tr>`;
  });

  document.getElementById("squadTable").innerHTML = html;
  document.getElementById("squadCount").textContent = gameState.squad.length;
  const breakdown = getTeamRatingBreakdown(gameState.squad, currentDay);
  const breakdownEl = document.getElementById("ratingBreakdownLine");
  if(breakdownEl){
    const seiten = getTeamAttackDefence(gameState.squad, currentDay);
    let text = `Angriff ${Math.round(seiten.attack)} · Abwehr ${Math.round(seiten.defence)} · Bank ${Math.round(breakdown.benchAvg)}`;
    const moved = breakdown.emergencyDetails.filter(d => d.isManual).length;
    const forced = breakdown.emergencyDetails.length - moved;
    if(moved > 0) text += ` · ${moved} ${moved === 1 ? "Umstellung" : "Umstellungen"}`;
    if(forced > 0) text += ` · ${forced} ${forced === 1 ? "Notlösung" : "Notlösungen"}`;
    breakdownEl.textContent = text;
  }

  const warnEl = document.getElementById("lineupWarning");
  if(warnEl) warnEl.innerHTML = renderLineupWarning(gameState, info);
  renderLineupControls(gameState, info);
  renderPitch(info);
}

// Fehlt fuer einen Platz ein gelernter Spieler, steht es ueber der Aufstellung
// und kurz beim naechsten Spiel. Bewusst selbst Umgestelltes wird nicht gemeldet.
function getLineupGaps(gameState, info){
  const heute = gameState.matchday + 1;
  const luecken = new Map();
  info.allSlots.forEach(s => {
    if(s.isManual || (s.player && s.penalty < LINEUP_GAP_MIN_PENALTY)) return;
    const gelernt = gameState.squad.filter(p => p.pos === s.slotPos || (p.altPos || []).includes(s.slotPos));
    const eintrag = luecken.get(s.slotPos) || { pos: s.slotPos, helfer: [], fehltImKader: gelernt.length === 0,
      ausgefallen: gelernt.filter(p => isUnavailable(p, heute)).map(p => p.name) };
    if(s.player) eintrag.helfer.push({ name: s.player.name, pos: s.player.pos, penalty: s.penalty });
    else eintrag.leer = true;
    luecken.set(s.slotPos, eintrag);
  });
  return [...luecken.values()];
}

function renderLineupWarning(gameState, info, kurz){
  const luecken = getLineupGaps(gameState, info);
  if(!luecken.length) return "";
  if(kurz){
    return `<p class="warnLine">Notlösung auf ${luecken.map(l => `<b>${l.pos}</b>`).join(", ")}. <a class="textLink" onclick="showPage('profis')">Zur Aufstellung</a></p>`;
  }
  return luecken.map(l => {
    const grund = l.fehltImKader ? `Kein ${l.pos} im Kader` : l.ausgefallen.length ? `${l.pos} fällt aus (${l.ausgefallen.join(", ")})` : `Zu wenige ${l.pos} für diese Formation`;
    const hilfe = l.leer ? "Platz bleibt frei." : l.helfer.map(h => `${h.name} (${h.pos}) hilft aus, −${Math.round(h.penalty)} Stärke`).join("; ") + ".";
    return `<div class="warnBox"><span><b>${grund}.</b> ${hilfe}</span>${
      l.fehltImKader ? `<button class="ghost" onclick="openTransferMarket('${l.pos}')">${l.pos} suchen</button>` : ""}</div>`;
  }).join("");
}

function renderPitch(info){
  const container = document.getElementById("pitchView");
  if(!container) return;

  const slotsByPos = {};
  (info.allSlots || info.slots).forEach(s => {
    if(!slotsByPos[s.slotPos]) slotsByPos[s.slotPos] = [];
    slotsByPos[s.slotPos].push(s);
  });

  let html = "";
  getActiveFormation().rows.forEach(row => {
    const inRow = row.flatMap(pos => slotsByPos[pos] || []);
    if(inRow.length === 0) return;
    html += `<div class="pitchRow">${inRow.map(buildPitchSlot).join("")}</div>`;
  });

  container.innerHTML = html;
}

function buildPitchSlot(slot){
  const click = `onclick="openLineupPicker('${slot.slotKey}')"`;

  if(!slot.player){
    return `<div class="pitchSlot empty" ${click} title="Leer">
      <span class="slotPos">${slot.slotPos}</span>
      <span class="slotName">${POSITION_ICONS[slot.slotPos] || ""} frei</span>
      <span class="slotRating">besetzen</span>
    </div>`;
  }

  const p = slot.player;
  let cls = "";
  if(slot.isEmergency) cls = " emergency";
  else if(slot.isManual) cls = " manual";

  const ratingShown = Math.max(30, p.strength - (slot.penalty || 0) - getFatiguePenalty(p));
  const icon = POSITION_ICONS[p.pos] || "";
  const goalsTag = p.goalsSeason > 0 ? ` ⚽${p.goalsSeason}` : "";
  const pin = slot.isManual ? " 📌" : "";

  let title;
  if(slot.penalty > 0){
    title = `${slot.isManual ? "Manuell umgestellt" : "Notlösung"}: ${p.pos} spielt als ${slot.slotPos} (-${slot.penalty})`;
  } else {
    title = `${slot.slotPos} · ${slot.isManual ? "manuell gesetzt" : "automatisch gewählt"}`;
  }

  return `<div class="pitchSlot${cls}" ${click} title="${title}">
    <span class="slotPos">${slot.slotPos}${pin}</span>
    <span class="slotName">${icon} ${p.name}${goalsTag}</span>
    <span class="slotRating">${Math.round(ratingShown)}${getRecentGrade(p) ? renderRecentGrade(p) : ""}</span>
  </div>`;
}

// Umschulung im Profil: Stand oder Auswahl einer neuen Position.
function renderRetrainBlock(player){
  if(player.pos === "TW") return "";
  if(player.retrain){
    const r = player.retrain, pct = Math.round((r.progress || 0) * 100);
    const rest = Math.max(1, Math.ceil(getRetrainMatchdays(player, r.pos) * (1 - (r.progress || 0))));
    return `<div style="margin:0 0 14px;"><p class="eyebrow">Lernt ${POSITION_NAMES[r.pos]}</p>
      <div style="display:flex; align-items:center; gap:10px;">
        <span class="bar" style="flex:1;"><i style="width:${pct}%;"></i></span>
        <span class="num" style="font-size:var(--fs-s);">noch etwa ${rest} Spieltage</span>
        <button class="ghost" onclick="handleCancelRetrain('${player.id}')">Abbrechen</button>
      </div></div>`;
  }
  const ziele = POSITION_ORDER.filter(pos => !canRetrain(player, pos));
  if(!ziele.length) return "";
  return `<div style="margin:0 0 14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
    <span class="eyebrow" style="margin:0;">Umschulen auf</span>
    <select id="retrainSelect">${ziele.map(pos => `<option value="${pos}">${pos} · etwa ${getRetrainMatchdays(player, pos)} Spieltage</option>`).join("")}</select>
    <button class="ghost" onclick="handleStartRetrain('${player.id}')">Starten</button></div>`;
}

function findOwnPlayer(playerId){
  return gameState.squad.concat(gameState.youthSquad || []).find(p => p.id === playerId);
}

function handleStartRetrain(playerId){
  const p = findOwnPlayer(playerId);
  const sel = document.getElementById("retrainSelect");
  if(!p || !sel) return;
  const r = startRetraining(p, sel.value);
  showToast(r.message, r.success ? "info" : "error");
  showPlayerDetail(playerId);
}

function handleCancelRetrain(playerId){
  const p = findOwnPlayer(playerId);
  if(!p) return;
  cancelRetraining(p);
  showToast(`${lastName(p.name)} bleibt, was er ist.`, "info");
  showPlayerDetail(playerId);
}

function renderLineupControls(gameState, info){
  const el = document.getElementById("lineupControls");
  if(!el) return;

  const manualCount = countManualSlots(gameState), bank = getBenched(gameState);
  const status = [manualCount ? `${manualCount} von 11 gesetzt 📌` : "Der Co-Trainer stellt auf, stur nach Stärke.",
    bank.length ? `Auf der Bank, weil du es willst: ${chatList(bank.map(callName))}.` : ""].filter(Boolean).join(" ");

  const dropped = info.droppedManual || [];
  const warn = dropped.length > 0
    ? `<span style="color:#FCA311;"> · ${dropped.map(d => d.name).join(", ")} fällt aus</span>`
    : "";

  const formOption = name =>
    `<option value="${name}"${name === getActiveFormationName() ? " selected" : ""}>${name}</option>`;
  const gruppiert = new Set(FORMATION_GROUPS.flatMap(g => g.names));
  const formOptions = FORMATION_GROUPS.map(g =>
      `<optgroup label="${g.label}">${g.names.filter(n => FORMATIONS[n]).map(formOption).join("")}</optgroup>`).join("")
    + Object.keys(FORMATIONS).filter(n => !gruppiert.has(n)).map(formOption).join("");
  const idee = getIdea(gameState), rest = getIdeaGamesLeft(gameState);
  const ideeText = [idee.text, rest ? `Sitzt noch nicht, das dauert ${chatGames(rest)}.` : "", ideaFitsClub(gameState, gameState.clubName) ? "Passt zum Verein." : ""].filter(Boolean).join(" ");

  el.innerHTML = `
    <div class="filterBar">
      <label>Formation
        <select onchange="handleFormationChange(this.value)">${formOptions}</select>
      </label>
      <label>Spielidee
        <select onchange="handleIdeaChange(this.value)">${renderIdeaOptions(gameState.idea)}</select>
      </label>
    </div>
    <p class="muted" style="margin:0 0 10px;">${ideeText}</p>`;

  // Seltener Gebrauchtes unter dem Spielfeld.
  const extras = document.getElementById("lineupExtras");
  if(extras) extras.innerHTML = `
    <p class="muted" style="margin:10px 0;">${status}${warn}</p>
    <div class="filterBar" style="margin-bottom:0;">
      ${renderRoleControls(gameState, info.xi || [])}
      <button class="ghost" onclick="resetLineup()"${manualCount + bank.length === 0 ? " disabled" : ""}>Alles automatisch</button>
      <button class="ghost${gameState.autoRotate ? " on" : ""}" onclick="toggleAutoRotate()">Rotation: ${gameState.autoRotate ? "an" : "aus"}</button>
    </div>`;
}

function renderIdeaOptions(aktiv){
  return Object.entries(IDEAS).map(([key, i]) => `<option value="${key}"${key === aktiv ? " selected" : ""}>${i.label}</option>`).join("");
}

function openLineupPicker(slotKey){
  const currentDay = gameState.matchday + 1;
  const info = getStartingXIInfo(gameState.squad, currentDay);
  const slot = info.allSlots.find(s => s.slotKey === slotKey);
  if(!slot) return;

  const slotPos = slot.slotPos;
  const occupiedBy = new Map();
  info.allSlots.forEach(s => {
    if(s.player) occupiedBy.set(s.player.id, s);
  });

  // Sortiert direkt nach dem Wert auf diesem Platz — der Positionsmalus
  // steckt darin schon drin.
  const candidates = [...gameState.squad].sort((a, b) => {
    const outA = isUnavailable(a, currentDay) ? 1 : 0;
    const outB = isUnavailable(b, currentDay) ? 1 : 0;
    if(outA !== outB) return outA - outB;
    return getStrengthOnSlot(b, slotPos) - getStrengthOnSlot(a, slotPos);
  });

  const isManualHere = !!getActiveLineup()[slotKey];

  let html = `<h3>${POSITION_ICONS[slotPos] || ""} ${slotPos} besetzen</h3>
    <div class="lineupOption auto" onclick="clearLineupSlot('${slotKey}')">
      <span>Macht der Co-Trainer</span>${isManualHere ? "" : '<span class="badge win">so ist es</span>'}
    </div>
    ${slot.player ? `<div class="lineupOption auto" onclick="toggleBenched('${slot.player.id}'); closeLineupModal();"><span>${callName(slot.player)} auf die Bank</span></div>` : ""}
    <div class="lineupList">`;

  candidates.forEach(p => {
    const out = isUnavailable(p, currentDay);
    const penalty = getPlayerSlotPenalty(p, slotPos);
    const here = occupiedBy.get(p.id);
    const icon = POSITION_ICONS[p.pos] || "";

    let note = "";
    if(out){
      note = isInjured(p, currentDay)
        ? `<span class="badge loss">Verletzt bis ${p.injuredUntilMatchday}.</span>`
        : `<span class="tag suspended">Gesperrt bis ${p.suspendedUntilMatchday}.</span>`;
    } else {
      if(penalty > 0) note += `<span class="tag emergency">${p.pos} → ${slotPos} · −${fmtNum(penalty)}</span>`;
      if(here && here.slotKey !== slotKey) note += ` <span class="tag fatigue">steht auf ${here.slotPos}</span>`;
      if(here && here.slotKey === slotKey) note += ` <span class="badge win">spielt hier</span>`;
      if(p.benched) note += ` <span class="tag fatigue">auf der Bank 📌</span>`;
    }

    const click = out ? "" : ` onclick="assignLineupPlayer('${slotKey}','${p.id}')"`;
    html += `<div class="lineupOption${out ? " disabled" : ""}"${click}>
      <span>${icon} <b>${p.name}</b> <span class="breakdownLine">${p.pos}, ${p.age} J.</span>${
        (p.lastGrades || []).length ? `<br><span class="lastGrades">${renderLastGrades(p)}</span>` : ""}${note ? `<br>${note}` : ""}</span>
      <span class="lineupValue">${out ? "–" : Math.round(getStrengthOnSlot(p, slotPos))}</span>
    </div>`;
  });

  html += `</div>`;

  document.getElementById("lineupModalContent").innerHTML = html;
  document.getElementById("lineupModalOverlay").classList.add("show");
}

function closeLineupModal(){
  document.getElementById("lineupModalOverlay").classList.remove("show");
}

function assignLineupPlayer(slotKey, playerId){
  setLineupSlot(gameState, slotKey, playerId);
  closeLineupModal();
  refreshSquadViews();
}

function clearLineupSlot(slotKey){
  setLineupSlot(gameState, slotKey, null);
  closeLineupModal();
  refreshSquadViews();
}

// Auf die Bank und wieder zurueck.
function toggleBenched(playerId){
  const p = gameState.squad.find(x => x.id === playerId), auf = !p.benched;
  setBenched(gameState, playerId, auf);
  showToast(auf ? `${callName(p)} sitzt, bis du etwas anderes sagst.` : `${callName(p)} darf wieder ran.`, "info");
  refreshSquadViews();
}

function resetLineup(){
  clearLineup(gameState);
  getBenched(gameState).forEach(p => setBenched(gameState, p.id, false));
  refreshSquadViews();
  showToast("Der Co-Trainer stellt wieder auf.", "info");
}

// Nach jeder Aenderung am Kader: Kopfzeile und die offene Seite.
function refreshSquadViews(){ renderAll(gameState); }

function showPlayerDetail(playerId){
  let player = gameState.squad.find(p => p.id === playerId);
  // Auch Spieler aus dem Jugendkader haben ein Profil.
  const ausJugend = !player;
  if(!player) player = (gameState.youthSquad || []).find(p => p.id === playerId);
  if(!player) return;

  const currentDay = gameState.matchday + 1;
  const info = getStartingXIInfo(gameState.squad, currentDay);
  const emergencyInfo = info.emergencyPenalties.get(player.id);
  const injured = isInjured(player, currentDay);
  const suspended = isSuspended(player, currentDay);
  const nat = getNationality(player);

  let statusLine, statusClass;
  if(injured){ statusLine = `Verletzt bis Spieltag ${player.injuredUntilMatchday}`; statusClass = "loss"; }
  else if(suspended){ statusLine = `Gesperrt bis Spieltag ${player.suspendedUntilMatchday}`; statusClass = "loss"; }
  else if(getStartingXIIds(gameState.squad, currentDay).has(player.id)){ statusLine = "Startelf"; statusClass = "win"; }
  else { statusLine = "Bank"; statusClass = "draw"; }

  if(emergencyInfo){
    statusLine += ` · ${emergencyInfo.isManual ? "umgestellt" : "Notlösung"} als ${emergencyInfo.playedAs} (-${emergencyInfo.penalty})`;
  }

  // Entwicklungsbalken: Startwert, aktueller Stand, Potenzialgrenze auf einer Achse
  const lo = 30, hi = 99;
  const pct = v => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const fatigue = getFatiguePenalty(player);

  const sellBlock = ausJugend ? null : getSellBlock(gameState, player);

  const tags = [];
  (player.traits || []).forEach(k => { const t = PLAYER_TRAITS[k]; if(t) tags.push(`<span class="profTag" title="${t.text}">${t.label}</span>`); });
  if(player.isYouthProduct) tags.push('<span class="profTag gold">Eigengewächs</span>');
  if((gameState.legends || []).some(l => l.id === player.id && l.club === gameState.clubName)) tags.push('<span class="profTag gold">Vereinslegende</span>');
  if(player.clubApps) tags.push(`<span class="profTag">Für uns: ${player.clubApps} Spiele · ${getClubGoals(player)} Tore</span>`);
  if(isTalentVisible(gameState, player)) tags.push('<span class="profTag gold">Ausnahmetalent</span>');
  if(player.wantsPerspective === gameState.season) tags.push('<span class="profTag warn">Will einen Profivertrag</span>');
  if(player.adaptSeason === gameState.season) tags.push('<span class="profTag warn">Hat noch Heimweh</span>');
  if(player.scoutedFrom && SCOUT_REGIONS[player.scoutedFrom]) tags.push(`<span class="profTag">Gefunden: ${SCOUT_REGIONS[player.scoutedFrom].label}</span>`);
  if(player.isScoutingFind) tags.push('<span class="profTag gold">Geheimtipp</span>');
  if(player.isOnLoan) tags.push(`<span class="profTag">Geliehen von ${player.loan.club}</span>`);
  if(player.sellOn) tags.push(`<span class="profTag">${player.sellOn.pct} % Weiterverkauf an ${player.sellOn.club}</span>`);
  if(player.promise && !player.promise.broken) tags.push(`<span class="profTag">Versprochen: ${DEAL_ROLES[player.promise.role].label}</span>`);
  if(fatigue > 0) tags.push(`<span class="profTag warn">Müde, −${fmtNum(fatigue)}</span>`);
  if(player.age >= RETIREMENT_MIN_AGE) tags.push('<span class="profTag warn">Denkt ans Aufhören</span>');
  if(isContractExpiring(player)) tags.push('<span class="profTag warn">Vertrag läuft aus</span>');

  const stat = (k, v, sub) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  const potE = getPotentialEstimate(gameState, player);

  document.getElementById("playerModalContent").innerHTML = `
    <div class="profHead">
      <span class="profFlag">${getFlag(player) || POSITION_ICONS[player.pos] || "⚽"}</span>
      <div class="profName">
        <h3>${player.name}</h3>
        <p class="muted" style="margin:0;">${POSITION_ICONS[player.pos] || ""} ${player.pos}${(player.altPos || []).length ? ` (auch ${player.altPos.join(", ")})` : ""} · ${player.age} Jahre${nat ? ` · ${nat.name}` : ""}</p>
      </div>
      <div class="profRating"><div class="v">${Math.round(player.strength)}</div><div class="k">GES</div></div>
    </div>
    ${renderRetrainBlock(player)}

    <p class="eyebrow">Attribute</p>
    <div style="margin:6px 0 16px;">
      ${ATTRIBUTES.map(a => {
        const wert = player.attributes ? player.attributes[a] : 0;
        const cap = potE.exact && player.maxAttributes ? player.maxAttributes[a] : wert;
        const gewicht = (POSITION_WEIGHTS[player.pos] || {})[a] || 0;
        const wichtig = gewicht >= 0.30;
        return `<div style="display:flex; align-items:center; gap:9px; margin-bottom:6px;">
          <span style="width:15px;">${ATTRIBUTE_ICONS[a]}</span>
          <span style="flex:0 0 74px; font-size:var(--fs-s); color:${wichtig ? "var(--gold)" : "var(--ink-dim)"};">${ATTRIBUTE_LABELS[a]}</span>
          <span class="bar" style="flex:1;">
            <i class="ghost" style="width:${cap}%;"></i>
            <i style="width:${wert}%; position:relative;"></i>
          </span>
          <span class="num" style="width:52px; text-align:right; font-size:var(--fs-s);">${Math.round(wert)}${potE.exact ? `<span style="color:var(--ink-faint);">/${Math.round(cap)}</span>` : ""}</span>
        </div>`;
      }).join("")}
    </div>

    <p class="eyebrow">Entwicklung</p>
    <div class="bar" style="margin:6px 0 4px;">
      <i class="ghost" style="width:${pct(potE.hi)}%;"></i>
      <i style="width:${pct(player.strength)}%; position:relative;"></i>
    </div>
    <p class="muted" style="margin:0 0 16px;">
      Start <span class="num">${Math.round(player.baseStrength)}</span> ·
      jetzt <span class="num">${Math.round(player.strength)}</span> ·
      Potenzial <span class="num">${potE.exact ? potE.lo : `${potE.lo}–${potE.hi}`}</span>
    </p>
    ${renderMentorBlock(gameState, player)}
    ${(player.lastGrades || []).length ? `<p class="gradeLine"><span class="eyebrow">Letzte Noten</span><span class="lastGrades">${renderLastGrades(player)}</span></p>` : ""}

    <div class="statGrid">
      ${stat("Marktwert", fmtMoney(player.value))}
      ${stat("Gehalt", fmtMoney(getPlayerSalary(player)), "pro Saison")}
      ${stat("Tore", player.goalsSeason || 0, SCORER_WEIGHTS[player.pos] >= FORM_STRIKER_WEIGHT && player.dry >= 3 ? `seit ${chatNumber(player.dry)} Spielen keins` : "diese Saison")}
      ${stat("Notenschnitt", fmtGrade(getAverageGrade(player)), player.gradeCount ? `${player.gradeCount} Spiele${player.motmCount ? ` · ${player.motmCount}× bester Spieler` : ""}` : "")}
      ${stat("Gelbe", player.yellowCards || 0)}
      ${stat("Am Stück", player.consecutiveStarts || 0, "in der Startelf")}
      ${stat("Vertrag", `bis ${getContractEnd(player)}`, isContractExpiring(player) ? "läuft aus" : "")}
      ${stat("Stimmung", `${getMoraleLabel(player).icon} ${Math.round(getMorale(player))}`, getMoraleLabel(player).text)}
    </div>

    ${ausJugend ? `
      <div style="margin-top:12px;">
        <button onclick="handlePromoteYouth('${player.id}')">Hochziehen</button>
        ${isReadyForPromotion(gameState, player) ? "" : `<p class="muted" style="margin:8px 0 0; font-size:var(--fs-s);">Noch nicht auf Profiniveau.</p>`}
      </div>` : `
    <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
      ${player.id !== (getCaptain(gameState) || {}).id ? `<button class="ghost" onclick="handleSetCaptain('${player.id}')">Zum Kapitän machen</button>` : `<span class="badge" style="background:var(--gold); color:#10202C; align-self:center;">Kapitän</span>`}
      <button class="ghost" onclick="toggleBenched('${player.id}'); showPlayerDetail('${player.id}')">${player.benched ? "Wieder aufstellen" : "Auf die Bank"}</button>
      ${player.isOnLoan
        ? player.loan.option ? `<button class="ghost" onclick="openLoanOption('${player.id}')"${player.loan.option > gameState.budget ? " disabled" : ""}>Fest verpflichten · ${fmtMoney(player.loan.option)}</button>` : ""
        : `<button class="ghost" onclick="openSaleTable('${player.id}')"${sellBlock ? " disabled" : ""}>Verkaufen</button>`}
      ${player.age <= YOUTH_SQUAD_MAX_AGE && !player.isOnLoan
        ? `<button class="ghost" onclick="handleDemoteToYouth('${player.id}')">Zur U19</button>` : ""}
      ${player.age <= LOAN_MAX_AGE && !player.isOnLoan
        ? `<button class="ghost" onclick="handleLoanOut('${player.id}')"${canLoanOut(gameState, player) ? ` disabled title="${canLoanOut(gameState, player)}"` : ""}>Verleihen</button>` : ""}
    </div>
    ${sellBlock && !player.isOnLoan ? `<p class="muted" style="margin:8px 0 0;">${sellBlock}</p>` : ""}
    ${renderRenewalBlock(player)}`}

    <p style="margin:16px 0 0;"><span class="badge ${statusClass}">${statusLine}</span></p>
    ${tags.length ? `<div class="profTags">${tags.join("")}</div>` : ""}
  `;
  document.getElementById("playerModalOverlay").classList.add("show");
}

function closePlayerModal(){
  document.getElementById("playerModalOverlay").classList.remove("show");
}

function renderYouthPanel(gameState){
  const el = document.getElementById("youthPanel");
  if(!el) return;
  const youth = gameState.youth;
  if(!youth){ el.innerHTML = ""; return; }

  const day = gameState.matchday + 1;
  const lineup = getYouthLineup(gameState, day);
  const kandidaten = getYouthPromotionCandidates(gameState);


  const letztes = youth.lastResult
    ? `, zuletzt <span class="badge ${youth.lastResult.result}">${youth.lastResult.ownGoals}:${youth.lastResult.oppGoals}</span>` : "";
  const a = ensureAcademy(gameState);
  let html = `
    <p style="margin:0 0 10px;">Stärke <b class="num">${Math.round(getYouthTeamStrength(lineup, gameState))}</b>${letztes}</p>
    ${renderYouthCompetitionBlock(gameState)}
    <p class="muted" style="margin:0 0 6px;">Ruf der Jugendarbeit: <b>${getAcademyRepLabel(a.reputation)}</b></p>
    ${a.titles.length ? `<p class="muted" style="margin:0 0 10px;">${a.titles.slice(0, 6).map(t => `${t.label} ${t.season}/${String(t.season + 1).slice(2)}`).join(" · ")}</p>` : ""}`;

  if(kandidaten.length > 0){
    html += `<p style="margin:0 0 10px; color:var(--gold); font-size:var(--fs-m);">
      Zu gut für die U19: ${kandidaten.slice(0, 3).map(p => `<b>${p.name}</b> (${p.pos} ${Math.round(p.strength)})`).join(", ")}</p>`;
  }

  // Der Jugendkader steht samt Toren in der eigenen Karte; hier nur, wer von
  // den Profis aushilft.
  const profis = lineup.filter(p => !(gameState.youthSquad || []).includes(p));
  if(profis.length > 0){
    html += `<p class="muted" style="margin:0;">Von den Profis dabei: ${profis.map(p =>
      `<a class="textLink" onclick="showPlayerDetail('${p.id}')">${p.name}</a> (${p.pos} ${Math.round(p.strength)})`).join(", ")}</p>`;
  }

  el.innerHTML = html;
}

function renderYouthSquad(gameState){
  const el = document.getElementById("youthSquadPanel");
  if(!el) return;
  const kader = gameState.youthSquad || [];

  const zahl = document.getElementById("youthCount");
  if(zahl) zahl.textContent = `${kader.length} von ${getYouthSquadCapacity(gameState)}`;
  const fuss = `<label class="muted" style="display:flex; gap:8px; align-items:center; margin:12px 0 0;">
    <input type="checkbox" onchange="gameState.youthAutoPromote = this.checked;"${gameState.youthAutoPromote ? " checked" : ""}>
    Der Co-Trainer darf sie bei Personalnot hochziehen</label>`;

  if(kader.length === 0){
    el.innerHTML = `<p class="muted" style="margin:0;">Leer. Im Sommer kommt der neue Jahrgang.</p>${fuss}`;
    return;
  }

  let html = `<div class="tableWrap"><table>
    <tr><th>Pos</th><th>Name</th><th class="n">GES</th><th class="n">POT</th>
    <th class="n">Alter</th><th class="n">Tore</th><th></th></tr>`;
  const tore = (gameState.youth && gameState.youth.scorers) || {};

  [...kader].sort((a, b) => b.strength - a.strength).forEach(p => {
    const pot = getPotentialView(gameState, p);
    const reif = isReadyForPromotion(gameState, p);
    const letztesJahr = p.age >= YOUTH_SQUAD_MAX_AGE;
    const mentor = getMentor(gameState, p);
    const zeichen = (isTalentVisible(gameState, p) ? " ✨" : "")
      + (p.wantsPerspective === gameState.season ? ' <span title="Will einen Profivertrag">🗣️</span>' : "")
      + (p.adaptSeason === gameState.season ? ' <span title="Hat noch Heimweh">🌍</span>' : "")
      + (mentor ? ` <span title="Mentor: ${mentor.name}">🤝</span>` : "");
    html += `<tr class="rowLink" onclick="showPlayerDetail('${p.id}')">
      <td><b>${POSITION_ICONS[p.pos] || ""} ${p.pos}</b></td>
      <td>${getFlag(p)} ${p.name}${zeichen}</td>
      <td class="n">${Math.round(p.strength)}</td>
      <td class="n" style="color:${pot.mid > 8 ? "var(--win)" : "var(--ink-faint)"};${pot.exact ? "" : " font-size:var(--fs-s);"}">${pot.text}</td>
      <td class="n"${letztesJahr ? ' style="color:#FCA311;" title="Letztes Jahr in der Jugend"' : ""}>${p.age}</td>
      <td class="n">${tore[p.id] || ""}</td>
      <td><button class="${reif ? "" : "ghost"}" onclick="event.stopPropagation(); handlePromoteYouth('${p.id}')">Hochziehen</button></td>
    </tr>`;
  });
  el.innerHTML = html + `</table></div>${fuss}`;
}

function renderYouthIntakeModal(){
  const el = document.getElementById("youthIntakeContent");
  if(!el) return;
  const kandidaten = gameState.pendingYouthCandidates || [];
  const gewaehlt = kandidaten.filter(k => k.__gewaehlt).length;
  const frei = getYouthSquadCapacity(gameState) - (gameState.youthSquad || []).length;

  el.innerHTML = `
    <h3 style="margin:0 0 4px;">Der neue Jahrgang</h3>
    <p class="muted" style="margin:0 0 14px;">${frei <= 0 ? "Die Jugend ist voll." : `${capFirst(chatNumber(YOUTH_INTAKE_MAX_PICK))} dürfen bleiben, bisher ${gewaehlt || "keiner"}.`}</p>
    ${kandidaten.map((p, i) => {
      const e = getPotentialEstimate(gameState, p);
      const empf = getRecommendation(gameState, (e.lo + e.hi) / 2, p.strength);
      const aus = p.__gewaehlt || gewaehlt >= YOUTH_INTAKE_MAX_PICK || frei <= 0;
      return `<div class="lineupOption${p.__gewaehlt ? " auto" : ""}${aus && !p.__gewaehlt ? " disabled" : ""}"
        ${p.__gewaehlt || aus ? "" : `onclick="handlePickYouthCandidate(${i})"`}>
        <span style="flex:1;">
          <b>${POSITION_ICONS[p.pos] || ""} ${p.pos}</b> ${getFlag(p)} ${p.name}${isTalentVisible(gameState, p) ? " ✨" : ""}
          <br><span class="muted" style="font-size:var(--fs-xs);">${p.age} Jahre · Gehalt ${fmtMoney(Math.round(getPlayerSalary(p) * YOUTH_SALARY_FACTOR))}</span>
        </span>
        <span style="text-align:right;">
          <span class="lineupValue">${Math.round(p.strength)}</span>
          <br><span style="font-size:var(--fs-xs); color:${empf.stars >= 4 ? "var(--win)" : "var(--ink-faint)"};">Potenzial ${e.exact ? e.lo : `${e.lo}–${e.hi}`}</span>
          <br>${starText(empf.stars)}
        </span>
        ${p.__gewaehlt ? '<span class="badge win" style="margin-left:8px;">bleibt</span>' : ""}
      </div>`;
    }).join("")}
    <div style="margin-top:16px;">
      <button onclick="finishYouthIntake()">${gewaehlt > 0 ? "Fertig" : "Keiner ist gut genug"}</button>
    </div>`;
}

function showYouthIntakeModal(){
  if(!gameState.pendingYouthCandidates || gameState.pendingYouthCandidates.length === 0) return;
  renderYouthIntakeModal();
  document.getElementById("youthIntakeOverlay").classList.add("show");
}

function closeYouthIntakeModal(){
  const el = document.getElementById("youthIntakeOverlay");
  if(el) el.classList.remove("show");
}

// Wer am Saisonende abloesefrei geht, wenn nichts passiert.
function renderContractPanel(gameState){
  const el = document.getElementById("contractPanel"), karte = document.getElementById("contractCard");
  if(!el || !karte) return;
  const xi = new Set(getStartingXIIds(gameState.squad, gameState.matchday + 1));
  const liste = (gameState.squad || []).filter(p => !p.isOnLoan && isContractExpiring(p))
    .sort((a, b) => (xi.has(b.id) - xi.has(a.id)) || b.strength - a.strength);
  karte.style.display = liste.length ? "" : "none";
  el.innerHTML = liste.map(p => {
      const zuAlt = p.age >= RETIREMENT_FORCED_AGE - 1;
      return `<div class="contractRow">
        <span class="contractName"><b>${p.pos}</b> ${p.name}${xi.has(p.id) ? ' <span class="badge win">Startelf</span>' : ""}
          <span class="muted"> · ${Math.round(p.strength)} · ${p.age} J.</span></span>
        ${zuAlt ? '<span class="muted" style="font-size:var(--fs-s);">Karriereende</span>'
          : `<button class="ghost" onclick="showPlayerDetail('${p.id}')">Verhandeln</button>`}
      </div>`;
    }).join("");
}

// Verhandlungsblock im Profil: Laufzeit waehlen, Handgeld und Gehalt sehen.
function renderRenewalBlock(player){
  const terms = getRenewalTerms(gameState, player);
  if(terms.refused){
    return `<div class="renewBox"><p class="eyebrow">Vertrag</p><p class="muted" style="margin:4px 0 0;">${terms.reason}</p></div>`;
  }
  return `<div class="renewBox"><p class="eyebrow">Verlängern</p>
    <div class="renewOptions">${terms.optionen.map(o => {
      const plus = Math.round((o.faktor - 1) * 100);
      return `<button class="ghost" onclick="handleRenewContract('${player.id}', ${o.jahre})"${o.handgeld > gameState.budget ? " disabled" : ""}>
        bis ${gameState.season + getContractYears(player) + o.jahre} · ${fmtMoney(o.handgeld)}<span class="renewSub">Gehalt ${plus > 0 ? "+" + plus + " %" : "gleich"}</span></button>`;
    }).join("")}</div></div>`;
}
