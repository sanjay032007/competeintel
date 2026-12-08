"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

interface SheetSpec {
  index: number
  num: string
  tag: string
  title: string
  rows: Array<{ left: string; right: string; accent?: "terracotta" | "brass" | "muted" }>
}

const SHEETS: SheetSpec[] = [
  {
    index: 0,
    num: "01",
    tag: "TARGET & RIVAL DISCOVERY",
    title: "Detected Market Footprint",
    rows: [
      { left: "acmeanalytics.io", right: "TARGET · VERIFIED", accent: "brass" },
      { left: "trackcompete.com", right: "DIRECT RIVAL", accent: "terracotta" },
      { left: "marketpulse.app", right: "LIMITED DATA", accent: "muted" },
      { left: "signalforge.internal", right: "UNREACHABLE", accent: "muted" },
    ],
  },
  {
    index: 1,
    num: "02",
    tag: "LIVE PRICING EXTRACTION",
    title: "Tier & Motion Comparison",
    rows: [
      { left: "Acme Analytics", right: "$79 / mo · Self-Serve", accent: "brass" },
      { left: "TrackCompete", right: "$12,000 / yr · Sales-Led", accent: "terracotta" },
      { left: "MarketPulse", right: "$29 / mo · Flat Tier", accent: "muted" },
      { left: "SignalForge", right: "Gated / Not Listed", accent: "muted" },
    ],
  },
  {
    index: 2,
    num: "03",
    tag: "VERIFICATION & INTEGRITY",
    title: "Zero-Hallucination Guardrails",
    rows: [
      { left: "Direct DOM Citations", right: "4 Verified URLs", accent: "brass" },
      { left: "Thin-Data Handling", right: "Explicitly Flagged", accent: "terracotta" },
      { left: "Unreachable Domains", right: "Never Guessed", accent: "muted" },
      { left: "Verifier Audit", right: "Passed · 0 Issues", accent: "brass" },
    ],
  },
  {
    index: 3,
    num: "04",
    tag: "STRATEGIC SYNTHESIS",
    title: "Advisor Recommendation",
    rows: [
      { left: "Pricing Wedge", right: "Self-Serve vs. $12k/yr", accent: "brass" },
      { left: "Positioning Gap", right: "Mid-Market Velocity", accent: "terracotta" },
      { left: "Next Move", right: "Transparent Tier Anchors", accent: "brass" },
      { left: "Confidence", right: "Source-Grounded", accent: "muted" },
    ],
  },
]

function createSheetTexture(spec: SheetSpec): THREE.CanvasTexture {
  const canvas = document.createElement("canvas")
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext("2d")!

  // Matte obsidian-espresso slab background (opaque so rear sheets never bleed through)
  ctx.fillStyle = "#181310"
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Subtle top highlight gradient
  const grad = ctx.createLinearGradient(0, 0, 1024, 640)
  grad.addColorStop(0, "rgba(200, 155, 60, 0.08)")
  grad.addColorStop(0.5, "rgba(217, 93, 57, 0.04)")
  grad.addColorStop(1, "rgba(20, 17, 15, 0.0)")
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Outer 2px hairline border
  ctx.strokeStyle = "rgba(200, 155, 60, 0.45)"
  ctx.lineWidth = 3
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24)

  // Header row: Chapter number + tag
  ctx.fillStyle = "#D95D39"
  ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace"
  ctx.fillText(`${spec.num}  —  ${spec.tag}`, 56, 78)

  // Title
  ctx.fillStyle = "#F5EFE6"
  ctx.font = "600 44px system-ui, -apple-system, sans-serif"
  ctx.fillText(spec.title, 56, 140)

  // Divider line
  ctx.strokeStyle = "rgba(245, 239, 230, 0.14)"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(56, 176)
  ctx.lineTo(canvas.width - 56, 176)
  ctx.stroke()

  // Data rows
  spec.rows.forEach((row, idx) => {
    const y = 248 + idx * 92

    // Row container subtle fill
    ctx.fillStyle = "rgba(38, 31, 26, 0.72)"
    ctx.fillRect(56, y - 46, canvas.width - 112, 68)

    // Left accent bar
    ctx.fillStyle =
      row.accent === "brass"
        ? "#C89B3C"
        : row.accent === "terracotta"
        ? "#D95D39"
        : "#6E655D"
    ctx.fillRect(56, y - 46, 5, 68)

    // Left text
    ctx.fillStyle = "#F5EFE6"
    ctx.font = "500 26px system-ui, -apple-system, sans-serif"
    ctx.fillText(row.left, 84, y - 4)

    // Right value aligned right
    ctx.fillStyle =
      row.accent === "brass"
        ? "#C89B3C"
        : row.accent === "terracotta"
        ? "#D95D39"
        : "#A09588"
    ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace"
    const metrics = ctx.measureText(row.right)
    ctx.fillText(row.right, canvas.width - 84 - metrics.width, y - 4)
  })

  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function hasWebGLSupport(): boolean {
  if (typeof window === "undefined") return false
  try {
    const canvas = document.createElement("canvas")
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    )
  } catch {
    return false
  }
}

