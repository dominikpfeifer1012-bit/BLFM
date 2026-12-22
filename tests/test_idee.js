const fs=require("fs"); const {JSDOM}=require("jsdom");
const html=fs.readFileSync("/home/claude/bl/index.html","utf8")
  .replace(/<script src="modules\/[a-z-]+\.js"><\/script>\s*/g,"");
const dom=new JSDOM(html,{runScripts:"outside-only",pretendToBeVisual:true,url:"http://localhost/"});
const win=dom.window;
const errors=[]; win.addEventListener("error",e=>errors.push(e.message));
// Modulliste aus dem HTML lesen, damit sie nie veraltet.
const mods = [...fs.readFileSync("/home/claude/bl/index.html","utf8")
  .matchAll(/modules\/([a-z-]+\.js)/g)].map(m => m[1]);
win.eval("try{localStorage.clear();}catch(e){}");
win.eval(mods.map(f=>fs.readFileSync("/home/claude/bl/"+f,"utf8")).join("\n")
  +"\nwindow.K={IDEAS,DEFAULT_IDEA,IDEA_SETTLE_GAMES,TACTICS,ATTRIBUTES,TOTAL_MATCHDAYS};");
let fails=0;
function check(l,fn){ try{ const r=fn(); const ok=r===true||r===undefined;
  console.log(`${ok?"OK  ":"FAIL"}  ${l}${ok?"":" -> "+r}`); if(!ok)fails++;
} catch(e){ console.log(`FAIL  ${l} -> ${e.message}`);
  console.log(e.stack.split("\n").slice(1,4).map(x=>"      "+x.trim()).join("\n")); fails++; } }
const $=id=>win.document.getElementById(id);
const K=win.K;

$("clubSelect").value="VfB Stuttgart"; $("ideaSelect").value="konter"; win.startCareer();
const gs=win.gameState; gs.liveMatches=false;

console.log("--- Spielidee ---");
check("Die Idee kommt aus dem Startbildschirm", () => gs.idea==="konter" ? true : gs.idea);

check("Jede Idee ist vollständig", () => {
  const schlecht=Object.entries(K.IDEAS).filter(([,i])=>!i.label||!i.text||!K.TACTICS[i.tactic]||!i.ahead||!i.behind||K.ATTRIBUTES.some(a=>!(i.attr[a]>0)));
  return Object.keys(K.IDEAS).length===6 && !schlecht.length ? true : schlecht.map(x=>x[0]).join(", ");
});

check("Im Sommer ist der Wechsel frei", () => {
  win.handleIdeaChange("ballbesitz");
  return gs.idea==="ballbesitz" && win.getIdeaGamesLeft(gs)===0 ? true : `${gs.idea}, noch ${win.getIdeaGamesLeft(gs)}`;
});

check("Unbekannte Werte werden abgewiesen", () => {
  win.handleIdeaChange("quatsch");
  return gs.idea==="ballbesitz" ? true : "ungültiger Wert übernommen";
});

check("Während der Saison sitzt eine neue Idee erst nach ein paar Spielen", () => {
  gs.matchday=5; win.handleIdeaChange("pressing");
  const own={attack:80,defence:80}, opp={attack:70,defence:70};
  const anfangs=win.applyIdea(gs,own,opp).attack, rest=win.getIdeaGamesLeft(gs);
  for(let i=0;i<K.IDEA_SETTLE_GAMES;i++) win.practiceIdea(gs);
  const spaeter=win.applyIdea(gs,own,opp).attack; gs.matchday=0;
  return rest===K.IDEA_SETTLE_GAMES && anfangs<80 && spaeter>80 && win.getIdeaGamesLeft(gs)===0 ? true : `${rest} Spiele, ${anfangs} → ${spaeter}`;
});

check("Die Idee bestimmt die Grundausrichtung im Spiel", () => {
  const soll={hurra:"offensive",mauern:"defensive",ballbesitz:"balanced"};
  const falsch=Object.entries(soll).filter(([i,t])=>{ gs.idea=i; return win.getTeamTactic(gs,gs.clubName,"SC Freiburg",80,75)!==t; });
  return falsch.length ? falsch.join(" | ") : true;
});

check("Ballbesitz hilft dem Favoriten, Konter dem Außenseiter", () => {
  const own={attack:80,defence:80}, klein={attack:70,defence:70}, gross={attack:90,defence:90};
  const wert=(i,g)=>{ gs.idea=i; const r=win.applyIdea(gs,own,g); return r.attack+r.defence; };
  return wert("ballbesitz",klein)>wert("konter",klein) && wert("konter",gross)>wert("ballbesitz",gross) ? true : "Wirkung vertauscht";
});

check("Alte Spielstände: aus drei Reglern wird eine Idee", () => {
  const probe=(alt,soll)=>{ const s=Object.assign({},alt); win.migrateIdea(s); return s.idea===soll && s.philosophy===undefined && s.tactic===undefined && s.training===undefined; };
  return probe({philosophy:"defensive",tactic:"balanced",training:"offense"},"mauern") && probe({tactic:"offensive",training:"balanced"},"hurra")
    && probe({philosophy:"konter",tactic:"offensive"},"konter") && probe({},K.DEFAULT_IDEA) ? true : "falsch übernommen";
});

