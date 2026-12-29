import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

type Problem = components['schemas']['Problem']

// The session is an HttpOnly cookie, which the browser sends by itself on this same origin.
export const api = createClient<paths>({
  baseUrl: `${window.location.origin}/api/v1`,
  // Looked up on each call, so tests can replace fetch after this module loads.
  fetch: (request) => fetch(request),
})

export class ApiError extends Error {
  readonly status: number
  readonly retryAfter: number
  /** Undefined when something other than the API answered, such as a proxy. */
  readonly problem?: Problem

  constructor(response: Response, body: unknown) {
    super(`HTTP ${response.status}`)
    this.status = response.status
    this.retryAfter = Number(response.headers.get('Retry-After'))
    if (typeof body === 'object' && body !== null && 'code' in body) this.problem = body as Problem
  }
}

export const problemCode = (error: unknown) =>
  error instanceof ApiError ? error.problem?.code : undefined

/** The API itself says that the record does not exist, unlike a 404 from a proxy. */
export const isGone = (error: unknown) =>
  error instanceof ApiError && error.status === 404 && error.problem?.code === 'not_found'

/** Gives the response data, or throws: ApiError for an error answer, anything else for no answer. */
export async function request<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call
  if (!response.ok) throw new ApiError(response, error)
  return data as T
}
