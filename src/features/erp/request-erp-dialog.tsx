import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { useAttemptKey } from '@/api/use-attempt-key'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onSent: (name: string) => void }

/** Asks the superadmin for an ERP, as a message in the support conversation. */
export function RequestErpDialog({ open, onOpenChange, onSent }: Props) {
  const queryClient = useQueryClient()
  const id = useId()
  const [error, setError] = useState('')
  const attempt = useAttemptKey()
  const send = useMutation({
    mutationFn: ({ body }: { name: string; body: string }) =>
      request(
        api.POST('/support-messages', {
          params: { header: { 'Idempotency-Key': attempt.keyFor({ body }) } },
          body: { body },
        }),
      ),
    onSuccess: (_, { name }) => {
      attempt.reset()
      void queryClient.invalidateQueries({ queryKey: ['support-messages', 'own'] })
      onOpenChange(false)
      onSent(name)
    },
    onError: (failure) => {
      if (problemCode(failure) === 'idempotency_key_reused') attempt.reset()
    },
  })

  function changeOpen(next: boolean) {
    if (send.isPending) return
    send.reset()
    setError('')
    onOpenChange(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (send.isPending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name)).trim()
    const name = text('erp')
    setError(name ? '' : 'Informe o nome do ERP.')
    if (!name) return form.querySelector<HTMLElement>('[name=erp]')?.focus()
    const lines = [
      `Pedido de novo ERP: ${name}`,
      text('docs') && `Documentação da API: ${text('docs')}`,
      text('details'),
    ]
    send.mutate({ name, body: lines.filter(Boolean).join('\n') })
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent>
        <DialogTitle>Adicionar outro ERP</DialogTitle>
        <DialogDescription>
          O pedido vai para o responsável pelo Overstock, que avalia se dá para conectar e responde em Suporte.
        </DialogDescription>
        <form noValidate onSubmit={submit} className="grid gap-5">
          <Field label="Nome do ERP" name="erp" autoComplete="off" maxLength={100} error={error} />
          <Field
            label="Documentação da API (opcional)"
            name="docs"
            type="url"
            autoComplete="off"
            maxLength={500}
            hint="Um link ajuda a avaliar mais rápido."
          />
          <div className="grid gap-1.5">
            <label htmlFor={id} className="font-medium">
              O que mais devemos saber? (opcional)
            </label>
            <textarea
              id={id}
              name="details"
              rows={3}
              maxLength={1000}
              aria-describedby={`${id}-hint`}
              className="border-input bg-background w-full rounded-lg border px-3 py-2"
            />
            <p id={`${id}-hint`} className="text-muted-foreground text-sm">
              Como a versão que você usa. Não envie senhas nem chaves.
            </p>
          </div>
          {send.isError && <ErrorAlert>{errorMessage(send.error)}</ErrorAlert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" aria-disabled={send.isPending}>
              {send.isPending ? 'Enviando…' : 'Enviar pedido'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
