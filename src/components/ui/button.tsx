import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "link" | "danger"
  size?: "sm" | "md" | "lg" | "icon"
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    return (
      <button
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-97 cursor-pointer",
          // Variants
          variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90 shadow-md hover:shadow-primary/10",
          variant === "secondary" && "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/30",
          variant === "outline" && "border border-border/80 bg-background text-foreground hover:bg-accent hover:text-accent-foreground",
          variant === "ghost" && "text-foreground hover:bg-accent hover:text-accent-foreground",
          variant === "link" && "text-primary underline-offset-4 hover:underline",
          variant === "danger" && "bg-destructive text-white hover:bg-destructive/90 shadow-sm",
          // Sizes
          size === "sm" && "h-9 px-3.5 text-xs",
          size === "md" && "h-11 px-5",
          size === "lg" && "h-13 px-7 text-base",
          size === "icon" && "h-10 w-10 p-0",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }
