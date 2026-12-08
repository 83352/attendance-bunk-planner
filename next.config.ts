import type { NextConfig } from "next";

/** The production address: the one students use. */
const PRODUCTION_HOST = 'dontbunk.vercel.app';

const nextConfig: NextConfig = {
  // Allow opening the dev server from a phone on the same Wi-Fi
  // (http://<LAN-IP>:3000). Production is unaffected.
  allowedDevOrigins: ['192.168.29.143'],
  // Stop advertising the framework in responses.
  poweredByHeader: false,
  // Production builds only: every other address a production deployment answers on (its own URL, the
  // branch and team URLs) sends students to the same path on the production domain, so they only ever
  // use that one. A preview keeps its own address, so a preview link shows the preview. Vercel sets
  // VERCEL_ENV during the build; locally it's unset and nothing redirects.
  async redirects() {
    if (process.env.VERCEL_ENV !== 'production') return [];
    return [
      {
        source: '/:path*',
        missing: [{ type: 'host', value: PRODUCTION_HOST }],
        destination: `https://${PRODUCTION_HOST}/:path*`,
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Blocks this site from being framed by another origin (clickjacking).
          // frame-ancestors is the modern replacement for X-Frame-Options; both
          // are set since older browsers only understand the header form.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
