import { convertEgg, detectEggFormat, type EggTarget } from '../../src/converter';

interface LoadedFile {
  name: string;
  content: string;
  target?: EggTarget;
}

interface DiffLine {
  type: 'add' | 'del' | 'ctx';
  text: string;
}

const inputText = document.getElementById('inputText') as HTMLTextAreaElement;
const outputText = document.getElementById('outputText') as HTMLTextAreaElement;
const inputGutter = document.getElementById('inputGutter') as HTMLDivElement;
const outputGutter = document.getElementById('outputGutter') as HTMLDivElement;
const inputFileName = document.getElementById('inputFileName') as HTMLSpanElement;
const outputFileName = document.getElementById('outputFileName') as HTMLSpanElement;
const inputPane = document.getElementById('inputPane') as HTMLDivElement;
const workspace = document.getElementById('workspace') as HTMLElement;
const diffPane = document.getElementById('diffPane') as HTMLElement;
const diffBody = document.getElementById('diffBody') as HTMLDivElement;
const diffStats = document.getElementById('diffStats') as HTMLSpanElement;
const diffFileName = document.getElementById('diffFileName') as HTMLSpanElement;
const inspector = document.getElementById('inspector') as HTMLElement;
const badgeSource = document.getElementById('badgeSource') as HTMLSpanElement;
const badgeTarget = document.getElementById('badgeTarget') as HTMLSpanElement;
const badgeDiff = document.getElementById('badgeDiff') as HTMLSpanElement;
const metaStats = document.getElementById('metaStats') as HTMLDivElement;
const changesBar = document.getElementById('changesBar') as HTMLDivElement;
const warnBox = document.getElementById('warnBox') as HTMLDivElement;
const errorBox = document.getElementById('errorBox') as HTMLDivElement;
const fileTabs = document.getElementById('fileTabs') as HTMLDivElement;
const fileInput = document.getElementById('fileInput') as HTMLInputElement;
const btnCopy = document.getElementById('btnCopy') as HTMLButtonElement;
const btnDownload = document.getElementById('btnDownload') as HTMLButtonElement;
const btnDownloadAll = document.getElementById('btnDownloadAll') as HTMLButtonElement;
const btnClear = document.getElementById('btnClear') as HTMLButtonElement;
const btnTheme = document.getElementById('btnTheme') as HTMLButtonElement;
const segButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-target]'));
const viewButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.view-btn'));

let files: LoadedFile[] = [{ name: 'egg.json', content: '' }];
let activeIndex = 0;
let manualTarget: EggTarget | null = null;
let currentOutputName = 'converted-egg.yaml';
let viewMode: 'split' | 'diff' = 'split';

// Theme management (Light default, optional Dark Slate)
function applyTheme(theme: 'light' | 'dark'): void {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    btnTheme.textContent = '☀️ Light';
  } else {
    document.documentElement.removeAttribute('data-theme');
    btnTheme.textContent = '🌙 Dark';
  }
  try {
    localStorage.setItem('eggscramble-theme', theme);
  } catch {
    // ignore storage restrictions
  }
}

const savedTheme = (() => {
  try {
    return localStorage.getItem('eggscramble-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
})();
applyTheme(savedTheme);

btnTheme.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  applyTheme(isDark ? 'light' : 'dark');
});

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

/**
 * Simple, fast LCS line diff (falls back cleanly for very large files).
 */
function computeLineDiff(before: string, after: string): { lines: DiffLine[]; added: number; removed: number } {
  const a = before.replace(/\r\n?/g, '\n').split('\n');
  const b = after.replace(/\r\n?/g, '\n').split('\n');

  if (a.length * b.length > 250000) {
    // Fast linear fallback for huge files
    const lines: DiffLine[] = [
      ...a.map((text): DiffLine => ({ type: 'del', text })),
      ...b.map((text): DiffLine => ({ type: 'add', text })),
    ];
    return { lines, added: b.length, removed: a.length };
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'ctx', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'del', text: a[i] });
      removed++;
      i++;
    } else {
      lines.push({ type: 'add', text: b[j] });
      added++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ type: 'del', text: a[i++] });
    removed++;
  }
  while (j < n) {
    lines.push({ type: 'add', text: b[j++] });
    added++;
  }

  return { lines, added, removed };
}

