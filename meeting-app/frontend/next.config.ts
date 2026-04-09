import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Absolute path to this app directory (where `node_modules` with Tailwind lives). */
const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // When the repo layout nests the app under `meeting-app/frontend`, Turbopack can
  // infer a root above `frontend`, so `@import "tailwindcss"` resolves from the
  // wrong directory. Pin the project root to this package.
  turbopack: {
    root: appDir,
  },
};

export default nextConfig;
