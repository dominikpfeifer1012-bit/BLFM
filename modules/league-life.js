// ============================================
// LEAGUE-LIFE.JS - Trainer, Auszeichnungen, Kapitaen, Schwierigkeit
// ============================================
// Die Liga stand bisher still, sobald man auf den eigenen Verein schaute.
// Jetzt haben alle Vereine Trainer, Krisenclubs wechseln sie, andere
// Vereine handeln untereinander, und am Saisonende gibt es Auszeichnungen.

// ---------- Schwierigkeitsgrade ----------

function getDifficulty(gameState){
  return DIFFICULTIES[(gameState && gameState.difficulty) || "normal"] || DIFFICULTIES.normal;
}

// ---------- Trainer der anderen Vereine ----------

function generateCoachName(heimat){
  const code = heimat || "DE";
  const nat = Math.random() < 0.6 ? (NATIONALITY_BY_CODE[code] || pickNationality()) : pickNationality();
  return { name: generatePlayerName(nat), nat: nat.code };
}

// Fehlende Trainer anlegen (neue Karriere, alte Spielstaende, Aufsteiger).
// Importierte Trainer aus einer Kaderdatei haben Vorrang.
function ensureCoaches(gameState){
  gameState.coaches = gameState.coaches || {};
  ensureLeaguePools(gameState);
  gameState.leaguePools.forEach((pool, idx) => pool.forEach(c => {
    if(c.name === gameState.clubName || gameState.coaches[c.name]) return;
    const echt = getCustomCoach(c.name);
    gameState.coaches[c.name] = echt ? { name: echt, nat: null, since: gameState.season }
      : Object.assign(generateCoachName(getCountryConfig(getDivisionCountry(idx + 1)).nat), { since: gameState.season });
  }));
  return gameState.coaches;
}

function getCoachName(gameState, clubName){
  const c = ensureCoaches(gameState)[clubName];
  return c ? c.name : null;
}

// Krisenclubs trennen sich von ihrem Trainer, an den Bewertungsterminen: die
// Letzten und wer weit unter seiner Staerke steht.
function checkCoachChanges(gameState){
  if(!getBoardCheckpoints(gameState).includes(gameState.matchday)) return;
  ensureCoaches(gameState);
  const tabellen = [gameState.teams, ...Object.values(gameState.shadowLeagues || {}).map(s => s.teams || [])];
  tabellen.forEach(teams => {
    const sortiert = getSortedStandings(teams || []), erwartet = [...sortiert].sort((a, b) => b.strength - a.strength);
    sortiert.filter((t, i) => i >= sortiert.length - 3 || i - erwartet.indexOf(t) >= COACH_FLOP_GAP).forEach(t => {
      if(t.name === gameState.clubName || Math.random() > COACH_FIRE_CHANCE) return;
      const alt = gameState.coaches[t.name];
      const nr = getClubDivision(gameState, t.name);
      const land = nr ? getDivisionCountry(nr) : "de";
      const ehemalig = pickFormerPlayerAsCoach(gameState, t.name);
      const neu = ehemalig || Object.assign(generateCoachName(getCountryConfig(land).nat), { since: gameState.season });
      gameState.coaches[t.name] = neu;
      cureSpell(gameState, t.name);
      const offen = Math.random() < JOB_INTERIM_CHANCE && openVacancy(gameState, t.name);
      if(ehemalig){
        tick(gameState, `${t.name} hat einen neuen Trainer: ${neu.name}, früher Spieler unter ${gameState.manager || "dir"} bei ${ehemalig.formerClub}.`, 60);
        return;
      }
      // Nachrichten nur aus dem eigenen Land, sonst wird die Liste zur Flut.
      if(land === getOwnCountry(gameState)) tick(gameState, `${t.name} feuert ${alt ? alt.name : "den Trainer"}. ${offen ? `${neu.name} macht es bis zum Sommer.` : `Es übernimmt ${neu.name}.`}`,
        nr === gameState.division ? 38 : 20);
    });
  });
  if(gameState.matchday === getBoardCheckpoints(gameState)[1]) openLateVacancies(gameState);
}

// Andere Vereine handeln untereinander, wenn ein Transferfenster aufgeht.
function simulateAiTransfers(gameState){
  if(!gameState.pool || !getTransferWindows(gameState).some(([start]) => start === gameState.matchday + 1)) return;
  resolveSellOnRights(gameState);
  const vereine = buildPoolClubList(gameState);
  const staerke = Object.fromEntries(vereine.map(c => [c.name, c]));
  const kandidaten = shuffleArray(gameState.pool.players.filter(p =>
    p.clubName && staerke[p.clubName] && p.strength >= 66 && staerke[p.clubName].strength < p.strength - 2));
  let n = 0;
  for(const p of kandidaten){
    if(n >= AI_TRANSFERS_PER_WINDOW) break;
    const ziele = vereine.filter(c => c.name !== p.clubName && c.strength >= p.strength - 4 && c.strength <= p.strength + 8);
    if(ziele.length === 0) continue;
    moveBetweenClubs(gameState, p, randChoice(ziele));
    n++;
  }
}

// ---------- Auszeichnungen ----------

function markSeasonStart(gameState){
  (gameState.squad || []).forEach(p => { p.seasonStartStrength = p.strength; });
}

