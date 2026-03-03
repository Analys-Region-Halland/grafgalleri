# =============================================================================
# DATA_DEMOGRAFI.R — Hämta & bearbeta demografidata från SCB
# =============================================================================
# Steg 1: Hämta rådata via pxweb → spara RDS (cacheas, körs bara en gång)
# Steg 2: Bearbeta alla RDS → beräkna KPI:er, rankningar m.m. i R
# Steg 3: Exportera två JSON:
#   - demografi_regioner.json  (en rad per region, snapshot + beräkningar)
#   - demografi_tidsserier.json (en rad per region+år, alla variabler)
#
# Nya datakällor läggs till som nya sektioner i steg 1.
# Befintliga RDS hämtas inte om — radera RDS-filen för att tvinga omhämtning.
#
# Körs via: source("data/data_demografi.R")
# =============================================================================

source("paket.R")

rds_dir  <- "data/rds"
json_dir <- "data/processed"
if (!dir.exists(rds_dir))  dir.create(rds_dir, recursive = TRUE)
if (!dir.exists(json_dir)) dir.create(json_dir, recursive = TRUE)

cat("\n══ Demografi ══════════════════════════════════════\n")

# ── Hjälpfunktioner ──────────────────────────────────────────────────────────

# Rensa SCB-regionnamn ("Hallands län" → "Halland").
rensa_regionnamn <- function(namn) {
  namn |>
    str_remove("s län$") |>
    str_remove(" län$")
}

# Klassificera regiontyp utifrån SCB-kod
regiontyp <- function(kod) {
  case_when(
    kod == "00"     ~ "riket",
    nchar(kod) == 2 ~ "lan",
    nchar(kod) == 4 ~ "kommun",
    TRUE ~ NA_character_
  )
}

# Extrahera standardiserad df (en värdekolumn) från pxweb-resultat
pxweb_till_df <- function(px_data, värde_namn = "befolkning") {
  kod_df <- as.data.frame(px_data, variable.value.type = "code") |>
    select(kod = region)

  df <- as.data.frame(px_data) |>
    bind_cols(kod_df)

  num_kol <- names(df)[sapply(df, is.numeric)]
  ar_kol  <- num_kol[grepl("år|tid", names(df)[sapply(df, is.numeric)], ignore.case = TRUE)]
  värde_kol <- setdiff(num_kol, ar_kol)
  if (length(värde_kol) == 0) värde_kol <- num_kol[length(num_kol)]

  df |>
    transmute(
      kod,
      region = rensa_regionnamn(region),
      typ    = regiontyp(kod),
      ar     = as.numeric(år),
      !!värde_namn := .data[[värde_kol[1]]]
    )
}

# Extrahera flyttningsdata (tre värdekolumner) från pxweb-resultat
pxweb_flytt_till_df <- function(px_data) {
  kod_df <- as.data.frame(px_data, variable.value.type = "code") |>
    select(kod = region)

  df <- as.data.frame(px_data) |>
    bind_cols(kod_df)

  in_kol  <- grep("inrikes inflyttningar",
                   names(df), ignore.case = TRUE, value = TRUE)[1]
  ut_kol  <- grep("inrikes utflyttningar",
                   names(df), ignore.case = TRUE, value = TRUE)[1]
  net_kol <- grep("inrikes flyttnings",
                   names(df), ignore.case = TRUE, value = TRUE)
  net_kol <- setdiff(net_kol, c(in_kol, ut_kol))[1]

  df |>
    transmute(
      kod,
      region = rensa_regionnamn(region),
      typ    = regiontyp(kod),
      ar     = as.numeric(år),
      inflyttningar = .data[[in_kol]],
      utflyttningar = .data[[ut_kol]],
      flyttnetto    = .data[[net_kol]]
    )
}

# =============================================================================
# STEG 1: HÄMTA RÅDATA (cacheas som RDS)
# =============================================================================

cat("\n── Steg 1: Hämta rådata ───────────────────────────\n")

# ── 1. Folkmängd ─────────────────────────────────────────────────────────────

folkmangd_rds <- file.path(rds_dir, "folkmangd.rds")

