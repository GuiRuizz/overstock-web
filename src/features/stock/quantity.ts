import type { components } from '@/api/schema'

type Schemas = components['schemas']

/** What is typed in the form. A row left blank is ignored. */
export type QuantityDraft = {
  boxes: { id: string; count: string; unitsPerBox: string }[]
  looseUnits: string
}
/** By field: `looseUnits`, or the row ID with `count` or `unitsPerBox`. */
export type QuantityErrors = Record<string, string>

export const maxBoxSizes = 100

export const newBoxRow = () => ({ id: crypto.randomUUID(), count: '', unitsPerBox: '' })

export function draftOf(quantity: Schemas['StockQuantity'] | null): QuantityDraft {
  const boxes = quantity?.boxes.map((box) => ({
    id: crypto.randomUUID(),
    count: String(box.count),
    unitsPerBox: String(box.unitsPerBox),
  }))
  return {
    boxes: boxes?.length ? boxes : [newBoxRow()],
    looseUnits: quantity ? String(quantity.looseUnits) : '',
  }
}

const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : NaN)
const isBlankRow = (row: { count: string; unitsPerBox: string }) =>
  !row.count.trim() && !row.unitsPerBox.trim()

export const isBlank = (draft: QuantityDraft) =>
  draft.boxes.every(isBlankRow) && !draft.looseUnits.trim()

/** The total so far, leaving out what is incomplete. */
export const totalOf = (draft: QuantityDraft) =>
  draft.boxes.reduce(
    (sum, row) => sum + (whole(row.count) * whole(row.unitsPerBox) || 0),
    whole(draft.looseUnits) || 0,
  )

/** The limits are those of QuantityInput and BoxCount in the contract. */
export function readQuantity(draft: QuantityDraft): {
  quantity: Schemas['QuantityInput']
  errors: QuantityErrors
} {
  const errors: QuantityErrors = {}
  const boxes = draft.boxes
    .filter((row) => !isBlankRow(row))
    .map((row) => {
      for (const name of ['count', 'unitsPerBox'] as const) {
        const value = whole(row[name])
        if (!(value >= 1 && value <= 100_000)) {
          errors[`${row.id} ${name}`] = 'Use um número inteiro de 1 a 100.000.'
        }
      }
      return { unitsPerBox: whole(row.unitsPerBox), count: whole(row.count) }
    })
  const looseUnits = draft.looseUnits.trim() ? whole(draft.looseUnits) : 0
  if (!(looseUnits <= 1_000_000)) errors.looseUnits = 'Use um número inteiro de 0 a 1.000.000.'
  return { quantity: { boxes, looseUnits }, errors }
}

export const formatUnits = (units: number) => `${units.toLocaleString('pt-BR')} un.`

/** Such as "5 × 12, 2 × 20, 3 avulsas". Empty without closed boxes, when the total says it all. */
export function formatBoxes({ boxes, looseUnits }: Schemas['StockQuantity']) {
  if (boxes.length === 0) return ''
  return [
    ...boxes.map((box) => `${box.count} × ${box.unitsPerBox}`),
    ...(looseUnits > 0 ? [`${looseUnits} ${looseUnits === 1 ? 'avulsa' : 'avulsas'}`] : []),
  ].join(', ')
}
