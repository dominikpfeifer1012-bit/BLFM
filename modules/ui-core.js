// ============================================
// UI-CORE.JS - Grundlagen: Tabs und Unterseiten, Meldungen, Saisonabschluss
// ============================================
// Teil der aufgeteilten Oberflaeche. Alle Funktionen bleiben global,
// damit die Ladereihenfolge unkritisch bleibt.

const RESULT_LABELS = { win: "Sieg", loss: "Niederlage", draw: "Remis" };

const TABS = [
  { id: "spieltag",  label: "Spieltag",  icon: "⚽" },
  { id: "kader",     label: "Kader",     icon: "👥" },
  { id: "transfers", label: "Transfers", icon: "🔁" },
  { id: "tabellen",  label: "Tabellen",  icon: "🏆" },
  { id: "karriere",  label: "Karriere",  icon: "💼" }
];

// Unterseiten: hinter welchem Tab, und was dort gezeichnet wird.
const PAGES = {
  spieltag:  { tab: "spieltag",  draw: () => [renderNextMatch, renderPhone] },
  profis:    { tab: "kader",     label: "Profis",       draw: () => [renderSquad, renderContractPanel, renderLoanPanel] },
  jugend:    { tab: "kader",     label: "Jugend",       draw: () => [renderAcademyTab] },
  transfers: { tab: "transfers", draw: () => [renderDealsPanel, renderMarket] },
  liga:      { tab: "tabellen",  label: "Liga",         draw: () => [renderTable, renderTopScorers] },
  pokale:    { tab: "tabellen",  label: "Pokale",       draw: () => [renderCupStatus, renderEuropeStatus, renderUefaRanking] },
  spielplan: { tab: "tabellen",  label: "Spielplan",    draw: () => [renderFixtureList] },
  ligen:     { tab: "tabellen",  label: "Andere Ligen", draw: () => [renderShadowTable] },
  verein:    { tab: "karriere",  label: "Verein",       draw: () => [renderBoardPanel, renderFacilities] },
  laufbahn:  { tab: "karriere",  label: "Laufbahn",     draw: () => [renderCareer, renderSeasonHistory, renderSeasonTrends] },
  titel:     { tab: "karriere",  label: "Titel",        draw: () => [renderAchievements, renderRecords, renderHonours] },
  jobs:      { tab: "karriere",  label: "Jobs",         draw: () => [renderJobMarket] }
};

let activeTab = "spieltag";
// Zuletzt offene Unterseite je Tab.
const openPages = { spieltag: "spieltag", kader: "profis", transfers: "transfers", tabellen: "liga", karriere: "verein" };

function renderTabBar(){
  const bar = document.getElementById("tabBar");
  if(!bar) return;
  // Zahl am Spieltag: offene Fragen auf dem Handy. Punkt an den Transfers:
  // Das Fenster ist offen.
  const spiel = gameState && gameState.fixtures;
  const fragen = spiel ? countOpenAsks(gameState) : 0, fenster = spiel && isTransferWindowOpen(gameState.matchday + 1);
  bar.innerHTML = TABS.map(t =>
    `<button class="tabBtn${t.id === activeTab ? " active" : ""}" onclick="switchTab('${t.id}')">` +
      `<span class="tabIcon">${t.icon}</span><span>${t.label}</span>` +
      (t.id === "spieltag" && fragen ? `<span class="tabCount">${fragen}</span>` : "") +
      (t.id === "transfers" && fenster ? '<span class="tabDot" title="Fenster offen"></span>' : "") + "</button>").join("");
  TABS.forEach(t => {
    const panel = document.getElementById("tab-" + t.id), nav = document.getElementById("nav-" + t.id);
    if(panel) panel.classList.toggle("active", t.id === activeTab);
    if(nav) nav.innerHTML = Object.entries(PAGES).filter(([, p]) => p.tab === t.id).map(([key, p]) =>
      `<button class="chipBtn${key === openPages[t.id] ? " on" : ""}" onclick="showPage('${key}')">${p.label}</button>`).join("");
  });
  Object.entries(PAGES).forEach(([key, p]) => {
    const el = document.getElementById("page-" + key);
    if(el) el.classList.toggle("active", openPages[p.tab] === key);
  });
}

function switchTab(id){ showPage(openPages[id]); }

function showPage(key){
  activeTab = PAGES[key].tab;
  openPages[activeTab] = key;
  renderTabBar();
  renderPage(gameState);
}

// Gezeichnet wird nur, was zu sehen ist.
function renderPage(gameState){
  if(!gameState || !gameState.squad) return;
  PAGES[openPages[activeTab]].draw().forEach(fn => fn(gameState));
}

function scrollToCard(id, block){
  const el = document.getElementById(id);
  if(el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: block || "center" });
}

function renderAll(gameState){
  renderHeader(gameState);
  renderTabBar();
  renderPage(gameState);
}

const TOAST_MAX_VISIBLE = 3;

