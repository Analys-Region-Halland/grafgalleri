// ==========================================================================
// Slide 8: Åldersstruktur — Linjefacet (tre paneler, fast y-skala 0–100)
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

// --- Panelkonfiguration ---

const PANELS = [
  { key: "pct_0_19",    label: "0\u201319 år" },
  { key: "pct_20_64",   label: "20\u201364 år" },
  { key: "pct_65_plus", label: "65+ år" }
];
const BASE_COLOR = "#00664D";

// --- Facet-renderer ---

function renderAldersstruktur(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();

  const k = namnFrånKod(kod, ctx);
  const raw = (ctx.befData || [])
    .filter(d => d.kod === kod && d.bef_0_19 != null)
    .sort((a, b) => a.ar - b.ar)
    .map(d => {
      const tot = (d.bef_0_19 || 0) + (d.bef_20_64 || 0) + (d.bef_65_plus || 0);
      return {
        ...d,
        pct_0_19: tot > 0 ? d.bef_0_19 / tot * 100 : 0,
        pct_20_64: tot > 0 ? d.bef_20_64 / tot * 100 : 0,
        pct_65_plus: tot > 0 ? d.bef_65_plus / tot * 100 : 0
      };
    });
  if (!raw.length) return;

  // Dimensioner (identiska med komponenter.js)
  const totalW = 700;
  const height = 370;
  const margin = { top: 22, right: 12, bottom: 28, left: 42 };
  const gap = 28;
  const panelW = (totalW - margin.left - margin.right - gap * (PANELS.length - 1)) / PANELS.length;
  const innerH = height - margin.top - margin.bottom;

  // Container
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title").text("Åldersstruktur");
  header.append("div").attr("class", "graf-subtitle")
    .text(`Andel av befolkningen per åldersgrupp (procent), ${k}, ${raw[0].ar}\u2013${raw[raw.length - 1].ar}`);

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

  // Fast y-skala 0–100
  const yScale = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

  // Gemensam x-skala
  const xExtent = d3.extent(raw, d => d.ar);
  const xScale = d3.scaleLinear().domain(xExtent).range([0, panelW]);

  // Rendera varje panel
  PANELS.forEach((panel, pi) => {
    const xOff = margin.left + pi * (panelW + gap);
    const g = svg.append("g").attr("transform", `translate(${xOff},${margin.top})`);

    // Panel-ram
    g.append("rect")
      .attr("x", -1).attr("y", -18)
      .attr("width", panelW + 2).attr("height", innerH + 18)
      .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75).attr("rx", 3);

    // Gridlinjer (alla ticks, ingen filtrering)
    const yTicks = yScale.ticks(5);
    g.append("g").attr("class", "grid-lines")
      .selectAll("line").data(yTicks).join("line")
      .attr("x1", 0).attr("x2", panelW)
      .attr("y1", d => yScale(d)).attr("y2", d => yScale(d))
      .attr("stroke", "#ebebeb").attr("stroke-width", 0.75)
      .attr("stroke-dasharray", "4,4");

    // Enkel area under linjen
    const areaGen = d3.area()
      .x(d => xScale(d.ar))
      .y0(yScale(0))
      .y1(d => yScale(d[panel.key]))
      .curve(d3.curveMonotoneX);

    g.append("path").datum(raw)
      .attr("d", areaGen)
      .attr("fill", BASE_COLOR)
      .attr("fill-opacity", 0)
      .transition().delay(400 + pi * 200).duration(600).ease(d3.easeCubicOut)
      .attr("fill-opacity", 0.12);

    // Linje
    const lineFn = d3.line()
      .x(d => xScale(d.ar))
      .y(d => yScale(d[panel.key]))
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
      .attr("cy", yScale(last[panel.key]))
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

    // X-axel — klammer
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
        .call(d3.axisLeft(yScale).ticks(5).tickFormat(d => d + " %"))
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
      const v = d[panel.key];
      line.attr("x1", cx).attr("x2", cx).style("opacity", 1);
      dot.attr("cx", cx).attr("cy", yScale(v)).style("opacity", 1);
    });

    const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
    let html = `<b>${d.ar}</b>`;
    PANELS.forEach(p => {
      const v = d[p.key];
      html += sep + `<span style="color:${BASE_COLOR};font-weight:600">${v.toFixed(1).replace(".", ",")} %</span>` +
        `<span style="opacity:0.5;margin-left:3px">${p.label}</span>`;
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

  // Hover-rects per panel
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
    title: "Åldersstruktur",
    subtitle: `Andel av befolkningen per åldersgrupp, ${k}`,
    caption: "Källa: SCB", width: totalW, height
  });

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapAldersstruktur(kod, ctx, s) {
  const { k, isLan, senAr } = s;

  // Åldersdata för vald region
  const alderSeries = (ctx.befData || [])
    .filter(d => d.kod === kod && d.bef_0_19 != null)
    .sort((a, b) => a.ar - b.ar);
  const senAlder = alderSeries.length ? alderSeries[alderSeries.length - 1] : null;
  const alderAr = senAlder ? senAlder.ar : senAr;
  const totAlder = senAlder
    ? (senAlder.bef_0_19 || 0) + (senAlder.bef_20_64 || 0) + (senAlder.bef_65_plus || 0)
    : 0;
  const pct019 = totAlder > 0 ? Math.round(senAlder.bef_0_19 / totAlder * 1000) / 10 : 0;
  const pct2064 = totAlder > 0 ? Math.round(senAlder.bef_20_64 / totAlder * 1000) / 10 : 0;
  const pct65 = totAlder > 0 ? Math.round(senAlder.bef_65_plus / totAlder * 1000) / 10 : 0;

  // Jämför med rikets åldersfördelning
  const riketAlder = (ctx.befData || [])
    .filter(d => d.kod === "00" && d.bef_0_19 != null)
    .sort((a, b) => a.ar - b.ar);
  const riketSenAlder = riketAlder.length ? riketAlder[riketAlder.length - 1] : null;
  const riketTot = riketSenAlder
    ? (riketSenAlder.bef_0_19 || 0) + (riketSenAlder.bef_20_64 || 0) + (riketSenAlder.bef_65_plus || 0)
    : 0;
  const riketPct65 = riketTot > 0 ? Math.round(riketSenAlder.bef_65_plus / riketTot * 1000) / 10 : 0;
  const riketPct019 = riketTot > 0 ? Math.round(riketSenAlder.bef_0_19 / riketTot * 1000) / 10 : 0;
  const riketPct2064 = riketTot > 0 ? Math.round(riketSenAlder.bef_20_64 / riketTot * 1000) / 10 : 0;

  // Trend per åldersgrupp: jämför första och sista året
  const forstaAlder = alderSeries.length ? alderSeries[0] : null;
  let trend019 = "", trend65 = "";
  if (forstaAlder && senAlder) {
    const forstaTot = (forstaAlder.bef_0_19 || 0) + (forstaAlder.bef_20_64 || 0) + (forstaAlder.bef_65_plus || 0);
    const forstaPct65 = forstaTot > 0 ? Math.round(forstaAlder.bef_65_plus / forstaTot * 1000) / 10 : 0;
    const forstaPct019 = forstaTot > 0 ? Math.round(forstaAlder.bef_0_19 / forstaTot * 1000) / 10 : 0;
    const diff65 = Math.round((pct65 - forstaPct65) * 10) / 10;
    const diff019 = Math.round((pct019 - forstaPct019) * 10) / 10;
    if (diff65 > 1) trend65 = `Andelen 65+ har ökat med ${Math.abs(diff65).toFixed(1).replace(".", ",")} procentenheter sedan ${forstaAlder.ar}`;
    else if (diff65 < -1) trend65 = `Andelen 65+ har minskat med ${Math.abs(diff65).toFixed(1).replace(".", ",")} procentenheter sedan ${forstaAlder.ar}`;
    if (diff019 < -1) trend019 = `medan andelen unga (0\u201319) har minskat med ${Math.abs(diff019).toFixed(1).replace(".", ",")} procentenheter`;
    else if (diff019 > 1) trend019 = `medan andelen unga (0\u201319) har ökat med ${Math.abs(diff019).toFixed(1).replace(".", ",")} procentenheter`;
  }

  const fmtPctSv = n => n.toFixed(1).replace(".", ",");
  let trendSats = "";
  if (trend65 && trend019) trendSats = ` ${trend65}, ${trend019}.`;
  else if (trend65) trendSats = ` ${trend65}.`;
  else trendSats = ` Åldersfördelningen har varit relativt stabil sedan ${forstaAlder ? forstaAlder.ar : ""}.`;

  let alderNarr;
  if (isLan) {
    alderNarr = `<p>I ${k} är ${fmtPctSv(pct019)}\u00a0procent av befolkningen i åldrarna 0\u201319, ${fmtPctSv(pct2064)}\u00a0procent i arbetsför ålder (20\u201364) och ${fmtPctSv(pct65)}\u00a0procent 65 år eller äldre. Motsvarande andelar i riket är ${fmtPctSv(riketPct019)}, ${fmtPctSv(riketPct2064)} och ${fmtPctSv(riketPct65)}\u00a0procent.</p>`;
    const jmfTxt = pct65 > riketPct65 + 1
      ? `en högre andel äldre än riksgenomsnittet`
      : pct65 < riketPct65 - 1
      ? `en lägre andel äldre`
      : `en åldersfördelning nära riksgenomsnittet`;
    alderNarr += `<p>${k} har ${jmfTxt}.${trendSats} Förskjutningen mellan åldersgrupperna påverkar behovet av skolor, arbetsmarknad och äldreomsorg, och har direkta konsekvenser för försörjningskvoten.</p>`;
  } else {
    alderNarr = `<p>I ${k} är ${fmtPctSv(pct019)}\u00a0procent av invånarna 0\u201319 år, ${fmtPctSv(pct2064)}\u00a0procent i arbetsför ålder (20\u201364) och ${fmtPctSv(pct65)}\u00a0procent 65 år eller äldre. Rikets motsvarande andelar är ${fmtPctSv(riketPct019)}, ${fmtPctSv(riketPct2064)} och ${fmtPctSv(riketPct65)}\u00a0procent.</p>`;
    const jmfTxt = pct65 > riketPct65 + 2
      ? `en påtagligt äldre befolkning än riket`
      : pct65 < riketPct65 - 2
      ? `en yngre befolkning än riket`
      : `en åldersfördelning nära riksgenomsnittet`;
    alderNarr += `<p>Jämfört med riket har ${k} ${jmfTxt}.${trendSats} Fördelningen påverkar kommunens skatteunderlag, servicebehov och framtida försörjningskvot.</p>`;
  }

  return {
    key: "aldersstruktur", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Åldersstruktur",
    year: alderAr,
    span: 2,
    values: [
      { value: fmtPctSv(pct019) + "\u00a0%", label: "0\u201319 år" },
      { value: fmtPctSv(pct2064) + "\u00a0%", label: "20\u201364 år" },
      { value: fmtPctSv(pct65) + "\u00a0%", label: "65+ år" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number">${fmtPctSv(pct019)}\u00a0%</div><span class="big-number-label">0\u201319 år</span></div><div class="big-number-sep"></div><div><div class="big-number">${fmtPctSv(pct2064)}\u00a0%</div><span class="big-number-label">20\u201364 år</span></div><div class="big-number-sep"></div><div><div class="big-number">${fmtPctSv(pct65)}\u00a0%</div><span class="big-number-label">65+ år</span></div></div>`,
    bigCtx: `andel av befolkningen`,
    narrative: alderNarr,
    transition: "Hur ser försörjningskvoten ut jämfört med andra?",
    render: (el) => renderAldersstruktur(el, kod, ctx)
  };
}
