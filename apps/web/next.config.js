const path = require('path');

const isStaticExport = process.env.STATIC_EXPORT === '1';
const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const basePath = rawBasePath ? `/${rawBasePath.replace(/^\/+/, '')}` : '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: isStaticExport ? 'export' : 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  ...(isStaticExport
    ? {
        images: { unoptimized: true },
        trailingSlash: true,
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
      }
    : {
        async rewrites() {
          return [
            {
              source: '/api/:path*',
              destination: process.env.INTERNAL_API_URL
                ? `${process.env.INTERNAL_API_URL}/api/:path*`
                : 'http://127.0.0.1:8000/api/:path*',
            },
          ];
        },
        async headers() {
          return [
            {
              source: '/sw.js',
              headers: [
                { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                { key: 'Service-Worker-Allowed', value: '/' },
              ],
            },
            {
              source: '/manifest.json',
              headers: [
                { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
                { key: 'Cache-Control', value: 'public, max-age=3600' },
              ],
            },
            {
              source: '/.well-known/assetlinks.json',
              headers: [
                { key: 'Content-Type', value: 'application/json; charset=utf-8' },
              ],
            },
          ];
        },
      }),
};

module.exports = nextConfig;
