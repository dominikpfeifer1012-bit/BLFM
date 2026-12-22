// ============================================
// OFFERS.JS - Verkauf: Angebote fuer eigene Spieler
// ============================================
// Waehrend der Transferfenster melden sich Vereine, oder man bietet einen
// Spieler selbst an. Ueber jedes Angebot laesst sich verhandeln: Abloese,
// Raten und eine Beteiligung am Weiterverkauf (Kern in negotiation.js).
// Wer ein grosses Angebot eines groesseren Vereins platzen laesst, hat danach
// einen enttaeuschten Spieler.

function ensureOffers(gameState){
  if(!Array.isArray(gameState.incomingOffers)) gameState.incomingOffers = [];
  return gameState.incomingOffers;
}

// ---------- Angebote erzeugen ----------

// Wer kommt als Kaeufer in Frage: Vereine, fuer die der Spieler eine
// Verstaerkung waere oder die ungefaehr auf seinem Niveau spielen.
function pickOfferBuyer(gameState, player){
  const kandidaten = buildPoolClubList(gameState)
    .filter(c => c.strength >= player.strength - OFFER_BUYER_MAX_BELOW && c.strength <= player.strength + 15);
  return kandidaten.length > 0 ? randChoice(kandidaten) : null;
}

// Interessant sind vor allem gute und junge Spieler. Gerade Verpflichtete
// werden nicht sofort weitergereicht.
function pickOfferTarget(gameState){
  const vergeben = new Set(ensureOffers(gameState).map(o => o.playerId));
  const kandidaten = (gameState.squad || []).filter(p =>
    !vergeben.has(p.id) && p.joinedSeason !== gameState.season && !p.isOnLoan);
  if(kandidaten.length === 0) return null;
  const gewichtet = kandidaten.map(p => ({ p, w: Math.pow(Math.max(1, p.value), 0.6) * (p.age <= 23 ? 1.5 : 1) }));
  const summe = gewichtet.reduce((s, x) => s + x.w, 0);
  let wurf = Math.random() * summe;
  for(const x of gewichtet){ wurf -= x.w; if(wurf <= 0) return x.p; }
  return gewichtet[gewichtet.length - 1].p;
}

// Gebot eines Vereins. faktor und spielraum als Anteile vom Marktwert bzw. Gebot.
function createOffer(gameState, player, club, faktor, spielraum, extra){
  const tag = gameState.matchday + 1;
  const vertrag = isContractExpiring(player) ? OFFER_EXPIRING_FACTOR : 1;
  const o = Object.assign({
    id: Math.random().toString(36).slice(2),
    playerId: player.id, playerName: player.name, pos: player.pos,
    club: club.name, clubStrength: club.strength, clubTier: club.tier,
    rates: 1, share: 0, expires: getCurrentWindowEnd(tag) || tag
  }, extra);
  o.fee = Math.max(10000, roundFee(Math.min(player.value * faktor * vertrag, getResaleCap(gameState, player)), -1));
  setOfferTerms(gameState, player, o, spielraum);
  gameState.incomingOffers.push(o);
  return o;
}

// Wer in dieser Saison geholt wurde, bringt hoechstens zurueck, was er gekostet hat.
function getResaleCap(gameState, player){
  return player.joinedSeason === gameState.season && typeof player.purchaseFee === "number" ? player.purchaseFee : Infinity;
}

// ask: ihr Gebot als Gegenwert, limit: mehr zahlen sie nicht.
function setOfferTerms(gameState, player, o, spielraum){
  o.rates = o.rates || 1; o.share = o.share || 0;
  o.ask = getDealWorth(gameState, player, o.club, o);
  o.limit = Math.max(o.ask, Math.min(o.ask * spielraum, getResaleCap(gameState, player)));
  o.patience = DEAL_PATIENCE + DEAL_PROFILES[getClubFacts(gameState, o.club).profile].patience;
  o.seed = o.id; o.round = 0;
  sayDeal(o, o.poach ? "offerPoach" : o.asked ? "offerAsked" : "offer",
    { f: fmtMoney(o.fee), name: lastName(player.name) });
  return o;
}

