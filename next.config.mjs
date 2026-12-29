import { withSentryConfig } from "@sentry/nextjs";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(self), geolocation=(), browsing-topics=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

function supabaseHostname() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).hostname;
  } catch {
    return null;
  }
}

const supabaseHost = supabaseHostname();

const nextConfig = {
  // No X-Powered-By: Next.js banner (K-096).
  poweredByHeader: false,
  env: {
    // Vercel Web Analytics / Speed Insights only exist on Vercel's edge
    // (/_vercel/*). On any other host (Railway, Docker) skip loading them.
    NEXT_PUBLIC_VERCEL_ANALYTICS: process.env.VERCEL ? "1" : "",
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // K-119: optimized images were cached for 60 s; public/ images are not
    // content-hashed, so a week (not a year) keeps updates reachable.
    minimumCacheTTL: 604800,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "flagcdn.com",
        pathname: "/**",
      },
      ...(supabaseHost
        ? [
            {
              protocol: "https",
              hostname: supabaseHost,
              pathname: "/storage/v1/object/**",
            },
          ]
        : [
            {
              protocol: "https",
              hostname: "*.supabase.co",
              pathname: "/storage/v1/object/**",
            },
          ]),
    ],
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  async headers() {
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [
          { key: "Content-Type", value: "application/json" },
          ...securityHeaders,
        ],
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          { key: "Content-Type", value: "application/json" },
          ...securityHeaders,
        ],
      },
      {
        // K-119: public/ images and video were served with max-age=0.
        source: "/:all*(png|jpg|jpeg|webp|avif|svg|gif|ico|mp4|webm)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
      {
        // The folder name carries the version; the models never change in place.
        source: "/mediapipe/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      { source: "/(.*)", headers: securityHeaders },
    ];
  },
  async redirects() {
    return [
      { source: "/terms&conditions", destination: "/terms", permanent: true },
      { source: "/index.html", destination: "/", permanent: true },
      // Pages that were live for a few hours on 2026-12-29. A buyer may still be on the way back from Creem.
      { source: "/checkout/done", destination: "/pricing?checkout_return=creem", permanent: false },
      // The lifetime plan is no longer sold.
      { source: "/checkout/one-time", destination: "/pricing", permanent: false },
      { source: "/:page(help|trust|about)", destination: "/", permanent: false },
    ];
  },
  // K-134: browsers ask for /favicon.ico on their own; it was a 404.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/favicon-32.png" }];
  },
  serverExternalPackages: ["@upstash/redis", "firebase-admin"],
};

const sentryConfig = withSentryConfig(nextConfig, {
  org: "kaify-mm",
  project: "javascript-nextjs",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  // Session Replay is disabled (replaysSessionSampleRate: 0), so drop its code
  // and the SDK debug logging from client/edge bundles. Tracing stays on.
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true,
  },
  webpack: {
    automaticVercelMonitors: true,
    // Middleware errors still reach Sentry through instrumentation.ts
    // onRequestError (routeType "middleware"); wrapping the middleware itself
    // pushed the edge bundle over its 125 KB budget.
    autoInstrumentMiddleware: false,
  },
});

export default sentryConfig;
