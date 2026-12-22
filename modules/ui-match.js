// ============================================
// UI-MATCH.JS - Spielbericht: Verlauf, Statistik, Noten
// ============================================
// Zeichnet das Spielfenster. Der Bericht nach dem Abpfiff ist mit und ohne
// Live-Ansicht derselbe; das laufende Spiel steuert ui-live.js.

// Laufendes oder zuletzt gezeigtes Spiel. match: Zustand aus own-match.js,
// solange gespielt wird; queue: noch nicht gezeigte Ereignisse.
let liveState = { timer: null, running: false, match: null, onEnd: null, queue: [], pause: 0, plan: null, pick: null };

const LIVE_EVENT_ICONS = {
  goal: "⚽", yellow: "🟨", yellowRed: "🟥", red: "🟥", injury: "🩹", sub: "🔁",
  chance: "💨", save: "🧤", post: "🥅", block: "🧱", penMiss: "❌", tactic: "📋", formation: "📐",
  half: "⏸", extraTime: "⏱", shootout: "🎯", pens: "🎯", end: "🏁", day: "👀", video: "📺", videoOk: "✅", videoOff: "❌"
};

// {p} Spieler, {k} Torwart, {t} Verein. evt.v waehlt die Variante, damit derselbe Vorfall
// im Bericht genauso heisst wie im Ticker.
const LIVE_EVENT_TEXTS = {
  goal: ["{p} schiebt ein, als wär's Training", "{p} köpft ein, keiner stört ihn", "{p} zieht aus 20 Metern ab. Drin!",
    "{p} steht goldrichtig und drückt ihn rein", "{p} schließt den Konter ab", "Ecke, Gewühl, {p}. Tor!",
    "{p} ins lange Eck. Unhaltbar", "{p} lässt zwei stehen und trifft", "{p} hält einfach den Fuß hin",
    "{p} haut ihn unter die Latte", "{p} lupft. Frech. Drin", "{p} staubt ab"],
  penGoal: ["{p} verwandelt den Elfmeter", "Elfmeter {p}, falsches Eck für den Torwart. Drin", "Elfmeter, {p}, trocken in die Mitte"],
  freeKick: ["{p} zirkelt den Freistoß in den Winkel", "Freistoß {p}, über die Mauer, drin", "{p} nagelt den Freistoß unter die Latte"],
  chance: ["{p} knapp vorbei", "{p} köpft drüber", "{p} ans Außennetz, die Hälfte jubelt schon", "{p} will es zu genau machen. Vorbei",
    "{p} zieht ab, der Ball landet im Oberrang", "{p} rutscht weg, Chance vertan"],
  bigChance: ["{p} allein vorm Tor. Und vorbei!", "{p} muss nur noch einschieben. Drüber", "{p} vergibt aus fünf Metern", "{p} schießt den liegenden Torwart an"],
  save: ["{p} zieht ab, {k} ist unten", "{k} fischt den Schuss von {p} aus dem Eck", "{k} hält gegen {p}", "{p} köpft, {k} kratzt ihn von der Linie",
    "{k} boxt den Schuss von {p} weg", "{p} aus der Drehung, {k} hat ihn"],
  post: ["{p} trifft den Pfosten", "{p} an die Latte. Die wackelt noch", "Pfosten! {p} schlägt die Hände vors Gesicht"],
  block: ["Schuss von {p}, da ist ein Bein dazwischen", "{p} zieht ab, geblockt", "{p} schießt den eigenen Mann an"],
  penMiss: ["{p} jagt den Elfmeter in den Himmel", "{p} setzt den Elfmeter an den Pfosten", "{p} schießt den Elfmeter vorbei"],
  penSave: ["{k} hält den Elfmeter von {p}!", "Elfmeter {p}, {k} ahnt das Eck. Gehalten!"],
  // Wer heute einen guten oder schlechten Tag hat
  goodOpp: ["{t} presst, als gäbe es Freibier", "{t} ist heute hellwach. Das wird unangenehm", "Bei {t} klappt heute sogar die Hacke"],
  badOpp: ["{t} ist heute völlig neben der Spur", "Bei {t} verspringt jeder zweite Ball. Da geht was", "{t} sucht noch den Ball und die eigene Hälfte"],
  goodOwn: ["Bei uns läuft der Ball heute von allein", "Die Jungs sind heute nicht zu halten", "Heute kommt bei uns jeder Pass an"],
  badOwn: ["Bei uns verspringt heute alles", "Unsere Elf schläft noch", "Heute stehen sich unsere Jungs selbst im Weg"],
  videoOk: ["Das Tor zählt", "Zwei Minuten Linien gezogen. Das Tor zählt", "Finger vom Ohr, Zeigefinger zur Mitte. Tor"],
  videoOff: ["Kein Tor. Abseits, eine Schuhspitze", "Kein Tor. Da war eine Hand am Ball", "Zurückgenommen. Foul im Mittelfeld, gefühlt letzte Woche",
    "Kein Tor. Abseits, sagt die Linie"]
};

