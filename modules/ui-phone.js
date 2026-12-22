// ============================================
// UI-PHONE.JS - Trainerhandy: Startseite und Chats
// ============================================
// Auf der Startseite stehen neue Nachrichten und offene Fragen, geantwortet
// wird direkt dort. "Alle Chats" oeffnet die Gespraeche mit allen Kontakten.

const PHONE_VISIBLE = 6;
let openChat = null;

// Buchstaben im Profilbild. Spieler und Scouts zeigen ihre Anfangsbuchstaben.
const PHONE_MARKS = {
  praesident: "P", sportchef: "SC", co: "CO", kapitaen: "C", doc: "+", jugend: "U19", kurve: "", boulevard: "!", berater: "€", ticker: "LIVE"
};

function renderAvatar(m){
  const zeichen = PHONE_MARKS[m.from] != null ? PHONE_MARKS[m.from] : (m.who || "?").slice(0, 2).toUpperCase();
  return `<span class="ava ava-${m.from}" aria-hidden="true">${zeichen}</span>`;
}

function formatCallDay(gs, m){
  const heute = m.season === gs.season && m.day === gs.matchday;
  return heute ? "jetzt" : m.season === gs.season ? `Spieltag ${m.day}` : `Saison ${String(m.season).slice(2)}/${String(m.season + 1).slice(2)}`;
}

function renderAnswers(gs, m){
  if(m.me != null) return `<p class="bubble me">${m.me}</p>${m.back ? `<p class="bubble">${m.back}</p>` : ""}`;
  const wahl = getAskOptions(gs, m);
  return wahl.length ? `<div class="answers">${wahl.map((o, i) => `<button class="ghost" onclick="handleAnswer(${m.id}, ${i})">${o.t}</button>`).join("")}</div>` : "";
}

// Startseite.
function renderPhone(gs){
  const el = document.getElementById("phoneList");
  if(!el) return;
  const liste = getOpenCalls(gs), rest = liste.length - PHONE_VISIBLE;
  el.innerHTML = !liste.length ? `<p class="muted" style="margin:0;">Keiner will was. Genieß es.</p>`
    : liste.slice(0, PHONE_VISIBLE).map(m => `<article class="call">${renderAvatar(m)}<div>
        <p class="callHead"><b>${getCallName(gs, m)}</b><span>${formatCallDay(gs, m)}</span></p>
        <p class="callText">${m.text}</p>${renderAnswers(gs, m)}</div></article>`).join("")
      + (rest > 0 ? `<button class="textBtn" onclick="openPhone()">Noch ${rest} mehr</button>` : "");
}

function handleAnswer(id, nr){
  const m = answerCall(gameState, id, nr);
  if(!m) return;
  // Ist nur ein Fenster aufgegangen, bleibt die Frage stehen.
  if(m.me == null){ closePhone(); return; }
  renderAll(gameState);
  if(openChat) renderPhoneBox();
}

// ---------- Chats ----------

function openPhone(){
  openChat = null;
  renderPhoneBox();
  document.getElementById("phoneOverlay").classList.add("show");
}

function closePhone(){
  openChat = null;
  document.getElementById("phoneOverlay").classList.remove("show");
}

function showChat(key){
  openChat = key;
  renderPhoneBox();
}

function renderPhoneBox(){
  const el = document.getElementById("phoneContent");
  if(openChat){
    const liste = getChatMessages(gameState, openChat), erste = liste[liste.length - 1];
    let tag = "";
    el.innerHTML = `<div class="chatHead"><button class="textBtn" onclick="showChat(null)" aria-label="Zurück">‹ Chats</button><h3>${getCallName(gameState, erste)}</h3></div>
      <div class="thread" id="thread">${liste.map(m => {
        const neu = `${m.season}|${m.day}`, kopf = neu === tag ? "" : `<p class="threadDay">${formatThreadDay(m)}</p>`;
        tag = neu;
        return `${kopf}<p class="bubble">${m.text}</p>${renderAnswers(gameState, m)}`;
      }).join("")}</div>`;
    const t = document.getElementById("thread");
    t.scrollTop = t.scrollHeight;
    return;
  }
  const chats = getChats(gameState);
  el.innerHTML = `<h3 class="chatTitle">Chats</h3>${!chats.length ? `<p class="muted">Noch hat keiner geschrieben.</p>` : chats.map(c => `
    <button class="chatRow" onclick="showChat('${c.key.replace(/'/g, "\\'")}')">${renderAvatar(c.last)}
      <span class="chatText"><b>${getCallName(gameState, c.last)}</b><span>${c.last.back || (c.last.me ? "Du: " + c.last.me : c.last.text)}</span></span>
      ${c.open ? '<i class="chatDot" title="Wartet auf Antwort"></i>' : ""}</button>`).join("")}`;
}

function formatThreadDay(m){
  return `${m.day ? `Spieltag ${m.day}` : "Sommer"} · ${String(m.season).slice(2)}/${String(m.season + 1).slice(2)}`;
}

// ---------- Spruenge aus dem Handy ----------

function openContracts(){
  showPage("profis");
  document.getElementById("contractCard").scrollIntoView({ block: "center" });
}

function openYouth(){
  showPage("jugend");
  document.getElementById("prospectPanel").scrollIntoView({ block: "center" });
}
