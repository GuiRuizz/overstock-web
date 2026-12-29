import { useRef } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { useCountCache, type Count } from './counts'

type Props = { count: Count; onSaved: (message: string) => void }

function useEndCount<Body extends object>(
  { onSaved }: Props,
  message: string,
  send: (body: Body, key: string) => Promise<Count>,
) {
  const cache = useCountCache()
  // Ending a count takes its buttons away, whoever ended it.
  const ended = useRef(false)
  const form = useDialogSave({
    send,
    onSaved: (count) => {
      ended.current = true
      cache.show(count)
      onSaved(message)
    },
    onRefused: (code) => {
      if (code === 'count_closed') ended.current = true
      // The user must see what is missing now before accepting it.
      if (code === 'count_incomplete') cache.refreshMissing()
    },
    refresh: cache.refresh,
  })
  return { ...form, ended }
}

export function CancelCountDialog(props: Props) {
  const { count } = props
  const form = useEndCount(props, 'Contagem cancelada.', (_: object, key) =>
    request(
      api.POST('/counts/{countId}/cancel', {
        params: { path: { countId: count.id }, header: { 'Idempotency-Key': key } },
      }),
    ),
  )
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={<Button variant="outline">Cancelar contagem</Button>}
      title="Cancelar esta contagem?"
      description="Use para uma contagem iniciada por engano. O que já foi contado continua registrado, e a data da próxima contagem não muda."
      closeLabel="Voltar"
      submitLabel="Cancelar contagem"
      destructive
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({})
      }}
      rowGone={form.ended}
    >
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

type Missing = {
  /** Undefined until loaded. */
  locations?: components['schemas']['CountLocation'][]
  skus?: components['schemas']['Sku'][]
  /** There are more SKUs than the ones loaded. */
  moreSkus: boolean
}

export function CompleteCountDialog({ missing, ...props }: Props & { missing: Missing }) {
  const { count } = props
  const { locations = [], skus = [], moreSkus } = missing
  const loaded = missing.locations !== undefined && missing.skus !== undefined
  const incomplete = locations.length > 0 || skus.length > 0
  const form = useEndCount(
    props,
    'Contagem concluída.',
    (body: components['schemas']['CountComplete'], key) =>
      request(
        api.POST('/counts/{countId}/complete', {
          params: { path: { countId: count.id }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
  )
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={<Button>Concluir contagem</Button>}
      title="Concluir a contagem?"
      description="O prazo da próxima contagem começa agora. Depois de concluída, esta contagem não pode ser reaberta."
      closeLabel="Voltar"
      submitLabel={loaded && incomplete ? 'Concluir mesmo assim' : 'Concluir contagem'}
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        // Only accepts what is on the screen. Otherwise the server refuses an incomplete count.
        if (!form.save.isPending) form.save.mutate({ acceptIncomplete: loaded && incomplete })
      }}
      rowGone={form.ended}
    >
      {!loaded && <p>O que falta contar ainda não carregou.</p>}
      {loaded && !incomplete && (
        <p>Todas as localizações foram visitadas e todos os produtos com estoque foram encontrados.</p>
      )}
      {locations.length > 0 && (
        <MissingList
          title={`Localizações não visitadas: ${locations.length.toLocaleString('pt-BR')}`}
          note="Os produtos delas mantêm a data em que foram vistos antes."
          codes={locations.map(({ location }) => location.code)}
        />
      )}
      {skus.length > 0 && (
        <MissingList
          title={`Produtos com estoque no ERP não encontrados: ${moreSkus ? 'mais de ' : ''}${skus.length.toLocaleString('pt-BR')}`}
          codes={skus.map(({ code }) => code)}
          more={moreSkus}
        />
      )}
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

type MissingListProps = { title: string; note?: string; codes: string[]; more?: boolean }

/** The first codes only. The page behind the dialog has the full lists. */
function MissingList({ title, note, codes, more }: MissingListProps) {
  const shown = codes.slice(0, 20)
  return (
    <div className="border-beam bg-muted border-l-4 p-3">
      <p className="font-medium">{title}</p>
      <p className="break-words">
        {shown.join(', ')}
        {(more || shown.length < codes.length) && ' e outros, na lista completa da página'}
      </p>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </div>
  )
}
