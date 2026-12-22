// ============================================
// UI-COMPETITIONS.JS - Tabellen, Pokal, Spielplan, Praesident, Ausbau
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function renderTable(gameState){
  const labelEl = document.getElementById("tableDivisionLabel");
  if(labelEl){
    const d = getDivisionConfig(gameState.division);
    labelEl.textContent = (d.country && d.country !== "de" ? getCountryBadge(d.country) + " " : "") + d.label;
  }

  const sorted = getSortedStandings(gameState.teams);
  const zonen = getDivisionZones(gameState.division, sorted.length);
  let html = `<tr><th class="n">#</th><th>Verein</th><th class="n">Sp</th><th class="n">S</th><th class="n">U</th><th class="n">N</th><th class="n">Tore</th><th class="n">Pkt</th></tr>`;
  sorted.forEach((t, i) => {
    const cls = t.name === gameState.clubName ? "highlight" : "";
    const z = zonen[i] ? ` style="box-shadow:inset 3px 0 0 ${zonen[i]};"` : "";
    html += `<tr class="${cls}"${z}><td class="n">${i+1}</td><td><span class="clubLink" onclick="showClubDetail(this.dataset.club)" data-club="${t.name}">${t.name}</span>${renderSpellMark(gameState, t.name)}</td><td class="n">${t.played}</td><td class="n">${t.won}</td><td class="n">${t.drawn}</td><td class="n">${t.lost}</td><td class="n">${t.gf}:${t.ga}</td><td class="n"><b>${t.points}</b></td></tr>`;
  });
  document.getElementById("tableStandings").innerHTML = html;
  document.getElementById("tableLegend").innerHTML = renderSpellLegend(gameState, gameState.teams);
  const cupTitle = document.getElementById("cupTitle");
  if(cupTitle) cupTitle.textContent = getCupName(gameState);
}

// Farbmarken je Tabellenplatz: Europapokal, Aufstieg, Play-off, Abstieg.
function getDivisionZones(nr, groesse){
  const d = getDivisionConfig(nr);
  const zonen = new Array(groesse).fill(null);
  const ligen = getCountryDivisions(d.country || "de");
  const idx = ligen.findIndex(x => x.nr === nr);
  const darueber = idx > 0 ? ligen[idx - 1] : null;
  const tiefer = idx < ligen.length - 1;
  if(d.europe){
    // CL blau, EL orange, Conference League gruen-grau.
    const s = getUefaSlotsForCountry(gameState, d.country || "de");
    for(let i = 0; i < s.cl + s.el + s.ecl && i < groesse; i++)
      zonen[i] = i < s.cl ? "var(--info)" : i < s.cl + s.el ? "#F08A24" : "#7FB77E";
  }
  if(darueber && darueber.seam){
    const s = darueber.seam;
    for(let i = 0; i < s.directUp; i++) zonen[i] = "var(--win)";
    if(s.playoff && s.playoff.type === "relegation") zonen[s.directUp] = "var(--draw)";
    if(s.playoff && s.playoff.positions) s.playoff.positions.forEach(p => { if(p - 1 < groesse) zonen[p - 1] = "var(--draw)"; });
  }
  if(tiefer && d.seam){
    for(let i = 0; i < d.seam.directDown; i++) zonen[groesse - 1 - i] = "var(--loss)";
    if(d.seam.playoff && d.seam.playoff.type !== "playoff") zonen[groesse - 1 - d.seam.directDown] = "var(--draw)";
  } else if(!tiefer){
    const land = getCountryConfig(d.country || "de");
    const n = land.reserve ? land.reserve.swaps : 0;
    for(let i = 0; i < n; i++) zonen[groesse - 1 - i] = "var(--loss)";
  }
  return zonen;
}

// ============================================
// Ligen-Ansicht: alle Laender und Ligen
// ============================================

let leagueBrowser = { country: null, nr: null };

function getLeagueBrowserSelection(gameState){
  const eigenesLand = getOwnCountry(gameState);
  let land = leagueBrowser.country || eigenesLand;
  let nr = leagueBrowser.nr;
  const ligen = getCountryDivisions(land);
  if(!nr || !ligen.some(d => d.nr === nr)){
    // Standard: im eigenen Land die erste fremde Liga, sonst die oberste.
    const fremd = ligen.find(d => d.nr !== gameState.division);
    nr = (land === eigenesLand && fremd ? fremd : ligen[0]).nr;
  }
  return { country: land, nr };
}

