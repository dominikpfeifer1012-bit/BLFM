// ============================================
// SPELLS.JS - Lauf, Seuche und Tagesform der Gegner
// ============================================
// In jeder Saison erwischt ein Teil der Vereine einen Lauf oder eine Seuche,
// ueber Monate und mit einem Grund, den man im Ticker liest: neuer Trainer,
// drei Wettbewerbe, Krach mit dem Investor. Erst das dreht eine Tabelle, Glueck
// im einzelnen Spiel gleicht sich aus. Der eigene Verein bekommt nichts davon
// ab: Dort steckt alles in den Spielern (touch.js).

// up: Lauf, sonst Seuche. fits: Passt der Grund zu diesem Verein? star: Welcher
// Spieler steckt dahinter, goals: So viel oefter trifft er. early: nur in der
// Hinrunde. weight: Passt es, ist es wahrscheinlicher als der Rest.
const SPELLS = {
  trainer:     { up: true, label: "neuer Trainer", weight: 2, fits: (gs, c) => isNewCoach(gs, c.name) },
  teenager:    { up: true, label: "ein Teenager trifft", star: p => p.age >= 17 && p.age <= 20 && SCORER_WEIGHTS[p.pos] >= 3, goals: 3 },
  torwart:     { up: true, label: "der Torwart hält alles", star: p => p.pos === "TW" },
  eingespielt: { up: true, label: "eingespielt" },
  ausgeruht:   { up: true, label: "kein Europapokal", fits: (gs, c) => isTopDivision(getClubDivision(gs, c.name)) && !playsInEurope(gs, c.name) },
  praemien:    { up: true, label: "doppelte Prämien", fits: (gs, c) => c.profile === "investor" },
  europa:      { label: "Dreifachbelastung", weight: 3, fits: (gs, c) => playsInEurope(gs, c.name) },
  investor:    { label: "Krach mit dem Investor", weight: 3, fits: (gs, c) => c.profile === "investor" },
  kabine:      { label: "Krach in der Kabine" },
  lazarett:    { label: "acht Verletzte" },
  sturm:       { label: "Ladehemmung", star: p => p.pos === "ST", goals: 0.3 },
  umbruch:     { label: "halbe Mannschaft neu", early: true },
  abgang:      { label: "der Star will weg", star: () => true }
};

// Trainer aus einer eigenen Kaderdatei sind am Anfang nicht neu.
function isNewCoach(gs, name){
  const t = (gs.coaches || {})[name];
  return !!t && t.since === gs.season && t.name !== getCustomCoach(name);
}

function playsInEurope(gs, name){
  const u = gs.uefa;
  return !!u && u.season === gs.season && UEFA_COMP_ORDER.some(k => u.comps[k] && u.comps[k].teams.some(t => t.name === name));
}

// ---------- Verteilen ----------

// Je Saison einmal fuer alle Ligen. from/to zaehlen in eigenen Spieltagen; alle
// Ligen laufen im selben Takt.
function ensureSpells(gs){
  if(gs.spells && gs.spells.season === gs.season) return gs.spells;
  gs.spells = { season: gs.season, clubs: {} };
  getAllLeagueClubs(gs).filter(c => c.name !== gs.clubName).forEach(c => {
    const r = Math.random();
    if(r < SPELL_CHANCE * 2) addSpell(gs, c, r < SPELL_CHANCE);
  });
  return gs.spells;
}

// Die meisten halten bis zum Schluss, manche nur bis zum Winter oder ab dann.
function addSpell(gs, club, up){
  const ende = getSeasonMatchdays(gs) + 1, winter = Math.floor(ende / 2), r = Math.random();   // auch noch in der Abschlusstabelle
  const frueh = r < 1 - SPELL_LATE_SHARE, kurz = r < SPELL_SHORT_SHARE;
  const from = freeSpellDay(gs, club.name, gs.matchday + (frueh ? 0 : Math.max(0, winter - gs.matchday)) + randInt(1, SPELL_START_SPREAD));
  const why = pickSpellReason(gs, club, up, from < winter);
  putSpell(gs, club, why, from, kurz ? Math.max(from + 6, winter + randInt(0, 3)) : ende);
}

// In der eigenen Liga faengt an einem Spieltag hoechstens eine Geschichte an.
function freeSpellDay(gs, name, tag){
  const liga = new Set((gs.teams || []).map(t => t.name));
  if(!liga.has(name)) return tag;
  const belegt = new Set(Object.entries(gs.spells.clubs).filter(([n]) => liga.has(n)).map(([, s]) => s.from));
  while(belegt.has(tag)) tag++;
  return tag;
}

function pickSpellReason(gs, club, up, frueh){
  const topf = Object.keys(SPELLS).filter(k => { const s = SPELLS[k];
    return !!s.up === up && (frueh || !s.early) && (!s.fits || s.fits(gs, club)) && (!s.star || findSpellStar(gs, club.name, k)); });
  return randChoice(topf.flatMap(k => Array(SPELLS[k].weight || 1).fill(k)));
}

// Der Staerkste, auf den die Geschichte passt.
function findSpellStar(gs, clubName, why){
  return getClubRoster(gs.pool, clubName).filter(SPELLS[why].star).sort((a, b) => b.strength - a.strength)[0] || null;
}

