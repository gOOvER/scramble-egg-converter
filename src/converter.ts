import * as yaml from 'js-yaml';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const PELICAN_KEY_ORDER = [
  '_comment', 'meta', 'exported_at', 'name', 'author', 'uuid',
  'description', 'icon', 'tags', 'features', 'docker_images',
  'file_denylist', 'startup_commands', 'config', 'scripts', 'variables',
];

const PTERO_KEY_ORDER = [
  '_comment', 'meta', 'exported_at', 'name', 'author',
  'description', 'features', 'tags', 'docker_images', 'file_denylist',
  'startup', 'config', 'scripts', 'variables',
];

/**
 * Exact variable path upgrades from pelican-dev/panel EggImporterService::UPGRADE_VARIABLES.
 * Order matters: more specific paths must be replaced before shorter prefixes.
 */
const PELICAN_UPGRADE_PATHS: ReadonlyArray<readonly [string, string]> = [
  ['server.build.env.SERVER_IP', 'server.allocations.default.ip'],
  ['server.build.default.ip', 'server.allocations.default.ip'],
  ['server.build.env.SERVER_PORT', 'server.allocations.default.port'],
  ['server.build.default.port', 'server.allocations.default.port'],
  ['server.build.env.SERVER_MEMORY', 'server.build.memory_limit'],
  ['server.build.memory', 'server.build.memory_limit'],
  ['server.build.env.', 'server.environment.'],
  ['server.build.environment.', 'server.environment.'],
];

/**
 * Reverse variable path mappings from Pelican (PLCN_v3) back to Pterodactyl (PTDL_v2).
 * Order matters: more specific paths must be replaced before shorter prefixes.
 */
const PTERO_DOWNGRADE_PATHS: ReadonlyArray<readonly [string, string]> = [
  ['server.allocations.default.ip', 'server.build.default.ip'],
  ['server.allocations.default.port', 'server.build.default.port'],
  ['server.allocations.default', 'server.build.default'],
  ['server.build.memory_limit', 'server.build.memory'],
  ['server.environment.', 'server.build.env.'],
  ['server.environment', 'server.build.env'],
];

/**
 * Exact reserved environment variable names from pelican-dev/panel EggVariable::RESERVED_ENV_NAMES.
 */
const PELICAN_RESERVED_ENV_NAMES = new Set([
  'P_SERVER_UUID', 'P_SERVER_ALLOCATION_LIMIT', 'SERVER_MEMORY', 'SERVER_IP',
  'SERVER_PORT', 'ENV', 'HOME', 'USER', 'STARTUP', 'MODIFIED_STARTUP',
  'SERVER_UUID', 'UUID', 'INTERNAL_IP', 'HOSTNAME', 'TERM', 'LANG', 'PWD',
  'TZ', 'TIMEZONE',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deeply clones a parsed JSON/YAML structure while stripping prototype-pollution keys
 * and normalizing CRLF/CR line endings to LF.
 */
function sanitizeAndNormalize(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.replace(/\r\n?/g, '\n');
  }
  if (Array.isArray(value)) {
    return value.map(item => sanitizeAndNormalize(item));
  }
  if (isPlainObject(value)) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k)) { continue; }
      clean[k] = sanitizeAndNormalize(v);
    }
    return clean;
  }
  return value;
}

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') { return value; }
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return value;
  }
  try {
    return sanitizeAndNormalize(JSON.parse(trimmed));
  } catch {
    return value;
  }
}

function parseYamlSafe(yamlText: string): Record<string, unknown> {
  // CORE_SCHEMA (YAML 1.2) avoids implicit Date conversion of ISO timestamps (exported_at)
  // and disables non-standard YAML tags like !!binary or !!timestamp.
  const loaded = yaml.load(yamlText, { schema: yaml.CORE_SCHEMA });
  if (!isPlainObject(loaded)) {
    throw new Error('Not a valid Pelican egg file (YAML root must be a mapping).');
  }
  return sanitizeAndNormalize(loaded) as Record<string, unknown>;
}

function parseJsonSafe(jsonText: string): Record<string, unknown> {
  const loaded: unknown = JSON.parse(jsonText);
  if (!isPlainObject(loaded)) {
    throw new Error('Not a valid Pelican egg file (JSON root must be an object).');
  }
  return sanitizeAndNormalize(loaded) as Record<string, unknown>;
}

function replacePathsInValue(
  value: unknown,
  replacements: ReadonlyArray<readonly [string, string]>
): unknown {
  if (typeof value === 'string') {
    let result = value;
    for (const [from, to] of replacements) {
      result = result.split(from).join(to);
    }
    return result;
  }
  if (Array.isArray(value)) {
    return value.map(item => replacePathsInValue(item, replacements));
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      result[k] = replacePathsInValue(v, replacements);
    }
    return result;
  }
  return value;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Formats empty YAML mapping values (`key: {}`) as `key: {  }` to match Pelican Panel's
 * Symfony YAML exporter, without touching `{}` inside literal/folded block scalars (scripts).
 */
