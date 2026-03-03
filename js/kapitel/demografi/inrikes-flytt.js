// ==========================================================================
// Slide 5: Inrikes flyttningar — Inflyttningar, utflyttningar och netto
// ==========================================================================

import { namnFrånKod, fmt, nettoFmt, renderMultiLine, skrKontext, SKR_GRUPP } from "./helpers.js";

// --- Renderer ---

function renderInrikesNetto(el_, kod, ctx) {
  const k = namnFrånKod(kod, ctx);
  const raw = (ctx.befData || [])
    .filter(d => d.kod === kod && d.inrikes_in != null)
    .sort((a, b) => a.ar - b.ar);

  renderMultiLine(el_, {
    title: "Inrikes flyttningar",
    subtitle: `Inflyttningar, utflyttningar och netto, ${k}, ${raw.length ? raw[0].ar : ""}\u2013${raw.length ? raw[raw.length - 1].ar : ""}`,
    caption: "Källa: SCB",
    xKey: "ar",
    raw,
    forceYZero: true,
    fillBetween: { upper: "inrikes_in", lower: "inrikes_ut", posColor: "#00664D", negColor: "#A51300" },
    series: [
      { key: "inrikes_in",    label: "Inflyttningar",        shortLabel: "inflyttade",  color: "#00664D", hline0: false, bold: false },
      { key: "inrikes_ut",    label: "Utflyttningar",        shortLabel: "utflyttade",  color: "#A51300", hline0: false, bold: false },
      { key: "inrikes_netto", label: "Inrikes flyttnetto",   shortLabel: "netto",       color: "#2DB8F6", hline0: true,  bold: true, hidden: true }
    ]
  });
}

// --- Kapitelbyggare ---

export function buildKapInrikesFlytt(kod, ctx, s) {
  const {
    k, isLan, senInrikesIn, senInrikesUt, senInrikesNetto,
    kompAr, kompSeries, kompTotAr, positivInrikes, snittInrikes, parentLan, skr
  } = s;

  // Högsta och lägsta inrikes flyttnetto
  let maxIN = -Infinity, minIN = Infinity, maxINYear = 0, minINYear = 0;
  for (const d of kompSeries) {
    const v = d.inrikes_netto || 0;
    if (v > maxIN) { maxIN = v; maxINYear = d.ar; }
    if (v < minIN) { minIN = v; minINYear = d.ar; }
  }

  // Trend
  let trendIN = "";
  if (kompSeries.length > 10) {
    const first5 = kompSeries.slice(0, 5).reduce((s, d) => s + (d.inrikes_netto || 0), 0) / 5;
    const last5 = kompSeries.slice(-5).reduce((s, d) => s + (d.inrikes_netto || 0), 0) / 5;
    if (last5 > first5 + 20) trendIN = " Det inrikes flyttnettot har förstärkts under de senaste åren jämfört med periodens inledning.";
    else if (last5 < first5 - 20) trendIN = " Det inrikes flyttnettot har försvagats under de senaste åren jämfört med periodens inledning.";
  }

  let inrikesNarr;
  if (isLan) {
    inrikesNarr = `<p>${kompAr} flyttade ${fmt(senInrikesIn)}\u00a0personer till ${k} från andra delar av Sverige medan ${fmt(senInrikesUt)} lämnade regionen, ett inrikes flyttnetto på ${nettoFmt(senInrikesNetto)}\u00a0personer. I genomsnitt har nettot legat på ${nettoFmt(snittInrikes)}\u00a0per år sedan ${kompSeries.length ? kompSeries[0].ar : 2000}, och ${k} har haft ett positivt netto ${positivInrikes} av ${kompTotAr}\u00a0år.</p>`;
    inrikesNarr += `<p>Det starkaste nettot noterades ${maxINYear} (${nettoFmt(maxIN)}) och det svagaste ${minINYear} (${nettoFmt(minIN)}).${trendIN}</p>`;
  } else {
    const skrDesc2 = skr ? skrKontext(skr.kod) : null;
    inrikesNarr = `<p>Det inrikes flyttnettot visar hur ${k} står sig i konkurrensen om invånare gentemot andra kommuner. ${kompAr} flyttade ${fmt(senInrikesIn)}\u00a0personer till kommunen medan ${fmt(senInrikesUt)} lämnade, ett netto på ${nettoFmt(senInrikesNetto)}`;
    if (skrDesc2) inrikesNarr += `. Som ${skrDesc2} påverkas flyttmönstret av närheten till den regionala arbetsmarknaden`;
    inrikesNarr += `.</p>`;
    inrikesNarr += `<p>Sedan ${kompSeries.length ? kompSeries[0].ar : 2000} har det genomsnittliga inrikes flyttnettot legat på ${nettoFmt(snittInrikes)}\u00a0per år, med ett positivt netto ${positivInrikes} av ${kompTotAr}\u00a0år. Det starkaste nettot noterades ${maxINYear} (${nettoFmt(maxIN)}) och det svagaste ${minINYear} (${nettoFmt(minIN)}).${trendIN}</p>`;
  }

  return {
    key: "flyttnetto", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Inrikes flyttningar",
    year: s.kompAr,
    values: [
      { value: fmt(senInrikesIn), label: "inflyttade", color: "#14492b" },
      { value: fmt(senInrikesUt), label: "utflyttade", color: "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="val-pos">${fmt(senInrikesIn)}</span></div><span class="big-number-label">inflyttade ${kompAr}</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="val-neg">${fmt(senInrikesUt)}</span></div><span class="big-number-label">utflyttade ${kompAr}</span></div></div>`,
    bigCtx: ``,
    narrative: inrikesNarr,
    transition: "Slutligen: hur påverkar den internationella migrationen?",
    render: (el) => renderInrikesNetto(el, kod, ctx)
  };
}
