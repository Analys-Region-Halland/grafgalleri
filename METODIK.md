# Metodik: Quarto-rapport med D3-visualiseringar

> Generell arbetsmetodik for interaktiva rapporter med Quarto, R och D3.js.
> Anvandbar som referens for nya projekt — anpassa namn, farger och datakallor.

---

## Innehall

1. [Rapportstruktur](#1-rapportstruktur)
2. [Namngivningskonventioner](#2-namngivningskonventioner)
3. [Datapipeline (R)](#3-datapipeline-r)
4. [Visualiseringsgalleri (D3)](#4-visualiseringsgalleri-d3)
5. [QMD-sektioner — text och graf](#5-qmd-sektioner--text-och-graf)
6. [Styling (SCSS)](#6-styling-scss)
7. [Rendering och publicering](#7-rendering-och-publicering)
8. [Checklista for nya kapitel](#8-checklista-for-nya-kapitel)
9. [Principer och anti-monster](#9-principer-och-anti-monster)
10. [Textstil och tonalitet](#10-textstil-och-tonalitet)

---

## 1. Rapportstruktur

### Format

Vi anvander **Quarto HTML** (en lang sida, inte bokformat). Alla kapitel och underkapitel ar separata `.qmd`-filer som nästas in i ett huvuddokument via `{{< include >}}`.

### Mappstruktur

```
projekt/
├── index.qmd                       # Huvudfil: YAML-config, OJS-imports, includes
├── paket.R                          # Alla R-paket samlade pa ett stalle
├── kor_allt.R                       # Kor hela pipelinen (data + render)
├── render.R                         # Enbart quarto::quarto_preview("index.qmd")
├── style.scss                       # All styling
├── logo_vit.svg                     # Logotyp (banner)
├── logo_farg.svg                    # Logotyp (grafexport)
│
├── sektioner/                       # Rapportens innehall
│   ├── 00-om-rapporten.qmd          # Inledning, om rapporten
│   ├── kap01.qmd                    # Kapitel 1 (oversikt + ev. intro)
│   ├── kap01-01-underkapitel-a.qmd  # 1.1
│   ├── kap01-02-underkapitel-b.qmd  # 1.2
│   ├── kap02.qmd                    # Kapitel 2
│   ├── kap02-01-underkapitel-a.qmd  # 2.1
│   └── ...
│
├── data/
│   ├── kap01/                       # R-skript for Kapitel 1
│   │   ├── kap01-hamta.R            # Hamta rådata (API, Excel etc.)
│   │   ├── kap01-01-bearbeta.R      # Bearbeta data for avsnitt 1.1
│   │   └── kap01-02-bearbeta.R      # Bearbeta data for avsnitt 1.2
│   ├── kap02/                       # R-skript for Kapitel 2
│   │   ├── kap02-hamta.R
│   │   ├── kap02-01-bearbeta.R
│   │   └── kap02-02-bearbeta.R
│   ├── rds/                         # Mellanformat (RDS)
│   ├── processed/                   # Slutformat (JSON for D3)
│   └── konvertera_data.R            # Generisk RDS → JSON-konverterare
│
├── js/                              # D3-grafkomponenter (galleriet)
│   ├── linjediagram.js
│   ├── stapeldiagram.js
│   ├── lollipop.js
│   ├── scatterplot.js
│   ├── beeswarm.js
│   ├── beeswarmFacet.js
│   ├── linjediagramFacet.js
│   ├── karta.js
│   ├── grafStepper.js
│   ├── filterUtils.js
│   └── exportSvg.js
│
└── _quarto.yml                      # (Valfri) separat YAML-config
```

### Huvudfil (index.qmd)

Huvudfilen har tre uppgifter:

1. **YAML-konfiguration** — format, tema, TOC, layout
2. **OJS-block** — importera D3-komponenter och ladda data via `FileAttachment()`
3. **Includes** — dra in alla sektioner i ratt ordning

```yaml
---
title: "Rapporttitel"
subtitle: "Undertitel"
title-block-banner: "#004232"
format:
  html:
    theme:
      - cosmo
      - style.scss
    toc: true
    toc-depth: 3
    toc-title: "Innehall"
    toc-location: left
    smooth-scroll: true
    grid:
      body-width: 850px
      sidebar-width: 220px
      margin-width: 0px
execute:
  echo: false
  warning: false
  message: false
---
```

```js
// OJS-block: Importera alla D3-komponenter
import { linjediagram } from "./js/linjediagram.js"
import { stapeldiagram } from "./js/stapeldiagram.js"
// ... fler importer ...

// Ladda data
data_1_1 = FileAttachment("data/processed/kapitel-1-1-data.json").json()
data_1_2 = FileAttachment("data/processed/kapitel-1-2-data.json").json()
```

```markdown
{{< include sektioner/00-om-rapporten.qmd >}}
{{< include sektioner/kap01.qmd >}}
{{< include sektioner/kap01-01-underkapitel-a.qmd >}}
{{< include sektioner/kap01-02-underkapitel-b.qmd >}}
{{< include sektioner/kap02.qmd >}}
```

### Kapitel- vs underkapitelfiler

| Fil | Rubrikniva | Innehall |
|-----|-----------|----------|
| `kap01.qmd` | `# Kapitel 1` | Kort introduktion, sammanfattningsruta, disposition |
| `kap01-01-*.qmd` | `## Underkapitel 1.1` | Text + OJS-block med grafanrop |
| `kap01-02-*.qmd` | `## Underkapitel 1.2` | Text + OJS-block med grafanrop |

Varje kapitel-QMD kan ha en sammanfattningsruta i en div:

```markdown
::: {.kapitel-sammanfattning}
::: {.sammanfattning-header}
[Sammanfattning]{.sammanfattning-label}
:::
::: {.sammanfattning-innehall}
Kortfattad sammanfattning av kapitlets viktigaste insikter.
:::
:::
```

---

## 2. Namngivningskonventioner

All namngivning foljer kapitelstrukturen. Prefixet `kapNN-UU` binder ihop QMD, R-skript och JSON.

### Generellt monster

| Typ | Monster | Exempel |
|-----|---------|---------|
| Paketfil | `paket.R` | `paket.R` (en per projekt) |
| Master-skript | `kor_allt.R` | `kor_allt.R` (en per projekt) |
| Kapitel-QMD | `kapNN.qmd` | `kap01.qmd` |
| Underkapitel-QMD | `kapNN-UU-beskrivning.qmd` | `kap01-01-beskrivning.qmd` |
| Hamta-skript (R) | `kapNN-hamta.R` | `kap01-hamta.R` |
| Bearbeta-skript (R) | `kapNN-UU-bearbeta.R` | `kap01-01-bearbeta.R` |
| RDS-mellanformat | `beskrivning.rds` | `omsattning.rds` |
| JSON (slutformat) | `beskrivning.json` | `omsattning.json` |
| OJS-variabel | `camelCase` | `omsattningIndex` |
| D3-komponent | `camelCase.js` | `linjediagram.js` |

### Namnregler

- **Filer**: Gemener, bindestreck som separator (`kap01-02-bearbeta.R`)
- **RDS/JSON**: Gemener, understreck som separator (`omsattning_index.rds`)
- **OJS-variabler**: camelCase (`valdEnhet`, `dataIndex`)
- **R-variabler**: snake_case (`omsattning_index`, `rds_dir`)
- **D3-funktioner**: camelCase (`linjediagram`, `stapeldiagram`)

### Koppling genom pipelinen

```
kap01-01-bearbeta.R  →  omsattning.rds  →  omsattning.json  →  omsattning (OJS)
       ↕                       ↕                   ↕                   ↕
  R-skript               Mellanformat          Slutformat         QMD-variabel
```

---

## 3. Datapipeline (R)

### Oversikt

```
Radata (API / Excel / CSV)
  │
  ▼  hamta-skript (ett per kapitel)
data/rds/*.rds
  │
  ▼  konvertera_data.R
data/processed/*.json
  │
  ▼  FileAttachment() i index.qmd
OJS-variabel i QMD
```

### Principer

1. **Central pakethantering** (`paket.R`) — alla `library()`-anrop samlade i en fil som sourceas overallt
2. **En R-fil per kapitel for datahämtning** (`kapNN-hamta.R`) — hamtar radata fran API:er eller filer
3. **En R-fil per underkapitel for bearbetning** (`kapNN-UU-bearbeta.R`) — transformerar, beraknar, sparar RDS
4. **Ingen databearbetning i QMD-filer** — all logik som pavekar varden hor hemma i R-skripten
5. **RDS som mellanformat** — sparbara, snabba, bevarar R-typer
6. **JSON som slutformat** — flat array-of-objects, redo for D3
7. **Generisk konverterare** (`konvertera_data.R`) — RDS → JSON med standardrensning
8. **Korbart i sin helhet** (`kor_allt.R`) — en fil som kor all data och renderar rapporten

### Paketfil (paket.R)

Alla R-paket samlas i en enda fil. Inga `library()`-anrop i ovriga skript — istallet `source("paket.R")` overst.

```r
# paket.R
# ============================================================
# Alla paket som anvands i projektet
# ============================================================
# Sourceas av alla R-skript: source("paket.R")

library(tidyverse)    # dplyr, ggplot2, tidyr, purrr, readr, stringr, forcats
library(jsonlite)     # RDS → JSON-konvertering
library(readxl)       # Lasa Excel-filer

# API-paket (lagg till vid behov)
# library(pxweb)      # SCB:s API
# library(httr2)      # Generella API-anrop
# library(rKolada)    # Kolada-data

# Valfria verktyg
# library(glue)       # Strангformattering
# library(fs)         # Filsystemsoperationer
# library(janitor)    # Rensa kolumnnamn
```

Fordelarna:

- **En punkt att underhalla** — nar ett paket laggs till eller tas bort sker det pa ett stalle
- **Tydlig beroendebild** — oppna `paket.R` for att se allt projektet kraver
- **Inga dolda beroenden** — inget skript laddar paket i hemlighet

### Hamta-skript (kapNN-hamta.R)

Ansvarar for att hamta radata och spara som RDS. Ska vara korbara oberoende av varandra.

```r
# data/kap01/kap01-hamta.R
# ============================================================
# KAPITEL 1: [TEMANAMN] — Hamta radata
# ============================================================

source("paket.R")

rds_dir <- "data/rds"
if (!dir.exists(rds_dir)) dir.create(rds_dir, recursive = TRUE)

# -- Hamta data (exempel: CSV-fil) --
cat("Hamtar data...\n")
radata <- read_csv("data/radata/kalla.csv") |>
  rename(enhet = namn, ar = year) |>
  mutate(ar = as.numeric(ar))

saveRDS(radata, file.path(rds_dir, "kap01_radata.rds"))
cat("  ✓ kap01_radata.rds\n")

# -- Hamta data (exempel: API via pxweb, httr2 etc.) --
tryCatch({
  api_data <- hamta_fran_api(url = "...", query = list(...))
  saveRDS(api_data, file.path(rds_dir, "kap01_api.rds"))
  cat("  ✓ kap01_api.rds\n")
}, error = function(e) {
  cat("  ⚠ Kunde inte hamta:", e$message, "\n")
})
```

### Bearbetningsskript (kapNN-UU-bearbeta.R)

Laser RDS, beraknar harledda matt, sparar nya RDS-filer. Ska anvanda `dplyr` och `purrr` enligt best practice.

```r
# data/kap01/kap01-01-bearbeta.R
# ============================================================
# KAPITEL 1.1: [UNDERKAPITELNAMN] — Bearbeta data
# ============================================================

source("paket.R")

rds_dir <- "data/rds"

# -- Las kalldata --
radata <- readRDS(file.path(rds_dir, "kap01_radata.rds"))

# -- Berakna index (basar = forsta aret i serien) --
data_index <- radata |>
  group_by(enhet) |>
  arrange(ar) |>
  mutate(varde = round((varde / first(varde)) * 100, 1)) |>
  ungroup() |>
  mutate(variabel = "Index")

saveRDS(data_index, file.path(rds_dir, "kap01_01_index.rds"))

# -- Berakna harlett matt --
data_kvot <- radata |>
  group_by(enhet, ar) |>
  summarize(varde = round(taljare / namnare * 100, 1), .groups = "drop") |>
  mutate(variabel = "Kvot")

saveRDS(data_kvot, file.path(rds_dir, "kap01_01_kvot.rds"))
```

### Best practice for R-skripten

**Anvand `dplyr` genomgaende:**

```r
# BRA: Tydlig pipe med dplyr-verb
resultat <- radata |>
  filter(region != "Riket") |>
  group_by(region, ar) |>
  summarize(varde = sum(antal), .groups = "drop") |>
  mutate(andel = round(varde / sum(varde) * 100, 1))

# UNDVIK: Baserad R for datamanipulation
resultat <- aggregate(antal ~ region + ar, data = radata, FUN = sum)
```

**Anvand `purrr` for iteration:**

```r
# BRA: purrr::map for att bearbeta flera datakallor
filer <- list.files("data/rds", pattern = "kap01.*\\.rds$", full.names = TRUE)

alla_data <- filer |>
  set_names(tools::file_path_sans_ext(basename(filer))) |>
  map(readRDS) |>
  map(~ .x |> filter(ar >= 2010)) |>
  list_rbind(names_to = "kalla")

# UNDVIK: for-loop med index
for (i in seq_along(filer)) {
  d <- readRDS(filer[[i]])
  # ...
}
```

**Felhantering:**

```r
# Anvand tryCatch for API-anrop
tryCatch({
  px_data <- pxweb_get(url = "...", query = list(...))
  # bearbeta ...
  saveRDS(df, file.path(rds_dir, "data.rds"))
  cat("  ✓ data.rds\n")
}, error = function(e) {
  cat("  ⚠ Kunde inte hamta data:", e$message, "\n")
})
```

### Konvertera RDS → JSON (konvertera_data.R)

En generisk konverterare som loper igenom alla RDS-filer:

```r
source("paket.R")

rds_dir <- "data/rds"
json_dir <- "data/processed"

# Rensa for JSON-export
rensa_for_json <- function(df, ta_bort_kolumner = c(), avrunda = 2) {
  df |>
    select(-any_of(ta_bort_kolumner)) |>
    mutate(across(where(is.factor), as.character)) |>
    mutate(across(where(is.numeric), ~ round(.x, avrunda)))
}

# Konvertera alla RDS → JSON
list.files(rds_dir, "\\.rds$", full.names = TRUE) |>
  walk(function(path) {
    namn <- tools::file_path_sans_ext(basename(path))
    df <- readRDS(path) |> rensa_for_json()
    write_json(df, file.path(json_dir, paste0(namn, ".json")),
               dataframe = "rows", auto_unbox = TRUE, pretty = FALSE)
    cat(sprintf("  ✓ %s.json (%d rader)\n", namn, nrow(df)))
  })
```

### JSON-dataformat

Alla JSON-filer ska vara **flat array-of-objects**. Inga nestade strukturer.

```json
[
  { "enhet": "Grupp A", "ar": 2020, "varde": 340, "variabel": "Omsattning" },
  { "enhet": "Grupp B", "ar": 2020, "varde": 510, "variabel": "Omsattning" }
]
```

Rekommenderade kolumnnamn (anpassa efter projekt):

| Kolumn | Typ | Beskrivning |
|--------|-----|-------------|
| `enhet` | string | Primaer grupperingsenhet (region, foretag, kategori etc.) |
| `ar` | number | Tidsperiod |
| `varde` | number | Matt-varde |
| `variabel` | string | Vad som mats (anvands for measures-toggle) |

Tillkommande kolumner vid behov:

| Kolumn | Anvandning | Exempel |
|--------|-----------|---------|
| `grupp` | Gruppering i linjediagram | "Typ A", "Typ B" |
| `kategori` | Uppdelning | "Liten", "Medel", "Stor" |
| `komponent` | Stackade staplar | "Del 1", "Del 2" |

---

## 4. Visualiseringsgalleri (D3)

### Koncept

D3-graferna fungerar som ett **funktionsbibliotek** — precis som `ggplot()` i R. Varje graf ar en exporterad funktion som tar data och ett optionsobjekt, och returnerar ett SVG-element.

All komplex logik (axlar, skalor, animeringar, tooltips, filter) lever i `.js`-filerna i `js/`-mappen. QMD-filen ska enbart anropa funktionen med data och parametrar.

### Syntaxmonster i QMD

```js
// I ett OJS-block i en sektionsfil:
linjediagram(data, {
  x: "ar",
  y: "varde",
  color: "enhet",
  title: "Utveckling over tid",
  subtitle: "Index (basar = 100), 2010-2024",
  caption: "Kalla: [datakalla]",
  highlight: [valdEnhet, "Totalt"],
  interactive: true
})
```

Detta ska vara allt som behövs. Ingen D3-kod, ingen DOM-manipulation, inga skalberakningar.

### Tillgangliga komponenter

| Funktion | Anvandning | Nyckelparametrar |
|----------|-----------|------------------|
| `linjediagram(data, opts)` | Tidsserier | `x`, `y`, `color`, `highlight`, `hline`, `vline`, `measures` |
| `linjediagramFacet(data, opts)` | Small multiples | `x`, `y`, `color`, `facet` |
| `stapeldiagram(data, opts)` | Staplar (alla varianter) | `x`, `y`, `color`, `horizontal`, `grouped`, `time` |
| `lollipop(data, opts)` | Punkt+linje | `x`, `y`, `color`, `horizontal`, `time` |
| `scatterplot(data, opts)` | Punktdiagram | `x`, `y`, `label`, `color`, `time` |
| `beeswarm(data, opts)` | Fordelningsdiagram | `value`, `label`, `group`, `logScale` |
| `beeswarmFacet(data, opts)` | Facetterad beeswarm | `value`, `label`, `facet` |
| `karta(topoData, opts)` | TopoJSON-karta | `highlight`, `zoomTo`, `places` |
| `grafStepper(grafArray)` | Slide-navigering | Array av grafanrop |

### Gemensamma parametrar

Alla komponenter delar dessa:

| Parameter | Typ | Beskrivning |
|-----------|-----|-------------|
| `title` | string | Rubrik ovanfor grafen |
| `subtitle` | string | Underrubrik |
| `caption` | string | Fotnot (kalla etc.) |
| `logo` | string | SVG-logotyp for export |
| `interactive` | boolean | Visa filter/highlight-panel |
| `highlight` | array | Forvalda serier att markera |
| `filter` | array | Visa bara dessa grupper |
| `formatX` | function | Formateringsfunktion for x-axel |
| `formatY` | function | Formateringsfunktion for y-axel |
| `formatValue` | function | Formateringsfunktion for tooltip |
| `xLabel` | string | Etikett for x-axeln |
| `yLabel` | string | Etikett for y-axeln |
| `measures` | array | Array av mått-objekt for toggle-funktion |

### Measures (matt-vaxlare)

For grafer som ska visa samma data pa flera satt (t.ex. antal vs procent vs index):

```js
measures = [
  {
    key: "index",
    label: "Utveckling, index",
    filterLabel: "Index (basar = 100)",
    subtitle: "Index (basar = 100), 2010-2024",
    data: dataIndex,
    yLabel: "Index",
    yMin: "auto",
    hline: { value: 100, dashed: true, label: "Basar" },
    formatY: d => d.toLocaleString("sv-SE")
  },
  {
    key: "arlig_procent",
    label: "Arlig forandring (%)",
    filterLabel: "Arlig forandring, procent",
    subtitle: "Arlig forandring i procent, 2010-2024",
    data: dataArligProcent,
    yLabel: "Forandring (%)",
    yMin: "auto",
    hline: 0,
    formatY: d => d.toFixed(1) + "%"
  }
]

linjediagram(dataIndex, {
  x: "ar",
  y: "varde",
  color: "enhet",
  title: "Utveckling over tid",
  measures: measures,
  highlight: [valdEnhet, "Totalt"]
})
```

### Lagg till en ny D3-komponent

Varje komponent foljer samma monster:

```js
// js/min-graf.js
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

export function minGraf(data, options = {}) {
  const {
    x = "x",
    y = "y",
    title = "",
    subtitle = "",
    caption = "",
    // ... fler parametrar med defaults
  } = options;

  // Skapa SVG
  const svg = d3.create("svg")
    .attr("viewBox", [0, 0, width, height]);

  // Bygg graf ...

  return svg.node();
}
```

Registrera i `index.qmd`:

```js
import { minGraf } from "./js/min-graf.js"
```

### Princip: QMD ar "deklarativ", JS ar "imperativ"

| | QMD-filen | JS-filen |
|--|-----------|----------|
| **Innehall** | *Vad* som visas | *Hur* det ritas |
| **Komplexitet** | Enkel syntax, 3-10 rader | Full D3-logik, 200-1000+ rader |
| **Andras av** | Rapportforfattare | Utvecklare |
| **Exempel** | `linjediagram(data, {title: "..."})` | Skalor, axlar, tooltips, animeringar |

---

## 5. QMD-sektioner — text och graf

### Grundmonster for en sektionsfil

```markdown
## Rubrik for underkapitlet

Kort inledning som beskriver vad avsnittet handlar om.

- Punkt 1 med viktig insikt
- Punkt 2 med viktig insikt
- Punkt 3 med viktig insikt

```{ojs}
//| echo: false
linjediagram(minData, {
  x: "ar",
  y: "varde",
  color: "enhet",
  title: "Grafens titel",
  subtitle: "Enhet, tidsperiod",
  caption: "Kalla: [datakalla]",
  highlight: [valdEnhet, "Totalt"],
  interactive: true
})
```
```

### Regler for OJS-block

1. **Alltid `//| echo: false`** — visa aldrig kod for lasaren
2. **Ingen databearbetning i QMD** — all transformation sker i R-skript
3. **Undantag**: Enkla filter som `data.filter(d => d.region !== "Riket")` ar OK
4. **Berakningar som skapar nya varden** (index, differenser, andelar) **hor hemma i R-skripten**
5. **OJS-variabler for measures/filter-logik** ar OK — de andrar inte underliggande data

### Vad ar OK i QMD vs vad som ska vara i R?

| | OK i QMD (OJS) | Ska vara i R-skriptet |
|--|----------------|----------------------|
| Filter pa tid/grupp | `data.filter(d => d.ar >= 2010)` | — |
| Ny kolumn | — | `mutate(andel = varde / total * 100)` |
| Indexberakning | — | `mutate(index = varde / first(varde) * 100)` |
| Avrundning | — | `mutate(varde = round(varde, 1))` |
| Measures-array | Definiera i OJS | Data redan beraknad i R |
| Villkorlig filtrering | `data.filter(d => d.variabel === "Antal")` | — |

### Globala valjare

For rapporter med genomgaende filter (t.ex. regionval, kategorival) defineras en global valjare i `index.qmd`:

```js
// I index.qmd, OJS-block:
viewof valdEnhet = Inputs.select(enhetLista, {
  value: "Alla",
  label: "Fokus"
})
```

Alla sektioner kan sedan anvanda `valdEnhet` direkt:

```js
linjediagram(data, {
  highlight: [valdEnhet, "Totalt"]
})
```

---

## 6. Styling (SCSS)

### Struktur

All styling samlas i en enda `style.scss` med tva sektioner:

```scss
/*-- scss:defaults --*/
// Fargpalett
$brand-primary: #00664D;
$brand-accent: #00AB60;
$brand-light: #E3F4E2;

// Typografi
$font-family-serif: 'Merriweather', Georgia, serif;
$font-family-headings: 'Roboto', -apple-system, sans-serif;

// Bootstrap/Quarto-overrides
$primary: $brand-primary;
$body-bg: white;
$link-color: $brand-primary;

/*-- scss:rules --*/
// Layout, banner, sidebar, custom-klasser
```

### Anpassning for nytt projekt

1. Byt `$brand-primary`, `$brand-accent`, `$brand-light`
2. Byt logotyper (`logo_vit.svg`, `logo_farg.svg`)
3. Justera typsnitt vid behov
4. Behall layout-regler som de ar

---

## 7. Rendering och publicering

### Tva satt att kora

Projektet stodjer bade **stegvis** och **fullstandig** korning.

#### Stegvis (under utveckling)

Kor enskilda skript manuellt i RStudio. Anvandbart nar du arbetar med ett specifikt kapitel.

```r
# 1. Kor ett enskilt dataskript
source("data/kap01/kap01-hamta.R")
source("data/kap01/kap01-01-bearbeta.R")

# 2. Konvertera till JSON
source("data/konvertera_data.R")

# 3. Preview
quarto::quarto_preview("index.qmd")
```

#### Fullstandig korning (kor_allt.R)

Kor hela pipelinen fran scratch — all datahämtning, bearbetning, konvertering och rendering. Anvandbart for att verifiera att allt hangar ihop, eller vid publicering.

```r
# kor_allt.R
# ============================================================
# KOR HELA PIPELINEN
# ============================================================
# Hamtar all data, bearbetar, konverterar till JSON och renderar.
# Varje steg ar oberoende korbart — detta skript samlar dem.

source("paket.R")

cat("==================================================\n")
cat("  STEG 1: Hamta radata\n")
cat("==================================================\n\n")

# Identifiera alla hamta-skript automatiskt
hamta_skript <- list.files("data", pattern = "-hamta\\.R$",
                           recursive = TRUE, full.names = TRUE)

for (skript in hamta_skript) {
  cat(sprintf("\n── %s ──\n", basename(skript)))
  tryCatch(source(skript, local = new.env(parent = globalenv())),
           error = function(e) cat("  ⚠ Fel:", e$message, "\n"))
}

cat("\n==================================================\n")
cat("  STEG 2: Bearbeta data\n")
cat("==================================================\n\n")

# Identifiera alla bearbeta-skript automatiskt
bearbeta_skript <- list.files("data", pattern = "-bearbeta\\.R$",
                              recursive = TRUE, full.names = TRUE)

for (skript in sort(bearbeta_skript)) {
  cat(sprintf("\n── %s ──\n", basename(skript)))
  tryCatch(source(skript, local = new.env(parent = globalenv())),
           error = function(e) cat("  ⚠ Fel:", e$message, "\n"))
}

cat("\n==================================================\n")
cat("  STEG 3: Konvertera RDS → JSON\n")
cat("==================================================\n\n")

source("data/konvertera_data.R")

cat("\n==================================================\n")
cat("  STEG 4: Rendera Quarto-rapport\n")
cat("==================================================\n\n")

quarto::quarto_render("index.qmd")
cat("\n  ✓ Rapporten ar renderad.\n")
```

Egenskaper:

- **Autodiscover** — hittar alla `*-hamta.R` och `*-bearbeta.R` automatiskt via `list.files()`
- **Isolerad korning** — varje skript kors i en egen environment (`new.env()`) sa att variabler inte lackt mellan kapitel
- **Feltolerens** — `tryCatch` runt varje skript sa att ett misslyckande inte stoppar hela kedjan
- **Steg kan kommenteras bort** — behover du bara konvertera och rendera, kommentera bort steg 1-2

### Lokal preview (render.R)

For dagligt arbete racker `render.R` som bara startar preview:

```r
# render.R
quarto::quarto_preview("index.qmd")
```

### Korordning vid andring

1. **Andrade data?** → Kor relevant `kapNN-hamta.R` och/eller `kapNN-UU-bearbeta.R`
2. **Nya RDS-filer?** → Kor `konvertera_data.R`
3. **Andrad QMD/SCSS/JS?** → Quarto renderar automatiskt vid preview
4. **Publicering?** → Kor `kor_allt.R` for att verifiera hela kedjan

### Publicering

Quarto genererar en sjalvstaende `index.html` med alla resurser. Publicera via:

- **Quarto Pub**: `quarto publish quarto-pub`
- **GitHub Pages**: Pusha till repo, aktivera Pages
- **Statisk server**: Kopiera `index.html` + `index_files/` + `data/processed/` + `js/`

---

## 8. Checklista for nya kapitel

### Nytt kapitel (t.ex. Kapitel 3)

- [ ] Skapa `sektioner/kap03.qmd` (rubrik + intro + sammanfattningsruta)
- [ ] Skapa `data/kap03/kap03-hamta.R` (hamta radata, borja med `source("paket.R")`)
- [ ] Lagg till eventuella nya paket i `paket.R`
- [ ] Lagg till `{{< include sektioner/kap03.qmd >}}` i `index.qmd`

### Nytt underkapitel (t.ex. 3.1)

- [ ] Skapa `sektioner/kap03-01-beskrivning.qmd` (text + OJS-block)
- [ ] Skapa `data/kap03/kap03-01-bearbeta.R` (bearbeta data, spara RDS)
- [ ] Kor `kap03-hamta.R` → `kap03-01-bearbeta.R` → `konvertera_data.R`
- [ ] Lagg till `FileAttachment(...)` i `index.qmd`
- [ ] Lagg till `{{< include sektioner/kap03-01-beskrivning.qmd >}}` i `index.qmd`
- [ ] Preview och verifiera

### Ny graf i befintligt underkapitel

- [ ] Forbered data i relevant `bearbeta.R` → ny RDS → kor `konvertera_data.R`
- [ ] Lagg till `FileAttachment(...)` i `index.qmd`
- [ ] Lagg till OJS-block i sektionsfilen
- [ ] Preview och verifiera

---

## 9. Principer och anti-monster

### Principer

1. **Sparbarhet framfor reaktivitet** — All data bearbetas i R och sparas som filer. Inga berakningar i QMD som inte kan reproduceras genom att kora R-skripten.

2. **En fil, ett ansvar** — Varje R-skript, QMD-fil och JS-komponent har ett tydligt, avransat syfte.

3. **Namngivning ar dokumentation** — Filnamn, variabelnamn och mappstruktur ska vara tillrackliga for att forsta vad som hander.

4. **Flatet JSON** — Ingen nestning. D3 arbetar naturligt med flat data. Alla transformationer (pivot, join, aggregate) sker i R.

5. **Bakatsparbarhet** — Fran en graf i rapporten ska man kunna ga bakåt: OJS-variabel → JSON-fil → RDS-fil → R-skript → radata.

6. **Funktionellt grafbibliotek** — D3-komponenterna ar rena funktioner: samma input ger samma output. Ingen dold state.

7. **Inga hack** — Om nagot inte fungerar, las rotorsaken. Kortsiktiga fixar skapar langsiktiga problem.

### Anti-monster (undvik dessa)

| Anti-monster | Problem | Losning |
|-------------|---------|---------|
| Berakningar i QMD | Gar inte att reproducera, svart att debugga | Flytta till R-skript |
| En stor R-fil for all data | Svart att hitta, svart att kora delvis | En fil per kapitel/underkapitel |
| Nestade JSON-strukturer | D3 kraver extra parsing | Anvand flat array-of-objects |
| D3-kod direkt i QMD | Svart att lasa, inte ateranvandbar | Skriv funktion i `js/`, anropa i QMD |
| Hardkodade varden i JS | Andras inte nar data andras | Parametrisera allt via options-objekt |
| `source()` i QMD | Systemberoende, svart att folja | Sparade mellanfiler (RDS → JSON → FileAttachment) |
| Inline-CSS | Fragmenterar styling | Samla allt i `style.scss` |

### Undantag fran reglerna

Nagra typer av OJS-logik i QMD ar acceptabla:

- **Enkel filtrering**: `data.filter(d => d.enhet === valdEnhet)` — paverkar inte underliggande data
- **Measures-arrayer**: Definiera measures-objekt som refererar till redan bearbetad data
- **Sammanslagning av forladdade datasets**: `[...data1, ...data2]` — inget nytt beraknas
- **Formateringsfunktioner**: `formatY: d => d.toFixed(1) + "%"` — presentation, inte berakning

---

## 10. Textstil och tonalitet

Rapporttexterna ror sig i granslandet mellan akademisk utredning och tillganglig samhallsjournalistik. Tank: public policy-text med flyt.

### Rost och register

Texterna skrivs av en kunnig analytiker som respekterar lasarens intelligens utan att krava forkunskaper. Tonen ar saklig men aldrig torr — resonemangen ska ha driv och logisk progression. Det ar tillatet att vara elegant.

Texterna pendlar mellan tva register beroende pa innehallet:

- **Resonerande** — nar samband, mekanismer och teorier forklaras. Har driver argumentationen texten framat.
- **Statistikdrivet** — nar data star i centrum. Har driver siffrorna berattelsen, och jamforelser ger dem mening.

Registret kan vaxla inom ett kapitel. Det avgorande ar att texten alltid forklarar *varfor*, inte bara *vad*.

### Kannetecken

- Stycken byggs som sammanhangande resonemang, inte som punktlistor
- Siffror satts i kontext genom jamforelser nar det tillfor nagot — men en siffra kan sta ensam om den talar for sig sjalv
- Stora tal kan konkretiseras ("lika manga som bor i en medelstor kommun") — men bara nar det verkligen hjalper lasaren
- Prognoser och osakra uppgifter markeras med reservation: "forvantas", "prognosticeras" — aldrig som fakta
- Kallhanvisningar i lopande text: (Organisationsnamn, artal)
- Teoretiska begrepp introduceras naturligt med citattecken vid forsta anvandning
- "Vi" forforforekommer sparsamt och enbart i betydelsen "vi som analytiker/rapport"
- Meningar ar medellanga till langa; semikolon anvands aktivt for att binda samman relaterade huvudsatser
- Texten forklarar drivkrafter och mekanismer, inte bara trender — aven i statistiktunga avsnitt

### Analytisk disposition

Nar analystext skrivs utgar vi fran en generell tolkningsordning. Inte alla steg ar relevanta for varje dataset — dispositionen anpassas efter vad datan faktiskt innehaller. Relevanta dataset for kapitlet ska anvandas som underlag.

1. **Nulage** — Var star vi idag? Den senaste tillgangliga datapunkten forankrar lasaren.

2. **Utveckling over tid** — Hur har det forandrats? Om tidsserier finns, identifiera faser och brytpunkter snarare an att beskriva varje ar. Vad hande under 90-talskrisen, finanskrisen, pandemin? Periodisera nar det ar meningsfullt.

3. **Jamforelse** — Hur star sig enheten i relation till andra? Jamforelseobjektet beror pa datan: riket, EU, andra regioner, strukturellt liknande enheter. Poangen ar inte att jamfora med allt utan att valja den jamforelse som ger mest insikt.

4. **Intern fordelning** — Hur ser det ut inom enheten? Den geografiska upplosningen varierar mellan dataset — ibland kommuner, ibland delarbetsmarknader, tatort/landsbygd, eller i vissa fall rutnat. Analysobjektet behover inte heller vara geografiskt: det kan vara branscher, utbildningsinriktningar, arbetsstaellen eller annat. Har framtrader ofta de intressantaste monstren.

5. **Nedbrytning pa grupp** — Om datan innehaller dimensioner som kon, alder, fodelseregion, utbildningsniva eller andra socioekonomiska indelningar. Utgangspunkten ar alltid totalen eller genomsnittet for hela populationen — sedan bryts det ner for att hitta var avvikelserna finns. Fragan ar: doljer helhetsbilden viktiga skillnader? Ga fran totalt → kon, totalt → fodelseregion, totalt → aldersgrupp. Det intressanta ar inte grupperna i sig utan kontrasterna mot genomsnittet.

Stegen ar inte en checklista som alltid ska avverkas i ordning. De ar en verktygslada. Ett dataset med bara ett ar och regionala jamforelser hoppar direkt till steg 1 och 3. Ett dataset med enheter over tid kanske lagger tyngdpunkten pa steg 2 och 4. Ibland ar nedbrytningen pa grupp (steg 5) hela poangen.

Det avgorande ar att texten ror sig fran det overgripande till det specifika, och att varje steg motiverar nasta: nulaget vacker fragan om hur vi hamnade har (tid), om det ar unikt (jamforelse), och om det galler alla (fordelning och grupp).

---

## Sammanfattning

```
Flodesschemat:

paket.R (alla beroenden)
      |
      v
  R-skript (hamta + bearbeta, en per kapitel/underkapitel)
      |
      v
  data/rds/*.rds (mellanformat, sparbart, reproducerbart)
      |
      v
  konvertera_data.R (generisk RDS → JSON)
      |
      v
  data/processed/*.json (flat, redo for D3)
      |
      v
  index.qmd (FileAttachment, OJS-importer, includes)
      |
      v
  sektioner/*.qmd (text + deklarativa grafanrop)
      |
      v
  js/*.js (D3-grafbiblioteket — funktionellt, ateranvandbart)
      |
      v
  Fardigt HTML-dokument

  Allt ovan kors av kor_allt.R (steg 1-4) eller stegvis under utveckling.
```
