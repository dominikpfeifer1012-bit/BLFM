// ============================================
// UI-NEGOTIATION.JS - Verhandlungstisch
// ============================================
// Ein Fenster fuer Kauf, Leihe, Spielervertrag und Verkauf. Der Regler laeuft
// immer relativ zur Position der Gegenseite (deal.q, 1 = Forderung bzw.
// Gebot); Raten, Beteiligung, Rolle usw. verschieben diese Position sofort.

let deal = null;   // { art: "kauf"|"leihe"|"verkauf", id, offerId, q, rates, share, pct, option, role, years }

// Regler: Untergrenze, Obergrenze und Startwert je Gespraech.
const DEAL_RANGE = {
  kauf:     { min: 0.5, max: 1, start: 0.85 },
  leihe:    { min: 0, max: 1, start: 0.75 },
  vertrag:  { min: 0.75, max: 1, start: 0.95 },
  verkauf:  { min: 1, max: 1.7, start: 1.15 }
};

function openDeal(playerId, art){
  const player = getPoolPlayer(gameState.pool, playerId);
  if(!player) return;
  const sperre = getTalkBlock(gameState, player) || (art === "leihe" ? getBorrowBlock(gameState, player) : null);
  if(sperre){ showToast(sperre, "info"); return; }
  const t = art === "leihe" ? startBorrowTalk(gameState, playerId) : startTalk(gameState, playerId);
  const alt = t.last || {};
  deal = Object.assign({ art: art || "kauf", id: playerId, rates: 1, share: 0, pct: 100, option: false }, alt);
  if(t.phase === "spieler") prepareTerms(t);
  else setDealStart(alt.fee);
  closePlayerModal();
  renderDeal();
  document.getElementById("dealOverlay").classList.add("show");
}

// Verkauf: alle Gebote fuer einen eigenen Spieler an einem Tisch.
function openSaleTable(playerId, offerId){
  const player = findOfferPlayer(gameState, playerId);
  if(!player) return;
  deal = { art: "verkauf", id: playerId, offerId: null, rates: 1, share: 0 };
  selectOffer(offerId || (getPlayerOffers(playerId)[0] || {}).id);
  closePlayerModal();
  renderDeal();
  document.getElementById("dealOverlay").classList.add("show");
}

// Kaufoption eines Leihspielers: Preis steht fest, nur noch zusagen.
function openLoanOption(playerId){
  const p = gameState.squad.find(x => x.id === playerId && x.isOnLoan && x.loan.option);
  if(!p) return;
  closePlayerModal();
  document.getElementById("dealContent").innerHTML = `${renderDealHead(p)}
    <div class="statGrid dealStats">${statBox("Kaufoption", fmtMoney(p.loan.option), p.loan.club, true)}${statBox("Marktwert", fmtMoney(p.value))}
      ${statBox("Vertrag", `bis ${gameState.season + getWishYears(p)}`, fmtMoney(getTermsSalary(p, getOptionSalaryFactor(p))))}</div>
    <div class="dealActions"><button onclick="handleLoanOption('${p.id}')">Fest verpflichten</button><button class="ghost" onclick="closeDeal()">Noch nicht</button></div>`;
  document.getElementById("dealOverlay").classList.add("show");
}

function handleLoanOption(playerId){
  const r = buyBorrowedPlayer(gameState, playerId);
  if(!r.success){ showToast(r.message, "error"); return; }
  noteSigning(r);
  showDealEnd("Here we go!", r.message, true);
}

function closeDeal(){
  document.getElementById("dealOverlay").classList.remove("show");
  deal = null;
  // Forderungen und Gebote koennen sich am Tisch geaendert haben.
  renderMarket(gameState);
  renderDealsPanel(gameState);
  renderPhone(gameState);
}

function getPlayerOffers(playerId){
  return ensureOffers(gameState).filter(o => o.playerId === playerId).sort((a, b) => b.fee - a.fee);
}

function selectOffer(offerId){
  const o = offerId ? findOffer(gameState, offerId) : null;
  deal.offerId = o ? o.id : null;
  if(!o) return;
  ensureOfferTerms(gameState, o);
  Object.assign(deal, { rates: o.rates, share: o.share });
  setDealStart();
}

function prepareTerms(t){
  const alt = t.lastTerms || {};
  Object.assign(deal, { phase: "vertrag", role: alt.role || t.wish.role, years: alt.years || t.wish.years });
  setDealStart(alt.factor);
}

// ---------- Werte ----------

