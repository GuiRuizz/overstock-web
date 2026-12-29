import { useMutation } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { useAttemptKey } from '@/api/use-attempt-key'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import {
  draftOf,
  formatBoxes,
  formatUnits,
  isBlank,
  readQuantity,
  totalOf,
  type QuantityDraft,
  type QuantityErrors,
} from '@/features/stock/quantity'
import { QuantityFields } from '@/features/stock/quantity-fields'
import { useRoomOf } from '@/features/layout/room'
import { useLocationContents, useRefreshStock } from '@/features/stock/stock'
import { CountProgress } from './count-progress'
import { isOpen, useCount, useCountCache, useCountLocations, type Count } from './counts'

type Schemas = components['schemas']
type Contents = Schemas['LocationContents']
/** Search results also have the barcode. Products already recorded at the location do not. */
type Sku = Schemas['Placement']['sku'] & { barcode?: string | null }

const route = getRouteApi('/contagens/$countId/localizacoes/$locationId')
const link = 'text-primary justify-self-start underline underline-offset-4'

export function CountLocationPage() {
  const { countId, locationId } = route.useParams()
  const count = useCount(countId)
  const contents = useLocationContents(locationId)
  const [notice, setNotice] = useState('')
  const room = useRoomOf()(contents.data?.location.columnId ?? '')
  const title = contents.data ? `Contar ${contents.data.location.code}` : 'Contar localização'

  return (
    <div className="grid gap-5">
      <title>{`${title} | Overstock`}</title>
      <Link to="/contagens/$countId" params={{ countId }} className={link}>
        Voltar para a contagem
      </Link>
      <h1>{title}</h1>
      {room && <p className="-mt-3 text-lg">{room}</p>}
      <p role="status" className="-my-2 min-h-6 font-medium">
        {count.isPending || contents.isPending ? 'Carregando a localização…' : notice}
      </p>
      <LoadError query={count} />
      <LoadError query={contents} />
      {count.data && !isOpen(count.data) && (
        <p>Esta contagem já foi concluída ou cancelada, então não recebe mais registros.</p>
      )}
      {/* Contents kept from an earlier visit may be old, and the server would refuse them. */}
      {count.data && isOpen(count.data) && contents.data && contents.isFetchedAfterMount && (
        <>
          <CountProgress count={count.data} />
          <LocationForm
            key={locationId}
            count={count.data}
            contents={contents.data}
            reload={async () => (await contents.refetch()).data}
            onFinished={setNotice}
          />
        </>
      )}
    </div>
  )
}

type FormProps = {
  count: Count
  contents: Contents
  reload: () => Promise<Contents | undefined>
  onFinished: (message: string) => void
}

