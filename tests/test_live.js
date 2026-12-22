// Das eigene Spiel: Regeln, Eingriff, Abrechnung, Live-Fenster.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const htmlRoh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...htmlRoh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K={ get live(){ return liveState; }, SUBS_MAX, SUBS_WINDOWS, MATCH_BENCH_SIZE, YELLOW_CARDS_FOR_BAN, TACTICS, FORMATIONS };";

function neueWelt(verein){
  const vc=new VirtualConsole(); const fehler=[]; vc.on("error",(...a)=>fehler.push(a.join(" ")));
  const dom=new JSDOM(htmlRoh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),
    {runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:vc});
  const w=dom.window; w.addEventListener("error",e=>fehler.push(e.message)); w.__fehler=fehler;
  w.eval("try{localStorage.clear();}catch(e){}"); w.eval(code);
  w.document.getElementById("clubSelect").value=verein; w.startCareer();
  w.gameState.liveMatches=false; w.gameState.pressConferences=false;
  return w;
}
let fails=0;
function check(l,fn){ try{ const r=fn(); const ok=r===true||r===undefined;
  console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok)fails++;
} catch(e){ console.log(`FAIL  ${l} -> ${e.message}`);
  console.log(e.stack.split("\n").slice(1,4).map(x=>"      "+x.trim()).join("\n")); fails++; } }

const w=neueWelt("VfB Stuttgart"), gs=w.gameState, K=w.K, me=gs.clubName;
const heimspiel=()=>gs.fixtures.find(x=>x.home===me);
const neu=(extra)=>w.createOwnMatch(gs,Object.assign({comp:"league",home:me,away:heimspiel().away},extra||{}));
const kopie=m=>({slots:m.slots.map(s=>({...s})),formation:m.formation,tactic:m.tactic});
// Bis zur Minute t spielen, ohne dass Karten und Verletzungen dazwischenkommen.
const bis=(m,t)=>{ const foul=w.playFouls, verl=w.playInjuries; w.playFouls=()=>{}; w.playInjuries=()=>{};
  try{ while(m.minute<t&&!m.done) w.stepOwnMatch(gs,m); } finally { w.playFouls=foul; w.playInjuries=verl; } return m; };
const wechsle=(m,n,ab)=>{ const p=kopie(m), feld=p.slots.filter(s=>s.slotPos!=="TW"), frei=w.getAvailableBench(m).filter(id=>m.players[id].pos!=="TW");
  for(let i=0;i<n;i++) feld[(ab||0)+i].id=frei[i]; return w.applyPitchPlan(gs,m,p,true); };

console.log("--- Kader am Spieltag ---");
check("Bank mit höchstens neun Spielern und einem Torwart", () => {
  const m=neu();
  if(m.bench.length>K.MATCH_BENCH_SIZE) return `${m.bench.length} Spieler`;
  if(!m.bench.some(id=>m.players[id].pos==="TW")) return "kein Ersatztorwart";
  return m.bench.every(id=>!m.starters.includes(id)) ? true : "Startelfspieler auf der Bank";
});
check("Die angekündigte Ausrichtung des Gegners gilt im Spiel", () => {
  const info=w.getNextOpponentInfo(gs), f=gs.fixtures.find(x=>!x.played&&(x.home===me||x.away===me));
  return w.createOwnMatch(gs,{comp:"league",home:f.home,away:f.away}).opp.baseTactic===info.opponentTactic ? true : "weicht ab";
});
check("Gegner ohne Kader im Bestand bekommen feste Namen", () => {
  const a=w.buildGuestSquad(gs,"Ajax Amsterdam"), b=w.buildGuestSquad(gs,"Ajax Amsterdam");
  if(a.length<16 || a.some(p=>!p.name||/undefined/.test(p.name))) return "Namen fehlen";
  return a.every((p,i)=>p.name===b[i].name) ? true : "Namen wechseln";
});

