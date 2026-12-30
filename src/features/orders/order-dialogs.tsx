import { useRef, useState, type FormEvent, type ReactElement } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { LocationField, useLocations } from '@/features/stock/location-field'
import { formatUnits } from '@/features/stock/quantity'
import { confirmPick, useOrderCache, type Order, type OrderLine, type PickTask } from './orders'

type Props = { orderId: string; line: OrderLine; onDone: (message: string) => void }
type Errors = { units?: string; location?: string }

function useOrderDialog<Body extends object>(
  send: (body: Body, key: string) => Promise<Order>,
  onSaved: (order: Order, body: Body) => void,
) {
  const cache = useOrderCache()
  const sent = useRef<Body>(null)
  // A change can take the button that opened the dialog away.
  const gone = useRef(false)
  const form = useDialogSave({
    send: (body: Body, key) => {
      sent.current = body
      return send(body, key)
    },
    onSaved: (order) => {
      gone.current = true
      cache.show(order)
      onSaved(order, sent.current!)
    },
    // The answer already has the whole order. After an error, the screen may be out of date.
    refresh: cache.refresh,
  })
  return { ...form, gone }
}

function readUnits(text: string, most: number): { units: number; error?: string } {
  const units = /^\d{1,9}$/.test(text.trim()) ? Number(text) : 0
  if (units < 1) return { units, error: 'Informe um número inteiro a partir de 1.' }
  if (units > most) return { units, error: `Informe no máximo ${most.toLocaleString('pt-BR')}.` }
  return { units }
}

/**
 * For another quantity or another place than the one suggested, and for when no place is known. With
 * `reserved`, only for fewer units than the order has reserved at that place.
 */
