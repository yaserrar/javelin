import type { NextConfig } from 'next';

// Static export (spec §7): every lesson is prerendered into `out/`, code highlighted at build time.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // The workspace has other apps (and lockfiles) above this folder: watch this project only.
  turbopack: { root: process.cwd() },
  experimental: { optimizePackageImports: ['iconsax-react'] },
};

export default nextConfig;
