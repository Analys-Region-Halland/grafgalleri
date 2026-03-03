// ==========================================================================
// EKONOMI & ARBETSMARKNAD — Kapitelmodul
// ==========================================================================
// Exporterar buildEkonomi(k, ctx) → array av kapitelobjekt.
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ============ HJÄLPFUNKTIONER ============

const KOMMUNER = ["Kungsbacka", "Varberg", "Halmstad", "Falkenberg", "Laholm", "Hylte"];

function getEmpRate(k, empData) {
  if (!empData) return null;
  const d = empData.find(e => e.kommun === k);
  return d ? d.värde : null;
}

function getEmpRank(k, empData) {
  if (!empData) return "";
  if (k === "Halland") return "genomsnittet för regionen";
  const s = [...empData].filter(d => d.kommun !== "Riket" && d.kommun !== "Halland")
    .sort((a, b) => b.värde - a.värde);
  const idx = s.findIndex(d => d.kommun === k);
  return ["högst", "näst högst", "tredje högst", "fjärde högst", "femte högst", "lägst"][idx] || "";
}

// ============ RENDERARE ============

function renderEmpChart(el_, hlK, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.empData) return;

  const sorted = [...ctx.empData].sort((a, b) => b.värde - a.värde);
  const hl = hlK ? [hlK, "Riket"].filter(x => sorted.some(d => d.kommun === x)) : null;

  import("../lollipop.js").then(({ lollipop }) => {
    const node = lollipop(sorted, {
      x: "kommun", y: "värde",
      horizontal: true,
      title: "Sysselsättningsgrad",
      subtitle: "Andel sysselsatta 20\u201364 år, 2023",
      caption: "Källa: SCB.",
      formatY: d => String(d).replace(".", ",") + "\u00a0%",
      highlight: hl,
      interactive: true
    });
    el.node().appendChild(node);
  });
}

function renderIndChart(el_, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.indData) return;

  const sorted = [...ctx.indData].sort((a, b) => b.värde - a.värde);

  import("../stapeldiagram.js").then(({ stapeldiagram }) => {
    const node = stapeldiagram(sorted, {
      x: "branch", y: "värde",
      horizontal: true,
      title: "Branschstruktur",
      subtitle: "Sysselsatta efter näringsgren, 2023",
      caption: "Källa: SCB.",
      formatY: d => d.toLocaleString("sv-SE"),
      colors: ["#00664D"],
      interactive: true
    });
    el.node().appendChild(node);
  });
}

// ============ KAPITELBYGGARE ============

export function buildEkonomi(kod, ctx) {
  const k = ctx.regMeta?.find(r => r.kod === kod)?.region || kod;
  const isR = ctx.regMeta?.find(r => r.kod === kod)?.typ === "lan";
  const er = getEmpRate(k, ctx.empData);
  const empRank = getEmpRank(k, ctx.empData);
  const erFmt = er ? String(er).replace(".", ",") : "";

  return [
    {
      key: "emp", accentColor: "#00664D", eyebrow: "Arbetsmarknad",
      title: "Sysselsättningsgrad",
      year: 2023,
      values: [{ value: er ? erFmt + "\u00a0%" : "\u2014", label: isR ? "regionens genomsnitt" : (empRank ? empRank + " i Halland" : "") }],
      bigNumber: er ? erFmt + "\u00a0%" : "",
      bigCtx: isR ? "regionens genomsnitt" : `${empRank} i Halland`,
      narrative: isR
        ? `<p>Halland har en genomsnittlig sysselsättningsgrad på ${erFmt}\u00a0procent — över riksgenomsnittet. Spridningen är dock stor: från Kungsbackas 84,2 till Hyltes 74,6\u00a0procent.</p>`
        : `<p>${k} har en sysselsättningsgrad på ${erFmt}\u00a0procent. Det placerar kommunen som ${empRank} i länet${er > 78.5 ? ", över riksgenomsnittet." : ". "}</p><p>${er > 82 ? "Bakom siffran finns god tillgång till arbetsmarknader i närliggande centra." : er > 78 ? "Sysselsättningen ligger över riksgenomsnittet." : "Förklaringen inkluderar en mindre diversifierad arbetsmarknad."}</p>`,
      transition: "Vilka branscher driver ekonomin?",
      render: (el) => renderEmpChart(el, k, ctx)
    },
    {
      key: "ind", accentColor: "#00664D", eyebrow: "Näringsliv",
      title: "Branschstruktur",
      year: 2023,
      values: [{ value: "12\u00a0500", label: "arbetar inom handel" }],
      bigNumber: "12 500",
      bigCtx: "arbetar inom handel i Halland",
      narrative: `<p>Hallands näringsliv präglas av bredd. Handeln toppar med 12\u00a0500 sysselsatta, följd av vård och omsorg samt tillverkning.</p><p>${isR ? "Bredden ger motståndskraft mot konjunktursvängningar." : k === "Halmstad" ? "Som regionens största stad samlas många servicetjänster här." : k === "Kungsbacka" || k === "Varberg" ? "I kustområdena är handeln och företagstjänster framträdande." : "På landsbygden spelar tillverkning och jordbruk en större roll."}</p>`,
      transition: null,
      render: (el) => renderIndChart(el, ctx)
    }
  ];
}