function describeLiveEvent(evt, m){
  const team = evt.side === "own" ? m.clubName : m.home === m.clubName ? m.away : m.home;
  // Beim Gegner steht der Verein dabei, eigene Spieler kennt man.
  const club = evt.side === "opp" ? ` <span class="liveClub">(${team})</span>` : "";
  const p = evt.player ? `<b>${evt.player}</b>${club}` : team;
  const stand = `${evt.homeScore}:${evt.awayScore}`;
  const satz = art => {
    const liste = LIVE_EVENT_TEXTS[art];
    return capFirst(liste[evt.v % liste.length].replace("{p}", p).replace("{t}", team).replace("{k}", evt.keeper ? `<b>${evt.keeper}</b>` : "der Torwart"));
  };
  switch(evt.type){
    case "goal": return `<b class="num">${stand}</b> · ` + satz(evt.kind === "Elfmeter" ? "penGoal" : evt.kind === "Freistoß" ? "freeKick" : "goal");
    case "chance": return satz(evt.big ? "bigChance" : "chance");
    case "save": case "post": case "block": return satz(evt.type);
    case "penMiss": return satz(evt.saved ? "penSave" : "penMiss");
    case "yellow": return `Gelb für ${p}${evt.count >= YELLOW_CARDS_FOR_BAN ? `. Die ${evt.count}., nächstes Spiel fehlt er` : evt.count ? ` (${evt.count}.)` : ""}`;
    case "yellowRed": return `Gelb-Rot für ${p}`;
    case "red": return `Rot für ${p}`;
    case "injury": return `${p} verletzt raus${evt.duration ? `, fehlt ${chatGames(evt.duration)}` : ""}`;
    case "sub": return evt.pairs.map(x => `<b>${x.in}</b>${x.out ? ` für ${x.out}` : ""}`).join(", ") + club;
    case "tactic": return evt.side === "own" ? `Umstellung: <b>${TACTICS[evt.tactic].label}</b>`
      : `${team} ${evt.tactic === "offensive" ? "wirft alles nach vorn" : evt.tactic === "defensive" ? "stellt sich hinten rein" : "ordnet sich neu"}`;
    case "formation": return `Formation: <b>${evt.formation}</b>`;
    case "half": return `<b>Halbzeit</b> · ${stand}`;
    case "extraTime": return `<b>Verlängerung</b> · ${stand} nach 90 Minuten`;
    case "shootout": return "<b>Elfmeterschießen</b>";
    case "penShot": return `<b class="num">${m.home === m.clubName ? `${evt.ownPens}:${evt.oppPens}` : `${evt.oppPens}:${evt.ownPens}`}</b> · ${p} ${evt.scored ? "trifft" : "vergibt"}`;
    case "pens": return `<b>Elfmeterschießen ${evt.ownPens}:${evt.oppPens}</b> · ${evt.ownPens > evt.oppPens ? "gewonnen" : "verloren"}<br>
      <span class="num">${fmtPenSeq(evt.ownSeq)}</span> ${m.clubName}<br><span class="num">${fmtPenSeq(evt.oppSeq)}</span> ${m.home === m.clubName ? m.away : m.home}`;
    case "end": return `<b>Abpfiff</b> · ${stand}`;
    case "day": return satz((evt.good ? "good" : "bad") + (evt.side === "own" ? "Own" : "Opp"));
    case "video": return `<b>${capFirst(m.video)} prüft</b>`;
    case "videoOk": return satz("videoOk");
    case "videoOff": return `<b class="num">${stand}</b> · ` + satz("videoOff");
  }
  return "";
}

