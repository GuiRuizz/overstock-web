import { useNavigate } from '@tanstack/react-router'
import { useRef, useState, type ReactElement } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { RadioOption } from '@/components/radio-option'
import { useCountCache } from './counts'
import { OpenCountLink } from './open-count-link'

type Props = { trigger: ReactElement; full?: boolean }

export function StartCountDialog({ trigger, full = false }: Props) {
  const navigate = useNavigate()
  const cache = useCountCache()
  const [withQuantities, setWithQuantities] = useState(full)
  const started = useRef(false)

  const form = useDialogSave({
    send: (body: components['schemas']['CountStart'], key) =>
      request(api.POST('/counts', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSaved: (count) => {
      started.current = true
      cache.show(count)
      void navigate({ to: '/contagens/$countId', params: { countId: count.id } })
    },
    refresh: cache.refresh,
  })

  return (
    <FormDialog
      open={form.open}
      onOpenChange={(open) => form.changeOpen(open) && setWithQuantities(full)}
      trigger={trigger}
      title="Iniciar contagem"
      description="A contagem passa por todas as localizações do armazém. Várias pessoas podem contar ao mesmo tempo, cada uma no aplicativo."
      submitLabel="Iniciar contagem"
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({ withQuantities })
      }}
      rowGone={started}
    >
      <fieldset>
        <legend className="mb-1.5 font-medium">Tipo de contagem</legend>
        <RadioOption
          name="countKind"
          checked={!withQuantities}
          onChange={() => setWithQuantities(false)}
          label="De rotina"
          hint="Confere quais produtos estão em cada lugar. Informar a quantidade é opcional."
        />
        <RadioOption
          name="countKind"
          checked={withQuantities}
          onChange={() => setWithQuantities(true)}
          label="Completa, com quantidades"
          hint="Pede a quantidade de cada produto. É a contagem necessária para mudar para o modo fixo."
        />
      </fieldset>
      {form.save.isError && (
        <div className="grid justify-items-start gap-3">
          <ErrorAlert>
            {problemCode(form.save.error) === 'count_in_progress'
              ? 'Já existe uma contagem em andamento. Só pode haver uma por vez.'
              : errorMessage(form.save.error)}
          </ErrorAlert>
          <OpenCountLink error={form.save.error} />
        </div>
      )}
    </FormDialog>
  )
}
