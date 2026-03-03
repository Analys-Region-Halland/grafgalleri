// ==========================================================================
// Slide 2: Tillväxt i jämförelse — Indexdiagram (1999 = 100) + sidograf
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt, fmtPct } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

// --- Renderer ---

function renderPopIndex(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.befData) return;

  const k = namnFrånKod(kod, ctx);
  const meMeta = ctx.regMeta?.find(r => r.kod === kod);
  const isLan = meMeta && meMeta.typ === "lan";

  // --- Bestäm peer-koder (bakgrundslinjer) ---
  let peerKods;
  if (isLan) {
    peerKods = ctx.regMeta.filter(r => r.typ === "lan").map(r => r.kod);
  } else {
    const parentLan = meMeta ? meMeta.lan : "Halland";
    peerKods = ctx.regMeta
      .filter(r => r.typ === "kommun" && r.lan === parentLan)
      .map(r => r.kod);
  }

  // Highlight-koder: vald region, föräldralän (om kommun), Riket
  const parentLanKod = isLan
    ? null
    : ctx.regMeta.find(r => r.typ === "lan" && r.region === meMeta?.lan)?.kod;
  const highlightKods = [kod];
  if (parentLanKod) highlightKods.push(parentLanKod);
  highlightKods.push("00");

  const allKods = new Set([...peerKods, ...highlightKods]);

  // --- Beräkna index (1999 = 100) per kod ---
  const raw = ctx.befData.filter(d => allKods.has(d.kod) && d.ar >= 1999);
  const grouped = d3.group(raw, d => d.kod);
  const indexSerier = new Map();
  for (const [kodVal, rows] of grouped) {
    const sorted = [...rows].sort((a, b) => a.ar - b.ar);
    const base = sorted[0].befolkning;
    if (base === 0) continue;
    indexSerier.set(kodVal, sorted.map(d => ({
      år: d.ar,
      värde: Math.round(d.befolkning / base * 1000) / 10
    })));
  }

  // --- Genomsnittskommunen: medel av alla kommuners index per år ---
  const kommunKods = new Set(
    ctx.regMeta.filter(r => r.typ === "kommun").map(r => r.kod)
  );
  const indexPerÅr = new Map();
  const kommunGrp = d3.group(
    ctx.befData.filter(d => kommunKods.has(d.kod) && d.ar >= 1999),
    d => d.kod
  );
  for (const [, rows] of kommunGrp) {
    const sorted = [...rows].sort((a, b) => a.ar - b.ar);
    const base = sorted[0].befolkning;
    if (base === 0) continue;
    for (const d of sorted) {
      if (!indexPerÅr.has(d.ar)) indexPerÅr.set(d.ar, []);
      indexPerÅr.get(d.ar).push(d.befolkning / base * 100);
    }
  }
  const avgKommun = [...indexPerÅr.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([år, vals]) => ({ år, värde: Math.round(d3.mean(vals) * 10) / 10 }));

  // --- Årlig %-förändring för vald region ---
  const meSeries = ctx.befData
    .filter(d => d.kod === kod && d.ar >= 1999)
    .sort((a, b) => a.ar - b.ar);
  const changeData = [];
  for (let i = 1; i < meSeries.length; i++) {
    const prev = meSeries[i - 1].befolkning;
    if (prev === 0) continue;
    changeData.push({
      år: meSeries[i].ar,
      pct: Math.round(((meSeries[i].befolkning - prev) / prev) * 1000) / 10
    });
  }

  // --- Rankings per år (alla peers → årlig %-förändring → rank) ---
  const peerPool = isLan
    ? ctx.regMeta.filter(r => r.typ === "lan")
    : ctx.regMeta.filter(r => r.typ === "kommun");
  const peerChangeByYear = new Map();
  for (const peer of peerPool) {
    const pRows = ctx.befData
      .filter(d => d.kod === peer.kod && d.ar >= 1999)
      .sort((a, b) => a.ar - b.ar);
    for (let i = 1; i < pRows.length; i++) {
      const prev = pRows[i - 1].befolkning;
      if (prev === 0) continue;
      const år = pRows[i].ar;
      const pct = (pRows[i].befolkning - prev) / prev * 100;
      if (!peerChangeByYear.has(år)) peerChangeByYear.set(år, []);
      peerChangeByYear.get(år).push({ kod: peer.kod, pct });
    }
  }
  const rankings = new Map();
  for (const [år, entries] of peerChangeByYear) {
    entries.sort((a, b) => b.pct - a.pct);
    const rm = new Map();
    for (let i = 0; i < entries.length; i++)
      rm.set(entries[i].kod, { rank: i + 1, total: entries.length });
    rankings.set(år, rm);
  }

  // --- Period-ranking: kumulativ tillväxt 1999 → år ---
  const periodGrowthByYear = new Map();
  for (const peer of peerPool) {
    const pRows = ctx.befData
      .filter(d => d.kod === peer.kod && d.ar >= 1999)
      .sort((a, b) => a.ar - b.ar);
    if (pRows.length === 0) continue;
    const base = pRows[0].befolkning;
    if (base === 0) continue;
    for (const d of pRows) {
      if (!periodGrowthByYear.has(d.ar)) periodGrowthByYear.set(d.ar, []);
      periodGrowthByYear.get(d.ar).push({
        kod: peer.kod,
        growth: (d.befolkning - base) / base * 100
      });
    }
  }
  const periodRankings = new Map();
  for (const [år, entries] of periodGrowthByYear) {
    entries.sort((a, b) => b.growth - a.growth);
    const rm = new Map();
    for (let i = 0; i < entries.length; i++)
      rm.set(entries[i].kod, { rank: i + 1, total: entries.length });
    periodRankings.set(år, rm);
  }

  // --- Dimensioner (~16:9 totalt) ---
  const autoWidth = 700;
  const mainH = 310;
  const sideH = 70;
  const gap = 16;
  const margin = { top: 12, right: 95, bottom: 28, left: 52 };
  const innerW = autoWidth - margin.left - margin.right;
  const mainInnerH = mainH - margin.top;
  const totalH = margin.top + mainInnerH + gap + sideH + margin.bottom;

  // --- Container ---
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title")
    .text("Befolkningstillväxt i jämförelse");
  header.append("div").attr("class", "graf-subtitle")
    .text(`Index (1999 = 100), ${isLan ? "alla län" : `kommuner i ${meMeta?.lan || "länet"}`}`);

  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${autoWidth} ${totalH}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // --- Gemensam x-skala ---
  const years = meSeries.map(d => d.ar);
  const xScale = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, innerW]);

  // ===== HUVUDGRAF =====
  const gMain = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Y-skala: samla alla index-värden
  let allIdx = [];
  for (const s of indexSerier.values()) allIdx.push(...s.map(d => d.värde));
  allIdx.push(...avgKommun.map(d => d.värde));
  const yMin = Math.min(d3.min(allIdx) ?? 100, 100) - 5;
  const yMax = (d3.max(allIdx) ?? 100) + 5;
  const yScale = d3.scaleLinear()
    .domain([yMin, yMax])
    .range([mainInnerH, 0]);

  // Grid-linjer
  gMain.append("g").attr("class", "grid-lines")
    .selectAll("line")
    .data(yScale.ticks(6))
    .join("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", d => yScale(d)).attr("y2", d => yScale(d))
    .attr("stroke", "#ebebeb").attr("stroke-width", 0.75)
    .attr("stroke-dasharray", "4,4");

  // Hline vid 100 (basår)
  gMain.append("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", yScale(100)).attr("y2", yScale(100))
    .attr("stroke", "#ccc").attr("stroke-width", 1)
    .attr("stroke-dasharray", "6,4").attr("opacity", 0.5);

  const lineFn = d3.line()
    .x(d => xScale(d.år))
    .y(d => yScale(d.värde))
    .curve(d3.curveMonotoneX);

  // Lager 1: Bakgrundslinjer (peers, exkl. highlight)
  for (const pKod of peerKods) {
    if (highlightKods.includes(pKod)) continue;
    const serie = indexSerier.get(pKod);
    if (!serie) continue;
    gMain.append("path")
      .datum(serie).attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", "#aaa").attr("stroke-width", 1.2).attr("opacity", 0.2);
  }

  // Lager 2: Genomsnittskommunen (streckad)
  if (avgKommun.length > 0) {
    gMain.append("path")
      .datum(avgKommun)
      .attr("class", "hl-line avg-line").attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", "#888").attr("stroke-width", 1.8)
      .attr("opacity", 0.65).attr("stroke-dasharray", "6,4");
  }

  // Lager 3: Riket
  const riketSerie = indexSerier.get("00");
  if (riketSerie) {
    gMain.append("path")
      .datum(riketSerie)
      .attr("class", "hl-line").attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", "#7a8b99").attr("stroke-width", 1.8).attr("opacity", 0.8);
  }

  // Lager 4: Föräldralän
  const lanSerie = parentLanKod ? indexSerier.get(parentLanKod) : null;
  if (lanSerie) {
    gMain.append("path")
      .datum(lanSerie)
      .attr("class", "hl-line").attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", "#004990").attr("stroke-width", 2).attr("opacity", 0.85);
  }

  // Lager 5: Vald region
  const meSerie = indexSerier.get(kod);
  if (meSerie) {
    gMain.append("path")
      .datum(meSerie)
      .attr("class", "hl-line").attr("d", lineFn)
      .attr("fill", "none")
      .attr("stroke", "#00664D").attr("stroke-width", 2.5).attr("opacity", 1);
  }

  // Ändpunkts-prickar + direktetiketter till höger (lager 2–5)
  const lastPt = s => s?.[s.length - 1];
  const endDots = [];
  if (avgKommun.length) endDots.push({ pt: lastPt(avgKommun), color: "#888", r: 3 });
  if (riketSerie) endDots.push({ pt: lastPt(riketSerie), color: "#7a8b99", r: 3.5 });
  if (lanSerie) endDots.push({ pt: lastPt(lanSerie), color: "#004990", r: 3.5 });
  if (meSerie) endDots.push({ pt: lastPt(meSerie), color: "#00664D", r: 4.5 });

  for (const dot of endDots) {
    gMain.append("circle")
      .attr("cx", xScale(dot.pt.år)).attr("cy", yScale(dot.pt.värde))
      .attr("r", dot.r)
      .attr("fill", dot.color)
      .attr("stroke", "#fff").attr("stroke-width", 1.5)
      .attr("opacity", 0)
      .transition().delay(1400).duration(300).attr("opacity", 1);
  }

  const labelDefs = [];
  if (avgKommun.length) {
    const lp = lastPt(avgKommun);
    labelDefs.push({ y: yScale(lp.värde), text: "Genomsnitt", color: "#888", italic: true });
  }
  if (riketSerie) {
    const lp = lastPt(riketSerie);
    labelDefs.push({ y: yScale(lp.värde), text: "Riket", color: "#7a8b99" });
  }
  if (lanSerie) {
    const lp = lastPt(lanSerie);
    labelDefs.push({ y: yScale(lp.värde), text: meMeta?.lan || "Län", color: "#004990" });
  }
  if (meSerie) {
    const lp = lastPt(meSerie);
    labelDefs.push({ y: yScale(lp.värde), text: k, color: "#00664D", bold: true });
  }

  // Enkel kollisionshantering (minst 14px mellanrum)
  labelDefs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labelDefs.length; i++) {
    if (labelDefs[i].y - labelDefs[i - 1].y < 14)
      labelDefs[i].y = labelDefs[i - 1].y + 14;
  }
  const labelsG = gMain.append("g");
  for (const lb of labelDefs) {
    labelsG.append("text")
      .attr("x", innerW + 8).attr("y", lb.y).attr("dy", "0.35em")
      .attr("fill", lb.color)
      .attr("font-size", "11px")
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-weight", lb.bold ? 600 : 400)
      .attr("font-style", lb.italic ? "italic" : "normal")
      .text(lb.text)
      .attr("opacity", 0)
      .transition().delay(1200).duration(300).attr("opacity", 1);
  }

  // Y-axel (huvudgraf)
  gMain.append("g")
    .call(d3.axisLeft(yScale).ticks(6).tickFormat(d => d.toLocaleString("sv-SE")))
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444").attr("font-size", "11px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  // ===== SIDOGRAF (årlig %-förändring) =====
  const sideTop = margin.top + mainInnerH + gap;
  const gSide = svg.append("g")
    .attr("transform", `translate(${margin.left},${sideTop})`);

  // Etikett med kommunnamn
  const sideLabel = gSide.append("text")
    .attr("x", 0).attr("y", -12)
    .attr("font-size", "10px")
    .attr("font-family", "'IBM Plex Sans', sans-serif");
  sideLabel.append("tspan").attr("fill", "#999").text("Årlig förändring (%) ");
  sideLabel.append("tspan").attr("fill", "#00664D").attr("font-weight", 600).text(k);

  // Y-skala (sidograf)
  const sDataMin = d3.min(changeData, d => d.pct) ?? -2;
  const sDataMax = d3.max(changeData, d => d.pct) ?? 2;
  const sRange = (sDataMax - sDataMin) || 1;
  const sYScale = d3.scaleLinear()
    .domain([
      Math.min(0, sDataMin) - sRange * 0.15,
      Math.max(0, sDataMax) + sRange * 0.15
    ])
    .range([sideH, 0]);

  // Noll-linje
  gSide.append("line")
    .attr("x1", 0).attr("x2", innerW)
    .attr("y1", sYScale(0)).attr("y2", sYScale(0))
    .attr("stroke", "#888").attr("stroke-width", 1);

  // Staplar
  const nBars = changeData.length || 1;
  const barW = (innerW / nBars) * 0.7;

  const bars = gSide.selectAll(".change-bar")
    .data(changeData)
    .join("rect")
    .attr("class", "change-bar")
    .attr("x", d => xScale(d.år) - barW / 2)
    .attr("width", barW)
    .attr("fill", d => d.pct >= 0 ? "#00664D" : "#A51300")
    .attr("opacity", 0.6)
    .attr("y", sYScale(0))
    .attr("height", 0);

  // Animera staplar (staggerat från noll-linjen)
  bars.transition()
    .delay((d, i) => 300 + i * (900 / nBars))
    .duration(400)
    .ease(d3.easeCubicOut)
    .attr("y", d => d.pct >= 0 ? sYScale(d.pct) : sYScale(0))
    .attr("height", d => Math.abs(sYScale(d.pct) - sYScale(0)));

  // Y-axel (sidograf)
  gSide.append("g")
    .call(d3.axisLeft(sYScale).ticks(4).tickFormat(d => {
      const sign = d > 0 ? "+" : d < 0 ? "\u2212" : "";
      return sign + Math.abs(d).toFixed(1).replace(".", ",") + " %";
    }))
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444").attr("font-size", "10px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  // Delad x-axel — klammer (under sidografen)
  const xDom = xScale.domain();
  const bx0 = xScale(xDom[0]), bx1 = xScale(xDom[1]);
  const bTickH = 5;
  const bAx = svg.append("g").attr("transform", `translate(${margin.left},${sideTop + sideH})`);
  bAx.append("line").attr("x1", bx0).attr("x2", bx1).attr("y1", 0).attr("y2", 0).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("line").attr("x1", bx0).attr("x2", bx0).attr("y1", 0).attr("y2", bTickH).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("text").attr("x", bx0).attr("y", bTickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[0]);
  bAx.append("line").attr("x1", bx1).attr("x2", bx1).attr("y1", 0).attr("y2", bTickH).attr("stroke", "#444").attr("stroke-width", 1);
  bAx.append("text").attr("x", bx1).attr("y", bTickH + 13).attr("text-anchor", "middle")
    .attr("fill", "#444").attr("font-size", "11px").attr("font-weight", 500).attr("font-family", "'IBM Plex Sans', sans-serif").text(xDom[1]);

  // ===== ANIMATION: highlight-linjer ritar sig =====
  gMain.selectAll(".hl-line").each(function () {
    const path = d3.select(this);
    const isAvg = path.classed("avg-line");
    const len = this.getTotalLength();
    path
      .attr("stroke-dasharray", `${len} ${len}`)
      .attr("stroke-dashoffset", len)
      .transition()
      .duration(1500)
      .ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0)
      .on("end", function () {
        d3.select(this).attr("stroke-dasharray", isAvg ? "6,4" : null);
      });
  });

  // ===== HOVER-SYNKRONISERING =====
  const hoverLine = gMain.append("line")
    .attr("y1", 0).attr("y2", mainInnerH + gap + sideH)
    .attr("stroke", "#bbb").attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3")
    .style("opacity", 0).style("pointer-events", "none");

  const hoverDot = meSerie
    ? gMain.append("circle")
        .attr("r", 5).attr("fill", "#00664D")
        .attr("stroke", "#fff").attr("stroke-width", 2)
        .style("opacity", 0).style("pointer-events", "none")
    : null;

  // Transparent overlay
  const yearArr = meSerie ? meSerie.map(d => d.år) : years;
  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", innerW).attr("height", totalH - margin.top - margin.bottom)
    .attr("fill", "transparent")
    .on("mousemove", function (event) {
      const [mx] = d3.pointer(event);
      const xVal = xScale.invert(mx - margin.left);

      // Snäpp till närmaste år
      const idx = d3.bisector(d => d).left(yearArr, xVal, 1);
      const y0 = yearArr[idx - 1];
      const y1 = yearArr[idx];
      if (y0 === undefined) return;
      const snapYear = (!y1 || xVal - y0 < y1 - xVal) ? y0 : y1;
      const cx = xScale(snapYear);

      hoverLine.attr("x1", cx).attr("x2", cx).style("opacity", 1);

      if (hoverDot) {
        const pt = meSerie.find(s => s.år === snapYear);
        if (pt) {
          hoverDot.attr("cx", cx).attr("cy", yScale(pt.värde)).style("opacity", 1);
        } else {
          hoverDot.style("opacity", 0);
        }
      }

      // Sidograf: highlighta aktuell stapel
      bars.attr("opacity", d => d.år === snapYear ? 0.9 : 0.25);

      // Värde-display
      const meIdx = meSerie?.find(s => s.år === snapYear);
      const cd = changeData.find(d => d.år === snapYear);
      const myRank = rankings.get(snapYear)?.get(kod);
      const myPeriod = periodRankings.get(snapYear)?.get(kod);
      const tot = myPeriod?.total || myRank?.total || "";
      const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
      let display = `<b>${k}</b>`;
      if (meIdx) {
        const idxCol = meIdx.värde >= 100 ? "#00664D" : "#A51300";
        display += sep + `<span style="opacity:0.5">1999\u2013${snapYear}:</span><span style="color:${idxCol};font-weight:600;margin-left:4px">${meIdx.värde.toFixed(1).replace(".", ",")}</span>`;
        if (myPeriod) display += `<span style="opacity:0.5;margin-left:4px">(${myPeriod.rank} av ${tot})</span>`;
      }
      if (cd) {
        const col = cd.pct >= 0 ? "#00664D" : "#A51300";
        const sign = cd.pct >= 0 ? "+" : "\u2212";
        display += sep + `<span style="opacity:0.5">${snapYear}:</span><span style="color:${col};font-weight:600;margin-left:4px">${sign}${Math.abs(cd.pct).toFixed(1).replace(".", ",")}\u00a0%</span>`;
        if (myRank) display += `<span style="opacity:0.5;margin-left:4px">(${myRank.rank} av ${tot})</span>`;
      }
      valueDisplay.html(display);
    })
    .on("mouseleave", () => {
      hoverLine.style("opacity", 0);
      if (hoverDot) hoverDot.style("opacity", 0);
      bars.attr("opacity", 0.6);
      valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
    });

  // Caption
  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), {
    title: "Befolkningstillväxt i jämförelse",
    subtitle: `Index (1999 = 100), ${isLan ? "alla län" : `kommuner i ${meMeta?.lan || "länet"}`}`,
    caption: "Källa: SCB", width: autoWidth, height: totalH
  });

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapPopindex(kod, ctx, s) {
  const { k, isLan, growth, riketGrowth, lanGrowth, parentLan, tillvaxt1ar, avgTillvaxt, rank, totPeers, peerTyp } = s;

  const fmtPctSv = n => Math.abs(n).toFixed(1).replace(".", ",");

  // Ranking baserat på kumulativ tillväxt bland peers
  const peerPool = isLan
    ? ctx.befKontext.filter(d => d.typ === "lan")
    : ctx.befKontext.filter(d => d.typ === "kommun");
  const growthSorted = [...peerPool].filter(d => d.tillvaxt_1999 != null).sort((a, b) => b.tillvaxt_1999 - a.tillvaxt_1999);
  const growthRank = growthSorted.findIndex(d => d.kod === kod) + 1;

  let indexNarr;
  if (isLan) {
    const jmf = growth > riketGrowth + 2 ? "klart snabbare än riket"
      : growth < riketGrowth - 2 ? "långsammare än riket"
      : "i linje med riksgenomsnittet";
    indexNarr = `<p>Sedan 2000 har ${k}s befolkning ${growth >= 0 ? "vuxit" : "minskat"} med ${fmtPctSv(growth)}\u00a0procent, ${jmf} som vuxit med ${fmtPctSv(riketGrowth)}\u00a0procent.`;
    if (growthRank > 0) indexNarr += ` I tillväxttakt hamnar ${k} på plats ${growthRank} av ${growthSorted.length}\u00a0län.`;
    indexNarr += ` Det senaste året uppgick förändringen till ${tillvaxt1ar >= 0 ? "+" : "\u2212"}${fmtPctSv(tillvaxt1ar)}\u00a0procent, att jämföra med ett årligt genomsnitt på ${avgTillvaxt >= 0 ? "+" : "\u2212"}${fmtPctSv(avgTillvaxt)}\u00a0procent sedan 2000.</p>`;
    indexNarr += `<p>Grafen ställer alla län mot varandra, indexerat till 1999\u00a0=\u00a0100. Linjer ovanför baslinjen visar regioner som vuxit sedan basåret. Sidografen visar den årliga procentuella förändringen.</p>`;
  } else {
    const vsLan = growth > lanGrowth + 5
      ? `snabbare än ${parentLan} som helhet (${fmtPctSv(lanGrowth)}\u00a0procent)`
      : growth < lanGrowth - 5
      ? `långsammare än ${parentLan} (${fmtPctSv(lanGrowth)}\u00a0procent)`
      : `i ungefär samma takt som ${parentLan} (${fmtPctSv(lanGrowth)}\u00a0procent)`;
    indexNarr = `<p>Sedan 2000 har ${k} ${growth >= 0 ? "vuxit" : "minskat"} med ${fmtPctSv(growth)}\u00a0procent, ${vsLan}. Riksgenomsnittet under samma period ligger på ${fmtPctSv(riketGrowth)}\u00a0procent.`;
    if (growthRank > 0) indexNarr += ` Bland landets ${growthSorted.length}\u00a0kommuner hamnar ${k} på plats ${growthRank} i tillväxttakt.`;
    indexNarr += `</p>`;
    indexNarr += `<p>Det senaste året uppgick förändringen till ${tillvaxt1ar >= 0 ? "+" : "\u2212"}${fmtPctSv(tillvaxt1ar)}\u00a0procent, mot ett årligt genomsnitt på ${avgTillvaxt >= 0 ? "+" : "\u2212"}${fmtPctSv(avgTillvaxt)}\u00a0procent sedan 2000. Grafen visar ${k} i förhållande till övriga kommuner i ${parentLan}, med den årliga förändringen i sidografen nedanför.</p>`;
  }

  return {
    key: "popindex", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Förändring antal invånare (procent)",
    year: s.senAr,
    values: [
      { value: fmtPct(tillvaxt1ar), label: "senaste året", color: tillvaxt1ar >= 0 ? "#14492b" : "#c0392b" },
      { value: fmtPct(avgTillvaxt), label: "per år sedan 2000", color: avgTillvaxt >= 0 ? "#14492b" : "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="${tillvaxt1ar >= 0 ? 'val-pos' : 'val-neg'}">${fmtPct(tillvaxt1ar)}</span></div><span class="big-number-label">senaste \u00e5ret</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${avgTillvaxt >= 0 ? 'val-pos' : 'val-neg'}">${fmtPct(avgTillvaxt)}</span></div><span class="big-number-label">per \u00e5r sedan 2000</span></div></div>`,
    bigCtx: ``,
    narrative: indexNarr,
    renderContext: null,
    transition: "Men vad driver befolkningsutvecklingen?",
    render: (el) => renderPopIndex(el, kod, ctx)
  };
}
