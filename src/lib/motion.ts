/**
 * CompeteIntel Motion Tokens
 * Reference: Linear (fast, quiet, responsive)
 * 
 * Durations:
 * - 120ms: hover, active press, subtle state switches
 * - 180ms: small transitions, step cross-fades, tab switches, message reveals
 * - 280ms: larger container reveals, modal entrances
 * 
 * Easing:
 * - One shared curve: cubic-bezier(0.22, 1, 0.36, 1) — swift start, gentle deceleration, zero bounce.
 */

export const MOTION = {
  duration: {
    fast: 0.12,   // 120ms
    normal: 0.18, // 180ms
    slow: 0.28    // 280ms
  },
  ease: [0.22, 1, 0.36, 1] as const,
  easeCss: "cubic-bezier(0.22, 1, 0.36, 1)"
}

export const transitionFast = {
  duration: MOTION.duration.fast,
  ease: MOTION.ease
}

export const transitionNormal = {
  duration: MOTION.duration.normal,
  ease: MOTION.ease
}

export const transitionSlow = {
  duration: MOTION.duration.slow,
  ease: MOTION.ease
}

/**
 * Returns instant transition if reduced motion is requested
 */
export function getMotionTransition(prefersReducedMotion: boolean | null, type: "fast" | "normal" | "slow" = "normal") {
  if (prefersReducedMotion) {
    return { duration: 0 }
  }
  if (type === "fast") return transitionFast
  if (type === "slow") return transitionSlow
  return transitionNormal
}

/**
 * Standard 8px entrance fade-up
 */
export const fadeUp8px = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 }
}

/**
 * Standard cross-fade
 */
export const crossFade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 }
}
