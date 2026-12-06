import { api } from "../../lib/api/client"

import type { SystemStatus } from "./types"
import type { AdminJobDto } from "./types"

export const systemApi = {
  status(): Promise<SystemStatus> {
    return api.get<SystemStatus>("/system/status")
  },

  listAllJobs(status?: string, limit = 50): Promise<AdminJobDto[]> {
    const params = new URLSearchParams()
    if (status) params.set("status", status)
    params.set("limit", String(limit))
    return api.get<AdminJobDto[]>(`/system/jobs?${params.toString()}`)
  },

  retryJob(jobId: string): Promise<AdminJobDto> {
    return api.post<AdminJobDto>(`/system/jobs/${jobId}/retry`, {})
  },
}
