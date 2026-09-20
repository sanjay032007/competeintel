export interface CompetitorItem {
  name: string
  domain: string
  reason?: string
  address?: string
  lat?: number
  lng?: number
  selected?: boolean
}

export type SchemaType = "scraped" | "local"

export interface ScrapedFields {
  productSummary: string
  pricing: string
  keyFeatures: string[]
  positioning: string
  teamSignal?: string
}

export interface LocalFields {
  category: string
  whatTheyOffer: string[]
  serviceArea: string
  contactInfo: string
}

export interface ComparisonFields {
  productSummary?: string
  pricing?: string
  keyFeatures?: string[]
  positioning?: string
  teamSignal?: string
  // Local schema fields
  category?: string
  whatTheyOffer?: string[]
  serviceArea?: string
  contactInfo?: string
  // Insufficient data / unreachable website flags
  insufficientData?: boolean
  reason?: string
  // Thin data flag (crawled successfully but fields are mostly empty or not found)
  thinData?: boolean
}

export function isCompetitorThinData(c?: Partial<CompanyData> | null): boolean {
  if (!c) return false
  if (c.insufficientData) return false // Handled as unreachable
  if (c.thinData !== undefined) return c.thinData

  const emptyPatterns = [
    /not\s+publicly\s+listed/i,
    /not\s+found/i,
    /not\s+specified/i,
    /not\s+available/i,
    /website\s+unreachable/i,
    /no\s+content/i,
    /none\s+found/i,
    /unknown/i,
    /^n\/?a$/i,
  ]

  const isEmpty = (val?: string | null) => {
    if (!val || typeof val !== "string") return true
    const trimmed = val.trim()
    if (trimmed.length === 0) return true
    return emptyPatterns.some((p) => p.test(trimmed))
  }

  if (c.schemaType === "local") {
    let emptyCount = 0
    if (isEmpty(c.category)) emptyCount++
    const offersEmpty = !c.whatTheyOffer || c.whatTheyOffer.length === 0 || c.whatTheyOffer.every(isEmpty)
    if (offersEmpty) emptyCount++
    if (isEmpty(c.serviceArea)) emptyCount++
    if (isEmpty(c.contactInfo)) emptyCount++
    return offersEmpty || emptyCount >= 2
  }

  // Scraped schema: pricing, keyFeatures, positioning, productSummary
  let emptyCount = 0
  const pricingEmpty = isEmpty(c.pricing)
  if (pricingEmpty) emptyCount++
  const featuresEmpty = !c.keyFeatures || c.keyFeatures.length === 0 || c.keyFeatures.every(isEmpty)
  if (featuresEmpty) emptyCount++
  if (isEmpty(c.positioning)) emptyCount++
  if (isEmpty(c.productSummary)) emptyCount++

  // Scraped competitor is considered thin if pricing is not publicly listed/empty,
  // or key features are empty, or 2+ total fields are missing/empty
  return pricingEmpty || featuresEmpty || emptyCount >= 2
}

export interface CompanyData extends ComparisonFields {
  name: string
  domain?: string
  isSelf: boolean
  address?: string
  lat?: number
  lng?: number
  scale?: "local" | "regional" | "national" | "startup"
  schemaType?: SchemaType
}

export interface AuditReport {
  id: string
  businessName: string
  website?: string
  description?: string
  location?: string
  scale?: "local" | "regional" | "national" | "startup"
  schemaType?: SchemaType
  createdAt: string
  creditsUsed: number
  competitors: CompanyData[]
}


export const MOCK_HISTORY: AuditReport[] = []
