import { convertEgg, detectEggFormat, type EggTarget } from '../../src/converter';

interface LoadedFile {
  name: string;
  content: string;
  target?: EggTarget;
}

const heroView = document.getElementById('heroView') as HTMLElement;
const studioView = document.getElementById('studioView') as HTMLElement;
const heroDropzone = document.getElementById('heroDropzone') as HTMLDivElement;
const dropOverlay = document.getElementById('dropOverlay') as HTMLDivElement;
const fileInput = document.getElementById('fileInput') as HTMLInputElement;

const inputPane = document.getElementById('inputPane') as HTMLDivElement;
const outputPane = document.getElementById('outputPane') as HTMLDivElement;
const workspace = document.getElementById('workspace') as HTMLElement;

const inputText = document.getElementById('inputText') as HTMLTextAreaElement;
const outputCode = document.getElementById('outputCode') as HTMLPreElement;
const inputGutter = document.getElementById('inputGutter') as HTMLDivElement;
const outputGutter = document.getElementById('outputGutter') as HTMLDivElement;
const inputFileName = document.getElementById('inputFileName') as HTMLSpanElement;
const outputFileName = document.getElementById('outputFileName') as HTMLSpanElement;

const inspector = document.getElementById('inspector') as HTMLElement;
const badgeSource = document.getElementById('badgeSource') as HTMLSpanElement;
const badgeTarget = document.getElementById('badgeTarget') as HTMLSpanElement;
const metaStats = document.getElementById('metaStats') as HTMLDivElement;
const changesBar = document.getElementById('changesBar') as HTMLDivElement;
const warnBox = document.getElementById('warnBox') as HTMLDivElement;
const errorBox = document.getElementById('errorBox') as HTMLDivElement;
const fileTabs = document.getElementById('fileTabs') as HTMLDivElement;

const btnHeroUpload = document.getElementById('btnHeroUpload') as HTMLButtonElement;
const btnHeroPaste = document.getElementById('btnHeroPaste') as HTMLButtonElement;
const btnStudioUpload = document.getElementById('btnStudioUpload') as HTMLButtonElement;
const btnShare = document.getElementById('btnShare') as HTMLButtonElement;
const btnCopy = document.getElementById('btnCopy') as HTMLButtonElement;
const btnDownload = document.getElementById('btnDownload') as HTMLButtonElement;
const btnDownloadAll = document.getElementById('btnDownloadAll') as HTMLButtonElement;
const btnClear = document.getElementById('btnClear') as HTMLButtonElement;
const btnTheme = document.getElementById('btnTheme') as HTMLButtonElement;
const themeIcon = document.getElementById('themeIcon') as HTMLSpanElement;
const urlImportForm = document.getElementById('urlImportForm') as HTMLFormElement;
const urlImportInput = document.getElementById('urlImportInput') as HTMLInputElement;
const btnUrlImport = document.getElementById('btnUrlImport') as HTMLButtonElement;
const heroError = document.getElementById('heroError') as HTMLDivElement;

const shareModal = document.getElementById('shareModal') as HTMLDivElement;
const btnCloseShare = document.getElementById('btnCloseShare') as HTMLButtonElement;
const shareTtl = document.getElementById('shareTtl') as HTMLSelectElement;
const turnstileContainer = document.getElementById('turnstileContainer') as HTMLDivElement;
const shareError = document.getElementById('shareError') as HTMLDivElement;
const shareResultBox = document.getElementById('shareResultBox') as HTMLDivElement;
const shareResultUrl = document.getElementById('shareResultUrl') as HTMLInputElement;
const btnCopyShareUrl = document.getElementById('btnCopyShareUrl') as HTMLButtonElement;
const btnCreateShare = document.getElementById('btnCreateShare') as HTMLButtonElement;

const apiModal = document.getElementById('apiModal') as HTMLDivElement;
const btnApiDocs = document.getElementById('btnApiDocs') as HTMLButtonElement;
const btnCloseApi = document.getElementById('btnCloseApi') as HTMLButtonElement;

