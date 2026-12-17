const OPAQUE_REDIRECT_HOST_RE = /(?:^|\.)vertexaisearch\.cloud\.google\.com$/i;
const OPAQUE_REDIRECT_PATH_RE = /\/grounding-api-redirect\b/i;
const LOCAL_HOST_RE = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|.*\.local)$/i;
const STATIC_ASSET_RE = /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|woff2?|ttf|eot)(?:[?#]|$)/i;

/**
 * Validates and normalizes an external source URL, filtering out malformed URLs,
 * local addresses, static assets, and opaque search-engine redirect URLs.
 */
export function normalizeCleanSourceUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  const hasScheme = /^https?:\/\//i.test(trimmed);
  if (!hasScheme && !trimmed.includes(".")) return null;

  try {
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".") || LOCAL_HOST_RE.test(host)) {
      return null;
    }
    if (OPAQUE_REDIRECT_HOST_RE.test(host) || OPAQUE_REDIRECT_PATH_RE.test(parsed.pathname)) {
      return null;
    }
    if (STATIC_ASSET_RE.test(parsed.pathname)) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeSourceUrlList(urls?: string[], maxCount = 10): string[] {
  if (!Array.isArray(urls)) return [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const clean = normalizeCleanSourceUrl(raw);
    if (clean) {
      seen.add(clean);
      if (seen.size >= maxCount) break;
    }
  }
  return Array.from(seen);
}

export function filterCleanSources<T extends { uri?: string; title?: string }>(
  sources: T[],
  maxCount = 8
): T[] {
  if (!Array.isArray(sources)) return [];
  const deduped = new Map<string, T>();
  for (const item of sources) {
    const cleanUri = normalizeCleanSourceUrl(item?.uri);
    if (!cleanUri || deduped.has(cleanUri)) continue;
    deduped.set(cleanUri, { ...item, uri: cleanUri });
    if (deduped.size >= maxCount) break;
  }
  return Array.from(deduped.values());
}
