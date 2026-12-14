import * as http from 'http';
import {
  convertJsonToV3,
  upgradeYamlToV3,
  convertYamlToPterodactyl,
  convertJsonToPterodactyl,
} from './converter';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MiB

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:;",
};

const HTML_PAGE = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Scramble Egg Converter — Pelican PLCN_v3 &amp; Pterodactyl v2</title>
  <style>
    :root {
      --bg: #0f1117;
      --panel: #171a23;
      --border: #2a2f3d;
      --text: #e6e9f0;
      --muted: #8b94a8;
      --accent: #f59e0b;
      --accent-hover: #fbbf24;
      --blue: #3b82f6;
      --blue-hover: #60a5fa;
      --green: #10b981;
      --red: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      padding: 16px 24px;
      border-bottom: 1px solid var(--border);
      background: var(--panel);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    header h1 {
      margin: 0;
      font-size: 1.2rem;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .badge {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(245, 158, 11, 0.15);
      color: var(--accent);
      border: 1px solid rgba(245, 158, 11, 0.35);
    }
    .toolbar {
      padding: 14px 24px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      border-bottom: 1px solid var(--border);
      background: #13161e;
    }
    button, .file-label {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--panel);
      color: var(--text);
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 0.88rem;
      font-weight: 600;
      transition: background 0.15s, border-color 0.15s;
    }
    button:hover, .file-label:hover { border-color: var(--muted); }
    button.primary {
      background: var(--accent);
      color: #111;
      border-color: var(--accent);
    }
    button.primary:hover { background: var(--accent-hover); }
    button.secondary {
      background: var(--blue);
      color: #fff;
      border-color: var(--blue);
    }
    button.secondary:hover { background: var(--blue-hover); }
    input[type="file"] { display: none; }
    .spacer { flex: 1; }
    .status {
      padding: 10px 24px;
      font-size: 0.88rem;
      display: none;
    }
    .status.ok { display: block; background: rgba(16, 185, 129, 0.12); color: var(--green); border-bottom: 1px solid rgba(16, 185, 129, 0.3); }
    .status.err { display: block; background: rgba(239, 68, 68, 0.12); color: var(--red); border-bottom: 1px solid rgba(239, 68, 68, 0.3); }
    main {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      padding: 18px 24px;
    }
    @media (max-width: 900px) {
      main { grid-template-columns: 1fr; }
    }
    .pane {
      display: flex;
      flex-direction: column;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      min-height: 62vh;
    }
    .pane.dragover {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.25);
    }
    .pane-header {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.85rem;
      color: var(--muted);
      gap: 8px;
    }
    .pane-header strong { color: var(--text); }
    textarea {
      flex: 1;
      width: 100%;
      border: 0;
      resize: none;
      background: transparent;
      color: var(--text);
      padding: 14px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.85rem;
      line-height: 1.5;
      outline: none;
    }
  </style>