function selectLeagueBrowser(country, nr){
  leagueBrowser = { country, nr: nr || null };
  renderShadowTable(gameState);
}

// Tabelle, Daten fuer eine beliebige Liga (auch die eigene).
function getDivisionLiveData(gameState, nr){
  if(nr === gameState.division) return { teams: gameState.teams, fixtures: gameState.fixtures, matchday: gameState.matchday };
  const sh = gameState.shadowLeagues && gameState.shadowLeagues[nr];
  if(sh && sh.teams) return sh;
  return null;
}

function renderShadowTable(gameState){
  const el = document.getElementById("shadowTable");
  if(!el) return;
  const wahl = getLeagueBrowserSelection(gameState);

  const laender = COUNTRIES.map(c => `<button class="chipBtn${c.key === wahl.country ? " on" : ""}" onclick="selectLeagueBrowser('${c.key}')" title="${c.name}">${getCountryBadge(c.key)} ${c.name}</button>`).join("");
  const ligen = getCountryDivisions(wahl.country).map(d => `<button class="chipBtn${d.nr === wahl.nr ? " on" : ""}" onclick="selectLeagueBrowser('${wahl.country}', ${d.nr})">${d.label}${d.nr === gameState.division ? " ★" : ""}</button>`).join("");
  el.innerHTML = `<div class="chipBar">${laender}</div><div class="chipBar">${ligen}</div>${buildDivisionTable(gameState, wahl.nr)}`;
}

function buildDivisionTable(gameState, nr){
  const konfig = getDivisionConfig(nr);
  const daten = getDivisionLiveData(gameState, nr);
  if(!daten || !daten.teams || daten.teams.length === 0){
    return `<p class="muted">Hier wurde noch nicht gespielt.</p>`;
  }

  const sorted = getSortedStandings(daten.teams);
  const zonen = getDivisionZones(nr, sorted.length);
  let html = `<div class="tableWrap"><table>
    <tr><th class="n">#</th><th>Verein</th><th class="n">Sp</th><th class="n">Tore</th><th class="n">Pkt</th></tr>`;
  sorted.forEach((t, i) => {
    const stil = zonen[i] ? ` style="box-shadow:inset 3px 0 0 ${zonen[i]};"` : "";
    const eigen = t.name === gameState.clubName ? ` class="highlight"` : "";
    html += `<tr${eigen}${stil}><td class="n">${i + 1}</td><td><span class="clubLink" onclick="showClubDetail(this.dataset.club)" data-club="${t.name}">${t.name}</span>${renderSpellMark(gameState, t.name)}</td>
      <td class="n">${t.played}</td><td class="n">${t.gf}:${t.ga}</td>
      <td class="n"><b>${t.points}</b></td></tr>`;
  });
  html += `</table></div><p class="spellLegend">${renderSpellLegend(gameState, daten.teams)}</p>`;

  // Letzter Spieltag dieser Liga.
  const md = daten.matchday || 0;
  if(md > 0 && daten.fixtures){
    const runde = getRoundFixtures(daten.fixtures, daten.teams.length, md - 1).filter(f => f.played);
    if(runde.length){
      html += `<p class="eyebrow" style="margin:12px 0 6px;">Spieltag ${md}</p><div class="confList">${runde.map(f =>
        `<div class="confRow"><span>${f.home}</span><b class="num">${f.homeGoals}:${f.awayGoals}</b><span>${f.away}</span></div>`).join("")}</div>`;
    }
  }

  // Torjaeger dieser Liga.
  const scorer = getTopScorersForClubs(gameState, new Set(daten.teams.map(t => t.name)), 5);
  if(scorer.length){
    html += `<p class="eyebrow" style="margin:12px 0 6px;">Torjäger</p><div class="confList">${scorer.map(s =>
      `<div class="confRow"><span>${s.name}</span><b class="num">${s.goals}</b><span>${s.club}</span></div>`).join("")}</div>`;
  }

  const land = getCountryConfig(konfig.country || "de");
  const pokal = gameState.cupWinners && gameState.cupWinners[land.key];
  if(konfig.tier === 1 && pokal) html += `<p class="muted" style="margin-top:10px; font-size:var(--fs-s);">${land.cup}, letzte Saison: ${pokal}</p>`;
  return html;
}

