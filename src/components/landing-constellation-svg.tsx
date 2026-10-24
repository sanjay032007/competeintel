import React from "react"
import { CENTER_NODE, CONSTELLATION_NODES } from "@/lib/constellation-data"

const VIEW_W = 800
const VIEW_H = 460
const CX = VIEW_W / 2
const CY = VIEW_H / 2
const SCALE_X = 64
const SCALE_Y = 32 // Foreshortened tilt angle matching 3D camera

function project(x: number, y: number, z: number) {
  return {
    px: CX + x * SCALE_X,
    py: CY + (z * SCALE_Y - y * 18)
  }
}

export function ConstellationSvg({ className }: { className?: string }) {
  const centerProj = project(CENTER_NODE.x, CENTER_NODE.y, CENTER_NODE.z)

  return (
    <div
      aria-hidden="true"
      className={`relative w-full h-[340px] sm:h-[400px] lg:h-[450px] xl:h-[480px] flex items-center justify-center overflow-hidden pointer-events-none select-none ${className || ""}`}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-full max-w-4xl"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Faint concentric orbital guide ring */}
        <ellipse
          cx={CX}
          cy={CY}
          rx={2.1 * SCALE_X}
          ry={2.1 * SCALE_Y}
          className="stroke-border/40"
          strokeWidth="1"
          strokeDasharray="4 6"
        />

        {/* Constellation line segments */}
        {CONSTELLATION_NODES.map((node) => {
          const p = project(node.x, node.y, node.z)
          const nearest = CONSTELLATION_NODES[node.nearestIndex]
          const pn = nearest ? project(nearest.x, nearest.y, nearest.z) : null

          return (
            <g key={`lines-${node.id}`}>
              {/* Line from center */}
              <line
                x1={centerProj.px}
                y1={centerProj.py}
                x2={p.px}
                y2={p.py}
                className="stroke-border/40"
                strokeWidth="0.8"
              />
              {/* Line to nearest neighbor */}
              {pn && (
                <line
                  x1={p.px}
                  y1={p.py}
                  x2={pn.px}
                  y2={pn.py}
                  className="stroke-border/30"
                  strokeWidth="0.75"
                />
              )}
            </g>
          )
        })}

        {/* Orbiting competitor nodes with states: solid, hollow, dashed */}
        {CONSTELLATION_NODES.map((node) => {
          const p = project(node.x, node.y, node.z)

          if (node.status === "complete") {
            return (
              <circle
                key={`node-${node.id}`}
                cx={p.px}
                cy={p.py}
                r="5"
                className="fill-emerald-500"
              />
            )
          }

          if (node.status === "limited") {
            return (
              <circle
                key={`node-${node.id}`}
                cx={p.px}
                cy={p.py}
                r="5"
                className="fill-background stroke-amber-500"
                strokeWidth="2"
              />
            )
          }

          // Unreachable
          return (
            <circle
              key={`node-${node.id}`}
              cx={p.px}
              cy={p.py}
              r="4.5"
              className="fill-transparent stroke-border/80"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
          )
        })}

        {/* Central node (Acme Analytics) */}
        <circle
          cx={centerProj.px}
          cy={centerProj.py}
          r="8"
          className="fill-primary"
        />
        <circle
          cx={centerProj.px}
          cy={centerProj.py}
          r="3"
          className="fill-primary-foreground"
        />
      </svg>
    </div>
  )
}

