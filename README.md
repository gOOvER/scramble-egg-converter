<div align="center">
  <img src=".github/assets/social-banner.png" alt="EggScramble Banner" width="100%" />

  # EggScramble (`eggscramble.dev`)

  **Instant Pelican (`PLCN_v1/v2/v3`), Pterodactyl v1/v2 (`PTDL_v2`) & Calagopus Egg Converter — Web App & VS Code Extension**

  [![CI & Build](https://github.com/gOOvER/scramble-egg-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/gOOvER/scramble-egg-converter/actions/workflows/ci.yml)
  [![Live App](https://img.shields.io/badge/Live-eggscramble.dev-f59e0b?logo=cloudflarepages&logoColor=white)](https://eggscramble.dev)
  [![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
  [![Support](https://img.shields.io/badge/Support-donate.goover.dev-ff69b4?logo=ko-fi&logoColor=white)](https://donate.goover.dev)
</div>

A VS Code extension and 100% client-side Cloudflare Pages Web App ([eggscramble.dev](https://eggscramble.dev)) for converting [Pelican Panel](https://pelican.dev) (`PLCN_v1` / `PLCN_v2` / `PLCN_v3`) and [Pterodactyl Panel](https://pterodactyl.io) v1 & v2 (`PTDL_v1` / `PTDL_v2`) Egg files between YAML and JSON formats.

> **Attribution & License (`AGPL-3.0`):** Modified fork of [redthirten/scramble-egg-converter](https://github.com/redthirten/scramble-egg-converter), maintained by [gOOvER](https://github.com/gOOvER) at [github.com/gOOvER/scramble-egg-converter](https://github.com/gOOvER/scramble-egg-converter). Licensed under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)).

### Cloudflare Pages Deployment (`eggscramble.dev`)

The Web UI runs **100% client-side in the browser** (zero server uploads) and is ready for Cloudflare Pages out of the box:

- **Build command:** `npm run build:web`
- **Build output directory:** `web/dist`
- **Security headers:** Included via `web/public/_headers` → `web/dist/_headers`
- **Node.js version:** `26` (`NODE_VERSION=26`)

## Features

### Convert JSON (`PLCN_v1` / `PTDL_v1` / `PTDL_v2`) → Pelican YAML (`PLCN_v3`)

Right-click any `.json` Egg file in the Explorer or Editor and choose **Scramble Egg: Convert to Pelican YAML (PLCN_v3)**. A new `.yaml` file is created alongside the original (with overwrite protection); you can optionally delete the source JSON.

- Automatically upgrades Pterodactyl `config.files` paths (`server.build.default.ip/port`, `server.build.env.*`, `server.build.memory`) to Pelican paths (`server.allocations.default.*`, `server.environment.*`, `server.build.memory_limit`).
- Migrates legacy `PTDL_v1` `images` / `image` fields to `docker_images` (and base64 `data:` images to `icon`).
- Converts variable `rules` to arrays, strips `field_type`, normalizes booleans/line endings (`\r\n` → `\n`), and renames Pelican reserved environment variable names.
- Formats empty YAML mappings as `{  }` without touching `{}` inside installation scripts.

### Upgrade Pelican YAML (`PLCN_v2` / `PLCN_v3`) → `PLCN_v3`

Right-click any `.yaml` or `.yml` Egg file and choose **Scramble Egg: Upgrade to PLCN_v3**. The file is updated in-place.

### Convert to Pterodactyl JSON (`PTDL_v2` — compatible with Pterodactyl v1 & v2)

Right-click a `.yaml`, `.yml`, or `.json` Egg file and choose **Scramble Egg: Convert to Pterodactyl JSON (PTDL_v2)**.

- **From `.yaml` / `.yml`** (`PLCN_v2` / `PLCN_v3`): writes a new `.json` file in Pterodactyl `PTDL_v2` format.
- **From `.json`** (`PLCN_v1` / `PTDL_v1` / `PTDL_v2`): converts in-place after confirmation.

All format differences for **both Pterodactyl v1 and Pterodactyl v2 (`release/v2.0.0`)** are handled automatically:

| Transformation | Details |
|---|---|
| `startup_commands` → `startup` | Prefers `Default` entry, falls back to first key |
| Variables | Stable-sorted by `sort`, strict Pterodactyl v2 types (`string` description/default/rules, `bool` flags), `rules` array → pipe-separated string, `field_type: "text"` |
| `tags` | Preserved, trimmed, and deduplicated for Pterodactyl v2 (safely ignored by v1) |
| Config sub-fields | Valid JSON strings (no double-encoding); Pelican paths reverse-mapped (`server.environment` → `server.build.env`, `server.allocations.default` → `server.build.default`, `server.build.memory_limit` → `server.build.memory`) |
| `meta.update_url` | Preserved when present, otherwise `null` |
| Removed Pelican-only keys | `uuid`, `icon`, `image`, `images` |
| Lists | `features` (`string[] \| null`) and `file_denylist` (non-empty `string[]`) |

### Batch Commands

- **Scramble Egg: Convert All JSON Egg Files to PLCN_v3**: Batch-converts all `.json` Egg files in the workspace (with confirmation, option to keep or delete originals, cancellation support, and Output Channel error reporting).
- **Scramble Egg: Upgrade All YAML Egg Files to PLCN_v3**: Batch-upgrades all `.yaml` / `.yml` Egg files in the workspace in-place.

## Commands

| Command | Description | Available on |
|---|---|---|
| `Scramble Egg: Convert to Pelican YAML (PLCN_v3)` | JSON Egg → `PLCN_v3` YAML | `.json` files |
| `Scramble Egg: Upgrade to PLCN_v3` | YAML Egg → `PLCN_v3` YAML (in-place) | `.yaml` / `.yml` files |
| `Scramble Egg: Convert to Pterodactyl JSON (PTDL_v2)` | Pelican/Pterodactyl/Calagopus Egg → `PTDL_v2` JSON (v1 & v2) | `.yaml` / `.yml` / `.json` files |
| `Scramble Egg: Convert to Calagopus JSON` | Pelican/Pterodactyl Egg → native Calagopus `ExportedNestEgg` JSON | `.yaml` / `.yml` / `.json` files |
| `Scramble Egg: Convert All JSON Egg Files to PLCN_v3` | Batch conversion of all JSON Eggs | Command Palette |
| `Scramble Egg: Upgrade All YAML Egg Files to PLCN_v3` | Batch upgrade of all YAML Eggs | Command Palette |

## Format Overview

| Format | File | `meta.version` | Startup field | Config sub-fields |
|---|---|---|---|---|
| `PLCN_v1` | `.json` | `PLCN_v1` | `startup` | Embedded JSON strings |
| `PLCN_v2` | `.yaml` / `.yml` | `PLCN_v2` | `startup` | YAML blocks |
| `PLCN_v3` | `.yaml` / `.yml` | `PLCN_v3` | `startup_commands: {Default: "..."}` | YAML blocks |
| `PTDL_v2` (v1 & v2) | `.json` | `PTDL_v2` | `startup` | Stringified JSON |
| `Calagopus` (`ExportedNestEgg`) | `.json` | *(none)* | `startup_commands` | `create_new` + `replace[]`, `stop` object, `done[]`, `content` |

## Development & Testing

```bash
npm install
npm run compile      # Typecheck, lint, and esbuild bundle
npm run test:unit    # Run converter unit tests
npm run package      # Production build
```

### Docker Test Environment (Node 26 Standalone Web UI)

Run the standalone **Scramble Egg Converter** Web UI (Drag & Drop, File Upload, Live Convert to Pelican `PLCN_v3` & Pterodactyl v1/v2 `PTDL_v2`, Copy & Download) on `http://localhost:8080`:

```bash
docker compose up -d --build web
```

Or run the isolated Node.js 26 build, lint, and unit-test stage:

```bash
docker compose --profile test run --rm test
```

Stop and remove the test container:

```bash
docker compose down
```

## Contributors

See [CONTRIBUTORS.md](CONTRIBUTORS.md).
