"use client"

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion"

/**
 * Continuous Full-Page Scrollytelling Signal Thread
 * - Zero React re-renders on scroll
 * - Zero CSS blur() filters (pure smooth radial gradients for 60fps GPU compositing)
 * - Direct scrollYProgress binding (zero sluggish spring delay)
 */
export function FullPageStoryBeam() {
  const prefersReducedMotion = useReducedMotion()
  const { scrollYProgress } = useScroll()

  const glow1X = useTransform(scrollYProgress, [0, 1], ["12vw", "-4vw"])
  const glow1Y = useTransform(scrollYProgress, [0, 1], ["-20vh", "34vh"])
  const glow2X = useTransform(scrollYProgress, [0, 1], ["-18vw", "16vw"])
  const glow2Y = useTransform(scrollYProgress, [0, 1], ["24vh", "-8vh"])

  const p1Y = useTransform(scrollYProgress, [0, 1], [0, -70])
  const p2Y = useTransform(scrollYProgress, [0, 1], [0, -110])
  const p3Y = useTransform(scrollYProgress, [0, 1], [0, -90])
  const p4Y = useTransform(scrollYProgress, [0, 1], [0, -125])

  const drawnLength = prefersReducedMotion ? 1 : scrollYProgress

  const primaryD =
    "M 1020 30 C 1020 180, 780 220, 690 360 C 590 510, 320 470, 460 580 C 600 690, 960 640, 880 760 C 810 865, 720 870, 720 985"
  const secondaryD =
    "M 960 40 C 940 210, 640 240, 720 390 C 800 540, 1080 510, 940 620 C 790 735, 510 690, 610 805 C 680 885, 720 895, 720 985"

  const particles = [
    { x: "18%", y: "22%", r: 4, gold: true, yVal: p1Y },
    { x: "82%", y: "30%", r: 3.5, gold: false, yVal: p2Y },
    { x: "30%", y: "54%", r: 4.5, gold: false, yVal: p3Y },
    { x: "76%", y: "66%", r: 3.8, gold: true, yVal: p4Y },
    { x: "24%", y: "80%", r: 3.2, gold: true, yVal: p1Y },
    { x: "86%", y: "84%", r: 4, gold: false, yVal: p2Y },
  ]

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Pure GPU radial gradients (NO expensive CSS blur filters) */}
      <motion.div
        className="absolute left-1/2 top-1/2 w-[680px] h-[680px] rounded-full opacity-40 dark:opacity-35 will-change-transform"
        style={{
          background:
            "radial-gradient(circle, rgba(217,93,57,0.16) 0%, rgba(200,155,60,0.06) 36%, transparent 68%)",
          x: glow1X,
          y: glow1Y,
          translateX: "-50%",
          translateY: "-50%",
        }}
      />

      <motion.div
        className="absolute left-1/2 top-1/2 w-[520px] h-[520px] rounded-full opacity-35 dark:opacity-28 will-change-transform"
        style={{
          background:
            "radial-gradient(circle, rgba(200,155,60,0.14) 0%, rgba(217,93,57,0.04) 40%, transparent 68%)",
          x: glow2X,
          y: glow2Y,
          translateX: "-50%",
          translateY: "-50%",
        }}
      />

      {/* Continuous Full-Viewport SVG Ribbon (0% Hero -> 100% Footer) */}
      <svg
        viewBox="0 0 1440 1000"
        preserveAspectRatio="none"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="story-beam-primary" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D95D39" stopOpacity="0.92" />
            <stop offset="40%" stopColor="#C89B3C" stopOpacity="0.88" />
            <stop offset="78%" stopColor="#D95D39" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#C89B3C" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id="story-beam-secondary" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#C89B3C" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#D95D39" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#C89B3C" stopOpacity="0.5" />
          </linearGradient>
        </defs>

        {/* Faint Architectural Guide Rails */}
        <path
          d={primaryD}
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          className="text-foreground/[0.05] dark:text-[#FAF6F0]/[0.06]"
          strokeDasharray="4 8"
        />
        <path
          d={secondaryD}
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          className="text-foreground/[0.04] dark:text-[#C89B3C]/[0.06]"
          strokeDasharray="2 10"
        />

        {/* Fast Layered Soft Halo */}
        <motion.path
          d={primaryD}
          fill="none"
          stroke="url(#story-beam-primary)"
          strokeWidth="6"
          strokeLinecap="round"
          style={{ pathLength: drawnLength }}
          className="opacity-10 dark:opacity-16"
        />

        {/* Primary Scroll-Drawn Terracotta → Gold Signal Beam */}
        <motion.path
          d={primaryD}
          fill="none"
          stroke="url(#story-beam-primary)"
          strokeWidth="1.75"
          strokeLinecap="round"
          style={{ pathLength: drawnLength }}
          className="opacity-55 dark:opacity-80"
        />

        {/* Secondary Counter-Weaving Scroll-Drawn Gold Thread */}
        <motion.path
          d={secondaryD}
          fill="none"
          stroke="url(#story-beam-secondary)"
          strokeWidth="1.2"
          strokeLinecap="round"
          style={{ pathLength: drawnLength }}
          className="opacity-35 dark:opacity-55"
        />
      </svg>

      {/* Ambient GPU-composited Parallax Dust Particles */}
      {!prefersReducedMotion &&
        particles.map((p, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full will-change-transform"
            style={{
              left: `${p.x}`,
              top: `${p.y}`,
              width: `${p.r}px`,
              height: `${p.r}px`,
              backgroundColor: p.gold ? "#C89B3C" : "#D95D39",
              opacity: 0.28,
              y: p.yVal,
            }}
          />
        ))}
    </div>
  )
}
