import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Post-processes Next.js static export (`out/`):
 * 1. Writes `.nojekyll` so GitHub Pages serves `_next/` assets without Jekyll filtering.
 * 2. Prefixes root-relative manifest and header paths when deployed under a subpath (`NEXT_PUBLIC_BASE_PATH`).
 */
export function prepareStaticExport(outDir, rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH || '') {
  if (!fs.existsSync(outDir)) {
    throw new Error(`Static export output directory not found: ${outDir}`);
  }

  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf-8');

  const trimmed = rawBasePath.trim().replace(/\/+$/, '');
  const basePath = trimmed ? `/${trimmed.replace(/^\/+/, '')}` : '';
  if (!basePath) {
    return { basePath: '' };
  }

  const prefixUrl = (val) => {
    if (typeof val !== 'string' || !val.startsWith('/')) return val;
    if (val === `${basePath}` || val.startsWith(`${basePath}/`)) return val;
    return `${basePath}${val}`;
  };

  const manifestPath = path.join(outDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    manifest.id = `${basePath}/`;
    manifest.scope = `${basePath}/`;
    manifest.start_url = `${basePath}/`;
    if (Array.isArray(manifest.icons)) {
      manifest.icons = manifest.icons.map((icon) => ({
        ...icon,
        src: prefixUrl(icon.src),
      }));
    }
    if (Array.isArray(manifest.shortcuts)) {
      manifest.shortcuts = manifest.shortcuts.map((shortcut) => ({
        ...shortcut,
        url: prefixUrl(shortcut.url),
        icons: Array.isArray(shortcut.icons)
          ? shortcut.icons.map((icon) => ({ ...icon, src: prefixUrl(icon.src) }))
          : shortcut.icons,
      }));
    }
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  }

  const headersPath = path.join(outDir, '_headers');
  if (fs.existsSync(headersPath)) {
    const original = fs.readFileSync(headersPath, 'utf-8');
    const updated = original
      .replace(/^\/(?!\s)/gm, `${basePath}/`)
      .replace(/Service-Worker-Allowed:\s*\/$/gm, `Service-Worker-Allowed: ${basePath}/`);
    fs.writeFileSync(headersPath, updated, 'utf-8');
  }

  return { basePath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const webRoot = path.resolve(import.meta.dirname, '..');
  const outDir = path.join(webRoot, 'out');
  const res = prepareStaticExport(outDir);
  console.log(`Prepared static PWA export in ${outDir} (basePath="${res.basePath || '/'}")`);
}
