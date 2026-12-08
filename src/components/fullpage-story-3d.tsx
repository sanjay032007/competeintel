"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

function computeTerrainHeight(x: number, z: number): number {
  const d1 = (x + 2.2) ** 2 + (z + 0.8) ** 2
  const peak1 = 1.65 * Math.exp(-d1 * 0.45)

  const d2 = (x - 2.3) ** 2 + (z - 0.5) ** 2
  const peak2 = 1.35 * Math.exp(-d2 * 0.5)

  const d3 = (x - 0.2) ** 2 + (z + 2.0) ** 2
  const ridge = 0.95 * Math.exp(-d3 * 0.42)

  const wave = 0.07 * Math.sin(x * 1.15) * Math.cos(z * 1.15)
  const valleyDist = Math.abs(x - 0.14 * z)
  const valleyCarve = -0.28 * Math.exp(-(valleyDist ** 2) * 1.7)

  return peak1 + peak2 + ridge + wave + valleyCarve - 0.15
}

// Fast deterministic 2D value noise + FBM for procedural continental relief
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm(x: number, y: number): number {
  let v = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < 4; i++) {
    v += amp * noise2(x * freq, y * freq)
    freq *= 2.05
    amp *= 0.5
  }
  return v
}

// Approximate continental landmass blobs in equirectangular UV space (u: 0..1 lon, v: 0..1 lat)
const CONTINENT_BLOBS: Array<[number, number, number, number]> = [
  // North America
  [0.21, 0.30, 0.12, 0.14],
  [0.26, 0.38, 0.08, 0.09],
  // South America
  [0.33, 0.62, 0.07, 0.16],
  // Europe
  [0.52, 0.27, 0.08, 0.08],
  // Africa
  [0.54, 0.50, 0.09, 0.17],
  // Asia
  [0.68, 0.29, 0.16, 0.13],
  [0.72, 0.42, 0.09, 0.10],
  // Australia
  [0.84, 0.67, 0.07, 0.08],
]

