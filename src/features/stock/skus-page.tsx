import { getRouteApi, Link } from '@tanstack/react-router'
import { MapPinOffIcon } from 'lucide-react'
import { useEffect, useRef, type FormEvent } from 'react'
import { Field } from '@/components/field'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import { LexosPanel } from './lexos-panel'
import { useLocations } from './location-field'
import { formatUnits } from './quantity'
import { useSkus, type Sku, type SkuFilter } from './stock'

const route = getRouteApi('/produtos')

export function SkusPage() {
  const filter = route.useSearch()
  const navigate = route.useNavigate()
  const skus = useSkus(filter)
  const input = useRef<HTMLInputElement>(null)
  const items = skus.data?.pages.flatMap((page) => page.items)
  const hasFixed = useLocations().all?.some((location) => location.stockMode === 'fixed') ?? false
  const lists: { list: SkuFilter['list']; label: string }[] = [
    { list: undefined, label: 'Todos' },
    { list: 'needs_location', label: 'Precisam de localização' },
  ]
  if (hasFixed) lists.push({ list: 'overplaced', label: 'Registrados a mais que no Lexos' })

  useEffect(() => {
    // Such as when the user goes back. The field stays in place, so it keeps the focus.
    const text = filter.q ?? ''
    if (input.current && input.current.value !== text) input.current.value = text
  }, [filter.q])

  function search(event: FormEvent) {
    event.preventDefault()
    if (!input.current) return
    const q = input.current.value.trim()
    input.current.value = q
    // The next barcode scan replaces this one.
    input.current.select()
    void navigate({ search: { ...filter, q: q || undefined } })
  }

  return (
    <div className="grid gap-5">
      <title>Produtos | Overstock</title>
      <h1 className="text-2xl font-semibold">Produtos</h1>
      <LexosPanel />
      <form role="search" onSubmit={search} className="flex max-w-xl items-end gap-3">
        <div className="flex-1">
          <Field
            ref={input}
            label="Nome, SKU ou código de barras"
            type="search"
            autoComplete="off"
            maxLength={100}
            defaultValue={filter.q}
          />
        </div>
        <Button type="submit">Buscar</Button>
      </form>
      <nav aria-label="Listas de produtos" className="flex flex-wrap gap-2">
        {lists.map(({ list, label }) => (
          <Link
            key={label}
            to="/produtos"
            search={{ ...filter, list }}
            activeOptions={{ exact: true }}
            className="border-input bg-background aria-[current=page]:border-primary min-h-10 rounded-sm border px-4 py-2 aria-[current=page]:border-2 aria-[current=page]:font-semibold"
          >
            {label}
          </Link>
        ))}
      </nav>
      <p role="status" className="min-h-6">
        {skus.isPending && 'Carregando produtos…'}
      </p>
      {items?.length === 0 && <p>{emptyText(filter)}</p>}
      {items && items.length > 0 && <SkusTable skus={items} showPlaced={hasFixed} />}
      <LoadError query={skus} />
      <LoadMore key={JSON.stringify(filter)} query={skus} label="Carregar mais produtos" />
    </div>
  )
}

function emptyText({ q, list }: SkuFilter) {
  if (q) return `Nenhum produto encontrado para “${q}”${list ? ' nesta lista' : ''}.`
  if (list === 'needs_location') return 'Nenhum produto precisa de localização.'
  if (list) return 'Nenhum produto tem mais unidades registradas do que o Lexos informa.'
  return 'Nenhum produto ainda. Os produtos vêm do Lexos na sincronização.'
}

const units = (value: number | null) => (value === null ? '–' : formatUnits(value))

function SkusTable({ skus, showPlaced }: { skus: Sku[]; showPlaced: boolean }) {
  return (
    <div className="bg-background overflow-x-auto rounded-sm border">
      <table className="w-full text-left">
        <caption className="sr-only">Produtos</caption>
        <thead className="border-input text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">SKU</th>
            <th scope="col">Produto</th>
            <th scope="col">No Lexos</th>
            {showPlaced && (
              <>
                <th scope="col">Registrado</th>
                <th scope="col">Sem lugar</th>
                <th scope="col">A mais</th>
              </>
            )}
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {skus.map((sku) => (
            <tr key={sku.id} className="align-top *:px-3 *:py-3">
              <th scope="row" className="font-medium">
                <Link
                  to="/produtos/$skuId"
                  params={{ skuId: sku.id }}
                  className="text-primary underline underline-offset-4"
                >
                  {sku.code}
                </Link>
              </th>
              <td className="break-words">
                {sku.name}
                {sku.barcode && (
                  <span className="text-muted-foreground block text-sm">{sku.barcode}</span>
                )}
              </td>
              <td className="whitespace-nowrap">{units(sku.lexosUnits)}</td>
              {showPlaced && (
                <>
                  <td className="whitespace-nowrap">{units(sku.placedUnits)}</td>
                  <td className="whitespace-nowrap">{units(sku.unplacedUnits)}</td>
                  <td className="whitespace-nowrap">{units(sku.overplacedUnits)}</td>
                </>
              )}
              <td>
                {sku.needsLocation && (
                  <span className="flex items-center gap-1.5 font-medium">
                    <MapPinOffIcon aria-hidden className="size-4 shrink-0" />
                    Precisa de localização
                  </span>
                )}
                {!sku.active && 'Inativo no Lexos'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
