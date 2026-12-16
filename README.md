# FreeApps

**Live:** https://jordi-cyx.github.io/FreeApps/  
**Army Grow:** https://jordi-cyx.github.io/FreeApps/army-grow/  
**FastFood:** https://jordi-cyx.github.io/FreeApps/fastfood/  
**MergeBlox:** https://jordi-cyx.github.io/FreeApps/mergeblox/  
**PuzzleJam:** https://jordi-cyx.github.io/FreeApps/puzzlejam/  
**Commander Force:** https://jordi-cyx.github.io/FreeApps/commander-force/  
**Pin Fall:** https://jordi-cyx.github.io/FreeApps/pullthepin/  
**Mixin':** https://jordi-cyx.github.io/FreeApps/watersort/  
**Screw Loose:** https://jordi-cyx.github.io/FreeApps/screwjam/  
**Saving Lines:** https://jordi-cyx.github.io/FreeApps/drawtosave/  
**Birdy Flap:** https://jordi-cyx.github.io/FreeApps/flappy/  
**Tangled:** https://jordi-cyx.github.io/FreeApps/tanglerope/  
**FarmIdle:** https://jordi-cyx.github.io/FreeApps/idlefarm/  
**Mine Grid:** https://jordi-cyx.github.io/FreeApps/minesweeper/  
**Patience:** https://jordi-cyx.github.io/FreeApps/solitaire/  
**Mazy:** https://jordi-cyx.github.io/FreeApps/mazy/  
**Stack Up:** https://jordi-cyx.github.io/FreeApps/stackup/  
**Park Builder:** https://jordi-cyx.github.io/FreeApps/parkbuilder/  
**Helix Drop:** https://jordi-cyx.github.io/FreeApps/helixdrop/  
**Repo:** https://github.com/Jordi-CyX/FreeApps

Gratis mini-games **zonder advertenties, zonder paywalls en zonder tracking**. Alles is pure HTML/JS/Canvas, zonder externe libraries. Werkt offline (PWA) en is bedoeld voor GitHub Pages en iPhone Safari ("Zet op beginscherm").

Games nu: **Army Grow** – poortjes-runner; **FastFood** – idle-restaurantgame (zoals Eatventure); **MergeBlox** – 2048-achtige blokjes-merge (4 standen); **PuzzleJam** – parkeerpuzzel; **Commander Force** – teken je route, laat je leger groeien en blaas de rode vesting op (45 levels, 3 standen). Army Grow: (50 levels, 3 standen). Nieuw: **Pin Fall** – trek de pinnen in de goede volgorde; **Mixin'** – kleuren sorteren; **Screw Loose** – schroeven losdraaien; **Saving Lines** – teken een lijn om het hondje te redden; **Birdy Flap** – flapperen tussen de torens; **Tangled** – ontwar de touwen; **FarmIdle** – idle-boerderij; **Mine Grid** – tuinpuzzel met getallen; **Patience** – klassiek kaartspel. **Elke game heeft zijn eigen simpele muziek met een aan/uit-knop (🎵)**; de muziek begint pas na de eerste tik en pauzeert als je de app verlaat.

## Mapstructuur