function formatEmptyYamlMappings(yamlOut: string): string {
  const lines = yamlOut.split('\n');
  let blockIndent: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (blockIndent !== null) {
      // Empty lines remain inside block scalar
      if (line.trim() === '') { continue; }
      const currentIndent = line.length - line.trimStart().length;
      if (currentIndent > blockIndent) {
        continue;
      }
      // Block scalar ended
      blockIndent = null;
    }

    // Detect start of a literal (`|`) or folded (`>`) block scalar
    const blockStart = /^(\s*)(?:-\s+)?[^#\n]*:\s*[|>][-+]?\d*\s*$/.exec(line);
    if (blockStart) {
      blockIndent = blockStart[1].length;
      continue;
    }

    // Replace empty mapping value only at the end of a YAML mapping line
    lines[i] = line.replace(/^(\s*[^#\n]*:\s*)\{\}\s*$/, '$1{  }');
  }

  return lines.join('\n');
}

export function isPelicanEgg(data: unknown): boolean {
  if (!isPlainObject(data)) { return false; }
  return (
    typeof data.name === 'string' &&
    data.name.trim().length > 0 &&
    typeof data.author === 'string' &&
    data.author.trim().length > 0 &&
    ('startup' in data || 'startup_commands' in data || 'scripts' in data)
  );
}

export function getEggVersion(data: Record<string, unknown>): string | null {
  const meta = data.meta;
  if (isPlainObject(meta) && typeof meta.version === 'string') {
    return meta.version;
  }
  return null;
}

function normalizeStringList(val: unknown, filterEmpty = true): string[] {
  if (!Array.isArray(val)) { return []; }
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string') {
      const s = item.trim();
      if (!filterEmpty || s.length > 0) {
        out.push(filterEmpty ? s : item);
      }
    }
  }
  return out;
}

function convertLegacyDockerImages(data: Record<string, unknown>): void {
  // Handle base64 data URI stored in legacy `image` field (Pelican EggImporterService)
  if (typeof data.image === 'string' && data.image.startsWith('data:')) {
    if (!data.icon) {
      data.icon = data.image;
    }
    delete data.image;
  }

  if (!isPlainObject(data.docker_images)) {
    const legacyImages = Array.isArray(data.images)
      ? data.images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
      : (typeof data.image === 'string' && data.image.trim().length > 0 ? [data.image] : []);

    if (legacyImages.length > 0) {
      const dockerImages: Record<string, string> = {};
      for (const img of legacyImages) {
        dockerImages[img] = img;
      }
      data.docker_images = dockerImages;
    }
  }

  delete data.images;
  delete data.image;
  delete data.field_type;
}

function normalizeCalagopusStopToString(stop: unknown): string | null {
  if (stop === null || stop === undefined) { return null; }
  if (typeof stop === 'string') { return stop; }
  if (isPlainObject(stop)) {
    const type = typeof stop.type === 'string' ? stop.type.toLowerCase() : '';
    const value = typeof stop.value === 'string' ? stop.value : '';
    if (type === 'signal') {
      const upper = value.toUpperCase();
      if (upper === 'SIGINT') { return '^C'; }
      if (upper === 'SIGKILL') { return '^^C'; }
      return upper ? `^${upper}` : '^C';
    }
    return value || 'stop';
  }
  return String(stop);
}

function normalizeStringToCalagopusStop(stop: unknown): { type: string; value: string | null } {
  if (isPlainObject(stop) && typeof stop.type === 'string') {
    return {
      type: stop.type,
      value: typeof stop.value === 'string' ? stop.value : null,
    };
  }
  const str = typeof stop === 'string' ? stop.trim() : '';
  if (!str) {
    return { type: 'command', value: null };
  }
  if (str.startsWith('^')) {
    const sig = str.slice(1).toUpperCase();
    if (sig === 'C' || sig === 'SIGINT') {
      return { type: 'signal', value: 'SIGINT' };
    }
    if (sig === 'SIGABRT' || sig === 'SIGTERM' || sig === 'SIGQUIT' || sig === 'SIGKILL') {
      return { type: 'signal', value: sig };
    }
    return { type: 'signal', value: 'SIGKILL' };
  }
  return { type: 'command', value: str };
}

function convertCalagopusFilesToStandard(files: unknown): unknown {
  if (!isPlainObject(files)) { return files; }
  const out: Record<string, unknown> = {};
  for (const [fileName, rawSpec] of Object.entries(files)) {
    if (!isPlainObject(rawSpec)) {
      out[fileName] = rawSpec;
      continue;
    }
    if (Array.isArray(rawSpec.replace) && !('find' in rawSpec)) {
      const find: Record<string, unknown> = {};
      for (const item of rawSpec.replace) {
        if (isPlainObject(item) && typeof item.match === 'string') {
          find[item.match] = item.replace_with ?? '';
        }
      }
      out[fileName] = {
        parser: rawSpec.parser ?? 'file',
        find,
      };
    } else {
      out[fileName] = rawSpec;
    }
  }
  return out;
}

function convertStandardFilesToCalagopus(files: unknown): Record<string, unknown> {
  const parsed = tryParseJson(files);
  if (!isPlainObject(parsed)) { return {}; }
  const out: Record<string, unknown> = {};
  for (const [fileName, rawSpec] of Object.entries(parsed)) {
    if (!isPlainObject(rawSpec)) { continue; }
    if (Array.isArray(rawSpec.replace)) {
      out[fileName] = {
        create_new: typeof rawSpec.create_new === 'boolean' ? rawSpec.create_new : (typeof rawSpec.create_file === 'boolean' ? rawSpec.create_file : true),
        parser: rawSpec.parser ?? 'file',
        replace: rawSpec.replace,
      };
      continue;
    }
    const replace: Array<{ match: string; replace_with: unknown }> = [];
    if (isPlainObject(rawSpec.find)) {
      for (const [match, val] of Object.entries(rawSpec.find)) {
        replace.push({ match, replace_with: val });
      }
    }
    out[fileName] = {
      create_new: typeof rawSpec.create_new === 'boolean' ? rawSpec.create_new : (typeof rawSpec.create_file === 'boolean' ? rawSpec.create_file : true),
      parser: rawSpec.parser ?? 'file',
      replace,
    };
  }
  return out;
}

function normalizeCalagopusInputFields(data: Record<string, unknown>): void {
  // scripts.installation.content -> scripts.installation.script
  if (isPlainObject(data.scripts) && isPlainObject(data.scripts.installation)) {
    const inst = data.scripts.installation as Record<string, unknown>;
    if (!('script' in inst) && 'content' in inst) {
      inst.script = inst.content;
      delete inst.content;
    }
  }

  // config.stop object -> string, config.startup.done array -> string, config.files.replace -> find
  if (isPlainObject(data.config)) {
    const cfg = data.config as Record<string, unknown>;
    if (isPlainObject(cfg.stop)) {
      cfg.stop = normalizeCalagopusStopToString(cfg.stop);
    }
    if (isPlainObject(cfg.startup)) {
      const startupCfg = cfg.startup as Record<string, unknown>;
      if (Array.isArray(startupCfg.done)) {
        startupCfg.done = startupCfg.done.length > 0 ? String(startupCfg.done[0]) : '';
      }
      delete startupCfg.strip_ansi;
    }
    if (isPlainObject(cfg.files)) {
      cfg.files = convertCalagopusFilesToStandard(cfg.files);
    }
    delete cfg.crash_detection;
  }

  // Strip Calagopus-only top-level flags
  delete data.force_outgoing_ip;
  delete data.separate_port;

  // variables[].order -> sort, strip Calagopus-only variable fields
  if (Array.isArray(data.variables)) {
    data.variables = (data.variables as unknown[])
      .filter(isPlainObject)
      .map(v => {
        const next: Record<string, unknown> = { ...v };
        if (!('sort' in next) && typeof next.order === 'number') {
          next.sort = next.order;
        }
        delete next.order;
        delete next.name_translations;
        delete next.description_translations;
        delete next.secret;
        return next;
      });
  }
}

function isCalagopusEgg(data: Record<string, unknown>): boolean {
  if (getEggVersion(data) !== null) { return false; }
  if (isPlainObject(data.scripts) && isPlainObject(data.scripts.installation) && 'content' in data.scripts.installation) {
    return true;
  }
  if (isPlainObject(data.config)) {
    if (isPlainObject(data.config.stop) && 'type' in data.config.stop) { return true; }
    if ('crash_detection' in data.config) { return true; }
  }
  if ('force_outgoing_ip' in data || 'separate_port' in data) { return true; }
  if (Array.isArray(data.variables) && data.variables.some(v => isPlainObject(v) && ('order' in v || 'secret' in v || 'name_translations' in v))) {
    return true;
  }
  return false;
}

function applyV3Transform(input: Record<string, unknown>): string {
  const data = sanitizeAndNormalize(input) as Record<string, unknown>;
  normalizeCalagopusInputFields(data);

  // Standard Pelican Panel comment (replace Pterodactyl comment if present)
  if (
    !data._comment ||
    (typeof data._comment === 'string' && data._comment.includes('PTERODACTYL'))
  ) {
    data._comment = 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PANEL';
  }

  // Set PLCN_v3 metadata
  if (!isPlainObject(data.meta)) { data.meta = {}; }
  const meta = data.meta as Record<string, unknown>;
  meta.version = 'PLCN_v3';
  if (!('update_url' in meta)) {
    meta.update_url = null;
  }

  // Migrate legacy PTDL_v1 images / image fields
  convertLegacyDockerImages(data);

  // startup → startup_commands: { Default: '...' }
  if ('startup' in data) {
    if (!isPlainObject(data.startup_commands) || Object.keys(data.startup_commands).length === 0) {
      data.startup_commands = { Default: typeof data.startup === 'string' ? data.startup : String(data.startup ?? '') };
    }
    delete data.startup;
  }

  // Add icon: null if missing
  if (!('icon' in data)) {
    data.icon = null;
  }

  // Normalize file_denylist (filter empty entries)
  if ('file_denylist' in data) {
    data.file_denylist = normalizeStringList(data.file_denylist, true);
  }

  // Normalize config sub-fields & upgrade Pterodactyl paths to Pelican paths
  if (isPlainObject(data.config)) {
    const cfg = data.config as Record<string, unknown>;
    for (const key of ['files', 'startup', 'logs'] as const) {
      if (typeof cfg[key] === 'string') {
        cfg[key] = tryParseJson(cfg[key]);
      }
    }
    if ('files' in cfg && cfg.files !== null && cfg.files !== undefined) {
      cfg.files = replacePathsInValue(cfg.files, PELICAN_UPGRADE_PATHS);
    }
  }

  // Normalize variables for PLCN_v3 (rules as array, strip field_type, booleans, reserved env names)
  if (Array.isArray(data.variables)) {
    const renamedVars: string[] = [];

    data.variables = (data.variables as unknown[])
      .filter(isPlainObject)
      .map(v => {
        const next: Record<string, unknown> = { ...v };
        delete next.field_type;

        // Ensure default_value is always a string (prevents YAML boolean -> Laravel 1/0 bug)
        if (typeof next.default_value === 'boolean') {
          next.default_value = next.default_value ? 'true' : 'false';
        } else if (next.default_value === null || next.default_value === undefined) {
          next.default_value = '';
        } else {
          next.default_value = String(next.default_value);
        }

        // Strict booleans for viewable/editable
        next.user_viewable = Boolean(next.user_viewable);
        next.user_editable = Boolean(next.user_editable);

        // PLCN_v3 stores rules as a list of rule strings
        if (typeof next.rules === 'string') {
          next.rules = next.rules.split('|').map(r => r.trim()).filter(Boolean);
        } else if (Array.isArray(next.rules)) {
          next.rules = next.rules.map(r => String(r).trim()).filter(Boolean);
        } else {
          next.rules = [];
        }

        // Reserved env var handling (matches Pelican EggImporterService)
        if (typeof next.env_variable === 'string') {
          const upper = next.env_variable.toUpperCase();
          if (PELICAN_RESERVED_ENV_NAMES.has(upper)) {
            renamedVars.push(upper);
            next.env_variable = `SERVER_${upper}`;
          } else {
            next.env_variable = upper;
          }
        }

        return next;
      });

    if (renamedVars.length > 0 && isPlainObject(data.startup_commands)) {
      const pattern = new RegExp(`\\b(${renamedVars.map(escapeRegExp).join('|')})\\b`, 'g');
      const cmds = data.startup_commands as Record<string, unknown>;
      for (const [cmdName, cmdVal] of Object.entries(cmds)) {
        if (typeof cmdVal === 'string') {
          cmds[cmdName] = cmdVal.replace(pattern, 'SERVER_$1');
        }
      }
    }
  }

  // Enforce Pelican key order
  const ordered: Record<string, unknown> = {};
  for (const k of PELICAN_KEY_ORDER) {
    if (Object.prototype.hasOwnProperty.call(data, k)) {
      ordered[k] = data[k];
    }
  }
  for (const k of Object.keys(data)) {
    if (!Object.prototype.hasOwnProperty.call(ordered, k)) {
      ordered[k] = data[k];
    }
  }

  const out = yaml.dump(ordered, {
    indent: 2,
    lineWidth: -1,
    noRefs: true,
    sortKeys: false,
    quotingType: "'",
    forceQuotes: false,
  });

  return formatEmptyYamlMappings(out);
}

/**
 * Converts a Pelican (PLCN_v1) or Pterodactyl (PTDL_v1 / PTDL_v2) JSON egg to Pelican YAML (PLCN_v3).
 */
export function convertJsonToV3(jsonText: string): string {
  const data = parseJsonSafe(jsonText);

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican/Pterodactyl egg file (missing name, author, or startup/scripts).');
  }

  return applyV3Transform(data);
}

