import { useEffect, useRef, useState } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import Icon from "../../../components/ui/Icon"
import type { SendInput } from "../engine"
import { formatFileSize } from "../format"
import OfferMentionPicker, { type MentionedOffer } from "./OfferMentionPicker"

export type ComposerProps = {
  conversationId?: string
  recipientUserId?: string
  disabled?: boolean
  readOnly?: boolean
  readOnlyNote?: string
  placeholder?: string
  draft?: string
  onDraftChange?: (text: string) => void
  onSend: (input: SendInput) => void
  onTyping?: (typing: boolean) => void
}

export const MAX_BODY = 4000
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_MENTIONED_OFFERS = 5
const MAX_TEXTAREA_HEIGHT = 144
const COUNTER_FROM = MAX_BODY - 200

/**
 * The composer never waits for history: sending is its own action. Enter sends on a fine
 * pointer, Shift+Enter adds a line; on touch screens Enter is a newline and the button sends.
 */
export default function Composer({
  conversationId,
  recipientUserId,
  disabled = false,
  readOnly = false,
  readOnlyNote,
  placeholder,
  draft = "",
  onDraftChange,
  onSend,
  onTyping,
}: ComposerProps) {
  const { t } = useTranslation()
  const [text, setText] = useState(draft)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [offers, setOffers] = useState<MentionedOffer[]>([])
  const [offerPickerOpen, setOfferPickerOpen] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const coarsePointer =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: coarse)").matches

  useEffect(() => {
    setText(draft)
  }, [draft, conversationId])

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = "auto"
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`
  }, [text])

  const remaining = MAX_BODY - text.length
  const canSend =
    !disabled &&
    !readOnly &&
    (text.trim().length > 0 || file !== null || offers.length > 0) &&
    remaining >= 0

  if (readOnly) {
    return (
      <div className="border-t border-line-soft bg-page px-4 py-3 text-center text-xs text-muted">
        {readOnlyNote}
      </div>
    )
  }

  const change = (value: string) => {
    setText(value)
    onDraftChange?.(value)
    onTyping?.(value.length > 0)
  }

  const pickFile = (picked: File | null | undefined) => {
    if (!picked) return
    if (picked.size > MAX_FILE_BYTES) {
      setFileError(t("chat.errors.attachment_too_large"))
      return
    }
    setFileError(null)
    setFile(picked)
  }

  const submit = () => {
    if (!canSend) return
    onSend({
      conversationId,
      recipientUserId,
      body: text,
      file: file ?? undefined,
      offers,
    })
    setText("")
    setFile(null)
    setOffers([])
    onDraftChange?.("")
    onTyping?.(false)
    textareaRef.current?.focus()
  }

  return (
    <div
      className={`border-t border-line-soft bg-surface p-2 sm:p-3 ${
        dragging ? "bg-primary-soft" : ""
      }`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        pickFile(event.dataTransfer.files?.[0])
      }}
    >
      <div className="mx-auto w-full max-w-3xl">
        {offerPickerOpen && (
          <OfferMentionPicker
            selected={offers}
            onAdd={(offer) => {
              setOffers((current) =>
                current.some((item) => item.id === offer.id) ||
                current.length >= MAX_MENTIONED_OFFERS
                  ? current
                  : [...current, offer],
              )
            }}
            onClose={() => setOfferPickerOpen(false)}
          />
        )}

        {offers.length > 0 && (
          <ul
            className="mb-2 flex flex-wrap gap-1"
            aria-label={t("chat.offers.mentioned")}
          >
            {offers.map((offer) => (
              <li key={offer.id}>
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-page px-2 py-0.5 text-[11px] text-ink">
                  <Icon
                    name="offers"
                    size={12}
                    className="shrink-0 text-primary"
                  />
                  <span className="shrink-0 font-semibold" dir="ltr">
                    {offer.reference}
                  </span>
                  <span className="min-w-0 truncate text-muted">
                    {offer.customerName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOffers((current) =>
                        current.filter((item) => item.id !== offer.id),
                      )
                    }
                    aria-label={t("chat.offers.remove", {
                      reference: offer.reference,
                    })}
                    className="rounded-full p-0.5 text-muted hover:text-danger"
                  >
                    <Icon name="close" size={11} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        {offers.length >= MAX_MENTIONED_OFFERS && (
          <p className="mb-2 text-[11px] text-muted">{t("chat.offers.max")}</p>
        )}

        {file && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-line-soft bg-page px-2 py-1.5 text-xs">
            <Icon name="package" size={15} />
            <span className="min-w-0 flex-1 truncate" title={file.name}>
              {file.name}
            </span>
            <span className="text-muted">{formatFileSize(file.size)}</span>
            <button
              type="button"
              onClick={() => setFile(null)}
              aria-label={t("chat.attachment.remove")}
              className="rounded p-1 text-muted hover:text-danger"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {fileError && (
          <p role="alert" className="mb-2 text-xs text-danger">
            {fileError}
          </p>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="sr-only"
            aria-label={t("chat.attachment.choose")}
            accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx,.pptx,.csv,.txt,.zip"
            onChange={(event) => {
              pickFile(event.target.files?.[0])
              event.target.value = ""
            }}
          />
          <div
            className={`flex items-end gap-1 rounded-xl border bg-surface p-1.5 transition-colors ${
              remaining < 0
                ? "border-danger"
                : "border-line focus-within:border-primary"
            }`}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={t("chat.attachment.choose")}
              title={t("chat.attachment.choose")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-ink"
            >
              <Icon name="upload" size={18} />
            </button>

            <button
              type="button"
              onClick={() => setOfferPickerOpen((open) => !open)}
              aria-label={t("chat.offers.attach")}
              aria-expanded={offerPickerOpen}
              title={t("chat.offers.attach")}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-page hover:text-ink ${
                offerPickerOpen ? "bg-primary-soft text-primary" : "text-muted"
              }`}
            >
              <Icon name="offers" size={18} />
            </button>

            <div className="min-w-0 flex-1">
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                dir="auto"
                placeholder={placeholder ?? t("chat.composer.placeholder")}
                aria-label={placeholder ?? t("chat.composer.placeholder")}
                aria-invalid={remaining < 0}
                onChange={(event) => change(event.target.value)}
                onPaste={(event) => {
                  const pasted = Array.from(event.clipboardData.files).find(
                    (item) => item.type.startsWith("image/"),
                  )
                  if (pasted) {
                    event.preventDefault()
                    pickFile(pasted)
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || coarsePointer)
                    return
                  event.preventDefault()
                  submit()
                }}
                className="block max-h-36 w-full resize-none border-0 bg-transparent px-2 py-1.5 text-sm leading-relaxed text-ink placeholder:text-muted focus-visible:outline-none"
              />
              {text.length >= COUNTER_FROM && (
                <p
                  aria-live="polite"
                  className={`text-end text-[11px] ${
                    remaining < 0 ? "text-danger" : "text-muted"
                  }`}
                >
                  {t("chat.composer.remaining", { count: remaining })}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSend}
              aria-label={t("chat.composer.send")}
              title={t("chat.composer.send")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="arrow" size={18} className="rtl:rotate-180" />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