interface TurnstileGlobal {
  render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void; 'expired-callback': () => void }) => string;
  reset: (widgetId?: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileGlobal;
  }
}

let turnstileSiteKey: string | null = null;
let turnstileToken = '';
let turnstileWidgetId: string | undefined;
let shareEnabled = false;
const segButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-target]'));
const viewButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.view-btn'));

let files: LoadedFile[] = [{ name: 'egg.json', content: '' }];
let activeIndex = 0;
let manualTarget: EggTarget | null = null;
let currentOutputText = '';
let currentOutputName = 'converted-egg.yaml';
let viewMode: 'split' | 'output' = 'split';

// ── Theme (Light default, optional Midnight Slate Dark) ─────────────────────
function applyTheme(theme: 'light' | 'dark'): void {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    themeIcon.textContent = '☀️';
  } else {
    document.documentElement.removeAttribute('data-theme');
    themeIcon.textContent = '🌙';
  }
  try {
    localStorage.setItem('eggscramble-theme', theme);
  } catch {
    // ignore storage errors
  }
}

const initialTheme = (() => {
  try {
    return localStorage.getItem('eggscramble-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
})();
applyTheme(initialTheme);

btnTheme.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  applyTheme(isDark ? 'light' : 'dark');
});

// ── View Switching (Hero <-> Studio) ────────────────────────────────────────
function showStudio(): void {
  heroView.classList.add('hidden');
  studioView.classList.remove('hidden');
}

function showHero(): void {
  studioView.classList.add('hidden');
  heroView.classList.remove('hidden');
}

function setViewMode(mode: 'split' | 'output'): void {
  viewMode = mode;
  for (const btn of viewButtons) {
    btn.classList.toggle('active', btn.dataset.view === mode);
  }
  workspace.classList.toggle('output-only', mode === 'output');
  inputPane.classList.toggle('hidden', mode === 'output');
  outputPane.classList.remove('hidden');
}

// ── Line Gutters ────────────────────────────────────────────────────────────
function updateGutter(text: string, gutter: HTMLDivElement): void {
  const count = Math.max(1, text.split('\n').length);
  const nums: string[] = [];
  for (let i = 1; i <= count; i++) {
    nums.push(String(i));
  }
  gutter.textContent = nums.join('\n');
}

inputText.addEventListener('scroll', () => {
  inputGutter.scrollTop = inputText.scrollTop;
});
outputCode.addEventListener('scroll', () => {
  outputGutter.scrollTop = outputCode.scrollTop;
});

// ── Safe DOM-based Syntax Highlighter (JSON & YAML, zero innerHTML XSS) ─────
function appendToken(parent: DocumentFragment, text: string, cls?: string): void {
  if (!cls) {
    parent.appendChild(document.createTextNode(text));
    return;
  }
  const span = document.createElement('span');
  span.className = cls;
  span.textContent = text;
  parent.appendChild(span);
}

