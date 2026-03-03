// ==========================================================================
// app.js — Applikationslogik för grafgalleri
// ==========================================================================
// Grafer hämtas från JS-galleriet (js/*.js).
// Data passeras via window.__APP_DATA__ (satt av OJS i index.qmd).
//
// NYCKELPRINCIP: SCB-kod (`kod`) är primärnyckel genom hela kedjan.
// Regionnamn (`region`) används enbart för display.
// ==========================================================================

// ============ COUNT-UP ANIMATION ============
// Animerar siffror i .val-pos / .val-neg spans vid in-view.
// Hanterar heltal (1 234), procent (+1,2 %), och negativa (−456).

const countedSlides = new Set();

function animateCountUp(slideEl) {
  const idx = slideEl.dataset.slideIdx;
  if (countedSlides.has(idx)) return;
  countedSlides.add(idx);

  // Hitta alla spans med siffror att animera
  const spans = slideEl.querySelectorAll(".val-pos, .val-neg");
  if (!spans.length) {
    // Enkelt bigNumber (kap 0: bara "340 000")
    const plain = slideEl.querySelector(".big-number");
    if (plain && !plain.querySelector(".big-number-row")) {
      const text = plain.textContent.trim();
      const num = parseSwedishNumber(text);
      if (num !== null) animateSpan(plain, num, text);
    }
    return;
  }

  spans.forEach(span => {
    const text = span.textContent.trim();
    const num = parseSwedishNumber(text);
    if (num !== null) animateSpan(span, num, text);
  });
}

function parseSwedishNumber(text) {
  // Ta bort prefix (+/−), suffix (%), mellanslag
  let s = text.replace(/\s/g, "").replace(/\u00a0/g, "");
  const hasPercent = s.includes("%");
  const hasPlus = s.startsWith("+");
  const hasMinus = s.startsWith("−") || s.startsWith("\u2212");
  s = s.replace(/[+−\u2212%]/g, "");
  s = s.replace(",", ".");
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return (hasMinus ? -1 : 1) * n;
}