function getDealTalk(){
  return deal.art === "verkauf" ? findOffer(gameState, deal.offerId) : getTalk(gameState, deal.id, deal.art);
}

function getDealPlayer(){
  return deal.art === "verkauf" ? findOfferPlayer(gameState, deal.id) : getPoolPlayer(gameState.pool, deal.id);
}

function getDealKind(){
  return deal.phase === "vertrag" ? "vertrag" : deal.art;
}

// Was die Gegenseite bei der aktuellen Zusammenstellung will.
function getDealAsk(){
  const t = getDealTalk(), p = getDealPlayer();
  switch(getDealKind()){
    case "vertrag": return getTermsAsk(t, p, deal.role, deal.years);
    case "leihe": return getBorrowFee(gameState, p, t.ask, deal);
    case "verkauf": return getOfferFee(gameState, t, deal);
    default: return getDealFee(gameState, p, p.clubName, t.ask, deal, 1);
  }
}

// Unser Vorschlag laut Regler.
function getDealBid(){
  const ziel = getDealAsk() * deal.q;
  return getDealKind() === "vertrag" ? Math.round(ziel * 100) / 100 : roundFee(ziel);
}

function setDealStart(wert){
  const grenzen = DEAL_RANGE[getDealKind()], ask = getDealAsk();
  const q = wert != null && ask > 0 ? wert / ask : grenzen.start;
  deal.q = Math.max(grenzen.min, Math.min(grenzen.max, q));
}

function fmtDealValue(wert){
  return getDealKind() === "vertrag" ? fmtMoney(getTermsSalary(getDealPlayer(), wert)) : fmtMoney(wert);
}

// ---------- Bedienung ----------

function dealSlide(q){
  deal.q = parseFloat(q);
  updateDealNumbers();
}

function dealNudge(richtung){
  const ask = getDealAsk(), grenzen = DEAL_RANGE[getDealKind()];
  if(!(ask > 0)) return;
  const schritt = getDealKind() === "vertrag" ? 0.01 : getFeeStep(getDealBid());
  deal.q = Math.max(grenzen.min, Math.min(grenzen.max, (getDealBid() + richtung * schritt) / ask));
  const regler = document.getElementById("dealRange");
  if(regler) regler.value = deal.q;
  updateDealNumbers();
}

function dealSet(feld, wert){
  if(feld === "art"){ openDeal(deal.id, wert); return; }
  deal[feld] = wert;
  renderDeal();
}

function dealSubmit(letztes, annehmen){
  if(annehmen) deal.q = 1;
  const wert = getDealBid(), kind = getDealKind();
  const paket = { fee: wert, rates: deal.rates, share: deal.share };
  const r = kind === "vertrag" ? offerTerms(gameState, deal.id, { role: deal.role, years: deal.years, factor: wert }, letztes)
    : kind === "leihe" ? bidForLoan(gameState, deal.id, { fee: wert, pct: deal.pct, option: deal.option }, letztes)
    : kind === "verkauf" ? haggleOffer(gameState, deal.offerId, annehmen ? Object.assign(paket, { fee: getDealAsk() }) : paket, letztes)
    : bidForPlayer(gameState, deal.id, paket, letztes);
  if(!r.success){ showToast(r.message, "error"); return; }
  if(r.status === "nein"){ setDealStart(wert); renderDeal(); return; }
  finishDealRound(kind, r);
}

function finishDealRound(kind, r){
  const t = getDealTalk();
  if(kind === "verkauf"){
    if(r.status === "ja") showDealEnd("Verkauft", r.message, true);
    else {
      // Der Verein ist raus, vielleicht sitzt noch ein anderer am Tisch.
      showToast(r.message, "info");
      const rest = getPlayerOffers(deal.id);
      if(rest.length){ selectOffer(rest[0].id); renderDeal(); }
      else showDealEnd("Geplatzt", `„${r.say}“`, false);
    }
  } else if(r.status === "aus"){
    showDealEnd("Geplatzt", `„${r.say}“`, false);
  } else if(kind === "kauf"){
    prepareTerms(t);
    renderDeal();
  } else {
    const ergebnis = kind === "vertrag" ? handleSignPlayer(deal.id, r.deal) : r;
    if(!ergebnis.success){ renderDeal(); return; }
    if(kind === "leihe") noteSigning(ergebnis);
    showDealEnd("Here we go!", ergebnis.message, true);
  }
  renderMarket(gameState);
  renderDealsPanel(gameState);
  refreshSquadViews();
}

