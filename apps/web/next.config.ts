import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { proxyTimeout: 550_000 },
  async rewrites() {
    const api = process.env.INFERENCE_API_URL ?? "http://127.0.0.1:8000";
    return [{ source: "/api/digitize", destination: `${api}/api/v1/digitize` }];
  },
};

export default nextConfig;
