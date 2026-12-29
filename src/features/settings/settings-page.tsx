import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClockIcon, TriangleAlertIcon } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { api, ApiError, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { RadioOption } from '@/components/radio-option'
import { Button } from '@/components/ui/button'

type Schemas = components['schemas']
type Settings = Schemas['StockSettings']
type Mode = Schemas['StockMode']

const settingsKey = ['stock-settings']
const shortcuts = [
  ['3', '3 dias'],
  ['7', '1 semana'],
  ['14', '2 semanas'],
] as const

export function SettingsPage() {
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => request(api.GET('/stock-settings')),
  })
  return (
    <div className="grid max-w-2xl gap-5">
      <title>Configurações de estoque | Overstock</title>
      <h1 className="text-2xl font-semibold">Configurações de estoque</h1>
      {settings.isPending && <p role="status">Carregando as configurações…</p>}
      {settings.isError && (
        <div className="grid justify-items-start gap-3">
          <ErrorAlert>{errorMessage(settings.error)}</ErrorAlert>
          <Button
            variant="outline"
            aria-disabled={settings.isFetching}
            onClick={() => !settings.isFetching && settings.refetch()}
          >
            {settings.isFetching ? 'Carregando…' : 'Tentar novamente'}
          </Button>
        </div>
      )}
      {settings.data && (
        <>
          <NextCount settings={settings.data} />
          <SettingsForm settings={settings.data} />
        </>
      )}
    </div>
  )
}

