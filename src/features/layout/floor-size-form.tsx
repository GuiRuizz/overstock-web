import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import type { Floor } from './floor-math'
import { useReloadLayout } from './layout'
import { readFloor, type FloorErrors, type Room } from './room'

/** For the first room, which exists before anyone enters its size. */
export function FloorSizeForm({ room, onSaved }: { room: Room; onSaved: () => void }) {
  const [errors, setErrors] = useState<FloorErrors>({})
  const form = useRef<HTMLFormElement>(null)
  const reloadLayout = useReloadLayout()
  const save = useMutation({
    mutationFn: (floor: Floor) =>
      request(
        api.PATCH('/rooms/{roomId}', {
          params: { path: { roomId: room.id } },
          body: { version: room.version, floor },
        }),
      ),
    onSuccess: async () => {
      await reloadLayout()
      onSaved()
    },
    onError: () => void reloadLayout(),
  })

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [errors])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    const { floor, errors } = readFloor(String(data.get('widthMm')), String(data.get('depthMm')))
    setErrors(errors)
    if (Object.keys(errors).length === 0) save.mutate(floor)
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={submit}
      aria-labelledby="floor-size-title"
      className="panel grid gap-4 p-5"
    >
      <div>
        <h2 id="floor-size-title">
          Qual é o tamanho desta sala?
        </h2>
        <p className="text-muted-foreground">
          Informe o espaço livre do piso, de parede a parede. Depois é só arrastar as estantes.
        </p>
      </div>
      <div className="grid max-w-lg items-start gap-5 sm:grid-cols-2">
        <Field
          label="Largura da sala (m)"
          name="widthMm"
          inputMode="decimal"
          autoComplete="off"
          error={errors.widthMm}
        />
        <Field
          label="Comprimento da sala (m)"
          name="depthMm"
          inputMode="decimal"
          autoComplete="off"
          error={errors.depthMm}
        />
      </div>
      {save.isError && <ErrorAlert>{errorMessage(save.error)}</ErrorAlert>}
      <div className="flex gap-3">
        <Button type="submit" aria-disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Montar a sala'}
        </Button>
      </div>
    </form>
  )
}
