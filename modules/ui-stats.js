// ============================================
// UI-STATS.JS - Saisons, Torjaeger, Bestmarken, Erfolge, Kurven
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

function renderSeasonHistory(gameState){
  const container = document.getElementById("seasonHistoryTable");
  if(!container) return;

  if(!gameState.seasonHistory || gameState.seasonHistory.length === 0){
    container.innerHTML = `<tr><td class="muted">Noch keine abgeschlossene Saison.</td></tr>`;
    return;
  }

  const movementLabel = { promoted: "⬆️", relegated: "⬇️", stayed: "" };

  let html = `<tr><th>Saison</th><th>Verein</th><th>Liga</th><th class="n">Platz</th>
    <th class="n">Pkt</th><th>Pokal</th><th>Europa</th><th class="hideMobile">Torjäger</th></tr>`;

  [...gameState.seasonHistory].reverse().forEach(sn => {
    const liga = getDivisionTag(sn.division || 1);
    const meister = isTopDivision(sn.division || 1) && sn.finalPosition === 1;
    const torjaeger = sn.topScorer
      ? `${sn.topScorer.name} <span class="num">${sn.topScorer.goals}</span>`
      : "—";
    const pokal = sn.cupResult === "Sieger"
      ? '<span class="badge win">Sieger</span>' : (sn.cupResult || "—");
    const europa = sn.europeResult
      ? (sn.europeResult === "Sieger" ? '<span class="badge win">Sieger</span>' : sn.europeResult)
      : "—";

    html += `<tr>
      <td class="n">${sn.season}/${(sn.season + 1) % 100}</td>
      <td>${sn.club || gameState.clubName}</td>
      <td style="white-space:nowrap;">${liga}</td>
      <td class="n">${meister ? "🏆 " : ""}${sn.finalPosition}${movementLabel[sn.movement] || ""}</td>
      <td class="n">${sn.points != null ? sn.points : "—"}</td>
      <td style="font-size:var(--fs-s);">${pokal}</td>
      <td style="font-size:var(--fs-s);">${europa}</td>
      <td class="hideMobile" style="font-size:var(--fs-s);">${torjaeger}</td>
    </tr>`;
  });
  container.innerHTML = html;
}

function renderTopScorers(gameState){
  const container = document.getElementById("topScorersTable");
  if(!container) return;

  const liste = getLeagueTopScorers(gameState, 10);
  if(liste.length === 0){
    container.innerHTML = `<tr><td class="muted">Noch keine Tore diese Saison.</td></tr>`;
    return;
  }

  let html = `<tr><th class="n">#</th><th>Name</th><th>Verein</th><th class="n">Tore</th></tr>`;
  liste.forEach((e, i) => {
    const nat = NATIONALITY_BY_CODE[e.nat];
    html += `<tr${e.eigen ? ' class="highlight"' : ""}>
      <td class="n">${i + 1}</td>
      <td>${nat ? nat.flag + " " : ""}${POSITION_ICONS[e.pos] || ""} ${e.name}</td>
      <td style="font-size:var(--fs-s);">${e.club}</td>
      <td class="n"><b>${e.goals}</b></td></tr>`;
  });
  container.innerHTML = html;
}

function renderAchievements(gameState){
  const container = document.getElementById("achievementsList");
  if(!container) return;

  const unlocked = gameState.achievements || [];
  const countEl = document.getElementById("achievementCount");
  if(countEl) countEl.textContent = `${unlocked.length} von ${ACHIEVEMENTS.length}`;

  container.innerHTML = ACHIEVEMENTS.map(a => {
    const isUnlocked = unlocked.includes(a.key);
    return `<span class="achievement ${isUnlocked ? "unlocked" : "locked"}" title="${a.desc}">${a.label}</span>`;
  }).join(" ");
}

