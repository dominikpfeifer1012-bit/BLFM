// ============================================
// UI-MARKET.JS - Transfermarkt: Suche im Weltbestand, Kauf und Verkauf
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

let poolFilters = { pos:"ALL", nat:"ALL", minAge:16, maxAge:38, minStrength:0,
  maxFeeMio:200, search:"", freeOnly:false, expiringOnly:false, willingOnly:true };

let poolSort = { key:"strength", dir:"desc" };

const POOL_PAGE_SIZE = 25;

let poolPage = 0;

function readPoolFilters(){
  const v = id => { const el = document.getElementById(id); return el ? el.value : null; };
  const c = id => { const el = document.getElementById(id); return el ? el.checked : false; };
  poolFilters = {
    pos: v("poolPos") || "ALL",
    nat: v("poolNat") || "ALL",
    minAge: parseInt(v("poolMinAge")) || 16,
    maxAge: parseInt(v("poolMaxAge")) || 38,
    minStrength: parseInt(v("poolMinStrength")) || 0,
    maxFeeMio: parseFloat(v("poolMaxFee")) || 200,
    search: v("poolSearch") || "",
    freeOnly: c("poolFreeOnly"),
    expiringOnly: c("poolExpiringOnly"),
    willingOnly: c("poolWillingOnly")
  };
  poolPage = 0;
  renderMarket(gameState);
}

function poolSortBy(key){
  if(poolSort.key === key) poolSort.dir = poolSort.dir === "asc" ? "desc" : "asc";
  else { poolSort.key = key; poolSort.dir = (key === "name" || key === "pos" || key === "age") ? "asc" : "desc"; }
  renderMarket(gameState);
}

function poolSortArrow(key){
  if(poolSort.key !== key) return "";
  return poolSort.dir === "asc" ? " ▲" : " ▼";
}

function poolTurnPage(delta){
  poolPage += delta;
  renderMarket(gameState);
}

function renderMarket(gameState){
  const container = document.getElementById("marketList");
  if(!container) return;
  if(!gameState.pool){ container.innerHTML = `<p class="muted">Kein Spielerbestand geladen.</p>`; return; }

  // Die Filterleiste wird nur einmal aufgebaut. Wuerde sie bei jeder Eingabe
  // neu gezeichnet, verloere das Suchfeld nach jedem Buchstaben den Cursor.
  if(!document.getElementById("marketResults")){
    container.innerHTML = buildMarketFilters() + `<div id="marketResults"></div>`;
  }
  renderMarketResults(gameState);
}

function buildMarketFilters(){
  const natOptionen = ['<option value="ALL">Alle Länder</option>'].concat(
    NATIONALITIES.map(n => `<option value="${n.code}"${poolFilters.nat === n.code ? " selected" : ""}>${n.flag} ${n.name}</option>`)
  ).join("");
  const posOptionen = ['<option value="ALL">Alle Positionen</option>'].concat(
    POSITION_ORDER.map(pos => `<option value="${pos}"${poolFilters.pos === pos ? " selected" : ""}>${POSITION_ICONS[pos]} ${pos}</option>`)
  ).join("");
  return `
  <div class="filterBar" id="marketFilterBar">
    <select id="poolPos" onchange="readPoolFilters()" aria-label="Position">${posOptionen}</select>
    <input type="text" id="poolSearch" placeholder="Name oder Verein..." value="${poolFilters.search}" oninput="readPoolFilters()" style="min-width:150px;">
    <button class="ghost onlyMobile" onclick="document.getElementById('marketFilterBar').classList.toggle('open')">Mehr Filter</button>
    <span class="moreFilters">
      <select id="poolNat" onchange="readPoolFilters()" aria-label="Land">${natOptionen}</select>
      <label>Alter <input type="number" id="poolMinAge" value="${poolFilters.minAge}" style="width:58px;" onchange="readPoolFilters()">
        – <input type="number" id="poolMaxAge" value="${poolFilters.maxAge}" style="width:58px;" onchange="readPoolFilters()"></label>
      <label>ab Bewertung <input type="number" id="poolMinStrength" value="${poolFilters.minStrength}" style="width:58px;" onchange="readPoolFilters()"></label>
      <label>bis <input type="number" id="poolMaxFee" value="${poolFilters.maxFeeMio}" style="width:66px;" step="0.5" onchange="readPoolFilters()"> Mio. €</label>
      <label><input type="checkbox" id="poolFreeOnly"${poolFilters.freeOnly ? " checked" : ""} onchange="readPoolFilters()"> nur ablösefrei</label>
      <label><input type="checkbox" id="poolExpiringOnly"${poolFilters.expiringOnly ? " checked" : ""} onchange="readPoolFilters()"> Vertrag läuft aus</label>
      <label><input type="checkbox" id="poolWillingOnly"${poolFilters.willingOnly ? " checked" : ""} onchange="readPoolFilters()"> nur Wechselwillige</label>
      <button class="ghost" onclick="resetPoolFilters()">Filter zurücksetzen</button>
    </span>
  </div>`;
}

