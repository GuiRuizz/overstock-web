import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FlaskConicalIcon, TriangleAlertIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { LoadError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import { connectionKey, providerName } from '@/features/erp/providers'
import { formatDateTime, useWarehouseTimeZone } from '@/features/settings/stock-settings'
import { useRefreshStock } from './stock'

type Schemas = components['schemas']

function stateText({ state, provider }: Schemas['ErpConnection']) {
  if (provider === null) return 'Nenhum ERP configurado'
  const name = providerName(provider)
  const texts: Partial<Record<string, string>> = {
    not_connected: `Nenhuma conta do ${name} conectada`,
    connected: `Conectado ao ${name}`,
    action_required: `A conexão com o ${name} precisa ser refeita`,
  } satisfies Record<typeof state, string>
  return texts[state] ?? 'Estado da conexão desconhecido'
}

/** Where the products come from: connection, age of the data, last error, and sync on demand. */
export function ErpPanel() {
  const queryClient = useQueryClient()
  const refreshStock = useRefreshStock()
  const timeZone = useWarehouseTimeZone()
  // Loaded again when the window gets the focus. A timer would keep the session alive forever.
  const connection = useQuery({
    queryKey: connectionKey,
    queryFn: () => request(api.GET('/integrations/erp')),
  })
  const status = useQuery({
    queryKey: ['erp', 'status'],
    queryFn: () => request(api.GET('/sync/status')),
  })

  // The connection names a run only while it lasts, so the last one seen stays here for its result.
  const running = connection.data?.runningSyncId ?? undefined
  const [seen, setSeen] = useState<{ running?: string; runId?: string }>({})
  if (running !== seen.running) setSeen({ running, runId: running ?? seen.runId })
  const { runId } = seen
  const run = useQuery({
    queryKey: ['erp-run', runId],
    queryFn: () =>
      request(
        api.GET('/integrations/erp/sync-runs/{syncRunId}', {
          params: { path: { syncRunId: runId! } },
        }),
      ),
    enabled: runId !== undefined,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
  })
  const start = useMutation({
    mutationFn: () =>
      request(
        api.POST('/integrations/erp/sync-runs', {
          // A new key each time: during a sync, the server answers with the run in progress.
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
        }),
      ),
    onSuccess: (started) => {
      queryClient.setQueryData(['erp-run', started.id], started)
      setSeen({ running, runId: started.id })
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: ['erp'] }),
  })

  const finishedId = run.data && run.data.status !== 'running' ? run.data.id : undefined
  useEffect(() => {
    if (!finishedId) return
    void queryClient.invalidateQueries({ queryKey: ['erp'] })
    refreshStock()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each finished run
  }, [finishedId])

  const lastSync = connection.data?.lastSuccessfulSyncAt
  const knownSync = useRef(lastSync)
  useEffect(() => {
    // Also after a sync that started and ended without being seen here.
    if (knownSync.current !== undefined && knownSync.current !== lastSync) refreshStock()
    knownSync.current = lastSync
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each successful sync
  }, [lastSync])

  if (!connection.data) return <LoadError query={connection} />
  const { state, provider, lastSuccessfulSyncAt, lastError } = connection.data
  const syncing = start.isPending || run.data?.status === 'running'

  return (
    <section
      aria-label="Dados do ERP"
      className="panel flex flex-wrap items-start justify-between gap-4 p-4"
    >
      <div className="grid gap-1">
        <p className="font-semibold">{stateText(connection.data)}</p>
        {provider === 'fake' && (
          <p className="flex items-center gap-1.5">
            <FlaskConicalIcon aria-hidden className="size-4 shrink-0" />
            Dados de teste, que não vêm de um ERP real.
          </p>
        )}
        <p>
          {lastSuccessfulSyncAt
            ? `Dados de ${formatAge(connection.dataUpdatedAt - Date.parse(lastSuccessfulSyncAt))}, de ${formatDateTime(lastSuccessfulSyncAt, timeZone)}.`
            : 'Nenhuma sincronização concluída ainda.'}
        </p>
        {status.data?.stale && (
          <p className="flex items-center gap-1.5 font-medium">
            <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
            Os dados podem estar atrasados, porque faltam sincronizações recentes com sucesso.
          </p>
        )}
        {lastError && (
          <p className="text-muted-foreground">
            Último erro em {formatDateTime(lastError.occurredAt, timeZone)}:{' '}
            {syncErrorMessage(lastError)}
          </p>
        )}
        <p role="status" className="font-medium">
          {syncing ? 'Sincronizando…' : run.data && resultText(run.data)}
        </p>
        {start.isError && <ErrorAlert>{errorMessage(start.error)}</ErrorAlert>}
        <LoadError query={run} />
        {(provider === null || state !== 'connected') && (
          <Link to="/configuracoes" className="text-primary font-semibold underline-offset-4 hover:underline">
            Abrir as configurações da conexão
          </Link>
        )}
      </div>
      {provider !== null && state !== 'not_connected' && (
        <Button
          variant="outline"
          aria-disabled={syncing}
          onClick={() => !syncing && start.mutate()}
        >
          Sincronizar agora
        </Button>
      )}
    </section>
  )
}

function resultText({ status, created, updated, error }: Schemas['SyncRun']) {
  if (status === 'failed') {
    return `A sincronização falhou. ${error ? syncErrorMessage(error) : 'Tente novamente.'}`
  }
  if (created + updated === 0) return 'Sincronização concluída, sem novidades.'
  const count = (value: number) => value.toLocaleString('pt-BR')
  return `Sincronização concluída. Registros novos: ${count(created)}. Alterados: ${count(updated)}.`
}

const syncErrors: Partial<Record<string, string>> = {
  source_unavailable: 'O ERP não respondeu.',
  needs_administrator: 'Um administrador precisa refazer a conexão.',
  invalid_data: 'O ERP enviou dados que não puderam ser lidos.',
  interrupted: 'A sincronização foi interrompida antes do fim.',
  internal: 'Houve um erro interno no Overstock.',
}

const syncErrorMessage = ({ code }: Schemas['SyncError']) =>
  syncErrors[code] ?? `Houve um erro não identificado (código ${code}).`

function formatAge(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000))
  if (minutes < 1) return 'menos de 1 minuto atrás'
  const [value, one, many] =
    minutes < 60
      ? [minutes, 'minuto', 'minutos']
      : minutes < 60 * 24
        ? [Math.floor(minutes / 60), 'hora', 'horas']
        : [Math.floor(minutes / 60 / 24), 'dia', 'dias']
  return `${value} ${value === 1 ? one : many} atrás`
}
