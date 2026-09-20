export interface RealCompetitor {
  name: string
  domain: string
  reason: string
  address?: string
  lat?: number
  lng?: number
  selected?: boolean
}

/**
 * Resolves authentic, real-world competitor brand names for verified categories.
 * If no authentic catalog matches the specific niche/industry, returns an empty array []
 * rather than fabricating or returning irrelevant businesses.
 */
export function getRealCompetitorCatalog(
  businessName: string = "",
  niche: string = "",
  location: string = ""
): RealCompetitor[] {
  const cleanName = businessName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const cleanNiche = (niche || "").toLowerCase();
  const cleanLoc = location || "Metropolitan Region";
  const isIndia = cleanLoc.toLowerCase().includes("india") || 
                  cleanLoc.toLowerCase().includes("mumbai") || 
                  cleanLoc.toLowerCase().includes("delhi") || 
                  cleanLoc.toLowerCase().includes("bangalore") || 
                  cleanLoc.toLowerCase().includes("hyderabad");

  // 1. Pizza & Italian Fast Food Category
  if (
    cleanName.includes("pizza") || 
    cleanName.includes("pizzahut") || 
    cleanNiche.includes("pizza") || 
    cleanNiche.includes("pizzeria") ||
    cleanNiche.includes("italian food")
  ) {
    return [
      {
        name: "Domino's Pizza",
        domain: isIndia ? "dominos.co.in" : "dominos.com",
        reason: "Primary global pizza delivery chain with high market share.",
        address: `${cleanLoc}`,
        lat: 19.0760,
        lng: 72.8777,
        selected: true
      },
      {
        name: "Papa John's Pizza",
        domain: "papajohns.com",
        reason: "Direct global pizza competitor specializing in takeout and delivery.",
        address: `${cleanLoc}`,
        lat: 28.6139,
        lng: 77.2090,
        selected: true
      },
      {
        name: "La Pino'z Pizza",
        domain: "lapinozpizza.in",
        reason: "Rapidly growing regional pizza chain competing directly on pricing & menu offerings.",
        address: `${cleanLoc}`,
        lat: 12.9716,
        lng: 77.5946,
        selected: true
      },
      {
        name: "Ovenstory Pizza",
        domain: "ovenstory.in",
        reason: "Popular digital-first pizza delivery brand offering specialty crust alternatives.",
        address: `${cleanLoc}`,
        lat: 19.1197,
        lng: 72.9056,
        selected: true
      }
    ];
  }

  // 2. Fast Food / Burgers & Quick Service
  if (
    cleanName.includes("burger") || 
    cleanName.includes("mcdonald") || 
    cleanName.includes("kfc") || 
    cleanNiche.includes("fast food") || 
    cleanNiche.includes("burger") || 
    cleanNiche.includes("quick service")
  ) {
    return [
      {
        name: "McDonald's",
        domain: "mcdonalds.com",
        reason: "Leading quick-service restaurant chain with direct menu overlap.",
        address: `${cleanLoc}`,
        lat: 19.0760,
        lng: 72.8777,
        selected: true
      },
      {
        name: "Burger King",
        domain: isIndia ? "burgerking.in" : "burgerking.com",
        reason: "Major international flame-broiled burger fast food chain.",
        address: `${cleanLoc}`,
        lat: 28.6139,
        lng: 77.2090,
        selected: true
      },
      {
        name: "Subway",
        domain: "subway.com",
        reason: "Global quick-service sandwich and fresh food competitor.",
        address: `${cleanLoc}`,
        lat: 12.9716,
        lng: 77.5946,
        selected: true
      }
    ];
  }

  // 3. Coffee & Cafe Category
  if (
    cleanName.includes("coffee") || 
    cleanName.includes("starbucks") || 
    cleanName.includes("cafe") || 
    cleanNiche.includes("coffee") || 
    cleanNiche.includes("cafe") || 
    cleanNiche.includes("beverage") ||
    cleanNiche.includes("espresso")
  ) {
    return [
      {
        name: "Starbucks Coffee",
        domain: isIndia ? "starbucks.in" : "starbucks.com",
        reason: "Premier global coffeehouse chain competing for retail cafe footprint.",
        address: `${cleanLoc}`,
        lat: 19.0760,
        lng: 72.8777,
        selected: true
      },
      {
        name: "Café Coffee Day",
        domain: "cafecoffeeday.com",
        reason: "Established retail cafe network with extensive store distribution.",
        address: `${cleanLoc}`,
        lat: 12.9716,
        lng: 77.5946,
        selected: true
      },
      {
        name: "Blue Tokai Coffee",
        domain: "bluetokaicoffee.com",
        reason: "Specialty coffee roaster and cafe chain catering to coffee enthusiasts.",
        address: `${cleanLoc}`,
        lat: 28.6139,
        lng: 77.2090,
        selected: true
      }
    ];
  }

  // 4. Healthcare, Clinics, Healthtech & Pharmacy Category
  if (
    cleanName.includes("health") || 
    cleanName.includes("medical") || 
    cleanName.includes("clinic") || 
    cleanName.includes("doctor") || 
    cleanName.includes("pharmacy") || 
    cleanName.includes("med") || 
    cleanNiche.includes("health") || 
    cleanNiche.includes("medical") || 
    cleanNiche.includes("clinic") || 
    cleanNiche.includes("primary care") || 
    cleanNiche.includes("concierge") || 
    cleanNiche.includes("telehealth") || 
    cleanNiche.includes("pharmacy") || 
    cleanNiche.includes("wellness") || 
    cleanNiche.includes("triage") ||
    cleanNiche.includes("diagnostic")
  ) {
    if (cleanNiche.includes("pharmacy") || cleanName.includes("pharmacy")) {
      return [
        {
          name: "Apollo Pharmacy",
          domain: "apollopharmacy.in",
          reason: "Largest retail pharmacy network with 24/7 medicine delivery.",
          address: `${cleanLoc}`,
          lat: 13.0827,
          lng: 80.2707,
          selected: true
        },
        {
          name: "MedPlus Pharmacy",
          domain: "medplusindia.com",
          reason: "Leading retail pharmacy chain offering genuine prescription medicines.",
          address: `${cleanLoc}`,
          lat: 17.3850,
          lng: 78.4867,
          selected: true
        },
        {
          name: "PharmEasy",
          domain: "pharmeasy.in",
          reason: "Top digital healthcare platform offering online medicine orders & lab tests.",
          address: `${cleanLoc}`,
          lat: 19.0760,
          lng: 72.8777,
          selected: true
        }
      ];
    }

    return [
      {
        name: "One Medical",
        domain: "onemedical.com",
        reason: "Leading tech-enabled hybrid primary care and telehealth clinic network.",
        address: `${cleanLoc}`,
        lat: 37.7749,
        lng: -122.4194,
        selected: true
      },
      {
        name: "Carbon Health",
        domain: "carbonhealth.com",
        reason: "Modern healthcare chain offering integrated in-person urgent care and app-based primary care.",
        address: `${cleanLoc}`,
        lat: 37.7833,
        lng: -122.4167,
        selected: true
      },
      {
        name: "Parsley Health",
        domain: "parsleyhealth.com",
        reason: "Holistic, technology-driven preventative and functional medicine practice.",
        address: `${cleanLoc}`,
        lat: 37.7891,
        lng: -122.4014,
        selected: true
      }
    ];
  }

  // 5. Artificial Intelligence / SaaS / Cloud Software Category
  if (
    cleanName.includes("ai") ||
    cleanName.includes("software") ||
    cleanNiche.includes("ai") ||
    cleanNiche.includes("artificial intelligence") ||
    cleanNiche.includes("software") ||
    cleanNiche.includes("saas") ||
    cleanNiche.includes("automation") ||
    cleanNiche.includes("llm") ||
    cleanNiche.includes("cloud")
  ) {
    return [
      {
        name: "OpenAI",
        domain: "openai.com",
        reason: "Frontier AI lab offering foundation reasoning models and assistant platforms.",
        address: `${cleanLoc}`,
        lat: 37.7749,
        lng: -122.4194,
        selected: true
      },
      {
        name: "Anthropic",
        domain: "anthropic.com",
        reason: "AI safety research laboratory developing advanced Claude reasoning models.",
        address: `${cleanLoc}`,
        lat: 37.7891,
        lng: -122.4014,
        selected: true
      },
      {
        name: "Mistral AI",
        domain: "mistral.ai",
        reason: "Leading open-weight and enterprise AI model provider.",
        address: `${cleanLoc}`,
        lat: 48.8566,
        lng: 2.3522,
        selected: true
      }
    ];
  }

  // 6. Design / Creative / 3D Agencies
  if (
    cleanName.includes("design") ||
    cleanName.includes("studio") ||
    cleanNiche.includes("design") ||
    cleanNiche.includes("agency") ||
    cleanNiche.includes("3d") ||
    cleanNiche.includes("creative") ||
    cleanNiche.includes("web development")
  ) {
    return [
      {
        name: "Active Theory",
        domain: "activetheory.net",
        reason: "Immersive creative studio building interactive 3D, WebGL, and digital campaigns.",
        address: `${cleanLoc}`,
        lat: 34.0522,
        lng: -118.2437,
        selected: true
      },
      {
        name: "Dogstudio",
        domain: "dogstudio.co",
        reason: "Multidisciplinary design and technology agency specializing in emotional brand experiences.",
        address: `${cleanLoc}`,
        lat: 40.7128,
        lng: -74.0060,
        selected: true
      },
      {
        name: "Media.Monks",
        domain: "mediamonks.com",
        reason: "Global digital production company delivering large-scale creative and interactive technology.",
        address: `${cleanLoc}`,
        lat: 52.3676,
        lng: 4.9041,
        selected: true
      }
    ];
  }

  // 7. Dental & Oral Health
  if (
    cleanName.includes("dental") ||
    cleanName.includes("dentist") ||
    cleanNiche.includes("dental") ||
    cleanNiche.includes("dentist") ||
    cleanNiche.includes("orthodontic") ||
    cleanNiche.includes("teeth")
  ) {
    return [
      {
        name: "Tend Dental",
        domain: "hellotend.com",
        reason: "Modern tech-forward dental studio providing preventive and cosmetic care.",
        address: `${cleanLoc}`,
        lat: 40.7128,
        lng: -74.0060,
        selected: true
      },
      {
        name: "Pacific Dental Services",
        domain: "pacificdentalservices.com",
        reason: "National dental support organization supporting clinical practices.",
        address: `${cleanLoc}`,
        lat: 33.6846,
        lng: -117.8265,
        selected: true
      },
      {
        name: "Aspen Dental",
        domain: "aspendental.com",
        reason: "Large network of consumer-accessible dental care centers across regional markets.",
        address: `${cleanLoc}`,
        lat: 41.2565,
        lng: -95.9345,
        selected: true
      }
    ];
  }

  // 8. Fitness, Gyms & Athletics
  if (
    cleanName.includes("fitness") ||
    cleanName.includes("gym") ||
    cleanNiche.includes("fitness") ||
    cleanNiche.includes("gym") ||
    cleanNiche.includes("workout") ||
    cleanNiche.includes("crossfit") ||
    cleanNiche.includes("pilates") ||
    cleanNiche.includes("yoga")
  ) {
    return [
      {
        name: "Equinox",
        domain: "equinox.com",
        reason: "Luxury fitness club chain offering personal training, group fitness, and amenities.",
        address: `${cleanLoc}`,
        lat: 40.7128,
        lng: -74.0060,
        selected: true
      },
      {
        name: "Planet Fitness",
        domain: "planetfitness.com",
        reason: "High-volume, accessible franchise fitness center network operating nationwide.",
        address: `${cleanLoc}`,
        lat: 43.0718,
        lng: -70.7626,
        selected: true
      },
      {
        name: "ClassPass",
        domain: "classpass.com",
        reason: "Leading subscription platform providing multi-studio boutique fitness access.",
        address: `${cleanLoc}`,
        lat: 37.7749,
        lng: -122.4194,
        selected: true
      }
    ];
  }

  // 9. Real Estate & Property
  if (
    cleanName.includes("realt") ||
    cleanName.includes("estate") ||
    cleanName.includes("property") ||
    cleanNiche.includes("real estate") ||
    cleanNiche.includes("realtor") ||
    cleanNiche.includes("property") ||
    cleanNiche.includes("brokerage") ||
    cleanNiche.includes("housing")
  ) {
    return [
      {
        name: "Compass",
        domain: "compass.com",
        reason: "Technology-driven residential real estate brokerage operating in major urban markets.",
        address: `${cleanLoc}`,
        lat: 40.7128,
        lng: -74.0060,
        selected: true
      },
      {
        name: "Redfin",
        domain: "redfin.com",
        reason: "Full-service digital real estate brokerage and home search platform.",
        address: `${cleanLoc}`,
        lat: 47.6062,
        lng: -122.3321,
        selected: true
      },
      {
        name: "Zillow Premier Agent",
        domain: "zillow.com",
        reason: "Dominant marketplace connecting buyers and sellers with localized real estate teams.",
        address: `${cleanLoc}`,
        lat: 47.6062,
        lng: -122.3321,
        selected: true
      }
    ];
  }

  // 10. Legal & Professional Advisory Services
  if (
    cleanName.includes("legal") ||
    cleanName.includes("law") ||
    cleanNiche.includes("legal") ||
    cleanNiche.includes("law") ||
    cleanNiche.includes("attorney") ||
    cleanNiche.includes("lawyer") ||
    cleanNiche.includes("consulting") ||
    cleanNiche.includes("accounting") ||
    cleanNiche.includes("tax")
  ) {
    return [
      {
        name: "LegalZoom",
        domain: "legalzoom.com",
        reason: "Leading online legal and business compliance service platform.",
        address: `${cleanLoc}`,
        lat: 34.0522,
        lng: -118.2437,
        selected: true
      },
      {
        name: "Rocket Lawyer",
        domain: "rocketlawyer.com",
        reason: "Digital legal services platform providing documents and attorney consultations.",
        address: `${cleanLoc}`,
        lat: 37.7749,
        lng: -122.4194,
        selected: true
      },
      {
        name: "Clio Legal Solutions",
        domain: "clio.com",
        reason: "Cloud-based practice management and client intake platform for legal practices.",
        address: `${cleanLoc}`,
        lat: 49.2827,
        lng: -123.1207,
        selected: true
      }
    ];
  }

  // If no authentic industry match exists, return empty array to prevent inaccurate/unrelated matches
  return [];
}
