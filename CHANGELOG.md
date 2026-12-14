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
- Multi-stage Docker test setup (`Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.gitattributes`) with a Node.js 26 build/test stage and an interactive `code-server` container (`http://127.0.0.1:8080`) pre-loaded with the extension and sample Pelican/Pterodactyl eggs (`samples/`).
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

## [0.0.1] - 2026-01-01

### Added
- Initial release: PLCN_v1 JSON → PLCN_v3 YAML, PLCN_v2 YAML → PLCN_v3 YAML, Pelican → Pterodactyl PTDL_v2 JSON, and batch JSON conversion.
