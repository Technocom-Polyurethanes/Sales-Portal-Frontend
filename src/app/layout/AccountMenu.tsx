import { useState } from "react"

import Button from "../../components/ui/Button"
import Dialog from "../../components/ui/Dialog"
import { useSession } from "../../features/account/hooks/useSession"
import { useChatPresence } from "../../features/chat/ChatProvider"
import PresenceDot from "../../features/chat/components/PresenceDot"
import { useTranslation } from "../../i18n/I18nProvider"

export default function AccountMenu() {
  const { t } = useTranslation()
  const { user, accounts, switchAccount, signOut } = useSession()
  const online = useChatPresence(user?.id)
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("nav.account")}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
      >
        {user?.initials ?? "AA"}
        <PresenceDot online={online} />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("nav.account")}
        size="sm"
        footer={
          <Button
            variant="subtle-danger"
            onClick={() => {
              signOut()
              setOpen(false)
            }}
          >
            {t("shell.signOut")}
          </Button>
        }
      >
        <p className="mb-3 text-xs font-semibold text-muted">
          {t("shell.switchAccount")}
        </p>
        <ul className="flex flex-col gap-1">
          {accounts.map((account) => {
            const current = account.id === user?.id
            return (
              <li key={account.id}>
                <button
                  type="button"
                  disabled={current}
                  aria-current={current ? "true" : undefined}
                  onClick={() => {
                    switchAccount(account.id)
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-page disabled:bg-primary-soft"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
                    {account.initials ??
                      account.username?.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {account.name ?? account.fullName ?? account.username}
                    </span>
                    <span className="block truncate text-xs text-muted" dir="ltr">
                      @{account.username}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Dialog>
    </>
  )
}