// Angebote aus aelteren Spielstaenden kennen noch keine Schmerzgrenze.
function ensureOfferTerms(gameState, o){
  const p = findOfferPlayer(gameState, o.playerId);
  if(p && o.limit == null) setOfferTerms(gameState, p, o, 1.1);
  return o;
}

// Nach jedem Spieltag: abgelaufene Angebote entfernen und vielleicht ein
// neues erzeugen. Gibt das neue Angebot zurueck (oder null).
function updateIncomingOffers(gameState){
  const offers = ensureOffers(gameState);
  const tag = gameState.matchday + 1;
  const offen = isTransferWindowOpen(tag);
  gameState.incomingOffers = offers.filter(o =>
    offen && o.expires >= tag && !!findOfferPlayer(gameState, o.playerId));

  if(!offen || gameState.seasonEnded) return null;
  if(gameState.incomingOffers.filter(o => !o.asked).length >= OFFER_MAX_ACTIVE) return null;
  // Grossvereine versuchen, Toptalente abzuwerben.
  const abwerben = tryPoachOffer(gameState, tag);
  if(abwerben) return abwerben;
  if(Math.random() > OFFER_CHANCE_PER_MATCHDAY) return null;

  const spieler = pickOfferTarget(gameState);
  if(!spieler) return null;
  const kaeufer = pickOfferBuyer(gameState, spieler);
  if(!kaeufer) return null;
  return createOffer(gameState, spieler, kaeufer, randFloat(OFFER_FEE_MIN, OFFER_FEE_MAX) * getOwnProfile(gameState).sell,
    randFloat(OFFER_LIMIT_MIN, OFFER_LIMIT_MAX), { rates: Math.random() < OFFER_RATES_CHANCE ? randInt(2, 3) : 1 });
}

function pickPoachTarget(gameState){
  const vergeben = new Set(ensureOffers(gameState).map(o => o.playerId));
  return (gameState.youthSquad || []).concat((gameState.squad || []).filter(p => p.age <= DEV_RISK_MAX_AGE))
    .filter(p => !vergeben.has(p.id) && !p.isOnLoan && p.maxStrength >= POACH_MIN_POTENTIAL && p.maxStrength - p.strength >= 6)
    .sort((a, b) => b.maxStrength - a.maxStrength)[0] || null;
}

function tryPoachOffer(gameState, tag){
  if(ensureOffers(gameState).some(o => o.poach)) return null;
  if(Math.random() > POACH_CHANCE) return null;
  const spieler = pickPoachTarget(gameState);
  if(!spieler) return null;
  const eigene = getOwnClubStrength(gameState);
  const gross = buildPoolClubList(gameState).filter(c => c.strength >= Math.max(eigene + 3, 82));
  if(!gross.length) return null;
  return createOffer(gameState, spieler, randChoice(gross), randFloat(POACH_FEE_MIN, POACH_FEE_MAX),
    randFloat(OFFER_LIMIT_MIN, OFFER_LIMIT_MAX), { poach: true });
}

