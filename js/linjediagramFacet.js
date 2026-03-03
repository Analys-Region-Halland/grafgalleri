// =============================================================================
// LINJEDIAGRAM FACET - Small multiples av linjediagram
// =============================================================================
// Delar upp data efter ett facet-fält och renderar en linjediagram-panel per
// unik facet-grupp. Stöder delad eller fri y-skala, highlight, interaktiv
// selector och crosshair-tooltip.
//
// Användning:
//   linjediagramFacet(data, {
//     x: "år", y: "värde", color: "region", facet: "kategori",
//     freeY: false, highlight: ["Halland", "Riket"]
//   })
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "./exportSvg.js";
import { createFilterState, createSelectorPanel } from "./filterUtils.js";

// ─── Hjälpfunktioner ─────────────────────────────────────────────────────────

function niceScaleRange(dataMin, dataMax, targetTicks = 4) {
  if (dataMax <= dataMin) return { min: 0, max: 10, ticks: [0, 5, 10] };

  const range = dataMax - dataMin;
  const rawInterval = range / (targetTicks - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawInterval)));
  const normalized = rawInterval / magnitude;

  let niceInterval;
  if (normalized <= 1) niceInterval = 1;
  else if (normalized <= 2) niceInterval = 2;
  else if (normalized <= 5) niceInterval = 5;
  else niceInterval = 10;

  const interval = niceInterval * magnitude;
  const firstTick = Math.floor(dataMin / interval) * interval;
  const lastTick = Math.round(dataMax / interval) * interval;

  const ticks = [];
  for (let v = firstTick; v <= lastTick + interval * 0.01; v += interval) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  if (ticks.length < 2) ticks.push(firstTick + interval);

  return { min: firstTick, max: dataMax + range * 0.03, interval, ticks };
}

function niceScaleFromZero(dataMax, targetTicks = 4) {
  if (dataMax <= 0) return { min: 0, max: 10, ticks: [0, 5, 10] };

  const scaleMax = dataMax * 1.02;
  const rawInterval = dataMax / (targetTicks - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawInterval)));
  const normalized = rawInterval / magnitude;

  let niceInterval;
  if (normalized <= 1) niceInterval = 1;
  else if (normalized <= 2) niceInterval = 2;
  else if (normalized <= 5) niceInterval = 5;
  else niceInterval = 10;

  const interval = niceInterval * magnitude;
  const ticks = [];
  for (let v = 0; v <= scaleMax + interval * 0.01; v += interval) {
    ticks.push(v);
  }

  return { min: 0, max: scaleMax, interval, ticks };
}

// ─── Huvudexport ─────────────────────────────────────────────────────────────