function renderRecords(gameState){
  const el = document.getElementById("recordsPanel");
  if(!el) return;
  const r = gameState.records;
  if(!r){ el.innerHTML = ""; return; }

  const zeile = (label, wert, zusatz) => wert == null ? "" : `
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:12px;
      padding:8px 0; border-bottom:1px solid var(--line);">
      <span class="eyebrow" style="flex:0 0 auto;">${label}</span>
      <span style="text-align:right; font-size:var(--fs-m);">${wert}${
        zusatz ? `<br><span class="muted" style="font-size:var(--fs-xs);">${zusatz}</span>` : ""}</span>
    </div>`;

  const saison = s => s ? `Saison ${s}/${(s + 1) % 100}` : "";

  const html =
    zeile("Höchster Sieg", r.biggestWin
      ? `<b class="num">${r.biggestWin.goalsFor}:${r.biggestWin.goalsAgainst}</b> gegen ${r.biggestWin.opponent}`
      : null, r.biggestWin ? saison(r.biggestWin.season) : "") +
    zeile("Höchste Niederlage", r.biggestDefeat
      ? `<b class="num">${r.biggestDefeat.goalsFor}:${r.biggestDefeat.goalsAgainst}</b> gegen ${r.biggestDefeat.opponent}`
      : null, r.biggestDefeat ? saison(r.biggestDefeat.season) : "") +
    zeile("Längste Siegesserie", r.longestWinStreak > 0
      ? `<b class="num">${r.longestWinStreak}</b> Spiele` : null) +
    zeile("Ungeschlagen am Stück", r.longestUnbeaten > 0
      ? `<b class="num">${r.longestUnbeaten}</b> Spiele` : null) +
    zeile("Beste Saison", r.bestSeason
      ? `Platz <b class="num">${r.bestSeason.finalPosition}</b> in der ${getDivisionLabel(r.bestSeason.division || 1)}`
      : null, r.bestSeason ? `${r.bestSeason.club} · ${saison(r.bestSeason.season)}` : "") +
    zeile("Meiste Tore in einer Saison", r.topScorerSeason
      ? `${r.topScorerSeason.name}, <b class="num">${r.topScorerSeason.goals}</b>`
      : null, r.topScorerSeason ? `${r.topScorerSeason.club} · ${saison(r.topScorerSeason.season)}` : "") +
    zeile("Meiste Tore für uns", r.mostGoalsCareer
      ? `${r.mostGoalsCareer.name}, <b class="num">${r.mostGoalsCareer.goals}</b>` : null) +
    zeile("Teuerster Transfer", r.mostExpensiveSigning
      ? `${r.mostExpensiveSigning.name}, <b>${fmtMoney(r.mostExpensiveSigning.fee)}</b>`
      : null, r.mostExpensiveSigning
        ? `${r.mostExpensiveSigning.pos} ${r.mostExpensiveSigning.strength} · ${saison(r.mostExpensiveSigning.season)}` : "") +
    zeile("Stärkstes Team", r.highestTeamRating
      ? `<b class="num">${r.highestTeamRating.value}</b>` : null,
      r.highestTeamRating ? saison(r.highestTeamRating.season) : "");

  el.innerHTML = html || `<p class="muted">Noch keine Bestmarken.</p>`;
}

// ---------- Kurven ueber die Jahre ----------
// Zeigt die Entwicklung des Vereins ueber alle Saisons hinweg. Die Daten
// liegen in der Vereinsgeschichte und werden hier nur ausgewertet.

