# Scramble Egg Converter – Copilot Context

## Projektbeschreibung
VS Code Extension zum Konvertieren von **Pelican Panel Egg-Dateien** zwischen Formaten:
- **PLCN_v1** (JSON, altes Format) → **PLCN_v3** (YAML, aktuelles Format)
- **PLCN_v2** (YAML, Übergangsformat) → **PLCN_v3** (YAML, aktuelles Format)

Referenz-Konverter (JavaScript): https://github.com/redthirten/scramble-egg-converter

---

## Technischer Stack
- **Sprache:** TypeScript
- **Bundler:** esbuild (`esbuild.js`)
- **YAML-Bibliothek:** `js-yaml` ^4.1.1
- **VS Code Engine:** ^1.120.0
- **Paketmanager:** npm

## Projektstruktur
```
pelican-egg-converter/
├── src/
│   ├── extension.ts      # Einstiegspunkt: aktiviert Extension, registriert Commands
│   ├── converter.ts      # Konvertierungslogik (JSON→YAML, YAML v2→v3)
│   └── test/
│       └── extension.test.ts  # (Scaffold-Boilerplate, noch keine echten Tests)
├── .github/
│   └── copilot-instructions.md  # Diese Datei
├── dist/                 # Build-Output (esbuild, gitignored)
├── package.json          # Extension-Manifest + Dependencies
├── tsconfig.json
├── esbuild.js
└── eslint.config.mjs
```

---

## Pelican Egg Format – Unterschiede

| Feature | PLCN_v1 (JSON) | PLCN_v2 (YAML) | PLCN_v3 (YAML) |
|---|---|---|---|
| Dateiformat | `.json` | `.yaml` | `.yaml` |
| `meta.version` | `PLCN_v1` | `PLCN_v2` | `PLCN_v3` |
| Startup-Feld | `startup: "..."` | `startup: "..."` | `startup_commands: {Default: "..."}` |
| Icon-Feld | fehlt | fehlt | `icon: null` (oder URL) |
| `config.files` | embedded JSON-String | echter YAML-Block | echter YAML-Block |
| `config.startup` | embedded JSON-String | echter YAML-Block | echter YAML-Block |
| `config.logs` | embedded JSON-String | echter YAML-Block | echter YAML-Block |

### PLCN_v3 Key-Reihenfolge (erzwungen)
```
_comment → meta → exported_at → name → author → uuid → description → icon →
tags → features → docker_images → file_denylist → startup_commands →
config → scripts → variables
```

### YAML-Ausgabeformat (js-yaml)
- Einrückung: 2 Spaces
- Strings mit Sonderzeichen: single-quoted `'...'`
- Multiline-Strings (Scripts): Literal Block `|`
- Leere Mappings: `{  }` (post-processed, da js-yaml `{}` ausgibt)
- `quotingType: "'"`, `lineWidth: -1`, `noRefs: true`, `sortKeys: false`

---

## Registrierte Commands (`package.json`)

| Command ID | Titel | Aufruf |
|---|---|---|
| `scrambleEgg.jsonToYaml` | Convert to Pelican YAML (PLCN_v3) | Rechtsklick auf `.json` im Explorer/Editor |
| `scrambleEgg.upgradeToV3` | Upgrade to PLCN_v3 | Rechtsklick auf `.yaml` im Explorer/Editor |
| `scrambleEgg.convertAll` | Convert All Egg Files to PLCN_v3 | Command Palette |

Alle Commands erscheinen auch in der Command Palette unter der Kategorie **"Scramble Egg"**.

---

## Bereits implementiert ✅

- [x] `src/converter.ts`
  - `convertJsonToV3(jsonText)` – parst PLCN_v1 JSON, parsed embedded JSON-Strings in `config.files/startup/logs`, wendet V3-Transform an
  - `upgradeYamlToV3(yamlText)` – lädt PLCN_v2 YAML, wendet V3-Transform an
  - `applyV3Transform()` – setzt `meta.version = PLCN_v3`, `startup → startup_commands`, `icon: null`, erzwingt Key-Reihenfolge, serialisiert mit js-yaml
  - `isPelicanEgg()` – prüft ob Datei ein gültiges Egg ist (name + author + startup/scripts)
  - `getEggVersion()` – liest `meta.version` aus einem geparsten Egg
- [x] `src/extension.ts`
  - Command `scrambleEgg.jsonToYaml`: liest JSON, konvertiert, schreibt `.yaml`, fragt ob JSON gelöscht werden soll, öffnet neue Datei
  - Command `scrambleEgg.upgradeToV3`: liest YAML, upgradet in-place
  - Command `scrambleEgg.convertAll`: Batch-Konvertierung aller `.json` im Workspace mit Progress-Notification
- [x] `package.json` – Commands, Menüeinträge (explorer/context, editor/context, commandPalette), js-yaml Dependency
- [x] Build läuft fehlerfrei (`npm run compile` → 0 Errors, 0 Warnings)

---

## Noch nicht implementiert / geplant ❌

- [ ] **Echte Unit-Tests** – `src/test/extension.test.ts` enthält nur Scaffold-Boilerplate; keine Tests für `converter.ts`
- [ ] **`when`-Kontext verfeinern** – Commands erscheinen aktuell auf ALLEN `.json`/`.yaml` Dateien, nicht nur auf Pelican Eggs. Besser wäre ein custom `when`-Context (`scrambleEgg.isPelicanEgg`), der per `setContext` gesetzt wird, wenn eine Egg-Datei geöffnet ist.
- [ ] **Status Bar Item** – zeigt die erkannte Egg-Version an, wenn eine Egg-Datei im Editor offen ist
- [ ] **Diagnostics / Linting** – Fehler in Egg-Dateien (fehlende Pflichtfelder) als VS Code Problems anzeigen
- [ ] **Extension-Icon** – `icon`-Feld in `package.json` + PNG-Datei
- [ ] **Publisher-Feld** – für Veröffentlichung auf dem VS Code Marketplace (`publisher` in `package.json`)
- [ ] **`update_url` automatisch setzen** – beim Konvertieren die korrekte GitHub Raw-URL als `meta.update_url` eintragen (basierend auf Remote-URL des Workspace + relativem Pfad)
- [ ] **Batch-Upgrade** – analog zu `convertAll`, aber für PLCN_v2→v3 YAML-Dateien
- [ ] **Fehlerbehandlung verbessern** – bei `convertAll` Fehler pro Datei sammeln und am Ende als Liste anzeigen

---

## Entwicklung starten

```bash
cd "X:\Github Workspace\pelican-egg-converter"
npm run compile      # Einmaliger Build
npm run watch        # Watch-Modus (esbuild + tsc)
# F5 in VS Code → Extension Development Host
```