/**
 * Upgrades a Pelican YAML egg (PLCN_v2 or PLCN_v3) to Pelican YAML (PLCN_v3).
 */
export function upgradeYamlToV3(yamlText: string): string {
  const data = parseYamlSafe(yamlText);

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name, author, or startup/scripts).');
  }

  return applyV3Transform(data);
}

// ── Pterodactyl v1 & v2 (PTDL_v2) conversion ─────────────────────────────────

function normalizeWhitespace(s: unknown): string {
  if (typeof s !== 'string') { return ''; }
  return s.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizePteroFeatures(val: unknown): string[] | null {
  if (val === null || val === undefined) { return null; }
  if (Array.isArray(val)) {
    return val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }
  if (isPlainObject(val) && Object.keys(val).length === 0) {
    return [];
  }
  return [];
}

function normalizePteroTags(val: unknown): string[] | null {
  if (!Array.isArray(val)) { return null; }
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') { continue; }
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > 191 || seen.has(trimmed)) { continue; }
    seen.add(trimmed);
    tags.push(trimmed);
  }
  return tags.length > 0 ? tags : null;
}

function stringifyPteroConfigBlock(
  raw: unknown,
  applyDowngradePaths = false
): string {
  // Avoid double-encoding if raw is already a JSON string
  let parsed = tryParseJson(raw);
  if (parsed === null || parsed === undefined || parsed === '') {
    parsed = {};
  }
  if (applyDowngradePaths) {
    parsed = replacePathsInValue(parsed, PTERO_DOWNGRADE_PATHS);
  }
  if (typeof parsed === 'string') {
    // Fallback: if it was a non-JSON string, wrap as empty JSON object so Ptero v2's `json` rule passes
    return '{}';
  }
  return JSON.stringify(parsed, null, 4);
}

