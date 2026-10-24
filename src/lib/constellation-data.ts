export type ConstellationDataStatus = "complete" | "limited" | "unreachable" | "target"

export interface ConstellationNode {
  id: number
  name: string
  detail: string
  status: ConstellationDataStatus
  x: number
  y: number
  z: number
  r?: number
  theta?: number
  isCenter?: boolean
  nearestIndex: number
}

// 6 competitors matching the real product's 3-5 competitor scale + bundled sample audit data
const RAW_COMPETITORS: {
  name: string
  detail: string
  status: ConstellationDataStatus
  r: number
  theta: number
  y: number
}[] = [
  // 1. TrackCompete
  {
    name: "TrackCompete",
    detail: "Enterprise intelligence platform",
    status: "complete",
    r: 1.75,
    theta: 0.45,
    y: 0.16
  },
  // 2. MarketPulse
  {
    name: "MarketPulse",
    detail: "Real-time sentiment monitoring",
    status: "limited",
    r: 1.60,
    theta: 1.55,
    y: -0.18
  },
  // 3. SignalForge
  {
    name: "SignalForge",
    detail: "Data pipeline infrastructure",
    status: "unreachable",
    r: 1.80,
    theta: 2.65,
    y: 0.20
  },
  // 4. CompetitorRadar
  {
    name: "CompetitorRadar",
    detail: "Feature & pricing tracking",
    status: "complete",
    r: 1.65,
    theta: 3.65,
    y: -0.14
  },
  // 5. OmniIntel
  {
    name: "OmniIntel",
    detail: "Market footprint analytics",
    status: "complete",
    r: 1.70,
    theta: 4.70,
    y: 0.18
  },
  // 6. CoreTrack
  {
    name: "CoreTrack",
    detail: "Product analytics monitoring",
    status: "limited",
    r: 1.55,
    theta: 5.75,
    y: -0.16
  }
]

export const CENTER_NODE: ConstellationNode = {
  id: -1,
  name: "Acme Analytics",
  detail: "Your business profile",
  status: "target",
  x: 0,
  y: 0,
  z: 0,
  isCenter: true,
  nearestIndex: 0
}

// Compute 3D coordinates (x = r * cos(theta), z = r * sin(theta), y = y)
const calculatedNodes: ConstellationNode[] = RAW_COMPETITORS.map((c, i) => {
  const x = Math.cos(c.theta) * c.r
  const z = Math.sin(c.theta) * c.r
  return {
    id: i,
    name: c.name,
    detail: c.detail,
    status: c.status,
    x,
    y: c.y,
    z,
    r: c.r,
    theta: c.theta,
    nearestIndex: 0
  }
})

// Calculate nearest neighbor among other orbiting nodes to form connected polygon ring
for (let i = 0; i < calculatedNodes.length; i++) {
  let closestDist = Infinity
  let closestIdx = -1
  const ni = calculatedNodes[i]
  for (let j = 0; j < calculatedNodes.length; j++) {
    if (i === j) continue
    const nj = calculatedNodes[j]
    const dx = ni.x - nj.x
    const dy = ni.y - nj.y
    const dz = ni.z - nj.z
    const dist = dx * dx + dy * dy + dz * dz
    if (dist < closestDist) {
      closestDist = dist
      closestIdx = j
    }
  }
  ni.nearestIndex = closestIdx
}

export const CONSTELLATION_NODES: ConstellationNode[] = calculatedNodes
