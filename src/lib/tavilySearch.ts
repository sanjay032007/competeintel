export interface SearchSource {
  title: string
  uri: string
}

export interface SearchResult {
  text: string
  sources: SearchSource[]
}

export async function searchWeb(query: string): Promise<SearchResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim()

  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not set")
  }

  const cleanQuery = query?.trim()
  if (!cleanQuery) {
    return {
      text: "Empty search query provided.",
      sources: []
    }
  }

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        api_key: apiKey,
        query: cleanQuery,
        search_depth: "basic",
        include_answer: true,
        max_results: 5
      })
    })

    if (!res.ok) {
      const errorText = await res.text().catch(() => "")
      console.warn(`[Tavily Search] API error (${res.status}):`, errorText)
      return {
        text: `Web search failed with status ${res.status}. Proceeding with existing audit data.`,
        sources: []
      }
    }

    const data = await res.json()

    let textParts: string[] = []
    if (data.answer) {
      textParts.push(`Key Insight: ${data.answer}`)
    }

    if (Array.isArray(data.results) && data.results.length > 0) {
      for (const item of data.results) {
        const title = item.title?.trim() || "Web Result"
        const snippet = item.content?.trim() || ""
        if (snippet) {
          textParts.push(`### ${title}\n${snippet}`)
        }
      }
    }

    const text = textParts.length > 0
      ? textParts.join("\n\n")
      : "No detailed web search results found for this query."

    const rawSources = (Array.isArray(data.results) ? data.results : [])
      .map((r: any) => ({
        title: r.title?.trim() || "Web Result",
        uri: r.url?.trim() || ""
      }))
      .filter((s: SearchSource) => Boolean(s.uri && s.uri.startsWith("http")))

    // De-duplicate sources by URI
    const uniqueSources: SearchSource[] = Array.from(new Map<string, SearchSource>(rawSources.map((s: SearchSource) => [s.uri, s])).values())

    return {
      text,
      sources: uniqueSources
    }
  } catch (err: any) {
    console.warn("[Tavily Search] Fetch error:", err?.message || err)
    return {
      text: `Web search currently unreachable (${err?.message || "timeout"}). Proceeding with audit data.`,
      sources: []
    }
  }
}
