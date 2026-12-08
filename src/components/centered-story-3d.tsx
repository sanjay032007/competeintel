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
    sublabel: "Enterprise · $79/mo",
    worldX: -1.75,
    worldZ: -0.65,
    type: "peak",
  },
  {
    id: "vantage",
    label: "VantageOps",
    sublabel: "Incumbent · +18% Hike",
    worldX: 1.8,
    worldZ: 0.4,
    type: "peak",
  },
  {
    id: "gap",
    label: "Market Gap",
    sublabel: "Uncontested Self-Serve",
    worldX: 0.05,
    worldZ: 0.65,
    type: "valley",
  },
]

interface MatrixColumnLabel {
  id: string
  name: string
  badge: string
  x: number
  z: number
  y: number
  tone: "brass" | "terracotta" | "muted"
}

const MATRIX_LABELS: MatrixColumnLabel[] = [
  { id: "col-self", name: "Your Business", badge: "Target · Verified", x: -1.8, z: 0.0, y: 1.68, tone: "brass" },
  { id: "col-r1", name: "TrackCompete", badge: "$12k/yr · Verified", x: -0.6, z: 0.0, y: 1.38, tone: "terracotta" },
  { id: "col-r2", name: "MarketPulse", badge: "$29/mo · Limited", x: 0.6, z: 0.0, y: 1.18, tone: "terracotta" },
  { id: "col-r3", name: "SignalForge", badge: "Unreachable", x: 1.8, z: 0.0, y: 0.58, tone: "muted" },
]

