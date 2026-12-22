// Anzeige: Gehalt im Kopf, Spielplan mit Pokal, Scouts, Markt, Positionswarnung, Tabs.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const roh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...roh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const vc=new VirtualConsole(); vc.on("jsdomError",()=>{});
const dom=new JSDOM(roh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:vc});
const w=dom.window, $=id=>w.document.getElementById(id);
const errors=[]; w.addEventListener("error",e=>errors.push(e.message));
w.eval(mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")+"\nwindow.K={TABS,STATS_PAGES,SCOUT_REGIONS};");
let fails=0;
function check(l,fn){ let r; try{ r=fn(); }catch(e){ r=e.message; } const ok=r===true; console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok) fails++; }
$("clubSelect").value="VfB Stuttgart"; w.startCareer();
const gs=w.gameState; gs.liveMatches=false; gs.pressConferences=false;

console.log("--- Geld ---");
check("Beträge in deutscher Schreibweise", () => {
  const soll={6550000:"6,55 Mio. €",40170000:"40,2 Mio. €",204000000:"204 Mio. €",290000:"290 Tsd. €","-5000000":"−5,00 Mio. €"};
  const falsch=Object.entries(soll).filter(([v,t])=>w.fmtMoney(+v)!==t).map(([v])=>`${v}: ${w.fmtMoney(+v)}`);
  return falsch.length ? falsch.join(" | ") : true;
});
check("Kopf zeigt das Gehalt samt Jugend", () => {
  while(gs.youthSquad.length<8) w.addToYouthSquad(gs, w.genYouthPlayer(78,"ZM"));
  w.renderHeader(gs); const soll=w.fmtMoney(w.getMatchdaySalaryCost(gs.squad,gs.youthSquad));
  return $("headerChips").textContent.includes(soll) ? true : `${soll} fehlt`;
});
check("Verkauf am Verhandlungstisch zählt in die Transferbilanz", () => {
  const p=gs.squad[gs.squad.length-1], vorher=gs.seasonTransferIn||0;
  w.showPlayerDetail(p.id); w.openSaleTable(p.id); w.handleOfferAround(); w.dealSubmit(false, true);
  return !gs.squad.includes(p) && gs.seasonTransferIn>vorher ? true : "nicht gezählt";
});

console.log("--- Aufstellung ---");
// Nur Innenverteidiger und Torhueter: unabhaengig vom zufaelligen Kader fehlt der Stuermer.
function ohneStuermer(fn){
  const sicher=gs.squad.map(p=>[p,p.pos,p.altPos,p.attributes]); const iv=gs.squad.find(p=>p.pos==="IV");
  gs.squad.forEach(p=>{ if(p.pos!=="TW") Object.assign(p,{pos:"IV",altPos:[],attributes:JSON.parse(JSON.stringify(iv.attributes))}); });
  try{ return fn(); } finally{ sicher.forEach(([p,pos,alt,attr])=>Object.assign(p,{pos,altPos:alt,attributes:attr})); }
}
check("Fehlender Stürmer wird im Kader gemeldet", () => ohneStuermer(()=>{ w.switchTab("kader"); const t=$("lineupWarning").textContent; return /Kein ST im Kader/.test(t) ? true : t; }));
check("Die Startseite warnt vor Liga-, Pokal- und Supercupspielen", () => ohneStuermer(()=>{
  const echt=w.getNextEvent, fehlt=[];
  for(const evt of [{type:"league"},{type:"cup",label:"1. Runde",beforeMatchday:3},{type:"supercup",label:"Supercup",beforeMatchday:1}]){
    w.getNextEvent=()=>evt; w.renderNextMatch(gs); if(!/Notlösung auf [^·]*ST/.test($("nextMatchCard").textContent)) fehlt.push(evt.type); }
  w.getNextEvent=echt; return fehlt.length ? "fehlt bei "+fehlt.join(", ") : true; }));
check("Knopf sucht den fehlenden Spieler auf dem Markt", () => {
  w.openTransferMarket("ST"); const z=[...$("marketResults").querySelectorAll("tr.rowLink td:first-child")]; const nurST=z.length>0 && z.every(td=>/ST/.test(td.textContent)); w.resetPoolFilters();
  return nurST && $("poolPos").value==="ALL" ? true : `${z.length} Treffer`;
});
check("Selbst umgestellte Spieler lösen keine Warnung aus", () => {
  const info=w.getStartingXIInfo(gs.squad,1); const st=info.allSlots.find(s=>s.slotPos==="ST"), iv=gs.squad.find(p=>p.pos==="IV");
  w.setLineupSlot(gs,st.slotKey,iv.id); const l=w.getLineupGaps(gs,w.getStartingXIInfo(gs.squad,1)); w.clearLineup(gs);
  return l.some(x=>x.pos==="ST" && x.helfer.some(h=>h.name===iv.name)) ? "gewarnt" : true;
});