function renderMarketResults(gameState){
  const el = document.getElementById("marketResults");
  const pool = gameState.pool;
  const tw = checkTransferWindow(gameState);
  const stats = getPoolStats(pool);
  const grenze = getTransferInterestLimit(gameState);
  const willig = p => p.strength <= grenze || isFollower(gameState, p);

  const treffer = filterPool(pool, {
    pos: poolFilters.pos, nat: poolFilters.nat,
    minAge: poolFilters.minAge, maxAge: poolFilters.maxAge,
    minStrength: poolFilters.minStrength,
    maxFee: Math.round(poolFilters.maxFeeMio * 1000000),
    search: poolFilters.search,
    freeOnly: poolFilters.freeOnly, expiringOnly: poolFilters.expiringOnly
  }).filter(p => !poolFilters.willingOnly || willig(p));
  const sortiert = sortPoolResults(treffer, poolSort.key, poolSort.dir);

  const seiten = Math.max(1, Math.ceil(sortiert.length / POOL_PAGE_SIZE));
  if(poolPage >= seiten) poolPage = seiten - 1;
  if(poolPage < 0) poolPage = 0;
  const seite = sortiert.slice(poolPage * POOL_PAGE_SIZE, (poolPage + 1) * POOL_PAGE_SIZE);

  let html = tw.open
    ? `<p class="muted" style="margin:0 0 8px;">Transferfenster bis Spieltag ${getCurrentWindowEnd(gameState.matchday + 1)} · ${stats.gelistet} Spieler verfügbar, ${stats.frei} ablösefrei · erreichbar bis Stärke ${grenze}</p>`
    : `<p style="margin:0 0 8px; color:#FCA311;">🔒 ${tw.message}</p>`;
  html += renderSalaryFrame(gameState);
  const gehaltFrei = getSalaryRoom(gameState);

  if(sortiert.length === 0){
    el.innerHTML = html + `<p class="muted" style="text-align:center; padding:18px 0;">Keine Treffer.</p>`;
    return;
  }

  html += `<p class="muted" style="margin:0 0 8px;">${sortiert.length} Treffer${seiten > 1 ? ` · Seite ${poolPage + 1} von ${seiten}` : ""}</p>
    <div class="tableWrap"><table class="marketTable">
      <tr>
        <th class="sortable" onclick="poolSortBy('pos')">Pos${poolSortArrow('pos')}</th>
        <th class="sortable" onclick="poolSortBy('name')">Name${poolSortArrow('name')}</th>
        <th class="hideMobile">Verein</th>
        <th class="n sortable" onclick="poolSortBy('strength')">Bew.${poolSortArrow('strength')}</th>
        <th class="n sortable" onclick="poolSortBy('potential')">Pot.${poolSortArrow('potential')}</th>
        <th class="n sortable" onclick="poolSortBy('age')">Alter${poolSortArrow('age')}</th>
        <th class="hideMobile">Stärken</th>
        <th class="n sortable" onclick="poolSortBy('fee')">Ablöse${poolSortArrow('fee')}</th>
        <th class="n hideMobile">Gehalt</th>
        <th></th>
      </tr>`;

  seite.forEach(p => {
    const fee = getTransferFee(p);
    const bezahlbar = fee <= gameState.budget;
    const auslaufend = p.clubName && isContractExpiring(p) ? ' <span class="tagIcon" title="Vertrag läuft aus">📝</span>' : "";
    const vereinsText = p.clubName ? p.clubName + auslaufend : `<span style="color:var(--win);">ablösefrei</span>`;
    const pot = getPotentialView(gameState, p);
    const gehalt = getOfferedSalary(p), passt = gehalt <= gehaltFrei;

    html += `<tr class="rowLink" onclick="showPoolPlayerDetail('${p.id}')">
        <td><b><span class="posIcon">${POSITION_ICONS[p.pos] || ""} </span>${p.pos}</b></td>
        <td>${getFlag(p)} ${p.name}${pot.source === "bericht" ? ' <span title="Scoutbericht liegt vor">📋</span>' : ""}${p.homegrownAt ? ` <span title="Eigengewächs von ${p.homegrownAt}">🌱</span>` : ""}<span class="hideMobile">${renderTraitIcons(p)}</span>${isFollower(gameState, p) ? ' <span class="badge win" title="Will dir folgen: wechselbereit, Ablöse reduziert">🤝 folgt dir</span>' : ""}<span class="onlyMobileBlock muted">${p.clubName ? `${p.clubName}${auslaufend ? " 📝" : ""}` : vereinsText}</span></td>
        <td class="hideMobile" style="font-size:var(--fs-s);">${vereinsText}</td>
        <td class="n">${Math.round(p.strength)}</td>
        <td class="n" style="color:${pot.mid > 8 ? "var(--win)" : "var(--ink-faint)"};${pot.exact ? "" : " font-size:var(--fs-s);"}" title="${pot.exact ? "beobachtet" : pot.source === "bericht" ? "Scoutbericht" : "Schätzung"}">${pot.text}</td>
        <td class="n">${p.age}</td>
        <td class="hideMobile">${topAttributeTags(p)}</td>
        <td class="n"${bezahlbar ? "" : ' style="color:var(--loss);"'}>${fmtMoney(fee)}</td>
        <td class="n hideMobile"${passt ? "" : ' style="color:var(--loss);" title="Passt nicht in den Gehaltsrahmen"'}>${fmtMoney(gehalt)}</td>
        <td>${willig(p)
          ? `<button${passt ? "" : ' class="ghost" title="Passt nicht in den Gehaltsrahmen"'} onclick="event.stopPropagation(); handleSignPlayer('${p.id}')"${tw.open && bezahlbar ? "" : " disabled"}>${passt ? "Holen" : "Gehalt"}</button>`
          : `<span class="muted" title="Erreichbar bis Stärke ${grenze}">Kein Interesse</span>`}</td>
      </tr>`;
  });
  html += `</table></div>`;

  if(seiten > 1){
    html += `<div style="display:flex; gap:8px; justify-content:center; margin-top:12px;">
        <button class="ghost" onclick="poolTurnPage(-1)"${poolPage === 0 ? " disabled" : ""}>Zurück</button>
        <button class="ghost" onclick="poolTurnPage(1)"${poolPage >= seiten - 1 ? " disabled" : ""}>Weiter</button>
      </div>`;
  }
  el.innerHTML = html;
}

