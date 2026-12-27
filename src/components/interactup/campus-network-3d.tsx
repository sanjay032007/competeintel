"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface NetworkNodeMeta {
  id: string;
  label: string;
  shortLabel: string;
  role: string;
  description: string;
  pos: [number, number, number];
  kind: "hub" | "cluster";
}

// Meaningful conceptual ecosystem — ZERO invented college names or locations
const NETWORK_NODES: NetworkNodeMeta[] = [
  {
    id: "hub",
    label: "InteractUp Core",
    shortLabel: "Core Hub",
    role: "Global Community Hub",
    description:
      "Connects students, campus chapters, mentors and organizations through free public speaking, leadership and real-world programs.",
    pos: [0, 0, 0],
    kind: "hub",
  },
  {
    id: "chapters",
    label: "Campus Chapters",
    shortLabel: "Chapters",
    role: "College Ecosystem",
    description:
      "Student-led chapters bring Connect Circles, speaking rounds, competitions and institutional immersion directly to campuses.",
    pos: [-3.25, 1.35, 0.85],
    kind: "cluster",
  },
  {
    id: "circles",
    label: "Connect Circles",
    shortLabel: "Circles",
    role: "Peer Speaking Pods",
    description:
      "Progressive JAM sessions, debates, mock presses and storytelling rounds designed to overcome stage fear together.",
    pos: [3.15, 1.45, -0.6],
    kind: "cluster",
  },
  {
    id: "international",
    label: "International Delegations",
    shortLabel: "Global Summits",
    role: "Global Summits",
    description:
      "Monthly youth conferences and policy debates linking ambitious students across regions and disciplines.",
    pos: [2.5, -1.65, 1.25],
    kind: "cluster",
  },
  {
    id: "social",
    label: "InteractUp Social",
    shortLabel: "Social Impact",
    role: "Grassroots Impact",
    description:
      "Student-driven social welfare drives turning leadership practice into meaningful community action.",
    pos: [-2.7, -1.5, -0.9],
    kind: "cluster",
  },
  {
    id: "mentors",
    label: "Industry & Organizations",
    shortLabel: "Organizations",
    role: "Live Projects & Audits",
    description:
      "Organizations collaborate on live field audits, hackathons like NEXUS and practical career-readiness challenges.",
    pos: [0.3, 2.55, -1.0],
    kind: "cluster",
  },
];

/**
 * Meaningful, zero-lag 3D Campus Ecosystem Constellation:
 * - Wireframe meridian core globe symbolizing InteractUp's global youth reach
 * - Animated light pulses flowing along connecting arcs (ideas & opportunities in motion)
 * - Highlighted active pillar ring + interactive floating HTML labels synced to 3D space
 * - Automatically pauses rendering via IntersectionObserver when off-screen
 */