function animateSpan(el, endVal, originalText) {
  const hasPercent = originalText.includes("%");
  const hasPlus = originalText.startsWith("+");
  const hasMinus = originalText.startsWith("−") || originalText.startsWith("\u2212");
  const hasSign = hasPlus || hasMinus;
  // Räkna decimaler i originaltexten
  const commaIdx = originalText.indexOf(",");
  const decimals = commaIdx >= 0
    ? originalText.replace(/[%\s\u00a0]/g, "").length - commaIdx - 1
    : 0;

  const duration = 1200;
  const startTime = performance.now();
  const ease = t => 1 - Math.pow(1 - t, 4); // easeOutQuart

  function formatNum(n) {
    const abs = Math.abs(n);
    const fixed = abs.toFixed(decimals);
    const [intPart, decPart] = fixed.split(".");
    // Tusenseparator (icke-brytande mellanslag)
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
    let result = "";
    if (hasSign) result += n < 0 ? "\u2212" : "+";
    else if (n < 0) result += "\u2212";
    result += grouped;
    if (decimals > 0) result += "," + decPart;
    if (hasPercent) result += "\u00a0%";
    return result;
  }

  function tick(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const current = endVal * ease(progress);
    el.textContent = formatNum(current);
    if (progress < 1) requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

// ============ DATA ============
let befData = null;
let regMeta = null;
let befKontext = null;
let flyttData = null;

// Härledda strukturer (för intro-sparklines och geo-kort)
let popYears = [];
let popSeries = {};   // nyckel = regionnamn (bara Halland-entiteter, unikt)
let kommunMeta = {};

// ── Geografi-lookup (kod → namn) ────────────────────────────────────────────
// Valbara geografier i appen. Kod är den kanoniska nyckeln.
const GEO = [
  { kod: "13",   region: "Halland" },
  { kod: "1384", region: "Kungsbacka" },
  { kod: "1383", region: "Varberg" },
  { kod: "1380", region: "Halmstad" },
  { kod: "1382", region: "Falkenberg" },
  { kod: "1381", region: "Laholm" },
  { kod: "1315", region: "Hylte" }
];

const GEO_KOD   = Object.fromEntries(GEO.map(g => [g.region, g.kod]));
const GEO_NAMN  = Object.fromEntries(GEO.map(g => [g.kod, g.region]));
const KOMMUNER  = GEO.filter(g => g.kod.length === 4).map(g => g.region);
const ALL_GEO   = GEO.map(g => g.region);

const REGION_COLORS = {
  "Halland": "#00664D", "Kungsbacka": "#005C46", "Varberg": "#008C68",
  "Halmstad": "#00A67C", "Falkenberg": "#4DB399", "Laholm": "#7DCAB5", "Hylte": "#999"
};

const THEMES = [
  { key: "demografi", label: "Demografi", storyLabel: "demografiberättelsen", desc: "Befolkning, förändring och flyttmönster", color: "#00664D",
    tint: "rgba(0, 102, 77, .055)",
    bg: "linear-gradient(135deg,#001a12 0%,#003D2E 40%,#00664D 100%)", chapters: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
  { key: "ekonomi", label: "Ekonomi & arbetsmarknad", storyLabel: "ekonomiberättelsen", desc: "Sysselsättning och näringslivets bredd", color: "#1D4E5F",
    tint: "rgba(20, 60, 110, .05)",
    bg: "linear-gradient(135deg,#0a1520 0%,#153845 40%,#1D4E5F 100%)", chapters: [10, 11], hidden: true }
];

const SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>';
const ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="13" height="13"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';

// Fallback-regionmappning (med kod)
const FALLBACK_REG = [
  { kod: "00", region: "Riket", typ: "riket", lan: null },
  { kod: "13", region: "Halland", typ: "lan", lan: null },
  ...GEO.filter(g => g.kod.length === 4).map(g => ({ kod: g.kod, region: g.region, typ: "kommun", lan: "Halland" }))
];

// ============ DATALADDNING ============
const dataReady = new Promise(resolve => {
  function check() {
    if (window.__APP_DATA__) {
      const d = window.__APP_DATA__;
      befData    = d.demografiTidsserier || null;
      befKontext = d.demografiRegioner   || null;
      regMeta    = d.demografiRegioner   || FALLBACK_REG;
      flyttData  = d.demografiTidsserier || null;
      processData();
      resolve();
    } else {
      setTimeout(check, 50);
    }
  }
  check();
});

function processData() {
  if (befData) {
    // Filtrera via kod för att undvika namnkollisioner (t.ex. Kalmar län / kommun)
    const hallandKod = "13";
    const years = [...new Set(befData.filter(d => d.kod === hallandKod).map(d => d.ar))].sort((a, b) => a - b);
    popYears = years;

    GEO.forEach(g => {
      const series = befData.filter(d => d.kod === g.kod).sort((a, b) => a.ar - b.ar);
      if (!series.length) return;
      const base = series[0].befolkning;
      popSeries[g.region] = series.map(d => Math.round(d.befolkning / base * 1000) / 10);
    });

    GEO.forEach(g => {
      const series = befData.filter(d => d.kod === g.kod).sort((a, b) => a.ar - b.ar);
      if (!series.length) return;
      const latest = series[series.length - 1];
      const fiveAgo = series.find(d => d.ar === latest.ar - 5);
      const change = fiveAgo ? (latest.befolkning - fiveAgo.befolkning) / fiveAgo.befolkning : 0;
      const trend = change > 0.005 ? "up" : change < -0.005 ? "down" : "flat";
      kommunMeta[g.region] = { pop: latest.befolkning.toLocaleString("sv-SE"), trend };
    });
  } else {
    // Fallback (ingen data)
    popYears = [2000,2002,2004,2006,2008,2010,2012,2014,2016,2018,2020,2022];
    popSeries = {
      "Halland": [100,102,103,105,107,109,111,113,115,118,120,124],
      "Kungsbacka": [100,103,106,109,112,115,118,121,124,127,130,133],
      "Varberg": [100,102,104,106,109,111,114,116,119,122,125,128],
      "Halmstad": [100,101,103,105,107,109,112,114,117,119,122,125],
      "Falkenberg": [100,100,101,102,102,103,104,105,106,108,110,112],
      "Laholm": [100,100,100,101,101,102,102,103,103,104,105,106],
      "Hylte": [100,99,99,98,98,97,97,97,96,97,97,98]
    };
    kommunMeta = {
      "Halland": { pop: "340 000", trend: "up" },
      "Kungsbacka": { pop: "84 000", trend: "up" },
      "Varberg": { pop: "67 000", trend: "up" },
      "Halmstad": { pop: "105 000", trend: "up" },
      "Falkenberg": { pop: "46 000", trend: "up" },
      "Laholm": { pop: "26 000", trend: "flat" },
      "Hylte": { pop: "11 000", trend: "down" }
    };
  }
}

// ============ PERSONALISERING ============
function getPopChange(kod) {
  if (befKontext) {
    const me = befKontext.find(d => d.kod === kod);
    return me ? me.tillvaxt_1999 : 0;
  }
  const name = GEO_NAMN[kod] || kod;
  const v = popSeries[name];
  return v ? v[v.length - 1] - 100 : 0;
}

function fmtChange(n) { return (n >= 0 ? "+" : "\u2212") + Math.abs(n) + " %"; }

// ============ KAPITELMODULER ============
let _buildDemografi = null;
let _buildEkonomi = null;

const chaptersReady = Promise.all([
  import("./js/kapitel/demografi/index.js").then(m => { _buildDemografi = m.buildDemografi; }),
  import("./js/kapitel/ekonomi.js").then(m => { _buildEkonomi = m.buildEkonomi; })
]);

function buildChapterCtx() {
  return { befData, befKontext, regMeta, flyttData, empData: null, indData: null };
}

// Kapitelmoduler tar emot kod (inte namn)
function buildChapterData(kod) {
  const ctx = buildChapterCtx();
  return [
    ...(_buildDemografi ? _buildDemografi(kod, ctx) : []),
    ...(_buildEkonomi ? _buildEkonomi(kod, ctx) : [])
  ];
}

// ============ MINI CHARTS ============

// ============ STATE ============
let selectedKommun = null;  // display-namn (för UI)
let selectedKod = null;     // SCB-kod (primärnyckel för data)
let allChapters = [];
let currentView = 'intro';
let storyMode = null;
let storyThemeIdx = -1;
let storyChapters = [];
let slideMap = [];
let renderedSlides = new Set();
let currentSlideIdx = 0;

// ============ INTRO ============
const geoGrid = document.getElementById("geo-grid");
const introStart = document.getElementById("intro-start");

function selectKommun(namn) {
  selectedKommun = namn;
  selectedKod = GEO_KOD[namn] || null;
  document.querySelectorAll(".geo-card").forEach(c =>
    c.classList.toggle("selected", c.dataset.kommun === namn)
  );
  introStart.classList.add("ready");
  introStart.textContent = `Utforska ${namn} \u2192`;
}

introStart.addEventListener("click", () => {
  if (selectedKod) chaptersReady.then(() => goToHub());
});

dataReady.then(() => {
  // Geo-kort: Halland (län)
  (function() {
    const card = document.createElement("div");
    card.className = "geo-card geo-region";
    card.dataset.kommun = "Halland";
    card.innerHTML = `<div class="geo-left"><div class="geo-name">Halland</div><div class="geo-stat">Hela regionen \u00b7 ${kommunMeta.Halland?.pop || "?"} inv.</div></div><div class="geo-spark" id="spark-Halland"></div>`;
    card.addEventListener("click", () => { selectKommun("Halland"); chaptersReady.then(() => goToHub()); });
    geoGrid.appendChild(card);
  })();

  // Geo-kort: kommuner
  KOMMUNER.forEach(k => {
    const card = document.createElement("div");
    card.className = "geo-card";
    card.dataset.kommun = k;
    const m = kommunMeta[k] || { pop: "?", trend: "flat" };
    const arrow = m.trend === "up" ? "\u2197" : m.trend === "down" ? "\u2198" : "\u2192";
    card.innerHTML = `<div class="geo-name">${k}</div><div class="geo-stat">${m.pop} inv. ${arrow}</div><div class="geo-spark" id="spark-${k}"></div>`;
    card.addEventListener("click", () => { selectKommun(k); chaptersReady.then(() => goToHub()); });
    geoGrid.appendChild(card);
  });

  // Sparklines i geo-korten
  requestAnimationFrame(() => {
    ALL_GEO.forEach(k => {
      const el = document.getElementById("spark-" + k);
      if (!el || !popSeries[k]) return;
      const vals = popSeries[k], w = el.clientWidth || 100, h = k === "Halland" ? 24 : 20;
      const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`);
      const x = d3.scaleLinear().domain([0, vals.length - 1]).range([2, w - 2]);
      const y = d3.scaleLinear().domain([d3.min(vals) - 2, d3.max(vals) + 2]).range([h - 2, 2]);
      const line = d3.line().x((_, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX);
      svg.append("path").datum(vals).attr("d", line).attr("fill", "none")
        .attr("stroke", "rgba(255,255,255,.5)").attr("stroke-width", 1.5);
      svg.append("circle").attr("cx", x(vals.length - 1)).attr("cy", y(vals[vals.length - 1]))
        .attr("r", 2).attr("fill", "#fff");
    });
  });
});

// ============ HUB ============
function goToHub() {
  document.getElementById("intro").classList.add("hidden");
  setTimeout(() => { document.getElementById("intro").style.display = "none"; }, 700);
  allChapters = buildChapterData(selectedKod);
  buildHub();
  document.getElementById("hub").classList.add("active");
  document.body.style.overflow = "visible";
  document.body.style.background = "#f7f7f4";
  setTimeout(() => document.getElementById("hub-bar").classList.add("visible"), 300);
  currentView = 'hub';
  history.replaceState({ view: 'hub' }, '', `#/${encodeURIComponent(selectedKommun)}`);
}

function buildHub() {
  const isR = selectedKod === "13";
  document.getElementById("hub-title").textContent = isR ? "Hallands statistik" : `${selectedKommun}s statistik`;
  document.getElementById("hub-bar-kommun-name").textContent = selectedKommun;
  const container = document.getElementById("hub-themes");
  container.innerHTML = "";

  // Visa bara teman som inte är dolda
  const visibleThemes = THEMES.filter(t => !t.hidden);
  visibleThemes.forEach((theme) => {
    const ti = THEMES.indexOf(theme);
    const sec = document.createElement("div");
    sec.className = "theme-section";
    sec.style.setProperty('--theme-color', theme.color);
    sec.style.setProperty('--theme-tint', theme.tint || 'transparent');
    const hdr = document.createElement("div");
    hdr.className = "theme-header";
    hdr.innerHTML = `<div class="theme-header-left"><div class="theme-label">${theme.label}</div><div class="theme-desc">${theme.desc} \u00b7 ${theme.chapters.length} kapitel</div></div><div class="theme-action"><svg class="theme-action-play" viewBox="0 0 16 16" width="11" height="11" fill="currentColor"><path d="M4.5 2.5l9 5.5-9 5.5z"/></svg> Läs kapitel: ${theme.label}</div>`;
    hdr.addEventListener("click", () => launchStory('theme', ti));
    sec.appendChild(hdr);

    const cards = document.createElement("div");
    cards.className = "theme-cards" + (theme.label === "Ekonomi & arbetsmarknad" ? " theme-cards--ekonomi" : "");
    theme.chapters.forEach(ci => {
      const ch = allChapters[ci];
      const card = document.createElement("div");
      card.className = "mini-card";

      // Titel överst
      const label = document.createElement("div");
      label.className = "mini-card-label";
      label.innerHTML = `<span class="mini-card-title">${ch.title}</span><span class="mini-card-arrow">\u2192</span>`;
      card.appendChild(label);

      // Grafcontainer under
      const chartDiv = document.createElement("div");
      chartDiv.className = "mini-card-chart";
      chartDiv.id = `hub-chart-${ci}`;
      card.appendChild(chartDiv);

      card.addEventListener("click", e => { e.stopPropagation(); launchStory('theme', ti, ci); });
      cards.appendChild(card);
    });
    sec.appendChild(cards);
    container.appendChild(sec);
  });

  // Rendera miniatyrgrafer efter DOM-insert
  requestAnimationFrame(() => {
    allChapters.forEach((ch, ci) => {
      const el = document.getElementById(`hub-chart-${ci}`);
      if (el && ch.render) ch.render(el);
    });
  });

  buildHubDropdown();
}

function buildHubDropdown() {
  const dd = document.getElementById("hub-dropdown");
  dd.innerHTML = "";
  ALL_GEO.forEach(namn => {
    const btn = document.createElement("button");
    btn.className = "bar-kommun-option" + (namn === selectedKommun ? " active" : "");
    btn.textContent = namn;
    btn.addEventListener("click", e => {
      e.stopPropagation();
      selectKommun(namn);
      allChapters = buildChapterData(selectedKod);
      buildHub();
      dd.classList.remove("open");
    });
    dd.appendChild(btn);
  });
}

document.getElementById("hub-bar-kommun").addEventListener("click", e => {
  e.stopPropagation();
  document.getElementById("hub-dropdown").classList.toggle("open");
});
document.addEventListener("click", () => {
  document.querySelectorAll(".bar-kommun-dropdown").forEach(d => d.classList.remove("open"));
});
document.getElementById("hub-story-btn").addEventListener("click", () => launchStory('full'));
document.getElementById("hub-share-btn").addEventListener("click", () => {
  doShare("Statistik om Halland", `Statistik om ${selectedKommun}.`,
    `${location.href.split("#")[0]}#/${encodeURIComponent(selectedKommun)}`);
});

// ============ UNIFIED STORY ENGINE ============
const storyEl = document.getElementById("story");
const storyBar = document.getElementById("story-bar");
const progressTrack = document.getElementById("progress-track");
const progressFill = document.getElementById("progress-fill");
const slidesContainer = document.getElementById("story-slides");
const chapterStrip = document.getElementById("chapter-strip");

function buildSlideMap() {
  slideMap = [];
  if (storyMode === 'full') {
    let chapterCounter = 0;
    THEMES.forEach((theme, ti) => {
      slideMap.push({ type: 'intro', themeIdx: ti });
      theme.chapters.forEach(() => {
        slideMap.push({ type: 'chapter', chapterIdx: chapterCounter, themeIdx: ti });
        chapterCounter++;
      });
    });
    slideMap.push({ type: 'outro' });
  } else {
    slideMap.push({ type: 'intro', themeIdx: storyThemeIdx });
    storyChapters.forEach((_, i) => {
      slideMap.push({ type: 'chapter', chapterIdx: i, themeIdx: storyThemeIdx });
    });
  }
}

function launchStory(mode, themeIdx, scrollToGlobal, skipPush) {
  storyMode = mode;
  storyThemeIdx = themeIdx || 0;
  document.getElementById("hub").classList.remove("active");
  document.getElementById("hub-bar").classList.remove("visible");
  allChapters = buildChapterData(selectedKod);
  if (mode === 'full') { storyChapters = allChapters; }
  else { storyChapters = THEMES[storyThemeIdx].chapters.map(i => allChapters[i]); }
  renderedSlides.clear();
  if (typeof hasPlayedTransition !== "undefined") hasPlayedTransition.clear();
  buildSlideMap();
  buildSlides();
  buildBarDropdown();
  updateBarCenter(0);
  document.getElementById("bar-kommun-name").textContent = selectedKommun;
  storyEl.classList.add("active");

  if (scrollToGlobal !== undefined && mode === 'theme') {
    const posInTheme = THEMES[storyThemeIdx].chapters.indexOf(scrollToGlobal);
    if (posInTheme >= 0) {
      const targetSlide = slideMap.findIndex(s => s.type === 'chapter' && s.chapterIdx === posInTheme);
      if (targetSlide >= 0) {
        const el = slidesContainer.querySelector(`[data-slide-idx="${targetSlide}"]`);
        if (el) el.scrollIntoView({ behavior: "instant" });
        requestAnimationFrame(() => { renderSlideChart(targetSlide); updateBarCenter(targetSlide); });
      }
    }
  } else {
    storyEl.scrollTop = 0;
    requestAnimationFrame(() => { renderSlideChart(0); });
  }

  setTimeout(() => { storyBar.classList.add("visible"); progressTrack.classList.add("visible"); }, 300);
  setupScrollObserver();
  currentView = 'story';

  if (!skipPush) {
    const tKey = mode === 'full' ? 'all' : THEMES[storyThemeIdx].key;
    history.pushState({ view: 'story', mode, themeIdx: storyThemeIdx }, '',
      `#/${encodeURIComponent(selectedKommun)}/${tKey}`);
  }
}

function buildSlides() {
  slidesContainer.innerHTML = "";
  slideMap.forEach((entry, slideIdx) => {
    if (entry.type === 'intro') {
      const theme = THEMES[entry.themeIdx];
      const intro = document.createElement("section");
      intro.className = "theme-intro";
      intro.dataset.slideType = "intro";
      intro.dataset.slideIdx = slideIdx;
      intro.style.background = theme.bg;
      intro.style.color = "#fff";
      intro.innerHTML = `<div class="theme-intro-num">Tema ${entry.themeIdx + 1} av ${THEMES.length}</div><h2>${theme.label}</h2><div class="theme-intro-desc">${theme.desc}</div><div class="theme-intro-count">${theme.chapters.length} kapitel · ${selectedKommun}</div><div class="theme-intro-scroll"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg><span>Scrolla</span></div>`;
      slidesContainer.appendChild(intro);
    } else if (entry.type === 'chapter') {
      const ch = storyChapters[entry.chapterIdx];
      const isLastChapter = entry.chapterIdx === storyChapters.length - 1;
      const nextEntry = slideMap[slideIdx + 1];
      let nextBtn = '';
      if (storyMode === 'full') {
        if (nextEntry && nextEntry.type === 'chapter') {
          nextBtn = `<button class="ch-btn ch-btn-primary" onclick="scrollToSlide(${slideIdx + 1})">Nästa ${ARROW_R}</button>`;
        } else if (nextEntry && nextEntry.type === 'intro') {
          const nt = THEMES[nextEntry.themeIdx];
          nextBtn = `<button class="ch-btn ch-btn-primary" onclick="scrollToSlide(${slideIdx + 1})">${nt.label} ${ARROW_R}</button>`;
        } else if (nextEntry && nextEntry.type === 'outro') {
          nextBtn = `<button class="ch-btn ch-btn-primary" onclick="scrollToSlide(${slideIdx + 1})">Sammanfattning ${ARROW_R}</button>`;
        }
      } else {
        if (!isLastChapter) {
          nextBtn = `<button class="ch-btn ch-btn-primary" onclick="scrollToSlide(${slideIdx + 1})">Nästa ${ARROW_R}</button>`;
        } else {
          const nextTi = (storyThemeIdx + 1) % THEMES.length;
          nextBtn = `<button class="ch-btn ch-btn-primary" onclick="exitStory()">Tillbaka till översikt</button>`;
          if (nextTi !== storyThemeIdx) nextBtn += `<button class="ch-btn ch-btn-ghost" onclick="switchTheme(${nextTi})">${THEMES[nextTi].label} \u203a</button>`;
        }
      }
      const showTransition = ch.transition && !isLastChapter && !(nextEntry && nextEntry.type === 'intro');
      const s = document.createElement("section");
      s.className = "chapter";
      s.dataset.slideType = "chapter";
      s.dataset.slideIdx = slideIdx;
      s.innerHTML = `<div class="chapter-inner"><div class="chapter-left"><div class="chapter-text-area"><div class="chapter-eyebrow">${ch.eyebrow}</div><h2 class="chapter-title">${ch.title}</h2><div class="chapter-context" id="slide-context-${slideIdx}"><div class="big-number">${ch.bigNumber}</div><div class="big-number-ctx">${ch.bigCtx}</div></div><div class="chapter-narrative">${ch.narrative}</div></div>${showTransition ? `<div class="chapter-transition">${ch.transition}</div>` : ""}<div class="chapter-actions">${nextBtn}<button class="ch-btn ch-btn-ghost" onclick="shareSlide(${entry.chapterIdx})">${SHARE_ICON} Dela</button></div></div><div class="chapter-chart-area" id="slide-chart-${slideIdx}"></div></div>`;
      slidesContainer.appendChild(s);
    } else if (entry.type === 'outro') {
      const pc = getPopChange(selectedKod);
      const outro = document.createElement("section");
      outro.className = "outro";
      outro.id = "outro";
      outro.dataset.slideType = "outro";
      outro.dataset.slideIdx = slideIdx;
      outro.innerHTML = `<div class="outro-badge">Sammanfattning</div><h2>${selectedKommun} i siffror</h2><div class="outro-stats"><div><div class="outro-stat-val">${fmtChange(pc)}</div><div class="outro-stat-label">befolkning sedan 2000</div></div></div><p class="outro-text">Genom berättelsen har vi följt ${selectedKommun}s befolkningsutveckling — från befolkningsstorlek och åldersstruktur till flyttmönster och sammansättning.</p><div class="outro-actions"><button class="outro-btn outro-btn-primary" onclick="doShare('Statistik','Databerättelse om ${selectedKommun}',location.href)">${SHARE_ICON} Dela</button><button class="outro-btn outro-btn-ghost" onclick="exitStory()">Tillbaka till översikt</button></div>`;
      slidesContainer.appendChild(outro);
    }
  });
}

function updateBarCenter(slideIdx) {
  const center = document.getElementById("bar-center");
  if (slideIdx < 0 || !slideMap[slideIdx]) { center.innerHTML = ''; return; }
  const entry = slideMap[slideIdx];
  const theme = entry.themeIdx !== undefined ? THEMES[entry.themeIdx] : null;
  const prevAll = slideIdx > 0 ? slideIdx - 1 : null;
  const nextAll = slideIdx < slideMap.length - 1 ? slideIdx + 1 : null;
  const arrowL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg>';
  const arrowR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg>';
  let html = '';
  if (theme) {
    const introIdx = slideMap.findIndex(s => s.type === 'intro' && s.themeIdx === entry.themeIdx);
    html += `<span class="bar-crumb-theme" style="background:${theme.color}" onclick="scrollToSlide(${introIdx})">${theme.label}</span>`;
  }
  if (entry.type === 'intro') {
    html += `<span class="bar-crumb-sep">\u203a</span><span class="bar-crumb-intro">Intro</span>`;
  } else if (entry.type === 'chapter') {
    const ch = storyChapters[entry.chapterIdx];
    const themeChaps = slideMap.filter(s => s.themeIdx === entry.themeIdx && s.type === 'chapter');
    const pos = themeChaps.findIndex(s => s.chapterIdx === entry.chapterIdx);
    html += `<span class="bar-crumb-sep">\u203a</span>`;
    html += `<span class="bar-crumb-chapter">${ch.title}</span>`;
    html += `<span class="bar-crumb-count">${pos + 1}\u2009/\u2009${themeChaps.length}</span>`;
  } else if (entry.type === 'outro') {
    html += `<span class="bar-crumb-chapter">Sammanfattning</span>`;
  }
  html += `<div class="bar-crumb-nav">`;
  html += `<button class="bar-crumb-arrow"${prevAll === null ? ' disabled' : ''} onclick="scrollToSlide(${prevAll})">${arrowL}</button>`;
  html += `<button class="bar-crumb-arrow"${nextAll === null ? ' disabled' : ''} onclick="scrollToSlide(${nextAll})">${arrowR}</button>`;
  html += `</div>`;
  center.innerHTML = html;
}

function buildBarDropdown() {
  const dd = document.getElementById("bar-dropdown");
  dd.innerHTML = "";
  ALL_GEO.forEach(namn => {
    const btn = document.createElement("button");
    btn.className = "bar-kommun-option" + (namn === selectedKommun ? " active" : "");
    btn.textContent = namn;
    btn.addEventListener("click", e => {
      e.stopPropagation();
      changeKommunStory(namn);
      dd.classList.remove("open");
    });
    dd.appendChild(btn);
  });
}

document.getElementById("bar-kommun").addEventListener("click", e => {
  e.stopPropagation();
  document.getElementById("bar-dropdown").classList.toggle("open");
});

function changeKommunStory(namn) {
  // Kom ihåg vilken slide vi är på
  const prevEntry = slideMap[currentSlideIdx];
  const prevChapterIdx = prevEntry ? prevEntry.chapterIdx : undefined;
  const wasChapter = prevEntry && prevEntry.type === 'chapter';

  selectKommun(namn);

  // Bygg om data och slides
  allChapters = buildChapterData(selectedKod);
  if (storyMode === 'full') { storyChapters = allChapters; }
  else { storyChapters = THEMES[storyThemeIdx].chapters.map(i => allChapters[i]); }
  renderedSlides.clear();
  if (typeof hasPlayedTransition !== "undefined") hasPlayedTransition.clear();
  buildSlideMap();
  buildSlides();
  buildBarDropdown();
  document.getElementById("bar-kommun-name").textContent = selectedKommun;

  // Scrolla till samma slide som innan
  const targetIdx = wasChapter && prevChapterIdx !== undefined
    ? slideMap.findIndex(s => s.type === 'chapter' && s.chapterIdx === prevChapterIdx)
    : currentSlideIdx;
  const targetEl = slidesContainer.querySelector(`[data-slide-idx="${Math.max(0, targetIdx)}"]`);
  if (targetEl) targetEl.scrollIntoView({ behavior: "instant" });
  requestAnimationFrame(() => {
    renderSlideChart(Math.max(0, targetIdx));
    updateBarCenter(Math.max(0, targetIdx));
  });

  setupScrollObserver();
  const tKey = storyMode === 'full' ? 'all' : THEMES[storyThemeIdx].key;
  history.replaceState({ view: 'story', mode: storyMode, themeIdx: storyThemeIdx }, '',
    `#/${encodeURIComponent(selectedKommun)}/${tKey}`);
}

document.getElementById("story-back").addEventListener("click", () => exitStory());

function exitStory(skipPush) {
  storyEl.classList.remove("active");
  storyBar.classList.remove("visible");
  progressTrack.classList.remove("visible");
  renderedSlides.clear();
  allChapters = buildChapterData(selectedKod);
  buildHub();
  document.getElementById("hub").classList.add("active");
  document.getElementById("hub-bar").classList.add("visible");
  document.body.style.overflow = "visible";
  currentView = 'hub';
  if (!skipPush) history.pushState({ view: 'hub' }, '', `#/${encodeURIComponent(selectedKommun)}`);
}

function switchTheme(ti) {
  exitStory();
  setTimeout(() => launchStory('theme', ti), 100);
}

// Bakåtknapp
window.addEventListener("popstate", function(e) {
  if (e.state && e.state.view === 'hub' && currentView === 'story') { exitStory(true); return; }
  if (e.state && e.state.view === 'story' && currentView === 'hub') { launchStory(e.state.mode, e.state.themeIdx, undefined, true); return; }
  if (!e.state && currentView === 'story') { exitStory(true); }
});

// Scroll observation
let slideObserver = null;
function setupScrollObserver() {
  if (slideObserver) slideObserver.disconnect();
  const slides = slidesContainer.querySelectorAll("[data-slide-idx]");
  slideObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const idx = +entry.target.dataset.slideIdx;
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
        currentSlideIdx = idx;
        renderSlideChart(idx);
        animateCountUp(entry.target);
        updateProgress(idx);
        updateBarCenter(idx);
        tryConnectedTransition(idx);
      } else {
        entry.target.classList.remove("in-view");
      }
    });
  }, { threshold: .3, root: null });
  slides.forEach(el => slideObserver.observe(el));
}

function renderSlideChart(slideIdx) {
  if (renderedSlides.has(slideIdx)) return;
  renderedSlides.add(slideIdx);
  const entry = slideMap[slideIdx];
  if (!entry || entry.type !== 'chapter') return;
  const ch = storyChapters[entry.chapterIdx];
  if (!ch) return;
  const el = document.getElementById(`slide-chart-${slideIdx}`);
  if (el) ch.render(el);
  const ctxEl = document.getElementById(`slide-context-${slideIdx}`);
  if (ctxEl && ch.renderContext) ch.renderContext(ctxEl);
}

function updateProgress(slideIdx) {
  const pct = ((slideIdx + 1) / slideMap.length) * 100;
  progressFill.style.width = pct + "%";
  const entry = slideMap[slideIdx];
  if (entry && entry.themeIdx !== undefined) progressFill.style.background = THEMES[entry.themeIdx].color;
}

// Globala funktioner
window.scrollToSlide = function(idx) {
  const el = slidesContainer.querySelector(`[data-slide-idx="${idx}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth" });
};
window.exitStory = exitStory;
window.switchTheme = switchTheme;

// Keyboard
document.addEventListener("keydown", e => {
  if (currentView !== 'story') return;
  const slides = [...slidesContainer.querySelectorAll("[data-slide-idx]")];
  const activeIdx = slides.findIndex(s => s.classList.contains("in-view"));
  const totalSlides = slides.length;
  if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === " ") {
    e.preventDefault();
    if (activeIdx < totalSlides - 1) window.scrollToSlide(+slides[activeIdx + 1].dataset.slideIdx);
  }
  if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
    e.preventDefault();
    if (activeIdx > 0) window.scrollToSlide(+slides[activeIdx - 1].dataset.slideIdx);
  }
  if (e.key === "Escape") exitStory();
});

// ============ SHARE ============
const toast = document.getElementById("toast");
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}

async function doShare(title, text, url) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (e) { /* avbruten */ }
  }
  try { await navigator.clipboard.writeText(url); showToast("Länk kopierad!"); }
  catch (e) { showToast("Kunde inte kopiera"); }
}
window.doShare = doShare;

window.shareSlide = function(localIdx) {
  const ch = storyChapters[localIdx];
  const tKey = storyMode === 'full' ? 'all' : THEMES[storyThemeIdx]?.key || 'all';
  doShare("Statistik om Halland", `${ch.title} — ${selectedKommun}: ${ch.bigNumber}`,
    `${location.href.split("#")[0]}#/${encodeURIComponent(selectedKommun)}/${tKey}/${localIdx}`);
};

document.getElementById("share-story-btn").addEventListener("click", () => {
  doShare("Statistik om Halland", `Statistik om ${selectedKommun}.`,
    `${location.href.split("#")[0]}#/${encodeURIComponent(selectedKommun)}`);
});

// ============ FLYGANDE PRICK (kapitelövergångar) ============

// Definierar vilka kapitelpar som har kopplade övergångar
const CHAPTER_LINKS = [
  { from: "beeswarm", to: "popline" }
];

const transitionOverlay = document.getElementById("transition-overlay");
let hasPlayedTransition = new Set();

function tryConnectedTransition(slideIdx) {
  const entry = slideMap[slideIdx];
  if (!entry || entry.type !== "chapter") return;
  const ch = storyChapters[entry.chapterIdx];
  if (!ch) return;

  // Hitta om detta kapitel är ett "to"-mål
  for (const link of CHAPTER_LINKS) {
    if (ch.key !== link.to) continue;
    const transKey = `${link.from}->${link.to}`;
    if (hasPlayedTransition.has(transKey)) continue;

    // Hitta "from"-kapitelns slide
    const fromSlideIdx = slideMap.findIndex(s =>
      s.type === "chapter" && storyChapters[s.chapterIdx]?.key === link.from
    );
    if (fromSlideIdx < 0) continue;

    // Kolla att from-slidens chart redan renderats
    const fromEl = document.getElementById(`slide-chart-${fromSlideIdx}`);
    const toEl = document.getElementById(`slide-chart-${slideIdx}`);
    if (!fromEl || !toEl) continue;

    hasPlayedTransition.add(transKey);
    flyDotToLine(fromEl, toEl);
  }
}

function flyDotToLine(fromChartEl, toChartEl) {
  // Hitta highlight-cirkeln i beeswarm (from)
  const fromCircle = fromChartEl.querySelector(".dot-highlight");
  if (!fromCircle) return;

  // Hitta första synliga cirkeln i linjediagram (to)
  const toCircle = toChartEl.querySelector("circle");
  if (!toCircle) return;

  const fromRect = fromCircle.getBoundingClientRect();
  const toRect = toCircle.getBoundingClientRect();

  // Skapa flygande prick i overlay
  const ns = "http://www.w3.org/2000/svg";
  const overlay = transitionOverlay;
  overlay.setAttribute("viewBox", `0 0 ${window.innerWidth} ${window.innerHeight}`);
  overlay.style.width = window.innerWidth + "px";
  overlay.style.height = window.innerHeight + "px";

  const dot = document.createElementNS(ns, "circle");
  const startX = fromRect.left + fromRect.width / 2;
  const startY = fromRect.top + fromRect.height / 2;
  const endX = toRect.left + toRect.width / 2;
  const endY = toRect.top + toRect.height / 2;
  const color = fromCircle.getAttribute("fill") || "#00664D";

  dot.setAttribute("cx", startX);
  dot.setAttribute("cy", startY);
  dot.setAttribute("r", "5");
  dot.setAttribute("fill", color);
  dot.style.filter = "drop-shadow(0 0 6px rgba(0,100,77,.4))";
  overlay.appendChild(dot);

  // Animera med d3
  d3.select(dot)
    .transition()
    .duration(700)
    .ease(d3.easeBackOut.overshoot(1.2))
    .attr("cx", endX)
    .attr("cy", endY)
    .attr("r", 4)
    .on("end", () => {
      // Pulsera och försvinn
      d3.select(dot)
        .transition()
        .duration(300)
        .attr("r", 8)
        .style("opacity", 0)
        .on("end", () => dot.remove());
    });
}

// ============ HASH-ROUTING ============
Promise.all([dataReady, chaptersReady]).then(() => {
  const hash = location.hash;
  if (!hash || !hash.startsWith("#/")) return;
  const parts = hash.slice(2).split("/");
  const k = decodeURIComponent(parts[0]);
  if (!ALL_GEO.includes(k)) return;
  selectKommun(k);
  goToHub();
  if (parts[1]) {
    const themeKey = parts[1];
    const ti = THEMES.findIndex(t => t.key === themeKey);
    if (ti >= 0) setTimeout(() => launchStory('theme', ti, undefined, true), 400);
    else if (themeKey === 'all') setTimeout(() => launchStory('full', undefined, undefined, true), 400);
  }
});
