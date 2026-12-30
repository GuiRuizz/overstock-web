import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components, operations } from '@/api/schema'

type Schemas = components['schemas']
export type Sku = Schemas['Sku']
export type Placement = Schemas['Placement']
export type SkuFilter = Pick<NonNullable<operations['listSkus']['parameters']['query']>, 'q' | 'list'>
type MovementFilter = Omit<
  NonNullable<operations['listStockMovements']['parameters']['query']>,
  'limit' | 'cursor'
>

const paged = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (page: { nextCursor: string | null }) => page.nextCursor,
}

export const useSkus = (filter: SkuFilter) =>
  useInfiniteQuery({
    queryKey: ['stock', 'skus', filter],
    queryFn: ({ pageParam }) =>
      request(api.GET('/skus', { params: { query: { ...filter, cursor: pageParam } } })),
    ...paged,
  })

export const useSku = (skuId: string | undefined) =>
  useQuery({
    queryKey: ['stock', 'sku', skuId],
    queryFn: () => request(api.GET('/skus/{skuId}', { params: { path: { skuId: skuId! } } })),
    enabled: skuId !== undefined,
  })

export const useLocationContents = (locationId: string) =>
  useQuery({
    queryKey: ['stock', 'location', locationId],
    queryFn: () =>
      request(api.GET('/locations/{locationId}', { params: { path: { locationId } } })),
  })

export const useMovements = (filter: MovementFilter) =>
  useInfiniteQuery({
    queryKey: ['stock', 'movements', filter],
    queryFn: ({ pageParam }) =>
      request(
        api.GET('/stock-movements', { params: { query: { ...filter, cursor: pageParam } } }),
      ),
    ...paged,
  })

/** Only fixed mode has these. */
export const useReported = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: ['stock', 'reported'],
    queryFn: ({ pageParam }) =>
      request(api.GET('/placements/reported-missing', { params: { query: { cursor: pageParam } } })),
    enabled,
    ...paged,
  })

/** A stock change can show in the lists, the product, both locations and the history. */
export function useRefreshStock() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: ['stock'] })
}
