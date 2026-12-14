import { convertEgg, detectEggFormat, type EggTarget } from '../../src/converter';

interface LoadedFile {
  name: string;
  content: string;
  target?: EggTarget;
}

const SAMPLE_PTERO = JSON.stringify(
  {
    _comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PTERODACTYL PANEL - PTERODACTYL.IO',
    meta: { version: 'PTDL_v2', update_url: null },
    exported_at: '2026-04-05T20:12:45+02:00',
    name: 'Sample PaperMC (PTDL_v2)',
    author: 'support@pterodactyl.io',
    description: 'High performance Minecraft server egg for Pterodactyl v2.',
    features: ['eula', 'java_version'],
    tags: ['minecraft', 'java'],
    docker_images: { 'Java 21': 'ghcr.io/pterodactyl/yolks:java_21' },
    file_denylist: [],
    startup: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}',
    config: {
      files: JSON.stringify(
        {
          'server.properties': {
            parser: 'properties',
            find: {
              'server-ip': '{{server.build.default.ip}}',
              'server-port': '{{server.build.default.port}}',
              'max-players': '{{server.build.env.MAX_PLAYERS}}',
            },
          },
        },
        null,
        4
      ),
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
      {
        name: 'Max Players',
        description: 'Maximum concurrent players.',
        env_variable: 'MAX_PLAYERS',
        default_value: '20',
        user_viewable: true,
        user_editable: true,
        rules: 'required|integer|between:1,1000',
        field_type: 'text',
      },
    ],
  },
  null,
  4
);

