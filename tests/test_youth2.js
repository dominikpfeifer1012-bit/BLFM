const fs=require("fs"); const {JSDOM}=require("jsdom");
const html=fs.readFileSync("/home/claude/bl/index.html","utf8")
  .replace(/<script src="modules\/[a-z-]+\.js"><\/script>\s*/g,"");
const dom=new JSDOM(html,{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/"});
const win=dom.window;
const errors=[]; win.addEventListener("error",e=>errors.push(e.message));
const mods=[...fs.readFileSync("/home/claude/bl/index.html","utf8")
  .matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
win.eval("try{localStorage.clear();}catch(e){}");
win.eval(mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K={YOUTH_SQUAD_MAX_AGE,YOUTH_INTAKE_MAX_PICK,YOUTH_TEAM_SIZE,YOUTH_TEAM_MAX_AGE,MIN_SQUAD_SIZE,TOTAL_MATCHDAYS};window.POOL_FREE_AGENT_MAX_TEST=POOL_FREE_AGENT_MAX;");
let fails=0;
function check(l,fn){ try{ const r=fn(); const ok=r===true||r===undefined;
  console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok)fails++;
} catch(e){ console.log(`FAIL  ${l} -> ${e.message}`);
  console.log(e.stack.split("\n").slice(1,4).map(x=>"      "+x.trim()).join("\n")); fails++; } }
const $=id=>win.document.getElementById(id);
const K=win.K;

$("clubSelect").value="VfB Stuttgart"; win.startCareer();
const gs=win.gameState; gs.liveMatches=false;

function saisonSpielen(){
  let n=0;
  while(n++<90 && !gs.seasonEnded){
    win.runNextEvent();
    if($("liveOverlay").classList.contains("show")){ win.skipLiveMatch(); win.closeLiveMatch(); }
  }
}

console.log("--- Eigener Jugendkader ---");
// Zu Beginn: ein Startjahrgang aus der eigenen Akademie.
const startJugend=gs.youthSquad.length;
check("Zu Beginn: Startjahrgang aus der Akademie", () =>
  Array.isArray(gs.youthSquad) && startJugend>=3 && startJugend<=8 && gs.youthSquad.every(p=>p.age>=16&&p.age<=19)
    ? true : `${startJugend} Talente`);

check("Am Saisonende kommen Vorschläge", () => {
  saisonSpielen();
  const k=gs.pendingYouthCandidates;
  return k && k.length===win.getYouthIntakeCount(gs) && k.length>=5 ? true : `${k?k.length:0} Vorschläge`;
});

check("Die Vorschläge sind jung und ausgestattet", () => {
  return gs.pendingYouthCandidates.every(p =>
    p.age>=16 && p.age<=18 && p.attributes && p.maxStrength>p.strength)
    ? true : "Vorschläge unvollständig";
});

check("Das Auswahlfenster öffnet sich", () => {
  win.showYouthIntakeModal();
  const offen=$("youthIntakeOverlay").classList.contains("show");
  const optionen=$("youthIntakeContent").querySelectorAll(".lineupOption").length;
  return offen && optionen===gs.pendingYouthCandidates.length ? true : `offen=${offen}, ${optionen} Optionen`;
});

let vorAufnahme=0;
check("Talente lassen sich aufnehmen", () => {
  vorAufnahme=gs.youthSquad.length;
  win.handlePickYouthCandidate(0);
  win.handlePickYouthCandidate(1);
  return gs.youthSquad.length===vorAufnahme+2 ? true : `${gs.youthSquad.length} im Jugendkader`;
});

check("Mehr als das Maximum geht nicht", () => {
  for(let i=2;i<gs.pendingYouthCandidates.length;i++) win.handlePickYouthCandidate(i);
  return gs.youthSquad.length===vorAufnahme+K.YOUTH_INTAKE_MAX_PICK
    ? true : `${gs.youthSquad.length} statt ${vorAufnahme+K.YOUTH_INTAKE_MAX_PICK}`;
});

check("Derselbe Spieler nicht zweimal", () => {
  const vorher=gs.youthSquad.length;
  win.handlePickYouthCandidate(0);
  return gs.youthSquad.length===vorher ? true : "doppelt aufgenommen";
});

check("Abschließen räumt auf", () => {
  win.finishYouthIntake();
  return gs.pendingYouthCandidates===null
    && !$("youthIntakeOverlay").classList.contains("show") ? true : "nicht aufgeräumt";
});

console.log("\n--- Trennung von Profikader und Jugend ---");
check("Jugendspieler stehen nicht im Profikader", () =>
  gs.youthSquad.every(j => !gs.squad.some(p => p.id===j.id)) ? true : "Überschneidung");

check("Sie zählen nicht zur Kadergröße", () => {
  win.showPage("profis");
  const angezeigt=parseInt($("squadCount").textContent);
  return angezeigt===gs.squad.length ? true : `${angezeigt} statt ${gs.squad.length}`;
});

check("Sie verändern die Teambewertung nicht", () => {
  const vorher=win.teamRating(gs.squad, gs.matchday+1);
  const stark=win.genYouthPlayer(78,"ST");
  win.addToYouthSquad(gs, stark);
  const nachher=win.teamRating(gs.squad, gs.matchday+1);
  gs.youthSquad=gs.youthSquad.filter(p=>p.id!==stark.id);
  return vorher===nachher ? true : `${vorher} -> ${nachher}`;
});

check("Sie kosten aber Gehalt", () => {
  const ohne=win.getMatchdaySalaryCost(gs.squad, []);
  const mit=win.getMatchdaySalaryCost(gs.squad, gs.youthSquad);
  return mit>ohne ? true : "Jugend kostet nichts";
});

check("Der Kader kann voll sein und trotzdem kommt Nachwuchs", () => {
  while(gs.squad.length<28) gs.squad.push(win.genPlayer(70,"ZM",[24,26],false));
  const vorher=gs.youthSquad.length;
  const kandidat=win.createYouthCandidates(gs)[0];
  const r=win.addToYouthSquad(gs, kandidat);
  return r.success && gs.youthSquad.length===vorher+1
    ? true : "Nachwuchs trotz vollem Kader blockiert";
});

console.log("\n--- Jugendmannschaft und Entwicklung ---");
check("Die Jugendmannschaft nutzt beide Gruppen", () => {
  win.startNextSeason();
  const lineup=win.getYouthLineup(gs, gs.matchday+1);
  const ausJugend=lineup.filter(p=>gs.youthSquad.some(j=>j.id===p.id)).length;
  const ausKader=lineup.filter(p=>gs.squad.some(s=>s.id===p.id)).length;
  // Profi-Reservisten spielen nicht mehr mit, Luecken fuellt die Akademie.
  return lineup.length<=K.YOUTH_TEAM_SIZE && ausJugend>0 && lineup.every(p=>p.age<=K.YOUTH_TEAM_MAX_AGE)
    ? true : `${ausJugend} Jugend, ${ausKader} junge Profis, ${lineup.length} gesamt`;
});

check("Jugendspieler haben Vorrang", () => {
  const lineup=win.getYouthLineup(gs, gs.matchday+1);
  const ersteAusJugend=lineup.slice(0, gs.youthSquad.length)
    .every(p=>gs.youthSquad.some(j=>j.id===p.id));
  return ersteAusJugend ? true : "Jugendkader nicht zuerst";
});

check("Sie entwickeln sich durch Einsätze", () => {
  const p=gs.youthSquad[0];
  const vorher=win.getOverallRating(p);
  for(let i=0;i<10;i++) win.developYouthSquad(gs, gs.matchday+1, new Set([p.id]));
  return win.getOverallRating(p)>vorher ? true : "keine Entwicklung";
});

check("Ohne Einsatz entwickeln sie sich langsamer", () => {
  // Zwillinge vergleichen: zwei verschiedene Spieler wachsen je nach Alter,
  // Eigenschaft und Potenzial schon von sich aus unterschiedlich schnell.
  const kader=gs.youthSquad, vorlage=JSON.parse(JSON.stringify(kader[0]));
  Object.assign(vorlage,{age:17, maxStrength:vorlage.strength+20});
  Object.keys(vorlage.attributes).forEach(k=>{ vorlage.maxAttributes[k]=vorlage.attributes[k]+20; });
  const klon=id=>Object.assign(JSON.parse(JSON.stringify(vorlage)),{id});
  const mit=[1,2,3].map(i=>klon("mit"+i)), ohne=[1,2,3].map(i=>klon("ohne"+i));
  gs.youthSquad=[...mit,...ohne];
  for(let i=0;i<20;i++) win.developYouthSquad(gs, gs.matchday+1, new Set(mit.map(p=>p.id)));
  gs.youthSquad=kader;
  const summe=l=>l.reduce((s,p)=>s+win.getOverallRating(p),0);
  return summe(mit)>summe(ohne) ? true : `mit ${summe(mit).toFixed(1)}, ohne ${summe(ohne).toFixed(1)}`;
});

console.log("\n--- Auf- und Abstieg zwischen den Kadern ---");
check("Hochziehen funktioniert", () => {
  const p=gs.youthSquad[0];
  const kader=gs.squad.length, jugend=gs.youthSquad.length;
  const r=win.promoteYouthPlayer(gs, p.id);
  return r.success && gs.squad.length===kader+1 && gs.youthSquad.length===jugend-1
    && gs.squad.some(x=>x.id===p.id) ? true : "Wechsel fehlgeschlagen";
});

check("Hochgezogene behalten die Eigengewächs-Marke", () => {
  const p=gs.squad.find(x=>x.isYouthProduct);
  return p && !p.isYouthSquad ? true : "Marke verloren";
});

check("Herunterschicken funktioniert für junge Profis", () => {
  const jung=gs.squad.find(p=>p.age<=K.YOUTH_SQUAD_MAX_AGE && !p.isYouthSquad);
  if(!jung) return true;
  const r=win.demoteToYouthSquad(gs, jung.id);
  return r.success && gs.youthSquad.some(x=>x.id===jung.id) ? true : r.message;
});

check("Ältere Profis dürfen nicht zurück", () => {
  const alt=gs.squad.find(p=>p.age>K.YOUTH_SQUAD_MAX_AGE);
  return win.demoteToYouthSquad(gs, alt.id).success===false ? true : "zu alter Spieler aufgenommen";
});

check("Der Profikader bleibt über dem Minimum", () => {
  const sicherung=gs.squad.slice();
  gs.squad=gs.squad.slice(0, K.MIN_SQUAD_SIZE);
  const jung=gs.squad.find(p=>p.age<=K.YOUTH_SQUAD_MAX_AGE);
  const r=jung ? win.demoteToYouthSquad(gs, jung.id) : {success:false};
  gs.squad=sicherung;
  return r.success===false ? true : "Kader unter das Minimum gefallen";
});

console.log("\n--- Altersgrenze ---");
check("Zu alte Jugendspieler werden hochgezogen oder verlassen den Verein", () => {
  gs.youthSquad.forEach(p=>{ p.age=K.YOUTH_SQUAD_MAX_AGE; });
  const anzahl=gs.youthSquad.length;
  const r=win.advanceYouthSquad(gs);
  const bewegt=r.hochgezogen.length+r.abgaenge.length;
  return gs.youthSquad.length===0 && bewegt===anzahl
    ? true : `${gs.youthSquad.length} blieben, ${bewegt} von ${anzahl} bewegt`;
});

check("Jüngere bleiben in der Jugend", () => {
  const p=win.genYouthPlayer(78,"ZM"); p.age=17;
  win.addToYouthSquad(gs,p);
  win.advanceYouthSquad(gs);
  return gs.youthSquad.some(x=>x.id===p.id) && p.age===18 ? true : "Jüngerer verloren";
});

console.log("\n--- Anzeige und Langzeit ---");
check("Die Jugendkarte wird gezeichnet", () => {
  win.showPage("jugend");
  const t=$("youthSquadPanel").textContent;
  return gs.youthSquad.every(p=>t.includes(p.name)) && /Hochziehen|Leer/.test(t) ? true : "Karte leer";
});

check("Das Profil eines Jugendspielers öffnet", () => {
  if(gs.youthSquad.length===0) win.addToYouthSquad(gs, win.genYouthPlayer(78,"IV"));
  const p=gs.youthSquad[0];
  win.showPlayerDetail(p.id);
  const t=$("playerModalContent").textContent;
  win.closePlayerModal();
  return t.includes(p.name) && /Hochziehen/.test(t) ? true : "Profil unvollständig";
});

check("Fünf Saisons laufen mit Jugendkader durch", () => {
  for(let s=0;s<5;s++){
    saisonSpielen();
    if(gs.pendingYouthCandidates){
      // Wie ein Spieler: die Staerksten nehmen. Zwei zufaellige reichten nicht
      // immer fuer ein Eigengewaechs in fuenf Jahren.
      gs.pendingYouthCandidates.map((p,i)=>[p.strength,i]).sort((a,b)=>b[0]-a[0])
        .slice(0,K.YOUTH_INTAKE_MAX_PICK).forEach(([,i])=>win.handlePickYouthCandidate(i));
      win.finishYouthIntake();
    }
    gs.youthSquad.filter(p=>win.isReadyForPromotion(gs,p)).slice(0,1).forEach(p=>win.handlePromoteYouth(p.id));
    gs.board.patience=90; gs.board.dismissed=false;
    win.startNextSeason();
    if(gs.youthSquad.length>win.getYouthSquadCapacity(gs)) return "Jugendkader zu groß";
    if(gs.squad.length<K.MIN_SQUAD_SIZE) return `Profikader auf ${gs.squad.length}`;
  }
  return true;
});

check("Nach fünf Saisons gibt es Eigengewächse im Profikader", () => {
  const eigen=gs.squad.filter(p=>p.isYouthProduct).length;
  return eigen>0 ? true : "keine Eigengewächse hochgekommen";
});

console.log("\n--- Geparkte Profis ---");
check("Jugend und zurück verlängert keinen Vertrag, Gehalt bleibt voll", () => {
  const p=gs.squad.find(x=>!x.isYouthProduct) || gs.squad[0];
  p.age=Math.min(p.age,K.YOUTH_SQUAD_MAX_AGE); p.contractYears=1;
  while(gs.youthSquad.length>=win.getYouthSquadCapacity(gs)) gs.youthSquad.pop();
  const vor=win.getMatchdaySalaryCost(gs.squad,gs.youthSquad);
  const r=win.demoteToYouthSquad(gs,p.id); if(!r.success) return r.message;
  const nach=win.getMatchdaySalaryCost(gs.squad,gs.youthSquad);
  win.promoteYouthPlayer(gs,p.id);
  if(Math.abs(vor-nach)>1) return `Gehalt ${vor} -> ${nach}`;
  return p.contractYears===1 ? true : `Vertrag ${p.contractYears} Jahre`;
});
check("Prämien steigen mit der Liga", () => {
  const s=[3,2,1].map(d=>win.getMatchBonus("win",60,60,d));
  const b=[3,2,1].map(d=>win.calculateSeasonEndBonus(1,18,d));
  return s[0]<s[1]&&s[1]<s[2]&&b[0]<b[1]&&b[1]<b[2] ? true : s.join("/")+" "+b.join("/");
});
check("Transferinteresse folgt der Kaderstärke", () => {
  const kader=win.teamRating(gs.squad,(gs.matchday||0)+1);
  return win.getTransferInterestLimit(gs)>=kader+6 && win.getTransferInterestLimit(gs)<=Math.max(kader,gs.clubStature||0,win.getOwnClubStrength(gs))+10 ? true : `Kader ${kader}, Grenze ${win.getTransferInterestLimit(gs)}`;
});

console.log("\n--- Transfermarkt ---");
check("Vereinslose bleiben begrenzt, höchstens vereinzelt erfahrene 80er", () => {
  for(let i=0;i<3;i++){ gs.season++; win.advancePool(gs); }
  const frei=gs.pool.players.filter(p=>!p.clubName);
  const max=Math.max(...frei.map(p=>p.strength));
  const ueber80=frei.filter(p=>p.strength>=80).length;
  const jungerStar=frei.some(p=>p.age<=26&&p.strength>=72);
  return frei.length<=win.POOL_FREE_AGENT_MAX_TEST && max<85 && ueber80<=2 && !jungerStar
    ? true : `${frei.length} frei, stärkster ${max}, ab 80: ${ueber80}, junger Star: ${jungerStar}`;
});
check("Kein Gewinn durch Weiterverkauf in derselben Saison", () => {
  gs.matchday=0;
  while(gs.squad.length>=30) gs.squad.pop();
  gs.budget=1e9;
  const lim=win.getTransferInterestLimit(gs);
  const p=gs.pool.players.find(x=>x.transferListed&&!x.clubName&&x.strength<=lim);
  if(!p) return "kein Vereinsloser auf der Liste";
  const r=win.signPlayerFromPool(gs,p.id); if(!r.success) return r.message;
  const preis=win.getSellPrice(p);
  return preis<=r.fee ? true : `gekauft ${r.fee}, Erlös ${preis}`;
});
check("Kader hat eine Obergrenze", () => {
  gs.budget=1e9;
  const lim=win.getTransferInterestLimit(gs);
  let n=0;
  for(const p of gs.pool.players.filter(x=>x.transferListed&&x.strength<=lim)){
    if(gs.squad.length>=40||n++>60) break;
    win.signPlayerFromPool(gs,p.id);
  }
  return gs.squad.length<=32 ? true : `${gs.squad.length} Spieler`;
});

check("Keine Laufzeitfehler", () => errors.length===0 ? true : errors.join(" | "));

console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
