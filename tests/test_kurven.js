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
  +"\nwindow.K={TOTAL_MATCHDAYS};");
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

console.log("--- Kurven über die Jahre ---");

check("Vor der ersten Saison gibt es einen Hinweis", () => {
  win.showPage("laufbahn");
  return /Ab der zweiten Saison/.test($("trendPanel").textContent)
    ? true : "kein Hinweis";
});

check("Drei Saisons lassen sich durchspielen", () => {
  for(let s=0;s<3;s++){
    saisonSpielen();
    gs.board.patience=90; gs.board.dismissed=false;
    win.startNextSeason();
  }
  return gs.seasonHistory.length===3 ? true : `${gs.seasonHistory.length} Saisons`;
});

check("Jeder Saisoneintrag trägt die Analysewerte", () => {
  const fehlt=["stature","teamRating","squadValue","salaryTotal","youthProducts","avgAge","morale","points"]
    .filter(k=>gs.seasonHistory.some(s=>s[k]==null));
  return fehlt.length===0 ? true : "fehlt: "+fehlt.join(", ");
});

check("Die Transferbilanz wird geführt", () => {
  gs.matchday=1; gs.budget=100000000;
  const kandidat=win.filterPool(gs.pool,{maxFee:8000000}).filter(p=>win.isWillingToJoin(gs,p))[0];
  const vorher=gs.seasonTransferOut||0;
  win.handleSignPlayer(kandidat.id);
  return (gs.seasonTransferOut||0)>vorher ? true : "Ablöse nicht gezählt";
});

check("Verkäufe zählen ebenfalls", () => {
  const vorher=gs.seasonTransferIn||0;
  win.sellPlayerToPool(gs, gs.squad.length-1);
  return (gs.seasonTransferIn||0)>vorher ? true : "Erlös nicht gezählt";
});

check("Die Trendkarten werden gezeichnet", () => {
  win.showPage("laufbahn");
  const el=$("trendPanel");
  const karten=el.querySelectorAll(".stat").length;
  const kurven=el.querySelectorAll("svg polyline").length;
  return karten>=8 && kurven>=6 ? true : `${karten} Karten, ${kurven} Kurven`;
});

check("Die Platzierung wird invertiert dargestellt", () => {
  // Platz 1 muss oben liegen: bei besserer Platzierung sinkt der y-Wert.
  const a=win.buildTrendChart([10,2],["A","B"],"#fff",true);
  const punkte=a.match(/points="([^"]+)"/)[1].split(" ").map(p=>parseFloat(p.split(",")[1]));
  return punkte[1]<punkte[0] ? true : "Platz 1 liegt nicht oben";
});

check("Zu wenig Daten erzeugen keinen Fehler", () => {
  const leer=win.buildTrendChart([null,null],["A","B"],"#fff",false);
  const eins=win.buildTrendChart([5],["A"],"#fff",false);
  return /zwei Saisons/.test(leer) && /zwei Saisons/.test(eins) ? true : "kein Hinweis";
});

check("Keine Laufzeitfehler", () => errors.length===0 ? true : errors.join(" | "));

console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
