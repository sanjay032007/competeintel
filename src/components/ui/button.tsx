import * as React from "react"
import { cn } from "@/lib/utils"

import { Loader2 } from "lucide-react"

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "link" | "danger"
  size?: "sm" | "md" | "lg" | "icon"
  isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        className={cn(
          "group inline-flex items-center justify-center gap-2 rounded-md text-xs sm:text-sm font-medium transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:scale-100 active:scale-[0.98] cursor-pointer select-none",
          // Variants
          variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90 btn-depth-primary btn-sheen",
          variant === "secondary" && "bg-secondary text-secondary-foreground hover:bg-accent border border-border hover:border-foreground/20 btn-depth-secondary btn-sheen",
          variant === "outline" && "border border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground hover:border-foreground/20 btn-depth-secondary btn-sheen",
          variant === "ghost" && "text-foreground hover:bg-accent hover:text-accent-foreground",
          variant === "link" && "text-primary underline-offset-4 hover:underline",
          variant === "danger" && "bg-destructive text-white hover:bg-destructive/90 btn-depth-primary btn-sheen",
          // Sizes
          size === "sm" && "h-8 px-3 text-xs",
          size === "md" && "h-9 px-4 text-xs sm:text-sm",
          size === "lg" && "h-10 px-5 text-sm",
          size === "icon" && "h-8 w-8 p-0",
          className
        )}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-current opacity-80" />
        )}
        {children}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button }
