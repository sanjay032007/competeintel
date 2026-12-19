"use client"

import React, { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useMotionValueEvent,
} from "framer-motion"

function createRoundedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  radius: number,
  bevel = 0.06
) {
  const hw = width / 2 - radius
  const hd = depth / 2 - radius
  const shape = new THREE.Shape()
  shape.moveTo(-hw, -depth / 2)
  shape.lineTo(hw, -depth / 2)
  shape.quadraticCurveTo(width / 2, -depth / 2, width / 2, -hd)
  shape.lineTo(width / 2, hd)
  shape.quadraticCurveTo(width / 2, depth / 2, hw, depth / 2)
  shape.lineTo(-hw, depth / 2)
  shape.quadraticCurveTo(-width / 2, depth / 2, -width / 2, hd)
  shape.lineTo(-width / 2, -hd)
  shape.quadraticCurveTo(-width / 2, -depth / 2, -hw, -depth / 2)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 8,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  })
  geo.rotateX(Math.PI / 2)
  geo.center()
  return geo
}

/**
 * Chapter 01 — Photorealistic Studio-Lit Three.js 3D Pedestal ("Your Brand")
 * - RoomEnvironment PMREM studio reflections on brushed champagne metal & smoked glass
 * - PCFSoftShadowMap contact shadow beneath floating pedestal
 * - 3D TubeGeometry glowing contour ribbons + feathered GLSL volumetric spotlight
 * - Subtle mouse-driven 3D camera parallax
 */
