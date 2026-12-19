"use client"

import { useState, useEffect, useRef } from "react"
import dynamic from "next/dynamic"
import { motion, AnimatePresence } from "framer-motion"

const DynamicRadarScanner3D = dynamic(
  () => import("./radar-scanner-3d").then((mod) => mod.RadarScanner3D),
  {
    ssr: false,
    loading: () => (
      <div className="w-36 h-36 mx-auto flex items-center justify-center rounded-full bg-muted/40 border border-border" />
    )
  }
)
import { Search, Loader2, Check, X, ShieldAlert, Cpu, Database, Layers, ArrowRight, Play, Terminal, CircleCheck, Globe, Copy, CheckCheck, Folder, FileCode, CheckCircle2, LocateFixed, AlertCircle, ExternalLink, Compass, Tag, Zap, Target, Radio, Crosshair, Gauge, Flame, TrendingDown, Navigation, ChevronRight, Info, Lightbulb, RotateCcw, Plus, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CompetitorItem, CompanyData, AuditReport, SchemaType, LocalFields, isCompetitorThinData } from "@/lib/mockData"
import { geocodeAddress } from "@/lib/geocoding"
import { useAuth } from "@/lib/authContext"
import { MOTION } from "@/lib/motion"

interface AnalysisWizardProps {
  isOpen: boolean
  onClose: () => void
  onComplete: (newReport: AuditReport) => void
  onRequireAuth?: () => void
  credits: number
  setCredits: React.Dispatch<React.SetStateAction<number>>
}

type WizardStep = 1 | 2 | 3

interface GroundingQuery {
  text: string
  status: "pending" | "active" | "done" | "error"
}

// Client-side deadline for grounding API calls. The server has its own
// timeout, but if a request hangs at the network level the wizard must
// fail fast and fall back to the catalog instead of spinning forever.
function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 35000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer))
}

function isAbortError(err: any): boolean {
  return err?.name === "AbortError" || /aborted/i.test(String(err?.message || ""))
}

