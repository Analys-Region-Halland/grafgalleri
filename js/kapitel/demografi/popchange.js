// ==========================================================================
// Slide 1: Befolkningsförändring per år — Area/linje med pos/neg-färger
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

// --- Renderer ---

function renderPopChange(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.befData) return;

  const k = namnFrånKod(kod, ctx);
  const raw = ctx.befData.filter(d => d.kod === kod && d.ar >= 1999).sort((a, b) => a.ar - b.ar);

  // Beräkna årlig förändring (första datapunkt 1999 → första förändring = 2000)
  const changeData = [];
  for (let i = 1; i < raw.length; i++) {
    changeData.push({
      år: raw[i].ar,
      förändring: raw[i].befolkning - raw[i - 1].befolkning
    });
  }
  if (changeData.length === 0) return;

  // Dimensioner (~16:9)
  const autoWidth = 700;
  const height = 390;
  const margin = { top: 12, right: 24, bottom: 28, left: 56 };
  const innerW = autoWidth - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  // Container
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title").text("Befolkningsförändring per år");
  header.append("div").attr("class", "graf-subtitle").text(`Årlig förändring i antal invånare, ${k}, ${changeData[0].år}\u2013${changeData[changeData.length - 1].år}`);

  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${autoWidth} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Skalor
  const xScale = d3.scaleLinear()
    .domain(d3.extent(changeData, d => d.år))
    .range([0, innerW]);

  // Dynamisk y-skala — noll-linjen hamnar där datan kräver
  const dataMin = d3.min(changeData, d => d.förändring);
  const dataMax = d3.max(changeData, d => d.förändring);
  const range = dataMax - dataMin || 1;
  const yLo = Math.min(0, dataMin) - range * 0.1;
  const yHi = Math.max(0, dataMax) + range * 0.1;
  const yScale = d3.scaleLinear()
    .domain([yLo, yHi])
    .range([innerH, 0]);

  // Grid-linjer (horisontella)
  const yTicks = yScale.ticks(6);
  g.append("g").attr("class", "grid-lines")
    .selectAll("line")
    .data(yTicks.filter(t => t !== 0))
    .join("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", d => yScale(d)).attr("y2", d => yScale(d))
    .attr("stroke", "#ebebeb").attr("stroke-width", 0.75)
    .attr("stroke-dasharray", "4,4");

  // Noll-linje
  g.append("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", yScale(0)).attr("y2", yScale(0))
    .attr("stroke", "#888").attr("stroke-width", 1.2);

  // ClipPaths vid noll-linjen — area och linje delar exakt samma kurvform
  const clipId = "pc-" + Math.random().toString(36).slice(2, 8);
  const defs = svg.append("defs");

  defs.append("clipPath").attr("id", `${clipId}-pos`)
    .append("rect")
    .attr("x", -1).attr("y", 0)
    .attr("width", innerW + 2).attr("height", yScale(0));

  defs.append("clipPath").attr("id", `${clipId}-neg`)
    .append("rect")
    .attr("x", -1).attr("y", yScale(0))
    .attr("width", innerW + 2).attr("height", innerH - yScale(0));

  // Gemensam area-generator (full kurva, klipps av clipPath)
  const areaFull = d3.area()
    .x(d => xScale(d.år))
    .y0(yScale(0))
    .y1(d => yScale(d.förändring))
    .curve(d3.curveMonotoneX);

  // Positiv area (grön) — klippt ovanför noll
  g.append("path")
    .datum(changeData)
    .attr("class", "area-pos")
    .attr("d", areaFull)
    .attr("clip-path", `url(#${clipId}-pos)`)
    .attr("fill", "#00664D")
    .attr("fill-opacity", 0.2);

  // Negativ area (röd) — klippt under noll
  g.append("path")
    .datum(changeData)
    .attr("class", "area-neg")
    .attr("d", areaFull)
    .attr("clip-path", `url(#${clipId}-neg)`)
    .attr("fill", "#A51300")
    .attr("fill-opacity", 0.2);

  // Gemensam linje-generator
  const line = d3.line()
    .x(d => xScale(d.år))
    .y(d => yScale(d.förändring))
    .curve(d3.curveMonotoneX);

  // Grön linje (positiv del)
  g.append("path")
    .datum(changeData)
    .attr("class", "change-line change-line-pos")
    .attr("d", line)
    .attr("clip-path", `url(#${clipId}-pos)`)
    .attr("fill", "none")
    .attr("stroke", "#00664D")
    .attr("stroke-width", 2.5);

  // Röd linje (negativ del)
  g.append("path")
    .datum(changeData)
    .attr("class", "change-line change-line-neg")
    .attr("d", line)
    .attr("clip-path", `url(#${clipId}-neg)`)
    .attr("fill", "none")
    .attr("stroke", "#A51300")
    .attr("stroke-width", 2.5);

  // X-axel — klammer
  const xDom = xScale.domain();
  const bx0 = xScale(xDom[0]), bx1 = xScale(xDom[1]);
  const bTickH = 5;
  const bAx = g.append("g").attr("transform", `translate(0,${innerH})`);
  bAx.append("line").attr("x1", bx0).attr("x2", bx1).attr("y1", 0).attr("y2", 0).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("line").attr("x1", bx0).attr("x2", bx0).attr("y1", 0).attr("y2", bTickH).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("text").attr("x", bx0).attr("y", bTickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[0]);
  bAx.append("line").attr("x1", bx1).attr("x2", bx1).attr("y1", 0).attr("y2", bTickH).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("text").attr("x", bx1).attr("y", bTickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[1]);

  // Y-axel
  g.append("g")
    .call(d3.axisLeft(yScale)
      .ticks(6)
      .tickFormat(d => {
        if (d === 0) return "0";
        return (d > 0 ? "+" : "\u2212") + fmt(Math.abs(d));
      }))
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444")
      .attr("font-size", "11px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  // Animering: båda linjerna ritar sig + areor fadas in
  g.selectAll(".change-line").each(function() {
    const path = d3.select(this);
    const len = this.getTotalLength();
    path
      .attr("stroke-dasharray", `${len} ${len}`)
      .attr("stroke-dashoffset", len)
      .transition()
      .duration(1500)
      .ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0);
  });

  g.selectAll(".area-pos, .area-neg")
    .attr("fill-opacity", 0)
    .transition()
    .delay(400)
    .duration(1000)
    .ease(d3.easeCubicOut)
    .attr("fill-opacity", 0.2);

  // Caption
  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), {
    title: "Befolkningsförändring per år",
    subtitle: `Årlig förändring i antal invånare, ${k}`,
    caption: "Källa: SCB", width: autoWidth, height
  });

  // Hover-interaktion
  const hoverLine = g.append("line")
    .attr("y1", 0).attr("y2", innerH)
    .attr("stroke", "#bbb").attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3")
    .style("opacity", 0).style("pointer-events", "none");

  const hoverDot = g.append("circle")
    .attr("r", 5).attr("fill", "#00664D")
    .attr("stroke", "#fff").attr("stroke-width", 2)
    .style("opacity", 0).style("pointer-events", "none");

  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  // Bisect för hover
  const bisect = d3.bisector(d => d.år).left;

  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", innerW).attr("height", innerH)
    .attr("fill", "transparent")
    .on("mousemove", function(event) {
      const [mx] = d3.pointer(event);
      const x0 = xScale.invert(mx - margin.left);
      const i = bisect(changeData, x0, 1);
      const d0 = changeData[i - 1];
      const d1 = changeData[i];
      if (!d0) return;
      const d = (!d1 || x0 - d0.år < d1.år - x0) ? d0 : d1;

      const cx = xScale(d.år);
      const cy = yScale(d.förändring);
      const col = d.förändring >= 0 ? "#00664D" : "#A51300";

      hoverLine.attr("x1", cx).attr("x2", cx).style("opacity", 1);
      hoverDot.attr("cx", cx).attr("cy", cy).attr("fill", col).style("opacity", 1);

      const sign = d.förändring >= 0 ? "+" : "\u2212";
      const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
      valueDisplay.html(`<b>${d.år}</b>${sep}<span style="color:${col};font-weight:600">${sign}${fmt(Math.abs(d.förändring))}</span>${sep}<span style="opacity:0.5">invånare</span>`);
    })
    .on("mouseleave", () => {
      hoverLine.style("opacity", 0);
      hoverDot.style("opacity", 0);
      valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
    });

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapPopchange(kod, ctx, s) {
  const {
    k, isLan, absLast, absChange, avgPerYear, rawSeries,
    posYears, negYears, maxChange, minChange, maxChangeYear, minChangeYear, totYears,
    riket, senAr
  } = s;

  // Rikets förändring för jämförelse
  const riketAbsLast = riket ? riket.bef - riket.bef_foreg : 0;

  // Trend: jämför genomsnittlig förändring första vs andra halvan
  let trendDesc = "";
  if (rawSeries.length > 6) {
    const mid = Math.floor(rawSeries.length / 2);
    let sumFirst = 0, sumSecond = 0, nFirst = 0, nSecond = 0;
    for (let i = 1; i < rawSeries.length; i++) {
      const diff = rawSeries[i].befolkning - rawSeries[i - 1].befolkning;
      if (i <= mid) { sumFirst += diff; nFirst++; }
      else { sumSecond += diff; nSecond++; }
    }
    const avgF = nFirst ? sumFirst / nFirst : 0;
    const avgS = nSecond ? sumSecond / nSecond : 0;
    if (avgS > avgF + 50) trendDesc = " Tillväxttakten har accelererat under periodens andra hälft.";
    else if (avgS < avgF - 50) trendDesc = " Tillväxttakten har avtagit under periodens senare del.";
  }

  let changeNarr;
  if (isLan) {
    changeNarr = `<p>Sedan 2000 har ${k}s befolkning ${absChange >= 0 ? "ökat" : "minskat"} med totalt ${fmt(Math.abs(absChange))}\u00a0invånare, i genomsnitt ${fmt(Math.abs(avgPerYear))}\u00a0per år. Av periodens ${totYears}\u00a0år har ${posYears} visat tillväxt`;
    if (negYears > 0) changeNarr += ` och ${negYears} visat minskning`;
    changeNarr += `. Det starkaste tillväxtåret var ${maxChangeYear} med +${fmt(maxChange)}\u00a0invånare`;
    if (minChange < 0) changeNarr += `, medan den svagaste utvecklingen noterades ${minChangeYear} (\u2212${fmt(Math.abs(minChange))})`;
    changeNarr += `.${trendDesc}</p>`;
    changeNarr += `<p>Det senaste året ${absLast > 0 ? `tillkom ${fmt(absLast)}\u00a0invånare` : absLast === 0 ? "var befolkningen oförändrad" : `minskade befolkningen med ${fmt(Math.abs(absLast))}\u00a0invånare`}. I riket som helhet ${riketAbsLast > 0 ? `ökade befolkningen med ${fmt(riketAbsLast)}` : `minskade med ${fmt(Math.abs(riketAbsLast))}`} under samma period.</p>`;
  } else {
    changeNarr = `<p>Sedan 2000 har ${k}s befolkning ${absChange >= 0 ? "ökat" : "minskat"} med totalt ${fmt(Math.abs(absChange))}\u00a0invånare, i genomsnitt ${avgPerYear >= 0 ? "+" : "\u2212"}${fmt(Math.abs(avgPerYear))}\u00a0per år. Av periodens ${totYears}\u00a0år har ${posYears} visat positiv tillväxt`;
    if (negYears > 0) changeNarr += ` och ${negYears} visat minskning`;
    changeNarr += `.`;
    if (maxChange > 0) changeNarr += ` Den starkaste ökningen skedde ${maxChangeYear} (+${fmt(maxChange)})`;
    if (minChange < 0) changeNarr += ` och den djupaste nedgången ${minChangeYear} (\u2212${fmt(Math.abs(minChange))})`;
    changeNarr += `.${trendDesc}</p>`;
    changeNarr += `<p>Det senaste året ${absLast > 0 ? `ökade befolkningen med ${fmt(absLast)}\u00a0invånare` : absLast === 0 ? "var befolkningen oförändrad" : `minskade befolkningen med ${fmt(Math.abs(absLast))}\u00a0invånare`}. Som jämförelse ${riketAbsLast > 0 ? `ökade rikets befolkning med ${fmt(riketAbsLast)}` : `minskade rikets befolkning med ${fmt(Math.abs(riketAbsLast))}`} under samma år.</p>`;
  }

  return {
    key: "popchange", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Förändring antal invånare",
    year: s.senAr,
    values: [
      { value: (absLast >= 0 ? "+" : "\u2212") + fmt(Math.abs(absLast)), label: "senaste året", color: absLast >= 0 ? "#14492b" : "#c0392b" },
      { value: (absChange >= 0 ? "+" : "\u2212") + fmt(Math.abs(absChange)), label: "sedan 2000", color: absChange >= 0 ? "#14492b" : "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="${absLast >= 0 ? 'val-pos' : 'val-neg'}">${(absLast >= 0 ? "+" : "\u2212") + fmt(Math.abs(absLast))}</span></div><span class="big-number-label">invånare ${rawSeries.length ? rawSeries[rawSeries.length - 1].ar : 2025}</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${absChange >= 0 ? 'val-pos' : 'val-neg'}">${(absChange >= 0 ? "+" : "\u2212") + fmt(Math.abs(absChange))}</span></div><span class="big-number-label">sedan 2000</span></div></div>`,
    bigCtx: ``,
    narrative: changeNarr,
    transition: "Hur står sig den utvecklingen jämfört med andra?",
    render: (el) => renderPopChange(el, kod, ctx)
  };
}
