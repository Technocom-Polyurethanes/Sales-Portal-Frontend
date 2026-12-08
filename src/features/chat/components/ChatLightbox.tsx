import { useEffect, useRef } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import { useFocusTrap } from "../../../lib/hooks/useFocusTrap"
import Icon from "../../../components/ui/Icon"

/** Full image viewer: focus trapped, Esc closes, click on the backdrop closes. */
export default function ChatLightbox({
  src,
  alt,
  onClose,
}: {
  src: string
  alt: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(true, panelRef)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 motion-safe:animate-fade-in"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={alt}
        tabIndex={-1}
        className="relative max-h-full max-w-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("chat.lightbox.close")}
          className="absolute -top-3 -end-3 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-bento"
        >
          <Icon name="close" size={18} />
        </button>
        <img
          src={src}
          alt={alt}
          className="max-h-[85vh] w-auto max-w-full rounded-lg bg-surface object-contain"
        />
      </div>
    </div>
  )
}
