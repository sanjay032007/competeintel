"use client"

import React, { useEffect, useRef } from "react"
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
  RingGeometry,
  Mesh,
  Color,
  Group
} from "three"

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

export function RadarScanner3D() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let isDisposed = false
    let animationFrameId: number | null = null

    const primaryColor = new Color(resolveCssColor("--primary", "#c45a33"))
    const borderColor = new Color(resolveCssColor("--border", "#dcdcdc"))
    const mutedColor = new Color(resolveCssColor("--muted-foreground", "#7a7a7a"))

    const width = 160
    const height = 160

    const scene = new Scene()
    const camera = new PerspectiveCamera(42, 1, 0.1, 100)
    camera.position.set(0, 3.2, 4.4)
    camera.lookAt(0, 0, 0)

    const renderer = new WebGLRenderer({ alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    const radarGroup = new Group()
    scene.add(radarGroup)

    // Concentric Radar Rings
    const ringRadii = [0.6, 1.1, 1.6]
    const ringGeos: BufferGeometry[] = []
    const ringMats: LineBasicMaterial[] = []

    ringRadii.forEach((r) => {
      const segs = 48
      const pts: number[] = []
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2
        pts.push(Math.cos(theta) * r, 0, Math.sin(theta) * r)
      }
      const geo = new BufferGeometry()
      geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3))
      ringGeos.push(geo)

      const mat = new LineBasicMaterial({
        color: borderColor,
        transparent: true,
        opacity: 0.35
      })
      ringMats.push(mat)
      radarGroup.add(new LineSegments(geo, mat))
    })

    // Crosshair Lines
    const crossGeo = new BufferGeometry()
    crossGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([
        -1.7, 0, 0,  1.7, 0, 0,
        0, 0, -1.7,  0, 0, 1.7
      ]), 3)
    )
    const crossMat = new LineBasicMaterial({
      color: borderColor,
      transparent: true,
      opacity: 0.25
    })
    radarGroup.add(new LineSegments(crossGeo, crossMat))

    // Center Core Beacon
    const centerGeo = new SphereGeometry(0.1, 16, 16)
    const centerMat = new MeshBasicMaterial({ color: primaryColor })
    const centerMesh = new Mesh(centerGeo, centerMat)
    radarGroup.add(centerMesh)

    // Rotating 3D Scanner Beam Line
    const beamGeo = new BufferGeometry()
    beamGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([0, 0.02, 0,  1.6, 0.02, 0]), 3)
    )
    const beamMat = new LineBasicMaterial({
      color: primaryColor,
      transparent: true,
      opacity: 0.85
    })
    const beamLine = new LineSegments(beamGeo, beamMat)
    radarGroup.add(beamLine)

    // Expanding Radar Ping Wave
    const waveGeo = new RingGeometry(0.96, 1.0, 32)
    waveGeo.rotateX(-Math.PI / 2)
    const waveMat = new MeshBasicMaterial({
      color: primaryColor,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
    const waveMesh = new Mesh(waveGeo, waveMat)
    radarGroup.add(waveMesh)

    // Competitor Signal Blips in 3D Space
    const blipGeo = new SphereGeometry(0.06, 8, 8)
    const blipMat = new MeshBasicMaterial({ color: mutedColor })
    const blips: Mesh[] = []
    const blipPositions = [
      { r: 0.85, a: 0.7, y: 0.08 },
      { r: 1.35, a: 2.2, y: -0.06 },
      { r: 1.45, a: 4.1, y: 0.12 },
      { r: 0.95, a: 5.4, y: -0.04 }
    ]

    blipPositions.forEach((pos) => {
      const bMesh = new Mesh(blipGeo, blipMat)
      bMesh.position.set(
        Math.cos(pos.a) * pos.r,
        pos.y,
        Math.sin(pos.a) * pos.r
      )
      radarGroup.add(bMesh)
      blips.push(bMesh)
    })

    let lastTime = performance.now()
    let waveProgress = 0

    const render = (time: number) => {
      if (isDisposed) return
      const delta = Math.min((time - lastTime) / 1000, 0.1)
      lastTime = time

      // Smooth radar rotation & gentle tilt oscillation
      beamLine.rotation.y -= 2.4 * delta
      radarGroup.rotation.y += 0.3 * delta

      // Expanding wave ping
      waveProgress += delta * 0.5
      if (waveProgress > 1) waveProgress = 0
      const scale = waveProgress * 1.7
      waveMesh.scale.set(scale, scale, scale)
      waveMat.opacity = Math.sin(waveProgress * Math.PI) * 0.45

      // Floating blips subtle vertical bounce
      blips.forEach((blip, i) => {
        blip.position.y = blipPositions[i].y + Math.sin(time * 0.003 + i) * 0.03
      })

      renderer.render(scene, camera)
      animationFrameId = requestAnimationFrame(render)
    }

    animationFrameId = requestAnimationFrame(render)

    return () => {
      isDisposed = true
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }

      centerGeo.dispose()
      crossGeo.dispose()
      beamGeo.dispose()
      waveGeo.dispose()
      blipGeo.dispose()
      ringGeos.forEach((g) => g.dispose())

      centerMat.dispose()
      crossMat.dispose()
      beamMat.dispose()
      waveMat.dispose()
      blipMat.dispose()
      ringMats.forEach((m) => m.dispose())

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
      className="w-40 h-40 mx-auto flex items-center justify-center relative select-none pointer-events-none"
    />
  )
}