function handleOfferAround(){
  const r = offerPlayerAround(gameState, deal.id);
  if(!r.success){ showToast(r.message, "info"); return; }
  selectOffer(getPlayerOffers(deal.id)[0].id);
  renderDeal();
  showToast(`${getDealPlayer().name}: „Ihr wollt mich loswerden?“`, "info");
  renderDealsPanel(gameState);
  refreshSquadViews();
}

// ---------- Zeichnen ----------

function dealChips(feld, werte){
  return `<div class="chipBar">${werte.map(([wert, text]) =>
    `<button class="chipBtn${deal[feld] === wert ? " on" : ""}" aria-pressed="${deal[feld] === wert}" onclick="dealSet('${feld}', ${typeof wert === "string" ? `'${wert}'` : wert})">${text}</button>`).join("")}</div>`;
}

function dealRow(label, inhalt){
  return `<div class="dealRow"><span class="dealLabel">${label}</span>${inhalt}</div>`;
}

function renderDealHead(p){
  const vertrag = p.isOnLoan || p.clubName === null ? "" : ` · Vertrag bis ${gameState.season + Math.max(1, getContractYears(p))}`;
  return `<div class="profHead dealHead">
    <span class="profFlag">${getFlag(p) || "⚽"}</span>
    <div class="profName"><h3>${p.name}</h3><p class="muted" style="margin:0;">${p.pos} · ${p.age} J.${vertrag}</p></div>
    <div class="profRating"><div class="v">${Math.round(p.strength)}</div></div>
  </div>`;
}

function renderDealSay(text, wer, geduld, max){
  const punkte = Array.from({ length: Math.max(max, geduld) }, (_, i) => `<i class="${i < geduld ? "on" : ""}"></i>`).join("");
  return `<div class="dealSay"><p>„${text}“</p>
    <div class="dealWho"><span>${wer}</span><span class="dealPatience${geduld <= 1 ? " low" : ""}">Geduld ${punkte}</span></div></div>`;
}

function renderDealSlider(label){
  const grenzen = DEAL_RANGE[getDealKind()];
  return `<div class="dealRow dealMain"><span class="dealLabel">${label}</span><b class="num" id="dealValue"></b>
    <div class="dealSlider"><button class="ghost" onclick="dealNudge(-1)" aria-label="Weniger">−</button>
      <input type="range" id="dealRange" min="${grenzen.min}" max="${grenzen.max}" step="0.002" value="${deal.q}" oninput="dealSlide(this.value)" aria-label="${label}">
      <button class="ghost" onclick="dealNudge(1)" aria-label="Mehr">+</button></div></div>`;
}

// Zahlen, die sich beim Ziehen des Reglers aendern.
function updateDealNumbers(){
  const el = document.getElementById("dealValue");
  if(!el) return;
  const wert = getDealBid(), kind = getDealKind();
  el.textContent = fmtDealValue(wert);
  const plan = document.getElementById("dealPlan");
  if(plan) plan.textContent = kind === "kauf" || kind === "verkauf" ? describeRates(wert, deal.rates) : "";
}

function describeRates(fee, rates){
  if(rates < 2) return "";
  return splitFee(fee, rates).map((x, i) => `${fmtMoney(x)} ${i === 0 ? "sofort" : `Sommer ${gameState.season + i}`}`).join(" · ");
}

function renderDealButtons(text, letztes, annehmen){
  const sperre = getDealKind() === "verkauf" ? getSellBlock(gameState, getDealPlayer()) : getTalkBlock(gameState, getDealPlayer());
  const aus = sperre ? " disabled" : "";
  const konto = getDealKind() === "verkauf" ? "" : `<p class="muted dealFoot">Budget <b class="num">${fmtMoney(gameState.budget)}</b> · Gehaltsrahmen frei <b class="num">${fmtMoney(Math.max(0, getSalaryRoom(gameState)))}</b></p>`;
  return `${konto}${sperre ? `<p class="warnLine">${sperre}</p>` : ""}
    <div class="dealActions">
      <button onclick="dealSubmit(false)"${aus}>${text}</button>
      <button class="ghost" onclick="dealSubmit(true)"${aus}>${letztes}</button>
      <button class="ghost wide" onclick="dealSubmit(false, true)"${aus}>${annehmen} · ${fmtDealValue(getDealAsk())}</button>
    </div>`;
}