function showToast(message, type){
  type = type || "info";
  const container = document.getElementById("toastContainer");
  if(!container){ return; }
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  // Nach einem Spieltag kommen oft mehrere Meldungen auf einmal. Mehr als drei
  // gleichzeitig verdecken nur die Oberflaeche, die aeltesten weichen.
  const maxSichtbar = window.innerWidth <= 560 ? 2 : TOAST_MAX_VISIBLE;
  while(container.children.length > maxSichtbar) container.firstElementChild.remove();
  setTimeout(() => {
    toast.style.transition = "opacity .3s ease";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 4200);
}

function statBox(k, v, sub, gold){
  return `<div class="stat"><div class="k">${k}</div><div class="v${gold ? " gold" : ""}">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
}

function getOwnTeamRow(gameState){
  const sorted = getSortedStandings(gameState.teams);
  const idx = sorted.findIndex(t => t.name === gameState.clubName);
  return { row: sorted[idx], position: idx + 1, sorted };
}

function renderSeasonSummary(gameState){
  const summary = gameState.lastSeasonSummary;
  const host = document.getElementById("seasonSummaryHost");
  if(!summary || !host) return;

  const angebote = (gameState.successOffers || []).length;
  host.innerHTML = `
    <div class="card" id="seasonSummary" style="margin-top:20px; border-color:var(--gold-deep);">
      <p class="eyebrow">Saison ${summary.season}/${String(summary.season + 1).slice(2)}</p>
      <h2 style="margin:4px 0 12px;">Platz ${summary.finalPosition} von ${summary.totalTeams}</h2>
      ${(summary.sideGoals || []).length ? `<p class="eyebrow">Was der Präsident noch wollte</p>
        ${summary.sideGoals.map(z => `<p style="margin:2px 0;"><b class="goalMark ${z.met ? "met" : ""}">${z.met ? "✓" : "✗"}</b> ${z.label} <span class="muted">${z.stand}${z.reward ? `, dafür ${fmtMoney(z.reward)}` : ""}</span></p>`).join("")}
        <div style="height:10px;"></div>` : ""}
      ${renderAwards(gameState.lastAwards)}
      ${renderSuccessOffers(gameState)}
      <button onclick="startNextSeason()">${angebote ? "Ich bleibe" : "Nächste Saison"}</button>
    </div>`;
}

function renderSuccessOffers(gameState){
  const angebote = gameState.successOffers || [];
  if(angebote.length === 0) return "";
  return `<p class="eyebrow">Sie wollen dich</p>
    <div class="choiceGrid" style="margin-bottom:14px;">${angebote.map(o => `
      <button class="ghost choiceBtn" onclick="acceptJobOffer('${o.name.replace(/'/g, "\\'")}')">
        <span class="choiceTitle">${o.name} · ${getDivisionTag(o.division)}</span>
        <span class="choiceSub">Stärke ${Math.round(o.strength)} · Ziel: ${o.goal.label} · ${fmtMoney(o.budget)} für Transfers</span></button>`).join("")}</div>`;
}

function hideSeasonSummary(){
  const host = document.getElementById("seasonSummaryHost");
  if(host) host.innerHTML = "";
}

// Die zwei staerksten Attribute als kurze Marken — im Markt schneller lesbar
// als vier Zahlen.
function topAttributeTags(player){
  if(!player.attributes) return "";
  return [...ATTRIBUTES]
    .sort((a, b) => player.attributes[b] - player.attributes[a])
    .slice(0, 2)
    .map(a => `<span class="tagIcon wide" title="${ATTRIBUTE_LABELS[a]} ${Math.round(player.attributes[a])}">${ATTRIBUTE_ICONS[a]}${Math.round(player.attributes[a])}</span>`)
    .join(" ");
}

// ---------- Fenster-Warteschlange ----------
// Jugend-Aufnahme, Auslosung und Entlassung entstehen mitten in der
// Simulation, waehrend der Spielbericht noch laeuft. Ohne Warteschlange lagen
// sie uebereinander. Jetzt oeffnet sich das naechste Fenster erst, wenn kein
// anderes mehr offen ist.
const modalQueue = [];
let modalHold = 0;

function isAnyModalOpen(){
  return !!document.querySelector(".modalOverlay.show");
}

function queueModal(open){
  modalQueue.push(open);
  pumpModalQueue();
}

function pumpModalQueue(){
  if(modalHold > 0 || isAnyModalOpen()) return;
  const next = modalQueue.shift();
  if(next) next();
}

// Waehrend eines Simulationsschritts zurueckhalten, bis der Spielbericht steht.
function holdModals(){ modalHold++; }
function releaseModals(){
  modalHold = Math.max(0, modalHold - 1);
  pumpModalQueue();
}

// Sobald irgendein Fenster schliesst, ist das naechste dran. Der kurze Aufschub
// laesst Schliessen-Handler, die direkt ein Folgefenster oeffnen, zuerst laufen.
document.querySelectorAll(".modalOverlay").forEach(el => {
  new MutationObserver(() => {
    if(!el.classList.contains("show")) setTimeout(pumpModalQueue, 0);
  }).observe(el, { attributes: true, attributeFilter: ["class"] });
});

function fmtTore(n){ return `${n} ${n === 1 ? "Tor" : "Tore"}`; }
