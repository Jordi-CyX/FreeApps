# FreeApps

**Live:** https://jordi-cyx.github.io/FreeApps/  
**Army Grow:** https://jordi-cyx.github.io/FreeApps/army-grow/  
**FastFood:** https://jordi-cyx.github.io/FreeApps/fastfood/  
**MergeBlox:** https://jordi-cyx.github.io/FreeApps/mergeblox/  
**PuzzleJam:** https://jordi-cyx.github.io/FreeApps/puzzlejam/  
**Repo:** https://github.com/Jordi-CyX/FreeApps

Gratis mini-games **zonder advertenties, zonder paywalls en zonder tracking**. Alles is pure HTML/JS/Canvas, zonder externe libraries. Werkt offline (PWA) en is bedoeld voor GitHub Pages en iPhone Safari ("Zet op beginscherm").

Games nu: **Army Grow** – poortjes-runner; **FastFood** – idle-restaurantgame (zoals Eatventure); **MergeBlox** – 2048-achtige blokjes-merge (4 standen); **PuzzleJam** – parkeerpuzzel. Army Grow: (50 levels, 3 standen).

## Mapstructuur

```
index.html, hub.js, hub.css   De hub (game-kiezer)
config.json                   ALLES wat je zonder code kunt aanpassen
manifest.webmanifest          PWA-manifest (naam FreeApps)
sw.js                         Service worker (offline)
update-banner.js              Registreert sw.js + toont de update-melding (hub en alle games)
assets/
  background.png              Achtergrondafbeelding hub (optioneel)
  banner.png                  Banner/logo bovenaan de hub (optioneel)
  icons/
    app-192.png  app-512.png  App-icoon (PWA)
    app-maskable-512.png      Maskable icoon (Android)
    apple-touch-icon.png      180x180, iPhone beginscherm
    army-grow.png             Icoon van de game-kaart (512x512)
army-grow/                    De game (index.html, game.js, levels.js, style.css)
fastfood/                      FastFood (index.html, data.js, sim.js, render.js, ui.js, style.css, icon-180.png)
mergeblox/                    MergeBlox (index.html, logic.js, game.js, style.css, icon-180.png)
puzzlejam/                    PuzzleJam (index.html, levels.js, game.js, style.css, icon-180.png)
(tools/ en assets/raw/ staan alleen lokaal en zitten niet in deze repo, zie .gitignore)
```

## Uiterlijk aanpassen zonder code (config.json)

Open `config.json` en pas aan:

| Veld | Betekenis |
|---|---|
| `title`, `subtitle`, `sectionTitle`, `footer` | Teksten op de hub |
| `colors.background` | Achtergrondkleur |
| `colors.backgroundGlow` | Gloed bovenaan (optioneel) |
| `colors.accent` | Knoppen en markeringen |
| `colors.card` | Kaartkleur (bv. `rgba(255,255,255,0.08)`) |
| `colors.text` | Tekstkleur |
| `backgroundImage` | Pad naar achtergrondplaatje, bv. `assets/background.png` |
| `banner` | Pad naar banner/logo, bv. `assets/banner.png` |
| `soonCard` | De grijze "Binnenkort meer games"-kaart (`enabled: false` verbergt hem) |
| `games` | Lijst met games; **de volgorde in de lijst is de volgorde op de hub** |

Per game: `name`, `description`, `icon` (pad naar plaatje), `path` (map van de game, eindigt op `/`), `tags` (optioneel), `enabled` (`false` = verbergen) en `progress` (optioneel, toont "Level 3/12 · ★ 5" uit localStorage).

Ontbreekt een plaatje (achtergrond, banner of icoon)? Dan valt de hub netjes terug: zonder achtergrond/banner wordt de standaardkleur/het app-icoon getoond, en een game zonder icoon krijgt een gekleurd vakje met de beginletter. Alle paden zijn **relatief**, dus het werkt op een GitHub Pages-subpad.

### Plaatjes vervangen (bv. door Canva-ontwerpen)

Vervang de PNG's met **dezelfde bestandsnaam**; er hoeft niets anders te veranderen:

