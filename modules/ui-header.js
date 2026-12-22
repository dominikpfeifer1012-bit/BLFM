// ============================================
// UI-HEADER.JS - Kopfbereich, Formband, naechstes Spiel
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function renderHeader(gameState){
  const crest = document.getElementById("clubCrest");
  if(crest) crest.textContent = gameState.clubName.replace(/^\d+\.\s*/, "").charAt(0);

  document.getElementById("clubHeader").textContent = gameState.clubName;
  const spieltage = getSeasonMatchdays(gameState);
  const tag = Math.min(gameState.matchday + 1, spieltage);
  document.getElementById("statusLine").innerHTML =
    `<span class="hideMobile">${gameState.manager ? gameState.manager + " · " : ""}</span>Saison ${String(gameState.season).slice(2)}/${String(gameState.season + 1).slice(2)} · Spieltag ${tag}/${spieltage}`;

  const chips = document.getElementById("headerChips");
  if(chips){
    const frei = getSalaryRoom(gameState);
    chips.innerHTML = `
      <span class="divisionBadge ${isTopDivision(gameState.division) ? "div1" : "div2"}">${getDivisionTag(gameState.division)}</span>
      <span class="chip">Team <b>${teamRating(gameState.squad, gameState.matchday + 1)}</b></span>
      <span class="chip${gameState.budget < 0 ? " neg" : ""}"><span class="chipLabel">Transfers </span><b>${fmtMoney(gameState.budget)}</b></span>
      <span class="chip chipSalary${frei < 0 ? " neg" : ""}">Gehälter frei <b>${fmtMoney(Math.max(0, frei))}</b></span>`;
  }

  renderFormBand(gameState);

  const simBtn = document.getElementById("simulateBtn");
  if(simBtn && !simBtn.disabled) simBtn.textContent = getNextEventLabel();

  // Auf dem Handy kurz unter dem Symbol, aus ist der abgeblendete Knopf.
  const live = document.getElementById("liveToggleBtn"), an = isLiveEnabled();
  if(live){
    live.innerHTML = `<span class="btnIcon">📡</span><span class="btnLabel">Live: ${an ? "an" : "aus"}</span><span class="btnShort">Live</span>`;
    live.classList.toggle("off", !an);
    live.setAttribute("aria-label", `Live ${an ? "an" : "aus"}`);
  }

  const badgeEl = document.getElementById("transferWindowBadge");
  if(badgeEl){
    const currentDay = gameState.matchday + 1;
    if(isTransferWindowOpen(currentDay)){
      badgeEl.className = "windowBadge open";
      badgeEl.textContent = `Fenster offen bis Spieltag ${getCurrentWindowEnd(currentDay)}`;
    } else {
      const nextStart = getNextWindowStart(currentDay);
      badgeEl.className = "windowBadge closed";
      badgeEl.textContent = nextStart ? `Fenster zu bis Spieltag ${nextStart}` : "Fenster zu bis zum Sommer";
    }
  }
}

// Signature: die ganze Saison als Band. Jedes Segment ist ein Spieltag,
// die Farbe das Ergebnis. Der Formverlauf wird damit auf einen Blick lesbar.
function getOwnResults(gameState){
  const results = [];
  gameState.fixtures.forEach((f, idx) => {
    if(!f.played || f.homeGoals == null) return;   // Altstände ohne Tore überspringen
    if(f.home !== gameState.clubName && f.away !== gameState.clubName) return;
    results.push({
      matchday: getFixtureMatchday(idx, gameState.teams.length),
      result: getResultForClub(gameState.clubName, f.home, f.away, f.homeGoals, f.awayGoals),
      opponent: f.home === gameState.clubName ? f.away : f.home,
      isHome: f.home === gameState.clubName,
      goalsFor: f.home === gameState.clubName ? f.homeGoals : f.awayGoals,
      goalsAgainst: f.home === gameState.clubName ? f.awayGoals : f.homeGoals
    });
  });
  return results.sort((a, b) => a.matchday - b.matchday);
}

function renderFormBand(gameState){
  const band = document.getElementById("formBand");
  if(!band) return;
  const byDay = {};
  getOwnResults(gameState).forEach(r => { byDay[r.matchday] = r; });

  let html = "";
  for(let d = 1; d <= getSeasonMatchdays(gameState); d++){
    const r = byDay[d];
    const isNow = !gameState.seasonEnded && d === gameState.matchday + 1;
    const title = r
      ? `ST ${d}: ${r.isHome ? "H" : "A"} vs. ${r.opponent} ${r.goalsFor}:${r.goalsAgainst}`
      : `Spieltag ${d}`;
    html += `<span class="formSeg${isNow ? " now" : ""}"${r ? ` data-r="${r.result}"` : ""} title="${title}"></span>`;
  }
  band.innerHTML = html;
}

