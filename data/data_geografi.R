# =============================================================================
# GEOGRAFI — Shapefile → GeoJSON för interaktiv karta
# =============================================================================
# Skapar halland_karta.json med tre lager:
#   siluett  — grannlän (bakgrund)
#   kommun   — Hallands sex kommuner (interaktiva polygoner)
#   lan      — Hallands läns kontur (helregion-gräns)
#
# Källa: SCB:s shapefiler (SWEREF99 TM)
# Reprojiceras till WGS84 (EPSG:4326) för D3.js
# =============================================================================

source("paket.R")
library(sf)
library(rmapshaper)

# ---------- Läs shapefiler ----------
kommun_shp <- st_read("Kommun_Sweref99TM.shp", quiet = TRUE)
lan_shp    <- st_read("Lan_Sweref99TM_region.shp", quiet = TRUE)

# Sätt CRS explicit (kommun-filen saknar CRS-metadata)
st_crs(kommun_shp) <- 3006  # SWEREF99 TM
st_crs(lan_shp)    <- 3006

# ---------- Lager 1: Siluett (grannlän) ----------
# VGR(14), Skåne(12), Jönköping(06), Kronoberg(07), Blekinge(10), Kalmar(08)
siluett_koder <- c("14", "12", "06", "07", "10", "08")
siluett <- lan_shp |>
  filter(LnKod %in% siluett_koder) |>
  st_transform(4326) |>
  ms_simplify(keep = 0.05, keep_shapes = TRUE) |>
  transmute(
    kod  = LnKod,
    namn = gsub("s$| län$", "", LnNamn),
    lager = "siluett"
  )

# ---------- Lager 2: Kommuner (Halland) ----------
halland_kommun_koder <- c("1380", "1381", "1382", "1383", "1384", "1315")
kommun <- kommun_shp |>
  filter(KnKod %in% halland_kommun_koder) |>
  st_transform(4326) |>
  ms_simplify(keep = 0.15, keep_shapes = TRUE) |>
  transmute(
    kod  = KnKod,
    namn = KnNamn,
    lager = "kommun"
  )

# ---------- Lager 3: Läns-kontur (Halland) ----------
lan <- lan_shp |>
  filter(LnKod == "13") |>
  st_transform(4326) |>
  ms_simplify(keep = 0.15, keep_shapes = TRUE) |>
  transmute(
    kod  = LnKod,
    namn = gsub("s$| län$", "", LnNamn),
    lager = "lan"
  )

# ---------- Slå ihop och spara ----------
karta <- bind_rows(siluett, kommun, lan)

# Spara som GeoJSON
output_path <- "data/processed/halland_karta.json"
st_write(karta, output_path, driver = "GeoJSON", delete_dsn = TRUE)

# Verifiera storlek
storlek <- file.size(output_path) / 1024
cat(sprintf("Sparade %s (%.0f KB, %d features)\n", output_path, storlek, nrow(karta)))
if (storlek > 150) {
  warning("Filen överskrider 150 KB-målet — överväg att minska keep-parametrarna")
}
