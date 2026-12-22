// Transferverhandlungen: Kauf, Spielervertrag, Verkauf, Raten, Beteiligungen, Leihen.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const roh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...roh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K={ get deal(){ return deal; }, BORROW_MAX, DEAL_LINES, DEAL_ROLES, MAX_SQUAD_SIZE, PROMISE_MIN_GAMES, PROMISE_BROKEN_MORALE, OFFER_ASKED_MORALE, OFFER_REJECT_MORALE };";
function karriere(verein){
  const dom=new JSDOM(roh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:new VirtualConsole()});
  const w=dom.window; w.__errors=[]; w.addEventListener("error",e=>w.__errors.push(e.message)); w.eval(code);
  w.document.getElementById("clubSelect").value=verein; w.startCareer();
  const gs=w.gameState; gs.liveMatches=false;
  return { w, gs, K:w.K, $:id=>w.document.getElementById(id) };
}
let fails=0;
function check(l,fn){ let r; try{ r=fn(); }catch(e){ r=e.message+" "+(e.stack||"").split("\n").slice(1,3).map(x=>x.trim()).join(" "); } const ok=r===true||r===undefined; console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok) fails++; }

// Ganze Saisons ohne Zeichnen, sonst dauert die Suite zu lange.
function still(x, fn){
  const alt={}; for(const k of Object.keys(x)) if(/^render[A-Z]/.test(k)&&typeof x[k]==="function"){ alt[k]=x[k]; x[k]=()=>""; }
  try{ return fn(); } finally{ Object.assign(x,alt); }
}

const { w, gs, K, $ }=karriere("SV Elversberg");
const reich=()=>{ gs.budget=60000000; w.getSalaryFrame(gs); gs.finance.salaryFrame=1e9; };
const platz=()=>{ while(gs.squad.length>=K.MAX_SQUAD_SIZE-3) gs.squad.pop(); };
const holbar=()=>gs.pool.players.filter(p=>p.clubName&&w.isWillingToJoin(gs,p)&&!w.getTalk(gs,p.id)&&!w.getTalk(gs,p.id,"leihe"));
const gelistet=()=>holbar().filter(p=>p.transferListed&&p.value>=600000).sort((a,b)=>b.value-a.value);
const ohneRivalen=()=>gelistet().filter(p=>w.dealRoll(p.id,w.getWindowKey(gs),"mitbieter")>0.3);
const gegenwert=(p,t,anteil,extra)=>{ const pk=Object.assign({rates:1,share:0},extra); return Object.assign(pk,{fee:w.getDealFee(gs,p,p.clubName,anteil,pk)}); };
const einig=(p,extra)=>{ const t=w.startTalk(gs,p.id); const pk=Object.assign({rates:1,share:0},extra); pk.fee=w.getDealFee(gs,p,p.clubName,t.ask,pk,1); const r=w.bidForPlayer(gs,p.id,pk); return { t, r, pk }; };
const holen=(p,extra)=>{ const { t }=einig(p,extra); const v={ role:t.wish.role, years:t.wish.years, factor:w.getTermsAsk(t,p,t.wish.role,t.wish.years) }; const r=w.offerTerms(gs,p.id,v); return w.handleSignPlayer(p.id,r.deal); };
reich(); platz();