function resetPoolFilters(){
  poolFilters = { pos:"ALL", nat:"ALL", minAge:16, maxAge:38, minStrength:0,
    maxFeeMio:200, search:"", freeOnly:false, expiringOnly:false, willingOnly:true };
  poolPage = 0;
  // Leiste mit den Standardwerten neu aufbauen.
  document.getElementById("marketList").innerHTML = "";
  renderMarket(gameState);
}

// Profil eines Spielers aus dem Bestand — gleiche Darstellung wie im Kader,
// aber mit Ablöse statt Verkaufsknopf.
function showPoolPlayerDetail(playerId){
  const player = getPoolPlayer(gameState.pool, playerId);
  if(!player) return;
  const nat = getNationality(player);
  const fee = getTransferFee(player);
  const tw = checkTransferWindow(gameState);
  const bezahlbar = fee <= gameState.budget;
  const interesse = isWillingToJoin(gameState, player);
  const imRahmen = getOfferedSalary(player) <= getSalaryRoom(gameState);

  const stat = (k, v, sub) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;

  document.getElementById("playerModalContent").innerHTML = `
    <div class="profHead">
      <span class="profFlag">${getFlag(player) || "⚽"}</span>
      <div class="profName">
        <h3>${player.name}</h3>
        <p class="muted" style="margin:0;">${POSITION_ICONS[player.pos] || ""} ${player.pos} · ${player.age} Jahre${nat ? ` · ${nat.name}` : ""}</p>
        <p class="muted" style="margin:2px 0 0;">${player.clubName || "vereinslos"}</p>
      </div>
      <div class="profRating"><div class="v">${Math.round(player.strength)}</div><div class="k">Bewertung</div></div>
    </div>

    <p class="eyebrow">Attribute</p>
    <div style="margin:6px 0 16px;">
      ${ATTRIBUTES.map(a => {
        const wert = player.attributes ? player.attributes[a] : 0;
        const pot = getPotentialView(gameState, player);
        const cap = pot.exact && player.maxAttributes ? player.maxAttributes[a] : wert;
        const wichtig = ((POSITION_WEIGHTS[player.pos] || {})[a] || 0) >= 0.30;
        return `<div style="display:flex; align-items:center; gap:9px; margin-bottom:6px;">
          <span style="width:15px;">${ATTRIBUTE_ICONS[a]}</span>
          <span style="flex:0 0 74px; font-size:var(--fs-s); color:${wichtig ? "var(--gold)" : "var(--ink-dim)"};">${ATTRIBUTE_LABELS[a]}</span>
          <span class="bar" style="flex:1;"><i class="ghost" style="width:${cap}%;"></i><i style="width:${wert}%; position:relative;"></i></span>
          <span class="num" style="width:52px; text-align:right; font-size:var(--fs-s);">${Math.round(wert)}${pot.exact ? `<span style="color:var(--ink-faint);">/${Math.round(cap)}</span>` : ""}</span>
        </div>`;
      }).join("")}
    </div>

    <div class="statGrid">
      ${stat("Ablöse", fmtMoney(fee), player.clubName ? "inkl. Aufschlag" : "Handgeld")}
      ${stat("Gehalt", fmtMoney(getOfferedSalary(player)), "pro Saison")}
      ${(() => { const pv = getPotentialView(gameState, player);
        return stat("Potenzial", pv.text, pv.exact ? `bis ${Math.round(player.maxStrength)}` : "Schätzung"); })()}
      ${stat("Vertrag", `${getContractYears(player)} J.`, isContractExpiring(player) ? "läuft aus" : "")}
    </div>

    ${renderPoolPlayerScoutInfo(gameState, player)}
    ${getPotentialView(gameState, player).exact ? "" : `<div style="margin-top:10px;">
      <button class="ghost" onclick="handleScoutPlayer('${player.id}')"${getScoutingCost(gameState, player) > gameState.budget ? " disabled" : ""}>🔍 Beobachten lassen · ${fmtMoney(getScoutingCost(gameState, player))}</button>
</div>`}

    <div style="margin-top:14px;">
      <button onclick="handleSignPlayer('${player.id}')"${tw.open && bezahlbar && interesse && imRahmen ? "" : " disabled"}>
        Verpflichten · ${fmtMoney(fee)}
      </button>
      ${!tw.open ? '<p class="muted" style="margin:8px 0 0;">Transferfenster geschlossen.</p>' : ""}
      ${tw.open && !interesse ? `<p class="muted" style="margin:8px 0 0; color:var(--loss);">Kein Wechselinteresse.</p>` : ""}
      ${tw.open && interesse && !bezahlbar ? `<p class="muted" style="margin:8px 0 0; color:var(--loss);">Budget reicht nicht (${fmtMoney(gameState.budget)} verfügbar).</p>` : ""}
      ${tw.open && interesse && !imRahmen ? `<p class="muted" style="margin:8px 0 0; color:var(--loss);">Passt nicht in den Gehaltsrahmen (${fmtMoney(Math.max(0, getSalaryRoom(gameState)))} frei).</p>` : ""}
    </div>
  `;
  document.getElementById("playerModalOverlay").classList.add("show");
}