function renderDeal(){
  const el = document.getElementById("dealContent"), p = getDealPlayer();
  if(!p) return;
  const kind = getDealKind(), t = getDealTalk();
  el.innerHTML = kind === "verkauf" ? renderSale(p, t) : kind === "vertrag" ? renderTerms(p, t) : renderPurchase(p, t, kind);
  updateDealNumbers();
}

function renderPurchase(p, t, kind){
  const leihe = kind === "leihe", profil = DEAL_PROFILES[getClubFacts(gameState, p.clubName).profile];
  const raten = [[1, "sofort"], [2, "2 Raten"], [3, "3 Raten"]];
  return `${renderDealHead(p)}
    ${dealChips("art", [["kauf", "Kaufen"], ["leihe", "Ausleihen"]])}
    ${renderDealSay(t.say, `Sportchef, ${p.clubName}`, t.patience, DEAL_PATIENCE + profil.patience)}
    <div class="statGrid dealStats">
      ${statBox("Marktwert", fmtMoney(p.value))}
      ${statBox(leihe ? "Fordert Gebühr" : "Fordert", fmtMoney(getDealAsk()), "", true)}
      ${statBox("Potenzial", getPotentialView(gameState, p).text)}
      ${leihe ? "" : renderLimitHint(p, t)}
    </div>
    ${renderDealSlider(leihe ? "Leihgebühr" : "Dein Gebot")}
    ${leihe
      ? dealRow("Gehalt", dealChips("pct", BORROW_SALARY.map(x => [x, `${x} %`]))) + dealRow("Kaufoption", dealChips("option", [[false, "ohne"], [true, fmtMoney(t.option)]]))
      : dealRow("Zahlung", dealChips("rates", raten)) + dealRow("Weiterverkauf", dealChips("share", DEAL_SHARES.map(x => [x, x ? `${x} %` : "ohne"])))}
    <p class="dealPlan num" id="dealPlan"></p>
    ${renderDealButtons("Bieten", "Letztes Angebot", leihe ? "Einverstanden" : "Forderung zahlen")}`;
}

// Wer beobachtet hat, kennt die Schmerzgrenze ungefaehr.
function renderLimitHint(p, t){
  const bekannt = isPlayerScouted(gameState, p) || !!findReportFor(gameState, p.id);
  if(!bekannt) return "";
  const wurf = dealRoll(p.id, getWindowKey(gameState), "schaetzung");
  const lo = getDealFee(gameState, p, p.clubName, t.limit * (0.94 + wurf * 0.05), deal, -1);
  return statBox("Scout: ab", fmtMoney(lo));
}

function renderTerms(p, t){
  const rollen = Object.entries(DEAL_ROLES).filter(([k]) => k !== "talent" || p.age <= ROLE_TALENT_AGE).map(([k, r]) => [k, r.label]);
  const jahre = (p.age >= 32 ? [1, 2, 3] : [1, 2, 3, 4, 5]).map(j => [j, `bis ${gameState.season + j}`]);
  const einig = p.clubName ? `Einig mit ${p.clubName}: ${fmtMoney(t.deal.fee)}${t.deal.rates > 1 ? `, ${t.deal.rates} Raten` : ""}${t.deal.share ? `, ${t.deal.share} % Weiterverkauf` : ""}`
    : `Handgeld ${fmtMoney(t.deal.fee)}`;
  return `${renderDealHead(p)}
    <p class="dealAgreed">✓ ${einig}</p>
    ${renderDealSay(t.say, p.name, t.terms.patience, TERMS_PATIENCE)}
    ${dealRow("Rolle", dealChips("role", rollen))}
    ${dealRow("Vertrag", dealChips("years", jahre))}
    ${renderDealSlider("Gehalt")}
    ${renderDealButtons("Anbieten", "Letztes Angebot", "Wunsch erfüllen")}`;
}

