// Vorstand, Trainer-Ruf, Vereinskonto und -kasse, Gehaltsbudget.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const roh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...roh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n");
function karriere(verein){
  const dom=new JSDOM(roh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:new VirtualConsole()});
  const w=dom.window; w.__errors=[]; w.addEventListener("error",e=>w.__errors.push(e.message));
  w.eval(code+"\nwindow.K={AMBITION_MAX_FALL,NEGLECT_PATIENCE,SPECIAL_BUDGET_COST,RESERVE_SWEEP_SHARE};");
  w.document.getElementById("clubSelect").value=verein; w.startCareer();
  const gs=w.gameState; gs.liveMatches=false;
  return { w, gs, $:id=>w.document.getElementById(id) };
}
let fails=0;
function check(l,fn){ let r; try{ r=fn(); }catch(e){ r=e.message; } const ok=r===true; console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok) fails++; }
const schwaechen=(w,gs,punkte)=>gs.squad.forEach(p=>{ p.strength-=punkte; Object.keys(p.attributes).forEach(k=>p.attributes[k]-=punkte); });
function saison(w,gs){ let n=0; while(n++<120&&!gs.seasonEnded){ w.runNextEvent(); try{w.closeLiveMatch();}catch(e){} w.document.querySelectorAll(".modalOverlay.show").forEach(e=>e.classList.remove("show")); gs.board.patience=Math.max(60,gs.board.patience); gs.board.dismissed=false; } }

