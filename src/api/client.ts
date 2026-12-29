import createClient from 'openapi-fetch'
import type { paths } from './schema'

// The session is an HttpOnly cookie, which the browser sends by itself on this same origin.
export const api = createClient<paths>({ baseUrl: `${window.location.origin}/api/v1` })
