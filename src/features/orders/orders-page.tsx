import { getRouteApi, Link } from '@tanstack/react-router'
import { useEffect, useRef, type FormEvent } from 'react'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import { formatDateTime, useWarehouseTimeZone } from '@/features/settings/stock-settings'
import { OrderStatus } from './order-status'
import { useOrders, type OrderFilter, type OrderSummary } from './orders'

const route = getRouteApi('/pedidos')

/** `list` in the address, and what it asks the API for. */
const lists = {
  open: { label: 'Para separar', filter: { status: 'open' }, empty: 'Nenhum pedido para separar.' },
  picking: {
    label: 'Em separação',
    filter: { status: 'picking' },
    empty: 'Ninguém está separando pedidos agora.',
  },
  returns: {
    label: 'Com devolução',
    filter: { returnsPending: true },
    empty: 'Nenhum pedido tem unidades a devolver.',
  },
  picked: { label: 'Separados', filter: { status: 'picked' }, empty: 'Nenhum pedido separado.' },
  cancelled: {
    label: 'Cancelados',
    filter: { status: 'cancelled' },
    empty: 'Nenhum pedido cancelado.',
  },
  all: { label: 'Todos', filter: {}, empty: 'Nenhum pedido ainda. Os pedidos vêm do ERP na sincronização.' },
} satisfies Record<string, { label: string; filter: OrderFilter; empty: string }>

export type OrderSearch = { list?: Exclude<keyof typeof lists, 'open'>; number?: string }

export const orderList = (value: unknown): OrderSearch['list'] =>
  typeof value === 'string' && value !== 'open' && Object.hasOwn(lists, value)
    ? (value as OrderSearch['list'])
    : undefined

export function OrdersPage() {
  const { list, number } = route.useSearch()
  const navigate = route.useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const { filter, empty } = lists[list ?? 'open']
  const query: OrderFilter = { ...filter, number }
  const orders = useOrders(query)
  const items = orders.data?.pages.flatMap((page) => page.items)

  useEffect(() => {
    // Such as when the user goes back. The field stays in place, so it keeps the focus.
    if (input.current && input.current.value !== (number ?? '')) input.current.value = number ?? ''
  }, [number])

  function search(event: FormEvent) {
    event.preventDefault()
    void navigate({ search: { list, number: input.current?.value.trim() || undefined } })
  }

  return (
    <div className="grid gap-5">
      <title>Pedidos | Overstock</title>
      <h1>Pedidos</h1>
      <form role="search" onSubmit={search} className="flex max-w-md items-end gap-3">
        <div className="flex-1">
          <Field
            ref={input}
            label="Número do pedido"
            type="search"
            autoComplete="off"
            maxLength={100}
            defaultValue={number}
          />
        </div>
        <Button type="submit">Buscar</Button>
      </form>
      <nav aria-label="Listas de pedidos" className="flex flex-wrap gap-2">
        {(Object.keys(lists) as (keyof typeof lists)[]).map((key) => (
          <Link
            key={key}
            to="/pedidos"
            search={{ list: orderList(key), number }}
            activeOptions={{ exact: true }}
            className="border-input bg-background hover:border-primary aria-[current=page]:border-primary aria-[current=page]:bg-primary-soft aria-[current=page]:text-cobalt min-h-10 rounded-full border px-4 py-2 font-medium aria-[current=page]:font-semibold"
          >
            {lists[key].label}
          </Link>
        ))}
      </nav>
      <p role="status" className="-my-2 min-h-6">
        {orders.isPending && 'Carregando pedidos…'}
      </p>
      {items?.length === 0 && (
        <p>{number ? `Nenhum pedido com número “${number}” nesta lista.` : empty}</p>
      )}
      {items && items.length > 0 && <OrdersTable orders={items} />}
      <LoadError query={orders} />
      <LoadMore key={JSON.stringify(query)} query={orders} label="Carregar mais pedidos" />
    </div>
  )
}

function OrdersTable({ orders }: { orders: OrderSummary[] }) {
  const timeZone = useWarehouseTimeZone()
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Pedidos</caption>
        <thead className="bg-muted text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">Pedido</th>
            <th scope="col">Itens</th>
            <th scope="col">Situação</th>
            <th scope="col">Recebido em</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {orders.map((order) => (
            <tr key={order.id} className="align-top *:px-3 *:py-3">
              <th scope="row" className="font-medium">
                <Link
                  to="/pedidos/$orderId"
                  params={{ orderId: order.id }}
                  className="text-primary underline underline-offset-4"
                >
                  {order.number}
                </Link>
              </th>
              <td>{order.lineCount.toLocaleString('pt-BR')}</td>
              <td>
                <OrderStatus order={order} />
              </td>
              <td>{formatDateTime(order.importedAt, timeZone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
