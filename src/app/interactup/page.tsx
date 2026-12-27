import type { Metadata } from "next";
import { InteractUpExperience } from "@/components/interactup/interactup-experience";

export const metadata: Metadata = {
  title: "InteractUp | Where Students Connect, Create & Lead",
  description:
    "InteractUp is a free global public speaking, debate, leadership and youth development community connecting students, campus chapters and opportunities.",
};

export default function InteractUpPage() {
  return (
    <div
      style={
        {
          "--font-iu-serif": '"Cormorant Garamond", Georgia, serif',
          "--font-iu-sans": '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
        } as React.CSSProperties
      }
    >
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link
        rel="preconnect"
        href="https://fonts.gstatic.com"
        crossOrigin="anonymous"
      />
      <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
      <InteractUpExperience />
    </div>
  );
}