export type EggTarget = 'pelican-v3' | 'ptero-v2' | 'ptero-v1' | 'calagopus';

export interface PterodactylOptions {
  /** 'v2' includes Pterodactyl v2 native `tags`; 'v1' omits `tags` for strict legacy v1 exports. */
  pteroVersion?: 'v2' | 'v1';
}

export interface DetectedEggInfo {
  syntax: 'json' | 'yaml';
  version: string;
  recommendedTarget: EggTarget;
  name: string;
  author: string;
  dockerImagesCount: number;
  variablesCount: number;
  tags: string[];
  startupCommandsCount: number;
  warnings: string[];
}

export interface ConvertResult {
  result: string;
  target: EggTarget;
  detected: DetectedEggInfo;
  warnings: string[];
}

function applyPterodactylTransform(
  input: Record<string, unknown>,
  options: PterodactylOptions = {}
): string {
  const pteroVersion = options.pteroVersion ?? 'v2';
  const ptero = sanitizeAndNormalize(input) as Record<string, unknown>;
  normalizeCalagopusInputFields(ptero);

  // Standard Pterodactyl comment (identical in v1 and v2 ExportEgg.php)
  ptero._comment = 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO';

  // Metadata (preserve valid update_url string, default to null)
  const existingMeta = isPlainObject(ptero.meta) ? ptero.meta : {};
  ptero.meta = {
    version: 'PTDL_v2',
    update_url: typeof existingMeta.update_url === 'string' ? existingMeta.update_url : null,
  };

  // Top-level description (nullable string in Ptero v2)
  ptero.description = typeof ptero.description === 'string'
    ? normalizeWhitespace(ptero.description)
    : null;

  // Migrate legacy PTDL_v1 images if needed
  convertLegacyDockerImages(ptero);

  // Ensure docker_images values are strings
  if (isPlainObject(ptero.docker_images)) {
    const normalizedImages: Record<string, string> = {};
    for (const [label, image] of Object.entries(ptero.docker_images)) {
      if (typeof image === 'string' && image.trim().length > 0) {
        normalizedImages[label] = image;
      }
    }
    ptero.docker_images = normalizedImages;
  }

  // Remove Pelican-only keys
  delete ptero.uuid;
  delete ptero.icon;
  delete ptero.image;
  delete ptero.images;

  // Pterodactyl v2 (release/v2.0.0) natively supports `tags` (list<string>|null),
  // while Pterodactyl v1 omits `tags`.
  if (pteroVersion === 'v2') {
    const normalizedTags = normalizePteroTags(ptero.tags);
    if (normalizedTags !== null) {
      ptero.tags = normalizedTags;
    } else {
      delete ptero.tags;
    }
  } else {
    delete ptero.tags;
  }

  // startup_commands { Default: '...' } → startup string (prefer 'Default', fallback to first key)
  if (isPlainObject(ptero.startup_commands)) {
    const cmds = ptero.startup_commands as Record<string, unknown>;
    const keys = Object.keys(cmds);
    if (Object.prototype.hasOwnProperty.call(cmds, 'Default')) {
      ptero.startup = cmds.Default === null || cmds.Default === undefined ? null : String(cmds.Default);
    } else if (keys.length > 0) {
      const firstVal = cmds[keys[0]];
      ptero.startup = firstVal === null || firstVal === undefined ? null : String(firstVal);
    } else {
      ptero.startup = null;
    }
    delete ptero.startup_commands;
  } else if ('startup' in ptero && ptero.startup !== null && typeof ptero.startup !== 'string') {
    ptero.startup = String(ptero.startup);
  }

  // Convert variables to strict Pterodactyl v1 & v2 format (EggImportData.php + ExportEgg.php)
  if (Array.isArray(ptero.variables)) {
    const indexed = (ptero.variables as unknown[])
      .filter(isPlainObject)
      .map((v, idx) => ({
        v,
        idx,
        sort: typeof v.sort === 'number' && Number.isFinite(v.sort)
          ? v.sort
          : Number.MAX_SAFE_INTEGER,
      }));

    indexed.sort((a, b) => (a.sort !== b.sort ? a.sort - b.sort : a.idx - b.idx));

    ptero.variables = indexed.map(({ v }) => {
      const rulesStr = Array.isArray(v.rules)
        ? v.rules.map(r => String(r).trim()).filter(Boolean).join('|')
        : (typeof v.rules === 'string' ? v.rules.trim() : '');

      return {
        name: String(v.name ?? ''),
        description: normalizeWhitespace(v.description),
        env_variable: String(v.env_variable ?? ''),
        default_value: v.default_value === null || v.default_value === undefined
          ? ''
          : String(v.default_value),
        user_viewable: Boolean(v.user_viewable),
        user_editable: Boolean(v.user_editable),
        rules: rulesStr.length > 0 ? rulesStr : 'nullable|string',
        field_type: 'text',
      };
    });
  } else {
    ptero.variables = [];
  }

  // Stringify config sub-fields as valid JSON + reverse-map Pelican paths to Pterodactyl paths
  const rawCfg = isPlainObject(ptero.config) ? ptero.config : {};
  ptero.config = {
    files: stringifyPteroConfigBlock(rawCfg.files, true),
    startup: stringifyPteroConfigBlock(rawCfg.startup, false),
    logs: stringifyPteroConfigBlock(rawCfg.logs, false),
    stop: rawCfg.stop === null || rawCfg.stop === undefined ? null : String(rawCfg.stop),
  };

  // Ensure scripts.installation meets Pterodactyl v2 strict typing (container & entrypoint must be strings)
  if (isPlainObject(ptero.scripts) && isPlainObject(ptero.scripts.installation)) {
    const inst = ptero.scripts.installation as Record<string, unknown>;
    ptero.scripts = {
      installation: {
        script: inst.script === null || inst.script === undefined ? null : String(inst.script),
        container: typeof inst.container === 'string' ? inst.container : String(inst.container ?? ''),
        entrypoint: typeof inst.entrypoint === 'string' ? inst.entrypoint : String(inst.entrypoint ?? 'ash'),
      },
    };
  }

  // Strict list types for features & file_denylist
  ptero.features = normalizePteroFeatures(ptero.features);
  ptero.file_denylist = normalizeStringList(ptero.file_denylist, true);

  // Enforce Pterodactyl v2 ExportEgg.php key order
  const ordered: Record<string, unknown> = {};
  for (const k of PTERO_KEY_ORDER) {
    if (Object.prototype.hasOwnProperty.call(ptero, k)) {
      ordered[k] = ptero[k];
    }
  }
  for (const k of Object.keys(ptero)) {
    if (!Object.prototype.hasOwnProperty.call(ordered, k)) {
      ordered[k] = ptero[k];
    }
  }

  return JSON.stringify(ordered, null, 4) + '\n';
}