if (file.exists(folkmangd_rds)) {
  cat("  ⏭ folkmangd.rds finns redan, hoppar över\n")
} else {
  cat("  Folkmängd...\n")

  # 1a. BefolkningNy: 1990–2024
  cat("    BefolkningNy (1990–2024)...\n")
  px_hist <- pxweb_get(
    url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101A/BefolkningNy",
    query = list(
      "Region"       = c("*"),
      "ContentsCode" = c("BE0101N1"),
      "Tid"          = c("*")
    )
  )
  df_hist <- pxweb_till_df(px_hist) |> filter(ar >= 1990)
  cat(sprintf("      %s rader (%s–%s)\n",
              format(nrow(df_hist), big.mark = " "),
              min(df_hist$ar), max(df_hist$ar)))

  # 1b. BefolkningCKM: 2025–
  cat("    BefolkningCKM (2025–)...\n")
  px_ny <- tryCatch({
    pxweb_get(
      url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101A/BefolkningCKM",
      query = list(
        "Region"       = c("*"),
        "Civilstand"   = c("SC"),
        "Alder"        = c("TotSA"),
        "ContentsCode" = c("000007ME"),
        "Tid"          = c("*")
      )
    )
  }, error = function(e) {
    cat("      ⚠ CKM-tabell:", e$message, "\n")
    NULL
  })

  if (!is.null(px_ny)) {
    df_ny <- pxweb_till_df(px_ny)
    cat(sprintf("      %s rader (%s–%s)\n",
                format(nrow(df_ny), big.mark = " "),
                min(df_ny$ar), max(df_ny$ar)))
  } else {
    df_ny <- tibble(kod = character(), region = character(),
                    typ = character(), ar = numeric(), befolkning = numeric())
  }

  folkmangd <- bind_rows(
    df_hist |> filter(!ar %in% df_ny$ar),
    df_ny
  ) |> arrange(kod, ar)

  saveRDS(folkmangd, folkmangd_rds)
  cat(sprintf("  ✓ folkmangd.rds (%s regioner, %s–%s)\n",
              n_distinct(folkmangd$kod), min(folkmangd$ar), max(folkmangd$ar)))
}

# ── 2. Inrikes flyttningar ──────────────────────────────────────────────────

flytt_rds <- file.path(rds_dir, "inrikes_flytt.rds")

if (file.exists(flytt_rds)) {
  cat("  ⏭ inrikes_flytt.rds finns redan, hoppar över\n")
} else {
  cat("  Inrikes flyttningar...\n")

  # 2a. Flyttningar: 1990–1996
  cat("    Flyttningar (1990–1996)...\n")
  px_flytt_hist <- pxweb_get(
    url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101J/Flyttningar",
    query = list(
      "Region"       = c("*"),
      "ContentsCode" = c("BE0101C7", "BE0101C8", "BE0101C9"),
      "Tid"          = c("*")
    )
  )
  df_flytt_hist <- pxweb_flytt_till_df(px_flytt_hist) |> filter(ar >= 1990)
  cat(sprintf("      %s rader (%s–%s)\n",
              format(nrow(df_flytt_hist), big.mark = " "),
              min(df_flytt_hist$ar), max(df_flytt_hist$ar)))

  # 2b. Flyttningar97: 1997–2024
  cat("    Flyttningar97 (1997–2024)...\n")
  px_flytt_97 <- pxweb_get(
    url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101J/Flyttningar97",
    query = list(
      "Region"       = c("*"),
      "ContentsCode" = c("BE0101A2", "BE0101A3", "BE0101A4"),
      "Tid"          = c("*")
    )
  )
  df_flytt_97 <- pxweb_flytt_till_df(px_flytt_97)
  cat(sprintf("      %s rader (%s–%s)\n",
              format(nrow(df_flytt_97), big.mark = " "),
              min(df_flytt_97$ar), max(df_flytt_97$ar)))

  # 2c. Flyttningar97CKM: 2025–
  cat("    Flyttningar97CKM (2025–)...\n")
  px_flytt_ckm <- tryCatch({
    pxweb_get(
      url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101J/Flyttningar97CKM",
      query = list(
        "Region"       = c("*"),
        "ContentsCode" = c("0000086D", "0000086E", "0000086C"),
        "Tid"          = c("*")
      )
    )
  }, error = function(e) {
    cat("      ⚠ CKM-tabell:", e$message, "\n")
    NULL
  })

  if (!is.null(px_flytt_ckm)) {
    df_flytt_ckm <- pxweb_flytt_till_df(px_flytt_ckm)
    cat(sprintf("      %s rader (%s–%s)\n",
                format(nrow(df_flytt_ckm), big.mark = " "),
                min(df_flytt_ckm$ar), max(df_flytt_ckm$ar)))
  } else {
    df_flytt_ckm <- tibble(kod = character(), region = character(),
                           typ = character(), ar = numeric(),
                           inflyttningar = numeric(), utflyttningar = numeric(),
                           flyttnetto = numeric())
  }

  inrikes_flytt <- bind_rows(
    df_flytt_hist |> filter(!ar %in% df_flytt_97$ar),
    df_flytt_97   |> filter(!ar %in% df_flytt_ckm$ar),
    df_flytt_ckm
  ) |> arrange(kod, ar)

  saveRDS(inrikes_flytt, flytt_rds)
  cat(sprintf("  ✓ inrikes_flytt.rds (%s regioner, %s–%s)\n",
              n_distinct(inrikes_flytt$kod), min(inrikes_flytt$ar), max(inrikes_flytt$ar)))
}