// Vereinsansicht: Stand, Staerke und Kader aus dem Weltbestand.
function showClubDetail(name){
  if(!name) return;
  if(name === gameState.clubName){ switchTab("kader"); return; }
  const club = findClubEverywhere(gameState, name) || EURO_CLUBS.find(c => c.name === name);
  const nr = getClubDivision(gameState, name);
  const kader = getClubRoster(gameState.pool, name).sort((a, b) =>
    POSITION_ORDER.indexOf(a.pos) - POSITION_ORDER.indexOf(b.pos) || b.strength - a.strength);
  const daten = nr ? getDivisionLiveData(gameState, nr) : null;
  const tab = daten ? getSortedStandings(daten.teams) : [];
  const platz = tab.findIndex(t => t.name === name) + 1;
  const trainer = getCoachName(gameState, name);

  document.getElementById("clubModalContent").innerHTML = `
    <p class="eyebrow">${nr ? `${getDivisionTag(nr)} · ${getDivisionLabel(nr)}` : getUefaCountryName(club && club.country ? club.country : "?")}</p>
    <h2 style="margin:2px 0 6px;">${name}</h2>
    <p class="muted" style="margin:0 0 10px;">${(() => { const pr = getClubProfile(gameState, name); return `${pr.icon} ${pr.label}`; })()}${trainer ? ` · Trainer: ${trainer}` : ""}</p>
    ${renderSpellTag(gameState, name) ? `<p style="margin:0 0 10px;">${renderSpellTag(gameState, name)}</p>` : ""}
    <div class="statGrid" style="margin-bottom:12px;">
      <div class="stat"><div class="k">Stärke</div><div class="v">${club ? Math.round(club.strength) : "–"}</div></div>
      <div class="stat"><div class="k">Platz</div><div class="v">${platz || "–"}</div>${tab.length ? `<div class="sub">von ${tab.length}</div>` : ""}</div>
      <div class="stat"><div class="k">UEFA-Koeffizient</div><div class="v">${fmtNum(getClubCoefficient(gameState, name))}</div></div>
    </div>
    ${(() => { const titel = getClubTitles(gameState, name);
      return titel.length ? `<p style="margin:-4px 0 12px; font-size:var(--fs-m);">🏆 ${titel.map(t => `${t.count}× ${t.label}`).join(" · ")}</p>` : ""; })()}
    ${(() => { const leg = getLegends(gameState, name);
      return leg.length ? `<p style="margin:-4px 0 12px; font-size:var(--fs-m);">🏛️ Legenden: ${leg.slice(0, 5).map(l => `${l.name} (${l.apps} Spiele)`).join(" · ")}</p>` : ""; })()}
    <div class="tableWrap" style="max-height:46vh; overflow-y:auto;"><table>
      <tr><th>Pos</th><th>Spieler</th><th class="n">Alter</th><th class="n">Stärke</th><th class="n hideMobile">Wert</th></tr>
      ${kader.map(p => `<tr class="rowLink" onclick="closeClubDetail(); showPoolPlayerDetail('${p.id}')">
        <td>${p.pos}</td><td>${getFlag(p) || ""} ${p.name}${p.transferListed ? ' <span class="badge win" title="Auf dem Transfermarkt">TM</span>' : ""}</td>
        <td class="n">${p.age}</td><td class="n">${Math.round(p.strength)}</td><td class="n hideMobile">${fmtMoney(p.value)}</td></tr>`).join("")}
    </table></div>`;
  document.getElementById("clubOverlay").classList.add("show");
}

function closeClubDetail(){
  document.getElementById("clubOverlay").classList.remove("show");
}

// ============================================
// Spielstaende
// ============================================