console.log("\n--- Wechselregeln ---");
gs.autoSubs=false;
check("Fünf Wechsel in drei Unterbrechungen, dann ist Schluss", () => {
  const m=bis(neu(),50);
  if(!wechsle(m,2,0).success) return "1. Unterbrechung"; bis(m,60);
  if(!wechsle(m,2,2).success) return "2. Unterbrechung"; bis(m,70);
  if(!wechsle(m,1,4).success) return "3. Unterbrechung"; bis(m,75);
  if(m.subsUsed!==5||m.windowsUsed!==3) return `${m.subsUsed} Wechsel, ${m.windowsUsed} Unterbrechungen`;
  return wechsle(m,1,5).success ? "sechster Wechsel möglich" : true;
});
check("Nach drei Unterbrechungen kein Wechsel mehr, auch wenn welche übrig sind", () => {
  const m=neu(); [50,55,60].forEach((t,i)=>{ bis(m,t); wechsle(m,1,i); }); bis(m,70);
  if(m.subsUsed!==3) return `${m.subsUsed} Wechsel`;
  return /Unterbrechung/.test(wechsle(m,1,4).message||"") ? true : "vierte Unterbrechung möglich";
});
check("Wechsel in der Halbzeit kosten keine Unterbrechung", () => {
  const m=bis(neu(),45);
  if(m.stop!=="half") return "kein Halt zur Pause";
  return wechsle(m,2,0).success && m.windowsUsed===0 && m.subsUsed===2 ? true : `${m.windowsUsed} Unterbrechungen`;
});
check("Wer raus ist, kommt nicht wieder", () => {
  const m=bis(neu(),50), alt=m.slots.find(s=>s.slotPos!=="TW"), id=alt.id, i=m.slots.filter(s=>s.slotPos!=="TW").indexOf(alt);
  wechsle(m,1,i); bis(m,60); const p=kopie(m); p.slots.filter(s=>s.slotPos!=="TW")[i].id=id;
  return w.applyPitchPlan(gs,m,p,true).success ? "darf zurück" : true;
});
check("Zweimal derselbe Spieler oder ein leeres Tor gehen nicht", () => {
  const m=bis(neu(),50), a=kopie(m), b=kopie(m); a.slots[2].id=a.slots[3].id; b.slots.find(s=>s.slotPos==="TW").id=null;
  return w.checkPitchPlan(m,a) && /Tor/.test(w.checkPitchPlan(m,b)) ? true : "erlaubt";
});
check("Positionstausch ist kostenlos", () => {
  const m=bis(neu(),50), p=kopie(m), f=p.slots.filter(s=>s.slotPos!=="TW"); [f[0].id,f[5].id]=[f[5].id,f[0].id];
  return w.applyPitchPlan(gs,m,p,true).success && m.subsUsed===0 && m.windowsUsed===0 ? true : "kostet etwas";
});
check("Verlängerung: ein Wechsel und eine Unterbrechung mehr", () => {
  const m=neu({comp:"cup",knockout:{extraTime:true}}); m.subsUsed=5; m.windowsUsed=3;
  if(w.canSubNow(m)) return "schon vorher"; m.extraTime=true;
  return w.getSubsLeft(m)===1 && w.getWindowsLeft(m)===1 ? true : "nicht mehr";
});
check("Neue Formation besetzt alle Plätze mit denselben Spielern", () => {
  const m=bis(neu(),50);
  for(const f of Object.keys(K.FORMATIONS)){
    const s=w.arrangeFormation(m,m.slots,f), ids=s.map(x=>x.id).sort();
    if(s.length!==11||JSON.stringify(ids)!==JSON.stringify(m.slots.map(x=>x.id).sort())) return f;
    if(m.players[s.find(x=>x.slotPos==="TW").id].pos!=="TW") return f+": Feldspieler im Tor";
  }
  return true;
});