- `assets/icons/app-192.png` (192×192), `app-512.png` (512×512), `app-maskable-512.png` (512×512, belangrijke inhoud binnen de middelste 80%), `apple-touch-icon.png` (180×180)
- `assets/icons/army-grow.png` (512×512, vierkant) – kaart van Army Grow
- `assets/banner.png` (ca. 1200×380) en `assets/background.png` (ca. 1080×1920, staand)

Daarna in `sw.js` het getal van `CACHE` ophogen (bv. `freeapps-v3`), zodat telefoons de nieuwe plaatjes ophalen. Op iPhone: het icoon op het beginscherm wordt pas vernieuwd als je de app van het beginscherm verwijdert en opnieuw toevoegt.

## Een nieuwe game toevoegen

1. Maak een map, bv. `mijn-game/`, met een `index.html` (en eigen js/css). Gebruik **alleen relatieve paden** (`game.js`, niet `/game.js`).
2. Voeg een home-knop toe: `<a href="../">Terug naar FreeApps</a>`.
3. Zet een icoon neer: `assets/icons/mijn-game.png` (512×512).
4. Voeg een blok toe aan `games` in `config.json`:
   ```json
   { "id": "mijn-game", "name": "Mijn Game", "description": "Korte uitleg.",
     "icon": "assets/icons/mijn-game.png", "path": "mijn-game/", "tags": ["Puzzel"] }
   ```
5. Zet de bestanden van de game in de lijst `ASSETS` in `sw.js` (zodat hij offline werkt) en verhoog `CACHE`.
6. Commit en push. Klaar.

Gebruik voor opslag een eigen localStorage-sleutel, bv. `freeapps.mijn-game.v1`.

## Update-melding

Zodra er een nieuwe versie live staat, verschijnt bovenaan de app een roze balk **"ER IS EEN NIEUWE VERSIE BESCHIKBAAR – Tik om te vernieuwen"**. Een tik laadt de app opnieuw met de nieuwe versie.

- **Releasen = CACHE in sw.js verhogen** (bv. freeapps-v9 → freeapps-v10) en pushen. Zonder nieuwe CACHE-naam ziet de browser geen nieuwe service worker en komt er geen balk.
- update-banner.js (geladen door de hub met <script src="update-banner.js"> en door elke game met <script src="../update-banner.js">) registreert de service worker, controleert bij het openen en zodra de app weer zichtbaar wordt (beginscherm-app) op een nieuwe versie, en toont de balk als er een nieuwe worker klaarstaat. Een nieuwe game moet dit script dus ook includen (en zelf geen service worker registreren).
- De nieuwe service worker wacht (waiting) tot de gebruiker tikt; dan krijgt hij SKIP_WAITING, neemt hij het over en herlaadt de pagina precies één keer. Bij de allereerste installatie verschijnt er geen balk.
- Voortgang staat in localStorage, dus herladen midden in een game is veilig.
- Test (alleen lokaal): node tools/test-update.mjs (poort 9377/9378; simuleert een release door CACHE in de geserveerde sw.js te wijzigen).

## Hosten op GitHub Pages

1. Maak een repo (bv. `FreeApps`) en zet de **inhoud van deze map** in de root.
2. Settings → Pages → Branch `main`, map `/ (root)`.
3. Je hub staat op `https://<gebruiker>.github.io/FreeApps/`. Army Grow op `.../FreeApps/army-grow/`.
4. iPhone: open de hub in Safari → Deel → **Zet op beginscherm**. Dat installeert **FreeApps**.

## Army Grow – spelen

Sleep (of gebruik ← → / A D) om je leger door de poortjes te sturen: **+10, ×2** laten het groeien, **-5, ÷2** verkleinen het. Rode groepen vijanden trekken soldaten af. Aan het eind vecht je tegen de baas; win als er genoeg soldaten over zijn.

