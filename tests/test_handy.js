// Trainerhandy: Zustellung, Fragen und Antworten, Zusagen, Ansagen, Chats, alte Spielstände.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const roh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...roh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K={PHONE_LINES,PHONE_ASKS,PHONE_CONTACTS,PHONE_PER_DAY,PHONE_MAX,CLAIMS,CLAIMS_PER_SEASON,CLAIM_GAP,CLAIM_KEPT_PATIENCE,CLAIM_BROKEN_PATIENCE,DIAGNOSES,VOW_HOPE_MORALE,VOW_KEPT_MORALE,VOW_BROKEN_MORALE,UNHAPPY_IGNORED_MORALE};";
function karriere(verein){
  const dom=new JSDOM(roh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:new VirtualConsole()});
  const w=dom.window; w.__errors=[]; w.addEventListener("error",e=>w.__errors.push(e.message)); w.eval(code);
  w.document.getElementById("clubSelect").value=verein; w.startCareer(); w.gameState.liveMatches=false;
  return { w, gs:w.gameState, K:w.K, $:id=>w.document.getElementById(id) };
}
let fails=0;
function check(l,fn){ let r; try{ r=fn(); }catch(e){ r=e.message+" "+(e.stack||"").split("\n").slice(1,3).map(x=>x.trim()).join(" "); } const ok=r===true||r===undefined; console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok) fails++; }
const zu=w=>w.document.querySelectorAll(".modalOverlay.show").forEach(e=>e.classList.remove("show"));

const { w, gs, K, $ }=karriere("VfB Stuttgart");
const leer=()=>{ gs.phone.msgs=[]; gs.phone.marks={}; };
const frage=k=>gs.phone.msgs.find(m=>m.ask&&m.ask.k===k);
const antworten=(m,text)=>{ const i=w.getAskOptions(gs,m).findIndex(o=>o.t.startsWith(text)); if(i<0) throw new Error(`Antwort „${text}“ fehlt: ${w.getAskOptions(gs,m).map(o=>o.t).join(" | ")}`); return w.answerCall(gs,m.id,i); };

console.log("--- Karrierestart ---");
check("Zum Einstand melden sich Präsident und Co-Trainer", () => {
  const von=gs.phone.msgs.map(m=>m.from); return von.includes("praesident")&&!!frage("bau")&&!!frage("lager") ? true : von.join(", ");
});
check("Der Präsident nennt Budget und Ziel", () => { const t=gs.phone.msgs.filter(x=>x.from==="praesident"&&!x.ask).map(x=>x.text); return t.some(x=>x.includes(gs.board.goalLabel)&&/Mio\.|\d{3}\.000/.test(x)) ? true : t.join(" | "); });

console.log("--- Sätze ---");
check("Jede Gruppe hat Sätze, keine Symbole, keine Gedankenstriche", () => {
  const schlecht=Object.entries(K.PHONE_LINES).flatMap(([k,l])=>!l.length?[k+" leer"]:l.filter(s=>/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]| [–—] |  /u.test(s)).map(s=>`${k}: ${s}`));
  return schlecht.length ? schlecht.slice(0,3).join(" | ") : true;
});
check("Am Satzanfang groß, mitten im Satz klein", () => {
  const a=w.fillLine("{n} Pleiten.",{n:"drei"}), b=w.fillLine("Es sind {n} Mann. {n} zu viel.",{n:"drei"}), c=w.fillLine("{geld} für dich.",{geld:"2,5 Mio."});
  return a==="Drei Pleiten."&&b==="Es sind drei Mann. Drei zu viel."&&c==="2,5 Mio. für dich." ? true : [a,b,c].join(" | ");
});
check("Nie zweimal derselbe Satz hintereinander", () => {
  for(const [k,l] of Object.entries(K.PHONE_LINES)){ if(l.length<2) continue; let vor=null; for(let i=0;i<12;i++){ const s=w.phoneLine(gs,k,null); if(s===vor) return k; vor=s; } } return true;
});
check("Gleiche Nachnamen werden unterscheidbar", () => { const t=w.chatNames([{name:"Hugo Costa"},{name:"Rui Costa"},{name:"Max Testmann"}]).join(", "); if(t!=="Hugo Costa, Rui Costa, Testmann") return t;
  const [a,b]=gs.squad, alt=b.name; b.name="Zwilling "+w.lastName(a.name); const voll=w.callName(a); b.name=alt; return voll===a.name ? true : voll; });
