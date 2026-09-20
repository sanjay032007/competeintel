import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CompeteIntel | Competitor Discovery & Analysis Dashboard",
  description: "Search-backed competitor discovery and comparative scraping analysis dashboard.",
};

import { AuthProvider } from "@/lib/authContext";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