function LocationForm({ count, contents, reload, onFinished }: FormProps) {
  const navigate = route.useNavigate()
  const cache = useCountCache()
  const refreshStock = useRefreshStock()
  const locations = useCountLocations(count)
  const attempt = useAttemptKey()
  // What the user is looking at. A newer load must not change it without them noticing.
  const [base, setBase] = useState(contents)
  const [added, setAdded] = useState<Sku[]>([])
  const [here, setHere] = useState<ReadonlySet<string>>(new Set())
  const [drafts, setDrafts] = useState<Record<string, QuantityDraft>>({})
  const [errors, setErrors] = useState<Record<string, QuantityErrors>>({})
  const [found, setFound] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const { location } = base

  const recorded = new Map(base.placements.map((placement) => [placement.sku.id, placement]))
  const skus = [
    ...base.placements.map((placement) => placement.sku),
    ...added.filter((sku) => !recorded.has(sku.id)),
  ]
  const listed = skus.filter((sku) => here.has(sku.id))
  const leaving = skus.filter((sku) => recorded.has(sku.id) && !here.has(sku.id))

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [errors])

  const save = useMutation({
    mutationFn: (body: Schemas['FinishLocationRequest']) =>
      request(
        api.POST('/counts/{countId}/locations/{locationId}/finish', {
          params: {
            path: { countId: count.id, locationId: location.id },
            header: { 'Idempotency-Key': attempt.keyFor(body) },
          },
          body,
        }),
      ),
    onSuccess: (result) => {
      attempt.reset()
      cache.show(result.count)
      cache.refresh()
      refreshStock()
      onFinished(`${location.code} contada.`)
      const next = nextLocation(locations.data?.items ?? [], location.id)
      void (next
        ? navigate({ params: { countId: count.id, locationId: next } })
        : navigate({ to: '/contagens/$countId', params: { countId: count.id } }))
    },
    onError: (error) => {
      const code = problemCode(error)
      if (code === 'idempotency_key_reused') attempt.reset()
      if (code === 'count_closed') cache.refresh()
    },
  })
  const changed = problemCode(save.error) === 'version_conflict'

  function mark(id: string, isHere: boolean) {
    if (save.isPending) return
    setHere((before) => {
      const next = new Set(before)
      if (isHere) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function add(sku: Sku) {
    if (!skus.some(({ id }) => id === sku.id)) setAdded([...added, sku])
    mark(sku.id, true)
    setFound(`${sku.code} marcado: ${sku.name}.`)
  }

  async function showCurrent() {
    const current = await reload()
    if (!current) return
    setBase(current)
    save.reset()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    save.reset()
    const problems: Record<string, QuantityErrors> = {}
    const counted = listed.map((sku) => {
      const draft = drafts[sku.id]
      if (!draft || isBlank(draft)) {
        if (count.withQuantities) problems[sku.id] = { looseUnits: 'Informe a quantidade.' }
        return { skuId: sku.id }
      }
      const { quantity, errors: found } = readQuantity(draft)
      if (Object.keys(found).length === 0 && totalOf(draft) === 0) {
        found.looseUnits = 'Informe pelo menos uma unidade ou desmarque o produto.'
      }
      if (Object.keys(found).length > 0) problems[sku.id] = found
      return { skuId: sku.id, quantity }
    })
    setErrors(problems)
    if (Object.keys(problems).length > 0) return
    save.mutate({ version: base.version, skus: counted })
  }

  return (
    <>
      <p>
        Marque os produtos que estão em {location.code} agora. Se houver um que não aparece na lista,
        busque e adicione.
      </p>
      <SkuSearch known={skus} onPick={add} />
      <p role="status" className="-my-2 min-h-6">
        {found}
      </p>

      <form ref={form} noValidate onSubmit={submit} className="grid gap-5">
        {skus.length === 0 ? (
          <p>Nenhum produto registrado aqui.</p>
        ) : (
          <ul aria-label={`Produtos em ${location.code}`} className="grid gap-3">
            {skus.map((sku) => (
              <SkuRow
                key={sku.id}
                sku={sku}
                recorded={recorded.get(sku.id)}
                isHere={here.has(sku.id)}
                onMark={(isHere) => mark(sku.id, isHere)}
                needsQuantity={count.withQuantities}
                draft={drafts[sku.id]}
                onDraft={(draft) => setDrafts((before) => ({ ...before, [sku.id]: draft }))}
                errors={errors[sku.id] ?? {}}
              />
            ))}
          </ul>
        )}
        {leaving.length > 1 && listed.length === 0 && (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => setHere(new Set(skus.map((sku) => sku.id)))}
          >
            Está tudo aqui, marcar todos
          </Button>
        )}
        {leaving.length > 0 && (
          <p className="notice">
            <strong className="font-semibold">Sem marcação: </strong>
            {leaving.map((sku) => sku.code).join(', ')}. Ao finalizar,{' '}
            {leaving.length === 1 ? 'esse produto sai' : 'esses produtos saem'} de {location.code}.
          </p>
        )}
        {changed ? (
          <div className="grid justify-items-start gap-3">
            <ErrorAlert>
              O registro de {location.code} mudou enquanto você contava. Veja como está agora e
              confira a lista. O que você marcou continua marcado.
            </ErrorAlert>
            <Button variant="outline" onClick={() => void showCurrent()}>
              Ver o registro atual
            </Button>
          </div>
        ) : (
          save.isError && <ErrorAlert>{errorMessage(save.error)}</ErrorAlert>
        )}
        <Button
          type="submit"
          className="justify-self-start"
          aria-disabled={save.isPending || changed}
          onClick={(event) => changed && event.preventDefault()}
        >
          {save.isPending
            ? 'Salvando…'
            : listed.length === 0
              ? `Finalizar: ${location.code} está vazia`
              : `Finalizar ${location.code} com ${listed.length} ${listed.length === 1 ? 'produto' : 'produtos'}`}
        </Button>
      </form>
    </>
  )
}

/** The next one to visit in walking order, starting again from the first. */
function nextLocation(items: Schemas['CountLocation'][], currentId: string) {
  const index = items.findIndex((item) => item.location.id === currentId)
  return [...items.slice(index + 1), ...items.slice(0, Math.max(index, 0))].find(
    (item) => !item.visited,
  )?.location.id
}

type SkuRowProps = {
  sku: Sku
  recorded?: Schemas['Placement']
  isHere: boolean
  onMark: (isHere: boolean) => void
  needsQuantity: boolean
  draft?: QuantityDraft
  onDraft: (draft: QuantityDraft) => void
  errors: QuantityErrors
}

function SkuRow(props: SkuRowProps) {
  const { sku, recorded, isHere, onMark, needsQuantity, draft, onDraft, errors } = props
  const [blank] = useState(() => draftOf(null))
  const quantity = recorded?.quantity
  const boxes = quantity && formatBoxes(quantity)
  return (
    <li role="group" aria-label={sku.code} className="panel has-checked:border-primary grid gap-3 p-4">
      <label className="flex min-h-10 cursor-pointer items-center gap-4">
        <input
          type="checkbox"
          checked={isHere}
          onChange={(event) => onMark(event.target.checked)}
          className="accent-primary size-6 shrink-0"
        />
        <span className="min-w-0">
          <span className="block font-semibold break-words">{sku.name}</span>
          <span className="text-muted-foreground block text-sm">
            {sku.code}
            {sku.barcode && `, ${sku.barcode}`}
          </span>
          <span className="block text-sm">
            {!recorded
              ? 'Não estava registrado aqui.'
              : quantity
                ? `Registrado: ${formatUnits(quantity.totalUnits)}${boxes && ` (${boxes})`}`
                : 'Registrado sem quantidade.'}
          </span>
        </span>
      </label>
      {isHere &&
        (needsQuantity || draft ? (
          <div className="max-w-lg border-t pt-3">
            <QuantityFields
              value={draft ?? blank}
              onChange={onDraft}
              errors={errors}
              hint={
                needsQuantity
                  ? undefined
                  : 'Pode ficar em branco. Nesse caso, a quantidade registrada antes continua valendo.'
              }
            />
          </div>
        ) : (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => onDraft(draftOf(null))}
          >
            Informar quantidade
          </Button>
        ))}
    </li>
  )
}