check("Beträge wie im Gespräch", () => { const t=[2500000,14000000,750000,1050000,100000000].map(w.chatMoney).join(" / "); return t==="2,5 Mio. / 14 Mio. / 750.000 / 1,05 Mio. / 100 Mio." ? true : t; });

console.log("--- Zustellung ---");
check("Höchstens drei je Termin, die wichtigsten zuerst, je Absender eine", () => {
  leer(); w.withPhone(()=>{ w.ring(gs,"kurve","plainWin",null,{w:10}); w.ring(gs,"doc","fit",{name:"A"},{w:25}); w.ring(gs,"doc","injury",{name:"B",was:"Zerrung",dauer:"zwei Wochen"},{w:75}); w.ring(gs,"co","ideaDone",{idee:"Konter"},{w:35}); w.ring(gs,"kapitaen","losing",{n:"drei"},{w:60}); });
  const von=w.getOpenCalls(gs).map(m=>m.from); return von.join()==="doc,kapitaen,co"&&/Zerrung/.test(gs.phone.msgs.map(m=>m.text).join()) ? true : von.join();
});
check("Fragen kommen immer durch", () => {
  leer(); w.withPhone(()=>{ for(const c of ["doc","kapitaen","co","kurve"]) w.ring(gs,c,"plainLoss",null,{w:90}); w.ring(gs,"praesident","build",null,{ask:["bau"],w:1}); });
  return gs.phone.msgs.length===K.PHONE_PER_DAY&&!!frage("bau") ? true : `${gs.phone.msgs.length}, Frage ${!!frage("bau")}`;
});
check("Der Ticker drängelt sich nicht vor, geht aber nicht verloren", () => {
  leer(); w.withPhone(()=>{ w.tick(gs,"A wechselt zu B.",15); w.tick(gs,"C wechselt zu D.",12); w.ring(gs,"doc","fit",{name:"A"},{w:25}); w.ring(gs,"co","ideaDone",{idee:"X"},{w:35}); });
  const offen=w.getOpenCalls(gs), still=gs.phone.msgs.filter(m=>m.from==="ticker"); return offen.length===3&&offen[0].from==="co"&&still.length===2 ? true : `${offen.map(m=>m.from)} / ${still.length}`;
});
check("Dieselbe Klage kommt erst nach ein paar Spieltagen wieder", () => { leer(); gs.matchday=5; const a=w.mayRingAgain(gs,"x",4); gs.matchday=8; const b=w.mayRingAgain(gs,"x",4); gs.matchday=9; const c=w.mayRingAgain(gs,"x",4); gs.matchday=0; return a&&!b&&c ? true : `${a}${b}${c}`; });

