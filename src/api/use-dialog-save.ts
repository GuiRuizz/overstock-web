import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { problemCode } from './client'
import { useAttemptKey } from './use-attempt-key'

type Options<Body extends object, Result> = {
  send: (body: Body, idempotencyKey: string) => Promise<Result>
  /** Runs before the dialog closes. */
  onSaved: (result: Result) => void
  onRefused?: (code: string | undefined) => void
  /** Loads again what the change affects. */
  refresh: () => void
}

/** What the dialogs that send a change with an idempotency key have in common. */
export function useDialogSave<Body extends object, Result>(options: Options<Body, Result>) {
  const { send, onSaved, onRefused, refresh } = options
  const [open, setOpen] = useState(false)
  const attempt = useAttemptKey()

  const save = useMutation({
    gcTime: 0, // Do not keep a password in memory.
    mutationFn: (body: Body) => send(body, attempt.keyFor(body)),
    onSuccess: (result) => {
      attempt.reset()
      save.reset()
      onSaved(result)
      setOpen(false)
      refresh()
    },
    onError: (error) => {
      const code = problemCode(error)
      if (code === 'idempotency_key_reused') attempt.reset()
      onRefused?.(code)
    },
  })

  return {
    open,
    save,
    /** Gives false while saving, when the dialog must stay as it is. */
    changeOpen(next: boolean) {
      if (save.isPending) return false
      // Not at the time of the error: the new data may lack what holds this dialog.
      if (save.isError) refresh()
      save.reset()
      attempt.reset()
      setOpen(next)
      return true
    },
  }
}