console.log("\n--- Verlauf ---");
check("Einsatzminuten ergeben zusammen 11 mal 90", () => {
  gs.autoSubs=true;
  for(let i=0;i<30;i++){
    const r=w.playOwnMatch(gs,{comp:"league",home:me,away:heimspiel().away});
    const summe=Object.values(r.minutes).reduce((a,b)=>a+b,0);
    // Platzverweis oder Verletzung ohne Ersatz: Unterzahl.
    const voll=!r.incidents.some(x=>x.side==="own");
    if(voll ? summe!==990 : summe>990) return `${summe} Minuten bei ${r.subs} Wechseln`;
    if(r.subs>5) return `${r.subs} Wechsel`;
  }
  return true;
});
check("Der Co-Trainer wechselt, ohne ihn bleibt die Elf stehen", () => {
  gs.autoSubs=true; let mit=0; for(let i=0;i<10;i++){ const m=bis(neu(),90); mit+=m.subsUsed; }
  gs.autoSubs=false; const ohne=bis(neu(),90).subsUsed;
  return mit>=10 && ohne===0 ? true : `mit ${mit}, ohne ${ohne}`;
});
check("Wer selbst wechselt, führt Regie", () => {
  gs.autoSubs=true; const m=bis(neu(),50); wechsle(m,1,0); bis(m,90); gs.autoSubs=false;
  return m.subsUsed===1 ? true : `${m.subsUsed} Wechsel`;
});
check("Müde Spieler bringen weniger, frische mehr", () => {
  const m=neu(), p=m.slots.find(s=>s.slotPos==="ZM")||m.slots.find(s=>s.slotPos==="DM"), vor=w.getPitchValue(m,p.id,p.slotPos); bis(m,88);
  const nach=w.getPitchValue(m,p.id,p.slotPos); return m.fresh[p.id]<65 && nach<vor-3 ? true : `${vor.toFixed(1)} → ${nach.toFixed(1)}`;
});
check("Offensiv hebt beide Torerwartungen ab der nächsten Minute", () => {
  const m=bis(neu(),50); w.updateMatchLambdas(gs,m); const vor={...m.lam}; const p=kopie(m); p.tactic="offensive";
  w.applyPitchPlan(gs,m,p,true); w.updateMatchLambdas(gs,m);
  return m.lam.own>vor.own && m.lam.opp>vor.opp && gs.tactic!=="offensive" ? true : "keine Wirkung oder Spielstand geändert";
});
check("Platzverweis: weniger eigene Tore, mehr Gegentore, Platz bleibt leer", () => {
  const m=bis(neu(),30); w.updateMatchLambdas(gs,m); const vor={...m.lam}, s=m.slots.find(x=>x.slotPos==="IV"); m.neu=[];
  w.sendOff(gs,m,"own",m.players[s.id],"red"); w.updateMatchLambdas(gs,m);
  if(m.slots.filter(x=>!x.id).length!==1) return "Platz nicht leer";
  if(!(m.lam.own<vor.own*0.85 && m.lam.opp>vor.opp*1.15)) return "keine Wirkung";
  const p=kopie(m); p.slots.find(x=>!x.id).id=w.getAvailableBench(m)[0];
  return w.getPlanChanges(m,p.slots).in.length===1 && m.stop==="red" ? true : "Trainer nicht gefragt";
});
check("Fliegt der Torwart, kommt der Ersatzkeeper", () => {
  const m=bis(neu(),30), tw=m.slots.find(s=>s.slotPos==="TW"); m.neu=[]; w.sendOff(gs,m,"own",m.players[tw.id],"red");
  const jetzt=m.slots.find(s=>s.slotPos==="TW"); return jetzt.id && m.players[jetzt.id].pos==="TW" && m.slots.filter(s=>s.id).length===10 ? true : "kein Torwart";
});
check("Das Spiel selbst ändert nichts am Spielstand", () => {
  const vor=JSON.stringify([gs.squad,gs.matchday,gs.budget,gs.tactic,gs.formation,gs.lineup,gs.teams]);
  gs.autoSubs=true; for(let i=0;i<5;i++) w.playOwnMatch(gs,{comp:"league",home:me,away:heimspiel().away}); gs.autoSubs=false;
  return JSON.stringify([gs.squad,gs.matchday,gs.budget,gs.tactic,gs.formation,gs.lineup,gs.teams])===vor ? true : "Spielstand verändert";
});
check("Rückspiel: der Gesamtstand entscheidet", () => {
  for(let i=0;i<40;i++){
    const r=w.playOwnMatch(gs,{comp:"europe",home:me,away:"Ajax Amsterdam",knockout:{extraTime:true,firstLeg:{own:0,opp:1}}});
    const own=r.homeGoals, opp=r.awayGoals+1, nach90=own-r.etHome-(opp-r.etAway);
    if((nach90===0)!==r.extraTime) return "Verlängerung falsch";
    if(!r.pens && r.ownWins!==(own>opp)) return "Sieger falsch";
    if(r.pens && r.ownWins!==(r.pens.home>r.pens.away)) return "Elfmetersieger falsch";
  }
  return true;
});
check("Supercup geht ohne Verlängerung ins Elfmeterschießen", () => {
  let elf=0; for(let i=0;i<80;i++){ const r=w.playOwnMatch(gs,{comp:"supercup",home:me,away:"FC Bayern München",neutral:true,knockout:{extraTime:false}});
    if(r.extraTime) return "Verlängerung"; if(r.homeGoals===r.awayGoals && !r.pens) return "kein Sieger"; if(r.pens) elf++; }
  return elf>0 ? true : "nie Elfmeter";
});
check("Elfmeterschießen: Schützen mit Namen, Treffer passen zum Ergebnis", () => {
  const m=neu({comp:"cup",knockout:{extraTime:true}}); m.neu=[]; w.playShootout(m);
  const s=m.events.filter(e=>e.type==="penShot"), e=m.events.find(x=>x.type==="pens");
  return s.every(x=>x.player) && s.filter(x=>x.side==="own"&&x.scored).length===e.ownPens && s.filter(x=>x.side==="opp"&&x.scored).length===e.oppPens ? true : "unstimmig";
});

