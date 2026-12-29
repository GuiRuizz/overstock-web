import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import type { Column, ColumnValues } from './column-form'

type Layout = components['schemas']['Layout']
type Place = Pick<ColumnValues, 'xMm' | 'yMm' | 'rotationDeg'>

const layoutKey = ['layout']
const placeKey = ['place-column']

export function useLayout() {
  return useQuery({ queryKey: layoutKey, queryFn: () => request(api.GET('/layout')) })
}

export function useRefreshLayout() {
  const reload = useReloadLayout()
  return () => void reload()
}

/** The same, for those who must wait until the new layout is here. */
export function useReloadLayout() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: layoutKey })
}

/**
 * Moves or turns a column, showing it in its new place at once. The changes are sent one at a time,
 * because each one needs the version that the previous one returned.
 */
export function usePlaceColumn() {
  const queryClient = useQueryClient()
  const change = (id: string, values: Partial<Column>) =>
    queryClient.setQueryData<Layout>(
      layoutKey,
      (layout) =>
        layout && {
          ...layout,
          columns: layout.columns.map((c) => (c.id === id ? { ...c, ...values } : c)),
        },
    )
  return useMutation({
    mutationKey: placeKey,
    scope: { id: 'place-column' },
    onMutate: async ({ id, place }: { id: string; place: Place }) => {
      // An answer already on its way would put the column back for a moment.
      await queryClient.cancelQueries({ queryKey: layoutKey })
      change(id, place)
    },
    mutationFn: ({ id, place }) => {
      const layout = queryClient.getQueryData<Layout>(layoutKey)
      const version = layout?.columns.find((column) => column.id === id)?.version ?? 1
      return request(
        api.PATCH('/columns/{columnId}', {
          params: { path: { columnId: id } },
          body: { version, ...place },
        }),
      )
    },
    onSuccess: ({ id, version }) => change(id, { version }),
    onSettled: () => {
      // While others wait, the server does not know their places yet.
      if (queryClient.isMutating({ mutationKey: placeKey }) > 1) return
      return queryClient.invalidateQueries({ queryKey: layoutKey })
    },
  })
}