console.log("--- Antworten ---");
check("Trainingslager: gebucht, bezahlt, Frage erledigt", () => {
  leer(); gs.finance.camp=null; w.ring(gs,"co","camp",null,{ask:["lager",{},0]}); const b=gs.budget, m=antworten(frage("lager"),"Südtirol");
  return gs.finance.camp&&gs.budget<b&&m.me&&m.back&&!w.isAskOpen(gs,m) ? true : JSON.stringify(m);
});
const angebot=p=>{ w.ensureOffers(gs); const o=w.createOffer(gs,p,{name:"Real Madrid",strength:92,tier:"div7"},1.2,1.1); w.announceOffer(gs,o); return o; };
check("Angebot annehmen: Spieler weg, Geld da", () => {
  leer(); const p=gs.squad.filter(x=>!x.isOnLoan)[3], o=angebot(p), b=gs.budget; antworten(frage("angebot"),"Verkauft");
  return !gs.squad.includes(p)&&gs.budget>b ? true : "nicht verkauft";
});
check("Angebot vom Tisch: Die Frage schließt sich", () => {
  leer(); const p=gs.squad.filter(x=>!x.isOnLoan)[3], o=angebot(p), m=frage("angebot"), vorher=w.isAskOpen(gs,m); w.removeOffer(gs,o.id);
  return vorher&&!w.isAskOpen(gs,m)&&!w.getAskOptions(gs,m).length ? true : "noch offen";
});
const klage=art=>{ leer(); const p=gs.squad.filter(x=>!x.isOnLoan&&x.pos!=="TW")[6]; delete p.vow; w.setMorale(p,40); w.ring(gs,"kapitaen",art||"unhappy",{name:w.lastName(p.name)},{ask:["sauer",{p:p.id},gs.matchday+1]}); return p; };
check("Einsatz versprochen und gehalten: Laune rauf, Kapitän dankt", () => {
  const p=klage(); antworten(frage("sauer"),"Er spielt"); const hoffnung=w.getMorale(p); gs.matchday++; w.checkVows(gs,{[p.id]:70}); gs.matchday--;
  return hoffnung===40+K.VOW_HOPE_MORALE&&w.getMorale(p)===hoffnung+K.VOW_KEPT_MORALE&&p.vow==null&&gs.phone.msgs.some(m=>m.from==="kapitaen"&&!m.ask) ? true : `${hoffnung} → ${w.getMorale(p)}`;
});
check("Versprochen und gebrochen: Laune im Keller, er schreibt selbst", () => {
  const p=klage(); antworten(frage("sauer"),"Er spielt"); const hoffnung=w.getMorale(p); gs.matchday++; w.checkVows(gs,{[p.id]:0}); gs.matchday--;
  return w.getMorale(p)===hoffnung-K.VOW_BROKEN_MORALE&&gs.phone.msgs.some(m=>m.from==="spieler"&&m.who===w.callName(p)) ? true : `${hoffnung} → ${w.getMorale(p)}`;
});
check("Wer verletzt ausfällt, dem bricht man kein Wort", () => {
  const p=klage(); antworten(frage("sauer"),"Er spielt"); const vorher=w.getMorale(p); gs.matchday++; p.injuredUntilMatchday=gs.matchday; w.checkVows(gs,{}); p.injuredUntilMatchday=0; gs.matchday--; return w.getMorale(p)===vorher&&p.vow==null ? true : `${vorher} → ${w.getMorale(p)}`;
});
check("Liegen gelassen: Der Spieler merkt sich das", () => { const p=klage(), vorher=w.getMorale(p); gs.matchday+=2; w.withPhone(()=>{}); gs.matchday-=2; return w.getMorale(p)===vorher-K.UNHAPPY_IGNORED_MORALE&&frage("sauer").over ? true : `${vorher} → ${w.getMorale(p)}`; });
check("Zwei Tage frei: frischere Beine, dafür fehlt die Abstimmung", () => {
  leer(); gs.squad.forEach(p=>{ p.consecutiveStarts=9; }); w.ring(gs,"co","tired",{liste:"A, B und C"},{ask:["muede",{},gs.matchday]}); antworten(frage("muede"),"Zwei Tage"); const frisch=gs.squad.every(p=>p.consecutiveStarts<9), malus=w.getRestMalus(gs); gs.matchday++; const danach=w.getRestMalus(gs); gs.matchday--;
  return frisch&&malus<0&&danach===0 ? true : `${malus} / ${danach}`;
});
check("Talent hochziehen direkt vom Handy", () => { leer(); const p=w.genYouthPlayer(76,"ZM"); w.addToYouthSquad(gs,p); w.ring(gs,"jugend","youthReady",{name:"X",alter:17},{ask:["profi",{p:p.id},4]}); antworten(frage("profi"),"Hoch"); return gs.squad.includes(p) ? true : "noch in der Jugend"; });

check("Der Präsident lobt nur, wer am Ziel ist", () => {
  const art=(position,target,swing,reward)=>{ leer(); const echt=w.evaluateBoard, tag=w.isBoardCheckpoint; w.isBoardCheckpoint=()=>true; w.evaluateBoard=()=>({position,target,swing,reward:reward||0}); gs.board.patience=70; w.runBoardCheckpoint(); w.evaluateBoard=echt; w.isBoardCheckpoint=tag; return gs.phone.msgs[0].text; };
  const passt=(t,k)=>K.PHONE_LINES[k].some(z=>new RegExp("^"+z.replace(/[.?!]/g,"\\$&").replace(/\{\w+\}/g,".+")+"$").test(t));
  const a=art(3,5,4), b=art(11,9,1), c=art(16,9,-12), d=art(2,6,8,1500000); return passt(a,"checkGood")&&passt(b,"checkOkay")&&passt(c,"checkBad")&&passt(d,"checkReward") ? true : [a,b,c,d].join(" | ");
});