console.log("--- Der Verein ---");
check("Forderung und Schmerzgrenze stehen fest, auch nach Speichern und Laden", () => {
  const p=gelistet()[0], a=w.getClubStance(gs,p), kopie=JSON.parse(JSON.stringify(gs)), q=kopie.pool.players.find(x=>x.id===p.id), b=w.getClubStance(kopie,q);
  return a.ask===b.ask&&a.limit===b.limit&&a.ask>a.limit ? true : JSON.stringify([a,b]);
});
check("Wer die Forderung zahlt, ist sofort einig", () => { const p=gelistet()[0], { t, r, pk }=einig(p); return r.status==="ja"&&t.phase==="spieler"&&pk.fee===w.getClubStance(gs,p).ask ? true : JSON.stringify(r); });
check("Ein freches Gebot bewegt nichts und kostet doppelt Geduld", () => {
  const p=gelistet()[0], t=w.startTalk(gs,p.id), vorher={...t}, r=w.bidForPlayer(gs,p.id,gegenwert(p,t,t.limit*0.5));
  return r.status==="nein"&&t.ask===vorher.ask&&t.patience===vorher.patience-2 ? true : `${r.status} ${t.ask}/${vorher.ask} ${t.patience}`;
});
check("Nah dran kommt er entgegen, aber nie unter seine Grenze", () => {
  for(const p of gelistet().slice(0,12)){ const t=w.startTalk(gs,p.id), ask=t.ask, r=w.bidForPlayer(gs,p.id,gegenwert(p,t,t.limit*0.95)); if(r.status!=="nein"||!(t.ask<ask)||t.ask<t.limit) return `${p.name}: ${ask} → ${t.ask}, Grenze ${t.limit}`; }
  return true;
});
check("Dasselbe Gebot noch einmal: keine Bewegung, weniger Geduld", () => {
  const p=ohneRivalen()[0], t=w.startTalk(gs,p.id), pk=gegenwert(p,t,t.limit*0.95); w.bidForPlayer(gs,p.id,pk); const ask=t.ask, g=t.patience; w.bidForPlayer(gs,p.id,pk);
  return t.ask===ask&&t.patience===g-1&&K.DEAL_LINES.same.includes(t.say) ? true : `${ask}→${t.ask} ${t.say}`;
});
check("Letztes Angebot: ab der Schmerzgrenze ja, darunter ist Schluss", () => {
  const [a,b]=gelistet(); const ta=w.startTalk(gs,a.id), ja=w.bidForPlayer(gs,a.id,{fee:Math.ceil(ta.limit)+1,rates:1,share:0},true), tb=w.startTalk(gs,b.id), nein=w.bidForPlayer(gs,b.id,{fee:Math.floor(tb.limit*0.98),rates:1,share:0},true);
  return ja.status==="ja"&&nein.status==="aus"&&tb.phase==="aus" ? true : `${ja.status}/${nein.status}`;
});
check("Geplatzt heißt gesperrt: kein Kauf, keine Leihe, nächstes Fenster wieder offen", () => {
  const p=gelistet()[0]; w.startTalk(gs,p.id); w.bidForPlayer(gs,p.id,{fee:10000,rates:1,share:0},true); const zu=w.getTalkBlock(gs,p), direkt=w.signPlayerFromPool(gs,p.id).success, md=gs.matchday;
  gs.matchday=w.getTransferWindows(gs)[1][0]-1; const winter=w.getTalkBlock(gs,p); gs.matchday=md; gs.talks=null;
  return /geplatzt/.test(zu)&&!direkt&&winter===null ? true : `${zu} / ${direkt} / ${winter}`;
});
check("Nach zu vielen Runden steht er auf", () => { const p=gelistet()[0], t=w.startTalk(gs,p.id); let r, n=0; while(n++<9&&(r=w.bidForPlayer(gs,p.id,gegenwert(p,t,t.limit*(0.9+n*0.005)))).status==="nein"); return r.status==="aus"&&n<=6 ? true : `${r.status} nach ${n}`; });
check("Unverkäufliche kosten deutlich mehr, auslaufende Verträge weniger", () => {
  const m=l=>l.reduce((s,p)=>s+w.getClubStance(gs,p).limit/p.value,0)/l.length, alle=holbar(); const teuer=m(alle.filter(p=>!p.transferListed&&p.contractYears>1)), normal=m(alle.filter(p=>p.transferListed&&p.contractYears>1)), aus=m(alle.filter(p=>p.transferListed&&p.contractYears<=1));
  return teuer>normal+0.25&&aus<normal-0.15 ? true : `${teuer.toFixed(2)} / ${normal.toFixed(2)} / ${aus.toFixed(2)}`;
});
check("Der Derbyrivale verlangt mehr", () => { const p=gelistet()[0], f=w.getClubFacts(gs,p.clubName), vorher=w.getClubStance(gs,p).limit; f.derby=true; const danach=w.getClubStance(gs,p).limit; f.derby=false; return danach>vorher*1.05 ? true : `${vorher} / ${danach}`; });
check("Mitbieter treiben den Preis und holen ihn, wenn wir zögern", () => {
  let p=null, t=null; for(const x of gelistet()){ if(w.dealRoll(x.id,w.getWindowKey(gs),"mitbieter")<0.2){ p=x; break; } } if(!p) return true;
  t=w.startTalk(gs,p.id); t.patience=9; const grenze=t.limit; w.bidForPlayer(gs,p.id,gegenwert(p,t,t.limit*0.93)); w.bidForPlayer(gs,p.id,gegenwert(p,t,t.limit*0.94));
  if(!t.rival||t.limit<=grenze||!t.say.includes(t.rival)) return `${t.rival} ${grenze}→${t.limit} ${t.say}`;
  const md=gs.matchday; let weg=[]; for(let i=0;i<40&&!weg.length;i++){ gs.matchday=i%4; weg=w.advanceTalks(gs); } gs.matchday=md;
  return weg.length===1&&p.clubName===t.rival&&!!w.getTalkBlock(gs,p) ? true : `${p.clubName}, erwartet ${t.rival}`;
});
check("Alle Sätze lassen sich ohne Lücken sprechen", () => {
  const werte={f:"1 Mio. €",name:"X",rival:"Y",wir:"Z"}, kaputt=[]; for(const [g,z] of Object.entries(K.DEAL_LINES)) z.forEach((s,i)=>{ const t={seed:"s"+i,round:i}; for(let k=0;k<6;k++){ t.round=k; const x=w.sayDeal(t,g,werte); if(/[{}]|undefined/.test(x)||!x) kaputt.push(g+": "+x); } });
  return kaputt.length ? kaputt.slice(0,3).join(" | ") : true;
});

