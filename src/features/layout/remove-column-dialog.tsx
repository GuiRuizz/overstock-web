import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { api, ApiError, request } from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { ColumnError } from './column-error'
import type { Column } from './column-form'
import { useRefreshLayout } from './layout'

type Props = { column: Column; onRemoved: (message: string) => void }

export function RemoveColumnDialog({ column: current, onRemoved }: Props) {
  // As it was when the dialog opened, so the version is the one the user saw.
  const [column, setColumn] = useState<Column | null>(null)
  const removed = useRef(false)
  const refreshLayout = useRefreshLayout()
  const remove = useMutation({
    mutationFn: ({ id, version }: Column) =>
      request(
        api.DELETE('/columns/{columnId}', {
          params: { path: { columnId: id }, query: { version } },
        }),
      ).catch((error: unknown) => {
        // Already gone, for example when the answer to an earlier try was lost.
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }),
    onSuccess: (_, { code }) => {
      removed.current = true
      setColumn(null)
      onRemoved(`Coluna ${code} removida.`)
    },
    onSettled: refreshLayout,
  })

  function changeOpen(open: boolean) {
    if (remove.isPending) return
    remove.reset()
    setColumn(open ? current : null)
  }

  return (
    <Dialog open={column !== null} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="px-2" aria-label={`Remover coluna ${current.code}`}>
          Remover
        </Button>
      </DialogTrigger>
      {column && (
        <DialogContent
          onCloseAutoFocus={(event) => {
            if (!removed.current) return
            // The button that opened the dialog goes away with its row.
            event.preventDefault()
            document.getElementById('content')?.focus()
          }}
        >
          <DialogTitle>Remover coluna {column.code}?</DialogTitle>
          <DialogDescription>
            A coluna e seus níveis saem da planta. O histórico de estoque é mantido.
          </DialogDescription>
          {remove.isError && <ColumnError error={remove.error} />}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button
              variant="destructive"
              aria-disabled={remove.isPending}
              onClick={() => !remove.isPending && remove.mutate(column)}
            >
              {remove.isPending ? 'Removendo…' : 'Remover'}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
