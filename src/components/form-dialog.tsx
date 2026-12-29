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
  errors: object
  submitLabel: string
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

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent rowGone={props.rowGone}>
        <DialogTitle>{props.title}</DialogTitle>
        <DialogDescription>{props.description}</DialogDescription>
        <form ref={formRef} noValidate onSubmit={props.onSubmit} className="grid gap-5">
          {props.children}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" aria-disabled={props.pending}>
              {props.pending ? 'Salvando…' : props.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
