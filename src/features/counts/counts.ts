import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import { settingsKey } from '@/features/settings/stock-settings'

export type Count = components['schemas']['Count']

const paged = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (page: { nextCursor: string | null }) => page.nextCursor,
}

export const isOpen = (count: Count) => count.status === 'open'

// Progress is loaded again when the window gets the focus. A timer would keep the session alive forever.
export const useCounts = () =>
  useInfiniteQuery({
    queryKey: ['counts', 'list'],
    queryFn: ({ pageParam }) =>
      request(api.GET('/counts', { params: { query: { cursor: pageParam } } })),
    ...paged,
  })

const countKey = (countId: string) => ['counts', 'one', countId]

export const useCount = (countId: string) =>
  useQuery({
    queryKey: countKey(countId),
    queryFn: () => request(api.GET('/counts/{countId}', { params: { path: { countId } } })),
  })

export const useCountLocations = (count: Count) =>
  useQuery({
    queryKey: ['counts', 'locations', count.id],
    queryFn: () =>
      request(api.GET('/counts/{countId}/locations', { params: { path: { countId: count.id } } })),
  })

export const useNotFoundSkus = (count: Count) =>
  useInfiniteQuery({
    queryKey: ['counts', 'not-found', count.id],
    queryFn: ({ pageParam }) =>
      request(
        api.GET('/counts/{countId}/not-found-skus', {
          params: { path: { countId: count.id }, query: { cursor: pageParam } },
        }),
      ),
    ...paged,
    // A cancelled count did not look everywhere, so this would say nothing.
    enabled: count.status !== 'cancelled',
  })

export const useCountResult = (countId: string) =>
  useQuery({
    queryKey: ['counts', 'result', countId],
    queryFn: () => request(api.GET('/counts/{countId}/result', { params: { path: { countId } } })),
  })

export function useCountCache() {
  const queryClient = useQueryClient()
  return {
    /** Shows the count that the server answered without waiting for a new load. */
    show: (count: Count) => queryClient.setQueryData(countKey(count.id), count),
    /** The due date is in the settings. */
    refresh: () => {
      void queryClient.invalidateQueries({ queryKey: ['counts'] })
      void queryClient.invalidateQueries({ queryKey: settingsKey })
    },
    refreshMissing: () => {
      void queryClient.invalidateQueries({ queryKey: ['counts', 'locations'] })
      void queryClient.invalidateQueries({ queryKey: ['counts', 'not-found'] })
    },
  }
}