console.log("--- Ansagen ---");
const ansage=(key,gegner)=>{ gs.claims=null; w.ensureClaims(gs); gs.claims.n=1; gs.claims.live=1; leer(); w.ring(gs,"boulevard",K.CLAIMS[key].ask,{gegner:gegner||"",platz:3,derby:"Derby",runde:"Finale",liga:"2. Bundesliga"},{ask:["ansage",{key,nr:1,gegner:gegner||null},gs.matchday]}); return frage("ansage"); };
check("Große Klappe und gewonnen: Vorstand und Kabine freuen sich", () => {
  gs.board.patience=60; const m=ansage("derby","Karlsruher SC"); antworten(m,K.CLAIMS.derby.bold); w.settleClaim(gs,"league","Karlsruher SC","win"); return gs.board.patience===60+K.CLAIM_KEPT_PATIENCE&&gs.phone.msgs.some(x=>x.from==="boulevard"&&!x.ask) ? true : gs.board.patience;
});
check("Große Klappe und verloren: Schlagzeile und Ärger", () => { gs.board.patience=60; const m=ansage("top","FC Bayern München"); antworten(m,K.CLAIMS.top.bold); w.settleClaim(gs,"league","FC Bayern München","loss"); return gs.board.patience===60-K.CLAIM_BROKEN_PATIENCE ? true : gs.board.patience; });
check("Ausweichen kostet nichts und bringt nichts", () => { gs.board.patience=60; const laune=w.getSquadMoraleAverage(gs.squad), m=ansage("top","FC Bayern München"); antworten(m,K.CLAIMS.top.tame); w.settleClaim(gs,"league","FC Bayern München","loss"); return gs.board.patience===60&&Math.abs(w.getSquadMoraleAverage(gs.squad)-laune)<1e-9 ? true : gs.board.patience; });
check("Gemessen wird am genannten Gegner, nicht am nächsten", () => { gs.board.patience=60; const m=ansage("top","FC Bayern München"); antworten(m,K.CLAIMS.top.bold); w.settleClaim(gs,"cup","FC Bayern München","loss"); w.settleClaim(gs,"league","SC Freiburg","loss"); return gs.board.patience===60&&gs.claims.open ? true : gs.board.patience; });
check("Wer von ganz oben redet, bekommt ein höheres Ziel", () => { gs.board.targetPosition=6; const m=ansage("spitze"); antworten(m,K.CLAIMS.spitze.bold); const ziel=gs.board.targetPosition; w.settleSeasonClaim(gs,false,ziel+3); return ziel<6&&gs.claims.long===null ? true : ziel; });

console.log("--- Eine Saison am Handy ---");
const texte=[], jeTermin=[]; const sicherPhone=w.storeCall; w.storeCall=(g,m,f)=>{ texte.push([m.from,m.text]); return sicherPhone(g,m,f); };
leer(); gs.claims=null; gs.squad.forEach(p=>{ delete p.vow; p.consecutiveStarts=0; }); let fragen=0, termine=0;
{ let n=0; while(n++<140&&!gs.seasonEnded){ const vorher=gs.phone.n; w.runNextEvent(); zu(w); gs.board.patience=Math.max(gs.board.patience,60); gs.board.dismissed=false; const neu=gs.phone.msgs.filter(m=>m.id>vorher&&m.fresh); if(gs.seasonEnded) break; termine++; jeTermin.push(neu.length); fragen+=neu.filter(m=>m.ask).length;
    neu.filter(m=>m.ask).forEach(m=>{ const o=w.getAskOptions(gs,m), i=o.findIndex(x=>!x.bleibt); if(i>=0&&m.ask.k!=="angebot") w.answerCall(gs,m.id,i); }); } }
