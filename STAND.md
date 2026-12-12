# Stand: Studio Check (Clever Fit Europaplatz)

Web-App für die Schicht- und Studio-Checks im Clever Fit Europaplatz. Reines HTML/CSS/JS ohne Build, Daten in Supabase.

- Dateien: `index.html`, `app.js`, `styles.css`, `supabase/setup.sql`, `README.md`
- Lokal starten: Launch „studio-check“ → http://localhost:8765
- Live: Redesign ist seit 2026-10-20 online (Branch `main`)

## Erledigt
- Redesign „Studio-Beschilderung“: Tafelraster, Seitenleiste, Stundenleiste, Hell/Dunkel, Layout-Editor, Zeitregler. Zwei Audit-Runden.
- Stündliche Checks: ein Check pro Stunde über die ganze Öffnungszeit (werktags 6–24 Uhr, Wochenende/Feiertag 8–22 Uhr). Doppelte Einträge werden beim Laden zusammengeführt. Sie erscheinen im Schichten-Tab bei der laufenden Schicht.
- Audit-Fixes (in `main`, gepusht):
  - Ein Gerät mit veraltetem Stand überschreibt keine Aufgaben mehr.
  - „Import rückgängig“ löscht keine Häkchen mehr.
  - Das Supabase-Skript vom CDN wird mit Prüfsumme geladen.
  - PIN-Reste im Backup sind entfernt.

## In Arbeit
- Look v2 („Clean“) auf Branch `claude/project-thread-x8xrus`, noch nicht in `main`: nur `styles.css`. Tokens oben in `:root` (Farben, `--r*` Ecken, `--sp-*` Abstände, `--shadow*`, `--elev`). Neue Bereiche nutzen `.card`, `.btn`, `.badge`, `.field`, `.seg`, `.list`/`.task`. Vergleichs-PDF liegt in den Projektdateien unter `look-redesign/`.

## Regeln für dieses Projekt
- Jeder Schritt ist ein eigener Commit. Push und Merge nur auf ausdrückliche Anweisung von Karim.
- Erst lokal prüfen, dann committen.
- Animationen einheitlich: 0,18 s / 0,3 s / 0,5 s.
- Schmale Versalien (Barlow Condensed) nur für Logo, Uhr, große Zahlen und die rote „Als Nächstes“-Tafel; sonst Barlow in Satzschreibung.
- Kein Neuladen beim Abhaken, beim Punkte-Schalter oder beim Klick auf den gleichen Tab. Die Scrollposition bleibt, kein weißer Flash.
- „Drehen 90°“ wird erst nach dem Online-Gehen gespeichert, weil es sofort auf allen Geräten wirkt.

## Offen
- Karim prüft die Live-Seite: Strg+F5, einen stündlichen Check abhaken, nach dem Schichtwechsel kontrollieren. Ergebnis abwarten.
- White-Label-Template (neutrale Kopie von Studio Check) wird im eigenen Ordner `studio-check-template` gebaut. Läuft im Demo-Modus auf http://localhost:8766. `start.bat` ist dort noch nicht committet. Den Ordner prüfen, sobald es fertig ist.
- `package-lock.json` liegt ungetrackt im Ordner. Klären, ob sie gebraucht wird (das Projekt hat keinen Build).