```
index.html, hub.js, hub.css   De hub (game-kiezer)
config.json                   ALLES wat je zonder code kunt aanpassen
manifest.webmanifest          PWA-manifest (naam FreeApps)
sw.js                         Service worker (offline; alleen de hub-schil vooraf, games bij eerste keer openen)
update-banner.js              Registreert sw.js + toont de update-melding (hub en alle games)
assets/
  background.png              Achtergrondafbeelding hub (optioneel)
  banner.png                  Banner/logo bovenaan de hub (optioneel)
  icons/
    app-192.png  app-512.png  App-icoon (PWA)
    app-maskable-512.png      Maskable icoon (Android)
    apple-touch-icon.png      180x180, iPhone beginscherm
    army-grow.png             Icoon van de game-kaart (512x512)
    commander-force.png       Icoon van Commander Force (512x512, voorlopig een eigen placeholder)
army-grow/                    De game (index.html, game.js, levels.js, style.css)
fastfood/                      FastFood (index.html, data.js, sim.js, render.js, ui.js, style.css, icon-180.png)
mergeblox/                    MergeBlox (index.html, logic.js, game.js, style.css, icon-180.png)
puzzlejam/                    PuzzleJam (index.html, levels.js, game.js, style.css, icon-180.png)
commander-force/              Commander Force (index.html, table.js, logic.js, game.js, style.css, icon-180.png)
music.js                      Gedeelde muziekmodule (window.FAMusic, procedureel met WebAudio, geen audiobestanden)
pullthepin/                   Pin Fall (index.html, levels.js, logic.js, game.js, style.css, icon-180.png)
watersort/                    Mixin' (index.html, levels.js, logic.js, game.js, style.css, icon-180.png)
screwjam/                     Screw Loose (index.html, table.js, logic.js, game.js, style.css, icon-180.png)
drawtosave/                   Saving Lines (index.html, levels.js, logic.js, game.js, style.css, icon-180.png)
flappy/                       Birdy Flap (index.html, logic.js, game.js, style.css, icon-180.png)
tanglerope/                   Tangled (index.html, levels.js, logic.js, game.js, style.css, icon-180.png)
idlefarm/                     FarmIdle (index.html, logic.js, game.js, style.css, icon-180.png)
minesweeper/                  Mine Grid (index.html, logic.js, game.js, style.css, icon-180.png)
solitaire/                    Patience (index.html, logic.js, game.js, style.css, icon-180.png)
mazy/                         Mazy (index.html, logic.js, game.js, style.css, icon-180.png)
stackup/                      Stack Up (index.html, logic.js, game.js, style.css, icon-180.png)
parkbuilder/                  Park Builder (index.html, logic.js, game.js, style.css, icon-180.png)
helixdrop/                    Helix Drop (index.html, logic.js, game.js, style.css, icon-180.png)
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

Bovenaan de hub staat een keuzemenu waarmee je games per categorie filtert. De categorie komt uit `category` per game (bv. `"Puzzel"`, `"Reflex & actie"`, `"Idle & bouwen"`, `"Klassiekers"`); het menu toont alleen categorieën die bestaan, met het aantal games, en onthoudt de laatste keuze (localStorage `freeapps.hub.category`). Games zonder `category` staan alleen onder "Alle games". De volgorde in het menu is vast: Puzzel, Reflex & actie, Idle & bouwen, Klassiekers; onbekende categorieën komen daarna in de volgorde van config.json (zie `PREF` in hub.js).

**Favorieten:** elke tegel heeft rechtsboven een ster. Tik op de ster om een game favoriet te maken of weer te verwijderen (de game gaat daarbij niet open). Favorieten staan in localStorage (`freeapps.hub.favorites`, een lijst met game-ids). Zodra er minstens één favoriet is, staat in het keuzemenu direct na "Alle games" de optie "Favorieten (n)". In de andere weergaven staan je favorieten bovenaan. Staat het menu op Favorieten en verwijder je de laatste favoriet, dan springt het terug naar "Alle games".

Ontbreekt een plaatje (achtergrond, banner of icoon)? Dan valt de hub netjes terug: zonder achtergrond/banner wordt de standaardkleur/het app-icoon getoond, en een game zonder icoon krijgt een gekleurd vakje met de beginletter. Alle paden zijn **relatief**, dus het werkt op een GitHub Pages-subpad.

### Plaatjes vervangen (bv. door Canva-ontwerpen)

Vervang de PNG's met **dezelfde bestandsnaam**; er hoeft niets anders te veranderen:

- `assets/icons/app-192.png` (192×192), `app-512.png` (512×512), `app-maskable-512.png` (512×512, belangrijke inhoud binnen de middelste 80%), `apple-touch-icon.png` (180×180)
- `assets/icons/army-grow.png` (512×512, vierkant) – kaart van Army Grow
- `assets/banner.png` (ca. 1200×380) en `assets/background.png` (ca. 1080×1920, staand)

Daarna in `sw.js` het getal van `CACHE` ophogen (bv. `freeapps-v3`), zodat telefoons de nieuwe plaatjes ophalen. Op iPhone: het icoon op het beginscherm wordt pas vernieuwd als je de app van het beginscherm verwijdert en opnieuw toevoegt.

## Een nieuwe game toevoegen

1. Maak een map, bv. `mijn-game/`, met een `index.html` (en eigen js/css). Gebruik **alleen relatieve paden** (`game.js`, niet `/game.js`).
2. Voeg een home-knop toe: `<a href="../">Terug naar FreeApps</a>`, en kopieer de `html.fa-banner`-regels uit een andere game (zie *Update-melding*) zodat de update-balk de knop niet bedekt.
3. Zet een icoon neer: `assets/icons/mijn-game.png` (512×512).
4. Voeg een blok toe aan `games` in `config.json`:
   ```json
   { "id": "mijn-game", "name": "Mijn Game", "description": "Korte uitleg.",
     "icon": "assets/icons/mijn-game.png", "path": "mijn-game/", "tags": ["Puzzel"] }
   ```
5. Zet het icoon `assets/icons/mijn-game.png` in de lijst `SHELL` in `sw.js` en verhoog `CACHE`. De bestanden van de game zelf hoeven niet in `sw.js`: de service worker slaat ze automatisch op zodra iemand de game voor het eerst opent. Bestaat het icoon nog niet, zet het dan in `OPTIONAL` in plaats van `SHELL`; een ontbrekend bestand daar breekt de installatie niet.
6. Commit en push. Klaar.

Gebruik voor opslag een eigen localStorage-sleutel, bv. `freeapps.mijn-game.v1`.

## Update-melding

Zodra er een nieuwe versie live staat, verschijnt bovenaan de app een roze balk **"ER IS EEN NIEUWE VERSIE BESCHIKBAAR – Tik om te vernieuwen"**. Een tik laadt de app opnieuw met de nieuwe versie.

- **Releasen = CACHE in sw.js verhogen** (bv. freeapps-v9 → freeapps-v10) en pushen. Zonder nieuwe CACHE-naam ziet de browser geen nieuwe service worker en komt er geen balk.
- update-banner.js (geladen door de hub met <script src="update-banner.js"> en door elke game met <script src="../update-banner.js">) registreert de service worker, controleert bij het openen en zodra de app weer zichtbaar wordt (beginscherm-app) op een nieuwe versie, en toont de balk als er een nieuwe worker klaarstaat. Een nieuwe game moet dit script dus ook includen (en zelf geen service worker registreren).
- **De balk bedekt geen knoppen.** Zodra de balk verschijnt zet het script `html.fa-banner`, `--fa-banner-h` (hoogte van de balk, ca. 53px) en `--sat:0px` (de balk vangt de notch al op) op `<html>` en stuurt een `resize`-event. Elke game (en de hub) schuift daarmee zijn vaste bovenste knoppen omlaag, bv. in `style.css`: `html.fa-banner #hud, html.fa-banner .overlay { top: var(--fa-banner-h) }`, en gebruikt `var(--sat, env(safe-area-inset-top))` in plaats van `env(safe-area-inset-top)`. Canvas-games meten hun speelveld aan de hand van de HUD (`getBoundingClientRect`) en herberekenen bij `resize`. Een nieuwe game moet dit dus ook doen.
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

