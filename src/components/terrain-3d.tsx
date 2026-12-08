"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

interface TerrainPin {
  id: string
  label: string
  sublabel: string
  worldX: number
  worldZ: number
  type: "peak" | "valley"
}

const TERRAIN_PINS: TerrainPin[] = [
  {
    id: "acme",
    label: "AcmeCloud",
    sublabel: "Enterprise Peak · $79/mo",
    worldX: -2.2,
    worldZ: -0.9,
    type: "peak",
  },
  {
    id: "vantage",
    label: "VantageOps",
    sublabel: "Incumbent · +18% Hike",
    worldX: 2.35,
    worldZ: 0.45,
    type: "peak",
  },
  {
    id: "gap",
    label: "Market Gap",
    sublabel: "Uncontested Self-Serve",
    worldX: 0.1,
    worldZ: 0.85,
    type: "valley",
  },
]

function computeTerrainHeight(x: number, z: number): number {
  // Primary peak 1 (AcmeCloud)
  const d1 = (x + 2.2) ** 2 + (z + 0.9) ** 2
  const peak1 = 2.15 * Math.exp(-d1 * 0.42)

  // Primary peak 2 (VantageOps)
  const d2 = (x - 2.35) ** 2 + (z - 0.45) ** 2
  const peak2 = 1.75 * Math.exp(-d2 * 0.48)

  // Secondary ridge
  const d3 = (x - 0.3) ** 2 + (z + 2.1) ** 2
  const ridge = 1.15 * Math.exp(-d3 * 0.38)

  // Subtle organic undulation
  const wave = 0.14 * Math.sin(x * 1.1) * Math.cos(z * 1.1)

  // Carve a gentle valley seam through the center for the "Market Gap"
  const valleyDist = Math.abs(x - 0.15 * z)
  const valleyCarve = -0.32 * Math.exp(-(valleyDist ** 2) * 1.6)

  return peak1 + peak2 + ridge + wave + valleyCarve - 0.35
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

interface Terrain3DProps {
  onSelectPin?: (name: string) => void
  highlightQuery?: string
}

export function Terrain3D({ onSelectPin, highlightQuery }: Terrain3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [webglReady, setWebglReady] = useState(true)
  const [hoveredPin, setHoveredPin] = useState<string | null>(null)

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

    const width = container.clientWidth || 640
    const height = container.clientHeight || 460

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100)
    camera.position.set(0.25, 4.5, 8.3)
    camera.lookAt(0, 0.4, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    // Lighting — warm architectural studio lighting (key + terracotta rim + brass valley fill)
    const ambientLight = new THREE.AmbientLight(0xf5efe6, 0.45)
    scene.add(ambientLight)

    const keyLight = new THREE.DirectionalLight(0xf5efe6, 1.35)
    keyLight.position.set(4, 7, 5)
    scene.add(keyLight)

    const terracottaRim = new THREE.DirectionalLight(0xd95d39, 1.2)
    terracottaRim.position.set(-5, 3, -4)
    scene.add(terracottaRim)

    const brassValleyLight = new THREE.PointLight(0xc89b3c, 2.4, 7.5)
    brassValleyLight.position.set(0.1, 1.1, 0.9)
    scene.add(brassValleyLight)

    // Terrain Geometry
    const segs = window.innerWidth < 768 ? 44 : 68
    const planeGeo = new THREE.PlaneGeometry(9.6, 7.2, segs, segs)
    planeGeo.rotateX(-Math.PI / 2)

    const posAttr = planeGeo.attributes.position
    const colors = new Float32Array(posAttr.count * 3)

    const colValley = new THREE.Color(0xc89b3c) // Brushed Brass
    const colMid = new THREE.Color(0x28211d)    // Smoked Espresso
    const colPeak = new THREE.Color(0xd95d39)   // Burnt Terracotta

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      const y = computeTerrainHeight(x, z)
      posAttr.setY(i, y)

      // Color blend based on elevation & valley proximity
      const valleyProximity = Math.exp(-((x - 0.15 * z) ** 2) * 1.4)
      const normY = THREE.MathUtils.clamp((y + 0.6) / 2.4, 0, 1)

      const c = colMid.clone()
      if (normY > 0.45) {
        c.lerp(colPeak, (normY - 0.45) * 0.75)
      }
      if (valleyProximity > 0.35 && normY < 0.45) {
        c.lerp(colValley, valleyProximity * 0.65)
      }

      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }

    planeGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    planeGeo.computeVertexNormals()

    // Solid matte espresso terrain base
    const solidMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.15,
      flatShading: false,
    })
    const terrainMesh = new THREE.Mesh(planeGeo, solidMat)
    scene.add(terrainMesh)

    // Wireframe contour overlay in warm terracotta
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xd95d39,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    })
    const wireMesh = new THREE.Mesh(planeGeo, wireMat)
    wireMesh.position.y = 0.012
    scene.add(wireMesh)

    // Vertical beacon stems + glowing orbs for the 3 pins
    const pinMarkers: Array<{ pin: TerrainPin; anchor: THREE.Vector3; orb: THREE.Mesh }> = []
    const stemMat = new THREE.LineBasicMaterial({
      color: 0xf5efe6,
      transparent: true,
      opacity: 0.45,
    })

    TERRAIN_PINS.forEach((pin) => {
      const y = computeTerrainHeight(pin.worldX, pin.worldZ)
      const stemTopY = y + (pin.type === "peak" ? 0.55 : 0.45)

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pin.worldX, y, pin.worldZ),
        new THREE.Vector3(pin.worldX, stemTopY, pin.worldZ),
      ])
      const stem = new THREE.Line(lineGeo, stemMat)
      scene.add(stem)

      const orbGeo = new THREE.SphereGeometry(pin.type === "valley" ? 0.09 : 0.075, 16, 16)
      const orbMat = new THREE.MeshBasicMaterial({
        color: pin.type === "valley" ? 0xc89b3c : 0xd95d39,
      })
      const orb = new THREE.Mesh(orbGeo, orbMat)
      orb.position.set(pin.worldX, stemTopY, pin.worldZ)
      scene.add(orb)

      pinMarkers.push({
        pin,
        anchor: new THREE.Vector3(pin.worldX, stemTopY + 0.12, pin.worldZ),
        orb,
      })
    })

    // Pointer parallax state
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      pointer.targetX = nx * 0.45
      pointer.targetY = ny * 0.25
    }
    container.addEventListener("pointermove", handlePointerMove, { passive: true })

    // Resize observer
    const handleResize = () => {
      if (!container) return
      const w = container.clientWidth || 640
      const h = container.clientHeight || 460
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener("resize", handleResize)

    let animId = 0
    const clock = new THREE.Clock()

    const projectPins = (w: number, h: number) => {
      const vec = new THREE.Vector3()
      pinMarkers.forEach(({ pin, anchor }) => {
        const el = pinRefs.current[pin.id]
        if (!el) return
        vec.copy(anchor).project(camera)
        const rawX = (vec.x * 0.5 + 0.5) * w
        const x = Math.min(Math.max(rawX, 82), w - 88)
        const y = (-vec.y * 0.5 + 0.5) * h
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
        el.style.opacity = vec.z < 1 ? "1" : "0"
      })
    }

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime()

      if (!reduceMotion) {
        pointer.currentX += (pointer.targetX - pointer.currentX) * 0.05
        pointer.currentY += (pointer.targetY - pointer.currentY) * 0.05

        // Gentle breathing camera orbit + pointer parallax
        camera.position.x = 0.3 + Math.sin(elapsed * 0.25) * 0.28 + pointer.currentX
        camera.position.y = 4.3 + Math.cos(elapsed * 0.2) * 0.12 - pointer.currentY
        camera.lookAt(0, 0.45, 0)

        // Subtle pulse on valley light
        brassValleyLight.intensity = 2.2 + Math.sin(elapsed * 1.8) * 0.35
      }

      renderer.render(scene, camera)
      projectPins(container.clientWidth || width, container.clientHeight || height)

      if (!reduceMotion) {
        animId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame()

    return () => {
      cancelAnimationFrame(animId)
      container.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("resize", handleResize)
      planeGeo.dispose()
      solidMat.dispose()
      wireMat.dispose()
      stemMat.dispose()
      pinMarkers.forEach((m) => {
        m.orb.geometry.dispose()
        ;(m.orb.material as THREE.Material).dispose()
      })
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  if (!webglReady) {
    // Graceful static SVG fallback for no-WebGL environments
    return (
      <div className="relative w-full h-[380px] sm:h-[440px] rounded-2xl border border-border bg-card/60 flex items-center justify-center overflow-hidden">
        <svg viewBox="0 0 600 360" className="w-full h-full opacity-80" aria-hidden="true">
          <path d="M40 280 Q150 120 260 220 T480 140 T580 260" fill="none" stroke="#D95D39" strokeWidth="1.5" />
          <path d="M20 300 Q150 160 270 245 T490 175 T590 280" fill="none" stroke="#C89B3C" strokeWidth="1.2" opacity="0.7" />
          <path d="M60 320 Q160 200 280 265 T500 205 T570 300" fill="none" stroke="#D95D39" strokeWidth="1" opacity="0.45" />
        </svg>
        <div className="absolute bottom-4 right-4 px-4 py-3 rounded-xl border border-border bg-card/90 backdrop-blur-md">
          <p className="text-[10px] font-mono tracking-widest uppercase text-primary">CHAPTER 01 — THE TERRAIN</p>
          <p className="text-xs font-medium text-foreground mt-0.5">Market Gap Analysis</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-[380px] sm:h-[460px] lg:h-[500px] select-none overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-b from-card/40 via-background/30 to-background/80">
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Pin Badges */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {TERRAIN_PINS.map((pin) => {
          const isHighlighted =
            hoveredPin === pin.id ||
            (highlightQuery && pin.label.toLowerCase().includes(highlightQuery.toLowerCase()))

          return (
            <button
              key={pin.id}
              ref={(el) => {
                pinRefs.current[pin.id] = el
              }}
              type="button"
              onMouseEnter={() => setHoveredPin(pin.id)}
              onMouseLeave={() => setHoveredPin(null)}
              onClick={() => {
                if (pin.type === "peak" && onSelectPin) {
                  onSelectPin(pin.label)
                }
              }}
              className={`pointer-events-auto absolute top-0 left-0 px-2.5 py-1.5 rounded-lg border backdrop-blur-md transition-colors duration-150 text-left shadow-lg cursor-pointer ${
                pin.type === "valley"
                  ? "bg-card/85 border-[#C89B3C]/60 text-foreground"
                  : isHighlighted
                  ? "bg-primary/20 border-primary text-foreground"
                  : "bg-card/80 border-border/90 text-foreground hover:border-primary/70"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    pin.type === "valley" ? "bg-[#C89B3C]" : "bg-[#D95D39]"
                  }`}
                />
                <span className="text-[11px] font-semibold tracking-tight leading-none">
                  {pin.label}
                </span>
              </div>
              <p className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-none">
                {pin.sublabel}
              </p>
            </button>
          )
        })}
      </div>

      {/* Floating Chapter 01 HUD Card */}
      <div className="pointer-events-none absolute bottom-4 right-4 sm:bottom-5 sm:right-5 px-4 py-3 rounded-xl border border-border/80 bg-card/85 backdrop-blur-md shadow-xl max-w-[230px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono tracking-widest uppercase text-primary font-semibold">
            CHAPTER 01 — THE TERRAIN
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#C89B3C] animate-pulse" />
        </div>
        <p className="text-xs font-medium text-foreground mt-1">
          Market Gap Topography
        </p>
        <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
          Peaks map rival positioning; the brass seam reveals uncontested buyer demand.
        </p>
      </div>
    </div>
  )
}
