import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(dateStr: string) {
  const parts = dateStr.split("T")[0].split("-") // ["2026", "07", "16"]
  if (parts.length < 3) return dateStr
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const monthIdx = parseInt(parts[1], 10) - 1
  return `${months[monthIdx]} ${parseInt(parts[2], 10)}, ${parts[0]}`
}

export function formatDateTime(dateStr: string) {
  if (!dateStr) return ""
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return formatDate(dateStr)
    const baseDate = formatDate(dateStr)
    if (dateStr.includes("T") || dateStr.includes(":")) {
      const hours = d.getHours()
      const minutes = d.getMinutes().toString().padStart(2, "0")
      const ampm = hours >= 12 ? "PM" : "AM"
      const hour12 = hours % 12 || 12
      return `${baseDate} • ${hour12}:${minutes} ${ampm}`
    }
    return baseDate
  } catch {
    return formatDate(dateStr)
  }
}
