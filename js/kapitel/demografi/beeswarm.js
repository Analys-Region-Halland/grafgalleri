// ==========================================================================
// Slide 0: Folkmängd — Beeswarm med årsreglage
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt, ordinalSv, SKR_GRUPP, skrKontext } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

const BASE_COLOR = "#00664D";

// --- Renderer ---

function renderPopBeeswarm(el_, kod, ctx) {
  const el = d3.select(el_);
  el.selectAll("*").remove();
  if (!ctx.befData || !ctx.regMeta) return;

  const k = namnFrånKod(kod, ctx);
  const meMeta = ctx.regMeta?.find(r => r.kod === kod);
  const isLan = meMeta && meMeta.typ === "lan";

  // Peers: alla län eller alla kommuner
  const peers = isLan
    ? ctx.regMeta.filter(r => r.typ === "lan")
    : ctx.regMeta.filter(r => r.typ === "kommun");
  const peerKods = new Set(peers.map(r => r.kod));

  // Filtrera data med befolkning
  const rawAll = ctx.befData.filter(d =>
    peerKods.has(d.kod) && d.befolkning > 0
  );
  const byKod = d3.group(rawAll, d => d.kod);

  // Tillgängliga år (sorterade)
  const yearSet = new Set();
  rawAll.forEach(d => yearSet.add(d.ar));
  const years = [...yearSet].sort((a, b) => a - b);
  if (!years.length) return;

  // Beräkna befolkningsdata per år
  const yearData = years.map(year => {
    const pts = [];
    for (const [kodVal, rows] of byKod) {
      const row = rows.find(d => d.ar === year);
      if (!row || !row.befolkning) continue;
      pts.push({
        region: namnFrånKod(kodVal, ctx),
        kod: kodVal,
        bef: row.befolkning
      });
    }
    // Ranking
    const sorted = [...pts].sort((a, b) => b.bef - a.bef);
    sorted.forEach((d, i) => { d.rank = i + 1; });
    return pts;
  });

  // Median per år
  const medians = yearData.map(pts => {
    const vals = pts.map(d => d.bef).sort((a, b) => a - b);
    return d3.median(vals) || 0;
  });

  // Dimensioner
  const stripW = 640, stripH = 220;
  const margin = { top: 10, right: 16, bottom: 28, left: 16 };
  const totalW = margin.left + stripW + margin.right;
  const totalH = margin.top + stripH + margin.bottom;
  const r = isLan ? 5 : 2.8;

  // Logaritmisk x-skala (befolkning varierar enormt)
  const allBef = yearData.flat().map(d => d.bef);
  const bMin = d3.min(allBef) || 1000;
  const bMax = d3.max(allBef) || 1000000;
  const xScale = d3.scaleLog()
    .domain([bMin * 0.8, bMax * 1.15])
    .range([0, stripW])
    .clamp(true);

  // Lazy-cachad beeswarm-simulering per år
  const simCache = new Map();

  function getSimNodes(yi) {
    if (simCache.has(yi)) return simCache.get(yi);
    const data = yearData[yi];
    const nodes = data.map(d => ({
      ...d,
      x: xScale(d.bef),
      y: stripH / 2
    }));
    const sim = d3.forceSimulation(nodes)
      .force("x", d3.forceX(d => xScale(d.bef)).strength(1))
      .force("y", d3.forceY(stripH / 2).strength(0.15))
      .force("collide", d3.forceCollide(r + 0.5))
      .stop();
    for (let i = 0; i < 150; i++) sim.tick();
    nodes.forEach(d => {
      d.x = Math.max(r, Math.min(stripW - r, d.x));
      d.y = Math.max(r, Math.min(stripH - r, d.y));
    });
    simCache.set(yi, nodes);
    return nodes;
  }

  // Container
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title")
    .text(isLan
      ? `Folkmängd i Sveriges ${peers.length} län`
      : `Folkmängd i Sveriges ${peers.length} kommuner`);
  const subtitleEl = header.append("div").attr("class", "graf-subtitle");
  function updateSubtitle(yi) {
    subtitleEl.text(`Antal invånare ${years[yi]}`);
  }

  // Årsreglage (HTML range slider)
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
    .style("font-size", "12px")
    .style("color", "#666")
    .style("font-weight", 500)
    .text(years[0]);

  const slider = sliderWrap.append("input")
    .attr("type", "range")
    .attr("min", 0)
    .attr("max", lastIdx)
    .attr("value", lastIdx)
    .style("flex", "1")
    .style("max-width", "340px")
    .style("accent-color", BASE_COLOR)
    .style("cursor", "pointer");

  sliderWrap.append("span")
    .style("font-size", "12px")
    .style("color", "#666")
    .style("font-weight", 500)
    .text(years[lastIdx]);

  const yearLabel = sliderWrap.append("span")
    .style("font-size", "14px")
    .style("font-weight", 700)
    .style("color", "#1a1a2e")
    .style("min-width", "40px")
    .style("text-align", "center")
    .text(years[lastIdx]);

  const exportOpts = {
    title: isLan ? `Folkmängd i Sveriges ${peers.length} län` : `Folkmängd i Sveriges ${peers.length} kommuner`,
    subtitle: `Antal invånare ${years[lastIdx]}`,
    caption: "Källa: SCB", width: totalW, height: totalH
  };

  slider.on("input", function() {
    activeYear = +this.value;
    yearLabel.text(years[activeYear]);
    updateSubtitle(activeYear);
    exportOpts.subtitle = `Antal invånare ${years[activeYear]}`;
    drawSwarm(activeYear);
  });

  updateSubtitle(lastIdx);

  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .style("min-height", "20px")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  const svgContainer = container.append("div").attr("class", "graf-svg-container");
  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${totalW} ${totalH}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // Statiska element
  const gStatic = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Ram
  gStatic.append("rect")
    .attr("width", stripW).attr("height", stripH)
    .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75)
    .attr("rx", 3);

  // Gridlines (logaritmiska tick-värden)
  const gridTicks = [1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000]
    .filter(v => v >= bMin * 0.5 && v <= bMax * 1.5);
  gridTicks.forEach(tv => {
    const tx = xScale(tv);
    if (tx >= 0 && tx <= stripW) {
      gStatic.append("line")
        .attr("x1", tx).attr("x2", tx)
        .attr("y1", 0).attr("y2", stripH)
        .attr("stroke", "#ebebeb")
        .attr("stroke-width", 0.75)
        .attr("stroke-dasharray", "4,4");
    }
  });

  // X-axel
  const axisTicks = [1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000]
    .filter(v => v >= bMin * 0.5 && v <= bMax * 1.5);
  const xAxis = d3.axisBottom(xScale)
    .tickValues(axisTicks)
    .tickFormat(d => {
      if (d >= 1000000) return (d / 1000000) + " mn";
      if (d >= 1000) return (d / 1000) + " k";
      return d;
    });

  gStatic.append("g")
    .attr("transform", `translate(0,${stripH})`)
    .call(xAxis)
    .call(ax => ax.select(".domain").remove())
    .call(ax => ax.selectAll(".tick line").remove())
    .call(ax => ax.selectAll(".tick text")
      .attr("fill", "#444").attr("font-size", "9px")
      .attr("font-family", "'IBM Plex Sans', sans-serif"));

  // Dynamisk grupp
  const dotsGroup = svg.append("g")
    .attr("class", "swarm-dots")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  function drawSwarm(yi) {
    const nodes = getSimNodes(yi);
    const nPeers = nodes.length;
    const med = medians[yi];

    // Medianlinje
    dotsGroup.selectAll(".median-line").remove();
    dotsGroup.selectAll(".median-label").remove();
    const mx = xScale(med);
    dotsGroup.append("line")
      .attr("class", "median-line")
      .attr("x1", mx).attr("x2", mx)
      .attr("y1", 0).attr("y2", stripH)
      .attr("stroke", "#666")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3")
      .attr("stroke-opacity", 0.6);
    dotsGroup.append("text")
      .attr("class", "median-label")
      .attr("x", mx).attr("y", -4)
      .attr("text-anchor", "middle")
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-size", "9px").attr("font-weight", 500)
      .attr("fill", "#666")
      .text(isLan ? "Medianlänet" : "Mediankommunen");

    // Prickar
    const dots = dotsGroup.selectAll(".dot").data(nodes, d => d.kod);

    dots.join(
      enter => enter.append("circle")
        .attr("class", "dot")
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
        .attr("r", 0)
        .attr("fill", d => d.kod === kod ? BASE_COLOR : "#d0d0d0")
        .attr("stroke", d => d.kod === kod ? "#fff" : "none")
        .attr("stroke-width", d => d.kod === kod ? 2 : 0)
        .attr("opacity", d => d.kod === kod ? 1 : 0.5)
        .style("cursor", "pointer")
        .call(e => e.transition().duration(400).attr("r", d => d.kod === kod ? r + 1.5 : r)),
      update => update
        .call(u => u.transition().duration(400)
          .attr("cx", d => d.x)
          .attr("cy", d => d.y)),
      exit => exit
        .call(x => x.transition().duration(200).attr("r", 0).remove())
    );

    // Hover
    dotsGroup.selectAll(".dot")
      .on("mouseenter", function(event, d) {
        d3.select(this)
          .attr("r", r + 2.5)
          .attr("fill", BASE_COLOR)
          .attr("stroke", "#fff").attr("stroke-width", 2)
          .attr("opacity", 1);
        const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
        valueDisplay.html(
          `<b>${d.region}</b>${sep}` +
          `<span style="color:${BASE_COLOR};font-weight:600">${fmt(d.bef)}</span>` +
          `<span style="opacity:0.5;margin-left:4px">invånare</span>${sep}` +
          `<span style="opacity:0.5">${d.rank} av ${nPeers}</span>${sep}` +
          `<span style="opacity:0.5">${years[yi]}</span>`
        );
      })
      .on("mouseleave", function(event, d) {
        d3.select(this)
          .attr("r", d.kod === kod ? r + 1.5 : r)
          .attr("fill", d.kod === kod ? BASE_COLOR : "#d0d0d0")
          .attr("stroke", d.kod === kod ? "#fff" : "none")
          .attr("stroke-width", d.kod === kod ? 2 : 0)
          .attr("opacity", d.kod === kod ? 1 : 0.5);
        valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
      });

    // Highlight-etikett
    dotsGroup.selectAll(".hl-label").remove();
    const me = nodes.find(d => d.kod === kod);
    if (me) {
      const above = me.y > stripH / 2;
      dotsGroup.append("text")
        .attr("class", "hl-label")
        .attr("x", me.x)
        .attr("y", above ? me.y + r + 11 : me.y - r - 4)
        .attr("text-anchor", "middle")
        .attr("fill", BASE_COLOR)
        .attr("font-size", "9px")
        .attr("font-weight", 700)
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .text(fmt(me.bef));
    }
  }

  drawSwarm(activeYear);

  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), exportOpts);

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapBeeswarm(kod, ctx, s) {
  const {
    k, isLan, popFmt, andel, andelLabel, parentLan,
    peers, peersSorted, medianPeer, smallest, largest, totPeers, rank, skr, me,
    growth, riketGrowth, lanGrowth
  } = s;

  const fmtPctSv = n => Math.abs(n).toFixed(1).replace(".", ",");
  let beeNarr;
  if (isLan) {
    const pos = rank <= 7 ? "den övre tredjedelen"
      : rank <= 14 ? "mitten" : "den nedre tredjedelen";
    beeNarr = `<p>${k} har ${popFmt}\u00a0invånare och är det ${ordinalSv(rank)} största av Sveriges ${totPeers}\u00a0län, vilket placerar regionen i ${pos} storleksmässigt. Befolkningen utgör ${fmtPctSv(andel)}\u00a0procent ${andelLabel}. Skillnaderna mellan länen är stora \u2014 ${largest.region} har ${fmt(largest.bef)}\u00a0invånare medan ${smallest.region} har ${fmt(smallest.bef)}, en spridning på mer än ${Math.round(largest.bef / smallest.bef)}\u00a0gånger.</p>`;
    const growthJmf = growth > riketGrowth + 2 ? "snabbare än riksgenomsnittet"
      : growth < riketGrowth - 2 ? "långsammare än riksgenomsnittet"
      : "i linje med riksgenomsnittet";
    beeNarr += `<p>Sedan 2000 har ${k}s befolkning ${growth >= 0 ? "vuxit" : "minskat"} med ${fmtPctSv(growth)}\u00a0procent, ${growthJmf} på ${fmtPctSv(riketGrowth)}\u00a0procent. Dra i reglaget för att se hur storleksförhållandena förändrats över tid.</p>`;
  } else {
    const skrDesc = skr ? skrKontext(skr.kod) : null;
    const rankILan = me?.rank_ilan;
    const antalILan = me?.antal_ilan;

    let p1 = `<p>${k} har ${popFmt}\u00a0invånare`;
    if (skrDesc) p1 += ` och klassas som ${skrDesc}`;
    p1 += `. Befolkningen motsvarar ${fmtPctSv(andel)}\u00a0procent ${andelLabel}`;
    if (rankILan && antalILan && parentLan) {
      p1 += ` och kommunen är den ${ordinalSv(rankILan)} största av ${parentLan}s ${antalILan}`;
    }
    p1 += `.</p>`;

    let p2 = `<p>Bland landets ${fmt(totPeers)}\u00a0kommuner hamnar ${k} på ${ordinalSv(rank)} plats. `;
    if (me.bef > medianPeer.bef * 1.3) {
      const ratio = Math.round(me.bef / medianPeer.bef);
      p2 += `Mediankommunen har ${fmt(medianPeer.bef)}\u00a0invånare, så ${k} är ungefär ${ratio}\u00a0gånger så stor. `;
    } else if (me.bef < medianPeer.bef * 0.8) {
      p2 += `Mediankommunen har ${fmt(medianPeer.bef)}\u00a0invånare \u2014 ${k} är alltså mindre än den typiska kommunen. `;
    } else {
      p2 += `Det placerar ${k} nära mediankommunen (${fmt(medianPeer.bef)}\u00a0invånare). `;
    }
    const growthJmf = growth > riketGrowth + 5 ? "snabbare än riket"
      : growth < riketGrowth - 5 ? "långsammare än riket"
      : "i ungefär samma takt som riket";
    p2 += `Sedan 2000 har befolkningen ${growth >= 0 ? "vuxit" : "minskat"} med ${fmtPctSv(growth)}\u00a0procent, ${growthJmf} (${fmtPctSv(riketGrowth)}\u00a0procent)`;
    if (parentLan && lanGrowth !== undefined) p2 += ` och ${parentLan} (${fmtPctSv(lanGrowth)}\u00a0procent)`;
    p2 += `.</p>`;
    beeNarr = p1 + p2;
  }

  return {
    key: "beeswarm", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Folkmängd",
    year: s.senAr,
    values: [{ value: popFmt, label: "invånare", rank: rank, rankTotal: totPeers }],
    bigNumber: popFmt,
    bigCtx: `${andel.toFixed(1).replace(".", ",")} procent ${andelLabel}`,
    narrative: beeNarr,
    transition: "Men hur har det sett ut över tid?",
    render: (el) => renderPopBeeswarm(el, kod, ctx)
  };
}
