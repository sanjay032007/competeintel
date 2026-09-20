/**
 * Geocodes an address or location string into exact real-world latitude and longitude coordinates.
 * Uses OpenStreetMap Nominatim API.
 */
export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!address || !address.trim()) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "CompeteIntel-MarketAnalysis/1.0"
      }
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (data && Array.isArray(data) && data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lng = parseFloat(data[0].lon);
      if (!isNaN(lat) && !isNaN(lng)) {
        return { lat, lng };
      }
    }
  } catch (error) {
    console.error("Error geocoding address:", address, error);
  }

  return null;
}
