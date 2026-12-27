import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { prepareStaticExport } from './prepare-static-export.mjs';

const webRoot = path.resolve(import.meta.dirname, '..');
const nextDir = path.join(webRoot, '.next');
const nextTypesDir = path.join(nextDir, 'types');

// Remove stale standalone server traces cleanly before building static export
if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
}
fs.mkdirSync(nextTypesDir, { recursive: true });

const nextBin = path.join(webRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
const env = {
  ...process.env,
  STATIC_EXPORT: '1',
  NEXT_PUBLIC_STATIC_ONLY: process.env.NEXT_PUBLIC_STATIC_ONLY ?? '1',
  UV_THREADPOOL_SIZE: process.env.UV_THREADPOOL_SIZE ?? '1',
};

const result = spawnSync(process.execPath, [nextBin, 'build'], {
  cwd: webRoot,
  env,
  stdio: 'inherit',
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

prepareStaticExport(path.join(webRoot, 'out'), env.NEXT_PUBLIC_BASE_PATH || '');
