import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ECG Analyser",
  description: "EKG-Kurven aus Scans und Fotos auf dem Raspberry Pi rekonstruieren.",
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