function renderLiveEvent(evt, m){
  const klasse = evt.side ? ` ${evt.side}` : " neutral";
  const gross = evt.type === "goal" ? " goal" : evt.type === "red" || evt.type === "yellowRed" ? " big" : evt.type === "video" ? " video" : "";
  const icon = evt.type === "penShot" ? (evt.scored ? "✅" : "❌") : LIVE_EVENT_ICONS[evt.type] || "•";
  return `<div class="liveEvent${klasse}${gross}"><span class="liveMinute num">${evt.minute}'</span>
    <span class="liveIcon">${icon}</span><span>${describeLiveEvent(evt, m)}</span></div>`;
}

// ---------- Kopf ----------

function renderLiveHead(m){
  const ownIsHome = m.home === m.clubName;
  document.getElementById("liveCompetition").textContent = (m.label || "") + (m.note ? ` · ${m.note}` : "");
  const heim = document.getElementById("liveHome"), gast = document.getElementById("liveAway");
  heim.textContent = m.home; gast.textContent = m.away;
  heim.className = ownIsHome ? "liveTeam own" : "liveTeam";
  gast.className = ownIsHome ? "liveTeam" : "liveTeam own";
}

// Torschuetzen unter dem Ergebnis, je Verein auf seiner Seite. Ein aberkanntes
// Tor steht da, bis der Videobeweis es zuruecknimmt.
function renderLiveGoals(m, events){
  const zaehlt = (e, i) => !e.off || !events.slice(i).some(x => x.type === "videoOff");
  const seite = (side) => {
    const spieler = new Map();
    events.filter((e, i) => e.type === "goal" && e.side === side && zaehlt(e, i)).forEach(e => {
      const name = e.player ? e.player.split(" ").slice(-1)[0] : "Tor";
      spieler.set(name, (spieler.get(name) || []).concat(`${e.minute}'${e.kind === "Elfmeter" ? " (E)" : ""}`));
    });
    return [...spieler].map(([name, min]) => `<span>${name} ${min.join(", ")}</span>`).join("");
  };
  const eigen = seite("own"), fremd = seite("opp"), heim = m.home === m.clubName;
  document.getElementById("liveGoals").innerHTML = eigen || fremd
    ? `<div>${heim ? eigen : fremd}</div><div>${heim ? fremd : eigen}</div>` : "";
}

// ---------- Statistik ----------

// Heimteam links, Gast rechts; der eigene Balken ist golden.
// kurz: nur die drei wichtigsten Zeilen (im Eingriffsfenster).
function renderMatchStats(m, stats, kurz){
  const heim = m.home === m.clubName, o = stats.own, g = stats.opp;
  const zeile = (label, own, opp, text) => {
    const f = text || (x => x);
    const [l, r] = heim ? [own, opp] : [opp, own], anteil = l + r > 0 ? l / (l + r) * 100 : 50;
    return `<div class="statRow"><b class="num">${heim ? f(own, o) : f(opp, g)}</b><span>${label}</span><b class="num">${heim ? f(opp, g) : f(own, o)}</b>
      <div class="statBar"><i class="${heim ? "own" : ""}" style="width:${anteil}%"></i><i class="${heim ? "" : "own"}" style="width:${100 - anteil}%"></i></div></div>`;
  };
  const wichtig = zeile("Ballbesitz", stats.possession, 100 - stats.possession, x => `${x} %`)
    + zeile("Schüsse (aufs Tor)", o.shots, g.shots, (x, s) => `${x} (${s.onTarget})`)
    + zeile("Torerwartung", o.xg, g.xg, x => x.toFixed(1).replace(".", ","));
  return kurz ? wichtig : wichtig + zeile("Ecken", o.corners, g.corners)
    + zeile("Fouls", o.fouls, g.fouls)
    + zeile("Gelb / Rot", o.yellow + o.red * 2, g.yellow + g.red * 2, (x, s) => `${s.yellow} / ${s.red}`);
}

// ---------- Bericht nach dem Abpfiff ----------