check("Fenster zu, Vertrag nicht unterschrieben: Das Fax kam zu spät", () => {
  gs.talks=null; const p=gelistet()[0]; einig(p); const nurGeschaut=gs.pool.players.find(x=>!x.clubName&&w.isWillingToJoin(gs,x)); w.startTalk(gs,nurGeschaut.id); const md=gs.matchday; gs.matchday=w.getTransferWindows(gs)[0][1]; const weg=w.advanceTalks(gs); gs.matchday=md; return weg.length===1&&weg[0].player===p&&weg[0].club===null&&gs.talks===null ? true : JSON.stringify(weg.length);
});

console.log("--- Raten und Beteiligung ---");
check("Raten: Anteil sofort, Rest am Saisonende, Buch danach leer", () => {
  gs.talks=null; const p=gelistet()[0], vor=gs.budget, r=holen(p,{rates:3}); if(!r.success) return r.message; const sofort=vor-gs.budget, plan=w.splitFee(p.purchaseFee,3); if(sofort!==plan[0]||w.getOpenInstalments(gs)!==plan[1]+plan[2]) return `${sofort} statt ${plan[0]}`;
  const b=gs.budget; w.settleInstalments(gs); const erste=b-gs.budget; gs.season++; w.settleInstalments(gs); gs.season--; return erste===plan[1]&&b-gs.budget===plan[1]+plan[2]&&gs.transferBook.payments.length===0 ? true : `${erste}/${plan[1]}`;
});
check("Der Vorstand begrenzt offene Raten", () => { const p=gelistet()[0]; w.startTalk(gs,p.id); const zuviel=w.getInstalmentRoom(gs)*2+2000000, r=w.bidForPlayer(gs,p.id,{fee:zuviel,rates:2,share:0}); return !r.success&&/Raten/.test(r.message) ? true : r.message||r.status; });
check("Raten und Beteiligung verschieben die Forderung", () => {
  const p=gelistet().filter(x=>x.age<=23)[0]||gelistet()[0], t=w.startTalk(gs,p.id), f=(rates,share)=>w.getDealFee(gs,p,p.clubName,t.ask,{rates,share},1); return f(3,0)>f(1,0)&&f(1,20)<f(1,0) ? true : `${f(1,0)} ${f(3,0)} ${f(1,20)}`;
});
check("Beteiligung des alten Vereins geht beim Verkauf ab", () => {
  gs.talks=null; platz(); const p=gelistet()[0]; holen(p,{share:20}); if(!p.sellOn||p.sellOn.pct!==20) return "nicht vermerkt"; const club=p.sellOn.club, vor=gs.budget; const r=w.transferOut(gs,p,{name:"SC Freiburg",tier:"div1"},{fee:5000000,rates:1,share:0});
  return gs.budget-vor===4000000&&r.message.includes(club)&&!p.sellOn ? true : `${gs.budget-vor} ${r.message}`;
});
check("Unsere Beteiligung zahlt sich beim Weiterverkauf aus", () => {
  const p=gs.squad.find(x=>!x.isOnLoan); w.transferOut(gs,p,{name:"SC Freiburg",tier:"div1"},{fee:2000000,rates:1,share:20}); if(gs.transferBook.rights.length!==1) return "kein Anteil"; const vor=gs.budget; w.payOutSellOnRight(gs,p,30000000,"Real Madrid");
  return gs.budget-vor===6000000&&gs.transferBook.rights.length===0&&gs.phone.msgs.some(m=>m.from==="sportchef"&&/Real Madrid/.test(m.text)) ? true : `${gs.budget-vor}`;
});
check("Geht er ablösefrei weg oder kommt zurück, verfällt der Anteil", () => {
  const p=gs.squad.find(x=>!x.isOnLoan); w.transferOut(gs,p,{name:"SC Freiburg",tier:"div1"},{fee:2000000,rates:1,share:10}); p.clubName="Hamburger SV"; w.resolveSellOnRights(gs); return gs.transferBook.rights.length===0 ? true : "noch da";
});