const SAMPLE_PELICAN = `_comment: 'DO NOT EDIT: FILE GENERATED AUTOMATICALLY BY PANEL'
meta:
  version: PLCN_v3
  update_url: null
exported_at: '2026-04-05T20:12:45+02:00'
name: Sample PaperMC (PLCN_v3)
author: admin@pelican.dev
uuid: 12345678-1234-1234-1234-1234567890ab
description: High performance Minecraft server egg for Pelican Panel.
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

const inputText = document.getElementById('inputText') as HTMLTextAreaElement;
const outputText = document.getElementById('outputText') as HTMLTextAreaElement;
const inputGutter = document.getElementById('inputGutter') as HTMLDivElement;
const outputGutter = document.getElementById('outputGutter') as HTMLDivElement;
const inputFileName = document.getElementById('inputFileName') as HTMLSpanElement;
const outputFileName = document.getElementById('outputFileName') as HTMLSpanElement;
const inputPane = document.getElementById('inputPane') as HTMLDivElement;
const inspector = document.getElementById('inspector') as HTMLElement;
const badgeSource = document.getElementById('badgeSource') as HTMLSpanElement;
const badgeTarget = document.getElementById('badgeTarget') as HTMLSpanElement;
const metaStats = document.getElementById('metaStats') as HTMLDivElement;
const warnBox = document.getElementById('warnBox') as HTMLDivElement;
const errorBox = document.getElementById('errorBox') as HTMLDivElement;
const fileTabs = document.getElementById('fileTabs') as HTMLDivElement;
const fileInput = document.getElementById('fileInput') as HTMLInputElement;
const btnCopy = document.getElementById('btnCopy') as HTMLButtonElement;
const btnDownload = document.getElementById('btnDownload') as HTMLButtonElement;
const btnDownloadAll = document.getElementById('btnDownloadAll') as HTMLButtonElement;
const btnClear = document.getElementById('btnClear') as HTMLButtonElement;
const segButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));

let files: LoadedFile[] = [{ name: 'egg.json', content: '' }];
let activeIndex = 0;
let manualTarget: EggTarget | null = null;
let currentOutputName = 'converted-egg.yaml';

function updateGutter(textarea: HTMLTextAreaElement, gutter: HTMLDivElement): void {
  const count = Math.max(1, textarea.value.split('\n').length);
  const lines: string[] = [];
  for (let i = 1; i <= count; i++) {
    lines.push(String(i));
  }
  gutter.textContent = lines.join('\n');
  gutter.scrollTop = textarea.scrollTop;
}

inputText.addEventListener('scroll', () => {
  inputGutter.scrollTop = inputText.scrollTop;
});
outputText.addEventListener('scroll', () => {
  outputGutter.scrollTop = outputText.scrollTop;
});

function buildOutputFilename(sourceName: string, target: EggTarget): string {
  const base = sourceName.replace(/\.(json|ya?ml)$/i, '');
  if (target === 'pelican-v3') {
    const cleaned = base.replace(/^egg-ptero-/i, 'egg-pelican-');
    return `${cleaned}.yaml`;
  }
  const cleaned = base.replace(/^egg-pelican-/i, 'egg-ptero-');
  return `${cleaned}.json`;
}

function targetLabel(target: EggTarget): string {
  switch (target) {
    case 'pelican-v3':
      return 'Pelican PLCN_v3 (.yaml)';
    case 'ptero-v2':
      return 'Pterodactyl v2 (PTDL_v2 .json)';
    case 'ptero-v1':
      return 'Pterodactyl v1 (PTDL_v2 .json)';
  }
}

function setActiveSegment(target: EggTarget): void {
  for (const btn of segButtons) {
    btn.classList.toggle('active', btn.dataset.target === target);
  }
}

function renderFileTabs(): void {
  fileTabs.innerHTML = '';
  if (files.length <= 1) {
    fileTabs.classList.remove('visible');
    btnDownloadAll.style.display = 'none';
    return;
  }
  fileTabs.classList.add('visible');
  btnDownloadAll.style.display = 'inline-flex';
  files.forEach((f, idx) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'file-tab' + (idx === activeIndex ? ' active' : '');
    tab.textContent = f.name;
    tab.addEventListener('click', () => {
      activeIndex = idx;
      manualTarget = f.target ?? null;
      loadActiveFile();
    });
    fileTabs.appendChild(tab);
  });
}

function runConversion(): void {
  const text = inputText.value;
  updateGutter(inputText, inputGutter);

  if (!text.trim()) {
    outputText.value = '';
    updateGutter(outputText, outputGutter);
    outputFileName.textContent = '—';
    inspector.classList.remove('visible');
    errorBox.classList.remove('visible');
    warnBox.classList.remove('visible');
    btnCopy.disabled = true;
    btnDownload.disabled = true;
    return;
  }

  try {
    const detected = detectEggFormat(text);
    const chosenTarget = manualTarget ?? detected.recommendedTarget;
    setActiveSegment(chosenTarget);

    const converted = convertEgg(text, chosenTarget);
    outputText.value = converted.result;
    updateGutter(outputText, outputGutter);

    currentOutputName = buildOutputFilename(files[activeIndex].name, chosenTarget);
    outputFileName.textContent = currentOutputName;

    // Update inspector
    inspector.classList.add('visible');
    errorBox.classList.remove('visible');

    badgeSource.textContent = `Detected: ${detected.version} (${detected.syntax.toUpperCase()})`;
    badgeTarget.textContent = `Output: ${targetLabel(chosenTarget)}`;
    badgeTarget.className = 'pill ' + (chosenTarget === 'pelican-v3' ? 'pill-pelican' : 'pill-ptero');

    metaStats.innerHTML = '';
    const stats: Array<[string, string]> = [
      ['Egg', detected.name],
      ['Author', detected.author],
      ['Images', String(detected.dockerImagesCount)],
      ['Variables', String(detected.variablesCount)],
    ];
    if (detected.tags.length > 0) {
      stats.push(['Tags', detected.tags.join(', ')]);
    }
    for (const [label, val] of stats) {
      const span = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = `${label}: `;
      span.appendChild(strong);
      span.appendChild(document.createTextNode(val));
      metaStats.appendChild(span);
    }

    if (converted.warnings.length > 0) {
      warnBox.innerHTML = '';
      const heading = document.createElement('strong');
      heading.textContent = 'Compatibility notes:';
      warnBox.appendChild(heading);
      const ul = document.createElement('ul');
      for (const w of converted.warnings) {
        const li = document.createElement('li');
        li.textContent = w;
        ul.appendChild(li);
      }
      warnBox.appendChild(ul);
      warnBox.classList.add('visible');
    } else {
      warnBox.classList.remove('visible');
    }

    btnCopy.disabled = false;
    btnDownload.disabled = false;
  } catch (err) {
    outputText.value = '';
    updateGutter(outputText, outputGutter);
    outputFileName.textContent = '—';
    inspector.classList.remove('visible');
    warnBox.classList.remove('visible');
    errorBox.textContent = (err as Error).message;
    errorBox.classList.add('visible');
    btnCopy.disabled = true;
    btnDownload.disabled = true;
  }
}

function loadActiveFile(): void {
  const active = files[activeIndex];
  inputFileName.textContent = active.name;
  inputText.value = active.content;
  renderFileTabs();
  runConversion();
}

function triggerDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function handleFileList(fileList: FileList): Promise<void> {
  const loaded: LoadedFile[] = [];
  for (const file of Array.from(fileList)) {
    const content = await file.text();
    loaded.push({ name: file.name, content });
  }
  if (loaded.length === 0) { return; }
  files = loaded;
  activeIndex = 0;
  manualTarget = null; // Auto-detect on new file load
  loadActiveFile();
}

let debounceTimer: number | undefined;
inputText.addEventListener('input', () => {
  files[activeIndex].content = inputText.value;
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    manualTarget = null; // Re-run auto-detect on new paste/edit
    runConversion();
  }, 120);
});

segButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.target as EggTarget;
    manualTarget = target;
    files[activeIndex].target = target;
    setActiveSegment(target);
    runConversion();
  });
});

fileInput.addEventListener('change', () => {
  if (fileInput.files) {
    void handleFileList(fileInput.files);
    fileInput.value = '';
  }
});

inputPane.addEventListener('dragover', (e) => {
  e.preventDefault();
  inputPane.classList.add('dragover');
});
inputPane.addEventListener('dragleave', () => inputPane.classList.remove('dragover'));
inputPane.addEventListener('drop', (e) => {
  e.preventDefault();
  inputPane.classList.remove('dragover');
  if (e.dataTransfer?.files?.length) {
    void handleFileList(e.dataTransfer.files);
  }
});

btnCopy.addEventListener('click', async () => {
  if (!outputText.value) { return; }
  await navigator.clipboard.writeText(outputText.value);
  const prev = btnCopy.textContent;
  btnCopy.textContent = 'Copied ✓';
  window.setTimeout(() => {
    btnCopy.textContent = prev;
  }, 1400);
});

btnDownload.addEventListener('click', () => {
  if (!outputText.value) { return; }
  triggerDownload(currentOutputName, outputText.value);
});

btnDownloadAll.addEventListener('click', () => {
  for (const f of files) {
    try {
      const conv = convertEgg(f.content, f.target);
      triggerDownload(buildOutputFilename(f.name, conv.target), conv.result);
    } catch {
      // Skip invalid files in batch download
    }
  }
});

btnClear.addEventListener('click', () => {
  files = [{ name: 'egg.json', content: '' }];
  activeIndex = 0;
  manualTarget = null;
  loadActiveFile();
});

document.getElementById('btnSamplePtero')?.addEventListener('click', () => {
  files = [{ name: 'sample-ptero-v2.json', content: SAMPLE_PTERO }];
  activeIndex = 0;
  manualTarget = null;
  loadActiveFile();
});

document.getElementById('btnSamplePelican')?.addEventListener('click', () => {
  files = [{ name: 'sample-pelican-v3.yaml', content: SAMPLE_PELICAN }];
  activeIndex = 0;
  manualTarget = null;
  loadActiveFile();
});

// Initialize empty gutters
updateGutter(inputText, inputGutter);
updateGutter(outputText, outputGutter);