function renderSale(p, o){
  const angebote = getPlayerOffers(p.id), gefragt = p.askedWindow === getWindowKey(gameState);
  const mehr = gefragt || !gameState.squad.includes(p) ? "" : `<button class="chipBtn" onclick="handleOfferAround()">${angebote.length ? "+ weitere anfragen" : "Anbieten"}</button>`;
  const vereine = `<div class="chipBar">${angebote.map(x => `<button class="chipBtn${o && x.id === o.id ? " on" : ""}" onclick="selectOffer('${x.id}'); renderDeal();">${x.club} · ${fmtMoney(x.fee)}</button>`).join("")}${angebote.length ? mehr : ""}</div>`;
  if(!o){
    const sperre = getSellBlock(gameState, p);
    return `${renderDealHead(p)}
      <p class="muted" style="margin:0 0 14px;">Marktwert <b class="num">${fmtMoney(p.value)}</b> · ${gefragt ? "In diesem Fenster meldet sich keiner mehr." : "Noch liegt nichts vor."}</p>
      ${sperre ? `<p class="warnLine">${sperre}</p>` : ""}
      ${gefragt ? "" : `<div class="dealActions"><button class="wide" onclick="handleOfferAround()"${sperre ? " disabled" : ""}>Auf den Markt werfen</button></div>`}`;
  }
  const profil = DEAL_PROFILES[getClubFacts(gameState, o.club).profile];
  return `${renderDealHead(p)}
    ${vereine}
    ${renderDealSay(o.say, `Sportchef, ${o.club}`, o.patience, DEAL_PATIENCE + profil.patience)}
    <div class="statGrid dealStats">
      ${statBox("Marktwert", fmtMoney(p.value))}
      ${statBox("Bietet", fmtMoney(getDealAsk()), "", true)}
      ${p.sellOn ? statBox(`Davon an ${p.sellOn.club}`, `${p.sellOn.pct} %`) : ""}
    </div>
    ${renderDealSlider("Deine Forderung")}
    ${dealRow("Zahlung", dealChips("rates", [[1, "sofort"], [2, "2 Raten"], [3, "3 Raten"]]))}
    ${dealRow("Weiterverkauf", dealChips("share", DEAL_SHARES.map(x => [x, x ? `${x} %` : "ohne"])))}
    <p class="dealPlan num" id="dealPlan"></p>
    ${renderDealButtons("Fordern", "Letztes Wort", "Annehmen")}`;
}

function showDealEnd(titel, text, gut){
  document.getElementById("dealContent").innerHTML = `<div class="dealEnd ${gut ? "good" : "bad"}">
    <h2>${titel}</h2><p>${text.replace(/^[^\p{L}„]+/u, "")}</p><button onclick="closeDeal()">Weiter</button></div>`;
}

// ---------- Laufende Geschaefte im Transfer-Tab ----------

function renderDealsPanel(gs){
  const el = document.getElementById("dealsPanel"), karte = document.getElementById("dealsCard");
  if(!el || !karte) return;
  const zeile = (links, rechts) => `<div class="contractRow"><span>${links}</span>${rechts}</div>`;
  // Gebote fuer unsere Spieler, das beste zuerst, dann unsere eigenen Gespraeche.
  const teile = [...new Set(ensureOffers(gs).map(o => o.playerId))].map(id => {
    const liste = getPlayerOffers(id), o = liste[0];
    return zeile(`<b>${o.pos}</b> ${o.playerName} <span class="muted">· ${o.club} bietet ${fmtMoney(o.fee)}${liste.length > 1 ? ` · ${liste.length} Gebote` : ""} · bis Spieltag ${o.expires}</span>`,
      `<button class="ghost" onclick="openSaleTable('${id}')">Verhandeln</button>`);
  });
  if(gs.pool) Object.entries(ensureTalks(gs)).forEach(([key, t]) => {
    const p = getPoolPlayer(gs.pool, t.id), art = key.split(":")[0];
    if(!p || !isTalkActive(t)) return;
    teile.push(zeile(`<b>${p.pos}</b> ${p.name} <span class="muted">· ${p.clubName || "vereinslos"} · ${t.phase === "spieler" ? "Vertrag fehlt noch" : `fordert ${fmtMoney(art === "leihe" ? getBorrowFee(gs, p, t.ask, t.last) : getDealFee(gs, p, p.clubName, t.ask, t.last, 1))}`}</span>`,
      `<button class="ghost" onclick="openDeal('${t.id}', '${art}')">Weiter</button>`));
  });
  const buch = ensureTransferBook(gs);
  buch.payments.forEach(z => teile.push(zeile(`${z.name} <span class="muted">· Rate ${z.dir < 0 ? "an" : "von"} ${z.club} · Sommer ${z.season + 1}</span>`,
    `<b class="num" style="color:var(--${z.dir < 0 ? "loss" : "win"});">${z.dir < 0 ? "−" : "+"}${fmtMoney(z.amount)}</b>`)));
  buch.rights.forEach(r => teile.push(zeile(`${r.name} <span class="muted">· ${r.club}</span>`, `<b class="num">${r.pct} % Weiterverkauf</b>`)));
  karte.style.display = teile.length ? "" : "none";
  el.innerHTML = teile.join("");
}
