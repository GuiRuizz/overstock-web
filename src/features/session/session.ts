import {
  MutationCache,
  QueryCache,
  QueryClient,
  useQuery,
  type QueryKey,
} from '@tanstack/react-query'
import { api, ApiError, request } from '@/api/client'
import type { components } from '@/api/schema'

type CurrentUser = components['schemas']['CurrentUser']
type Session = { user: CurrentUser | null; expired: boolean }

export const sessionKey: QueryKey = ['session']

const isUnauthenticated = (error: unknown) => error instanceof ApiError && error.status === 401

export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    staleTime: 30_000,
    queryFn: async ({ client }): Promise<Session> => {
      try {
        return { user: await request(api.GET('/me')), expired: false }
      } catch (error) {
        if (!isUnauthenticated(error)) throw error
        const previous = client.getQueryData<Session>(sessionKey)
        return { user: null, expired: Boolean(previous?.user ?? previous?.expired) }
      }
    },
  })
}

export const getSessionUser = (client: QueryClient) =>
  client.getQueryData<Session>(sessionKey)?.user

export async function setSession(client: QueryClient, session: Session) {
  // An answer to an older /me request must not replace this.
  await client.cancelQueries({ queryKey: sessionKey })
  // What the previous user loaded must not reach the next one.
  if (session.user) client.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
  client.setQueryData<Session>(sessionKey, session)
}

export function createQueryClient(): QueryClient {
  const onError = (error: Error) => {
    if (isUnauthenticated(error) && getSessionUser(client)) {
      void setSession(client, { user: null, expired: true })
    }
  }
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // "always": otherwise requests made offline wait in silence instead of failing.
      queries: {
        networkMode: 'always',
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status < 500),
      },
      mutations: { networkMode: 'always' },
    },
  })
  return client
}