function handleScoutPlayer(playerId){
  const r = scoutPlayer(gameState, playerId);
  showToast(r.message, r.success ? "success" : "error");
  if(r.success){ addLogEntry(gameState, r.message); showPoolPlayerDetail(playerId); renderMarket(gameState); renderHeader(gameState); }
}

// Scoutbericht und Herkunft im Profil eines Marktspielers.
function renderPoolPlayerScoutInfo(gameState, player){
  const tags = [];
  if(player.homegrownAt) tags.push(`<span class="profTag">🌱 Eigengewächs von ${player.homegrownAt}</span>`);
  const pv = getPotentialView(gameState, player);
  // Ein Scouting-Fund (unterschaetzt) faellt nur auf, wenn man genau hinsieht.
  if(player.isScoutingFind && (pv.exact || pv.source === "bericht")) tags.push('<span class="profTag gold">🔍 Unterschätzt</span>');
  let bericht = "";
  if(pv.report){
    const r = pv.report;
    const a = ensureAcademy(gameState);
    const scout = a.scouts.find(s => s.id === r.scoutId);
    const empf = getRecommendation(gameState, (pv.lo + pv.hi) / 2, player.strength);
    bericht = `<div class="renewBox" style="font-size:var(--fs-m);">
      <p class="eyebrow" style="margin:0 0 4px;">Scoutbericht${scout ? ` · ${scout.name} ${starText(scout.quality)}` : ""}</p>
      <p style="margin:0;">Potenzial ${pv.lo}–${pv.hi} · ${starText(empf.stars)} ${empf.text}</p>
      <p class="muted" style="margin:2px 0 0; font-size:var(--fs-s);">${r.watched || 0} Spieltage beobachtet${scout && scout.region === r.region ? ", wird genauer" : ""}</p>
    </div>`;
  }
  return (tags.length ? `<div class="profTags">${tags.join("")}</div>` : "") + bericht;
}
