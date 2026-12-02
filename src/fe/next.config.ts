import type { NextConfig } from 'next';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

const nextConfig: NextConfig = {
  // Self-contained server bundle, enabled only inside the Docker build (REQ-NFR-38).
  // Windows dev machines cannot create the pnpm symlinks it needs without Developer Mode.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: repoRoot,
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@tcoffee/be', '@tcoffee/db'],
  serverExternalPackages: ['pino'],
  poweredByHeader: false,
  // Lint runs once at the repo root (`pnpm lint`) and in CI.
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    // REQ-NFR-39: never cache API responses (incl. SSE) at Cloudflare.
    return [{ source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] }];
  },
};

export default nextConfig;
