import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Infra Watchdog",
  description: "Internal control plane for Supabase health checks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