console.log("\n--- Abrechnung ---");
const ergebnis=(comp,mehr)=>Object.assign({comp,home:me,away:"X",homeGoals:1,awayGoals:0,goals:[],incidents:[],cards:[],starters:[],minutes:{},on:{}},mehr);
check("Karten: fünfte Gelbe 1 Spiel, Gelb-Rot 1, Rot 2; im Pokal zählt Gelb nicht", () => {
  const [a,b,c,d]=gs.squad.map(p=>p.id), p=id=>gs.squad.find(x=>x.id===id); [a,b,c,d].forEach(id=>{ p(id).suspendedUntilMatchday=0; p(id).yellowCards=0; });
  p(a).yellowCards=K.YELLOW_CARDS_FOR_BAN-1;
  w.processCards(gs,10,ergebnis("league",{cards:[{type:"yellow",playerId:a,minute:3},{type:"yellow",playerId:b,minute:5},{type:"yellowRed",playerId:b,minute:60},{type:"red",playerId:c,minute:70}]}));
  if(p(a).suspendedUntilMatchday!==11||p(a).yellowCards!==0) return "fünfte Gelbe";
  if(p(b).suspendedUntilMatchday!==11||p(b).yellowCards!==0) return "Gelb-Rot";
  if(p(c).suspendedUntilMatchday!==12) return "Rot";
  w.processCards(gs,10,ergebnis("cup",{cards:[{type:"yellow",playerId:d,minute:3}]})); if(p(d).yellowCards) return "Gelb im Pokal gezählt";
  w.processCards(gs,10,ergebnis("cup",{cards:[{type:"red",playerId:d,minute:3}]})); const ok=p(d).suspendedUntilMatchday===11;
  [a,b,c,d].forEach(id=>{ p(id).suspendedUntilMatchday=0; }); return ok ? true : "Rot im Pokal";
});
check("Ermüdung: Kurzeinsatz ist Pause, früh raus zählt nicht, ab 60 Minuten schon", () => {
  const k=[0,1,2,3].map(i=>({id:"t"+i,consecutiveStarts:4})); w.updateFatigue(k,{t0:15,t1:45,t2:75});
  const z=k.map(p=>p.consecutiveStarts).join(","); return z==="0,4,5,0" ? true : z;
});
check("Entwicklung wächst mit der Einsatzzeit", () => {
  const r=[0,0.3,1].map(x=>w.getDevelopmentRate(19,x)); return r[0]<r[1]&&r[1]<r[2] ? true : r.join(" / ");
});
check("Noten nur bei genug Einsatzzeit, Gegentore nur auf dem Platz", () => {
  const iv=gs.squad.find(p=>p.pos==="IV"), st=gs.squad.find(p=>p.pos==="ST"), zm=gs.squad.find(p=>p.pos==="ZM"||p.pos==="DM");
  const e=ergebnis("league",{minutes:{[iv.id]:60,[st.id]:10,[zm.id]:30},on:{[iv.id]:0,[st.id]:80,[zm.id]:60},goals:[{side:"opp",minute:75}]});
  const n=w.rateOwnPlayers(gs.squad,e,70).grades; if(n.some(x=>x.id===st.id)) return "Kurzeinsatz benotet";
  return n.length===2 && n.find(x=>x.id===zm.id).sub ? true : `${n.length} Noten`;
});
check("Pokal: Gegner steht vorher fest und wird auch gespielt", () => {
  const paar=w.getOwnCupPair(gs); if(!paar) return "keine Auslosung";
  const spiel=w.playOwnMatch(gs,w.getOwnMatchSpec(gs,{type:"cup",label:"1. Runde"}));
  const teams=gs.cup.teamsRemaining.length, r=w.simulateCupRound(gs,spiel);
  if(r.ownMatch.home!==paar.home||r.ownMatch.homeGoals!==spiel.homeGoals) return "andere Paarung oder anderes Ergebnis";
  if((r.ownMatch.winner===me)!==spiel.ownWins) return "Sieger falsch";
  if(gs.cup.teamsRemaining.length!==teams/2) return `${gs.cup.teamsRemaining.length} Teams`;
  return gs.cup.draw.pairs.length===teams/4 ? true : "nächste Runde nicht ausgelost";
});
check("Alter Spielstand ohne Auslosung: Paarungen werden nachgeholt", () => {
  delete gs.cup.draw; const d=w.getCupDraw(gs); return d && d.pairs.length===gs.cup.teamsRemaining.length/2 ? true : "fehlt";
});