/**
 * Converts a Pelican YAML egg (PLCN_v2 or PLCN_v3) to Pterodactyl JSON (PTDL_v2, compatible with Pterodactyl v1 & v2).
 */
export function convertYamlToPterodactyl(
  yamlText: string,
  options: PterodactylOptions = {}
): string {
  const data = parseYamlSafe(yamlText);

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name, author, or startup/scripts).');
  }

  return applyPterodactylTransform(data, options);
}

/**
 * Converts a Pelican/Pterodactyl JSON egg (PLCN_v1 / PTDL_v1 / PTDL_v2) to Pterodactyl JSON (PTDL_v2, compatible with Pterodactyl v1 & v2).
 */
export function convertJsonToPterodactyl(
  jsonText: string,
  options: PterodactylOptions = {}
): string {
  const data = parseJsonSafe(jsonText);

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican/Pterodactyl egg file (missing name, author, or startup/scripts).');
  }

  return applyPterodactylTransform(data, options);
}

/**
 * Converts any Pelican, Pterodactyl, or Calagopus egg into native Calagopus `ExportedNestEgg` JSON.
 */
function applyCalagopusTransform(input: Record<string, unknown>): string {
  const data = sanitizeAndNormalize(input) as Record<string, unknown>;
  convertLegacyDockerImages(data);

  // startup_commands: IndexMap<string, string>
  let startupCommands: Record<string, string> = {};
  if (isPlainObject(data.startup_commands) && Object.keys(data.startup_commands).length > 0) {
    for (const [k, v] of Object.entries(data.startup_commands)) {
      if (v !== null && v !== undefined && String(v).trim().length > 0) {
        startupCommands[k] = String(v);
      }
    }
  } else if (typeof data.startup === 'string' && data.startup.trim().length > 0) {
    startupCommands = { Default: data.startup };
  }

  // config
  const rawCfg = isPlainObject(data.config) ? data.config : {};
  const rawStartup = tryParseJson(rawCfg.startup);
  let startupDone: string[] = [];
  let stripAnsi = false;
  if (isPlainObject(rawStartup)) {
    if (Array.isArray(rawStartup.done)) {
      startupDone = rawStartup.done.map(String).filter(Boolean);
    } else if (typeof rawStartup.done === 'string' && rawStartup.done.trim().length > 0) {
      startupDone = [rawStartup.done];
    }
    stripAnsi = Boolean(rawStartup.strip_ansi);
  }

  const calagopusConfig: Record<string, unknown> = {
    files: convertStandardFilesToCalagopus(rawCfg.files),
    startup: {
      done: startupDone,
      strip_ansi: stripAnsi,
    },
    stop: normalizeStringToCalagopusStop(rawCfg.stop),
  };
  if (isPlainObject(rawCfg.crash_detection) && Object.keys(rawCfg.crash_detection).length > 0) {
    calagopusConfig.crash_detection = rawCfg.crash_detection;
  }

  // scripts.installation
  const rawInst = isPlainObject(data.scripts) && isPlainObject(data.scripts.installation)
    ? data.scripts.installation as Record<string, unknown>
    : {};
  const scripts = {
    installation: {
      container: typeof rawInst.container === 'string' ? rawInst.container : '',
      entrypoint: typeof rawInst.entrypoint === 'string' ? rawInst.entrypoint : 'ash',
      content: typeof rawInst.content === 'string'
        ? rawInst.content
        : (typeof rawInst.script === 'string' ? rawInst.script : ''),
    },
  };

  // docker_images
  const dockerImages: Record<string, string> = {};
  if (isPlainObject(data.docker_images)) {
    for (const [label, img] of Object.entries(data.docker_images)) {
      if (typeof img === 'string' && img.trim().length > 0) {
        dockerImages[label] = img;
      }
    }
  }

  // variables
  const variables = Array.isArray(data.variables)
    ? (data.variables as unknown[]).filter(isPlainObject).map((v, idx) => {
        const order = typeof v.order === 'number'
          ? v.order
          : (typeof v.sort === 'number' ? v.sort : idx + 1);
        const rules = Array.isArray(v.rules)
          ? v.rules.map(r => String(r).trim()).filter(Boolean)
          : (typeof v.rules === 'string' ? v.rules.split('|').map(r => r.trim()).filter(Boolean) : []);

        return {
          name: String(v.name ?? ''),
          name_translations: isPlainObject(v.name_translations) ? v.name_translations : {},
          description: typeof v.description === 'string' ? v.description : null,
          description_translations: isPlainObject(v.description_translations) ? v.description_translations : {},
          order,
          env_variable: String(v.env_variable ?? ''),
          default_value: v.default_value === null || v.default_value === undefined ? null : String(v.default_value),
          user_viewable: Boolean(v.user_viewable),
          user_editable: Boolean(v.user_editable),
          secret: Boolean(v.secret),
          rules,
        };
      })
    : [];

  const exported: Record<string, unknown> = {};
  if (typeof data.uuid === 'string' && data.uuid.trim().length > 0) {
    exported.uuid = data.uuid;
  }
  exported.author = String(data.author ?? '');
  exported.name = String(data.name ?? '');
  exported.description = typeof data.description === 'string' ? data.description : null;
  exported.config = calagopusConfig;
  exported.scripts = scripts;
  exported.startup_commands = startupCommands;
  exported.force_outgoing_ip = Boolean(data.force_outgoing_ip);
  exported.separate_port = Boolean(data.separate_port);
  exported.features = normalizeStringList(data.features, true);
  exported.docker_images = dockerImages;
  exported.file_denylist = normalizeStringList(data.file_denylist, true);
  exported.variables = variables;

  return JSON.stringify(exported, null, 4) + '\n';
}

