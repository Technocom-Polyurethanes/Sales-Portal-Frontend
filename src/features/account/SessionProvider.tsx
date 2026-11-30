import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import type { ReactNode } from "react"

import { clearCache } from "../../lib/cache/queryCache"
import { rememberFailedLogin } from "../../lib/failedLogin"
import { clearBuilderDrafts } from "../offers/draftStorage"
import { accountApi, type AccountUser } from "./api"

const SESSION_STORAGE_KEY = "technocom.session"
const TOKEN_STORAGE_KEY = "sales_portal_jwt"
const ACCOUNTS_STORAGE_KEY = "technocom.accounts"

type SavedAccount = AccountUser & { token: string }

export type SessionValue = {
  user: AccountUser | undefined
  authenticated: boolean
  loading: boolean
  accounts: AccountUser[]
  signIn: (username: string, password: string) => Promise<boolean>
  switchAccount: (id: string) => void
  signOut: () => void
}

const SessionContext = createContext<SessionValue | null>(null)

function readSession(): boolean {
  if (typeof localStorage === "undefined") return false
  return (
    localStorage.getItem(SESSION_STORAGE_KEY) === "active" ||
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  )
}

function getStoredToken(): string | null {
  if (typeof localStorage === "undefined") return null
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

function readAccounts(): SavedAccount[] {
  if (typeof localStorage === "undefined") return []
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter(
          (item) =>
            typeof item?.id === "string" && typeof item?.token === "string",
        )
      : []
  } catch {
    return []
  }
}

function toUser(profile: AccountUser): AccountUser {
  return {
    ...profile,
    name: profile.name ?? profile.fullName ?? profile.username,
    initials:
      profile.initials ??
      (profile.fullName || profile.username || "")
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .toUpperCase()
        .slice(0, 2),
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(readSession)
  const [user, setUser] = useState<AccountUser | undefined>(undefined)
  const [accounts, setAccounts] = useState<SavedAccount[]>(readAccounts)
  // True from the first render of a returning session, so a guard waits for the profile
  // instead of treating a role that has not arrived yet as "no access".
  const [loading, setLoading] = useState(readSession)

  useEffect(() => {
    if (!authenticated) return
    let active = true
    setLoading(true)

    accountApi
      .me()
      .then((profile) => {
        if (active) setUser(toUser(profile))
      })
      .catch(() => {
        if (active) setUser(undefined)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [authenticated])

  const activate = useCallback(
    (saved: SavedAccount) => {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(TOKEN_STORAGE_KEY, saved.token)
        localStorage.setItem(SESSION_STORAGE_KEY, "active")
      }
      clearCache()
      clearBuilderDrafts(user?.id)
      setUser(toUser(saved))
      setAuthenticated(true)
      setLoading(false)
      setAccounts(readAccounts())
    },
    [user?.id],
  )

  const signIn = useCallback(
    async (username: string, password: string) => {
      if (username.trim().length === 0 || password.length === 0) return false
      try {
        const response = await accountApi.login(username.trim(), password)
        const saved = { ...toUser(response.user), token: response.token }
        if (typeof localStorage !== "undefined") {
          const others = readAccounts().filter((item) => item.id !== saved.id)
          localStorage.setItem(
            ACCOUNTS_STORAGE_KEY,
            JSON.stringify([saved, ...others]),
          )
        }
        activate(saved)
        return true
      } catch {
        rememberFailedLogin(username.trim())
        return false
      }
    },
    [activate],
  )

  const switchAccount = useCallback(
    (id: string) => {
      const saved = readAccounts().find((account) => account.id === id)
      if (saved) activate(saved)
    },
    [activate],
  )

  const signOut = useCallback(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
    clearCache()
    clearBuilderDrafts(user?.id)
    setAuthenticated(false)
    setUser(undefined)
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    if (authenticated && !getStoredToken()) {
      signOut()
    }
  }, [authenticated, signOut])

  const value = useMemo(
    () => ({
      user,
      authenticated,
      loading,
      accounts: accounts.map(({ token, ...profile }) => profile),
      signIn,
      switchAccount,
      signOut,
    }),
    [user, authenticated, loading, accounts, signIn, switchAccount, signOut],
  )

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext)
  if (!context)
    throw new Error("useSession must be used inside <SessionProvider>")
  return context
}
