// Das Unerwartete: Lauf und Seuche, Formloch, Endspurt, Angstgegner, Videobeweis.
const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const htmlRoh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...htmlRoh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K=new Proxy({},{get:(_,k)=>eval(k)});";

function neueWelt(verein){
  const vc=new VirtualConsole(); const fehler=[]; vc.on("error",(...a)=>fehler.push(a.join(" ")));
  const dom=new JSDOM(htmlRoh.replace(/<script src="modules\/[^>]*><\/script>\s*/g,""),
    {runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:vc});
  const w=dom.window; w.addEventListener("error",e=>fehler.push(e.message)); w.__fehler=fehler;
  w.eval("try{localStorage.clear();}catch(e){}"); w.eval(code);
  w.document.getElementById("clubSelect").value=verein; w.startCareer(); w.gameState.liveMatches=false;
  return w;
}
let fails=0;
function check(l,fn){ try{ const r=fn(); const ok=r===true||r===undefined;
  console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok)fails++;
} catch(e){ console.log(`FAIL  ${l} -> ${e.message}`);
  console.log(e.stack.split("\n").slice(1,4).map(x=>"      "+x.trim()).join("\n")); fails++; } }
const mittel=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);

const w=neueWelt("VfB Stuttgart"), gs=w.gameState, K=w.K, me=gs.clubName, $=id=>w.document.getElementById(id);
// Zufall festhalten, solange fn laeuft.
const fest=(x,fn)=>{ const r=w.Math.random; w.Math.random=()=>x; try{ return fn(); } finally { w.Math.random=r; } };
const neueSaison=()=>{ gs.season++; gs.matchday=0; return w.ensureSpells(gs).clubs; };

