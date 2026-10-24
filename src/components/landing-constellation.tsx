"use client"

import React, { useEffect, useRef, useState } from "react"
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  BufferGeometry,
  BufferAttribute,
  LineSegments,
  LineBasicMaterial,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  RingGeometry,
  Points,
  PointsMaterial,
  Mesh,
  Color,
  Raycaster,
  Vector2,
  Vector3,
  Group
} from "three"
import { CENTER_NODE, CONSTELLATION_NODES, ConstellationNode } from "@/lib/constellation-data"

function resolveCssColor(varName: string, fallback: string): string {
  if (typeof window === "undefined" || !document.body) return fallback
  try {
    const testEl = document.createElement("div")
    testEl.style.position = "absolute"
    testEl.style.left = "-9999px"
    testEl.style.color = `var(${varName})`
    document.body.appendChild(testEl)
    const computed = getComputedStyle(testEl).color
    document.body.removeChild(testEl)

    if (!computed) return fallback

    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return fallback
    ctx.fillStyle = computed
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return `rgb(${r}, ${g}, ${b})`
  } catch {
    return fallback
  }
}

interface LandingConstellationProps {
  onSelectNode?: (name: string) => void
  highlightQuery?: string
}

export function LandingConstellation({ onSelectNode, highlightQuery }: LandingConstellationProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onSelectNodeRef = useRef(onSelectNode)
  const highlightQueryRef = useRef(highlightQuery)

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode
  }, [onSelectNode])

  useEffect(() => {
    highlightQueryRef.current = highlightQuery
  }, [highlightQuery])

  const [hoveredNode, setHoveredNode] = useState<ConstellationNode | null>(null)
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let isDisposed = false
    let animationFrameId: number | null = null
    let isIntersecting = true
    let isVisible = true

    // 1. Setup Theme Colors
    const getColors = () => {
      const primaryRgb = resolveCssColor("--primary", "#c45a33")
      const borderRgb = resolveCssColor("--border", "#dcdcdc")
      const mutedRgb = resolveCssColor("--muted-foreground", "#7a7a7a")
      return {
        primary: new Color(primaryRgb),
        border: new Color(borderRgb),
        muted: new Color(mutedRgb)
      }
    }

    let colors = getColors()

    // 2. Scene, Camera, Renderer
    const width = container.clientWidth || 800
    const height = container.clientHeight || 460

    const scene = new Scene()
    const camera = new PerspectiveCamera(39, width / height, 0.1, 100)
    camera.position.set(0, 2.65, 4.5)
    camera.lookAt(0, -0.30, 0.35)

    const renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance"
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    // 3. Constellation Hierarchy
    const rootGroup = new Group()
    scene.add(rootGroup)

    // A. 3D Concentric Radar Rings & Crosshairs on Ground Plane
    const radarGroup = new Group()
    rootGroup.add(radarGroup)

    const radarRadii = [0.95, 1.70, 2.45]
    const radarMaterials: LineBasicMaterial[] = []
    const radarGeometries: BufferGeometry[] = []

    radarRadii.forEach((r) => {
      const ringSegments = 64
      const pts: number[] = []
      for (let i = 0; i <= ringSegments; i++) {
        const theta = (i / ringSegments) * Math.PI * 2
        pts.push(Math.cos(theta) * r, 0, Math.sin(theta) * r)
      }
      const geo = new BufferGeometry()
      geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3))
      radarGeometries.push(geo)

      const mat = new LineBasicMaterial({
        color: colors.border,
        transparent: true,
        opacity: 0.20
      })
      radarMaterials.push(mat)
      const ringLine = new LineSegments(geo, mat)
      radarGroup.add(ringLine)
    })

    // Ground plane crosshair lines
    const crosshairGeo = new BufferGeometry()
    const crosshairCoords = new Float32Array([
      -2.65, 0, 0,   2.65, 0, 0,
      0, 0, -2.65,   0, 0, 2.65
    ])
    crosshairGeo.setAttribute("position", new BufferAttribute(crosshairCoords, 3))
    const crosshairMat = new LineBasicMaterial({
      color: colors.border,
      transparent: true,
      opacity: 0.15
    })
    const crosshairLine = new LineSegments(crosshairGeo, crosshairMat)
    radarGroup.add(crosshairLine)

    // Ground plane rotating sweep line
    const sweepGeo = new BufferGeometry()
    const sweepCoords = new Float32Array([0, 0, 0, 2.45, 0, 0])
    sweepGeo.setAttribute("position", new BufferAttribute(sweepCoords, 3))
    const sweepMat = new LineBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.32
    })
    const sweepLine = new LineSegments(sweepGeo, sweepMat)
    radarGroup.add(sweepLine)

    // B. Expanding Active Radar Pulse Ring
    const pulseRingGeo = new RingGeometry(0.98, 1.0, 48)
    pulseRingGeo.rotateX(-Math.PI / 2) // lay flat on ground
    const pulseRingMat = new MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
    const pulseRingMesh = new Mesh(pulseRingGeo, pulseRingMat)
    rootGroup.add(pulseRingMesh)

    // B2. Interactive Tactile Click Shockwave Mesh
    const shockwaveGeo = new RingGeometry(0.06, 0.10, 48)
    shockwaveGeo.rotateX(-Math.PI / 2)
    const shockwaveMat = new MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
    const shockwaveMesh = new Mesh(shockwaveGeo, shockwaveMat)
    shockwaveMesh.visible = false
    rootGroup.add(shockwaveMesh)
    let shockwaveProgress = 1.0

    const triggerShockwave = (x: number, z: number) => {
      shockwaveMesh.position.set(x, 0.02, z)
      shockwaveMesh.scale.set(1, 1, 1)
      shockwaveMat.opacity = 0.95
      shockwaveMesh.visible = true
      shockwaveProgress = 0
    }

    // C. Center Node (Your Business) & Dual-Axis Orbital Gimbal
    const centerGroup = new Group()
    rootGroup.add(centerGroup)

    // Core Sphere
    const centerGeo = new SphereGeometry(0.28, 28, 28)
    const centerMat = new MeshBasicMaterial({ color: colors.primary })
    const centerMesh = new Mesh(centerGeo, centerMat)
    centerGroup.add(centerMesh)

    // Aura atmosphere around core sphere
    const auraGeo = new SphereGeometry(0.36, 24, 24)
    const auraMat = new MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    })
    const auraMesh = new Mesh(auraGeo, auraMat)
    centerGroup.add(auraMesh)

    // Gimbal Ring 1
    const gimbalGeo1 = new TorusGeometry(0.46, 0.013, 8, 48)
    const gimbalMat1 = new MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.65
    })
    const gimbalMesh1 = new Mesh(gimbalGeo1, gimbalMat1)
    gimbalMesh1.rotation.x = Math.PI / 3
    centerGroup.add(gimbalMesh1)

    // Gimbal Ring 2
    const gimbalGeo2 = new TorusGeometry(0.55, 0.011, 8, 48)
    const gimbalMat2 = new MeshBasicMaterial({
      color: colors.muted,
      transparent: true,
      opacity: 0.42
    })
    const gimbalMesh2 = new Mesh(gimbalGeo2, gimbalMat2)
    gimbalMesh2.rotation.y = Math.PI / 4
    gimbalMesh2.rotation.z = Math.PI / 6
    centerGroup.add(gimbalMesh2)

    // Center Node Hit Sphere
    const hitGeo = new SphereGeometry(0.34, 8, 8)
    const hitMat = new MeshBasicMaterial({ visible: false })
    const centerHitMesh = new Mesh(hitGeo, hitMat)
    centerHitMesh.userData = { isCenter: true, node: CENTER_NODE }
    centerGroup.add(centerHitMesh)

    // D. Volumetric Ambient Data Particles
    const particleCount = 120
    const particlePositions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      const radius = 0.5 + Math.random() * 2.1
      const angle = Math.random() * Math.PI * 2
      const ySpread = (Math.random() - 0.5) * 1.4
      particlePositions[i * 3] = Math.cos(angle) * radius
      particlePositions[i * 3 + 1] = ySpread
      particlePositions[i * 3 + 2] = Math.sin(angle) * radius
    }
    const particleGeo = new BufferGeometry()
    particleGeo.setAttribute("position", new BufferAttribute(particlePositions, 3))
    const particleMat = new PointsMaterial({
      color: colors.muted,
      size: 0.045,
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    })
    const particleCloud = new Points(particleGeo, particleMat)
    rootGroup.add(particleCloud)

    // E. Competitor Nodes
    const solidGeo = new SphereGeometry(0.14, 20, 20)
    const hollowGeo = new TorusGeometry(0.13, 0.024, 8, 32)
    
    // Dashed circle for unreachable
    const dashSegments: number[] = []
    const dashCount = 8
    const dashRadius = 0.135
    for (let i = 0; i < dashCount; i++) {
      const a1 = (i * 2 * Math.PI) / dashCount
      const a2 = ((i + 0.55) * 2 * Math.PI) / dashCount
      dashSegments.push(dashRadius * Math.cos(a1), dashRadius * Math.sin(a1), 0)
      dashSegments.push(dashRadius * Math.cos(a2), dashRadius * Math.sin(a2), 0)
    }
    const dashedGeo = new BufferGeometry()
    dashedGeo.setAttribute("position", new BufferAttribute(new Float32Array(dashSegments), 3))

    const nodeMaterials: (MeshBasicMaterial | LineBasicMaterial)[] = []
    const billboardMeshes: (Mesh | LineSegments)[] = []
    const hitMeshes: Mesh[] = [centerHitMesh]
    const competitorAnchors: Group[] = []

    CONSTELLATION_NODES.forEach((node) => {
      const nodeAnchor = new Group()
      nodeAnchor.position.set(node.x, node.y, node.z)

      let visualMesh: Mesh | LineSegments

      if (node.status === "complete") {
        const mat = new MeshBasicMaterial({ color: new Color("#10b981") }) // Emerald active
        nodeMaterials.push(mat)
        visualMesh = new Mesh(solidGeo, mat)

        // Subtle glow aura ring around active competitors
        const ringGeo = new RingGeometry(0.18, 0.20, 24)
        const ringMat = new MeshBasicMaterial({
          color: new Color("#10b981"),
          transparent: true,
          opacity: 0.35,
          side: 2
        })
        nodeMaterials.push(ringMat)
        const ringMesh = new Mesh(ringGeo, ringMat)
        billboardMeshes.push(ringMesh)
        nodeAnchor.add(ringMesh)
      } else if (node.status === "limited") {
        const mat = new MeshBasicMaterial({ color: new Color("#f59e0b") }) // Amber limited
        nodeMaterials.push(mat)
        visualMesh = new Mesh(hollowGeo, mat)
        billboardMeshes.push(visualMesh)
      } else {
        const mat = new LineBasicMaterial({ color: colors.border, linewidth: 1 })
        nodeMaterials.push(mat)
        visualMesh = new LineSegments(dashedGeo, mat)
        billboardMeshes.push(visualMesh)
      }

      nodeAnchor.add(visualMesh)

      // Invisible generous hit mesh
      const hitMesh = new Mesh(hitGeo, hitMat)
      hitMesh.position.set(node.x, node.y, node.z)
      hitMesh.userData = { isCenter: false, node, index: node.id }
      hitMeshes.push(hitMesh)
      rootGroup.add(hitMesh)

      rootGroup.add(nodeAnchor)
      competitorAnchors.push(nodeAnchor)
    })

    // F. Target Lock Reticle for Hovered Node
    const reticleGeo = new TorusGeometry(0.24, 0.014, 6, 32)
    const reticleMat = new MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.8,
      depthWrite: false
    })
    const reticleMesh = new Mesh(reticleGeo, reticleMat)
    reticleMesh.visible = false
    rootGroup.add(reticleMesh)
    billboardMeshes.push(reticleMesh)

    // G. Connecting Line Segments (Center-to-node & Node-to-nearest)
    const linePositions: number[] = []
    CONSTELLATION_NODES.forEach((node) => {
      linePositions.push(0, 0, 0)
      linePositions.push(node.x, node.y, node.z)

      const nearest = CONSTELLATION_NODES[node.nearestIndex]
      if (nearest) {
        linePositions.push(node.x, node.y, node.z)
        linePositions.push(nearest.x, nearest.y, nearest.z)
      }
    })

    const lineGeo = new BufferGeometry()
    lineGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(linePositions), 3)
    )
    const lineMat = new LineBasicMaterial({
      color: colors.border,
      transparent: true,
      opacity: 0.45
    })
    const baseLines = new LineSegments(lineGeo, lineMat)
    rootGroup.add(baseLines)

    // Highlight Lines for hovered node
    const highlightGeo = new BufferGeometry()
    const highlightPositions = new Float32Array(12)
    highlightGeo.setAttribute("position", new BufferAttribute(highlightPositions, 3))
    const highlightMat = new LineBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.95
    })
    const highlightLines = new LineSegments(highlightGeo, highlightMat)
    highlightLines.visible = false
    rootGroup.add(highlightLines)

    // H. Traveling Real-Time Data Packet Pulses
    const beamPulseCount = CONSTELLATION_NODES.length
    const beamPulsePositions = new Float32Array(beamPulseCount * 3)
    const beamPulseGeo = new BufferGeometry()
    beamPulseGeo.setAttribute(
      "position",
      new BufferAttribute(beamPulsePositions, 3)
    )
    const beamPulseMat = new PointsMaterial({
      color: colors.primary,
      size: 0.08,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    })
    const beamPulses = new Points(beamPulseGeo, beamPulseMat)
    rootGroup.add(beamPulses)
    let beamProgress = 0

    // 4. Raycasting & Interactive Orbit Drag State
    const raycaster = new Raycaster()
    const mouseNdc = new Vector2(-999, -999)

    let hoveredNodeIdx: number | null = null
    let isCenterHovered = false

    // Damped Orbit Drag Variables
    let isPointerDown = false
    let previousPointerX = 0
    let previousPointerY = 0
    let dragVelocityX = 0
    let dragVelocityY = 0
    let manualRotY = 0
    let manualRotX = 0

    let targetTiltX = 0
    let targetTiltZ = 0
    let currentTiltX = 0
    let currentTiltZ = 0
    let startPointerX = 0
    let startPointerY = 0

    const handlePointerDown = (e: PointerEvent) => {
      isPointerDown = true
      setIsDragging(true)
      startPointerX = e.clientX
      startPointerY = e.clientY
      previousPointerX = e.clientX
      previousPointerY = e.clientY
      dragVelocityX = 0
      dragVelocityY = 0

      // Trigger interactive shockwave on pointer down
      raycaster.setFromCamera(mouseNdc, camera)
      const hits = raycaster.intersectObjects(hitMeshes, false)
      if (hits.length > 0) {
        triggerShockwave(hits[0].point.x, hits[0].point.z)
      } else {
        triggerShockwave(0, 0)
      }
    }

    const handlePointerUp = (e: PointerEvent) => {
      if (isPointerDown) {
        const moveDist = Math.hypot(e.clientX - startPointerX, e.clientY - startPointerY)
        if (moveDist < 7 && hoveredNode && !hoveredNode.isCenter) {
          onSelectNodeRef.current?.(hoveredNode.name)
        }
      }
      isPointerDown = false
      setIsDragging(false)
    }

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      mouseNdc.set(x, y)

      setMousePos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      })

      if (isPointerDown) {
        const deltaX = e.clientX - previousPointerX
        const deltaY = e.clientY - previousPointerY
        previousPointerX = e.clientX
        previousPointerY = e.clientY

        dragVelocityX = deltaX * 0.005
        dragVelocityY = deltaY * 0.003
        manualRotY += dragVelocityX
        manualRotX = Math.max(-0.4, Math.min(0.4, manualRotX + dragVelocityY))
      } else {
        // Subtle Parallax target (max ~4 degrees)
        targetTiltX = (y * 4 * Math.PI) / 180
        targetTiltZ = (-x * 4 * Math.PI) / 180
      }
    }

    const handlePointerLeave = () => {
      mouseNdc.set(-999, -999)
      isPointerDown = false
      setIsDragging(false)
      targetTiltX = 0
      targetTiltZ = 0
      setHoveredNode(null)
      setMousePos(null)
      if (hoveredNodeIdx !== null) {
        nodeMaterials[hoveredNodeIdx].color.copy(colors.muted)
        hoveredNodeIdx = null
      }
      isCenterHovered = false
      highlightLines.visible = false
      reticleMesh.visible = false
    }

    const domEl = renderer.domElement
    domEl.addEventListener("pointerdown", handlePointerDown)
    window.addEventListener("pointerup", handlePointerUp)
    domEl.addEventListener("pointermove", handlePointerMove)
    domEl.addEventListener("pointerleave", handlePointerLeave)

    // Scroll listener for 3D parallax
    let currentScrollY = typeof window !== "undefined" ? window.scrollY : 0
    const handleScroll = () => {
      currentScrollY = window.scrollY
    }
    window.addEventListener("scroll", handleScroll, { passive: true })

    // 5. Parallax & Animation Loop
    const rotationSpeed = (2 * Math.PI) / 110 // ~1 turn per 110s
    let lastTime = performance.now()
    let pulseProgress = 0
    let sweepAngle = 0

    const renderLoop = (time: number) => {
      if (isDisposed) return

      if (isIntersecting && isVisible) {
        const delta = Math.min((time - lastTime) / 1000, 0.1)
        lastTime = time

        // Fluid interactive camera tracking & scroll-tied perspective
        const scrollProgress = Math.min(Math.max(currentScrollY / 550, 0), 1)
        const targetCamX = isPointerDown ? 0 : (mouseNdc.x > -500 ? mouseNdc.x * 0.42 : 0)
        const targetCamY = 2.65 - (isPointerDown ? 0 : (mouseNdc.y > -500 ? mouseNdc.y * 0.22 : 0)) + scrollProgress * 0.5
        camera.position.x += (targetCamX - camera.position.x) * 0.08
        camera.position.y += (targetCamY - camera.position.y) * 0.08
        camera.position.z = 4.5 - scrollProgress * 0.4
        camera.lookAt(0, -0.30 + scrollProgress * 0.15, 0.35)
        rootGroup.position.y = -scrollProgress * 0.25

        // Shockwave ripple expansion on click
        if (shockwaveProgress < 1.0) {
          shockwaveProgress += delta * 2.2
          const sc = 1.0 + shockwaveProgress * 3.4
          shockwaveMesh.scale.set(sc, sc, sc)
          shockwaveMat.opacity = Math.max(0, (1 - shockwaveProgress) * 0.85)
          if (shockwaveProgress >= 1.0) {
            shockwaveMesh.visible = false
          }
        }

        // Active search query 3D node matching
        const activeQuery = (highlightQueryRef.current || "").trim().toLowerCase()
        let queryMatchedIdx: number | null = null
        if (activeQuery.length >= 2) {
          const found = CONSTELLATION_NODES.findIndex((n) =>
            n.name.toLowerCase().includes(activeQuery)
          )
          if (found !== -1) {
            queryMatchedIdx = found
          }
        }

        // Inertial damping on manual drag rotation
        if (!isPointerDown) {
          dragVelocityX *= 0.94
          dragVelocityY *= 0.94
          manualRotY += dragVelocityX
          manualRotX += dragVelocityY
          manualRotX *= 0.98
        }

        // Slow ambient rotation + user orbit drag
        manualRotY += rotationSpeed * delta
        rootGroup.rotation.y = manualRotY

        // Smooth parallax on X and Z (with scroll-tied tilt elevation)
        currentTiltX += (targetTiltX + manualRotX + scrollProgress * 0.22 - currentTiltX) * 0.06
        currentTiltZ += (targetTiltZ - currentTiltZ) * 0.06
        rootGroup.rotation.x = currentTiltX
        rootGroup.rotation.z = currentTiltZ

        // Center Node & Orbital Gimbal Rings spinning
        const isCenterActive = isCenterHovered || (activeQuery.length >= 2 && CENTER_NODE.name.toLowerCase().includes(activeQuery))
        const gimbalSpeedMult = isCenterActive ? 2.8 : 1.0
        gimbalMesh1.rotation.z += 0.45 * delta * gimbalSpeedMult
        gimbalMesh2.rotation.x -= 0.35 * delta * gimbalSpeedMult
        const targetAuraOpacity = isCenterActive ? 0.38 : 0.16
        auraMat.opacity += (targetAuraOpacity - auraMat.opacity) * 0.1

        // Rotating Radar Scan Line
        sweepAngle += delta * 0.65
        const sweepX = Math.cos(sweepAngle) * 2.45
        const sweepZ = Math.sin(sweepAngle) * 2.45
        const sweepArr = sweepGeo.attributes.position.array as Float32Array
        sweepArr[3] = sweepX
        sweepArr[5] = sweepZ
        sweepGeo.attributes.position.needsUpdate = true

        // Radar Sweep Ping Detection on Competitor Nodes
        const normalizedSweep = ((sweepAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        CONSTELLATION_NODES.forEach((node, idx) => {
          if (idx !== hoveredNodeIdx && node.theta !== undefined) {
            const nodeTheta = ((node.theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
            const diff = Math.abs(normalizedSweep - nodeTheta)
            const angularDist = Math.min(diff, Math.PI * 2 - diff)
            if (angularDist < 0.28) {
              const pingIntensity = 1 - angularDist / 0.28
              nodeMaterials[idx].color.lerpColors(colors.muted, colors.primary, pingIntensity * 0.75)
            } else {
              nodeMaterials[idx].color.copy(colors.muted)
            }
          }
        })

        // Active Radar Pulse Wave Expansion along the ground plane
        pulseProgress += delta * 0.28 // loops every ~3.5s
        if (pulseProgress > 1) pulseProgress = 0
        const pulseScale = pulseProgress * 2.45
        pulseRingMesh.scale.set(pulseScale, pulseScale, pulseScale)
        pulseRingMat.opacity = Math.sin(pulseProgress * Math.PI) * 0.38

        // Traveling Real-Time Data Pulses from Center to Competitors
        beamProgress = (beamProgress + delta * 0.42) % 1
        const bpAttr = beamPulseGeo.attributes.position as BufferAttribute
        const bpArr = bpAttr.array as Float32Array
        CONSTELLATION_NODES.forEach((node, idx) => {
          const t = (beamProgress + idx * (1 / beamPulseCount)) % 1
          bpArr[idx * 3] = node.x * t
          bpArr[idx * 3 + 1] = node.y * t
          bpArr[idx * 3 + 2] = node.z * t
        })
        bpAttr.needsUpdate = true

        // Reticle spin
        if (reticleMesh.visible) {
          reticleMesh.rotation.z += 1.8 * delta
        }

        // Orient billboard meshes towards camera
        billboardMeshes.forEach((mesh) => {
          mesh.quaternion.copy(camera.quaternion)
        })

        // Raycasting for node hover
        raycaster.setFromCamera(mouseNdc, camera)
        const intersects = raycaster.intersectObjects(hitMeshes, false)

        if (intersects.length > 0 && !isPointerDown) {
          const hit = intersects[0]
          const isCenter = hit.object.userData.isCenter
          if (isCenter) {
            if (!isCenterHovered) {
              isCenterHovered = true
              setHoveredNode(CENTER_NODE)
              if (hoveredNodeIdx !== null) {
                nodeMaterials[hoveredNodeIdx].color.copy(colors.muted)
                hoveredNodeIdx = null
              }
              highlightLines.visible = false
              reticleMesh.visible = false
            }
          } else {
            const hitIdx = hit.object.userData.index as number
            if (hoveredNodeIdx !== hitIdx) {
              if (hoveredNodeIdx !== null) {
                nodeMaterials[hoveredNodeIdx].color.copy(colors.muted)
              }
              hoveredNodeIdx = hitIdx
              nodeMaterials[hitIdx].color.copy(colors.primary)

              const n = CONSTELLATION_NODES[hitIdx]
              setHoveredNode(n)
              isCenterHovered = false

              // Position target reticle onto hovered competitor node
              reticleMesh.position.set(n.x, n.y, n.z)
              reticleMesh.visible = true

              // Update highlight lines (center to hit, hit to nearest)
              const nearest = CONSTELLATION_NODES[n.nearestIndex]
              const posAttr = highlightGeo.attributes.position as BufferAttribute
              const arr = posAttr.array as Float32Array

              // Line 1: Center (0,0,0) to node
              arr[0] = 0
              arr[1] = 0
              arr[2] = 0
              arr[3] = n.x
              arr[4] = n.y
              arr[5] = n.z

              // Line 2: Node to nearest neighbor
              arr[6] = n.x
              arr[7] = n.y
              arr[8] = n.z
              arr[9] = nearest ? nearest.x : 0
              arr[10] = nearest ? nearest.y : 0
              arr[11] = nearest ? nearest.z : 0

              posAttr.needsUpdate = true
              highlightLines.visible = true
            }
          }
        } else if (!isPointerDown) {
          if (hoveredNodeIdx !== null) {
            nodeMaterials[hoveredNodeIdx].color.copy(colors.muted)
            hoveredNodeIdx = null
          }
          if (isCenterHovered) {
            isCenterHovered = false
          }

          // If query matches a competitor node, highlight it in 3D
          if (queryMatchedIdx !== null) {
            const n = CONSTELLATION_NODES[queryMatchedIdx]
            reticleMesh.position.set(n.x, n.y, n.z)
            reticleMesh.visible = true
            nodeMaterials[queryMatchedIdx].color.copy(colors.primary)

            const nearest = CONSTELLATION_NODES[n.nearestIndex]
            const posAttr = highlightGeo.attributes.position as BufferAttribute
            const arr = posAttr.array as Float32Array
            arr[0] = 0; arr[1] = 0; arr[2] = 0
            arr[3] = n.x; arr[4] = n.y; arr[5] = n.z
            arr[6] = n.x; arr[7] = n.y; arr[8] = n.z
            arr[9] = nearest ? nearest.x : 0
            arr[10] = nearest ? nearest.y : 0
            arr[11] = nearest ? nearest.z : 0
            posAttr.needsUpdate = true
            highlightLines.visible = true
          } else {
            if (highlightLines.visible) {
              highlightLines.visible = false
            }
            if (reticleMesh.visible) {
              reticleMesh.visible = false
            }
          }
          setHoveredNode(null)
        }

        // Tactile scale bounce on hovered or query-matched nodes
        CONSTELLATION_NODES.forEach((_, idx) => {
          const isTarget = idx === hoveredNodeIdx || (queryMatchedIdx === idx && hoveredNodeIdx === null)
          const targetScale = isTarget ? 1.35 : 1.0
          competitorAnchors[idx].scale.lerp(new Vector3(targetScale, targetScale, targetScale), 0.14)
        })

        renderer.render(scene, camera)
      }

      animationFrameId = requestAnimationFrame(renderLoop)
    }

    animationFrameId = requestAnimationFrame(renderLoop)

    // 6. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newW = entry.contentRect.width
        const newH = entry.contentRect.height
        if (newW > 0 && newH > 0) {
          camera.aspect = newW / newH
          camera.updateProjectionMatrix()
          renderer.setSize(newW, newH)
        }
      }
    })
    resizeObserver.observe(container)

    // 7. Intersection Observer
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isIntersecting = entry.isIntersecting
        }
      },
      { threshold: 0.05 }
    )
    intersectionObserver.observe(container)

    // 8. Visibility Change
    const handleVisibilityChange = () => {
      isVisible = !document.hidden
      if (isVisible) {
        lastTime = performance.now()
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    // 9. Theme Mutation Observer
    const themeObserver = new MutationObserver(() => {
      colors = getColors()
      centerMat.color.copy(colors.primary)
      gimbalMat1.color.copy(colors.primary)
      gimbalMat2.color.copy(colors.muted)
      lineMat.color.copy(colors.border)
      highlightMat.color.copy(colors.primary)
      particleMat.color.copy(colors.muted)
      pulseRingMat.color.copy(colors.primary)
      beamPulseMat.color.copy(colors.primary)
      reticleMat.color.copy(colors.primary)
      crosshairMat.color.copy(colors.border)
      sweepMat.color.copy(colors.primary)
      auraMat.color.copy(colors.primary)
      radarMaterials.forEach((m) => m.color.copy(colors.border))

      nodeMaterials.forEach((mat, idx) => {
        if (idx !== hoveredNodeIdx) {
          mat.color.copy(colors.muted)
        } else {
          mat.color.copy(colors.primary)
        }
      })
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"]
    })

    // 10. Cleanup & Full Disposal
    return () => {
      isDisposed = true
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }

      domEl.removeEventListener("pointerdown", handlePointerDown)
      window.removeEventListener("pointerup", handlePointerUp)
      domEl.removeEventListener("pointermove", handlePointerMove)
      domEl.removeEventListener("pointerleave", handlePointerLeave)
      window.removeEventListener("scroll", handleScroll)
      document.removeEventListener("visibilitychange", handleVisibilityChange)

      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      themeObserver.disconnect()

      // Geometries disposal
      centerGeo.dispose()
      auraGeo.dispose()
      hitGeo.dispose()
      gimbalGeo1.dispose()
      gimbalGeo2.dispose()
      solidGeo.dispose()
      hollowGeo.dispose()
      dashedGeo.dispose()
      pulseRingGeo.dispose()
      shockwaveGeo.dispose()
      beamPulseGeo.dispose()
      beamPulseMat.dispose()
      particleGeo.dispose()
      reticleGeo.dispose()
      lineGeo.dispose()
      highlightGeo.dispose()
      crosshairGeo.dispose()
      sweepGeo.dispose()
      radarGeometries.forEach((g) => g.dispose())

      // Materials disposal
      centerMat.dispose()
      auraMat.dispose()
      hitMat.dispose()
      gimbalMat1.dispose()
      gimbalMat2.dispose()
      lineMat.dispose()
      highlightMat.dispose()
      pulseRingMat.dispose()
      shockwaveMat.dispose()
      particleMat.dispose()
      sweepMat.dispose()
      reticleMat.dispose()
      crosshairMat.dispose()
      radarMaterials.forEach((m) => m.dispose())
      nodeMaterials.forEach((m) => m.dispose())

      // WebGL Renderer disposal
      renderer.dispose()
      renderer.forceContextLoss()
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      tabIndex={-1}
      className={`relative w-full h-[340px] sm:h-[400px] lg:h-[450px] xl:h-[480px] flex items-center justify-center overflow-hidden select-none outline-none transition-cursor duration-150 ${
        isDragging ? "cursor-grabbing" : hoveredNode ? "cursor-pointer" : "cursor-grab"
      }`}
    >
      {/* Floating Hover Label - Clean tooltip with company name and detail, no labeling */}
      {hoveredNode && mousePos && !isDragging && (
        <div
          className="absolute z-20 pointer-events-none transform -translate-x-1/2 -translate-y-full pb-3 text-xs animate-scale-in"
          style={{
            left: `${mousePos.x}px`,
            top: `${mousePos.y}px`
          }}
        >
          <div className="p-0.5 rounded-xl bg-muted/50 border border-border/80 shadow-lg backdrop-blur-md">
            <div className="px-3 py-1.5 rounded-[calc(0.75rem-2px)] bg-card/95 border border-border/50 backdrop-blur-sm text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] text-[11px] font-medium whitespace-nowrap space-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <span className={hoveredNode.isCenter ? "text-primary font-semibold" : "font-semibold text-foreground"}>
                  {hoveredNode.name}
                </span>
                {!hoveredNode.isCenter && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-medium">
                    Analyze ↗
                  </span>
                )}
              </div>
              <div className="text-muted-foreground font-normal text-[10px]">
                {hoveredNode.detail}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