function renderHighlightedOutput(text: string, isJson: boolean): void {
  outputCode.innerHTML = '';
  if (!text) { return; }

  const frag = document.createDocumentFragment();
  const lines = text.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isJson) {
      const m = /^(\s*)("[^"]+")(\s*:\s*)(.*)$/.exec(line);
      if (m) {
        appendToken(frag, m[1]);
        appendToken(frag, m[2], 'tok-key');
        appendToken(frag, m[3]);
        const val = m[4];
        if (/^".*"[,]?$/.test(val)) {
          appendToken(frag, val, 'tok-str');
        } else if (/^(true|false|null)[,]?$/.test(val)) {
          appendToken(frag, val, 'tok-bool');
        } else if (/^-?\d+(\.\d+)?[,]?$/.test(val)) {
          appendToken(frag, val, 'tok-num');
        } else {
          appendToken(frag, val);
        }
      } else if (/^\s*".*"[,]?$/.test(line)) {
        appendToken(frag, line, 'tok-str');
      } else {
        appendToken(frag, line);
      }
    } else {
      if (/^\s*#/.test(line)) {
        appendToken(frag, line, 'tok-comment');
      } else {
        const m = /^(\s*(?:-\s+)?)([^:#\n]+)(:)(\s*)(.*)$/.exec(line);
        if (m) {
          appendToken(frag, m[1]);
          appendToken(frag, m[2], 'tok-key');
          appendToken(frag, m[3] + m[4]);
          const val = m[5];
          if (/^(true|false|null|~)$/.test(val)) {
            appendToken(frag, val, 'tok-bool');
          } else if (/^-?\d+(\.\d+)?$/.test(val)) {
            appendToken(frag, val, 'tok-num');
          } else if (val.startsWith("'") || val.startsWith('"')) {
            appendToken(frag, val, 'tok-str');
          } else {
            appendToken(frag, val);
          }
        } else {
          appendToken(frag, line);
        }
      }
    }
    if (i < lines.length - 1) {
      frag.appendChild(document.createTextNode('\n'));
    }
  }

  outputCode.appendChild(frag);
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function describeChanges(sourceVersion: string, target: EggTarget, tagsCount: number): string[] {
  const items: string[] = [];
  if (target === 'pelican-v3') {
    if (sourceVersion !== 'PLCN_v3') {
      items.push(`meta.version: ${sourceVersion} → PLCN_v3`);
      items.push('startup → startup_commands.Default');
    }
    if (sourceVersion === 'Calagopus') {
      items.push('scripts.installation.content → script');
      items.push('config.stop object → string, files.replace → find');
    }
    items.push('config.files: Pterodactyl → Pelican paths');
    items.push('variables: rules[] array, removed field_type');
    items.push('YAML: LF line endings & {  } empty mappings');
  } else if (target === 'calagopus') {
    items.push(`${sourceVersion} → Calagopus ExportedNestEgg JSON`);
    items.push('scripts.installation.script → content');
    items.push('config.stop → { type, value }, startup.done → string[]');
    items.push('config.files.find → create_new + replace[]');
    items.push('variables: sort → order, added secret & translations');
  } else {
    items.push(`meta.version: ${sourceVersion} → PTDL_v2`);
    items.push('startup_commands → startup');
    if (sourceVersion === 'Calagopus') {
      items.push('scripts.installation.content → script, config.stop → string');
    }
    items.push('config.*: JSON-stringified + reverse paths');
    items.push('variables: pipe rules + strict v2 types');
    items.push('removed uuid & icon');
    if (target === 'ptero-v2' && tagsCount > 0) {
      items.push(`preserved ${tagsCount} tag(s) for v2`);
    } else if (target === 'ptero-v1') {
      items.push('omitted tags (v1 mode)');
    }
  }
  return items;
}

function buildOutputFilename(sourceName: string, target: EggTarget): string {
  const base = sourceName.replace(/\.(json|ya?ml)$/i, '');
  if (target === 'pelican-v3') {
    return `${base.replace(/^egg-(ptero|calagopus)-/i, 'egg-pelican-')}.yaml`;
  }
  if (target === 'calagopus') {
    return `${base.replace(/^egg-(pelican|ptero)-/i, 'egg-calagopus-')}.json`;
  }
  return `${base.replace(/^egg-(pelican|calagopus)-/i, 'egg-ptero-')}.json`;
}

function targetLabel(target: EggTarget): string {
  switch (target) {
    case 'pelican-v3':
      return 'Pelican PLCN_v3 (.yaml)';
    case 'ptero-v2':
      return 'Pterodactyl v2 (.json)';
    case 'ptero-v1':
      return 'Pterodactyl v1 (.json)';
    case 'calagopus':
      return 'Calagopus (.json)';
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
    fileTabs.classList.add('hidden');
    btnDownloadAll.classList.add('hidden');
    return;
  }
  fileTabs.classList.remove('hidden');
  btnDownloadAll.classList.remove('hidden');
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

// ── Main Conversion Flow ────────────────────────────────────────────────────
function runConversion(): void {
  const text = inputText.value;
  updateGutter(text, inputGutter);

  if (!text.trim()) {
    currentOutputText = '';
    outputCode.innerHTML = '';
    updateGutter('', outputGutter);
    outputFileName.textContent = '—';
    inspector.classList.add('hidden');
    errorBox.classList.add('hidden');
    warnBox.classList.add('hidden');
    btnShare.disabled = true;
    btnCopy.disabled = true;
    btnDownload.disabled = true;
    return;
  }

  try {
    const detected = detectEggFormat(text);
    const chosenTarget = manualTarget ?? detected.recommendedTarget;
    setActiveSegment(chosenTarget);

    const converted = convertEgg(text, chosenTarget);
    currentOutputText = converted.result;
    currentOutputName = buildOutputFilename(files[activeIndex].name, chosenTarget);

    renderHighlightedOutput(currentOutputText, chosenTarget !== 'pelican-v3');
    updateGutter(currentOutputText, outputGutter);
    outputFileName.textContent = currentOutputName;

    // Inspector
    inspector.classList.remove('hidden');
    errorBox.classList.add('hidden');

    badgeSource.textContent = `${detected.version} (${detected.syntax.toUpperCase()})`;
    badgeTarget.textContent = targetLabel(chosenTarget);
    badgeTarget.className = 'chip ' + (
      chosenTarget === 'pelican-v3'
        ? 'chip-amber'
        : (chosenTarget === 'calagopus' ? 'chip-emerald' : 'chip-cyan')
    );

    metaStats.innerHTML = '';
    const stats: Array<[string, string]> = [
      ['Egg', detected.name],
      ['Author', detected.author],
      ['Images', String(detected.dockerImagesCount)],
      ['Vars', String(detected.variablesCount)],
    ];
    if (detected.tags.length > 0) {
      stats.push(['Tags', detected.tags.join(', ')]);
    }
    for (const [k, v] of stats) {
      const span = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = `${k}: `;
      span.appendChild(strong);
      span.appendChild(document.createTextNode(v));
      metaStats.appendChild(span);
    }

    changesBar.innerHTML = '';
    for (const item of describeChanges(detected.version, chosenTarget, detected.tags.length)) {
      const pill = document.createElement('span');
      pill.className = 'change-pill';
      pill.textContent = `✓ ${item}`;
      changesBar.appendChild(pill);
    }

    if (converted.warnings.length > 0) {
      warnBox.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Compatibility notes:';
      warnBox.appendChild(strong);
      const ul = document.createElement('ul');
      for (const w of converted.warnings) {
        const li = document.createElement('li');
        li.textContent = w;
        ul.appendChild(li);
      }
      warnBox.appendChild(ul);
      warnBox.classList.remove('hidden');
    } else {
      warnBox.classList.add('hidden');
    }

    btnShare.disabled = !shareEnabled;
    btnCopy.disabled = false;
    btnDownload.disabled = false;
  } catch (err) {
    currentOutputText = '';
    outputCode.innerHTML = '';
    updateGutter('', outputGutter);
    outputFileName.textContent = '—';
    inspector.classList.add('hidden');
    warnBox.classList.add('hidden');
    errorBox.textContent = (err as Error).message;
    errorBox.classList.remove('hidden');
    btnShare.disabled = true;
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
  showStudio();
  loadActiveFile();
}

// ── Event Wiring ────────────────────────────────────────────────────────────
btnHeroUpload.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput.click();
});
btnStudioUpload.addEventListener('click', () => fileInput.click());
heroDropzone.addEventListener('click', () => fileInput.click());
heroDropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});
btnHeroPaste.addEventListener('click', (e) => {
  e.stopPropagation();
  showStudio();
  inputText.focus();
});

