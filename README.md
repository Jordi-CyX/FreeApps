# FreeApps

**FreeApps** is het project van Jordi van den Bos om simpele spelletjes te maken zoals in advertenties van mobiele games (playable ads), maar dan **zonder advertenties en zonder betaalmuren**. Alle games zijn gewone webgames (HTML/JS/CSS) die direct in de browser werken, ook op de iPhone via Safari. Via *"Zet op beginscherm"* kun je FreeApps als app op je beginscherm zetten.

🎮 **Live:** https://jordi-cyx.github.io/freeapps/

## Structuur

Alle games staan samen in deze ene repository:

```
freeapps/
├── index.html              # FreeApps-startpagina met een overzicht van alle games
├── games.json              # Lijst van games die op de startpagina getoond worden
├── manifest.webmanifest    # Web-app-manifest van FreeApps (beginscherm / standalone)
├── icons/                  # Iconen van FreeApps (apple-touch-icon 180, 192, 512)
├── .nojekyll               # GitHub Pages: bestanden ongewijzigd serveren
└── <slug>/                 # Eén map per game
    ├── index.html          # De game zelf
    ├── manifest.webmanifest
    └── icon(en)            # Icoon van de game
```

### games.json

De startpagina bouwt het overzicht op uit `games.json`. Elk item ziet er zo uit:

```json
{
  "slug": "voorbeeld-game",
  "naam": "Voorbeeld Game",
  "beschrijving": "Korte beschrijving van de game.",
  "icoon": "voorbeeld-game/icon-192.png",
  "toegevoegd": "2026-12-15"
}
```

De kaart linkt naar `/<slug>/`. Staat er nog niets in de lijst, dan toont de startpagina *"Binnenkort de eerste games!"*.

## Lokaal bekijken

Open de map via een lokale webserver (vanwege `fetch` van `games.json`), bijvoorbeeld:

```bash
python3 -m http.server 8000
```

en ga naar http://localhost:8000/.
