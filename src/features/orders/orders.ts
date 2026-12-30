import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { api, problemCode, request } from '@/api/client'
import type { components, operations } from '@/api/schema'
import { useAttemptKey } from '@/api/use-attempt-key'

type Schemas = components['schemas']
export type Order = Schemas['OrderDetail']
export type OrderSummary = Schemas['OrderSummary']
export type OrderLine = Schemas['OrderLine']
export type PickTask = OrderLine['tasks'][number]
export type OrderFilter = Pick<
  NonNullable<operations['listOrders']['parameters']['query']>,
  'status' | 'number' | 'returnsPending'
>

// Orders are loaded again when the window gets the focus. A timer would keep the session alive forever.
export const useOrders = (filter: OrderFilter) =>
  useInfiniteQuery({
    queryKey: ['orders', 'list', filter],
    queryFn: ({ pageParam }) =>
      request(api.GET('/orders', { params: { query: { ...filter, cursor: pageParam } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  })

/** In fixed mode the order takes only what it has reserved, and units can be missing. */
export const isFixed = (line: OrderLine) =>
  line.tasks.some(({ location }) => location.stockMode === 'fixed') ||
  (line.missingUnits > 0 && !line.unresolved)

const orderKey = (orderId: string) => ['orders', 'one', orderId]

export const useOrder = (orderId: string) =>
  useQuery({
    queryKey: orderKey(orderId),
    queryFn: () => request(api.GET('/orders/{orderId}', { params: { path: { orderId } } })),
  })

/** Every command answers with the order as it is afterwards, so it shows without a new load. */
function showOrder(client: QueryClient, order: Order) {
  client.setQueryData(orderKey(order.order.id), order)
  void client.invalidateQueries({ queryKey: ['orders', 'list'] })
  void client.invalidateQueries({ queryKey: ['stock'] })
}

export function useOrderCache() {
  const client = useQueryClient()
  return {
    show: (order: Order) => showOrder(client, order),
    refresh: () => void client.invalidateQueries({ queryKey: ['orders'] }),
  }
}

/** A command that one button sends, without a dialog. */
export function useOrderCommand<Body extends object>(
  send: (body: Body, idempotencyKey: string) => Promise<Order>,
  onDone: (order: Order, body: Body) => void,
) {
  const cache = useOrderCache()
  const attempt = useAttemptKey()
  return useMutation({
    mutationFn: (body: Body) => send(body, attempt.keyFor(body)),
    onSuccess: (order, body) => {
      attempt.reset()
      cache.show(order)
      onDone(order, body)
    },
    onError: (error) => {
      // The server refused it because the order is not as it was on the screen.
      if (!problemCode(error)) return
      attempt.reset()
      cache.refresh()
    },
  })
}

export const confirmPick = (orderId: string, body: Schemas['PickRequest'], key: string) =>
  request(
    api.POST('/orders/{orderId}/picks', {
      params: { path: { orderId }, header: { 'Idempotency-Key': key } },
      body,
    }),
  )