</head>
<body>
  <header>
    <h1>
      <span>Scramble Egg Converter</span>
      <span class="badge">Pelican PLCN_v3 &amp; Pterodactyl v1/v2</span>
    </h1>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button id="btnSamplePtero" type="button">Beispiel: Pterodactyl v2 JSON</button>
      <button id="btnSamplePelican" type="button">Beispiel: Pelican v3 YAML</button>
    </div>
  </header>

  <div class="toolbar">
    <label class="file-label" for="fileInput">Datei laden (.json / .yaml / .yml)</label>
    <input id="fileInput" type="file" accept=".json,.yaml,.yml" />
    <button id="btnToPelican" class="primary" type="button">→ Pelican YAML (PLCN_v3)</button>
    <button id="btnToPtero" class="secondary" type="button">→ Pterodactyl v1/v2 JSON (PTDL_v2)</button>
    <div class="spacer"></div>
    <button id="btnCopy" type="button">Output kopieren</button>
    <button id="btnDownload" type="button">Download</button>
  </div>

  <div id="status" class="status"></div>

  <main>
    <section id="inputPane" class="pane">
      <div class="pane-header">
        <strong>Eingabe (JSON oder YAML — Drag &amp; Drop möglich)</strong>
        <span id="inputName">egg.json</span>
      </div>
      <textarea id="inputText" spellcheck="false" placeholder="Egg-JSON oder YAML hier einfügen oder Datei hineinziehen..."></textarea>
    </section>

    <section class="pane">
      <div class="pane-header">
        <strong>Ausgabe</strong>
        <span id="outputName">—</span>
      </div>
      <textarea id="outputText" spellcheck="false" readonly placeholder="Konvertiertes Egg erscheint hier..."></textarea>
    </section>
  </main>

  <script>
    const inputText = document.getElementById('inputText');
    const outputText = document.getElementById('outputText');
    const inputName = document.getElementById('inputName');
    const outputName = document.getElementById('outputName');
    const statusEl = document.getElementById('status');
    const inputPane = document.getElementById('inputPane');
    let currentFileName = 'egg.json';
    let lastOutputExt = '.yaml';

    function setStatus(msg, isError) {
      statusEl.textContent = msg;
      statusEl.className = 'status ' + (isError ? 'err' : 'ok');
    }

    async function convert(target) {
      const content = inputText.value;
      if (!content.trim()) {
        setStatus('Bitte zuerst eine Egg-Datei laden oder einfügen.', true);
        return;
      }
      try {
        const res = await fetch('/api/convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, target })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Konvertierung fehlgeschlagen');
        }
        outputText.value = data.result;
        lastOutputExt = target === 'pelican' ? '.yaml' : '.json';
        const base = currentFileName.replace(/\\.(json|ya?ml)$/i, '');
        outputName.textContent = base + lastOutputExt;
        setStatus('Erfolgreich konvertiert (' + data.format + ').', false);
      } catch (err) {
        setStatus('Fehler: ' + err.message, true);
      }
    }

    function loadFile(file) {
      if (!file) return;
      currentFileName = file.name;
      inputName.textContent = file.name;
      const reader = new FileReader();
      reader.onload = () => {
        inputText.value = String(reader.result || '');
        setStatus('Datei "' + file.name + '" geladen.', false);
      };
      reader.readAsText(file);
    }

    document.getElementById('fileInput').addEventListener('change', (e) => loadFile(e.target.files[0]));
    inputPane.addEventListener('dragover', (e) => { e.preventDefault(); inputPane.classList.add('dragover'); });
    inputPane.addEventListener('dragleave', () => inputPane.classList.remove('dragover'));
    inputPane.addEventListener('drop', (e) => {
      e.preventDefault();
      inputPane.classList.remove('dragover');
      if (e.dataTransfer.files.length > 0) loadFile(e.dataTransfer.files[0]);
    });

    document.getElementById('btnToPelican').addEventListener('click', () => convert('pelican'));
    document.getElementById('btnToPtero').addEventListener('click', () => convert('pterodactyl'));

    document.getElementById('btnCopy').addEventListener('click', async () => {
      if (!outputText.value) return;
      await navigator.clipboard.writeText(outputText.value);
      setStatus('Output in die Zwischenablage kopiert.', false);
    });

    document.getElementById('btnDownload').addEventListener('click', () => {
      if (!outputText.value) return;
      const blob = new Blob([outputText.value], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outputName.textContent && outputName.textContent !== '—' ? outputName.textContent : ('converted-egg' + lastOutputExt);
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btnSamplePtero').addEventListener('click', async () => {
      const res = await fetch('/api/sample/ptero');
      inputText.value = await res.text();
      currentFileName = 'sample-ptero-v2.json';
      inputName.textContent = currentFileName;
      setStatus('Pterodactyl v2 Beispiel-Egg geladen.', false);
    });

    document.getElementById('btnSamplePelican').addEventListener('click', async () => {
      const res = await fetch('/api/sample/pelican');
      inputText.value = await res.text();
      currentFileName = 'sample-pelican-v3.yaml';
      inputName.textContent = currentFileName;
      setStatus('Pelican v3 Beispiel-Egg geladen.', false);
    });
  </script>
</body>
</html>
`;

const SAMPLE_PTERO = JSON.stringify({
  _comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO',
  meta: { version: 'PTDL_v2', update_url: null },
  exported_at: '2026-04-05T20:12:45+02:00',
  name: 'Sample PaperMC (PTDL_v2)',
  author: 'support@pterodactyl.io',
  description: 'Sample Pterodactyl v2 egg for testing conversion to Pelican PLCN_v3.',
  features: ['eula', 'java_version'],
  tags: ['minecraft', 'java'],
  docker_images: { 'Java 21': 'ghcr.io/pterodactyl/yolks:java_21' },
  file_denylist: [],
  startup: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}',
  config: {
    files: JSON.stringify({
      'server.properties': {
        parser: 'properties',
        find: {
          'server-ip': '{{server.build.default.ip}}',
          'server-port': '{{server.build.default.port}}',
          'max-players': '{{server.build.env.MAX_PLAYERS}}',
        },
      },
    }, null, 4),
    startup: JSON.stringify({ done: 'For help, type' }, null, 4),
    logs: '{}',
    stop: 'stop',
  },
  scripts: {
    installation: {
      script: "#!/bin/ash\necho 'Installing PaperMC...'\nfind /mnt/server -name '*.tmp' -exec rm {} \\;\n",
      container: 'ghcr.io/pterodactyl/installers:alpine',
      entrypoint: 'ash',
    },
  },
  variables: [
    {
      name: 'Server Jar File',
      description: 'The name of the server jar file.',
      env_variable: 'SERVER_JARFILE',
      default_value: 'server.jar',
      user_viewable: true,
      user_editable: true,
      rules: 'required|string|max:255',
      field_type: 'text',
    },
  ],
}, null, 4);

const SAMPLE_PELICAN = `_comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PANEL'
meta:
  version: PLCN_v3
  update_url: null
exported_at: '2026-04-05T20:12:45+02:00'
name: Sample PaperMC (PLCN_v3)
author: admin@pelican.dev
uuid: 12345678-1234-1234-1234-1234567890ab
description: Sample Pelican PLCN_v3 egg for testing conversion to Pterodactyl PTDL_v2.
icon: null
tags:
  - minecraft
  - java
features:
  - eula
docker_images:
  Java 21: ghcr.io/pelican-dev/yolks:java_21
file_denylist: []
startup_commands:
  Default: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}'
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
      echo 'Installing PaperMC...'
      find /mnt/server -name '*.tmp' -exec rm {} \\;
    container: ghcr.io/pelican-dev/installers:alpine
    entrypoint: ash