# ── 3. Befolkningsförändringar (födda, döda, utrikes flytt) ────────────────

komp_rds <- file.path(rds_dir, "bef_komponenter.rds")

if (file.exists(komp_rds)) {
  cat("  ⏭ bef_komponenter.rds finns redan, hoppar över\n")
} else {
  cat("  Befolkningsförändringar (alla komponenter)...\n")

  # Förändringskoder:
  #   115 = levande födda, 130 = döda, 135 = födelseöverskott
  #   170 = inrikes inflyttningar, 190 = inrikes utflyttningar, 250 = inrikes flyttnetto
  #   175 = invandringar, 220 = utvandringar, 260 = invandringsöverskott (utrikes netto)
  forandr_koder <- c("115", "130", "135", "170", "190", "250", "175", "220", "260")

  # 3a. BefforandrKvRLK: 2000–2024
  cat("    BefforandrKvRLK (2000–2024)...\n")
  px_komp_hist <- pxweb_get(
    url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101G/BefforandrKvRLK",
    query = list(
      "Region"       = c("*"),
      "Forandringar" = forandr_koder,
      "Period"       = c("hel"),
      "Kon"          = c("1+2"),
      "ContentsCode" = c("000002Z9"),
      "Tid"          = c("*")
    )
  )

  # Konvertera till df med koder (kolumnnamnet är "förändringar")
  df_komp_hist_raw  <- as.data.frame(px_komp_hist)
  df_komp_hist_kod  <- as.data.frame(px_komp_hist, variable.value.type = "code")
  värde_kol_hist    <- names(df_komp_hist_raw)[sapply(df_komp_hist_raw, is.numeric)][1]

  df_komp_hist <- df_komp_hist_raw |>
    mutate(
      kod         = df_komp_hist_kod$region,
      forandr_kod = df_komp_hist_kod$`förändringar`
    ) |>
    transmute(
      kod,
      region = rensa_regionnamn(region),
      typ    = regiontyp(kod),
      ar     = as.numeric(år),
      forandr_kod,
      värde  = .data[[värde_kol_hist]]
    ) |>
    filter(ar >= 2000)

  cat(sprintf("      %s rader (%s–%s)\n",
              format(nrow(df_komp_hist), big.mark = " "),
              min(df_komp_hist$ar), max(df_komp_hist$ar)))

  # 3b. BefforandrKvRLKCKM: 2025–
  cat("    BefforandrKvRLKCKM (2025–)...\n")
  px_komp_ckm <- tryCatch({
    pxweb_get(
      url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101G/BefforandrKvRLKCKM",
      query = list(
        "Region"       = c("*"),
        "Forandringar" = forandr_koder,
        "Period"       = c("hel"),
        "Kon"          = c("TotSa"),
        "ContentsCode" = c("000007TB"),
        "Tid"          = c("*")
      )
    )
  }, error = function(e) {
    cat("      ⚠ CKM-tabell:", e$message, "\n")
    NULL
  })

  if (!is.null(px_komp_ckm)) {
    df_komp_ckm_raw  <- as.data.frame(px_komp_ckm)
    df_komp_ckm_kod  <- as.data.frame(px_komp_ckm, variable.value.type = "code")
    värde_kol_ckm    <- names(df_komp_ckm_raw)[sapply(df_komp_ckm_raw, is.numeric)][1]

    df_komp_ckm <- df_komp_ckm_raw |>
      mutate(
        kod         = df_komp_ckm_kod$region,
        forandr_kod = df_komp_ckm_kod$`förändringar`
      ) |>
      transmute(
        kod,
        region = rensa_regionnamn(region),
        typ    = regiontyp(kod),
        ar     = as.numeric(år),
        forandr_kod,
        värde  = .data[[värde_kol_ckm]]
      )
    cat(sprintf("      %s rader (%s–%s)\n",
                format(nrow(df_komp_ckm), big.mark = " "),
                min(df_komp_ckm$ar), max(df_komp_ckm$ar)))
  } else {
    df_komp_ckm <- tibble(kod = character(), region = character(),
                          typ = character(), ar = numeric(),
                          forandr_kod = character(), värde = numeric())
  }

  # Kombinera, undvik dubbletter
  df_komp <- bind_rows(
    df_komp_hist |> anti_join(df_komp_ckm, by = c("kod", "ar", "forandr_kod")),
    df_komp_ckm
  )

  # Pivotera till bred form: en rad per kod+region+typ+ar
  kod_namnmap <- c(
    "115" = "fodda", "130" = "doda", "135" = "fodelsenetto",
    "170" = "inrikes_in", "190" = "inrikes_ut", "250" = "inrikes_netto",
    "175" = "invandring", "220" = "utvandring", "260" = "utrikes_netto"
  )
  bef_komponenter <- df_komp |>
    mutate(variabel = kod_namnmap[forandr_kod]) |>
    select(-forandr_kod) |>
    pivot_wider(names_from = variabel, values_from = värde) |>
    arrange(kod, ar)

  saveRDS(bef_komponenter, komp_rds)
  cat(sprintf("  ✓ bef_komponenter.rds (%s regioner, %s–%s)\n",
              n_distinct(bef_komponenter$kod),
              min(bef_komponenter$ar), max(bef_komponenter$ar)))
}