function renderDiff(before: string, after: string): { added: number; removed: number } {
  const { lines, added, removed } = computeLineDiff(before, after);
  diffBody.innerHTML = '';

  const frag = document.createDocumentFragment();
  for (const line of lines) {
    const row = document.createElement('div');
    row.className = `diff-line ${line.type}`;
    const sign = document.createElement('span');
    sign.className = 'diff-sign';
    sign.textContent = line.type === 'add' ? '+' : (line.type === 'del' ? '-' : ' ');
    row.appendChild(sign);
    row.appendChild(document.createTextNode(line.text));
    frag.appendChild(row);
  }
  diffBody.appendChild(frag);
  diffStats.textContent = `+${added} / -${removed} lines`;
  diffFileName.textContent = `${files[activeIndex].name} → ${currentOutputName}`;
  return { added, removed };
}

function describeChanges(sourceVersion: string, target: EggTarget, tagsCount: number): string[] {
  const items: string[] = [];
  if (target === 'pelican-v3') {
    if (sourceVersion !== 'PLCN_v3') {
      items.push(`meta.version: ${sourceVersion} → PLCN_v3`);
      items.push('startup → startup_commands.Default');
    }
    items.push('config.files: Pterodactyl paths → Pelican paths');
    items.push('variables: rules[] array, strip field_type');
    items.push('YAML: LF line endings & {  } empty mappings');
  } else {
    items.push(`meta.version: ${sourceVersion} → PTDL_v2`);
    items.push('startup_commands → startup');
    items.push('config.*: JSON-stringified + reverse path mapping');
    items.push('variables: pipe rules + field_type: "text" + strict v2 types');
    items.push('removed Pelican-only keys (uuid, icon)');
    if (target === 'ptero-v2' && tagsCount > 0) {
      items.push(`preserved ${tagsCount} tag(s) for Pterodactyl v2`);
    } else if (target === 'ptero-v1') {
      items.push('omitted tags (Pterodactyl v1 mode)');
    }
  }
  return items;
}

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

function setViewMode(mode: 'split' | 'diff'): void {
  viewMode = mode;
  for (const btn of viewButtons) {
    btn.classList.toggle('active', btn.dataset.view === mode);
  }
  workspace.classList.toggle('hidden', mode === 'diff');
  diffPane.classList.toggle('visible', mode === 'diff');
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
    diffBody.innerHTML = '';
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

    // Render diff & counts
    const { added, removed } = renderDiff(text, converted.result);

    // Update inspector
    inspector.classList.add('visible');
    errorBox.classList.remove('visible');

    badgeSource.textContent = `Detected: ${detected.version} (${detected.syntax.toUpperCase()})`;
    badgeTarget.textContent = `Output: ${targetLabel(chosenTarget)}`;
    badgeTarget.className = 'pill ' + (chosenTarget === 'pelican-v3' ? 'pill-pelican' : 'pill-ptero');
    badgeDiff.textContent = `+${added} / -${removed} lines`;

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

    // Concrete change pills
    changesBar.innerHTML = '';
    for (const desc of describeChanges(detected.version, chosenTarget, detected.tags.length)) {
      const tag = document.createElement('span');
      tag.className = 'change-tag';
      tag.textContent = `✓ ${desc}`;
      changesBar.appendChild(tag);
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
    diffBody.innerHTML = '';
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
  manualTarget = null;
  loadActiveFile();
}

let debounceTimer: number | undefined;
inputText.addEventListener('input', () => {
  files[activeIndex].content = inputText.value;
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    manualTarget = null;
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

viewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setViewMode(btn.dataset.view === 'diff' ? 'diff' : 'split');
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
  setViewMode('split');
  loadActiveFile();
});

updateGutter(inputText, inputGutter);
updateGutter(outputText, outputGutter);
