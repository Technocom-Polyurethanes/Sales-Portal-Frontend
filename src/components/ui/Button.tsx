import type { ButtonHTMLAttributes, ReactNode } from "react"

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "subtle-danger"
export type ButtonSize = "sm" | "md"

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary border border-primary hover:bg-primary-hover",
  secondary: "bg-surface text-ink border border-line hover:bg-page",
  ghost: "bg-transparent text-primary border border-transparent hover:bg-primary-soft",
  danger: "bg-danger/5 text-danger border border-danger/30 hover:bg-danger hover:text-on-danger",
  "subtle-danger": "bg-transparent text-danger border border-line-soft hover:bg-danger/10 hover:border-danger/40 hover:text-danger",
}

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm sm:h-10",
}

export default function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  children,
  className = "",
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      aria-busy={loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      disabled={disabled || loading}
      type="button"
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
        />
      ) : (
        icon
      )}
      {children}
    </button>
  )
}