export function linjediagramFacet(data, {
  x = "år",
  y = "värde",
  color = null,
  facet = "kategori",
  width = null,
  panelHeight = 220,
  columns = null,          // Auto om null
  title = null,
  subtitle = null,
  caption = null,
  yLabel = null,
  colors = ["#00664D", "#004990", "#FF7E00", "#433C9D", "#2DB8F6", "#A51300"],
  formatY = d => d.toLocaleString("sv-SE"),
  curve = d3.curveMonotoneX,
  filter = null,
  highlight = null,
  freeY = false,           // true = varje panel har egen y-skala
  yMin = 0,                // 0, "auto", eller specifikt värde
  hline = null,            // Horisontell referenslinje (delad)
  showGrid = true,
  interactive = false,
  maxHighlights = 6,
  altText = null,
  info = null,
  logo = null
} = {}) {

  const autoWidth = width || 780;

  // ════════════════════════════════════════════════════════════════════════════
  // FACET-GRUPPER
  // ════════════════════════════════════════════════════════════════════════════
  const facetGroups = d3.group(data, d => d[facet]);
  const facetNames = [...facetGroups.keys()];
  const numFacets = facetNames.length;

  // Auto-beräkna kolumner: 2 vid 2-4, 3 vid 5-9, etc.
  const numCols = columns || (numFacets <= 1 ? 1 : numFacets <= 4 ? 2 : 3);
  const numRows = Math.ceil(numFacets / numCols);

  // Panel-dimensioner
  const gap = 12;
  const panelWidth = Math.floor((autoWidth - gap * (numCols - 1)) / numCols);
  const marginTop = 28;       // Plats för facet-titel
  const marginBottom = 24;
  const marginLeft = 42;
  const marginRight = 12;

  const totalWidth = autoWidth;
  const totalHeight = numRows * (panelHeight + gap) - gap;

  // ════════════════════════════════════════════════════════════════════════════
  // CONTAINER + HEADER
  // ════════════════════════════════════════════════════════════════════════════
  const container = d3.create("div")
    .attr("class", "graf-container")
    .style("position", "relative");

  const header = container.append("div")
    .attr("class", "graf-header");

  if (title) {
    header.append("div")
      .attr("class", "graf-title")
      .text(title);
  }
  if (subtitle) {
    header.append("div")
      .attr("class", "graf-subtitle")
      .text(subtitle);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // FILTER/HIGHLIGHT STATE (för linjernas color-fält)
  // ════════════════════════════════════════════════════════════════════════════
  const allSeriesKeys = color
    ? [...new Set(data.map(d => d[color]))]
    : [];

  const filterState = color
    ? createFilterState(data, { itemField: color, groupField: null, filter, highlight })
    : null;

  const isHighlighted = (key) => {
    if (!filterState) return true;
    return filterState.isHighlighted(key);
  };

  const mutedColor = "#d0d0d0";
  const otherColor = "#7a8b99";

  const getColor = (key) => {
    const hl = filterState ? filterState.getHighlight() : null;
    if (!hl) return colors[allSeriesKeys.indexOf(key) % colors.length];
    const idx = hl.indexOf(key);
    if (idx === 0) return colors[0];
    if (idx === 1) return colors[1];
    if (idx >= 2) return otherColor;
    return mutedColor;
  };

  // ════════════════════════════════════════════════════════════════════════════
  // SELECTOR PANEL
  // ════════════════════════════════════════════════════════════════════════════
  let selectorCtrl = null;

  if (interactive && color && filterState) {
    selectorCtrl = createSelectorPanel(header, {
      filterState,
      allItems: allSeriesKeys,
      colorScale: (key) => getColor(key),
      triggerText: "Jämför serier ›",
      onUpdate: () => updateAllPanels(),
    });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // TOOLTIP (delad)
  // ════════════════════════════════════════════════════════════════════════════
  if (!document.getElementById("graf-tooltip-styles")) {
    const styles = document.createElement("style");
    styles.id = "graf-tooltip-styles";
    styles.textContent = `
      .graf-tooltip {
        position: absolute;
        background: #fff;
        font-family: 'IBM Plex Sans', sans-serif;
        font-size: 11px;
        pointer-events: none;
        z-index: 1000;
        box-shadow: 0 2px 8px rgba(0,0,0,0.12), 0 8px 24px rgba(0,0,0,0.08);
        border: 1px solid #1a1a1a;
        min-width: 140px;
        overflow: hidden;
      }
      .graf-tooltip-year {
        font-size: 12px;
        font-weight: 700;
        color: #fff;
        background: #1a1a1a;
        padding: 6px 10px;
      }
      .graf-tooltip-list { display: flex; flex-direction: column; }
      .graf-tooltip-row {
        display: flex; align-items: center; gap: 8px;
        padding: 5px 10px; line-height: 1.3;
      }
      .graf-tooltip-row:nth-child(odd) { background: #f8f8f8; }
      .graf-tooltip-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
      .graf-tooltip-name { color: #444; flex: 1; }
      .graf-tooltip-val { font-weight: 600; font-variant-numeric: tabular-nums; color: #1a1a1a; }
      .graf-tooltip-row.focused { background: #e8f4ec !important; }
      .graf-tooltip-row.focused .graf-tooltip-name { font-weight: 600; color: #1a1a1a; }
    `;
    document.head.appendChild(styles);
  }

  const tooltip = container.append("div")
    .attr("class", "graf-tooltip")
    .style("display", "none");

  // ════════════════════════════════════════════════════════════════════════════
  // SVG
  // ════════════════════════════════════════════════════════════════════════════
  const svgContainer = container.append("div")
    .attr("class", "graf-svg-container");

  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${totalWidth} ${totalHeight}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  if (altText) {
    svg.attr("role", "img").attr("aria-label", altText);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // SKALOR
  // ════════════════════════════════════════════════════════════════════════════

  // Delad x-skala (alla paneler delar x-domän)
  const allXValues = [...new Set(data.map(d => d[x]))].sort((a, b) => a - b);
  const xDomain = d3.extent(allXValues);

  // Y-skalor: delad eller per-facet
  function computeYNice(dataSubset) {
    const dMax = d3.max(dataSubset, d => d[y]);
    const dMin = d3.min(dataSubset, d => d[y]);

    if (yMin === "auto") return niceScaleRange(dMin, dMax, 4);
    if (typeof yMin === "number") return niceScaleRange(yMin, dMax, 4);
    return niceScaleFromZero(dMax, 4);
  }

  const globalYNice = freeY ? null : computeYNice(data);

  // ════════════════════════════════════════════════════════════════════════════
  // RENDERA PANELER
  // ════════════════════════════════════════════════════════════════════════════
  const panels = [];
  const line = d3.line().curve(curve);

  facetNames.forEach((facetName, i) => {
    const col = i % numCols;
    const row = Math.floor(i / numCols);
    const px = col * (panelWidth + gap);
    const py = row * (panelHeight + gap);

    const facetData = facetGroups.get(facetName);
    const yNice = freeY ? computeYNice(facetData) : globalYNice;

    // Skalor för denna panel
    const xScale = d3.scaleLinear()
      .domain(xDomain)
      .range([px + marginLeft, px + panelWidth - marginRight]);

    const yScale = d3.scaleLinear()
      .domain([yNice.min, yNice.max])
      .range([py + panelHeight - marginBottom, py + marginTop]);

    // Panel-grupp
    const panel = svg.append("g")
      .attr("class", "facet-panel")
      .attr("data-facet", facetName);

    // Panel-bakgrund
    panel.append("rect")
      .attr("x", px)
      .attr("y", py)
      .attr("width", panelWidth)
      .attr("height", panelHeight)
      .attr("fill", "#fff")
      .attr("stroke", "#e0e0e0")
      .attr("stroke-width", 1);

    // Facet-titel
    panel.append("text")
      .attr("x", px + marginLeft)
      .attr("y", py + 16)
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-size", "12px")
      .attr("font-weight", "600")
      .attr("fill", "#1a1a1a")
      .text(facetName);

    // Gridlinjer
    if (showGrid) {
      yNice.ticks.forEach(tickVal => {
        const tickY = yScale(tickVal);
        panel.append("line")
          .attr("x1", px + marginLeft)
          .attr("x2", px + panelWidth - marginRight)
          .attr("y1", tickY)
          .attr("y2", tickY)
          .attr("stroke", "#e8e5e0")
          .attr("stroke-width", 0.5)
          .attr("stroke-dasharray", "6,4");
      });
    }

    // Referenslinje (hline)
    if (hline !== null) {
      const hConfig = typeof hline === "number" ? { value: hline } : hline;
      const hlineY = yScale(hConfig.value);
      const hColor = hConfig.color || "#1a1a1a";

      panel.append("line")
        .attr("x1", px + marginLeft)
        .attr("x2", px + panelWidth - marginRight)
        .attr("y1", hlineY)
        .attr("y2", hlineY)
        .attr("stroke", hColor)
        .attr("stroke-width", 1.2)
        .attr("stroke-dasharray", hConfig.dashed ? "6,4" : "none")
        .attr("stroke-opacity", 0.4);
    }

    // X-axel
    const xTicks = Math.min(5, allXValues.length);
    panel.append("g")
      .attr("transform", `translate(0,${py + panelHeight - marginBottom})`)
      .call(d3.axisBottom(xScale).tickFormat(d3.format("d")).ticks(xTicks))
      .call(g => g.select(".domain").attr("stroke", "#ccc"))
      .call(g => g.selectAll(".tick line").attr("stroke", "#ccc"))
      .call(g => g.selectAll(".tick text")
        .attr("fill", "#666")
        .attr("font-size", "10px")
        .attr("font-family", "'IBM Plex Sans', sans-serif"));

    // Y-axel
    panel.append("g")
      .attr("transform", `translate(${px + marginLeft},0)`)
      .call(d3.axisLeft(yScale).tickFormat(formatY).tickValues(yNice.ticks))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").remove())
      .call(g => g.selectAll(".tick text")
        .attr("x", -6)
        .attr("text-anchor", "end")
        .attr("fill", "#666")
        .attr("font-size", "10px")
        .attr("font-family", "'IBM Plex Sans', sans-serif"));

    // Linjegrupper (för uppdatering)
    const linesGroup = panel.append("g").attr("class", "lines-group");
    const labelsGroup = panel.append("g").attr("class", "line-labels");

    // Crosshair
    const crosshair = panel.append("line")
      .attr("y1", py + marginTop)
      .attr("y2", py + panelHeight - marginBottom)
      .attr("stroke", "#bbb")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3")
      .style("opacity", 0)
      .style("pointer-events", "none");

    const highlights = panel.append("g").attr("class", "highlights");

    // Overlay för hover
    panel.append("rect")
      .attr("x", px + marginLeft)
      .attr("y", py + marginTop)
      .attr("width", panelWidth - marginLeft - marginRight)
      .attr("height", panelHeight - marginTop - marginBottom)
      .attr("fill", "transparent")
      .style("cursor", "default")
      .on("mouseenter", () => {
        crosshair.style("opacity", 1);
        tooltip.style("display", "block");
      })
      .on("mouseleave", () => {
        crosshair.style("opacity", 0);
        highlights.selectAll("*").remove();
        tooltip.style("display", "none");
      })
      .on("mousemove", function(event) {
        const [mx, my] = d3.pointer(event, svg.node());

        const xValue = xScale.invert(mx);
        const closestX = allXValues.reduce((prev, curr) =>
          Math.abs(curr - xValue) < Math.abs(prev - xValue) ? curr : prev
        );

        const xPos = xScale(closestX);
        crosshair.attr("x1", xPos).attr("x2", xPos);

        // Samla alla seriers värden i denna facet-panel
        const groups = color ? d3.group(facetData, d => d[color]) : new Map([["", facetData]]);
        const values = [];

        for (const [key, groupData] of groups) {
          if (!isHighlighted(key)) continue;
          const point = groupData.find(d => d[x] === closestX);
          if (point) {
            values.push({
              key,
              value: point[y],
              yPos: yScale(point[y]),
              color: getColor(key)
            });
          }
        }

        values.sort((a, b) => b.value - a.value);

        // Tooltip-HTML
        const rows = values.map(v =>
          `<div class="graf-tooltip-row">
            <span class="graf-tooltip-dot" style="background:${v.color}"></span>
            <span class="graf-tooltip-name">${v.key}</span>
            <span class="graf-tooltip-val">${formatY(v.value)}</span>
          </div>`
        ).join("");

        tooltip.html(`
          <div class="graf-tooltip-year">${facetName} — ${closestX}</div>
          <div class="graf-tooltip-list">${rows}</div>
        `);

        // Positionera tooltip
        const svgRect = svgContainer.node().getBoundingClientRect();
        const containerRect = container.node().getBoundingClientRect();
        const tooltipNode = tooltip.node();
        const tooltipRect = tooltipNode.getBoundingClientRect();

        let tooltipX = mx * (svgRect.width / totalWidth) + (svgRect.left - containerRect.left) - tooltipRect.width - 15;
        let tooltipY = my * (svgRect.height / totalHeight) + (svgRect.top - containerRect.top) - 10;

        if (tooltipX < 10) {
          tooltipX = mx * (svgRect.width / totalWidth) + (svgRect.left - containerRect.left) + 15;
        }
        const maxY = containerRect.height - tooltipRect.height - 10;
        tooltipY = Math.max(10, Math.min(tooltipY, maxY));

        tooltip.style("left", tooltipX + "px").style("top", tooltipY + "px");

        // Highlight-cirklar
        highlights.selectAll("*").remove();
        for (const v of values) {
          highlights.append("circle")
            .attr("cx", xPos)
            .attr("cy", v.yPos)
            .attr("r", 4)
            .attr("fill", v.color)
            .style("pointer-events", "none");
          highlights.append("circle")
            .attr("cx", xPos)
            .attr("cy", v.yPos)
            .attr("r", 7)
            .attr("fill", "none")
            .attr("stroke", v.color)
            .attr("stroke-width", 1.5)
            .attr("stroke-opacity", 0.3)
            .style("pointer-events", "none");
        }
      });

    panels.push({
      facetName, facetData, xScale, yScale, linesGroup, labelsGroup, panel
    });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // RITA LINJER (återanvändbar funktion)
  // ════════════════════════════════════════════════════════════════════════════
  function drawPanel(p) {
    const { facetData, xScale, yScale, linesGroup, labelsGroup } = p;

    linesGroup.selectAll("*").remove();
    labelsGroup.selectAll("*").remove();

    const groups = color
      ? d3.group(facetData, d => d[color])
      : new Map([["", facetData]]);

    const lineGen = d3.line()
      .x(d => xScale(d[x]))
      .y(d => yScale(d[y]))
      .curve(curve);

    // Bakgrundslinjer (ej highlighted)
    for (const [key, values] of groups) {
      if (isHighlighted(key)) continue;
      const sorted = [...values].sort((a, b) => a[x] - b[x]);
      if (sorted.length < 2) continue;

      linesGroup.append("path")
        .datum(sorted)
        .attr("fill", "none")
        .attr("stroke", "#bbb")
        .attr("stroke-width", 1)
        .attr("stroke-opacity", 0.2)
        .attr("d", lineGen);
    }

    // Highlighted linjer
    const endpoints = [];

    for (const [key, values] of groups) {
      if (!isHighlighted(key)) continue;
      const sorted = [...values].sort((a, b) => a[x] - b[x]);
      if (sorted.length < 2) continue;

      const lineColor = getColor(key);

      linesGroup.append("path")
        .datum(sorted)
        .attr("fill", "none")
        .attr("stroke", lineColor)
        .attr("stroke-width", 2)
        .attr("d", lineGen);

      const last = sorted[sorted.length - 1];
      linesGroup.append("circle")
        .attr("cx", xScale(last[x]))
        .attr("cy", yScale(last[y]))
        .attr("r", 3.5)
        .attr("fill", lineColor);

      endpoints.push({
        key,
        xPos: xScale(last[x]),
        yPos: yScale(last[y]),
        color: lineColor
      });
    }

    // Endpoint-etiketter (om det finns plats)
    if (endpoints.length > 0 && endpoints.length <= 4) {
      const minSpacing = 14;
      endpoints.sort((a, b) => a.yPos - b.yPos);

      const labelPositions = endpoints.map(ep => ({ ...ep, labelY: ep.yPos }));

      // Enkel kollisionshantering
      for (let iter = 0; iter < 10; iter++) {
        let moved = false;
        for (let i = 1; i < labelPositions.length; i++) {
          const overlap = (labelPositions[i - 1].labelY + minSpacing) - labelPositions[i].labelY;
          if (overlap > 0) {
            labelPositions[i].labelY += overlap * 0.6;
            labelPositions[i - 1].labelY -= overlap * 0.4;
            moved = true;
          }
        }
        if (!moved) break;
      }

      for (const lp of labelPositions) {
        labelsGroup.append("text")
          .attr("x", lp.xPos + 6)
          .attr("y", lp.labelY)
          .attr("dy", "0.35em")
          .attr("font-size", "10px")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-weight", 500)
          .attr("fill", lp.color)
          .text(lp.key);
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // INITIALT RENDER + UPDATE
  // ════════════════════════════════════════════════════════════════════════════
  function updateAllPanels() {
    panels.forEach(p => drawPanel(p));
    if (selectorCtrl) selectorCtrl.update();
  }

  updateAllPanels();

  // ════════════════════════════════════════════════════════════════════════════
  // CAPTION + EXPORT
  // ════════════════════════════════════════════════════════════════════════════
  if (caption) {
    container.append("div")
      .attr("class", "graf-caption")
      .text(caption);
  }

  addExportButton(container, svg.node(), {
    title,
    subtitle,
    caption,
    width: totalWidth,
    height: totalHeight,
    altText,
    info,
    logo
  });

  return container.node();
}