console.log("--- Anspruch ---");
{
  const { w, gs, $ }=karriere("FC Bayern München");
  check("Schwacher Kader senkt das Ziel eines Großklubs nicht", () => {
    schwaechen(w,gs,16); w.syncOwnClubStrength(gs); const b=w.createFreshBoard(w.getBoardReferenceStrength(gs),1);
    return b.targetPosition===1 ? true : `Platz ${b.targetPosition}`;
  });
  check("Volle Kassen: der Anspruch sinkt gar nicht", () => {
    gs.clubAmbition=92; gs.clubStature=80; gs.budget=w.getUsualTransferBudget(gs)+1; return w.updateClubAmbition(gs)===92 ? true : gs.clubAmbition;
  });
  check("Ohne Geld sinkt er höchstens um einen Punkt je Saison", () => {
    gs.clubAmbition=92; gs.budget=0; return w.updateClubAmbition(gs)===92-w.K.AMBITION_MAX_FALL ? true : gs.clubAmbition;
  });
  check("Erfolg hebt den Anspruch schrittweise", () => {
    gs.clubAmbition=70; gs.clubStature=80; w.updateClubAmbition(gs); return gs.clubAmbition>70 && gs.clubAmbition<=72.5 ? true : gs.clubAmbition;
  });
  check("Alter Spielstand: Anspruch aus den letzten Jahren", () => {
    delete gs.clubAmbition; gs.clubStature=78; gs.seasonHistory=[{season:gs.season-3,club:gs.clubName,stature:92},{season:gs.season-1,club:"Anderer",stature:95}];
    const a=w.ensureClubAmbition(gs); gs.seasonHistory=[]; return a===89 ? true : a;
  });
  check("Der Präsident zeigt, was der Mannschaft fehlt", () => { gs.clubAmbition=92; w.renderBoardPanel(gs); const t=$("boardPanel").textContent, m=t.match(/(\d+) Punkte fehlen/); return m && +m[1]===92-w.teamRating(gs.squad,gs.matchday+1) ? true : t.slice(0,120); });
}
console.log("--- Vereinskasse ---");
{
  const { w, gs, $ }=karriere("VfB Stuttgart"); const ueblich=w.getUsualTransferBudget(gs);
  check("Überschuss geht zur Hälfte in die Kasse, darunter nichts", () => {
    gs.budget=ueblich+10000000; gs.clubReserve=0; const b=w.sweepToReserve(gs); gs.budget=ueblich-1000000; const nichts=w.sweepToReserve(gs);
    return b===5000000 && gs.clubReserve===5000000 && nichts===0 ? true : `${b} / ${gs.clubReserve} / ${nichts}`;
  });
  check("Einnahmen und Gehälter laufen über das Vereinskonto, das Budget bleibt", () => {
    gs.clubFlow=0; const b=gs.budget; w.bookMatchday(gs,200000); const einer=gs.clubFlow; for(let i=0;i<9;i++) w.bookMatchday(gs,0);
    return gs.budget===b && einer!==0 && gs.clubFlow!==einer ? true : `${b}→${gs.budget}, Konto ${gs.clubFlow}`;
  });
  check("Abrechnung: Plus kommt ins Budget, das Konto ist leer", () => {
    gs.budget=1000000; gs.clubFlow=2500000; const s=w.settleClubFlow(gs); return s===2500000 && gs.budget===3500000 && gs.clubFlow===0 ? true : `${s} / ${gs.budget} / ${gs.clubFlow}`;
  });
  check("Abrechnung: Ein Minus gleicht zuerst die Kasse aus", () => {
    gs.budget=1000000; gs.clubFlow=-3000000; gs.clubReserve=5000000; w.settleClubFlow(gs); return gs.budget===0 && gs.clubReserve===3000000 ? true : `${gs.budget} / ${gs.clubReserve}`;
  });
  check("Winter: Der Präsident rechnet ab und sagt, wie viel", () => {
    gs.phone.msgs=[]; gs.budget=1000000; gs.clubReserve=0; gs.clubFlow=4000000; w.openWinterWindow(gs); const m=gs.phone.msgs.find(x=>x.from==="praesident");
    return m && /4 Mio\./.test(m.text) && gs.budget===5000000 ? true : m ? m.text : "keine Nachricht";
  });
  check("Die Kasse deckt Schulden vor jedem Zwangsverkauf", () => { gs.clubReserve=2000000; gs.budget=-1500000; gs.debtMatchdays=5; const n=gs.squad.length; w.handleDebt(); return gs.budget===0 && gs.clubReserve===500000 && gs.debtMatchdays===0 && gs.squad.length===n ? true : `${gs.budget} / ${gs.clubReserve}`; });
  check("Das Extra: nur bei Zufriedenheit, einmal je Saison, kostet Geduld", () => {
    gs.clubReserve=20000000; gs.budget=0; gs.board.patience=60; const nein=w.grantSpecialBudget(gs)>0; gs.board.patience=90;
    const ja=w.grantSpecialBudget(gs)>0, geld=gs.budget, zweimal=w.grantSpecialBudget(gs)>0;
    return !nein && ja && geld>0 && geld+gs.clubReserve===20000000 && !zweimal && gs.board.patience===90-w.K.SPECIAL_BUDGET_COST ? true : JSON.stringify({nein,ja,geld,zweimal});
  });
  check("Das Extra wird höchstens einmal angeboten, im Sommer nicht immer", () => {
    let sommer=0; for(let i=0;i<60;i++){ gs.finance=null; gs.clubReserve=20000000; gs.board.patience=90; gs.phone.msgs=[]; for(let k=0;k<5;k++) w.maybeOfferSpecialBudget(gs);
      const n=gs.phone.msgs.filter(m=>m.ask&&m.ask.k==="extra").length; if(n>1) return `${n} Angebote`; sommer+=n; }
    return sommer>10 && sommer<50 ? true : `${sommer} von 60 Sommern`;
  });
  check("Großer Verein baut teurer als ein kleiner", () => { const kosten=s=>{ gs.clubStature=s; gs.clubReserve=99e6; gs.facilities.medical=0; gs.finance.built=null; w.buildFacility(gs,"medical"); return 99e6-gs.clubReserve; }; const s=gs.clubStature, a=kosten(60), b=kosten(78), c=kosten(92); gs.clubStature=s; return a<b && b<c ? true : `${a}/${b}/${c}`; });
}
console.log("--- Gehaltsbudget ---");
{
  const { w, gs, $ }=karriere("SV Elversberg");
  check("Das Gehaltsbudget lässt dem Startkader Luft", () => { const f=w.getSalaryFrame(gs), g=w.getSquadSalaryTotal(gs.squad); return f>g*1.04 && f<g*2 ? true : `${g} von ${f}`; });
  check("Zu teurer Spieler wird abgelehnt, Budget und Kader bleiben", () => {
    gs.budget=100000000; w.getSalaryFrame(gs); gs.finance.salaryFrame=w.getSquadSalaryTotal(gs.squad)+100000; const p=gs.pool.players.find(x=>x.transferListed && x.clubName && x.strength<=w.getTransferInterestLimit(gs) && w.getOfferedSalary(x)>100000);
    const n=gs.squad.length, r=w.signPlayerFromPool(gs,p.id); return !r.success && /Gehalt/.test(r.message) && gs.squad.length===n && gs.budget===100000000 ? true : r.message;
  });
  check("Nach einem Verkauf passt er", () => {
    const teuer=[...gs.squad].sort((a,b)=>w.getPlayerSalary(b)-w.getPlayerSalary(a))[0]; w.sellPlayerToPool(gs,gs.squad.indexOf(teuer)); const frei=w.getSalaryRoom(gs);
    const p=gs.pool.players.find(x=>x.transferListed && x.clubName && x.strength<=w.getTransferInterestLimit(gs) && w.getOfferedSalary(x)<=frei); return w.signPlayerFromPool(gs,p.id).success ? true : "abgelehnt";
  });
  check("Angezeigtes Gehalt gleich dem späteren Gehalt", () => {
    const p=gs.pool.players.find(x=>x.transferListed && !x.clubName && x.strength<=w.getTransferInterestLimit(gs) && w.getOfferedSalary(x)<=w.getSalaryRoom(gs)); if(!p) return true; const vorher=w.getOfferedSalary(p); w.signPlayerFromPool(gs,p.id); return w.getPlayerSalary(p)===vorher ? true : `${vorher} / ${w.getPlayerSalary(p)}`;
  });
  check("Beide Töpfe stehen im Kopf, die Gehälter auch auf dem Markt", () => { w.renderHeader(gs); const a=$("headerChips").textContent; w.switchTab("transfers"); return /Transfers/.test(a) && /Gehälter frei/.test(a) && /Gehälter/.test($("marketResults").textContent) ? true : "fehlt"; });
}
console.log("--- Trainer-Ruf ---");
{
  const { w, gs }=karriere("SV Elversberg"); const ruf=(start,info)=>{ gs.reputation=start; return w.updateReputationForSeason(gs,info); };
  check("Platz 7 mit einem Großklub lässt hohen Ruf sinken", () => { const l=w.getPerformanceLevel(gs,7,1); const r=ruf(95,{position:7,target:1,level:l,growth:-3}); return r.delta<-8 ? true : r.delta; });
  check("Kleiner Verein auf Platz 8 über Ziel und gewachsen: Ruf steigt deutlich", () => { const r=ruf(40,{position:8,target:15,level:w.getPerformanceLevel(gs,8,1),growth:4}); return r.delta>=8 ? true : r.delta; });
  check("Meister der 3. Liga verliert keinen Ruf", () => { const r=ruf(40,{position:1,target:2,level:w.getPerformanceLevel(gs,1,3),promoted:true,growth:2}); return r.delta>0 ? true : r.delta; });
  check("Platz 5 bei Ziel 9 führt auch in 15 Jahren nicht zur Weltklasse", () => { gs.reputation=40; for(let i=0;i<15;i++) w.updateReputationForSeason(gs,{position:5,target:9,level:56,growth:0}); return gs.reputation>=60 && gs.reputation<=75 ? true : gs.reputation; });
  check("Dauermeister erreicht die Weltklasse erst nach Jahren", () => { gs.reputation=40; let n=0; while(gs.reputation<85&&n<20){ w.updateReputationForSeason(gs,{position:1,target:1,level:80,champion:true,growth:0}); n++; } return n>=4 && n<=8 ? true : `${n} Saisons`; });
  check("Anfragen kommen nur von Vereinen, zu denen der Ruf passt", () => { gs.reputation=52; const rnd=w.Math.random; let zu=0; for(let i=0;i<40;i++) w.generateSuccessOffers(gs,3,15).forEach(o=>{ if(w.getJobRequirement(o.strength)>60) zu++; }); return zu===0 ? true : `${zu} zu große`; });
}
console.log("--- Eine Saison und Vereinswechsel ---");
{
  const { w, gs, $ }=karriere("VfB Stuttgart"); schwaechen(w,gs,8); w.syncOwnClubStrength(gs); gs.budget=90000000; saison(w,gs);
  const sagt=(von,sätze)=>gs.phone.msgs.some(m=>m.from===von&&sätze.some(s=>m.text.includes(s)));
  check("Saisonende: Der Verein holt sich die Hälfte des Überschusses", () => gs.clubReserve>10000000 ? true : gs.clubReserve);
  check("Geld da, Mannschaft schlechter: der Präsident merkt sich das", () => sagt("praesident",["Das merke ich mir","wie ein Huhn"]) ? true : "kein Hinweis");
  check("Er sagt im neuen Sommer, was er einbehalten hat", () => { const n=gs.phone.n; gs.pendingYouthCandidates=null; w.startNextSeason(); return gs.phone.msgs.some(m=>m.id>n&&m.from==="praesident"&&/einkassiert|hab ich mir geholt/.test(m.text)) ? true : gs.phone.msgs.filter(m=>m.id>n&&m.from==="praesident").map(m=>m.text).join(" | "); });
  check("Neuer Verein: eigene Kasse, eigener Anspruch, neue Budgets", () => {
    const ziel=w.getAllLeagueClubs(gs).find(c=>c.name==="SV Elversberg")||w.getAllLeagueClubs(gs)[30]; w.acceptJobOffer(ziel.name);
    return gs.clubReserve===0 && gs.clubAmbition<80 && gs.finance.season===gs.season && w.getSalaryFrame(gs)<9000000 ? true : JSON.stringify([gs.clubReserve,gs.clubAmbition,w.getSalaryFrame(gs)]);
  });
  check("Keine Laufzeitfehler", () => w.__errors.length ? w.__errors.join(" | ") : true);
}
console.log(fails===0?"\nAlle Prüfungen bestanden.":`\n${fails} Prüfung(en) fehlgeschlagen.`); process.exit(fails?1:0);