document.getElementById('brandHome')?.addEventListener('click', (e) => {
  e.preventDefault();
  files = [{ name: 'egg.json', content: '' }];
  activeIndex = 0;
  manualTarget = null;
  setViewMode('split');
  showHero();
});

fileInput.addEventListener('change', () => {
  if (fileInput.files) {
    void handleFileList(fileInput.files);
    fileInput.value = '';
  }
});

// Global paste anywhere on the page (when on Hero screen)
window.addEventListener('paste', (e) => {
  if (document.activeElement === inputText) { return; }
  const pasted = e.clipboardData?.getData('text');
  if (!pasted || !pasted.trim()) { return; }
  e.preventDefault();
  const isJson = pasted.trimStart().startsWith('{');
  files = [{ name: isJson ? 'pasted-egg.json' : 'pasted-egg.yaml', content: pasted }];
  activeIndex = 0;
  manualTarget = null;
  showStudio();
  loadActiveFile();
});

// Global full-window drag & drop
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  dropOverlay.classList.add('visible');
});
window.addEventListener('dragover', (e) => {
  e.preventDefault();
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    dropOverlay.classList.remove('visible');
  }
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.remove('visible');
  if (e.dataTransfer?.files?.length) {
    void handleFileList(e.dataTransfer.files);
  }
});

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
    setViewMode(btn.dataset.view === 'output' ? 'output' : 'split');
  });
});

