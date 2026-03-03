// ==========================================================================
// DEMOGRAFI — Kapitelindex
// ==========================================================================
// Importerar alla slide-moduler och exporterar buildDemografi(kod, ctx).
// API:et är identiskt med den gamla monolitiska demografi.js.
//
// SLIDES (en fil per slide):
//   0  beeswarm.js         — Folkmängd (beeswarm-jämförelse)
//   1  popchange.js        — Förändring antal invånare (area/linje)
//   2  popindex.js         — Tillväxt i jämförelse (index 1999=100)
//   3  komponenter.js      — Befolkningens tre komponenter
//   4  fodelsenetto.js     — Födda och döda
//   5  inrikes-flytt.js    — Inrikes flyttningar
//   6  utrikes-flytt.js    — Utrikes flyttningar
//   7  komp-jamforelse.js  — Komponenter i jämförelse (beeswarm-facetter)
//   8  aldersstruktur.js   — Åldersstruktur över tid
//   9  forsorjningskvot.js — Demografisk försörjningskvot
// ==========================================================================

import { namnFrånKod, fmt, länKod, SKR_GRUPP } from "./helpers.js";

import { buildKapBeeswarm }        from "./beeswarm.js";
import { buildKapPopchange }       from "./popchange.js";
import { buildKapPopindex }        from "./popindex.js";
import { buildKapKomponenter }     from "./komponenter.js";
import { buildKapFodelsenetto }    from "./fodelsenetto.js";
import { buildKapInrikesFlytt }    from "./inrikes-flytt.js";
import { buildKapUtrikesFlytt }    from "./utrikes-flytt.js";
import { buildKapKompJamforelse }  from "./komp-jamforelse.js";
import { buildKapAldersstruktur }  from "./aldersstruktur.js";
import { buildKapForsorjningskvot } from "./forsorjningskvot.js";

// ==========================================================================
// Delat tillstånd — beräknas en gång per regionbyte och skickas till alla
// kapitelbyggare som objektet `s`.
// ==========================================================================

