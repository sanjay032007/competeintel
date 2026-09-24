"use client"

import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Search, Loader2, Check, X, ShieldAlert, Cpu, Database, Layers, ArrowRight, Play, Terminal, CircleCheck, Globe, Copy, CheckCheck, Folder, FileCode, CheckCircle2, LocateFixed, AlertCircle, ExternalLink, Compass, Tag, Zap, Target, Radio, Crosshair, Gauge, Flame, TrendingDown, Navigation, ChevronRight, Info, Lightbulb, RotateCcw, Plus, Sparkles, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CompetitorItem, CompanyData, AuditReport, SchemaType, LocalFields, isCompetitorThinData } from "@/lib/mockData"
import { geocodeAddress } from "@/lib/geocoding"
import { useAuth } from "@/lib/authContext"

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
            businessName: target.name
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in transition-all">
      <motion.div 
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl overflow-hidden bg-card border border-border paper-shadow relative flex flex-col max-h-[88vh] rounded-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-accent/30 backdrop-blur-sm z-10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-primary text-primary-foreground border border-primary/10 flex items-center justify-center shadow-sm">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-foreground flex items-center gap-1.5 leading-none font-serif-header">
                Competitor Audit Wizard
              </h2>
              <p className="text-[9px] text-muted-foreground mt-1.5 font-bold uppercase tracking-wider">Search Grounding & Scraping Pipeline</p>
            </div>
          </div>
          {!isScraping && !isGrounding && (
            <button
              onClick={onClose}
              className="p-2 rounded border border-border hover:bg-accent text-muted-foreground hover:text-foreground transition-all shadow-sm bg-card cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Wizard Steps indicator */}
        <div className="flex border-b border-border text-[9px] font-bold bg-accent/20 uppercase tracking-widest relative z-10">
          <div className={`flex-1 py-4 text-center border-b-2 transition-all ${step === 1 ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>
            1. Profile Details
          </div>
          <div className={`flex-1 py-4 text-center border-b-2 transition-all ${step === 2 ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>
            2. Grounding Search
          </div>
          <div className={`flex-1 py-4 text-center border-b-2 transition-all ${step === 3 ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>
            3. Scraping Extraction
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 relative z-10">
          <AnimatePresence mode="wait">
            {/* STEP 1: INPUT FORM */}
            {step === 1 && (
              <motion.div 
                key="step-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-5"
              >
                {guestGateError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-amber-600 dark:text-amber-400">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{guestGateError}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">
                      Create a free account in seconds to run unlimited competitor audits, save your analysis history, and chat with the AI Advisor.
                    </p>
                    <div className="pt-1">
                      <Button
                        type="button"
                        onClick={() => {
                          onClose()
                          onRequireAuth?.()
                        }}
                        className="h-8 px-4 text-[10px] font-black uppercase tracking-wider bg-primary text-primary-foreground gap-1.5 cursor-pointer paper-button"
                      >
                        <User className="h-3.5 w-3.5" />
                        <span>Sign Up for Free</span>
                      </Button>
                    </div>
                  </motion.div>
                )}

                {!user && !guestGateError && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-primary/10 border border-primary/20 text-xs text-muted-foreground font-medium">
                    <span className="flex items-center gap-1.5 font-bold text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                      1 Free Guest Audit
                    </span>
                    <span className="text-[11px] font-semibold text-foreground/80">No account required for your first audit</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                    Business Name <span className="text-primary">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Joe's Pizza or Helix Medical"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full h-11 px-4 rounded border border-border bg-background text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all outline-none font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                      Have a website? <span className="text-muted-foreground font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. helixmedical.com"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      className="w-full h-11 px-4 rounded border border-border bg-background text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all outline-none font-semibold"
                    />
                  </div>

                  <div className="space-y-1.5 relative">
                    <div className="flex justify-between items-end">
                      <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                        Location / Service Area
                      </label>
                      <button 
                        type="button"
                        onClick={handleAutoLocate}
                        disabled={isLocating}
                        className="text-[9px] font-bold text-primary flex items-center gap-1 hover:underline disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {isLocating ? <Loader2 className="h-3 w-3 animate-spin" /> : <LocateFixed className="h-3 w-3" />}
                        {isLocating ? "Locating..." : "Auto-Locate"}
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. Austin, TX"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full h-11 px-4 rounded border border-border bg-background text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all outline-none font-semibold"
                    />
                  </div>
                </div>

                {/* PATH C: Manual Description Fallback automatically revealed if search fails */}
                {showManualFallback && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="space-y-2 p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <AlertCircle className="h-4 w-4" />
                      <span>{resolutionError || "We couldn't find your business online."}</span>
                    </div>
                    <label className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                      Briefly describe what you do: <span className="text-destructive">*</span>
                    </label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Local family-owned Italian pizzeria offering stone-baked pizzas, catering, and delivery in downtown Austin..."
                      value={manualDescription}
                      onChange={(e) => setManualDescription(e.target.value)}
                      className="w-full p-3 rounded border border-amber-500/30 bg-background text-foreground text-sm focus:border-amber-500 transition-all outline-none resize-none font-semibold"
                    />
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* STEP 2: GROUNDING SEARCH */}
            {step === 2 && (
              <motion.div 
                key="step-2"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-6"
              >
                {isGrounding ? (
                  <div className="py-4 space-y-6 text-center">
                    {/* High-Tech Animated Radar Screen */}
                    <div className="space-y-2">
                      <div className="relative w-44 h-44 mx-auto flex items-center justify-center rounded-full bg-zinc-950 border border-emerald-500/30 overflow-hidden shadow-[0_0_25px_rgba(16,185,129,0.2)]">
                        {/* Radar concentric grid lines */}
                        <div className="absolute inset-2 rounded-full border border-emerald-500/20" />
                        <div className="absolute inset-8 rounded-full border border-emerald-500/20" />
                        <div className="absolute inset-16 rounded-full border border-emerald-500/20" />
                        <div className="absolute w-full h-px bg-emerald-500/20" />
                        <div className="absolute h-full w-px bg-emerald-500/20" />

                        {/* Rotating Radar Sweep Beam */}
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ repeat: Infinity, duration: isBoosted ? 1.2 : 3.2, ease: "linear" }}
                          className="absolute inset-0 origin-center"
                        >
                          <div className="w-1/2 h-1/2 bg-gradient-to-br from-emerald-500/40 via-emerald-500/10 to-transparent [clip-path:polygon(100%_100%,_0_100%,_100%_0)]" />
                        </motion.div>

                        {/* Center Target Indicator */}
                        <div className="absolute w-3 h-3 rounded-full bg-primary animate-ping" />
                        <div className="absolute w-2 h-2 rounded-full bg-primary" />

                        {/* Interactive Clickable Radar Blips */}
                        <button
                          type="button"
                          onClick={() => setClickedBlip("SIGNAL-01: Local Pharmacy (0.8km away)")}
                          className="absolute top-10 left-12 w-3.5 h-3.5 rounded-full bg-emerald-400 animate-pulse hover:scale-150 transition-all cursor-pointer shadow-[0_0_10px_#34d399] z-20"
                          title="Click to lock signal"
                        />
                        <button
                          type="button"
                          onClick={() => setClickedBlip("SIGNAL-02: Regional Hub (2.4km away)")}
                          className="absolute bottom-10 right-12 w-3.5 h-3.5 rounded-full bg-amber-400 animate-pulse hover:scale-150 transition-all cursor-pointer shadow-[0_0_10px_#fbbf24] z-20"
                          title="Click to lock signal"
                        />
                        <button
                          type="button"
                          onClick={() => setClickedBlip("SIGNAL-03: Direct Competitor (1.5km away)")}
                          className="absolute top-12 right-10 w-3.5 h-3.5 rounded-full bg-indigo-400 animate-pulse hover:scale-150 transition-all cursor-pointer shadow-[0_0_10px_#818cf8] z-20"
                          title="Click to lock signal"
                        />
                      </div>

                      {/* Active Radar Blip Feedback Banner */}
                      {clickedBlip ? (
                        <motion.div 
                          initial={{ opacity: 0, scale: 0.95 }} 
                          animate={{ opacity: 1, scale: 1 }}
                          className="text-[10px] font-mono font-bold text-emerald-400 bg-zinc-900 border border-emerald-500/40 px-3 py-1 rounded-full mx-auto w-fit shadow-sm flex items-center gap-1.5"
                        >
                          <Radio className="h-3 w-3 text-emerald-400 animate-pulse" />
                          <span>{clickedBlip}</span>
                        </motion.div>
                      ) : (
                        <p className="text-[9px] text-muted-foreground font-mono flex items-center justify-center gap-1.5">
                          <Info className="h-3 w-3 text-primary shrink-0" />
                          <span>Radar: Tap any pulsing blip above to scan target signal</span>
                        </p>
                      )}
                    </div>
                    <div className="space-y-2 max-w-md mx-auto">
                      <h3 className="text-base font-bold text-foreground font-serif-header">Mapping Competitor Footprint...</h3>
                      <div className="space-y-2 text-left bg-accent/30 p-4 rounded-lg border border-border font-mono text-xs">
                        {groundingQueries.map((q, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            {q.status === "pending" && <div className="h-2 w-2 rounded-full bg-muted-foreground/30" />}
                            {q.status === "active" && <Loader2 className="h-3 w-3 text-primary animate-spin" />}
                            {q.status === "done" && <Check className="h-3.5 w-3.5 text-green-500 font-bold" />}
                            {q.status === "error" && <X className="h-3.5 w-3.5 text-red-500 font-bold" />}
                            <span className={q.status === "active" ? "text-primary font-bold" : "text-muted-foreground"}>{q.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Intel Hub Widget while waiting */}
                    <div className="p-4 rounded-xl border border-primary/20 bg-card shadow-sm space-y-3 text-left max-w-md mx-auto">
                      <div className="flex items-center justify-between border-b border-border pb-2">
                        <div className="flex items-center gap-2">
                          <Compass className="h-4 w-4 text-amber-500" />
                          <span className="text-xs font-black text-foreground uppercase tracking-wider font-serif-header">Interactive Intel Hub</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsBoosted(!isBoosted)}
                          className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded border transition-all cursor-pointer flex items-center gap-1.5 ${isBoosted ? "bg-emerald-500 text-white border-emerald-600 shadow-sm" : "bg-accent border-border text-muted-foreground hover:text-foreground"}`}
                        >
                          <Gauge className={`h-3 w-3 ${isBoosted ? "text-white animate-pulse" : "text-amber-500"}`} />
                          <span>{isBoosted ? "Engine Turbo 2X" : "Accelerate Engine"}</span>
                        </button>
                      </div>

                      {/* Interactive Tip Carousel */}
                      <div className="bg-accent/40 p-3 rounded-lg border border-border space-y-1.5 relative overflow-hidden">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            {(() => {
                              const TipIcon = intelTips[currentTipIndex].icon
                              return (
                                <div className="h-5 w-5 rounded bg-primary/10 border border-primary/25 flex items-center justify-center text-primary shadow-xs">
                                  <TipIcon className="h-3 w-3" />
                                </div>
                              )
                            })()}
                            <span className="text-[9.5px] font-black text-primary uppercase tracking-widest">{intelTips[currentTipIndex].title}</span>
                            <span className="text-[7.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-accent border border-border text-muted-foreground">{intelTips[currentTipIndex].tag}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCurrentTipIndex((prev) => (prev + 1) % intelTips.length)}
                            className="text-[9px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer group"
                          >
                            <span>Next Tip</span>
                            <ChevronRight className="h-3 w-3 text-primary group-hover:translate-x-0.5 transition-transform" />
                          </button>
                        </div>
                        <p className="text-xs text-foreground font-medium leading-relaxed">
                          &quot;{intelTips[currentTipIndex].text}&quot;
                        </p>
                      </div>

                      {/* Interactive Mini Poll */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[9.5px] font-black text-muted-foreground uppercase tracking-wider block">Quick Poll: What is your primary audit goal?</span>
                        <div className="grid grid-cols-3 gap-2">
                          {pollOptions.map((opt, oidx) => {
                            const OptIcon = opt.icon
                            return (
                              <button
                                key={oidx}
                                type="button"
                                onClick={() => setPollSelected(oidx)}
                                className={`p-2 rounded border text-[9.5px] font-bold transition-all text-left flex flex-col justify-between cursor-pointer group ${pollSelected === oidx ? "border-primary bg-primary/10 text-primary shadow-sm" : "border-border bg-accent/20 text-muted-foreground hover:text-foreground"}`}
                              >
                                <div className="flex items-center justify-between w-full mb-1">
                                  <span className="text-[7px] font-mono font-extrabold uppercase px-1 py-0.5 rounded bg-card border border-border text-muted-foreground group-hover:text-primary">{opt.tag}</span>
                                  <OptIcon className="h-3 w-3 text-primary opacity-70 group-hover:opacity-100" />
                                </div>
                                <span className="leading-tight">{opt.label}</span>
                                {pollSelected !== null && (
                                  <span className="text-[8px] font-black text-primary mt-1">{opt.percentage}% selected</span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Fallback Notice & Retry State */}
                    {discoveryFallbackNotice && (
                      <div className="flex items-center justify-between p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                          <span className="font-medium">{discoveryFallbackNotice}</span>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={runGroundingDiscovery}
                          className="h-7 px-2.5 text-[11px] font-bold border-amber-500/40 hover:bg-amber-500/20 text-foreground cursor-pointer shrink-0 ml-2"
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Retry Live Search
                        </Button>
                      </div>
                    )}

                    <div className="flex justify-between items-center bg-accent/40 p-3 rounded-lg border border-border">
                      <div>
                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Matched Market Niche</span>
                        <h4 className="text-sm font-bold text-foreground">{discoveredCompetitors.length} Competitors Found</h4>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded bg-primary/10 border border-primary/20 text-primary uppercase">
                        {businessScale} scale
                      </span>
                    </div>

                    {/* Empty State when 0 competitors returned */}
                    {discoveredCompetitors.length === 0 ? (
                      <div className="p-5 text-center rounded-lg border border-border bg-card space-y-3">
                        <div className="mx-auto w-9 h-9 rounded-full bg-accent/80 flex items-center justify-center text-muted-foreground">
                          <Search className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-foreground">No Direct Competitors Identified</h4>
                          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                            Search index did not return matching competitors for this specific niche. Add your direct peers manually below or retry search:
                          </p>
                        </div>
                        <div className="flex items-center justify-center gap-2 pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={runGroundingDiscovery}
                            className="h-8 text-xs font-bold gap-1.5"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry Grounding
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => setShowManualCompInput(true)}
                            className="h-8 text-xs font-bold gap-1.5"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Competitor
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Select Competitors to Scrape & Analyze:</label>
                          <button
                            type="button"
                            onClick={() => setShowManualCompInput(!showManualCompInput)}
                            className="text-[10px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Add Competitor Manually</span>
                          </button>
                        </div>
                        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                          {discoveredCompetitors.map((comp, idx) => (
                            <div
                              key={idx}
                              onClick={() => toggleCompetitor(idx)}
                              className={`p-3.5 rounded-lg border text-left cursor-pointer transition-all flex items-start justify-between gap-3 ${comp.selected ? "bg-card border-primary/40 shadow-sm" : "bg-accent/20 border-border opacity-60"}`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-sm text-foreground">{comp.name}</span>
                                  <a
                                    href={comp.domain.startsWith('http') ? comp.domain : `https://${comp.domain}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[10px] text-primary hover:underline font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    title={`Visit ${comp.name} website (${comp.domain})`}
                                  >
                                    <span>({comp.domain})</span>
                                    <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                                  </a>
                                </div>
                                {comp.reason && <p className="text-xs text-muted-foreground leading-relaxed">{comp.reason}</p>}
                              </div>
                              <div className={`h-5 w-5 rounded border flex items-center justify-center shrink-0 mt-0.5 ${comp.selected ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
                                {comp.selected && <Check className="h-3 w-3 stroke-[3]" />}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Manual Competitor Input Form */}
                    {showManualCompInput && (
                      <div className="p-3.5 rounded-lg border border-primary/30 bg-accent/30 space-y-3">
                        <div className="text-xs font-bold text-foreground flex items-center justify-between">
                          <span>Add Direct Competitor</span>
                          <button
                            type="button"
                            onClick={() => setShowManualCompInput(false)}
                            className="text-muted-foreground hover:text-foreground text-xs cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Competitor Name (e.g. Apex Health)"
                            value={customCompName}
                            onChange={(e) => setCustomCompName(e.target.value)}
                            className="p-2 text-xs rounded border border-border bg-card text-foreground font-medium"
                          />
                          <input
                            type="text"
                            placeholder="Domain (e.g. apexhealth.com)"
                            value={customCompDomain}
                            onChange={(e) => setCustomCompDomain(e.target.value)}
                            className="p-2 text-xs rounded border border-border bg-card text-foreground font-medium"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowManualCompInput(false)}
                            className="h-7 text-xs"
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            disabled={!customCompName.trim() || !customCompDomain.trim()}
                            onClick={handleAddCustomCompetitor}
                            className="h-7 text-xs font-bold gap-1"
                          >
                            <Plus className="h-3 w-3" />
                            Add to Audit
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
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-5"
              >
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wider font-semibold">
                    <span className="text-foreground flex items-center gap-1.5">
                      <Loader2 className={`h-3.5 w-3.5 text-primary ${isScraping ? "animate-spin" : ""}`} />
                      <span>{isScraping ? `Scraping & ${schemaType.toUpperCase()} Extraction` : "Extraction Complete"}</span>
                    </span>
                    <span className="text-primary font-black">{scrapingProgress}%</span>
                  </div>
                  <div className="w-full bg-accent h-2 rounded overflow-hidden border border-border">
                    <div
                      className="bg-primary h-full transition-all duration-300"
                      style={{ width: `${scrapingProgress}%` }}
                    />
                  </div>
                </div>

                {/* Multi-column Scraper Terminal IDE Layout */}
                <div className="space-y-4">
                  {isScraping && (
                    <>
                      <div className="w-full h-16 rounded-xl border border-primary/20 bg-primary/5 flex items-center justify-between px-8 relative overflow-hidden shadow-inner">
                        <div className="absolute inset-0 w-[200%] bg-[linear-gradient(90deg,transparent_0%,rgba(var(--primary),0.05)_50%,transparent_100%)] animate-sweep" />
                        <div className="relative z-10 flex flex-col items-center gap-1">
                          <Globe className="h-5 w-5 text-primary animate-pulse" />
                          <span className="text-[8px] font-bold text-primary uppercase tracking-widest">Web Node</span>
                        </div>
                        
                        <div className="flex-1 px-8 flex justify-center items-center relative h-full">
                          <div className="absolute left-6 right-6 h-px bg-primary/20 top-1/2" />
                          <div 
                            className="absolute left-6 h-px bg-primary top-1/2 transition-all duration-300" 
                            style={{ width: `calc(${scrapingProgress}% - 48px)` }} 
                          />
                          <div className="absolute left-6 right-6 top-1/2 h-full overflow-hidden flex items-center -translate-y-1/2">
                             <motion.div 
                                animate={{ x: ["-10%", "1000%"] }}
                                transition={{ repeat: Infinity, duration: isBoosted ? 0.6 : 1.2, ease: "linear" }}
                                className="w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_8px_2px_rgba(var(--primary),0.8)]"
                             />
                          </div>
                        </div>

                        <div className="relative z-10 flex flex-col items-center gap-1">
                          <Database className="h-5 w-5 text-primary animate-pulse" />
                          <span className="text-[8px] font-bold text-primary uppercase tracking-widest">Extracted</span>
                        </div>
                      </div>

                      {/* Interactive Hub Widget on Scraping screen */}
                      <div className="p-4 rounded-xl border border-primary/20 bg-card shadow-sm space-y-3 text-left">
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <Compass className="h-4 w-4 text-amber-500" />
                            <span className="text-xs font-black text-foreground uppercase tracking-wider font-serif-header">Interactive Intel Hub</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsBoosted(!isBoosted)}
                            className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded border transition-all cursor-pointer flex items-center gap-1.5 ${isBoosted ? "bg-emerald-500 text-white border-emerald-600 shadow-sm" : "bg-accent border-border text-muted-foreground hover:text-foreground"}`}
                          >
                            <Gauge className={`h-3 w-3 ${isBoosted ? "text-white animate-pulse" : "text-amber-500"}`} />
                            <span>{isBoosted ? "Engine Turbo 2X" : "Accelerate Engine"}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Tip Carousel */}
                          <div className="bg-accent/40 p-3 rounded-lg border border-border space-y-1.5 relative overflow-hidden flex flex-col justify-between">
                            <div className="flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                {(() => {
                                  const TipIcon = intelTips[currentTipIndex].icon
                                  return (
                                    <div className="h-5 w-5 rounded bg-primary/10 border border-primary/25 flex items-center justify-center text-primary shadow-xs">
                                      <TipIcon className="h-3 w-3" />
                                    </div>
                                  )
                                })()}
                                <span className="text-[9.5px] font-black text-primary uppercase tracking-widest">{intelTips[currentTipIndex].title}</span>
                                <span className="text-[7.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-accent border border-border text-muted-foreground">{intelTips[currentTipIndex].tag}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setCurrentTipIndex((prev) => (prev + 1) % intelTips.length)}
                                className="text-[9px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer group"
                              >
                                <span>Next Tip</span>
                                <ChevronRight className="h-3 w-3 text-primary group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            </div>
                            <p className="text-xs text-foreground font-medium leading-relaxed">
                              &quot;{intelTips[currentTipIndex].text}&quot;
                            </p>
                          </div>

                          {/* Mini Poll */}
                          <div className="space-y-1 bg-accent/20 p-3 rounded-lg border border-border">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-wider block">Quick Poll: What is your primary audit goal?</span>
                            <div className="space-y-1">
                              {pollOptions.map((opt, oidx) => {
                                const OptIcon = opt.icon
                                return (
                                  <button
                                    key={oidx}
                                    type="button"
                                    onClick={() => setPollSelected(oidx)}
                                    className={`w-full p-1.5 rounded border text-[9px] font-bold transition-all flex justify-between items-center cursor-pointer group ${pollSelected === oidx ? "border-primary bg-primary/10 text-primary shadow-sm" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[7px] font-mono font-extrabold uppercase px-1 py-0.5 rounded bg-accent border border-border text-muted-foreground group-hover:text-primary">{opt.tag}</span>
                                      <OptIcon className="h-3 w-3 text-primary opacity-70 group-hover:opacity-100" />
                                      <span>{opt.label}</span>
                                    </div>
                                    {pollSelected !== null && (
                                      <span className="text-[8px] font-black text-primary ml-1">{opt.percentage}%</span>
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* User-Friendly Domain Extraction Progress List */}
                  <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden paper-shadow">
                    <div className="p-3.5 border-b border-border/80 flex items-center justify-between bg-accent/20">
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-primary" />
                        <span className="text-xs font-black uppercase tracking-wider text-foreground font-serif-header">
                          Target Intelligence Extraction
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold bg-accent border border-border px-2 py-0.5 rounded text-muted-foreground">
                          {scrapedFiles.filter((f) => f.status === "done" || f.status === "error").length} / {scrapedFiles.length} Completed
                        </span>
                        {/* Hidden Dev Diagnostic toggle */}
                        <button
                          type="button"
                          onClick={() => setShowDevLogs((prev) => !prev)}
                          className="text-[9px] text-muted-foreground hover:text-foreground font-bold px-1.5 py-0.5 rounded hover:bg-accent transition-colors"
                          title="Toggle Developer Diagnostics (Ctrl+Shift+D)"
                        >
                          {showDevLogs ? "Hide Diagnostics" : "Diagnostics"}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 space-y-2 max-h-[260px] overflow-y-auto">
                      {scrapedFiles.map((file, idx) => {
                        const isTarget = file.isSelf
                        return (
                          <div
                            key={idx}
                            className={`p-2.5 rounded-lg border text-left transition-all flex items-center justify-between gap-3 ${
                              file.status === "active"
                                ? "border-primary/50 bg-primary/5 shadow-xs"
                                : file.status === "done"
                                ? "border-border bg-card"
                                : file.status === "error"
                                ? "border-amber-500/20 bg-amber-500/5"
                                : "border-border/60 bg-accent/10 opacity-70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div
                                className={`h-7 w-7 rounded-md border flex items-center justify-center shrink-0 text-xs font-serif-header font-black ${
                                  isTarget
                                    ? "bg-primary/10 border-primary/30 text-primary"
                                    : "bg-accent border-border text-muted-foreground"
                                }`}
                              >
                                {file.name[0]?.toUpperCase() || "C"}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-xs text-foreground truncate">
                                    {file.name}
                                  </span>
                                  {isTarget && (
                                    <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/20 uppercase tracking-wide">
                                      Target
                                    </span>
                                  )}
                                  {file.domain && (
                                    <span className="text-[10px] text-muted-foreground font-mono truncate">
                                      ({file.domain})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Status Indicator */}
                            <div className="shrink-0 flex items-center gap-1.5">
                              {file.status === "pending" && (
                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground">
                                  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                                  <span>Queued</span>
                                </div>
                              )}
                              {file.status === "active" && (
                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-primary animate-pulse bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  <span>Extracting Profile...</span>
                                </div>
                              )}
                              {file.status === "done" && (
                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                                  <Check className="h-3 w-3 stroke-[3]" />
                                  <span>Verified & Analyzed</span>
                                </div>
                              )}
                              {file.status === "error" && (
                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                                  <AlertCircle className="h-3 w-3" />
                                  <span>Public Data Recorded</span>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Developer Diagnostic Log Drawer (Hidden by default, gated by showDevLogs or Ctrl+Shift+D) */}
                  {showDevLogs && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-2 pt-2 border-t border-dashed border-border"
                    >
                      <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                        <div className="flex items-center gap-1.5">
                          <Terminal className="h-3.5 w-3.5 text-amber-500" />
                          <span className="font-bold text-amber-500">Developer Diagnostic Log (Raw Output)</span>
                        </div>
                        <button
                          type="button"
                          onClick={copyTerminalLogs}
                          className="text-[10px] px-2 py-0.5 rounded border border-border bg-card hover:bg-accent font-bold cursor-pointer"
                        >
                          {copiedLogs ? "Copied" : "Copy Raw Log"}
                        </button>
                      </div>

                      <div
                        ref={logContainerRef}
                        className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 h-[180px] overflow-y-auto text-[10px] font-mono leading-relaxed text-zinc-300 space-y-1 shadow-inner"
                      >
                        {scrapingLogs.map((log, idx) => (
                          <div key={idx} className="text-zinc-400">
                            {log}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-6 border-t border-border bg-accent/20 dark:bg-accent/5 backdrop-blur-sm z-10">
          <div className="text-xs text-muted-foreground font-bold">
            {step === 1 && "All parameters are processed securely."}
            {step === 2 && !isGrounding && `${discoveredCompetitors.filter(c => c.selected).length} direct competitors mapped.`}
            {step === 3 && isScraping && `Extracting ${schemaType.toUpperCase()} schema fields...`}
          </div>

          <div className="flex items-center gap-3">
            {step === 1 && (
              guestGateError ? (
                <Button
                  onClick={() => {
                    onClose()
                    onRequireAuth?.()
                  }}
                  className="gap-2 h-11 px-6 text-sm rounded font-bold shadow-md cursor-pointer paper-button bg-primary text-primary-foreground"
                >
                  <User className="h-4 w-4" />
                  <span>Sign Up to Run More</span>
                </Button>
              ) : (
                <Button
                  disabled={!businessName.trim() || (showManualFallback && !manualDescription.trim())}
                  onClick={runGroundingDiscovery}
                  className="gap-2 h-11 px-6 text-sm rounded font-bold shadow-md cursor-pointer paper-button"
                >
                  <span>Start Grounded Search</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )
            )}

            {step === 2 && !isGrounding && (
              <Button
                disabled={discoveredCompetitors.filter(c => c.selected).length === 0}
                onClick={runScrapingAndExtraction}
                className="gap-2 h-11 px-6 text-sm rounded font-bold shadow-md cursor-pointer paper-button"
              >
                <span>Scrape & Compile Matrix</span>
                <Play className="h-4 w-4 fill-current" />
              </Button>
            )}

            {step === 3 && completedReport && (
              <Button
                onClick={() => {
                  onComplete(completedReport)
                  onClose()
                }}
                className="gap-2 h-11 px-6 text-sm rounded font-bold shadow-md cursor-pointer paper-button bg-green-600 hover:bg-green-700 text-white"
              >
                <span>View Comparison Report</span>
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
