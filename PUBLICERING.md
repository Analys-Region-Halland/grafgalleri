# Publicering via GitHub Pages

## Organisation
Projekt publiceras under **Analys-Region-Halland** på GitHub:
https://github.com/Analys-Region-Halland

Publicerade sidor får adressen:
`https://analys-region-halland.github.io/{reponamn}/`

## Steg för steg

### 1. Skapa repo
Gå till https://github.com/organizations/Analys-Region-Halland/repositories/new
- Namnge repot (gemener, bindestreck)
- Välj **Public** (krävs för gratis GitHub Pages)
- Skapa tomt (ingen README)

### 2. Initiera och pusha lokalt
```bash
cd projektmapp
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/Analys-Region-Halland/{reponamn}.git
git branch -M main
git push -u origin main
```

### 3. Publicera med Quarto
```bash
quarto publish gh-pages
```

Quarto renderar, skapar en `gh-pages`-branch och pushar automatiskt.

### 4. Aktivera GitHub Pages (vid första publicering)
1. Gå till repots **Settings > Pages**
2. Source: **Deploy from a branch**
3. Branch: **gh-pages** / **/ (root)**
4. Klicka **Save**

Sidan är live inom ett par minuter.

### 5. Uppdatera
Vid efterföljande uppdateringar räcker:
```bash
quarto publish gh-pages --no-prompt
```

## Autentisering
Om du får `Permission denied` vid push, kontrollera att rätt GitHub-konto används:
```bash
git remote set-url origin https://{ditt-användarnamn}@github.com/Analys-Region-Halland/{reponamn}.git
```

## Tips
- Lägg till `--no-browser` om du inte vill att en flik öppnas efter publicering
- Hard-refresh (**Ctrl+Shift+R**) för att se uppdateringar — GitHub Pages cachar aggressivt
- `_publish.yml` skapas automatiskt efter första publicering och sparar konfigurationen