function NextCount({ settings: { schedule, openCountId, timeZone } }: { settings: Settings }) {
  if (!schedule) return null
  // The due date is a calendar day with no time, so it must not shift with the browser's time zone.
  const due = new Date(schedule.dueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  const late = schedule.status === 'overdue'
  const Icon = late ? TriangleAlertIcon : CalendarClockIcon
  return (
    <section
      aria-label="Próxima contagem"
      className={`bg-background flex gap-3 rounded-sm border-l-4 p-4 ${late ? 'border-destructive' : 'border-beam'}`}
    >
      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${late ? 'text-destructive' : ''}`} />
      <div>
        <p className="font-semibold">
          {late
            ? `Contagem atrasada: venceu em ${due}`
            : schedule.status === 'due_today'
              ? `A contagem vence hoje, ${due}`
              : `Próxima contagem: ${due}`}
        </p>
        <p className="text-muted-foreground">
          {schedule.lastCompletedAt
            ? `Última contagem concluída em ${new Date(schedule.lastCompletedAt).toLocaleDateString('pt-BR', { timeZone })}.`
            : 'Nenhuma contagem concluída ainda.'}
          {late && ' Os pedidos podem ser separados normalmente.'}
          {openCountId && ' Há uma contagem em andamento.'}
        </p>
      </div>
    </section>
  )
}

type Edits = { base: Settings; mode?: Mode; interval: string }

function SettingsForm({ settings }: { settings: Settings }) {
  const queryClient = useQueryClient()
  // Without edits the form follows the server. With them, it keeps the version the user started from.
  const [edits, setEdits] = useState<Edits | null>(null)
  const { base, mode, interval } = edits ?? {
    base: settings,
    mode: settings.chosen ? settings.stockMode : undefined,
    interval: String(settings.countIntervalDays),
  }
  const [errors, setErrors] = useState<{ mode?: string; interval?: string }>({})
  const [notice, setNotice] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  const save = useMutation({
    mutationFn: (body: Schemas['StockSettingsUpdate']) =>
      request(api.PATCH('/stock-settings', { body })),
    onSuccess: async (saved) => {
      // An answer to an older request must not replace this.
      await queryClient.cancelQueries({ queryKey: settingsKey })
      queryClient.setQueryData(settingsKey, saved)
      setEdits(null)
      setNotice('Configurações salvas.')
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: settingsKey }),
  })
  const conflict = save.error instanceof ApiError && save.error.problem?.code === 'version_conflict'

  function edit(change: Partial<Edits>) {
    if (save.isPending) return
    setNotice('')
    setEdits({ base, mode, interval, ...change })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    save.reset()
    setNotice('')
    const days = /^\d+$/.test(interval.trim()) ? Number(interval) : NaN
    const found = {
      mode: mode ? undefined : 'Escolha um dos modos.',
      interval:
        mode === 'volatile' && !(days >= 1 && days <= 90)
          ? 'Use um número inteiro de 1 a 90.'
          : undefined,
    }
    setErrors(found)
    if (found.mode || found.interval) {
      formRef.current
        ?.querySelector<HTMLElement>(found.mode ? '[name=stockMode]' : '[name=countIntervalDays]')
        ?.focus()
      return
    }
    const changes = {
      // The first save must name the mode, even if it equals the server's default.
      ...((!base.chosen || mode !== base.stockMode) && { stockMode: mode }),
      ...(mode === 'volatile' && days !== base.countIntervalDays && { countIntervalDays: days }),
    }
    if (Object.keys(changes).length === 0) return setNotice('Não há alterações para salvar.')
    save.mutate({ version: base.version, ...changes })
  }

  function discard() {
    save.reset()
    setErrors({})
    setEdits(null)
    setNotice('Dados atuais carregados.')
    // This button goes away with the message.
    formRef.current?.querySelector<HTMLElement>('[type=submit]')?.focus()
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      className="bg-background grid gap-6 rounded-sm border p-6"
    >
      {!base.chosen && (
        <p className="border-beam bg-muted border-l-4 p-3">
          Escolha como este armazém trabalha. Você pode mudar depois.
        </p>
      )}
      <fieldset aria-describedby={errors.mode && 'mode-error'}>
        <legend className="mb-1.5 text-lg font-semibold">Modo de estoque</legend>
        <RadioOption
          name="stockMode"
          value="volatile"
          checked={mode === 'volatile'}
          onChange={() => edit({ mode: 'volatile' })}
          label="Volátil"
          hint="Os produtos mudam de lugar com frequência. O sistema mostra onde cada um foi visto por último, e uma contagem periódica atualiza os registros."
        />
        <RadioOption
          name="stockMode"
          value="fixed"
          checked={mode === 'fixed'}
          onChange={() => edit({ mode: 'fixed' })}
          label="Fixo"
          hint="Cada produto tem seu lugar. As quantidades são exatas, e toda retirada ou movimentação é registrada."
        />
        {errors.mode && (
          <p id="mode-error" className="text-destructive text-sm font-medium">
            {errors.mode}
          </p>
        )}
        <div role="status">
          {base.chosen && mode !== base.stockMode && (
            <p className="border-beam bg-muted mt-3 border-l-4 p-3">
              {mode === 'fixed'
                ? 'Para mudar para fixo, é preciso ter concluído nas últimas 24 horas uma contagem completa com quantidades, e não pode haver pedidos em separação. Sem estoque registrado, a contagem não é necessária.'
                : 'Ao mudar para volátil, as reservas dos pedidos terminam. Para voltar ao modo fixo, será preciso fazer uma contagem completa com quantidades.'}
            </p>
          )}
        </div>
      </fieldset>
      {mode === 'volatile' && (
        <div className="grid gap-3">
          <Field
            label="Intervalo entre contagens (dias)"
            name="countIntervalDays"
            inputMode="numeric"
            autoComplete="off"
            className="max-w-32"
            value={interval}
            onChange={(event) => edit({ interval: event.target.value })}
            hint="De 1 a 90 dias."
            error={errors.interval}
          />
          <div role="group" aria-label="Intervalos comuns" className="flex flex-wrap gap-2">
            {shortcuts.map(([days, label]) => (
              <Button
                key={days}
                variant="outline"
                aria-pressed={interval === days}
                className="aria-pressed:border-primary aria-pressed:border-2 aria-pressed:font-semibold"
                onClick={() => edit({ interval: days })}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {save.isError && (
        <div className="grid justify-items-start gap-3">
          <ErrorAlert>
            {conflict
              ? 'As configurações foram alteradas depois que você começou a editar. Nada foi salvo.'
              : errorMessage(save.error)}
          </ErrorAlert>
          {conflict && (
            <Button variant="outline" onClick={discard}>
              Descartar minha edição e ver os dados atuais
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" aria-disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Salvar configurações'}
        </Button>
        <p role="status" className="font-medium">
          {notice}
        </p>
      </div>
    </form>
  )
}