function renderCupStatus(gameState){
  const container = document.getElementById("cupStatus");
  if(!container) return;

  const cup = gameState.cup;
  if(!cup){ container.innerHTML = ""; return; }

  let statusLine;
  if(cup.champion === gameState.clubName){
    statusLine = `<span class="badge win">🏆 Pokalsieger</span>`;
  } else if(cup.champion){
    statusLine = `Sieger: <b>${cup.champion}</b>`;
  } else if(cup.eliminated){
    statusLine = `<span class="badge loss">Raus</span> ${inRound(describeCupExit(cup))}`;
  } else if(cup.active){
    const nextTrigger = getCupTriggerMatchdays(gameState)[cup.round];
    const roundLabel = CUP_ROUND_LABELS[cup.round] || `Runde ${cup.round + 1}`;
    statusLine = `<span class="badge win">Dabei</span> · ${roundLabel}${nextTrigger ? ` vor Spieltag ${nextTrigger}` : ""} · ${cup.teamsRemaining.length} Teams`;
  } else {
    statusLine = "—";
  }

  let historyHtml = "";
  const ownMatch = cup.history.flatMap(r => r.matches).filter(m => m.home === gameState.clubName || m.away === gameState.clubName).pop();
  if(ownMatch){
    historyHtml = `<p class="breakdownLine">${ownMatch.home} ${ownMatch.homeGoals}:${ownMatch.awayGoals} ${ownMatch.away}${ownMatch.wasDraw ? ` (${knockoutSuffix(ownMatch)})` : ""}</p>`;
  }

  container.innerHTML = `<p>${statusLine}</p>${historyHtml}`;
}

// Spielplan mit allen Terminen der Saison, Pokaltermine eingeordnet.
// Pokal- und Europapokalspiele fuer den Spielplan: Gegner und Ergebnis, sobald
// bekannt. Nach dem Ausscheiden fallen die uebrigen Termine weg.
function getCupSchedule(gameState){
  const cup = gameState.cup, me = gameState.clubName, plan = {};
  if(!cup) return plan;
  getCupTriggerMatchdays(gameState).forEach((md, i) => {
    const runde = (cup.history || []).find(h => h.round === i + 1);
    const basis = { wettbewerb: `🏆 ${getCupName(gameState)}`, titel: CUP_ROUND_LABELS[i] || `Runde ${i + 1}` };
    if(!runde){
      if(cup.eliminated || !cup.active) return;
      const paar = i === cup.round ? getOwnCupPair(gameState) : null;
      plan[md] = paar ? { ...basis, spiel: paar, offen: true } : basis;
      return;
    }
    const spiel = runde.matches.find(m => m.home === me || m.away === me);
    if(spiel) plan[md] = { ...basis, spiel, weiter: spiel.winner === me };
    else if(runde.byeTeam === me) plan[md] = { ...basis, gegner: "Freilos" };
  });
  return plan;
}

function getUefaSchedule(gameState){
  const uefa = gameState.uefa, me = gameState.clubName, plan = {};
  if(!uefa || !uefa.own) return plan;
  const cfg = UEFA_COMPS[uefa.own], comp = uefa.comps[uefa.own];
  getUefaDates(gameState).forEach((md, i) => {
    if(i < UEFA_LEAGUE_DATES){
      const f = i < cfg.rounds && comp.fixtures.find(x => x.round === i && (x.home === me || x.away === me));
      if(f) plan[md] = { wettbewerb: `${cfg.icon} ${cfg.short}`, titel: `Ligaphase ${i + 1}`, spiel: f, offen: !f.played };
      return;
    }
    const stufe = Math.floor((i - UEFA_LEAGUE_DATES) / 2), leg = (i - UEFA_LEAGUE_DATES) % 2, finale = stufe === 4;
    const basis = { wettbewerb: `${cfg.icon} ${cfg.short}`, titel: UEFA_KO_STAGES[stufe] + (finale ? "" : leg ? " (Rück)" : " (Hin)") };
    const runde = comp.koHistory.find(h => h.stage === stufe) || (comp.phase === "ko" && comp.koStage === stufe ? comp : null);
    if(!runde){ if(!comp.ownOut && comp.phase !== "done") plan[md] = basis; return; }
    const paar = runde.ties.find(t => t.a === me || t.b === me);
    if(!paar) return;   // direkt fuer die naechste Runde qualifiziert oder ausgeschieden
    const spiel = paar.legs[leg];
    plan[md] = spiel ? { ...basis, spiel, weiter: (leg === 1 || finale) ? paar.winner === me : null }
      : { ...basis, spiel: { home: leg ? paar.b : paar.a, away: leg ? paar.a : paar.b, neutral: finale }, offen: true };
  });
  return plan;
}

