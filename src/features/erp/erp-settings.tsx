import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleCheckIcon, FlaskConicalIcon, TriangleAlertIcon, UnplugIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { LoadError } from '@/components/load-error'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, useWarehouseTimeZone } from '@/features/settings/stock-settings'
import { ConnectForm } from './connect-form'
import { ProviderMenu, type Choice } from './provider-menu'
import { connectionKey, providerName, providers, type Provider } from './providers'
import { RequestErpDialog } from './request-erp-dialog'
import { Webhook } from './webhook'

type Connection = components['schemas']['ErpConnection']

function ConnectionBadge({ state, provider }: Connection) {
  if (provider === 'fake') return <StatusBadge icon={FlaskConicalIcon} tone="notice" label="Dados de teste" />
  if (state === 'connected') return <StatusBadge icon={CircleCheckIcon} tone="success" label="Conectado" />
  if (state === 'action_required')
    return <StatusBadge icon={TriangleAlertIcon} tone="notice" label="Refaça a conexão" />
  return <StatusBadge icon={UnplugIcon} tone="neutral" label="Sem conexão" />
}

/** Where an administrator connects the ERP of the company. */
export function ErpSettings() {
  const connection = useQuery({
    queryKey: connectionKey,
    queryFn: () => request(api.GET('/integrations/erp')),
    // Only until the first sync after connecting ends.
    refetchInterval: (query) => (query.state.data?.runningSyncId ? 3000 : false),
  })
  const [choice, setChoice] = useState<Choice>()
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [notice, setNotice] = useState('')
  const [requested, setRequested] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  const data = connection.data
  const current = data?.provider && data.provider in providers ? (data.provider as Provider) : undefined
  const chosen = choice ?? current

  function finish(message: string) {
    setChoice(undefined)
    setEditing(false)
    setNotice(message)
    // The button that had the focus is gone.
    headingRef.current?.focus()
  }

  return (
    <section aria-labelledby="erp-title" className="panel grid gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 id="erp-title" ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            Conexão com o ERP
          </h2>
          <p className="text-muted-foreground">
            De onde vêm os produtos, os saldos e os pedidos. O Overstock só lê e nunca altera nada no ERP.
          </p>
        </div>
        {data && <ConnectionBadge {...data} />}
      </div>
      {connection.isPending && <p role="status">Carregando a conexão…</p>}
      <LoadError query={connection} />
      <p role="status" className="font-medium empty:hidden">
        {notice}
      </p>
      {requested && (
        <p role="status" className="notice">
          Pedido do {requested} enviado. A resposta chega em{' '}
          <Link to="/suporte" className="font-semibold underline underline-offset-4">
            Suporte
          </Link>
          .
        </p>
      )}
      {data && current && !editing && (
        <>
          <Summary connection={data} provider={current} />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setNotice('')
                setEditing(true)
              }}
            >
              Alterar conexão
            </Button>
            <DisconnectDialog name={providerName(current)} onDone={() => finish('ERP desconectado.')} />
          </div>
          <Webhook active={data.hasWebhook} provider={current} />
        </>
      )}
      {data && (!current || editing) && (
        <>
          <ProviderMenu
            value={chosen}
            onChoose={(next) => {
              setNotice('')
              setRequested('')
              setChoice(next)
            }}
            onOther={() => setAsking(true)}
          />
          {chosen === 'lexos_hub' ? (
            <div className="notice grid justify-items-start gap-3">
              <p>
                O Lexos Hub ainda não pode ser conectado: a Lexos só mostra a documentação da API a desenvolvedores
                cadastrados, e o Overstock espera esse acesso.
              </p>
              {editing && (
                <Button variant="outline" onClick={() => finish('')}>
                  Voltar
                </Button>
              )}
            </div>
          ) : (
            chosen && (
              <ConnectForm
                key={chosen}
                provider={chosen}
                current={chosen === current ? data : undefined}
                replacesAnother={data.provider !== null && chosen !== current}
                onConnected={() => finish(`${providerName(chosen)} conectado. A primeira sincronização começou.`)}
                onCancel={editing || choice ? () => finish('') : undefined}
              />
            )
          )}
        </>
      )}
      <RequestErpDialog open={asking} onOpenChange={setAsking} onSent={setRequested} />
    </section>
  )
}

function Summary({ connection, provider }: { connection: Connection; provider: Provider }) {
  const timeZone = useWarehouseTimeZone()
  const { company, site } = providers[provider]
  const rows = [
    ['ERP', providerName(provider)],
    ['Endereço', connection.baseUrl],
    [company?.label ?? '', connection.company],
    [site.label.replace(' (opcional)', ''), connection.site ?? (site.optional ? 'Todos' : null)],
    [
      'Última sincronização',
      connection.runningSyncId
        ? 'Em andamento…'
        : connection.lastSuccessfulSyncAt
          ? formatDateTime(connection.lastSuccessfulSyncAt, timeZone)
          : 'Nenhuma concluída ainda',
    ],
  ].filter(([, value]) => value)
  return (
    <>
      <dl className="bg-muted grid gap-x-6 gap-y-3 rounded-lg p-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd className="font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {connection.lastError && (
        <p className="notice">
          {connection.state === 'action_required'
            ? 'O ERP recusou o acesso. Confira o usuário, a senha e as permissões, e conecte de novo.'
            : `Houve uma falha em ${formatDateTime(connection.lastError.occurredAt, timeZone)}. O Overstock tenta de novo sozinho, e os dados anteriores continuam disponíveis.`}
        </p>
      )}
    </>
  )
}

function DisconnectDialog({ name, onDone }: { name: string; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const disconnect = useMutation({
    mutationFn: () => request(api.DELETE('/integrations/erp')),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['erp'] })
      setOpen(false)
      onDone()
    },
  })
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (disconnect.isPending) return
        disconnect.reset()
        setOpen(next)
      }}
      trigger={<Button variant="ghost">Desconectar</Button>}
      title={`Desconectar o ${name}?`}
      description="O acesso guardado e o webhook são apagados. Os produtos, os pedidos e os lugares no armazém continuam aqui, mas param de ser atualizados."
      submitLabel="Desconectar"
      destructive
      pending={disconnect.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!disconnect.isPending) disconnect.mutate()
      }}
    >
      {disconnect.isError && <ErrorAlert>{errorMessage(disconnect.error)}</ErrorAlert>}
    </FormDialog>
  )
}
