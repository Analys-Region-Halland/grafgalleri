// ==========================================================================
// DEMOGRAFI — Delade hjälpfunktioner
// ==========================================================================
// Exporteras till kapitelfilerna. Ingen fil importerar allt — varje kapitel
// plockar bara det den behöver.
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../../exportSvg.js";

// --- Formatering ---

export function ordinalSv(n) {
  if (n === 1) return "1:a";
  if (n === 2) return "2:a";
  return n + ":e";
}

export function fmtChange(n) {
  return (n >= 0 ? "+" : "\u2212") + Math.abs(n) + "\u00a0%";
}

export const fmt = n => n.toLocaleString("sv-SE");

export const nettoFmt = n => (n >= 0 ? "+" : "\u2212") + fmt(Math.abs(n));

export const fmtPct = n => {
  const sign = n >= 0 ? "+" : "\u2212";
  return sign + Math.abs(n).toFixed(1).replace(".", ",") + "\u00a0%";
};

// --- Regionuppslag ---

export function namnFrånKod(kod, ctx) {
  return ctx.regMeta?.find(r => r.kod === kod)?.region || kod;
}

export function länKod(kod) {
  return kod.length === 4 ? kod.substring(0, 2) : null;
}

// --- SKR kommungrupper ---

export const SKR_GRUPP = {
  "Kungsbacka": { kod: "A2", grupp: "Pendlingskommun nära storstad" },
  "Varberg":    { kod: "C6", grupp: "Mindre stad/tätort" },
  "Halmstad":   { kod: "B3", grupp: "Större stad" },
  "Falkenberg": { kod: "C6", grupp: "Mindre stad/tätort" },
  "Laholm":     { kod: "B4", grupp: "Pendlingskommun nära större stad" },
  "Hylte":      { kod: "B5", grupp: "Lågpendlingskommun nära större stad" }
};

export function skrKontext(kod) {
  const desc = {
    "A1": "en av Sveriges tre storstäder",
    "A2": "en pendlingskommun i en storstadsregions omland, där en stor del av invånarna arbetar i storstaden",
    "B3": "en av landets större städer, med minst 40\u00a0000 invånare i centralorten och en bred egen arbetsmarknad",
    "B4": "en pendlingskommun nära en större stad, där många av invånarna arbetar i den närliggande staden",
    "B5": "en kommun med förhållandevis fristående arbetsmarknad, belägen i en större stads omland men med lägre pendlingsgrad",
    "C6": "en mindre stad med centralortsfunktion och en lokal arbetsmarknad",
    "C7": "en pendlingskommun nära en mindre tätort",
    "C8": "en landsbygdskommun med gles bebyggelse och en begränsad lokal arbetsmarknad",
    "C9": "en landsbygdskommun där besöksnäringen spelar en framträdande roll"
  };
  return desc[kod] || "";
}

// ==========================================================================
// renderMultiLine — Delad flerlinjesrenderer
// ==========================================================================
// Används av: komponenter, fodelsenetto, utrikes-flytt, inrikes-flytt,
//             aldersstruktur
// ==========================================================================