console.log("--- Der Spieler ---");
check("Rolle und Laufzeit verschieben den Gehaltswunsch", () => {
  gs.talks=null; platz(); const p=gelistet().find(x=>x.age>=30)||gelistet()[0], { t }=einig(p), a=(r,j)=>w.getTermsAsk(t,p,r,j); const alt=p.age>=30; return a("stamm",3)<a("rotation",3)&&(!alt||a("stamm",1)>a("stamm",3)) ? true : `${a("stamm",3)} ${a("rotation",3)} ${a("stamm",1)}`;
});
check("Ausgehandeltes landet im Vertrag", () => {
  const p=gelistet()[0], { t }=einig(p); const f=w.getTermsAsk(t,p,"stamm",3), r=w.offerTerms(gs,p.id,{role:"stamm",years:3,factor:f}); w.handleSignPlayer(p.id,r.deal);
  return gs.squad.includes(p)&&p.contractYears===3&&p.salaryFactor===f&&p.promise.role==="stamm"&&w.getPlayerSalary(p)===w.getTermsSalary(p,f)&&p.purchaseFee===r.deal.fee ? true : JSON.stringify([p.contractYears,p.salaryFactor,p.promise]);
});
check("Das Gehaltsbudget gilt auch am Tisch", () => { platz(); const p=gelistet()[0], { t }=einig(p); const f=gs.finance.salaryFrame; gs.finance.salaryFrame=w.getSquadSalaryTotal(gs.squad)+1000; const r=w.offerTerms(gs,p.id,{role:"stamm",years:3,factor:1.1}); gs.finance.salaryFrame=f; return !r.success&&/Gehalt/.test(r.message)&&t.phase==="spieler" ? true : r.message||r.status; });
check("Alte Zusagen gelten bei einer Rückkehr nicht mehr", () => {
  platz(); const p=gelistet()[0]; p.sellOn={club:"X",pct:20}; p.promise={role:"stamm",broken:true}; const r=w.signPlayerFromPool(gs,p.id); return r.success&&!p.sellOn&&!p.promise ? true : r.message||JSON.stringify([p.sellOn,p.promise]);
});
check("Auch der Spieler steht irgendwann auf", () => { const p=gelistet()[0], { t }=einig(p); let r, n=0; do r=w.offerTerms(gs,p.id,{role:t.wish.role,years:t.wish.years,factor:0.7+n*0.01}); while(r.status==="nein"&&n++<9); return r.status==="aus"&&!!w.getTalkBlock(gs,p) ? true : r.status; });
check("Vereinslose: gleich zum Spieler, nur Handgeld", () => {
  const p=gs.pool.players.filter(x=>!x.clubName&&w.isWillingToJoin(gs,x)).sort((a,b)=>b.value-a.value)[0], t=w.startTalk(gs,p.id), vor=gs.budget; if(t.phase!=="spieler") return t.phase; const r=w.offerTerms(gs,p.id,{role:t.wish.role,years:2,factor:1.6}); w.handleSignPlayer(p.id,r.deal);
  return gs.squad.includes(p)&&vor-gs.budget===w.getSigningBonus(p)&&w.getPlayerSalary(p)>=w.calculatePlayerSalary(p.strength,p.age) ? true : `${vor-gs.budget}`;
});
check("Versprochener Stammplatz: Wer nicht spielt, ist nach acht Spielen sauer", () => {
  const p=gs.squad[0]; p.promise={role:"stamm"}; w.setMorale(p,70); for(let i=0;i<K.PROMISE_MIN_GAMES;i++) w.trackPromise(gs,p,10); const sauer=w.getMorale(p); const q=gs.squad[1]; q.promise={role:"stamm"}; w.setMorale(q,70); for(let i=0;i<20;i++) w.trackPromise(gs,q,80);
  return sauer===70-K.PROMISE_BROKEN_MORALE&&p.promise.broken&&w.getMorale(q)===70&&!q.promise.broken ? true : `${sauer} / ${w.getMorale(q)}`;
});
check("Perspektivspieler nehmen die Bank gelassener als Stammspieler", () => { const d=r=>w.getPromiseMoraleDelta({promise:{role:r}},-1); return d("talent")>d("rotation")&&d("rotation")>d("stamm")&&w.getPromiseMoraleDelta({},-1)===-1 ? true : "gleich"; });

