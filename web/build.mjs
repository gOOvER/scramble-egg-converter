import * as esbuild from 'esbuild';
import * as fs from 'fs';
import * as path from 'path';

const root = process.cwd();
const outDir = path.join(root, 'web', 'dist');
const publicDir = path.join(root, 'web', 'public');

fs.mkdirSync(outDir, { recursive: true });

// Copy static assets (index.html, styles.css, favicon.svg, _headers)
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

console.log('Built Cloudflare Pages static site -> web/dist/');
