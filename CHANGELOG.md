# Changelog

All notable changes to the **Scramble Egg Converter** extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Full **Pterodactyl Panel v2 (`release/v2.0.0`)** compatibility in `PTDL_v2` export:
  - Preserves and normalizes `tags` (trimmed, deduplicated, max 191 chars) for Pterodactyl v2 while remaining 100% backward-compatible with Pterodactyl v1.
  - Enforces strict Pterodactyl v2 `EggImportData` field types (`description`, `default_value`, `rules`, `user_viewable`, `user_editable`, `scripts.installation.container/entrypoint`, `features`, `file_denylist`).
  - Preserves valid `meta.update_url` strings instead of unconditionally wiping them to `null`.
- Full **Pelican Panel (`PLCN_v3`)** compatibility matching `pelican-dev/panel`:
  - Automatic upgrade of Pterodactyl `config.files` paths (`server.build.default.ip/port`, `server.build.env.*`, `server.build.memory` → `server.allocations.default.*`, `server.environment.*`, `server.build.memory_limit`).
  - Automatic migration of legacy `PTDL_v1` `images`/`image` fields (including base64 `data:` icons) to `docker_images` / `icon`.
  - Automatic normalization of `variables` for `PLCN_v3` (`rules` as array, removal of `field_type`, string `default_value` for booleans, strict booleans, and Pelican reserved env var renaming).
- Support for `.yml` files alongside `.yaml` across all commands and context menus.
- New Command Palette command: **Scramble Egg: Upgrade All YAML Egg Files to PLCN_v3** (`scrambleEgg.upgradeAllYaml`).
- Comprehensive unit test suite (`src/test/converter.test.ts`, runnable via `npm run test:unit`).
- **Cloudflare Platform Integration (`eggscramble.dev`):**
  - Pages Functions REST API (`POST /api/convert`), SSRF-protected GitHub/Raw URL Importer (`GET /api/fetch-egg`, `?url=...`), and ephemeral Share Links (`POST /api/share`, `GET /s/:id`) backed by **Cloudflare Workers KV** (`EGG_SHARES`, 24h/7d TTL) + **Cloudflare Turnstile** bot verification.
  - Full UI integration: URL Import bar, Share modal with Turnstile widget, REST API docs modal, automatic `/s/:id` & `?url=...` deep-linking.
  - Automatic SHA-256 content-hash cache-busting (`styles.css?v=...`, `app.js?v=...`) + `Cache-Control: no-cache` on HTML to prevent stale CDN/browser CSS.
  - Cloudflare Zone hardening: `Always Use HTTPS`, `SSL Strict`, `HSTS`, `Brotli`, `301 www → apex` redirect, and cookie-free **Cloudflare Web Analytics**.
- **Calagopus Panel (`calagopus/panel`) full bidirectional support:**
  - Auto-detection of native Calagopus `ExportedNestEgg` JSON files and seamless conversion to Pelican `PLCN_v3` & Pterodactyl v1/v2 (`scripts.installation.content` ↔ `script`, structured `config.stop` `{ type, value }` ↔ string, `config.startup.done[]` ↔ string, `config.files.*.replace[]` ↔ `find`, `variables[].order` ↔ `sort`).
  - New **Calagopus** export target in the `eggscramble.dev` Web UI and new VS Code command `scrambleEgg.toCalagopus`.
