import type { SystemStatus } from "@/types/api";

const inferenceApiUrl =
  process.env.INFERENCE_API_URL ?? "http://127.0.0.1:8000";

export async function getSystemStatus(): Promise<SystemStatus> {
  const response = await fetch(`${inferenceApiUrl}/api/v1/status`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Inference API returned ${response.status}`);
  }

  return response.json() as Promise<SystemStatus>;
}
