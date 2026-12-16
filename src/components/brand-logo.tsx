import React from "react"

export function BrandLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Left competitor column */}
      <rect
        x="3"
        y="10"
        width="4.5"
        height="10"
        rx="1.2"
        fill="currentColor"
        fillOpacity="0.28"
      />
      {/* Center benchmark pillar (terracotta) */}
      <rect
        x="9.75"
        y="4"
        width="4.5"
        height="16"
        rx="1.2"
        fill="#D95D39"
      />
      {/* Right competitor column */}
      <rect
        x="16.5"
        y="13"
        width="4.5"
        height="7"
        rx="1.2"
        fill="currentColor"
        fillOpacity="0.28"
      />
      {/* Architectural baseline */}
      <path
        d="M2 20.5H22"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}