export function CampusNetwork3D() {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeId, setActiveId] = useState<string>("hub");
  const activeIdRef = useRef(activeId);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const activeNode =
    NETWORK_NODES.find((n) => n.id === activeId) || NETWORK_NODES[0];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 100);
    camera.position.set(0, 0.5, 10.6);

    const group = new THREE.Group();
    scene.add(group);

    // Balanced studio lighting for clean architectural polish
    const amb = new THREE.AmbientLight(0xffffff, 1.45);
    const key = new THREE.DirectionalLight(0xfffaf2, 2.2);
    key.position.set(6, 9, 10);
    const rim = new THREE.DirectionalLight(0x88c0f0, 0.9);
    rim.position.set(-7, -4, -6);
    scene.add(amb, key, rim);

    // Subtle concentric orbital meridian rings
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x1b5688,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
    });
    const r1 = new THREE.Mesh(new THREE.RingGeometry(2.95, 2.98, 96), ringMat);
    r1.rotation.x = Math.PI * 0.44;
    const r2 = new THREE.Mesh(new THREE.RingGeometry(4.18, 4.21, 96), ringMat);
    r2.rotation.x = Math.PI * 0.35;
    r2.rotation.y = 0.25;
    group.add(r1, r2);

    // Central Global Meridian Globe Core (InteractUp Core)
    const coreGroup = new THREE.Group();
    const coreSolid = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 36, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0x0c1b2e,
        roughness: 0.26,
        metalness: 0.32,
        clearcoat: 0.45,
        clearcoatRoughness: 0.28,
      })
    );
    const coreWire = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 18, 12),
      new THREE.MeshBasicMaterial({
        color: 0x6ea8d6,
        wireframe: true,
        transparent: true,
        opacity: 0.34,
      })
    );
    const coreHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.02, 28, 22),
      new THREE.MeshBasicMaterial({
        color: 0x5d9cd0,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      })
    );
    coreGroup.add(coreSolid, coreWire, coreHalo);
    group.add(coreGroup);

    // Pillar Nodes + Curved Connecting Arcs + Flowing Signal Pulses
    const nodeMeshes: THREE.Mesh[] = [coreSolid];
    const nodeAnchors: THREE.Object3D[] = [coreGroup];
    const activeRingMeshes: Array<THREE.Mesh | null> = [null];
    const arcLines: Array<THREE.Line | null> = [null];
    const arcCurves: Array<THREE.QuadraticBezierCurve3 | null> = [null];
    const pulses: Array<{
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      speed: number;
      offset: number;
    }> = [];

    const pulseGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0x1e6091 });

    NETWORK_NODES.forEach((n, idx) => {
      if (idx === 0) return;

      const anchor = new THREE.Group();
      anchor.position.set(...n.pos);

      const mat = new THREE.MeshPhysicalMaterial({
        color: 0x1b5688,
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.35,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 22), mat);
      anchor.add(mesh);

      // Selection halo ring around each pillar
      const haloRing = new THREE.Mesh(
        new THREE.RingGeometry(0.39, 0.45, 36),
        new THREE.MeshBasicMaterial({
          color: 0x0c1b2e,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
        })
      );
      anchor.add(haloRing);
      group.add(anchor);

      nodeMeshes.push(mesh);
      nodeAnchors.push(anchor);
      activeRingMeshes.push(haloRing);

      // Curved arc from Core Hub to Pillar
      const start = new THREE.Vector3(0, 0, 0);
      const end = new THREE.Vector3(...n.pos);
      const mid = start
        .clone()
        .lerp(end, 0.5)
        .add(new THREE.Vector3(0, 0.65, 0.25));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const curveGeo = new THREE.BufferGeometry().setFromPoints(
        curve.getPoints(28)
      );
      const curveMat = new THREE.LineBasicMaterial({
        color: 0x1b5688,
        transparent: true,
        opacity: 0.32,
      });
      const line = new THREE.Line(curveGeo, curveMat);
      group.add(line);
      arcLines.push(line);
      arcCurves.push(curve);

      // Travelling light pulse along each arc (ideas/students flowing!)
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      group.add(pulse);
      pulses.push({
        mesh: pulse,
        curve,
        speed: 0.22 + (idx % 3) * 0.06,
        offset: idx * 0.19,
      });
    });

    // Subtle ambient satellite dots
    const satCount = 26;
    const satPositions = new Float32Array(satCount * 3);
    for (let i = 0; i < satCount; i++) {
      const phi = Math.acos(1 - 2 * ((i + 0.5) / satCount));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const rad = 3.9 + (i % 3) * 0.4;
      satPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      satPositions[i * 3 + 1] = rad * Math.cos(phi) * 0.62;
      satPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const satGeo = new THREE.BufferGeometry();
    satGeo.setAttribute("position", new THREE.BufferAttribute(satPositions, 3));
    const satMat = new THREE.PointsMaterial({
      color: 0x4b86b8,
      size: 0.11,
      transparent: true,
      opacity: 0.48,
    });
    group.add(new THREE.Points(satGeo, satMat));

    // Smooth pointer-reactive tilt
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointer = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.tx =
        ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 0.85;
      pointer.ty =
        ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 0.55;
    };
    container.addEventListener("pointermove", onPointer);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Pause automatically when off-screen -> zero lag!
    let isVisible = true;
    const obs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    obs.observe(container);

    const clock = new THREE.Clock();
    const tmpWorld = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      const cw = container.clientWidth || 720;
      const ch = container.clientHeight || 460;

      pointer.x += (pointer.tx - pointer.x) * 0.045;
      pointer.y += (pointer.ty - pointer.y) * 0.045;

      group.rotation.y = t * 0.08 + pointer.x * 0.65;
      group.rotation.x = Math.sin(t * 0.16) * 0.05 + pointer.y * 0.4;
      coreWire.rotation.y = -t * 0.22;

      const curId = activeIdRef.current;

      // Update nodes, highlight active halo, and project crisp floating HTML labels
      nodeAnchors.forEach((anchor, i) => {
        const meta = NETWORK_NODES[i];
        const isAct = meta.id === curId;
        if (i > 0) {
          anchor.position.y = meta.pos[1] + Math.sin(t * 0.9 + i) * 0.08;
          const targetScale = isAct ? 1.38 : 1.0;
          nodeMeshes[i].scale.lerp(
            tmpWorld.set(targetScale, targetScale, targetScale),
            0.12
          );
          const ring = activeRingMeshes[i];
          if (ring) {
            ring.lookAt(camera.position);
            const rMat = ring.material as THREE.MeshBasicMaterial;
            rMat.opacity += ((isAct ? 0.85 : 0.0) - rMat.opacity) * 0.12;
          }
          const line = arcLines[i];
          if (line) {
            const lMat = line.material as THREE.LineBasicMaterial;
            lMat.opacity += ((isAct ? 0.82 : 0.26) - lMat.opacity) * 0.1;
          }
        }

        // Project 3D anchor -> 2D screen label coordinates
        const labelEl = labelRefs.current[i];
        if (labelEl) {
          anchor.getWorldPosition(tmpWorld);
          tmpWorld.project(camera);
          const sx = (tmpWorld.x * 0.5 + 0.5) * cw;
          const sy = (-tmpWorld.y * 0.5 + 0.5) * ch;
          labelEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, ${i === 0 ? "-155%" : "-165%"})`;
        }
      });

      // Animate flowing light pulses along connecting arcs
      for (let i = 0; i < pulses.length; i++) {
        const p = pulses[i];
        const u = (t * p.speed + p.offset) % 1;
        p.curve.getPoint(u, tmpWorld);
        p.mesh.position.copy(tmpWorld);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      container.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      pulseGeo.dispose();
      pulseMat.dispose();
      satGeo.dispose();
      satMat.dispose();
      ringMat.dispose();
      arcCurves.length = 0;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="iu-network-shell">
      <div ref={containerRef} className="iu-network-canvas">
        {/* Crisp interactive labels synced directly to each 3D pillar */}
        {NETWORK_NODES.map((n, i) => (
          <button
            key={n.id}
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
            type="button"
            onClick={() => setActiveId(n.id)}
            className={`iu-node-label ${activeId === n.id ? "is-active" : ""}`}
          >
            <span className="iu-node-dot" />
            <span>{n.shortLabel}</span>
          </button>
        ))}
      </div>

      <div className="iu-network-panel">
        <p className="iu-eyebrow">Interactive Ecosystem</p>
        <div className="iu-network-pills">
          {NETWORK_NODES.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setActiveId(n.id)}
              className={`iu-pill-btn ${activeId === n.id ? "is-active" : ""}`}
            >
              {n.label}
            </button>
          ))}
        </div>

        <div className="iu-network-detail">
          <p className="iu-network-role">{activeNode.role}</p>
          <h4 className="iu-serif iu-network-title">{activeNode.label}</h4>
          <p className="iu-body">{activeNode.description}</p>
        </div>
      </div>
    </div>
  );
}
