# =============================================================================
# KÖR ALLT - Fullständig datapipeline
# =============================================================================
# Kör alla datahämtningsskript och konverterar till JSON.
# Användning: source("kor_allt.R")
#
# Pipeline:
#   1. Hittar alla *-hamta.R och *-bearbeta.R i data/
#   2. Kör dem i ordning (kap01, kap02, kap03, ...)
#   3. Konverterar RDS → JSON via konvertera_data.R

cat("══════════════════════════════════════════════════\n")
cat("  Fullständig datapipeline\n")
cat("══════════════════════════════════════════════════\n\n")

# Ladda paket en gång — alla skript behöver dessa
source("paket.R")

# ── Steg 1: Hämta data ──────────────────────────────────────────────────

hamta_skript <- sort(list.files("data", pattern = "-hamta\\.R$",
                                recursive = TRUE, full.names = TRUE))

cat(sprintf("Hittade %d hämtningsskript:\n", length(hamta_skript)))
for (s in hamta_skript) cat(sprintf("  • %s\n", s))
cat("\n")

for (skript in hamta_skript) {
  cat(sprintf("── Kör %s ──\n", skript))
  tryCatch(
    source(skript),
    error = function(e) cat(sprintf("  ✗ FEL i %s: %s\n", skript, e$message))
  )
}

# ── Steg 2: Bearbeta data (om det finns bearbetningsskript) ──────────────

bearbeta_skript <- sort(list.files("data", pattern = "-bearbeta\\.R$",
                                   recursive = TRUE, full.names = TRUE))

if (length(bearbeta_skript) > 0) {
  cat(sprintf("\nHittade %d bearbetningsskript:\n", length(bearbeta_skript)))
  for (s in bearbeta_skript) cat(sprintf("  • %s\n", s))
  cat("\n")

  for (skript in bearbeta_skript) {
    cat(sprintf("── Kör %s ──\n", skript))
    tryCatch(
      source(skript),
      error = function(e) cat(sprintf("  ✗ FEL i %s: %s\n", skript, e$message))
    )
  }
}

# ── Steg 3: Konvertera RDS → JSON ───────────────────────────────────────

cat("\n── Konverterar RDS → JSON ─────────────────────────\n")
source("data/konvertera_data.R")

cat("\n══════════════════════════════════════════════════\n")
cat("  Pipeline klar! Kör render.R för att förhandsgranska.\n")
cat("══════════════════════════════════════════════════\n")
