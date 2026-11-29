export type SystemStatus = {
  status: "ready" | "degraded";
  device: string;
  model_id: string;
  model_loaded: boolean;
};