// Spieler selbst anbieten: Es melden sich sofort ein bis drei Vereine, einmal
// je Transferfenster. Die Wuerfel sind fest, neu laden bringt nichts.
function offerPlayerAround(gameState, playerId){
  const player = (gameState.squad || []).find(p => p.id === playerId);
  if(!player) return { success: false, message: "Spieler nicht gefunden." };
  const sperre = getSellBlock(gameState, player);
  if(sperre) return { success: false, message: sperre };
  const fenster = getWindowKey(gameState);
  if(player.askedWindow === fenster) return { success: false, message: "Mehr Vereine melden sich in diesem Fenster nicht." };

  ensureOffers(gameState);
  const wurf = z => dealRoll(player.id, fenster, z);
  const schon = new Set(gameState.incomingOffers.filter(o => o.playerId === player.id).map(o => o.club));
  const nach = c => Math.abs(c.strength - player.strength);
  const vereine = [...getDealFacts(gameState).map.values()].filter(c => !schon.has(c.name) && c.name !== gameState.clubName)
    .sort((a, b) => nach(a) - nach(b) || a.name.localeCompare(b.name)).slice(0, 12);
  const gefragt = (player.age <= 24 ? 1 : 0) + (player.age >= 32 ? -1 : 0) + (player.strength >= getOwnClubStrength(gameState) ? 1 : 0);
  const anzahl = Math.max(1, Math.min(3, 1 + gefragt + (wurf("anzahl") < 0.5 ? 1 : 0)));
  const laune = getMorale(player) < MORALE_UNHAPPY_THRESHOLD ? OFFER_UNHAPPY_FACTOR : 1;
  const neu = [];
  for(let i = 0; i < anzahl && vereine.length; i++){
    const club = vereine.splice(Math.floor(wurf("verein" + i) * vereine.length), 1)[0];
    neu.push(createOffer(gameState, player, club,
      dealBetween([OFFER_ASKED_MIN, OFFER_ASKED_MAX], wurf("gebot" + i)) * laune * getOwnProfile(gameState).sell,
      dealBetween(OFFER_ASKED_LIMIT, wurf("grenze" + i)), { asked: true, rates: wurf("raten" + i) < OFFER_RATES_CHANCE ? 2 : 1 }));
  }
  player.askedWindow = fenster;
  setMorale(player, getMorale(player) - OFFER_ASKED_MORALE);
  return { success: true, offers: neu };
}

// ---------- Angebote beantworten ----------

// Spieler eines Angebots: Profikader oder Jugendkader.
function findOfferPlayer(gameState, playerId){
  return (gameState.squad || []).find(p => p.id === playerId)
    || (gameState.youthSquad || []).find(p => p.id === playerId) || null;
}

function findOffer(gameState, offerId){
  return ensureOffers(gameState).find(o => o.id === offerId) || null;
}

function removeOffer(gameState, offerId){
  gameState.incomingOffers = ensureOffers(gameState).filter(o => o.id !== offerId);
}

function getSellBlock(gameState, player){
  if(player.isOnLoan) return `${player.name} ist nur geliehen.`;
  const fenster = checkTransferWindow(gameState);
  if(!fenster.open) return fenster.message + ".";
  if(gameState.squad.includes(player) && !canSellFromSquad(gameState.squad)) return `Mindestkader: ${MIN_SQUAD_SIZE} Spieler.`;
  return null;
}

// Ihr Gebot, umgerechnet auf andere Raten oder eine Beteiligung.
function getOfferFee(gameState, o, paket){
  const p = findOfferPlayer(gameState, o.playerId);
  if(!p) return o.fee;
  if(paket.rates === o.rates && paket.share === o.share) return o.fee;
  return getDealFee(gameState, p, o.club, o.ask, paket, -1);
}

// Forderung an den Kaeufer. paket: { fee, rates, share }
function haggleOffer(gameState, offerId, paket, letztes){
  const o = findOffer(gameState, offerId);
  const spieler = o && findOfferPlayer(gameState, o.playerId);
  if(!spieler) return { success: false, message: "Das Angebot liegt nicht mehr vor." };
  const sperre = getSellBlock(gameState, spieler);
  if(sperre) return { success: false, message: sperre };
  ensureOfferTerms(gameState, o);

  let wert = getDealWorth(gameState, spieler, o.club, paket);
  if(paket.fee > getResaleCap(gameState, spieler)) wert = Math.max(wert, o.limit * (1 + DEAL_NEAR));
  const r = haggle(o, wert, -1, letztes);
  if(r.status === "ja"){
    Object.assign(o, paket);
    return Object.assign({ status: "ja" }, acceptIncomingOffer(gameState, offerId));
  }
  if(r.status === "aus"){
    sayDeal(o, "offerOut");
    const abfuhr = rejectIncomingOffer(gameState, offerId);
    return { success: true, status: "aus", say: o.say, disappointed: abfuhr.disappointed,
      message: abfuhr.disappointed ? abfuhr.message : `${o.club} steigt aus: kein Wechsel von ${o.playerName}.` };
  }
  Object.assign(o, { rates: paket.rates, share: paket.share, fee: getDealFee(gameState, spieler, o.club, o.ask, paket, -1) });
  sayDeal(o, r.stur ? "offerSame" : r.fehlt > DEAL_FAR ? "offerInsult" : r.fehlt > DEAL_NEAR ? "offerLow" : "offerNear", { f: fmtMoney(o.fee) });
  return { success: true, status: "nein", say: o.say };
}

