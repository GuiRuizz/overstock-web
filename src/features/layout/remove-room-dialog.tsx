import { useRef } from 'react'
import { api, isGone, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { useRefreshLayout } from './layout'
import type { Room } from './room'

export function RemoveRoomDialog({ room, onRemoved }: { room: Room; onRemoved: () => void }) {
  const gone = useRef(false)
  const form = useDialogSave({
    send: ({ version }: { version: number }) =>
      request(
        api.DELETE('/rooms/{roomId}', {
          params: { path: { roomId: room.id }, query: { version } },
        }),
      ).catch((error: unknown) => {
        // Already gone, for example when the answer to an earlier try was lost.
        if (!isGone(error)) throw error
      }),
    onSaved: () => {
      gone.current = true
      onRemoved()
    },
    refresh: useRefreshLayout(),
  })
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={<Button variant="outline">Remover sala</Button>}
      title={`Remover ${room.name}?`}
      description="Só uma sala sem estantes pode ser removida. O histórico de estoque é mantido."
      submitLabel="Remover sala"
      destructive
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({ version: room.version })
      }}
      rowGone={gone}
    >
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
