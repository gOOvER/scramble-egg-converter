import * as yaml from 'js-yaml';

const KEY_ORDER = [
  '_comment', 'meta', 'exported_at', 'name', 'author', 'uuid',
  'description', 'icon', 'tags', 'features', 'docker_images',
  'file_denylist', 'startup_commands', 'config', 'scripts', 'variables',
];

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') { return value; }
  try { return JSON.parse(value); } catch { return value; }
}

export function isPelicanEgg(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) { return false; }
  const d = data as Record<string, unknown>;
  return (
    typeof d.name === 'string' &&
    typeof d.author === 'string' &&
    ('startup' in d || 'startup_commands' in d || 'scripts' in d)
  );
}

export function getEggVersion(data: Record<string, unknown>): string | null {
  const meta = data.meta;
  if (typeof meta === 'object' && meta !== null) {
    return (meta as Record<string, unknown>).version as string ?? null;
  }
  return null;
}

function applyV3Transform(data: Record<string, unknown>): string {
  // Set PLCN_v3
  if (typeof data.meta !== 'object' || data.meta === null) { data.meta = {}; }
  (data.meta as Record<string, unknown>).version = 'PLCN_v3';

  // startup → startup_commands: { Default: '...' }
  if ('startup' in data && !('startup_commands' in data)) {
    data.startup_commands = { Default: data.startup };
    delete data.startup;
  }

  // Add icon: null if missing
  if (!('icon' in data)) {
    data.icon = null;
  }

  // Enforce key order
  const ordered: Record<string, unknown> = {};
  for (const k of KEY_ORDER) {
    if (k in data) { ordered[k] = data[k]; }
  }
  for (const k of Object.keys(data)) {
    if (!(k in ordered)) { ordered[k] = data[k]; }
  }

  let out = yaml.dump(ordered, {
    indent: 2,
    lineWidth: -1,
    noRefs: true,
    sortKeys: false,
    quotingType: "'",
    forceQuotes: false,
  });

  // Pelican Panel uses '{  }' for empty mappings
  out = out.replace(/\{\}/g, '{  }');

  return out;
}

export function convertJsonToV3(jsonText: string): string {
  const data = JSON.parse(jsonText) as Record<string, unknown>;

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name/author/startup).');
  }

  // Parse embedded JSON strings in config (PLCN_v1 stores them as strings)
  if (typeof data.config === 'object' && data.config !== null) {
    const cfg = data.config as Record<string, unknown>;
    for (const key of ['files', 'startup', 'logs']) {
      if (typeof cfg[key] === 'string') {
        cfg[key] = tryParseJson(cfg[key]);
      }
    }
  }

  return applyV3Transform(data);
}

export function upgradeYamlToV3(yamlText: string): string {
  const data = yaml.load(yamlText) as Record<string, unknown>;

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name/author/startup).');
  }

  return applyV3Transform(data);
}

// ── Pterodactyl (PTDL_v2) conversion ─────────────────────────────────────────

const PTERO_KEY_ORDER = [
  '_comment', 'meta', 'exported_at', 'name', 'author',
  'description', 'features', 'docker_images', 'file_denylist', 'startup',
];

function normalizeWhitespace(s: unknown): unknown {
  return typeof s === 'string' ? s.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim() : s;
}

function normalizeEmptyObjectToArray(val: unknown): unknown[] {
  if (Array.isArray(val)) { return val.slice(); }
  if (val && typeof val === 'object' && Object.keys(val as object).length === 0) { return []; }
  return [];
}

function applyPterodactylTransform(data: Record<string, unknown>): string {
  // Deep clone so we don't mutate the input
  const ptero = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;

  // Standard Pterodactyl comment
  ptero._comment = 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO';

  // Metadata
  if (typeof ptero.meta !== 'object' || ptero.meta === null) { ptero.meta = {}; }
  (ptero.meta as Record<string, unknown>).version = 'PTDL_v2';
  (ptero.meta as Record<string, unknown>).update_url = null;

  // Normalize top-level description (remove newlines, collapse whitespace)
  ptero.description = normalizeWhitespace(ptero.description);

  // Remove Pelican-only keys
  delete ptero.uuid;
  delete ptero.tags;
  delete ptero.icon;
  delete ptero.image; // legacy key, kept for compatibility

  // startup_commands { Default: '...' } → startup string (first key only)
  if (ptero.startup_commands && typeof ptero.startup_commands === 'object') {
    const keys = Object.keys(ptero.startup_commands as object);
    if (keys.length > 0) {
      ptero.startup = (ptero.startup_commands as Record<string, unknown>)[keys[0]];
    }
    delete ptero.startup_commands;
  }

  // Convert variables to Pterodactyl format
  if (Array.isArray(ptero.variables)) {
    ptero.variables = (ptero.variables as Record<string, unknown>[])
      .slice()
      .sort((a, b) => (a.sort as number) - (b.sort as number))
      .map(v => {
        const newVar = { ...v };
        delete newVar.sort;
        newVar.description = normalizeWhitespace(newVar.description);
        newVar.default_value = String(newVar.default_value ?? '');
        newVar.rules = Array.isArray(v.rules) ? (v.rules as string[]).join('|') : v.rules;
        newVar.field_type = 'text';
        return newVar;
      });
  }

  // Stringify config sub-fields as JSON + replace Pelican-specific paths
  if (ptero.config && typeof ptero.config === 'object') {
    const cfg = ptero.config as Record<string, unknown>;
    cfg.files = JSON.stringify(cfg.files, null, 4);
    cfg.startup = JSON.stringify(cfg.startup, null, 4);
    cfg.logs = JSON.stringify(cfg.logs, null, 4);
    if (typeof cfg.files === 'string') {
      cfg.files = cfg.files
        .replace(/server\.environment/g, 'server.build.env')
        .replace(/server\.allocations\.default/g, 'server.build.default');
    }
  }

  // Empty mappings must be arrays in Pterodactyl
  ptero.features = normalizeEmptyObjectToArray(ptero.features);
  ptero.file_denylist = normalizeEmptyObjectToArray(ptero.file_denylist);

  // Enforce key order
  const ordered: Record<string, unknown> = {};
  for (const k of PTERO_KEY_ORDER) {
    if (k in ptero) { ordered[k] = ptero[k]; }
  }
  for (const k of Object.keys(ptero)) {
    if (!(k in ordered)) { ordered[k] = ptero[k]; }
  }

  return JSON.stringify(ordered, null, 4);
}

/**
 * Converts a Pelican YAML egg (PLCN_v2 or PLCN_v3) to Pterodactyl JSON (PTDL_v2).
 */
export function convertYamlToPterodactyl(yamlText: string): string {
  const data = yaml.load(yamlText) as Record<string, unknown>;

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name/author/startup).');
  }

  return applyPterodactylTransform(data);
}

/**
 * Converts a Pelican JSON egg (PLCN_v1) to Pterodactyl JSON (PTDL_v2).
 */
export function convertJsonToPterodactyl(jsonText: string): string {
  const data = JSON.parse(jsonText) as Record<string, unknown>;

  if (!isPelicanEgg(data)) {
    throw new Error('Not a valid Pelican egg file (missing name/author/startup).');
  }

  // Parse embedded JSON strings in config (PLCN_v1 stores them as strings)
  if (typeof data.config === 'object' && data.config !== null) {
    const cfg = data.config as Record<string, unknown>;
    for (const key of ['files', 'startup', 'logs']) {
      if (typeof cfg[key] === 'string') {
        cfg[key] = tryParseJson(cfg[key]);
      }
    }
  }

  return applyPterodactylTransform(data);
}
