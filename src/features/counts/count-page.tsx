import { LocationCode } from '@/components/location-code'
import { useRoomOf } from '@/features/layout/room'
import { buttonVariants } from '@/components/ui/button'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { components } from '@/api/schema'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { useIsAdmin } from '@/features/session/session'
import {
  formatDateTime,
  useStockSettings,
  useWarehouseTimeZone,
} from '@/features/settings/stock-settings'
import { formatUnits } from '@/features/stock/quantity'
import { CountKind, CountProgress, CountStatus } from './count-progress'
import {
  isOpen,
  useCount,
  useCountLocations,
  useCountResult,
  useNotFoundSkus,
  type Count,
} from './counts'
import { CancelCountDialog, CompleteCountDialog } from './end-count-dialogs'

type Schemas = components['schemas']

const route = getRouteApi('/contagens/$countId')
const link = 'text-primary underline underline-offset-4'

export function CountPage() {
  const { countId } = route.useParams()
  const count = useCount(countId)
  return (
    <div className="grid gap-5">
      <title>Contagem | Overstock</title>
      <Link to="/contagens" className={`${link} justify-self-start`}>
        Todas as contagens
      </Link>
      {count.data ? (
        <CountDetail key={countId} count={count.data} />
      ) : (
        <h1>Contagem</h1>
      )}
      {count.isPending && <p role="status">Carregando a contagem…</p>}
      <LoadError query={count} />
    </div>
  )
}

function CountDetail({ count }: { count: Count }) {
  const timeZone = useWarehouseTimeZone()
  const locations = useCountLocations(count)
  const skus = useNotFoundSkus(count)
  const isAdmin = useIsAdmin()
  const [notice, setNotice] = useState('')
  const items = locations.data?.items
  const notVisited = items?.filter((item) => !item.visited)
  const visited = items?.filter((item) => item.visited)
  const notFound = skus.data?.pages.flatMap((page) => page.items)

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1>
          Contagem de {formatDateTime(count.startedAt, timeZone)}
        </h1>
        {isOpen(count) && (
          <div className="flex flex-wrap gap-3">
            {isAdmin && <CancelCountDialog count={count} onSaved={setNotice} />}
            <CompleteCountDialog
              count={count}
              onSaved={setNotice}
              missing={{ locations: notVisited, skus: notFound, moreSkus: skus.hasNextPage }}
            />
          </div>
        )}
      </div>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {notice}
      </p>
      <div className="grid justify-items-start gap-2">
        <CountStatus count={count} />
        <p>
          <CountKind count={count} />. Iniciada por {count.startedBy}.
          {count.endedAt &&
            ` ${count.status === 'cancelled' ? 'Cancelada' : 'Concluída'} em ${formatDateTime(count.endedAt, timeZone)}.`}
        </p>
      </div>
      <CountProgress count={count} />
      {isOpen(count) && notVisited?.[0] && (
        <Link
          to="/contagens/$countId/localizacoes/$locationId"
          params={{ countId: count.id, locationId: notVisited[0].location.id }}
          className={buttonVariants({ className: 'justify-self-start' })}
        >
          Contar a próxima: {notVisited[0].location.code}
        </Link>
      )}
      {isAdmin && count.status === 'completed' && <Result count={count} timeZone={timeZone} />}

      <h2>Localizações não visitadas</h2>
      <LoadError query={locations} />
      {locations.isPending && <p role="status">Carregando as localizações…</p>}
      {notVisited?.length === 0 && <p>Todas foram visitadas.</p>}
      {notVisited && notVisited.length > 0 && (
        <ul
          aria-label="Localizações não visitadas"
          className="panel flex flex-wrap gap-2 p-4"
        >
          {notVisited.map(({ location }) => (
            <li key={location.id}>
              <LocationLink count={count} location={location} />
            </li>
          ))}
        </ul>
      )}
      {visited && visited.length > 0 && <Visited count={count} locations={visited} timeZone={timeZone} />}

      {count.status !== 'cancelled' && (
        <>
          <h2>Produtos com estoque não encontrados</h2>
          {isOpen(count) && (
            <p>Inclui os produtos registrados só em localizações que ainda não foram visitadas.</p>
          )}
          {skus.isPending && <p role="status">Carregando os produtos…</p>}
          {notFound?.length === 0 && <p>Todos os produtos com estoque no ERP foram encontrados.</p>}
          {notFound && notFound.length > 0 && <NotFound skus={notFound} linked={isAdmin} />}
          <LoadError query={skus} />
          <LoadMore query={skus} label="Carregar mais produtos" />
        </>
      )}
    </>
  )
}

