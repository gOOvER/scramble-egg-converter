# 🍳 Scramble Egg Converter

A VS Code extension for converting [Pelican Panel](https://pelican.dev) Egg files between formats — and to [Pterodactyl](https://pterodactyl.io) JSON.

## Features

### Convert Pelican JSON (PLCN_v1) → Pelican YAML (PLCN_v3)

Right-click any `.json` Egg file in the Explorer or Editor and choose **Scramble Egg: Convert to Pelican YAML (PLCN_v3)**. A new `.yaml` file is created alongside the original; you can optionally delete the source JSON.

### Upgrade Pelican YAML (PLCN_v2) → PLCN_v3

Right-click any `.yaml` Egg file and choose **Scramble Egg: Upgrade to PLCN_v3**. The file is updated in-place.

### Convert to Pterodactyl JSON (PTDL_v2)

Right-click a `.yaml` **or** `.json` Egg file and choose **Scramble Egg: Convert to Pterodactyl JSON (PTDL_v2)**.

- **From `.yaml`** (PLCN_v2 / PLCN_v3): writes a new `.json` file in Pterodactyl format.
- **From `.json`** (PLCN_v1): converts in-place after confirmation.

The conversion handles all format differences automatically:

| Transformation | Details |
|---|---|
| `startup_commands` → `startup` | First entry of the map is used |
| Variables | Sorted by `sort`, `rules` array → pipe-separated string, `field_type: "text"` added |
| Config sub-fields | Stringified as JSON; Pelican paths replaced (`server.environment` → `server.build.env`) |
| Removed keys | `uuid`, `tags`, `icon` |
| Empty mappings | Converted to arrays (`[]`) |

### Convert All (Batch)

Open the Command Palette and run **Scramble Egg: Convert All Egg Files to PLCN_v3** to batch-convert all `.json` Egg files in the workspace to PLCN_v3 YAML.

## Commands

| Command | Description | Available on |
|---|---|---|
| `Scramble Egg: Convert to Pelican YAML (PLCN_v3)` | PLCN_v1 JSON → PLCN_v3 YAML | `.json` files |
| `Scramble Egg: Upgrade to PLCN_v3` | PLCN_v2 YAML → PLCN_v3 YAML (in-place) | `.yaml` files |
| `Scramble Egg: Convert to Pterodactyl JSON (PTDL_v2)` | Pelican Egg → Pterodactyl JSON | `.yaml` / `.json` files |
| `Scramble Egg: Convert All Egg Files to PLCN_v3` | Batch conversion of all JSON Eggs | Command Palette |

All commands are accessible via right-click in the Explorer, right-click in the Editor, and the Command Palette.

## Format Overview

| Format | File | `meta.version` | Startup field | Config sub-fields |
|---|---|---|---|---|
| PLCN_v1 | `.json` | `PLCN_v1` | `startup` | Embedded JSON strings |
| PLCN_v2 | `.yaml` | `PLCN_v2` | `startup` | YAML blocks |
| PLCN_v3 | `.yaml` | `PLCN_v3` | `startup_commands: {Default: "..."}` | YAML blocks |
| PTDL_v2 | `.json` | `PTDL_v2` | `startup` | Stringified JSON |

## Requirements

No additional setup required. The extension activates automatically when a `.json` or `.yaml` file is opened.

## Release Notes

### 0.0.1

Initial release:
- Convert PLCN_v1 JSON → PLCN_v3 YAML
- Upgrade PLCN_v2 YAML → PLCN_v3 YAML
- Convert any Pelican Egg → Pterodactyl PTDL_v2 JSON
- Batch conversion via Command Palette
