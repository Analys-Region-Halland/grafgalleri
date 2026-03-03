// =============================================================================
// LOLLIPOP - Universell D3-komponent (vertikal och horisontell)
// Med stöd för time/play-animation och measures-växling
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "./exportSvg.js";
import { createFilterState, createSelectorPanel } from "./filterUtils.js";

// Hjälpfunktion: beräkna snyggt intervall och max för y-axeln
function niceScale(dataMax, targetTicks = 5) {
  if (dataMax <= 0) return { max: 10, interval: 2, ticks: [0, 2, 4, 6, 8, 10] };

  const roughInterval = dataMax / targetTicks;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughInterval)));
  const normalized = roughInterval / magnitude;

  let niceInterval;
  if (normalized <= 1) niceInterval = 1;
  else if (normalized <= 2) niceInterval = 2;
  else if (normalized <= 2.5) niceInterval = 2.5;
  else if (normalized <= 5) niceInterval = 5;
  else niceInterval = 10;

  const interval = niceInterval * magnitude;
  const max = Math.ceil(dataMax / interval) * interval;

  const ticks = [];
  for (let v = 0; v <= max; v += interval) {
    ticks.push(v);
  }

  return { max, interval, ticks };
}

export function lollipop(data, {
  x = "kategori",
  y = "värde",
  color = null,
  time = null,              // Fältnamn för tid (t.ex. "år") — aktiverar play-animation
  measures = null,          // Array av {key, label, filterLabel, data, formatY, ...}
  width = null,
  height = 500,
  title = null,
  subtitle = null,
  caption = null,
  xLabel = null,
  yLabel = null,
  colors = ["#00664D", "#004990", "#FF7E00", "#433C9D", "#2DB8F6", "#A51300"],
  formatY = d => d.toLocaleString("sv-SE"),
  horizontal = false,
  pointRadius = 6,
  lineWidth = 2,
  showGrid = true,
  altText = null,
  info = null,
  logo = null,
  interactive = false,
  filter = null,
  highlight = null
} = {}) {

  // Mutable state (kan ändras av measures/time)
  let currentData = data;
  let currentFormatY = formatY;
  let currentMeasureIdx = 0;

  const filterState = createFilterState(data, { itemField: x, groupField: color, filter, highlight });

  // Kategorier och grupper (alla kategorier i hela datasetet)
  const categories = [...new Set(data.map(d => d[x]))];
  const groups = color ? [...new Set(data.map(d => d[color]))] : ["_all"];

  // Tidshantering för ranking-animation
  const allTimes = time ? [...new Set(data.map(d => d[time]))].sort((a, b) => a - b) : [];
  let currentTime = allTimes.length > 0 ? allTimes[allTimes.length - 1] : null;
  const hasTimeAnimation = time && allTimes.length > 1;

  const getDataForTime = (t) => {
    if (!time) return currentData;
    return currentData.filter(d => d[time] === t);
  };

  // Beräkna max-värde över ALL data (alla år, alla measures) → stabil skala
  let dataMax = d3.max(currentData, d => d[y]);
  let valueNice = niceScale(dataMax, 5);

  // Dimensioner
  const autoWidth = width || 780;
  const marginTop = yLabel ? 36 : 20;
  const marginRight = (color && !interactive) ? 105 : (horizontal ? 55 : 40);
  const marginBottom = horizontal ? (xLabel ? 58 : 48) : (xLabel ? 62 : 52);

  const pixelsPerCategory = 48;
  const dynamicHeight = horizontal
    ? Math.min(600, Math.max(240, marginTop + marginBottom + categories.length * pixelsPerCategory))
    : height;

  let marginLeft = 14;
  if (horizontal) {
    const maxLabelLength = Math.max(...categories.map(c => String(c).length));
    marginLeft = 16 + maxLabelLength * 8 + 10;
  }

  const maxTickWidth = formatY(valueNice.max).length * 6 + 8;
  const axisLeft = horizontal ? marginLeft : marginLeft + maxTickWidth;

  // Färgskala
  const colorScale = d3.scaleOrdinal()
    .domain(groups)
    .range(colors);

  // Skapa wrapper-container
  const container = d3.create("div")
    .attr("class", "graf-container")
    .attr("data-base-width", autoWidth);

  // Header
  const header = container.append("div")
    .attr("class", "graf-header");

  if (title) {
    header.append("div")
      .attr("class", "graf-title")
      .text(title);
  }

  // ==========================================================================
  // UNDERTITEL MED INTEGRERAD TIDSKONTROLL OCH MEASURE-VÄLJARE
  // ==========================================================================
  let timeControl = null;
  let isAnimating = false;
  let animationInterval = null;
  let updateLollipopsAll = null;
  let measurePanel = null;

  // Inject CSS för tidskontroll (delad med stapeldiagram/scatterplot)
  if (hasTimeAnimation && !document.getElementById("graf-time-control-styles")) {
    const styles = document.createElement("style");
    styles.id = "graf-time-control-styles";
    styles.textContent = `
      .graf-subtitle-wrapper {
        display: flex;
        align-items: baseline;
        gap: 0;
        flex-wrap: wrap;
      }
      .graf-subtitle-text {
        font-family: 'IBM Plex Sans', sans-serif;
        font-size: 14px;
        color: #666;
      }
      .graf-time-control {
        display: inline-flex;
        align-items: center;
        font-family: 'IBM Plex Sans', sans-serif;
        user-select: none;
        position: relative;
      }
      .graf-time-trigger {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        padding: 2px 0;
      }
      .graf-time-year {
        font-size: 14px;
        font-weight: 600;
        color: #1a1a1a;
        text-decoration: underline;
        text-decoration-color: #ccc;
        text-underline-offset: 2px;
        transition: text-decoration-color 0.15s;
      }
      .graf-time-trigger:hover .graf-time-year {
        text-decoration-color: #00664D;
      }
      .graf-time-panel {
        display: none;
        position: absolute;
        top: 100%;
        left: 0;
        margin-top: 4px;
        padding: 5px 8px;
        background: #fff;
        border: 1px solid #1a1a1a;
        border-radius: 3px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        z-index: 100;
        white-space: nowrap;
      }
      .graf-time-control.expanded .graf-time-panel {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .graf-time-slider {
        width: 70px;
        height: 4px;
        -webkit-appearance: none;
        appearance: none;
        background: #ddd;
        border-radius: 2px;
        outline: none;
        cursor: pointer;
      }
      .graf-time-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #00664D;
        cursor: pointer;
        border: 2px solid #fff;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      }
      .graf-time-slider::-moz-range-thumb {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #00664D;
        cursor: pointer;
        border: 2px solid #fff;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      }
      .graf-time-play-btn {
        width: 20px;
        height: 20px;
        border: none;
        background: #1a1a1a;
        border-radius: 3px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s;
        color: #fff;
        font-size: 10px;
        line-height: 1;
      }
      .graf-time-play-btn:hover {
        background: #333;
      }
      .graf-time-range {
        font-size: 11px;
        color: #888;
      }
    `;
    document.head.appendChild(styles);
  }

  // Inject CSS för measure-väljare (delad med linjediagram)
  if (measures && measures.length > 1 && !document.getElementById("graf-measure-styles")) {
    const mStyles = document.createElement("style");
    mStyles.id = "graf-measure-styles";
    mStyles.textContent = `
      .graf-measure-control {
        display: inline;
        position: relative;
        user-select: none;
      }
      .graf-measure-label {
        cursor: pointer;
        font-weight: 600;
        color: #1a1a1a;
        text-decoration: underline;
        text-decoration-style: dotted;
        text-decoration-color: #bbb;
        text-underline-offset: 2px;
        transition: text-decoration-color 0.15s;
      }
      .graf-measure-label:hover {
        text-decoration-color: #00664D;
        text-decoration-style: solid;
      }
      .graf-measure-panel {
        display: none;
        position: absolute;
        top: 100%;
        left: 0;
        margin-top: 4px;
        background: #fff;
        border: 1px solid #1a1a1a;
        z-index: 100;
        white-space: nowrap;
        padding: 4px 0;
        min-width: 140px;
      }
      .graf-measure-control.expanded .graf-measure-panel {
        display: block;
      }
      .graf-measure-option {
        display: block;
        padding: 5px 14px;
        font-size: 13px;
        cursor: pointer;
        font-family: 'IBM Plex Sans', sans-serif;
        color: #555;
        transition: background 0.1s;
      }
      .graf-measure-option:hover {
        background: #f0f0f0;
        color: #1a1a1a;
      }
      .graf-measure-option.active {
        font-weight: 600;
        color: #1a1a1a;
      }
    `;
    document.head.appendChild(mStyles);
  }

  // Bygg subtitle-wrapper
  if (subtitle || hasTimeAnimation || (measures && measures.length > 1)) {
    // Behöver wrapper om vi inte redan har en subtitle-wrapper
    if (!document.getElementById("graf-time-control-styles") || true) {
      // Inject subtitle-wrapper CSS om det behövs (kan redan finnas från time-control)
      if (!document.getElementById("graf-subtitle-wrapper-styles") && !hasTimeAnimation) {
        const swStyles = document.createElement("style");
        swStyles.id = "graf-subtitle-wrapper-styles";
        swStyles.textContent = `
          .graf-subtitle-wrapper {
            display: flex;
            align-items: baseline;
            gap: 0;
            flex-wrap: wrap;
          }
          .graf-subtitle-text {
            font-family: 'IBM Plex Sans', sans-serif;
            font-size: 14px;
            color: #666;
          }
        `;
        document.head.appendChild(swStyles);
      }
    }

    const subtitleWrapper = header.append("div")
      .attr("class", "graf-subtitle-wrapper");

    // Measure-väljare (visas som dropdown i undertiteln)
    let measureLabel = null;
    if (measures && measures.length > 1) {
      const measureControl = subtitleWrapper.append("span")
        .attr("class", "graf-measure-control");

      measureLabel = measureControl.append("span")
        .attr("class", "graf-subtitle-text graf-measure-label")
        .text(measures[currentMeasureIdx].label);

      measurePanel = measureControl.append("div")
        .attr("class", "graf-measure-panel");

      measures.forEach((m, i) => {
        measurePanel.append("div")
          .attr("class", `graf-measure-option${i === currentMeasureIdx ? " active" : ""}`)
          .text(m.filterLabel || m.label)
          .on("click", () => {
            switchMeasure(i);
            measureLabel.text(measures[currentMeasureIdx].label);
            measurePanel.selectAll(".graf-measure-option")
              .each(function(d, j) { d3.select(this).classed("active", j === i); });
            measureControl.classed("expanded", false);
          });
      });

      let mTimeout;
      measureControl.on("mouseenter", () => {
        clearTimeout(mTimeout);
        measureControl.classed("expanded", true);
      });
      measureControl.on("mouseleave", () => {
        clearTimeout(mTimeout);
        mTimeout = setTimeout(() => measureControl.classed("expanded", false), 200);
      });
    }

    // Tidskontroll i undertiteln
    if (hasTimeAnimation && subtitle) {
      const yearRangeMatch = subtitle.match(/^(.+?)(\d{4})\s*[–\-]\s*(\d{4})(.*)$/);

      if (yearRangeMatch) {
        const [, prefix, startYear, endYear, suffix] = yearRangeMatch;
        const cleanPrefix = prefix.replace(/[,\s]+$/, '');

        // Om measures redan visar label, skippa subtitle-text (prefix hanteras av measure-label)
        if (!measures || measures.length <= 1) {
          subtitleWrapper.append("span")
            .attr("class", "graf-subtitle-text")
            .text(cleanPrefix);
        }

        timeControl = subtitleWrapper.append("span")
          .attr("class", "graf-time-control");

        const trigger = timeControl.append("span")
          .attr("class", "graf-time-trigger");

        trigger.append("span").text("\u00A0(");
        trigger.append("span").attr("class", "graf-time-year").text(currentTime);
        trigger.append("span").text(")");

        const panel = timeControl.append("div")
          .attr("class", "graf-time-panel");

        panel.append("span").attr("class", "graf-time-range").text(allTimes[0]);

        const slider = panel.append("input")
          .attr("type", "range")
          .attr("class", "graf-time-slider")
          .attr("min", 0)
          .attr("max", allTimes.length - 1)
          .attr("value", allTimes.length - 1)
          .on("input", function() {
            if (isAnimating) stopAnimation();
            currentTime = allTimes[+this.value];
            updateTimeDisplay();
            if (updateLollipopsAll) updateLollipopsAll(true);
          });

        panel.append("span").attr("class", "graf-time-range").text(allTimes[allTimes.length - 1]);

        const playBtn = panel.append("button")
          .attr("class", "graf-time-play-btn")
          .attr("title", "Spela animation")
          .html("▶")
          .on("click", () => {
            if (isAnimating) stopAnimation();
            else playAnimation();
          });

        if (suffix) {
          subtitleWrapper.append("span")
            .attr("class", "graf-subtitle-text")
            .text(suffix);
        }

        // Hover expand/collapse
        let hoverTimeout = null;
        timeControl.on("mouseenter", () => {
          clearTimeout(hoverTimeout);
          timeControl.classed("expanded", true);
        });
        timeControl.on("mouseleave", () => {
          clearTimeout(hoverTimeout);
          hoverTimeout = setTimeout(() => timeControl.classed("expanded", false), 300);
        });

        function updateTimeDisplay() {
          const idx = allTimes.indexOf(currentTime);
          slider.property("value", idx);
          trigger.select(".graf-time-year").text(currentTime);
        }

        function playAnimation() {
          if (isAnimating) return;
          isAnimating = true;
          playBtn.html("⏸");

          let idx = 0;
          currentTime = allTimes[0];
          updateTimeDisplay();
          if (updateLollipopsAll) updateLollipopsAll(true);

          animationInterval = setInterval(() => {
            idx++;
            if (idx >= allTimes.length) {
              stopAnimation();
              return;
            }
            currentTime = allTimes[idx];
            updateTimeDisplay();
            if (updateLollipopsAll) updateLollipopsAll(true);
          }, 500);
        }

        function stopAnimation() {
          if (animationInterval) {
            clearInterval(animationInterval);
            animationInterval = null;
          }
          isAnimating = false;
          playBtn.html("▶");
        }

      } else {
        // Subtitle utan årtalsintervall
        if (!measures || measures.length <= 1) {
          subtitleWrapper.append("span")
            .attr("class", "graf-subtitle-text")
            .text(subtitle);
        }
      }
    } else if (subtitle && (!measures || measures.length <= 1)) {
      subtitleWrapper.append("span")
        .attr("class", "graf-subtitle-text")
        .text(subtitle);
    }
  }

  // ==========================================================================
  // INTERAKTIV HIGHLIGHT-VÄLJARE (via filterUtils)
  // ==========================================================================
  const mutedColor = "#d0d0d0";

  const isHighlighted = (cat) => filterState.isHighlighted(cat);

  const getCategoryColor = (cat, groupKey = "_all") => {
    if (!isHighlighted(cat)) return mutedColor;
    return colorScale(groupKey);
  };

  let selectorCtrl = null;
  if (interactive) {
    selectorCtrl = createSelectorPanel(header, {
      filterState,
      allItems: categories,
      colorScale: color ? colorScale : () => colors[0],
      triggerText: "Markera \u203a",
      onUpdate: () => { if (updateLollipopsAll) updateLollipopsAll(false); }
    });
  }

  // Smart toggle
  const smartToggle = (item, allItems) => {
    const hl = filterState.getHighlight();
    const selectable = filterState.filterSet || allItems;
    const allOn = !hl || selectable.every(i => hl.includes(i));
    if (allOn) {
      if (hl) hl.forEach(c => { if (c !== item) filterState.toggle(c); });
      if (!filterState.isHighlighted(item) || !filterState.getHighlight()) filterState.toggle(item);
    } else {
      filterState.toggle(item);
    }
  };

  // Värde-display för hover
  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .html("<span style='opacity:0.35'>Peka för värden</span>");

  // SVG-container
  const svgContainer = container.append("div")
    .attr("class", "graf-svg-container");

  const chartHeight = horizontal ? dynamicHeight : height;

  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${autoWidth} ${chartHeight}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // Hjälpfunktion för hover
  const showValue = (category, value, groupKey) => {
    const groupLabel = groupKey !== "_all" ? groupKey : "";
    const chips = `<span style="display:inline-flex;align-items:center;margin:0 8px"><span style="width:7px;height:7px;border-radius:50%;background:${colorScale(groupKey)};margin-right:5px;flex-shrink:0"></span>${groupLabel ? `<span style="color:#666;margin-right:4px">${groupLabel}</span>` : ""}<b>${currentFormatY(value)}</b></span>`;
    valueDisplay.html(`<span style="display:inline-flex;align-items:center;justify-content:center;width:100%"><b style="margin-right:8px">${category}</b><span style="opacity:0.2;margin-right:8px">│</span>${chips}</span>`);
  };

  const hideValue = () => {
    valueDisplay.html("<span style='opacity:0.35'>Peka för värden</span>");
  };

  // ==========================================================================
  // SWITCH MEASURE
  // ==========================================================================
  function switchMeasure(idx) {
    if (!measures || idx === currentMeasureIdx || idx < 0 || idx >= measures.length) return;
    currentMeasureIdx = idx;
    const m = measures[idx];

    currentData = m.data;
    if (m.formatY) currentFormatY = m.formatY;

    // Beräkna om tidsintervall för ny data
    if (time) {
      const newTimes = [...new Set(currentData.map(d => d[time]))].sort((a, b) => a - b);
      // Behåll currentTime om möjligt, annars senaste
      if (!newTimes.includes(currentTime)) {
        currentTime = newTimes[newTimes.length - 1];
      }
    }

    // Beräkna om skala
    dataMax = d3.max(currentData, d => d[y]);
    valueNice = niceScale(dataMax, 5);

    // Uppdatera x-axel om horisontell
    if (horizontal) {
      xScale.domain([0, valueNice.max]);
      xAxisGroup.call(d3.axisBottom(xScale).tickFormat(currentFormatY).tickValues(valueNice.ticks).tickSize(0))
        .call(g => g.select(".domain").remove())
        .call(g => g.selectAll(".tick text")
          .attr("fill", "#666")
          .attr("font-size", "12px")
          .attr("font-family", "'IBM Plex Sans', sans-serif"));
    }

    if (updateLollipopsAll) updateLollipopsAll(false);
  }

  if (horizontal) {
    // =======================================================================
    // HORISONTELL LOLLIPOP - Med ranking-animation och D3 data-join
    // =======================================================================

    let currentTimeData = getDataForTime(currentTime);
    let sortedData = [...currentTimeData].sort((a, b) => b[y] - a[y]);
    let sortedCategories = sortedData.map(d => d[x]);

    const yScale = d3.scaleBand()
      .domain(sortedCategories)
      .range([marginTop, chartHeight - marginBottom])
      .padding(0.33);

    var xScale = d3.scaleLinear()
      .domain([0, valueNice.max])
      .range([axisLeft, autoWidth - marginRight]);

    // Grupp för zebra-bakgrund
    const zebraGroup = svg.append("g").attr("class", "zebra-group");

    // X-axel (värden)
    var xAxisGroup = svg.append("g")
      .attr("transform", `translate(0,${chartHeight - marginBottom})`)
      .call(d3.axisBottom(xScale).tickFormat(currentFormatY).tickValues(valueNice.ticks).tickSize(0))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick text")
        .attr("fill", "#666")
        .attr("font-size", "12px")
        .attr("font-family", "'IBM Plex Sans', sans-serif"));

    // X-label
    if (xLabel) {
      svg.append("text")
        .attr("x", axisLeft + (autoWidth - marginRight - axisLeft) / 2)
        .attr("y", chartHeight - 8)
        .attr("text-anchor", "middle")
        .attr("class", "graf-axis-label")
        .text(xLabel);
    }

    // Grupp för lollipops
    const lollipopsGroup = svg.append("g").attr("class", "lollipops-group");

    // Funktion för att rita/uppdatera lollipops med D3 data-join
    function updateLollipops(animate = false) {
      currentTimeData = getDataForTime(currentTime);
      sortedData = [...currentTimeData].sort((a, b) => b[y] - a[y]);
      sortedCategories = sortedData.map(d => d[x]);

      // Uppdatera yScale domain
      yScale.domain(sortedCategories);

      // Uppdatera zebra-bakgrund
      zebraGroup.selectAll("*").remove();
      sortedCategories.forEach((cat, i) => {
        if (i % 2 === 0) {
          zebraGroup.append("rect")
            .attr("x", 18)
            .attr("y", yScale(cat))
            .attr("width", autoWidth - 36)
            .attr("height", yScale.bandwidth())
            .attr("fill", "#f8f8f8")
            .attr("rx", 3);
        }
      });

      const duration = animate ? 400 : 0;

      // D3 data-join
      const itemGroups = lollipopsGroup.selectAll(".lollipop-group")
        .data(sortedData, d => d[x]);

      // Exit
      itemGroups.exit().remove();

      // Enter
      const itemGroupsEnter = itemGroups.enter()
        .append("g")
        .attr("class", "lollipop-group")
        .attr("transform", d => `translate(0, ${yScale(d[x]) + yScale.bandwidth() / 2})`);

      // Etikett
      itemGroupsEnter.append("text")
        .attr("class", "lollipop-label")
        .attr("x", axisLeft - 10)
        .attr("dy", "0.35em")
        .attr("text-anchor", "end")
        .attr("font-family", "'IBM Plex Sans', sans-serif");

      // Linje
      itemGroupsEnter.append("line")
        .attr("class", "lollipop-line")
        .attr("x1", axisLeft)
        .attr("stroke-linecap", "round");

      // Cirkel
      itemGroupsEnter.append("circle")
        .attr("class", "lollipop-circle")
        .attr("r", pointRadius + 1)
        .attr("stroke", "#fff")
        .attr("stroke-width", 2.5)
        .style("cursor", "pointer");

      // Värde-etikett
      itemGroupsEnter.append("text")
        .attr("class", "lollipop-value")
        .attr("dy", "0.35em")
        .attr("text-anchor", "start")
        .attr("font-size", "12px")
        .attr("font-family", "'IBM Plex Sans', sans-serif");

      // Merge enter + update
      const allGroups = itemGroupsEnter.merge(itemGroups);

      // Animera position
      allGroups.transition().duration(duration)
        .attr("transform", d => `translate(0, ${yScale(d[x]) + yScale.bandwidth() / 2})`);

      // Uppdatera innehåll
      allGroups.each(function(d) {
        const g = d3.select(this);
        const groupKey = color ? d[color] : "_all";
        const barColor = getCategoryColor(d[x], groupKey);
        const isHl = isHighlighted(d[x]);

        // Etikett
        g.select(".lollipop-label")
          .attr("fill", isHl ? "#1a1a1a" : "#999")
          .attr("font-size", "13px")
          .attr("font-weight", isHl ? "500" : "400")
          .text(d[x]);

        // Linje
        g.select(".lollipop-line")
          .attr("y1", 0).attr("y2", 0)
          .attr("stroke", barColor)
          .attr("stroke-width", lineWidth + 1);

        g.select(".lollipop-line").transition().duration(duration)
          .attr("x2", xScale(d[y]));

        // Cirkel
        g.select(".lollipop-circle")
          .attr("data-category", d[x])
          .attr("cy", 0)
          .attr("fill", barColor)
          .on("mouseenter", function() {
            d3.select(this).attr("r", pointRadius + 3);
            showValue(d[x], d[y], groupKey);
          })
          .on("mouseleave", function() {
            d3.select(this).attr("r", pointRadius + 1);
            hideValue();
          })
          .on("click", function() {
            smartToggle(d[x], categories);
            updateLollipops(false);
          });

        g.select(".lollipop-circle").transition().duration(duration)
          .attr("cx", xScale(d[y]));

        // Värde
        g.select(".lollipop-value")
          .attr("fill", isHl ? "#666" : "#aaa")
          .text(currentFormatY(d[y]));

        g.select(".lollipop-value").transition().duration(duration)
          .attr("x", xScale(d[y]) + pointRadius + 6);
      });

      // Uppdatera väljaren
      if (selectorCtrl) selectorCtrl.update();
    }

    updateLollipopsAll = updateLollipops;

    // Initial rendering
    updateLollipops(false);

    // Panel hover → chart highlight
    if (selectorCtrl) {
      const panelGrid = selectorCtrl.element.select(".graf-selector-grid");
      panelGrid.node().addEventListener("mouseover", (event) => {
        const opt = event.target.closest(".graf-selector-option");
        if (!opt) {
          lollipopsGroup.selectAll(".lollipop-circle").attr("r", pointRadius + 1).attr("stroke", "#fff").attr("stroke-width", 2.5);
          hideValue();
          return;
        }
        const catName = opt.querySelector(".opt-name")?.textContent;
        if (catName) {
          lollipopsGroup.selectAll(".lollipop-circle").each(function() {
            const el = d3.select(this);
            if (el.attr("data-category") === catName) {
              el.attr("r", pointRadius + 4).attr("stroke", "#1a1a1a").attr("stroke-width", 2);
            } else {
              el.attr("r", pointRadius + 1).attr("stroke", "#fff").attr("stroke-width", 2.5);
            }
          });
          const item = sortedData.find(d => d[x] === catName);
          if (item) {
            const gk = color ? item[color] : "_all";
            showValue(catName, item[y], gk);
          }
        }
      });
      panelGrid.node().addEventListener("mouseout", (event) => {
        const related = event.relatedTarget;
        if (related && panelGrid.node().contains(related)) return;
        lollipopsGroup.selectAll(".lollipop-circle").attr("r", pointRadius + 1).attr("stroke", "#fff").attr("stroke-width", 2.5);
        hideValue();
      });
    }

    // Crosshair (horisontell)
    const crosshair = svg.append("line")
      .attr("class", "crosshair")
      .attr("x1", axisLeft)
      .attr("x2", autoWidth - marginRight)
      .attr("stroke", "#bbb")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3")
      .style("opacity", 0)
      .style("pointer-events", "none");

    const highlightRing = svg.append("circle")
      .attr("class", "highlight-ring")
      .attr("r", pointRadius + 4)
      .attr("fill", "none")
      .attr("stroke", "#1a1a1a")
      .attr("stroke-width", 2)
      .style("opacity", 0)
      .style("pointer-events", "none");

    svg.append("rect")
      .attr("class", "overlay")
      .attr("x", axisLeft)
      .attr("y", marginTop)
      .attr("width", autoWidth - marginRight - axisLeft)
      .attr("height", chartHeight - marginTop - marginBottom)
      .attr("fill", "transparent")
      .style("cursor", "default")
      .on("mouseenter", () => crosshair.style("opacity", 1))
      .on("mouseleave", () => {
        crosshair.style("opacity", 0);
        highlightRing.style("opacity", 0);
        hideValue();
      })
      .on("mousemove", function(event) {
        const [, my] = d3.pointer(event);
        crosshair.attr("y1", my).attr("y2", my);

        let closestCat = null;
        let minDist = Infinity;
        for (const cat of sortedCategories) {
          const catY = yScale(cat) + yScale.bandwidth() / 2;
          const dist = Math.abs(my - catY);
          if (dist < minDist) { minDist = dist; closestCat = cat; }
        }

        if (closestCat && minDist < yScale.bandwidth()) {
          const item = sortedData.find(d => d[x] === closestCat);
          if (item) {
            const groupKey = color ? item[color] : "_all";
            const pointX = xScale(item[y]);
            const pointY = yScale(closestCat) + yScale.bandwidth() / 2;

            highlightRing
              .attr("cx", pointX)
              .attr("cy", pointY)
              .attr("stroke", colorScale(groupKey))
              .style("opacity", 1);

            showValue(closestCat, item[y], groupKey);
          }
        } else {
          highlightRing.style("opacity", 0);
        }
      })
      .on("click", function(event) {
        const [, my] = d3.pointer(event);
        let closestCat = null;
        let minDist = Infinity;
        for (const cat of sortedCategories) {
          const catY = yScale(cat) + yScale.bandwidth() / 2;
          const dist = Math.abs(my - catY);
          if (dist < minDist) { minDist = dist; closestCat = cat; }
        }
        if (closestCat && minDist < yScale.bandwidth()) {
          smartToggle(closestCat, categories);
          if (updateLollipopsAll) updateLollipopsAll(false);
        }
      });

  } else {
    // =======================================================================
    // VERTIKAL LOLLIPOP
    // =======================================================================

    const xScaleV = d3.scaleBand()
      .domain(categories)
      .range([axisLeft, autoWidth - marginRight])
      .padding(0.4);

    const yScaleV = d3.scaleLinear()
      .domain([0, valueNice.max])
      .range([height - marginBottom, marginTop]);

    // X-axel (kategorier)
    svg.append("g")
      .attr("transform", `translate(0,${height - marginBottom})`)
      .call(d3.axisBottom(xScaleV).tickSizeOuter(0))
      .call(g => g.select(".domain").attr("stroke", "#1a1a1a"))
      .call(g => g.selectAll(".tick line").remove())
      .call(g => g.selectAll(".tick text")
        .attr("fill", "#1a1a1a")
        .attr("font-size", "13px")
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .attr("transform", categories.length > 6 ? "rotate(-35)" : null)
        .attr("text-anchor", categories.length > 6 ? "end" : "middle")
        .attr("dy", categories.length > 6 ? "0.5em" : "0.71em"));

    if (xLabel) {
      svg.append("text")
        .attr("x", axisLeft + (autoWidth - marginRight - axisLeft) / 2)
        .attr("y", height - 8)
        .attr("text-anchor", "middle")
        .attr("class", "graf-axis-label")
        .text(xLabel);
    }

    if (showGrid) {
      const gridGroup = svg.insert("g", ":first-child").attr("class", "grid-lines");
      const gridTicks = valueNice.ticks.length > 6
        ? valueNice.ticks.filter((_, i) => i % 2 === 0)
        : valueNice.ticks;
      gridTicks.forEach(tickVal => {
        gridGroup.append("line")
          .attr("x1", axisLeft)
          .attr("x2", autoWidth - marginRight)
          .attr("y1", yScaleV(tickVal))
          .attr("y2", yScaleV(tickVal))
          .attr("stroke", "#e0e0e0")
          .attr("stroke-width", 1)
          .attr("stroke-dasharray", "12,6");
      });
    }

    svg.append("g")
      .attr("transform", `translate(${axisLeft},0)`)
      .call(d3.axisLeft(yScaleV).tickFormat(currentFormatY).tickValues(valueNice.ticks))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").remove())
      .call(g => g.selectAll(".tick text")
        .attr("x", -8)
        .attr("text-anchor", "end")
        .attr("fill", "#666")
        .attr("font-size", "12px")
        .attr("font-family", "'IBM Plex Sans', sans-serif"));

    if (yLabel) {
      svg.append("text")
        .attr("x", axisLeft + 4)
        .attr("y", marginTop - 10)
        .attr("text-anchor", "start")
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .attr("font-size", "13px")
        .attr("fill", "#1a1a1a")
        .text(yLabel);
    }

    const lollipopsGroup = svg.append("g").attr("class", "lollipops-group");

    function updateLollipops() {
      lollipopsGroup.selectAll("*").remove();

      const displayData = time ? getDataForTime(currentTime) : currentData;

      displayData.forEach(d => {
        const groupKey = color ? d[color] : "_all";
        const barColor = getCategoryColor(d[x], groupKey);

        lollipopsGroup.append("line")
          .attr("x1", xScaleV(d[x]) + xScaleV.bandwidth() / 2)
          .attr("x2", xScaleV(d[x]) + xScaleV.bandwidth() / 2)
          .attr("y1", yScaleV(0))
          .attr("y2", yScaleV(d[y]))
          .attr("stroke", barColor)
          .attr("stroke-width", lineWidth);

        lollipopsGroup.append("circle")
          .attr("data-category", d[x])
          .attr("cx", xScaleV(d[x]) + xScaleV.bandwidth() / 2)
          .attr("cy", yScaleV(d[y]))
          .attr("r", pointRadius)
          .attr("fill", barColor)
          .attr("stroke", "#fff")
          .attr("stroke-width", 2)
          .style("cursor", "pointer")
          .on("mouseenter", function() {
            d3.select(this).attr("r", pointRadius + 2);
            showValue(d[x], d[y], groupKey);
          })
          .on("mouseleave", function() {
            d3.select(this).attr("r", pointRadius);
            hideValue();
          })
          .on("click", function() {
            smartToggle(d[x], categories);
            updateLollipops();
          });
      });

      if (selectorCtrl) selectorCtrl.update();
    }

    updateLollipopsAll = updateLollipops;
    updateLollipops();

    // Panel hover → chart highlight
    if (selectorCtrl) {
      const panelGrid = selectorCtrl.element.select(".graf-selector-grid");
      panelGrid.node().addEventListener("mouseover", (event) => {
        const opt = event.target.closest(".graf-selector-option");
        if (!opt) {
          lollipopsGroup.selectAll("circle[data-category]").attr("r", pointRadius).attr("stroke", "#fff").attr("stroke-width", 2);
          hideValue();
          return;
        }
        const catName = opt.querySelector(".opt-name")?.textContent;
        if (catName) {
          lollipopsGroup.selectAll("circle[data-category]").each(function() {
            const el = d3.select(this);
            if (el.attr("data-category") === catName) {
              el.attr("r", pointRadius + 3).attr("stroke", "#1a1a1a").attr("stroke-width", 2);
            } else {
              el.attr("r", pointRadius).attr("stroke", "#fff").attr("stroke-width", 2);
            }
          });
          const displayData = time ? getDataForTime(currentTime) : currentData;
          const item = displayData.find(d => d[x] === catName);
          if (item) {
            const gk = color ? item[color] : "_all";
            showValue(catName, item[y], gk);
          }
        }
      });
      panelGrid.node().addEventListener("mouseout", (event) => {
        const related = event.relatedTarget;
        if (related && panelGrid.node().contains(related)) return;
        lollipopsGroup.selectAll("circle[data-category]").attr("r", pointRadius).attr("stroke", "#fff").attr("stroke-width", 2);
        hideValue();
      });
    }

    // Crosshair (vertikal)
    const crosshair = svg.append("line")
      .attr("class", "crosshair")
      .attr("y1", marginTop)
      .attr("y2", height - marginBottom)
      .attr("stroke", "#bbb")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3")
      .style("opacity", 0)
      .style("pointer-events", "none");

    const highlightRing = svg.append("circle")
      .attr("class", "highlight-ring")
      .attr("r", pointRadius + 3)
      .attr("fill", "none")
      .attr("stroke", "#1a1a1a")
      .attr("stroke-width", 2)
      .style("opacity", 0)
      .style("pointer-events", "none");

    svg.append("rect")
      .attr("class", "overlay")
      .attr("x", axisLeft)
      .attr("y", marginTop)
      .attr("width", autoWidth - marginRight - axisLeft)
      .attr("height", height - marginTop - marginBottom)
      .attr("fill", "transparent")
      .style("cursor", "default")
      .on("mouseenter", () => crosshair.style("opacity", 1))
      .on("mouseleave", () => {
        crosshair.style("opacity", 0);
        highlightRing.style("opacity", 0);
        hideValue();
      })
      .on("mousemove", function(event) {
        const [mx] = d3.pointer(event);
        crosshair.attr("x1", mx).attr("x2", mx);

        let closestCat = null;
        let minDist = Infinity;
        for (const cat of categories) {
          const catX = xScaleV(cat) + xScaleV.bandwidth() / 2;
          const dist = Math.abs(mx - catX);
          if (dist < minDist) { minDist = dist; closestCat = cat; }
        }

        if (closestCat && minDist < xScaleV.bandwidth()) {
          const displayData = time ? getDataForTime(currentTime) : currentData;
          const item = displayData.find(d => d[x] === closestCat);
          if (item) {
            const groupKey = color ? item[color] : "_all";
            const pointX = xScaleV(closestCat) + xScaleV.bandwidth() / 2;
            const pointY = yScaleV(item[y]);

            highlightRing
              .attr("cx", pointX)
              .attr("cy", pointY)
              .attr("stroke", colorScale(groupKey))
              .style("opacity", 1);

            showValue(closestCat, item[y], groupKey);
          }
        } else {
          highlightRing.style("opacity", 0);
        }
      })
      .on("click", function(event) {
        const [mx] = d3.pointer(event);
        let closestCat = null;
        let minDist = Infinity;
        for (const cat of categories) {
          const catX = xScaleV(cat) + xScaleV.bandwidth() / 2;
          const dist = Math.abs(mx - catX);
          if (dist < minDist) { minDist = dist; closestCat = cat; }
        }
        if (closestCat && minDist < xScaleV.bandwidth()) {
          smartToggle(closestCat, categories);
          if (updateLollipopsAll) updateLollipopsAll();
        }
      });
  }

  // Legend om color finns
  if (color && groups.length > 1 && groups[0] !== "_all" && !interactive) {
    const labelFontSize = 13;
    const legend = svg.append("g")
      .attr("transform", `translate(${autoWidth - marginRight + 15}, ${marginTop + 15})`);

    groups.forEach((group, i) => {
      const g = legend.append("g")
        .attr("transform", `translate(0, ${i * 22})`);

      g.append("circle")
        .attr("cx", 0)
        .attr("cy", 0)
        .attr("r", 5)
        .attr("fill", colorScale(group));

      g.append("text")
        .attr("x", 12)
        .attr("y", 0)
        .attr("dy", "0.35em")
        .attr("font-size", `${labelFontSize}px`)
        .attr("font-family", "'IBM Plex Sans', sans-serif")
        .attr("font-weight", 600)
        .attr("fill", colorScale(group))
        .text(group);
    });
  }

  // Caption
  if (caption) {
    container.append("div")
      .attr("class", "graf-caption")
      .text(caption);
  }

  // Export-knapp och logga
  addExportButton(container, svg.node(), {
    title,
    subtitle,
    caption,
    width: autoWidth,
    height: chartHeight,
    altText,
    info,
    logo
  });

  return container.node();
}