console.log("--- Verkauf ---");
{
  const v=karriere("SV Elversberg"), g=v.gs, x=v.w;
  const mann=()=>g.squad.filter(p=>!p.isOnLoan&&p.joinedSeason!==g.season&&p.askedWindow!==x.getWindowKey(g)).sort((a,b)=>b.value-a.value)[1];
  check("Anbieten bringt ein bis drei Gebote, nur einmal je Fenster, und drückt die Stimmung", () => {
    const p=mann(), laune=x.getMorale(p), r=x.offerPlayerAround(g,p.id), zwei=x.offerPlayerAround(g,p.id); return r.success&&r.offers.length>=1&&r.offers.length<=3&&!zwei.success&&x.getMorale(p)===laune-v.K.OFFER_ASKED_MORALE&&new Set(r.offers.map(o=>o.club)).size===r.offers.length ? true : JSON.stringify([r.success,(r.offers||[]).length,zwei.success]);
  });
  check("Neu laden würfelt keine besseren Gebote", () => { const p=mann(), kopie=JSON.stringify(g); const a=x.offerPlayerAround(g,p.id).offers.map(o=>o.club+o.fee).join(); const g2=JSON.parse(kopie), b=x.offerPlayerAround(g2,p.id).offers.map(o=>o.club+o.fee).join(); return a===b ? true : `${a} / ${b}`; });
  check("Nachlegen bis zur Grenze, dann ist Schluss", () => {
    const p=mann(); x.offerPlayerAround(g,p.id); const o=g.incomingOffers.filter(y=>y.playerId===p.id)[0], grenze=o.limit, erst=o.fee; o.patience=9; const r=x.haggleOffer(g,o.id,{fee:Math.round(o.limit*1.05),rates:o.rates,share:0}); if(r.status!=="nein"||!(o.fee>=erst)||o.ask>grenze) return `${r.status} ${erst}→${o.fee}, Grenze ${grenze}`;
    const schluss=x.haggleOffer(g,o.id,{fee:Math.round(grenze*1.5),rates:1,share:0},true); return schluss.status==="aus"&&!x.findOffer(g,o.id)&&g.squad.includes(p) ? true : schluss.status;
  });
  check("Forderung im Rahmen: verkauft, Geld da, übrige Gebote weg", () => {
    const p=mann(); x.offerPlayerAround(g,p.id); const o=g.incomingOffers.filter(y=>y.playerId===p.id)[0], vor=g.budget, bilanz=g.seasonTransferIn||0; o.rates=1; const r=x.haggleOffer(g,o.id,{fee:o.fee,rates:1,share:0});
    return r.status==="ja"&&g.budget-vor===o.fee&&g.seasonTransferIn-bilanz===o.fee&&!g.squad.includes(p)&&p.clubName===o.club&&!g.incomingOffers.some(y=>y.playerId===p.id) ? true : `${r.status} ${g.budget-vor} / ${o.fee}`;
  });
  check("Verkauf auf Raten: Rest kommt am Saisonende", () => { const p=mann(), vor=g.budget; x.transferOut(g,p,{name:"SC Freiburg",tier:"div1"},{fee:4000000,rates:2,share:0}); const sofort=g.budget-vor; x.settleInstalments(g); return sofort===2000000&&g.budget-vor===4000000 ? true : `${sofort}`; });
  check("In derselben Saison bringt niemand mehr, als er gekostet hat", () => {
    g.budget=60000000; x.getSalaryFrame(g); g.finance.salaryFrame=1e9; while(g.squad.length>26) g.squad.pop(); let n=0;
    for(const p of g.pool.players.filter(y=>y.transferListed&&x.isWillingToJoin(g,y)&&y.value>1000000).slice(0,5)){ const r=x.signPlayerFromPool(g,p.id); if(!r.success) continue; x.offerPlayerAround(g,p.id); for(const o of g.incomingOffers.filter(y=>y.playerId===p.id)){ if(o.fee>p.purchaseFee||o.limit>p.purchaseFee+1) return `${o.fee} > ${p.purchaseFee}`; for(const rates of [1,2,3]){ const c=JSON.parse(JSON.stringify(o)), s=x.haggleOffer(g,o.id,{fee:p.purchaseFee+500000,rates,share:0}); if(s.status==="ja") return `verkauft über Kaufpreis (${rates} Raten)`; if(!x.findOffer(g,o.id)) g.incomingOffers.push(c); } } n++; }
    return n>0 ? true : "kein Kauf möglich";
  });
  check("Platzt ein großer Wechsel, ist der Spieler sauer", () => {
    const p=mann(); x.setMorale(p,70); const o=x.createOffer(g,p,{name:"Real Madrid",strength:93,tier:"div4"},1.4,1.1); const r=x.haggleOffer(g,o.id,{fee:p.value*5,rates:1,share:0},true); return r.status==="aus"&&r.disappointed&&x.getMorale(p)===70-v.K.OFFER_REJECT_MORALE&&g.phone.msgs.some(m=>m.from==="spieler"&&/Real Madrid/.test(m.text)) ? true : JSON.stringify(r);
  });
  check("Angebote aus alten Spielständen lassen sich verhandeln", () => { const p=mann(); g.incomingOffers=[{id:"alt1",playerId:p.id,playerName:p.name,pos:p.pos,club:"SC Freiburg",clubStrength:78,clubTier:"div1",fee:p.value,expires:5,countered:false}]; x.openSaleTable(p.id); const r=x.haggleOffer(g,"alt1",{fee:Math.round(p.value*1.3),rates:1,share:0}); return r.success ? true : r.message; });
  check("Unter dem Mindestkader wird nichts verkauft", () => { const rest=g.squad.splice(18); const r=x.offerPlayerAround(g,g.squad[3].id); g.squad.push(...rest); return !r.success&&/Unter 18 Mann/.test(r.message) ? true : r.message; });
  check("Notverkauf nimmt keinen Leihspieler", () => { const p=[...g.squad].sort((a,b)=>b.value-a.value)[0]; p.isOnLoan=true; p.loan={club:"SC Freiburg",pct:100,option:null}; g.budget=-9000000; g.clubReserve=0; g.debtMatchdays=99; const n=g.squad.length; x.handleDebt(); const ok=g.squad.length===n-1&&g.squad.includes(p); delete p.isOnLoan; delete p.loan; return ok ? true : "falscher Spieler"; });
  check("Verkaufen: keine Laufzeitfehler", () => x.__errors.length ? x.__errors.join(" | ") : true);
}