function buildTrendChart(werte, beschriftungen, farbe, invertiert){
  const gueltig = werte.map((w, i) => ({ w, i })).filter(x => x.w != null);
  if(gueltig.length < 2){
    return `<p class="muted" style="text-align:center; padding:14px 0; font-size:var(--fs-s);">
      Ab zwei Saisons.</p>`;
  }

  const zahlen = gueltig.map(x => x.w);
  const min = Math.min(...zahlen), max = Math.max(...zahlen);
  const spanne = (max - min) || 1;
  const breite = 100, hoehe = 34;

  const punkte = gueltig.map((x, idx) => {
    const px = gueltig.length === 1 ? 0 : (idx / (gueltig.length - 1)) * breite;
    const anteil = (x.w - min) / spanne;
    const py = invertiert ? 2 + anteil * (hoehe - 4) : (hoehe - 2) - anteil * (hoehe - 4);
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  });

  const letzter = gueltig[gueltig.length - 1];
  const erster = gueltig[0];
  const richtung = invertiert ? erster.w - letzter.w : letzter.w - erster.w;
  const pfeil = Math.abs(richtung) < 0.01 ? "→"
    : richtung > 0 ? '<span style="color:var(--win);">▲</span>'
    : '<span style="color:var(--loss);">▼</span>';

  return `<svg width="100%" height="${hoehe}" viewBox="0 0 ${breite} ${hoehe}" preserveAspectRatio="none"
      style="display:block;">
      <polyline points="${punkte.join(" ")}" fill="none" stroke="${farbe}" stroke-width="1.6"
        vector-effect="non-scaling-stroke" />
    </svg>
    <div style="display:flex; justify-content:space-between; font-size:var(--fs-xs); color:var(--ink-faint); margin-top:2px;">
      <span>${beschriftungen[erster.i]}</span>
      <span>${pfeil} ${beschriftungen[letzter.i]}</span>
    </div>`;
}

function renderSeasonTrends(gameState){
  const el = document.getElementById("trendPanel");
  if(!el) return;

  const historie = [...(gameState.seasonHistory || [])];
  // Eine Entwicklung braucht zwei Punkte; vorher waeren es zehn leere Kacheln.
  if(historie.length < 2){
    el.innerHTML = '<p class="muted" style="margin:0;">Ab der zweiten Saison.</p>';
    return;
  }

  const saisons = historie.map(s => `${s.season}/${(s.season + 1) % 100}`);

  const karte = (titel, werte, farbe, format, invertiert) => {
    const gueltig = werte.filter(w => w != null);
    const letzter = gueltig.length ? gueltig[gueltig.length - 1] : null;
    return `<div class="stat" style="padding:12px 14px;">
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:0 8px; flex-wrap:wrap;">
        <span class="k">${titel}</span>
        <span class="num" style="font-size:15px; color:${farbe};">${letzter != null ? format(letzter) : "—"}</span>
      </div>
      ${buildTrendChart(werte, saisons, farbe, invertiert)}
    </div>`;
  };

  const zahl = v => Math.round(v);
  const geld = v => fmtMoney(v);

  // Platzierung wird invertiert dargestellt: Platz 1 gehoert nach oben.
  const bilanz = historie.map(s => (s.transferIn || 0) - (s.transferOut || 0));

  el.innerHTML = `<div class="statGrid" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr));">
    ${karte("Platzierung", historie.map(s => s.finalPosition), "var(--gold)", v => "Platz " + zahl(v), true)}
    ${karte("Punkte", historie.map(s => s.points), "var(--win)", zahl, false)}
    ${karte("Ansehen", historie.map(s => s.stature), "var(--info)", v => fmtNum(v), false)}
    ${karte("Team", historie.map(s => s.teamRating), "var(--gold)", zahl, false)}
    ${karte("Kaderwert", historie.map(s => s.squadValue), "var(--win)", geld, false)}
    ${karte("Gehälter", historie.map(s => s.salaryTotal), "var(--loss)", geld, true)}
    ${karte("Transferbilanz", bilanz, "var(--info)",
      v => (v > 0 ? "+" : "") + fmtMoney(v), false)}
    ${karte("Eigengewächse", historie.map(s => s.youthProducts), "var(--win)", zahl, false)}
    ${karte("Altersschnitt", historie.map(s => s.avgAge), "var(--ink-dim)", v => fmtNum(v), false)}
    ${karte("Stimmung", historie.map(s => s.morale), "var(--draw)", zahl, false)}
  </div>`;
}