function createRealisticPlanetTextures(): {
  albedoMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
} {
  const w = 1024
  const h = 512

  const albedoCanvas = document.createElement("canvas")
  albedoCanvas.width = w
  albedoCanvas.height = h
  const aCtx = albedoCanvas.getContext("2d")!

  const bumpCanvas = document.createElement("canvas")
  bumpCanvas.width = w
  bumpCanvas.height = h
  const bCtx = bumpCanvas.getContext("2d")!

  const roughCanvas = document.createElement("canvas")
  roughCanvas.width = w
  roughCanvas.height = h
  const rCtx = roughCanvas.getContext("2d")!

  const aImg = aCtx.createImageData(w, h)
  const bImg = bCtx.createImageData(w, h)
  const rImg = rCtx.createImageData(w, h)

  for (let py = 0; py < h; py++) {
    const v = py / h
    for (let px = 0; px < w; px++) {
      const u = px / w
      const idx = (py * w + px) * 4

      // Continental envelope + organic FBM coastline perturbation
      let mask = 0
      for (let i = 0; i < CONTINENT_BLOBS.length; i++) {
        const [cx, cy, rx, ry] = CONTINENT_BLOBS[i]
        const dx = (u - cx) / rx
        const dy = (v - cy) / ry
        const d2 = dx * dx + dy * dy
        if (d2 < 2.5) {
          mask = Math.max(mask, Math.exp(-d2 * 1.15))
        }
      }

      const detail = fbm(u * 14.0 + 3.1, v * 7.0 + 1.7)
      const elev = mask * 0.72 + detail * 0.48 - 0.44
      const isLand = elev > 0.04
      const coastDist = Math.abs(elev - 0.04)

      if (isLand) {
        // Raised metallic bronze-espresso landmass with warm terracotta mountain ridges
        const ridge = THREE.MathUtils.clamp((elev - 0.04) * 3.2, 0, 1)
        const isCoast = coastDist < 0.028

        if (isCoast) {
          // Luminous burnt-terracotta coastline
          aImg.data[idx] = 217
          aImg.data[idx + 1] = 93
          aImg.data[idx + 2] = 57
        } else {
          aImg.data[idx] = Math.round(38 + ridge * 46)
          aImg.data[idx + 1] = Math.round(30 + ridge * 32)
          aImg.data[idx + 2] = Math.round(25 + ridge * 22)
        }
        aImg.data[idx + 3] = 255

        const bVal = Math.round(135 + ridge * 120)
        bImg.data[idx] = bVal
        bImg.data[idx + 1] = bVal
        bImg.data[idx + 2] = bVal
        bImg.data[idx + 3] = 255

        // Land is matte/textured (higher roughness)
        const rVal = 195
        rImg.data[idx] = rVal
        rImg.data[idx + 1] = rVal
        rImg.data[idx + 2] = rVal
        rImg.data[idx + 3] = 255
      } else {
        // Deep glossy obsidian ocean with subtle bathymetry
        const depth = THREE.MathUtils.clamp(-elev * 2.5, 0, 1)
        aImg.data[idx] = Math.round(16 - depth * 6)
        aImg.data[idx + 1] = Math.round(13 - depth * 5)
        aImg.data[idx + 2] = Math.round(11 - depth * 4)
        aImg.data[idx + 3] = 255

        bImg.data[idx] = 45
        bImg.data[idx + 1] = 45
        bImg.data[idx + 2] = 45
        bImg.data[idx + 3] = 255

        // Ocean has sleek specular sheen (lower roughness)
        const rVal = 78
        rImg.data[idx] = rVal
        rImg.data[idx + 1] = rVal
        rImg.data[idx + 2] = rVal
        rImg.data[idx + 3] = 255
      }
    }
  }

  aCtx.putImageData(aImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)

  const albedoMap = new THREE.CanvasTexture(albedoCanvas)
  albedoMap.colorSpace = THREE.SRGBColorSpace
  albedoMap.anisotropy = 4

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  const roughnessMap = new THREE.CanvasTexture(roughCanvas)

  return { albedoMap, bumpMap, roughnessMap }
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

interface FullpageStory3DProps {
  scrollProgress: number // 0..1 across the ENTIRE page
  orbitProgress?: number // 0..1 across the 4 Circular Cards
}

export function FullpageStory3D({ scrollProgress, orbitProgress = 0 }: FullpageStory3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef(scrollProgress)
  const orbitRef = useRef(orbitProgress)
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    progressRef.current = scrollProgress
  }, [scrollProgress])

  useEffect(() => {
    orbitRef.current = orbitProgress
  }, [orbitProgress])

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

    const width = container.clientWidth || window.innerWidth
    const height = container.clientHeight || window.innerHeight

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x14110f, 0.032)

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100)
    camera.position.set(0, 4.6, 9.2)
    camera.lookAt(0, -0.35, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    container.appendChild(renderer.domElement)

    // Soft natural studio lighting (warm directional key + subtle terracotta rim, no harsh box reflections)
    const ambient = new THREE.AmbientLight(0xf5efe6, 0.52)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55)
    keyLight.position.set(5, 8, 6)
    scene.add(keyLight)

    const terracottaRim = new THREE.DirectionalLight(0xd95d39, 1.15)
    terracottaRim.position.set(-6, 3, -5)
    scene.add(terracottaRim)

    const disposables: Array<{ dispose: () => void }> = []

    // =========================================================
    // 1. SUBTLE ARCHITECTURAL FLOOR GRID (Hero only)
    // =========================================================
    const grid = new THREE.GridHelper(26, 36, 0xc89b3c, 0x26201b)
    grid.position.y = -0.8
    const gridMat = grid.material as THREE.Material
    gridMat.transparent = true
    gridMat.opacity = 0.22
    scene.add(grid)
    disposables.push(grid.geometry, gridMat)

    // =========================================================
    // 2. HERO: SCULPTED MARKET LANDSCAPE TERRAIN (0% -> 13%)
    // =========================================================
    const segs = window.innerWidth < 768 ? 48 : 80
    const terrainGeo = new THREE.PlaneGeometry(11.0, 8.5, segs, segs)
    terrainGeo.rotateX(-Math.PI / 2)

    const posAttr = terrainGeo.attributes.position
    const baseHeights = new Float32Array(posAttr.count)
    const colors = new Float32Array(posAttr.count * 3)

    const colValley = new THREE.Color(0xc89b3c)
    const colBase = new THREE.Color(0x6e2d1b)
    const colPeak = new THREE.Color(0xd95d39)

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      const y = computeTerrainHeight(x, z)
      baseHeights[i] = y
      posAttr.setY(i, y)

      const valleyProximity = Math.exp(-((x - 0.14 * z) ** 2) * 1.7)
      const normY = THREE.MathUtils.clamp((y + 0.3) / 1.7, 0, 1)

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
      roughness: 0.72,
      metalness: 0.15,
      transparent: true,
      opacity: 0.95,
    })
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
    terrainMesh.position.y = -0.78
    scene.add(terrainMesh)

    const contourMat = new THREE.MeshBasicMaterial({
      color: 0xf5efe6,
      wireframe: true,
      transparent: true,
      opacity: 0.06,
    })
    const contourMesh = new THREE.Mesh(terrainGeo, contourMat)
    contourMesh.position.y = -0.77
    scene.add(contourMesh)
    disposables.push(terrainGeo, terrainMat, contourMat)

    // =========================================================
    // 3. CLEAN, REFINED PBR MARKET EARTH GLOBE & ATMOSPHERE
    // =========================================================
    const globeGroup = new THREE.Group()
    globeGroup.position.set(0, 1.25, 0)
    scene.add(globeGroup)

    const { albedoMap, bumpMap, roughnessMap } = createRealisticPlanetTextures()
    disposables.push(albedoMap, bumpMap, roughnessMap)

    const planetGeo = new THREE.SphereGeometry(1.52, 64, 64)
    const planetMat = new THREE.MeshStandardMaterial({
      map: albedoMap,
      bumpMap,
      bumpScale: 0.045,
      roughnessMap,
      roughness: 0.88,
      metalness: 0.18,
      transparent: true,
      opacity: 0,
    })
    const planetMesh = new THREE.Mesh(planetGeo, planetMat)
    globeGroup.add(planetMesh)
    disposables.push(planetGeo, planetMat)

    // Soft GLSL Fresnel Atmospheric Horizon Glow
    const atmosGeo = new THREE.SphereGeometry(1.63, 48, 48)
    const atmosUniforms = {
      uOpacity: { value: 0 },
      uColorInner: { value: new THREE.Color(0xd95d39) },
      uColorOuter: { value: new THREE.Color(0xc89b3c) },
    }
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: atmosUniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColorInner;
        uniform vec3 uColorOuter;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = 1.0 - max(0.0, dot(vNormal, -vViewDir));
          float glow = pow(clamp(rim, 0.0, 1.0), 3.8);
          vec3 col = mix(uColorInner, uColorOuter, rim);
          gl_FragColor = vec4(col, glow * uOpacity * 0.65);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat)
    globeGroup.add(atmosMesh)
    disposables.push(atmosGeo, atmosMat)

    // Single fine brushed-brass orbital ring
    const eqGeo = new THREE.TorusGeometry(1.74, 0.009, 14, 120)
    const eqMat = new THREE.MeshStandardMaterial({
      color: 0xc89b3c,
      roughness: 0.35,
      metalness: 0.75,
      transparent: true,
      opacity: 0,
    })
    const eqRing1 = new THREE.Mesh(eqGeo, eqMat)
    eqRing1.rotation.x = Math.PI / 2 + 0.25
    eqRing1.rotation.y = 0.18
    globeGroup.add(eqRing1)
    disposables.push(eqGeo, eqMat)

    // 4 Clean Global Market Hubs (San Francisco, London, Singapore, Tokyo)
    const hubCoords: Array<[number, number]> = [
      [0.66, -2.13], // San Francisco (Target)
      [0.90, -0.02], // London
      [0.02, 1.81],  // Singapore
      [0.62, 2.44],  // Tokyo
    ]

    const targetNodeMat = new THREE.MeshBasicMaterial({
      color: 0xc89b3c,
      transparent: true,
      opacity: 0,
    })
    const rivalNodeMat = new THREE.MeshBasicMaterial({
      color: 0xd95d39,
      transparent: true,
      opacity: 0,
    })
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5efe6,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xc89b3c,
      transparent: true,
      opacity: 0,
    })
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xf5efe6,
      transparent: true,
      opacity: 0,
    })
    const nodeGeo = new THREE.SphereGeometry(0.05, 16, 16)
    const haloGeo = new THREE.RingGeometry(0.08, 0.105, 24)
    const pulseGeo = new THREE.SphereGeometry(0.036, 12, 12)
    disposables.push(targetNodeMat, rivalNodeMat, haloRingMat, arcMat, pulseMat, nodeGeo, haloGeo, pulseGeo)

    const latLonToVec = (lat: number, lon: number, r: number) =>
      new THREE.Vector3(
        r * Math.cos(lat) * Math.sin(lon),
        r * Math.sin(lat),
        r * Math.cos(lat) * Math.cos(lon)
      )

    const nodeVectors = hubCoords.map(([lat, lon]) => latLonToVec(lat, lon, 1.54))
    const haloMeshes: THREE.Mesh[] = []

    nodeVectors.forEach((pos, idx) => {
      const m = new THREE.Mesh(nodeGeo, idx === 0 ? targetNodeMat : rivalNodeMat)
      m.position.copy(pos)
      globeGroup.add(m)

      const h = new THREE.Mesh(haloGeo, haloRingMat)
      h.position.copy(pos).multiplyScalar(1.015)
      h.lookAt(pos.clone().multiplyScalar(2))
      globeGroup.add(h)
      haloMeshes.push(h)
    })

    // 3 Graceful Geodesic Arcs
    const arcPulses: Array<{ curve: THREE.QuadraticBezierCurve3; orb: THREE.Mesh; offset: number }> = []
    nodeVectors.slice(1).forEach((endPos, idx) => {
      const mid = nodeVectors[0].clone().add(endPos).multiplyScalar(0.5).normalize().multiplyScalar(2.05)
      const curve = new THREE.QuadraticBezierCurve3(nodeVectors[0], mid, endPos)
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.01, 8, false)
      globeGroup.add(new THREE.Mesh(tubeGeo, arcMat))
      disposables.push(tubeGeo)

      const orb = new THREE.Mesh(pulseGeo, pulseMat)
      globeGroup.add(orb)
      arcPulses.push({ curve, orb, offset: idx * 0.33 })
    })

    // Minimal ambient depth motes (140 subtle points)
    const moteCount = window.innerWidth < 768 ? 80 : 140
    const moteGeo = new THREE.BufferGeometry()
    const motePos = new Float32Array(moteCount * 3)
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 16
      motePos[i * 3 + 1] = (Math.random() - 0.3) * 9
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 12
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3))
    const moteMat = new THREE.PointsMaterial({
      color: 0xc89b3c,
      size: 0.03,
      transparent: true,
      opacity: 0,
    })
    const motes = new THREE.Points(moteGeo, moteMat)
    scene.add(motes)
    disposables.push(moteGeo, moteMat)

    // Pointer parallax
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1
      const ny = (e.clientY / window.innerHeight) * 2 - 1
      pointer.targetX = nx * 0.32
      pointer.targetY = ny * 0.18
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true })

    const handleResize = () => {
      if (!container) return
      const w = container.clientWidth || window.innerWidth
      const h = container.clientHeight || window.innerHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener("resize", handleResize)

    let animId = 0
    const startTime = performance.now()

    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
      return t * t * (3 - 2 * t)
    }

    const renderFrame = () => {
      const elapsed = (performance.now() - startTime) * 0.001
      const p = progressRef.current
      const op = orbitRef.current

      if (!reduceMotion) {
        pointer.currentX += (pointer.targetX - pointer.currentX) * 0.05
        pointer.currentY += (pointer.targetY - pointer.currentY) * 0.05
      }

      // 1. Hero Terrain & Floor Grid (fade cleanly as Globe rises)
      const terrainWeight = 1 - smoothstep(0.02, 0.13, p)
      gridMat.opacity = 0.22 * terrainWeight
      terrainMesh.visible = terrainWeight > 0.01
      contourMesh.visible = terrainWeight > 0.01
      if (terrainMesh.visible) {
        terrainMat.opacity = 0.95 * terrainWeight
        contourMat.opacity = 0.06 * terrainWeight
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setY(i, baseHeights[i] * terrainWeight)
        }
        posAttr.needsUpdate = true
      }

      // 2. Realistic Market Globe (11% -> 100% scroll)
      const globeReveal = smoothstep(0.11, 0.24, p)
      globeGroup.visible = globeReveal > 0.01
      moteMat.opacity = 0.35 * globeReveal
      if (globeGroup.visible) {
        planetMat.opacity = globeReveal
        atmosUniforms.uOpacity.value = globeReveal
        eqMat.opacity = 0.6 * globeReveal
        targetNodeMat.opacity = globeReveal
        rivalNodeMat.opacity = 0.92 * globeReveal
        haloRingMat.opacity = 0.55 * globeReveal

        const arcReveal = smoothstep(0.16, 0.34, p)
        arcMat.opacity = 0.8 * arcReveal
        pulseMat.opacity = 0.98 * arcReveal

        arcPulses.forEach(({ curve, orb, offset }) => {
          orb.visible = arcReveal > 0.05
          if (orb.visible) {
            const t = ((reduceMotion ? 0.5 : elapsed * 0.45) + offset) % 1
            curve.getPoint(t, orb.position)
          }
        })

        if (!reduceMotion) {
          haloMeshes.forEach((h, idx) => {
            const pulse = 1 + Math.sin(elapsed * 2.4 + idx) * 0.25
            h.scale.setScalar(pulse)
          })
          motes.rotation.y = elapsed * 0.025 + p * 0.4
        }

        // Smooth axial rotation synced with scroll & orbitProgress
        globeGroup.rotation.y = 1.45 + op * Math.PI * 1.15 + (p > 0.55 ? (p - 0.55) * 1.1 : 0) + (reduceMotion ? 0 : elapsed * 0.12)
        globeGroup.rotation.x = 0.2 + Math.sin(op * Math.PI) * 0.08
        globeGroup.scale.setScalar((0.84 + 0.16 * globeReveal) * 0.85)
      }

      // Camera frames the Realistic Globe cleanly in the UPPER band above Circular Cards
      const inOrbit = Math.min(smoothstep(0.10, 0.22, p), 1 - smoothstep(0.55, 0.72, p))
      const camX = pointer.currentX * 0.8
      const camY = 4.6 - inOrbit * 2.5 + smoothstep(0.58, 1.0, p) * 1.4 - pointer.currentY * 0.35
      const camZ = 9.2 - inOrbit * 1.4
      camera.position.set(camX, camY, camZ)
      const lookY = -0.35 + inOrbit * 0.55 + smoothstep(0.55, 0.95, p) * 0.4
      camera.lookAt(0, lookY, 0)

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
    return null
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  )
}