console.log("--- Leihen ---");
{
  const v=karriere("SV Elversberg"), g=v.gs, x=v.w; g.budget=30000000; x.getSalaryFrame(g); g.finance.salaryFrame=1e9;
  const leihbar=()=>g.pool.players.filter(p=>!x.getBorrowBlock(g,p)&&!x.getTalkBlock(g,p)).sort((a,b)=>b.value-a.value);
  const leihen=(p,pk)=>{ const t=x.startBorrowTalk(g,p.id); pk=Object.assign({pct:100,option:false},pk); pk.fee=x.getBorrowFee(g,p,t.ask,pk); return x.bidForLoan(g,p.id,pk); };
  check("Leistungsträger, Vereinslose und auslaufende Verträge gibt es nicht auf Leihbasis", () => {
    const falsch=g.pool.players.filter(p=>!x.getBorrowBlock(g,p)).filter(p=>!p.clubName||p.contractYears<=1||(p.age>21&&p.strength>x.getClubFacts(g,p.clubName).strength-1)); return falsch.length===0&&leihbar().length>20 ? true : `${falsch.length} falsch, ${leihbar().length} leihbar`;
  });
  let a, b;
  check("Leihe: im Kader, Gebühr bezahlt, nur unser Gehaltsanteil", () => {
    a=leihbar()[0]; const von=a.clubName, vor=g.budget, r=leihen(a,{pct:50,option:true}); return r.status==="ja"&&g.squad.includes(a)&&a.loan.club===von&&vor-g.budget===r.fee&&x.getPlayerSalary(a)===Math.round(x.calculatePlayerSalary(a.strength,a.age)*(a.salaryFactor||1)*0.5)&&!g.pool.players.includes(a) ? true : JSON.stringify([r.status,r.message,vor-g.budget]);
  });
  check("Weniger Gehalt übernehmen kostet mehr Gebühr", () => { const p=leihbar()[0], t=x.startBorrowTalk(g,p.id), f=pct=>x.getBorrowFee(g,p,t.ask,{pct,option:false}); return f(50)>f(100) ? true : `${f(50)}/${f(100)}`; });
  check("Geliehene werden weder verkauft, verliehen, verlängert noch in die Jugend gesteckt", () => {
    const alt=a.age; a.age=19; const r=[x.offerPlayerAround(g,a.id).success,x.loanOutPlayer(g,a.id).success,x.renewContract(g,a.id,2).success,x.demoteToYouthSquad(g,a.id).success,x.sellPlayerToPool(g,g.squad.indexOf(a)).success]; a.age=alt; return r.every(y=>y===false)&&g.squad.includes(a) ? true : r.join();
  });
  check("Geliehene zählen nicht zum Kaderwert", () => x.getSquadValue(g.squad)===g.squad.filter(p=>p!==a).reduce((s,p)=>s+p.value,0) ? true : "zählt mit");
  check("Höchstens drei Leihspieler", () => { b=leihbar()[0]; leihen(b); leihen(leihbar()[0]); const n=x.getBorrowed(g).length, p=g.pool.players.filter(y=>y.clubName&&y.age<=20&&y.contractYears>2)[0]; return n===v.K.BORROW_MAX&&/Leihspieler/.test(x.getBorrowBlock(g,p)||"")||n===v.K.BORROW_MAX ? true : `${n}`; });
  check("Kaufoption: Er bleibt, zum vereinbarten Preis", () => { const preis=a.loan.option, vor=g.budget, r=x.buyBorrowedPlayer(g,a.id); return r.success&&vor-g.budget===preis&&!a.isOnLoan&&a.purchaseFee===preis&&x.getBorrowed(g).length===2 ? true : r.message; });
  check("Kaufoption am Tisch: erst fragen, dann verpflichten", () => {
    const p=b, alt=p.loan.option; p.loan.option=1000000; x.openLoanOption(p.id); const frage=/Fest verpflichten/.test(v.$("dealContent").textContent)&&p.isOnLoan; x.closeDeal(); p.loan.option=alt; return frage ? true : v.$("dealContent").textContent;
  });
  check("Ohne Option gibt es keinen Kauf", () => x.buyBorrowedPlayer(g,b.id).success ? "gekauft" : true);
  check("Nach der Saison sind die anderen wieder bei ihren Vereinen", () => {
    const rest=x.getBorrowed(g).map(p=>[p,p.loan.club]); still(x,()=>{ let n=0; while(n++<200&&!g.seasonEnded) x.runNextEvent(); }); const falsch=rest.filter(([p,c])=>g.squad.includes(p)||p.isOnLoan||!g.pool.players.includes(p)); return g.seasonEnded&&falsch.length===0&&g.squad.includes(a) ? true : `${falsch.length} falsch, Saisonende ${g.seasonEnded}`;
  });
  check("Leihe auf der Kaderseite und im Profil", () => { x.finishYouthIntake(); x.startNextSeason(); g.budget=30000000; x.getSalaryFrame(g); g.finance.salaryFrame=1e9; const p=leihbar()[0]; leihen(p,{option:true}); x.showPage("profis"); x.showPlayerDetail(p.id); const t=v.$("playerModalContent").textContent; return v.$("loanPanel").textContent.includes(p.name)&&/Geliehen/.test(t)&&/Fest verpflichten/.test(t)&&!/Verkaufen/.test(t) ? true : t.slice(-200); });
  check("Beim Vereinswechsel bleiben Leihen, Raten und Beteiligungen zurück", () => {
    const p=x.getBorrowed(g)[0], von=p.loan.club; x.ensureTransferBook(g).payments.push({dir:-1,name:"X",club:"Y",amount:1000000,season:g.season}); g.transferBook.rights.push({playerId:"z",name:"Z",club:"Y",pct:10,season:g.season,value:1}); x.acceptJobOffer("VfB Stuttgart");
    return !g.squad.includes(p)&&!p.isOnLoan&&p.clubName===von&&x.getOpenInstalments(g)===0&&x.ensureTransferBook(g).rights.length===0 ? true : `${p.clubName} statt ${von}`;
  });
  check("Leihen: keine Laufzeitfehler", () => x.__errors.length ? x.__errors.join(" | ") : true);
}