- **EggScramble Brand Assets:** Added custom vector & PNG logo (`.github/assets/logo.svg`, `.github/assets/logo.png`, `web/public/logo.png`) and Social Preview Banner (`.github/assets/social-banner.png`, `1280×640`) for GitHub, OpenGraph, and `eggscramble.dev`.
- **Cloudflare Pages Studio Web App (`eggscramble.dev`)** in `web/` (`npm run build:web` → `web/dist`): Two-state Studio UI (inviting Hero Dropzone + full-window Drag & Drop / global `Ctrl+V` paste → active Studio Workbench) with syntax-highlighted JSON/YAML output, line-by-line Diff View with *"Only show changes"* filter, live Transformation Summary & Compatibility Inspector, Pterodactyl v2 vs v1 toggle, crisp Light Mode + balanced Midnight-Slate Dark Mode, and strict `_headers` CSP.
- **AGPL-3.0 License compliance:** Added verbatim `LICENSE` (GNU AGPL-3.0) from upstream `redthirten/scramble-egg-converter`, updated `package.json`, `README.md`, and prominent source-code/attribution footer on `eggscramble.dev` (AGPL-3.0 §5(a) & §13).
- `detectEggFormat()` and `convertEgg()` APIs in `src/converter.ts` with automatic target selection and Pterodactyl v1/v2 mode (`ptero-v2` vs `ptero-v1`).
- Multi-stage Docker setup (`Dockerfile`, `docker-compose.yml`) building the Node.js 26 test/web bundle and serving the exact Cloudflare Pages `web/dist` build via `nginx:alpine` on `http://127.0.0.1:8080`.
- Added `CONTRIBUTORS.md` and `.github/FUNDING.yml`.

### Changed
- `scrambleEgg.convertAll` now asks for confirmation before running, lets you choose whether to keep or delete original `.json` files, supports cancellation, excludes build/vendor directories, and logs per-file errors to the **Scramble Egg Converter** Output Channel.
- Single-file commands (`jsonToYaml`, `toPterodactyl`) now prompt before overwriting an existing target file.
- Upgraded `js-yaml` and `esbuild` (`^0.28.2`) to resolve security advisories.

### Fixed
- **Critical YAML corruption bug:** Fixed empty mapping replacement (`{}` → `{  }`) corrupting `{}` inside bash installation scripts (e.g. `find ... -exec rm {} \;`); now only formats empty YAML mapping values outside block scalars.
- **Double-encoding bug:** Prevented `config.files`, `config.startup`, and `config.logs` from being double-JSON-encoded when converting JSON eggs to `PTDL_v2`, and defaulted missing/null config blocks to `"{}"`.
- **Reverse path mapping:** Added missing `server.build.memory_limit` → `server.build.memory` mapping when converting Pelican eggs back to Pterodactyl.
- **Variable sorting bug:** Fixed `NaN` comparator when `sort` was missing on variables; now uses stable sorting.
- **Startup command selection:** Prefer the `Default` entry when converting `startup_commands` → `startup` for Pterodactyl.
- **Timestamp preservation:** Switched YAML parser to `yaml.CORE_SCHEMA` so ISO-8601 `exported_at` strings are not silently mutated into JavaScript `Date` objects.
- **CRLF line endings:** Normalized `\r\n` to `\n` so multiline installation scripts serialize cleanly as YAML literal blocks (`|`).
- **Case-insensitive file extensions:** Fixed `.JSON`/`.YAML`/`.YML` path replacement bugs and rejected unsupported extensions.

### Security
- Added recursive prototype-pollution key stripping (`__proto__`, `constructor`, `prototype`) on all parsed JSON/YAML inputs.
- Added a 10 MiB file size guard before reading egg files to prevent OOM/DoS on huge workspace files.
- Resolved all production `npm audit` vulnerabilities (0 production advisories; fixed critical `cross-spawn` & `shell-quote`, high `js-yaml` & `brace-expansion`, and Windows `esbuild` advisories).

### Removed
- Removed sample egg files (`samples/`), sample buttons, and redundant line-by-line Diff tab from the Web UI (keeping concise Transformation Summary pills and Split/Output views).

## [0.0.1] - 2026-01-01

### Added
- Initial release: PLCN_v1 JSON → PLCN_v3 YAML, PLCN_v2 YAML → PLCN_v3 YAML, Pelican → Pterodactyl PTDL_v2 JSON, and batch JSON conversion.
