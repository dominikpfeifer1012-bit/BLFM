const fs=require("fs"); const {JSDOM,VirtualConsole}=require("jsdom");
const htmlRoh=fs.readFileSync("/home/claude/bl/index.html","utf8");
const mods=[...htmlRoh.matchAll(/modules\/([a-z-]+\.js)/g)].map(m=>m[1]);
const code=mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n");

function neueWelt(){
  const vc=new VirtualConsole(); vc.on("jsdomError",()=>{});
  const dom=new JSDOM(htmlRoh.replace(/<script src="modules\/[a-z-]+\.js"><\/script>\s*/g,""),
    {runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/",virtualConsole:vc});
  const win=dom.window;
  const errors=[]; win.addEventListener("error",e=>errors.push(e.message));
  win.eval("try{localStorage.clear();}catch(e){}");
  win.eval(code);
  win.__errors=errors;
  return win;
}

let fails=0;
function check(l,fn){ try{ const r=fn(); const ok=r===true||r===undefined;
  console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok)fails++;
} catch(e){ console.log(`FAIL  ${l} -> ${e.message}`);
  console.log(e.stack.split("\n").slice(1,4).map(x=>"      "+x.trim()).join("\n")); fails++; } }

const w=neueWelt();
const $=id=>w.document.getElementById(id);
$("clubSelect").value="Eintracht Frankfurt"; w.startCareer();
const gs=w.gameState; gs.liveMatches=false; gs.pressConferences=false;

console.log("--- Gemeinsame Torformel ---");
check("Gleich starke Teams: Heimteam erwartet mehr Tore", () => {
  const l=w.getBaseLambdas({attack:70,defence:70},{attack:70,defence:70});
  return l.home>l.away && Math.abs(l.home*l.away - 1.96) < 0.01 ? true : `${l.home.toFixed(2)} / ${l.away.toFixed(2)}`;
});
check("Neutraler Platz: beide Seiten gleich", () => {
  const l=w.getBaseLambdas({attack:70,defence:70},{attack:70,defence:70},true);
  return Math.abs(l.home-l.away)<1e-9 ? true : "ungleich";
});
check("Torschnitt bei rund 3 Toren, etwa ein Viertel Remis", () => {
  let tore=0, remis=0; const N=20000;
  for(let i=0;i<N;i++){ const r=w.simulateGenericMatch(70,70); tore+=r.goalsA+r.goalsB; if(r.goalsA===r.goalsB) remis++; }
  const t=tore/N, d=remis/N;
  return t>2.7 && t<3.2 && d>0.22 && d<0.32 ? true : `Tore ${t.toFixed(2)}, Remis ${(d*100).toFixed(0)} %`;
});
check("Der Favorit (Δ15) gewinnt meistens", () => {
  let s=0; const N=10000;
  for(let i=0;i<N;i++){ const r=w.simulateGenericMatch(80,65,true); if(r.goalsA>r.goalsB) s++; }
  return s/N>0.6 && s/N<0.85 ? true : `${(s/N*100).toFixed(0)} %`;
});
check("Erzeugter Kader passt zur Vereinsstärke", () => {
  const abw=[45,60,75,90].map(st=>w.teamRating(w.generateSquad(st),1)-st);
  return abw.every(a=>Math.abs(a)<=1.5) ? true : abw.join(", ");
});

console.log("\n--- Eigenes Spiel ---");
check("Eigenes Ligaspiel liefert Tore mit Minute, Verlauf und Statistik", () => {
  const f=gs.fixtures.find(x=>x.home===gs.clubName||x.away===gs.clubName);
  for(let i=0;i<40;i++){
    const m=w.playOwnMatch(gs,{comp:"league",home:f.home,away:f.away});
    if(m.goals.length!==m.homeGoals+m.awayGoals) return "Torzahl passt nicht zum Ergebnis";
    if(m.goals.some(g=>g.minute<1||g.minute>90)) return "Tor außerhalb der Spielzeit";
    if(m.events[m.events.length-1].type!=="end" || !m.events.some(e=>e.type==="half")) return "Verlauf unvollständig";
    if(m.stats.own.onTarget>m.stats.own.shots) return "mehr Schüsse aufs Tor als Schüsse";
  }
  return true;
});

console.log("\n--- Elfmeterschießen ---");
check("Es gibt immer einen Sieger", () => {
  for(let i=0;i<2000;i++){ const e=w.penaltyShootout(70,70); if(e.home===e.away) return "Gleichstand"; }
  return true;
});
check("Abbruch, sobald entschieden", () => {
  for(let i=0;i<2000;i++){
    const e=w.penaltyShootout(70,70);
    if(e.seqHome.length<3 && e.seqHome.length===e.seqAway.length) return "zu früh beendet";
    if(e.seqHome.length>5 && e.seqHome.length!==e.seqAway.length) return "K.o.-Runde ungleich";
  }
  return true;
});
check("Pokalspiel: immer ein Sieger, bei Verlängerung Ende nach 120 Minuten", () => {
  let verlaengert=0;
  for(let i=0;i<60;i++){
    const m=w.playOwnMatch(gs,{comp:"cup",home:gs.clubName,away:"SC Paderborn 07",knockout:{extraTime:true}});
    const ende=m.events.find(e=>e.type==="end");
    if(m.extraTime){ verlaengert++; if(ende.minute!==120) return `Ende ${ende.minute}`; }
    if(m.homeGoals===m.awayGoals && !m.pens) return "Remis ohne Elfmeterschießen";
  }
  return verlaengert>0 ? true : "nie verlängert";
});

console.log("\n--- Form und Noten ---");
check("Formbonus ist begrenzt", () => {
  const top=w.getFormBonus({form:[3,3,3,3,3]}), flop=w.getFormBonus({form:[0,0,0,0,0]});
  return top>0 && top<=2 && flop<0 && flop>=-2 ? true : `${top} / ${flop}`;
});

console.log("\n--- Saisonablauf ---");
check("Vorspulen bis zur Winterpause", () => {
  const ziel=Math.floor(w.getSeasonMatchdays(gs)/2);
  w.simulateUntil(ziel);
  return gs.matchday===ziel && !w.isBatchRunning() ? true : `Spieltag ${gs.matchday}`;
});
check("Noten werden vergeben (1 bis 6)", () => {
  const benotet=gs.squad.filter(p=>p.gradeCount>0);
  if(benotet.length<11) return `${benotet.length} Spieler benotet`;
  return benotet.every(p=>{ const n=w.getAverageGrade(p); return n>=1&&n<=6; }) ? true : "Note außerhalb";
});
check("Tabellenzeilen tragen die Form", () =>
  gs.teams.every(t=>Array.isArray(t.form)&&t.form.length===5) ? true : "Form fehlt");
check("Vorspulen bis Saisonende", () => {
  w.simulateUntil(w.getSeasonMatchdays(gs));
  return gs.seasonEnded ? true : `Spieltag ${gs.matchday}`;
});
check("Pokalrunden mit Remis haben Verlängerung", () => {
  const remis=(gs.cup.history||[]).flatMap(r=>r.matches).filter(m=>m.wasDraw);
  return remis.every(m=>m.extraTime && (m.pens || m.etHome!==m.etAway)) ? true : "ohne Entscheidung";
});
check("Keine Laufzeitfehler", () => w.__errors.length===0 ? true : w.__errors.join(" | "));

console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
