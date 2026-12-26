import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@mandate/sdk",
    "@mandate/checkout",
    "@mandate/react",
    "@mandate/agent",
  ],
};

export default nextConfig;
