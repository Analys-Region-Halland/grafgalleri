// ==========================================================================
// Slide 7: Komponenter i jämförelse — Facetterad beeswarm med periodväljare
// ==========================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { namnFrånKod, fmt } from "./helpers.js";
import { addExportButton } from "../../exportSvg.js";

// --- Renderer ---

function renderKomponentJamforelse(el_, kod, ctx) {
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

  const kompData = ctx.befData.filter(d =>
    peerKods.has(d.kod) && d.fodelsenetto != null && d.befolkning > 0
  );
  const byKod = d3.group(kompData, d => d.kod);

  const mainColor = "#00664D";
  const comps = [
    { key: "fodelsenetto",  label: "Födelsenetto" },
    { key: "inrikes_netto", label: "Inrikes flytt" },
    { key: "utrikes_netto", label: "Utrikes flytt" }
  ];
  const senAr = d3.max(kompData, d => d.ar) || 2024;

  const periods = [
    { label: "2000\u201309", min: 2000, max: 2009 },
    { label: "2010\u201319", min: 2010, max: 2019 },
    { label: "2020\u201324", min: 2020, max: 2024 },
    { label: `${senAr}`, min: senAr, max: senAr },
    { label: "2000\u2013" + String(senAr).slice(2), min: 2000, max: senAr }
  ];

  // Beräkna snitt per 1 000 inv för varje region × komponent × period
  const facetData = comps.map(comp =>
    periods.map(per => {
      const pts = [];
      for (const [kodVal, rows] of byKod) {
        if (!peerKods.has(kodVal)) continue;
        const inPeriod = rows.filter(d => d.ar >= per.min && d.ar <= per.max);
        if (!inPeriod.length) continue;
        const avg = d3.mean(inPeriod, d => (d[comp.key] || 0) / d.befolkning * 1000);
        pts.push({
          region: namnFrånKod(kodVal, ctx),
          kod: kodVal,
          värde: Math.round(avg * 10) / 10
        });
      }
      return pts;
    })
  );

  // Ranking per komponent × period
  facetData.forEach((compPeriods) => {
    compPeriods.forEach(pts => {
      const sorted = [...pts].sort((a, b) => b.värde - a.värde);
      sorted.forEach((d, i) => { d.rank = i + 1; });
    });
  });

  // Median per komponent × period
  const medians = facetData.map(compPeriods =>
    compPeriods.map(pts => {
      const vals = pts.map(d => d.värde).sort((a, b) => a - b);
      return d3.median(vals) || 0;
    })
  );

  // Gemensam x-domän: P2–P98
  const allValsGlobal = facetData.flat(2).map(d => d.värde).sort((a, b) => a - b);
  const p2 = d3.quantile(allValsGlobal, 0.02) || 0;
  const p98 = d3.quantile(allValsGlobal, 0.98) || 0;
  const pSpan = p98 - p2 || 10;
  const pPad = pSpan * 0.08;
  const globalDomain = [p2 - pPad, p98 + pPad];
  const compDomains = comps.map(() => globalDomain);

  // Förberäkna beeswarm-simulationer
  const stripW = 540, stripH = 100;
  const compGap = 28;
  const margin = { top: 10, right: 16, bottom: 28, left: 110 };
  const totalW = margin.left + stripW + margin.right;
  const totalH = margin.top + 3 * stripH + 2 * compGap + margin.bottom;
  const r = isLan ? 5 : 2.8;

  const simData = comps.map((comp, ci) => {
    const xScale = d3.scaleLinear().domain(compDomains[ci]).range([0, stripW]).clamp(true);
    return periods.map((per, pi) => {
      const data = facetData[ci][pi];
      const nodes = data.map(d => ({ ...d, x: xScale(d.värde), y: stripH / 2, clamped: d.värde < globalDomain[0] || d.värde > globalDomain[1] }));
      const sim = d3.forceSimulation(nodes)
        .force("x", d3.forceX(d => xScale(d.värde)).strength(1))
        .force("y", d3.forceY(stripH / 2).strength(0.15))
        .force("collide", d3.forceCollide(r + 0.5))
        .stop();
      for (let i = 0; i < 120; i++) sim.tick();
      nodes.forEach(d => {
        d.x = Math.max(r, Math.min(stripW - r, d.x));
        d.y = Math.max(r, Math.min(stripH - r, d.y));
      });
      return nodes;
    });
  });

  // Container
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div").attr("class", "graf-header");
  header.append("div").attr("class", "graf-title")
    .text("Befolkningskomponenter i jämförelse");
  const subtitleEl = header.append("div").attr("class", "graf-subtitle");
  function updateSubtitle(pi) {
    const per = periods[pi];
    const single = per.min === per.max;
    const peerLabel = isLan ? "Sveriges " + peers.length + " län" : "Sveriges " + peers.length + " kommuner";
    subtitleEl.text(single
      ? `Per 1\u00a0000 invånare ${per.label}, ${peerLabel}`
      : `Årligt genomsnitt per 1\u00a0000 invånare ${per.label}, ${peerLabel}`);
  }
  updateSubtitle(3);

  // Periodväljare
  const filterBar = container.append("div")
    .style("display", "flex").style("gap", "6px")
    .style("justify-content", "center").style("margin", "10px 0 4px");

  let activePeriod = 3;

  const exportOpts = {
    title: "Befolkningskomponenter i jämförelse",
    subtitle: subtitleEl.text(),
    caption: "Källa: SCB", width: totalW, height: totalH
  };

  const buttons = periods.map((per, pi) => {
    const btn = filterBar.append("button")
      .text(per.label)
      .style("font-family", "'IBM Plex Sans', sans-serif")
      .style("font-size", "12px")
      .style("font-weight", "600")
      .style("padding", "5px 14px")
      .style("border-radius", "20px")
      .style("border", "1.5px solid")
      .style("cursor", "pointer")
      .style("transition", "all 0.2s ease")
      .on("click", () => {
        activePeriod = pi;
        updateButtons();
        updateSubtitle(pi);
        exportOpts.subtitle = subtitleEl.text();
        drawStrips(pi);
      });
    return btn;
  });

  function updateButtons() {
    buttons.forEach((btn, i) => {
      const active = i === activePeriod;
      btn
        .style("background", active ? "#1a1a2e" : "transparent")
        .style("color", active ? "#fff" : "#666")
        .style("border-color", active ? "#1a1a2e" : "#ccc");
    });
  }
  updateButtons();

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
  comps.forEach((comp, ci) => {
    const compY = margin.top + ci * (stripH + compGap);
    const xScale = d3.scaleLinear().domain(compDomains[ci]).range([0, stripW]);

    svg.append("text")
      .attr("x", margin.left - 12)
      .attr("y", compY + stripH / 2)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .attr("fill", mainColor)
      .attr("font-size", "12px")
      .attr("font-weight", 600)
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .text(comp.label);

    const g = svg.append("g").attr("transform", `translate(${margin.left},${compY})`);

    g.append("rect")
      .attr("width", stripW).attr("height", stripH)
      .attr("fill", "none").attr("stroke", "#ddd").attr("stroke-width", 0.75)
      .attr("rx", 3);

    const ticks = xScale.ticks(7);
    ticks.forEach(tv => {
      const tx = xScale(tv);
      if (tx >= 0 && tx <= stripW) {
        g.append("line")
          .attr("x1", tx).attr("x2", tx)
          .attr("y1", 0).attr("y2", stripH)
          .attr("stroke", tv === 0 ? "#bbb" : "#ebebeb")
          .attr("stroke-width", tv === 0 ? 1 : 0.75)
          .attr("stroke-dasharray", tv === 0 ? "none" : "4,4");
      }
    });

    if (ci === comps.length - 1) {
      g.append("g")
        .attr("transform", `translate(0,${stripH})`)
        .call(d3.axisBottom(xScale).ticks(7).tickFormat(d => {
          if (d === 0) return "0";
          const sign = d > 0 ? "+" : "\u2212";
          return sign + Math.abs(d).toFixed(0);
        }))
        .call(ax => ax.select(".domain").remove())
        .call(ax => ax.selectAll(".tick line").remove())
        .call(ax => ax.selectAll(".tick text")
          .attr("fill", "#444").attr("font-size", "9px")
          .attr("font-family", "'IBM Plex Sans', sans-serif"));
    }
  });

  // Dynamiska grupper
  const stripGroups = comps.map((comp, ci) => {
    const compY = margin.top + ci * (stripH + compGap);
    return svg.append("g")
      .attr("class", "strip-dots")
      .attr("transform", `translate(${margin.left},${compY})`);
  });

  function drawStrips(pi) {
    const nPeers = facetData[0][pi].length;

    comps.forEach((comp, ci) => {
      const g = stripGroups[ci];
      const xScale = d3.scaleLinear().domain(compDomains[ci]).range([0, stripW]).clamp(true);
      const nodes = simData[ci][pi];
      const per = periods[pi];
      const med = medians[ci][pi];

      // Medianlinje
      g.selectAll(".median-line").remove();
      g.selectAll(".median-label").remove();
      const mx = xScale(med);
      g.append("line")
        .attr("class", "median-line")
        .attr("x1", mx).attr("x2", mx)
        .attr("y1", 0).attr("y2", stripH)
        .attr("stroke", "#666")
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", "4,3")
        .attr("stroke-opacity", 0.6);
      g.append("text")
        .attr("class", "median-label")
        .attr("x", mx).attr("y", -4)
        .attr("text-anchor", "middle")
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .attr("font-size", "9px").attr("font-weight", 500)
        .attr("fill", "#666")
        .text("Median");

      // Prickar med transition
      const dots = g.selectAll(".dot").data(nodes, d => d.kod);

      dots.join(
        enter => enter.append("circle")
          .attr("class", "dot")
          .attr("cx", d => d.x)
          .attr("cy", d => d.y)
          .attr("r", 0)
          .attr("fill", d => d.kod === kod ? mainColor : "#d0d0d0")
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
      g.selectAll(".dot")
        .on("mouseenter", function(event, d) {
          d3.select(this)
            .attr("r", r + 2.5)
            .attr("fill", mainColor)
            .attr("stroke", "#fff").attr("stroke-width", 2)
            .attr("opacity", 1);
          const sign = d.värde >= 0 ? "+" : "\u2212";
          const val = `${sign}${Math.abs(d.värde).toFixed(1).replace(".", ",")}`;
          const sep = `<span style="opacity:0.2;margin:0 6px">│</span>`;
          valueDisplay.html(
            `<b>${d.region}</b>${sep}` +
            `<span style="color:${mainColor};font-weight:600">${val}</span>${sep}` +
            `<span style="opacity:0.5">${d.rank} av ${nPeers}</span>${sep}` +
            `<span style="opacity:0.5">${comp.label}</span>${sep}` +
            `<span style="opacity:0.5">${per.label}</span>`
          );
        })
        .on("mouseleave", function(event, d) {
          d3.select(this)
            .attr("r", d.kod === kod ? r + 1.5 : r)
            .attr("fill", d.kod === kod ? mainColor : "#d0d0d0")
            .attr("stroke", d.kod === kod ? "#fff" : "none")
            .attr("stroke-width", d.kod === kod ? 2 : 0)
            .attr("opacity", d.kod === kod ? 1 : 0.5);
          valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
        });

      // Highlight-etikett
      g.selectAll(".hl-label").remove();
      const me = nodes.find(d => d.kod === kod);
      if (me) {
        const sign = me.värde >= 0 ? "+" : "\u2212";
        const above = me.y > stripH / 2;
        g.append("text")
          .attr("class", "hl-label")
          .attr("x", me.x)
          .attr("y", above ? me.y + r + 11 : me.y - r - 4)
          .attr("text-anchor", "middle")
          .attr("fill", mainColor)
          .attr("font-size", "9px")
          .attr("font-weight", 700)
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .text(`${sign}${Math.abs(me.värde).toFixed(1).replace(".", ",")}`);
      }
    });
  }

  drawStrips(activePeriod);

  container.append("div").attr("class", "graf-caption").text("Källa: SCB");

  addExportButton(container, svg.node(), exportOpts);

  el.node().appendChild(container.node());
}

// --- Kapitelbyggare ---

export function buildKapKompJamforelse(kod, ctx, s) {
  const { k, isLan, senKomp, senFodelsenetto, senInrikesNetto, senUtrikesNetto, kompAr, totPeers, peerTyp } = s;

  const meBef = senKomp ? senKomp.befolkning : 1;
  const per1k = v => Math.round(v / meBef * 10000) / 10;
  const fmtPer1k = v => {
    const sign = v >= 0 ? "+" : "\u2212";
    return sign + Math.abs(v).toFixed(1).replace(".", ",");
  };
  const fodelPer1k = per1k(senFodelsenetto);
  const inrikesPer1k = per1k(senInrikesNetto);
  const utrikesPer1k = per1k(senUtrikesNetto);

  // Identifiera starkaste och svagaste komponenten relativt
  const compVals = [
    { key: "födelsenetto", val: fodelPer1k },
    { key: "inrikes flyttnetto", val: inrikesPer1k },
    { key: "utrikes flyttnetto", val: utrikesPer1k }
  ];
  compVals.sort((a, b) => b.val - a.val);
  const strongest = compVals[0];
  const weakest = compVals[compVals.length - 1];

  let jmfNarr;
  if (isLan) {
    jmfNarr = `<p>Omräknat per 1\u00a0000 invånare hade ${k} ${kompAr} ett födelsenetto på ${fmtPer1k(fodelPer1k)}, ett inrikes flyttnetto på ${fmtPer1k(inrikesPer1k)} och ett utrikes flyttnetto på ${fmtPer1k(utrikesPer1k)}. Den starkaste komponenten relativt befolkningsstorleken var ${strongest.key} (${fmtPer1k(strongest.val)}).</p>`;
    jmfNarr += `<p>Grafen ställer samtliga ${totPeers}\u00a0län bredvid varandra. Välj period för att se hur mönstren skiftat mellan 2000-talet, 2010-talet och den senaste perioden \u2014 strukturella förändringar som en åldrande befolkning eller skiftande migrationsmönster syns tydligt.</p>`;
  } else {
    jmfNarr = `<p>Omräknat per 1\u00a0000 invånare hade ${k} ${kompAr} ett födelsenetto på ${fmtPer1k(fodelPer1k)}, ett inrikes flyttnetto på ${fmtPer1k(inrikesPer1k)} och ett utrikes flyttnetto på ${fmtPer1k(utrikesPer1k)}. Den starkaste komponenten var ${strongest.key}, medan ${weakest.key} (${fmtPer1k(weakest.val)}) var den svagaste.</p>`;
    jmfNarr += `<p>Varje prick representerar en av landets ${totPeers}\u00a0kommuner. Omräkningen gör det möjligt att jämföra ${k} med kommuner av helt annan storlek. Välj mellan decennier för att se hur ${k}s relativa position har förändrats \u2014 en kommun kan exempelvis ha gått från starkt utrikes netto under 2010-talet till en svagare period därefter.</p>`;
  }

  return {
    key: "komp_jamforelse", accentColor: "#00664D", eyebrow: "Demografi",
    title: "Komponenter i jämförelse",
    year: s.kompAr,
    span: 2,
    values: [
      { value: fmtPer1k(fodelPer1k), label: "födelse", color: fodelPer1k >= 0 ? "#14492b" : "#c0392b" },
      { value: fmtPer1k(inrikesPer1k), label: "inrikes", color: inrikesPer1k >= 0 ? "#14492b" : "#c0392b" },
      { value: fmtPer1k(utrikesPer1k), label: "utrikes", color: utrikesPer1k >= 0 ? "#14492b" : "#c0392b" }
    ],
    bigNumber: `<div class="big-number-row"><div><div class="big-number"><span class="${fodelPer1k >= 0 ? 'val-pos' : 'val-neg'}">${fmtPer1k(fodelPer1k)}</span></div><span class="big-number-label">födelse</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${inrikesPer1k >= 0 ? 'val-pos' : 'val-neg'}">${fmtPer1k(inrikesPer1k)}</span></div><span class="big-number-label">inrikes</span></div><div class="big-number-sep"></div><div><div class="big-number"><span class="${utrikesPer1k >= 0 ? 'val-pos' : 'val-neg'}">${fmtPer1k(utrikesPer1k)}</span></div><span class="big-number-label">utrikes</span></div></div>`,
    bigCtx: `per 1\u00a0000 invånare`,
    narrative: jmfNarr,
    transition: "Ålder spelar en central roll \u2014 hur ser åldersstrukturen ut?",
    render: (el) => renderKomponentJamforelse(el, kod, ctx)
  };
}
