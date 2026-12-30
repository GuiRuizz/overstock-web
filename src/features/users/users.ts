import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import { getSessionUser, sessionKey } from '@/features/session/session'

type Schemas = components['schemas']

const usersKey = ['users']

/** The users of a company. An administrator gives no ID, because the API knows theirs. */
export function useUsers(companyId?: string) {
  return useInfiniteQuery({
    queryKey: [...usersKey, companyId ?? 'own'],
    queryFn: ({ pageParam: cursor }) =>
      request(
        companyId
          ? api.GET('/companies/{companyId}/users', { params: { path: { companyId }, query: { cursor } } })
          : api.GET('/users', { params: { query: { cursor } } }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  })
}

export function createUser(body: Schemas['UserCreate'], idempotencyKey: string, companyId?: string) {
  const header = { 'Idempotency-Key': idempotencyKey }
  return request(
    companyId
      ? api.POST('/companies/{companyId}/users', { params: { path: { companyId }, header }, body })
      : api.POST('/users', { params: { header }, body }),
  )
}

export const updateUser = (userId: string, body: Schemas['UserUpdate'], companyId?: string) =>
  request(
    companyId
      ? api.PATCH('/companies/{companyId}/users/{userId}', { params: { path: { companyId, userId } }, body })
      : api.PATCH('/users/{userId}', { params: { path: { userId } }, body }),
  )

/** Reloads the list. A change to the signed-in user can also change or end the session. */
export function useRefreshUsers() {
  const queryClient = useQueryClient()
  return (changedUserId?: string) => {
    void queryClient.invalidateQueries({ queryKey: usersKey })
    if (changedUserId && changedUserId === getSessionUser(queryClient)?.id) {
      void queryClient.invalidateQueries({ queryKey: sessionKey })
    }
  }
}
