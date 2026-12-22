// ============================================
// JOBS.JS - Stellenmarkt fuer Trainer
// ============================================
// Zu Saisonbeginn sind wenige Trainerposten frei, im Lauf der Saison kommen
// weitere dazu. Ob ein Verein zusagt, haengt am Trainer-Ruf und am Erfolg beim
// aktuellen Verein. Wer genug Ruf hat, kann auch bei besetzten Posten
// anfragen. Gewechselt wird zum Saisonende.

// Noetiger Ruf fuer einen Verein dieser Staerke.
function getJobRequirement(strength){
  return Math.max(0, Math.min(95, Math.round((strength - JOB_REP_BASE_STRENGTH) * JOB_REP_PER_POINT)));
}

// Freie Stellen zu Saisonbeginn: hoechstens eine je Liga.
function ensureJobMarket(gameState){
  const jm = gameState.jobMarket;
  if(jm && jm.season === gameState.season) return jm;
  ensureLeaguePools(gameState);
  const frei = gameState.leaguePools.filter(pool => pool.length && Math.random() < JOB_VACANCY_PER_DIVISION)
    .map(pool => randChoice(pool.filter(c => c.name !== gameState.clubName)).name);
  gameState.jobMarket = { season: gameState.season, vacancies: frei, applications: {} };
  return gameState.jobMarket;
}

// Posten wird waehrend der Saison frei (Entlassung, auslaufender Vertrag).
function openVacancy(gameState, clubName){
  const jm = ensureJobMarket(gameState);
  if(clubName === gameState.clubName || jm.vacancies.includes(clubName)) return false;
  jm.vacancies.push(clubName);
  return true;
}

// Im Fruehjahr suchen Vereine einen Trainer fuer den Sommer.
function openLateVacancies(gameState){
  getAllLeagueClubs(gameState).filter(() => Math.random() < JOB_LATE_VACANCY_SHARE).forEach(c => {
    if(openVacancy(gameState, c.name) && c.strength >= 82){
      addNews(gameState, `${c.name} sucht zum Sommer einen neuen Trainer.`, "💼");
    }
  });
}

function countApplications(gameState){
  return Object.keys(ensureJobMarket(gameState).applications).length;
}

// Zusagechance bei freien Stellen: entweder reicht der Ruf, oder man ist beim
// jetzigen, mindestens gleich grossen Verein erfolgreich (ab der ersten vollen
// Saison). Besetzte Posten raeumt ein Verein nur fuer einen Namen.
function getJobChance(gameState, club, besetzt){
  const ruf = getReputation(gameState);
  const vonRuf = ruf - getJobRequirement(club.strength);
  if(besetzt){
    if(vonRuf < JOB_APPROACH_MARGIN) return 0;
    return Math.min(JOB_APPROACH_MAX_CHANCE, 0.15 + (vonRuf - JOB_APPROACH_MARGIN) / 60);
  }
  const eigene = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  const geduld = gameState.board && !gameState.board.dismissed ? gameState.board.patience : 0;
  const saisons = (gameState.seasonHistory || []).filter(h => h.club === gameState.clubName).length;
  const vonVerein = saisons >= 1 && geduld >= JOB_STATURE_MIN_PATIENCE ? (eigene + JOB_STATURE_MARGIN - club.strength) * 4 : -Infinity;
  const vorsprung = Math.max(vonRuf, vonVerein);
  if(vorsprung < -JOB_HOPELESS_GAP) return 0;
  const passt = philosophyFitsClub(gameState, club.name) ? PHILOSOPHY_FIT_JOB_BONUS : 0;
  return Math.max(0.05, Math.min(0.85, 0.4 + vorsprung / 50 + passt));
}

function getJobList(gameState){
  const jm = ensureJobMarket(gameState);
  const frei = new Set(jm.vacancies);
  return gameState.leaguePools.flatMap((pool, idx) => pool.map(c => ({
    name: c.name, strength: c.strength, division: idx + 1, country: getDivisionCountry(idx + 1)
  }))).filter(c => c.name !== gameState.clubName).map(c => Object.assign(c, {
    open: frei.has(c.name),
    requirement: getJobRequirement(c.strength),
    chance: getJobChance(gameState, c, !frei.has(c.name)),
    status: jm.applications[c.name] || null
  }));
}

