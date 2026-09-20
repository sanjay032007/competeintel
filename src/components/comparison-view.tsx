"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import { ArrowLeft, Table, LayoutGrid, Download, Share2, Coins, ListChecks, Compass, Info, Check, MapPin, Users, FileJson, ExternalLink, AlertCircle, MessageSquare, Globe, Navigation, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { stashAdvisorReport } from "@/lib/advisorSession"
import { AdvisorWorkspace } from "@/components/advisor-workspace"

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

  const [viewMode, setViewMode] = useState<ViewMode>(isLocalScale ? "map" : "table")
  const [isExporting, setIsExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState<string | null>(null)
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
      setExportMessage("Opening browser print settings... Choose 'Save as PDF' to export.")
      setTimeout(() => {
        setIsExporting(false)
        setExportMessage(null)
        window.print()
      }, 1000)
    } else if (type === "JSON") {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))
      const downloadAnchor = document.createElement("a")
      downloadAnchor.setAttribute("href", dataStr)
      downloadAnchor.setAttribute("download", `competeintel_audit_${report.businessName.toLowerCase().replace(/\s+/g, "_")}.json`)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()
      setExportMessage("Success: Raw audit JSON data downloaded.")
      setTimeout(() => setExportMessage(null), 3000)
    } else {
      setIsExporting(true)
      const shareUrl = `${window.location.origin}/?report=${report.id}`
      navigator.clipboard.writeText(shareUrl).then(() => {
        setIsExporting(false)
        setExportMessage(`Success: Shareable link copied to clipboard: ${shareUrl}`)
        setTimeout(() => setExportMessage(null), 4000)
      }).catch(() => {
        setIsExporting(false)
        setExportMessage("Error: Could not copy link to clipboard.")
        setTimeout(() => setExportMessage(null), 3000)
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
    if (a.includes("summary") || a.includes("category")) return <ListChecks className="h-4 w-4 text-primary" />
    if (a.includes("pricing")) return <Coins className="h-4 w-4 text-emerald-600" />
    if (a.includes("features") || a.includes("offer")) return <Layers className="h-4 w-4 text-amber-500" />
    if (a.includes("positioning") || a.includes("area")) return <Compass className="h-4 w-4 text-indigo-500" />
    if (a.includes("team") || a.includes("contact")) return <Users className="h-4 w-4 text-blue-500" />
    return <Info className="h-4 w-4 text-primary" />
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  }

  const cardVariants = {
    hidden: { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 90 } }
  }

  const aspectsToRender = isLocalSchema 
    ? ["Category", "What They Offer", "Service Area", "Contact Info"]
    : ["Product Summary", "Pricing", "Key Features", "Positioning", "Team Signal"]

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="flex items-center gap-3 bg-card p-1 pr-4 rounded border border-border shadow-sm">
          <Button
            variant="outline"
            size="icon"
            onClick={onBack}
            className="rounded shadow-sm border-border h-9 w-9 shrink-0 bg-card cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest leading-none">Active Analysis Matrix</span>
            </div>
            <h1 className="text-xl font-black tracking-tight text-foreground flex items-center gap-2 mt-0.5 leading-none font-serif-header">
              {report.businessName} Audit Report
            </h1>
          </div>
        </div>

        {/* View Mode controls & actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-lg bg-accent p-0.5 border border-border shadow-inner font-mono text-[9px] font-bold relative">
            {/* Geographic Map Tab - Only available for local or regional scale */}
            {isLocalScale && (
              <button
                onClick={() => setViewMode("map")}
                className={`p-1.5 px-3 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer relative z-10 ${viewMode === "map" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Geographic Map</span>
                {viewMode === "map" && (
                  <motion.span
                    layoutId="activeTabPill"
                    className="absolute inset-0 bg-card rounded border border-border shadow-sm -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </button>
            )}

            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 px-3 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer relative z-10 ${viewMode === "table" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Table className="h-3.5 w-3.5" />
              <span>Matrix Table</span>
              {viewMode === "table" && (
                <motion.span
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-card rounded border border-border shadow-sm -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>
            
            <button
              onClick={() => setViewMode("cards")}
              className={`p-1.5 px-3 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer relative z-10 ${viewMode === "cards" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Aspect Cards</span>
              {viewMode === "cards" && (
                <motion.span
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-card rounded border border-border shadow-sm -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>

            <button
              onClick={() => setViewMode("advisor")}
              className={`p-1.5 px-3 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer relative z-10 ${viewMode === "advisor" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <MessageSquare className="h-3.5 w-3.5 text-primary" />
              <span>Strategy Advisor</span>
              {viewMode === "advisor" && (
                <motion.span
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-card rounded border border-border shadow-sm -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={isExporting}
            onClick={() => handleExport("PDF")}
            className="gap-1.5 h-9 text-xs rounded border-border font-bold cursor-pointer paper-button bg-card"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export PDF</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleExport("link")}
            className="gap-1.5 h-9 text-xs rounded font-bold cursor-pointer paper-button bg-card border border-border"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share Report</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("JSON")}
            className="gap-1.5 h-9 text-xs rounded font-bold cursor-pointer paper-button bg-card border border-border"
          >
            <FileJson className="h-3.5 w-3.5 text-primary" />
            <span>Export JSON</span>
          </Button>

          <Button
            size="sm"
            onClick={handleOpenAdvisor}
            className="gap-1.5 h-9 text-xs rounded font-bold cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 border border-primary/25 shadow-sm"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Open Strategy Advisor</span>
          </Button>
        </div>
      </div>

      {/* Export status notifier */}
      {exportMessage && (
        <div className={`p-3.5 rounded border text-xs font-bold text-center transition-all ${exportMessage.includes("Success") ? "bg-green-500/5 border-green-500/20 text-green-700 dark:text-green-400" : "bg-primary/5 border-primary/20 text-primary animate-pulse"}`}>
          {exportMessage}
        </div>
      )}

      {/* Business Meta summary */}
      <Card className="bg-card shadow-sm border border-border overflow-hidden relative paper-shadow folded-corner">
        <div className="absolute top-0 bottom-0 left-0 w-1 bg-primary" />
        <CardContent className="p-5 flex items-start gap-4">
          <div className="p-2.5 rounded border border-border bg-accent text-primary flex items-center justify-center shrink-0 mt-1">
            <Info className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <p className="text-[9px] font-black text-primary uppercase tracking-widest">Target Profile Context</p>
              <span className="text-[9px] font-black bg-accent border border-border px-1.5 rounded text-muted-foreground uppercase">{report.scale} Scale</span>
              <span className="text-[9px] font-black bg-primary/10 border border-primary/20 px-1.5 rounded text-primary uppercase">{isLocalSchema ? "Local Schema" : "Website Schema"}</span>
              {report.location && (
                <span className="text-[9px] font-black bg-accent border border-border px-1.5 rounded text-muted-foreground uppercase flex items-center gap-1">
                  <MapPin className="h-2.5 w-2.5" /> {report.location}
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-foreground leading-relaxed">
              &quot;{report.description}&quot;
            </p>
          </div>
        </CardContent>
      </Card>

      {/* VIEW MODE 1: MATRIX TABLE */}
      {viewMode === "table" && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="overflow-x-auto rounded border border-border bg-card shadow-sm"
        >
          <table className="w-full border-collapse text-left min-w-[900px]">
            <thead>
              <tr className="bg-accent/40 border-b border-border">
                <th className="p-5 text-xs font-black text-muted-foreground uppercase tracking-widest w-[210px] border-r border-border font-serif-header">
                  Comparison Aspect
                </th>
                {report.competitors.map((comp, idx) => (
                  <th
                    key={idx}
                    className={`p-5 text-sm font-black border-r border-border last:border-0 relative font-serif-header ${comp.isSelf ? "bg-primary/[0.04] dark:bg-primary/[0.02]" : ""}`}
                  >
                    {comp.isSelf && (
                      <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />
                    )}
                    <div className="flex items-center gap-3">
                      <div className={`h-8 w-8 rounded-full border border-dashed text-xs font-serif-header font-black flex items-center justify-center shrink-0 rotate-[-3deg] shadow-[inset_1px_1px_2px_rgba(0,0,0,0.15)] ${comp.isSelf ? "border-primary/45 bg-accent/40 text-primary" : "border-zinc-400 bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"}`}>
                        {comp.name[0].toUpperCase()}
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-foreground font-black tracking-tight">{comp.name}</span>
                          {comp.isSelf && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/20 uppercase tracking-wide">
                              Target
                            </span>
                          )}
                          {comp.insufficientData && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wide">
                              Unreachable
                            </span>
                          )}
                          {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wide">
                              Limited Data
                            </span>
                          )}
                        </div>
                        {comp.domain && (
                          <a
                            href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-primary hover:text-primary/80 font-bold underline flex items-center gap-1 mt-0.5 transition-colors cursor-pointer group"
                            title={`Visit ${comp.name} website (${comp.domain})`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="truncate max-w-[140px]">{comp.domain}</span>
                            <ExternalLink className="h-2.5 w-2.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </a>
                        )}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {aspectsToRender.map((aspect, aspectIdx) => (
                <tr key={aspectIdx} className="border-b border-border/70 hover:bg-accent/10 transition-colors last:border-0">
                  <td className="p-5 font-black text-xs text-foreground uppercase tracking-wider border-r border-border bg-accent/20 font-serif-header">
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
                        className={`p-5 text-xs leading-relaxed font-semibold border-r border-border last:border-0 align-top ${comp.isSelf ? "bg-primary/[0.04] dark:bg-primary/[0.02] text-foreground font-bold" : "text-muted-foreground"}`}
                      >
                        {isUnreachable ? (
                          <span className="italic text-muted-foreground/70 flex items-center gap-1.5 text-[11px]">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            <span>Website unreachable (no data)</span>
                          </span>
                        ) : listVal && listVal.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {listVal.map((item, iidx) => (
                              <span key={iidx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-card border border-border text-[10px] font-bold text-foreground shadow-sm">
                                <Check className="h-3 w-3 text-emerald-600 shrink-0 stroke-[3]" />
                                <span>{item}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span>{textVal}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      )}

      {/* VIEW MODE 2: GEOGRAPHIC MAP (Only rendered for local or regional scale audits) */}
      {isLocalScale && (
        <div className={viewMode === "map" ? "block" : "hidden"}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-[500px] bg-accent/20 border border-border rounded-xl relative overflow-hidden shadow-inner flex items-center justify-center">
            {/* Real Street-Level OpenStreetMap Container */}
            <div className="absolute inset-0 z-0 bg-background" ref={mapRef} />
            
            {report.competitors.filter(c => c.lat !== undefined && c.lng !== undefined).length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/50 backdrop-blur-sm z-10 text-center p-6">
                <MapPin className="h-8 w-8 text-muted-foreground mb-3" />
                <h3 className="text-sm font-black text-foreground uppercase tracking-widest font-serif-header">No Geographic Data</h3>
                <p className="text-xs text-muted-foreground mt-2 max-w-sm">The grounding engine did not return reliable coordinates for these competitors to render on the map.</p>
              </div>
            )}
            
            <div className="absolute top-4 left-4 flex gap-2 z-[400]">
              <span className="text-[10px] font-black uppercase tracking-widest bg-background border border-border px-2 py-1 rounded shadow-sm text-foreground flex items-center gap-1.5">
                <MapPin className="h-3 w-3 text-primary" /> Local Market Radius
              </span>
            </div>

            <div className="absolute top-4 right-4 flex gap-2 z-[400]">
              <button
                onClick={() => setMapStyle(mapStyle === "street" ? "satellite" : "street")}
                className="text-[9px] font-black uppercase tracking-widest bg-background/95 backdrop-blur-xs border border-border px-2.5 py-1.5 rounded shadow-sm text-foreground hover:bg-accent transition-all cursor-pointer font-sans active:scale-95 flex items-center gap-1.5"
              >
                <Layers className="h-3 w-3 text-primary" />
                <span>{mapStyle === "street" ? "Satellite Layer" : "Street Layer"}</span>
              </button>
            </div>
          </div>
          
          <div className="lg:col-span-1 h-[500px] overflow-y-auto space-y-4 pr-2">
            {report.competitors.map((comp, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
                onClick={() => setActiveMapPin(idx)}
                className={`p-4 rounded-xl border transition-all cursor-pointer relative overflow-hidden paper-shadow ${comp.isSelf ? "border-primary bg-primary/5" : "border-border bg-card"} ${activeMapPin === idx ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""}`}
              >
                {comp.isSelf && <div className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />}
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="font-extrabold text-sm text-foreground font-serif-header">{comp.name}</h4>
                      {comp.isSelf && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary uppercase tracking-wide">Target</span>}
                      {comp.insufficientData && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wide">Unreachable</span>}
                      {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wide">Limited Data</span>}
                    </div>
                    {comp.address && (
                      <div className="space-y-1 mt-1.5">
                        <div className="text-[10px] text-primary font-bold flex items-center gap-1 bg-primary/10 px-2 py-1 rounded border border-primary/20">
                          <MapPin className="h-3 w-3 shrink-0 text-primary" />
                          <span className="truncate"><b>Exact:</b> {comp.address}</span>
                        </div>
                        {comp.lat !== undefined && comp.lng !== undefined && (
                          <div className="flex items-center gap-1.5 font-mono text-[8.5px] text-muted-foreground flex-wrap">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent/60 border border-border">
                              <Globe className="h-2.5 w-2.5 text-primary shrink-0" />
                              <span>{comp.lat.toFixed(4)}°N, {comp.lng.toFixed(4)}°E</span>
                            </span>
                            {!comp.isSelf && selfComp && selfComp.lat !== undefined && selfComp.lng !== undefined && (
                              <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-extrabold bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1">
                                <Navigation className="h-2.5 w-2.5 shrink-0" />
                                <span>{calculateDistance(selfComp.lat, selfComp.lng, comp.lat, comp.lng) || "Local"}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={`h-6 w-6 rounded-full border border-dashed flex items-center justify-center text-[10px] font-black font-serif-header rotate-[-3deg] ${comp.isSelf ? "border-primary text-primary" : "border-muted-foreground text-muted-foreground"}`}>
                    {comp.name[0]}
                  </div>
                </div>
                
                <div className="space-y-3 mt-3">
                  {isLocalSchema ? (
                    <>
                      <div>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block mb-0.5">Category</span>
                        <p className="text-xs font-semibold text-foreground">{comp.category || "Local Service"}</p>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">What They Offer</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(comp.whatTheyOffer || comp.keyFeatures || []).slice(0, 2).map((item, fidx) => (
                            <span key={fidx} className="px-2 py-0.5 rounded border border-border bg-accent text-[9px] font-bold text-foreground">
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block mb-0.5">Pricing</span>
                        <p className="text-xs font-semibold text-foreground">{comp.pricing}</p>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">Key Features</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(comp.keyFeatures || []).slice(0, 2).map((feat, fidx) => (
                            <span key={fidx} className="px-2 py-0.5 rounded border border-border bg-accent text-[9px] font-bold text-foreground">
                              {feat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* VIEW MODE 3: ASPECT CARDS */}
      {viewMode === "cards" && (
        <div className="space-y-8">
          {aspectsToRender.map((aspect, aspectIdx) => (
            <div key={aspectIdx} className="space-y-3.5">
              <div className="flex items-center gap-2.5 pb-2 border-b border-border">
                <div className="p-2 rounded bg-accent border border-border shadow-sm flex items-center justify-center">
                  {getAspectIcon(aspect)}
                </div>
                <h3 className="text-base font-black text-foreground uppercase tracking-wider font-serif-header">{aspect}</h3>
              </div>

              <motion.div 
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="grid grid-cols-1 md:grid-cols-3 gap-6"
              >
                {report.competitors.map((comp, compIdx) => {
                  let cellContent: React.ReactNode = null
                  
                  if (comp.insufficientData) {
                    cellContent = (
                      <div className="flex items-center gap-2 text-xs italic text-muted-foreground/75 py-2">
                        <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                        <span>Website unreachable or returned no content</span>
                      </div>
                    )
                  } else if (isLocalSchema) {
                    if (aspect === "Category") cellContent = <p className="leading-relaxed font-bold">{comp.category || comp.productSummary}</p>
                    else if (aspect === "Service Area") cellContent = <p className="leading-relaxed">{comp.serviceArea || comp.address || report.location}</p>
                    else if (aspect === "Contact Info") cellContent = <p className="leading-relaxed font-semibold">{comp.contactInfo || comp.positioning}</p>
                    else if (aspect === "What They Offer") {
                      const offers = comp.whatTheyOffer || comp.keyFeatures || []
                      cellContent = (
                        <div className="flex flex-wrap gap-2 mt-1">
                          {offers.map((item, fidx) => (
                            <span key={fidx} className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-accent border border-border text-[10px] font-bold text-foreground">
                              <Check className="h-3 w-3 text-emerald-600 shrink-0 stroke-[3]" />
                              <span>{item}</span>
                            </span>
                          ))}
                        </div>
                      )
                    }
                  } else {
                    if (aspect === "Product Summary") cellContent = <p className="leading-relaxed">{comp.productSummary}</p>
                    else if (aspect === "Pricing") cellContent = <p className="font-bold text-primary">{comp.pricing}</p>
                    else if (aspect === "Positioning") cellContent = <p className="leading-relaxed italic">{comp.positioning}</p>
                    else if (aspect === "Team Signal") cellContent = <p className="leading-relaxed text-muted-foreground">{comp.teamSignal || "Not publicly listed"}</p>
                    else if (aspect === "Key Features") {
                      const feats = comp.keyFeatures || []
                      cellContent = (
                        <div className="flex flex-wrap gap-2 mt-1">
                          {feats.map((feat, fidx) => (
                            <span key={fidx} className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-accent border border-border text-[10px] font-bold text-foreground">
                              <Check className="h-3 w-3 text-emerald-600 shrink-0 stroke-[3]" />
                              <span>{feat}</span>
                            </span>
                          ))}
                        </div>
                      )
                    }
                  }

                  return (
                    <motion.div
                      key={compIdx}
                      variants={cardVariants}
                      whileHover={{ y: -4 }}
                      className="h-full"
                    >
                      <Card
                        className={`h-full border transition-all relative overflow-hidden paper-shadow paper-shadow-hover ${comp.isSelf ? "border-primary bg-primary/[0.04] dark:bg-primary/[0.02]" : "border-border bg-card"}`}
                      >
                        {comp.isSelf && (
                          <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />
                        )}
                        <CardHeader className="p-4 pb-2 border-b border-border/50">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-sm font-extrabold text-foreground font-serif-header">
                                {comp.name}
                              </CardTitle>
                              {comp.isSelf && (
                                <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 uppercase tracking-wide">
                                  Target
                                </span>
                              )}
                            </div>
                            {comp.domain && (
                              <a
                                href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-mono text-primary hover:underline flex items-center gap-1 font-bold cursor-pointer transition-colors group"
                                title={`Visit ${comp.name} website (${comp.domain})`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span>{comp.domain}</span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                              </a>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="p-4 text-xs font-medium text-foreground leading-relaxed">
                          {cellContent}
                        </CardContent>
                      </Card>
                    </motion.div>
                  )
                })}
              </motion.div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW MODE 4: DEDICATED STRATEGY ADVISOR WORKSPACE */}
      {viewMode === "advisor" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden h-[760px] flex flex-col"
        >
          <AdvisorWorkspace report={report} />
        </motion.div>
      )}
    </div>
  )
}