function putSpell(gs, club, why, from, to){
  const s = { why, d: (SPELLS[why].up ? 1 : -1) * Math.round(randFloat(...SPELL_POINTS) * 10) / 10, from, to };
  if(SPELLS[why].star) s.star = findSpellStar(gs, club.name, why).id;
  gs.spells.clubs[club.name] = s;
}

// ---------- Wirkung ----------

function getSpell(gs, name){
  const s = ensureSpells(gs).clubs[name];
  return s && gs.matchday >= s.from && gs.matchday < s.to ? s : null;
}

function getSpellPoints(gs, name){
  const s = getSpell(gs, name);
  return s ? s.d : 0;
}

// Der Teenager trifft oefter, der Stuermer mit Ladehemmung seltener.
function getSpellScorer(gs, name){
  const s = getSpell(gs, name);
  return s && s.star ? { id: s.star, factor: SPELLS[s.why].goals || 1 } : { id: null, factor: 1 };
}

// Tagesform eines Gegners in Staerkepunkten, normalverteilt um null.
function rollDayForm(){ return rollNormal(DAY_FORM); }

// Staerke eines Vereins ohne eigenen Kader im Spiel heute.
function rollClubStrength(gs, name, staerke){
  return staerke + getSpellPoints(gs, name) + rollDayForm();
}

// Neuer Trainer bei einem Verein mit Seuche: Manchmal ist sie damit vorbei.
function cureSpell(gs, name){
  const s = getSpell(gs, name), rest = getSeasonMatchdays(gs) - gs.matchday;
  if(!s || s.d > 0 || rest < 4 || Math.random() >= SPELL_COACH_CURE) return;
  putSpell(gs, { name }, "trainer", freeSpellDay(gs, name, gs.matchday + 1), getSeasonMatchdays(gs) + 1);
}

// ---------- Erzaehlen ----------

// Nach dem Spieltag: was in der eigenen Liga anfaengt und aufhoert.
function reportSpells(gs){
  const tag = gs.matchday, ende = getSeasonMatchdays(gs), alle = ensureSpells(gs).clubs;
  gs.teams.filter(t => alle[t.name] && t.name !== gs.clubName).forEach(t => {
    const s = alle[t.name], opts = w => ({ w, id: "spell:" + t.name });
    if(s.from === tag){
      const p = s.star ? gs.pool.players.find(x => x.id === s.star) : null;
      if(p && s.why === "abgang") p.transferListed = true;   // wer weg will, ist zu haben
      ring(gs, "ticker", "spell_" + s.why, { verein: t.name, trainer: getCoachName(gs, t.name), name: p ? p.name : "", alter: p ? p.age : "" }, opts(32));
    } else if(s.to === tag && ende - tag > 2) ring(gs, "ticker", s.d > 0 ? "spellUpOver" : "spellDownOver", { verein: t.name }, opts(16));
  });
}

// Zur Winterpause: der Aussenseiter ganz oben und der Favorit im Keller.
function reportHalfSeason(gs){
  if(gs.matchday !== Math.floor(getSeasonMatchdays(gs) / 2)) return;
  const tab = getSortedStandings(gs.teams), rang = [...tab].sort((a, b) => b.strength - a.strength), mitte = tab.length / 2;
  const andere = tab.map((t, i) => ({ name: t.name, platz: i + 1, d: rang.indexOf(t) - i })).filter(t => t.name !== gs.clubName).sort((a, b) => b.d - a.d);
  const oben = andere.find(t => t.d >= HALF_SEASON_GAP && t.platz <= HALF_SEASON_TOP);
  const unten = andere.reverse().find(t => t.d <= -HALF_SEASON_GAP && t.platz > mitte && t.platz + t.d <= HALF_SEASON_TOP);
  if(oben || unten) ring(gs, "ticker", oben && unten ? "halfSeason" : oben ? "halfSeasonUp" : "halfSeasonDown",
    { oben: oben && oben.name, x: oben && oben.platz, unten: unten && unten.name, y: unten && unten.platz }, { w: 40 });
}

// "Lauf: neuer Trainer", "Seuche: Ladehemmung (Kunz)"
function getSpellLabel(gs, name){
  const s = getSpell(gs, name);
  if(!s) return "";
  const p = s.star ? gs.pool.players.find(x => x.id === s.star && x.clubName === name) : null;
  return `${s.d > 0 ? "Lauf" : "Seuche"}: ${SPELLS[s.why].label}${p ? ` (${lastName(p.name)})` : ""}`;
}

function renderSpellTag(gs, name){
  const s = getSpell(gs, name);
  return s ? `<span class="matchupTag ${s.d > 0 ? "hot" : "cold"}">${getSpellLabel(gs, name)}</span>` : "";
}

function renderSpellLegend(gs, teams){
  const d = teams.map(t => getSpellPoints(gs, t.name));
  return [d.some(x => x > 0) ? '<span class="spellMark up">▲</span> hat einen Lauf' : "", d.some(x => x < 0) ? '<span class="spellMark down">▼</span> hat die Seuche' : ""].filter(Boolean).join(" &nbsp; ");
}

function renderSpellMark(gs, name){
  const s = getSpell(gs, name);
  return s ? ` <span class="spellMark ${s.d > 0 ? "up" : "down"}" role="img" aria-label="${getSpellLabel(gs, name)}" title="${getSpellLabel(gs, name)}">${s.d > 0 ? "▲" : "▼"}</span>` : "";
}