export function renderMultiLine(el_, { title, subtitle, caption, series, raw, xKey, fillBetween, forceYZero }) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!raw.length) return;

  const autoWidth = 700;
  const height = 390;
  const margin = { top: 12, right: 100, bottom: 28, left: 52 };
  const innerW = autoWidth - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title").text(title);
  header.append("div").attr("class", "graf-subtitle").text(subtitle);

  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${autoWidth} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Skalor
  const xScale = d3.scaleLinear()
    .domain(d3.extent(raw, d => d[xKey]))
    .range([0, innerW]);

  // Filtrera bort dolda serier (netto ritas inte, men finns i hover)
  const visibleSeries = series.filter(s => !s.hidden);

  // Y-skala baseras enbart på synliga serier
  let allVals = [];
  visibleSeries.forEach(s => { allVals.push(...raw.map(d => d[s.key] || 0)); });
  const dataMin = d3.min(allVals);
  const dataMax = d3.max(allVals);
  const range = (dataMax - dataMin) || 1;
  const needsZero = visibleSeries.some(s => s.hline0);

  const yLo = forceYZero ? 0 : needsZero ? Math.min(0, dataMin) - range * 0.08 : dataMin - range * 0.08;
  const yHi = forceYZero ? dataMax + range * 0.08 : needsZero ? Math.max(0, dataMax) + range * 0.08 : dataMax + range * 0.08;
  const yScale = d3.scaleLinear().domain([yLo, yHi]).range([innerH, 0]);

  // Grid
  const yTicks = yScale.ticks(6);
  g.append("g").attr("class", "grid-lines")
    .selectAll("line")
    .data(yTicks.filter(t => t !== 0))
    .join("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", d => yScale(d)).attr("y2", d => yScale(d))
    .attr("stroke", "#ebebeb").attr("stroke-width", 0.75)
    .attr("stroke-dasharray", "4,4");

  // Noll-linje om det finns negativa värden
  if (needsZero) {
    g.append("line")
      .attr("x1", 0).attr("x2", innerW)
      .attr("y1", yScale(0)).attr("y2", yScale(0))
      .attr("stroke", "#888").attr("stroke-width", 1.2);
  }

  // --- Surplus/deficit-yta mellan två linjer ---
  if (fillBetween) {
    const { upper, lower, posColor, negColor } = fillBetween;
    const clipId = "fb-" + Math.random().toString(36).slice(2, 8);
    const defs = svg.append("defs");

    // Area från upper ned till lower
    const areaGen = d3.area()
      .x(d => xScale(d[xKey]))
      .y0(d => yScale(d[lower] || 0))
      .y1(d => yScale(d[upper] || 0))
      .curve(d3.curveMonotoneX);

    // ClipPath pos: allt under upper-linjen (upper > lower → surplus)
    defs.append("clipPath").attr("id", `${clipId}-pos`)
      .append("path")
      .datum(raw)
      .attr("d", d3.area()
        .x(d => xScale(d[xKey]))
        .y0(d => yScale(d[upper] || 0))
        .y1(innerH + 10)
        .curve(d3.curveMonotoneX));

    // ClipPath neg: allt ovanför upper-linjen (lower > upper → deficit)
    defs.append("clipPath").attr("id", `${clipId}-neg`)
      .append("path")
      .datum(raw)
      .attr("d", d3.area()
        .x(d => xScale(d[xKey]))
        .y0(-10)
        .y1(d => yScale(d[upper] || 0))
        .curve(d3.curveMonotoneX));

    // Area lower→upper, klippt för surplus (grön)
    g.append("path")
      .datum(raw)
      .attr("class", "fill-surplus")
      .attr("d", areaGen)
      .attr("clip-path", `url(#${clipId}-pos)`)
      .attr("fill", posColor || "#00664D")
      .attr("fill-opacity", 0)
      .transition().delay(600).duration(800).ease(d3.easeCubicOut)
      .attr("fill-opacity", 0.10);

    // Area lower→upper, klippt för deficit (röd)
    g.append("path")
      .datum(raw)
      .attr("class", "fill-deficit")
      .attr("d", areaGen)
      .attr("clip-path", `url(#${clipId}-neg)`)
      .attr("fill", negColor || "#A51300")
      .attr("fill-opacity", 0)
      .transition().delay(600).duration(800).ease(d3.easeCubicOut)
      .attr("fill-opacity", 0.10);
  }

  // Linjer (bara synliga serier)
  const lineFn = d3.line().curve(d3.curveMonotoneX);

  visibleSeries.forEach(s => {
    const lineData = raw.map(d => [xScale(d[xKey]), yScale(d[s.key] || 0)]);

    const path = g.append("path")
      .datum(lineData)
      .attr("class", "ml-line")
      .attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", s.color)
      .attr("stroke-width", s.bold ? 2.5 : 1.8)
      .attr("stroke-dasharray", s.dashed ? "6,4" : null)
      .attr("opacity", s.bold ? 1 : 0.8);

    // Rita-animation
    const len = path.node().getTotalLength();
    path
      .attr("stroke-dasharray", `${len} ${len}`)
      .attr("stroke-dashoffset", len)
      .transition()
      .duration(1500)
      .ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0)
      .on("end", function() {
        d3.select(this).attr("stroke-dasharray", s.dashed ? "6,4" : null);
      });

    // Ändpunkt
    const last = raw[raw.length - 1];
    g.append("circle")
      .attr("cx", xScale(last[xKey]))
      .attr("cy", yScale(last[s.key] || 0))
      .attr("r", s.bold ? 4 : 3)
      .attr("fill", s.color)
      .attr("stroke", "#fff").attr("stroke-width", 1.5)
      .attr("opacity", 0)
      .transition().delay(1400).duration(300).attr("opacity", 1);
  });

  // Direktetiketter till höger (bara synliga serier)
  const labelDefs = visibleSeries.map(s => {
    const last = raw[raw.length - 1];
    return { y: yScale(last[s.key] || 0), text: s.label, color: s.color, bold: s.bold };
  });
  // Kollisionshantering
  labelDefs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labelDefs.length; i++) {
    if (labelDefs[i].y - labelDefs[i - 1].y < 14)
      labelDefs[i].y = labelDefs[i - 1].y + 14;
  }
  const labelsG = g.append("g");
  for (const lb of labelDefs) {
    labelsG.append("text")
      .attr("x", innerW + 8).attr("y", lb.y).attr("dy", "0.35em")
      .attr("fill", lb.color)
      .attr("font-size", "11px")
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-weight", lb.bold ? 600 : 400)
      .text(lb.text)
      .attr("opacity", 0)
      .transition().delay(1200).duration(300).attr("opacity", 1);
  }

  // X-axel — klammer: svart linje med ticks vid start/slut, år centrerat
  const xDom = xScale.domain();
  const x0 = xScale(xDom[0]), x1 = xScale(xDom[1]);
  const tickH = 6;
  const axG = g.append("g").attr("transform", `translate(0,${innerH})`);
  axG.append("line")
    .attr("x1", x0).attr("x2", x1).attr("y1", 0).attr("y2", 0)
    .attr("stroke", "#444").attr("stroke-width", 1);
  axG.append("line").attr("x1", x0).attr("x2", x0).attr("y1", 0).attr("y2", tickH).attr("stroke", "#444").attr("stroke-width", 1);
  axG.append("text").attr("x", x0).attr("y", tickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif")
    .text(xDom[0]);
  axG.append("line").attr("x1", x1).attr("x2", x1).attr("y1", 0).attr("y2", tickH).attr("stroke", "#444").attr("stroke-width", 1);
  axG.append("text").attr("x", x1).attr("y", tickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif")
    .text(xDom[1]);

  g.append("g")
    .call(d3.axisLeft(yScale).ticks(6).tickFormat(d => {
      if (needsZero && d === 0) return "0";
      if (needsZero) return (d > 0 ? "+" : "\u2212") + fmt(Math.abs(d));
      return fmt(d);
    }))
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444").attr("font-size", "11px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  // Hover
  const hoverLine = g.append("line")
    .attr("y1", 0).attr("y2", innerH)
    .attr("stroke", "#bbb").attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3")
    .style("opacity", 0).style("pointer-events", "none");

  // Hoverpunkter bara för synliga serier
  const hoverDots = visibleSeries.map(s =>
    g.append("circle")
      .attr("r", 4).attr("fill", s.color)
      .attr("stroke", "#fff").attr("stroke-width", 2)
      .style("opacity", 0).style("pointer-events", "none")
  );

  const hiddenSeries = series.filter(s => s.hidden);

  const bisect = d3.bisector(d => d[xKey]).left;

  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", innerW).attr("height", innerH)
    .attr("fill", "transparent")
    .on("mousemove", function(event) {
      const [mx] = d3.pointer(event);
      const x0 = xScale.invert(mx - margin.left);
      const i = bisect(raw, x0, 1);
      const d0 = raw[i - 1];
      const d1 = raw[i];
      if (!d0) return;
      const d = (!d1 || x0 - d0[xKey] < d1[xKey] - x0) ? d0 : d1;
      const cx = xScale(d[xKey]);

      hoverLine.attr("x1", cx).attr("x2", cx).style("opacity", 1);

      visibleSeries.forEach((s, si) => {
        const v = d[s.key] || 0;
        hoverDots[si].attr("cx", cx).attr("cy", yScale(v)).style("opacity", 1);
      });

      const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
      const compFmt = (v, c) => `<span style="color:${c};font-weight:600">${needsZero ? ((v >= 0 ? "+" : "\u2212") + fmt(Math.abs(v))) : fmt(v)}</span>`;
      let html = `<b>${d[xKey]}</b>`;
      // Synliga serier (de faktiska linjerna)
      visibleSeries.forEach(s => {
        const lbl = s.shortLabel || s.label;
        const capLbl = lbl.charAt(0).toUpperCase() + lbl.slice(1);
        html += sep + compFmt(d[s.key] || 0, s.color) + `<span style="opacity:0.5;margin-left:4px">${capLbl}</span>`;
      });
      // Dolda serier (netto) — visa som resultat med +/- färg
      hiddenSeries.forEach(s => {
        const v = d[s.key] || 0;
        const nettoColor = v >= 0 ? "#00664D" : "#A51300";
        const lbl = s.shortLabel || s.label;
        const capLbl = lbl.charAt(0).toUpperCase() + lbl.slice(1);
        html += sep + `<span style="opacity:0.4">=</span> ` + compFmt(v, nettoColor) + `<span style="opacity:0.5;margin-left:4px">${capLbl}</span>`;
      });
      valueDisplay.html(html);
    })
    .on("mouseleave", () => {
      hoverLine.style("opacity", 0);
      hoverDots.forEach(dot => dot.style("opacity", 0));
      valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
    });

  container.append("div").attr("class", "graf-caption").text(caption || "Källa: SCB");

  addExportButton(container, svg.node(), {
    title, subtitle, caption: caption || "Källa: SCB",
    width: autoWidth, height
  });

  el.node().appendChild(container.node());
}
