import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const candidates = [
  path.join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs'),
  path.join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.mjs'),
];

const destDir = path.join(root, 'public');
const dest = path.join(destDir, 'pdf.worker.min.mjs');

fs.mkdirSync(destDir, { recursive: true });

for (const src of candidates) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`[copy-pdf-worker] Copied ${src} -> ${dest}`);
    process.exit(0);
  }
}

console.warn('[copy-pdf-worker] pdf.worker not found in node_modules/pdfjs-dist/build');
