import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import type { ReactNode } from "react"

import { sileo, Toaster } from "sileo"

import { useTranslation } from "../../i18n/I18nProvider"

import "sileo/styles.css"

export type ToastTone = "success" | "info" | "warning" | "error"

export type ToastAction = {
  label: string

  onClick: () => void
}

type ToastContextValue = {
  notify: (
    message: string,

    tone?: ToastTone,

    description?: string,

    action?: ToastAction,

    details?: string,
  ) => void

  /** Toasts currently on screen, so floating widgets can move out of their way. */

  activeToasts: number
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TOAST_DURATION = 9000

export function ToastProvider({ children }: { children: ReactNode }) {
  const { direction } = useTranslation()

  const [activeToasts, setActiveToasts] = useState(0)

  const timers = useRef<number[]>([])

  const notify = useCallback(
    (
      message: string,

      tone: ToastTone = "success",

      description?: string,

      action?: ToastAction,

      details?: string,
    ) => {
      sileo[tone]({
        title: message,

        description:
          [description, details].filter(Boolean).join("\n") || undefined,

        duration: TOAST_DURATION,

        autopilot: { expand: 0, collapse: TOAST_DURATION },

        button: action
          ? { title: action.label, onClick: action.onClick }
          : undefined,
      })

      setActiveToasts((count) => count + 1)

      timers.current.push(
        window.setTimeout(
          () => setActiveToasts((count) => Math.max(0, count - 1)),

          TOAST_DURATION,
        ),
      )
    },

    [],
  )

  // A toast dismissed by hand ends early; the timers still belong to the provider.

  useEffect(
    () => () => timers.current.forEach((timer) => window.clearTimeout(timer)),
    [],
  )

  const value = useMemo(
    () => ({ notify, activeToasts }),
    [notify, activeToasts],
  )

  return (
    <ToastContext.Provider value={value}>
      {/* Sileo's "light" theme paints a dark toast on a light workspace. */}
      <Toaster
        position={direction === "rtl" ? "bottom-left" : "bottom-right"}
        theme="light"
      />
      {children}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)

  if (!context) throw new Error("useToast must be used inside <ToastProvider>")

  return context
}
