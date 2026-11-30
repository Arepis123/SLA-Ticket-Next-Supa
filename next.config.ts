import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components (on in new Next.js 16 apps) is off for now: almost every
  // page here depends on who is logged in, so there is little to cache, and it
  // would require a <Suspense> boundary around every read of the login cookie.
  // Worth revisiting once the app works, as a performance step.

  // Loaded by Node as is instead of being bundled: @react-pdf/renderer
  // (the report PDF) relies on files and native modules a bundle would break.
  serverExternalPackages: ["@react-pdf/renderer"],

  experimental: {
    serverActions: {
      // Forms post their files with the Server Action. The default limit is
      // 1 MB; this fits 5 attachments of up to 10 MB each, plus the message.
      bodySizeLimit: "52mb",
    },
    // proxy.ts reads every request first and keeps up to this much of its
    // body (10 MB by default). Anything bigger arrives cut off, so it must be
    // at least the Server Action limit above.
    proxyClientMaxBodySize: "52mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
