import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ECG Analyser",
  description: "EKG-Kurven aus Scans und Fotos auf dem Raspberry Pi rekonstruieren.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/ecg-analyser-icon.svg", type: "image/svg+xml" },
      { url: "/ecg-analyser-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#102b28",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
