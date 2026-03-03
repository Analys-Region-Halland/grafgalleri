// =============================================================================
// KARTA - Kartkomponent för Sveriges kommuner och län
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3/+esm";
import { addExportButton } from "./exportSvg.js";
import { createFilterState, createSelectorPanel } from "./filterUtils.js";

export function karta(geodata, {
  // Datalänkning (optional choropleth)
  data = null,
  id = "KnKod",
  dataId = null,
  value = null,

  // Kartlager
  layer = "kommuner",
  boundaries = "lan",

  // Dimensioner
  width = null,
  height = 700,

  // Text
  title = null,
  subtitle = null,
  caption = null,
  label = "KnNamn",

  // Färger
  colorScheme = "greens",
  colorSteps = 5,
  colors = null,
  missingColor = "#e8e8e8",
  fillColor = "#f8f6f3",

  // Format
  formatValue = d => d.toLocaleString("sv-SE"),
  unit = "",

  // Interaktion
  interactive = false,
  filter = null,
  highlight = null,

  // Zoom
  zoomTo = null,
  zoomPadding = 1.8,

  // Tätorter
  places = null,

  // Infrastrukturlager (TopoJSON-objekt)
  roads = null,
  railways = null,
  urbanAreas = null,
  urbanLabel = "tatort",
  urbanPop = "bef",
  urbanMinPop = 10000,

  // Standard
  altText = null,
  info = null,
  logo = null
} = {}) {

  const autoWidth = width || 780;

  // ============================================================================
  // GEODATA - Extrahera features och mesh
  // ============================================================================
  const features = topojson.feature(geodata, geodata.objects[layer]).features;
  // Länsgränser: använd separat lager om det finns, annars derivera från kommuner
  const boundaryMesh = (() => {
    if (boundaries && geodata.objects[boundaries]) {
      return topojson.mesh(geodata, geodata.objects[boundaries], (a, b) => a !== b);
    }
    // Derivera från kommun-lagret via KnKod-prefix (perfekt alignment)
    return topojson.mesh(geodata, geodata.objects[layer], (a, b) => {
      return a !== b &&
        a.properties.KnKod && b.properties.KnKod &&
        a.properties.KnKod.slice(0, 2) !== b.properties.KnKod.slice(0, 2);
    });
  })();
  const outerMesh = topojson.mesh(geodata, geodata.objects[layer], (a, b) => a === b);

  // Intern mesh (kommun-gränser, tunnare)
  const innerMesh = topojson.mesh(geodata, geodata.objects[layer], (a, b) => a !== b);

  // Infrastrukturlager
  const roadFeatures = roads && geodata.objects[roads]
    ? topojson.feature(geodata, geodata.objects[roads]).features : [];
  const railwayFeatures = railways && geodata.objects[railways]
    ? topojson.feature(geodata, geodata.objects[railways]).features : [];
  const urbanFeatures = urbanAreas && geodata.objects[urbanAreas]
    ? topojson.feature(geodata, geodata.objects[urbanAreas]).features : [];

  // ============================================================================
  // DATALÄNKNING (choropleth)
  // ============================================================================
  const dataKey = dataId || id;
  let dataMap = new Map();
  if (data && value) {
    for (const d of data) {
      dataMap.set(String(d[dataKey]), d[value]);
    }
  }
  const hasChoropleth = data && value && dataMap.size > 0;

  // Färgskala för choropleth
  let colorScale = null;
  if (hasChoropleth) {
    const values = [...dataMap.values()].filter(v => v != null && !isNaN(v));
    const extent = d3.extent(values);

    const schemeMap = {
      greens: d3.interpolateGreens,
      blues: d3.interpolateBlues,
      oranges: d3.interpolateOranges,
      reds: d3.interpolateReds,
      purples: d3.interpolatePurples,
      diverging: d3.interpolateRdYlGn
    };

    if (colors) {
      colorScale = d3.scaleQuantize().domain(extent).range(colors);
    } else {
      const interpolator = schemeMap[colorScheme] || d3.interpolateGreens;
      const steps = d3.range(colorSteps).map(i => interpolator(0.15 + (i / (colorSteps - 1)) * 0.75));
      colorScale = d3.scaleQuantize().domain(extent).range(steps);
    }
  }

  // ============================================================================
  // HIGHLIGHT-LOGIK
  // ============================================================================
  // Bygg en grupp-mapping: kommun → län via KnKod prefix
  const kommunLänMap = new Map();
  if (geodata.objects.lan) {
    // Separat län-lager: hämta namn därifrån
    const länNames = new Map();
    for (const f of topojson.feature(geodata, geodata.objects.lan).features) {
      länNames.set(f.properties.LnKod, f.properties.LnNamn);
    }
    for (const f of features) {
      const lnKod = f.properties.KnKod ? f.properties.KnKod.slice(0, 2) : null;
      kommunLänMap.set(f.properties[label], lnKod ? (länNames.get(lnKod) || lnKod) : null);
    }
  } else {
    // Hämta län-namn direkt från kommun-properties (LnNamn-attribut)
    for (const f of features) {
      kommunLänMap.set(f.properties[label], f.properties.LnNamn || null);
    }
  }

  // Bygg data-array för filterState
  const filterData = features.map(f => ({
    [label]: f.properties[label],
    group: kommunLänMap.get(f.properties[label]) || "Övrigt"
  }));

  const allItems = features.map(f => f.properties[label]);
  const highlightColors = ["#00664D", "#004990", "#FF7E00", "#433C9D", "#2DB8F6", "#A51300"];

  const filterState = createFilterState(filterData, {
    itemField: label,
    groupField: "group",
    filter,
    highlight
  });

  const isHighlighted = (f) => filterState.isHighlighted(f.properties[label]);

  // Färg för en feature
  const mutedColor = "#e6e1da";
  const highlightColor = fillColor;

  const groupColorScale = d3.scaleOrdinal()
    .domain([...new Set(filterData.map(d => d.group))])
    .range(highlightColors);

  function getFill(f) {
    if (hasChoropleth) {
      const val = dataMap.get(String(f.properties[id]));
      if (val == null || isNaN(val)) return missingColor;
      return colorScale(val);
    }
    // Highlight-läge
    if (highlight) {
      return isHighlighted(f) ? highlightColor : mutedColor;
    }
    return fillColor;
  }

  // ============================================================================
  // CONTAINER + HEADER
  // ============================================================================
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

  // ============================================================================
  // INTERAKTIV VÄLJARE
  // ============================================================================
  let selectorCtrl = null;

  if (interactive && filterState) {
    selectorCtrl = createSelectorPanel(header, {
      filterState,
      allItems,
      colorScale: groupColorScale,
      triggerText: "Välj kommuner \u203a",
      onUpdate: () => updateChart(),
      onItemHover: (item) => {
        const feat = features.find(f => f.properties[label] === item);
        if (feat) highlightFeature(feat, true);
      },
      onItemLeave: (item) => {
        const feat = features.find(f => f.properties[label] === item);
        if (feat) highlightFeature(feat, false);
      }
    });
  }

  // ============================================================================
  // VÄRDE-DISPLAY
  // ============================================================================
  const valueDisplay = container.append("div")
    .attr("class", "graf-value-display")
    .html("<span style='opacity:0.35'>Peka på kartan</span>");

  // ============================================================================
  // SVG + PROJEKTION
  // ============================================================================
  const svgContainer = container.append("div")
    .attr("class", "graf-svg-container");

  // Beräkna kartans höjd exkl. legend
  const legendHeight = hasChoropleth ? 50 : 0;
  const mapHeight = height - legendHeight;

  const svg = svgContainer.append("svg")
    .attr("viewBox", `0 0 ${autoWidth} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("class", "graf-svg");

  // Projektion: SWEREF99 TM → skärm (reflektera Y, anpassa till storlek)
  const margin = { top: 10, right: 10, bottom: 10 + legendHeight, left: 10 };
  const projection = d3.geoIdentity()
    .reflectY(true)
    .fitSize(
      [autoWidth - margin.left - margin.right, mapHeight - margin.top - margin.bottom],
      topojson.feature(geodata, geodata.objects[layer])
    );

  const path = d3.geoPath(projection);

  // Clip-rect + SVG-filter (unikt ID per instans)
  const instId = Math.random().toString(36).slice(2, 8);
  const clipId = `map-clip-${instId}`;
  const defs = svg.append("defs");

  defs.append("clipPath")
    .attr("id", clipId)
    .append("rect")
    .attr("x", 0).attr("y", 0)
    .attr("width", autoWidth)
    .attr("height", mapHeight);

  // Drop shadow för yttre gräns
  const shadowFilter = defs.append("filter")
    .attr("id", `map-shadow-${instId}`)
    .attr("x", "-5%").attr("y", "-5%")
    .attr("width", "110%").attr("height", "110%");
  shadowFilter.append("feDropShadow")
    .attr("dx", 0).attr("dy", 1).attr("stdDeviation", 2.5)
    .attr("flood-color", "#000").attr("flood-opacity", 0.1);

  // Kartgrupp med clip
  const mapGroup = svg.append("g")
    .attr("clip-path", `url(#${clipId})`)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // ============================================================================
  // TÄTORTER - centroider från riktiga tätortsgeometrier eller punkt-array
  // ============================================================================
  let resolvedPlaces = [];
  if (places) {
    // Bestäm om places är TopoJSON (har .objects) eller enkel array
    let placeList;
    if (places.type === "Topology" && places.objects) {
      const objName = Object.keys(places.objects)[0];
      const placeFeatures = topojson.feature(places, places.objects[objName]).features;
      // Beräkna centroid från varje tätortspolygon via samma projektion
      placeList = placeFeatures.map(f => {
        const [cx, cy] = path.centroid(f);
        return {
          name: f.properties.name,
          population: f.properties.population || 0,
          kommun: f.properties.kommun,
          lan: f.properties.lan,
          _cx: cx, _cy: cy
        };
      }).filter(p => !isNaN(p._cx) && !isNaN(p._cy));
    } else if (Array.isArray(places)) {
      // Gammal format: enkel array med { name, population, kommun? }
      placeList = places.map(p => {
        const kommun = p.kommun || p.name;
        const feature = features.find(f => f.properties[label] === kommun);
        if (!feature) return null;
        const [cx, cy] = path.centroid(feature);
        if (isNaN(cx) || isNaN(cy)) return null;
        return { name: p.name, population: p.population || 0, kommun, _cx: cx, _cy: cy };
      }).filter(Boolean);
    } else {
      placeList = [];
    }

    for (const p of placeList) {
      const tier = p.tier || (
        p.population >= 200000 ? 1 :
        p.population >= 50000 ? 2 :
        p.population >= 15000 ? 3 : 4
      );

      const isHl = highlight
        ? highlight.includes(p.kommun || p.name) || highlight.includes(p.name)
        : false;

      resolvedPlaces.push({
        name: p.name,
        population: p.population,
        cx: p._cx, cy: p._cy, tier,
        isHl
      });
    }

    // Sortera: minst population först (ritas först = under)
    resolvedPlaces.sort((a, b) => a.population - b.population);

    // Proportionell radieskala (area ∝ befolkning), capped vid 250k
    const maxPop = 250000;
    const radiusScale = d3.scaleSqrt()
      .domain([0, maxPop])
      .range([0.8, 22]);

    for (const p of resolvedPlaces) {
      p.radius = radiusScale(Math.min(p.population, maxPop));
    }
  }

  // Auto-generera tätortscirklar från urbanAreas om places ej angivet
  if (resolvedPlaces.length === 0 && urbanFeatures.length > 0) {
    for (const f of urbanFeatures) {
      const pop = f.properties[urbanPop] || 0;
      if (pop < urbanMinPop) continue;
      const [cx, cy] = path.centroid(f);
      if (isNaN(cx) || isNaN(cy)) continue;
      const name = f.properties[urbanLabel] || "";
      const kommun = f.properties.kommunnamn || name;
      const tier = pop >= 200000 ? 1 : pop >= 50000 ? 2 : pop >= 15000 ? 3 : 4;
      const isHl = highlight
        ? highlight.includes(kommun) || highlight.includes(name)
        : false;

      resolvedPlaces.push({ name, population: pop, cx, cy, tier, isHl });
    }
    resolvedPlaces.sort((a, b) => a.population - b.population);
    const maxPop = 250000;
    const radiusScale = d3.scaleSqrt().domain([0, maxPop]).range([0.8, 22]);
    for (const p of resolvedPlaces) {
      p.radius = radiusScale(Math.min(p.population, maxPop));
    }
  }

  let currentK = 1;

  function isPlaceVisible(p, k) {
    if (p.isHl) return true;
    if (p.radius >= 8) return true;
    if (p.radius >= 4) return k >= 1.3;
    if (p.radius >= 2) return k >= 2.5;
    return k >= 4;
  }

  // ============================================================================
  // ZOOM
  // ============================================================================
  // Resolva vilka features att zooma till
  const resolvedZoomTo = zoomTo === true ? highlight : zoomTo;
  const zoomFeatures = resolvedZoomTo
    ? features.filter(f => resolvedZoomTo.includes(f.properties[label]))
    : null;

  // Beräkna zoom-transform för en uppsättning features
  function computeZoomTransform(targetFeatures, padding) {
    const collection = { type: "FeatureCollection", features: targetFeatures };
    const [[x0, y0], [x1, y1]] = path.bounds(collection);
    const bw = x1 - x0;
    const bh = y1 - y0;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    const scale = Math.min(
      (autoWidth) / (bw * padding),
      (mapHeight) / (bh * padding)
    );

    const tx = autoWidth / 2 - cx * scale;
    const ty = mapHeight / 2 - cy * scale;

    return d3.zoomIdentity.translate(tx, ty).scale(scale);
  }

  const identityTransform = d3.zoomIdentity;
  const zoomedTransform = zoomFeatures && zoomFeatures.length > 0
    ? computeZoomTransform(zoomFeatures, zoomPadding)
    : null;

  let isZoomedIn = !!zoomedTransform;
  let onZoomUpdate = null;

  // D3 zoom behavior
  const zoom = d3.zoom()
    .scaleExtent([1, zoomedTransform ? zoomedTransform.k * 1.5 : 12])
    .on("zoom", (event) => {
      mapGroup.attr("transform", event.transform);
      currentK = event.transform.k;

      // Counter-scale tätorter + styra synlighet
      mapGroup.selectAll(".place-group")
        .attr("transform", d => `translate(${d.cx},${d.cy}) scale(${1/currentK})`)
        .style("opacity", d => isPlaceVisible(d, currentK) ? 1 : 0);

      if (onZoomUpdate) onZoomUpdate(event.transform);
    });

  svg.call(zoom);

  // Sätt initial zoom
  if (zoomedTransform) {
    svg.call(zoom.transform, zoomedTransform);
    currentK = zoomedTransform.k;
  }

  // ============================================================================
  // CONNECTOR-LABELS — vänsterplacering för stora kustnära highlighted orter
  // ============================================================================
  if (zoomedTransform && resolvedPlaces.some(p => p.isHl)) {
    const k0 = zoomedTransform.k;
    const ty0 = zoomedTransform.y;

    // Namngivna kusttätorter får vänster-connector
    const connectorNames = ["Halmstad", "Varberg", "Kungsbacka", "Kungsbacka (GBG)", "Falkenberg"];
    const coastalBig = resolvedPlaces
      .filter(p => connectorNames.includes(p.name))
      .map(p => ({ ...p, _sy: p.cy * k0 + ty0, _ref: p }))
      .sort((a, b) => a._sy - b._sy);

    const minGap = 24;
    let prevY = -Infinity;
    for (const item of coastalBig) {
      let y = item._sy;
      if (y - prevY < minGap) y = prevY + minGap;
      item._ref._labelDir = -1;
      item._ref._labelDy = y - item._sy;
      prevY = y;
    }
  }

  // ============================================================================
  // MINIKARTA (locator inset) - uppe till höger
  // ============================================================================
  if (zoomedTransform) {
    const miniW = 44;
    const fullCollection = topojson.feature(geodata, geodata.objects[layer]);
    const [[bx0, by0], [bx1, by1]] = path.bounds(fullCollection);
    const aspect = (by1 - by0) / (bx1 - bx0);
    const miniH = Math.round(miniW * aspect);

    const miniX = autoWidth - miniW - 14;
    const miniY = 10;

    const miniGroup = svg.append("g")
      .attr("class", "minimap")
      .attr("transform", `translate(${miniX},${miniY})`)
      .style("cursor", "pointer")
      .style("opacity", 1);

    // Bakgrund med ram
    miniGroup.append("rect")
      .attr("x", -3).attr("y", -3)
      .attr("width", miniW + 6)
      .attr("height", miniH + 6)
      .attr("fill", "#fff")
      .attr("stroke", "#ccc")
      .attr("stroke-width", 1);

    // Mini-projektion
    const miniProjection = d3.geoIdentity()
      .reflectY(true)
      .fitSize([miniW, miniH], fullCollection);
    const miniPath = d3.geoPath(miniProjection);

    // Rita alla kommuner (ljus fyllning)
    miniGroup.selectAll(".mini-feature")
      .data(features)
      .join("path")
      .attr("d", miniPath)
      .attr("fill", d => {
        if (zoomFeatures && zoomFeatures.includes(d)) return highlightColor;
        return "#e8e8e8";
      })
      .attr("stroke", "none");

    // Kontur
    miniGroup.append("path")
      .datum(outerMesh)
      .attr("d", miniPath)
      .attr("fill", "none")
      .attr("stroke", "#999")
      .attr("stroke-width", 0.5);

    // Viewport-rektangel
    const miniViewport = miniGroup.append("rect")
      .attr("class", "mini-viewport")
      .attr("fill", "rgba(230, 57, 70, 0.08)")
      .attr("stroke", "#E63946")
      .attr("stroke-width", 1.5)
      .attr("rx", 1);

    function updateMiniViewport(transform) {
      const { k, x: tx, y: ty } = transform;

      // Synlig region i main projected coords
      const visX0 = -tx / k;
      const visY0 = -ty / k;
      const visW = autoWidth / k;
      const visH = mapHeight / k;

      // Mappa till minikartan
      const scaleX = miniW / (bx1 - bx0);
      const scaleY = miniH / (by1 - by0);

      let rx = (visX0 - bx0) * scaleX;
      let ry = (visY0 - by0) * scaleY;
      let rw = visW * scaleX;
      let rh = visH * scaleY;

      // Clampa till minikartan
      if (rx < 0) { rw += rx; rx = 0; }
      if (ry < 0) { rh += ry; ry = 0; }
      rw = Math.min(rw, miniW - rx);
      rh = Math.min(rh, miniH - ry);

      miniViewport
        .attr("x", rx).attr("y", ry)
        .attr("width", Math.max(0, rw))
        .attr("height", Math.max(0, rh));

      // Fade ut minikartan vid full vy
      const isFullView = k <= 1.05;
      miniGroup.transition().duration(200)
        .style("opacity", isFullView ? 0 : 1)
        .style("pointer-events", isFullView ? "none" : "auto");
    }

    // Klick på minikartan togglar zoom
    miniGroup.on("click", function(event) {
      event.stopPropagation();
      if (isZoomedIn) {
        svg.transition().duration(750).call(zoom.transform, identityTransform);
        isZoomedIn = false;
      } else {
        svg.transition().duration(750).call(zoom.transform, zoomedTransform);
        isZoomedIn = true;
      }
    });

    // Koppla till zoom-eventet
    onZoomUpdate = updateMiniViewport;
    updateMiniViewport(zoomedTransform);
  }

  // ============================================================================
  // VÄGSTYLING (casing-teknik, differentierad per vägklass)
  // ============================================================================
  function getRoadStyle(d) {
    const klass = d.properties?.Fpv_klass || "";
    if (klass.includes("Nationella"))
      return { width: 1.8, color: "#c2560a", opacity: 0.55, label: "Nationella vägar" };
    if (klass.includes("Regionalt viktiga"))
      return { width: 1.1, color: "#c2560a", opacity: 0.35, label: "Regionala vägar" };
    return { width: 0.7, color: "#c2560a", opacity: 0.2, label: "Kompletterande vägar" };
  }

  // ============================================================================
  // FROZEN STATE — klick-highlight för tätorter
  // ============================================================================
  let frozenPlace = null;

  function applyPlaceStyle(el, p, active, cfg) {
    const baseSize = cfg.size + (p._labelDir === -1 ? 1 : 0);
    const hoverSize = baseSize + 2.5;
    el.select("circle")
      .attr("fill", active
        ? (p.isHl ? "rgba(0, 80, 60, 0.7)" : "rgba(26, 26, 26, 0.55)")
        : (p.isHl ? "rgba(0, 80, 60, 0.45)" : "rgba(26, 26, 26, 0.3)"))
      .attr("stroke", active ? "#1a1a1a" : "#fff")
      .attr("stroke-width", active ? 1.5 : (p.radius >= 6 ? 1.2 : 0.8));
    el.selectAll("text")
      .attr("font-size", `${active ? hoverSize : baseSize}px`)
      .attr("font-weight", active ? 700 : cfg.weight);
    el.select(".place-connector")
      .attr("stroke", active ? "#00664D" : "#9a958e")
      .attr("stroke-opacity", active ? 0.7 : 0.5);
  }

  function clearFrozen() {
    if (!frozenPlace) return;
    const prev = frozenPlace;
    frozenPlace = null;
    mapGroup.selectAll(".place-group")
      .filter(d => d === prev)
      .each(function(d) {
        const labelCfg = { 1: { size: 13, weight: 700 }, 2: { size: 11, weight: 600 }, 3: { size: 9, weight: 500 }, 4: { size: 7.5, weight: 400 } };
        applyPlaceStyle(d3.select(this), d, false, labelCfg[d.tier] || labelCfg[4]);
      });
    valueDisplay.html("<span style='opacity:0.35'>Peka p\u00e5 kartan</span>");
  }

  // ============================================================================
  // RITA KARTAN
  // ============================================================================
  function updateChart() {
    mapGroup.selectAll("*").remove();

    // 1. Bakgrund (vatten / omgivning) — klick rensar frozen
    mapGroup.append("rect")
      .attr("class", "map-background")
      .attr("x", -margin.left).attr("y", -margin.top)
      .attr("width", autoWidth).attr("height", mapHeight)
      .attr("fill", "#eef1f6")
      .style("cursor", "default")
      .on("click", () => clearFrozen());

    // 2. Kommun-polygoner (fyllning, ingen stroke)
    mapGroup.selectAll(".kommun-path")
      .data(features)
      .join("path")
      .attr("class", "kommun-path")
      .attr("d", path)
      .attr("fill", d => getFill(d))
      .attr("stroke", "none")
      .style("cursor", "pointer")
      .on("mouseenter", function(event, d) { highlightFeature(d, true); })
      .on("mouseleave", function(event, d) { highlightFeature(d, false); })
      .on("click", () => clearFrozen());

    // 3. Tätortspolygoner (hoverable — namn, befolkning, kommun)
    if (urbanFeatures.length > 0) {
      mapGroup.selectAll(".urban-path")
        .data(urbanFeatures)
        .join("path")
        .attr("class", "urban-path")
        .attr("d", path)
        .attr("fill", "rgba(140, 120, 90, 0.18)")
        .attr("stroke", "none")
        .style("cursor", "pointer")
        .on("mouseenter", function(event, d) {
          d3.select(this).attr("fill", "rgba(140, 120, 90, 0.35)");
          const name = d.properties[urbanLabel] || "";
          const pop = d.properties[urbanPop] || 0;
          const kommun = d.properties.kommunnamn || "";
          const popStr = pop.toLocaleString("sv-SE");
          valueDisplay.html(
            `<b>${name}</b> <span style="opacity:0.35;margin:0 4px">│</span> ${popStr} inv.` +
            (kommun ? ` <span style="opacity:0.35;margin:0 4px">│</span> <span style="opacity:0.5">${kommun}</span>` : "")
          );
        })
        .on("mouseleave", function() {
          d3.select(this).attr("fill", "rgba(140, 120, 90, 0.18)");
          valueDisplay.html("<span style='opacity:0.35'>Peka på kartan</span>");
        });
    }

    // 4. Kommun-gränser (tunnast, subtil)
    mapGroup.append("path")
      .datum(innerMesh)
      .attr("class", "kommun-boundary")
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", "#c8c4be")
      .attr("stroke-width", 0.3)
      .attr("stroke-opacity", 0.5)
      .attr("vector-effect", "non-scaling-stroke")
      .style("pointer-events", "none");

    // 5. Vägnät — synliga linjer + breda osynliga hit-areas
    if (roadFeatures.length > 0) {
      // Synliga vägar (ingen pointer-events)
      mapGroup.selectAll(".road-path")
        .data(roadFeatures)
        .join("path")
        .attr("class", "road-path")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", d => getRoadStyle(d).color)
        .attr("stroke-width", d => getRoadStyle(d).width)
        .attr("stroke-opacity", d => getRoadStyle(d).opacity)
        .attr("stroke-linecap", "round")
        .attr("stroke-linejoin", "round")
        .attr("vector-effect", "non-scaling-stroke")
        .style("pointer-events", "none");

      // Osynliga hit-areas (breda, fångar muspekaren)
      mapGroup.selectAll(".road-hit")
        .data(roadFeatures)
        .join("path")
        .attr("class", "road-hit")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "transparent")
        .attr("stroke-width", 14)
        .attr("stroke-linecap", "round")
        .attr("stroke-linejoin", "round")
        .attr("vector-effect", "non-scaling-stroke")
        .style("cursor", "pointer")
        .on("mouseenter", function(event, d) {
          mapGroup.selectAll(".road-path")
            .filter(r => r === d)
            .attr("stroke-opacity", 0.85)
            .attr("stroke-width", d => getRoadStyle(d).width + 2);
          const name = d.properties?.Vagnamn;
          const klassLabel = getRoadStyle(d).label;
          if (name) {
            valueDisplay.html(
              `<b>${name}</b> <span style="opacity:0.35;margin:0 4px">\u2502</span> <span style="opacity:0.5">${klassLabel}</span>`
            );
          } else {
            valueDisplay.html(`<b>${klassLabel}</b>`);
          }
        })
        .on("mouseleave", function(event, d) {
          mapGroup.selectAll(".road-path")
            .filter(r => r === d)
            .attr("stroke-opacity", d => getRoadStyle(d).opacity)
            .attr("stroke-width", d => getRoadStyle(d).width);
          valueDisplay.html("<span style='opacity:0.35'>Peka p\u00e5 kartan</span>");
        });
    }

    // 6. Järnväg — korssyll-teknik (räls + syllmarkeringar) + hit-areas
    if (railwayFeatures.length > 0) {
      // Lager 1: räls (tunn solid linje)
      mapGroup.selectAll(".railway-rail")
        .data(railwayFeatures)
        .join("path")
        .attr("class", "railway-rail")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "#2c2826")
        .attr("stroke-width", 1.0)
        .attr("stroke-opacity", 0.4)
        .attr("vector-effect", "non-scaling-stroke")
        .style("pointer-events", "none");

      // Lager 2: syllmarkeringar (korta breda streck med mellanrum)
      mapGroup.selectAll(".railway-ties")
        .data(railwayFeatures)
        .join("path")
        .attr("class", "railway-ties")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "#2c2826")
        .attr("stroke-width", 3.5)
        .attr("stroke-opacity", 0.25)
        .attr("stroke-dasharray", "1.5,7")
        .attr("vector-effect", "non-scaling-stroke")
        .style("pointer-events", "none");

      // Osynliga hit-areas
      mapGroup.selectAll(".railway-hit")
        .data(railwayFeatures)
        .join("path")
        .attr("class", "railway-hit")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "transparent")
        .attr("stroke-width", 14)
        .attr("stroke-linecap", "round")
        .attr("vector-effect", "non-scaling-stroke")
        .style("cursor", "pointer")
        .on("mouseenter", function(event, d) {
          mapGroup.selectAll(".railway-rail")
            .filter(r => r === d)
            .attr("stroke-opacity", 0.7)
            .attr("stroke-width", 1.4);
          mapGroup.selectAll(".railway-ties")
            .filter(r => r === d)
            .attr("stroke-opacity", 0.5)
            .attr("stroke-width", 5);
          const name = d.properties?.Straknamn || "J\u00e4rnv\u00e4g";
          valueDisplay.html(
            `<b>${name}</b> <span style="opacity:0.35;margin:0 4px">\u2502</span> J\u00e4rnv\u00e4g`
          );
        })
        .on("mouseleave", function(event, d) {
          mapGroup.selectAll(".railway-rail")
            .filter(r => r === d)
            .attr("stroke-opacity", 0.4)
            .attr("stroke-width", 1.0);
          mapGroup.selectAll(".railway-ties")
            .filter(r => r === d)
            .attr("stroke-opacity", 0.25)
            .attr("stroke-width", 3.5);
          valueDisplay.html("<span style='opacity:0.35'>Peka p\u00e5 kartan</span>");
        });
    }

    // 7. Län-gränser (medium)
    if (boundaryMesh) {
      mapGroup.append("path")
        .datum(boundaryMesh)
        .attr("class", "lan-boundary")
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "#6b6560")
        .attr("stroke-width", 1.0)
        .attr("stroke-opacity", 0.6)
        .attr("stroke-linejoin", "round")
        .attr("vector-effect", "non-scaling-stroke")
        .style("pointer-events", "none");
    }

    // 8. Yttre gräns (stark, med skugga)
    mapGroup.append("path")
      .datum(outerMesh)
      .attr("class", "outer-boundary")
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", "#2c2826")
      .attr("stroke-width", 1.8)
      .attr("stroke-opacity", 0.8)
      .attr("stroke-linejoin", "round")
      .attr("vector-effect", "non-scaling-stroke")
      .style("pointer-events", "none")
      .style("filter", `url(#map-shadow-${instId})`);

    // 9. Hover-overlay
    mapGroup.append("path")
      .attr("class", "hover-overlay")
      .attr("fill", "rgba(0, 0, 0, 0.04)")
      .attr("stroke", "#1a1a1a")
      .attr("stroke-width", 2.5)
      .attr("vector-effect", "non-scaling-stroke")
      .style("pointer-events", "none")
      .style("opacity", 0);

    // 10. Tätorter — cirklar + etiketter (connector-labels för highlighted)
    if (resolvedPlaces.length > 0) {
      const k = currentK;
      const placesLayer = mapGroup.append("g").attr("class", "places-layer");

      const labelCfg = {
        1: { size: 13, weight: 700, halo: 4 },
        2: { size: 11, weight: 600, halo: 3.5 },
        3: { size: 9,  weight: 500, halo: 3 },
        4: { size: 7.5, weight: 400, halo: 2.5 }
      };

      for (const p of resolvedPlaces) {
        const g = placesLayer.append("g")
          .attr("class", "place-group")
          .datum(p)
          .attr("transform", `translate(${p.cx},${p.cy}) scale(${1/k})`)
          .style("opacity", isPlaceVisible(p, k) ? 1 : 0);

        g.append("circle")
          .attr("r", p.radius)
          .attr("fill", p.isHl ? "rgba(0, 80, 60, 0.45)" : "rgba(26, 26, 26, 0.3)")
          .attr("stroke", "#fff")
          .attr("stroke-width", p.radius >= 6 ? 1.2 : 0.8)
          .style("cursor", "pointer");

        const cfg = labelCfg[p.tier] || labelCfg[4];

        // Connector-label för stora kusttätorter (vänsterplacerade)
        if (p._labelDir === -1) {
          const dy = p._labelDy || 0;
          const connLen = 35 + p.radius;
          const labelX = -connLen;

          // Connector-linje (tunn, subtil)
          g.append("line")
            .attr("class", "place-connector")
            .attr("x1", -(p.radius + 2))
            .attr("y1", 0)
            .attr("x2", labelX)
            .attr("y2", dy)
            .attr("stroke", "#9a958e")
            .attr("stroke-width", 0.8)
            .attr("stroke-opacity", 0.5);

          // Etikett vid connector-ände
          g.append("text")
            .attr("class", "place-connector-label")
            .attr("x", labelX - 4)
            .attr("y", dy)
            .attr("dy", "0.35em")
            .attr("text-anchor", "end")
            .attr("font-family", "'IBM Plex Sans', system-ui, sans-serif")
            .attr("font-size", `${cfg.size + 1}px`)
            .attr("font-weight", cfg.weight)
            .attr("fill", "#2c2826")
            .attr("stroke", "rgba(255,255,255,0.88)")
            .attr("stroke-width", cfg.halo + 0.5)
            .attr("stroke-linejoin", "round")
            .attr("paint-order", "stroke")
            .style("cursor", "pointer")
            .text(p.name);

        } else {
          // Enkel högerställd etikett (icke-highlighted)
          g.append("text")
            .attr("x", p.radius + 3)
            .attr("dy", "0.35em")
            .attr("font-family", "'IBM Plex Sans', system-ui, sans-serif")
            .attr("font-size", `${cfg.size}px`)
            .attr("font-weight", cfg.weight)
            .attr("fill", "#2c2826")
            .attr("stroke", "rgba(255,255,255,0.85)")
            .attr("stroke-width", cfg.halo)
            .attr("stroke-linejoin", "round")
            .attr("paint-order", "stroke")
            .style("pointer-events", "none")
            .text(p.name);
        }

        // Hover + klick-freeze
        function showPlaceInfo() {
          const pop = p.population.toLocaleString("sv-SE");
          valueDisplay.html(
            `<b>${p.name}</b> <span style="opacity:0.35;margin:0 4px">\u2502</span> ${pop} inv.`
          );
        }

        g.on("mouseenter", function() {
            applyPlaceStyle(d3.select(this), p, true, cfg);
            showPlaceInfo();
          })
          .on("mouseleave", function() {
            if (frozenPlace === p) return;
            applyPlaceStyle(d3.select(this), p, false, cfg);
            if (!frozenPlace) {
              valueDisplay.html("<span style='opacity:0.35'>Peka p\u00e5 kartan</span>");
            }
          })
          .on("click", function(event) {
            event.stopPropagation();
            if (frozenPlace === p) {
              clearFrozen();
            } else {
              clearFrozen();
              frozenPlace = p;
              applyPlaceStyle(d3.select(this), p, true, cfg);
              showPlaceInfo();
            }
          });
      }
    }

    // Uppdatera väljaren
    if (selectorCtrl) selectorCtrl.update();
  }

  // ============================================================================
  // HOVER-EFFEKT
  // ============================================================================
  function highlightFeature(f, show) {
    const name = f.properties[label];
    const län = kommunLänMap.get(name);
    const overlay = mapGroup.select(".hover-overlay");

    if (show) {
      overlay
        .datum(f)
        .attr("d", path)
        .style("opacity", 1);

      if (hasChoropleth) {
        const val = dataMap.get(String(f.properties[id]));
        const valText = val != null ? `<b>${formatValue(val)}</b>${unit ? " " + unit : ""}` : "<span style='opacity:0.5'>Uppgift saknas</span>";
        valueDisplay.html(`<span style="display:inline-flex;align-items:center;justify-content:center;width:100%"><b style="margin-right:6px">${name}</b><span style="opacity:0.2;margin-right:6px">│</span>${valText}</span>`);
      } else {
        const länText = län ? ` <span style="opacity:0.4;margin:0 4px">│</span> <span style="opacity:0.5">${län}</span>` : "";
        valueDisplay.html(`<b>${name}</b>${länText}`);
      }
    } else {
      overlay.style("opacity", 0);
      valueDisplay.html("<span style='opacity:0.35'>Peka på kartan</span>");
    }
  }

  // Initial rendering
  updateChart();

  // ============================================================================
  // KARTLEGEND (infrastruktur + tätorter)
  // ============================================================================
  if (roadFeatures.length > 0 || railwayFeatures.length > 0 || resolvedPlaces.length > 0) {
    const items = [];

    if (highlight) {
      items.push({ type: "swatch", label: "Halland", fill: fillColor });
      items.push({ type: "swatch", label: "Övriga kommuner", fill: mutedColor });
    }

    if (roadFeatures.length > 0) {
      items.push({ type: "heading", label: "Vägar" });
      items.push({ type: "road", label: "Nationella", klass: "Nationella" });
      items.push({ type: "road", label: "Regionala", klass: "Regionalt viktiga" });
      items.push({ type: "road", label: "Kompletterande", klass: "Kompletterande" });
    }

    if (railwayFeatures.length > 0) {
      items.push({ type: "railway", label: "Järnväg" });
    }

    if (resolvedPlaces.length > 0) {
      items.push({ type: "heading", label: "Tätorter" });
      items.push({ type: "circle", label: "> 50 000 inv.", r: 8 });
      items.push({ type: "circle", label: "10 000\u201350 000", r: 5 });
      items.push({ type: "circle", label: "2 000\u201310 000", r: 3 });
    }

    const lineH = 18;
    const totalH = items.length * lineH + 12;
    const lgX = 14;
    const lgY = mapHeight - totalH - 10;

    const lgGroup = svg.append("g")
      .attr("class", "map-legend")
      .attr("transform", `translate(${lgX},${lgY})`);

    lgGroup.append("rect")
      .attr("x", -8).attr("y", -8)
      .attr("width", 155).attr("height", totalH + 8)
      .attr("rx", 4)
      .attr("fill", "rgba(255,255,255,0.88)")
      .attr("stroke", "#e0ddd8")
      .attr("stroke-width", 0.5);

    items.forEach((item, i) => {
      const row = lgGroup.append("g")
        .attr("transform", `translate(0,${i * lineH})`);

      if (item.type === "boundary") {
        row.append("rect")
          .attr("x", 2).attr("y", 2)
          .attr("width", 22).attr("height", 12).attr("rx", 1)
          .attr("fill", fillColor)
          .attr("stroke", "#1a1a1a").attr("stroke-width", 2.5);
        row.append("text")
          .attr("x", 32).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "10px").attr("font-weight", 600).attr("fill", "#333")
          .text(item.label);
      } else if (item.type === "heading") {
        row.append("text")
          .attr("x", 0).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "8.5px")
          .attr("font-weight", 600)
          .attr("fill", "#999")
          .attr("letter-spacing", "0.08em")
          .text(item.label.toUpperCase());
      } else if (item.type === "road") {
        const s = getRoadStyle({ properties: { Fpv_klass: item.klass } });
        row.append("line")
          .attr("x1", 2).attr("x2", 24).attr("y1", 8).attr("y2", 8)
          .attr("stroke", s.color).attr("stroke-width", s.width)
          .attr("stroke-opacity", s.opacity).attr("stroke-linecap", "round");
        row.append("text")
          .attr("x", 32).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "10px").attr("fill", "#555")
          .text(item.label);
      } else if (item.type === "railway") {
        row.append("line")
          .attr("x1", 2).attr("x2", 24).attr("y1", 8).attr("y2", 8)
          .attr("stroke", "#2c2826").attr("stroke-width", 1.0)
          .attr("stroke-opacity", 0.4);
        row.append("line")
          .attr("x1", 2).attr("x2", 24).attr("y1", 8).attr("y2", 8)
          .attr("stroke", "#2c2826").attr("stroke-width", 3.5)
          .attr("stroke-opacity", 0.25).attr("stroke-dasharray", "1.5,7");
        row.append("text")
          .attr("x", 32).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "10px").attr("fill", "#555")
          .text(item.label);
      } else if (item.type === "circle") {
        row.append("circle")
          .attr("cx", 13).attr("cy", 8).attr("r", item.r)
          .attr("fill", "rgba(26,26,26,0.3)")
          .attr("stroke", "#fff").attr("stroke-width", 0.8);
        row.append("text")
          .attr("x", 32).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "10px").attr("fill", "#555")
          .text(item.label);
      } else if (item.type === "swatch") {
        row.append("rect")
          .attr("x", 2).attr("y", 2)
          .attr("width", 22).attr("height", 12).attr("rx", 2)
          .attr("fill", item.fill)
          .attr("stroke", "#c8c4be").attr("stroke-width", 0.5);
        row.append("text")
          .attr("x", 32).attr("dy", "0.9em")
          .attr("font-family", "'IBM Plex Sans', sans-serif")
          .attr("font-size", "10px").attr("fill", "#555")
          .text(item.label);
      }
    });
  }

  // ============================================================================
  // FÄRGLEGEND (choropleth)
  // ============================================================================
  if (hasChoropleth && colorScale) {
    const legendWidth = Math.min(300, autoWidth * 0.4);
    const legendX = (autoWidth - legendWidth) / 2;
    const legendY = mapHeight + 10;
    const stepWidth = legendWidth / colorScale.range().length;

    const legendGroup = svg.append("g")
      .attr("class", "legend")
      .attr("transform", `translate(${legendX},${legendY})`);

    // Färgrutor
    colorScale.range().forEach((color, i) => {
      legendGroup.append("rect")
        .attr("x", i * stepWidth)
        .attr("y", 0)
        .attr("width", stepWidth)
        .attr("height", 12)
        .attr("fill", color);
    });

    // Tick-värden
    const domain = colorScale.domain();
    const ticks = [domain[0], ...colorScale.thresholds(), domain[1]];
    const tickScale = d3.scaleLinear()
      .domain([domain[0], domain[1]])
      .range([0, legendWidth]);

    legendGroup.selectAll(".legend-tick")
      .data(ticks)
      .join("text")
      .attr("class", "legend-tick")
      .attr("x", d => tickScale(d))
      .attr("y", 26)
      .attr("text-anchor", "middle")
      .attr("font-family", "'IBM Plex Sans', sans-serif")
      .attr("font-size", "10px")
      .attr("fill", "#666")
      .text(d => formatValue(d) + (unit ? " " + unit : ""));
  }

  // ============================================================================
  // CAPTION + EXPORT
  // ============================================================================
  if (caption) {
    container.append("div")
      .attr("class", "graf-caption")
      .text(caption);
  }

  addExportButton(container, svg.node(), {
    title,
    subtitle,
    caption,
    width: autoWidth,
    height,
    altText,
    info,
    logo
  });

  return container.node();
}
