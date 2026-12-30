import { getRouteApi, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { LoadError } from '@/components/load-error'
import { useFeature } from '@/features/session/features'
import { PlaceDialog } from './place-dialog'
import { PlacementsTable } from './placements-table'
import { formatUnits } from './quantity'
import { useSku, type Sku } from './stock'

const route = getRouteApi('/produtos/$skuId')

export function SkuPage() {
  const { skuId } = route.useParams()
  const historyOn = useFeature('history')
  const detail = useSku(skuId)
  const [notice, setNotice] = useState('')
  const { sku, placements } = detail.data ?? {}

  return (
    <div className="grid gap-5">
      <title>{`${sku?.code ?? 'Produto'} | Overstock`}</title>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="min-w-0 break-words">{sku?.name ?? 'Produto'}</h1>
        {sku && <PlaceDialog sku={sku} onSaved={setNotice} />}
      </div>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {detail.isPending ? 'Carregando o produto…' : notice}
      </p>
      <LoadError query={detail} />
      {sku && placements && (
        <>
          <Figures sku={sku} />
          <h2>Onde está</h2>
          {placements.length === 0 ? (
            <p>Nenhuma localização conhecida. Use “Registrar em um lugar” quando souber onde está.</p>
          ) : (
            <PlacementsTable placements={placements} rows="locations" onSaved={setNotice} />
          )}
          {historyOn && (
            <Link
              to="/historico"
              search={{ skuId }}
              className="text-primary justify-self-start underline underline-offset-4"
            >
              Ver histórico do produto
            </Link>
          )}
        </>
      )}
    </div>
  )
}

function Figures({ sku }: { sku: Sku }) {
  const figures = [
    ['SKU', sku.code],
    ['Código de barras', sku.barcode],
    ['No ERP', sku.erpUnits === null ? 'Ainda não importado' : formatUnits(sku.erpUnits)],
    ['Registrado', sku.placedUnits !== null && formatUnits(sku.placedUnits)],
    ['Sem lugar', !!sku.unplacedUnits && formatUnits(sku.unplacedUnits)],
    ['Registrado a mais que no ERP', !!sku.overplacedUnits && formatUnits(sku.overplacedUnits)],
    ['Situação', !sku.active && 'Inativo no ERP'],
  ] as const
  return (
    <dl className="panel flex flex-wrap gap-x-10 gap-y-3 p-5">
      {figures.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt className="text-muted-foreground text-sm">{label}</dt>
              <dd className="text-lg font-semibold">{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
