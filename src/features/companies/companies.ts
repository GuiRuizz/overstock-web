import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'

export type Company = components['schemas']['Company']

const companiesKey = ['companies']

export function useCompanies(refetchInterval?: number) {
  return useInfiniteQuery({
    queryKey: companiesKey,
    queryFn: ({ pageParam }) =>
      request(api.GET('/companies', { params: { query: { cursor: pageParam, limit: 200 } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval,
  })
}

export function useRefreshCompanies() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: companiesKey })
}