# ── 4. Åldersgrupper ─────────────────────────────────────────────────────────

alder_rds <- file.path(rds_dir, "alder_grupper.rds")

if (file.exists(alder_rds)) {
  cat("  ⏭ alder_grupper.rds finns redan, hoppar över\n")
} else {
  cat("  Åldersgrupper...\n")

  # Hjälpfunktion: konvertera pxweb-resultat med ålderskolumn
  pxweb_alder_till_df <- function(px_data) {
    kod_df <- as.data.frame(px_data, variable.value.type = "code")
    df     <- as.data.frame(px_data)

    # Hitta ålderskolumn (kodsidan)
    alder_kol <- grep("lder", names(kod_df), ignore.case = TRUE, value = TRUE)
    alder_kol <- setdiff(alder_kol, c("region"))
    if (length(alder_kol) == 0) stop("Kunde inte hitta åldersvariabel")
    alder_kol <- alder_kol[1]

    # Värdekolumn (sista numeriska)
    num_kol   <- names(df)[sapply(df, is.numeric)]
    värde_kol <- num_kol[length(num_kol)]

    df |>
      mutate(
        kod       = kod_df$region,
        alder_kod = kod_df[[alder_kol]]
      ) |>
      transmute(
        kod,
        region    = rensa_regionnamn(region),
        typ       = regiontyp(kod),
        ar        = as.numeric(år),
        alder_kod,
        befolkning = .data[[värde_kol]]
      )
  }

  # Ålderskoder: enskilda årsåldrar
  grupp_0_19    <- as.character(0:19)
  grupp_20_64   <- as.character(20:64)
  grupp_65_plus <- c(as.character(65:99), "100+")
  alla_alder    <- c(grupp_0_19, grupp_20_64, grupp_65_plus)

  # 4a. BefolkningNy med ålder (2000–2024)
  # pxweb hanterar batching om queryn överskrider cellgränsen
  cat("    BefolkningNy med ålder (2000–2024)...\n")
  cat("    (Flera API-anrop — kan ta 1–2 minuter)\n")
  px_alder_hist <- tryCatch({
    pxweb_get(
      url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101A/BefolkningNy",
      query = list(
        "Region"       = c("*"),
        "Alder"        = alla_alder,
        "ContentsCode" = c("BE0101N1"),
        "Tid"          = as.character(2000:2024)
      )
    )
  }, error = function(e) {
    cat("      ⚠ Kunde inte hämta åldersdata:", e$message, "\n")
    NULL
  })

  if (!is.null(px_alder_hist)) {
    df_alder_hist <- pxweb_alder_till_df(px_alder_hist) |> filter(ar >= 2000)
    cat(sprintf("      %s rader (%s–%s)\n",
                format(nrow(df_alder_hist), big.mark = " "),
                min(df_alder_hist$ar), max(df_alder_hist$ar)))
  } else {
    df_alder_hist <- tibble(kod = character(), region = character(),
                            typ = character(), ar = numeric(),
                            alder_kod = character(), befolkning = numeric())
  }

  # 4b. BefolkningCKM med ålder (2025–)
  # CKM-tabellen använder "100+1" istället för "100+"
  alla_alder_ckm <- c(grupp_0_19, grupp_20_64,
                      c(as.character(65:99), "100+1"))
  cat("    BefolkningCKM med ålder (2025–)...\n")
  px_alder_ckm <- tryCatch({
    pxweb_get(
      url = "https://api.scb.se/OV0104/v1/doris/sv/ssd/START/BE/BE0101/BE0101A/BefolkningCKM",
      query = list(
        "Region"       = c("*"),
        "Civilstand"   = c("SC"),
        "Alder"        = alla_alder_ckm,
        "ContentsCode" = c("000007ME"),
        "Tid"          = c("*")
      )
    )
  }, error = function(e) {
    cat("      ⚠ CKM-tabell:", e$message, "\n")
    NULL
  })

  if (!is.null(px_alder_ckm)) {
    df_alder_ckm <- pxweb_alder_till_df(px_alder_ckm)
    cat(sprintf("      %s rader (%s–%s)\n",
                format(nrow(df_alder_ckm), big.mark = " "),
                min(df_alder_ckm$ar), max(df_alder_ckm$ar)))
  } else {
    df_alder_ckm <- tibble(kod = character(), region = character(),
                           typ = character(), ar = numeric(),
                           alder_kod = character(), befolkning = numeric())
  }

  # Kombinera historisk + CKM (undvik dubbletter)
  df_alder <- bind_rows(
    df_alder_hist |> filter(!ar %in% unique(df_alder_ckm$ar)),
    df_alder_ckm
  )

  # Aggregera till tre åldersgrupper
  # Hantera både "100+" (BefolkningNy) och "100+1" (CKM)
  grupp_65_alla <- c(grupp_65_plus, "100+1")
  alder_grupper <- df_alder |>
    mutate(
      aldersgrupp = case_when(
        alder_kod %in% grupp_0_19    ~ "bef_0_19",
        alder_kod %in% grupp_20_64   ~ "bef_20_64",
        alder_kod %in% grupp_65_alla ~ "bef_65_plus"
      )
    ) |>
    filter(!is.na(aldersgrupp)) |>
    group_by(kod, region, typ, ar, aldersgrupp) |>
    summarise(befolkning = sum(befolkning, na.rm = TRUE), .groups = "drop") |>
    pivot_wider(names_from = aldersgrupp, values_from = befolkning) |>
    arrange(kod, ar)

  saveRDS(alder_grupper, alder_rds)
  cat(sprintf("  ✓ alder_grupper.rds (%s regioner, %s–%s)\n",
              n_distinct(alder_grupper$kod),
              min(alder_grupper$ar), max(alder_grupper$ar)))
}

