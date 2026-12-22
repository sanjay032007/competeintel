"use client"

import React, { useEffect, useState } from "react"
import { WifiOff, Wifi, RefreshCw } from "lucide-react"

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false)
  const [justReconnected, setJustReconnected] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null

    const handleOffline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer)
      setJustReconnected(false)
      setIsOffline(true)
    }

    const handleOnline = () => {
      setIsOffline(false)
      setJustReconnected(true)
      if (reconnectTimer) clearTimeout(reconnectTimer)
      reconnectTimer = setTimeout(() => {
        setJustReconnected(false)
      }, 3000)
    }

    if (!navigator.onLine) {
      setIsOffline(true)
    }

    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)

    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
      if (reconnectTimer) clearTimeout(reconnectTimer)
    }
  }, [])

  const handleRetry = () => {
    if (typeof window === "undefined") return
    if (navigator.onLine) {
      setIsOffline(false)
      setJustReconnected(true)
      setTimeout(() => setJustReconnected(false), 3000)
    }
  }

  if (!isOffline && !justReconnected) return null

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] px-4 w-full max-w-md pointer-events-none"
    >
      {isOffline ? (
        <div className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-full bg-[#1C1614]/95 backdrop-blur-md border border-[#D95D39]/55 shadow-[0_14px_40px_rgba(0,0,0,0.65)] text-[#FAF6F0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <WifiOff className="h-4 w-4 text-[#D95D39] shrink-0" />
            <span className="text-xs font-medium truncate">
              No internet connection — please reconnect
            </span>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D95D39]/15 hover:bg-[#D95D39]/25 border border-[#D95D39]/40 text-[11px] font-mono text-[#FAF6F0] shrink-0 cursor-pointer transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      ) : (
        <div className="pointer-events-auto flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#141A17]/95 backdrop-blur-md border border-emerald-500/45 shadow-[0_14px_40px_rgba(0,0,0,0.55)] text-emerald-300">
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span className="text-xs font-medium">Back online</span>
        </div>
      )}
    </div>
  )
}