const schnitt=jeTermin.reduce((a,b)=>a+b,0)/Math.max(1,jeTermin.length);
check("Zwei, drei Nachrichten je Termin", () => schnitt>=1.2&&schnitt<=3.3&&Math.max(...jeTermin)<=6 ? true : `${schnitt.toFixed(1)} im Schnitt, höchstens ${Math.max(...jeTermin)}`);
check("Kein Satz mit Lücken oder Rechenfehlern", () => { const s=texte.filter(([,t])=>/[{}]|undefined|NaN|\bnull\b|\.\.|  |^[a-zäöü]/.test(t)); return s.length ? s.slice(0,3).map(x=>x.join(": ")).join(" | ") : true; });
check("Viele verschiedene Sätze", () => { const v=new Set(texte.map(x=>x[1])); return v.size>texte.length*0.75 ? true : `${v.size} von ${texte.length}`; });
check("Der Boulevard fragt ein paar Mal, nie zu oft", () => { const n=texte.filter(([f])=>f==="boulevard").length, c=gs.claims?gs.claims.n:0; return c<=K.CLAIMS_PER_SEASON&&n>=1 ? true : `${c} Fragen, ${n} Texte`; });
check("Der Speicher bleibt klein", () => gs.phone.msgs.length<=K.PHONE_MAX ? true : gs.phone.msgs.length);
w.storeCall=sicherPhone;

console.log("--- Anzeige ---");
check("Startseite: Nachricht mit Absender, Text und Knöpfen", () => {
  leer(); w.ring(gs,"praesident","build",null,{ask:["bau"]}); gs.seasonEnded=false; gs.finance.built=null; w.switchTab("spieltag"); const e=$("phoneList"); return /Präsident/.test(e.textContent)&&e.querySelectorAll(".answers button").length===4 ? true : e.textContent.slice(0,120);
});
check("Die Zahl am Tab zählt offene Fragen", () => { const b=[...w.document.querySelectorAll(".tabBtn")][0]; return b.querySelector(".tabCount")&&b.querySelector(".tabCount").textContent==="1" ? true : b.textContent; });
check("Ein Tipp antwortet, die Antwort bleibt im Chat", () => {
  w.eval($("phoneList").querySelector(".answers button").getAttribute("onclick")); w.openPhone(); w.showChat("praesident|"); const t=$("phoneContent"); const ok=t.querySelectorAll(".bubble.me").length===1&&!t.querySelector(".answers"); w.closePhone(); return ok ? true : t.textContent.slice(0,120);
});
check("Chatliste: neueste zuerst, offene mit Punkt", () => { leer(); w.ring(gs,"doc","fit",{name:"A"}); gs.finance.built=null; w.ring(gs,"praesident","build",null,{ask:["bau"]}); w.openPhone(); const z=[...$("phoneContent").querySelectorAll(".chatRow")]; const ok=z.length===2&&/Präsident/.test(z[0].textContent)&&!!z[0].querySelector(".chatDot")&&!z[1].querySelector(".chatDot"); w.closePhone(); return ok ? true : z.map(x=>x.textContent).join(" | "); });
check("Leeres Handy hat auch etwas zu sagen", () => { leer(); w.renderPhone(gs); return /Genieß es/.test($("phoneList").textContent) ? true : $("phoneList").textContent; });

console.log("--- Alter Spielstand ---");
check("Ohne Handy gespeichert: Es klingelt, alte Felder sind weg", () => {
  const alt=JSON.parse(JSON.stringify(gs)); delete alt.phone; delete alt.idea; delete alt.claims; Object.assign(alt,{philosophy:"konter",tactic:"offensive",training:"offense",log:[{msg:"x"}],news:[{text:"y"}],pressConferences:true,pressHistory:[]}); alt.finance.sponsor="gold";
  w.applyLoadedState(alt); const g=w.gameState; return g.idea==="konter"&&g.phone.msgs.length===1&&g.phone.msgs[0].from==="co"&&["log","news","tactic","training","philosophy","pressConferences","pressHistory"].every(k=>g[k]===undefined)&&g.finance.sponsor===undefined ? true : JSON.stringify([g.idea,g.phone.msgs.map(m=>m.text)]);
});
check("Keine Laufzeitfehler", () => w.__errors.length===0 ? true : w.__errors.join(" | "));
console.log(fails===0?"\nAlle Prüfungen bestanden.":`\n${fails} Prüfung(en) fehlgeschlagen.`); process.exit(fails?1:0);
