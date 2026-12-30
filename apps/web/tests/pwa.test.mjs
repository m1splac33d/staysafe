import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

const WEB_ROOT = path.resolve(import.meta.dirname, '..');

test('PWA manifest meets standalone installability and separate maskable icon rules', () => {
  const manifestPath = path.join(WEB_ROOT, 'public/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  assert.equal(manifest.name, 'Bengal Safety Map');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.type === 'image/png' && i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.type === 'image/png' && i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.type === 'image/png' && i.sizes === '192x192' && i.purpose === 'maskable'));
  assert.ok(manifest.icons.some((i) => i.type === 'image/png' && i.sizes === '512x512' && i.purpose === 'maskable'));

  for (const icon of manifest.icons) {
    const filePath = path.join(WEB_ROOT, 'public', icon.src);
    assert.ok(fs.existsSync(filePath), `Missing manifest icon file: ${icon.src}`);
  }
});

test('Next.js config enables standalone output and proper PWA headers', async () => {
  const mod = await import(pathToFileURL(path.join(WEB_ROOT, 'next.config.js')).href);
  const nextConfig = mod.default || mod;
  assert.equal(nextConfig.output, 'standalone');
  const hdrs = await nextConfig.headers();
  const swHdr = hdrs.find((h) => h.source === '/sw.js');
  assert.ok(swHdr, 'Missing /sw.js headers');
  assert.ok(swHdr.headers.some((x) => x.key === 'Service-Worker-Allowed' && x.value === '/'));
});

test('Service Worker separates shell vs data caches and returns HTTP 503 when API is offline', async () => {
  const swCode = fs.readFileSync(path.join(WEB_ROOT, 'public/sw.js'), 'utf-8');
  const listeners = {};
  const cacheStores = new Map();

  function getCache(name) {
    if (!cacheStores.has(name)) cacheStores.set(name, new Map());
    const store = cacheStores.get(name);
    return {
      add: async (req) => store.set(typeof req === 'string' ? req : req.url, new Response('cached')),
      put: async (req, res) => store.set(typeof req === 'string' ? req : req.url, res),
      match: async (req) => store.get(typeof req === 'string' ? req : req.url) || undefined,
    };
  }

  const context = {
    URL,
    Response,
    Request,
    Promise,
    self: {
      location: { origin: 'https://staysafe-bengal.org' },
      addEventListener: (name, fn) => { listeners[name] = fn; },
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
    caches: {
      open: async (name) => getCache(name),
      keys: async () => Array.from(cacheStores.keys()),
      delete: async (name) => cacheStores.delete(name),
      match: async (req) => {
        for (const name of cacheStores.keys()) {
          const hit = await getCache(name).match(req);
          if (hit) return hit;
        }
        return undefined;
      },
    },
    fetch: async () => { throw new Error('offline'); },
  };
  vm.runInNewContext(swCode, context);

  let respondedPromise = null;
  listeners.fetch({
    request: new Request('https://staysafe-bengal.org/api/v1/incidents', { method: 'GET' }),
    respondWith: (p) => { respondedPromise = p; },
  });
  const offlineRes = await respondedPromise;
  assert.equal(offlineRes.status, 503);
  assert.equal(offlineRes.headers.get('X-BSM-Offline'), '1');
  const offlineBody = await offlineRes.json();
  assert.equal(offlineBody.is_offline, true);

  // Verify POST /api/v1/feedback is NOT intercepted/faked
  let postIntercepted = false;
  listeners.fetch({
    request: new Request('https://staysafe-bengal.org/api/v1/feedback', { method: 'POST' }),
    respondWith: () => { postIntercepted = true; },
  });
  assert.equal(postIntercepted, false);
});

test('Bundled Web offline demo dataset enforces privacy & k-anonymity guarantees', () => {
  const demoPath = path.join(WEB_ROOT, 'public/data/kolkata_metro_demo.json');
  const demo = JSON.parse(fs.readFileSync(demoPath, 'utf-8'));

  assert.equal(demo.package_meta.release_version, 'synthetic_demo_v1');
  assert.equal(demo.bundle.is_synthetic, true);

  // Ensure critical incidents have null coordinates
  const incidents = demo.bundle.incidents.features.map((f) => f.properties);
  const critical = incidents.filter((i) => i.sensitivity_tier === 'critical');
  assert.ok(critical.length >= 3);
  for (const inc of critical) {
    assert.equal(inc.latitude, null);
    assert.equal(inc.longitude, null);
    assert.equal(inc.spatial_precision, 'exact_suppressed');
  }

  // Ensure sub-threshold ward summary is masked (<5) while Kolkata district is unmasked
  assert.equal(demo.bundle.area_summaries.ward_kmc_central.is_suppressed, true);
  assert.equal(demo.bundle.area_summaries.ward_kmc_central.total_records, '<5');
  assert.equal(demo.bundle.area_summaries.dist_kolkata.is_suppressed, false);
  assert.ok(demo.bundle.area_summaries.dist_kolkata.total_records >= 5);
});

test('Next.js config switches cleanly to static export + subpath for $0 hosting', () => {
  const prevExport = process.env.STATIC_EXPORT;
  const prevBase = process.env.NEXT_PUBLIC_BASE_PATH;
  const configPath = path.join(WEB_ROOT, 'next.config.js');
  const resolved = require.resolve(configPath);
  try {
    process.env.STATIC_EXPORT = '1';
    process.env.NEXT_PUBLIC_BASE_PATH = '/bengal-map';
    delete require.cache[resolved];
    const nextConfig = require(configPath);
    assert.equal(nextConfig.output, 'export');
    assert.equal(nextConfig.images.unoptimized, true);
    assert.equal(nextConfig.trailingSlash, true);
    assert.equal(nextConfig.basePath, '/bengal-map');
    assert.equal(nextConfig.assetPrefix, '/bengal-map');
    assert.equal(nextConfig.headers, undefined);
    assert.equal(nextConfig.rewrites, undefined);
  } finally {
    delete require.cache[resolved];
    if (prevExport === undefined) delete process.env.STATIC_EXPORT;
    else process.env.STATIC_EXPORT = prevExport;
    if (prevBase === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
    else process.env.NEXT_PUBLIC_BASE_PATH = prevBase;
  }
});

test('Service Worker honors subpath scope (GitHub Pages) and handles offline requests cleanly', async () => {
  const swCode = fs.readFileSync(path.join(WEB_ROOT, 'public/sw.js'), 'utf-8');
  const listeners = {};
  const cacheStores = new Map();

  function getCache(name) {
    if (!cacheStores.has(name)) cacheStores.set(name, new Map());
    const store = cacheStores.get(name);
    return {
      add: async (req) => store.set(typeof req === 'string' ? req : req.url, new Response('cached')),
      put: async (req, res) => store.set(typeof req === 'string' ? req : req.url, res),
      match: async (req) => store.get(typeof req === 'string' ? req : req.url) || undefined,
    };
  }

  const context = {
    URL,
    Response,
    Request,
    Promise,
    self: {
      location: { origin: 'https://civic.github.io' },
      registration: { scope: 'https://civic.github.io/bengal-map/' },
      addEventListener: (name, fn) => { listeners[name] = fn; },
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
    caches: {
      open: async (name) => getCache(name),
      keys: async () => Array.from(cacheStores.keys()),
      delete: async (name) => cacheStores.delete(name),
      match: async () => undefined,
    },
    fetch: async () => { throw new Error('offline'); },
  };
  vm.runInNewContext(swCode, context);

  let apiPromise = null;
  listeners.fetch({
    request: new Request('https://civic.github.io/bengal-map/api/v1/metadata', { method: 'GET' }),
    respondWith: (p) => { apiPromise = p; },
  });
  const apiRes = await apiPromise;
  assert.equal(apiRes.status, 503);
  assert.equal(apiRes.headers.get('X-BSM-Offline'), '1');
});

test('prepareStaticExport creates .nojekyll and rewrites manifest/headers for subpaths', async () => {
  const os = await import('node:os');
  const { prepareStaticExport } = await import(
    pathToFileURL(path.join(WEB_ROOT, 'scripts/prepare-static-export.mjs')).href
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsm-static-'));
  try {
    fs.copyFileSync(path.join(WEB_ROOT, 'public/manifest.json'), path.join(tmpDir, 'manifest.json'));
    fs.copyFileSync(path.join(WEB_ROOT, 'public/_headers'), path.join(tmpDir, '_headers'));
    prepareStaticExport(tmpDir, '/bengal-map');

    assert.ok(fs.existsSync(path.join(tmpDir, '.nojekyll')));
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'manifest.json'), 'utf-8'));
    assert.equal(manifest.start_url, '/bengal-map/');
    assert.equal(manifest.scope, '/bengal-map/');
    assert.equal(manifest.icons[0].src, '/bengal-map/icons/icon-192.png');

    const headersText = fs.readFileSync(path.join(tmpDir, '_headers'), 'utf-8');
    assert.ok(headersText.includes('/bengal-map/sw.js'));
    assert.ok(headersText.includes('Service-Worker-Allowed: /bengal-map/'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Public governance docs, robots.txt, and web legal routes exist without emojis', () => {
  const repoRoot = path.resolve(WEB_ROOT, '../..');
  for (const rel of ['LICENSE', 'SECURITY.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'README.md']) {
    const abs = path.join(repoRoot, rel);
    assert.ok(fs.existsSync(abs), `Missing root governance file: ${rel}`);
    const content = fs.readFileSync(abs, 'utf-8');
    assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(content), false, `Found emoji in ${rel}`);
  }

  for (const routeFile of [
    'src/app/privacy/page.tsx',
    'src/app/terms/page.tsx',
    'src/app/license/page.tsx',
    'public/robots.txt',
  ]) {
    assert.ok(fs.existsSync(path.join(WEB_ROOT, routeFile)), `Missing web public route/asset: ${routeFile}`);
  }

  const swCode = fs.readFileSync(path.join(WEB_ROOT, 'public/sw.js'), 'utf-8');
  assert.ok(swCode.includes("withScope('/privacy/')"));
  assert.ok(swCode.includes("withScope('/terms/')"));
  assert.ok(swCode.includes("withScope('/license/')"));
  assert.ok(swCode.includes('tiles.openfreemap.org'));
});

test('Genuine Kolkata geographic boundaries, KMC wards, PMTiles extract, and map assets exist', () => {
  const wardsPath = path.join(WEB_ROOT, 'public/data/kmc_wards.geojson');
  const wards = JSON.parse(fs.readFileSync(wardsPath, 'utf-8'));
  assert.equal(wards.features.length, 141);

  const boundariesSrc = fs.readFileSync(path.join(WEB_ROOT, 'src/data/kolkataBoundaries.ts'), 'utf-8');
  assert.ok(boundariesSrc.includes('Kolkata Municipal Corporation'));
  assert.ok(boundariesSrc.includes('Bidhannagar (Salt Lake)'));
  assert.ok(boundariesSrc.includes('Howrah Municipal Area'));
  assert.ok(boundariesSrc.includes('Rajarhat / New Town Corridor'));
  assert.ok(boundariesSrc.includes('Hooghly River (Ganga)'));

  const pmtilesPath = path.join(WEB_ROOT, 'public/data/kolkata_metro_basemap.pmtiles');
  assert.ok(fs.existsSync(pmtilesPath), 'Missing offline Greater Kolkata PMTiles basemap');
  assert.ok(fs.statSync(pmtilesPath).size > 5_000_000, 'PMTiles archive unexpectedly small');

  for (const rel of [
    'public/map-assets/sprites/v4/light.json',
    'public/map-assets/sprites/v4/dark.json',
    'public/map-assets/fonts/Noto Sans Regular/0-255.pbf',
  ]) {
    assert.ok(fs.existsSync(path.join(WEB_ROOT, rel)), `Missing offline map asset: ${rel}`);
  }
});

test('Map data builder strips critical coordinates and snaps <5 ward points to centroids', async () => {
  const { buildPrivacySafeMapData } = await import(
    pathToFileURL(path.join(WEB_ROOT, 'src/lib/mapData.ts')).href
  );
  const demo = JSON.parse(
    fs.readFileSync(path.join(WEB_ROOT, 'public/data/kolkata_metro_demo.json'), 'utf-8')
  ).bundle;
  const incidents = demo.incidents.features.map((f) => f.properties);
  const aggregates = demo.aggregates.features;

  const result = buildPrivacySafeMapData(incidents, aggregates);
  assert.equal(result.suppressedCount, 3);
  assert.equal(result.plottableCount, 15);

  const plottedIds = new Set(result.incidentsGeoJson.features.map((f) => f.properties.public_id));
  assert.equal(plottedIds.has('INC-2026-104'), false);
  assert.equal(plottedIds.has('INC-2026-117'), false);
  assert.equal(plottedIds.has('INC-2026-118'), false);

  for (const feat of result.incidentsGeoJson.features) {
    assert.equal(feat.properties.is_zone_suppressed, true);
    assert.equal(feat.properties.spatial_precision, 'ward_centroid (<5 cell)');
    const [lon, lat] = feat.geometry.coordinates;
    assert.ok(lon >= 88.2 && lon <= 88.55, `Longitude out of Kolkata bounds: ${lon}`);
    assert.ok(lat >= 22.4 && lat <= 22.75, `Latitude out of Kolkata bounds: ${lat}`);
  }
});
