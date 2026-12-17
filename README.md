# seicke/apps

Kleine Online-Apps unter https://seicke.github.io/apps/, als statische Seiten auf GitHub Pages: ohne Cookies, ohne Tracking, ohne fremde Server.

## Übersicht

Alle Apps, die online sind. Kommt eine App dazu, bekommt sie hier eine Zeile.

| App                                | Adresse                                                     | Kurzlink                            |
| ---------------------------------- | ----------------------------------------------------------- | ----------------------------------- |
| Karte der Lichterfahrt Petershagen | https://seicke.github.io/apps/lichterfahrt-petershagen-2026 | https://seicke.github.io/apps/lfp26 |

## Lichterfahrt Petershagen 2026

Vollbild-Karte mit der Strecke, den Stationen und den geschätzten Zeiten der Spitze des Konvois. Oben links steht der Termin als Kalenderblatt. Oben rechts zeigt ein Knopf den eigenen Standort, der zweite setzt die Ansicht auf den Anfang zurück, der dritte schaltet hell und dunkel. Neben jeder Station stehen Ort und Uhrzeit (wo der Platz fehlt, nur die Uhrzeit; beim Hineinzoomen kommen die Namen dazu); ein Tipp auf eine Station öffnet Google Maps mit der Route dorthin. Am Tag der Fahrt richtet sich die Karte nach der Uhrzeit: Stationen, deren geschätzte Zeit mehr als 10 Minuten vorbei ist, werden grau; die nächste Station ist ausgefüllt und umrandet (Datum in `stops.js`, Regel in `stopStates` in `lib.js`). Auf der Schleife zwischen 7 und 8 zeigen zwei kleine Pfeile die Fahrtrichtung. Beim Öffnen ist die ganze Strecke im Bild. Den Standort fragt die App erst nach einem Tipp auf den Standort-Knopf ab; erlaubt der Browser den Zugriff, zeigt ein roter Punkt den eigenen Standort und die Karte gleitet dorthin. Hell und dunkel folgen zunächst dem Gerät.

- Kartendaten: Ausschnitt aus dem OpenStreetMap-Build von [Protomaps](https://protomaps.com) als `map.pmtiles`, gezeichnet mit [MapLibre GL JS](https://maplibre.org); Schriften und Symbole liegen unter `site/assets/`.
- Strecke: `route.geojson`, auf OpenStreetMap-Straßen abgebildet mit `scripts/make-route.mjs` (OSRM-Map-Matching einer GPX-Spur): `node scripts/make-route.mjs <spur.gpx>`.
- Stationen, Zeiten und km: `stops.js`.
- Kartenausschnitt neu erzeugen: [`pmtiles`](https://github.com/protomaps/go-pmtiles) nach `tools/`, dann `tools/pmtiles extract https://build.protomaps.com/<JJJJMMTT>.pmtiles site/lichterfahrt-petershagen-2026/map.pmtiles --bbox=8.70,52.27,9.18,52.53 --maxzoom=14`.

## Lokal arbeiten

Voraussetzung: Node.js ≥ 22.

```bash
npm install
npm run dev     # baut nach dist/, startet http://localhost:4322/apps/; baut bei jeder Änderung in site/ neu und lädt offene Seiten neu
npm test        # Daten, Strecke, Build, Server und die Karte im echten Browser (Headless-Chrome; ohne Chrome übersprungen, Pfad sonst in CHROME)
npm run build   # nur bauen
```

Der Dev-Server beantwortet Byte-Bereiche (`Range`) wie GitHub Pages; PMTiles braucht sie. Er ist auch im lokalen Netz erreichbar, etwa zum Testen auf dem iPhone: Beim Start zeigt er die Adressen (`http://<IP des Mac>:4322/apps/`). Der eigene Standort funktioniert dort nicht, weil Browser ihn nur über HTTPS oder `localhost` herausgeben.

Vorschaubild für Link-Vorschauen neu erzeugen (nach sichtbaren Änderungen, bei laufendem `npm run dev`): `node scripts/og-shot.mjs`.

## Deployment

Jeder Push auf `main` testet, baut und veröffentlicht über `.github/workflows/deploy.yml` (GitHub Pages, Source: „GitHub Actions“). Die E-Mail-Adresse der Datenschutzerklärung kommt aus dem Repository-Secret `LEGAL_EMAIL` (lokal aus `.env`, die Git ignoriert); fehlt es, bricht der Build ab. Im HTML steht sie nur umgedreht und Base64-kodiert, ein Skript macht daraus einen `mailto`-Link.

## Aufbau

```
site/                                  Quellen, werden nach dist/ kopiert
site/lichterfahrt-petershagen-2026/    Karten-App (index.html, app.js, map.js, lib.js, stops.js, route.geojson, map.pmtiles, og.png)
site/lfp26/                            Kurzlink: leitet weiter, trägt Titel und Vorschaubild
site/privacy/                          Datenschutzerklärung
site/assets/                           Schriften, Kartensymbole, Lizenzen
site/vendor/                           Lizenztexte von pmtiles und Protomaps-Kartenstil (die npm-Pakete bringen keine mit)
scripts/build.mjs                      Build: kopiert site/ und die Karten-Bibliotheken nach dist/, setzt die E-Mail ein
scripts/serve.mjs                      Dev-Server mit Range-Unterstützung
scripts/make-route.mjs                 GPX-Spur auf OpenStreetMap-Straßen abbilden
scripts/chrome.mjs                     Headless-Chrome für den Browser-Test und das Vorschaubild
scripts/og-shot.mjs                    Vorschaubild og.png erzeugen
test/                                  Tests (node --test)
```

## Lizenzen

Kartendaten und Strecke © OpenStreetMap-Mitwirkende, [ODbL](https://www.openstreetmap.org/copyright). MapLibre GL JS, pmtiles und der Protomaps-Kartenstil stehen unter BSD-3-Clause, die Noto-Schriften unter der SIL Open Font License, die Kartensymbole unter MIT. Einzelheiten: `site/assets/LICENSES.md`.
