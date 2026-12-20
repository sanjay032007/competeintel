"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { ArrowLeft, Table, LayoutGrid, Download, Share2, Coins, ListChecks, Compass, Info, MapPin, Users, FileJson, ExternalLink, AlertCircle, MessageSquare, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { stashAdvisorReport } from "@/lib/advisorSession"
import { generateAuditPdfBlob } from "@/lib/pdfExport"
import { AdvisorWorkspace } from "@/components/advisor-workspace"
import { MOTION } from "@/lib/motion"
import { useToast } from "@/components/ui/toast"

interface ComparisonViewProps {
  report: AuditReport
  onBack: () => void
}

type ViewMode = "table" | "cards" | "map" | "advisor"

export default function ComparisonView({ report, onBack }: ComparisonViewProps) {
  const router = useRouter()
  const isLocalScale = report.scale === "local" || report.scale === "regional"
  const isLocalSchema = report.schemaType === "local"

  const handleOpenAdvisor = () => {
    stashAdvisorReport(report)
    router.push(`/advisor/${report.id}`)
  }

  const { showToast } = useToast()
  const prefersReducedMotion = useReducedMotion()
  const hasMountedRef = useRef(false)

  useEffect(() => {
    hasMountedRef.current = true
  }, [])

  const [viewMode, setViewMode] = useState<ViewMode>(isLocalScale ? "map" : "table")
  const [isExporting, setIsExporting] = useState(false)
  const [activeMapPin, setActiveMapPin] = useState<number | null>(null)
  const [mapStyle, setMapStyle] = useState<"street" | "satellite">("satellite")
  const [L, setL] = useState<any>(null)

  // Fall back to Matrix Table if map view was active and scale doesn't support it (e.g. national, startup)
  useEffect(() => {
    if (!isLocalScale && viewMode === "map") {
      setViewMode("table")
    }
  }, [isLocalScale, viewMode, report.id, report.scale])

  // Mount Effect: Load Leaflet module only when local/regional scale is active
  useEffect(() => {
    if (!isLocalScale) return
    const loadLeaflet = async () => {
      const leafletModule = await import("leaflet")
      await import("leaflet/dist/leaflet.css")
      setL(leafletModule)
    }
    loadLeaflet()
  }, [isLocalScale])

  // Leaflet references
  const mapRef = useRef<HTMLDivElement>(null)
  const leafletMapRef = useRef<any>(null)
  const layerGroupRef = useRef<any>(null)
  const markersRef = useRef<{ [key: number]: any }>({})

  // Target business reference for distance calculations
  const selfComp = useMemo(() => report.competitors.find(c => c.isSelf), [report])

  // Helper to calculate distance between target business and competitor
  const calculateDistance = (lat1?: number, lon1?: number, lat2?: number, lon2?: number) => {
    if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) return null
    const R = 6371 // Radius of the earth in km
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (lon2 - lon1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    const d = R * c // Distance in km
    if (d < 0.1) return "Same location"
    if (d < 1) return `${Math.round(d * 1000)} m away`
    return `${d.toFixed(1)} km away`
  }

  const handleExport = (type: "PDF" | "link" | "JSON") => {
    if (type === "PDF") {
      setIsExporting(true)
      try {
        const pdfBlob = generateAuditPdfBlob(report)
        const url = URL.createObjectURL(pdfBlob)
        const a = document.createElement("a")
        a.href = url
        a.download = `competeintel_audit_${report.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.pdf`
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        showToast("PDF report downloaded.", "success")
      } catch {
        showToast("Failed to generate PDF report.", "error")
      } finally {
        setIsExporting(false)
      }
    } else if (type === "JSON") {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))
      const downloadAnchor = document.createElement("a")
      downloadAnchor.setAttribute("href", dataStr)
      downloadAnchor.setAttribute("download", `competeintel_audit_${report.businessName.toLowerCase().replace(/\s+/g, "_")}.json`)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()
      showToast("Raw audit JSON data downloaded.", "success")
    } else {
      setIsExporting(true)
      const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(report.id)}`
      // Persist shared snapshot on server so link works in any browser
      fetch("/api/audits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report }),
      }).catch(() => {})

      const copyPromise = navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(shareUrl)
        : Promise.reject(new Error("Clipboard unavailable"))

      copyPromise
        .then(() => {
          showToast("Shareable link copied to clipboard.", "success")
        })
        .catch(() => {
          showToast(`Share link ready: ${shareUrl}`, "info")
        })
        .finally(() => {
          setIsExporting(false)
        })
    }
  }

  // Calculate center of map from competitors with lat/lng
  const mapCenter = useMemo(() => {
    if (activeMapPin !== null) {
      const pinComp = report.competitors[activeMapPin]
      if (pinComp && pinComp.lat !== undefined && pinComp.lng !== undefined) {
        return [pinComp.lng, pinComp.lat]
      }
    }
    const validComps = report.competitors.filter(c => c.lat !== undefined && c.lng !== undefined)
    if (validComps.length === 0) return [-98.5795, 39.8283] // Geographic center of USA
    const avgLat = validComps.reduce((acc, c) => acc + (c.lat || 0), 0) / validComps.length
    const avgLng = validComps.reduce((acc, c) => acc + (c.lng || 0), 0) / validComps.length
    return [avgLng, avgLat]
  }, [report, activeMapPin])

  // Initialize and update Leaflet Map
  useEffect(() => {
    if (!isLocalScale || !L || !mapRef.current) return

    let mapInstance = leafletMapRef.current
    const initialCenter: [number, number] = [mapCenter[1], mapCenter[0]]
    const zoomLevel = isLocalScale ? 13 : 9

    const coords = report.competitors
      .filter(c => c.lat !== undefined && c.lng !== undefined)
      .map(c => [c.lat as number, c.lng as number] as [number, number])

    if (!mapInstance) {
      // Create map element
      mapInstance = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: true
      })

      layerGroupRef.current = L.layerGroup().addTo(mapInstance)
      leafletMapRef.current = mapInstance

      // Set view to fit all competitor coordinates in the initial viewport
      if (coords.length > 0) {
        const bounds = L.latLngBounds(coords)
        mapInstance.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 })
      } else {
        mapInstance.setView(initialCenter, zoomLevel)
      }
    }

    // Remove existing tile layers to reload new style
    mapInstance.eachLayer((layer: any) => {
      if (layer instanceof L.TileLayer) {
        mapInstance.removeLayer(layer)
      }
    })

    // Add appropriate tiles based on state
    const tileUrl = mapStyle === "satellite" 
      ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    
    const attribution = mapStyle === "satellite"
      ? "Tiles &copy; Esri &mdash; Source: Esri, USDA, USGS, and the GIS User Community"
      : "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors"

    L.tileLayer(tileUrl, { attribution }).addTo(mapInstance)

    // Reset markers and marker references on update
    layerGroupRef.current.clearLayers()
    markersRef.current = {}

    // Add user and competitor markers
    report.competitors.forEach((comp, idx) => {
      if (comp.lat === undefined || comp.lng === undefined) return

      const isSelected = activeMapPin === idx
      // Royal emerald color for self target, royal blue for selected, charcoal for competitors
      const pinColor = comp.isSelf ? "#059669" : isSelected ? "#2563eb" : "#2f3130"
      const distStr = !comp.isSelf && selfComp ? calculateDistance(selfComp.lat, selfComp.lng, comp.lat, comp.lng) : null

      // Custom animated high-contrast SVG Pin with sonar ripple
      const customIcon = L.divIcon({
        html: `<div style="transform: translate(-12px, -32px); position: relative;">
          ${isSelected ? `<div style="position: absolute; top: 12px; left: 0px; width: 24px; height: 24px; border-radius: 50%; background: ${pinColor}; opacity: 0.6; animation: ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite;" />` : ''}
          <div class="${isSelected ? "animate-bounce" : ""}">
            <svg width="24" height="32" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0px 4px ${isSelected ? "12px" : "6px"} ${isSelected ? pinColor : "rgba(0,0,0,0.4)"});">
              <path d="M12 0C5.37258 0 0 5.37258 0 12C0 21 12 32 12 32C12 32 24 21 24 12C24 5.37258 18.6274 0 12 0ZM12 16.5C9.51472 16.5 7.5 14.4853 7.5 12C7.5 9.51472 9.51472 7.5 12 7.5C14.4853 7.5 16.5 9.51472 16.5 12C16.5 14.4853 14.4853 16.5 12 16.5Z" fill="${pinColor}" stroke="#ffffff" stroke-width="${isSelected ? "2.4" : "1.8"}"/>
            </svg>
          </div>
        </div>`,
        className: "",
        iconSize: [24, 32],
        iconAnchor: [12, 32]
      })

      const escapeHtml = (str?: string) =>
        (str || "").replace(/[&<>"']/g, (m) => ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        }[m] || m));

      const safeName = escapeHtml(comp.name);
      const safeDomain = escapeHtml(comp.domain);
      const safeAddress = escapeHtml(comp.address);

      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((comp.name + " " + (comp.address || "")).trim())}`

      const marker = L.marker([comp.lat, comp.lng], { icon: customIcon })
        .addTo(layerGroupRef.current)
        .bindPopup(`
          <div style="font-family: var(--font-sans), sans-serif; font-size: 11px; padding: 6px; min-width: 180px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">
              <b style="color: ${comp.isSelf ? "#a53f2b" : "#111827"}; font-size: 12px;">${safeName}</b>
              ${comp.isSelf ? '<span style="font-size:8px; background:#fbeede; color:#a53f2b; padding:1px 5px; border-radius:3px; font-weight:800; text-transform:uppercase;">TARGET</span>' : ""}
            </div>
            ${comp.domain ? `<a href="https://${encodeURIComponent(comp.domain)}" target="_blank" rel="noopener noreferrer" style="color: #4f46e5; text-decoration: underline; font-weight: 600; font-size:10px; display:inline-block; margin-top:4px;">${safeDomain}</a><br/>` : ""}
            ${comp.address ? `<div style="color: #374151; margin-top: 4px; font-weight:700; font-size:10px; background:#f3f4f6; padding:4px 6px; border-radius:4px; border:1px solid #e5e7eb;"><b>Exact Street Address:</b><br/>${safeAddress}</div>` : ""}
            <div style="margin-top:4px; font-size:9px; color:#6b7280; font-family:monospace;">Coords: ${comp.lat.toFixed(4)}° N, ${comp.lng.toFixed(4)}° E</div>
            ${distStr ? `<div style="color: #2563eb; margin-top: 4px; font-weight:700; font-size:9.5px; background:#eff6ff; padding:2px 6px; border-radius:4px; border:1px solid #bfdbfe; width:fit-content;">Distance: ${escapeHtml(distStr)}</div>` : ""}
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display: block; margin-top: 6px; padding: 4px 8px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 4px; font-weight: 700; font-size: 9.5px; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,0.1);">
              Open Street View in Google Maps &nearr;
            </a>
          </div>
        `)

      marker.on("click", () => {
        setActiveMapPin(idx)
      })

      markersRef.current[idx] = marker

      // Draw dynamic geographical market radius around your business (Self)
      if (comp.isSelf) {
        L.circle([comp.lat, comp.lng], {
          radius: isLocalScale ? 2500 : 7500, // exact radius in meters
          color: "#a53f2b",
          fillColor: "#a53f2b",
          fillOpacity: 0.08,
          weight: 1.5,
          dashArray: "6, 4"
        }).addTo(layerGroupRef.current)
      }
    })
  }, [L, report, isLocalScale, mapStyle, selfComp])

  // Synchronize sidebar card selection to leaflet map center & auto-open location popup!
  useEffect(() => {
    if (activeMapPin !== null && leafletMapRef.current) {
      const comp = report.competitors[activeMapPin]
      if (comp && comp.lat !== undefined && comp.lng !== undefined) {
        leafletMapRef.current.setView([comp.lat, comp.lng], isLocalScale ? 16 : 12, {
          animate: true,
          duration: 0.8
        })
        if (markersRef.current[activeMapPin]) {
          markersRef.current[activeMapPin].openPopup()
        }
      }
    }
  }, [activeMapPin, report, isLocalScale])

  // Trigger Leaflet map resize calculation whenever switching to Map view
  useEffect(() => {
    if (viewMode === "map" && leafletMapRef.current) {
      setTimeout(() => {
        leafletMapRef.current.invalidateSize()
      }, 50)
    }
  }, [viewMode])

  const getAspectIcon = (aspect: string) => {
    const a = aspect.toLowerCase()
    if (a.includes("summary") || a.includes("category")) return <ListChecks className="h-4 w-4 text-muted-foreground" />
    if (a.includes("pricing")) return <Coins className="h-4 w-4 text-muted-foreground" />
    if (a.includes("features") || a.includes("offer")) return <Layers className="h-4 w-4 text-muted-foreground" />
    if (a.includes("positioning") || a.includes("area")) return <Compass className="h-4 w-4 text-muted-foreground" />
    if (a.includes("team") || a.includes("contact")) return <Users className="h-4 w-4 text-muted-foreground" />
    return <Info className="h-4 w-4 text-muted-foreground" />
  }

  const aspectsToRender = isLocalSchema 
    ? ["Category", "What They Offer", "Service Area", "Contact Info"]
    : ["Product Summary", "Pricing", "Key Features", "Positioning", "Team Signal"]

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={onBack}
            className="group h-9 w-9 rounded-full shrink-0 cursor-pointer active:scale-[0.96] transition-all duration-[120ms] hover:border-foreground/25"
            aria-label="Back to audits"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5" />
          </Button>
          <div>
            <h1 className="font-serif-header text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
              {report.businessName}
            </h1>
            <p className="text-xs text-muted-foreground font-mono">
              {report.competitors.filter((c) => !c.isSelf).length}{" "}
              {report.competitors.filter((c) => !c.isSelf).length === 1 ? "competitor" : "competitors"} · {report.scale || "startup"} · {report.schemaType || "scraped"}
            </p>
          </div>
        </div>

        {/* View Mode controls & actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View switcher */}
          <div className="relative inline-flex items-center rounded-full border border-border bg-muted/40 p-1 text-xs">
            {isLocalScale && (
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  viewMode === "map"
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {viewMode === "map" && (
                  <motion.div
                    layoutId="comparisonTabIndicator"
                    className="absolute inset-0 bg-card rounded-full shadow-2xs border border-border/60"
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: MOTION.duration.normal, ease: MOTION.ease }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Map</span>
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                viewMode === "table"
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {viewMode === "table" && (
                <motion.div
                  layoutId="comparisonTabIndicator"
                  className="absolute inset-0 bg-card rounded-full shadow-2xs border border-border/60"
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: MOTION.duration.normal, ease: MOTION.ease }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Table className="h-3.5 w-3.5" />
                <span>Table</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                viewMode === "cards"
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {viewMode === "cards" && (
                <motion.div
                  layoutId="comparisonTabIndicator"
                  className="absolute inset-0 bg-card rounded-full shadow-2xs border border-border/60"
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: MOTION.duration.normal, ease: MOTION.ease }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Aspects</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("advisor")}
              className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                viewMode === "advisor"
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {viewMode === "advisor" && (
                <motion.div
                  layoutId="comparisonTabIndicator"
                  className="absolute inset-0 bg-card rounded-full shadow-2xs border border-border/60"
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: MOTION.duration.normal, ease: MOTION.ease }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Advisor</span>
              </span>
            </button>
          </div>

          <div className="h-4 w-px bg-border hidden sm:block mx-1" />

          {/* Action buttons */}
          <Button
            variant="outline"
            size="sm"
            disabled={isExporting}
            isLoading={isExporting}
            onClick={() => handleExport("PDF")}
            className="group gap-1.5 h-8 px-3 rounded-full text-xs cursor-pointer active:scale-[0.98] transition-all duration-[120ms] hover:border-foreground/30 shadow-2xs"
          >
            <Download className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-y-0.5" />
            <span>Export PDF</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("JSON")}
            className="group gap-1.5 h-8 px-3 rounded-full text-xs cursor-pointer active:scale-[0.98] transition-all duration-[120ms] hover:border-foreground/30 shadow-2xs"
          >
            <FileJson className="h-3.5 w-3.5 transition-transform duration-150 group-hover:scale-110" />
            <span>Export JSON</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("link")}
            className="group gap-1.5 h-8 px-3 rounded-full text-xs cursor-pointer active:scale-[0.98] transition-all duration-[120ms] hover:border-foreground/30 shadow-2xs"
          >
            <Share2 className="h-3.5 w-3.5 transition-transform duration-150 group-hover:rotate-12" />
            <span>Share</span>
          </Button>
        </div>
      </div>

      {/* Target profile context */}
      <div className="rounded-xl border border-border/80 border-l-2 border-l-[#C89B3C] bg-card p-4 sm:p-5 space-y-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#C89B3C]">
            Target profile
          </span>
          <span className="text-border">·</span>
          <span className="px-2 py-0.5 rounded bg-muted/70 text-foreground/85 border border-border/70 text-[10px] uppercase font-mono">
            {report.scale} scale
          </span>
          <span className="px-2 py-0.5 rounded bg-muted/70 text-foreground/85 border border-border/70 text-[10px] uppercase font-mono">
            {isLocalSchema ? "Local schema" : "Website schema"}
          </span>
          {report.location && (
            <>
              <span className="text-border">·</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-foreground/80">
                <MapPin className="h-3 w-3 text-[#D95D39]" />
                {report.location}
              </span>
            </>
          )}
        </div>
        <p className="text-sm text-foreground/95 leading-relaxed">
          {report.description}
        </p>
      </div>

      {/* VIEW MODES CONTAINER WITH 180MS CROSS-FADE AND FIXED MIN-HEIGHT */}
      <div className="min-h-[500px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={viewMode}
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
          >
            {/* VIEW MODE 1: MATRIX TABLE */}
            {viewMode === "table" && (
              <div className="overflow-x-auto rounded-xl border border-border/80 bg-card shadow-sm">
                <table className="w-full border-collapse text-left min-w-[720px]">
                  <thead>
                    <tr className="bg-muted/35 border-b border-border/80">
                      <th className="p-4 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground w-[190px] border-r border-border/70">
                        Aspect
                      </th>
                      {report.competitors.map((comp, idx) => (
                        <th
                          key={idx}
                          className={`p-4 text-sm font-semibold border-r border-border/70 last:border-0 ${
                            comp.isSelf ? "bg-[#D95D39]/[0.05] border-t-2 border-t-[#D95D39]" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`h-8 w-8 rounded-lg border text-xs font-mono font-semibold flex items-center justify-center shrink-0 ${
                                comp.isSelf
                                  ? "border-[#D95D39]/40 bg-[#D95D39]/12 text-[#D95D39]"
                                  : "border-border bg-muted/60 text-foreground"
                              }`}
                            >
                              {comp.name[0]?.toUpperCase() || "C"}
                            </div>
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-serif-header text-base font-normal text-foreground">{comp.name}</span>
                                {comp.isSelf && (
                                  <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#C89B3C]/12 text-[#C89B3C] border border-[#C89B3C]/30">
                                    Target
                                  </span>
                                )}
                                {comp.insufficientData && (
                                  <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                                    Unreachable
                                  </span>
                                )}
                                {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && (
                                  <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                                    Limited data
                                  </span>
                                )}
                              </div>
                              {comp.domain && (
                                <a
                                  href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] font-normal text-primary hover:underline inline-flex items-center gap-1"
                                  title={`Visit ${comp.name} website (${comp.domain})`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <span className="truncate max-w-[160px]">{comp.domain}</span>
                                  <ExternalLink className="h-3 w-3 opacity-70" />
                                </a>
                              )}
                            </div>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {aspectsToRender.map((aspect, aspectIdx) => {
                      const shouldAnimate = !hasMountedRef.current && aspectIdx < 8 && !prefersReducedMotion
                      return (
                        <motion.tr
                          key={aspectIdx}
                          initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: MOTION.duration.normal,
                            delay: shouldAnimate ? aspectIdx * 0.03 : 0,
                            ease: MOTION.ease
                          }}
                          className="border-b border-border/60 hover:bg-muted/20 transition-colors last:border-0"
                        >
                          <td className="p-4 text-xs font-medium text-muted-foreground border-r border-border/70 bg-muted/15 align-top">
                            <div className="flex items-center gap-2">
                              {getAspectIcon(aspect)}
                              <span>{aspect}</span>
                            </div>
                          </td>
                          {report.competitors.map((comp, compIdx) => {
                            let textVal = ""
                            let listVal: string[] | undefined = undefined

                            if (isLocalSchema) {
                              if (aspect === "Category") textVal = comp.category || comp.productSummary || "Local Business"
                              else if (aspect === "What They Offer") listVal = comp.whatTheyOffer || comp.keyFeatures || []
                              else if (aspect === "Service Area") textVal = comp.serviceArea || comp.address || report.location || "Local Region"
                              else if (aspect === "Contact Info") textVal = comp.contactInfo || comp.positioning || "Public Listing"
                            } else {
                              if (aspect === "Product Summary") textVal = comp.productSummary || "Summary"
                              else if (aspect === "Pricing") textVal = comp.pricing || "Not publicly listed"
                              else if (aspect === "Key Features") listVal = comp.keyFeatures || []
                              else if (aspect === "Positioning") textVal = comp.positioning || "Not publicly listed"
                              else if (aspect === "Team Signal") textVal = comp.teamSignal || "Not publicly listed"
                            }

                            const isUnreachable = comp.insufficientData || textVal === "Website unreachable or returned no content"

                            return (
                              <td
                                key={compIdx}
                                className={`p-4 text-xs leading-relaxed border-r border-border/70 last:border-0 align-top ${
                                  comp.isSelf ? "bg-[#D95D39]/[0.025] text-foreground" : "text-foreground/90"
                                }`}
                              >
                                {isUnreachable ? (
                                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                                    <AlertCircle className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                    <span>Website unreachable</span>
                                  </span>
                                ) : listVal && listVal.length > 0 ? (
                                  <div className="space-y-1.5">
                                    {listVal.map((item, iidx) => (
                                      <div key={iidx} className="flex items-start gap-2 text-xs text-foreground/90">
                                        <span className="mt-1.5 h-1 w-1 rounded-full bg-[#D95D39] shrink-0" />
                                        <span>{item}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className={aspect === "Pricing" ? "font-mono text-[11px] font-medium text-foreground" : "text-foreground/90"}>
                                    {textVal}
                                  </span>
                                )}
                              </td>
                            )
                          })}
                        </motion.tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

      {/* VIEW MODE 2: GEOGRAPHIC MAP (Only rendered for local or regional scale audits) */}
      {isLocalScale && (
        <div className={viewMode === "map" ? "block" : "hidden"}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 h-[500px] bg-muted/20 border border-border rounded-lg relative overflow-hidden flex items-center justify-center">
              {/* Street-Level Leaflet Container */}
              <div className="absolute inset-0 z-0 bg-background" ref={mapRef} />
              
              {report.competitors.filter(c => c.lat !== undefined && c.lng !== undefined).length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-xs z-10 text-center p-6">
                  <MapPin className="h-6 w-6 text-muted-foreground mb-2" />
                  <h3 className="text-sm font-semibold text-foreground">No geographic data</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm">No valid coordinates were returned for these competitors.</p>
                </div>
              )}
              
              <div className="absolute top-3 left-3 flex gap-2 z-[400]">
                <span className="text-xs font-medium bg-background border border-border px-2 py-1 rounded shadow-xs text-foreground flex items-center gap-1.5">
                  <MapPin className="h-3 w-3 text-muted-foreground" /> Market radius
                </span>
              </div>

              <div className="absolute top-3 right-3 flex gap-2 z-[400]">
                <button
                  type="button"
                  onClick={() => setMapStyle(mapStyle === "street" ? "satellite" : "street")}
                  className="text-xs font-medium bg-background border border-border px-2.5 py-1.5 rounded shadow-xs text-foreground hover:bg-muted transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Layers className="h-3 w-3 text-muted-foreground" />
                  <span>{mapStyle === "street" ? "Satellite" : "Street"}</span>
                </button>
              </div>
            </div>
            
            <div className="lg:col-span-1 h-[500px] overflow-y-auto space-y-3 pr-1">
              {report.competitors.map((comp, idx) => (
                <div
                  key={idx}
                  onClick={() => setActiveMapPin(idx)}
                  className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${activeMapPin === idx ? "border-foreground bg-muted/20" : "border-border bg-card hover:bg-muted/10"}`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-semibold text-sm text-foreground truncate">{comp.name}</h4>
                        {comp.isSelf && <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-foreground border border-border">Target</span>}
                        {comp.insufficientData && <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">Unreachable</span>}
                        {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">Limited data</span>}
                      </div>
                      {comp.address && (
                        <div className="mt-1 text-xs text-muted-foreground space-y-0.5">
                          <p className="truncate">{comp.address}</p>
                          {comp.lat !== undefined && comp.lng !== undefined && (
                            <p className="text-[11px] text-muted-foreground">
                              {comp.lat.toFixed(4)}°N, {comp.lng.toFixed(4)}°E
                              {!comp.isSelf && selfComp && selfComp.lat !== undefined && selfComp.lng !== undefined && (
                                <span> · {calculateDistance(selfComp.lat, selfComp.lng, comp.lat, comp.lng)}</span>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="h-6 w-6 rounded-full border border-border bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground shrink-0 ml-2">
                      {comp.name[0]?.toUpperCase() || "C"}
                    </div>
                  </div>
                  
                  <div className="space-y-2 mt-2 pt-2 border-t border-border/50 text-xs">
                    {isLocalSchema ? (
                      <>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Category</span>
                          <p className="font-medium text-foreground">{comp.category || "Local service"}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Offers</span>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {(comp.whatTheyOffer || comp.keyFeatures || []).slice(0, 2).map((item, fidx) => (
                              <span key={fidx} className="px-1.5 py-0.5 rounded border border-border bg-muted text-[10px] text-foreground">
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Pricing</span>
                          <p className="font-medium text-foreground">{comp.pricing || "Not listed"}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Features</span>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {(comp.keyFeatures || []).slice(0, 2).map((feat, fidx) => (
                              <span key={fidx} className="px-1.5 py-0.5 rounded border border-border bg-muted text-[10px] text-foreground">
                                {feat}
                              </span>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 3: ASPECT CARDS */}
      {viewMode === "cards" && (
        <div className="space-y-7">
          {aspectsToRender.map((aspect, aspectIdx) => (
            <div key={aspectIdx} className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/80">
                <div className="flex items-center gap-2">
                  {getAspectIcon(aspect)}
                  <h2 className="font-serif-header text-base font-normal text-foreground">{aspect}</h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {report.competitors.length} entities
                </span>
              </div>

              <div
                className={`grid grid-cols-1 gap-4 items-stretch ${
                  report.competitors.length === 2
                    ? "md:grid-cols-2"
                    : "md:grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {report.competitors.map((comp, compIdx) => {
                  let cellContent: React.ReactNode = null
                  
                  if (comp.insufficientData) {
                    cellContent = (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-1">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>Website unreachable</span>
                      </div>
                    )
                  } else if (isLocalSchema) {
                    if (aspect === "Category") cellContent = <p className="text-xs font-medium text-foreground">{comp.category || comp.productSummary}</p>
                    else if (aspect === "Service Area") cellContent = <p className="text-xs text-foreground">{comp.serviceArea || comp.address || report.location}</p>
                    else if (aspect === "Contact Info") cellContent = <p className="text-xs text-foreground">{comp.contactInfo || comp.positioning}</p>
                    else if (aspect === "What They Offer") {
                      const offers = comp.whatTheyOffer || comp.keyFeatures || []
                      cellContent = (
                        <div className="space-y-1.5">
                          {offers.map((item, fidx) => (
                            <div key={fidx} className="flex items-start gap-2 text-xs text-foreground/90">
                              <span className="mt-1.5 h-1 w-1 rounded-full bg-[#D95D39] shrink-0" />
                              <span>{item}</span>
                            </div>
                          ))}
                        </div>
                      )
                    }
                  } else {
                    if (aspect === "Product Summary") cellContent = <p className="text-xs text-foreground/90 leading-relaxed">{comp.productSummary}</p>
                    else if (aspect === "Pricing") cellContent = <p className="font-mono text-xs font-medium text-foreground">{comp.pricing}</p>
                    else if (aspect === "Positioning") cellContent = <p className="text-xs text-foreground/90 leading-relaxed">{comp.positioning}</p>
                    else if (aspect === "Team Signal") cellContent = <p className="text-xs text-muted-foreground">{comp.teamSignal || "Not publicly listed"}</p>
                    else if (aspect === "Key Features") {
                      const feats = comp.keyFeatures || []
                      cellContent = (
                        <div className="space-y-1.5">
                          {feats.map((feat, fidx) => (
                            <div key={fidx} className="flex items-start gap-2 text-xs text-foreground/90">
                              <span className="mt-1.5 h-1 w-1 rounded-full bg-[#D95D39] shrink-0" />
                              <span>{feat}</span>
                            </div>
                          ))}
                        </div>
                      )
                    }
                  }

                  return (
                    <div
                      key={compIdx}
                      className={`rounded-xl border border-border/80 border-t-2 ${
                        comp.isSelf ? "border-t-[#D95D39] bg-[#D95D39]/[0.02]" : "border-t-border bg-card"
                      } p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-colors hover:border-foreground/25`}
                    >
                      <div className="space-y-3">
                        <div className="flex justify-between items-center gap-2 border-b border-border/60 pb-2.5">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="font-serif-header text-base text-foreground truncate">
                              {comp.name}
                            </span>
                            {comp.isSelf && (
                              <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#C89B3C]/12 text-[#C89B3C] border border-[#C89B3C]/30">
                                Target
                              </span>
                            )}
                            {comp.insufficientData && (
                              <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                                Unreachable
                              </span>
                            )}
                          </div>
                          {comp.domain && (
                            <a
                              href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-[11px] text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                              title={`Visit ${comp.name} website (${comp.domain})`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>{comp.domain}</span>
                              <ExternalLink className="h-3 w-3 opacity-70" />
                            </a>
                          )}
                        </div>
                        <div className="text-xs text-foreground">
                          {cellContent}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW MODE 4: DEDICATED STRATEGY ADVISOR WORKSPACE */}
      {viewMode === "advisor" && (
        <div className="rounded-lg border border-border bg-card overflow-hidden h-[740px] flex flex-col">
          <AdvisorWorkspace report={report} />
        </div>
      )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
