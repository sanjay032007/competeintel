"use client"

import React, { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { ConstellationSvg } from "./landing-constellation-svg"

// Plain Three.js loaded strictly in a separate lazy chunk only on the landing page with SSR disabled
const ConstellationCanvas = dynamic(
  () => import("./landing-constellation").then((mod) => mod.LandingConstellation),
  {
    ssr: false,
    loading: () => <ConstellationSvg />
  }
)

interface LandingConstellationWrapperProps {
  onSelectNode?: (name: string) => void
  highlightQuery?: string
}

export function LandingConstellationWrapper({
  onSelectNode,
  highlightQuery
}: LandingConstellationWrapperProps = {}) {
  const [shouldLoad3D, setShouldLoad3D] = useState(false)
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)

    // Hard fallback check 1: prefers-reduced-motion
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return
    }

    // Hard fallback check 2: viewport width under 340px (ultra narrow)
    if (window.innerWidth < 340) {
      return
    }

    // Hard fallback check 3: navigator.hardwareConcurrency is 1 (single-core legacy device)
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency < 2
    ) {
      return
    }

    // Hard fallback check 4: WebGL availability test
    try {
      const canvas = document.createElement("canvas")
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl")
      if (!gl) return
    } catch {
      return
    }

    // Mount 3D canvas immediately on client after environment checks pass
    setShouldLoad3D(true)
  }, [])

  return (
    <div
      onPointerEnter={() => {
        if (!shouldLoad3D && isClient) {
          setShouldLoad3D(true)
        }
      }}
      className="w-full relative"
    >
      {!isClient || !shouldLoad3D ? (
        <ConstellationSvg />
      ) : (
        <ConstellationCanvas onSelectNode={onSelectNode} highlightQuery={highlightQuery} />
      )}
    </div>
  )
}