console.log("\n--- Training ---");
check("Hurra-Fußball fördert den Abschluss und bremst die Abwehr", () => {
  gs.idea="hurra";
  return win.getTrainingAttributeFactor("sho")>1.2 && win.getTrainingAttributeFactor("def")<1
    ? true : "Faktoren stimmen nicht";
});

check("Mauern dreht das um", () => {
  gs.idea="mauern";
  return win.getTrainingAttributeFactor("def")>1.2 && win.getTrainingAttributeFactor("sho")<1
    ? true : "Faktoren stimmen nicht";
});

// Vergleiche IMMER auf identischen Kopien durchführen. Frisch erzeugte
// Spieler unterscheiden sich in Stärke und Potenzial — dann misst man
// Zufall statt Wirkung.
function klone(v){
  return Object.assign({}, v, { attributes: {...v.attributes}, maxAttributes: {...v.maxAttributes} });
}
function wachstum(vorlage, fokus){
  gs.idea = fokus;
  const p = klone(vorlage);
  const vor = win.getOverallRating(p);
  for(let i = 0; i < K.TOTAL_MATCHDAYS; i++){
    win.applyAttributeChange(p, win.getDevelopmentRate(p.age, 1));
  }
  return win.getOverallRating(p) - vor;
}
// Reichlich Luft nach oben, damit die Potenzialgrenze nichts deckelt.
function vorlageMit(pos){
  const p = win.genPlayer(60, pos, [19, 19], false);
  K.ATTRIBUTES.forEach(a => { p.maxAttributes[a] = 99; });
  p.maxStrength = 99;
  return p;
}

check("Ein Stürmer wächst mit Hurra-Fußball, ein Verteidiger mit Mauern", () => {
  const st = vorlageMit("ST"), iv = vorlageMit("IV");
  const stOff = wachstum(st, "hurra"), stDef = wachstum(st, "mauern");
  const ivOff = wachstum(iv, "hurra"), ivDef = wachstum(iv, "mauern");
  if(stOff <= stDef) return `Stürmer: ${stOff.toFixed(2)} Hurra vs ${stDef.toFixed(2)} Mauern`;
  if(ivDef <= ivOff) return `Verteidiger: ${ivDef.toFixed(2)} Mauern vs ${ivOff.toFixed(2)} Hurra`;
  return true;
});

check("Spieler anderer Vereine trainieren nicht nach unserer Idee", () => {
  const p = vorlageMit("ST"), messen = idee => { gs.idea = idee; const k = klone(p); win.applyAttributeChange(k, 2, true); return win.getOverallRating(k); };
  return Math.abs(messen("hurra") - messen("mauern")) < 1e-9 ? true : "Bestand hängt an der eigenen Idee";
});

check("Die Idee wirkt nicht auf den Abbau", () => {
  const messen = idee => { gs.idea = idee; const alt = win.genPlayer(80,"ST",[34,34],false); const vor = win.getOverallRating(alt);
    for(let i=0;i<34;i++) win.applyAttributeChange(alt, win.getDevelopmentRate(34, 0)); return vor - win.getOverallRating(alt); };
  return messen("mauern")>0.5 && messen("hurra")>0.5 ? true : "kein Abbau";
});

check("Gegenpressing kostet Kraft und Knochen", () => {
  const p={consecutiveStarts:12};
  gs.idea="pressing"; const hoch=win.getFatiguePenalty(p);
  gs.idea="konter"; const niedrig=win.getFatiguePenalty(p);
  return hoch>niedrig && K.IDEAS.pressing.injury>K.IDEAS.konter.injury ? true : `${hoch} / ${niedrig}`;
});

check("Jugend forscht bringt bessere Jahrgänge", () => {
  gs.idea="konter"; const ohne=win.getYouthQualityBonus(gs).potential;
  gs.idea="jugend"; return win.getYouthQualityBonus(gs).potential>ohne ? true : "kein Unterschied";
});

check("Eine Auswahl neben der Formation, sonst nichts", () => {
  win.showPage("profis");
  const h=$("lineupControls"); return h.querySelectorAll("select").length===2 && /handleIdeaChange/.test(h.innerHTML) ? true : `${h.querySelectorAll("select").length} Auswahlfelder`;
});

check("Eine Saison läuft mit wechselnden Ideen durch", () => {
  const ideen=Object.keys(K.IDEAS);
  let n=0, i=0;
  while(n++<90 && !gs.seasonEnded){
    if(n%7===0) win.handleIdeaChange(ideen[i++ % ideen.length]);
    win.runNextEvent();
    if($("liveOverlay").classList.contains("show")){ win.skipLiveMatch(); win.closeLiveMatch(); }
  }
  return gs.matchday===K.TOTAL_MATCHDAYS ? true : `nur ${gs.matchday} Spieltage`;
});

check("Die Idee überlebt den Saisonwechsel", () => {
  win.handleIdeaChange("mauern"); const frei=win.getIdeaGamesLeft(gs)===0;
  gs.board.patience=90; gs.board.dismissed=false;
  win.startNextSeason();
  return gs.idea==="mauern" && frei ? true : `${gs.idea}, frei ${frei}`;
});

check("Keine Laufzeitfehler", () => errors.length===0 ? true : errors.join(" | "));

console.log(fails===0?"\nAlle Tests bestanden.":`\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails===0?0:1);