function computeSeasonAwards(gameState){
  const kader = gameState.squad || [];
  const awards = {};
  const wert = p => p.strength + (p.goalsSeason || 0) * 1.0 + Math.max(0, p.strength - (p.seasonStartStrength != null ? p.seasonStartStrength : p.strength)) * 1.5;
  // Mit genug Einsaetzen entscheidet der Notenschnitt, sonst die Leistungsdaten.
  const benotet = kader.filter(p => (p.gradeCount || 0) >= 10)
    .sort((a, b) => getAverageGrade(a) - getAverageGrade(b) || (b.motmCount || 0) - (a.motmCount || 0));
  const bester = benotet[0] || [...kader].sort((a, b) => wert(b) - wert(a))[0];
  if(bester) awards.playerOfSeason = { name: bester.name, pos: bester.pos,
    info: bester.gradeCount >= 10
      ? `Note ${fmtGrade(getAverageGrade(bester))} · ${fmtTore(bester.goalsSeason || 0)}${bester.motmCount ? ` · ${bester.motmCount}× bester Spieler` : ""}`
      : `${Math.round(bester.strength)} · ${fmtTore(bester.goalsSeason || 0)}` };

  const zuwachs = p => p.seasonStartStrength != null ? p.strength - p.seasonStartStrength : 0;
  const talent = kader.filter(p => p.age <= 21 && zuwachs(p) >= 2).sort((a, b) => zuwachs(b) - zuwachs(a))[0];
  if(talent) awards.discovery = { name: talent.name, pos: talent.pos, info: `${talent.age} J. · +${Math.round(zuwachs(talent))} in dieser Saison` };

  const torjaeger = getLeagueTopScorers(gameState, 1)[0];
  if(torjaeger) awards.topScorer = { name: torjaeger.name, club: torjaeger.club, info: fmtTore(torjaeger.goals) };

  // Elf der Saison der eigenen Liga (4-4-2)
  const liga = new Set((gameState.teams || []).map(t => t.name));
  const kandidaten = [
    ...kader.map(p => ({ p, club: gameState.clubName })),
    ...((gameState.pool && gameState.pool.players) || []).filter(p => liga.has(p.clubName)).map(p => ({ p, club: p.clubName }))
  ];
  const benutzt = new Set();
  awards.team = TEAM_OF_SEASON_SLOTS.map(slot => {
    const wahl = kandidaten.filter(k => slot.pos.includes(k.p.pos) && !benutzt.has(k.p.id))
      .sort((a, b) => (b.p.strength + (b.p.goalsSeason || 0) * 0.5) - (a.p.strength + (a.p.goalsSeason || 0) * 0.5))[0];
    if(!wahl) return null;
    benutzt.add(wahl.p.id);
    return { slot: slot.label, name: wahl.p.name, club: wahl.club, own: wahl.club === gameState.clubName, strength: Math.round(wahl.p.strength) };
  }).filter(Boolean);
  return awards;
}

function renderAwards(awards){
  if(!awards) return "";
  const zeile = (icon, titel, a, extra) => a ? `<div class="stat"><div class="k">${icon} ${titel}</div><div class="v" style="font-size:15px; font-family:var(--body);">${a.name}</div><div class="sub">${extra || a.info}</div></div>` : "";
  const elf = (awards.team || []).map(t => `<span class="teamTag${t.own ? " own" : ""}" title="${t.club}">${t.slot} ${t.name}</span>`).join("");
  return `<p class="eyebrow">Auszeichnungen</p>
    <div class="statGrid" style="margin-bottom:10px;">
      ${zeile("⭐", "Spieler der Saison", awards.playerOfSeason)}
      ${zeile("🌱", "Entdeckung", awards.discovery)}
      ${zeile("⚽", "Torschützenkönig", awards.topScorer, awards.topScorer ? `${awards.topScorer.club} · ${awards.topScorer.info}` : "")}
    </div>
    ${elf ? `<p class="eyebrow">Elf der Saison</p><div class="teamOfSeason">${elf}</div>` : ""}`;
}

// ---------- Kapitaen ----------

function getCaptain(gameState){
  const kader = gameState.squad || [];
  let kapitaen = kader.find(p => p.id === gameState.captainId);
  if(!kapitaen && kader.length){
    // Ohne Wahl: erfahrener Leistungstraeger
    kapitaen = [...kader].sort((a, b) => (b.strength + Math.min(b.age, 32) * 0.6) - (a.strength + Math.min(a.age, 32) * 0.6))[0];
    gameState.captainId = kapitaen.id;
  }
  return kapitaen || null;
}

function setCaptain(gameState, playerId){
  const neu = (gameState.squad || []).find(p => p.id === playerId);
  if(!neu) return { success: false, message: "Spieler nicht gefunden." };
  const alt = (gameState.squad || []).find(p => p.id === gameState.captainId);
  if(alt && alt.id === neu.id) return { success: false, message: `${neu.name} trägt die Binde schon.` };
  if(alt) setMorale(alt, getMorale(alt) - CAPTAIN_DEPOSED_MORALE);
  setMorale(neu, getMorale(neu) + CAPTAIN_APPOINTED_MORALE);
  gameState.captainId = neu.id;
  return { success: true, message: `${lastName(neu.name)} trägt jetzt die Binde.${alt ? ` ${lastName(alt.name)} hat sie wortlos abgegeben.` : ""}` };
}

// Ein zufriedener Kapitaen in der Startelf hebt die Stimmung, ein
// unzufriedener zieht sie nach unten.
function applyCaptainInfluence(gameState, xiIds){
  const k = getCaptain(gameState);
  if(!k || !xiIds.has(k.id)) return;
  const wirkung = (getMorale(k) - MORALE_NEUTRAL) / 30 * CAPTAIN_MORALE_PULL;
  (gameState.squad || []).forEach(p => { if(p.id !== k.id) setMorale(p, getMorale(p) + wirkung); });
}

function handleSetCaptain(playerId){
  const r = setCaptain(gameState, playerId);
  showToast(r.message, r.success ? "success" : "info");
  if(r.success){ showPlayerDetail(playerId); refreshSquadViews(); }
}
