import { api } from "../../lib/api/client"
import type { UploadProgress } from "../../lib/api/types"
import { invalidate } from "../../lib/cache/queryCache"
import type { JobAccepted } from "../jobs/types"
import type {
  ImportHistoryPage,
  ImportPreview,
  ImportResult,
  ImportSource,
} from "./types"

export type CommitResponse = ImportResult | JobAccepted

export const importApi = {
  /** The template arrives as CSV text; the browser turns it into a download. */
  template(source: ImportSource): Promise<string> {
    return api.get<string>(`/import/templates/${source}`)
  },
  preview(
    source: ImportSource,
    file: File,
    onProgress: (progress: UploadProgress) => void,
  ): Promise<ImportPreview> {
    const form = new FormData()
    form.append("file", file, file.name)
    return api.post<ImportPreview>(`/import/${source}/preview`, form, {
      onProgress,
    })
  },
  /** `queue` asks the server to run the commit as a durable background job. */
  async commit(importId: string, queue = false): Promise<CommitResponse> {
    const result = await api.post<CommitResponse>(
      `/import/${importId}/commit`,
      undefined,
      { query: queue ? { async: true } : undefined },
    )
    if ("jobId" in result) return result
    // A commit can add or change customers, materials, prices and bank accounts.
    invalidate("customers", "materials", "banks", "catalog")
    return result
  },
  history(page = 1, pageSize = 10): Promise<ImportHistoryPage> {
    return api.get<ImportHistoryPage>("/import/history", { page, pageSize })
  },
}