check("Nach dem Aus laufen die Pokalrunden im Hintergrund weiter", () => {
  const c=gs.cup, tage=w.getCupTriggerMatchdays(gs), tag=gs.matchday; c.active=true; c.champion=null; c.eliminated=true;
  c.teamsRemaining=w.shuffleArray(gs.teams.map(t=>t.name).filter(n=>n!==me)).slice(0,8); c.round=2; c.draw=null; gs.matchday=tage[2]-1;
  const art=w.getNextEvent(gs).type; w.playBackgroundCup(gs); const runde=c.round, teams=c.teamsRemaining.length; gs.matchday=tag;
  return art!=="cup" && runde===3 && teams===4 ? true : `${art}, Runde ${runde}, ${teams} Teams`;
});

console.log("\n--- Live-Fenster ---");
const v=neueWelt("Eintracht Frankfurt"), g=v.gameState, L=()=>v.K.live, $=id=>v.document.getElementById(id);
g.liveMatches=true; g.supercups=null; if(g.uefa) g.uefa.own=null;
v.playInjuries=()=>{}; v.playFouls=()=>{};   // Zufallswechsel wuerden die Schritte stoeren
const tippe=el=>v.eval(el.getAttribute("onclick"));
const minute=t=>{ v.stopLiveTimer(); while(L().match.minute<t && !L().match.stop) v.stepOwnMatch(g,L().match); };
check("Das Spiel wartet mit der Abrechnung bis zum Abpfiff", () => {
  if(v.runNextEvent()!=="deferred") return "nicht live"; minute(30);
  if(g.matchday!==0 || g.teams.some(t=>t.played)) return "schon verbucht";
  return $("liveOverlay").classList.contains("show") ? true : "Fenster fehlt";
});
check("Eingreifen: Spieler antippen, Ersatz antippen, weiter", () => {
  v.interveneLive(); const platz=[...v.document.querySelectorAll(".planSlot")].find(b=>!/TW/.test(b.textContent)); tippe(platz);
  const karte=[...v.document.querySelectorAll(".benchCard")].find(b=>!/TW/.test(b.textContent)); tippe(karte);
  if(v.document.querySelectorAll(".planSlot.in").length!==1) return "Wechsel nicht vorgemerkt";
  if(L().match.subsUsed!==0) return "zu früh übernommen";
  v.setLiveTactic("offensive"); v.confirmLivePanel(); v.stopLiveTimer();
  return L().match.subsUsed===1 && L().match.tactic==="offensive" && !L().plan ? true : "nicht übernommen";
});
check("Zurück verwirft den Entwurf", () => {
  minute(40); v.interveneLive(); v.setLiveFormation("3-4-3"); v.setLiveTactic("defensive"); v.resetLivePlan();
  const ok=L().plan.formation===L().match.formation && L().plan.tactic==="offensive"; v.confirmLivePanel(); v.stopLiveTimer(); return ok ? true : "Entwurf blieb";
});
check("Zur Halbzeit hält das Spiel an", () => {
  v.fastForwardLive(); return L().match.minute===45 && L().plan && /Halbzeit/.test($("livePanel").textContent) ? true : `Minute ${L().match.minute}`;
});
check("Ergebnis: Spieltag genau einmal verbucht, Bericht mit Noten und Statistik", () => {
  v.confirmLivePanel(true);
  if(g.matchday!==1) return `Spieltag ${g.matchday}`; if(L().match) return "Spiel läuft noch";
  const f=g.fixtures.find(x=>x.played&&(x.home===g.clubName||x.away===g.clubName));
  if($("liveScore").textContent!==`${f.homeGoals} : ${f.awayGoals}`) return "Ergebnis weicht ab";
  if(!/Ballbesitz/.test($("liveStats").textContent)||!/Spieler des Spiels/.test($("liveExtras").textContent)) return "Bericht unvollständig";
  v.closeLiveMatch(); return !$("liveOverlay").classList.contains("show") && g.matchday===1 ? true : "Fenster offen";
});
check("Schließen während des Spiels spielt es zu Ende", () => {
  v.runNextEvent(); minute(20); v.closeLiveMatch(); return g.matchday===2 && !L().match ? true : `Spieltag ${g.matchday}`;
});
check("Ohne Co-Trainer hält eine Verletzung das Spiel an, erst nach dem Wechsel geht es weiter", () => {
  g.autoSubs=false; v.runNextEvent(); while(L().match===null) return "kein Spiel"; minute(20); const m=L().match; v.interveneLive(); v.confirmLivePanel(); v.stopLiveTimer();
  const s=m.slots.find(x=>x.slotPos==="IV"); m.hurt.push(s.id); m.stop="injury"; v.openLivePanel();
  if(!/muss raus/.test($("livePanel").textContent)) return "kein Hinweis"; v.confirmLivePanel(); if(!L().plan) return "spielt mit dem Verletzten weiter";
  v.pickLiveBench(v.getAvailableBench(m).find(id=>m.players[id].pos!=="TW")); v.confirmLivePanel(); v.stopLiveTimer(); g.autoSubs=true;
  const ok=!L().plan && !m.hurt.length && m.subsUsed===1; v.skipLiveMatch(); v.closeLiveMatch(); return ok ? true : "Wechsel nicht übernommen";
});
check("Vorspulen öffnet kein Spielfenster", () => {
  v.document.querySelectorAll(".modalOverlay.show").forEach(e=>e.classList.remove("show")); g.board.patience=100; const ziel=g.matchday+4; v.simulateUntil(ziel);
  return g.matchday===ziel && !$("liveOverlay").classList.contains("show") ? true : `Spieltag ${g.matchday}`;
});
check("Keine Laufzeitfehler", () => w.__fehler.length+v.__fehler.length===0 ? true : [...w.__fehler,...v.__fehler].slice(0,3).join(" | "));

console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