## Pin Fall – spelen

Trek de pinnen in de goede volgorde, zodat het goud bij de held valt en lava en bommen bij hem wegblijven. **45 levels** met sterren (minder pinnen = meer sterren), hints met munten. Voortgang in localStorage (`freeapps.pullthepin.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/pullthepin/. Bestanden: `pullthepin/` (levels.js, logic.js, game.js, style.css) en icoon `assets/icons/pullthepin.png`.

## Mixin' – spelen

Tik op een buisje en daarna op een ander buisje om de kleuren over te gieten, tot elk buisje maar één kleur heeft. **60 levels** met sterren, ongedaan maken, een extra buisje en optionele symbolen op de kleuren voor kleurenblinden. Voortgang in localStorage (`freeapps.watersort.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/watersort/. Bestanden: `watersort/` (levels.js, logic.js, game.js, style.css) en icoon `assets/icons/watersort.png`.

## Screw Loose – spelen

Tik de losse schroeven eruit: drie van dezelfde kleur vullen een doos, de plaatjes vallen weg. Past een schroef nergens, dan gaat hij in de bak van 5 – is die vol, dan heb je verloren. **48 levels** met sterren (minder boosters = meer sterren), gratis terugzetten en extra plek. Voortgang in localStorage (`freeapps.screwjam.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/screwjam/. Bestanden: `screwjam/` (table.js, logic.js, game.js, style.css) en icoon `assets/icons/screwjam.png`.

## Saving Lines – spelen

Teken één lijn om het hondje te beschermen en laat los: de bijen komen! Overleef 10 seconden. **36 levels** met spijkers, water en bewegende platforms; met hint en een sneller-knop. Voortgang in localStorage (`freeapps.drawtosave.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/drawtosave/. Bestanden: `drawtosave/` (levels.js, logic.js, game.js, style.css) en icoon `assets/icons/drawtosave.png`.

## Birdy Flap – spelen

Tik, klik of druk op spatie om te flapperen en vlieg door de openingen tussen de torens; elke opening is een punt. Haal **medailles** en speel nieuwe vogelkleuren vrij (**3 vogels**). Het hoogste aantal punten (`best`) staat in localStorage (`freeapps.flappy.v1`) en wordt op de hub als "Beste" getoond. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/flappy/. Bestanden: `flappy/` (logic.js, game.js, style.css) en icoon `assets/icons/flappy.png`.

## Tangled – spelen

Sleep de pinnetjes naar lege gaatjes tot geen enkel touw een ander touw meer kruist (rode stippen laten de kruisingen zien). **36 levels** met sterren en ongedaan maken. Voortgang in localStorage (`freeapps.tanglerope.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/tanglerope/. Bestanden: `tanglerope/` (levels.js, logic.js, game.js, style.css) en icoon `assets/icons/tanglerope.png`.

## FarmIdle – spelen

Oogst gewassen, houd kippen, koeien en schapen en verkoop alles op de markt. Breid je boerderij uit in **6 levels**; je verdient tot 2 uur offline door. Voortgang in localStorage (`freeapps.idlefarm.v1`); het hub-label toont je boerderij-level. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/idlefarm/. Bestanden: `idlefarm/` (logic.js, game.js, style.css) en icoon `assets/icons/idlefarm.png`.

## Mine Grid – spelen

Graaf de tuin open zonder een molshoop te raken. **3 standen** (Makkelijk, Normaal, Moeilijk), vlaggen met een lange tik of de Vlag-knop, en optioneel "zonder gokken". Beste tijden staan in localStorage (`freeapps.minesweeper.v1`); de game heeft geen level-voortgang en dus geen `progress` in config.json. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/minesweeper/. Bestanden: `minesweeper/` (logic.js, game.js, style.css) en icoon `assets/icons/minesweeper.png`.

## Patience – spelen

Klassiek patience (Klondike): sleep kaarten of tik erop en bouw de vier stapels van aas tot heer. Trek **1 of 3 kaarten**, met onbeperkt ongedaan maken, hints en automatisch afmaken; standaard krijg je alleen winbare spellen. Statistieken in localStorage (`freeapps.solitaire.v1`); geen level-voortgang, dus geen `progress` in config.json. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/solitaire/. Bestanden: `solitaire/` (logic.js, game.js, style.css) en icoon `assets/icons/solitaire.png`.

## Mazy – spelen

Veeg of sleep je poppetje door het doolhof naar de uitgang, of gebruik de pijltjestoetsen. Verzamel onderweg muntjes en haal de uitgang snel voor 3 sterren. **40 levels** die steeds groter worden. Voortgang in localStorage (`freeapps.mazy.v1`). Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/mazy/. Bestanden: `mazy/` (logic.js, game.js, style.css) en icoon `assets/icons/mazy.png`. Categorie in config.json: `Puzzel`.

## Stack Up – spelen

Een blok schuift heen en weer: tik, klik of druk op spatie om het op de toren te laten vallen. Wat uitsteekt wordt afgesneden; een perfecte drop houdt je blok even breed en drie perfecte drops op rij maken de toren weer breder. Haal **medailles**. Je hoogste score (`best`) staat in localStorage (`freeapps.stackup.v1`) en wordt op de hub als "Beste" getoond; geen levels, dus geen `total` in config.json. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/stackup/. Bestanden: `stackup/` (logic.js, game.js, style.css) en icoon `assets/icons/stackup.png`. Categorie in config.json: `Reflex & actie`.

## Park Builder – spelen

Bouw je eigen pretpark met attracties en kraampjes, ontvang bezoekers, huur personeel in en pas de entreeprijs aan. Breid je park uit in **6 levels** (van Buurtparkje tot Wereldpark); je verdient ook offline door. Voortgang in localStorage (`freeapps.parkbuilder.v1`); het hub-label toont je park-level. Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/parkbuilder/. Bestanden: `parkbuilder/` (logic.js, game.js, style.css) en icoon `assets/icons/parkbuilder.png`. Categorie in config.json: `Idle & bouwen`.

## Helix Drop – spelen

Een bal stuitert op een toren van ringen. Sleep of veeg opzij (of gebruik de pijltjestoetsen) om de toren te draaien en laat de bal door de gaten vallen. Raak je een rood vakje, dan is de poging voorbij. Val je door 3 ringen achter elkaar zonder te stuiteren, dan komt de bal in vuur en sloopt hij de volgende ringen. Elk level heeft 12 ringen; hogere levels hebben minder gaten en meer rood. Je hoogste score (`best`) en je hoogste level staan in localStorage (`freeapps.helixdrop.v1`); de hub toont "Beste". Eigen muziek met een aan/uit-knop (🎵). Live: https://jordi-cyx.github.io/FreeApps/helixdrop/. Bestanden: `helixdrop/` (logic.js, game.js, style.css) en icoon `assets/icons/helixdrop.png`. Categorie in config.json: `Reflex & actie`.

## Testen

(Alleen lokaal, niet in de repo.) `node tools/test.mjs` (vereist Google Chrome) start een lokale server, test hub, config-fallbacks, offline cache, opslag-migratie, snelheden en speelt levels op elke stand met een bot (o.a. level 50 Moeilijk); maakt screenshots op 390×844.

## Beperkingen

- Geluid begint pas na de eerste tik (iOS-regel) en volgt de stilteschakelaar van de iPhone.
- Het icoon van de PWA wordt door iOS gecachet; zie hierboven.
- Preview lokaal: `python3 -m http.server` in deze map (service worker werkt niet via `file://`).

## Commander Force – spelen

Teken **één route** voor je groene leger (begin bij je kazerne onderaan, sleep met je vinger of muis en laat los). Je leger loopt die route na en stormt aan het eind recht op de rode vesting af. Onderweg:

- **Poortjes**: **+10** en **×2** laten je leger groeien, **−10** en **÷2** verkleinen het. Verschillende banen hebben verschillende poortjes: kies slim.
- **Rode legers** (met een getal): bij contact telt je leger af. Is jouw leger groter, dan win je en verlies je alleen zoveel soldaten als de vijand had; anders ben je verslagen. Sommige legers staan voor een sterk poortje (**bewaakt**), vanaf level 15 patrouilleren sommige heen en weer.
- **TNT-vaten**: loop je erlangs, dan ontploft het en haalt het ca. 65% van alle rode legers in de buurt weg (met knal, rook en schermtrilling).
- **Kisten** (+soldaten), **munten** en **rotsen** (je route kan er niet doorheen; zoek de opening).
- Je **inkt** is beperkt: de balk onderaan laat zien hoeveel route je nog mag tekenen. Houd tijdens de aanval je vinger op het scherm om sneller te gaan.

**Kazerne**: met de munten die je verdient (levelbeloning, munten onderweg, troostprijs bij een nederlaag) upgrade je tussen de levels **Startleger** (12 + 3 per niveau), **Legerkracht** (+8% per niveau) en **Muntenbonus** (+12% per niveau), elk tot niveau 10. Sterren: 1★ gewonnen, 2★ en 3★ voor een goede route (veel soldaten over).

**45 levels** in 5 werelden (elke 10e level en level 45 hebben een baas-vesting). **Standen**: Makkelijk (vijanden ×0,8), Normaal, Moeilijk (vijanden ×1,15). Voortgang, munten, upgrades en stand staan in localStorage (`freeapps.commanderforce.v1`). Live: https://jordi-cyx.github.io/FreeApps/commander-force/. Bestanden: `commander-force/` (`logic.js` = regels, simulatie en level-generator zonder DOM; `table.js` = vaste level-tabel die door `tools/make-commander-table.mjs` (alleen lokaal, niet in de repo) wordt gegenereerd; `game.js` = tekenen, invoer, geluid en menu's) en icoon `assets/icons/commander-force.png`.

Alle levels zijn winbaar: de generator zoekt per level een vijand-sterkte waarbij ca. 34% (level 1) tot 14% (level 45) van de mogelijke routes wint, met de upgrades die een gemiddelde speler dan heeft (level 1–4 zonder upgrades). Alleen de levelbeloning is genoeg om op dat niveau te blijven. Test (alleen lokaal): `node tools/test-commanderforce.mjs`.

## Offline en service worker (sinds v14)

- Bij de installatie slaat `sw.js` alleen de **schil** op: de hub (`index.html`, `hub.js`, `hub.css`, `config.json`, manifest), `update-banner.js`, `music.js`, de achtergrond en banner, de app-iconen en alle tegel-iconen in `assets/icons/` (lijst `SHELL`). Daardoor start de app na een update veel sneller dan toen alle 140 bestanden vooraf werden gedownload.
- De bestanden van een game worden pas opgeslagen als de game geladen wordt. Bij het openen van een gamepagina haalt de service worker ook de bestanden op die in de HTML van die pagina staan (`src`/`href`). Een game die je eerder online hebt geopend, werkt daarna offline. Een game die je nog nooit hebt geopend, werkt offline niet; je komt dan terug op de hub.
- Bij een update (nieuwe `CACHE`-naam) worden eerder opgeslagen games overgenomen naar de nieuwe cache, zodat ze offline blijven werken. De schil komt vers uit de installatie.
- Opgeslagen bestanden worden direct uit de cache gegeven en op de achtergrond ververst. `config.json` wordt eerst van het netwerk gehaald.
- Een ontbrekend bestand in `SHELL` of `OPTIONAL` breekt de installatie niet.