function buildShared(kod, ctx) {
  const k = namnFrånKod(kod, ctx);
  const me = ctx.befKontext?.find(d => d.kod === kod);
  const riket = ctx.befKontext?.find(d => d.typ === "riket");
  const isLan = me?.typ === "lan";
  const parentKod = länKod(kod);
  const parentLan = me?.lan;
  const lanData = parentKod ? ctx.befKontext?.find(d => d.kod === parentKod) : null;
  const growth = me ? me.tillvaxt_1999 : 0;
  const riketGrowth = riket ? riket.tillvaxt_1999 : 0;
  const lanGrowth = lanData ? lanData.tillvaxt_1999 : 0;

  // Befolkningsdata
  const popFmt = me ? fmt(me.bef) : "\u2014";
  const absChange = me && me.bef_1999 ? me.bef - me.bef_1999 : 0;
  const senAr = ctx.befData ? Math.max(...ctx.befData.filter(d => d.kod === kod).map(d => d.ar)) : 2025;
  const avgPerYear = absChange ? Math.round(absChange / (senAr - 1999)) : 0;
  const absLast = me && me.bef_foreg ? me.bef - me.bef_foreg : 0;
  const skr = SKR_GRUPP[k] || null;

  // Peers och ranking
  const peers = isLan
    ? ctx.befKontext.filter(d => d.typ === "lan")
    : ctx.befKontext.filter(d => d.typ === "kommun");
  const peersSorted = [...peers].sort((a, b) => a.bef - b.bef);
  const peerMid = Math.floor(peersSorted.length / 2);
  const medianPeer = peersSorted[peerMid];
  const smallest = peersSorted[0];
  const largest = peersSorted[peersSorted.length - 1];
  const totPeers = peers.length;
  const rank = me ? (isLan ? me.rank_lan : me.rank_alla) : 0;
  const peerTyp = isLan ? "län" : "kommuner";

  // Andel av regionens befolkning
  const parentBef = isLan ? riket?.bef : lanData?.bef;
  const andel = me && parentBef
    ? Math.round(me.bef / parentBef * 1000) / 10
    : 0;
  const andelLabel = isLan ? "av rikets invånare" : `av ${parentLan || "länets"} invånare`;

  // Tillväxt senaste året + årligt genomsnitt
  const tillvaxt1ar = me ? me.tillvaxt_1ar : 0;
  const nPeriod = senAr - 1999;
  const avgTillvaxt = me ? Math.round(me.tillvaxt_1999 / nPeriod * 10) / 10 : 0;

  // Årlig förändringsserie (för popchange-narrativ)
  const rawSeries = ctx.befData?.filter(d => d.kod === kod && d.ar >= 1999).sort((a, b) => a.ar - b.ar) || [];
  let posYears = 0, negYears = 0, maxChange = 0, minChange = 0, maxChangeYear = 0, minChangeYear = 0;
  for (let i = 1; i < rawSeries.length; i++) {
    const diff = rawSeries[i].befolkning - rawSeries[i - 1].befolkning;
    if (diff > 0) posYears++;
    else if (diff < 0) negYears++;
    if (diff > maxChange) { maxChange = diff; maxChangeYear = rawSeries[i].ar; }
    if (diff < minChange) { minChange = diff; minChangeYear = rawSeries[i].ar; }
  }
  const totYears = rawSeries.length > 1 ? rawSeries.length - 1 : 1;

  // --- Komponentdata ---
  const kompSeries = ctx.befData
    ? ctx.befData.filter(d => d.kod === kod && d.fodelsenetto != null).sort((a, b) => a.ar - b.ar)
    : [];
  const senKomp = kompSeries.length ? kompSeries[kompSeries.length - 1] : null;
  const kompAr = senKomp ? senKomp.ar : 2025;

  const senFodelsenetto = senKomp ? (senKomp.fodelsenetto || 0) : 0;
  const senFodda = senKomp ? (senKomp.fodda || 0) : 0;
  const senDoda = senKomp ? (senKomp.doda || 0) : 0;
  const senInrikesNetto = senKomp ? (senKomp.inrikes_netto || 0) : 0;
  const senInrikesIn = senKomp ? (senKomp.inrikes_in || 0) : 0;
  const senInrikesUt = senKomp ? (senKomp.inrikes_ut || 0) : 0;
  const senUtrikesNetto = senKomp ? (senKomp.utrikes_netto || 0) : 0;
  const senInvandring = senKomp ? (senKomp.invandring || 0) : 0;
  const senUtvandring = senKomp ? (senKomp.utvandring || 0) : 0;

  const totalFolkokning = senFodelsenetto + senInrikesNetto + senUtrikesNetto;

  const dominantKomp = Math.abs(senFodelsenetto) >= Math.abs(senUtrikesNetto) && Math.abs(senFodelsenetto) >= Math.abs(senInrikesNetto)
    ? "födelsenettot"
    : Math.abs(senUtrikesNetto) >= Math.abs(senInrikesNetto)
    ? "det utrikes flyttnettot"
    : "det inrikes flyttnettot";

  const kompTotAr = kompSeries.length || 1;
  const snittFodelse = kompSeries.length
    ? Math.round(kompSeries.reduce((s, d) => s + (d.fodelsenetto || 0), 0) / kompSeries.length)
    : 0;
  const snittInrikes = kompSeries.length
    ? Math.round(kompSeries.reduce((s, d) => s + (d.inrikes_netto || 0), 0) / kompSeries.length)
    : 0;
  const snittUtrikes = kompSeries.length
    ? Math.round(kompSeries.reduce((s, d) => s + (d.utrikes_netto || 0), 0) / kompSeries.length)
    : 0;

  const positivFodelse = kompSeries.filter(d => (d.fodelsenetto || 0) > 0).length;
  const positivInrikes = kompSeries.filter(d => (d.inrikes_netto || 0) > 0).length;
  const positivUtrikes = kompSeries.filter(d => (d.utrikes_netto || 0) > 0).length;

  return {
    k, me, riket, isLan, parentKod, parentLan, lanData,
    growth, riketGrowth, lanGrowth,
    popFmt, absChange, senAr, avgPerYear, absLast, skr,
    peers, peersSorted, medianPeer, smallest, largest, totPeers, rank, peerTyp,
    andel, andelLabel, tillvaxt1ar, avgTillvaxt,
    rawSeries, posYears, negYears, maxChange, minChange, maxChangeYear, minChangeYear, totYears,
    kompSeries, senKomp, kompAr,
    senFodelsenetto, senFodda, senDoda,
    senInrikesNetto, senInrikesIn, senInrikesUt,
    senUtrikesNetto, senInvandring, senUtvandring,
    totalFolkokning, dominantKomp,
    snittFodelse, snittInrikes, snittUtrikes,
    positivFodelse, positivInrikes, positivUtrikes, kompTotAr
  };
}

// ==========================================================================
// Publik export — identiskt API med gamla demografi.js
// ==========================================================================

export function buildDemografi(kod, ctx) {
  const s = buildShared(kod, ctx);

  return [
    buildKapBeeswarm(kod, ctx, s),         // 0
    buildKapPopchange(kod, ctx, s),        // 1
    buildKapPopindex(kod, ctx, s),         // 2
    buildKapKomponenter(kod, ctx, s),      // 3
    buildKapFodelsenetto(kod, ctx, s),     // 4
    buildKapInrikesFlytt(kod, ctx, s),     // 5
    buildKapUtrikesFlytt(kod, ctx, s),     // 6
    buildKapKompJamforelse(kod, ctx, s),   // 7
    buildKapAldersstruktur(kod, ctx, s),   // 8
    buildKapForsorjningskvot(kod, ctx, s)  // 9
  ];
}
