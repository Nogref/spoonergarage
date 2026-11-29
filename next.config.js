// Inside Home Assistant the app is served from the ingress path
// (/api/hassio_ingress/<token>/...). The Docker image is built with
// SG_BASE_PATH set to a placeholder, and server.js rewrites it to the real ingress
// path on start-up. Local development leaves SG_BASE_PATH unset (served from /).
const basePath = process.env.SG_BASE_PATH || '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  // HA's ingress route is /api/hassio_ingress/<token>/{path}, so the bare ingress path
  // (no trailing slash) is not routable. Canonical URLs with a trailing slash avoid that.
  trailingSlash: true,
  env: {
    SG_PUBLIC_BASE: basePath,
  },
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'prisma'],
    instrumentationHook: true,
  },
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
};
module.exports = nextConfig;
