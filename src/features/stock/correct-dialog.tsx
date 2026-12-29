import { useRef, useState, type FormEvent } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { draftOf, formatUnits, isBlank, readQuantity, type QuantityErrors } from './quantity'
import { QuantityFields } from './quantity-fields'
import type { Placement } from './stock'
import { useStockForm } from './use-stock-form'

type Props = { placement: Placement; onSaved: (message: string) => void }

export function CorrectDialog({ placement: current, onSaved }: Props) {
  // As it was when the dialog opened, so a refresh cannot change the version the user saw.
  const [placement, setPlacement] = useState(current)
  const { sku, location } = placement
  const [draft, setDraft] = useState(() => draftOf(current.quantity))
  const [reason, setReason] = useState('')
  const [reserved, setReserved] = useState(false)
  const [release, setRelease] = useState(false)
  const [errors, setErrors] = useState<QuantityErrors>({})
  const rowGone = useRef(false)

  const form = useStockForm({
    send: (body: components['schemas']['CorrectionRequest'], key) =>
      request(
        api.POST('/placements/{placementId}/corrections', {
          params: { path: { placementId: placement.id }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    onSaved: ({ quantity }) => {
      rowGone.current = quantity?.totalUnits === 0
      onSaved(
        rowGone.current
          ? `${sku.code} não está mais em ${location.code}.`
          : `${sku.code} em ${location.code}: ${quantity ? formatUnits(quantity.totalUnits) : 'quantidade desconhecida.'}`,
      )
    },
  })

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setPlacement(current)
    setDraft(draftOf(current.quantity))
    setReason('')
    setReserved(false)
    setRelease(false)
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const blank = isBlank(draft)
    const { quantity, errors: problems } = readQuantity(draft)
    if (blank && location.stockMode === 'fixed') {
      problems.looseUnits = 'Informe a quantidade. Use 0 se não há mais nada.'
    }
    const length = [...reason.trim()].length
    if (length < 3 || length > 300) problems.reason = 'Informe o motivo, com 3 a 300 caracteres.'
    setErrors(problems)
    if (Object.keys(problems).length > 0) return
    form.save.mutate(
      {
        version: placement.version,
        quantity: blank ? null : quantity,
        reason: reason.trim(),
        releaseReservations: release,
      },
      { onError: (error) => problemCode(error) === 'stock_reserved' && setReserved(true) },
    )
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={
        <Button
          variant="ghost"
          className="px-2"
          aria-label={`Corrigir quantidade de ${current.sku.code} em ${current.location.code}`}
        >
          Corrigir
        </Button>
      }
      title={`Corrigir ${sku.code} em ${location.code}`}
      description="Informe tudo o que está no lugar agora. Os valores substituem os registrados."
      errors={errors}
      submitLabel="Corrigir quantidade"
      pending={form.save.isPending}
      onSubmit={submit}
      rowGone={rowGone}
    >
      <QuantityFields
        value={draft}
        onChange={setDraft}
        errors={errors}
        hint={
          location.stockMode === 'volatile'
            ? 'Com 0 unidades, o produto sai deste lugar. Em branco, ele continua aqui com quantidade desconhecida.'
            : 'Com 0 unidades, o produto sai deste lugar.'
        }
      />
      <Field
        label="Motivo"
        autoComplete="off"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        hint="Fica no histórico."
        error={errors.reason}
      />
      {form.save.isError && (
        <ErrorAlert>
          {problemCode(form.save.error) === 'stock_reserved'
            ? 'Pedidos reservaram mais unidades do que restariam aqui. Nada foi salvo.'
            : errorMessage(form.save.error)}
        </ErrorAlert>
      )}
      {reserved && (
        <label className="flex min-h-10 items-start gap-3">
          <input
            type="checkbox"
            checked={release}
            onChange={(event) => setRelease(event.target.checked)}
            className="accent-primary mt-1 size-4 shrink-0"
          />
          Corrigir mesmo assim. Os pedidos perdem a reserva e mostram as unidades como faltantes.
        </label>
      )}
    </FormDialog>
  )
}