function applyForJob(gameState, clubName){
  const jm = ensureJobMarket(gameState);
  const club = getJobList(gameState).find(c => c.name === clubName);
  if(!club) return { success: false, message: "Verein nicht gefunden." };
  if(club.status) return { success: false, message: `Bewerbung bei ${clubName} läuft bereits.` };
  if(!club.open && club.chance <= 0) return { success: false, message: `${clubName} sucht keinen Trainer.` };
  if(countApplications(gameState) >= JOB_MAX_APPLICATIONS){
    return { success: false, message: `Höchstens ${JOB_MAX_APPLICATIONS} Bewerbungen je Saison.` };
  }
  if(club.chance <= 0) return { success: false, message: `${clubName} lehnt ab: Trainer-Ruf zu gering.` };

  const zusage = Math.random() < club.chance;
  jm.applications[clubName] = zusage ? "zusage" : "absage";

  // Bewerbungen sprechen sich herum.
  let durchgesickert = false;
  if(gameState.board && !gameState.board.dismissed && Math.random() < JOB_LEAK_CHANCE){
    gameState.board.patience = Math.max(1, gameState.board.patience - JOB_LEAK_PATIENCE);
    durchgesickert = true;
  }

  const text = zusage
    ? `🤝 ${clubName} sagt zu. Wechsel zum Saisonende möglich.`
    : `✉️ ${clubName} sagt ab.`;
  addLogEntry(gameState, text + (durchgesickert ? " Die Bewerbung wurde bekannt, der Vorstand ist verstimmt." : ""),
    zusage ? "win" : null, zusage);
  return { success: true, accepted: zusage, leaked: durchgesickert, message: text };
}

// Zusagen als Angebote fuer das Saisonende.
function getAcceptedJobOffers(gameState){
  const jm = gameState.jobMarket;
  if(!jm || jm.season !== gameState.season) return [];
  return getJobList(gameState).filter(c => c.status === "zusage").map(c => describeJobOffer(gameState, c));
}

// Angebot mit dem Ziel, das der Vorstand dort wirklich setzt.
function describeJobOffer(gameState, c){
  const verein = getAllLeagueClubs(gameState).find(x => x.name === c.name) || c;
  return {
    name: c.name, strength: c.strength, division: c.division,
    goal: getSeasonGoal(getInitialAmbition(verein), c.division), budget: getClubStartBudget(gameState, c.name, c.strength)
  };
}

// ---------- Oberflaeche ----------

let jobFilter = { country: "alle", profile: "alle", onlyOpen: true };

function setJobFilter(feld, wert){
  jobFilter[feld] = wert;
  renderJobMarket(gameState);
}

function handleApplyForJob(clubName){
  const r = applyForJob(gameState, clubName);
  showToast(r.message, r.success ? (r.accepted ? "success" : "info") : "error");
  renderJobMarket(gameState);
  renderBoardPanel(gameState);
}