function scheduleExtraRow(d, t){
  const me = gameState.clubName, s = t.spiel;
  if(!s) return `<tr class="dim"><td class="n">${d}</td><td>${t.wettbewerb}</td><td colspan="3">${t.titel}${t.gegner ? ` · ${t.gegner}` : ""}</td></tr>`;
  const heim = s.home === me, ort = s.neutral ? "🏟️" : heim ? "🏠" : "✈️";
  let score = "—", badge = "";
  if(!t.offen){
    const eigen = heim ? s.homeGoals : s.awayGoals, fremd = heim ? s.awayGoals : s.homeGoals;
    const elf = s.pens ? ` <span class="muted">(${heim ? s.pens.home : s.pens.away}:${heim ? s.pens.away : s.pens.home} i. E.)</span>` : s.extraTime ? ' <span class="muted">n. V.</span>' : "";
    score = `${eigen}:${fremd}${elf}`;
    const r = eigen > fremd ? "win" : eigen < fremd ? "loss" : "draw";
    // In K.o.-Runden zaehlt, ob es weitergeht.
    badge = t.weiter === true ? '<span class="badge win">Weiter</span>' : t.weiter === false ? '<span class="badge loss">Aus</span>'
      : `<span class="badge ${r}">${RESULT_LABELS[r]}</span>`;
  }
  return `<tr class="extraRow"><td class="n">${d}</td><td>${t.wettbewerb}<br><span class="muted">${t.titel}</span></td><td>${ort} ${heim ? s.away : s.home}</td><td class="n">${score}</td><td>${badge}</td></tr>`;
}

function renderFixtureList(gameState){
  const el = document.getElementById("fixtureList");
  if(!el) return;

  const pokal = getCupSchedule(gameState), europa = getUefaSchedule(gameState);

  const byDay = {};
  gameState.fixtures.forEach((f, idx) => {
    if(f.home !== gameState.clubName && f.away !== gameState.clubName) return;
    byDay[getFixtureMatchday(idx, gameState.teams.length)] = f;
  });

  let html = `<tr><th class="n">ST</th><th>Wettbewerb</th><th>Gegner</th><th class="n">Ergebnis</th><th></th></tr>`;

  for(let d = 1; d <= getSeasonMatchdays(gameState); d++){
    if(pokal[d]) html += scheduleExtraRow(d, pokal[d]);
    if(europa[d]) html += scheduleExtraRow(d, europa[d]);

    const f = byDay[d];
    if(!f) continue;
    const isHome = f.home === gameState.clubName;
    const opponent = isHome ? f.away : f.home;
    const isNow = !gameState.seasonEnded && d === gameState.matchday + 1;

    let score = "—", badge = "";
    if(f.played && f.homeGoals != null){
      const r = getResultForClub(gameState.clubName, f.home, f.away, f.homeGoals, f.awayGoals);
      score = isHome ? `${f.homeGoals}:${f.awayGoals}` : `${f.awayGoals}:${f.homeGoals}`;
      badge = `<span class="badge ${r}">${RESULT_LABELS[r]}</span>`;
    }

    html += `<tr${isNow ? ' class="highlight"' : ""}>
      <td class="n">${d}</td>
      <td>${isHome ? "🏠 Heim" : "✈️ Auswärts"}</td>
      <td>${opponent}</td>
      <td class="n">${score}</td>
      <td>${badge}</td></tr>`;
  }
  el.innerHTML = html;
}

// ---------- Praesident ----------

function renderBoardPanel(gameState){
  const el = document.getElementById("boardPanel"), board = gameState.board;
  if(!el || !board) return;
  const { position } = getOwnTeamRow(gameState), next = getNextBoardCheckpoint(gameState.matchday);
  const farbe = board.patience >= 50 ? "var(--win)" : board.patience >= BOARD_WARN_THRESHOLD ? "var(--draw)" : "var(--loss)";
  const luecke = Math.round(getClubAmbition(gameState)) - teamRating(gameState.squad, gameState.matchday + 1);
  const ziele = getSideGoalStatus(gameState), gespielt = gameState.matchday > 0;
  el.innerHTML = `
    <div class="statGrid" style="margin-bottom:14px;">
      ${statBox("Ziel", board.goalLabel, `Platz ${board.targetPosition}`, true)}
      ${statBox("Stand", gespielt ? `Platz ${position}` : "–", gespielt ? position <= board.targetPosition ? "passt" : "zu wenig" : "")}
    </div>
    <div style="display:flex; justify-content:space-between;"><span>Rückhalt</span><b class="num" style="color:${farbe};">${board.patience}</b></div>
    <div class="bar" style="margin:6px 0 4px;"><i style="width:${Math.max(0, Math.min(100, board.patience))}%; background:${farbe};"></i></div>
    <p class="muted" style="margin:0 0 14px;">${getBoardMood(board).label}${next ? `, nächstes Gespräch nach Spieltag ${next}` : ""}</p>
    ${ziele.length ? `<p class="eyebrow">Außerdem</p>${ziele.map(z =>
      `<p style="margin:3px 0;">${z.label} <span class="muted"${z.met ? ' style="color:var(--win);"' : ""}>${z.stand}</span></p>`).join("")}` : ""}
    ${luecke >= 3 ? `<p class="warnLine">Er will eine bessere Mannschaft: ${luecke} Punkte fehlen.</p>` : ""}
    <p class="muted" style="margin:14px 0 0;">${getOwnProfile(gameState).label}. ${getOwnProfile(gameState).text}</p>`;
}

