import { Suspense, useEffect, useRef, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"

import Button from "../../components/ui/Button"
import Dialog from "../../components/ui/Dialog"
import Icon from "../../components/ui/Icon"
import Skeleton from "../../components/ui/Skeleton"
import { useTranslation } from "../../i18n/I18nProvider"
import type { TranslationKey } from "../../i18n/types"
import { useFocusTrap } from "../../lib/hooks/useFocusTrap"
import { usePrintOffer } from "../../pdf/PrintProvider"
import RouteErrorBoundary from "../RouteErrorBoundary"
import AppFooter from "./AppFooter"
import ChatLauncher from "../../features/chat/ChatLauncher"
import Sidebar from "./Sidebar"
import Topbar from "./Topbar"

const HELP_TIPS: TranslationKey[] = [
  "dashboard.createNewOffer",
  "offers.builder.packagingHint",
  "settings.pdfLanguageHint",
  "offers.builder.saveIssue",
]

const SIDEBAR_STORAGE_KEY = "sales_portal_sidebar_collapsed"

export default function AppShell() {
  const { t } = useTranslation()
  const location = useLocation()
  const { clear: clearPrint } = usePrintOffer()
  // The chat is an app-like workspace: it fills the canvas edge to edge, no page padding.
  const flush = location.pathname.startsWith("/chats")
  const [menuOpen, setMenuOpen] = useState(false)
  const [drawerClosing, setDrawerClosing] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true",
  )
  const drawerRef = useRef<HTMLDivElement>(null)
  useFocusTrap(menuOpen, drawerRef)

  useEffect(() => {
    clearPrint()
  }, [clearPrint, location.pathname, location.search])

  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed))
  }, [sidebarCollapsed])

  const closeMenu = () => setDrawerClosing(true)

  // Keep the drawer mounted until its exit animation has finished, like Dialog.
  useEffect(() => {
    if (!drawerClosing) return

    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 220
    const timer = window.setTimeout(() => {
      setMenuOpen(false)
      setDrawerClosing(false)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [drawerClosing])

  useEffect(() => {
    if (!menuOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu()
    }
    const previousOverflow = document.body.style.overflow

    document.addEventListener("keydown", onKeyDown)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  return (
    <div className="min-h-dvh bg-page">
      <div
        className={`fixed inset-y-0 start-0 z-40 hidden transition-[width] duration-200 lg:block no-print ${
          sidebarCollapsed ? "w-18" : "w-60"
        }`}
      >
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((current) => !current)}
          onOpenHelp={() => setHelpOpen(true)}
        />
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className={`absolute inset-0 bg-ink/50 ${drawerClosing ? "motion-safe:animate-fade-out" : "motion-safe:animate-fade-in"}`}
            role="presentation"
            onClick={closeMenu}
          />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("shell.toggleNavigation")}
            tabIndex={-1}
            className={`mobile-drawer absolute inset-y-0 start-0 w-[min(17rem,85vw)] ${drawerClosing ? "motion-safe:animate-drawer-out" : "motion-safe:animate-drawer-in"}`}
          >
            <Sidebar
              onNavigate={closeMenu}
              onOpenHelp={() => {
                closeMenu()
                setHelpOpen(true)
              }}
            />
          </div>
        </div>
      )}

      <div
        className={`app-shell flex min-h-dvh flex-col transition-[margin] duration-200 ${
          sidebarCollapsed ? "lg:ms-18" : "lg:ms-60"
        }`}
      >
        <Topbar
          onOpenMenu={() => {
            setMenuOpen(true)
            setDrawerClosing(false)
          }}
          onOpenHelp={() => setHelpOpen(true)}
        />
        <main
          className={`w-full flex-1 ${
            flush ? "flex min-h-0 flex-col" : "px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
          }`}
        >
          <div
            key={location.pathname}
            className={`motion-safe:animate-fade-in ${
              flush
                ? "flex min-h-0 w-full flex-1 flex-col"
                : "mx-auto w-full max-w-[1500px]"
            }`}
          >
            <RouteErrorBoundary
              message={t("common.somethingWrong")}
              retryLabel={t("common.retry")}
            >
              <Suspense
                fallback={
                  <div role="status" aria-busy="true" className="space-y-4">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-64 w-full" />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        </main>
        <AppFooter />
      </div>

      <ChatLauncher />

      <Dialog
        open={helpOpen}
        title={t("shell.helpTitle")}
        onClose={() => setHelpOpen(false)}
        footer={
          <Button variant="primary" onClick={() => setHelpOpen(false)}>
            {t("common.close")}
          </Button>
        }
      >
        <p className="text-sm text-muted">{t("shell.helpBody")}</p>
        <ul className="mt-4 flex flex-col gap-2 text-sm text-ink">
          {HELP_TIPS.map((key) => (
            <li key={key} className="flex items-start gap-2">
              <span className="mt-0.5 text-primary">
                <Icon name="check" size={15} />
              </span>
              {t(key)}
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  )
}
