"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * High-performance Three.js floating connection-node network for the InteractUp hero.
 * Automatically pauses rendering when scrolled out of view for zero background CPU/GPU load.
 */
export function InteractUpHeroParticles() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.z = 14;

    const nodeCount = width < 768 ? 16 : 28;
    const nodes = new Array(nodeCount);
    const positions = new Float32Array(nodeCount * 3);

    for (let i = 0; i < nodeCount; i++) {
      // Bias softly toward the right/upper sky so the left serif headline stays ultra-clean
      const x = -1.5 + Math.random() * 12;
      const y = (Math.random() - 0.5) * 9.5;
      const z = (Math.random() - 0.5) * 3.5;
      nodes[i] = {
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 0.006,
        vy: (Math.random() - 0.5) * 0.006,
      };
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pointMat = new THREE.PointsMaterial({
      color: 0x164273,
      size: 0.14,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    scene.add(new THREE.Points(pointGeo, pointMat));

    const maxLines = nodeCount * 5;
    const linePositions = new Float32Array(maxLines * 6);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(linePositions, 3)
    );
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x1e6091,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(lineGeo, lineMat));

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 0.7;
      pointer.ty = -(e.clientY / window.innerHeight - 0.5) * 0.45;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Pause automatically when hero is scrolled out of view -> zero lag below the fold
    let isVisible = true;
    const obs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    obs.observe(container);

    let rafId = 0;
    const maxDistSq = 3.8 * 3.8;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      scene.rotation.y = pointer.x * 0.1;
      scene.rotation.x = pointer.y * 0.07;

      const pAttr = pointGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (n.x > 10.5 || n.x < -3.0) n.vx *= -1;
        if (n.y > 5.2 || n.y < -5.2) n.vy *= -1;
        pAttr.setXYZ(i, n.x, n.y, n.z);
      }
      pAttr.needsUpdate = true;

      let idx = 0;
      const lAttr = lineGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < nodeCount; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodeCount; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dz = a.z - b.z;
          if (dx * dx + dy * dy + dz * dz < maxDistSq && idx < maxLines) {
            lAttr.setXYZ(idx * 2, a.x, a.y, a.z);
            lAttr.setXYZ(idx * 2 + 1, b.x, b.y, b.z);
            idx++;
          }
        }
      }
      lineGeo.setDrawRange(0, idx * 2);
      lAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      pointGeo.dispose();
      pointMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 4,
        pointerEvents: "none",
      }}
    />
  );
}