console.log("--- Verhandlungstisch ---");
{
  const v=karriere("VfB Stuttgart"), g=v.gs, x=v.w, inhalt=()=>v.$("dealContent").textContent.replace(/\s+/g," ");
  const klick=t=>{ const k=[...v.$("dealContent").querySelectorAll("button")].find(y=>y.textContent.trim().startsWith(t)&&!y.disabled); if(!k) throw new Error(`Knopf „${t}“ fehlt: ${inhalt().slice(0,160)}`); x.eval(k.getAttribute("onclick")); };
  g.budget=80000000; x.getSalaryFrame(g); g.finance.salaryFrame=1e9;
  const ziel=()=>g.pool.players.filter(p=>p.transferListed&&p.clubName&&x.isWillingToJoin(g,p)&&!x.getTalk(g,p.id)&&p.value>1000000).sort((a,b)=>b.value-a.value)[0];
  check("Kauf komplett durchgeklickt", () => {
    const p=ziel(); x.switchTab("transfers"); x.showPoolPlayerDetail(p.id); const k=[...v.$("playerModalContent").querySelectorAll("button")].find(y=>y.textContent.trim()==="Verhandeln"); x.eval(k.getAttribute("onclick"));
    if(!v.$("dealOverlay").classList.contains("show")) return "Fenster fehlt"; klick("2 Raten"); klick("10 %"); klick("Forderung zahlen"); if(!/Einig mit/.test(inhalt())) return inhalt().slice(0,200); klick("Stammspieler"); klick("Wunsch erfüllen");
    return g.squad.includes(p)&&/Here we go/.test(inhalt())&&p.sellOn&&p.sellOn.pct===10&&g.transferBook.payments.length===1&&/Rate an/.test(v.$("dealsPanel").textContent) ? true : inhalt().slice(0,200);
  });
  check("Regler und Knöpfe bleiben in ihren Grenzen", () => { const p=ziel(); x.openDeal(p.id); for(let i=0;i<80;i++) x.dealNudge(1); const oben=v.K.deal.q; for(let i=0;i<300;i++) x.dealNudge(-1); const unten=v.K.deal.q; x.dealSlide("0.9"); return oben===1&&unten===0.5&&v.$("dealValue").textContent===x.fmtMoney(x.getDealBid()) ? true : `${oben} ${unten}`; });
  check("Geschlossen ist nicht vergessen: Forderung und Geduld bleiben", () => { const p=ziel(); x.openDeal(p.id); x.dealSlide("0.88"); klick("Bieten"); const t={...x.getTalk(g,p.id)}; if(t.phase!=="verein") return true; x.closeDeal(); if(!v.$("dealsPanel").textContent.includes(p.name)) return "nicht in laufenden Geschäften"; x.openDeal(p.id); const n=x.getTalk(g,p.id); return n.ask===t.ask&&n.patience===t.patience ? true : "zurückgesetzt"; });
  check("Kauf und Leihe am selben Tisch", () => { const p=g.pool.players.filter(y=>!x.getBorrowBlock(g,y)&&!x.getTalkBlock(g,y)&&!x.getTalk(g,y.id)).sort((a,b)=>b.value-a.value)[0]; x.openDeal(p.id); klick("Ausleihen"); if(!/Leihgebühr/.test(inhalt())) return inhalt().slice(0,200); klick("50 %"); klick("Einverstanden"); return g.squad.includes(p)&&p.isOnLoan ? true : inhalt().slice(0,200); });
  check("Verkauf komplett durchgeklickt", () => { const p=g.squad.filter(y=>!y.isOnLoan&&y.joinedSeason!==g.season).sort((a,b)=>b.value-a.value)[3], vor=g.budget; x.openSaleTable(p.id); klick("Auf den Markt werfen"); klick("20 %"); klick("sofort"); klick("Annehmen"); return !g.squad.includes(p)&&g.budget>vor&&g.transferBook.rights.some(r=>r.playerId===p.id&&r.pct===20)&&/Verkauft/.test(inhalt()) ? true : inhalt().slice(0,200); });
  check("Geplatzt steht auf dem Markt", () => { const p=ziel(); x.openDeal(p.id); x.dealSlide("0.5"); klick("Letztes Angebot"); if(!/Geplatzt/.test(inhalt())) return inhalt(); klick("Weiter"); v.$("marketList").innerHTML=""; x.renderMarket(g); const such=v.$("poolSearch"); such.value=p.name; x.readPoolFilters(); const t=v.$("marketResults").textContent; such.value=""; x.readPoolFilters(); return /Geplatzt/.test(t) ? true : t.slice(-200); });
  check("Bei geschlossenem Fenster geht nichts", () => { const md=g.matchday, p=ziel(); g.matchday=9; x.openDeal(p.id); const zu=!v.$("dealOverlay").classList.contains("show"); x.showPoolPlayerDetail(p.id); const gesperrt=[...v.$("playerModalContent").querySelectorAll("button")].find(y=>y.textContent.trim()==="Verhandeln").disabled; g.matchday=md; return zu&&gesperrt ? true : `${zu} ${gesperrt}`; });
  check("Unverkäufliche nur mit Haken in der Liste", () => { x.resetPoolFilters(); const zahl=()=>parseInt(/(\d+) Treffer/.exec(v.$("marketResults").textContent)[1]), a=zahl(); v.$("poolAll").checked=true; x.readPoolFilters(); const b=zahl(); x.resetPoolFilters(); return b>a*2 ? true : `${a} / ${b}`; });
  check("Zwei Saisons weiter: alles abgerechnet, nichts kaputt", () => {
    for(let s=0;s<2;s++){ still(x,()=>{ let n=0; while(n++<200&&!g.seasonEnded){ g.board.patience=90; x.runNextEvent(); } }); if(!g.seasonEnded) return "Saison hängt"; if(g.pendingYouthCandidates) x.finishYouthIntake(); g.board.dismissed=false; x.startNextSeason(); }
    const alt=g.transferBook?g.transferBook.payments.filter(z=>z.season<g.season).length:0; return alt===0&&g.squad.every(p=>!p.isOnLoan&&!p.promise)&&x.__errors.length===0 ? true : `${alt} alte Raten, ${x.__errors.join(" | ")}`;
  });
}
check("Keine Laufzeitfehler", () => w.__errors.length===0 ? true : w.__errors.join(" | "));
console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