// Zum aktuellen Gebot verkaufen.
function acceptIncomingOffer(gameState, offerId){
  const o = findOffer(gameState, offerId);
  if(!o) return { success: false, message: "Das Angebot liegt nicht mehr vor." };
  const spieler = findOfferPlayer(gameState, o.playerId);
  if(!spieler){ removeOffer(gameState, offerId); return { success: false, message: "Der Spieler ist nicht mehr im Kader." }; }
  if(gameState.squad.includes(spieler) && !canSellFromSquad(gameState.squad)){
    return { success: false, message: `Mindestkader: ${MIN_SQUAD_SIZE} Spieler.` };
  }
  return transferOut(gameState, spieler, { name: o.club, tier: o.clubTier || "div1" }, { fee: o.fee, rates: o.rates || 1, share: o.share || 0 });
}

// Der Spieler geht: Kader, Kasse, Raten, Beteiligungen, Bestand. Einziger Weg
// fuer Verkaeufe aller Art.
function transferOut(gameState, spieler, club, paket){
  const idx = gameState.squad.indexOf(spieler);
  if(idx !== -1){
    noteDeparture(gameState, spieler, "verkauft");
    gameState.squad.splice(idx, 1);
    pruneLineup(gameState);
  } else {
    gameState.youthSquad = gameState.youthSquad.filter(p => p !== spieler);
    delete spieler.isYouthSquad; delete spieler.hasProContract; delete spieler.wantsPerspective;
  }
  // Ein Eigengewaechs fuer viel Geld: Werbung fuer die Akademie.
  if(spieler.isYouthProduct && paket.fee >= ACADEMY_REP_SALE_MIN){
    changeAcademyReputation(gameState, ACADEMY_REP_SALE, `${spieler.name} für ${fmtMoney(paket.fee)} verkauft`);
  }
  // Anteil des Vereins, von dem wir ihn geholt haben.
  const anteil = spieler.sellOn ? Math.round(paket.fee * spieler.sellOn.pct / 100 / 10000) * 10000 : 0;
  const netto = paket.fee - anteil;
  bookFee(gameState, 1, spieler, club ? club.name : "", netto, paket.rates);
  gameState.seasonTransferIn = (gameState.seasonTransferIn || 0) + netto;
  if(paket.share > 0) ensureTransferBook(gameState).rights.push({ playerId: spieler.id, name: spieler.name,
    club: club.name, pct: paket.share, season: gameState.season, value: spieler.value });
  const abzug = anteil > 0 ? ` ${spieler.sellOn.pct} % davon gehen an ${spieler.sellOn.club}.` : "";
  ["sellOn", "promise", "askedWindow"].forEach(k => delete spieler[k]);
  Object.assign(spieler, { clubName: club ? club.name : null, clubTier: club ? club.tier : "frei", transferListed: false, consecutiveStarts: 0 });
  if(gameState.pool) gameState.pool.players.push(spieler);
  // Andere Angebote fuer denselben Spieler sind damit hinfaellig.
  gameState.incomingOffers = ensureOffers(gameState).filter(x => x.playerId !== spieler.id);
  const zusatz = [paket.rates > 1 ? `${paket.rates} Raten` : "", paket.share > 0 ? `${paket.share} % Beteiligung` : ""].filter(Boolean).join(", ");
  return { success: true, erloes: netto,
    message: `💰 ${spieler.name} wechselt für ${fmtMoney(paket.fee)}${zusatz ? ` (${zusatz})` : ""} zu ${club ? club.name : "einem anderen Verein"}.${abzug}` };
}

