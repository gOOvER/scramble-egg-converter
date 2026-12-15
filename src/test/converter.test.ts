import * as assert from 'assert';
import * as yaml from 'js-yaml';
import {
  isPelicanEgg,
  getEggVersion,
  convertJsonToV3,
  upgradeYamlToV3,
  convertYamlToPterodactyl,
  convertJsonToPterodactyl,
  detectEggFormat,
  convertEgg,
  convertToCalagopus,
} from '../converter';

const SAMPLE_PTDL_V2_JSON = JSON.stringify({
  _comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO',
  meta: {
    version: 'PTDL_v2',
    update_url: 'https://example.com/egg.json',
  },
  exported_at: '2026-04-05T20:12:45+02:00',
  name: 'PaperMC',
  author: 'support@pterodactyl.io',
  description: 'High performance Minecraft server.\nSecond line.',
  features: ['eula', 'java_version'],
  tags: ['minecraft', 'java'],
  docker_images: {
    'Java 21': 'ghcr.io/pterodactyl/yolks:java_21',
  },
  file_denylist: ['', 'banned.jar'],
  startup: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}',
  config: {
    files: JSON.stringify({
      'server.properties': {
        parser: 'properties',
        find: {
          'server-ip': '{{server.build.default.ip}}',
          'server-port': '{{server.build.default.port}}',
          'max-players': '{{server.build.env.MAX_PLAYERS}}',
          'memory': '{{server.build.memory}}',
        },
      },
    }),
    startup: JSON.stringify({ done: 'For help, type' }),
    logs: '{}',
    stop: 'stop',
  },
  scripts: {
    installation: {
      script: '#!/bin/ash\r\nfind /mnt/server -name "*.tmp" -exec rm {} \\;\r\necho "{}" > empty.json\r\n',
      container: 'ghcr.io/pterodactyl/installers:alpine',
      entrypoint: 'ash',
    },
  },
  variables: [
    {
      name: 'Server Jar File',
      description: 'The jar file\nwith newline.',
      env_variable: 'SERVER_JARFILE',
      default_value: 'server.jar',
      user_viewable: true,
      user_editable: true,
      rules: 'required|string|max:255',
      field_type: 'text',
    },
    {
      name: 'Enable Debug',
      description: 'Boolean default value test',
      env_variable: 'debug_mode',
      default_value: true,
      user_viewable: 1,
      user_editable: 0,
      rules: 'required|in:true,false',
      field_type: 'text',
    },
  ],
}, null, 4);

const SAMPLE_PLCN_V3_YAML = `_comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PANEL'
meta:
  version: PLCN_v3
  update_url: https://example.com/egg.yaml
exported_at: 2026-04-05T20:12:45+02:00
name: PaperMC
author: admin@pelican.dev
uuid: 12345678-1234-1234-1234-1234567890ab
description: |-
  High performance
  Minecraft server.
icon: null
tags:
  - minecraft
  - '  java  '
  - ''
  - minecraft
features:
  - eula
docker_images:
  Java 21: ghcr.io/pelican-dev/yolks:java_21
file_denylist:
  - ''
  - secret.key
startup_commands:
  Alternative: java -jar alt.jar
  Default: java -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}
config:
  files:
    server.properties:
      parser: properties
      find:
        server-ip: '{{server.allocations.default.ip}}'
        server-port: '{{server.allocations.default.port}}'
        max-players: '{{server.environment.MAX_PLAYERS}}'
        memory: '{{server.build.memory_limit}}'
  startup:
    done: For help, type
  logs: {  }
  stop: stop
scripts:
  installation:
    script: |
      #!/bin/ash
      echo "Installing..."
    container: ghcr.io/pelican-dev/installers:alpine
    entrypoint: ash
variables:
  - name: Second Var
    description: null
    env_variable: SECOND_VAR
    default_value: false
    user_viewable: 1
    user_editable: 0
    rules:
      - required
      - in:true,false
    sort: 2
  - name: First Var
    description: "Line one\nLine two"
    env_variable: FIRST_VAR
    default_value: 42
    user_viewable: true
    user_editable: true
    rules:
      - required
      - integer
    sort: 1
`;