console.log("--- Lauf und Seuche ---");
check("Rund ein Fünftel im Lauf, ein Fünftel mit Seuche, wir nie", () => {
  let auf=0, ab=0, alle=0; for(let i=0;i<12;i++){ const s=neueSaison(); if(s[me]) return "eigener Verein dabei"; alle+=w.getAllLeagueClubs(gs).length-1; Object.values(s).forEach(x=>x.d>0?auf++:ab++); }
  return [auf,ab].every(n=>Math.abs(n/alle-K.SPELL_CHANCE)<0.045) ? true : `${auf} / ${ab} von ${alle}`;
});
check("In der eigenen Liga fängt je Spieltag höchstens eine Geschichte an", () => {
  for(let i=0;i<12;i++){ const s=neueSaison(), tage=gs.teams.filter(t=>s[t.name]).map(t=>s[t.name].from); if(new Set(tage).size!==tage.length) return tage.join(","); if(tage.some(t=>t<1)) return "vor dem ersten Spieltag"; }
  return true;
});
check("Der Grund passt zum Verein, und der genannte Spieler spielt dort", () => {
  gs.uefa.season=gs.season+1; const s=neueSaison(), gesehen=new Set();
  for(const [name,x] of Object.entries(s)){ const g=K.SPELLS[x.why], club=w.findClubEverywhere(gs,name); gesehen.add(x.why);
    if(!!g.up!==(x.d>0)||Math.abs(x.d)<K.SPELL_POINTS[0]||Math.abs(x.d)>K.SPELL_POINTS[1]) return `${name}: ${x.why} ${x.d}`;
    if(g.fits&&!g.fits(gs,club)) return `${name}: ${x.why} passt nicht`;
    if(g.star){ const p=gs.pool.players.find(y=>y.id===x.star); if(!p||p.clubName!==name||!g.star(p)) return `${name}: ${x.why} ohne Spieler`; } }
  return gesehen.size>=8 ? true : `nur ${gesehen.size} Gründe`;
});
check("Dreifachbelastung trifft nur, wer europäisch spielt", () => {
  const drin=new Set(K.UEFA_COMP_ORDER.flatMap(k=>gs.uefa.comps[k].teams.map(t=>t.name))); let n=0;
  for(let i=0;i<10;i++){ gs.uefa.season=gs.season+1; const falsch=Object.entries(neueSaison()).filter(([name,x])=>x.why==="europa"&&++n&&!drin.has(name)); if(falsch.length) return falsch[0][0]; }
  return n>0 ? true : "kommt nie vor";
});
const setze=(name,why,d)=>{ w.ensureSpells(gs).clubs[name]={why,d,from:gs.matchday,to:gs.matchday+10}; };
const gegner=gs.teams.map(t=>t.name).filter(n=>n!==me);
check("Wirkt nur zwischen Anfang und Ende", () => {
  neueSaison(); gs.matchday=5; gs.spells.clubs[gegner[0]]={why:"kabine",d:-8,from:6,to:9}; const vor=w.getSpellPoints(gs,gegner[0]); gs.matchday=6; const an=w.getSpellPoints(gs,gegner[0]); gs.matchday=9; const nach=w.getSpellPoints(gs,gegner[0]);
  return vor===0&&an===-8&&nach===0 ? true : `${vor} ${an} ${nach}`;
});
check("Was bis zum Schluss hält, steht auch in der Abschlusstabelle", () => {
  neueSaison(); const lang=Object.entries(gs.spells.clubs).find(([n,s])=>s.to>=34); gs.matchday=34; const p=w.getSpellPoints(gs,lang[0]); gs.matchday=5; return p!==0 ? true : "weg";
});
check("Mit Seuche holt ein Verein deutlich weniger Punkte", () => {
  gs.matchday=6; gs.spells.clubs={}; const [a,b]=gegner, punkte=()=>{ let p=0; for(let i=0;i<1500;i++){ const r=w.simulateMatch(gs,a,b); p+=r.homeGoals>r.awayGoals?3:r.homeGoals===r.awayGoals?1:0; } return p/1500; };
  const ohne=punkte(); setze(a,"kabine",-9); const mit=punkte(); gs.spells.clubs={}; return mit<ohne-0.25 ? true : `${ohne.toFixed(2)} → ${mit.toFixed(2)}`;
});
check("Der Ticker nennt den Grund, ohne Lücken im Satz", () => {
  const texte=[]; for(const why of Object.keys(K.SPELLS)) for(let i=0;i<4;i++){ const star=K.SPELLS[why].star; const club=gegner.find(n=>!star||w.findSpellStar(gs,n,why)); if(!club) continue;
    gs.phone=null; gs.spells.clubs={}; w.putSpell(gs,{name:club},why,gs.matchday,gs.matchday+9); w.reportSpells(gs); const m=gs.phone&&gs.phone.msgs.at(-1); if(!m||m.from!=="ticker") return `${why}: keine Meldung`; texte.push(m.text); }
  const schlecht=texte.filter(t=>/undefined|null|[{}]|  | \.|^ /.test(t)); gs.spells.clubs={}; return schlecht.length ? schlecht[0] : new Set(texte).size>=20 ? true : `${new Set(texte).size} Sätze`;
});
check("Wer weg will, steht auf dem Transfermarkt", () => {
  const club=gegner[2], p=w.findSpellStar(gs,club,"abgang"); p.transferListed=false; gs.spells.clubs={}; w.putSpell(gs,{name:club},"abgang",gs.matchday,gs.matchday+9); w.reportSpells(gs); gs.spells.clubs={}; return p.transferListed ? true : "nicht gelistet";
});
check("Tabelle, Vereinsfenster und nächstes Spiel zeigen es", () => {
  const spiel=w.getOwnMatchSpec(gs,{type:"league"}), g=w.getOpponentName(gs,spiel); gs.uefa=null; gs.cup.active=false; gs.supercups=null; setze(g,"kabine",-8); w.showPage("liga"); const tab=$("tableStandings").innerHTML, leg=$("tableLegend").textContent;
  w.showClubDetail(g); const fenster=$("clubModalContent").textContent; w.closeClubDetail(); w.renderNextMatch(gs); const karte=$("nextMatchCard").textContent;
  if((tab.match(/spellMark/g)||[]).length!==1) return "Tabelle"; if(!/Seuche/.test(leg)||/Lauf/.test(leg)) return `Legende: ${leg}`;
  return /Seuche: Krach in der Kabine/.test(fenster)&&/Seuche: Krach in der Kabine/.test(karte) ? true : "Text fehlt";
});
check("Ein neuer Trainer kann die Seuche beenden", () => {
  const g=gegner[4]; setze(g,"kabine",-8); fest(0.1,()=>w.cureSpell(gs,g)); const s=gs.spells.clubs[g]; if(s.why!=="trainer"||s.d<=0||s.from<=gs.matchday) return JSON.stringify(s);
  setze(g,"kabine",-8); fest(0.9,()=>w.cureSpell(gs,g)); return gs.spells.clubs[g].why==="kabine" ? true : "immer geheilt";
});
check("Auch ein Favorit weit unter seiner Stärke feuert den Trainer", () => {
  const st=w.getSortedStandings(gs.teams), fav=[...gs.teams].filter(t=>t.name!==me).sort((a,b)=>b.strength-a.strength)[0]; gs.teams.forEach((t,i)=>{ t.points=50-i; t.played=12; }); fav.points=50-11.5; w.ensureCoaches(gs); const alt=gs.coaches[fav.name].name, md=gs.matchday; gs.matchday=w.getBoardCheckpoints(gs)[0];
  fest(0.05,()=>w.checkCoachChanges(gs)); gs.matchday=md; gs.teams.forEach(t=>{ t.points=0; t.played=0; }); return gs.coaches[fav.name].name!==alt ? true : "blieb";
});
check("Winterpause: Der Außenseiter oben und der Favorit unten stehen im Ticker", () => {
  const md=gs.matchday, rang=[...gs.teams].sort((a,b)=>b.strength-a.strength).filter(t=>t.name!==me); gs.teams.forEach((t,i)=>{ t.points=20; }); rang.at(-1).points=40; rang[0].points=2; gs.phone=null; gs.matchday=17; w.reportHalfSeason(gs); gs.matchday=md; gs.teams.forEach(t=>{ t.points=0; });
  const t=gs.phone.msgs.at(-1).text; return t.includes(rang.at(-1).name)&&t.includes(rang[0].name)&&/Platz 1\b/.test(t) ? true : t;
});
check("Der Beste wird nicht mehr immer Meister, Außenseiter kommen nach oben", () => {
  const start=w.getLeaguePool(gs,4), rang=[...start].sort((a,b)=>b.strength-a.strength).map(c=>c.name); let m=0, oben=0; const N=220, md=gs.matchday, sh=gs.shadowLeagues;
  for(let i=0;i<N;i++){ gs.season++; const s=w.createShadowLeague(start); for(let d=0;d<38;d++){ gs.matchday=Math.min(33,d); w.playShadowRound(gs,s); } const t=w.getSortedStandings(s.teams).map(x=>x.name); if(t[0]===rang[0]) m++; if(t.slice(0,6).some(n=>rang.indexOf(n)>=10)) oben++; }
  gs.matchday=md; gs.shadowLeagues=sh; return m/N<0.75&&m/N>0.2&&oben/N>0.15&&oben/N<0.75 ? true : `Favorit ${(m/N*100).toFixed(0)} %, Außenseiter in den Top 6 ${(oben/N*100).toFixed(0)} %`;
});

