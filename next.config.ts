import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentUpgrade: "security",
  },
  reactCompiler: true,
  allowedDevOrigins: ['192.168.1.104'],
};

export default nextConfig;
