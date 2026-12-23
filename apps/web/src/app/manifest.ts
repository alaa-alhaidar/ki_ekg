import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ECG Analyser",
    short_name: "ECG Analyser",
    description: "EKG-Daten darstellen und analysieren.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f7f6",
    theme_color: "#102b28",
    icons: [
      { src: "/ecg-analyser-192.png", sizes: "192x192", type: "image/png" },
      { src: "/ecg-analyser-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
