import { Link } from '@tanstack/react-router'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import { useIsAdmin } from '@/features/session/session'
import { NextCount } from '@/features/settings/next-count'
import {
  formatDateTime,
  useStockSettings,
  useWarehouseTimeZone,
} from '@/features/settings/stock-settings'
import { CountKind, CountProgress, CountStatus } from './count-progress'
import { isOpen, useCounts, type Count } from './counts'
import { StartCountDialog } from './start-count-dialog'

export function CountsPage() {
  const settings = useStockSettings()
  const counts = useCounts()
  const timeZone = useWarehouseTimeZone()
  const items = counts.data?.pages.flatMap((page) => page.items)
  const open = items?.find(isOpen)
  const past = items?.filter((count) => !isOpen(count))
  const isAdmin = useIsAdmin()
  const volatile = settings.data?.stockMode === 'volatile'

  return (
    <div className="grid gap-5">
      <title>Contagens | Overstock</title>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold">Contagens</h1>
        {volatile && items && !open && (
          <StartCountDialog trigger={<Button>Iniciar contagem</Button>} />
        )}
      </div>
      <p>
        A contagem é o inventário do armazém: alguém passa por cada localização e informa o que
        encontrou. O sistema corrige o que mudou de lugar.
      </p>
      <LoadError query={settings} />
      {settings.data && !volatile && (
        <p>
          As contagens são para o estoque volátil.{' '}
          {isAdmin ? (
            <>
              O modo é escolhido em{' '}
              <Link to="/configuracoes" className="text-primary underline underline-offset-4">
                Configurações
              </Link>
              .
            </>
          ) : (
            'O modo é escolhido por um administrador.'
          )}
        </p>
      )}
      {settings.data && <NextCount settings={settings.data} />}
      {counts.isPending && <p role="status">Carregando as contagens…</p>}
      {open && (
        <section
          aria-labelledby="open-count"
          className="bg-background grid gap-3 rounded-sm border p-4"
        >
          <h2 id="open-count" className="text-xl font-semibold">
            Contagem em andamento
          </h2>
          <p>
            <CountKind count={open} />. Iniciada em {formatDateTime(open.startedAt, timeZone)} por{' '}
            {open.startedBy}.
          </p>
          <CountProgress count={open} />
          <Link
            to="/contagens/$countId"
            params={{ countId: open.id }}
            className="text-primary justify-self-start underline underline-offset-4"
          >
            Contar localizações, concluir ou cancelar
          </Link>
        </section>
      )}
      {past && (
        <>
          <h2 className="text-xl font-semibold">Contagens anteriores</h2>
          {past.length === 0 ? (
            <p>Nenhuma contagem anterior.</p>
          ) : (
            <PastCounts counts={past} timeZone={timeZone} />
          )}
        </>
      )}
      <LoadError query={counts} />
      <LoadMore query={counts} label="Carregar contagens mais antigas" />
    </div>
  )
}

function PastCounts({ counts, timeZone }: { counts: Count[]; timeZone: string }) {
  return (
    <div className="bg-background overflow-x-auto rounded-sm border">
      <table className="w-full text-left">
        <caption className="sr-only">Contagens anteriores, da mais nova para a mais antiga</caption>
        <thead className="border-input text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">Início</th>
            <th scope="col">Tipo</th>
            <th scope="col">Quem iniciou</th>
            <th scope="col">Situação</th>
            <th scope="col">Localizações visitadas</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {counts.map((count) => (
            <tr key={count.id} className="align-top *:px-3 *:py-3">
              <th scope="row" className="font-medium">
                <Link
                  to="/contagens/$countId"
                  params={{ countId: count.id }}
                  className="text-primary underline underline-offset-4"
                >
                  {formatDateTime(count.startedAt, timeZone)}
                </Link>
              </th>
              <td>
                <CountKind count={count} />
              </td>
              <td className="break-words">{count.startedBy}</td>
              <td>
                <CountStatus count={count} />
              </td>
              <td>
                {count.visitedLocations.toLocaleString('pt-BR')} de{' '}
                {count.totalLocations.toLocaleString('pt-BR')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
