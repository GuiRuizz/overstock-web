import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { RadioOption } from '@/components/radio-option'
import { Button } from '@/components/ui/button'
import { OpenCountLink } from '@/features/counts/open-count-link'
import { StartCountDialog } from '@/features/counts/start-count-dialog'
import { ErpSettings } from '@/features/erp/erp-settings'
import { useFeature } from '@/features/session/features'
import { NextCount } from './next-count'
import { settingsKey, useStockSettings } from './stock-settings'

type Schemas = components['schemas']
type Settings = Schemas['StockSettings']
type Mode = Schemas['StockMode']

const shortcuts = [
  ['3', '3 dias'],
  ['7', '1 semana'],
  ['14', '2 semanas'],
] as const

export function SettingsPage() {
  const settings = useStockSettings()
  return (
    <div className="grid max-w-2xl gap-5">
      <title>Configurações | Overstock</title>
      <h1>Configurações</h1>
      {settings.isPending && <p role="status">Carregando as configurações…</p>}
      <LoadError query={settings} />
      {settings.data && (
        <>
          <NextCount settings={settings.data} />
          <SettingsForm settings={settings.data} />
        </>
      )}
      <ErpSettings />
    </div>
  )
}

type Edits = { base: Settings; mode?: Mode; interval: string }

function SettingsForm({ settings }: { settings: Settings }) {
  const queryClient = useQueryClient()
  const countsOn = useFeature('counts')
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
  const conflict = problemCode(save.error) === 'version_conflict'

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
      className="panel grid gap-6 p-6"
    >
      {!base.chosen && (
        <p className="notice">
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
            <p className="notice mt-3">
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
          {countsOn && problemCode(save.error) === 'full_count_required' && (
            <StartCountDialog
              full
              trigger={<Button variant="outline">Iniciar contagem completa</Button>}
            />
          )}
          <OpenCountLink error={save.error} />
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
