// ==========================================================================
// Slide 9: Demografisk försörjningskvot
//   Övre del:  Beeswarm (total kvot)
//   Undre del: Scatter (yngre × äldre — summerar till total)
//   Gemensamt årsreglage
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

const BASE_COLOR = "#00664D";

// --- Renderer ---

function renderForsorjningskvot(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.befData || !ctx.regMeta) return;

  const k = namnFrånKod(kod, ctx);
  const meMeta = ctx.regMeta?.find(r => r.kod === kod);
  const isLan = meMeta && meMeta.typ === "lan";

  const peers = isLan
    ? ctx.regMeta.filter(r => r.typ === "lan")
    : ctx.regMeta.filter(r => r.typ === "kommun");
  const peerKods = new Set(peers.map(r => r.kod));

  const rawAll = ctx.befData.filter(d =>
    peerKods.has(d.kod) && d.bef_0_19 != null && d.bef_20_64 > 0
  );
  const byKod = d3.group(rawAll, d => d.kod);

  const yearSet = new Set();
  rawAll.forEach(d => yearSet.add(d.ar));
  const years = [...yearSet].sort((a, b) => a - b);
  if (!years.length) return;

  // --- Beräkna alla tre kvoter per region × år ---
  const yearData = years.map(year => {
    const pts = [];
    for (const [kodVal, rows] of byKod) {
      const row = rows.find(d => d.ar === year);
      if (!row) continue;
      const yngre = Math.round(row.bef_0_19 / row.bef_20_64 * 1000) / 10;
      const aldre = Math.round(row.bef_65_plus / row.bef_20_64 * 1000) / 10;
      const total = Math.round((yngre + aldre) * 10) / 10;
      pts.push({ region: namnFrånKod(kodVal, ctx), kod: kodVal, total, yngre, aldre });
    }
    const sorted = [...pts].sort((a, b) => b.total - a.total);
    sorted.forEach((d, i) => { d.rank = i + 1; });
    return pts;
  });

  // --- Medianer per år ---
  const medTotal = yearData.map(pts => d3.median(pts, d => d.total) || 0);

  // --- Domäner ---
  const allPts = yearData.flat();

  // Beeswarm: full domän
  const totalMin = d3.min(allPts, d => d.total) || 0;
  const totalMax = d3.max(allPts, d => d.total) || 100;
  const totalPad = (totalMax - totalMin) * 0.06;
  const beeDomain = [totalMin - totalPad, totalMax + totalPad];

  // Scatter: full domän — alla punkter ska rymmas
  const xMin = d3.min(allPts, d => d.yngre) || 0;
  const xMax = d3.max(allPts, d => d.yngre) || 50;
  const yMin = d3.min(allPts, d => d.aldre) || 0;
  const yMax = d3.max(allPts, d => d.aldre) || 60;
  const xPad = (xMax - xMin) * 0.06;
  const yPad = (yMax - yMin) * 0.06;
  const scatXDom = [xMin - xPad, xMax + xPad];
  const scatYDom = [yMin - yPad, yMax + yPad];

  // --- Layout ---
  const totalW = 700;
  const ml = 80, mr = 16;
  const innerW = totalW - ml - mr;             // 604

  const beeTop = 10, beeH = 80;
  const gap = 32;
  const scatTopY = beeTop + beeH + gap;

  // Scatter — kompakt, centrerad
  const scatW = 320, scatH = 280;
  const scatXOff = ml + Math.round((innerW - scatW) / 2);
  const scatBottom = 24;
  const svgH = scatTopY + scatH + scatBottom;

  const r = isLan ? 5 : 2.8;

  // --- Skalor ---
  const beeXScale = d3.scaleLinear().domain(beeDomain).range([0, innerW]).clamp(true);
  const scatXScale = d3.scaleLinear().domain(scatXDom).range([0, scatW]);
  const scatYScale = d3.scaleLinear().domain(scatYDom).range([scatH, 0]);

  // --- Beeswarm-simulering (lazy per år) ---
  const beeCache = new Map();
  function getBeeNodes(yi) {
    if (beeCache.has(yi)) return beeCache.get(yi);
    const data = yearData[yi];
    const nodes = data.map(d => ({
      ...d, x: beeXScale(d.total), y: beeH / 2
    }));
    const sim = d3.forceSimulation(nodes)
      .force("x", d3.forceX(d => beeXScale(d.total)).strength(1))
      .force("y", d3.forceY(beeH / 2).strength(0.15))
      .force("collide", d3.forceCollide(r + 0.5))
      .stop();
    for (let i = 0; i < 120; i++) sim.tick();
    nodes.forEach(d => {
      d.x = Math.max(r, Math.min(innerW - r, d.x));
      d.y = Math.max(r, Math.min(beeH - r, d.y));
    });
    beeCache.set(yi, nodes);
    return nodes;
  }

  // --- Container ---
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title")
    .text("Demografisk försörjningskvot");
  const subtitleEl = header.append("div").attr("class", "graf-subtitle");
  function updateSubtitle(yi) {
    const peerLabel = isLan
      ? "Sveriges " + peers.length + " län"
      : "Sveriges " + peers.length + " kommuner";
    subtitleEl.text(`Försörjningskvot ${years[yi]}, ${peerLabel}`);
  }

  // --- Årsreglage ---
  const lastIdx = years.length - 1;
  let activeYear = lastIdx;

  const sliderWrap = container.append("div")
    .style("display", "flex")
    .style("align-items", "center")
    .style("gap", "10px")
    .style("justify-content", "center")
    .style("margin", "10px 0 4px")
    .style("font-family", "'IBM Plex Sans', sans-serif");

  sliderWrap.append("span")
    .style("font-size", "12px").style("color", "#666").style("font-weight", 500)
    .text(years[0]);

  const slider = sliderWrap.append("input")
    .attr("type", "range").attr("min", 0).attr("max", lastIdx).attr("value", lastIdx)
    .style("flex", "1").style("max-width", "340px")
    .style("accent-color", BASE_COLOR).style("cursor", "pointer");

  sliderWrap.append("span")
    .style("font-size", "12px").style("color", "#666").style("font-weight", 500)
    .text(years[lastIdx]);

  const yearLabel = sliderWrap.append("span")
    .style("font-size", "14px").style("font-weight", 700)
    .style("color", "#1a1a2e").style("min-width", "40px").style("text-align", "center")
    .text(years[lastIdx]);

  const exportOpts = {
    title: "Demografisk försörjningskvot",
    subtitle: subtitleEl.text(),
    caption: "Källa: SCB", width: totalW, height: svgH
  };

  slider.on("input", function() {
    activeYear = +this.value;
    yearLabel.text(years[activeYear]);
    updateSubtitle(activeYear);
    exportOpts.subtitle = subtitleEl.text();
    draw(activeYear);
  });

  updateSubtitle(lastIdx);

  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  // --- SVG ---
  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${totalW} ${svgH}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // ======================================================================
  //  ÖVRE DEL — Beeswarm (statiska element)
  // ======================================================================
  const beeG = svg.append("g").attr("transform", `translate(${ml},${beeTop})`);

  svg.append("text")
    .attr("x", ml - 12).attr("y", beeTop + beeH / 2)
    .attr("text-anchor", "end").attr("dominant-baseline", "middle")
    .attr("fill", BASE_COLOR).attr("font-size", "12px").attr("font-weight", 600)
    .attr("font-family", "'IBM Plex Sans', sans-serif")
    .text("Total");

  beeG.append("rect")
    .attr("width", innerW).attr("height", beeH)
    .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75).attr("rx", 3);

  beeXScale.ticks(7).forEach(tv => {
    const tx = beeXScale(tv);
    if (tx >= 0 && tx <= innerW)
      beeG.append("line")
        .attr("x1", tx).attr("x2", tx).attr("y1", 0).attr("y2", beeH)
        .attr("stroke", "#ebebeb").attr("stroke-width", 0.75).attr("stroke-dasharray", "4,4");
  });

  beeG.append("g")
    .attr("transform", `translate(0,${beeH})`)
    .call(d3.axisBottom(beeXScale).ticks(7).tickFormat(d => d.toFixed(0)))
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444").attr("font-size", "9px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  const beeDots = svg.append("g")
    .attr("class", "bee-dots")
    .attr("transform", `translate(${ml},${beeTop})`);

  // ======================================================================
  //  UNDRE DEL — Scatter (ren yta, dynamiska labels)
  // ======================================================================
  const scatG = svg.append("g").attr("transform", `translate(${scatXOff},${scatTopY})`);

  // Ram
  scatG.append("rect")
    .attr("width", scatW).attr("height", scatH)
    .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75).attr("rx", 3);

  // Axelnamn innanför ramen (nedre höger + övre vänster)
  scatG.append("text")
    .attr("x", scatW - 6).attr("y", scatH - 6)
    .attr("text-anchor", "end")
    .attr("fill", "#bbb").attr("font-size", "9px").attr("font-weight", 500)
    .attr("font-family", "'IBM Plex Sans', sans-serif")
    .text("yngre \u2192");

  scatG.append("text")
    .attr("x", 6).attr("y", 14)
    .attr("text-anchor", "start")
    .attr("fill", "#bbb").attr("font-size", "9px").attr("font-weight", 500)
    .attr("font-family", "'IBM Plex Sans', sans-serif")
    .text("\u2191 äldre");

  // Dynamiska grupper: droplines + dots + labels
  const scatDropG = svg.append("g")
    .attr("class", "scat-drop")
    .attr("transform", `translate(${scatXOff},${scatTopY})`);

  const scatDots = svg.append("g")
    .attr("class", "scat-dots")
    .attr("transform", `translate(${scatXOff},${scatTopY})`);

  const scatLabels = svg.append("g")
    .attr("class", "scat-labels")
    .attr("transform", `translate(${scatXOff},${scatTopY})`);

  // ======================================================================
  //  DRAW
  // ======================================================================

  function resetHover(d) {
    const isSel = d.kod === kod;
    return {
      r: isSel ? r + 1.5 : r,
      fill: isSel ? BASE_COLOR : "#d0d0d0",
      stroke: isSel ? "#fff" : "none",
      strokeW: isSel ? 2 : 0,
      opacity: isSel ? 1 : 0.5
    };
  }

  function hoverHtml(d, nPeers, yi) {
    const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
    const fv = v => v.toFixed(1).replace(".", ",");
    return `<b>${d.region}</b>${sep}` +
      `<span style="color:${BASE_COLOR};font-weight:600">${fv(d.total)}</span>` +
      `<span style="opacity:0.5;margin-left:3px">total</span>${sep}` +
      `<span style="opacity:0.5">${fv(d.yngre)} yngre</span>${sep}` +
      `<span style="opacity:0.5">${fv(d.aldre)} äldre</span>${sep}` +
      `<span style="opacity:0.5">${d.rank} av ${nPeers}</span>${sep}` +
      `<span style="opacity:0.5">${years[yi]}</span>`;
  }

  const FONT = "'IBM Plex Sans', sans-serif";
  const fv = v => v.toFixed(1).replace(".", ",");

  // Rita droplines + axeletiketter + namn för en punkt
  function addRegionGuides(d, color, opacity, showName) {
    if (!d) return;
    const cx = scatXScale(d.yngre);
    const cy = scatYScale(d.aldre);

    // Droplines
    scatDropG.append("line")
      .attr("x1", cx).attr("x2", cx).attr("y1", cy).attr("y2", scatH)
      .attr("stroke", color).attr("stroke-width", 0.8)
      .attr("stroke-dasharray", "3,3").attr("stroke-opacity", opacity);
    scatDropG.append("line")
      .attr("x1", 0).attr("x2", cx).attr("y1", cy).attr("y2", cy)
      .attr("stroke", color).attr("stroke-width", 0.8)
      .attr("stroke-dasharray", "3,3").attr("stroke-opacity", opacity);

    // Värde vid x-axeln
    scatLabels.append("text")
      .attr("x", cx).attr("y", scatH + 13)
      .attr("text-anchor", "middle")
      .attr("fill", color).attr("font-size", "10px").attr("font-weight", 600)
      .attr("font-family", FONT).attr("opacity", opacity)
      .text(fv(d.yngre));

    // Värde vid y-axeln
    scatLabels.append("text")
      .attr("x", -6).attr("y", cy)
      .attr("text-anchor", "end").attr("dominant-baseline", "middle")
      .attr("fill", color).attr("font-size", "10px").attr("font-weight", 600)
      .attr("font-family", FONT).attr("opacity", opacity)
      .text(fv(d.aldre));

    // Regionnamn vid punkten
    if (showName) {
      const above = cy > 24;
      scatLabels.append("text")
        .attr("x", cx + r + 4).attr("y", above ? cy - r - 3 : cy + r + 11)
        .attr("text-anchor", "start")
        .attr("fill", color).attr("font-size", "9px").attr("font-weight", 600)
        .attr("font-family", FONT)
        .text(showName);
    }
  }

  function drawScatState(yi, hoveredD) {
    scatDropG.selectAll("*").remove();
    scatLabels.selectAll("*").remove();
    const pts = yearData[yi];
    const selPt = pts.find(d => d.kod === kod);

    if (hoveredD && hoveredD.kod !== kod) {
      // Vald region i bakgrunden (svagare)
      addRegionGuides(selPt, BASE_COLOR, 0.3, null);
      // Hovrad region i förgrunden
      addRegionGuides(hoveredD, "#555", 0.7, hoveredD.region);
    } else {
      // Bara vald region
      addRegionGuides(selPt, BASE_COLOR, 0.7, k);
    }
  }

  function highlightKod(hovKod, show) {
    [beeDots, scatDots].forEach(g => {
      g.selectAll(".dot").filter(d => d.kod === hovKod).each(function() {
        const dot = d3.select(this);
        if (show) {
          dot.attr("r", r + 2.5).attr("fill", BASE_COLOR)
            .attr("stroke", "#fff").attr("stroke-width", 2).attr("opacity", 1);
        } else {
          const h = resetHover(dot.datum());
          dot.attr("r", h.r).attr("fill", h.fill)
            .attr("stroke", h.stroke).attr("stroke-width", h.strokeW).attr("opacity", h.opacity);
        }
      });
    });
    if (show) {
      const d = yearData[activeYear]?.find(d => d.kod === hovKod);
      drawScatState(activeYear, d);
    } else {
      drawScatState(activeYear, null);
    }
  }

  function draw(yi) {
    const pts = yearData[yi];
    const nPeers = pts.length;
    const med = medTotal[yi];

    // ---- Beeswarm ----
    const bNodes = getBeeNodes(yi);

    beeDots.selectAll(".median-line,.median-label").remove();
    const bmx = beeXScale(med);
    beeDots.append("line").attr("class", "median-line")
      .attr("x1", bmx).attr("x2", bmx).attr("y1", 0).attr("y2", beeH)
      .attr("stroke", "#666").attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3").attr("stroke-opacity", 0.6);
    beeDots.append("text").attr("class", "median-label")
      .attr("x", bmx).attr("y", -4).attr("text-anchor", "middle")
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-size", "9px").attr("font-weight", 500).attr("fill", "#666")
      .text("Median");

    beeDots.selectAll(".dot").data(bNodes, d => d.kod).join(
      enter => enter.append("circle").attr("class", "dot")
        .attr("cx", d => d.x).attr("cy", d => d.y).attr("r", 0)
        .attr("fill", d => d.kod === kod ? BASE_COLOR : "#d0d0d0")
        .attr("stroke", d => d.kod === kod ? "#fff" : "none")
        .attr("stroke-width", d => d.kod === kod ? 2 : 0)
        .attr("opacity", d => d.kod === kod ? 1 : 0.5)
        .style("cursor", "pointer")
        .call(e => e.transition().duration(400).attr("r", d => d.kod === kod ? r + 1.5 : r)),
      update => update.call(u => u.transition().duration(400).attr("cx", d => d.x).attr("cy", d => d.y)),
      exit => exit.call(x => x.transition().duration(200).attr("r", 0).remove())
    );

    beeDots.selectAll(".dot")
      .on("mouseenter", function(_, d) { highlightKod(d.kod, true); valueDisplay.html(hoverHtml(d, nPeers, yi)); })
      .on("mouseleave", function(_, d) { highlightKod(d.kod, false); valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>"); });

    beeDots.selectAll(".hl-label").remove();
    const bMe = bNodes.find(d => d.kod === kod);
    if (bMe) {
      const above = bMe.y > beeH / 2;
      beeDots.append("text").attr("class", "hl-label")
        .attr("x", bMe.x).attr("y", above ? bMe.y + r + 11 : bMe.y - r - 4)
        .attr("text-anchor", "middle").attr("fill", BASE_COLOR)
        .attr("font-size", "9px").attr("font-weight", 700)
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .text(bMe.total.toFixed(1).replace(".", ","));
    }

    // ---- Scatter ----
    scatDots.selectAll(".dot").data(pts, d => d.kod).join(
      enter => enter.append("circle").attr("class", "dot")
        .attr("cx", d => scatXScale(d.yngre)).attr("cy", d => scatYScale(d.aldre))
        .attr("r", 0)
        .attr("fill", d => d.kod === kod ? BASE_COLOR : "#d0d0d0")
        .attr("stroke", d => d.kod === kod ? "#fff" : "none")
        .attr("stroke-width", d => d.kod === kod ? 2 : 0)
        .attr("opacity", d => d.kod === kod ? 1 : 0.5)
        .style("cursor", "pointer")
        .call(e => e.transition().duration(400).attr("r", d => d.kod === kod ? r + 1.5 : r)),
      update => update.call(u => u.transition().duration(400)
        .attr("cx", d => scatXScale(d.yngre)).attr("cy", d => scatYScale(d.aldre))),
      exit => exit.call(x => x.transition().duration(200).attr("r", 0).remove())
    );

    scatDots.selectAll(".dot")
      .on("mouseenter", function(_, d) { highlightKod(d.kod, true); valueDisplay.html(hoverHtml(d, nPeers, yi)); })
      .on("mouseleave", function(_, d) { highlightKod(d.kod, false); valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>"); });

    // Dynamiska labels + droplines
    drawScatState(yi, null);
  }

  draw(activeYear);

  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), exportOpts);

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapForsorjningskvot(kod, ctx, s) {
  const { k, isLan, senAr, peerTyp } = s;

  const alderSeries = (ctx.befData || [])
    .filter(d => d.kod === kod && d.bef_0_19 != null && d.bef_20_64 > 0)
    .sort((a, b) => a.ar - b.ar);
  const senAlder = alderSeries.length ? alderSeries[alderSeries.length - 1] : null;
  const fkAr = senAlder ? senAlder.ar : senAr;

  const kvotTotal = senAlder
    ? Math.round((senAlder.bef_0_19 + senAlder.bef_65_plus) / senAlder.bef_20_64 * 1000) / 10
    : 0;

  const fkPeers = isLan
    ? ctx.regMeta.filter(r => r.typ === "lan")
    : ctx.regMeta.filter(r => r.typ === "kommun");
  const fkRankData = fkPeers.map(peer => {
    const peerAlder = (ctx.befData || [])
      .filter(d => d.kod === peer.kod && d.ar === fkAr && d.bef_0_19 != null && d.bef_20_64 > 0);
    if (!peerAlder.length) return null;
    const d = peerAlder[0];
    return { kod: peer.kod, kvot: (d.bef_0_19 + d.bef_65_plus) / d.bef_20_64 * 100 };
  }).filter(Boolean);
  fkRankData.sort((a, b) => b.kvot - a.kvot);
  const fkRank = fkRankData.findIndex(d => d.kod === kod) + 1;
  const fkTotal = fkRankData.length;

  const fmtKvot = n => n.toFixed(1).replace(".", ",");

  // Rikets kvot för jämförelse
  const riketAlder = (ctx.befData || []).find(d => d.kod === "00" && d.ar === fkAr && d.bef_0_19 != null && d.bef_20_64 > 0);
  const riketKvot = riketAlder ? Math.round((riketAlder.bef_0_19 + riketAlder.bef_65_plus) / riketAlder.bef_20_64 * 1000) / 10 : 0;

  // Kvotens yngre/äldre-komponent
  const kvotYngre = senAlder ? Math.round(senAlder.bef_0_19 / senAlder.bef_20_64 * 1000) / 10 : 0;
  const kvotAldre = senAlder ? Math.round(senAlder.bef_65_plus / senAlder.bef_20_64 * 1000) / 10 : 0;
  const domKvot = kvotAldre > kvotYngre ? "äldre" : "yngre";

  // Trend: jämför kvoten med första tillgängliga år
  let kvotTrend = "";
  if (alderSeries.length > 5) {
    const forstaD = alderSeries[0];
    const forstaKvot = forstaD.bef_20_64 > 0 ? Math.round((forstaD.bef_0_19 + forstaD.bef_65_plus) / forstaD.bef_20_64 * 1000) / 10 : 0;
    const diff = Math.round((kvotTotal - forstaKvot) * 10) / 10;
    if (diff > 2) kvotTrend = ` Sedan ${forstaD.ar} har kvoten ökat med ${Math.abs(diff).toFixed(1).replace(".", ",")} enheter, vilket innebär att försörjningsbördan har blivit tyngre.`;
    else if (diff < -2) kvotTrend = ` Sedan ${forstaD.ar} har kvoten minskat med ${Math.abs(diff).toFixed(1).replace(".", ",")} enheter.`;
    else kvotTrend = ` Sedan ${forstaD.ar} har kvoten varit relativt stabil.`;
  }

  let fkNarr;
  if (isLan) {
    fkNarr = `<p>Den demografiska försörjningskvoten visar hur många i icke arbetsför ålder (0\u201319 och 65+) det går på varje hundra i arbetsför ålder (20\u201364). I ${k} ligger kvoten på ${fmtKvot(kvotTotal)} \u2014 det innebär att det går ungefär ${Math.round(kvotTotal)} unga och äldre per 100 i arbetsför ålder. Av den totala kvoten kommer ${fmtKvot(kvotYngre)} från yngre och ${fmtKvot(kvotAldre)} från äldre, det vill säga ${domKvot}-bidraget dominerar.`;
    if (riketKvot > 0) fkNarr += ` Rikets kvot ligger på ${fmtKvot(riketKvot)}.`;
    fkNarr += `${kvotTrend}</p>`;
    fkNarr += `<p>Beeswarm-diagrammet ovan jämför den totala kvoten, medan scatterplotten visar hur kvoten fördelas mellan yngre och äldre. Dra i reglaget för att se hur fördelningen förändrats över tid.</p>`;
  } else {
    fkNarr = `<p>Försörjningskvoten i ${k} ligger på ${fmtKvot(kvotTotal)}, vilket innebär att ${Math.round(kvotTotal)} unga och äldre ska försörjas per 100 i arbetsför ålder. Bidraget från yngre uppgår till ${fmtKvot(kvotYngre)} och från äldre till ${fmtKvot(kvotAldre)} \u2014 ${domKvot}-delen väger tyngst.`;
    if (riketKvot > 0) fkNarr += ` Rikets kvot ligger på ${fmtKvot(riketKvot)}.`;
    if (fkRank && fkTotal) fkNarr += ` Bland ${peerTyp} hamnar ${k} på plats ${fkRank} av ${fkTotal}.`;
    fkNarr += `${kvotTrend}</p>`;
    fkNarr += `<p>Scatterplotten visar varje regions fördelning mellan yngre och äldre \u2014 regioner i det övre högra hörnet har hög belastning från båda grupperna, medan regioner längs diagonalerna har samma totalkvot men olika sammansättning.</p>`;
  }

  return {
    key: "forsorjningskvot", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Demografisk försörjningskvot",
    year: fkAr,
    values: [
      { value: fmtKvot(kvotTotal), label: "försörjningskvot" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number">${fmtKvot(kvotTotal)}</div><span class="big-number-label">försörjningskvot</span></div></div>`,
    bigCtx: `försörjningskvot`,
    narrative: fkNarr,
    transition: null,
    render: (el) => renderForsorjningskvot(el, kod, ctx)
  };
}
