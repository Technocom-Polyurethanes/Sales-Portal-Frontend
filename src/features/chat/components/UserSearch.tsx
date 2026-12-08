import { useEffect, useRef, useState } from "react"

import { useTranslation } from "../../../i18n/I18nProvider"
import type { TranslationKey } from "../../../i18n/types"
import { useDebouncedValue } from "../../../lib/hooks/useDebouncedValue"
import Input from "../../../components/ui/Input"
import Icon from "../../../components/ui/Icon"
import Skeleton from "../../../components/ui/Skeleton"
import { chatApi } from "../api"
import type { ChatUserSearchResult } from "../types"
import ChatAvatar from "./ChatAvatar"

/** Debounced people search: 2 characters minimum, keyboard navigable, with every state. */
export default function UserSearch({
  onSelect,
  autoFocus = true,
}: {
  onSelect: (user: ChatUserSearchResult) => void
  autoFocus?: boolean
}) {
  const { t } = useTranslation()
  const [term, setTerm] = useState("")
  const [results, setResults] = useState<ChatUserSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [active, setActive] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const debounced = useDebouncedValue(term.trim(), 300)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([])
      setError(false)
      setLoading(false)
      return
    }

    let ignore = false
    setLoading(true)
    setError(false)
    chatApi
      .searchUsers(debounced)
      .then((users) => {
        if (ignore) return
        setResults(users)
        setActive(0)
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
  }, [debounced, attempt])

  const choose = (user: ChatUserSearchResult) => onSelect(user)

  return (
    <div className="flex min-h-0 flex-col">
      <div className="relative p-3">
        <span className="pointer-events-none absolute inset-y-0 start-6 flex items-center text-muted">
          <Icon name="search" size={17} />
        </span>
        <Input
          type="search"
          autoFocus={autoFocus}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (results.length === 0) return
            if (event.key === "ArrowDown") {
              event.preventDefault()
              setActive((index) => (index + 1) % results.length)
            } else if (event.key === "ArrowUp") {
              event.preventDefault()
              setActive((index) => (index - 1 + results.length) % results.length)
            } else if (event.key === "Enter") {
              event.preventDefault()
              choose(results[active])
            }
          }}
          placeholder={t("chat.search.placeholder")}
          aria-label={t("chat.search.placeholder")}
          aria-controls="chat-user-search-results"
          aria-activedescendant={results[active] ? `chat-user-${results[active].id}` : undefined}
          className="ps-10"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && (
          <div role="status" aria-busy="true" className="space-y-2 p-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-40" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="p-4 text-sm text-danger">
            {t("common.somethingWrong")}{" "}
            <button
              type="button"
              className="font-semibold underline underline-offset-2"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {!loading && !error && term.trim().length >= 2 && results.length === 0 && (
          <p className="p-4 text-sm text-muted">{t("chat.search.noResults")}</p>
        )}

        {!loading && !error && term.trim().length < 2 && (
          <p className="p-4 text-sm text-muted">{t("chat.search.hint")}</p>
        )}

        {results.length > 0 && (
          <ul id="chat-user-search-results" ref={listRef} role="listbox" aria-label={t("chat.search.results")}>
            {results.map((user, index) => (
              <li key={user.id} role="option" aria-selected={index === active} id={`chat-user-${user.id}`}>
                <button
                  type="button"
                  onClick={() => choose(user)}
                  onMouseEnter={() => setActive(index)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-start transition-colors ${
                    index === active ? "bg-primary-soft" : "hover:bg-page"
                  }`}
                >
                  <ChatAvatar initials={user.initials} online={user.online} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{user.fullName}</span>
                    <span className="block truncate text-xs text-muted">
                      {t(`users.role.${user.role}` as TranslationKey)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
