// ==========================================================================
// Slide 3: Befolkningens komponenter — Facet (tre paneler, gemensam y-skala)
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt, nettoFmt } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

// --- Panelkonfiguration ---

const PANELS = [
  { key: "fodelsenetto",  label: "Födelsenetto" },
  { key: "inrikes_netto", label: "Inrikes flyttnetto" },
  { key: "utrikes_netto", label: "Utrikes flyttnetto" }
];
const BASE_COLOR = "#00664D";

// --- Facet-renderer ---

function renderKomponenter(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();

  const k = namnFrånKod(kod, ctx);
  const raw = (ctx.befData || [])
    .filter(d => d.kod === kod && d.fodelsenetto != null)
    .sort((a, b) => a.ar - b.ar);
  if (!raw.length) return;

  // Dimensioner
  const totalW = 700;
  const height = 370;
  const margin = { top: 22, right: 12, bottom: 28, left: 42 };
  const gap = 28;
  const panelW = (totalW - margin.left - margin.right - gap * (PANELS.length - 1)) / PANELS.length;
  const innerH = height - margin.top - margin.bottom;

  // Container (graf-container mönstret)
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title").text("Befolkningsutvecklingens komponenter");
  header.append("div").attr("class", "graf-subtitle")
    .text(`Födelsenetto, inrikes och utrikes flyttnetto, ${k}, ${raw[0].ar}\u2013${raw[raw.length - 1].ar}`);

  // Hover-display
  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${totalW} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // Gemensam y-skala (alla tre paneler)
  let allVals = [];
  PANELS.forEach(p => { allVals.push(...raw.map(d => d[p.key] || 0)); });
  const dataMin = d3.min(allVals);
  const dataMax = d3.max(allVals);
  const range = (dataMax - dataMin) || 1;
  const yLo = Math.min(0, dataMin) - range * 0.08;
  const yHi = Math.max(0, dataMax) + range * 0.08;
  const yScale = d3.scaleLinear().domain([yLo, yHi]).range([innerH, 0]);

  // Gemensam x-skala
  const xExtent = d3.extent(raw, d => d.ar);
  const xScale = d3.scaleLinear().domain(xExtent).range([0, panelW]);

  // Rendera varje panel
  PANELS.forEach((panel, pi) => {
    const xOff = margin.left + pi * (panelW + gap);
    const g = svg.append("g").attr("transform", `translate(${xOff},${margin.top})`);

    // Panel-ram (subtil stroke runt titel + graf)
    g.append("rect")
      .attr("x", -1).attr("y", -18)
      .attr("width", panelW + 2).attr("height", innerH + 18)
      .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75).attr("rx", 3);

    // Grid-linjer
    const yTicks = yScale.ticks(5);
    g.append("g").attr("class", "grid-lines")
      .selectAll("line").data(yTicks.filter(t => t !== 0)).join("line")
      .attr("x1", 0).attr("x2", panelW)
      .attr("y1", d => yScale(d)).attr("y2", d => yScale(d))
      .attr("stroke", "#ebebeb").attr("stroke-width", 0.75)
      .attr("stroke-dasharray", "4,4");

    // Noll-linje
    g.append("line")
      .attr("x1", 0).attr("x2", panelW)
      .attr("y1", yScale(0)).attr("y2", yScale(0))
      .attr("stroke", "#888").attr("stroke-width", 1.2);

    // Fill-area (positivt = accentfärg, negativt = röd)
    const clipId = `komp-${pi}-${Math.random().toString(36).slice(2, 6)}`;
    const defs = svg.append("defs");

    const areaGen = d3.area()
      .x(d => xScale(d.ar))
      .y0(yScale(0))
      .y1(d => yScale(d[panel.key] || 0))
      .curve(d3.curveMonotoneX);

    // ClipPath positiv (under noll-linjen i SVG-coords → värde > 0)
    defs.append("clipPath").attr("id", `${clipId}-pos`)
      .append("rect")
      .attr("x", -1).attr("y", -1)
      .attr("width", panelW + 2).attr("height", yScale(0) + 1);

    // ClipPath negativ (ovanför noll-linjen → värde < 0)
    defs.append("clipPath").attr("id", `${clipId}-neg`)
      .append("rect")
      .attr("x", -1).attr("y", yScale(0))
      .attr("width", panelW + 2).attr("height", innerH - yScale(0) + 1);

    // Positiv area
    g.append("path").datum(raw)
      .attr("d", areaGen)
      .attr("clip-path", `url(#${clipId}-pos)`)
      .attr("fill", BASE_COLOR)
      .attr("fill-opacity", 0)
      .transition().delay(400 + pi * 200).duration(600).ease(d3.easeCubicOut)
      .attr("fill-opacity", 0.12);

    // Negativ area
    g.append("path").datum(raw)
      .attr("d", areaGen)
      .attr("clip-path", `url(#${clipId}-neg)`)
      .attr("fill", "#A51300")
      .attr("fill-opacity", 0)
      .transition().delay(400 + pi * 200).duration(600).ease(d3.easeCubicOut)
      .attr("fill-opacity", 0.10);

    // Linje
    const lineFn = d3.line()
      .x(d => xScale(d.ar))
      .y(d => yScale(d[panel.key] || 0))
      .curve(d3.curveMonotoneX);

    const path = g.append("path").datum(raw)
      .attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", BASE_COLOR)
      .attr("stroke-width", 2);

    // Rita-animation
    const len = path.node().getTotalLength();
    path
      .attr("stroke-dasharray", `${len} ${len}`)
      .attr("stroke-dashoffset", len)
      .transition().delay(200 + pi * 200).duration(1200).ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0)
      .on("end", function() { d3.select(this).attr("stroke-dasharray", null); });

    // Ändpunkt
    const last = raw[raw.length - 1];
    g.append("circle")
      .attr("cx", xScale(last.ar))
      .attr("cy", yScale(last[panel.key] || 0))
      .attr("r", 3.5)
      .attr("fill", BASE_COLOR)
      .attr("stroke", "#fff").attr("stroke-width", 1.5)
      .attr("opacity", 0)
      .transition().delay(1200 + pi * 200).duration(300).attr("opacity", 1);

    // Panel-titel
    g.append("text")
      .attr("x", panelW / 2).attr("y", -2)
      .attr("text-anchor", "middle")
      .attr("fill", BASE_COLOR)
      .attr("font-size", "11px")
      .attr("font-weight", 600)
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .text(panel.label);

    // X-axel — klammer: svart, centrerade årstal
    const xDom = xScale.domain();
    const xL = xScale(xDom[0]), xR = xScale(xDom[1]);
    const tH = 5;
    const axG = g.append("g").attr("transform", `translate(0,${innerH})`);
    axG.append("line").attr("x1", xL).attr("x2", xR).attr("y1", 0).attr("y2", 0).attr("stroke", "#444").attr("stroke-width", 1);
    axG.append("line").attr("x1", xL).attr("x2", xL).attr("y1", 0).attr("y2", tH).attr("stroke", "#444").attr("stroke-width", 1);
    axG.append("text").attr("x", xL).attr("y", tH + 12).attr("text-anchor", "middle")
      .attr("fill", "#444").attr("font-size", "10px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[0]);
    axG.append("line").attr("x1", xR).attr("x2", xR).attr("y1", 0).attr("y2", tH).attr("stroke", "#444").attr("stroke-width", 1);
    axG.append("text").attr("x", xR).attr("y", tH + 12).attr("text-anchor", "middle")
      .attr("fill", "#444").attr("font-size", "10px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[1]);

    // Y-axel (bara på första panelen)
    if (pi === 0) {
      g.append("g")
        .call(d3.axisLeft(yScale).ticks(5).tickFormat(d => {
          if (d === 0) return "0";
          return (d > 0 ? "+" : "\u2212") + fmt(Math.abs(d));
        }))
        .call(ax => ax.select(".domain").remove())
        .call(ax => ax.selectAll(".tick line").remove())
        .call(ax => ax.selectAll(".tick text")
          .attr("fill", "#444").attr("font-size", "10px")
          .attr("font-family", "'IBM Plex Sans', sans-serif"));
    }

  });

  // --- Gemensam hover-crosshair över alla paneler ---
  const hoverElements = PANELS.map((panel, pi) => {
    const xOff = margin.left + pi * (panelW + gap);
    const hg = svg.append("g").attr("transform", `translate(${xOff},${margin.top})`);

    const line = hg.append("line")
      .attr("y1", 0).attr("y2", innerH)
      .attr("stroke", "#bbb").attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3")
      .style("opacity", 0).style("pointer-events", "none");

    const dot = hg.append("circle")
      .attr("r", 4).attr("fill", BASE_COLOR)
      .attr("stroke", "#fff").attr("stroke-width", 2)
      .style("opacity", 0).style("pointer-events", "none");

    return { line, dot, panel };
  });

  const bisect = d3.bisector(d => d.ar).left;

  function showCrosshair(mx) {
    const x0 = xScale.invert(mx);
    const i = bisect(raw, x0, 1);
    const d0 = raw[i - 1], d1 = raw[i];
    if (!d0) return;
    const d = (!d1 || x0 - d0.ar < d1.ar - x0) ? d0 : d1;
    const cx = xScale(d.ar);

    hoverElements.forEach(({ line, dot, panel }) => {
      const v = d[panel.key] || 0;
      line.attr("x1", cx).attr("x2", cx).style("opacity", 1);
      dot.attr("cx", cx).attr("cy", yScale(v)).style("opacity", 1);
    });

    const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
    let html = `<b>${d.ar}</b>`;
    PANELS.forEach(p => {
      const v = d[p.key] || 0;
      const sign = v >= 0 ? "+" : "\u2212";
      html += sep + `<span style="color:${BASE_COLOR};font-weight:600">${sign}${fmt(Math.abs(v))}</span>` +
        `<span style="opacity:0.5;margin-left:3px">${p.label.split(" ")[0]}</span>`;
    });
    valueDisplay.html(html);
  }

  function hideCrosshair() {
    hoverElements.forEach(({ line, dot }) => {
      line.style("opacity", 0);
      dot.style("opacity", 0);
    });
    valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
  }

  // Hover-rects per panel (alla triggar samma crosshair)
  PANELS.forEach((_, pi) => {
    const xOff = margin.left + pi * (panelW + gap);
    svg.append("rect")
      .attr("x", xOff).attr("y", margin.top)
      .attr("width", panelW).attr("height", innerH)
      .attr("fill", "transparent")
      .on("mousemove", function(event) {
        const [mx] = d3.pointer(event);
        showCrosshair(mx - xOff);
      })
      .on("mouseleave", hideCrosshair);
  });

  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), {
    title: "Befolkningsutvecklingens komponenter",
    subtitle: `Födelsenetto, inrikes och utrikes flyttnetto, ${k}`,
    caption: "Källa: SCB", width: totalW, height
  });

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapKomponenter(kod, ctx, s) {
  const {
    k, isLan, senFodelsenetto, senInrikesNetto, senUtrikesNetto,
    kompAr, totalFolkokning, kompSeries, dominantKomp,
    snittFodelse, snittInrikes, snittUtrikes, kompTotAr
  } = s;

  // Vilken komponent har dominerat sett över hela perioden
  const absSF = Math.abs(snittFodelse), absSI = Math.abs(snittInrikes), absSU = Math.abs(snittUtrikes);
  const domPeriod = absSU >= absSF && absSU >= absSI ? "det utrikes flyttnettot"
    : absSF >= absSI ? "födelsenettot" : "det inrikes flyttnettot";

  let kompNarr;
  if (isLan) {
    kompNarr = `<p>Befolkningsförändringen kan delas upp i tre komponenter: födelsenetto (födda minus döda), inrikes flyttnetto och utrikes flyttnetto. ${kompAr} uppgick den totala folkökningen i ${k} till ${nettoFmt(totalFolkokning)}\u00a0personer, varav födelsenettot stod för ${nettoFmt(senFodelsenetto)}, det inrikes flyttnettot för ${nettoFmt(senInrikesNetto)} och det utrikes flyttnettot för ${nettoFmt(senUtrikesNetto)}. I absoluta tal var ${dominantKomp} den dominerande komponenten det senaste året.</p>`;
    kompNarr += `<p>Sett över hela perioden sedan ${kompSeries.length ? kompSeries[0].ar : 2000} har ${domPeriod} i genomsnitt bidragit mest, med ett årligt snitt på ${nettoFmt(snittFodelse)} för födelsenettot, ${nettoFmt(snittInrikes)} för inrikes flytt och ${nettoFmt(snittUtrikes)} för utrikes flytt. Grafen visar hur komponenterna varierat år för år.</p>`;
  } else {
    kompNarr = `<p>Befolkningsutvecklingen i ${k} kan brytas ner i tre delar. ${kompAr} summerade de tre komponenterna till ${nettoFmt(totalFolkokning)}\u00a0invånare: födelsenettot bidrog med ${nettoFmt(senFodelsenetto)}, det inrikes flyttnettot med ${nettoFmt(senInrikesNetto)} och det utrikes flyttnettot med ${nettoFmt(senUtrikesNetto)}. Det var ${dominantKomp} som hade störst genomslag det senaste året.</p>`;
    kompNarr += `<p>Under perioden sedan ${kompSeries.length ? kompSeries[0].ar : 2000} har de årliga genomsnitten legat på ${nettoFmt(snittFodelse)} för födelsenettot, ${nettoFmt(snittInrikes)} för inrikes flytt och ${nettoFmt(snittUtrikes)} för utrikes flytt. Sett över tid har ${domPeriod} haft störst inverkan på ${k}s befolkningsutveckling. Grafen visar hur mönstret skiftat mellan åren.</p>`;
  }

  return {
    key: "komponenter", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Befolkningens komponenter",
    year: s.kompAr,
    span: 2,
    values: [
      { value: nettoFmt(senFodelsenetto), label: "födelsenetto", color: senFodelsenetto >= 0 ? "#14492b" : "#c0392b" },
      { value: nettoFmt(senInrikesNetto), label: "inrikes flytt", color: senInrikesNetto >= 0 ? "#14492b" : "#c0392b" },
      { value: nettoFmt(senUtrikesNetto), label: "utrikes flytt", color: senUtrikesNetto >= 0 ? "#14492b" : "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="${senFodelsenetto >= 0 ? 'val-pos' : 'val-neg'}">${nettoFmt(senFodelsenetto)}</span></div><span class="big-number-label">födelsenetto</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${senInrikesNetto >= 0 ? 'val-pos' : 'val-neg'}">${nettoFmt(senInrikesNetto)}</span></div><span class="big-number-label">inrikes flytt</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${senUtrikesNetto >= 0 ? 'val-pos' : 'val-neg'}">${nettoFmt(senUtrikesNetto)}</span></div><span class="big-number-label">utrikes flytt</span></div></div>`,
    bigCtx: `de tre komponenterna`,
    narrative: kompNarr,
    transition: "Låt oss titta närmare på den naturliga befolkningstillväxten.",
    render: (el) => renderKomponenter(el, kod, ctx)
  };
}
