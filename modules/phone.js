// ============================================
// PHONE.JS - Trainerhandy
// ============================================
// Wer etwas vom Trainer will, schreibt ihm. Die Saetze stehen in
// phone-lines.js, die Fragen mit ihren Antworten in phone-asks.js. Waehrend
// eines Termins wird gesammelt und danach zugestellt: alles, was eine Antwort
// braucht, dann das Wichtigste bis PHONE_PER_DAY. Mehr liest nach dem Abpfiff
// keiner. Liga-Meldungen, die nicht klingeln, stehen trotzdem im Ticker.

const PHONE_CONTACTS = {
  praesident: "Präsident", sportchef: "Sportchef", co: "Co-Trainer", kapitaen: "Kapitän", doc: "Doc",
  jugend: "Jugendtrainer", scout: "Scout", spieler: "Spieler", kurve: "Kurve", boulevard: "Boulevard",
  berater: "Berater", ticker: "Ticker"
};

let phoneQueue = [];
let phoneHold = 0;

function ensurePhone(gs){
  if(!gs.phone || !Array.isArray(gs.phone.msgs)) gs.phone = { msgs: [], n: 0, used: {}, marks: {} };
  return gs.phone;
}

// ---------- Schreiben ----------

// Satz aus PHONE_LINES. Die Haelfte der Varianten ist nach Gebrauch gesperrt,
// damit sich niemand sofort wiederholt.
function phoneLine(gs, key, werte){
  const liste = PHONE_LINES[key], used = ensurePhone(gs).used, merken = Math.floor(liste.length / 2);
  const gesperrt = used[key] || [];
  const i = randChoice(liste.map((_, n) => n).filter(n => !gesperrt.includes(n)));
  used[key] = merken ? gesperrt.concat(i).slice(-merken) : [];
  return fillLine(liste[i], werte);
}

// Am Satzanfang gross: "Acht Verträge laufen aus", aber "im Sommer acht Mann weg".
function fillLine(satz, werte){
  return satz.replace(/([.!?] )?\{(\w+)\}/g, (_, davor, k, stelle) => {
    const wert = werte && werte[k] != null ? String(werte[k]) : "";
    return davor ? davor + capFirst(wert) : stelle === 0 ? capFirst(wert) : wert;
  }).replace("Mio..", "Mio.");
}

// key: Gruppe in PHONE_LINES. opts: w Gewicht, must immer zustellen,
// ask [Frage, Daten, letzter Spieltag], who Name statt Rolle, id gegen Doppel.
function ring(gs, from, key, werte, opts){
  const o = opts || {};
  putCall(gs, { from, text: phoneLine(gs, key, werte), w: o.w || 50, must: !!(o.must || o.ask), who: o.who || null,
    key: o.id || key, ask: o.ask ? { k: o.ask[0], d: o.ask[1] || {}, bis: o.ask[2] == null ? null : o.ask[2] } : null });
}

// Meldung aus der Liga: fertiger Satz.
function tick(gs, text, w){
  putCall(gs, { from: "ticker", text, w: w || 15, must: false, who: null, key: text, ask: null });
}

function putCall(gs, m){
  Object.assign(m, { season: gs.season, day: gs.matchday });
  if(phoneHold > 0){
    // Dieselbe Meldung vom selben Absender: die juengere gilt.
    phoneQueue = phoneQueue.filter(x => x.key !== m.key || x.from !== m.from || x.who !== m.who);
    phoneQueue.push(m);
  } else storeCall(gs, m, true);
}

function storeCall(gs, m, fresh){
  const ph = ensurePhone(gs);
  const eintrag = { id: ++ph.n, from: m.from, text: m.text, season: m.season, day: m.day };
  if(m.who) eintrag.who = m.who;
  if(m.ask) eintrag.ask = m.ask;
  if(fresh) eintrag.fresh = true;
  ph.msgs.push(eintrag);
  trimCalls(ph);
  return eintrag;
}

// Alte Nachrichten verschwinden, der Ticker zuerst.
function trimCalls(ph){
  const ticker = ph.msgs.filter(m => m.from === "ticker");
  if(ticker.length > PHONE_MAX_TICKER){
    const weg = new Set(ticker.slice(0, ticker.length - PHONE_MAX_TICKER).map(m => m.id));
    ph.msgs = ph.msgs.filter(m => !weg.has(m.id));
  }
  if(ph.msgs.length > PHONE_MAX) ph.msgs = ph.msgs.slice(-PHONE_MAX);
}

// Dieselbe Klage hoechstens alle paar Spieltage. Merkt sich den Tag.
function mayRingAgain(gs, key, abstand){
  const marks = ensurePhone(gs).marks, heute = gs.season * 50 + gs.matchday;
  if(marks[key] != null && heute - marks[key] < abstand) return false;
  marks[key] = heute;
  return true;
}

// ---------- Zustellen ----------

// Alles, was fn meldet, wird gesammelt und am Ende sortiert zugestellt.
function withPhone(fn, max){
  phoneHold++;
  try { return fn(); }
  finally { if(--phoneHold === 0) deliverCalls(gameState, max || PHONE_PER_DAY); }
}

