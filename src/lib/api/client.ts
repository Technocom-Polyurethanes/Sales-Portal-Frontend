import { getTransport } from "./transport"
import type { ApiClient, ApiRequestOptions, Query } from "./types"

export const api: ApiClient = {
  request<T,>(path: string, options?: ApiRequestOptions): Promise<T> {
    return getTransport()(path, options) as Promise<T>
  },
  get<T,>(path: string, query?: Query): Promise<T> {
    return api.request<T>(path, { method: "GET", query })
  },
  post<T,>(
    path: string,
    body?: unknown,
    options?: ApiRequestOptions,
  ): Promise<T> {
    return api.request<T>(path, { ...options, method: "POST", body })
  },
  put<T,>(path: string, body?: unknown): Promise<T> {
    return api.request<T>(path, { method: "PUT", body })
  },
  patch<T,>(path: string, body?: unknown): Promise<T> {
    return api.request<T>(path, { method: "PATCH", body })
  },
  delete<T,>(path: string, query?: Query): Promise<T> {
    return api.request<T>(path, { method: "DELETE", query })
  },
}

export * from "./types"