function renderJobMarket(gameState){
  const el = document.getElementById("jobMarket");
  if(!el || !gameState || !gameState.leaguePools) return;
  const ruf = getReputation(gameState);
  const liste = getJobList(gameState)
    .filter(c => jobFilter.country === "alle" || c.country === jobFilter.country)
    .filter(c => jobFilter.profile === "alle" || getClubProfileKey(gameState, c.name) === jobFilter.profile)
    .filter(c => !jobFilter.onlyOpen || c.open || c.status)
    .sort((a, b) => b.strength - a.strength);
  const zusagen = getJobList(gameState).filter(c => c.status === "zusage");

  const bewerbungen = countApplications(gameState), aufgebraucht = bewerbungen >= JOB_MAX_APPLICATIONS;
  // Nur Vereine nennen, die ein Schritt nach vorn oder auf Augenhoehe waeren.
  const eigene = gameState.clubStature != null ? gameState.clubStature : getOwnClubStrength(gameState);
  const anfragbar = getJobList(gameState).filter(c => !c.open && !c.status && c.chance > 0 && c.strength >= eigene - 3).length;
  const chanceText = c => c.chance <= 0 ? "chancenlos" : c.chance >= 0.7 ? "gut" : c.chance >= 0.4 ? "offen" : "gering";
  const aktion = c => {
    if(c.status === "zusage"){
      return gameState.seasonEnded
        ? `<button onclick="acceptJobOffer('${c.name.replace(/'/g, "\\'")}')">Wechseln</button>`
        : `<span class="badge win">Zusage</span>`;
    }
    if(c.status === "absage") return `<span class="badge loss">Absage</span>`;
    if(c.chance <= 0) return `<span class="muted">${c.open ? "Ruf zu gering" : "besetzt"}</span>`;
    if(aufgebraucht) return `<span class="muted">–</span>`;
    return `<button class="ghost" onclick="handleApplyForJob('${c.name.replace(/'/g, "\\'")}')">${c.open ? "Bewerben" : "Anfragen"}</button>`;
  };

  el.innerHTML = `
    <p style="margin:0 0 10px;">Trainer-Ruf <b>${Math.round(ruf)}</b> (${getReputationLabel(ruf)})
      ${zusagen.length ? ` · <span style="color:var(--win);">${zusagen.length} ${zusagen.length === 1 ? "Zusage" : "Zusagen"}</span>` : ""}
      ${zusagen.length && !gameState.seasonEnded ? `<span class="muted"> · Wechsel zum Saisonende</span>` : ""}
      · Bewerbungen <b>${bewerbungen}/${JOB_MAX_APPLICATIONS}</b></p>
    ${anfragbar && jobFilter.onlyOpen && !aufgebraucht ? `<p class="muted" style="margin:0 0 10px;">Dein Ruf erlaubt Anfragen bei ${anfragbar} besetzten ${anfragbar === 1 ? "Verein" : "Vereinen"} deiner Größe und darüber. <a class="textLink" onclick="setJobFilter('onlyOpen', false)">Anzeigen</a></p>` : ""}
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
      <select onchange="setJobFilter('country', this.value)">
        <option value="alle"${jobFilter.country === "alle" ? " selected" : ""}>Alle Länder</option>
        ${COUNTRIES.map(c => `<option value="${c.key}"${jobFilter.country === c.key ? " selected" : ""}>${c.name}</option>`).join("")}
      </select>
      <select onchange="setJobFilter('profile', this.value)">
        <option value="alle"${jobFilter.profile === "alle" ? " selected" : ""}>Alle Profile</option>
        ${CLUB_PROFILE_ORDER.map(k => `<option value="${k}"${jobFilter.profile === k ? " selected" : ""}>${CLUB_PROFILES[k].icon} ${CLUB_PROFILES[k].label}</option>`).join("")}
      </select>
      <label class="muted" style="display:flex; gap:6px; align-items:center;">
        <input type="checkbox"${jobFilter.onlyOpen ? " checked" : ""} onchange="setJobFilter('onlyOpen', this.checked)"> Nur freie Stellen
      </label>
    </div>
    ${liste.length === 0 ? `<p class="muted">Keine freien Stellen.</p>` : `
    <div class="tableWrap"><table id="jobTable">
      <tr><th>Verein</th><th class="n">Stärke</th><th class="n">Ruf</th><th class="hideMobile">Chance</th><th></th></tr>
      ${liste.map(c => `<tr>
        <td><b>${c.name}</b><br><span class="muted" style="font-size:var(--fs-xs);">${getDivisionTag(c.division)} · ${getProfileBadge(gameState, c.name, true)}</span></td>
        <td class="n">${Math.round(c.strength)}</td>
        <td class="n" style="color:${ruf >= c.requirement ? "var(--win)" : "var(--ink-dim)"};">${c.requirement}</td>
        <td class="muted hideMobile">${!c.status && (c.open || c.chance > 0) ? chanceText(c) : ""}</td>
        <td>${aktion(c)}</td></tr>`).join("")}
    </table></div>`}`;
}