# =============================================================================
# STEG 2: BEARBETA — beräkna KPI:er, rankningar, sammansatt tidsserie
# =============================================================================

cat("\n── Steg 2: Bearbeta ───────────────────────────────\n")

# Läs in alla RDS
folkmangd       <- readRDS(folkmangd_rds)
inrikes_flytt   <- readRDS(flytt_rds)
bef_komponenter <- readRDS(komp_rds)
alder_grupper   <- readRDS(alder_rds)

# ── Tidsserie (en rad per region + år, alla variabler samlade) ───────────────

tidsserier <- folkmangd |>
  select(kod, region, typ, ar, befolkning) |>
  full_join(
    inrikes_flytt |> select(kod, region, typ, ar, inflyttningar, utflyttningar, flyttnetto),
    by = c("kod", "region", "typ", "ar")
  ) |>
  full_join(
    bef_komponenter |> select(kod, region, typ, ar,
                              fodda, doda, fodelsenetto,
                              inrikes_in, inrikes_ut, inrikes_netto,
                              invandring, utvandring, utrikes_netto),
    by = c("kod", "region", "typ", "ar")
  ) |>
  full_join(
    alder_grupper |> select(kod, region, typ, ar,
                            bef_0_19, bef_20_64, bef_65_plus),
    by = c("kod", "region", "typ", "ar")
  ) |>
  arrange(kod, ar)