export function convertToCalagopus(text: string): string {
  const trimmed = text.trim();
  const data = trimmed.startsWith('{') ? parseJsonSafe(trimmed) : parseYamlSafe(trimmed);
  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican, Pterodactyl, or Calagopus egg file.');
  }
  return applyCalagopusTransform(data);
}

function collectWarnings(data: Record<string, unknown>, target: EggTarget): string[] {
  const warnings: string[] = [];

  if (target === 'ptero-v2' || target === 'ptero-v1') {
    if (typeof data.author === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.author.trim())) {
      warnings.push(
        `Author "${data.author}" is not a valid email address — Pterodactyl v2 strictly requires an email for "author".`
      );
    }
    if (isPlainObject(data.startup_commands)) {
      const count = Object.keys(data.startup_commands).length;
      if (count > 1) {
        warnings.push(
          `Egg defines ${count} startup_commands; Pterodactyl only supports a single "startup" command (selected "Default" / first entry).`
        );
      }
    }
    if (!isPlainObject(data.docker_images) || Object.keys(data.docker_images).length === 0) {
      if (!Array.isArray(data.images) && typeof data.image !== 'string') {
        warnings.push('No docker_images found — Pterodactyl requires at least 1 Docker image.');
      }
    }
    if (typeof data.icon === 'string' && data.icon.length > 0) {
      warnings.push('Pelican "icon" field was removed (not supported in Pterodactyl).');
    }
  }

  return warnings;
}

