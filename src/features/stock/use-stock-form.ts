import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { problemCode } from '@/api/client'
import { useAttemptKey } from '@/api/use-attempt-key'
import { useRefreshLayout } from '@/features/layout/layout'
import { useRefreshStock } from './stock'

type Options<Body extends object, Result> = {
  send: (body: Body, idempotencyKey: string) => Promise<Result>
  /** Runs before the dialog closes. */
  onSaved: (result: Result) => void
}

/** What the dialogs that place, move and correct stock have in common. */
export function useStockForm<Body extends object, Result>({ send, onSaved }: Options<Body, Result>) {
  const [open, setOpen] = useState(false)
  const attempt = useAttemptKey()
  const refreshStock = useRefreshStock()
  const refreshLayout = useRefreshLayout()

  const save = useMutation({
    mutationFn: (body: Body) => send(body, attempt.keyFor(body)),
    onSuccess: (result) => {
      attempt.reset()
      onSaved(result)
      setOpen(false)
      refreshStock()
    },
    onError: (error) => {
      const code = problemCode(error)
      if (code === 'idempotency_key_reused') attempt.reset()
      if (code === 'location_removed') refreshLayout()
    },
  })

  return {
    open,
    save,
    /** Gives false while saving, when the dialog must stay as it is. */
    changeOpen(next: boolean) {
      if (save.isPending) return false
      // Not at the time of the error: the new list may lack the row that holds this dialog.
      if (save.isError) refreshStock()
      save.reset()
      attempt.reset()
      setOpen(next)
      return true
    },
  }
}