variables:
  - name: Server Jar File
    description: The name of the server jar file.
    env_variable: SERVER_JARFILE
    default_value: server.jar
    user_viewable: true
    user_editable: true
    rules:
      - required
      - string
      - 'max:255'
    sort: 1
`;

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Request body exceeds 10 MiB limit.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function looksLikeJson(text: string): boolean {
  return text.trimStart().startsWith('{');
}

const server = http.createServer(async (req, res) => {
  const url = req.url ?? '/';

  if (req.method === 'GET' && url === '/') {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML_PAGE);
    return;
  }

  if (req.method === 'GET' && url === '/health') {
    sendJson(res, 200, { status: 'ok', app: 'scramble-egg-converter', version: '0.1.0' });
    return;
  }

  if (req.method === 'GET' && url === '/api/sample/ptero') {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(SAMPLE_PTERO);
    return;
  }

  if (req.method === 'GET' && url === '/api/sample/pelican') {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/yaml; charset=utf-8' });
    res.end(SAMPLE_PELICAN);
    return;
  }

  if (req.method === 'POST' && url === '/api/convert') {
    try {
      const raw = await readBody(req);
      const parsed = JSON.parse(raw) as { content?: unknown; target?: unknown };
      if (typeof parsed.content !== 'string' || typeof parsed.target !== 'string') {
        sendJson(res, 400, { error: 'Missing "content" or "target" field.' });
        return;
      }

      const isJson = looksLikeJson(parsed.content);
      let result: string;
      let format: string;

      if (parsed.target === 'pelican') {
        result = isJson ? convertJsonToV3(parsed.content) : upgradeYamlToV3(parsed.content);
        format = 'Pelican PLCN_v3 YAML';
      } else if (parsed.target === 'pterodactyl') {
        result = isJson
          ? convertJsonToPterodactyl(parsed.content)
          : convertYamlToPterodactyl(parsed.content);
        format = 'Pterodactyl v1/v2 PTDL_v2 JSON';
      } else {
        sendJson(res, 400, { error: 'Invalid target. Expected "pelican" or "pterodactyl".' });
        return;
      }

      sendJson(res, 200, { result, format });
    } catch (err) {
      sendJson(res, 400, { error: (err as Error).message });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`Scramble Egg Converter Web UI running on http://${HOST}:${PORT}`);
});
