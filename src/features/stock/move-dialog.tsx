import { useRef, useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { RadioOption } from '@/components/radio-option'
import { Button } from '@/components/ui/button'
import { LocationField, useLocations } from './location-field'
import { NoteField } from './note-field'
import { draftOf, readQuantity, totalOf, type QuantityErrors } from './quantity'
import { QuantityFields } from './quantity-fields'
import type { Placement } from './stock'
import { useStockForm } from './use-stock-form'

type Props = { placement: Placement; onSaved: (message: string) => void }

export function MoveDialog({ placement, onSaved }: Props) {
  const { sku, location: from } = placement
  const locations = useLocations()
  const [code, setCode] = useState('')
  const [everything, setEverything] = useState(true)
  const [draft, setDraft] = useState(() => draftOf(null))
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<QuantityErrors>({})
  const rowGone = useRef(false)

  const form = useStockForm({
    send: (body: components['schemas']['MoveRequest'], key) =>
      request(
        api.POST('/placements/{placementId}/moves', {
          params: { path: { placementId: placement.id }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    onSaved: (result) => {
      rowGone.current = result.from === null
      onSaved(`${sku.code}: mudança de ${from.code} para ${result.to.location.code} registrada.`)
    },
  })

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setCode('')
    setEverything(true)
    setDraft(draftOf(null))
    setNote('')
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const to = locations.find(code)
    const { quantity, errors: found } = readQuantity(draft)
    const problems = everything ? {} : found
    if (!everything && Object.keys(problems).length === 0 && totalOf(draft) === 0) {
      problems.looseUnits = 'Informe pelo menos uma unidade.'
    }
    if (!to) problems.location = locations.explain(code)
    else if (to.id === from.id) problems.location = 'O produto já está neste lugar. Escolha outro.'
    if ([...note.trim()].length > 300) problems.note = 'Use no máximo 300 caracteres.'
    setErrors(problems)
    if (!to || Object.keys(problems).length > 0) return
    form.save.mutate({
      toLocationId: to.id,
      ...(!everything && { quantity }),
      ...(note.trim() && { note: note.trim() }),
    })
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={
        <Button variant="ghost" className="px-2" aria-label={`Mover ${sku.code} de ${from.code}`}>
          Mover
        </Button>
      }
      title={`Mover ${sku.code}`}
      description={`${sku.name}, de ${from.code} para outro lugar.`}
      errors={errors}
      submitLabel="Mover"
      pending={form.save.isPending}
      onSubmit={submit}
      rowGone={rowGone}
    >
      <LocationField
        label="Para onde"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        hint="Coluna e nível, como A03-2."
        error={errors.location}
      />
      <fieldset>
        <legend className="mb-1.5 font-medium">O que mover</legend>
        <RadioOption
          name="amount"
          checked={everything}
          onChange={() => setEverything(true)}
          label="Tudo"
          hint={`Tudo o que está em ${from.code}.`}
        />
        <RadioOption
          name="amount"
          checked={!everything}
          onChange={() => setEverything(false)}
          label="Uma parte"
          hint="As caixas continuam fechadas, com o mesmo tamanho."
        />
      </fieldset>
      {!everything && <QuantityFields value={draft} onChange={setDraft} errors={errors} />}
      <NoteField value={note} onChange={setNote} error={errors.note} />
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
