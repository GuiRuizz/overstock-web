import { useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { LocationField, useLocations } from './location-field'
import { NoteField } from './note-field'
import { draftOf, formatUnits, isBlank, readQuantity, totalOf, type QuantityErrors } from './quantity'
import { QuantityFields } from './quantity-fields'
import type { Sku } from './stock'
import { useStockForm } from './use-stock-form'

type Props = { sku: Sku; onSaved: (message: string) => void }

export function PlaceDialog({ sku, onSaved }: Props) {
  const locations = useLocations()
  const [code, setCode] = useState('')
  const [draft, setDraft] = useState(() => draftOf(null))
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<QuantityErrors>({})
  const location = locations.find(code)

  const form = useStockForm({
    send: (body: components['schemas']['PlaceStockRequest'], key) =>
      request(api.POST('/placements', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSaved: ({ location, quantity }) =>
      onSaved(
        `${sku.code} em ${location.code}: ${quantity ? formatUnits(quantity.totalUnits) : 'quantidade desconhecida.'}`,
      ),
  })

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setCode('')
    setDraft(draftOf(null))
    setNote('')
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const blank = isBlank(draft)
    const { quantity, errors: problems } = readQuantity(draft)
    if (blank && location?.stockMode === 'fixed') {
      problems.looseUnits = 'Informe a quantidade. Neste lugar o estoque é fixo.'
    } else if (!blank && Object.keys(problems).length === 0 && totalOf(draft) === 0) {
      problems.looseUnits = 'Informe pelo menos uma unidade.'
    }
    if (!location) problems.location = locations.explain(code)
    if ([...note.trim()].length > 300) problems.note = 'Use no máximo 300 caracteres.'
    setErrors(problems)
    if (!location || Object.keys(problems).length > 0) return
    form.save.mutate({
      skuId: sku.id,
      locationId: location.id,
      ...(!blank && { quantity }),
      ...(note.trim() && { note: note.trim() }),
    })
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={<Button>Registrar em um lugar</Button>}
      title={`Registrar ${sku.code}`}
      description="A quantidade soma à que já está registrada no mesmo lugar."
      errors={errors}
      submitLabel="Registrar"
      pending={form.save.isPending}
      onSubmit={submit}
    >
      <LocationField
        label="Localização"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        hint="Coluna e nível, como A03-2."
        error={errors.location}
      />
      <QuantityFields
        value={draft}
        onChange={setDraft}
        errors={errors}
        hint={
          location?.stockMode === 'volatile'
            ? 'Pode ficar em branco. Nesse caso, uma quantidade já registrada continua valendo.'
            : undefined
        }
      />
      <NoteField value={note} onChange={setNote} error={errors.note} />
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