export function HeroPedestalWebGL({
  externalScrollRef,
}: {
  externalScrollRef?: React.MutableRefObject<number>
} = {}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const scrollRef = useRef(0)

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  })
  const smoothScroll = useSpring(scrollYProgress, { stiffness: 120, damping: 24 })
  useMotionValueEvent(smoothScroll, "change", (v) => {
    if (!externalScrollRef) {
      scrollRef.current = Math.min(Math.max(v, 0), 1)
    }
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth || 540
    const height = container.clientHeight || 400

    const scene = new THREE.Scene()
    const baseCamPos = new THREE.Vector3(4.2, 4.1, 5.2)
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100)
    camera.position.copy(baseCamPos)
    camera.lookAt(0, 0.72, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(width, height)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    container.appendChild(renderer.domElement)

    // Studio Environment Reflections (critical for realistic metal & smoked glass)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 0.52

    // Studio Key + Rim Lights
    const topSpot = new THREE.SpotLight(0xfff2dc, 22, 18, Math.PI / 5, 0.8, 1.3)
    topSpot.position.set(1.2, 6.8, 1.4)
    topSpot.castShadow = true
    topSpot.shadow.mapSize.set(1024, 1024)
    topSpot.shadow.bias = -0.0005
    scene.add(topSpot)

    const warmRim = new THREE.PointLight(0xd95d39, 5.5, 12)
    warmRim.position.set(-2.9, 1.4, 2.8)
    scene.add(warmRim)

    const champagneRim = new THREE.PointLight(0xebd4a7, 4.0, 12)
    champagneRim.position.set(2.8, 1.8, -2.6)
    scene.add(champagneRim)

    // Shadow-receiving matte ground plane
    const groundGeo = new THREE.PlaneGeometry(14, 14)
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.42 })
    const ground = new THREE.Mesh(groundGeo, groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.4
    ground.receiveShadow = true
    scene.add(ground)

    // Subtle Isometric Perspective Floor Grid
    const gridHelper = new THREE.GridHelper(11, 24, 0x3b3128, 0x221c17)
    gridHelper.position.y = -0.39
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material]
    gridMats.forEach((m) => {
      m.transparent = true
      m.opacity = 0.34
    })
    scene.add(gridHelper)

    // 3D TubeGeometry Glowing Topographic Contour Ribbons
    const contourGroup = new THREE.Group()
    contourGroup.position.y = -0.36
    const ringRadii = [1.56, 1.94, 2.34, 2.76, 3.2]
    const contourMeshes: THREE.Mesh[] = []

    ringRadii.forEach((baseR, idx) => {
      const pts: THREE.Vector3[] = []
      const segments = 96
      for (let i = 0; i < segments; i++) {
        const theta = (i / segments) * Math.PI * 2
        const wave =
          Math.sin(theta * 4 + idx * 0.85) * 0.14 +
          Math.cos(theta * 3 - idx * 0.55) * 0.09
        const r = baseR + wave
        pts.push(new THREE.Vector3(Math.cos(theta) * r, 0, Math.sin(theta) * r))
      }
      const curve = new THREE.CatmullRomCurve3(pts, true)
      const geo = new THREE.TubeGeometry(curve, 128, 0.011, 6, true)
      const isTerracotta = idx === 1 || idx === 3
      const mat = new THREE.MeshBasicMaterial({
        color: isTerracotta ? 0xd95d39 : 0xd6a84f,
        transparent: true,
        opacity: 0.62 - idx * 0.09,
        blending: THREE.AdditiveBlending,
      })
      const mesh = new THREE.Mesh(geo, mat)
      contourGroup.add(mesh)
      contourMeshes.push(mesh)
    })
    scene.add(contourGroup)

    // 3D Pedestal Stack (Obsidian + Brushed Champagne Metal + Smoked Glass)
    const pedestalGroup = new THREE.Group()

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x13110f,
      roughness: 0.24,
      metalness: 0.65,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })

    const champagneMetalMat = new THREE.MeshStandardMaterial({
      color: 0xdfc9a2,
      roughness: 0.18,
      metalness: 0.94,
    })

    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e1b18,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0,
    })

    const lowerBase = new THREE.Mesh(
      createRoundedSlabGeometry(2.4, 2.4, 0.26, 0.38, 0.075),
      obsidianMat
    )
    lowerBase.position.y = -0.14
    lowerBase.castShadow = true
    lowerBase.receiveShadow = true
    pedestalGroup.add(lowerBase)

    const middleTrim = new THREE.Mesh(
      createRoundedSlabGeometry(2.12, 2.12, 0.075, 0.32, 0.035),
      champagneMetalMat
    )
    middleTrim.position.y = 0.045
    middleTrim.castShadow = true
    pedestalGroup.add(middleTrim)

    const upperPlatform = new THREE.Mesh(
      createRoundedSlabGeometry(1.88, 1.88, 0.2, 0.28, 0.055),
      smokedGlassMat
    )
    upperPlatform.position.y = 0.195
    upperPlatform.castShadow = true
    upperPlatform.receiveShadow = true
    pedestalGroup.add(upperPlatform)

    // Subtle radial spotlight pool on the top glass surface
    const poolGeo = new THREE.PlaneGeometry(1.7, 1.7)
    const poolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float d = distance(vUv, vec2(0.5));
          float alpha = smoothstep(0.5, 0.0, d) * 0.26;
          gl_FragColor = vec4(1.0, 0.94, 0.82, alpha);
        }
      `,
    })
    const poolMesh = new THREE.Mesh(poolGeo, poolMat)
    poolMesh.rotation.x = -Math.PI / 2
    poolMesh.position.y = 0.352
    pedestalGroup.add(poolMesh)

    // Real 3D etched "YOUR BRAND" CanvasTexture locked flat onto the Hero pedestal glass top
    const heroLabelCanvas = document.createElement("canvas")
    heroLabelCanvas.width = 512
    heroLabelCanvas.height = 512
    const hctx = heroLabelCanvas.getContext("2d")
    if (hctx) {
      hctx.clearRect(0, 0, 512, 512)
      hctx.strokeStyle = "rgba(200, 155, 60, 0.42)"
      hctx.lineWidth = 3
      hctx.strokeRect(48, 48, 416, 416)
      hctx.fillStyle = "#FAF6F0"
      hctx.font = "600 68px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      hctx.textAlign = "center"
      hctx.textBaseline = "middle"
      hctx.fillText("YOUR", 256, 212)
      hctx.fillText("BRAND", 256, 286)
      hctx.fillStyle = "#C89B3C"
      hctx.font = "600 24px ui-monospace, SFMono-Regular, Menlo, monospace"
      hctx.fillText("ORIGIN · LIVE", 256, 366)
    }
    const heroLabelTex = new THREE.CanvasTexture(heroLabelCanvas)
    heroLabelTex.colorSpace = THREE.SRGBColorSpace
    heroLabelTex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
    const heroLabelPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 1.32),
      new THREE.MeshBasicMaterial({
        map: heroLabelTex,
        transparent: true,
        depthWrite: false,
      })
    )
    heroLabelPlane.rotation.x = -Math.PI / 2
    heroLabelPlane.rotation.z = Math.PI / 4
    heroLabelPlane.position.y = 0.358
    pedestalGroup.add(heroLabelPlane)

    // Soft Feathered Volumetric Light Cone
    const beamGeo = new THREE.CylinderGeometry(1.58, 0.82, 2.9, 48, 1, true)
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1d6) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float verticalFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.22, 1.0, vUv.y));
          vec3 viewDir = normalize(vViewPos);
          float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.75);
          float alpha = verticalFade * fresnel * 0.2;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    })
    const beamMesh = new THREE.Mesh(beamGeo, beamMat)
    beamMesh.position.y = 1.74
    pedestalGroup.add(beamMesh)

    // Floating Sculptural 3D Brand Emblem suspended inside the volumetric light beam
    const emblemGroup = new THREE.Group()
    emblemGroup.position.set(0, 1.08, 0)

    const outerGoldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.022, 16, 64),
      champagneMetalMat
    )
    outerGoldRing.rotation.x = Math.PI / 2.6
    outerGoldRing.castShadow = true
    emblemGroup.add(outerGoldRing)

    const innerAccentRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.015, 16, 56),
      new THREE.MeshStandardMaterial({
        color: 0xd95d39,
        emissive: 0xd95d39,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.85,
      })
    )
    innerAccentRing.rotation.y = Math.PI / 3
    innerAccentRing.rotation.x = -Math.PI / 5
    emblemGroup.add(innerAccentRing)

    // Faceted Obsidian & Gold Precision Prism Core
    const prismCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.19, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x1a1512,
        roughness: 0.14,
        metalness: 0.88,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        emissive: 0xc89b3c,
        emissiveIntensity: 0.18,
      })
    )
    prismCore.castShadow = true
    emblemGroup.add(prismCore)

    // Subtle orbiting terracotta satellite node
    const orbitNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd6a5 })
    )
    orbitNode.position.set(0.46, 0, 0)
    outerGoldRing.add(orbitNode)

    pedestalGroup.add(emblemGroup)

    scene.add(pedestalGroup)

    // Mouse Parallax Target
    const mouseTarget = { x: 0, y: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1
      mouseTarget.x = nx * 0.28
      mouseTarget.y = ny * 0.16
    }
    container.addEventListener("pointermove", handlePointerMove)

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width
        const h = entry.contentRect.height
        if (w > 0 && h > 0) {
          camera.aspect = w / h
          camera.updateProjectionMatrix()
          renderer.setSize(w, h)
        }
      }
    })
    ro.observe(container)

    let animId = 0
    let isVisible = true
    const clock = new THREE.Clock()
    renderer.shadowMap.needsUpdate = true

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting
      },
      { rootMargin: "120px" }
    )
    io.observe(container)

    const animate = () => {
      animId = requestAnimationFrame(animate)
      if (!isVisible) return
      const t = clock.getElapsedTime()
      const sp = externalScrollRef ? externalScrollRef.current : scrollRef.current
      if (!prefersReducedMotion) {
        pedestalGroup.position.y = Math.sin(t * 1.2) * 0.045 + sp * 0.4
        pedestalGroup.rotation.y = Math.sin(t * 0.35) * 0.04 + sp * 1.4
        emblemGroup.position.y = 1.08 + Math.sin(t * 1.8) * 0.075 + sp * 0.12
        outerGoldRing.rotation.z = t * 0.42 + sp * 1.6
        innerAccentRing.rotation.z = -t * 0.55 - sp * 1.2
        prismCore.rotation.y = t * 0.65 + sp * 2.0
        prismCore.rotation.x = Math.sin(t * 0.5) * 0.18
        const pScale = 1 + sp * 0.08
        pedestalGroup.scale.set(pScale, pScale, pScale)
        beamMat.uniforms.uColor.value.setRGB(
          1.0,
          0.94 - sp * 0.1,
          0.84 - sp * 0.18
        )
        contourMeshes.forEach((ring, idx) => {
          const s = 1 + Math.sin(t * 1.1 + idx * 0.45) * 0.012 + sp * (0.18 + idx * 0.06)
          ring.scale.set(s, 1, s)
        })
        camera.position.x += (baseCamPos.x + mouseTarget.x - sp * 1.5 - camera.position.x) * 0.1
        camera.position.y += (baseCamPos.y - mouseTarget.y + sp * 0.85 - camera.position.y) * 0.1
        camera.position.z += (baseCamPos.z - sp * 0.5 - camera.position.z) * 0.1
        camera.lookAt(0, 0.25 + sp * 0.18, 0)
      }
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(animId)
      io.disconnect()
      container.removeEventListener("pointermove", handlePointerMove)
      ro.disconnect()
      envTex.dispose()
      pmrem.dispose()
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose()
        const mat = (obj as THREE.Mesh).material
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else if (mat) mat.dispose()
      })
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [prefersReducedMotion])

  return (
    <div className="relative w-full h-[270px] sm:h-[330px] lg:h-[370px] flex items-center justify-center select-none pointer-events-none [mask-image:radial-gradient(ellipse_at_50%_52%,black_56%,transparent_94%)]">
      <div
        className="absolute inset-4 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 52%, rgba(217,93,57,0.14), rgba(200,155,60,0.06) 40%, transparent 72%)",
        }}
      />
      <div ref={containerRef} className="w-full h-full" />
    </div>
  )
}

/**
 * Chapter 02 — Pinned Scrollytelling Theater ("01 · Discover & Scrape Live Footprints")
 * Tall scroll track (280vh on desktop) with a sticky full-height viewport stage where
 * scrolling continuously scrubs through 3 narrative beats:
 *   Act I   (0.00–0.32): Origin cube enters spotlight
 *   Act II  (0.32–0.68): Fiber-optic cables draw outward & Rival A / B / C lock in
 *   Act III (0.68–1.00): Verification pulses illuminate & footprints settle
 */
export function DiscoveryIsometricWebGL() {
  const scrollTrackRef = useRef<HTMLDivElement>(null)
  const canvasWrapRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const [hoveredRival, setHoveredRival] = useState<string | null>(null)
  const [activeBeat, setActiveBeat] = useState<0 | 1 | 2>(0)
  const discoveryScrollRef = useRef(0)

  const { scrollYProgress: discoveryScroll } = useScroll({
    target: scrollTrackRef,
    offset: ["start start", "end end"],
  })
  useMotionValueEvent(discoveryScroll, "change", (v) => {
    const clamped = Math.min(Math.max(v, 0), 1)
    discoveryScrollRef.current = clamped
    const nextBeat: 0 | 1 | 2 = clamped < 0.3 ? 0 : clamped < 0.65 ? 1 : 2
    setActiveBeat((prev) => (prev === nextBeat ? prev : nextBeat))
  })

  // Crisp, fast, synchronized card reveals (never leaves Rival C half-dimmed/broken)
  const rivalAX = useTransform(discoveryScroll, [0.02, 0.28], [-18, 0])
  const rivalAOpacity = useTransform(discoveryScroll, [0.02, 0.2], [0.55, 1])

  const rivalBX = useTransform(discoveryScroll, [0.08, 0.34], [18, 0])
  const rivalBOpacity = useTransform(discoveryScroll, [0.08, 0.26], [0.55, 1])

  const rivalCX = useTransform(discoveryScroll, [0.14, 0.4], [18, 0])
  const rivalCOpacity = useTransform(discoveryScroll, [0.14, 0.32], [0.55, 1])

  const beats = [
    {
      num: "01",
      title: "Baseline",
      headline: "Anchor your own positioning.",
      copy: "We read your domain first so every competitor comparison starts from a clear baseline.",
    },
    {
      num: "02",
      title: "Discovery",
      headline: "Discover real competitors online.",
      copy: "Live search surfaces direct rivals and extracts their public pricing, features, and docs.",
    },
    {
      num: "03",
      title: "Verification",
      headline: "Honest data, never guessed.",
      copy: "Verified pages carry source URLs. Sparse or gated websites are marked plainly.",
    },
  ] as const

  useEffect(() => {
    const container = canvasWrapRef.current
    if (!container) return

    const width = container.clientWidth || 1040
    const height = container.clientHeight || 440

    const scene = new THREE.Scene()
    const baseCamPos = new THREE.Vector3(0, 4.65, 8.2)
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
    camera.position.copy(baseCamPos)
    camera.lookAt(0, 0.05, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(width, height)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    container.appendChild(renderer.domElement)

    // Studio Environment Reflections
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 0.55

    const topSpot = new THREE.SpotLight(0xfff3de, 18, 18, Math.PI / 4, 0.85, 1.2)
    topSpot.position.set(0.8, 6.8, 1.5)
    topSpot.castShadow = true
    topSpot.shadow.mapSize.set(1024, 1024)
    scene.add(topSpot)

    const warmGlow = new THREE.PointLight(0xd95d39, 5.5, 14)
    warmGlow.position.set(-1.2, 1.4, 1.2)
    scene.add(warmGlow)

    const goldGlow = new THREE.PointLight(0xc89b3c, 4.5, 14)
    goldGlow.position.set(1.4, 1.4, -0.8)
    scene.add(goldGlow)

    // Ground shadow plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.96
    ground.receiveShadow = true
    scene.add(ground)

    // Isometric Grid
    const grid = new THREE.GridHelper(14, 28, 0x3b3127, 0x221c17)
    grid.position.y = -0.95
    const gMats = Array.isArray(grid.material) ? grid.material : [grid.material]
    gMats.forEach((m) => {
      m.transparent = true
      m.opacity = 0.36
    })
    scene.add(grid)

    // Central Beveled 3D Obsidian Cube ("Your Brand")
    const cubeMat = new THREE.MeshPhysicalMaterial({
      color: 0x161310,
      roughness: 0.16,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
    })
    const centerCube = new THREE.Mesh(
      createRoundedSlabGeometry(1.5, 1.5, 1.05, 0.2, 0.055),
      cubeMat
    )
    centerCube.rotation.y = Math.PI / 4
    centerCube.position.y = 0.06
    centerCube.castShadow = true
    scene.add(centerCube)

    // Brushed champagne top trim ring
    const trimMesh = new THREE.Mesh(
      createRoundedSlabGeometry(1.52, 1.52, 0.035, 0.2, 0.018),
      new THREE.MeshStandardMaterial({
        color: 0xdfc9a2,
        roughness: 0.2,
        metalness: 0.92,
      })
    )
    trimMesh.position.y = 0.52
    centerCube.add(trimMesh)

    // Real 3D etched "YOUR BRAND" CanvasTexture locked flat onto the cube's top face
    const labelCanvas = document.createElement("canvas")
    labelCanvas.width = 512
    labelCanvas.height = 512
    const lctx = labelCanvas.getContext("2d")
    if (lctx) {
      lctx.clearRect(0, 0, 512, 512)
      // Subtle etched gold inner frame
      lctx.strokeStyle = "rgba(200, 155, 60, 0.45)"
      lctx.lineWidth = 3
      lctx.strokeRect(48, 48, 416, 416)
      // Corner registration marks
      lctx.strokeStyle = "rgba(250, 246, 240, 0.55)"
      lctx.lineWidth = 3
      const m = 34
      const len = 26
      // top-left
      lctx.beginPath(); lctx.moveTo(m, m + len); lctx.lineTo(m, m); lctx.lineTo(m + len, m); lctx.stroke()
      // top-right
      lctx.beginPath(); lctx.moveTo(512 - m - len, m); lctx.lineTo(512 - m, m); lctx.lineTo(512 - m, m + len); lctx.stroke()
      // bottom-left
      lctx.beginPath(); lctx.moveTo(m, 512 - m - len); lctx.lineTo(m, 512 - m); lctx.lineTo(m + len, 512 - m); lctx.stroke()
      // bottom-right
      lctx.beginPath(); lctx.moveTo(512 - m - len, 512 - m); lctx.lineTo(512 - m, 512 - m); lctx.lineTo(512 - m, 512 - m - len); lctx.stroke()

      // Main brand title etched in warm ivory
      lctx.fillStyle = "#FAF6F0"
      lctx.font = "600 54px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      lctx.textAlign = "center"
      lctx.textBaseline = "middle"
      lctx.fillText("YOUR", 256, 224)
      lctx.fillText("BRAND", 256, 286)

      // Micro technical subtitle
      lctx.fillStyle = "#C89B3C"
      lctx.font = "500 21px ui-monospace, SFMono-Regular, Menlo, monospace"
      lctx.fillText("ANCHOR · LIVE", 256, 358)
    }
    const labelTex = new THREE.CanvasTexture(labelCanvas)
    labelTex.colorSpace = THREE.SRGBColorSpace
    labelTex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
    const labelPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 1.16),
      new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
      })
    )
    labelPlane.rotation.x = -Math.PI / 2
    labelPlane.rotation.z = -Math.PI / 4
    labelPlane.position.y = 0.588
    centerCube.add(labelPlane)

    // Matching Sculptural Floating 3D Brand Emblem hovering above the cube
    const cubeEmblemGroup = new THREE.Group()
    cubeEmblemGroup.position.set(0, 1.38, 0)

    const cubeGoldRingMat = new THREE.MeshStandardMaterial({
      color: 0xdfc9a2,
      roughness: 0.18,
      metalness: 0.94,
    })
    const cubeOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.02, 16, 64),
      cubeGoldRingMat
    )
    cubeOuterRing.rotation.x = Math.PI / 2.5
    cubeEmblemGroup.add(cubeOuterRing)

    const cubeInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.014, 16, 56),
      new THREE.MeshStandardMaterial({
        color: 0xd95d39,
        emissive: 0xd95d39,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.85,
      })
    )
    cubeInnerRing.rotation.y = Math.PI / 3
    cubeInnerRing.rotation.x = -Math.PI / 5
    cubeEmblemGroup.add(cubeInnerRing)

    const cubePrismCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x1a1512,
        roughness: 0.14,
        metalness: 0.9,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        emissive: 0xc89b3c,
        emissiveIntensity: 0.22,
      })
    )
    cubeEmblemGroup.add(cubePrismCore)

    const cubeOrbitNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd6a5 })
    )
    cubeOrbitNode.position.set(0.42, 0, 0)
    cubeOuterRing.add(cubeOrbitNode)

    centerCube.add(cubeEmblemGroup)

    // Dual-layer glowing fiber-optic bundles + metallic connector pins
    const bundleSpecs = [
      {
        start: new THREE.Vector3(-0.74, 0.12, 0.26),
        c1: new THREE.Vector3(-1.45, -0.05, 0.65),
        c2: new THREE.Vector3(-2.3, -0.35, 0.35),
        end: new THREE.Vector3(-3.12, -0.18, 0.45),
        color: 0xd95d39,
        count: 3,
      },
      {
        start: new THREE.Vector3(0.74, 0.22, -0.12),
        c1: new THREE.Vector3(1.45, 0.52, -0.35),
        c2: new THREE.Vector3(2.3, 0.45, -0.15),
        end: new THREE.Vector3(3.15, 0.58, -0.25),
        color: 0xc89b3c,
        count: 3,
      },
      {
        start: new THREE.Vector3(0.7, -0.06, 0.28),
        c1: new THREE.Vector3(1.45, -0.42, 0.55),
        c2: new THREE.Vector3(2.3, -0.52, 0.42),
        end: new THREE.Vector3(3.12, -0.52, 0.35),
        color: 0xd95d39,
        count: 2,
      },
    ]

    const pulses: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; speed: number; offset: number }[] = []
    const drawnTubes: { geo: THREE.TubeGeometry; totalCount: number }[] = []
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xd95d39,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.8,
    })

    bundleSpecs.forEach((b, bIdx) => {
      for (let s = 0; s < b.count; s++) {
        const dy = (s - (b.count - 1) / 2) * 0.11
        const dz = (s - (b.count - 1) / 2) * 0.14
        const startPt = b.start.clone().add(new THREE.Vector3(0, dy * 0.6, dz * 0.5))
        const curve = new THREE.CatmullRomCurve3([
          startPt,
          b.c1.clone().add(new THREE.Vector3(0, dy * 1.4, dz * 1.2)),
          b.c2.clone().add(new THREE.Vector3(0, -dy * 0.8, -dz * 0.8)),
          b.end.clone().add(new THREE.Vector3(0, dy * 0.4, 0)),
        ])

        // Metallic glowing pin where strand leaves the cube
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), pinMat)
        pin.position.copy(startPt)
        scene.add(pin)

        // Bright inner fiber core (progressively drawn by scroll!)
        const coreGeo = new THREE.TubeGeometry(curve, 56, 0.008, 6, false)
        const coreCount = coreGeo.index ? coreGeo.index.count : coreGeo.attributes.position.count
        coreGeo.setDrawRange(0, 0)
        drawnTubes.push({ geo: coreGeo, totalCount: coreCount })
        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xfff0d2,
          transparent: true,
          opacity: bIdx === 2 ? 0.35 : 0.85,
          blending: THREE.AdditiveBlending,
        })
        scene.add(new THREE.Mesh(coreGeo, coreMat))

        // Outer additive glow sheath (progressively drawn by scroll!)
        const sheathGeo = new THREE.TubeGeometry(curve, 56, 0.024, 8, false)
        const sheathCount = sheathGeo.index ? sheathGeo.index.count : sheathGeo.attributes.position.count
        sheathGeo.setDrawRange(0, 0)
        drawnTubes.push({ geo: sheathGeo, totalCount: sheathCount })
        const sheathMat = new THREE.MeshBasicMaterial({
          color: s % 2 === 0 ? b.color : 0xc89b3c,
          transparent: true,
          opacity: bIdx === 2 ? 0.18 : 0.38,
          blending: THREE.AdditiveBlending,
        })
        scene.add(new THREE.Mesh(sheathGeo, sheathMat))

        // Glowing spark particle moving along the strand
        if (s < 2) {
          const spark = new THREE.Mesh(
            new THREE.SphereGeometry(0.032, 10, 10),
            new THREE.MeshBasicMaterial({
              color: 0xfff7e2,
              transparent: true,
              opacity: bIdx === 2 ? 0.55 : 0.95,
              blending: THREE.AdditiveBlending,
            })
          )
          scene.add(spark)
          pulses.push({
            mesh: spark,
            curve,
            speed: 0.23 + bIdx * 0.04 + s * 0.06,
            offset: (bIdx * 0.31 + s * 0.45) % 1,
          })
        }
      }
    })

    // Subtle mouse parallax
    const mouseTarget = { x: 0, y: 0 }
    const outerEl = containerRef.current
    const handlePointerMove = (e: PointerEvent) => {
      if (!outerEl) return
      const rect = outerEl.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1
      mouseTarget.x = nx * 0.32
      mouseTarget.y = ny * 0.16
    }
    outerEl?.addEventListener("pointermove", handlePointerMove)

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width
        const h = entry.contentRect.height
        if (w > 0 && h > 0) {
          camera.aspect = w / h
          camera.updateProjectionMatrix()
          renderer.setSize(w, h)
        }
      }
    })
    ro.observe(container)

    let animId = 0
    let isVisible = true
    const clock = new THREE.Clock()
    renderer.shadowMap.needsUpdate = true

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting
      },
      { rootMargin: "150px" }
    )
    io.observe(container)

    const animate = () => {
      animId = requestAnimationFrame(animate)
      if (!isVisible) return
      const t = clock.getElapsedTime()
      const dp = prefersReducedMotion ? 1 : discoveryScrollRef.current
      const drawProgress = Math.min(Math.max((dp - 0.14) / 0.52, 0), 1)
      drawnTubes.forEach((item) => {
        item.geo.setDrawRange(0, Math.floor(item.totalCount * drawProgress))
      })

      if (!prefersReducedMotion) {
        centerCube.position.y = -0.28 + Math.min(dp * 2.2, 1) * 0.34 + Math.sin(t * 1.25) * 0.04
        centerCube.rotation.y = Math.PI / 4 + dp * Math.PI * 0.24 + Math.sin(t * 0.32) * 0.025
        cubeEmblemGroup.position.y = 1.38 + Math.sin(t * 1.85) * 0.085
        cubeOuterRing.rotation.z = t * 0.48 + dp * 1.8
        cubeInnerRing.rotation.z = -t * 0.62 - dp * 1.4
        cubePrismCore.rotation.y = t * 0.7 + dp * 2.2
        cubePrismCore.rotation.x = Math.sin(t * 0.55) * 0.2
        const pulseScale = 0.9 + Math.min(dp * 2.5, 1) * 0.1
        centerCube.scale.set(pulseScale, pulseScale, pulseScale)
        pulses.forEach((p) => {
          const u = (t * p.speed + p.offset) % 1
          p.mesh.position.copy(p.curve.getPointAt(u))
          p.mesh.visible = drawProgress > 0.35
        })
        const targetZ = 7.1 + dp * 1.35
        const targetY = 3.9 + Math.sin(dp * Math.PI) * 0.65
        camera.position.x += (baseCamPos.x + mouseTarget.x + (dp - 0.5) * 0.6 - camera.position.x) * 0.1
        camera.position.y += (targetY - mouseTarget.y - camera.position.y) * 0.1
        camera.position.z += (targetZ - camera.position.z) * 0.1
        camera.lookAt(0, 0.05, 0)
      }
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(animId)
      io.disconnect()
      outerEl?.removeEventListener("pointermove", handlePointerMove)
      ro.disconnect()
      envTex.dispose()
      pmrem.dispose()
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose()
        const mat = (obj as THREE.Mesh).material
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else if (mat) mat.dispose()
      })
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [prefersReducedMotion])

  const currentBeat = beats[activeBeat]

  return (
    <div ref={scrollTrackRef} className="relative lg:h-[185vh]">
      <div className="lg:sticky lg:top-20 flex flex-col justify-center gap-4 lg:min-h-[calc(100vh-6rem)]">
        {/* Editorial Chapter 02 Header (No SaaS pills, pure underline progression) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border/70 pb-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              02 · Discovery Process
            </div>
            <motion.h2
              key={currentBeat.num}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="font-serif-header text-2xl sm:text-4xl font-normal tracking-tight text-foreground leading-[1.1]"
            >
              {currentBeat.headline}
            </motion.h2>
            <motion.p
              key={`copy-${currentBeat.num}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
              className="text-xs sm:text-sm text-muted-foreground leading-relaxed"
            >
              {currentBeat.copy}
            </motion.p>
          </div>

          {/* Minimal Editorial Underline Progression */}
          <div className="flex items-center gap-5 shrink-0 font-mono text-[11px]" role="status" aria-live="polite">
            {beats.map((b, idx) => {
              const isAct = idx === activeBeat
              const isDone = idx < activeBeat
              return (
                <div
                  key={b.num}
                  className={`pb-1.5 border-b-2 transition-colors duration-200 ${
                    isAct
                      ? "border-[#D95D39] text-foreground"
                      : isDone
                      ? "border-[#C89B3C]/50 text-[#C89B3C]"
                      : "border-transparent text-muted-foreground/60"
                  }`}
                >
                  <span className="mr-1.5 text-[10px] opacity-70">{b.num}</span>
                  <span>{b.title}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Iconic Left / Center 3D Cube / Right-Stack Layout with Elevated Fast Cards */}
        <div ref={containerRef} className="relative w-full min-h-[380px] sm:min-h-[430px] overflow-hidden">
          <div
            ref={canvasWrapRef}
            className="hidden md:block absolute inset-0 w-full h-full pointer-events-none [mask-image:radial-gradient(ellipse_at_center,black_54%,transparent_92%)]"
          />

          <div className="relative z-10 w-full min-h-[380px] sm:min-h-[430px] py-6 px-1 sm:px-2 flex flex-col md:grid md:grid-cols-12 items-center justify-between gap-5">
            {/* Left Column: Isometric 3D Frosted-Glass Card — Rival A (docked cleanly to left cable) */}
            <motion.div
              onMouseEnter={() => setHoveredRival("a")}
              onMouseLeave={() => setHoveredRival(null)}
              style={
                prefersReducedMotion
                  ? { perspective: "1000px" }
                  : { perspective: "1000px", x: rivalAX, opacity: rivalAOpacity }
              }
              className="md:col-span-4 w-full max-w-[295px] md:justify-self-end md:-mr-5 md:translate-y-4 will-change-transform"
            >
              <article
                className={`relative overflow-hidden rounded-2xl border p-4.5 backdrop-blur-md transition-all duration-200 shadow-[0_26px_60px_-14px_rgba(0,0,0,0.78),0_0_26px_-10px_rgba(217,93,57,0.3),inset_0_1px_0_rgba(255,255,255,0.18)] md:[transform:rotateY(18deg)_rotateX(5deg)] ${
                  hoveredRival === "a"
                    ? "border-[#D95D39]/75 bg-[#1D1916]/88 -translate-y-0.5"
                    : "border-white/20 bg-[#181512]/80"
                }`}
              >
                {/* Warm terracotta bottom/right rim glow where cables dock */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-[#D95D39]/25 via-[#D95D39]/90 to-[#C89B3C]/80"
                />
                <div className="text-[12px] font-semibold text-[#FAF6F0] mb-3 tracking-tight">
                  Rival A{" "}
                  <span className="font-mono text-[10.5px] text-[#B8AFA6] font-normal">
                    · pricing/features
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 mb-3.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium border border-white/15 bg-white/[0.08] text-[#FAF6F0]/90">
                    Live Pricing
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium border border-white/15 bg-white/[0.08] text-[#FAF6F0]/90">
                    Features
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium border transition-colors duration-300 ${
                      activeBeat >= 2
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.28)]"
                        : "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Verified
                  </span>
                  <svg
                    width="72"
                    height="20"
                    viewBox="0 0 72 20"
                    className="text-[#D95D39] shrink-0 drop-shadow-[0_0_6px_rgba(217,93,57,0.7)]"
                  >
                    <path
                      d="M2 16 L18 11 L32 14 L46 6 L58 10 L70 3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </article>
            </motion.div>

            {/* Center Spacer (Mobile live glowing pulse node; md+ uses 3D cube etched CanvasTexture + floating emblem) */}
            <div className="md:col-span-4 flex flex-col items-center justify-center py-2">
              <div className="md:hidden relative flex flex-col items-center">
                <div className="w-px h-6 bg-gradient-to-b from-[#D95D39]/0 to-[#D95D39]/80" />
                <div className="relative px-6 py-3.5 rounded-xl border border-[#C89B3C]/55 bg-[#151210]/96 flex flex-col items-center gap-0.5 shadow-[0_0_28px_rgba(217,93,57,0.22)]">
                  <span className="text-xs font-semibold tracking-[0.16em] text-[#FAF6F0]">YOUR BRAND</span>
                  <span className="inline-flex items-center gap-1.5 text-[9px] font-mono tracking-[0.2em] text-[#C89B3C]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D95D39] animate-pulse" />
                    ANCHOR · LIVE
                  </span>
                </div>
                <div className="w-px h-6 bg-gradient-to-b from-[#C89B3C]/80 to-[#C89B3C]/0" />
              </div>
            </div>

            {/* Right Stack: Isometric 3D Frosted-Glass Cards — Rival B & Rival C (docked cleanly to right cables) */}
            <div className="md:col-span-4 w-full max-w-[295px] md:justify-self-start md:-ml-5 space-y-4">
              <motion.div
                onMouseEnter={() => setHoveredRival("b")}
                onMouseLeave={() => setHoveredRival(null)}
                style={
                  prefersReducedMotion
                    ? { perspective: "1000px" }
                    : { perspective: "1000px", x: rivalBX, opacity: rivalBOpacity }
                }
                className="will-change-transform"
              >
                <article
                  className={`relative overflow-hidden rounded-2xl border p-4.5 backdrop-blur-md transition-all duration-200 shadow-[0_26px_60px_-14px_rgba(0,0,0,0.78),0_0_26px_-10px_rgba(200,155,60,0.26),inset_0_1px_0_rgba(255,255,255,0.18)] md:[transform:rotateY(-18deg)_rotateX(5deg)] ${
                    hoveredRival === "b"
                      ? "border-[#C89B3C]/75 bg-[#1D1916]/88 -translate-y-0.5"
                      : "border-white/20 bg-[#181512]/80"
                  }`}
                >
                  {/* Warm amber bottom/left rim glow where cables dock */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-[#C89B3C]/80 via-[#D95D39]/80 to-[#C89B3C]/20"
                  />
                  <div className="text-[12px] font-semibold text-[#FAF6F0] mb-3 tracking-tight">
                    Rival B{" "}
                    <span className="font-mono text-[10.5px] text-[#B8AFA6] font-normal">
                      · pricing/docs
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium border border-white/15 bg-white/[0.08] text-[#FAF6F0]/90">
                        Crawled Docs
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-[#D95D39]/18 text-[#E5A952] border border-[#D95D39]/40">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D95D39]" />
                        Active
                      </span>
                    </div>
                    <svg
                      width="60"
                      height="18"
                      viewBox="0 0 60 18"
                      className="text-[#D95D39] shrink-0 drop-shadow-[0_0_6px_rgba(217,93,57,0.65)]"
                    >
                      <path
                        d="M2 14 L15 9 L28 12 L42 5 L58 7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </article>
              </motion.div>

              <motion.div
                onMouseEnter={() => setHoveredRival("c")}
                onMouseLeave={() => setHoveredRival(null)}
                style={
                  prefersReducedMotion
                    ? { perspective: "1000px" }
                    : { perspective: "1000px", x: rivalCX, opacity: rivalCOpacity }
                }
                className="will-change-transform"
              >
                <article
                  className={`relative overflow-hidden rounded-2xl border p-4.5 backdrop-blur-md transition-all duration-200 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)] md:[transform:rotateY(-18deg)_rotateX(3deg)] ${
                    hoveredRival === "c"
                      ? "border-white/25 bg-[#1B1815]/84"
                      : "border-white/15 bg-[#161311]/74 opacity-90"
                  }`}
                >
                  <div className="text-[12px] font-semibold text-[#FAF6F0] mb-3 tracking-tight">
                    Rival C{" "}
                    <span className="font-mono text-[10.5px] text-[#A89F96] font-normal">
                      · Limited data
                    </span>
                  </div>
                  {/* Skeleton / sparse data placeholder bars matching reference */}
                  <div className="space-y-2" aria-label="Sparse data placeholder">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-16 rounded-full bg-white/16" />
                      <span className="h-2.5 w-24 rounded-full bg-white/10" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-24 rounded-full bg-white/10" />
                      <span className="h-2.5 w-12 rounded-full bg-white/8" />
                    </div>
                  </div>
                </article>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Chapter 03 — Pinned Scrollytelling Bento & 3D Depth Matrix
 * Tall scroll track (220vh on desktop) with sticky stage where scrolling scrubs through:
 *   Beat 01 (0.00–0.36): 3 rival comparison monoliths rise sequentially
 *   Beat 02 (0.36–0.70): Change Detected (+12%) glides in & sparkline draws with scroll
 *   Beat 03 (0.70–1.00): AI Strategy Advisor locks into focus
 */
export function ComparisonMatrix3DStage() {
  const prefersReducedMotion = useReducedMotion()
  const scrollTrackRef = useRef<HTMLDivElement>(null)
  const [selectedMetric, setSelectedMetric] = useState<"pricing" | "features">("pricing")
  const [activeBeat, setActiveBeat] = useState<0 | 1 | 2>(0)

  const { scrollYProgress } = useScroll({
    target: scrollTrackRef,
    offset: ["start start", "end end"],
  })
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const clamped = Math.min(Math.max(v, 0), 1)
    const nextBeat: 0 | 1 | 2 = clamped < 0.34 ? 0 : clamped < 0.68 ? 1 : 2
    setActiveBeat((prev) => (prev === nextBeat ? prev : nextBeat))
  })

  // Sequential side-entry choreography: Card 01 -> Card 02 -> Card 03 slide in one after another on scroll
  const c0X = useTransform(scrollYProgress, [0.02, 0.24], [72, 0])
  const c0O = useTransform(scrollYProgress, [0.02, 0.2], [0, 1])

  const c1X = useTransform(scrollYProgress, [0.18, 0.42], [84, 0])
  const c1O = useTransform(scrollYProgress, [0.18, 0.36], [0, 1])

  const c2X = useTransform(scrollYProgress, [0.34, 0.58], [96, 0])
  const c2O = useTransform(scrollYProgress, [0.34, 0.52], [0, 1])

  const cardMotionStyles = [
    { x: c0X, opacity: c0O },
    { x: c1X, opacity: c1O },
    { x: c2X, opacity: c2O },
  ]

  // Bottom insight pair slides in cleanly after the 3 comparison cards arrive
  const alertX = useTransform(scrollYProgress, [0.48, 0.72], [-44, 0])
  const alertO = useTransform(scrollYProgress, [0.48, 0.68], [0, 1])
  const sparkPathLength = useTransform(scrollYProgress, [0.54, 0.86], [0, 1])

  const advisorX = useTransform(scrollYProgress, [0.56, 0.8], [44, 0])
  const advisorO = useTransform(scrollYProgress, [0.56, 0.76], [0, 1])

  const beats = [
    { num: "01", label: "Matrix", title: "Pricing and features, side by side." },
    { num: "02", label: "Changes", title: "Historical shifts flagged over time." },
    { num: "03", label: "Strategy", title: "Recommendations tied to sources." },
  ] as const

  const rivals = [
    {
      index: "01",
      name: "Your Brand",
      status: "Baseline",
      dotClass: "bg-[#C89B3C]",
      topBorder: "border-t-[#C89B3C]",
      barClass: "bg-[#C89B3C]",
      barWidth: "40%",
      price: "$79",
      period: "/ mo",
      positioning: "Self-serve competitive velocity",
      features: ["Live rival web crawlers", "Strategy advisor", "Source-verified citations"],
      source: "yourbrand.com/pricing",
    },
    {
      index: "02",
      name: "Rival A",
      status: "+12% Shift",
      dotClass: "bg-[#D95D39]",
      topBorder: "border-t-[#D95D39]",
      barClass: "bg-[#D95D39]",
      barWidth: "75%",
      price: "$149",
      period: "/ mo",
      positioning: "Enterprise sales-led suite",
      features: ["Manual battlecards", "Weekly email digests", "Custom seat minimums"],
      source: "rival-a.io/plans",
    },
    {
      index: "03",
      name: "Rival B",
      status: "Verified",
      dotClass: "bg-foreground/50",
      topBorder: "border-t-foreground/35",
      barClass: "bg-foreground/45",
      barWidth: "100%",
      price: "$199",
      period: "/ mo",
      positioning: "Developer workflow & API",
      features: ["REST & webhook sync", "CRM connectors", "Annual contract only"],
      source: "rival-b.co/docs",
    },
  ]

  return (
    <div ref={scrollTrackRef} className="relative lg:h-[155vh]">
      <div className="lg:sticky lg:top-20 flex flex-col justify-center gap-5 lg:min-h-[calc(100vh-7rem)]">
        {/* Editorial Beat Header + Smooth Animated layoutId Underline Switch */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border/70 pb-3">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              03 · Comparison Sheet · {beats[activeBeat].num}/03
            </span>
            <motion.h3
              key={beats[activeBeat].num}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="font-serif-header text-2xl sm:text-3xl font-normal text-foreground"
            >
              {beats[activeBeat].title}
            </motion.h3>
          </div>

          <div className="flex items-center gap-5 font-mono text-[11px]">
            {(["pricing", "features"] as const).map((tab) => {
              const isAct = selectedMetric === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedMetric(tab)}
                  className={`relative pb-1.5 capitalize cursor-pointer transition-colors ${
                    isAct ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab}
                  {isAct && (
                    <motion.span
                      layoutId="chapter03-metric-underline"
                      transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#D95D39]"
                    />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Clean 2-Row Editorial Grid with Sequential One-by-One Side Slide-In */}
        <div className="space-y-4 overflow-hidden">
          {/* Top Row: 3 Cards sliding in one after the other from the right as you scroll */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {rivals.map((r, rIdx) => (
              <motion.article
                key={r.name}
                style={prefersReducedMotion ? undefined : cardMotionStyles[rIdx]}
                className={`rounded-xl border border-border/80 dark:border-white/14 border-t-2 ${r.topBorder} bg-card dark:bg-[#151210] p-5 flex flex-col justify-between gap-5 transition-colors duration-200 hover:border-foreground/30 shadow-[0_20px_48px_-20px_rgba(0,0,0,0.5)] will-change-transform`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60 dark:border-white/[0.08]">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">{r.index}</span>
                      <span className="font-serif-header text-xl text-foreground leading-none">{r.name}</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                      <span className={`h-1.5 w-1.5 rounded-full ${r.dotClass}`} />
                      {r.status}
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    {selectedMetric === "pricing" ? (
                      <motion.div
                        key="pricing"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-3"
                      >
                        <div className="flex items-baseline gap-1 font-mono tabular-nums">
                          <span className="text-3xl font-medium tracking-tight text-foreground">
                            {r.price}
                          </span>
                          <span className="text-xs text-muted-foreground">{r.period}</span>
                        </div>
                        <div className="h-[3px] w-full bg-border/60 dark:bg-white/10 overflow-hidden">
                          <motion.div
                            initial={prefersReducedMotion ? false : { scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.6, delay: rIdx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                            className={`h-full origin-left ${r.barClass}`}
                            style={{ width: r.barWidth }}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {r.positioning}
                        </p>
                      </motion.div>
                    ) : (
                      <motion.ul
                        key="features"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2.5 text-xs text-foreground/90"
                      >
                        {r.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 ${r.dotClass}`} />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>

                <div className="pt-3 border-t border-border/60 dark:border-white/[0.08] font-mono text-[10px] text-muted-foreground truncate">
                  {r.source}
                </div>
              </motion.article>
            ))}
          </div>

          {/* Bottom Row: Harmonious Editorial Insight Pair */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Price Shift Card */}
            <motion.div
              style={prefersReducedMotion ? undefined : { x: alertX, opacity: alertO }}
              className="md:col-span-5 rounded-lg border border-border/80 dark:border-white/12 border-l-2 border-l-[#D95D39] bg-card dark:bg-[#171210] p-5 flex flex-col justify-between gap-3 will-change-transform"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#D95D39]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D95D39]" />
                    Price Shift Detected
                  </div>
                  <div className="font-serif-header text-2xl text-foreground">
                    Rival A <span className="font-mono text-base text-[#D95D39] ml-1 tabular-nums">+12%</span>
                  </div>
                </div>
                <svg width="78" height="28" viewBox="0 0 68 22" className="text-[#D95D39] shrink-0 mt-1">
                  <motion.path
                    style={prefersReducedMotion ? undefined : { pathLength: sparkPathLength }}
                    d="M2 18 L18 15 L34 16 L48 8 L66 4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60 dark:border-white/[0.08] font-mono text-[10px] text-muted-foreground tabular-nums">
                <span>$133 → $149 / mo</span>
                <span>Enterprise tier diff</span>
              </div>
            </motion.div>

            {/* Strategy Brief Card */}
            <motion.div
              style={prefersReducedMotion ? undefined : { x: advisorX, opacity: advisorO }}
              className="md:col-span-7 rounded-lg border border-border/80 dark:border-white/12 border-l-2 border-l-[#C89B3C] bg-card dark:bg-[#161411] p-5 flex flex-col justify-between gap-3 will-change-transform"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.18em]">
                  <span className="text-[#C89B3C]">Strategy Brief</span>
                  <span className="text-muted-foreground">3 Verified Sources</span>
                </div>
                <p className="font-serif-header text-lg sm:text-[19px] text-foreground leading-snug">
                  &ldquo;Hold your transparent $79 tier and win mid-market teams priced out of Rival A&apos;s hike.&rdquo;
                </p>
              </div>
              <div className="font-mono text-[10px] text-muted-foreground pt-3 border-t border-border/60 dark:border-white/[0.08]">
                Grounded directly in verified public pricing pages
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}
