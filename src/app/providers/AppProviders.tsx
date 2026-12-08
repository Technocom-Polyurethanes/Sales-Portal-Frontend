import type { ReactNode } from "react"
import { BrowserRouter } from "react-router-dom"

import { ToastProvider } from "../../components/ui/ToastProvider"
import { I18nProvider } from "../../i18n/I18nProvider"
import { PdfLanguageProvider } from "../../pdf/PdfLanguageProvider"
import { PrintProvider } from "../../pdf/PrintProvider"
import { SessionProvider } from "../../features/account/SessionProvider"
import { ChatProvider } from "../../features/chat/ChatProvider"
import { NotificationsProvider } from "../../features/notifications/NotificationsProvider"
import { LiveUpdates } from "./LiveUpdates"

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