console.log("\n--- Formloch und Überflieger ---");
const v=neueWelt("Eintracht Frankfurt"), g=v.gameState, Kv=v.K, V=id=>v.document.getElementById(id);
// Vorne steht ein gelernter Stürmer, egal, was der Startkader hergibt.
{ g.formation="4-2-3-1"; const vorn=v.getStartingXIInfo(g.squad,1).allSlots.find(s=>s.slotPos==="ST").player; vorn.pos="ST"; vorn.strength=Math.max(...g.squad.map(p=>p.strength)); }
check("Zwei bis vier Spieler je Halbserie, mal drunter, mal drüber", () => {
  let runter=0, rauf=0; for(let i=0;i<40;i++){ g.season++; g.matchday=i%2?17:0; v.ensureTouches(g); const mit=g.squad.filter(p=>p.touch&&p.touch.season===g.season); if(mit.length<2||mit.length>4) return `${mit.length} Spieler`;
    for(const p of mit){ const [lo,hi]=p.touch.d<0?Kv.TOUCH_DOWN:Kv.TOUCH_UP; if(Math.abs(p.touch.d)<lo||Math.abs(p.touch.d)>hi) return p.touch.d; p.touch.d<0?runter++:rauf++; if(p.touch.from<g.matchday||p.touch.to-p.touch.from<Kv.TOUCH_LENGTH[0]) return JSON.stringify(p.touch); } }
  return runter>30&&rauf>30 ? true : `${runter} / ${rauf}`;
});
check("Je Halbserie nur einmal verteilt, nach der Winterpause neu", () => {
  g.season++; g.matchday=0; v.ensureTouches(g); const a=JSON.stringify(g.squad.map(p=>p.touch)); g.matchday=5; v.ensureTouches(g); const b=JSON.stringify(g.squad.map(p=>p.touch)); g.matchday=17; v.ensureTouches(g); const c=JSON.stringify(g.squad.map(p=>p.touch)); g.matchday=0;
  return a===b&&b!==c ? true : "falsch verteilt";
});
const ohne=()=>g.squad.forEach(p=>{ delete p.touch; p.lastGrades=[]; p.dry=0; });
const loch=(p,d)=>{ p.touch={season:g.season,from:0,to:99,d}; };
const spiel=()=>{ const f=g.fixtures.find(x=>x.home===g.clubName); return { comp:"league", home:f.home, away:f.away }; };
check("Weder Stärke noch Co-Trainer noch Live-Fenster verraten es", () => {
  ohne(); const elf=()=>v.getStartingXI(g.squad,1).map(p=>p.id).join(), st=()=>v.teamRating(g.squad,1), m=()=>v.createOwnMatch(g,spiel()), a=[elf(),st()], ma=m();
  const p=v.getStartingXI(g.squad,1).find(x=>x.pos!=="TW"); loch(p,-12); const mb=m(), platz=mb.slots.find(s=>s.id===p.id).slotPos;
  if(elf()!==a[0]||st()!==a[1]) return "Aufstellung oder Stärke anders"; if(v.getPitchValue(ma,p.id,platz)!==v.getPitchValue(mb,p.id,platz)) return "Wert im Live-Fenster anders";
  return Math.abs(v.getPitchRating(ma)-v.getPitchRating(mb))<1e-9 ? true : "Teamwert im Live-Fenster anders";
});
check("Auf dem Platz fehlt er: weniger Torerwartung", () => {
  ohne(); const r=v.rollNormal; v.rollNormal=()=>0; const lam=()=>{ const m=v.createOwnMatch(g,spiel()); m.minute=1; v.updateMatchLambdas(g,m); return m.lam.own-m.lam.opp; };
  const a=lam(); v.getStartingXI(g.squad,1).slice(0,3).forEach(p=>loch(p,-12)); const b=lam(); v.rollNormal=r; ohne(); return b<a-0.05 ? true : `${a.toFixed(2)} → ${b.toFixed(2)}`;
});
check("Die Noten zeigen es: über eine Note schlechter, und er trifft kaum", () => {
  // Elfmeter und Freistöße schießt ein anderer, sonst trifft er auch im Formloch.
  ohne(); const elf=v.getStartingXI(g.squad,1), st=elf.find(p=>p.pos==="ST"), anderer=elf.find(p=>p.pos==="IV").id; g.roles={penalty:anderer,freekick:anderer}; const lauf=()=>{ const n=[]; let tore=0; for(let i=0;i<160;i++){ const r=v.playOwnMatch(g,spiel()), b=v.rateOwnPlayers(g.squad,r,v.teamRating(g.squad,1)).grades.find(x=>x.id===st.id); if(b){ n.push(b.grade); tore+=b.goals; } } return [mittel(n),tore]; };
   const [a,ta]=lauf(); loch(st,-11); const [b,tb]=lauf(); ohne(); g.roles={}; return b>a+0.9&&tb<ta*0.6 ? true : `Note ${a.toFixed(2)} → ${b.toFixed(2)}, Tore ${ta} → ${tb}`;
});
check("Drei Spiele auf der Bank beenden das Formloch, und der Kapitän sagt es", () => {
  ohne(); g.phone=null; const p=v.getStartingXI(g.squad,1).find(x=>x.pos==="ST"); loch(p,-10); p.lastGrades=[5,5,5]; v.restTouches(g,[]); v.restTouches(g,[]); v.restTouches(g,[p.id]); v.restTouches(g,[]); v.restTouches(g,[]); if(v.getTouch(g,p)!==-10) return "zu früh vorbei";
  if(g.phone&&g.phone.msgs.length) return "zu früh gemeldet"; v.setBenched(g,p.id,true); v.restTouches(g,[]); if(v.getTouch(g,p)!==0) return "bleibt"; const m=g.phone.msgs.at(-1); if(m.from!=="kapitaen"||!m.text.includes(v.callName(p))||p.lastGrades.length) return m.text;
  const a=v.getAskOptions(g,m); if(a.length!==2) return "keine Antwort möglich"; v.answerCall(g,m.id,0); return !p.benched&&!!m.back ? true : "sitzt noch";
});
check("Auf die Bank heißt auf die Bank, auch nicht auf einem anderen Platz", () => {
  ohne(); const elf=()=>v.getStartingXIIds(g.squad,1); for(const p of v.getStartingXI(g.squad,1)){ v.setBenched(g,p.id,true); if(elf().has(p.id)) return `${p.pos} spielt trotzdem`; if(v.getStartingXI(g.squad,1).length!==11) return "keine Elf"; v.setBenched(g,p.id,false); if(!elf().has(p.id)) return `${p.pos} kommt nicht zurück`; }
  const p=v.getStartingXI(g.squad,1)[4], platz=v.getStartingXIInfo(g.squad,1).allSlots.find(s=>s.player===p).slotKey; v.setBenched(g,p.id,true); v.setLineupSlot(g,platz,p.id); if(p.benched||!elf().has(p.id)) return "von Hand gesetzt, sitzt trotzdem"; v.clearLineup(g); return true;
});
check("Bank im Kader, in der Aufstellungswahl und im Profil; Alles automatisch hebt es auf", () => {
  ohne(); v.showPage("profis"); const s=v.getStartingXIInfo(g.squad,1).allSlots.find(x=>x.slotPos==="ST"), p=s.player; v.openLineupPicker(s.slotKey); const knopf=[...V("lineupModalContent").querySelectorAll(".lineupOption.auto")].find(z=>/auf die Bank/.test(z.textContent)); if(!knopf) return "Aufstellungswahl"; v.toggleBenched(p.id); v.closeLineupModal();
  if(!/Auf der Bank, weil du es willst/.test(V("lineupExtras").textContent)) return "Hinweis fehlt"; v.showPlayerDetail(p.id); const profil=V("playerModalContent").textContent; v.closePlayerModal(); if(!/Wieder aufstellen/.test(profil)) return "Profil"; v.resetLineup(); return !p.benched&&/stur nach Stärke/.test(V("lineupExtras").textContent) ? true : "bleibt sitzen";
});
check("Boulevard: Drinlassen freut ihn, oder er sitzt; Kurve: Der Joker spielt", () => {
  ohne(); g.phone=null; g.matchday=10; const elf=v.getStartingXI(g.squad,11), st=elf.find(p=>p.pos==="ST"); st.morale=60; const frage=(k,p)=>{ v.ring(g,"boulevard",k,{name:"X",n:"sechs",note:"5,0"},{ask:[k==="formJoker"?"joker":"formloch",{p:p.id},10]}); return g.phone.msgs.at(-1); };
  let m=frage("formDry",st); v.answerCall(g,m.id,0); if(st.morale!==60+Kv.FORM_TRUST_MORALE||st.benched) return `Vertrauen: ${st.morale}`; m=frage("formDry",st); v.answerCall(g,m.id,1); if(!st.benched||v.getStartingXIIds(g.squad,11).has(st.id)) return "spielt weiter"; v.setBenched(g,st.id,false);
  const bank=g.squad.filter(p=>!elf.includes(p)&&p.pos!=="TW"&&!v.isUnavailable(p,11)).sort((a,b)=>b.strength-a.strength)[0]; m=frage("formJoker",bank); v.answerCall(g,m.id,0); const drin=v.getStartingXIIds(g.squad,11).has(bank.id); v.clearLineup(g); g.matchday=0; return drin ? true : "Joker sitzt";
});
check("Wer im Formloch nie gespielt hat, wird auch nicht zurückgemeldet", () => {
  ohne(); g.phone=null; const p=g.squad.at(-1); loch(p,-10); for(let i=0;i<3;i++) v.restTouches(g,[]); return v.getTouch(g,p)===0&&!g.phone ? true : "gemeldet";
});
check("Ein Überflieger auf der Bank bleibt ein Überflieger", () => {
  ohne(); const p=g.squad[3]; loch(p,9); for(let i=0;i<5;i++) v.restTouches(g,{}); const d=v.getTouch(g,p); ohne(); return d===9 ? true : d;
});
check("Fünf letzte Noten, Zähler ohne Tor, zum Saisonende leer", () => {
  const p=g.squad.find(x=>x.pos==="ST"); ohne(); [3,4,5,4,3,2].forEach((n,i)=>v.noteGrades(g.squad,{grades:[{id:p.id,grade:n,goals:i===2?1:0}]}));
  if(p.lastGrades.join()!=="4,5,4,3,2"||p.dry!==3) return `${p.lastGrades} / ${p.dry}`; if(Math.abs(v.getRecentGrade(p)-3.6)>1e-9) return v.getRecentGrade(p); v.resetSeasonalPlayerState([p]); return p.lastGrades.length===0&&p.dry===0&&v.getRecentGrade(p)===null ? true : "nicht geleert";
});
check("Kader, Spielfeld, Aufstellungswahl und Profil zeigen die Noten", () => {
  ohne(); const p=v.getStartingXI(g.squad,1).find(x=>x.pos==="ST"); p.lastGrades=[4.5,5,5]; p.dry=6; v.showPage("profis"); const zeile=[...v.document.querySelectorAll("#squadTable tr")].find(z=>z.textContent.includes(p.name)); if(!/4,8/.test(zeile.textContent)) return "Tabelle";
  const feld=[...v.document.querySelectorAll("#pitchView .pitchSlot")].find(z=>z.textContent.includes(p.name)); if(!/4,8/.test(feld.textContent)) return "Spielfeld";
  v.openLineupPicker(v.getStartingXIInfo(g.squad,1).allSlots.find(s=>s.player&&s.player.id===p.id).slotKey); if(!/4,5\s*5,0\s*5,0/.test(V("lineupModalContent").textContent)) return "Aufstellungswahl"; v.closeLineupModal();
  v.showPlayerDetail(p.id); const t=V("playerModalContent").textContent; v.closePlayerModal(); return /Letzte Noten/.test(t)&&/seit sechs Spielen keins/.test(t) ? true : "Profil";
});
check("Sortieren nach Note: die Besten zuerst, ohne Einsatz ganz hinten", () => {
  ohne(); const [a,b]=g.squad; a.lastGrades=[2]; b.lastGrades=[4]; v.handleSquadSort("grade"); const namen=v.sortSquadForDisplay(g.squad).map(p=>p.name); v.handleSquadSort("pos"); return namen[0]===a.name&&namen[1]===b.name ? true : namen.slice(0,3).join();
});
check("Boulevard fragt nach dem Stürmer ohne Tor, die Kurve ruft nach dem Joker", () => {
  ohne(); g.phone=null; g.matchday=10; const elf=v.getStartingXI(g.squad,11), st=elf.find(p=>p.pos==="ST"); st.lastGrades=[4.5,4.5,5,4]; st.dry=7; v.reportForm(g); let m=g.phone.msgs.at(-1); if(m.from!=="boulevard"||!/sieben/i.test(m.text)) return m.text;
  const n=g.phone.msgs.length; v.reportForm(g); if(g.phone.msgs.length!==n&&g.phone.msgs.at(-1).from==="boulevard") return "zweimal gefragt";
  ohne(); const bank=g.squad.find(p=>!elf.includes(p)&&p.pos!=="TW"&&!v.isUnavailable(p,11)); bank.lastGrades=[1.5,2]; v.reportForm(g); m=g.phone.msgs.at(-1); g.matchday=0; return m.from==="kurve"&&m.text.includes(v.callName(bank)) ? true : m.text;
});

