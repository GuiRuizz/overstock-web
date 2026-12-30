import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, CopyIcon, WebhookIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** The address that the ERP calls when something changes. The API shows its secret only once. */
export function Webhook({ active, provider }: { active: boolean; provider: string | null }) {
  const queryClient = useQueryClient()
  const id = useId()
  const [copied, setCopied] = useState<boolean>()
  const create = useMutation({
    mutationFn: () => request(api.PUT('/integrations/erp/webhook')),
    onSuccess: () => {
      setCopied(undefined)
      void queryClient.invalidateQueries({ queryKey: ['erp'] })
    },
  })
  const address = create.data && `${window.location.origin}/api/v1/webhooks/erp/${create.data.secret}`

  return (
    <div className="grid gap-3 border-t pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="flex items-center gap-2 font-semibold">
            <WebhookIcon aria-hidden className="text-primary size-4.5" />
            Webhook
          </h3>
          <p className="text-muted-foreground text-sm">
            {active
              ? 'O ERP tem um endereço para avisar o Overstock quando algo muda.'
              : 'Opcional. O ERP avisa quando algo muda, e o Overstock busca os dados na hora, sem esperar a próxima sincronização.'}
          </p>
        </div>
        <Button variant="outline" aria-disabled={create.isPending} onClick={() => !create.isPending && create.mutate()}>
          {active ? 'Gerar novo endereço' : 'Gerar endereço'}
        </Button>
      </div>
      {active && !address && (
        <p className="text-muted-foreground text-sm">Um novo endereço substitui o atual, que deixa de funcionar.</p>
      )}
      {create.isError && <ErrorAlert>{errorMessage(create.error)}</ErrorAlert>}
      {address && (
        <div className="notice grid gap-2">
          <label htmlFor={id} className="font-medium">
            Endereço do webhook
          </label>
          <div className="flex gap-2">
            <Input id={id} readOnly value={address} onFocus={(event) => event.target.select()} />
            <Button
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(address).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
          </div>
          <p className="text-sm">
            Copie agora, porque ele não aparece de novo.{' '}
            {provider === 'sap_business_one'
              ? 'No SAP, crie uma assinatura de eventos (EventSubscriptions) com este endereço.'
              : 'Cadastre no ERP, com o método POST.'}{' '}
            Quem tiver este endereço só consegue pedir uma sincronização.
          </p>
          <p role="status" className="text-sm font-medium">
            {copied === false && 'Não foi possível copiar. Selecione o endereço e copie.'}
          </p>
        </div>
      )}
    </div>
  )
}
