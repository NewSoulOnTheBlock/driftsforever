import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  // pin tracing to THIS project (a package-lock.json also exists in the home dir)
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
