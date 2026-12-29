import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { formatMetres, parseMetres } from '@/lib/metres'
import type { Floor } from './floor-math'
import { useReloadLayout } from './layout'

type Props = { floor: Floor | null; onSaved: () => void; onCancel?: () => void }
type Errors = Partial<Record<keyof Floor, string>>

export function FloorSizeForm({ floor, onSaved, onCancel }: Props) {
  const [errors, setErrors] = useState<Errors>({})
  const form = useRef<HTMLFormElement>(null)
  const reloadLayout = useReloadLayout()
  const save = useMutation({
    mutationFn: (body: Floor) => request(api.PUT('/layout/floor', { body })),
    onSuccess: async () => {
      await reloadLayout()
      onSaved()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    const found: Errors = {}
    const read = (name: keyof Floor) => {
      const mm = parseMetres(String(data.get(name)))
      if (mm === undefined || mm < 1000 || mm > 1_000_000) {
        found[name] = 'Use um valor de 1 a 1000 metros, com vírgula, como 12,5.'
      }
      return mm ?? 0
    }
    const body = { widthMm: read('widthMm'), depthMm: read('depthMm') }
    setErrors(found)
    const [firstWrong] = Object.keys(found)
    if (!firstWrong) return save.mutate(body)
    form.current?.querySelector<HTMLElement>(`[name=${firstWrong}]`)?.focus()
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={submit}
      aria-labelledby="floor-size-title"
      className="bg-background grid gap-4 rounded-sm border p-5"
    >
      <div>
        <h2 id="floor-size-title" className="text-lg font-semibold">
          Qual é o tamanho do armazém?
        </h2>
        <p className="text-muted-foreground">
          Informe o espaço livre do piso, de parede a parede. Depois é só arrastar as estantes.
        </p>
      </div>
      <div className="grid max-w-lg items-start gap-5 sm:grid-cols-2">
        <Field
          label="Largura do armazém (m)"
          name="widthMm"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={floor ? formatMetres(floor.widthMm) : ''}
          error={errors.widthMm}
        />
        <Field
          label="Comprimento do armazém (m)"
          name="depthMm"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={floor ? formatMetres(floor.depthMm) : ''}
          error={errors.depthMm}
        />
      </div>
      {save.isError && <ErrorAlert>{errorMessage(save.error)}</ErrorAlert>}
      <div className="flex gap-3">
        <Button type="submit" aria-disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : floor ? 'Salvar tamanho' : 'Montar o armazém'}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
