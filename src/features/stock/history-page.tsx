import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import {
  dayAfter,
  formatDateTime,
  startOfDay,
  useWarehouseTimeZone,
} from '@/features/settings/stock-settings'
import { LocationField, useLocations } from './location-field'
import { formatBoxes, formatUnits } from './quantity'
import { useMovements, useSku } from './stock'

type Schemas = components['schemas']
type Movement = Schemas['StockMovement']
export type HistorySearch = {
  skuId?: string
  locationId?: string
  userId?: string
  /** Days in the warehouse's time zone, both included. */
  from?: string
  to?: string
}

const route = getRouteApi('/historico')

const reasons: Partial<Record<string, string>> = {
  placed: 'Registro no lugar',
  moved_out: 'Saída por mudança de lugar',
  moved_in: 'Entrada por mudança de lugar',
  corrected: 'Correção',
  picked: 'Retirada para pedido',
  pick_undone: 'Retirada desfeita',
  returned: 'Devolução ao lugar',
  count_added: 'Encontrado na contagem',
  count_removed: 'Ausente na contagem',
  count_changed: 'Quantidade alterada na contagem',
  not_found: 'Não encontrado na separação',
  found: 'Encontrado depois de um aviso de falta',
  mode_changed: 'Ajuste na mudança de modo',
} satisfies Record<Movement['reason'], string>

export function HistoryPage() {
  const search = route.useSearch()
  const timeZone = useWarehouseTimeZone()
  const { from, to, ...ids } = search
  const movements = useMovements({
    ...ids,
    from: from && startOfDay(from, timeZone),
    to: to && startOfDay(dayAfter(to), timeZone),
  })
  const items = movements.data?.pages.flatMap((page) => page.items)
  const key = JSON.stringify(search)
  const filtered = Object.values(search).some(Boolean)

  return (
    <div className="grid gap-5">
      <title>Histórico de estoque | Overstock</title>
      <h1 className="text-2xl font-semibold">Histórico de estoque</h1>
      <Filters key={key} search={search} filtered={filtered} />
      <p role="status" className="min-h-6">
        {movements.isPending && 'Carregando o histórico…'}
      </p>
      {items?.length === 0 && (
        <p>
          {filtered ? 'Nenhuma alteração com estes filtros.' : 'Nenhuma alteração de estoque ainda.'}
        </p>
      )}
      {items && items.length > 0 && <MovementsTable movements={items} timeZone={timeZone} />}
      <LoadError query={movements} />
      <LoadMore key={`more ${key}`} query={movements} label="Carregar alterações mais antigas" />
    </div>
  )
}

function Filters({ search, filtered }: { search: HistorySearch; filtered: boolean }) {
  const navigate = route.useNavigate()
  const locations = useLocations()
  const sku = useSku(search.skuId).data?.sku
  // shortcut: lists the first 200 users, add a search when a warehouse has more.
  const users = useQuery({
    queryKey: ['users', 'filter'],
    queryFn: () => request(api.GET('/users', { params: { query: { limit: 200 } } })),
  }).data?.items
  const [errors, setErrors] = useState<{ location?: string; to?: string }>({})
  const currentCode = locations.all?.find(({ id }) => id === search.locationId)?.code

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name)).trim() || undefined
    const code = text('location')
    const from = text('from')
    const to = text('to')
    // The code of a removed location is not known here, so its filter stays until another is typed.
    const locationId = code ? locations.find(code)?.id : currentCode ? undefined : search.locationId
    const found = {
      location: code && !locationId ? locations.explain(code) : undefined,
      to: from && to && from > to ? 'O fim não pode ser antes do início.' : undefined,
    }
    setErrors(found)
    if (found.location || found.to) {
      form.querySelector<HTMLElement>(found.to ? '[name=to]' : '[name=location]')?.focus()
      return
    }
    void navigate({ search: { skuId: search.skuId, locationId, userId: text('userId'), from, to } })
  }

  return (
    <form
      aria-label="Filtros"
      noValidate
      onSubmit={submit}
      className="bg-background grid items-start gap-4 rounded-sm border p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Field label="De" name="from" type="date" defaultValue={search.from} />
      <Field label="Até" name="to" type="date" defaultValue={search.to} error={errors.to} />
      <LocationField
        key={currentCode}
        label="Localização"
        name="location"
        defaultValue={currentCode}
        error={errors.location}
      />
      <div className="grid gap-1.5">
        <label htmlFor="history-user" className="font-medium">
          Quem
        </label>
        <select
          key={users ? 'loaded' : 'loading'}
          id="history-user"
          name="userId"
          defaultValue={search.userId ?? ''}
          className="border-input bg-background min-h-10 w-full rounded-sm border px-3 py-2"
        >
          <option value="">Todos</option>
          {search.userId && !users?.some(({ id }) => id === search.userId) && (
            <option value={search.userId}>Usuário do filtro atual</option>
          )}
          {users?.map((user) => (
            <option key={user.id} value={user.id}>
              {user.displayName}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-full">
        <Button type="submit">Filtrar</Button>
        {search.skuId ? (
          <p>
            Só o produto <span className="font-semibold">{sku?.code ?? 'do filtro atual'}</span>
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Para ver só um produto, abra o produto e use “Ver histórico do produto”.
          </p>
        )}
        {filtered && (
          <Link to="/historico" className="text-primary underline underline-offset-4">
            Limpar filtros
          </Link>
        )}
      </div>
    </form>
  )
}

function MovementsTable({ movements, timeZone }: { movements: Movement[]; timeZone: string }) {
  return (
    <div className="bg-background overflow-x-auto rounded-sm border">
      <table className="w-full text-left">
        <caption className="sr-only">Alterações de estoque, da mais nova para a mais antiga</caption>
        <thead className="border-input text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">Quando e quem</th>
            <th scope="col">Produto</th>
            <th scope="col">Localização</th>
            <th scope="col">O que mudou</th>
            <th scope="col">Antes</th>
            <th scope="col">Depois</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {movements.map((movement) => (
            <tr key={movement.id} className="align-top *:px-3 *:py-3">
              <td>
                {formatDateTime(movement.occurredAt, timeZone)}
                <span className="block">{movement.userName}</span>
              </td>
              <td>
                <Link
                  to="/produtos/$skuId"
                  params={{ skuId: movement.skuId }}
                  className="text-primary underline underline-offset-4"
                >
                  {movement.skuCode}
                </Link>
              </td>
              <td className="whitespace-nowrap">{movement.locationCode}</td>
              <td className="break-words">
                <span className="font-medium">{reasons[movement.reason] ?? 'Outra alteração'}</span>
                {movement.units !== null && `, ${formatUnits(movement.units)}`}
                {movement.note && <span className="block">{movement.note}</span>}
              </td>
              <td>
                <State state={movement.before} />
              </td>
              <td>
                <State state={movement.after} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function State({ state }: { state: Schemas['StockState'] }) {
  if (!state.present) return 'Não registrado aqui'
  if (!state.quantity) return 'Quantidade desconhecida'
  const boxes = formatBoxes(state.quantity)
  return (
    <>
      {formatUnits(state.quantity.totalUnits)}
      {boxes && <span className="text-muted-foreground block text-sm">{boxes}</span>}
    </>
  )
}