console.log("\n--- Endspurt ---");
const tabelle=(world,z,punkte)=>world.teams.forEach((t,i)=>{ t.points=punkte(t,i); t.played=z; });
check("Nur an den letzten fünf Spieltagen: Der Erste zittert, die letzten Vier wachsen", () => {
  tabelle(gs,29,(t,i)=>60-i*2); const n=gs.teams.map(t=>t.name), lage=w.getRunIn(gs.teams,29,34); if(Object.keys(w.getRunIn(gs.teams,28,34)).length) return "zu früh";
  if(lage[n[0]].d!==-K.NERVES_LEADER) return "Erster"; return n.slice(-4).every(x=>lage[x]&&lage[x].d===K.NERVES_FIGHT)&&Object.keys(lage).length===5 ? true : JSON.stringify(lage);
});
check("Was entschieden ist, lässt alle kalt", () => {
  tabelle(gs,32,(t,i)=>i===0?80:i>=14?2:40); return Object.keys(w.getRunIn(gs.teams,32,34)).length===0 ? true : JSON.stringify(w.getRunIn(gs.teams,32,34));
});
const elfMit=(world,n)=>{ const xi=world.getStartingXI(world.gameState.squad,world.gameState.matchday+1); xi.forEach((p,i)=>{ p.traits=[]; p.age=i<n?33:22; }); return world.getStartingXI(world.gameState.squad,world.gameState.matchday+1); };
check("Routiniers und Leitwölfe nehmen uns das Zittern", () => {
  gs.matchday=30; tabelle(gs,30,(t,i)=>t.name===me?60:58-i); if(w.getOwnStake(gs)!=="titel") return w.getOwnStake(gs); const jung=elfMit(w,0), ohneKopf=w.getOwnNerves(gs,jung); if(Math.abs(ohneKopf+K.NERVES_OWN)>1e-9) return ohneKopf;
  jung[0].traits=["fuehrung"]; const einer=w.getOwnNerves(gs,jung); if(!(einer>ohneKopf)) return "Leitwolf zählt nicht"; const alt=elfMit(w,5); return Math.abs(w.getOwnNerves(gs,alt))<1e-9 ? true : w.getOwnNerves(gs,alt);
});
check("Der Kapitän sagt vor dem Spiel, ob es reicht", () => {
  elfMit(w,5); const ruhig=w.renderNervesHint(gs); elfMit(w,1); const zittert=w.renderNervesHint(gs); gs.matchday=20; const frueh=w.renderNervesHint(gs); gs.matchday=30; return /zittert keiner/.test(ruhig)&&/Vier alte Hasen/.test(zittert)&&frueh==="" ? true : `${ruhig} | ${zittert} | ${frueh}`;
});
check("Im Abstiegskampf rennt auch bei uns jeder für zwei, in der Mitte passiert nichts", () => {
  tabelle(gs,30,(t,i)=>t.name===me?22:26+i); if(w.getOwnStake(gs)!=="keller"||w.getOwnNerves(gs,elfMit(w,0))!==K.NERVES_FIGHT) return w.getOwnStake(gs);
  const oben=gs.teams.filter(t=>t.name!==me); tabelle(gs,30,t=>t.name===me?40:oben.indexOf(t)<9?60:20); return w.getOwnStake(gs)===null&&Math.abs(w.getOwnNerves(gs,elfMit(w,0)))===0 ? true : w.getOwnStake(gs);
});
check("In zweiten Ligen geht es um den Aufstieg", () => {
  const z=neueWelt("Hertha BSC"), s=z.gameState; s.matchday=30; const andere=s.teams.filter(t=>t.name!==s.clubName); s.teams.forEach(t=>{ t.points=t.name===s.clubName?57:58-andere.indexOf(t)*2; }); const t=z.getSortedStandings(s.teams).findIndex(x=>x.name===s.clubName)+1; return t===2&&z.getOwnStake(s)==="aufstieg" ? true : `Platz ${t}: ${z.getOwnStake(s)}`;
});
check("Im Pokal und in Europa gibt es kein Zittern", () => {
  tabelle(gs,30,(t,i)=>t.name===me?60:58-i); elfMit(w,0); const f=gs.fixtures.find(x=>x.home===me), m=c=>w.createOwnMatch(gs,{comp:c,home:f.home,away:f.away}); const liga=w.getMatchPoints(gs,m("league"))[me], pokal=w.getMatchPoints(gs,m("cup"))[me]; return liga<-4&&pokal===0 ? true : `${liga} / ${pokal}`;
});
check("Zum Auftakt meldet sich der Kapitän", () => {
  gs.phone=null; gs.matchday=29; tabelle(gs,29,(t,i)=>t.name===me?60:58-i); elfMit(w,0); w.reportRunIn(gs); const m=gs.phone.msgs.at(-1); gs.matchday=30; gs.phone=null; w.reportRunIn(gs); return m.from==="kapitaen"&&!/undefined|[{}]/.test(m.text)&&!gs.phone ? true : m.text;
});

