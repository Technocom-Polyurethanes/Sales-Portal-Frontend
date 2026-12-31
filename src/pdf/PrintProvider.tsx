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

import { createPortal } from "react-dom"

import { acquirePrintTitle } from "../lib/documentTitle"

import { formatPrintFilename } from "./format"

import OfferDocument from "./OfferDocument"

import type { DocumentLanguage } from "./PdfLanguageProvider"

import type { OfferDocumentData } from "./templates/types"

export type PrintTarget = {
  data: OfferDocumentData

  language: DocumentLanguage
}

type PrintContextValue = {
  print: (target: PrintTarget) => void
  clear: () => void
}

const PrintContext = createContext<PrintContextValue | null>(null)

/**
 * Prints the offer document on its own.
 *
 * The document is rendered in a portal outside of the application, so the
 * printer only ever receives the document and never the workspace, the
 * summary or the scaled preview around it.
 */

export function PrintProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PrintTarget | null>(null)

  const pending = useRef(false)

  const restoreTitle = useRef<(() => void) | null>(null)

  const print = useCallback((next: PrintTarget) => {
    pending.current = true

    setTarget(next)
  }, [])

  const clear = useCallback(() => {
    pending.current = false

    restoreTitle.current?.()

    restoreTitle.current = null

    setTarget(null)
  }, [])

  useEffect(() => {
    window.addEventListener("popstate", clear)

    return () => {
      window.removeEventListener("popstate", clear)
    }
  }, [clear])

  useEffect(() => {
    if (!pending.current || !target) return

    pending.current = false

    restoreTitle.current?.()

    const restore = acquirePrintTitle(
      formatPrintFilename(target.data, target.language),
    )

    restoreTitle.current = restore

    const onAfterPrint = () => {
      restoreTitle.current?.()

      restoreTitle.current = null

      setTarget(null)
    }

    window.addEventListener("afterprint", onAfterPrint, { once: true })

    try {
      window.print()
    } catch {
      onAfterPrint()
    }

    return () => {
      window.removeEventListener("afterprint", onAfterPrint)

      restoreTitle.current?.()

      restoreTitle.current = null
    }
  }, [target])

  const value = useMemo(() => ({ print, clear }), [print, clear])

  return (
    <PrintContext.Provider value={value}>
      {children}
      {createPortal(
        <div id="print-root">
          {target && (
            <OfferDocument data={target.data} language={target.language} />
          )}
        </div>,

        document.body,
      )}
    </PrintContext.Provider>
  )
}

/** Prints an offer document without the surrounding application. */

export function usePrintOffer(): PrintContextValue {
  const context = useContext(PrintContext)

  if (!context) {
    throw new Error("usePrintOffer must be used inside <PrintProvider>")
  }

  return context
}