function computeTerrainHeight(x: number, z: number): number {
  const d1 = (x + 1.75) ** 2 + (z + 0.65) ** 2
  const peak1 = 1.5 * Math.exp(-d1 * 0.58)

  const d2 = (x - 1.8) ** 2 + (z - 0.4) ** 2
  const peak2 = 1.25 * Math.exp(-d2 * 0.62)

  const d3 = (x - 0.2) ** 2 + (z + 1.55) ** 2
  const ridge = 0.82 * Math.exp(-d3 * 0.52)

  const wave = 0.06 * Math.sin(x * 1.25) * Math.cos(z * 1.25)

  const valleyDist = Math.abs(x - 0.14 * z)
  const valleyCarve = -0.24 * Math.exp(-(valleyDist ** 2) * 2.0)

  return peak1 + peak2 + ridge + wave + valleyCarve - 0.08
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

interface CenteredStory3DProps {
  scrollProgress: number // Smoothed 0..1 across the 3D story stage
  onSelectPin?: (name: string) => void
  highlightQuery?: string
}

export function CenteredStory3D({
  scrollProgress,
  onSelectPin,
  highlightQuery,
}: CenteredStory3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef(scrollProgress)
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const pinsContainerRef = useRef<HTMLDivElement>(null)
  const matrixLabelRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const matrixLabelsContainerRef = useRef<HTMLDivElement>(null)
  const [webglReady, setWebglReady] = useState(true)
  const [hoveredPin, setHoveredPin] = useState<string | null>(null)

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
    camera.position.set(0, 4.1, 7.6)
    camera.lookAt(0, 0.15, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    // Warm architectural lighting
    const ambientLight = new THREE.AmbientLight(0xf5efe6, 0.62)
    scene.add(ambientLight)

    const keyLight = new THREE.DirectionalLight(0xf5efe6, 1.6)
    keyLight.position.set(5, 8, 5)
    scene.add(keyLight)

    const terracottaRim = new THREE.DirectionalLight(0xd95d39, 1.15)
    terracottaRim.position.set(-5, 3, -4)
    scene.add(terracottaRim)

    const brassLight = new THREE.PointLight(0xc89b3c, 2.2, 9)
    brassLight.position.set(0, 1.4, 0.8)
    scene.add(brassLight)

    const disposables: Array<{ dispose: () => void }> = []

    // Single unified stage group sitting on one architectural plinth
    const stageGroup = new THREE.Group()
    stageGroup.position.y = -0.35
    scene.add(stageGroup)

    // --- 1. SHARED ARCHITECTURAL PLINTH WITH ETCHED GRID ---
    const plinthGeo = new THREE.BoxGeometry(6.4, 0.34, 4.9)
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1a1512,
      roughness: 0.52,
      metalness: 0.35,
    })
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat)
    plinthMesh.position.y = -0.22
    stageGroup.add(plinthMesh)

    const brassTrimGeo = new THREE.BoxGeometry(6.46, 0.05, 4.96)
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.3,
      metalness: 0.85,
    })
    const brassTrim = new THREE.Mesh(brassTrimGeo, brassTrimMat)
    brassTrim.position.y = -0.39
    stageGroup.add(brassTrim)
    disposables.push(plinthGeo, plinthMat, brassTrimGeo, brassTrimMat)

    // Etched coordinate grid lines on top of the plinth (visible once terrain flattens)
    const gridHelper = new THREE.GridHelper(4.6, 10, 0xc89b3c, 0x2e2722)
    gridHelper.position.y = 0.005
    gridHelper.scale.set(1.32, 1, 1.0)
    const gridMat = gridHelper.material as THREE.Material
    gridMat.transparent = true
    gridMat.opacity = 0
    stageGroup.add(gridHelper)
    disposables.push(gridHelper.geometry, gridMat)

    // --- 2. SCULPTED COMPETITIVE TERRAIN ---
    const segs = window.innerWidth < 768 ? 44 : 72
    const terrainGeo = new THREE.PlaneGeometry(6.3, 4.8, segs, segs)
    terrainGeo.rotateX(-Math.PI / 2)

    const posAttr = terrainGeo.attributes.position
    const baseHeights = new Float32Array(posAttr.count)
    const colors = new Float32Array(posAttr.count * 3)

    const colValley = new THREE.Color(0xc89b3c)
    const colBase = new THREE.Color(0x8e3b24)
    const colPeak = new THREE.Color(0xd95d39)

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      const y = computeTerrainHeight(x, z)
      baseHeights[i] = y
      posAttr.setY(i, y)

      const valleyProximity = Math.exp(-((x - 0.14 * z) ** 2) * 1.8)
      const normY = THREE.MathUtils.clamp((y + 0.25) / 1.65, 0, 1)

      const c = colBase.clone().lerp(colPeak, normY * 0.9)
      if (valleyProximity > 0.3 && normY < 0.45) {
        c.lerp(colValley, valleyProximity * 0.85)
      }

      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }

    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    terrainGeo.computeVertexNormals()

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.14,
      transparent: true,
      opacity: 1,
    })
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
    stageGroup.add(terrainMesh)

    const contourMat = new THREE.MeshBasicMaterial({
      color: 0xf5efe6,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    })
    const contourMesh = new THREE.Mesh(terrainGeo, contourMat)
    contourMesh.position.y = 0.01
    stageGroup.add(contourMesh)
    disposables.push(terrainGeo, terrainMat, contourMat)

    // Terrain pins
    const pinMarkers: Array<{ pin: TerrainPin; anchor: THREE.Vector3; orb: THREE.Mesh; stem: THREE.Line }> = []
    const stemMat = new THREE.LineBasicMaterial({
      color: 0xf5efe6,
      transparent: true,
      opacity: 0.6,
    })
    disposables.push(stemMat)

    TERRAIN_PINS.forEach((pin) => {
      const y = computeTerrainHeight(pin.worldX, pin.worldZ)
      const stemTopY = y + (pin.type === "peak" ? 0.42 : 0.35)
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pin.worldX, y, pin.worldZ),
        new THREE.Vector3(pin.worldX, stemTopY, pin.worldZ),
      ])
      const stem = new THREE.Line(lineGeo, stemMat)
      stageGroup.add(stem)
      disposables.push(lineGeo)

      const orbGeo = new THREE.SphereGeometry(0.07, 16, 16)
      const orbMat = new THREE.MeshBasicMaterial({
        color: pin.type === "valley" ? 0xc89b3c : 0xf5efe6,
        transparent: true,
        opacity: 1,
      })
      const orb = new THREE.Mesh(orbGeo, orbMat)
      orb.position.set(pin.worldX, stemTopY, pin.worldZ)
      stageGroup.add(orb)
      disposables.push(orbGeo, orbMat)

      pinMarkers.push({
        pin,
        anchor: new THREE.Vector3(pin.worldX, stemTopY + 0.1, pin.worldZ),
        orb,
        stem,
      })
    })

    // --- 3. COMPETITOR RADAR SWEEP & TELEMETRY PULSES (Stage 1: Discover Rivals) ---
    const radarGroup = new THREE.Group()
    radarGroup.position.y = 0.02
    stageGroup.add(radarGroup)

    const ringRadii = [0.85, 1.55, 2.25]
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc89b3c,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
    disposables.push(ringMat)

    ringRadii.forEach((r) => {
      const rGeo = new THREE.RingGeometry(r - 0.015, r + 0.015, 64)
      rGeo.rotateX(-Math.PI / 2)
      radarGroup.add(new THREE.Mesh(rGeo, ringMat))
      disposables.push(rGeo)
    })

    const sweepGeo = new THREE.PlaneGeometry(2.25, 0.045)
    sweepGeo.translate(1.125, 0, 0)
    sweepGeo.rotateX(-Math.PI / 2)
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0xd95d39,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
    const sweepArm = new THREE.Mesh(sweepGeo, sweepMat)
    sweepArm.position.y = 0.025
    radarGroup.add(sweepArm)
    disposables.push(sweepGeo, sweepMat)

    const nodePositions = [
      { x: -1.8, z: 0.0, isSelf: true },
      { x: -0.6, z: -0.9, isSelf: false },
      { x: 0.65, z: 0.85, isSelf: false },
      { x: 1.85, z: -0.45, isSelf: false },
    ]

    const nodeMatSelf = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0,
    })
    const nodeMatRival = new THREE.MeshStandardMaterial({
      color: 0xd95d39,
      roughness: 0.35,
      metalness: 0.4,
      transparent: true,
      opacity: 0,
    })
    const linkMat = new THREE.LineBasicMaterial({
      color: 0xc89b3c,
      transparent: true,
      opacity: 0,
    })
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xf5efe6,
      transparent: true,
      opacity: 0,
    })
    disposables.push(nodeMatSelf, nodeMatRival, linkMat, pulseMat)

    const nodeMeshes: THREE.Mesh[] = []
    const pulseOrbs: Array<{ mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3; offset: number }> = []
    const pulseGeo = new THREE.SphereGeometry(0.045, 12, 12)
    disposables.push(pulseGeo)

    nodePositions.forEach((np, idx) => {
      const nGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.16, 24)
      const mesh = new THREE.Mesh(nGeo, np.isSelf ? nodeMatSelf : nodeMatRival)
      mesh.position.set(np.x, 0.08, np.z)
      radarGroup.add(mesh)
      nodeMeshes.push(mesh)
      disposables.push(nGeo)

      if (idx > 0) {
        const start = new THREE.Vector3(nodePositions[0].x, 0.1, nodePositions[0].z)
        const end = new THREE.Vector3(np.x, 0.1, np.z)
        const lGeo = new THREE.BufferGeometry().setFromPoints([start, end])
        radarGroup.add(new THREE.Line(lGeo, linkMat))
        disposables.push(lGeo)

        const pOrb = new THREE.Mesh(pulseGeo, pulseMat)
        radarGroup.add(pOrb)
        pulseOrbs.push({ mesh: pOrb, start, end, offset: idx * 0.33 })
      }
    })

    // --- 4. 3D COMPETITOR COMPARISON MATRIX BARS WITH BRASS CAPS ---
    const matrixGroup = new THREE.Group()
    matrixGroup.position.y = 0.02
    stageGroup.add(matrixGroup)

    const colX = [-1.8, -0.6, 0.6, 1.8]
    const rowZ = [-0.95, 0.0, 0.95]
    const targetHeights = [
      [1.35, 1.55, 1.45], // Your Business (Brushed Brass)
      [0.85, 1.25, 1.05], // TrackCompete
      [1.15, 0.72, 0.9],  // MarketPulse (Limited)
      [0.35, 0.35, 0.35], // SignalForge (Unreachable)
    ]

    const barMatBrass = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.28,
      metalness: 0.82,
      transparent: true,
      opacity: 0,
    })
    const barMatTerracotta = new THREE.MeshStandardMaterial({
      color: 0xd95d39,
      roughness: 0.42,
      metalness: 0.35,
      transparent: true,
      opacity: 0,
    })
    const barMatMuted = new THREE.MeshStandardMaterial({
      color: 0x3b322c,
      roughness: 0.65,
      metalness: 0.2,
      transparent: true,
      opacity: 0,
    })
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf5efe6,
      roughness: 0.25,
      metalness: 0.6,
      transparent: true,
      opacity: 0,
    })
    disposables.push(barMatBrass, barMatTerracotta, barMatMuted, capMat)

    const matrixBars: Array<{ mesh: THREE.Mesh; cap: THREE.Mesh; targetH: number; colIdx: number }> = []
    const barGeo = new THREE.BoxGeometry(0.56, 1, 0.56)
    const capGeo = new THREE.BoxGeometry(0.6, 0.035, 0.6)
    disposables.push(barGeo, capGeo)

    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 3; r++) {
        const mat = c === 0 ? barMatBrass : c === 3 ? barMatMuted : barMatTerracotta
        const mesh = new THREE.Mesh(barGeo, mat)
        mesh.position.set(colX[c], 0.01, rowZ[r])
        mesh.scale.set(1, 0.01, 1)
        matrixGroup.add(mesh)

        const cap = new THREE.Mesh(capGeo, capMat)
        cap.position.set(colX[c], 0.02, rowZ[r])
        matrixGroup.add(cap)

        matrixBars.push({
          mesh,
          cap,
          targetH: targetHeights[c][r],
          colIdx: c,
        })
      }
    }

    // Pointer parallax
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      pointer.targetX = nx * 0.35
      pointer.targetY = ny * 0.18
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

    const projectLabels = (w: number, h: number, terrainAlpha: number, matrixAlpha: number) => {
      // 1. Hero Terrain Pins
      if (pinsContainerRef.current) {
        pinsContainerRef.current.style.opacity = terrainAlpha.toFixed(2)
      }
      if (terrainAlpha > 0.02) {
        const vec = new THREE.Vector3()
        pinMarkers.forEach(({ pin, anchor }) => {
          const el = pinRefs.current[pin.id]
          if (!el) return
          vec.copy(anchor).applyMatrix4(stageGroup.matrixWorld).project(camera)
          const rawX = (vec.x * 0.5 + 0.5) * w
          const x = Math.min(Math.max(rawX, 95), w - 95)
          const y = (-vec.y * 0.5 + 0.5) * h
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
          el.style.opacity = vec.z < 1 ? "1" : "0"
        })
      }

      // 2. Matrix Competitor Legend Bar (Stages 02 & 03)
      if (matrixLabelsContainerRef.current) {
        matrixLabelsContainerRef.current.style.opacity = matrixAlpha.toFixed(2)
      }
    }

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime()
      const p = progressRef.current

      if (!reduceMotion) {
        pointer.currentX += (pointer.targetX - pointer.currentX) * 0.06
        pointer.currentY += (pointer.targetY - pointer.currentY) * 0.06
      }

      // 1. Terrain Phase (0.0 -> 0.25)
      const terrainWeight = THREE.MathUtils.clamp(1 - (p - 0.1) / 0.18, 0, 1)
      terrainMesh.visible = terrainWeight > 0.01
      contourMesh.visible = terrainWeight > 0.01
      pinMarkers.forEach((m) => {
        m.orb.visible = terrainWeight > 0.01
        m.stem.visible = terrainWeight > 0.01
      })

      // Show etched plinth grid smoothly once terrain flattens
      gridMat.opacity = 0.45 * (1 - terrainWeight)

      if (terrainMesh.visible) {
        terrainMat.opacity = terrainWeight
        contourMat.opacity = 0.08 * terrainWeight
        stemMat.opacity = 0.6 * terrainWeight
        pinMarkers.forEach((m) => {
          ;(m.orb.material as THREE.MeshBasicMaterial).opacity = terrainWeight
        })
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setY(i, baseHeights[i] * terrainWeight)
        }
        posAttr.needsUpdate = true
      }

      // 2. Radar Discovery Phase (0.18 -> 0.58)
      const radarIn = THREE.MathUtils.clamp((p - 0.18) / 0.14, 0, 1)
      const radarOut = THREE.MathUtils.clamp(1 - (p - 0.55) / 0.15, 0, 1)
      const radarWeight = Math.min(radarIn, radarOut)
      radarGroup.visible = radarWeight > 0.01
      if (radarGroup.visible) {
        ringMat.opacity = 0.55 * radarWeight
        sweepMat.opacity = 0.85 * radarWeight
        nodeMatSelf.opacity = radarWeight
        nodeMatRival.opacity = radarWeight
        linkMat.opacity = 0.65 * radarWeight
        pulseMat.opacity = 0.9 * radarWeight

        if (!reduceMotion) {
          sweepArm.rotation.y = elapsed * 1.4 + p * 4.0
          pulseOrbs.forEach((po) => {
            const t = (elapsed * 0.65 + po.offset) % 1
            po.mesh.position.lerpVectors(po.start, po.end, t)
          })
        }
        nodeMeshes.forEach((nm, idx) => {
          const s = 0.5 + 0.5 * radarWeight
          nm.scale.set(s, s, s)
          if (!reduceMotion) {
            nm.position.y = 0.08 + Math.sin(elapsed * 2 + idx) * 0.02
          }
        })
      }

      // 3. Matrix Extrusion Phase (0.46 -> 1.0)
      const matrixWeight = THREE.MathUtils.clamp((p - 0.46) / 0.22, 0, 1)
      matrixGroup.visible = matrixWeight > 0.01
      if (matrixGroup.visible) {
        barMatBrass.opacity = matrixWeight
        barMatTerracotta.opacity = matrixWeight
        barMatMuted.opacity = matrixWeight
        capMat.opacity = 0.9 * matrixWeight

        const advantageGlow = THREE.MathUtils.clamp((p - 0.72) / 0.2, 0, 1)
        brassLight.intensity = 2.0 + advantageGlow * 1.5

        matrixBars.forEach(({ mesh, cap, targetH, colIdx }) => {
          const stagger = colIdx * 0.05
          const localProgress = THREE.MathUtils.clamp((matrixWeight - stagger) / (1 - stagger), 0, 1)
          const eased = 1 - Math.pow(1 - localProgress, 3)
          const h = Math.max(0.02, targetH * eased)
          mesh.scale.y = h
          mesh.position.y = h * 0.5
          cap.position.y = h + 0.018
        })
      }

      // Continuous unified stage rotation + subtle scale-down in Stages 01-03
      const stageScale = p < 0.16 ? 1.0 : 0.85
      stageGroup.scale.lerp(new THREE.Vector3(stageScale, stageScale, stageScale), 0.1)
      stageGroup.rotation.y = -0.15 + p * 0.85 + pointer.currentX * 0.35

      const camX = Math.sin(p * Math.PI * 0.6) * 0.8 + pointer.currentX * 0.6
      const camY = 4.1 - p * 0.45 - pointer.currentY * 0.4
      const camZ = 7.6 - Math.sin(p * Math.PI) * 0.65
      camera.position.set(camX, camY, camZ)
      camera.lookAt(0, 0.1, 0)

      stageGroup.updateMatrixWorld()
      renderer.render(scene, camera)

      const labelFade = THREE.MathUtils.clamp((matrixWeight - 0.65) / 0.35, 0, 1)
      projectLabels(container.clientWidth || width, container.clientHeight || height, terrainWeight, labelFade)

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
      <div className="w-full h-full flex items-center justify-center">
        <div className="px-6 py-4 rounded-2xl border border-border bg-card/80 text-center">
          <p className="text-xs font-mono text-[#D95D39] uppercase tracking-widest">
            CompeteIntel 3D Stage
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            WebGL unavailable — interactive narrative cards remain active.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Hero Terrain Pin Badges */}
      <div
        ref={pinsContainerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-150"
      >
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
                  ? "bg-card/90 border-[#C89B3C]/70 text-foreground"
                  : isHighlighted
                  ? "bg-[#D95D39]/25 border-[#D95D39] text-foreground"
                  : "bg-card/85 border-border/90 text-foreground hover:border-[#D95D39]"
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

      {/* 3D Matrix Competitor Legend Strip (Stages 02 & 03 — zero overlap, zero occlusion) */}
      <div
        ref={matrixLabelsContainerRef}
        className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-[92%] max-w-xl grid grid-cols-2 sm:grid-cols-4 gap-2 opacity-0 transition-opacity duration-300"
      >
        {MATRIX_LABELS.map((lbl) => (
          <div
            key={lbl.id}
            className={`px-2.5 py-1.5 rounded-xl border backdrop-blur-md shadow-md text-center ${
              lbl.tone === "brass"
                ? "bg-card/92 border-[#C89B3C]/80 text-foreground"
                : lbl.tone === "terracotta"
                ? "bg-card/88 border-[#D95D39]/60 text-foreground"
                : "bg-card/80 border-border text-muted-foreground"
            }`}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  lbl.tone === "brass"
                    ? "bg-[#C89B3C]"
                    : lbl.tone === "terracotta"
                    ? "bg-[#D95D39]"
                    : "bg-muted-foreground"
                }`}
              />
              <span className="text-[10px] font-semibold leading-tight truncate">{lbl.name}</span>
            </div>
            <div className="text-[9px] font-mono text-muted-foreground leading-tight mt-0.5 truncate">
              {lbl.badge}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