suite('Converter Test Suite (Pelican PLCN_v3 & Pterodactyl v1/v2 PTDL_v2)', () => {
  test('isPelicanEgg validates egg structure and rejects invalid inputs', () => {
    assert.strictEqual(isPelicanEgg(null), false);
    assert.strictEqual(isPelicanEgg([]), false);
    assert.strictEqual(isPelicanEgg({ name: '', author: 'a@b.c', startup: 'run' }), false);
    assert.strictEqual(isPelicanEgg({ name: 'Test', author: 'a@b.c' }), false);
    assert.strictEqual(isPelicanEgg({ name: 'Test', author: 'a@b.c', startup: 'run' }), true);
    assert.strictEqual(isPelicanEgg({ name: 'Test', author: 'a@b.c', startup_commands: { Default: 'run' } }), true);
  });

  test('getEggVersion returns meta.version or null', () => {
    assert.strictEqual(getEggVersion({ meta: { version: 'PLCN_v3' } }), 'PLCN_v3');
    assert.strictEqual(getEggVersion({ meta: {} }), null);
    assert.strictEqual(getEggVersion({}), null);
  });

  test('convertJsonToV3 upgrades PTDL_v2 JSON to Pelican PLCN_v3 YAML cleanly', () => {
    const yamlOut = convertJsonToV3(SAMPLE_PTDL_V2_JSON);
    const parsed = yaml.load(yamlOut, { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>;

    assert.strictEqual((parsed.meta as Record<string, unknown>).version, 'PLCN_v3');
    assert.strictEqual((parsed.meta as Record<string, unknown>).update_url, 'https://example.com/egg.json');
    assert.strictEqual(parsed._comment, 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PANEL');
    assert.strictEqual(parsed.exported_at, '2026-04-05T20:12:45+02:00');
    assert.strictEqual(parsed.icon, null);
    assert.strictEqual('startup' in parsed, false);
    assert.deepStrictEqual(parsed.startup_commands, {
      Default: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}',
    });
    assert.deepStrictEqual(parsed.file_denylist, ['banned.jar']);

    // Verify config.files path upgrades (Pelican EggImporterService::UPGRADE_VARIABLES)
    const cfg = parsed.config as Record<string, unknown>;
    const serverProps = (cfg.files as Record<string, Record<string, Record<string, string>>>)['server.properties'].find;
    assert.strictEqual(serverProps['server-ip'], '{{server.allocations.default.ip}}');
    assert.strictEqual(serverProps['server-port'], '{{server.allocations.default.port}}');
    assert.strictEqual(serverProps['max-players'], '{{server.environment.MAX_PLAYERS}}');
    assert.strictEqual(serverProps['memory'], '{{server.build.memory_limit}}');

    // Verify empty mapping formatting does NOT corrupt `{}` inside bash scripts
    assert.ok(yamlOut.includes('logs: {  }'));
    assert.ok(yamlOut.includes('find /mnt/server -name "*.tmp" -exec rm {} \\;'));
    assert.ok(yamlOut.includes('echo "{}" > empty.json'));
    // Verify CRLF was normalized to LF so script renders as literal block
    assert.ok(!yamlOut.includes('\\r\\n'));

    // Verify variables normalization
    const vars = parsed.variables as Record<string, unknown>[];
    assert.strictEqual(vars.length, 2);
    assert.strictEqual('field_type' in vars[0], false);
    assert.deepStrictEqual(vars[0].rules, ['required', 'string', 'max:255']);
    assert.strictEqual(vars[1].env_variable, 'DEBUG_MODE');
    assert.strictEqual(vars[1].default_value, 'true');
    assert.strictEqual(vars[1].user_viewable, true);
    assert.strictEqual(vars[1].user_editable, false);
  });

  test('convertJsonToV3 migrates legacy PTDL_v1 images and reserved env var names', () => {
    const legacy = JSON.stringify({
      meta: { version: 'PTDL_v1' },
      name: 'Legacy Egg',
      author: 'dev@example.com',
      images: ['ghcr.io/pelican-dev/yolks:debian'],
      startup: './run --tz={{TZ}}',
      variables: [
        {
          name: 'Timezone',
          description: 'TZ var',
          env_variable: 'tz',
          default_value: 'UTC',
          user_viewable: true,
          user_editable: true,
          rules: 'required|string',
        },
      ],
    });

    const yamlOut = convertJsonToV3(legacy);
    const parsed = yaml.load(yamlOut, { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>;

    assert.deepStrictEqual(parsed.docker_images, {
      'ghcr.io/pelican-dev/yolks:debian': 'ghcr.io/pelican-dev/yolks:debian',
    });
    assert.strictEqual('images' in parsed, false);
    assert.deepStrictEqual(parsed.startup_commands, {
      Default: './run --tz={{SERVER_TZ}}',
    });
    const vars = parsed.variables as Record<string, unknown>[];
    assert.strictEqual(vars[0].env_variable, 'SERVER_TZ');
  });

  test('convertYamlToPterodactyl produces strict Pterodactyl v1 & v2 PTDL_v2 JSON', () => {
    const jsonOut = convertYamlToPterodactyl(SAMPLE_PLCN_V3_YAML);
    const parsed = JSON.parse(jsonOut) as Record<string, unknown>;

    // Metadata & comments
    assert.strictEqual(
      parsed._comment,
      'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO'
    );
    assert.deepStrictEqual(parsed.meta, {
      version: 'PTDL_v2',
      update_url: 'https://example.com/egg.yaml',
    });
    // Preserves ISO timestamp as string (not mutated Date)
    assert.strictEqual(parsed.exported_at, '2026-04-05T20:12:45+02:00');
    assert.strictEqual(parsed.description, 'High performance Minecraft server.');

    // Pelican-only keys removed
    assert.strictEqual('uuid' in parsed, false);
    assert.strictEqual('icon' in parsed, false);
    assert.strictEqual('startup_commands' in parsed, false);

    // Pterodactyl v2 tags preserved, trimmed & deduplicated
    assert.deepStrictEqual(parsed.tags, ['minecraft', 'java']);

    // Prefers 'Default' key from startup_commands
    assert.strictEqual(parsed.startup, 'java -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}');

    // Empty entries filtered out of file_denylist
    assert.deepStrictEqual(parsed.file_denylist, ['secret.key']);

    // Config sub-fields stringified as valid JSON with reverse-mapped paths
    const cfg = parsed.config as Record<string, string>;
    const filesObj = JSON.parse(cfg.files) as Record<string, Record<string, Record<string, string>>>;
    assert.strictEqual(filesObj['server.properties'].find['server-ip'], '{{server.build.default.ip}}');
    assert.strictEqual(filesObj['server.properties'].find['server-port'], '{{server.build.default.port}}');
    assert.strictEqual(filesObj['server.properties'].find['max-players'], '{{server.build.env.MAX_PLAYERS}}');
    assert.strictEqual(filesObj['server.properties'].find['memory'], '{{server.build.memory}}');
    assert.deepStrictEqual(JSON.parse(cfg.startup), { done: 'For help, type' });
    assert.deepStrictEqual(JSON.parse(cfg.logs), {});
    assert.strictEqual(cfg.stop, 'stop');

    // Variables sorted by `sort` and strictly typed for Ptero v2 EggImportData.php
    const vars = parsed.variables as Record<string, unknown>[];
    assert.strictEqual(vars.length, 2);
    assert.strictEqual(vars[0].env_variable, 'FIRST_VAR');
    assert.strictEqual(vars[0].description, 'Line one Line two');
    assert.strictEqual(vars[0].default_value, '42');
    assert.strictEqual(vars[0].rules, 'required|integer');
    assert.strictEqual(vars[0].field_type, 'text');
    assert.strictEqual('sort' in vars[0], false);

    assert.strictEqual(vars[1].env_variable, 'SECOND_VAR');
    assert.strictEqual(vars[1].description, ''); // null converted to '' (required by Ptero v2)
    assert.strictEqual(vars[1].default_value, 'false');
    assert.strictEqual(vars[1].user_viewable, true);
    assert.strictEqual(vars[1].user_editable, false);
    assert.strictEqual(vars[1].rules, 'required|in:true,false');
  });

  test('convertJsonToPterodactyl does not double-encode config JSON strings', () => {
    const jsonOut = convertJsonToPterodactyl(SAMPLE_PTDL_V2_JSON);
    const parsed = JSON.parse(jsonOut) as Record<string, unknown>;
    const cfg = parsed.config as Record<string, string>;

    // Parsing once must yield an object, NOT a string
    const filesObj = JSON.parse(cfg.files);
    assert.strictEqual(typeof filesObj, 'object');
    assert.ok('server.properties' in filesObj);
    assert.deepStrictEqual(JSON.parse(cfg.logs), {});
  });

  test('upgradeYamlToV3 upgrades PLCN_v2 YAML and strips prototype pollution keys', () => {
    const maliciousYaml = `meta:
  version: PLCN_v2
name: Safe Egg
author: dev@example.com
startup: ./start.sh
__proto__:
  polluted: true
constructor:
  evil: true
config:
  files: '{}'
  startup: '{}'
  logs: '{}'
  stop: stop
`;

    const yamlOut = upgradeYamlToV3(maliciousYaml);
    const parsed = yaml.load(yamlOut, { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>;

    assert.strictEqual(({} as Record<string, unknown>).polluted, undefined);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(parsed, 'constructor'), false);
    assert.strictEqual((parsed.meta as Record<string, unknown>).version, 'PLCN_v3');
    assert.deepStrictEqual(parsed.startup_commands, { Default: './start.sh' });
  });

  test('detectEggFormat and convertEgg auto-detect source & support Ptero v1 vs v2', () => {
    const detectedPelican = detectEggFormat(SAMPLE_PLCN_V3_YAML);
    assert.strictEqual(detectedPelican.syntax, 'yaml');
    assert.strictEqual(detectedPelican.version, 'PLCN_v3');
    assert.strictEqual(detectedPelican.recommendedTarget, 'ptero-v2');
    assert.strictEqual(detectedPelican.variablesCount, 2);

    const autoPteroV2 = convertEgg(SAMPLE_PLCN_V3_YAML);
    assert.strictEqual(autoPteroV2.target, 'ptero-v2');
    const parsedV2 = JSON.parse(autoPteroV2.result) as Record<string, unknown>;
    assert.deepStrictEqual(parsedV2.tags, ['minecraft', 'java']);

    const pteroV1 = convertEgg(SAMPLE_PLCN_V3_YAML, 'ptero-v1');
    const parsedV1 = JSON.parse(pteroV1.result) as Record<string, unknown>;
    assert.strictEqual('tags' in parsedV1, false);

    const detectedPtero = detectEggFormat(SAMPLE_PTDL_V2_JSON);
    assert.strictEqual(detectedPtero.syntax, 'json');
    assert.strictEqual(detectedPtero.version, 'PTDL_v2');
    assert.strictEqual(detectedPtero.recommendedTarget, 'pelican-v3');
  });

  test('Calagopus ExportedNestEgg conversion and round-trip back to Pelican & Pterodactyl v2', () => {
    const calaJson = convertToCalagopus(SAMPLE_PLCN_V3_YAML);
    const cala = JSON.parse(calaJson) as Record<string, unknown>;

    assert.strictEqual('meta' in cala, false);
    assert.strictEqual(cala.name, 'PaperMC');
    assert.strictEqual(cala.force_outgoing_ip, false);
    assert.strictEqual(cala.separate_port, false);

    // scripts.installation.content (not script)
    const inst = (cala.scripts as Record<string, Record<string, unknown>>).installation;
    assert.ok(typeof inst.content === 'string' && inst.content.includes('Installing...'));
    assert.strictEqual('script' in inst, false);

    // config.stop object & config.startup.done array & config.files.replace
    const cfg = cala.config as Record<string, unknown>;
    assert.deepStrictEqual(cfg.stop, { type: 'command', value: 'stop' });
    assert.deepStrictEqual(cfg.startup, { done: ['For help, type'], strip_ansi: false });
    const filesCfg = cfg.files as Record<string, Record<string, unknown>>;
    assert.strictEqual(filesCfg['server.properties'].create_new, true);
    assert.ok(Array.isArray(filesCfg['server.properties'].replace));

    // variables[].order & secret & translations
    const vars = cala.variables as Record<string, unknown>[];
    assert.strictEqual(vars[0].order, 2);
    assert.strictEqual(vars[0].secret, false);
    assert.deepStrictEqual(vars[0].name_translations, {});

    // Auto-detect Calagopus and convert back to Pelican PLCN_v3 & Pterodactyl v2
    const detected = detectEggFormat(calaJson);
    assert.strictEqual(detected.version, 'Calagopus');
    assert.strictEqual(detected.recommendedTarget, 'pelican-v3');

    const backToPelican = convertEgg(calaJson, 'pelican-v3');
    const pelicanParsed = yaml.load(backToPelican.result, { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>;
    assert.strictEqual((pelicanParsed.meta as Record<string, unknown>).version, 'PLCN_v3');
    assert.strictEqual((pelicanParsed.config as Record<string, unknown>).stop, 'stop');
    const pInst = (pelicanParsed.scripts as Record<string, Record<string, unknown>>).installation;
    assert.ok(typeof pInst.script === 'string' && pInst.script.includes('Installing...'));

    const backToPtero = convertEgg(calaJson, 'ptero-v2');
    const pteroParsed = JSON.parse(backToPtero.result) as Record<string, unknown>;
    assert.strictEqual((pteroParsed.meta as Record<string, unknown>).version, 'PTDL_v2');
    assert.strictEqual((pteroParsed.config as Record<string, unknown>).stop, 'stop');
  });
});
