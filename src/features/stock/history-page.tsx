import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useRef, useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import {
  dayAfter,
  formatDateTime,
  isDay,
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
      <Filters search={search} filtered={filtered} />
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

/** Without `location`, the field shows the code of the current filter. */
const draftOf = ({ from = '', to = '', userId = '' }: HistorySearch) => ({
  from,
  to,
  userId,
  location: undefined as string | undefined,
})

function Filters({ search, filtered }: { search: HistorySearch; filtered: boolean }) {
  const navigate = route.useNavigate()
  const locations = useLocations()
  const sku = useSku(search.skuId).data?.sku
  // shortcut: lists the first 200 users, add a search when a warehouse has more.
  const users = useQuery({
    queryKey: ['users', 'filter'],
    queryFn: () => request(api.GET('/users', { params: { query: { limit: 200 } } })),
  }).data?.items
  const formRef = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<{ from?: string; to?: string; location?: string }>({})
  const [draft, setDraft] = useState(() => draftOf(search))
  const [shown, setShown] = useState(search)
  if (JSON.stringify(shown) !== JSON.stringify(search)) {
    // The address changed, such as when the user goes back. The fields keep their focus.
    setShown(search)
    setDraft(draftOf(search))
    setErrors({})
  }
  const edit = (change: Partial<typeof draft>) => setDraft({ ...draft, ...change })
  const currentCode = locations.all?.find(({ id }) => id === search.locationId)?.code

  function submit(event: FormEvent) {
    event.preventDefault()
    const from = draft.from || undefined
    const to = draft.to || undefined
    const code = draft.location?.trim()
    // An untouched field keeps its filter, also when the location was removed and has no code here.
    const locationId = code === undefined ? search.locationId : locations.find(code)?.id
    const wrongYear = (day?: string) =>
      day && !isDay(day) ? 'Use uma data com ano de 2000 a 2999.' : undefined
    const found = {
      from: wrongYear(from),
      to:
        wrongYear(to) ??
        (from && to && from > to ? 'O fim não pode ser antes do início.' : undefined),
      location: code && !locationId ? locations.explain(code) : undefined,
    }
    setErrors(found)
    const first = (['from', 'to', 'location'] as const).find((name) => found[name])
    if (first) return formRef.current?.querySelector<HTMLElement>(`[name=${first}]`)?.focus()
    void navigate({
      search: { skuId: search.skuId, locationId, userId: draft.userId || undefined, from, to },
    })
  }

  return (
    <form
      ref={formRef}
      aria-label="Filtros"
      noValidate
      onSubmit={submit}
      className="bg-background grid items-start gap-4 rounded-sm border p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Field
        label="De"
        name="from"
        type="date"
        value={draft.from}
        onChange={(event) => edit({ from: event.target.value })}
        error={errors.from}
      />
      <Field
        label="Até"
        name="to"
        type="date"
        value={draft.to}
        onChange={(event) => edit({ to: event.target.value })}
        error={errors.to}
      />
      <LocationField
        label="Localização"
        name="location"
        value={draft.location ?? currentCode ?? ''}
        onChange={(event) => edit({ location: event.target.value })}
        error={errors.location}
      />
      <div className="grid gap-1.5">
        <label htmlFor="history-user" className="font-medium">
          Quem
        </label>
        <select
          id="history-user"
          value={draft.userId}
          onChange={(event) => edit({ userId: event.target.value })}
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
          <Link
            to="/historico"
            // This link goes away with the filters.
            onClick={() => formRef.current?.querySelector<HTMLElement>('[type=submit]')?.focus()}
            className="text-primary underline underline-offset-4"
          >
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
