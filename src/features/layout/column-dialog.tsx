import { useMutation } from '@tanstack/react-query'
import { useId, useRef, useState, type FormEvent, type ReactElement } from 'react'
import { api, ApiError, isGone, request } from '@/api/client'
import { errorMessage, refusedFields } from '@/api/error-message'
import { useAttemptKey } from '@/api/use-attempt-key'
import { Field } from '@/components/field'
import { FormDialog } from '@/components/form-dialog'
import { formatMetres } from '@/lib/metres'
import { ColumnError } from './column-error'
import {
  columnChanges,
  readColumn,
  type Column,
  type ColumnErrors,
  type ColumnValues,
} from './column-form'
import { useRefreshLayout } from './layout'
import type { Room } from './room'

type Props = { column?: Column; rooms: Room[]; roomId?: string; trigger: ReactElement; onSaved: (message: string) => void }

/** Creates a column in the given room, or edits the given column. */
export function ColumnDialog({ column: current, rooms, roomId, trigger, onSaved }: Props) {
  // The column as it was when the dialog opened: a refresh must not change its version.
  const [opened, setOpened] = useState<{ column?: Column } | null>(null)
  const column = opened?.column
  const [errors, setErrors] = useState<ColumnErrors>({})
  const attempt = useAttemptKey()
  const rowGone = useRef(false)
  const roomFieldId = useId()
  const refreshLayout = useRefreshLayout()

  const save = useMutation({
    mutationFn: (values: ColumnValues) =>
      column
        ? request(
            api.PATCH('/columns/{columnId}', {
              params: { path: { columnId: column.id } },
              body: { version: column.version, ...columnChanges(values, column) },
            }),
          )
        : request(
            api.POST('/columns', {
              params: { header: { 'Idempotency-Key': attempt.keyFor(values) } },
              body: values,
            }),
          ),
    onSuccess: (saved) => {
      attempt.reset()
      setOpened(null)
      onSaved(column ? `Alterações da coluna ${saved.code} salvas.` : `Coluna ${saved.code} criada.`)
    },
    onError: (error) => {
      const problem = error instanceof ApiError ? error.problem : undefined
      if (problem?.code === 'idempotency_key_reused') attempt.reset()
      if (column && isGone(error)) {
        // The refreshed list no longer has this row, so the dialog cannot stay to explain it.
        rowGone.current = true
        setOpened(null)
        onSaved(`A coluna ${column.code} já foi removida. Suas alterações não foram salvas.`)
        return
      }
      setErrors(
        problem?.code === 'column_code_taken' ? { code: errorMessage(error) } : refusedFields(error),
      )
    },
    onSettled: refreshLayout,
  })

  function changeOpen(open: boolean) {
    if (save.isPending) return
    save.reset()
    attempt.reset()
    setErrors({})
    setOpened(open ? { column: current } : null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    save.reset()
    const { values, errors: found } = readColumn(event.currentTarget)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    if (column && Object.keys(columnChanges(values, column)).length === 0) return changeOpen(false)
    save.mutate(values)
  }

  const metres = (name: 'xMm' | 'yMm' | 'widthMm' | 'depthMm' | 'heightMm') => ({
    name,
    autoComplete: 'off',
    defaultValue: column && formatMetres(column[name]),
    error: errors[name],
  })

  return (
    <FormDialog
      open={opened !== null}
      onOpenChange={changeOpen}
      trigger={trigger}
      title={column ? `Editar coluna ${column.code}` : 'Nova coluna'}
      description="Medidas em metros. A posição é a do centro da coluna no piso."
      errors={errors}
      submitLabel={column ? 'Salvar alterações' : 'Criar coluna'}
      pending={save.isPending}
      onSubmit={submit}
      rowGone={rowGone}
    >
      <Field
        label="Código"
        name="code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        defaultValue={column?.code}
        hint="Por exemplo, A03. Os níveis recebem os códigos A03-1, A03-2 e assim por diante."
        error={errors.code}
      />
      {!column && <input type="hidden" name="roomId" value={roomId} />}
      {column && rooms.length > 1 && (
        <div className="grid gap-1.5">
          <label htmlFor={roomFieldId} className="font-medium">
            Sala
          </label>
          <select
            id={roomFieldId}
            name="roomId"
            defaultValue={column.roomId}
            className="border-input bg-background min-h-10 rounded-lg border px-3 py-2"
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field label="Posição X (m)" {...metres('xMm')} />
        <Field label="Posição Y (m)" {...metres('yMm')} />
      </div>
      <div className="grid items-start gap-5 sm:grid-cols-3">
        <Field label="Largura (m)" inputMode="decimal" {...metres('widthMm')} />
        <Field label="Profundidade (m)" inputMode="decimal" {...metres('depthMm')} />
        <Field label="Altura (m)" inputMode="decimal" {...metres('heightMm')} />
      </div>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field
          label="Rotação (graus)"
          name="rotationDeg"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={column?.rotationDeg ?? 0}
          hint="Sentido anti-horário, vista de cima."
          error={errors.rotationDeg}
        />
        <Field
          label="Níveis"
          name="levelCount"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={column?.levels.length}
          hint={
            column
              ? 'Se diminuir, os níveis de cima são removidos.'
              : 'O nível 1 é o mais baixo.'
          }
          error={errors.levelCount}
        />
      </div>
      {save.isError && !errors.code && <ColumnError error={save.error} />}
    </FormDialog>
  )
}
