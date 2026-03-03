# =============================================================================
# RENDER - Statistik om Halland
# =============================================================================
# Kör hela detta skript: Ctrl+Shift+Enter (RStudio)
#
# Pipeline:
#   1. Kör kor_allt.R              (hämtar + konverterar all data)
#   2. Kör detta script            (preview i webbläsare)

# Stoppa eventuell tidigare preview
try(quarto::quarto_preview_stop(), silent = TRUE)
Sys.sleep(1)

# Preview (väljer automatiskt ledig port)
quarto::quarto_preview("index.qmd", browse = TRUE)
