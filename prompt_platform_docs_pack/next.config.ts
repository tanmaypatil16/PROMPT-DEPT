import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "plus.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
      ...[process.env.R2_PUBLIC_BASE_URL].flatMap((base) => {
        if (!base) return [];
        try { const url = new URL(base); return url.protocol === "https:" ? [{ protocol: "https" as const, hostname: url.hostname, pathname: `${url.pathname.replace(/\/$/, "")}/**` }] : []; }
        catch { return []; }
      }),
    ],
  },
};

export default function nextConfigForPhase(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...nextConfig,
      distDir: process.env.NEXT_DEV_DIST_DIR || ".next-dev",
    };
  }
  return nextConfig;
}
