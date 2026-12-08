import { useEffect, useState } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import { useDebouncedValue } from "../../../lib/hooks/useDebouncedValue"
import Icon from "../../../components/ui/Icon"
import { offersApi } from "../../offers/api"
import type { OfferListItem } from "../../offers/types"

export type MentionedOffer = { id: string; reference: string; customerName: string }

/** Search offers by reference or customer and mention them in the message. */
export default function OfferMentionPicker({
  selected,
  onAdd,
  onClose,
}: {
  selected: MentionedOffer[]
  onAdd: (offer: MentionedOffer) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [term, setTerm] = useState("")
  const [results, setResults] = useState<OfferListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const debounced = useDebouncedValue(term.trim(), 300)

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setError(false)
    offersApi
      .list({ search: debounced, pageSize: 6 })
      .then((page) => {
        if (!ignore) setResults(page.items)
      })
      .catch(() => {
        if (!ignore) setError(true)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [debounced])

  const selectedIds = new Set(selected.map((offer) => offer.id))

  return (
    <div className="mb-2 rounded-lg border border-line bg-surface p-2 shadow-bento">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-2 flex items-center text-muted">
            <Icon name="search" size={14} />
          </span>
          <input
            autoFocus
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t("chat.offers.search")}
            aria-label={t("chat.offers.search")}
            className="h-8 w-full rounded-md border border-line bg-surface ps-8 pe-2 text-xs text-ink placeholder:text-muted focus:border-primary"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      <div className="mt-1 max-h-44 overflow-y-auto">
        {loading && (
          <p role="status" className="px-2 py-1.5 text-xs text-muted">
            {t("common.loading")}
          </p>
        )}
        {!loading && error && (
          <p role="alert" className="px-2 py-1.5 text-xs text-danger">
            {t("common.somethingWrong")}
          </p>
        )}
        {!loading && !error && results.length === 0 && (
          <p className="px-2 py-1.5 text-xs text-muted">{t("chat.offers.noResults")}</p>
        )}
        {!loading && !error && results.length > 0 && (
          <ul>
            {results.map((offer) => {
              const already = selectedIds.has(offer.id)
              return (
                <li key={offer.id}>
                  <button
                    type="button"
                    disabled={already}
                    onClick={() =>
                      onAdd({
                        id: offer.id,
                        reference: offer.reference,
                        customerName: offer.customerName,
                      })
                    }
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs text-ink transition-colors hover:bg-page disabled:opacity-50"
                  >
                    <Icon name="offers" size={14} className="shrink-0 text-primary" />
                    <span className="shrink-0 font-semibold" dir="ltr">{offer.reference}</span>
                    <span className="min-w-0 flex-1 truncate text-muted">{offer.customerName}</span>
                    {already && <Icon name="check" size={13} />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
