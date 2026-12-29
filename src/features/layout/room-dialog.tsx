import { useMemo, useState, type FormEvent, type ReactElement } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { FormDialog } from '@/components/form-dialog'
import { formatMetres } from '@/lib/metres'
import type { Column } from './column-form'
import type { Floor } from './floor-math'
import { useRefreshLayout } from './layout'
import { formatFloor, readFloor, type FloorErrors, type Room } from './room'
import { RoomDrawing } from './room-drawing'

const names = ['Recebimento', 'Expedição', 'Mezanino', 'Câmara fria', 'Depósito']
const sizes: { label: string; floor: Floor }[] = [
  { label: 'Pequena', floor: { widthMm: 6000, depthMm: 4000 } },
  { label: 'Média', floor: { widthMm: 12_000, depthMm: 8000 } },
  { label: 'Grande', floor: { widthMm: 24_000, depthMm: 15_000 } },
]
const start = sizes[1]!.floor
const noRacks: Column[] = []
const chip =
  'border-input hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-cobalt min-h-10 rounded-full border px-4 text-sm font-medium'

type Props = {
  room?: Room
  racks?: Column[]
  trigger: ReactElement
  onSaved: (room: Room) => void
}
type Body = { name: string; floor: Floor }

/** Creates a room, or changes the given one, drawing it while the size is typed. */
export function RoomDialog({ room: current, racks = noRacks, trigger, onSaved }: Props) {
  // As it was when the dialog opened: a refresh must not change its version.
  const [room, setRoom] = useState(current)
  const [name, setName] = useState('')
  const [width, setWidth] = useState('')
  const [depth, setDepth] = useState('')
  const [errors, setErrors] = useState<FloorErrors & { name?: string }>({})
  const refresh = useRefreshLayout()
  const form = useDialogSave({
    send: (body: Body, key) =>
      room
        ? request(
            api.PATCH('/rooms/{roomId}', {
              params: { path: { roomId: room.id } },
              body: { version: room.version, ...body },
            }),
          )
        : request(api.POST('/rooms', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSaved,
    onRefused: (code) => {
      if (code === 'room_name_taken') setErrors({ name: 'Já existe uma sala com este nome.' })
    },
    refresh,
  })

  const typed = readFloor(width, depth)
  const valid = Object.keys(typed.errors).length === 0
  const { widthMm, depthMm } = valid ? typed.floor : (room?.floor ?? start)
  const drawn = useMemo(() => ({ widthMm, depthMm }), [widthMm, depthMm])
  const isSize = (floor: Floor) =>
    valid && floor.widthMm === typed.floor.widthMm && floor.depthMm === typed.floor.depthMm

  function resize(floor: Floor) {
    setWidth(formatMetres(floor.widthMm))
    setDepth(formatMetres(floor.depthMm))
  }

  function changeOpen(open: boolean) {
    if (!form.changeOpen(open)) return
    setRoom(current)
    setName(current?.name ?? '')
    resize(current?.floor ?? start)
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.save.isPending) return
    form.save.reset()
    const problems: typeof errors = { ...typed.errors }
    const length = [...name.trim()].length
    if (length === 0) problems.name = 'Dê um nome para a sala.'
    if (length > 60) problems.name = 'Use no máximo 60 caracteres.'
    setErrors(problems)
    if (Object.keys(problems).length === 0) {
      form.save.mutate({ name: name.trim(), floor: typed.floor })
    }
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={changeOpen}
      trigger={trigger}
      title={room ? `Editar ${room.name}` : 'Nova sala'}
      description="Cada sala tem o próprio piso e as próprias estantes."
      errors={errors}
      submitLabel={room ? 'Salvar sala' : 'Criar sala'}
      pending={form.save.isPending}
      onSubmit={submit}
    >
      <div className="bg-primary-soft relative rounded-xl p-4">
        <RoomDrawing floor={drawn} racks={racks} className="h-40 w-full" />
        <p className="text-cobalt absolute right-4 bottom-3 text-right text-sm font-semibold">
          {formatFloor(drawn)}
          <span className="block font-medium">
            {((widthMm * depthMm) / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m²
          </span>
        </p>
      </div>
      <div className="grid gap-2">
        <Field
          label="Nome da sala"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
        {!room && (
          <div role="group" aria-label="Sugestões de nome" className="flex flex-wrap gap-2">
            {names.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                aria-pressed={name === suggestion}
                onClick={() => setName(suggestion)}
                className={chip}
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid gap-3">
        <div role="group" aria-label="Tamanhos prontos" className="flex flex-wrap gap-2">
          {sizes.map(({ label, floor }) => (
            <button
              key={label}
              type="button"
              aria-pressed={isSize(floor)}
              onClick={() => resize(floor)}
              className={chip}
            >
              {label}, {formatFloor(floor)}
            </button>
          ))}
        </div>
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            label="Largura (m)"
            inputMode="decimal"
            autoComplete="off"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
            error={errors.widthMm}
          />
          <Field
            label="Comprimento (m)"
            inputMode="decimal"
            autoComplete="off"
            value={depth}
            onChange={(event) => setDepth(event.target.value)}
            error={errors.depthMm}
          />
        </div>
      </div>
      {form.save.isError && !errors.name && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