btnCopy.addEventListener('click', async () => {
  if (!currentOutputText) { return; }
  await navigator.clipboard.writeText(currentOutputText);
  const prev = btnCopy.textContent;
  btnCopy.textContent = 'Copied ✓';
  window.setTimeout(() => {
    btnCopy.textContent = prev;
  }, 1400);
});

btnDownload.addEventListener('click', () => {
  if (!currentOutputText) { return; }
  triggerDownload(currentOutputName, currentOutputText);
});

btnDownloadAll.addEventListener('click', () => {
  for (const f of files) {
    try {
      const conv = convertEgg(f.content, f.target);
      triggerDownload(buildOutputFilename(f.name, conv.target), conv.result);
    } catch {
      // skip invalid files
    }
  }
});

btnClear.addEventListener('click', () => {
  files = [{ name: 'egg.json', content: '' }];
  activeIndex = 0;
  manualTarget = null;
  setViewMode('split');
  heroError.classList.add('hidden');
  showHero();
});

// ── URL Import (/api/fetch-egg) ─────────────────────────────────────────────
async function importFromUrl(rawUrl: string): Promise<void> {
  const trimmed = rawUrl.trim();
  if (!trimmed) { return; }
  heroError.classList.add('hidden');
  const prevLabel = btnUrlImport.textContent;
  btnUrlImport.disabled = true;
  btnUrlImport.textContent = 'Fetching…';
  try {
    const res = await fetch(`/api/fetch-egg?url=${encodeURIComponent(trimmed)}`);
    const data = (await res.json()) as { name?: string; content?: string; error?: string };
    if (!res.ok || !data.content) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    files = [{ name: data.name || 'remote-egg.json', content: data.content }];
    activeIndex = 0;
    manualTarget = null;
    showStudio();
    loadActiveFile();
  } catch (err) {
    heroError.textContent = `URL import failed: ${(err as Error).message}`;
    heroError.classList.remove('hidden');
  } finally {
    btnUrlImport.disabled = false;
    btnUrlImport.textContent = prevLabel;
  }
}

urlImportForm.addEventListener('submit', (e) => {
  e.preventDefault();
  void importFromUrl(urlImportInput.value);
});

// ── Share Modal & Cloudflare Turnstile ──────────────────────────────────────
function loadTurnstileScript(): Promise<void> {
  return new Promise((resolve) => {
    if (window.turnstile) { resolve(); return; }
    const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => resolve();
    document.head.appendChild(script);
  });
}

async function openShareModal(): Promise<void> {
  shareError.classList.add('hidden');
  shareResultBox.classList.add('hidden');
  shareResultUrl.value = '';
  turnstileToken = '';
  shareModal.classList.remove('hidden');

  if (turnstileSiteKey) {
    await loadTurnstileScript();
    turnstileContainer.innerHTML = '';
    if (window.turnstile) {
      turnstileWidgetId = window.turnstile.render(turnstileContainer, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => { turnstileToken = token; },
        'expired-callback': () => { turnstileToken = ''; },
      });
    }
  }
}