- **50 levels** met een geleidelijk oplopende moeilijkheid (seed-gebaseerd, zie `army-grow/levels.js`). Later komen er meer rijen, ×3/÷3-poortjes, de "minste van twee kwaden", **bewegende poortjes** (de scheiding schuift heen en weer), **bewegende hindernissen** (gele/zwarte muur; raak je hem, dan verlies je 30%) en 4 soorten bazen (brute, toren, cycloop, slijm) in 7 werelden. Elk level is altijd te winnen: de baas heeft minder levens dan de beste route oplevert.
- **Standen**: Makkelijk (snelheid 0,8×, zwakkere baas), Normaal (1×) en Moeilijk (1,4×, sterkere baas). De loopsnelheid gaat van ca. 5 (level 1) tot 8,5 (level 50) bij Normaal; Makkelijk 4–6,8, Moeilijk 7–11,9.
- Voortgang en sterren worden **per stand** bewaard in localStorage (`freeapps.armygrow.v1`, versie 2). Oude opslag wordt automatisch naar Normaal gemigreerd. De velden `unlocked` en `stars` bovenaan in die sleutel bevatten het beste van alle standen; de hub toont daaruit "Level x/50 · ★ n" (instelling `progress.total` in `config.json`).
- Sterren voor een (bijna) perfecte route, munten als score (gedeeld over alle standen). Geluid via WebAudio, met mute-knop. Geen shop, geen IAP.

Testen met de autopilot: `army-grow/?bot=1`.

## FastFood – spelen

Klanten komen binnen, gaan zitten en bestellen; koks koken aan de stations, obers brengen het eten en de klant betaalt munten. **Tik op een station** om te upgraden (×1, ×10 of Max). Bij level 10/25/50/75/100 verdubbelt de winst en kookt het station sneller; level 25 en 75 geven een extra kookplek. Huur koks en obers in, zet tafels bij en maak je personeel sneller. Haal alle **doelen** om naar het volgende restaurant te verhuizen (Snackbar → Pizzeria → Sushibar → Tacotruck → Diner → Bakkerij, daarna een nieuwe wereldtour). Verhuizen geeft **sterren**: elke ster is voor altijd +10% winst. Offline verdien je door (max 3 uur, gratis ×2). Boosts (2× winst, Turbo) zijn gratis met een korte afkoeltijd: geen reclame, geen winkel.

Bestanden: `fastfood/` (`data.js` = restaurants/prijzen/doelen, `sim.js` = spellogica, `render.js` = tekenen, `ui.js` = interface), icoon `assets/icons/fastfood.png` (512×512; de generator `tools/make-fastfood-icon.py` is alleen lokaal, niet in de repo) en `fastfood/icon-180.png`. Opslag: localStorage `freeapps.fastfood.v1`.
Debug: `fastfood/?bot=1&fast=20` (autopilot, 20× sneller). Balans zonder browser: `node tools/fastfood-balance.mjs 3` (alleen lokaal, niet in de repo). Test: `node tools/test-fastfood.mjs` (alleen lokaal, niet in de repo).

## MergeBlox – spelen

Veeg het bord om blokjes met hetzelfde getal samen te voegen tot **2048** en verder. Kies uit **4×4, 5×5, 6×6** of **Tijdrace**; de score en je beste score worden per stand bewaard in localStorage (`freeapps.mergeblox.v1`). Live: https://jordi-cyx.github.io/FreeApps/mergeblox/. Bestanden: `mergeblox/` (`logic.js` = spelregels, `game.js` = bord en interface) en icoon `assets/icons/mergeblox.png`.

## PuzzleJam – spelen

Rijd alle auto's van de volle parkeerplaats: tik of veeg, maar bots niet tegen een andere auto. **60 levels** met sterren; voortgang in localStorage (`freeapps.puzzlejam.v1`). Live: https://jordi-cyx.github.io/FreeApps/puzzlejam/. Bestanden: `puzzlejam/` (`levels.js` = levels, `game.js` = spel) en icoon `assets/icons/puzzlejam.png`.

## Testen

(Alleen lokaal, niet in de repo.) `node tools/test.mjs` (vereist Google Chrome) start een lokale server, test hub, config-fallbacks, offline cache, opslag-migratie, snelheden en speelt levels op elke stand met een bot (o.a. level 50 Moeilijk); maakt screenshots op 390×844.

## Beperkingen

- Geluid begint pas na de eerste tik (iOS-regel) en volgt de stilteschakelaar van de iPhone.
- Het icoon van de PWA wordt door iOS gecachet; zie hierboven.
- Preview lokaal: `python3 -m http.server` in deze map (service worker werkt niet via `file://`).
