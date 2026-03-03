// ==========================================================================
// Slide 4: Födda och döda — Födelsenetto med surplus/deficit-yta
// ==========================================================================

import { namnFrånKod, fmt, nettoFmt, renderMultiLine } from "./helpers.js";

// --- Renderer ---

function renderFodelsenetto(el_, kod, ctx) {
  const k = namnFrånKod(kod, ctx);
  const raw = (ctx.befData || [])
    .filter(d => d.kod === kod && d.fodda != null)
    .sort((a, b) => a.ar - b.ar);

  renderMultiLine(el_, {
    title: "Födda och döda",
    subtitle: `Födda, döda och födelsenetto, ${k}, ${raw.length ? raw[0].ar : ""}\u2013${raw.length ? raw[raw.length - 1].ar : ""}`,
    caption: "Källa: SCB",
    xKey: "ar",
    raw,
    forceYZero: true,
    fillBetween: { upper: "fodda", lower: "doda", posColor: "#00664D", negColor: "#A51300" },
    series: [
      { key: "fodda",         label: "Födda",         shortLabel: "födda",  color: "#00664D", hline0: false, bold: false },
      { key: "doda",          label: "Döda",          shortLabel: "döda",   color: "#A51300", hline0: false, bold: false },
      { key: "fodelsenetto",  label: "Födelsenetto",  shortLabel: "netto",  color: "#2DB8F6", hline0: true,  bold: true, hidden: true }
    ]
  });
}

// --- Kapitelbyggare ---

export function buildKapFodelsenetto(kod, ctx, s) {
  const {
    k, isLan, senFodda, senDoda, senFodelsenetto, kompAr,
    kompSeries, kompTotAr, positivFodelse, snittFodelse, parentLan
  } = s;

  // Högsta och lägsta födelsenetto under perioden
  let maxFN = -Infinity, minFN = Infinity, maxFNYear = 0, minFNYear = 0;
  for (const d of kompSeries) {
    const v = d.fodelsenetto || 0;
    if (v > maxFN) { maxFN = v; maxFNYear = d.ar; }
    if (v < minFN) { minFN = v; minFNYear = d.ar; }
  }

  // Rikets födelsenetto senaste året för jämförelse
  const riketKomp = (ctx.befData || []).find(d => d.kod === "00" && d.ar === kompAr && d.fodda != null);
  const riketFN = riketKomp ? (riketKomp.fodelsenetto || 0) : null;
  const riketBef = riketKomp ? riketKomp.befolkning : 1;

  // Trend: jämför första och sista femårsperioden
  let trendFN = "";
  if (kompSeries.length > 10) {
    const first5 = kompSeries.slice(0, 5).reduce((s, d) => s + (d.fodelsenetto || 0), 0) / 5;
    const last5 = kompSeries.slice(-5).reduce((s, d) => s + (d.fodelsenetto || 0), 0) / 5;
    if (last5 < first5 - 20) trendFN = " Trenden pekar nedåt \u2014 de senaste fem åren har födelsenettot i genomsnitt varit svagare än periodens inledning.";
    else if (last5 > first5 + 20) trendFN = " Utvecklingen har förbättrats \u2014 de senaste fem åren har födelsenettot i genomsnitt varit starkare än periodens inledning.";
  }

  let fodelseNarr;
  if (isLan) {
    fodelseNarr = `<p>Födelsenettot \u2014 födda minus döda \u2014 visar den naturliga befolkningstillväxten. ${kompAr} föddes ${fmt(senFodda)}\u00a0barn i ${k} medan ${fmt(senDoda)}\u00a0personer avled, ett födelsenetto på ${nettoFmt(senFodelsenetto)}\u00a0personer. Under perioden sedan ${kompSeries.length ? kompSeries[0].ar : 2000} har födelsenettot i genomsnitt legat på ${nettoFmt(snittFodelse)}\u00a0per år, och ${k} har haft ett positivt netto ${positivFodelse} av ${kompTotAr}\u00a0år.</p>`;
    fodelseNarr += `<p>Det högsta födelsenettot noterades ${maxFNYear} (${nettoFmt(maxFN)}) och det lägsta ${minFNYear} (${nettoFmt(minFN)}).${trendFN}`;
    if (riketFN !== null) fodelseNarr += ` I riket som helhet uppgick födelsenettot till ${nettoFmt(riketFN)} ${kompAr}.`;
    fodelseNarr += `</p>`;
  } else {
    fodelseNarr = `<p>I ${k} föddes ${fmt(senFodda)}\u00a0barn ${kompAr} medan ${fmt(senDoda)}\u00a0personer avled, vilket gav ett födelsenetto på ${nettoFmt(senFodelsenetto)}. Sett över hela perioden sedan ${kompSeries.length ? kompSeries[0].ar : 2000} har det genomsnittliga födelsenettot legat på ${nettoFmt(snittFodelse)}\u00a0per år, med ett positivt netto ${positivFodelse} av ${kompTotAr}\u00a0år.</p>`;
    fodelseNarr += `<p>Det starkaste nettot noterades ${maxFNYear} (${nettoFmt(maxFN)}) och det svagaste ${minFNYear} (${nettoFmt(minFN)}).${trendFN} Grafen visar hur antalet födda och döda förhållit sig till varandra över tid \u2014 gröna ytor markerar år med fler födda än döda.</p>`;
  }

  return {
    key: "fodelsenetto", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Födda och döda",
    year: s.kompAr,
    values: [
      { value: fmt(senFodda), label: "födda", color: "#14492b" },
      { value: fmt(senDoda), label: "döda", color: "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="val-pos">${fmt(senFodda)}</span></div><span class="big-number-label">födda ${kompAr}</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="val-neg">${fmt(senDoda)}</span></div><span class="big-number-label">döda ${kompAr}</span></div></div>`,
    bigCtx: ``,
    narrative: fodelseNarr,
    transition: "Hur ser det inrikes flyttmönstret ut?",
    render: (el) => renderFodelsenetto(el, kod, ctx)
  };
}
