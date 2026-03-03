# =============================================================================
# KONVERTERA DATA: RDS → JSON
# =============================================================================
# Generisk pipeline som läser RDS-filer och skriver JSON för D3-grafer.
# Återanvändbar för alla gallerier.
#
# Användning:
#   1. Sätt `rds_dir` till mappen med RDS-filer
#   2. Kör scriptet — alla RDS → JSON i data/processed/
#   3. Valfritt: definiera `transformeringar` för specifik databearbetning
#
# Kräver: jsonlite (via paket.R)
# =============================================================================

source("paket.R")

# ── Konfig ──────────────────────────────────────────────────────────────────

# Var ligger RDS-filerna?
rds_dir <- "data/rds"

# Var ska JSON hamna?
json_dir <- "data/processed"

# Skapa output-mapp om den inte finns
if (!dir.exists(json_dir)) dir.create(json_dir, recursive = TRUE)

# ── Hjälpfunktioner ────────────────────────────────────────────────────────

#' Rensa en tibble/data.frame för JSON-export
#' - Konverterar factors till character
#' - Tar bort NA-rader (valfritt)
#' - Avrundar numeriska kolumner
#' - Tar bort kolumner som inte behövs (t.ex. "kod")
rensa_for_json <- function(df,
                           ta_bort_kolumner = c("kod"),
                           avrunda = 2,
                           ta_bort_na = TRUE) {

  # Factors → character
  for (col in names(df)) {
    if (is.factor(df[[col]])) {
      df[[col]] <- as.character(df[[col]])
    }
  }

  # Ta bort oönskade kolumner
  kolumner_att_ta_bort <- intersect(ta_bort_kolumner, names(df))
  if (length(kolumner_att_ta_bort) > 0) {
    df <- df[, !names(df) %in% kolumner_att_ta_bort, drop = FALSE]
  }

  # Avrunda numeriska
  for (col in names(df)) {
    if (is.numeric(df[[col]])) {
      df[[col]] <- round(df[[col]], avrunda)
    }
  }

  # Ta bort rader med NA i värde-kolumner
  if (ta_bort_na) {
    num_cols <- names(df)[sapply(df, is.numeric)]
    if (length(num_cols) > 0) {
      na_mask <- rowSums(is.na(df[, num_cols, drop = FALSE])) < length(num_cols)
      df <- df[na_mask, ]
    }
  }

  df
}

#' Konvertera en enskild RDS-fil till JSON
konvertera_fil <- function(rds_path, json_path, transform_fn = NULL, ...) {
  df <- readRDS(rds_path)

  # Applicera valfri transformering
  if (!is.null(transform_fn)) {
    df <- transform_fn(df)
  }

  # Rensa för JSON
  df <- rensa_for_json(df, ...)

  # Skriv JSON (compact array-of-objects)
  json_str <- toJSON(df, dataframe = "rows", pretty = FALSE, auto_unbox = TRUE)
  writeLines(json_str, json_path)

  cat(sprintf("  ✓ %s → %s (%d rader, %d kolumner)\n",
              basename(rds_path), basename(json_path), nrow(df), ncol(df)))
}

# ── Transformeringar ───────────────────────────────────────────────────────
# Definiera graf-specifika transformeringar här.
# Varje entry: rds-filnamn (utan .rds) → lista med transform_fn och ev. parametrar.
#
# Om en RDS-fil inte finns i listan konverteras den rakt av.
# Om en RDS har flera varianter (t.ex. "Antal" och "Index") kan den generera
# flera JSON-filer.

transformeringar <- list(
  # Lägg till dataset-specifika transformeringar här.
  # Exempel:
  #   folkmangd = list(transform = function(df) df |> filter(år > 2000))
  #
  # RDS-filer utan entry här konverteras rakt av.
)

# ── Kör konvertering ──────────────────────────────────────────────────────

cat("═══════════════════════════════════════════════════\n")
cat("  RDS → JSON konvertering\n")
cat("═══════════════════════════════════════════════════\n\n")

# Hitta alla RDS-filer
rds_filer <- list.files(rds_dir, pattern = "\\.rds$", full.names = TRUE)

if (length(rds_filer) == 0) {
  cat("⚠ Inga RDS-filer hittades i", rds_dir, "\n")
  cat("  Kör hamta_data.R först för att generera RDS-filerna.\n\n")
  cat("  Alternativt: kopiera RDS-filer från grafbiblioteket_shiny/data/:\n")
  cat("  file.copy(list.files('grafbiblioteket_shiny/data', '\\.rds$', full.names=TRUE),\n")
  cat("            'data/rds/', overwrite=TRUE)\n")
} else {
  cat(sprintf("Hittade %d RDS-filer i %s\n\n", length(rds_filer), rds_dir))

  lyckade <- 0
  misslyckade <- 0

  for (rds_path in rds_filer) {
    namn <- tools::file_path_sans_ext(basename(rds_path))
    json_path <- file.path(json_dir, paste0(namn, ".json"))

    # Hämta transformering (om definierad)
    tr <- transformeringar[[namn]]
    transform_fn <- if (!is.null(tr)) tr$transform else NULL

    tryCatch({
      konvertera_fil(rds_path, json_path, transform_fn = transform_fn)
      lyckade <- lyckade + 1
    }, error = function(e) {
      cat(sprintf("  ✗ %s: %s\n", basename(rds_path), e$message))
      misslyckade <<- misslyckade + 1
    })
  }

  cat(sprintf("\nKlart! %d lyckade, %d misslyckade.\n", lyckade, misslyckade))
}

cat("\n═══════════════════════════════════════════════════\n")
