// ============================================
// NEGOTIATION.JS - Transferverhandlungen
// ============================================
// Die Gegenseite hat eine Schmerzgrenze, die man nicht sieht. Mit dem Verein
// geht es um Abloese, Raten und Beteiligung am Weiterverkauf, danach mit dem
// Spieler um Rolle, Laufzeit und Gehalt. Verkaeufe (offers.js) und Leihen
// (loans.js) nutzen denselben Kern. Alle Grenzen haengen fest an Spieler und
// Transferfenster: Neu laden aendert nichts.

// ---------- Grundlagen ----------

// Zufallszahl 0..1, die fuer dieselben Angaben immer gleich bleibt.
function dealRoll(...teile){
  const text = teile.join("|");
  let h = 2166136261;
  for(let i = 0; i < text.length; i++){ h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function dealBetween(spanne, wurf){
  return spanne[0] + (spanne[1] - spanne[0]) * wurf;
}

function getFeeStep(betrag){
  return betrag < 500000 ? 10000 : betrag < 1000000 ? 25000 : betrag < 2000000 ? 50000
    : betrag < 10000000 ? 100000 : betrag < 40000000 ? 200000 : 500000;
}

// richtung: 1 aufrunden, -1 abrunden, sonst kaufmaennisch
function roundFee(betrag, richtung){
  const schritt = getFeeStep(betrag), x = betrag / schritt;
  return Math.max(0, richtung > 0 ? Math.ceil(x - 1e-6) : richtung < 0 ? Math.floor(x + 1e-6) : Math.round(x)) * schritt;
}

// Vereinsdaten und Transferfenster einmal je Spieltag sammeln: Liste und
// Sortierung des Marktes fragen sie fuer Tausende Spieler ab.
let dealFacts = { gs: null, key: null, map: null, fenster: 1 };

function getDealFacts(gs){
  const key = gs.season + "|" + gs.matchday + "|" + gs.division + "|" + gs.clubName;
  if(dealFacts.gs !== gs || dealFacts.key !== key){
    ensureLeaguePools(gs);
    const map = new Map();
    const eintragen = (c, division) => map.set(c.name, { name: c.name, strength: c.strength, division, tier: division ? "div" + division : "ausland",
      profile: c.profile && CLUB_PROFILES[c.profile] ? c.profile : getDefaultClubProfile(c.name, c.strength),
      derby: !!getDerby(gs.clubName, c.name) });
    EURO_CLUBS.forEach(c => eintragen(c, null));
    gs.leaguePools.forEach((pool, i) => pool.forEach(c => eintragen(c, i + 1)));
    dealFacts = { gs, key, map, fenster: gs.matchday + 1 <= getTransferWindows(gs)[0][1] ? 1 : 2 };
  }
  return dealFacts;
}

// 1 Sommer, 2 Winter
function getWindowNumber(gs){
  return getDealFacts(gs).fenster;
}

function getWindowKey(gs){
  return gs.season + "-" + getWindowNumber(gs);
}

function getClubFacts(gs, name){
  return getDealFacts(gs).map.get(name) || { name, strength: 60, division: null, tier: "ausland", profile: "solide", derby: false };
}

// ---------- Kern ----------

// Eine Runde am Verhandlungstisch.
// t: { ask, limit, patience, round, best } — Position und Schmerzgrenze der
// Gegenseite. wert: unser Vorschlag, alles als Gegenwert in derselben Einheit.
// dir: 1 wir kaufen (sie gehen herunter), -1 wir verkaufen (sie gehen hoch).
// Ergebnis: "ja", "nein" (es geht weiter) oder "aus".
function haggle(t, wert, dir, letztes){
  const spanne = Math.max(1, dir * (t.ask - t.limit));
  const lage = dir * (wert - t.limit) / spanne;       // 0 = Schmerzgrenze, 1 = ihre Forderung
  const fehlt = dir * (t.limit - wert) / t.limit;     // Anteil, der bis zur Grenze fehlt
  t.round = (t.round || 0) + 1;
  const schwelle = letztes ? 0 : DEAL_ACCEPT[Math.min(t.round, DEAL_ACCEPT.length) - 1];
  if(lage >= Math.min(schwelle, 0.999)) return { status: "ja", fehlt };
  if(letztes) return { status: "aus", fehlt };

  const stur = t.best != null && dir * (wert - t.best) <= 0;
  if(!stur) t.best = wert;
  t.patience -= fehlt > DEAL_INSULT ? 2 : 1;
  if(t.patience <= 0) return { status: "aus", fehlt, stur };
  const schritt = stur || fehlt > DEAL_FAR ? 0
    : fehlt <= 0 ? DEAL_STEPS[0] : fehlt <= DEAL_NEAR ? DEAL_STEPS[1] : DEAL_STEPS[2];
  t.ask -= dir * spanne * schritt;
  return { status: "nein", fehlt, stur };
}

function getShareWeight(player){
  return DEAL_SHARE_WEIGHTS.find(s => player.age <= s.maxAge).w;
}

// Was ein Paket { fee, rates, share } dem anderen Verein wert ist bzw. kostet.
function getDealWorth(gs, player, club, paket){
  const profil = DEAL_PROFILES[getClubFacts(gs, club).profile];
  return paket.fee * (1 - DEAL_RATE_DISCOUNT[paket.rates] * profil.cash)
    + player.value * getShareWeight(player) * profil.share * paket.share / 100;
}

// Umkehrung: Abloese, die bei diesen Raten und dieser Beteiligung den Wert ergibt.
function getDealFee(gs, player, club, wert, paket, richtung){
  const profil = DEAL_PROFILES[getClubFacts(gs, club).profile];
  const beteiligung = player.value * getShareWeight(player) * profil.share * paket.share / 100;
  return roundFee(Math.max(0, wert - beteiligung) / (1 - DEAL_RATE_DISCOUNT[paket.rates] * profil.cash), richtung);
}

// ---------- Position der Gegenseite ----------

function getClubStance(gs, player){
  const verein = getClubFacts(gs, player.clubName), profil = DEAL_PROFILES[verein.profile];
  const fenster = getWindowKey(gs);
  let faktor = DEAL_LIMIT_BASE + (dealRoll(player.id, fenster, "grenze") * 2 - 1) * DEAL_LIMIT_SPREAD + profil.limit
    + Math.max(-DEAL_STAR_MAX, Math.min(DEAL_STAR_MAX, player.strength - verein.strength)) * DEAL_STAR_WEIGHT;
  if(!player.transferListed) faktor += DEAL_UNLISTED;
  if(verein.derby) faktor += DEAL_DERBY;
  else if(verein.division && verein.division === gs.division) faktor += DEAL_SAME_LEAGUE;
  faktor *= DEAL_CONTRACT_FACTOR[Math.max(0, Math.min(5, getContractYears(player)))];
  if(isContractExpiring(player) && getWindowNumber(gs) === 2) faktor *= DEAL_WINTER_EXPIRING;
  // Wer seinem alten Trainer folgen will, draengt auf den Wechsel.
  if(isFollower(gs, player)) faktor *= 1 - FOLLOW_FEE_DISCOUNT;
  const limit = player.value * faktor;
  return { limit, ask: roundFee(limit * (1 + dealBetween(DEAL_MARKUP, dealRoll(player.id, fenster, "aufschlag"))), 1),
    patience: DEAL_PATIENCE + profil.patience };
}

function getWishYears(player){
  return player.age >= 32 ? 2 : player.age >= 30 || player.age <= 23 ? 3 : 4;
}

// Rolle, die er sich ausrechnet: Vergleich mit der Startelf auf seiner Position.
function getWishRole(gs, player){
  const elf = getStartingXI(gs.squad, gs.matchday + 1);
  const gleiche = elf.filter(p => p.pos === player.pos);
  const latte = gleiche.length ? Math.min(...gleiche.map(p => p.strength))
    : elf.reduce((s, p) => s + p.strength, 0) / Math.max(1, elf.length) - 3;
  if(player.strength >= latte) return "stamm";
  return player.age <= ROLE_TALENT_AGE ? "talent" : "rotation";
}

// Gehaltswunsch als Faktor auf das uebliche Gehalt.
function getTermsStance(gs, player){
  const wurf = dealRoll(player.id, getWindowKey(gs), "gehalt");
  let ask = TERMS_FREE;
  if(player.clubName){
    const niveau = gs.clubStature != null ? gs.clubStature : getOwnClubStrength(gs);
    ask = TERMS_BASE + Math.max(TERMS_STEP_LIMITS[0], Math.min(TERMS_STEP_LIMITS[1],
      (getClubFacts(gs, player.clubName).strength - niveau) * TERMS_STEP_WEIGHT));
    if(!player.transferListed) ask += TERMS_UNLISTED;
  }
  ask = Math.round((ask + (wurf * 2 - 1) * TERMS_SPREAD) * 100) / 100;
  return { ask, limit: ask - dealBetween(TERMS_MARGIN, dealRoll(player.id, getWindowKey(gs), "spielraum")) };
}

function getTermsSalary(player, faktor){
  return Math.round(calculatePlayerSalary(player.strength, player.age) * faktor);
}

// Wie Rolle und Laufzeit auf seinen Gehaltswunsch wirken (positiv: kommt billiger).
function getTermsBonus(player, wunsch, rolle, jahre){
  const stufen = DEAL_ROLES[rolle].rank - DEAL_ROLES[wunsch.role].rank;
  const rollenBonus = stufen > 0 ? stufen * ROLE_BONUS : stufen * ROLE_MALUS;
  let laufzeit;
  if(player.age >= 30) laufzeit = jahre < wunsch.years ? (jahre - wunsch.years) * 0.05 : (jahre - wunsch.years) * 0.02;
  else if(player.age <= 23) laufzeit = -Math.max(0, jahre - 3) * 0.03;
  else laufzeit = -Math.max(0, 3 - jahre) * 0.03;
  return rollenBonus + laufzeit;
}

// ---------- Gespraeche ----------

// Abgebrochene Gespraeche bleiben bis zum naechsten Transferfenster gesperrt.
function ensureTalks(gs){
  const key = getWindowKey(gs);
  if(!gs.talks || gs.talks.key !== key) gs.talks = { key, list: {} };
  return gs.talks.list;
}

function getTalk(gs, playerId, art){
  return ensureTalks(gs)[(art || "kauf") + ":" + playerId] || null;
}

// Es wurde schon geboten, nicht nur hineingeschaut.
function isTalkActive(t){
  return !!t && t.phase !== "aus" && !!(t.last || t.lastTerms);
}

function isTalkBroken(gs, playerId){
  return ["kauf", "leihe"].some(art => (getTalk(gs, playerId, art) || {}).phase === "aus");
}

function getTalkBlock(gs, player){
  const fenster = checkTransferWindow(gs);
  if(!fenster.open) return fenster.message + ".";
  if(isTalkBroken(gs, player.id)) return "Die Gespräche sind geplatzt.";
  if(gs.squad.length >= MAX_SQUAD_SIZE) return `Kader voll (${MAX_SQUAD_SIZE} Spieler).`;
  if(!isWillingToJoin(gs, player)) return `${player.name} hat kein Interesse.`;
  return null;
}

const DEAL_LINES = {
  // Verein, der abgibt
  start: ["{f}, dann können wir reden.", "Ihr seid nicht die Einzigen, die anrufen. {f}.", "{f}. Und kommt mir nicht mit Kleingeld.", "Kurz und schmerzlos: {f}."],
  startUnlisted: ["Er steht nicht zum Verkauf. Es sei denn, ihr zahlt {f}.", "Den geben wir eigentlich nicht her. Eigentlich.", "{f}. Sonst bleibt er, wo er ist.", "{name}? Da müsst ihr tief in die Tasche greifen. {f}."],
  startExpiring: ["Im Sommer ist er weg, das wisst ihr so gut wie wir. {f}.", "Lieber jetzt ein bisschen was als im Sommer gar nichts. {f}.", "Sein Vertrag läuft aus. {f}, und wir sind uns schnell einig."],
  startDerby: ["Ausgerechnet ihr. {f}, und keinen Cent weniger.", "Wenn die Kurve das erfährt, brennt hier der Baum. {f}.", "An euch? Nur mit Schmerzensgeld. {f}."],
  startFollower: ["Er redet nur noch von seinem alten Trainer. {f}, dann habt ihr ihn.", "Er sitzt auf gepackten Koffern. {f}."],
  insult: ["Für das Geld bekommt ihr unseren Zeugwart.", "Seid ihr in der Zeile verrutscht?", "Guter Witz. Und jetzt im Ernst: {f}.", "Dafür gehe ich nicht mal ans Telefon."],
  low: ["Damit finde ich keinen Nachfolger. {f}.", "Da fehlt noch einiges. {f}.", "Nein. {f}.", "So weit komme ich euch nicht entgegen. {f}."],
  near: ["Wir nähern uns. {f}.", "Legt noch was drauf. {f}, und wir haben was.", "Nicht mehr weit weg. {f}.", "Das kann ich dem Vorstand fast verkaufen. {f}."],
  greedy: ["Klingt schon besser. {f}, und er packt.", "Gefällt mir. {f} gefällt mir mehr.", "Fast. {f}, mein letztes Entgegenkommen."],
  same: ["Das hattet ihr schon.", "Gleiche Zahl, gleiche Antwort.", "Ihr müsst euch auch mal bewegen."],
  rival: ["{rival} hat gerade angerufen. {f}, sonst geht er dorthin.", "Zu langsam. {rival} ist eingestiegen: {f}.", "{rival} sitzt nebenan. {f}, und ich schicke sie heim."],
  yes: ["Abgemacht. Jetzt müsst ihr nur noch ihn überzeugen.", "Deal. Das Fax ist unterwegs.", "Einverstanden. Passt mir gut auf ihn auf."],
  out: ["Das war’s. Er bleibt.", "Schluss. Wir planen mit ihm.", "Ihr stehlt uns die Zeit."],
  outFinal: ["Letztes Angebot? Dann war’s das.", "Dann eben nicht.", "Zu wenig. Gute Heimreise."],
  // Spieler
  termsStamm: ["Ich komme, um zu spielen.", "Ich will auf den Platz, nicht auf die Bank.", "Sagt mir, dass ich spiele, und wir werden uns einig."],
  termsRotation: ["Konkurrenz schreckt mich nicht. Das Geld muss trotzdem stimmen.", "Ich kämpfe mich rein. Was zahlt ihr?"],
  termsTalent: ["Ich will lernen. Und irgendwann spielen.", "Mein Vater meint, ich soll es machen."],
  termsUp: ["{wir}? Da muss ich nicht lange überlegen.", "Auf so einen Anruf habe ich gewartet."],
  termsDown: ["Für mich ist das ein Schritt zurück. Das kostet.", "Sportlich reizt es mich nicht. Überzeugt mich."],
  termsFollower: ["Trainer! Wo soll ich unterschreiben?", "Mit dir jederzeit, Trainer."],
  termsFree: ["Kein Verein, kein Stress. Was bietet ihr?", "Ich halte mich seit Wochen allein fit. Macht mir ein Angebot."],
  termsLow: ["Dafür packe ich keine Koffer.", "Da verdiene ich jetzt schon mehr.", "Mein Berater lacht gerade."],
  termsNear: ["Fast. Ein bisschen was geht noch.", "Nicht schlecht. Noch einen Schritt."],
  termsRole: ["Auf der Bank sitzen kann ich auch zu Hause.", "Ersatzmann? Da habt ihr den Falschen angerufen."],
  termsShort: ["So kurz? Ich habe Familie.", "In meinem Alter unterschreibt man nicht für ein Jahr."],
  termsLong: ["So lange binde ich mich nicht.", "In vier Jahren will ich woanders sein."],
  termsSame: ["Das habe ich schon gehört.", "Neu wäre besser."],
  termsOut: ["Ich bleibe, wo ich bin.", "Mein Telefon klingelt auch woanders.", "Schade. Das wird nichts mit uns."],
  // Verein, der einen unserer Spieler will
  offer: ["{f} für {name}. Was sagt ihr?", "Unser Trainer will {name} unbedingt. {f}.", "{f}, und wir machen das heute noch klar."],
  offerAsked: ["Ihr wollt ihn loswerden, wir haben Platz. {f}.", "Für {f} nehmen wir ihn euch ab.", "Wir haben gehört, er darf gehen. {f}."],
  offerPoach: ["Talente wie {name} gehören auf die große Bühne. {f}.", "Bei uns wird er Weltklasse. {f}."],
  offerInsult: ["Wir wollen den Spieler, nicht euer Stadion.", "Bei der Zahl legt bei uns der Vorstand auf.", "Habt ihr euch vertippt?"],
  offerLow: ["Zu viel. {f}, mehr ist nicht drin.", "Da müssen wir erst selbst verkaufen. {f}.", "Nein. {f}."],
  offerNear: ["Gut, {f}. Aber dann ist Schluss.", "Wir gehen auf {f}.", "Ihr seid harte Hunde. {f}."],
  offerSame: ["Das hatten wir schon.", "Ihr müsst euch auch bewegen."],
  offerOut: ["Dann holen wir einen anderen.", "Zu teuer. Viel Glück noch."],
  // Verein, der verleiht
  loanYoung: ["Er braucht Spiele. Bei uns kriegt er sie nicht.", "Ein Jahr bei euch täte ihm gut.", "Setzt ihn ein, dann reden wir gern."],
  loan: ["Kommt drauf an, wer sein Gehalt zahlt.", "Verleihen? Umsonst sicher nicht."],
  loanLow: ["Wir sind keine Autovermietung.", "Dafür trainiert er lieber bei uns weiter.", "Da legt ihr noch was drauf."],
  loanNear: ["Fast. {f}, und er sitzt im Zug.", "Noch ein Stück. {f}."],
  loanYes: ["Bringt ihn uns heil zurück.", "Abgemacht. Und lasst ihn spielen."],
  loanOut: ["Dann bleibt er hier.", "Vergesst es."]
};

function sayDeal(t, gruppe, werte){
  const neue = DEAL_LINES[gruppe].filter(z => z !== t.line);
  const auswahl = neue.length ? neue : DEAL_LINES[gruppe];
  t.line = auswahl[Math.floor(dealRoll(t.seed, t.round || 0, gruppe) * auswahl.length)];
  t.say = t.line.replace(/\{(\w+)\}/g, (_, k) => werte && werte[k] != null ? werte[k] : "");
  return t.say;
}

function startTalk(gs, playerId){
  const player = getPoolPlayer(gs.pool, playerId);
  if(!player) return null;
  const vorhanden = getTalk(gs, playerId);
  if(vorhanden) return vorhanden;
  const t = { id: playerId, seed: playerId + getWindowKey(gs), round: 0 };
  ensureTalks(gs)["kauf:" + playerId] = t;
  if(!player.clubName){
    // Vereinslos: nur Handgeld, gleich zum Spieler.
    openTerms(gs, player, t, { fee: getSigningBonus(player), rates: 1, share: 0 });
    return t;
  }
  Object.assign(t, { phase: "verein" }, getClubStance(gs, player));
  sayDeal(t, isFollower(gs, player) ? "startFollower" : getClubFacts(gs, player.clubName).derby ? "startDerby"
    : isContractExpiring(player) ? "startExpiring" : player.transferListed ? "start" : "startUnlisted",
    { f: fmtMoney(t.ask), name: lastName(player.name) });
  return t;
}

// Reicht das Geld fuer die erste Rate, und ist fuer weitere Raten noch Luft?
function getPaymentBlock(gs, paket){
  const plan = splitFee(paket.fee, paket.rates);
  if(plan[0] > gs.budget) return `Budget reicht nicht (${fmtMoney(plan[0])}).`;
  const spaeter = paket.fee - plan[0];
  if(spaeter > 0 && spaeter > getInstalmentRoom(gs)) return `Der Vorstand trägt höchstens noch ${fmtMoney(getInstalmentRoom(gs))} an Raten mit.`;
  return null;
}

// Gebot an den Verein. paket: { fee, rates, share }
function bidForPlayer(gs, playerId, paket, letztes){
  const player = getPoolPlayer(gs.pool, playerId), t = getTalk(gs, playerId);
  if(!player || !t || t.phase !== "verein") return { success: false, message: "Kein offenes Gespräch." };
  const sperre = getTalkBlock(gs, player) || getPaymentBlock(gs, paket);
  if(sperre) return { success: false, message: sperre };

  const r = haggle(t, getDealWorth(gs, player, player.clubName, paket), 1, letztes);
  t.last = Object.assign({}, paket);
  if(r.status === "ja"){
    sayDeal(t, "yes");
    t.clubSay = t.say;
    openTerms(gs, player, t, Object.assign({}, paket));
  } else if(r.status === "aus"){
    t.phase = "aus";
    sayDeal(t, letztes ? "outFinal" : "out");
  } else {
    const rivale = callRival(gs, player, t);
    const werte = { f: fmtMoney(getDealFee(gs, player, player.clubName, t.ask, paket, 1)), rival: rivale };
    // Knapp an der Grenze klingt er immer gleich, sonst waere der Ton ein Verrat.
    sayDeal(t, rivale ? "rival" : r.stur ? "same" : r.fehlt > DEAL_FAR ? "insult" : r.fehlt > DEAL_NEAR ? "low"
      : r.fehlt > -0.03 ? "near" : "greedy", werte);
  }
  return { success: true, status: r.status, say: t.say };
}

// Ein anderer Verein steigt ein: Der Preis steigt, und wer zoegert, verliert ihn.
function callRival(gs, player, t){
  if(t.rival || t.round < 2 || !player.transferListed) return null;
  const wurf = z => dealRoll(player.id, getWindowKey(gs), z);
  if(wurf("mitbieter") >= DEAL_RIVAL_CHANCE) return null;
  const vereine = [...getDealFacts(gs).map.values()].filter(c => c.name !== gs.clubName && c.name !== player.clubName
    && c.strength >= player.strength - 4 && c.strength <= player.strength + 8);
  if(!vereine.length) return null;
  t.rival = vereine[Math.floor(wurf("welcher") * vereine.length)].name;
  t.limit *= dealBetween(DEAL_RIVAL_RAISE, wurf("hoeher"));
  t.ask = Math.max(t.ask, roundFee(t.limit * 1.06, 1));
  return t.rival;
}

// Einmal je Spieltag: Mitbieter schlagen zu, wenn wir nicht fertig werden, und
// mit dem Transferfenster schliesst auch der Verhandlungstisch.
function advanceTalks(gs){
  const weg = [];
  if(!isTransferWindowOpen(gs.matchday + 1)){
    Object.values(gs.talks ? gs.talks.list : {}).filter(t => t.phase === "spieler" && isTalkActive(t)).forEach(t => {
      const player = getPoolPlayer(gs.pool, t.id);
      if(player) weg.push({ player, club: null });
    });
    gs.talks = null;
    return weg;
  }
  Object.values(ensureTalks(gs)).forEach(t => {
    if(!t.rival || t.phase === "aus") return;
    const player = getPoolPlayer(gs.pool, t.id);
    if(!player || dealRoll(t.id, gs.season, gs.matchday, "weg") >= DEAL_RIVAL_SIGNS) return;
    addNews(gs, `${player.name} (${player.pos}, ${Math.round(player.strength)}) wechselt von ${player.clubName} zu ${t.rival}.`, "💼");
    payOutSellOnRight(gs, player, roundFee(t.limit), t.rival);
    Object.assign(player, { clubName: t.rival, clubTier: getClubFacts(gs, t.rival).tier, transferListed: false, contractYears: 4 });
    weg.push({ player, club: t.rival });
    t.phase = "aus";
  });
  return weg;
}

// ---------- Gespraech mit dem Spieler ----------

function openTerms(gs, player, t, paket){
  const s = getTermsStance(gs, player);
  const wunsch = { role: getWishRole(gs, player), years: getWishYears(player) };
  // In Tausendsteln, damit der Kern dieselbe Rechnung nutzen kann.
  Object.assign(t, { phase: "spieler", deal: paket, wish: wunsch,
    terms: { ask: s.ask * 1000, limit: s.limit * 1000, patience: TERMS_PATIENCE, round: 0 } });
  const niveau = gs.clubStature != null ? gs.clubStature : getOwnClubStrength(gs);
  const abstand = player.clubName ? getClubFacts(gs, player.clubName).strength - niveau : 0;
  sayDeal(t, isFollower(gs, player) ? "termsFollower" : !player.clubName ? "termsFree" : abstand >= 5 ? "termsDown" : abstand <= -5 ? "termsUp"
    : wunsch.role === "stamm" ? "termsStamm" : wunsch.role === "talent" ? "termsTalent" : "termsRotation", { wir: gs.clubName });
}

// Gehalt, das er bei dieser Rolle und Laufzeit gerade verlangt (Faktor).
function getTermsAsk(t, player, rolle, jahre){
  return Math.max(0.6, Math.ceil(t.terms.ask / 10 - getTermsBonus(player, t.wish, rolle, jahre) * 100 - 1e-6) / 100);
}

// vertrag: { role, years, factor }
function offerTerms(gs, playerId, vertrag, letztes){
  const player = getPoolPlayer(gs.pool, playerId), t = getTalk(gs, playerId);
  if(!player || !t || t.phase !== "spieler") return { success: false, message: "Kein offenes Gespräch." };
  const gehalt = getTermsSalary(player, vertrag.factor);
  const sperre = getTalkBlock(gs, player) || getPaymentBlock(gs, t.deal)
    || (gehalt > getSalaryRoom(gs) ? `Gehaltsrahmen: Frei sind ${fmtMoney(Math.max(0, getSalaryRoom(gs)))}.` : null);
  if(sperre) return { success: false, message: sperre };

  const r = haggle(t.terms, (vertrag.factor + getTermsBonus(player, t.wish, vertrag.role, vertrag.years)) * 1000, 1, letztes);
  t.round = (t.round || 0) + 1;
  t.lastTerms = Object.assign({}, vertrag);
  if(r.status === "aus"){
    t.phase = "aus";
    sayDeal(t, "termsOut");
  } else if(r.status === "nein"){
    const rang = x => DEAL_ROLES[x].rank;
    sayDeal(t, r.stur ? "termsSame" : r.fehlt <= 0.02 ? "termsNear" : rang(vertrag.role) < rang(t.wish.role) ? "termsRole"
      : player.age >= 30 && vertrag.years < t.wish.years ? "termsShort" : player.age <= 23 && vertrag.years > 3 ? "termsLong" : "termsLow");
  }
  return { success: true, status: r.status, say: t.say,
    deal: r.status === "ja" ? Object.assign({}, t.deal, vertrag) : null };
}

// ---------- Zugesagte Rolle ----------

// Nach jedem eigenen Spiel: Einsatzzeit gegen das Versprechen halten.
function trackPromise(gs, player, minuten){
  const z = player.promise;
  if(!z || z.broken) return;
  z.games = (z.games || 0) + 1;
  z.load = (z.load || 0) + Math.min(1, (minuten || 0) / 90);
  const rolle = DEAL_ROLES[z.role];
  if(z.games < PROMISE_MIN_GAMES || z.load / z.games >= rolle.share * PROMISE_TOLERANCE) return;
  z.broken = true;
  setMorale(player, getMorale(player) - PROMISE_BROKEN_MORALE);
  addLogEntry(gs, `🗣️ ${player.name}: „${z.role === "stamm" ? "Mir wurde ein Stammplatz versprochen." : "So war das nicht abgemacht."}“`, "loss");
}

function getPromiseMoraleDelta(player, delta){
  const z = player.promise;
  return z && !z.broken && delta < 0 ? delta * DEAL_ROLES[z.role].morale : delta;
}

// ---------- Raten und Beteiligungen ----------

function ensureTransferBook(gs){
  if(!gs.transferBook) gs.transferBook = { payments: [], rights: [] };
  return gs.transferBook;
}

function splitFee(fee, rates){
  const teile = DEAL_RATE_PLANS[rates].map(x => Math.round(fee * x / 10000) * 10000);
  teile[0] = fee - teile.slice(1).reduce((s, x) => s + x, 0);
  return teile;
}

// Offene Raten, die wir noch zahlen muessen.
function getOpenInstalments(gs){
  return ensureTransferBook(gs).payments.filter(z => z.dir < 0).reduce((s, z) => s + z.amount, 0);
}

function getInstalmentRoom(gs){
  return Math.max(0, Math.round((getUsualTransferBudget(gs) * DEAL_DEBT_SHARE - getOpenInstalments(gs)) / 50000) * 50000);
}

// Abloese buchen: erste Rate sofort, der Rest zu den Saisonenden.
// dir: -1 wir zahlen, 1 wir bekommen
function bookFee(gs, dir, player, club, fee, rates){
  splitFee(fee, rates).forEach((betrag, i) => {
    if(i === 0) gs.budget = addToBudget(gs.budget, dir * betrag);
    else ensureTransferBook(gs).payments.push({ dir, name: player.name, club, amount: betrag, season: gs.season + i - 1 });
  });
}

function settleInstalments(gs){
  const buch = ensureTransferBook(gs), faellig = buch.payments.filter(z => z.season <= gs.season);
  buch.payments = buch.payments.filter(z => z.season > gs.season);
  faellig.forEach(z => { gs.budget = addToBudget(gs.budget, z.dir * z.amount); });
  return faellig;
}

// Abloesefrei weg, zurueckgeholt, Karriere vorbei: Die Beteiligung ist nichts mehr wert.
function dropSellOnRight(gs, playerId){
  const buch = ensureTransferBook(gs);
  buch.rights = buch.rights.filter(r => r.playerId !== playerId);
}

// Der neue Verein verkauft ihn weiter: unser Anteil.
function payOutSellOnRight(gs, player, fee, neuerVerein){
  const recht = ensureTransferBook(gs).rights.find(r => r.playerId === player.id);
  if(!recht) return 0;
  const anteil = Math.round(fee * recht.pct / 100 / 10000) * 10000;
  gs.budget = addToBudget(gs.budget, anteil);
  gs.seasonTransferIn = (gs.seasonTransferIn || 0) + anteil;
  dropSellOnRight(gs, player.id);
  const text = `💸 ${player.name} wechselt für ${fmtMoney(fee)} zu ${neuerVerein}. ${recht.pct} % gehören uns: ${fmtMoney(anteil)}.`;
  addLogEntry(gs, text, "win", true);
  showToast(text, "success");
  return anteil;
}

// Zu Beginn jedes Transferfensters: Werden Spieler weiterverkauft, an denen
// wir noch Anteile halten?
function resolveSellOnRights(gs){
  const sommer = getWindowNumber(gs) === 1;
  [...ensureTransferBook(gs).rights].forEach(r => {
    const p = getPoolPlayer(gs.pool, r.playerId);
    if(!p || p.clubName !== r.club){
      dropSellOnRight(gs, r.playerId);
      addLogEntry(gs, `📄 Beteiligung an ${r.name} verfallen${p ? ": ablösefrei gewechselt" : ""}.`);
      return;
    }
    let chance = RESALE_CHANCE[sommer ? 0 : 1];
    if(p.value >= r.value * 1.5) chance *= RESALE_GROWTH_FACTOR;
    if(p.age >= 30) chance *= 0.4;
    if(Math.random() >= chance) return;
    const ziele = [...getDealFacts(gs).map.values()].filter(c => c.name !== gs.clubName && c.name !== p.clubName
      && c.strength >= p.strength - 4 && c.strength <= p.strength + 10);
    if(ziele.length) moveBetweenClubs(gs, p, randChoice(ziele));
  });
}

// Wechsel zwischen zwei anderen Vereinen, mit Meldung.
function moveBetweenClubs(gs, player, ziel){
  const fee = roundFee(player.value * randFloat(1.0, 1.5));
  addNews(gs, `${player.name} (${player.pos}, ${Math.round(player.strength)}) wechselt für ${fmtMoney(fee)} von ${player.clubName} zu ${ziel.name}.`, "💼");
  payOutSellOnRight(gs, player, fee, ziel.name);
  Object.assign(player, { clubName: ziel.name, clubTier: ziel.tier, transferListed: false });
}

// Neuer Verein: Raten und Beteiligungen bleiben beim alten.
function resetTransferBook(gs){
  gs.transferBook = null;
  gs.talks = null;
}