console.log("--- Transfermarkt ---");
check("Suchfeld bleibt beim Tippen erhalten", () => {
  w.switchTab("transfers"); const feld=$("poolSearch"); feld.focus();
  feld.value="mü"; feld.dispatchEvent(new w.Event("input")); w.readPoolFilters();
  const ok=$("poolSearch")===feld && w.document.activeElement===feld; w.resetPoolFilters();
  return ok ? true : "Feld wurde ersetzt";
});
check("Kein zweiter Kader im Transfers-Tab", () => /Eigener Kader/.test($("marketList").textContent) ? "noch da" : true);
check("Scouts melden nur erreichbare Spieler", () => {
  const scout={id:"t1",name:"Test",quality:5,region:Object.keys(w.K.SCOUT_REGIONS)[0],focus:"alle",line:"alle"};
  const grenze=w.getTransferInterestLimit(gs); let zu=0,n=0;
  for(let i=0;i<60;i++){ const r=w.createMarketReport(gs,scout); if(!r) break; n++; const p=w.getPoolPlayer(gs.pool,r.playerId); if(p && p.strength>grenze) zu++; }
  return n>10 && zu===0 ? true : `${zu} von ${n} unerreichbar`;
});

console.log("--- Spielplan über eine Saison ---");
let n=0; const naechster=()=>{ w.runNextEvent(); try{ w.closeLiveMatch(); }catch(e){} w.document.querySelectorAll(".modalOverlay.show").forEach(e=>e.classList.remove("show")); gs.board.patience=90; };
while(n++<120 && gs.matchday<20) naechster();
const me=gs.clubName, text=()=>{ w.renderFixtureList(gs); return $("fixtureList"); };
check("Gespielte Pokalrunden stehen mit Gegner und Ergebnis da", () => {
  const spiele=gs.cup.history.map(h=>h.matches.find(m=>m.home===me||m.away===me)).filter(Boolean); const t=text().textContent;
  const fehlt=spiele.filter(m=>!t.includes(m.home===me?m.away:m.home));
  return spiele.length && !fehlt.length ? true : `${spiele.length} Spiele, ${fehlt.length} fehlen`;
});
check("Alle Europapokalspiele der Ligaphase stehen da", () => {
  const c=gs.uefa.comps[gs.uefa.own]; const f=c.fixtures.filter(x=>x.home===me||x.away===me);
  const zeilen=[...text().querySelectorAll("tr.extraRow")].filter(z=>/Ligaphase/.test(z.textContent));
  return zeilen.length===f.length && zeilen.every(z=>/\d+:\d+/.test(z.textContent)) ? true : `${zeilen.length} von ${f.length}`;
});
check("Nach dem Aus fallen spätere Pokaltermine weg", () => {
  const s=gs.cup.eliminated, a=gs.cup.active; gs.cup.eliminated=true; const plan=w.getCupSchedule(gs); gs.cup.eliminated=s; gs.cup.active=a;
  return Object.values(plan).every(p=>p.spiel||p.gegner) ? true : "offene Runden sichtbar";
});
check("Einzelne Gelbe Karten stehen nicht im Protokoll", () => gs.log.some(e=>/🟨/.test(e.msg) && !/gesperrt/.test(e.msg)) ? "noch da" : true);

console.log("--- Tabs ---");
check("Sieben Tabs, das Protokoll liegt in der Statistik", () => {
  w.switchTab("verlauf");
  return w.K.TABS.length===7 && $("tab-statistik").classList.contains("active") && $("stats-protokoll").classList.contains("active") && $("log").textContent.length>50 ? true : "falsch";
});
check("Jede Statistikseite hat Inhalt", () => {
  const leer=w.K.STATS_PAGES.filter(s=>{ w.showStatsPage(s.id); return !$("stats-"+s.id).classList.contains("active") || $("stats-"+s.id).textContent.trim().length<30; });
  return leer.length ? leer.map(s=>s.id).join(", ") : true;
});
check("Verweise öffnen die richtige Statistikseite", () => {
  w.showCareer(); const a=$("stats-karriere").classList.contains("active");
  w.setHonoursFilter("alle"); return a && $("stats-titel").classList.contains("active") ? true : "falsche Seite";
});
check("Keine Laufzeitfehler", () => errors.length ? errors.join(" | ") : true);
console.log(fails===0?"\nAlle Prüfungen bestanden.":`\n${fails} Prüfung(en) fehlgeschlagen.`); process.exit(fails?1:0);