console.log("\n--- Angstgegner ---");
const duell=(tore,opp)=>({home:me,away:gegner[3],homeGoals:tore[0],awayGoals:tore[1],pens:null,strength:{own:80,opp:opp||76}});
check("Fünf Spiele ohne Sieg, und die Beine werden schwer", () => {
  gs.duels={}; gs.phone=null; for(let i=0;i<4;i++) w.noteDuel(gs,gegner[3],duell([1,1])); if(w.isBogey(gs,gegner[3])) return "zu früh"; w.noteDuel(gs,gegner[3],duell([0,1])); if(!w.isBogey(gs,gegner[3])) return "nicht erkannt";
  const m=gs.phone.msgs.at(-1); if(m.from!=="kapitaen"||!m.text.includes(gegner[3])) return m.text; gs.matchday=10; const f=w.createOwnMatch(gs,{comp:"league",home:me,away:gegner[3]}); return w.getMatchPoints(gs,f)[me]===-K.BOGEY_POINTS ? true : w.getMatchPoints(gs,f)[me];
});
check("Vor dem nächsten Duell steht es auf der Karte, und der Boulevard fragt", () => {
  const spiel={comp:"league",home:me,away:gegner[3]}; const tag=w.renderBogeyTag(gs,gegner[3]), lage=K.CLAIMS.fluch.when(gs,{type:"league"},spiel); return /5 Spiele ohne Sieg/.test(tag)&&lage&&lage.gegner===gegner[3]&&lage.n==="fünf"&&!K.CLAIMS.fluch.when(gs,{type:"league"},{comp:"league",home:me,away:gegner[5]}) ? true : tag;
});
check("Ein Sieg bricht den Fluch, und die Kabine steht kopf", () => {
  gs.squad.forEach(p=>{ p.morale=60; }); gs.board.patience=50; w.noteDuel(gs,gegner[3],duell([2,1])); const m=gs.phone.msgs.at(-1); if(w.isBogey(gs,gegner[3])||w.getWinless(gs,gegner[3])) return "bleibt"; if(m.from!=="kurve") return m.text;
  return gs.squad[0].morale===60+K.BOGEY_BROKEN_MORALE&&gs.board.patience===50+K.BOGEY_BROKEN_PATIENCE ? true : `${gs.squad[0].morale} ${gs.board.patience}`;
});
check("Gegen haushohe Favoriten zählt es nicht, im Elfmeterschießen gewinnt man auch", () => {
  gs.duels={}; for(let i=0;i<8;i++) w.noteDuel(gs,gegner[3],duell([0,3],90)); if(w.getWinless(gs,gegner[3])) return "gezählt"; for(let i=0;i<3;i++) w.noteDuel(gs,gegner[3],duell([1,1])); w.noteDuel(gs,gegner[3],Object.assign(duell([1,1]),{pens:{home:5,away:4},ownWins:true})); return w.getWinless(gs,gegner[3])===0 ? true : w.getWinless(gs,gegner[3]);
});
check("Höchstens zwei zugleich, und nur wen man trifft; jeder Verein hat seine eigenen", () => {
  gs.duels={}; const d=w.getDuels(gs); [6,9,7].forEach((n,i)=>{ d[gegner[i]]=n; }); d["Hansa Rostock"]=20; const b=w.getBogeys(gs); if(b.join()!==[gegner[1],gegner[2]].join()) return b.join(); gs.clubName="SC Freiburg"; const fremd=w.getBogeys(gs).length; gs.clubName=me; gs.duels={}; return fremd===0 ? true : "übernommen";
});

