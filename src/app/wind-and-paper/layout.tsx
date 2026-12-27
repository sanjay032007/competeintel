import type { Metadata } from "next";
import "./wind-and-paper.css";

export const metadata: Metadata = {
  title: "WIND & PAPER — An Open-Air Craft Gathering · Hangzhou",
  description:
    "Two days of handmade kites, natural mulberry paper, split bamboo joinery, and shared skies at West Lake Meadow, Hangzhou.",
};

export default function WindAndPaperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      style={
        {
          "--font-wp-display": '"Cormorant Garamond", Georgia, serif',
        } as React.CSSProperties
      }
    >
      <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
      {children}
    </div>
  );
}
