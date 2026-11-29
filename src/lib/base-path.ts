// The URL prefix the app is served under.
//
// Inside Home Assistant the Garage lives behind ingress at
// /api/hassio_ingress/<token>. Next.js bakes its basePath in at build time, so the
// image is built with a placeholder and server.js swaps in the real ingress path
// when the App starts. `process.env.SG_PUBLIC_BASE` is inlined by Next (see
// next.config.js), so the same rewrite reaches both server and browser bundles.
//
// <Link>, redirect() and router calls already include the base path. Use
// withBase() only for raw URLs: fetch(), <a href>, <img src>, and stored upload paths.
export const BASE_PATH: string = process.env.SG_PUBLIC_BASE || '';

export function withBase(path: string | null | undefined): string {
  if (!path) return '';
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  return `${BASE_PATH}${path}`;
}