console.log("\n--- Videobeweis ---");
gs.matchday=8;
const f0=gs.fixtures.find(x=>x.home===me), ein=c=>({comp:c||"league",home:f0.home,away:f0.away});
check("Etwa jedes vierte Spiel, aberkannte Tore zählen nirgends", () => {
  let mit=0, weg=0, ok=0; for(let i=0;i<500;i++){ const r=w.playOwnMatch(gs,ein()), e=r.events; const n=e.filter(x=>x.type==="video").length; if(n) mit++; weg+=e.filter(x=>x.type==="videoOff").length; ok+=e.filter(x=>x.type==="videoOk").length;
    if(n!==e.filter(x=>x.type==="videoOff"||x.type==="videoOk").length) return "Prüfung ohne Ergebnis"; if(r.goals.length!==r.homeGoals+r.awayGoals) return "Torliste passt nicht"; if(e.filter(x=>x.type==="goal"&&!x.off).length!==r.goals.length) return "Ereignisse passen nicht"; const ende=e.at(-1); if(ende.homeScore!==r.homeGoals||ende.awayScore!==r.awayGoals) return "Endstand"; }
  return mit/500>0.16&&mit/500<0.4&&weg>30&&ok>30 ? true : `${mit} Spiele, ${weg} weg, ${ok} bestätigt`;
});
check("Der Torschnitt bleibt gleich", () => {
  const schnitt=()=>{ let t=0; for(let i=0;i<900;i++){ const r=w.playOwnMatch(gs,ein()); t+=r.homeGoals+r.awayGoals; } return t/900; }; const mit=schnitt(), alt=w.getVideoRoom; w.getVideoRoom=()=>null; const ohneV=schnitt(); w.getVideoRoom=alt; return Math.abs(mit-ohneV)<0.25 ? true : `${mit.toFixed(2)} / ${ohneV.toFixed(2)}`;
});
check("Köln prüft in der Bundesliga, in der 3. Liga und in Runde eins keiner", () => {
  if(w.getVideoRoom(gs,ein())!=="Köln") return w.getVideoRoom(gs,ein()); const r=gs.cup.round; gs.cup.round=0; const p1=w.getVideoRoom(gs,ein("cup")); gs.cup.round=2; const p3=w.getVideoRoom(gs,ein("cup")); gs.cup.round=r; if(p1!==null||p3!=="Köln") return `${p1} ${p3}`;
  const div=gs.division; gs.division=3; const d3=w.getVideoRoom(gs,ein()); gs.division=4; const en=w.getVideoRoom(gs,ein()); gs.division=div; return d3===null&&en==="Stockley Park"&&w.getVideoRoom(gs,ein("europe"))==="der VAR" ? true : `${d3} ${en}`;
});
check("Live: Das Tor steht auf der Anzeige, dann Stille, dann ist es weg", () => {
  const m=w.createOwnMatch(gs,ein()); m.minute=60; m.ownGoals=1; w.startLiveMatch(m,()=>null); w.stopLiveTimer(); m.neu=[]; w.annulGoal(m,"own"); const [tor,pr,aus]=m.neu, stand=()=>$("liveScore").textContent; w.showLiveEvent(tor); if(stand()!=="2 : 0"||!$("liveGoals").textContent.trim()) return `Jubel: ${stand()}`;
  w.showLiveEvent(pr); if(!$("liveScore").classList.contains("pending")||!/Köln prüft/.test($("liveFeed").textContent)) return "keine Stille"; w.showLiveEvent(aus); if(stand()!=="1 : 0"||$("liveScore").classList.contains("pending")) return `danach ${stand()}`;
  const liste=$("liveGoals").textContent.trim(); K.liveState.match=null; w.closeLiveMatch(); return liste==="" ? true : `Torliste: ${liste}`;
});
check("Die Kurve merkt sich, wen der Keller bestraft hat", () => {
  const evt=(erg,side)=>({home:me,away:"X",homeGoals:erg[0],awayGoals:erg[1],result:erg[0]>erg[1]?"win":erg[0]<erg[1]?"loss":"draw",ownStrength:80,opponentStrength:78,match:{video:"Köln",events:[{type:"videoOff",side}]}}); const sag=e=>{ gs.phone=null; w.reportResult(e); return gs.phone&&gs.phone.msgs.at(-1).text; };
  const pech=sag(evt([1,1],"own")), glueck=sag(evt([2,1],"opp")); return K.PHONE_LINES.videoRobbed.includes(pech)&&K.PHONE_LINES.videoLucky.includes(glueck) ? true : `${pech} | ${glueck}`;
});
check("Guter oder schlechter Tag: Nach ein paar Minuten steht es im Ticker", () => {
  const m=w.createOwnMatch(gs,ein()); m.opp.day=8; while(m.minute<16) w.stepOwnMatch(gs,m); const e=m.events.find(x=>x.type==="day"); if(!e||e.side!=="opp"||!e.good) return JSON.stringify(e); const t=w.describeLiveEvent(e,m); return t.includes(m.opponent)&&!/[{}]|undefined/.test(t) ? true : t;
});