interface DossierSheets3DProps {
  scrollProgress: number // 0..1 across the 3D story stage
}

export function DossierSheets3D({ scrollProgress }: DossierSheets3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef(scrollProgress)
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    progressRef.current = scrollProgress
  }, [scrollProgress])

  useEffect(() => {
    if (!hasWebGLSupport()) {
      setWebglReady(false)
      return
    }

    const container = containerRef.current
    if (!container) return

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const width = container.clientWidth || 1000
    const height = container.clientHeight || 600

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
    camera.position.set(0, 0.8, 7.2)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    // Warm architectural studio lighting
    const ambient = new THREE.AmbientLight(0xf5efe6, 0.85)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xf5efe6, 1.4)
    keyLight.position.set(4, 6, 6)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xd95d39, 1.0)
    rimLight.position.set(-5, -2, 3)
    scene.add(rimLight)

    const brassLight = new THREE.PointLight(0xc89b3c, 1.8, 12)
    brassLight.position.set(0, 2.5, 4)
    scene.add(brassLight)

    const rootGroup = new THREE.Group()
    scene.add(rootGroup)

    const disposables: Array<{ dispose: () => void }> = []

    const sheetGeo = new THREE.BoxGeometry(3.8, 2.38, 0.045)
    const frameGeo = new THREE.EdgesGeometry(sheetGeo)
    disposables.push(sheetGeo, frameGeo)

    const sheetGroups: THREE.Group[] = []
    const frameMaterials: THREE.LineBasicMaterial[] = []

    const glassEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x1c1714,
      roughness: 0.25,
      metalness: 0.5,
      transparent: true,
      opacity: 0.85,
    })
    disposables.push(glassEdgeMat)

    SHEETS.forEach((spec) => {
      const tex = createSheetTexture(spec)
      disposables.push(tex)

      const frontMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.35,
        metalness: 0.15,
        transparent: false,
      })
      disposables.push(frontMat)

      // Box with face texture on front (+Z) and smoked glass edges
      const materials = [
        glassEdgeMat,
        glassEdgeMat,
        glassEdgeMat,
        glassEdgeMat,
        frontMat,
        glassEdgeMat,
      ]

      const mesh = new THREE.Mesh(sheetGeo, materials)

      const frameMat = new THREE.LineBasicMaterial({
        color: spec.index === 0 ? 0xc89b3c : 0x5c4f44,
        transparent: true,
        opacity: 0.85,
      })
      frameMaterials.push(frameMat)
      disposables.push(frameMat)

      const frame = new THREE.LineSegments(frameGeo, frameMat)

      const g = new THREE.Group()
      g.add(mesh)
      g.add(frame)

      // Initial stacked rest pose
      g.position.set(0, -spec.index * 0.08, -spec.index * 0.22)
      rootGroup.add(g)
      sheetGroups.push(g)
    })

    // Subtle pointer parallax
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      pointer.targetX = nx * 0.18
      pointer.targetY = ny * 0.12
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true })

    const handleResize = () => {
      if (!container) return
      const w = container.clientWidth || 1000
      const h = container.clientHeight || 600
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener("resize", handleResize)

    let animId = 0
    const clock = new THREE.Clock()

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime()
      const p = progressRef.current

      if (!reduceMotion) {
        pointer.currentX += (pointer.targetX - pointer.currentX) * 0.06
        pointer.currentY += (pointer.targetY - pointer.currentY) * 0.06
      }

      // Active sheet index based on scroll (0..0.25 -> 0, 0.25..0.50 -> 1, 0.50..0.75 -> 2, 0.75..1.0 -> 3)
      const activeFloat = p * 3.0 // 0.0 -> 3.0 across the 4 sheets
      const fanOut = THREE.MathUtils.clamp((p - 0.05) / 0.2, 0, 1)

      sheetGroups.forEach((g, idx) => {
        const distFromActive = idx - activeFloat

        // In Hero (fanOut = 0): tight architectural stack tilted slightly backward
        // As user scrolls (fanOut -> 1): sheets fan out, separate in Z/X/Y, and active sheet steps forward
        const stackedX = idx * 0.05
        const stackedY = -idx * 0.06
        const stackedZ = -idx * 0.26

        const fannedX = distFromActive * 1.45
        const fannedY = -Math.abs(distFromActive) * 0.18 + (idx === Math.round(activeFloat) ? 0.14 : 0)
        const fannedZ = -Math.abs(distFromActive) * 1.25 + (1.0 - Math.min(Math.abs(distFromActive), 1)) * 0.65

        const targetX = THREE.MathUtils.lerp(stackedX, fannedX, fanOut)
        const targetY = THREE.MathUtils.lerp(stackedY, fannedY, fanOut)
        const targetZ = THREE.MathUtils.lerp(stackedZ, fannedZ, fanOut)

        g.position.x += (targetX - g.position.x) * 0.12
        g.position.y += (targetY - g.position.y) * 0.12
        g.position.z += (targetZ - g.position.z) * 0.12

        // Rotation: gentle isometric tilt in hero, fanning out in depth on scroll
        const stackedRotX = -0.24
        const stackedRotY = 0.28
        const fannedRotX = -0.06
        const fannedRotY = -distFromActive * 0.22

        const targetRotX = THREE.MathUtils.lerp(stackedRotX, fannedRotX, fanOut)
        const targetRotY = THREE.MathUtils.lerp(stackedRotY, fannedRotY, fanOut)

        g.rotation.x += (targetRotX - g.rotation.x) * 0.12
        g.rotation.y += (targetRotY - g.rotation.y) * 0.12

        // Highlight active sheet border in brushed brass / terracotta
        const isCurrent = Math.abs(distFromActive) < 0.55
        frameMaterials[idx].color.setHex(isCurrent ? 0xc89b3c : 0x4a4038)
        frameMaterials[idx].opacity = isCurrent ? 0.95 : 0.45
      })

      // Subtle breathing camera + pointer parallax
      const breath = reduceMotion ? 0 : Math.sin(elapsed * 0.6) * 0.04
      camera.position.x = pointer.currentX * 1.1
      camera.position.y = THREE.MathUtils.lerp(0.95, 0.25, fanOut) - pointer.currentY * 0.6 + breath
      camera.position.z = THREE.MathUtils.lerp(7.1, 6.4, fanOut)
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)

      if (!reduceMotion) {
        animId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame()

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("resize", handleResize)
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  if (!webglReady) {
    return (
      <div className="w-full h-full flex items-center justify-center px-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl w-full">
          {SHEETS.map((s) => (
            <div key={s.num} className="p-4 rounded-xl border border-border bg-card/85">
              <div className="text-[10px] font-mono text-[#D95D39]">{s.num} · {s.tag}</div>
              <div className="text-xs font-semibold text-foreground mt-1">{s.title}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
    </div>
  )
}
