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

/** Undefined while loading, or if there is no such company. */
export const useCompany = (id: string) =>
  useCompanies()
    .data?.pages.flatMap((page) => page.items)
    .find((company) => company.id === id)

export function useRefreshCompanies() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: companiesKey })
}
