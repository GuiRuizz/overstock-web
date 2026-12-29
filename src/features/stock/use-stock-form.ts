import { useDialogSave } from '@/api/use-dialog-save'
import { useRefreshLayout } from '@/features/layout/layout'
import { useRefreshStock } from './stock'

type Options<Body extends object, Result> = {
  send: (body: Body, idempotencyKey: string) => Promise<Result>
  /** Runs before the dialog closes. */
  onSaved: (result: Result) => void
}

/** What the dialogs that place, move and correct stock have in common. */
export function useStockForm<Body extends object, Result>(options: Options<Body, Result>) {
  const refreshLayout = useRefreshLayout()
  return useDialogSave({
    ...options,
    refresh: useRefreshStock(),
    onRefused: (code) => {
      if (code === 'location_removed') refreshLayout()
    },
  })
}