function rejectIncomingOffer(gameState, offerId){
  const o = findOffer(gameState, offerId);
  if(!o) return { success: false, message: "Das Angebot liegt nicht mehr vor." };
  removeOffer(gameState, offerId);
  const spieler = findOfferPlayer(gameState, o.playerId);
  if(spieler && o.poach) spieler.poachRejected = gameState.season;
  // Ein Top-Angebot eines groesseren Vereins abzulehnen enttaeuscht den Spieler.
  const grosserVerein = o.clubStrength > getOwnClubStrength(gameState) + 3;
  if(spieler && grosserVerein && o.fee >= spieler.value * OFFER_DISAPPOINT_RATIO){
    setMorale(spieler, getMorale(spieler) - OFFER_REJECT_MORALE);
    return { success: true, disappointed: true,
      message: `${spieler.name} ist sauer: Er wäre gern zu ${o.club} gewechselt.` };
  }
  return { success: true, message: `Angebot von ${o.club} für ${o.playerName} abgelehnt.` };
}

// ---------- Oberflaeche ----------

function describeOffer(o){
  return `${fmtMoney(o.fee)}${o.rates > 1 ? ` in ${o.rates} Raten` : ""}${o.share > 0 ? ` + ${o.share} % Weiterverkauf` : ""}`;
}

function renderOfferPanel(gameState){
  const el = document.getElementById("offerPanel");
  if(!el) return;
  const offers = ensureOffers(gameState);
  if(offers.length === 0){
    el.innerHTML = `<p class="muted" style="margin:0;">Zurzeit nichts. Selbst anbieten: im <a class="textLink" onclick="switchTab('kader')">Kader</a> auf den Spieler tippen.</p>`;
    return;
  }
  // Eine Zeile je Spieler, das beste Gebot zuerst.
  el.innerHTML = [...new Set(offers.map(o => o.playerId))].map(id => {
    const p = findOfferPlayer(gameState, id), liste = getPlayerOffers(id), o = liste[0];
    return `<div class="offerRow">
      <div class="offerText">${liste.some(x => x.poach) ? `<span class="badge loss">Abwerbeversuch</span> ` : ""}<b>${o.pos} ${o.playerName}</b>${p ? ` <span class="muted">(${Math.round(p.strength)}, ${p.age} J., MW ${fmtMoney(p.value)})</span>` : ""}
        ${liste.map(x => `<span class="offerBid">${x.club} <b class="num">${describeOffer(x)}</b></span>`).join("")}</div>
      <div class="offerButtons">
        <button onclick="openSaleTable('${id}')">Verhandeln</button>
        ${liste.length === 1 ? `<button class="ghost" onclick="handleOfferAccept('${o.id}')">Annehmen</button>` : ""}
        <button class="ghost" onclick="handleOfferReject('${id}')">Ablehnen</button>
      </div>
    </div>`;
  }).join("");
}

function afterOfferAction(result){
  showToast(result.message, result.success && !result.disappointed ? "success" : "info");
  if(result.success) addLogEntry(gameState, result.message);
  renderOfferPanel(gameState);
  renderDealsPanel(gameState);
  renderMarket(gameState);
  refreshSquadViews();
}

function handleOfferAccept(id){ afterOfferAction(acceptIncomingOffer(gameState, id)); }

// Alle Gebote fuer diesen Spieler vom Tisch.
function handleOfferReject(playerId){
  const antworten = getPlayerOffers(playerId).map(o => rejectIncomingOffer(gameState, o.id));
  if(!antworten.length) return;
  afterOfferAction(antworten.find(r => r.disappointed) || antworten[0]);
}