console.log("\n--- Ganze Saison und alte Stände ---");
check("Eine Saison mit allem läuft ohne Fehler durch", () => {
  const x=neueWelt("Borussia Mönchengladbach"), s=x.gameState; let n=0; while(n++<90&&!s.seasonEnded){ x.runNextEvent(); x.closeLiveMatch(); if(s.board.dismissed) s.board.dismissed=false; } if(!s.seasonEnded) return "nicht fertig"; if(x.__fehler.length) return x.__fehler[0];
  const alle=x.ensurePhone(s).msgs.map(m=>m.text).filter(t=>/undefined|[{}]/.test(t)); if(alle.length) return alle[0]; const alt=s.spells.season; s.pendingYouthCandidates=null; x.startNextSeason(); x.runNextEvent(); return s.spells.season===alt+1&&s.touchKey===`${s.season}-1` ? true : `${s.spells.season} ${s.touchKey}`;
});
check("Alter Stand mitten in der Saison: Geschichten beginnen erst danach", () => {
  const x=neueWelt("Borussia Mönchengladbach"); for(let i=0;i<12;i++) x.runNextEvent(); const alt=JSON.parse(JSON.stringify(x.gameState)); ["spells","duels","touchKey"].forEach(k=>delete alt[k]); alt.squad.forEach(p=>["touch","lastGrades","dry"].forEach(k=>delete p[k]));
  x.applyLoadedState(alt); const s=x.gameState, tag=s.matchday; for(const sp of ["profis","liga","ligen","spieltag"]) x.showPage(sp); if(Object.values(x.ensureSpells(s).clubs).some(c=>c.from<=tag)) return "schon im Gang"; x.runNextEvent(); x.closeLiveMatch(); return x.__fehler.length ? x.__fehler[0] : s.squad.some(p=>(p.lastGrades||[]).length===1) ? true : "keine Noten";
});

console.log(fails?`\n${fails} FEHLER`:"\nAlles in Ordnung"); process.exit(fails?1:0);
