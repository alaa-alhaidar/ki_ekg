import type { NextConfig } from "next";

const inferenceApi = process.env.INFERENCE_API_URL?.trim()
  || (process.env.VERCEL ? undefined : "http://127.0.0.1:8000");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_EKG_UPLOAD_ENABLED: inferenceApi || process.env.EKG_RELAY_URL ? "true" : "false",
    NEXT_PUBLIC_EKG_REMOTE: process.env.VERCEL && process.env.EKG_RELAY_URL ? "true" : "false",
  },
  experimental: { proxyTimeout: 600_000 },
  async rewrites() {
    if (!inferenceApi) return [];
    const base = inferenceApi.replace(/\/+$/, "");
    return [
      { source: "/api/digitize", destination: `${base}/api/v1/digitize` },
      { source: "/api/chat", destination: `${base}/api/v1/chat` },
    ];
  },
};

export default nextConfig;