export function PickDialog({
  orderId,
  line,
  onDone,
  trigger,
  reserved,
}: Props & { trigger: ReactElement; reserved?: PickTask }) {
  const left = reserved?.units ?? line.orderedUnits - line.pickedUnits
  const suggested = line.tasks[0]?.location.code ?? ''
  const locations = useLocations()
  const [units, setUnits] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const form = useOrderDialog(
    (body: Parameters<typeof confirmPick>[1], key) => confirmPick(orderId, body, key),
    (_, body) => onDone(`${line.skuCode}: ${formatUnits(body.units)} separadas.`),
  )

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setUnits(String(left))
    setCode(suggested)
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const read = readUnits(units, left)
    const location = locations.find(code)
    const problems: Errors = {}
    if (read.error) problems.units = read.error
    if (!reserved && code.trim() && !location) problems.location = locations.explain(code)
    setErrors(problems)
    if (Object.keys(problems).length > 0) return
    form.save.mutate({
      lineId: line.id,
      locationId: reserved?.location.id ?? location?.id ?? null,
      units: read.units,
    })
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={trigger}
      title={`Separar ${line.skuCode}`}
      description={
        reserved
          ? `Há ${formatUnits(left)} reservadas para este pedido em ${reserved.location.code}.`
          : `Falta separar ${formatUnits(left)}`
      }
      errors={errors}
      submitLabel="Confirmar"
      pending={form.save.isPending}
      onSubmit={submit}
      rowGone={form.gone}
    >
      <Field
        label="Unidades que você pegou"
        inputMode="numeric"
        autoComplete="off"
        value={units}
        onChange={(event) => setUnits(event.target.value)}
        error={errors.units}
      />
      {!reserved && (
        <LocationField
          label="De qual localização (opcional)"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          hint="Se for outro lugar, o sistema passa a saber que o produto também está lá."
          error={errors.location}
        />
      )}
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

export function NotFoundDialog({ orderId, line, task, onDone }: Props & { task: PickTask }) {
  const { location } = task
  const fixed = location.stockMode === 'fixed'
  const locations = useLocations()
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const form = useOrderDialog(
    (body: { lineId: string; locationId: string; foundAtLocationId?: string }, key) =>
      request(
        api.POST('/orders/{orderId}/not-found-reports', {
          params: { path: { orderId }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    () =>
      onDone(
        fixed
          ? `${line.skuCode}: ${location.code} ficou marcado para um administrador conferir.`
          : `${line.skuCode} não está mais registrado em ${location.code}.`,
      ),
  )

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setCode('')
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const found = locations.find(code)
    const problems: Errors = {}
    if (code.trim() && !found) problems.location = locations.explain(code)
    else if (found?.id === location.id) problems.location = 'Este é o lugar onde o produto não está.'
    setErrors(problems)
    if (problems.location) return
    form.save.mutate({
      lineId: line.id,
      locationId: location.id,
      ...(found && { foundAtLocationId: found.id }),
    })
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={
        <Button variant="outline" aria-label={fixed ? `Não encontrei em ${location.code}` : undefined}>
          Não encontrei
        </Button>
      }
      title={`${line.skuCode} não está em ${location.code}?`}
      description={
        fixed
          ? 'O sistema procura as unidades em outro lugar e não manda mais ninguém para lá, até um administrador conferir. Se você pegou parte das unidades, confirme essa parte antes.'
          : 'O produto deixa de estar registrado nesse lugar, e o sistema mostra o próximo onde procurar. Se você pegou parte das unidades, confirme essa parte antes.'
      }
      errors={errors}
      submitLabel="Confirmar que não está"
      pending={form.save.isPending}
      onSubmit={submit}
      rowGone={form.gone}
    >
      <LocationField
        label="Encontrei em outro lugar (opcional)"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        hint="Coluna e nível, como A03-2."
        error={errors.location}
      />
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

export function ReturnDialog({ orderId, line, onDone }: Props) {
  const locations = useLocations()
  const [units, setUnits] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const form = useOrderDialog(
    (body: { lineId: string; locationId: string; units: number }, key) =>
      request(
        api.POST('/orders/{orderId}/returns', {
          params: { path: { orderId }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    (_, body) => onDone(`${line.skuCode}: ${formatUnits(body.units)} devolvidas.`),
  )

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setUnits(String(line.returnUnits))
    setCode('')
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const read = readUnits(units, line.returnUnits)
    const location = locations.find(code)
    const problems: Errors = {}
    if (read.error) problems.units = read.error
    if (!location) problems.location = locations.explain(code)
    setErrors(problems)
    if (!location || Object.keys(problems).length > 0) return
    form.save.mutate({ lineId: line.id, locationId: location.id, units: read.units })
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={<Button>Devolver ao estoque</Button>}
      title={`Devolver ${line.skuCode}`}
      description="Guarde as unidades em uma prateleira e informe onde ficaram."
      errors={errors}
      submitLabel="Confirmar devolução"
      pending={form.save.isPending}
      onSubmit={submit}
      rowGone={form.gone}
    >
      <Field
        label="Unidades devolvidas"
        inputMode="numeric"
        autoComplete="off"
        value={units}
        onChange={(event) => setUnits(event.target.value)}
        error={errors.units}
      />
      <LocationField
        label="Localização"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        hint="Coluna e nível, como A03-2."
        error={errors.location}
      />
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

export function CompleteDialog({ order, onDone }: { order: Order; onDone: (message: string) => void }) {
  const missing = order.lines.filter((line) => line.pickedUnits < line.orderedUnits)
  const form = useOrderDialog(
    (body: { acceptMissing: boolean }, key) =>
      request(
        api.POST('/orders/{orderId}/picking/complete', {
          params: { path: { orderId: order.order.id }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    () => onDone('Pedido separado.'),
  )
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={<Button variant={missing.length > 0 ? 'outline' : 'default'}>Concluir separação</Button>}
      title={missing.length > 0 ? 'Concluir com itens faltando?' : 'Concluir a separação?'}
      description="Depois de concluir, não é possível desfazer as retiradas."
      closeLabel="Voltar"
      submitLabel={missing.length > 0 ? 'Concluir mesmo assim' : 'Concluir separação'}
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({ acceptMissing: missing.length > 0 })
      }}
      rowGone={form.gone}
    >
      {missing.length > 0 && (
        <ul className="grid gap-1">
          {missing.map((line) => (
            <li key={line.id}>
              {line.skuCode}: falta separar {formatUnits(line.orderedUnits - line.pickedUnits)}
            </li>
          ))}
        </ul>
      )}
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
