import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { InteractUpExperience } from "@/components/interactup/interactup-experience";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-iu-serif",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-iu-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "InteractUp | Where Students Connect, Create & Lead",
  description:
    "InteractUp is a free global public speaking, debate, leadership and youth development community connecting students, campus chapters and opportunities.",
};

export default function InteractUpPage() {
  return (
    <div className={`${cormorant.variable} ${jakarta.variable}`}>
      <InteractUpExperience />
    </div>
  );
}