/** A scanned barcode or a full SKU marks the product at once. Other text gives a list to choose from. */
function SkuSearch({ known, onPick }: { known: Sku[]; onPick: (sku: Sku) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const search = useMutation({
    mutationFn: (q: string) => request(api.GET('/skus', { params: { query: { q } } })),
    onSuccess: ({ items }, q) => {
      const sku = exact(items, q)
      if (sku) pick(sku)
    },
  })

  function pick(sku: Sku) {
    onPick(sku)
    search.reset()
    if (input.current) input.current.value = ''
    input.current?.focus()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const q = input.current?.value.trim()
    if (!q || search.isPending) return
    const sku = exact(known, q)
    if (sku) pick(sku)
    else search.mutate(q)
  }

  const { data, variables } = search
  return (
    <div className="grid gap-3">
      <form role="search" onSubmit={submit} className="flex max-w-xl items-end gap-3">
        <div className="flex-1">
          <Field
            ref={input}
            label="Nome, SKU ou código de barras"
            type="search"
            autoComplete="off"
            autoFocus
            maxLength={100}
          />
        </div>
        <Button type="submit" variant="outline" aria-disabled={search.isPending}>
          {search.isPending ? 'Buscando…' : 'Buscar'}
        </Button>
      </form>
      {search.isError && <ErrorAlert>{errorMessage(search.error)}</ErrorAlert>}
      {data?.items.length === 0 && <p>Nenhum produto encontrado para “{variables}”.</p>}
      {data && data.items.length > 0 && (
        <ul
          aria-label="Produtos encontrados"
          className="panel max-h-72 max-w-xl divide-y overflow-y-auto"
        >
          {data.items.map((sku) => (
            <li key={sku.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">
                {sku.name} <span className="text-muted-foreground text-sm">{sku.code}</span>
              </span>
              <Button variant="outline" aria-label={`Adicionar ${sku.code}`} onClick={() => pick(sku)}>
                Adicionar
              </Button>
            </li>
          ))}
        </ul>
      )}
      {data?.nextCursor && <p>Há mais resultados. Escreva mais do nome para achar o produto.</p>}
    </div>
  )
}

/** Two products may share a barcode. Then the user must choose. */
function exact(skus: Sku[], text: string) {
  const same = skus.filter(
    (sku) => sku.code.toLowerCase() === text.toLowerCase() || sku.barcode === text,
  )
  return same.length === 1 ? same[0] : undefined
}
