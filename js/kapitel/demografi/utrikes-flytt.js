// ==========================================================================
// Slide 6: Utrikes flyttningar — Invandring, utvandring och netto
// ==========================================================================

import { namnFrånKod, fmt, nettoFmt, renderMultiLine } from "./helpers.js";

// --- Renderer ---

function renderUtrikesNetto(el_, kod, ctx) {
  const k = namnFrånKod(kod, ctx);
  const raw = (ctx.befData || [])
    .filter(d => d.kod === kod && d.invandring != null)
    .sort((a, b) => a.ar - b.ar);

  renderMultiLine(el_, {
    title: "Utrikes flyttningar",
    subtitle: `Invandring, utvandring och netto, ${k}, ${raw.length ? raw[0].ar : ""}\u2013${raw.length ? raw[raw.length - 1].ar : ""}`,
    caption: "Källa: SCB",
    xKey: "ar",
    raw,
    forceYZero: true,
    fillBetween: { upper: "invandring", lower: "utvandring", posColor: "#00664D", negColor: "#A51300" },
    series: [
      { key: "invandring",    label: "Invandring",          shortLabel: "invandring",  color: "#00664D", hline0: false, bold: false },
      { key: "utvandring",    label: "Utvandring",          shortLabel: "utvandring",  color: "#A51300", hline0: false, bold: false },
      { key: "utrikes_netto", label: "Utrikes flyttnetto",  shortLabel: "netto",       color: "#2DB8F6", hline0: true,  bold: true, hidden: true }
    ]
  });
}

// --- Kapitelbyggare ---

export function buildKapUtrikesFlytt(kod, ctx, s) {
  const {
    k, isLan, senInvandring, senUtvandring, senUtrikesNetto,
    kompAr, kompSeries, kompTotAr, positivUtrikes, snittUtrikes, parentLan
  } = s;

  // Högsta och lägsta utrikes flyttnetto + toppår
  let maxUN = -Infinity, minUN = Infinity, maxUNYear = 0, minUNYear = 0;
  for (const d of kompSeries) {
    const v = d.utrikes_netto || 0;
    if (v > maxUN) { maxUN = v; maxUNYear = d.ar; }
    if (v < minUN) { minUN = v; minUNYear = d.ar; }
  }

  // Trend: jämför senaste fem år med periodens genomsnitt
  let trendUN = "";
  if (kompSeries.length > 10) {
    const last5 = kompSeries.slice(-5).reduce((s, d) => s + (d.utrikes_netto || 0), 0) / 5;
    if (last5 < snittUtrikes - 20) trendUN = " De senaste fem åren har nettot legat under periodens genomsnitt.";
    else if (last5 > snittUtrikes + 20) trendUN = " De senaste fem åren har nettot legat över periodens genomsnitt.";
  }

  let utrikesNarr;
  if (isLan) {
    utrikesNarr = `<p>${kompAr} invandrade ${fmt(senInvandring)}\u00a0personer till ${k} medan ${fmt(senUtvandring)} utvandrade, ett utrikes flyttnetto på ${nettoFmt(senUtrikesNetto)}\u00a0personer. I genomsnitt har nettot legat på ${nettoFmt(snittUtrikes)}\u00a0per år sedan ${kompSeries.length ? kompSeries[0].ar : 2000}, med ett positivt netto ${positivUtrikes} av ${kompTotAr}\u00a0år.</p>`;
    utrikesNarr += `<p>Toppnoteringen skedde ${maxUNYear} (${nettoFmt(maxUN)}), ett år som präglades av hög invandring nationellt. Det lägsta nettot noterades ${minUNYear} (${nettoFmt(minUN)}).${trendUN}</p>`;
  } else {
    utrikesNarr = `<p>Det utrikes flyttnettot fångar ${k}s utbyte med omvärlden. ${kompAr} invandrade ${fmt(senInvandring)}\u00a0personer medan ${fmt(senUtvandring)} utvandrade, ett netto på ${nettoFmt(senUtrikesNetto)}. I genomsnitt har nettot legat på ${nettoFmt(snittUtrikes)}\u00a0per år sedan ${kompSeries.length ? kompSeries[0].ar : 2000}, med ett positivt netto ${positivUtrikes} av ${kompTotAr}\u00a0år.</p>`;
    utrikesNarr += `<p>Det starkaste nettot noterades ${maxUNYear} (${nettoFmt(maxUN)}) och det svagaste ${minUNYear} (${nettoFmt(minUN)}).${trendUN} Grafen visar hur invandring och utvandring förhållit sig till varandra \u2014 gröna ytor markerar år med fler invandringar än utvandringar.</p>`;
  }

  return {
    key: "utrikes_netto", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Utrikes flyttningar",
    year: s.kompAr,
    values: [
      { value: fmt(senInvandring), label: "invandrade", color: "#14492b" },
      { value: fmt(senUtvandring), label: "utvandrade", color: "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="val-pos">${fmt(senInvandring)}</span></div><span class="big-number-label">invandrade ${kompAr}</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="val-neg">${fmt(senUtvandring)}</span></div><span class="big-number-label">utvandrade ${kompAr}</span></div></div>`,
    bigCtx: ``,
    narrative: utrikesNarr,
    transition: "Hur står sig dessa siffror jämfört med resten av landet?",
    render: (el) => renderUtrikesNetto(el, kod, ctx)
  };
}
