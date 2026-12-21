import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone output so Next.js traces a minimal self-contained
  // server.js + static assets bundle. This is a Phase 1 requirement that
  // Phase 3 (packaging) depends on.
  output: "standalone",
  // sharp is a native binary dependency used in media-hygiene; externalize
  // it so the standalone bundle doesn't re-bundle it.
  serverExternalPackages: ["sharp"]
};

export default nextConfig;
