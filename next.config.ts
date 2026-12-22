import type { NextConfig } from "next";
export default {
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: { "/api/**": ["./assets/*.ttf"] }, // read at runtime by the card and certificate images
  headers: async () => [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
  ] }],
} satisfies NextConfig;
