import * as esbuild from 'esbuild';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const root = process.cwd();
const outDir = path.join(root, 'web', 'dist');
const publicDir = path.join(root, 'web', 'public');

fs.mkdirSync(outDir, { recursive: true });

// Copy static assets (index.html, styles.css, logo.png, favicon.svg, social-banner.png, _headers)
for (const entry of fs.readdirSync(publicDir)) {
  fs.copyFileSync(path.join(publicDir, entry), path.join(outDir, entry));
}

// Bundle browser app + converter.ts + js-yaml into a single minified JS file
await esbuild.build({
  entryPoints: [path.join(root, 'web', 'src', 'app.ts')],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['es2022'],
  outfile: path.join(outDir, 'app.js'),
});

// Compute content hashes for automatic cache-busting on Cloudflare Pages & browsers
function shortHash(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
}

const cssHash = shortHash(path.join(outDir, 'styles.css'));
const jsHash = shortHash(path.join(outDir, 'app.js'));
const htmlPath = path.join(outDir, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf-8')
  .replace('/styles.css', `/styles.css?v=${cssHash}`)
  .replace('/app.js', `/app.js?v=${jsHash}`);
fs.writeFileSync(htmlPath, html, 'utf-8');

console.log(`Built Cloudflare Pages static site -> web/dist/ (css=${cssHash}, js=${jsHash})`);