export default function AnalysisWizard({ isOpen, onClose, onComplete, onRequireAuth, credits, setCredits }: AnalysisWizardProps) {
  const { user } = useAuth()
  const [step, setStep] = useState<WizardStep>(1)
  const [businessName, setBusinessName] = useState("")
  const [website, setWebsite] = useState("")
  const [description, setDescription] = useState("")
  const [location, setLocation] = useState("")
  const [isLocating, setIsLocating] = useState(false)
  
  // Path C Fallback States
  const [showManualFallback, setShowManualFallback] = useState(false)
  const [manualDescription, setManualDescription] = useState("")
  const [resolutionError, setResolutionError] = useState<string | null>(null)
  const [guestGateError, setGuestGateError] = useState<string | null>(null)

  // Load prefill business name if set by hero input
  useEffect(() => {
    if (isOpen && typeof window !== "undefined") {
      const prefill = sessionStorage.getItem("competeintel:prefill-business")
      if (prefill) {
        setBusinessName(prefill)
        sessionStorage.removeItem("competeintel:prefill-business")
      }
    }
  }, [isOpen])

  // Step 2 Grounding states
  const [isGrounding, setIsGrounding] = useState(false)
  const [groundingQueries, setGroundingQueries] = useState<GroundingQuery[]>([])
  const [discoveredCompetitors, setDiscoveredCompetitors] = useState<CompetitorItem[]>([])
  const [businessScale, setBusinessScale] = useState<"local" | "regional" | "national" | "startup">("startup")
  const [schemaType, setSchemaType] = useState<SchemaType>("scraped")
  const [selfLocalData, setSelfLocalData] = useState<LocalFields | null>(null)
  const [discoveryFallbackNotice, setDiscoveryFallbackNotice] = useState<string | null>(null)
  const [customCompName, setCustomCompName] = useState("")
  const [customCompDomain, setCustomCompDomain] = useState("")
  const [showManualCompInput, setShowManualCompInput] = useState(false)

  // Step 3 Scraping states
  const [isScraping, setIsScraping] = useState(false)
  const [scrapingProgress, setScrapingProgress] = useState(0)
  const [scrapingLogs, setScrapingLogs] = useState<string[]>([])
  const [completedReport, setCompletedReport] = useState<AuditReport | null>(null)
  
  // Target scraping items for progress visualization
  const [scrapedFiles, setScrapedFiles] = useState<{
    path: string
    name: string
    domain: string
    isSelf: boolean
    status: "pending" | "active" | "done" | "error"
  }[]>([])
  const [showDevLogs, setShowDevLogs] = useState(false)
  
  const logContainerRef = useRef<HTMLDivElement>(null)
  const [copiedLogs, setCopiedLogs] = useState(false)

  // Interactive Waiting Hub states (prevents user boredom during search & scraping)
  const [currentTipIndex, setCurrentTipIndex] = useState(0)
  const [pollSelected, setPollSelected] = useState<number | null>(null)
  const [isBoosted, setIsBoosted] = useState(false)
  const [clickedBlip, setClickedBlip] = useState<string | null>(null)
  const [selectedScrapedFile, setSelectedScrapedFile] = useState<string | null>(null)

  const intelTips = [
    { icon: Compass, title: "Map Visibility Impact", tag: "GEO-RADAR", text: "84% of local customers consult map apps before visiting a business. Verified pins boost foot traffic significantly." },
    { icon: Tag, title: "Pricing Differentiation", tag: "PRICE-GAP", text: "Highlighting pricing structure or clear service offerings increases conversion rates by up to 2.4x." },
    { icon: Zap, title: "Local SEO Citations", tag: "SERP-INDEX", text: "Having consistent business name, address, and contact details across search indexes improves organic map ranking." },
    { icon: Target, title: "Competitive Positioning", tag: "MARKET-SPACE", text: "Targeting unserved neighboring suburbs allows local services to capture high-margin demand with lower ad spend." }
  ]

  const pollOptions = [
    { label: "Spot competitor price gaps", tag: "PRICING", icon: TrendingDown, percentage: 48 },
    { label: "Discover unserved local areas", tag: "TERRITORY", icon: Navigation, percentage: 34 },
    { label: "Analyze feature differences", tag: "FEATURES", icon: Layers, percentage: 18 }
  ]

  // Auto-scroll logs
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }, [scrapingLogs])

  // Keyboard shortcut (Ctrl+Shift+D / Cmd+Shift+D) to toggle dev diagnostics
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        setShowDevLogs((prev) => !prev)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  if (!isOpen) return null

  const addLog = (msg: string) => setScrapingLogs(prev => [...prev, msg])

  const handleAutoLocate = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser")
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`)
          const data = await res.json()
          if (data && data.address) {
            const addr = data.address
            const parts = []
            
            if (addr.house_number && addr.road) {
              parts.push(`${addr.house_number} ${addr.road}`)
            } else if (addr.road) {
              parts.push(addr.road)
            } else if (addr.neighbourhood) {
              parts.push(addr.neighbourhood)
            } else if (addr.suburb) {
              parts.push(addr.suburb)
            }

            const city = addr.city || addr.town || addr.village || addr.county
            if (city) parts.push(city)
            
            if (addr.state) parts.push(addr.state)
            if (addr.postcode) parts.push(addr.postcode)

            if (parts.length > 0) {
              setLocation(parts.join(', '))
            } else if (data.display_name) {
              setLocation(data.display_name)
            }
          }
        } catch (e) {
          console.error("Error reverse geocoding:", e)
        } finally {
          setIsLocating(false)
        }
      },
      (error) => {
        console.error("Error getting location:", error)
        alert("Unable to retrieve your location. Please ensure location services are enabled.")
        setIsLocating(false)
      },
      { timeout: 10000 }
    )
  }

  // Run business resolution and grounding discovery (Branching Path A / B / C)
  const runGroundingDiscovery = async () => {
    if (!user) {
      if (onRequireAuth) {
        onRequireAuth()
      } else {
        alert("Authentication required to run a competitor audit. Please sign in.")
      }
      return
    }

    setResolutionError(null)
    setGuestGateError(null)
    setDiscoveryFallbackNotice(null)
    setIsGrounding(true)

    const hasWebsite = website.trim().length > 0

    try {
      let resolvedNiche = ""
      let resolvedScale: "local" | "regional" | "national" | "startup" = "startup"
      let currentSchema: SchemaType = hasWebsite ? "scraped" : "local"

      // PATH A: Website URL given -> Scrape & Classify
      if (hasWebsite) {
        const classifyRes = await fetch("/api/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessName, website, description, location })
        })
        if (!classifyRes.ok) {
          const errData = await classifyRes.json().catch(() => null)
          const errMsg = errData?.error || "Classification failed"
          if (classifyRes.status === 403 || errData?.code === "GUEST_AUDIT_EXHAUSTED" || errMsg.includes("used your free audit")) {
            setIsGrounding(false)
            setGuestGateError(errMsg)
            return
          }
          throw new Error(errMsg)
        }
        const classifyData = await classifyRes.json()
        resolvedNiche = classifyData.niche
        resolvedScale = classifyData.scale
        setBusinessScale(resolvedScale)

        setSchemaType("scraped")
        setStep(2)
        setGroundingQueries([
          { text: `Resolving domain ${website}...`, status: "active" },
          { text: `Querying Google search index for matching competitors...`, status: "pending" },
          { text: `Validating niche and operational scale...`, status: "pending" }
        ])

      } else if (showManualFallback && manualDescription.trim().length > 0) {
        // PATH C: User provided manual description after search yielded no results
        const classifyRes = await fetch("/api/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessName, description: manualDescription, location })
        })
        if (!classifyRes.ok) {
          const errData = await classifyRes.json().catch(() => null)
          const errMsg = errData?.error || "Classification failed"
          if (classifyRes.status === 403 || errData?.code === "GUEST_AUDIT_EXHAUSTED" || errMsg.includes("used your free audit")) {
            setIsGrounding(false)
            setGuestGateError(errMsg)
            return
          }
          throw new Error(errMsg)
        }
        const classifyData = await classifyRes.json()
        resolvedNiche = classifyData.niche
        resolvedScale = classifyData.scale
        setBusinessScale(resolvedScale)

        setSchemaType("local")
        setStep(2)
        setGroundingQueries([
          { text: `Processing user description...`, status: "active" },
          { text: `Searching for local & regional competitors...`, status: "pending" },
          { text: `Configuring local comparison matrix...`, status: "pending" }
        ])

        setSelfLocalData({
          category: resolvedNiche,
          whatTheyOffer: [manualDescription],
          serviceArea: location || "Local Service Region",
          contactInfo: "Provided directly by user"
        })

      } else {
        // PATH B: No website given -> Perform Gemini Search Grounding
        const resolveRes = await fetch("/api/resolve-business", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessName, location })
        })
        if (!resolveRes.ok) {
          const errData = await resolveRes.json().catch(() => null)
          const errMsg = errData?.error || "Business resolution failed"
          if (resolveRes.status === 403 || errData?.code === "GUEST_AUDIT_EXHAUSTED" || errMsg.includes("used your free audit")) {
            setIsGrounding(false)
            setGuestGateError(errMsg)
            return
          }
          throw new Error(errMsg)
        }
        const resolveData = await resolveRes.json()

        if (!resolveData.found || !resolveData.localData) {
          // Path B failed -> Reveal Path C manual fallback in UI
          setIsGrounding(false)
          setShowManualFallback(true)
          setResolutionError(`We couldn't find "${businessName}" online. Please briefly describe what you do to proceed.`)
          return
        }

        setSchemaType("local")
        setStep(2)
        setGroundingQueries([
          { text: `Resolved online footprint for ${businessName}...`, status: "done" },
          { text: `Querying search index for matching competitors...`, status: "active" },
          { text: `Validating niche and geographic area...`, status: "pending" }
        ])

        resolvedNiche = resolveData.niche
        resolvedScale = resolveData.scale || (location ? "local" : "regional")
        setBusinessScale(resolvedScale)
        setSelfLocalData(resolveData.localData)
      }

      setGroundingQueries(prev => [
        { ...prev[0], status: "done" },
        { ...prev[1], status: "active" },
        prev[2]
      ])

      // Discover Competitors with 22s client timeout
      let discoverData: any = null
      let usedFallback = false

      try {
        const discoverRes = await fetchWithTimeout("/api/discover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessName, niche: resolvedNiche, scale: resolvedScale, location })
        }, 26000)

        if (discoverRes.ok) {
          discoverData = await discoverRes.json()
          if (discoverData?.source === "fallback-catalog") {
            usedFallback = true
          }
        } else {
          usedFallback = true
        }
      } catch (discErr) {
        console.warn("Discovery request timed out or network failed, falling back to catalog:", discErr)
        usedFallback = true
      }
      
      setGroundingQueries(prev => [
        prev[0],
        { ...prev[1], status: "done" },
        { ...prev[2], status: "active" }
      ])

      await new Promise(resolve => setTimeout(resolve, 500))
      
      setGroundingQueries(prev => [
        prev[0], prev[1],
        { ...prev[2], status: "done" }
      ])

      const rawComps = (discoverData && Array.isArray(discoverData.competitors) && discoverData.competitors.length > 0)
        ? discoverData.competitors
        : []

      if (rawComps.length === 0) {
        setDiscoveryFallbackNotice("No matching competitors found automatically. Please enter your direct competitors below to proceed:")
        setShowManualCompInput(true)
      } else {
        setDiscoveryFallbackNotice(null)
      }

      const results = rawComps.map((item: any) => ({ ...item, selected: true }))
      setDiscoveredCompetitors(results)
      
    } catch (err: any) {
      console.error(err)
      if (err?.message?.includes("used your free audit")) {
        setStep(1)
        setIsGrounding(false)
        setGuestGateError(err.message)
        return
      }
      setGroundingQueries(prev => prev.map(q => q.status === "active" ? { ...q, status: "error" } : q))
      setDiscoveryFallbackNotice("Live grounding encountered an issue. Please enter your direct competitors below to proceed:")
      setDiscoveredCompetitors([])
      setShowManualCompInput(true)
    } finally {
      setIsGrounding(false)
    }
  }

  // Add custom competitor manually
  const handleAddCustomCompetitor = () => {
    if (!customCompName.trim() || !customCompDomain.trim()) return
    const cleanDomain = customCompDomain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
    const newComp: CompetitorItem = {
      name: customCompName.trim(),
      domain: cleanDomain,
      reason: "Direct competitor added by user for audit comparison.",
      address: location || "",
      selected: true
    }
    setDiscoveredCompetitors(prev => [newComp, ...prev])
    setCustomCompName("")
    setCustomCompDomain("")
    setShowManualCompInput(false)
  }

  // Toggle competitor selection
  const toggleCompetitor = (index: number) => {
    const updated = [...discoveredCompetitors]
    updated[index].selected = !updated[index].selected
    setDiscoveredCompetitors(updated)
  }

  // Run Scraping and extraction
  const runScrapingAndExtraction = async () => {
    setIsScraping(true)
    setStep(3)
    setScrapingProgress(5)
    
    const selectedComps = discoveredCompetitors.filter(c => c.selected)
    const targetDomain = website.trim()
    
    // Real-World Geocoding: Fetch exact real-world latitude and longitude for target business & competitors
    let selfLat: number | undefined = undefined
    let selfLng: number | undefined = undefined

    if (location.trim()) {
      const geo = await geocodeAddress(location.trim())
      if (geo) {
        selfLat = geo.lat
        selfLng = geo.lng
      }
    }

    // Geocode competitors based on their provided address or name + location
    const geocodedComps = await Promise.all(selectedComps.map(async (c) => {
      let lat = c.lat
      let lng = c.lng
      let compAddress = c.address || (location ? `${c.name}, ${location}` : "")

      if (compAddress && (lat === undefined || lng === undefined)) {
        const cGeo = await geocodeAddress(compAddress)
        if (cGeo) {
          lat = cGeo.lat
          lng = cGeo.lng
        }
      }
      return { ...c, address: compAddress, lat, lng }
    }))

    const totalTargets = [
      { name: businessName, domain: targetDomain, isSelf: true, address: location || "", lat: selfLat, lng: selfLng },
      ...geocodedComps.map(c => ({ name: c.name, domain: c.domain, isSelf: false, address: c.address, lat: c.lat, lng: c.lng }))
    ]

    const fileTargets = totalTargets.map(t => ({
      path: t.domain || t.name,
      name: t.name,
      domain: t.domain || "",
      isSelf: !!t.isSelf,
      status: "pending" as const
    }))
    setScrapedFiles(fileTargets)

    setScrapingLogs([
      `[System] Initializing Competitor Analysis pipeline (${schemaType.toUpperCase()} schema)...`,
      "[System] Loading Context.dev & Gemini APIs..."
    ])

    let currentProgress = 5
    const companiesData: CompanyData[] = []

    for (let idx = 0; idx < totalTargets.length; idx++) {
      const target = totalTargets[idx]
      const label = target.isSelf ? "Target business" : "Competitor"
      
      addLog(`\n[context.dev] Processing: ${label} -> ${target.name} (${target.domain})`)
      setScrapedFiles(prev => prev.map(f => (f.domain === target.domain || f.name === target.name) ? { ...f, status: "active" } : f))
      
      try {
        if (target.isSelf && (!target.domain || (schemaType === "local" && selfLocalData))) {
          // Self target with resolved local data or no website URL
          addLog(`[Success] Using user-provided profile for ${target.name}`)
          companiesData.push({
            name: target.name,
            domain: target.domain || "",
            isSelf: true,
            address: target.address,
            lat: target.lat,
            lng: target.lng,
            scale: businessScale,
            schemaType,
            ...(schemaType === "local" ? {
              category: selfLocalData?.category || "Local Business",
              whatTheyOffer: selfLocalData?.whatTheyOffer || (description ? [description] : [manualDescription || "Services provided"]),
              serviceArea: selfLocalData?.serviceArea || location || "Local Region",
              contactInfo: selfLocalData?.contactInfo || (location ? `Based in ${location}` : "Not publicly listed")
            } : {
              productSummary: description || manualDescription || `${target.name} operations and services`,
              pricing: "Contact directly for pricing",
              keyFeatures: description ? [description] : ["Custom client solutions"],
              positioning: `${target.name} provides direct services in ${location || "market"}`,
              teamSignal: "Independent business"
            })
          })
          setScrapedFiles(prev => prev.map(f => (f.domain === target.domain || f.name === target.name) ? { ...f, status: "done" } : f))
          continue
        }

        if (!target.domain) {
          addLog(`[Notice] No website domain provided for ${target.name}.`)
          companiesData.push({
            name: target.name,
            domain: "",
            isSelf: target.isSelf,
            address: target.address,
            lat: target.lat,
            lng: target.lng,
            scale: businessScale,
            schemaType,
            insufficientData: true,
            reason: "No website URL provided",
            ...(schemaType === "local" ? {
              category: "Local Business",
              whatTheyOffer: ["Competitor offering"],
              serviceArea: target.address || "Local Region",
              contactInfo: "Not publicly listed"
            } : {
              productSummary: `${target.name} competitor in ${location || "market"}`,
              pricing: "Not publicly listed",
              keyFeatures: ["Direct competitor"],
              positioning: "Competitor entered for comparison",
              teamSignal: "Not publicly listed"
            })
          })
          continue
        }

        // 1. Scrape domain or fetch content
        addLog(`[context.dev] Crawling pages for ${target.domain}...`)
        const scrapeRes = await fetch("/api/scrape", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domain: target.domain })
        })
        
        if (!scrapeRes.ok) throw new Error("Scraping request failed")
        const scrapeData = await scrapeRes.json()

        if (scrapeData.unreachable || !scrapeData.scrapedContent || scrapeData.scrapedContent.trim().length === 0) {
          addLog(`[Notice] Site unreachable for ${target.name}. Recorded as insufficient data.`)
          setScrapedFiles(prev => prev.map(f => (f.domain === target.domain || f.name === target.name) ? { ...f, status: "error" } : f))
          companiesData.push({
            name: target.name,
            domain: target.domain,
            isSelf: target.isSelf,
            address: target.address,
            lat: target.lat,
            lng: target.lng,
            scale: businessScale,
            schemaType,
            insufficientData: true,
            reason: "Website unreachable or returned no content",
            ...(schemaType === "local" ? {
              category: "Website Unreachable",
              whatTheyOffer: [],
              serviceArea: target.address || "Local Region",
              contactInfo: "Website unreachable or returned no content"
            } : {
              productSummary: "Website unreachable or returned no content",
              pricing: "Website unreachable or returned no content",
              keyFeatures: [],
              positioning: "Website unreachable or returned no content",
              teamSignal: "Website unreachable or returned no content"
            })
          })
          continue
        }
        
        addLog(`[Success] Scraped content for ${target.domain}.`)
        currentProgress += Math.floor(40 / totalTargets.length)
        setScrapingProgress(currentProgress)

        // 2. Extract matching schema fields
        addLog(`[Gemini] Extracting fields for ${schemaType.toUpperCase()} schema...`)
        const extractRes = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            domain: target.domain, 
            scrapedContent: scrapeData.scrapedContent,
            schemaType,
            businessName: target.name,
            workspaceKey: businessName || target.name,
            targetBusinessName: businessName || undefined,
            isSelf: target.isSelf
          })
        })
        
        if (!extractRes.ok) throw new Error("Extraction request failed")
        const extractData = await extractRes.json()
        
        addLog(`[Success] Extracted positioning fields for: ${target.name}`)
        setScrapedFiles(prev => prev.map(f => (f.domain === target.domain || f.name === target.name) ? { ...f, status: "done" } : f))
        
        const isThin = !extractData.insufficientData && isCompetitorThinData({
          ...extractData,
          schemaType
        })

        if (schemaType === "local") {
          companiesData.push({
            name: target.name,
            domain: target.domain,
            isSelf: target.isSelf,
            address: target.address,
            lat: target.lat,
            lng: target.lng,
            scale: businessScale,
            schemaType: "local",
            insufficientData: extractData.insufficientData,
            thinData: isThin,
            reason: extractData.reason,
            category: extractData.insufficientData ? "Website Unreachable" : (extractData.category || "Local Business"),
            whatTheyOffer: extractData.insufficientData ? [] : (extractData.whatTheyOffer || ["Local Services"]),
            serviceArea: extractData.serviceArea || target.address || "Local Region",
            contactInfo: extractData.insufficientData ? "Website unreachable or returned no content" : (extractData.contactInfo || "Public Listing")
          })
        } else {
          companiesData.push({
            name: target.name,
            domain: target.domain,
            isSelf: target.isSelf,
            address: target.address,
            lat: target.lat,
            lng: target.lng,
            scale: businessScale,
            schemaType: "scraped",
            insufficientData: extractData.insufficientData,
            thinData: isThin,
            reason: extractData.reason,
            productSummary: extractData.insufficientData 
              ? "Website unreachable or returned no content" 
              : (extractData.productSummary || extractData.positioning || description || "Company summary"),
            pricing: extractData.insufficientData 
              ? "Website unreachable or returned no content" 
              : (extractData.pricing || "Not publicly listed"),
            keyFeatures: extractData.insufficientData ? [] : (extractData.keyFeatures || []),
            positioning: extractData.insufficientData 
              ? "Website unreachable or returned no content" 
              : (extractData.positioning || "Not publicly listed"),
            teamSignal: extractData.insufficientData 
              ? "Website unreachable or returned no content" 
              : (extractData.teamSignal || "Not publicly listed")
          })
        }

      } catch (err: any) {
        addLog(`[Notice] Site unreachable for ${target.name}. Recorded as insufficient data.`)
        setScrapedFiles(prev => prev.map(f => (f.domain === target.domain || f.name === target.name) ? { ...f, status: "error" } : f))
        
        companiesData.push({
          name: target.name,
          domain: target.domain,
          isSelf: target.isSelf,
          address: target.address,
          lat: target.lat,
          lng: target.lng,
          scale: businessScale,
          schemaType,
          insufficientData: true,
          reason: "Website unreachable or returned no content",
          ...(schemaType === "local" ? {
            category: "Website Unreachable",
            whatTheyOffer: [],
            serviceArea: target.address || "Local Region",
            contactInfo: "Website unreachable or returned no content"
          } : {
            productSummary: "Website unreachable or returned no content",
            pricing: "Website unreachable or returned no content",
            keyFeatures: [],
            positioning: "Website unreachable or returned no content",
            teamSignal: "Website unreachable or returned no content"
          })
        })
      }

      currentProgress += Math.floor(50 / totalTargets.length)
      setScrapingProgress(Math.min(95, currentProgress))
    }

    addLog(`\n[System] All data points mapped. Compiling comparative matrix...`)
    setScrapingProgress(100)
    setIsScraping(false)

    const newReport: AuditReport = {
      id: "report-" + Date.now(),
      businessName,
      website: targetDomain,
      description: description || manualDescription || "",
      location,
      scale: businessScale,
      schemaType,
      createdAt: new Date().toISOString(),
      creditsUsed: 5 + (selectedComps.length * 4),
      competitors: companiesData
    }

    // If running as unauthenticated guest, record that the free audit has been completed
    if (!user) {
      try {
        await fetch("/api/guest-audit/complete", { method: "POST" });
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("competeintel:guest-audit-used"));
        }
      } catch (err) {
        console.warn("[AnalysisWizard] Failed to record guest audit completion:", err);
      }
    }

    setCompletedReport(newReport)
  }

  const copyTerminalLogs = () => {
    navigator.clipboard.writeText(scrapingLogs.join("\n"))
    setCopiedLogs(true)
    setTimeout(() => setCopiedLogs(false), 2000)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="analysis-wizard-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md p-3 sm:p-4 animate-fade-in transition-all"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-xl rounded-2xl border border-border/90 bg-card border-t-2 border-t-[#D95D39] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.65)] flex flex-col max-h-[88vh] overflow-hidden"
      >
        <div className="flex flex-col max-h-[88vh] overflow-hidden">
          {/* Header */}
          <div className="flex items-start justify-between px-6 pt-5 pb-4">
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C89B3C]">
                Audit Setup
              </div>
              <h2 id="analysis-wizard-title" className="font-serif-header text-2xl font-normal text-foreground tracking-tight leading-none">
                New audit
              </h2>
              <p className="text-xs text-muted-foreground pt-0.5">
                Discover real competitors and compare public pricing &amp; positioning.
              </p>
            </div>
            {!isScraping && !isGrounding && (
              <button
                onClick={onClose}
                className="group h-8 w-8 rounded-lg border border-border/70 bg-background/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label="Close wizard"
              >
                <X className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
              </button>
            )}
          </div>

          {/* Crisp Editorial Underline Step Tabs */}
          <div className="flex border-b border-border/70 px-6 gap-6">
            {[
              { num: 1, code: "01", label: "Profile" },
              { num: 2, code: "02", label: "Competitors" },
              { num: 3, code: "03", label: "Extraction" }
            ].map((s) => {
              const isActive = step === s.num
              const isCompleted = step > s.num
              return (
                <div
                  key={s.num}
                  className={`relative pb-3 text-[11px] sm:text-xs font-mono whitespace-nowrap flex items-center gap-1.5 border-b-2 -mb-px transition-colors duration-150 ${
                    isActive
                      ? "border-[#D95D39] text-foreground"
                      : isCompleted
                      ? "border-[#C89B3C]/60 text-[#C89B3C]"
                      : "border-transparent text-muted-foreground/70"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3 text-[#C89B3C] shrink-0" />
                  ) : (
                    <span className="text-[10px] opacity-70">{s.code}</span>
                  )}
                  <span>{s.label}</span>
                </div>
              )
            })}
          </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto px-6 py-5 relative">
          <AnimatePresence mode="wait">
            {/* STEP 1: INPUT FORM */}
            {step === 1 && (
              <motion.div 
                key="step-1"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
                className="space-y-4"
              >
                {guestGateError && (
                  <div className="p-4 rounded-xl border border-[#D95D39]/30 bg-[#D95D39]/5 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#D95D39]" />
                      <span>{guestGateError}</span>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">
                      Create an account to run unlimited competitor audits and use the strategy advisor.
                    </p>
                    <div className="pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onClose()
                          onRequireAuth?.()
                        }}
                        className="rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] px-4"
                      >
                        Sign up
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground block">
                    Business name <span className="text-[#D95D39]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Acme Analytics or Helix Medical"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-lg border border-border bg-background/70 text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-[#D95D39]/20 focus:border-[#D95D39] transition-all duration-150"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="min-h-6 flex items-center justify-between">
                      <label className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground block">
                        Website
                      </label>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. acmeanalytics.io"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-border bg-background/70 text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-[#D95D39]/20 focus:border-[#D95D39] transition-all duration-150"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="min-h-6 flex items-center justify-between">
                      <label className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground block">
                        Location
                      </label>
                      <button 
                        type="button"
                        onClick={handleAutoLocate}
                        disabled={isLocating}
                        className="group font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground px-2 py-0.5 rounded border border-border/70 bg-muted/20 hover:border-[#C89B3C]/60 flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {isLocating ? <Loader2 className="h-3 w-3 animate-spin text-[#D95D39]" /> : <LocateFixed className="h-3 w-3" />}
                        <span>Auto</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. Austin, TX or Global"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-border bg-background/70 text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-[#D95D39]/20 focus:border-[#D95D39] transition-all duration-150"
                    />
                  </div>
                </div>

                {/* PATH C: Manual Description Fallback automatically revealed if search fails */}
                {showManualFallback && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="space-y-2.5 p-4 rounded-xl border border-[#C89B3C]/35 bg-[#C89B3C]/5"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#C89B3C]" />
                      <span>{resolutionError || "We couldn't find your business online."}</span>
                    </div>
                    <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                      Briefly describe what you do <span className="text-[#D95D39]">*</span>
                    </label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Local family-owned Italian pizzeria offering stone-baked pizzas, catering, and delivery in downtown Austin..."
                      value={manualDescription}
                      onChange={(e) => setManualDescription(e.target.value)}
                      className="w-full p-3 rounded-xl border border-[#C89B3C]/35 bg-background/90 text-foreground text-xs leading-relaxed focus:border-[#D95D39]/60 focus:ring-2 focus:ring-[#D95D39]/15 transition-all outline-none resize-none"
                    />
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* STEP 2: GROUNDING SEARCH */}
            {step === 2 && (
              <motion.div 
                key="step-2"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
                className="space-y-6"
              >
                {isGrounding ? (
                  <div className="py-5 space-y-5 text-center">
                    {/* 3D Holographic Radar Scanner */}
                    <div className="relative mx-auto w-fit">
                      <div className="pointer-events-none absolute -inset-3 rounded-full border border-[#D95D39]/25 animate-ping [animation-duration:2.4s]" />
                      <DynamicRadarScanner3D />
                    </div>

                    <div className="space-y-3 max-w-sm mx-auto">
                      <div className="space-y-1">
                        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D95D39]">
                          Live Discovery
                        </div>
                        <h3 className="font-serif-header text-xl font-normal text-foreground">
                          Searching for competitors...
                        </h3>
                      </div>
                      <div className="space-y-2 text-left bg-muted/20 p-3.5 rounded-xl border border-border/80 text-xs">
                        {groundingQueries.map((q, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.2, delay: idx * 0.06 }}
                            className="flex items-center gap-2.5"
                          >
                            {q.status === "pending" && <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30 shrink-0" />}
                            {q.status === "active" && <Loader2 className="h-3.5 w-3.5 text-[#D95D39] animate-spin shrink-0" />}
                            {q.status === "done" && <Check className="h-3.5 w-3.5 text-[#C89B3C] shrink-0" />}
                            {q.status === "error" && <X className="h-3.5 w-3.5 text-destructive shrink-0" />}
                            <span className={q.status === "active" ? "text-foreground font-medium" : "text-muted-foreground"}>{q.text}</span>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Fallback Notice */}
                    {discoveryFallbackNotice && (
                      <div className="flex items-center justify-between p-3 rounded-xl border border-[#C89B3C]/30 bg-[#C89B3C]/5 text-xs">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />
                          <span>{discoveryFallbackNotice}</span>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={isGrounding}
                          onClick={runGroundingDiscovery}
                          className="h-7 text-xs rounded-full"
                        >
                          Retry
                        </Button>
                      </div>
                    )}

                    <div className="flex justify-between items-center pb-2.5 border-b border-border/70">
                      <div>
                        <h4 className="font-serif-header text-base font-normal text-foreground">{discoveredCompetitors.length} competitors found</h4>
                        <p className="text-xs text-muted-foreground">Select competitors to include in the comparative matrix</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowManualCompInput(!showManualCompInput)}
                        className="group text-xs font-medium text-muted-foreground hover:text-foreground px-3 py-1 rounded-full border border-border bg-background hover:border-[#D95D39]/50 flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all duration-120"
                      >
                        <Plus className="h-3 w-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
                        <span>Add manually</span>
                      </button>
                    </div>

                    {/* Empty State */}
                    {discoveredCompetitors.length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-border bg-card space-y-2.5">
                        <div className="font-serif-header text-base font-normal text-foreground">No competitors identified</div>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                          Search index returned no matching direct competitors. Add them manually or retry:
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={runGroundingDiscovery}
                            className="rounded-full"
                          >
                            Retry
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => setShowManualCompInput(true)}
                            className="rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0]"
                          >
                            Add competitor
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1.5">
                        {discoveredCompetitors.map((comp, idx) => (
                          <motion.div
                            key={comp.domain || comp.name || idx}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: Math.min(idx * 0.045, 0.25), ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => toggleCompetitor(idx)}
                            className={`p-3.5 rounded-lg border border-l-2 text-left cursor-pointer transition-all duration-150 active:scale-[0.99] flex items-start justify-between gap-3 ${
                              comp.selected
                                ? "bg-card border-border/80 border-l-[#D95D39] hover:border-foreground/30 shadow-2xs"
                                : "bg-muted/15 border-border/50 border-l-transparent opacity-65 hover:opacity-90"
                            }`}
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-[13px] text-foreground">{comp.name}</span>
                                <a
                                  href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="group/link text-[11px] font-mono text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors"
                                >
                                  <span>{comp.domain}</span>
                                  <ExternalLink className="h-2.5 w-2.5 opacity-60 transition-transform duration-120 group-hover/link:translate-x-0.5" />
                                </a>
                              </div>
                              {comp.reason && (
                                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{comp.reason}</p>
                              )}
                            </div>
                            <div className={`h-4.5 w-4.5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-150 ${
                              comp.selected ? "bg-[#D95D39] border-[#D95D39] text-[#FAF6F0]" : "border-border bg-background/60"
                            }`}>
                              {comp.selected && <Check className="h-3 w-3 stroke-[3]" />}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}

                    {/* Manual Competitor Input Form */}
                    {showManualCompInput && (
                      <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3">
                        <div className="text-xs font-medium text-foreground flex items-center justify-between">
                          <span>Add competitor</span>
                          <button
                            type="button"
                            onClick={() => setShowManualCompInput(false)}
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            placeholder="Company name"
                            value={customCompName}
                            onChange={(e) => setCustomCompName(e.target.value)}
                            className="h-9 px-3 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60"
                          />
                          <input
                            type="text"
                            placeholder="Website (e.g. domain.com)"
                            value={customCompDomain}
                            onChange={(e) => setCustomCompDomain(e.target.value)}
                            className="h-9 px-3 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowManualCompInput(false)}
                            className="rounded-full"
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            disabled={!customCompName.trim() || !customCompDomain.trim()}
                            onClick={handleAddCustomCompetitor}
                            className="rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0]"
                          >
                            Add to list
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 3: SCRAPING & EXTRACTION */}
            {step === 3 && (
              <motion.div 
                key="step-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
                className="space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground font-medium flex items-center gap-2">
                      {isScraping ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D95D39]" />
                      ) : (
                        <Check className="h-3.5 w-3.5 text-[#C89B3C]" />
                      )}
                      <span>{isScraping ? "Extracting competitor positioning..." : "Extraction complete"}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums px-2 py-0.5 rounded bg-muted/50 border border-border/60 text-foreground">
                      {scrapingProgress}%
                    </span>
                  </div>
                  <div className="w-full bg-muted/60 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-[#D95D39] to-[#C89B3C] h-full rounded-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${scrapingProgress}%` }}
                    />
                  </div>
                </div>

                {/* Extraction Target List */}
                <div className="rounded-xl border border-border/80 bg-card overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-border/70 flex items-center justify-between bg-muted/20 text-xs">
                    <span className="font-medium text-foreground">Targets</span>
                    <div className="flex items-center gap-2.5">
                      <span className="text-muted-foreground text-[11px]">
                        {scrapedFiles.filter((f) => f.status === "done" || f.status === "error").length} of {scrapedFiles.length} complete
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDevLogs((prev) => !prev)}
                        className="px-2 py-0.5 rounded-full border border-border/70 bg-background/70 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                      >
                        {showDevLogs ? "Hide log" : "Log"}
                      </button>
                    </div>
                  </div>

                  <div className="p-2.5 space-y-1.5 max-h-[240px] overflow-y-auto">
                    {scrapedFiles.map((file, idx) => {
                      const isTarget = file.isSelf
                      return (
                        <div
                          key={idx}
                          className="px-3 py-2.5 rounded-lg border border-border/60 bg-background/40 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="font-medium text-foreground truncate">{file.name}</span>
                            {isTarget && (
                              <span className="text-[10px] font-medium text-[#C89B3C] border border-[#C89B3C]/30 bg-[#C89B3C]/10 px-1.5 py-0.5 rounded-full shrink-0">
                                Target
                              </span>
                            )}
                            {file.domain && (
                              <span className="text-[11px] font-mono text-muted-foreground truncate">
                                {file.domain}
                              </span>
                            )}
                          </div>

                          <div className="shrink-0 text-xs min-w-[85px] text-right">
                            <AnimatePresence mode="wait">
                              {file.status === "pending" && (
                                <motion.span
                                  key="pending"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: MOTION.duration.fast, ease: MOTION.ease }}
                                  className="text-[11px] text-muted-foreground"
                                >
                                  Queued
                                </motion.span>
                              )}
                              {file.status === "active" && (
                                <motion.span
                                  key="active"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: MOTION.duration.fast, ease: MOTION.ease }}
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground"
                                >
                                  <Loader2 className="h-3 w-3 animate-spin text-[#D95D39]" />
                                  <span>Extracting</span>
                                </motion.span>
                              )}
                              {file.status === "done" && (
                                <motion.span
                                  key="done"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: MOTION.duration.fast, ease: MOTION.ease }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Done</span>
                                </motion.span>
                              )}
                              {file.status === "error" && (
                                <motion.span
                                  key="error"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: MOTION.duration.fast, ease: MOTION.ease }}
                                  className="text-[11px] text-[#C89B3C]"
                                >
                                  Limited data
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Developer Diagnostic Log Drawer */}
                {showDevLogs && (
                  <div className="space-y-1.5 pt-2 border-t border-border/70">
                    <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                      <span>Log output</span>
                      <button
                        type="button"
                        onClick={copyTerminalLogs}
                        className="hover:text-foreground cursor-pointer"
                      >
                        {copiedLogs ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <div
                      ref={logContainerRef}
                      className="rounded-xl border border-border bg-muted/30 p-3 h-[140px] overflow-y-auto text-[11px] font-mono leading-relaxed text-muted-foreground space-y-0.5"
                    >
                      {scrapingLogs.map((log, idx) => (
                        <div key={idx}>{log}</div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4 px-6 py-4 border-t border-border/70 bg-muted/10">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground text-center sm:text-left">
            {step === 1 && "Inputs processed securely"}
            {step === 2 && !isGrounding && `${discoveredCompetitors.filter(c => c.selected).length} competitors selected`}
            {step === 3 && isScraping && "Running extraction..."}
            {step === 3 && !isScraping && "Ready to view"}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {step === 1 && (
              guestGateError ? (
                <Button
                  onClick={() => {
                    onClose()
                    onRequireAuth?.()
                  }}
                  className="w-full sm:w-auto justify-center rounded-lg bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] px-5 h-10 text-xs font-medium cursor-pointer active:scale-[0.98] transition-all duration-150"
                >
                  Sign up
                </Button>
              ) : (
                <Button
                  disabled={!businessName.trim() || (showManualFallback && !manualDescription.trim()) || isGrounding}
                  isLoading={isGrounding}
                  onClick={runGroundingDiscovery}
                  className="group w-full sm:w-auto justify-center rounded-lg bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] px-5 h-10 text-xs font-medium cursor-pointer active:scale-[0.98] transition-all duration-150"
                >
                  <span className="whitespace-nowrap">Search competitors</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Button>
              )
            )}

            {step === 2 && !isGrounding && (
              <Button
                disabled={discoveredCompetitors.filter(c => c.selected).length === 0 || isScraping}
                isLoading={isScraping}
                onClick={runScrapingAndExtraction}
                className="group w-full sm:w-auto justify-center rounded-lg bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] px-5 h-10 text-xs font-medium cursor-pointer active:scale-[0.98] transition-all duration-150"
              >
                <span>Extract data</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Button>
            )}

            {step === 3 && completedReport && (
              <Button
                onClick={() => {
                  onComplete(completedReport)
                  onClose()
                }}
                className="group w-full sm:w-auto justify-center rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] px-5 h-9 shadow-sm cursor-pointer active:scale-[0.98] transition-all duration-120"
              >
                <span>Open report</span>
                <CheckCircle2 className="h-3.5 w-3.5 transition-transform duration-150 group-hover:scale-110" />
              </Button>
            )}
          </div>
        </div>
        </div>
      </motion.div>
    </div>
  )
}
