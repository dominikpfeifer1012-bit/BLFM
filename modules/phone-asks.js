// ============================================
// PHONE-ASKS.JS - Fragen auf dem Trainerhandy
// ============================================
// Je Frage: open (steht sie noch?), options (Antworten mit Text t und Wirkung
// tu) und miss (was passiert, wenn niemand antwortet). tu liefert, was der
// andere zurueckschreibt. bleibt: Es geht nur ein Fenster auf, die Frage
// bleibt offen.

const PHONE_ASKS = {
  // ---------- Sportchef ----------
  angebot: {
    open: (gs, d) => !!findOffer(gs, d.id),
    options: (gs, d) => [
      { t: "Verhandeln", bleibt: true, tu: () => openSaleTable(d.p, d.id) },
      { t: "Verkauft!", tu: () => { const r = acceptIncomingOffer(gs, d.id); return r.success ? phoneLine(gs, "offerYes", { name: d.name }) : r.message; } },
      { t: "Kein Interesse.", tu: () => { rejectIncomingOffer(gs, d.id); return phoneLine(gs, "offerNo"); } }
    ]
  },
  vertrag: {
    open: gs => getExpiringPlayers(gs).length > 0,
    options: () => [{ t: "Zeig mal.", bleibt: true, tu: () => openContracts() }]
  },
  kaufoption: {
    open: (gs, d) => getBorrowed(gs).some(p => p.id === d.p && p.loan.option),
    options: (gs, d) => [
      { t: "Zeig mal.", bleibt: true, tu: () => openLoanOption(d.p) },
      { t: "Lass ihn ziehen.", tu: () => phoneLine(gs, "offerNo") }
    ]
  },

  // ---------- Praesident ----------
  bau: {
    open: gs => !getBuildBlock(gs),
    options: gs => Object.keys(FACILITIES).filter(k => canBuild(gs, k)).map(k => ({ t: FACILITIES[k].label,
      tu: () => { buildFacility(gs, k); return phoneLine(gs, "buildDone"); } }))
  },
  extra: {
    open: gs => !getSpecialBudget(gs).blocked,
    options: gs => [
      { t: "Her damit.", tu: () => { grantSpecialBudget(gs); return phoneLine(gs, "extraYes"); } },
      { t: "Brauch ich nicht.", tu: () => { declineSpecialBudget(gs); return phoneLine(gs, "extraNo"); } }
    ]
  },

  // ---------- Co-Trainer ----------
  lager: {
    open: gs => canBookCamp(gs),
    options: gs => getCampOffers(gs).filter(c => c.cost <= gs.budget).map(c => ({ t: `${c.label}, ${chatMoney(c.cost)}`,
      tu: () => { bookCamp(gs, c.key); return phoneLine(gs, "campDone"); } }))
      .concat({ t: "Wir bleiben hier.", tu: () => { ensureSeasonFinance(gs).camp = { key: "keins", boost: 0, untilMatchday: 0 }; return phoneLine(gs, "campHome"); } })
  },
  muede: {
    open: () => true,
    options: gs => (gs.autoRotate ? [] : [{ t: "Dann rotieren wir.", tu: () => { gs.autoRotate = true; return phoneLine(gs, "tiredRotate"); } }])
      .concat({ t: "Zwei Tage frei.", tu: () => { restSquad(gs); return phoneLine(gs, "tiredRest"); } })
  },

  // ---------- Kapitaen ----------
  sauer: {
    open: (gs, d) => gs.squad.some(p => p.id === d.p),
    miss: (gs, d) => { const p = gs.squad.find(x => x.id === d.p); setMorale(p, getMorale(p) - UNHAPPY_IGNORED_MORALE); },
    options: (gs, d) => {
      const p = gs.squad.find(x => x.id === d.p);
      const antworten = [
        { t: "Er spielt im nächsten Spiel.", tu: () => { makeVow(gs, p); return phoneLine(gs, "unhappyPlay"); } },
        { t: "Er soll trainieren, nicht schmollen.", tu: () => { setMorale(p, getMorale(p) - UNHAPPY_SCOLD_MORALE); return phoneLine(gs, "unhappyWork"); } }
      ];
      if(!getSellBlock(gs, p)) antworten.push({ t: "Dann soll er gehen.", tu: () => {
        const r = offerPlayerAround(gs, p.id);
        if(r.success) r.offers.forEach(o => announceOffer(gs, o));
        return phoneLine(gs, "unhappyGo");
      } });
      return antworten;
    }
  },

  zurueck: {
    open: (gs, d) => getBenched(gs).some(p => p.id === d.p),
    options: (gs, d) => [
      { t: "Dann spielt er wieder.", tu: () => { setBenched(gs, d.p, false); return phoneLine(gs, "touchBack"); } },
      { t: "Er soll noch warten.", tu: () => phoneLine(gs, "touchWait") }
    ]
  },

  // ---------- Die Noten: Boulevard und Kurve ----------
  formloch: {
    open: (gs, d) => gs.squad.some(p => p.id === d.p && !p.benched),
    options: (gs, d) => {
      const p = gs.squad.find(x => x.id === d.p);
      return [
        { t: "Er bleibt drin. Punkt.", tu: () => { setMorale(p, getMorale(p) + FORM_TRUST_MORALE); return phoneLine(gs, "formTrust"); } },
        { t: "Dann sitzt er eben.", tu: () => { setBenched(gs, p.id, true); setMorale(p, getMorale(p) - FORM_BENCHED_MORALE); return phoneLine(gs, "formBenched"); } }
      ];
    }
  },
  joker: {
    open: (gs, d) => gs.squad.some(p => p.id === d.p) && !getStartingXIIds(gs.squad, gs.matchday + 1).has(d.p),
    options: (gs, d) => [
      { t: "Nächstes Spiel fängt er an.", tu: () => { fieldPlayer(gs, d.p); return phoneLine(gs, "jokerYes"); } },
      { t: "Er ist noch nicht so weit.", tu: () => phoneLine(gs, "jokerNo") }
    ]
  },

  // ---------- Jugendtrainer, Scout ----------
  profi: {
    open: (gs, d) => (gs.youthSquad || []).some(p => p.id === d.p),
    options: (gs, d) => [
      { t: "Hoch mit ihm.", tu: () => { promoteYouthPlayer(gs, d.p); return phoneLine(gs, "youthUp"); } },
      { t: "Er muss warten.", tu: () => phoneLine(gs, "youthWait") }
    ]
  },
  talent: {
    open: (gs, d) => !!findProspect(gs, d.id),
    options: () => [{ t: "Zeig her.", bleibt: true, tu: () => openYouth() }]
  },

  // ---------- Boulevard ----------
  ansage: {
    open: (gs, d) => ensureClaims(gs).live === d.nr,
    options: (gs, d) => {
      const c = CLAIMS[d.key];
      return [{ t: c.bold, tu: () => makeClaim(gs, d) }, { t: c.tame, tu: () => phoneLine(gs, "claimBoring") }];
    }
  }
};

