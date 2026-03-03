Varje projekt har en METODIK.md i projektroten.
Läs den innan du gör strukturella ändringar,
skriver analystext, eller skapar nya kapitel/filer.

## Projektspecifik arkitektur

### Appstruktur

Detta är en interaktiv story-app (inte en vanlig Quarto-rapport).
Användaren väljer region → app.js bygger slides dynamiskt.
Texterna är datadrivna och måste genereras runtime i JS.

### Kapitelmoduler (`js/kapitel/`)

Varje tema har en mapp med **en JS-fil per slide**:

```
js/kapitel/
  demografi/             ← en mapp per tema
    index.js             ← exporterar buildDemografi(kod, ctx)
    helpers.js           ← delade hjälpfunktioner + renderMultiLine
    beeswarm.js          ← Slide 0: Folkmängd
    popchange.js         ← Slide 1: Förändring antal invånare
    popindex.js          ← Slide 2: Tillväxt i jämförelse (index)
    komponenter.js       ← Slide 3: Befolkningens komponenter
    fodelsenetto.js      ← Slide 4: Födda och döda
    inrikes-flytt.js     ← Slide 5: Inrikes flyttningar
    utrikes-flytt.js     ← Slide 6: Utrikes flyttningar
    komp-jamforelse.js   ← Slide 7: Komponenter i jämförelse
    aldersstruktur.js    ← Slide 8: Åldersstruktur
    forsorjningskvot.js  ← Slide 9: Försörjningskvot
  ekonomi.js             ← Slide 10–11 (liten fil, ej uppdelad)
```

- **En fil per slide** — renderer + narrativbyggare i samma fil
- **index.js** beräknar delat tillstånd (`s`-objektet) och anropar
  varje slides byggfunktion
- **helpers.js** innehåller delade hjälpfunktioner (fmt, ordinalSv
  etc.) och den generiska renderMultiLine-renderaren
- **app.js importerar bara index.js** — API:et är oförändrat

### Så lägger du till en ny slide

1. Skapa `js/kapitel/<tema>/<slide-namn>.js`
2. Exportera `buildKap<Namn>(kod, ctx, s)` → kapitelobjekt
3. Importera i `index.js` och lägg till i return-arrayen
4. Om sliden behöver nya delade beräkningar, utöka `buildShared()`

### Så lägger du till ett nytt tema

1. Skapa `js/kapitel/<tema>/` med samma mönster (index.js + slides)
2. Registrera i app.js THEMES-array + importera i chaptersReady

### Kapitel-objekt

Varje slide-fil returnerar ett kapitelobjekt:
```js
{
  key: "unik-nyckel",
  accentColor: "#hex",
  eyebrow: "Temanamn",
  title: "Kapiteltitel",
  bigNumber: "123 456",
  bigCtx: "kort kontext",
  narrative: "<p>HTML-narrativ...</p>",
  transition: "Brygga till nästa kapitel",
  render: (el) => renderFunktion(el, kod, ctx),
  renderContext: null | (el) => kontextPanel(el, kod, ctx)
}
```

### ctx-objekt

`buildChapterData` skickar ett gemensamt `ctx`-objekt till alla temamoduler:
```js
{ befData, befKontext, regMeta, empData, indData }
```

### Konventioner

- Narrativ skrivs som template literals med dynamiska värden
- Stilguide i METODIK.md §10 gäller även för JS-genererad text
- Delade hjälpfunktioner lever i `helpers.js` per tema
- Varje slide-fil importerar bara de helpers den behöver
- Renderare lever i sin respektive slide-fil

## Datapipeline

### Flöde

```
data/data_demografi.R  (pxweb → SCB)
        ↓
data/rds/*.rds         (mellanformat)
        ↓
data/konvertera_data.R (generisk RDS → JSON)
        ↓
data/processed/*.json  (flat array-of-objects för D3)
```

### pxweb-mönster

- Använd `pxweb_get()` mot SCB:s API
- **Eliminate**: utelämna variabler (Kön, Ålder, Civilstånd m.m.)
  från queryn → SCB returnerar totaler
- Ange bara de dimensioner du vill bryta ner på
- Använd `"*"` för Region och filtrera på tidsperiod

### Innan du skriver kod — verifiera mot API:et

SCB byter ibland tabellstruktur. Nya tabeller (ofta med suffix
`CKM`) kan ha andra ContentsCode, andra variabel-ID:n, och
andra regler för eliminate. **Innan du skriver en pxweb-query:**

1. Hämta tabellens metadata (GET mot tabell-URL:en) och
   kontrollera variabelnamn, koder och eliminate-stöd
2. Kolla om det finns en **separat tabell för senaste året**
   (t.ex. `BefolkningNy` = –2024, `BefolkningCKM` = 2025–)
3. Jämför ContentsCode mellan tabellerna — de kan skilja sig
4. Wrappa nyare tabeller i `tryCatch` — de kan tillkomma/försvinna

### Regionkoder — viktigt

SCB:s regionkoder skiljer län från kommun:
- `"00"` = Riket
- 2-siffriga (`"01"`–`"25"`) = län
- 4-siffriga (`"0114"`–`"2584"`) = kommuner

**Namnen kan vara identiska** (t.ex. "Kalmar" = både län 08 och
kommun 0880). Disambiguera alltid med kolumnen `typ`:
`"riket"`, `"lan"`, `"kommun"`.

Rensa namn: ta bort "s län", " län" från SCB-etiketter.
Lägg INTE till suffix — använd `kod` + `typ` för identifiering.

### Filkonvention

- `data/data_<tema>.R` — hämtskript per tema
- Varje skript börjar med `source("paket.R")`
- Sparar till `data/rds/` med `saveRDS()`
- `konvertera_data.R` konverterar alla RDS → JSON automatiskt
