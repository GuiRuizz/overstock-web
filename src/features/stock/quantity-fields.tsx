import { PlusIcon, XIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import {
  formatUnits,
  isBlank,
  maxBoxSizes,
  newBoxRow,
  totalOf,
  type QuantityDraft,
  type QuantityErrors,
} from './quantity'

type Props = {
  value: QuantityDraft
  onChange: (value: QuantityDraft) => void
  errors: QuantityErrors
  hint?: string
}

/** Closed boxes of any number of sizes, plus loose units, with the total as it is typed. */
export function QuantityFields({ value, onChange, errors, hint }: Props) {
  const hintId = useId()
  const addButton = useRef<HTMLButtonElement>(null)
  const [addedId, setAddedId] = useState<string>()

  function addRow() {
    const row = newBoxRow()
    setAddedId(row.id)
    onChange({ ...value, boxes: [...value.boxes, row] })
  }

  function removeRow(id: string) {
    onChange({ ...value, boxes: value.boxes.filter((row) => row.id !== id) })
    addButton.current?.focus()
  }

  return (
    <fieldset aria-describedby={hint && hintId} className="grid gap-3">
      <legend className="mb-1.5 font-medium">Quantidade</legend>
      {hint && <p id={hintId} className="text-muted-foreground text-sm">{hint}</p>}
      {value.boxes.map((row, index) => {
        const field = (name: 'count' | 'unitsPerBox') => ({
          inputMode: 'numeric' as const,
          autoComplete: 'off',
          value: row[name],
          error: errors[`${row.id} ${name}`],
          onChange: (event: { target: { value: string } }) =>
            onChange({
              ...value,
              boxes: value.boxes.map((other) =>
                other.id === row.id ? { ...other, [name]: event.target.value } : other,
              ),
            }),
        })
        return (
          <div
            key={row.id}
            role="group"
            aria-label={`Tamanho de caixa ${index + 1}`}
            className="grid grid-cols-[1fr_1fr_auto] items-start gap-3"
          >
            <Field label="Caixas fechadas" autoFocus={row.id === addedId} {...field('count')} />
            <Field label="Unidades por caixa" {...field('unitsPerBox')} />
            <Button
              variant="ghost"
              className="mt-7.5 px-2"
              aria-label={`Remover tamanho de caixa ${index + 1}`}
              onClick={() => removeRow(row.id)}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        )
      })}
      <Button
        ref={addButton}
        variant="outline"
        className="justify-self-start"
        aria-disabled={value.boxes.length >= maxBoxSizes}
        onClick={() => value.boxes.length < maxBoxSizes && addRow()}
      >
        <PlusIcon aria-hidden />
        Outro tamanho de caixa
      </Button>
      <Field
        label="Unidades avulsas"
        inputMode="numeric"
        autoComplete="off"
        value={value.looseUnits}
        onChange={(event) => onChange({ ...value, looseUnits: event.target.value })}
        error={errors.looseUnits}
      />
      <p role="status" className="font-semibold">
        {isBlank(value) ? 'Total: em branco' : `Total: ${formatUnits(totalOf(value))}`}
      </p>
    </fieldset>
  )
}
