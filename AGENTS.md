# AGENTS.md – trxTimer

Zirkeltraining-Timer für das iPad. Web-App (PWA) mit reinem HTML/CSS/JS, ohne Framework, ohne Build-Schritt und ohne Abhängigkeiten.
Spotify läuft nicht in der App, sondern im iPad-Split-View daneben.

## Versionierung
- SemVer. Die einzige Quelle ist `js/version.js` (`VERSION`).
- **Nach jeder Änderung wird die Minor-Version erhöht** (`0.3.0` → `0.4.0`), Patch wird dabei auf 0 gesetzt.
- **Major-Updates (auch `1.0.0`) nur nach ausdrücklicher Freigabe des Nutzers.** Vorher fragen.
- Der Versions-Bump gehört in denselben Commit wie die Änderung.
- `sw.js` (nur gehostet aktiv) liefert aus dem Cache und lädt im Hintergrund nach. Ein Update kommt beim nächsten App-Start an.
- Neue Dateien in die `FILES`-Liste von `sw.js` eintragen.

## Commits
- Caveman-Style: Conventional Commits, kurz, nur die Absicht, kein Fülltext.
- Format: `<type>: <was>`, z. B. `feat: per-round active time`, `fix: skip zero rest`, `chore: bump 0.4.0`.
- Typen: `feat`, `fix`, `refactor`, `test`, `docs`, `style`, `chore`.

## Code
- Sauber, minimal, effektiv. Keine Abhängigkeiten, keine toten Pfade, keine Spekulations-Features.
- Die Timer-Logik bleibt rein (ohne DOM) in `js/engine.js` und ist getestet.
- Gezählt wird über Zeitstempel, nicht über aufsummierte Intervalle.
- `npm test` muss vor jedem Commit grün sein.

## Struktur
- `js/engine.js` – Phasenfolge und Zeitberechnung (rein)
- `js/settings.js` – Defaults, Laden/Speichern (`localStorage`)
- `js/sound.js` – Signaltöne (Web Audio, mischt mit Spotify)
- `js/main.js` – UI und Ablaufsteuerung
- `tests/` – `node --test`

## Lokal starten
- `npm start` → http://localhost:8000
- iPad im selben WLAN: `http://<Mac-IP>:8000`