function deliverCalls(gs, max){
  const neu = phoneQueue.filter(m => !m.ask || isAskOpen(gs, m));
  phoneQueue = [];
  if(!gs || !gs.clubName) return;
  const ph = ensurePhone(gs);
  closeOldAsks(gs);
  ph.msgs.forEach(m => { delete m.fresh; });
  neu.sort((a, b) => b.must - a.must || b.w - a.w);
  const raus = [], absender = new Set();
  neu.forEach(m => {
    const wer = m.from + (m.who || "");
    // Je Absender eine Nachricht, ausser sie braucht eine Antwort.
    if(m.must || (raus.length < max && !absender.has(wer))){ raus.push(m); absender.add(wer); }
    else if(m.from === "ticker") storeCall(gs, m, false);
  });
  // Das Wichtigste zuletzt ablegen: Neueste stehen oben.
  raus.reverse().forEach(m => storeCall(gs, m, true));
}

// ---------- Fragen und Antworten ----------

function isAskOpen(gs, m){
  if(!m.ask || m.me != null || m.over) return false;
  if(m.season !== gs.season || (m.ask.bis != null && gs.matchday > m.ask.bis)) return false;
  const def = PHONE_ASKS[m.ask.k];
  return !!def && def.open(gs, m.ask.d);
}

// Liegen gelassen: die Frage verfaellt, manchmal mit Folgen.
function closeOldAsks(gs){
  ensurePhone(gs).msgs.filter(m => m.ask && m.me == null && !m.over && !isAskOpen(gs, m)).forEach(m => {
    m.over = true;
    const def = PHONE_ASKS[m.ask.k];
    if(def && def.miss && def.open(gs, m.ask.d)) def.miss(gs, m.ask.d);
  });
}

function getAskOptions(gs, m){
  return isAskOpen(gs, m) ? PHONE_ASKS[m.ask.k].options(gs, m.ask.d) : [];
}

// tu(gs, d) liefert die Antwort des anderen als Text. "bleibt": Die Frage ist
// damit nicht erledigt (etwa wenn nur ein Fenster aufgeht).
function answerCall(gs, id, nr){
  const m = ensurePhone(gs).msgs.find(x => x.id === id);
  const wahl = m && getAskOptions(gs, m)[nr];
  if(!wahl) return null;
  if(wahl.bleibt){ wahl.tu(gs, m.ask.d); return m; }
  const zurueck = wahl.tu(gs, m.ask.d);
  m.me = wahl.t;
  if(zurueck) m.back = zurueck;
  return m;
}

// Was gerade auf dem Bildschirm steht: neue Nachrichten, darunter Fragen, die
// noch auf Antwort warten.
function getOpenCalls(gs){
  return ensurePhone(gs).msgs.filter(m => m.fresh || isAskOpen(gs, m)).sort((a, b) => !!b.fresh - !!a.fresh || b.id - a.id);
}

function countOpenAsks(gs){
  return ensurePhone(gs).msgs.filter(m => isAskOpen(gs, m)).length;
}

function getCallName(gs, m){
  if(m.who) return m.who;
  if(m.from === "kapitaen"){ const k = getCaptain(gs); if(k) return `${lastName(k.name)} (C)`; }
  return PHONE_CONTACTS[m.from];
}

// Gespraeche fuer die Uebersicht: je Kontakt der letzte Stand, neueste zuerst.
function getChats(gs){
  const chats = new Map();
  ensurePhone(gs).msgs.forEach(m => {
    const key = m.from + "|" + (m.who || "");
    chats.set(key, { key, from: m.from, last: m, open: (chats.get(key) || {}).open || isAskOpen(gs, m) });
  });
  return [...chats.values()].sort((a, b) => b.last.id - a.last.id);
}

function getChatMessages(gs, key){
  return ensurePhone(gs).msgs.filter(m => m.from + "|" + (m.who || "") === key);
}

// ---------- Zahlen und Listen im Gespraechston ----------

const CHAT_NUMBERS = ["null", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];

function capFirst(t){ return t.charAt(0).toUpperCase() + t.slice(1); }

function chatMoney(wert){
  const v = Math.abs(wert);
  // "2,5 Mio.", "14 Mio.", "750.000": ohne Nullen am Ende
  return v >= 999500 ? fmtMoney(v).replace(" €", "").replace(/,?0+(?= Mio)/, m => m[0] === "," ? "" : m).replace(/(,\d)0(?= Mio)/, "$1")
    : (Math.round(v / 1000) * 1000).toLocaleString("de-DE");
}

function chatNumber(n){ return CHAT_NUMBERS[n] || String(n); }

function chatWeeks(n){ return n === 1 ? "eine Woche" : `${chatNumber(n)} Wochen`; }

// "in der 1. Runde", "im Achtelfinale", "in den K.o.-Play-offs"
function inRound(runde){ return `${runde.endsWith("Runde") ? "in der" : runde.endsWith("offs") ? "in den" : "im"} ${runde}`; }

function chatGames(n){ return n === 1 ? "ein Spiel" : `${chatNumber(n)} Spiele`; }

function chatList(teile){
  return teile.length < 2 ? teile.join("") : `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}`;
}

// So nennt ihn die Kabine: Nachname, bei Namensvettern im Verein der ganze Name.
function callName(spieler){
  const name = lastName(spieler.name);
  const doppelt = (gameState.squad || []).concat(gameState.youthSquad || []).some(p => p.id !== spieler.id && lastName(p.name) === name);
  return doppelt ? spieler.name : name;
}

function chatNames(spieler){
  const namen = spieler.map(callName);
  return namen.map((n, i) => namen.indexOf(n) !== namen.lastIndexOf(n) ? spieler[i].name : n);
}
