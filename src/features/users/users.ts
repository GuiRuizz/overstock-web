import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import { getSessionUser, sessionKey } from '@/features/session/session'

const usersKey = ['users']

export function useUsers() {
  return useInfiniteQuery({
    queryKey: usersKey,
    queryFn: ({ pageParam }) =>
      request(api.GET('/users', { params: { query: { cursor: pageParam } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  })
}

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