/**
 * Automatically detects the syntax (JSON/YAML), schema version (PLCN_v1..3 / PTDL_v1..2),
 * metadata summary, and recommended conversion target for an egg string.
 */
export function detectEggFormat(text: string): DetectedEggInfo {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Input is empty.');
  }

  const isJson = trimmed.startsWith('{');
  const data = isJson ? parseJsonSafe(trimmed) : parseYamlSafe(trimmed);

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican or Pterodactyl egg (missing name, author, or startup/scripts).');
  }

  const version = isCalagopusEgg(data)
    ? 'Calagopus'
    : (getEggVersion(data) ?? (isJson ? 'PTDL_v2' : 'PLCN_v2'));
  let recommendedTarget: EggTarget;

  if (version === 'PLCN_v3') {
    recommendedTarget = 'ptero-v2';
  } else if (version === 'Calagopus' || version === 'PLCN_v2' || version === 'PLCN_v1' || version === 'PTDL_v1' || version === 'PTDL_v2') {
    recommendedTarget = 'pelican-v3';
  } else {
    recommendedTarget = isJson ? 'pelican-v3' : 'ptero-v2';
  }

  const dockerImagesCount = isPlainObject(data.docker_images)
    ? Object.keys(data.docker_images).length
    : (Array.isArray(data.images) ? data.images.length : (typeof data.image === 'string' ? 1 : 0));

  const variablesCount = Array.isArray(data.variables) ? data.variables.length : 0;
  const tags = normalizePteroTags(data.tags) ?? [];
  const startupCommandsCount = isPlainObject(data.startup_commands)
    ? Object.keys(data.startup_commands).length
    : (typeof data.startup === 'string' ? 1 : 0);

  return {
    syntax: isJson ? 'json' : 'yaml',
    version,
    recommendedTarget,
    name: String(data.name ?? ''),
    author: String(data.author ?? ''),
    dockerImagesCount,
    variablesCount,
    tags,
    startupCommandsCount,
    warnings: collectWarnings(data, recommendedTarget),
  };
}

/**
 * Detects an egg's format automatically and converts it to the requested (or recommended) target.
 */
export function convertEgg(text: string, target?: EggTarget): ConvertResult {
  const detected = detectEggFormat(text);
  const resolvedTarget = target ?? detected.recommendedTarget;
  const data = detected.syntax === 'json' ? parseJsonSafe(text) : parseYamlSafe(text);

  let result: string;
  if (resolvedTarget === 'pelican-v3') {
    result = applyV3Transform(data);
  } else if (resolvedTarget === 'ptero-v2') {
    result = applyPterodactylTransform(data, { pteroVersion: 'v2' });
  } else if (resolvedTarget === 'ptero-v1') {
    result = applyPterodactylTransform(data, { pteroVersion: 'v1' });
  } else {
    result = applyCalagopusTransform(data);
  }

  return {
    result,
    target: resolvedTarget,
    detected,
    warnings: collectWarnings(data, resolvedTarget),
  };
}