function Result({ count, timeZone }: { count: Count; timeZone: string }) {
  const result = useCountResult(count.id)
  const settings = useStockSettings().data
  const [openedAt] = useState(() => Date.now())
  const deadline = Date.parse(count.endedAt ?? '') + 24 * 3_600_000
  const volatile = settings?.stockMode === 'volatile'
  const allowsFixed =
    volatile &&
    count.withQuantities &&
    count.visitedLocations === count.totalLocations &&
    openedAt < deadline

  return (
    <section
      aria-labelledby="count-result"
      className="panel grid gap-2 p-4"
    >
      <h2 id="count-result">
        Resultado
      </h2>
      {result.isPending && <p role="status">Carregando o resultado…</p>}
      <LoadError query={result} />
      {result.data && <ResultText result={result.data} />}
      {volatile && result.data && result.data.suggestion !== 'none' && (
        <Link to="/configuracoes" className={`${link} justify-self-start`}>
          Rever o intervalo nas configurações
        </Link>
      )}
      {allowsFixed && (
        <p>
          Se quiser mudar para o modo fixo com base nesta contagem, o prazo é{' '}
          {formatDateTime(new Date(deadline).toISOString(), timeZone)}.{' '}
          <Link to="/configuracoes" className={link}>
            Mudar o modo nas configurações
          </Link>
        </p>
      )}
    </section>
  )
}

const suggestions = {
  shorter:
    'Sugestão: diminuir o intervalo entre contagens, porque muitos produtos mudaram de lugar. O intervalo não muda sozinho.',
  longer:
    'Sugestão: aumentar o intervalo entre contagens, porque poucos produtos mudaram de lugar. O intervalo não muda sozinho.',
  none: 'Nenhuma mudança de intervalo sugerida.',
}

function ResultText({ result }: { result: Schemas['CountResult'] }) {
  const { foundPercent, foundProducts, recordedProducts, suggestion } = result
  if (foundPercent === null) {
    return <p>Nenhum produto tinha lugar registrado antes da contagem, então não há comparação.</p>
  }
  return (
    <>
      <p>
        <span className="text-primary text-4xl font-extrabold tracking-tight">{foundPercent}%</span> dos produtos ainda estavam
        onde o sistema indicava ({foundProducts.toLocaleString('pt-BR')} de{' '}
        {recordedProducts.toLocaleString('pt-BR')}).
      </p>
      <p>{suggestions[suggestion]}</p>
    </>
  )
}

/** While the count is open, any location can be counted, even again. */
function LocationLink({ count, location }: { count: Count; location: Schemas['LocationRef'] }) {
  const room = useRoomOf()(location.columnId)
  if (!isOpen(count)) return <LocationCode code={location.code} room={room} />
  return (
    <Link
      to="/contagens/$countId/localizacoes/$locationId"
      params={{ countId: count.id, locationId: location.id }}
      className="text-primary hover:border-primary hover:bg-primary-soft inline-flex min-h-10 items-center rounded-lg border px-3"
    >
      <LocationCode code={location.code} room={room} />
    </Link>
  )
}

type VisitedProps = { count: Count; locations: Schemas['CountLocation'][]; timeZone: string }

function Visited({ count, locations, timeZone }: VisitedProps) {
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer font-medium">
        Localizações visitadas: {locations.length.toLocaleString('pt-BR')}
      </summary>
      <table className="mt-3 w-full text-left">
        <caption className="sr-only">Localizações visitadas</caption>
        <thead className="bg-muted text-muted-foreground border-b">
          <tr className="*:py-2 *:pr-3 *:font-medium">
            <th scope="col">Localização</th>
            <th scope="col">Quando</th>
            <th scope="col">Quem</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {locations.map(({ location, finishedAt, finishedBy }) => (
            <tr key={location.id} className="*:py-2 *:pr-3">
              <th scope="row" className="font-medium">
                <LocationLink count={count} location={location} />
              </th>
              <td>{finishedAt && formatDateTime(finishedAt, timeZone)}</td>
              <td className="break-words">{finishedBy}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

function NotFound({ skus, linked }: { skus: Schemas['Sku'][]; linked: boolean }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Produtos com estoque não encontrados</caption>
        <thead className="bg-muted text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">SKU</th>
            <th scope="col">Produto</th>
            <th scope="col">No ERP</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {skus.map((sku) => (
            <tr key={sku.id} className="align-top *:px-3 *:py-3">
              <th scope="row" className="font-medium">
                {linked ? (
                  <Link to="/produtos/$skuId" params={{ skuId: sku.id }} className={link}>
                    {sku.code}
                  </Link>
                ) : (
                  sku.code
                )}
              </th>
              <td className="break-words">{sku.name}</td>
              <td className="whitespace-nowrap">
                {sku.erpUnits !== null && formatUnits(sku.erpUnits)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
