import { useCallback, useEffect, useRef, useState } from "react"

import PageHeader from "../../../app/layout/PageHeader"
import Button from "../../../components/ui/Button"
import Card from "../../../components/ui/Card"
import Icon from "../../../components/ui/Icon"
import { useToast } from "../../../components/ui/ToastProvider"
import { useTranslation } from "../../../i18n/I18nProvider"
import { localeForLanguage } from "../../../lib/formatters/locale"
import { useAsyncData } from "../../../lib/hooks/useAsyncData"
import { useNow } from "../../../lib/hooks/useNow"
import { live, LIVE_TOPICS } from "../../../lib/live"
import { useOffers } from "../../offers/hooks/useOffers"

import { systemApi } from "../api"
import AdminJobsList from "../components/AdminJobsList"
import ApplicationCard from "../components/ApplicationCard"
import AuditCard from "../components/AuditCard"
import DatabaseCard from "../components/DatabaseCard"
import { diagnosticsText, statusInsight } from "../components/insight"
import DataCard from "../components/DataCard"
import JobsCard from "../components/JobsCard"
import LiveCard from "../components/LiveCard"
import RealtimeCard from "../components/RealtimeCard"
import SkeletonCards from "../components/SkeletonCards"
import StatusBanner from "../components/StatusBanner"
import ChatStoragePanel from "../components/ChatStoragePanel"

const BENTO_GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12"
const CELL = "min-w-0 [&>section]:h-full"
const TILE = `${CELL} [&>section]:shadow-bento`
const FEATURE = `${TILE} sm:col-span-2 lg:col-span-6 lg:row-span-2`

/** Admin only: a live, plain-language view of the deployment's health. */
export default function SystemStatusPage() {
  const { t, language } = useTranslation()
  const { notify } = useToast()
  const now = useNow()
  const status = useAsyncData(() => systemApi.status())
  // The offers tile shows the same count as the offers list: latest version per chain.
  const offers = useOffers({ pageSize: 1, latestOnly: true })
  const [samples, setSamples] = useState<number[]>([])
  const [staleSince, setStaleSince] = useState<string | null>(null)
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const next = await systemApi.status()
      status.mutate(() => next)
      offers.refresh()
      setSamples((current) => [...current, next.database.latencyMs].slice(-20))
      setStaleSince(null)
    } catch {
      setStaleSince((current) => current ?? new Date().toISOString())
    } finally {
      busy.current = false
    }
  }, [status.mutate, offers.refresh])

  // Live events refresh the snapshot as soon as data changes; the live client polls when the
  // stream is down, so there is no separate timer here.
  useEffect(() => {
    const stopChanges = live.subscribe(LIVE_TOPICS, () => void refresh())
    const stopReady = live.onReady(() => void refresh())
    return () => {
      stopChanges()
      stopReady()
    }
  }, [refresh])

  const copyDiagnostics = async () => {
    if (!status.data) return
    try {
      await navigator.clipboard.writeText(diagnosticsText(status.data))
      notify(t("system.diagnosticsCopied"), "success")
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error")
    }
  }

  const header = (
    <PageHeader
      title={t("system.title")}
      subtitle={t("system.subtitle")}
      action={
        <>
          <Button
            variant="secondary"
            onClick={() => void refresh()}
            disabled={!status.data}
          >
            {t("system.refresh")}
          </Button>
          <Button
            variant="secondary"
            icon={<Icon name="copy" size={16} />}
            onClick={() => void copyDiagnostics()}
            disabled={!status.data}
          >
            {t("system.copyDiagnostics")}
          </Button>
        </>
      }
    />
  )

  if (status.error) {
    return (
      <>
        {header}
        <Card>
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-sm text-ink">{status.error.message}</p>
            <Button variant="secondary" size="sm" onClick={status.reload}>
              {t("common.retry")}
            </Button>
          </div>
        </Card>
      </>
    )
  }

  if (!status.data) {
    return (
      <>
        {header}
        <p role="status" className="sr-only">
          {t("common.loading")}
        </p>
        <SkeletonCards />
      </>
    )
  }

  const { data } = status
  const locale = localeForLanguage(language)

  return (
    <>
      {header}
      <StatusBanner
        status={data}
        insight={statusInsight(data)}
        locale={locale}
        staleSince={staleSince}
      />
      <div className={BENTO_GRID}>
        <div className={FEATURE}>
          <DatabaseCard
            database={data.database}
            samples={samples}
            locale={locale}
          />
        </div>
        <div className={FEATURE}>
          <ApplicationCard status={data} locale={locale} />
        </div>
        <div className={`${TILE} lg:col-span-7`}>
          <LiveCard live={data.live} now={now} locale={locale} />
        </div>
        <div className={`${TILE} lg:col-span-5`}>
          <AuditCard audit={data.audit} now={now} locale={locale} />
        </div>
        <div className={`${TILE} sm:col-span-2 lg:col-span-12`}>
          <JobsCard
            jobs={data.jobs}
            queue={data.queue}
            now={now}
            locale={locale}
          />
        </div>
        <div className={`${TILE} sm:col-span-2 lg:col-span-12`}>
          <AdminJobsList />
        </div>
        <div className={`${TILE} sm:col-span-2 lg:col-span-12`}>
          <ChatStoragePanel />
        </div>
        <div className={`${TILE} lg:col-span-5`}>
          <RealtimeCard realtime={data.realtime} locale={locale} />
        </div>
        <div className={`${TILE} lg:col-span-7`}>
          <DataCard
            data={data.data}
            locale={locale}
            offersCount={offers.data?.totalCount}
          />
        </div>
      </div>
    </>
  )
}