btnShare.addEventListener('click', () => { void openShareModal(); });
btnCloseShare.addEventListener('click', () => shareModal.classList.add('hidden'));
shareModal.addEventListener('click', (e) => {
  if (e.target === shareModal) { shareModal.classList.add('hidden'); }
});

btnCreateShare.addEventListener('click', async () => {
  if (!currentOutputText) { return; }
  shareError.classList.add('hidden');
  if (turnstileSiteKey && !turnstileToken) {
    shareError.textContent = 'Please complete the Turnstile verification first.';
    shareError.classList.remove('hidden');
    return;
  }
  btnCreateShare.disabled = true;
  const prev = btnCreateShare.textContent;
  btnCreateShare.textContent = 'Creating…';
  try {
    const res = await fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: currentOutputName,
        content: currentOutputText,
        target: manualTarget ?? undefined,
        ttl: Number(shareTtl.value),
        turnstileToken: turnstileToken || undefined,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Failed to create share link.');
    }
    shareResultUrl.value = data.url;
    shareResultBox.classList.remove('hidden');
    if (window.turnstile && turnstileWidgetId) {
      window.turnstile.reset(turnstileWidgetId);
      turnstileToken = '';
    }
  } catch (err) {
    shareError.textContent = (err as Error).message;
    shareError.classList.remove('hidden');
  } finally {
    btnCreateShare.disabled = false;
    btnCreateShare.textContent = prev;
  }
});

btnCopyShareUrl.addEventListener('click', async () => {
  if (!shareResultUrl.value) { return; }
  await navigator.clipboard.writeText(shareResultUrl.value);
  const prev = btnCopyShareUrl.textContent;
  btnCopyShareUrl.textContent = 'Copied ✓';
  window.setTimeout(() => { btnCopyShareUrl.textContent = prev; }, 1400);
});

// ── API Docs Modal ──────────────────────────────────────────────────────────
btnApiDocs.addEventListener('click', () => apiModal.classList.remove('hidden'));
btnCloseApi.addEventListener('click', () => apiModal.classList.add('hidden'));
apiModal.addEventListener('click', (e) => {
  if (e.target === apiModal) { apiModal.classList.add('hidden'); }
});

// ── Boot: Load Runtime Config, Shared Egg (/s/<id>), or ?url=... ────────────
async function bootstrap(): Promise<void> {
  try {
    const cfgRes = await fetch('/api/config');
    if (cfgRes.ok) {
      const cfg = (await cfgRes.json()) as { turnstileSiteKey?: string | null; shareEnabled?: boolean };
      turnstileSiteKey = cfg.turnstileSiteKey ?? null;
      shareEnabled = Boolean(cfg.shareEnabled);
      if (shareEnabled) {
        btnShare.classList.remove('hidden');
      }
    }
  } catch {
    // Running in static-only mode (e.g. local nginx Docker) — keep Share hidden cleanly
  }

  // Check /s/<id> shared egg link
  const shareMatch = /^\/s\/([a-zA-Z0-9_-]{8,16})$/.exec(window.location.pathname);
  if (shareMatch) {
    try {
      const res = await fetch(`/api/share/${shareMatch[1]}`);
      const data = (await res.json()) as { name?: string; content?: string; error?: string };
      if (!res.ok || !data.content) {
        throw new Error(data.error || 'Shared egg not found or expired.');
      }
      files = [{ name: data.name || 'shared-egg.yaml', content: data.content }];
      activeIndex = 0;
      manualTarget = null;
      showStudio();
      loadActiveFile();
    } catch (err) {
      heroError.textContent = (err as Error).message;
      heroError.classList.remove('hidden');
    }
    return;
  }

  // Check ?url=... deep link
  const urlParam = new URLSearchParams(window.location.search).get('url');
  if (urlParam) {
    urlImportInput.value = urlParam;
    await importFromUrl(urlParam);
  }
}

void bootstrap();
