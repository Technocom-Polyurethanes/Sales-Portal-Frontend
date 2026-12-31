import { useEffect, type ReactNode } from "react"
import { BrowserRouter } from "react-router-dom"

import { ToastProvider } from "../../components/ui/ToastProvider"
import { I18nProvider } from "../../i18n/I18nProvider"
import { PdfLanguageProvider } from "../../pdf/PdfLanguageProvider"
import { PrintProvider, usePrintOffer } from "../../pdf/PrintProvider"
import { SessionProvider, useSession } from "../../features/account/SessionProvider"
import { ChatProvider } from "../../features/chat/ChatProvider"
import { NotificationsProvider } from "../../features/notifications/NotificationsProvider"
import { LiveUpdates } from "./LiveUpdates"

function PrintSessionCleaner() {
  const { user } = useSession()
  const { clear } = usePrintOffer()

  useEffect(() => {
    clear()
  }, [clear, user?.id])

  return null
}

export type AppProvidersProps = {
  children: ReactNode
}

/** Every application wide provider, composed in one place. */
export function AppProviders({ children }: AppProvidersProps) {
  return (
    <I18nProvider>
      <PdfLanguageProvider>
        <ToastProvider>
          <SessionProvider>
            <LiveUpdates />
            <ChatProvider>
              <PrintProvider>
                <PrintSessionCleaner />
                <BrowserRouter>
                  <NotificationsProvider>{children}</NotificationsProvider>
                </BrowserRouter>
              </PrintProvider>
            </ChatProvider>
          </SessionProvider>
        </ToastProvider>
      </PdfLanguageProvider>
    </I18nProvider>
  )
}