cat(sprintf("  Tidsserier: %s rader, %d kolumner\n",
            format(nrow(tidsserier), big.mark = " "), ncol(tidsserier)))

# ── Regioner (snapshot per region med beräknade KPI:er) ─────────────────────

senaste_ar <- max(folkmangd$ar)
foreg_ar   <- senaste_ar - 1

# Lännamn-karta: koppla kommunkod → lännamn
lan_karta <- folkmangd |>
  filter(typ == "lan") |>
  distinct(kod, region) |>
  rename(lan_kod = kod, lan = region)

# Beräkna snapshot
regioner <- folkmangd |>
  group_by(kod, region, typ) |>
  summarise(
    bef       = befolkning[ar == senaste_ar][1],
    bef_1999  = befolkning[ar == 1999][1],
    bef_foreg = befolkning[ar == foreg_ar][1],
    .groups   = "drop"
  ) |>
  mutate(
    tillvaxt_1999 = round((bef - bef_1999) / bef_1999 * 100, 1),
    tillvaxt_1ar  = round((bef - bef_foreg) / bef_foreg * 100, 1),
    # Koppla kommun till län via de två första siffrorna i koden
    lan_kod = if_else(typ == "kommun", substr(kod, 1, 2), NA_character_)
  ) |>
  left_join(lan_karta, by = "lan_kod") |>
  select(-lan_kod)

# Ranking: kommuner efter storlek + inom län
kommuner <- regioner |>
  filter(typ == "kommun") |>
  arrange(desc(bef)) |>
  mutate(rank_alla = row_number(), antal_alla = n()) |>
  group_by(lan) |>
  arrange(desc(bef), .by_group = TRUE) |>
  mutate(rank_ilan = row_number(), antal_ilan = n()) |>
  ungroup()

# Ranking: län efter storlek
lan_df <- regioner |>
  filter(typ == "lan") |>
  arrange(desc(bef)) |>
  mutate(rank_lan = row_number(), antal_lan = n())

# Riket (inga rankningar)
riket_df <- regioner |> filter(typ == "riket")

# Slå ihop
regioner <- bind_rows(riket_df, lan_df, kommuner) |>
  select(kod, region, typ, lan,
         bef, bef_1999, bef_foreg,
         tillvaxt_1999, tillvaxt_1ar,
         rank_lan, rank_alla, rank_ilan,
         antal_lan, antal_alla, antal_ilan) |>
  arrange(typ, kod)

cat(sprintf("  Regioner:   %d rader (%d län, %d kommuner, 1 riket)\n",
            nrow(regioner),
            sum(regioner$typ == "lan"),
            sum(regioner$typ == "kommun")))

# =============================================================================
# STEG 3: EXPORTERA JSON
# =============================================================================

cat("\n── Steg 3: Exportera JSON ─────────────────────────\n")

# Avrunda numeriska kolumner
avrunda_df <- function(df, decimaler = 1) {
  for (col in names(df)) {
    if (is.numeric(df[[col]])) {
      df[[col]] <- round(df[[col]], decimaler)
    }
  }
  df
}

# Tidsserier
ts_json <- toJSON(avrunda_df(tidsserier, 0), dataframe = "rows",
                  pretty = FALSE, auto_unbox = TRUE)
writeLines(ts_json, file.path(json_dir, "demografi_tidsserier.json"))
cat(sprintf("  ✓ demografi_tidsserier.json (%s rader)\n",
            format(nrow(tidsserier), big.mark = " ")))

# Regioner
reg_json <- toJSON(avrunda_df(regioner, 1), dataframe = "rows",
                   pretty = FALSE, auto_unbox = TRUE, na = "null")
writeLines(reg_json, file.path(json_dir, "demografi_regioner.json"))
cat(sprintf("  ✓ demografi_regioner.json (%d regioner)\n", nrow(regioner)))

cat("\n══ Demografi klar ═════════════════════════════════\n")
