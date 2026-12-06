import { api } from "../../lib/api/client"

import type { Job } from "./types"

export const jobsApi = {
  list(limit = 20): Promise<Job[]> {
    return api.get<Job[]>("/jobs", { limit })
  },

  get(id: string): Promise<Job> {
    return api.get<Job>(`/jobs/${id}`)
  },

  cancel(id: string): Promise<Job> {
    return api.post<Job>(`/jobs/${id}/cancel`)
  },

  retry(id: string): Promise<Job> {
    return api.post<Job>(`/jobs/${id}/retry`)
  },
}