// Spieler des Spiels, Noten und die Konferenz (alle anderen Ergebnisse des
// Spieltags samt Tabellenplatz).
function renderMatchExtras(m){
  const teile = [];
  const g = m.grades;
  if(g && g.grades && g.grades.length){
    const motm = g.motm ? `<p class="liveMotm">⭐ Spieler des Spiels: <b>${g.motm.name}</b> (Note ${fmtGrade(g.motm.grade)})</p>` : "";
    const liste = [...g.grades].sort((a, b) => (a.sub ? 1 : 0) - (b.sub ? 1 : 0) || POSITION_ORDER.indexOf(a.pos) - POSITION_ORDER.indexOf(b.pos))
      .map(n => `<span class="gradeChip g${Math.min(6, Math.floor(n.grade))}" title="${n.minutes} Minuten">${n.sub ? "🔁 " : ""}${n.pos} ${n.name.split(" ").slice(-1)[0]} <b class="num">${fmtGrade(n.grade)}</b></span>`).join("");
    teile.push(`${motm}<div class="gradeList">${liste}</div>`);
  }
  if(m.otherResults && m.otherResults.length){
    const zeilen = m.otherResults.map(r => `<div class="confRow"><span>${r.home}</span><b class="num">${r.homeGoals}:${r.awayGoals}</b><span>${r.away}</span></div>`).join("");
    const platz = m.tablePosition ? ` · ${m.clubName} jetzt auf Platz ${m.tablePosition}${m.tableLabel ? ` der ${m.tableLabel}` : ""}${m.tableDelta ? ` (${m.tableDelta > 0 ? "▲" : "▼"}${Math.abs(m.tableDelta)})` : ""}` : "";
    teile.push(`<p class="eyebrow liveHeading">Konferenz${platz}</p><div class="confList">${zeilen}</div>`);
  }
  return teile.join("");
}

// Zeichnet den fertigen Bericht in das Spielfenster.
function renderMatchReport(m){
  const box = document.getElementById("liveBox");
  box.className = "modalBox liveBox report";
  renderLiveHead(m);
  renderLiveGoals(m, m.events);
  document.getElementById("liveScore").textContent = `${m.homeGoals} : ${m.awayGoals}`;
  document.getElementById("liveClock").textContent = m.pens ? `i.E. ${m.pens.home}:${m.pens.away}` : m.extraTime ? "n.V." : "Ende";
  document.getElementById("liveProgress").style.width = "100%";
  document.getElementById("livePanel").innerHTML = "";
  // Einzelne Elfmeter stehen schon in der Zusammenfassung.
  document.getElementById("liveFeed").innerHTML = `<p class="eyebrow liveHeading">Verlauf</p>`
    + m.events.filter(e => e.type !== "penShot" && e.type !== "shootout").map(e => renderLiveEvent(e, m)).join("");
  document.getElementById("liveStats").innerHTML = renderMatchStats(m, m.stats);
  document.getElementById("liveExtras").innerHTML = renderMatchExtras(m);

  const sieg = m.pens ? (m.home === m.clubName) === (m.pens.home > m.pens.away) : null;
  const result = sieg == null ? getResultForClub(m.clubName, m.home, m.away, m.homeGoals, m.awayGoals) : sieg ? "win" : "loss";
  document.getElementById("liveFooter").innerHTML = `
    <span class="badge ${result}">${{ win: "Sieg", draw: "Remis", loss: "Niederlage" }[result]}</span>
    <span class="muted liveSummary">${m.summaryLine || ""}</span>
    <button onclick="closeLiveMatch()">Weiter</button>`;
  document.getElementById("liveBody").scrollTop = 0;
}

// Ohne Live-Ansicht: der fertige Bericht sofort. Beim Vorspulen gibt es
// keinen, nur die Bilanz am Ende.
function presentMatch(bericht){
  if(isBatchRunning()) return;
  liveState.running = true;
  renderMatchReport(bericht);
  document.getElementById("liveOverlay").classList.add("show");
}

// Schliesst das Fenster. Ein noch laufendes Spiel wird vorher zu Ende gespielt.
function closeLiveMatch(){
  if(liveState.match) skipLiveMatch();
  stopLiveTimer();
  liveState.running = false;
  document.getElementById("liveOverlay").classList.remove("show");
}