// ---------- Ausbau ----------

function renderFacilities(gameState){
  const el = document.getElementById("facilitiesPanel");
  if(!el) return;
  const sperre = getBuildBlock(gameState), label = document.getElementById("buildLabel");
  if(label) label.textContent = sperre || "Eine Baustelle frei";
  el.innerHTML = Object.entries(FACILITIES).map(([key, f]) => {
    const stufe = getFacilityLevel(gameState, key), geht = canBuild(gameState, key);
    const balken = Array.from({ length: FACILITY_LEVELS }, (_, i) => `<i class="${i < stufe ? "on" : ""}"></i>`).join("");
    // Mit Knopf steht da, was die naechste Stufe bringt, sonst was schon wirkt.
    const wirkung = geht && !sperre ? f.text(stufe + 1) : stufe ? f.text(stufe) : "Noch nichts gebaut.";
    return `<div class="buildRow"><div><b>${f.label}</b><span class="pips">${balken}</span>
        <p class="muted">${wirkung}</p></div>
      ${!geht ? '<span class="muted">fertig</span>' : sperre ? "" : `<button class="ghost" onclick="handleBuild('${key}')">Bauen</button>`}</div>`;
  }).join("");
}

// ---------- Entlassung ----------

function showDismissalModal(result){
  const board = gameState.board;
  const el = document.getElementById("dismissalContent");
  if(!el) return;

  const amt = (gameState.seasonHistory || []).filter(h => h.club === gameState.clubName).length + 1;
  const zusagen = getAcceptedJobOffers(gameState);
  const angebote = zusagen.concat(generateJobOffers(gameState).filter(o => !zusagen.some(z => z.name === o.name)));

  const angebotsHtml = angebote.length > 0 ? `
    <p class="eyebrow" style="margin-top:18px;">Dein Berater hat schon telefoniert</p>
    ${angebote.map(a => `
      <div class="lineupOption" onclick="acceptJobOffer('${a.name.replace(/'/g, "\\'")}')">
        <span>
          <b>${a.name}</b>
          <span class="divisionBadge ${isTopDivision(a.division) ? "div1" : "div2"}">${getDivisionTag(a.division)}</span>
          <br><span class="breakdownLine muted">Ziel: ${a.goal.label} · ${fmtMoney(a.budget)} für Transfers</span>
        </span>
        <span class="lineupValue">${Math.round(a.strength)}</span>
      </div>`).join("")}` : "";

  el.innerHTML = `
    <h2 style="margin:0 0 8px;">${result.regional ? "Vertrag aufgelöst" : "Entlassen"}</h2>
    <p style="margin:0;">${result.regional
      ? `Der Verein geht in die ${result.reserveLabel || "Regionalliga"}. Ohne dich.`
      : `„Es tut mir leid. Platz ${result.position} ist nicht ${board.goalLabel}. Danke für ${amt === 1 ? "alles" : `die ${chatNumber(amt)} Jahre`}.“`}</p>
    ${angebotsHtml}
    <div style="margin-top:18px;">
      <button class="ghost" onclick="restartAfterDismissal()">Karriere beenden, neu anfangen</button>
    </div>`;

  document.getElementById("dismissalOverlay").classList.add("show");
}

function closeDismissalModal(){
  const el = document.getElementById("dismissalOverlay");
  if(el) el.classList.remove("show");
}

function restartAfterDismissal(){
  document.getElementById("dismissalOverlay").classList.remove("show");
  clearSavedGame();
  location.reload();
}