// ---------- Folgen der Antworten ----------

// "Er spielt im naechsten Spiel": Die Hoffnung hebt die Laune, gemessen wird
// nach dem naechsten Ligaspiel.
function makeVow(gs, player){
  player.vow = gs.matchday + 1;
  setBenched(gs, player.id, false);
  setMorale(player, getMorale(player) + VOW_HOPE_MORALE);
}

function checkVows(gs, minuten){
  gs.squad.filter(p => p.vow != null).forEach(p => {
    if(p.vow > gs.matchday) return;
    delete p.vow;
    // Verletzt oder gesperrt: dafuer kann keiner was.
    if(isUnavailable(p, gs.matchday)) return;
    const gespielt = (minuten[p.id] || 0) >= APPEARANCE_MIN_MINUTES;
    setMorale(p, getMorale(p) + (gespielt ? VOW_KEPT_MORALE : -VOW_BROKEN_MORALE));
    if(gespielt) ring(gs, "kapitaen", "vowKept", { name: callName(p) }, { w: 45 });
    else ring(gs, "spieler", "vowBroken", null, { w: 75, who: callName(p) });
  });
}

// Zwei Tage frei: frischere Beine, dafuer fehlt im naechsten Spiel die Abstimmung.
function restSquad(gs){
  gs.squad.forEach(p => {
    p.consecutiveStarts = Math.max(0, (p.consecutiveStarts || 0) - REST_DAYS_MATCHES);
    setMorale(p, getMorale(p) + 2);
  });
  ensureSeasonFinance(gs).restMatchday = gs.matchday;
}

function getRestMalus(gs){
  const fin = gs.finance;
  return fin && fin.season === gs.season && fin.restMatchday === gs.matchday ? -REST_DAYS_MALUS : 0;
}
