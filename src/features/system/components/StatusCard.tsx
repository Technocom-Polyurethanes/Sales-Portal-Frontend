import type { ReactNode } from "react"

import Badge, { type BadgeVariant } from "../../../components/ui/Badge"
import Card from "../../../components/ui/Card"

export default function StatusCard({
  title,
  status,
  tone = "neutral",
  headline,
  children,
}: {
  title: string
  status?: string
  tone?: BadgeVariant
  headline?: ReactNode
  children?: ReactNode
}) {
  return (
    <Card
      title={title}
      className="flex flex-col"
      bodyClassName="flex flex-1 flex-col"
      actions={status ? <Badge variant={tone}>{status}</Badge> : undefined}
    >
      {headline != null && (
        <p className="min-w-0 wrap-break-word text-2xl font-semibold tabular-nums text-ink">
          {headline}
        </p>
      )}
      {children && (
        <div className={`flex-1${headline != null ? " mt-4" : ""}`}>
          {children}
        </div>
      )}
    </Card>
  )
}
