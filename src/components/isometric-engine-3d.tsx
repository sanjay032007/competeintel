"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

interface IsometricEngine3DProps {
  activeStage: number // 0 = Domain Scanner, 1 = Extraction Prism, 2 = Verified Matrix
  scrollProgress: number // 0..1 within Chapter 02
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

export function IsometricEngine3D({ activeStage, scrollProgress }: IsometricEngine3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef(activeStage)
  const progressRef = useRef(scrollProgress)
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    stageRef.current = activeStage
  }, [activeStage])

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

    const width = container.clientWidth || 560
    const height = container.clientHeight || 480

    const scene = new THREE.Scene()

    // Isometric-feeling perspective camera (pulled back for clean framing with zero clipping)
    const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 100)
    camera.position.set(6.5, 4.9, 6.5)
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

    // Architectural warm lighting
    const ambient = new THREE.AmbientLight(0xf5efe6, 0.55)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xf5efe6, 1.5)
    keyLight.position.set(5, 8, 4)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xd95d39, 1.35)
    rimLight.position.set(-5, 2, -4)
    scene.add(rimLight)

    const focusLight = new THREE.PointLight(0xc89b3c, 2.2, 6)
    focusLight.position.set(0, 1.5, 0)
    scene.add(focusLight)

    const rootGroup = new THREE.Group()
    rootGroup.position.x = -0.55 // Offset left so right-side stage callout badges never overlap
    scene.add(rootGroup)

    // Shared materials
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1a1512,
      roughness: 0.55,
      metalness: 0.35,
    })

    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.3,
      metalness: 0.85,
    })

    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x2b221c,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    })

    const disposables: Array<{ dispose: () => void }> = [
      obsidianMat,
      brassTrimMat,
      smokedGlassMat,
    ]

    const tierY = [1.55, 0.0, -1.55]
    const tierGroups: THREE.Group[] = []

    // Helper to build a plate + brass rim
    const createPlate = (y: number) => {
      const group = new THREE.Group()
      group.position.y = y

      const baseGeo = new THREE.BoxGeometry(2.5, 0.14, 2.5)
      const baseMesh = new THREE.Mesh(baseGeo, obsidianMat)
      group.add(baseMesh)
      disposables.push(baseGeo)

      const rimGeo = new THREE.BoxGeometry(2.56, 0.04, 2.56)
      const rimMesh = new THREE.Mesh(rimGeo, brassTrimMat)
      rimMesh.position.y = -0.06
      group.add(rimMesh)
      disposables.push(rimGeo)

      rootGroup.add(group)
      tierGroups.push(group)
      return group
    }

    // --- TIER 0: Domain Scanner ---
    const tier0 = createPlate(tierY[0])
    const glassSlabGeo = new THREE.BoxGeometry(2.15, 0.08, 2.15)
    const glassSlab = new THREE.Mesh(glassSlabGeo, smokedGlassMat)
    glassSlab.position.y = 0.22
    tier0.add(glassSlab)
    disposables.push(glassSlabGeo)

    const scanWireGeo = new THREE.EdgesGeometry(glassSlabGeo)
    const scanWireMat = new THREE.LineBasicMaterial({ color: 0xd95d39, transparent: true, opacity: 0.85 })
    const scanWire = new THREE.LineSegments(scanWireGeo, scanWireMat)
    scanWire.position.y = 0.22
    tier0.add(scanWire)
    disposables.push(scanWireGeo, scanWireMat)

    // --- TIER 1: Extraction Prism ---
    const tier1 = createPlate(tierY[1])
    const prismGeo = new THREE.OctahedronGeometry(0.68, 0)
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0x2c241e,
      roughness: 0.18,
      metalness: 0.6,
      transparent: true,
      opacity: 0.88,
    })
    const prism = new THREE.Mesh(prismGeo, prismMat)
    prism.position.y = 0.62
    tier1.add(prism)

    const prismWireGeo = new THREE.EdgesGeometry(prismGeo)
    const prismWireMat = new THREE.LineBasicMaterial({ color: 0xc89b3c })
    const prismWire = new THREE.LineSegments(prismWireGeo, prismWireMat)
    prism.add(prismWire)
    disposables.push(prismGeo, prismMat, prismWireGeo, prismWireMat)

    // --- TIER 2: Verified Matrix (4x4 Brushed Brass & Obsidian Tiles) ---
    const tier2 = createPlate(tierY[2])
    const tileGeo = new THREE.BoxGeometry(0.44, 0.12, 0.44)
    const tileLitMat = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.32,
      metalness: 0.8,
    })
    const tileTerracottaMat = new THREE.MeshStandardMaterial({
      color: 0xd95d39,
      roughness: 0.35,
      metalness: 0.5,
    })
    disposables.push(tileGeo, tileLitMat, tileTerracottaMat)

    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const isTerracotta = (row === 1 && col === 2) || (row === 2 && col === 1)
        const isLit = (row + col) % 2 === 0
        const tile = new THREE.Mesh(
          tileGeo,
          isTerracotta ? tileTerracottaMat : isLit ? tileLitMat : obsidianMat
        )
        tile.position.set(-0.78 + col * 0.52, 0.14, -0.78 + row * 0.52)
        tier2.add(tile)
      }
    }

    // --- Vertical Terracotta Data Threads connecting the 3 plates ---
    const threadMat = new THREE.LineBasicMaterial({
      color: 0xd95d39,
      transparent: true,
      opacity: 0.55,
    })
    disposables.push(threadMat)

    const corners = [
      [-1.12, -1.12],
      [1.12, -1.12],
      [-1.12, 1.12],
      [1.12, 1.12],
    ]
    corners.forEach(([cx, cz]) => {
      const pts = [new THREE.Vector3(cx, tierY[2], cz), new THREE.Vector3(cx, tierY[0], cz)]
      const tGeo = new THREE.BufferGeometry().setFromPoints(pts)
      const line = new THREE.Line(tGeo, threadMat)
      rootGroup.add(line)
      disposables.push(tGeo)
    })

    // Resize handling
    const handleResize = () => {
      if (!container) return
      const w = container.clientWidth || 560
      const h = container.clientHeight || 480
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener("resize", handleResize)

    let animId = 0
    const clock = new THREE.Clock()
    let currentFocusY = tierY[0] * 0.55

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime()
      const activeIdx = stageRef.current
      const p = progressRef.current

      if (!reduceMotion) {
        // Rotate prism continuously & gently sway diorama based on scroll
        prism.rotation.y = elapsed * 0.45 + p * Math.PI
        rootGroup.rotation.y = -0.25 + (p - 0.5) * 0.55

        // Smooth camera Y tracking toward the active tier
        const targetFocusY = tierY[activeIdx] * 0.42
        currentFocusY += (targetFocusY - currentFocusY) * 0.08
        camera.position.y = 4.6 + currentFocusY * 0.55
        camera.lookAt(-0.25, currentFocusY, 0)

        // Focus point light on active tier
        focusLight.position.y += (tierY[activeIdx] + 0.6 - focusLight.position.y) * 0.08

        // Subtle tier separation breathing
        tierGroups.forEach((g, idx) => {
          const isFocused = idx === activeIdx
          const targetScale = isFocused ? 1.04 : 0.96
          g.scale.lerp(new THREE.Vector3(targetScale, 1, targetScale), 0.08)
        })
      }

      renderer.render(scene, camera)

      if (!reduceMotion) {
        animId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame()

    return () => {
      cancelAnimationFrame(animId)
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
      <div className="w-full h-[380px] sm:h-[460px] rounded-2xl border border-border bg-card/60 flex flex-col items-center justify-center p-6 gap-4">
        {["01 Domain Scanner", "02 Extraction Prism", "03 Verified Matrix"].map((label, idx) => (
          <div
            key={label}
            className={`w-56 px-4 py-3 rounded-xl border text-center font-mono text-xs transition-all ${
              activeStage === idx
                ? "border-primary bg-primary/15 text-foreground"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            {label}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="relative w-full h-[380px] sm:h-[480px] lg:h-[540px] select-none rounded-2xl border border-border/70 bg-gradient-to-br from-card/50 via-background/40 to-background/80 overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Stage Callout Badges */}
      <div className="pointer-events-none absolute right-4 top-4 bottom-4 flex flex-col justify-between py-6">
        {[
          { idx: 0, num: "01", title: "Domain Scanner", desc: "Ingests public web footprints" },
          { idx: 1, num: "02", title: "Extraction Prism", desc: "Refracts pricing & features" },
          { idx: 2, num: "03", title: "Verified Matrix", desc: "Citation-backed comparison" },
        ].map((item) => {
          const isActive = activeStage === item.idx
          return (
            <div
              key={item.num}
              className={`px-3 py-2 rounded-xl border backdrop-blur-md transition-all duration-300 max-w-[185px] ${
                isActive
                  ? "bg-card/90 border-primary/80 shadow-lg translate-x-0 opacity-100"
                  : "bg-card/45 border-border/50 opacity-55 translate-x-1"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-mono font-bold ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                  {item.num}
                </span>
                <span className="text-[11px] font-semibold text-foreground">{item.title}</span>
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5 leading-snug">{item.desc}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
