import {
  useEffect,
  useRef,
  type FormEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'
import { Button } from './ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
  title: string
  description: string
  /** A new object moves the focus to the first field with an error. */
  errors?: object
  closeLabel?: string
  submitLabel: string
  destructive?: boolean
  pending: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  rowGone?: RefObject<boolean>
  children: ReactNode
}

export function FormDialog(props: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [props.errors])

  function submit(event: FormEvent<HTMLFormElement>) {
    // React also gives this event to a form that holds the button of this dialog.
    event.stopPropagation()
    props.onSubmit(event)
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent rowGone={props.rowGone}>
        <DialogTitle>{props.title}</DialogTitle>
        <DialogDescription>{props.description}</DialogDescription>
        <form ref={formRef} noValidate onSubmit={submit} className="grid gap-5">
          {props.children}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{props.closeLabel ?? 'Cancelar'}</Button>
            </DialogClose>
            <Button
              type="submit"
              variant={props.destructive ? 'destructive' : undefined}
              aria-disabled={props.pending}
            >
              {props.pending ? 'Salvando…' : props.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