// ---------- Naechstes Spiel ----------

function renderNextMatch(gameState){
  const el = document.getElementById("nextMatchCard"), dayEl = document.getElementById("nextMatchDay");
  if(!el) return;
  if(gameState.seasonEnded){
    el.innerHTML = `<p class="muted" style="margin:0;">Sommerpause.</p>`;
    if(dayEl) dayEl.textContent = "";
    return;
  }

  const evt = getNextEvent(gameState), spiel = getOwnMatchSpec(gameState, evt);
  if(!spiel){ el.innerHTML = `<p class="muted" style="margin:0;">Kein Spiel.</p>`; return; }
  const liga = evt.type === "league", heim = spiel.home === gameState.clubName, gegner = heim ? spiel.away : spiel.home;
  if(dayEl) dayEl.textContent = liga ? `Spieltag ${evt.matchday}` : evt.type === "cup" ? getCupName(gameState) : evt.type === "supercup" ? "" : UEFA_COMPS[evt.comp].name;

  const staerke = teamRating(gameState.squad, gameState.matchday + 1);
  const andere = Math.round(evt.type === "europe" || evt.type === "supercup" ? uefaClubStrength(gameState, gegner) : getTeamStrength(gameState, gegner));
  const derby = liga ? getDerby(spiel.home, spiel.away) : null;
  const marken = [derby ? `<span class="matchupTag underdog">${derby.name}</span>` : "", spiel.note ? `<span class="matchupTag neutral">${spiel.note}</span>` : "",
    renderBogeyTag(gameState, gegner), renderSpellTag(gameState, gegner), liga ? renderRunInTag(gameState, gegner) : ""].join("");
  el.innerHTML = `
    <p class="eyebrow">${liga ? "" : evt.label + " · "}${spiel.neutral ? "Neutraler Platz" : heim ? "Heimspiel" : "Auswärts"}</p>
    <h2 class="nextOpponent">${gegner}</h2>
    ${marken ? `<p class="matchupTags">${marken}</p>` : ""}
    <table class="duel">
      <tr><th></th><th>Wir</th><th>Die</th></tr>
      <tr><td>Stärke</td><td class="num">${staerke}</td><td class="num">${andere}</td></tr>
      ${liga ? renderDuelRows(gameState, gegner) : ""}
    </table>
    ${liga ? renderCoachHint(getNextOpponentInfo(gameState)) + renderNervesHint(gameState) : ""}
    ${liga ? renderVowHint(gameState) : ""}
    ${renderLineupWarning(gameState, getStartingXIInfo(gameState.squad, gameState.matchday + 1), true)}`;
}

// "Er spielt im naechsten Spiel": erinnern, solange er nicht aufgestellt ist.
function renderVowHint(gameState){
  const elf = getStartingXIIds(gameState.squad, gameState.matchday + 1);
  return gameState.squad.filter(p => p.vow != null && !elf.has(p.id)).map(p =>
    `<p class="warnLine">Du hast ${callName(p)} einen Einsatz versprochen. <a class="textLink" onclick="showPage('profis')">Zur Aufstellung</a></p>`).join("");
}

function renderDuelRows(gameState, gegner){
  const tab = getSortedStandings(gameState.teams), zeile = name => tab.find(t => t.name === name);
  if(!zeile(gegner) || !zeile(gegner).played) return "";
  const platz = name => tab.indexOf(zeile(name)) + 1;
  return `<tr><td>Platz</td><td class="num">${platz(gameState.clubName)}</td><td class="num">${platz(gegner)}</td></tr>
    <tr><td>Form</td><td>${renderFormMarks(zeile(gameState.clubName))}</td><td>${renderFormMarks(zeile(gegner))}</td></tr>`;
}

// Was der Co-Trainer aus dem Video mitbringt: Spielweise des Gegners gegen
// unsere (own_opponent).
const COACH_HINTS = {
  balanced_defensive:  "Die stehen hinten drin. Geduld, irgendwann geht die Tür auf.",
  balanced_offensive:  "Die laufen uns früh an. Das wird unbequem.",
  balanced_balanced:   "Die spielen mit. Offenes Spiel.",
  offensive_defensive: "Die mauern und lauern auf Konter. Liegt uns nicht.",
  offensive_offensive: "Zwei, die nur nach vorn können. Hol Popcorn.",
  offensive_balanced:  "Wenn wir Druck machen, wackeln die.",
  defensive_offensive: "Die rennen an, wir kontern. Genau unser Ding.",
  defensive_balanced:  "Die warten ab, wir auch. Das wird zäh.",
  defensive_defensive: "Beide hinten drin. Bring was zu lesen mit."
};

function renderCoachHint(info){
  return info ? `<p class="coachHint"><b>Co-Trainer</b> ${COACH_HINTS[info.ownTactic + "_" + info.opponentTactic]}</p>` : "";
}
